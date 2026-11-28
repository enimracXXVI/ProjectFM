using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using BepInEx;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Attributes;
using Il2CppInterop.Runtime.Injection;
using SI.Bindable;
using UnityEngine;
using UnityEngine.UIElements;

namespace ProjectFM.PlayerHeader
{
    [BepInPlugin("projectfm.playerheader", "ProjectFM Player Header", "1.1.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;

        public override void Load()
        {
            L = Log;
            Settings.Load();
            ClassInjector.RegisterTypeInIl2Cpp<Runner>();
            AddComponent<Runner>();
            L.LogInfo($"player header: {Settings.Boxes.Count} boxes, on = {Settings.On}");
        }
    }

    /// <summary>PlayerHeader.cfg next to the plugin: sizes and the boxes with their rows (label = FM data path).</summary>
    internal static class Settings
    {
        public static bool On = true, HideName = true, HideClub = true, HideNation = true;
        public static float LabelWidth = 110f, ValueWidth = 200f, FontSize = 12f, RowHeight = 21f;
        private const int Version = 2;
        public static readonly List<(string title, List<(string label, string path)> rows)> Boxes = new();
        private static readonly string Path = System.IO.Path.Combine(
            System.IO.Path.GetDirectoryName(typeof(Settings).Assembly.Location) ?? Paths.PluginPath, "PlayerHeader.cfg");

        private static readonly string[] Default =
        {
            "# ProjectFM Player Header: boxes with the player's details in the header of the player page.",
            "# Restart FM after changing this file.",
            "Version = 2",
            "# On: 1 shows the boxes, 0 hides them",
            "On = 1",
            "# Hide FM's own parts of the header that the boxes replace (1 hide, 0 keep):",
            "# name/position/age block, club block, nation block. Value, contract, Actions and scouting stay.",
            "HideName = 1",
            "HideClub = 1",
            "HideNation = 1",
            "# Widths of the label and value columns, text size and row height (pixels)",
            "LabelWidth = 110",
            "ValueWidth = 200",
            "FontSize = 12",
            "RowHeight = 21",
            "#",
            "# Boxes: a line [Title] starts a box, each line under it is  Label = FM data path.",
            "# Two paths joined with + are shown side by side. fm:age is FM's own age text (\"29 years old (23/4/1999)\").",
            "# Add, remove or reorder lines as you like. A row FM has no data for stays empty.",
            "[Personal info]",
            "Name = person.Name",
            "Position = person.PositionCombinedString",
            "Age = fm:age",
            "Nationality = person.NationalityText",
            "National teams = person.InternationalCapsAndGoalsString",
            "ID = person.UniqueId",
            "[Club]",
            "Club = person.Club.Name",
            "Division = person.Division.Name",
            "Playing time = person.FullContract.AgreedPlayingTime.DisplayValue",
            "Wage = person.FullContract.Wage.DisplayValue",
            "Contract ends = person.FullContract.EndDateDescription",
            "[Status]",
            "Morale = person.MoraleString",
            "Condition = person.ConditionString",
            "Match sharpness = person.SharpnessStatusDescription",
        };

        public static void Load()
        {
            try
            {
                // A cfg from an older version gets the new layout (the old one is kept as .old)
                if (File.Exists(Path) && !File.ReadAllText(Path).Contains("Version = " + Version))
                {
                    File.Copy(Path, Path + ".old", true);
                    File.Delete(Path);
                }
                if (!File.Exists(Path)) File.WriteAllLines(Path, Default);
                List<(string, string)> rows = null;
                foreach (var raw in File.ReadAllLines(Path))
                {
                    var line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith("#")) continue;
                    if (line.StartsWith("[") && line.EndsWith("]"))
                    {
                        rows = new List<(string, string)>();
                        Boxes.Add((line.Substring(1, line.Length - 2).Trim(), rows));
                        continue;
                    }
                    int eq = line.IndexOf('=');
                    if (eq < 0) continue;
                    var k = line.Substring(0, eq).Trim();
                    var v = line.Substring(eq + 1).Trim();
                    if (rows != null) { rows.Add((k, v)); continue; }
                    if (!float.TryParse(v.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var n)) continue;
                    switch (k.ToLowerInvariant())
                    {
                        case "on": On = n != 0; break;
                        case "hidename": HideName = n != 0; break;
                        case "hideclub": HideClub = n != 0; break;
                        case "hidenation": HideNation = n != 0; break;
                        case "rowheight": RowHeight = Math.Clamp(n, 14f, 60f); break;
                        case "labelwidth": LabelWidth = Math.Clamp(n, 40f, 400f); break;
                        case "valuewidth": ValueWidth = Math.Clamp(n, 40f, 600f); break;
                        case "fontsize": FontSize = Math.Clamp(n, 8f, 30f); break;
                    }
                }
            }
            catch (Exception e) { Plugin.L.LogWarning("player header: settings: " + e.Message); }
        }
    }

    /// <summary>
    /// Finds FM's player page header banner (report-player-banner-max, fed with "person") and puts
    /// our boxes after its first part (picture side, name, age, nation). Each value is an SIText bound
    /// to FM's own data path, so FM fills and refreshes it like its own texts.
    /// </summary>
    public class Runner : MonoBehaviour
    {
        public Runner(IntPtr ptr) : base(ptr) { }
        private static readonly string[] Banners = { "report-player-banner-max", "report-player-banner-mid" };
        private const string HeaderRoot = "PlayerReportHeaderBindingExpect";
        private const string Mark = "pfm-player-header";
        private float next;
        private int errors, reported;
        private bool told, toldMissing, toldRight;
        private VisualElement last;

        private void Update()
        {
            if (!Settings.On || Time.realtimeSinceStartup < next) return;
            next = Time.realtimeSinceStartup + 0.5f;
            try
            {
                foreach (var root in Roots())
                {
                    var banners = new List<VisualElement>();
                    foreach (var name in Banners) Find(root, name, banners);
                    if (banners.Count == 0) FindClass(root, "report-player-banner-max-human-mockup", banners);
                    if (banners.Count == 0) FindClass(root, "report-player-banner-mid-human-mockup", banners);
                    if (banners.Count == 0 && !toldMissing && Find(root, HeaderRoot).Count > 0)
                    {
                        toldMissing = true;
                        Plugin.L.LogInfo("player header: FM's player header is open but its banner was not found; " + Names(Find(root, HeaderRoot)[0]));
                    }
                    foreach (var banner in banners)
                    {
                        var have = Child(banner, Mark);
                        if (have != null) { Report(have); continue; }
                        // FM's banner: [0] name/position/age, [1] status flags + Actions, [2] club | nation | value | scouting
                        var nameFrame = banner.childCount > 0 ? banner[0] : null;
                        var actions = banner.childCount > 1 ? banner[1] : null;
                        var right = banner.childCount > 2 ? banner[2] : null;
                        var age = nameFrame != null ? First(nameFrame, "data_display-cell-standard-regular-2") : null;
                        var boxes = Build(age);
                        banner.Insert(Math.Min(1, banner.childCount), boxes);
                        BindableElementUtils.BindHierarchy(boxes);
                        if (Settings.HideName && nameFrame != null) nameFrame.style.display = DisplayStyle.None;
                        if (actions != null) actions.style.flexShrink = 0f;
                        if (right != null && right.childCount >= 8)
                        {
                            // divider, club, divider, nation, divider, value/contract, divider, scouting
                            if (Settings.HideClub) { right[0].style.display = DisplayStyle.None; right[1].style.display = DisplayStyle.None; }
                            if (Settings.HideNation) { right[2].style.display = DisplayStyle.None; right[3].style.display = DisplayStyle.None; }
                        }
                        else if (!toldRight) { toldRight = true; Plugin.L.LogInfo($"player header: FM's right part has {right?.childCount ?? 0} parts, not hiding club/nation; " + (right != null ? Names(right) : "")); }
                        last = boxes;
                        if (!told) { told = true; Plugin.L.LogInfo($"player header: boxes added to the player page header ({Settings.Boxes.Count})"); }
                    }
                }
                errors = 0;
            }
            catch (Exception e) { if (++errors <= 3) Plugin.L.LogWarning("player header: " + e.Message); }
        }

        /// <summary>
        /// Every UI root: the UIDocuments, plus every runtime panel Unity draws. FM draws the player
        /// page header on a panel of its own that no UIDocument holds.
        /// </summary>
        [HideFromIl2Cpp]
        private static List<VisualElement> Roots()
        {
            var acc = new List<VisualElement>();
            try
            {
                var panels = UIElementsRuntimeUtility.GetSortedPlayerPanels();
                for (int i = 0; i < panels.Count; i++)
                {
                    var tree = panels[i]?.visualTree;
                    if (tree != null && !acc.Contains(tree)) acc.Add(tree);
                }
            }
            catch (Exception e) { if (!toldPanels) { toldPanels = true; Plugin.L.LogWarning("player header: panels: " + e.Message); } }
            if (acc.Count == 0)
                foreach (var doc in FindObjectsOfType<UIDocument>())
                    if (doc.rootVisualElement != null) acc.Add(doc.rootVisualElement);
            if (!toldRoots && acc.Count > 0) { toldRoots = true; Plugin.L.LogInfo($"player header: {acc.Count} UI roots"); }
            return acc;
        }
        private static bool toldPanels, toldRoots;

        /// <summary>Once, a few seconds after the first boxes: what each row shows (empty = FM has no data there).</summary>
        [HideFromIl2Cpp]
        private void Report(VisualElement boxes)
        {
            if (boxes != last || ++reported != 6) return;
            var texts = new List<SIText>();
            Collect(boxes, texts);
            var parts = new List<string>();
            int i = 0;
            foreach (var (_, rows) in Settings.Boxes)
                foreach (var (label, _) in rows)
                    parts.Add($"{label} = \"{(i < texts.Count ? texts[i++].text : "?")}\"");
            Plugin.L.LogInfo("player header: rows " + string.Join(", ", parts));
        }

        [HideFromIl2Cpp]
        private static VisualElement Build(VisualElement fmAge)
        {
            var wrap = new VisualElement { name = Mark, pickingMode = PickingMode.Ignore };
            wrap.style.flexDirection = FlexDirection.Row;
            wrap.style.alignItems = Align.FlexStart;
            wrap.style.flexShrink = 1f;
            wrap.style.marginRight = 16f;
            foreach (var (title, rows) in Settings.Boxes)
            {
                var box = new VisualElement { pickingMode = PickingMode.Ignore };
                var st = box.style;
                st.flexDirection = FlexDirection.Column;
                st.marginRight = 10f;
                st.flexShrink = 1f;
                var head = Label(title.ToUpperInvariant(), Settings.FontSize - 2f, new Color(0.62f, 0.66f, 0.72f));
                head.style.marginBottom = 2f;
                box.Add(head);
                foreach (var (label, path) in rows)
                {
                    var row = new VisualElement { pickingMode = PickingMode.Ignore };
                    var rs = row.style;
                    rs.flexDirection = FlexDirection.Row;
                    rs.alignItems = Align.Center;
                    rs.backgroundColor = new Color(1f, 1f, 1f, 0.05f);
                    rs.marginBottom = 1f;
                    rs.height = Settings.RowHeight;
                    rs.paddingLeft = 8f; rs.paddingRight = 8f; rs.paddingTop = 0f; rs.paddingBottom = 0f;
                    rs.borderTopLeftRadius = rs.borderTopRightRadius = rs.borderBottomLeftRadius = rs.borderBottomRightRadius = 3f;
                    var l = Label(label.ToUpperInvariant(), Settings.FontSize - 2f, new Color(0.70f, 0.74f, 0.80f));
                    l.style.width = Settings.LabelWidth;
                    l.style.unityFontStyleAndWeight = FontStyle.Bold;
                    row.Add(l);
                    var cell = new VisualElement { pickingMode = PickingMode.Ignore };
                    cell.style.width = Settings.ValueWidth;
                    cell.style.flexDirection = FlexDirection.Row;
                    cell.style.justifyContent = Justify.FlexEnd;
                    cell.style.alignItems = Align.Center;
                    cell.style.overflow = Overflow.Hidden;
                    if (path.Trim().ToLowerInvariant() == "fm:age" && fmAge != null)
                    {
                        // FM's own age text ("29 years old (23/4/1999)"), moved into the row
                        fmAge.RemoveFromHierarchy();
                        fmAge.style.marginLeft = 0; fmAge.style.marginRight = 0;
                        cell.Add(fmAge);
                    }
                    else
                    {
                        var parts = path.Split('+');
                        for (int i = 0; i < parts.Length; i++)
                        {
                            var p = parts[i].Trim();
                            if (p.ToLowerInvariant() == "fm:age") p = "person.Age";
                            var v = Text(p);
                            v.style.fontSize = Settings.FontSize;
                            v.style.unityTextAlign = TextAnchor.MiddleRight;
                            if (i > 0) v.style.marginLeft = 6f;
                            cell.Add(v);
                        }
                    }
                    row.Add(cell);
                    box.Add(row);
                }
                wrap.Add(box);
            }
            return wrap;
        }

        [HideFromIl2Cpp]
        private static Label Label(string text, float size, Color colour)
        {
            var l = new Label(text) { pickingMode = PickingMode.Ignore };
            l.style.fontSize = size;
            l.style.color = colour;
            l.style.marginLeft = 0; l.style.marginRight = 0; l.style.paddingLeft = 0; l.style.paddingRight = 0;
            l.style.whiteSpace = WhiteSpace.NoWrap;
            return l;
        }

        [HideFromIl2Cpp]
        private static SIText Text(string path)
        {
            var t = new SIText { pickingMode = PickingMode.Ignore };
            var m = new BindingMethod<SIText>();
            m.m_kind = BindingMethodKind.Direct;
            var d = new DirectBinding();
            d.Path = new BindingPath(path);
            m.m_direct = d;
            t.TextBinding = m;
            t.AddToClassList("content-ellipsis");
            t.AddToClassList("content-no-wrap");
            t.style.color = Color.white;
            t.style.unityFontStyleAndWeight = FontStyle.Bold;
            return t;
        }

        [HideFromIl2Cpp]
        private static void Collect(VisualElement e, List<SIText> acc)
        {
            var t = e.TryCast<SIText>();
            if (t != null) { acc.Add(t); return; }
            for (int i = 0; i < e.childCount; i++) Collect(e[i], acc);
        }

        [HideFromIl2Cpp]
        private static VisualElement First(VisualElement e, string name)
        {
            var l = Find(e, name);
            return l.Count > 0 ? l[0] : null;
        }

        [HideFromIl2Cpp]
        private static void FindClass(VisualElement e, string cls, List<VisualElement> acc, int depth = 0)
        {
            if (e.ClassListContains(cls)) { acc.Add(e); return; }
            if (depth > 400) return;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) FindClass(h[i], cls, acc, depth + 1);
        }

        /// <summary>Named elements under the header (for the log when the banner is not where expected).</summary>
        [HideFromIl2Cpp]
        private static string Names(VisualElement e)
        {
            var acc = new List<string>();
            void Walk(VisualElement x, int d)
            {
                if (acc.Count > 60 || d > 12) return;
                if (!string.IsNullOrEmpty(x.name) && x.name != "Frame") acc.Add(new string('>', d) + x.name);
                var h = x.hierarchy;
                for (int i = 0; i < h.childCount; i++) Walk(h[i], d + 1);
            }
            Walk(e, 0);
            return string.Join(" ", acc);
        }

        [HideFromIl2Cpp]
        private static VisualElement Child(VisualElement e, string name)
        {
            for (int i = 0; i < e.childCount; i++) if (e[i].name == name) return e[i];
            return null;
        }

        [HideFromIl2Cpp]
        private static List<VisualElement> Find(VisualElement e, string name, List<VisualElement> acc = null, int depth = 0)
        {
            acc ??= new List<VisualElement>();
            if (e.name == name) { acc.Add(e); return acc; }
            if (depth > 400) return acc;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) Find(h[i], name, acc, depth + 1);
            return acc;
        }
    }
}
