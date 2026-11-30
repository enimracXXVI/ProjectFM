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
    [BepInPlugin("projectfm.playerheader", "ProjectFM Player Header", "2.0.3")]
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
        private const int Version = 5;
        public static bool HideValue = true, CoachPill = true;
        public static float CardWidth = 260f, ShirtNumberOutline = 4f, CoachPillWidth = 280f;
        public static Color? CardColour;   // null: the club's colour from FM
        public static string ProsLabel = "PROS", ConsLabel = "CONS";
        public static float ProsConsWidth = 380f;
        public static float RatingGreenFrom = 7.0f, RatingRedBelow = 6.0f;
        public static bool ShirtNumber = true, ProsConsIconsOnly = true;
        public static readonly Dictionary<string, int> MoraleFaces = new(StringComparer.OrdinalIgnoreCase)
        {
            ["Perfect"] = 5, ["Superb"] = 5, ["Very Good"] = 4, ["Good"] = 4, ["Okay"] = 3, ["Poor"] = 2, ["Very Poor"] = 1, ["Abysmal"] = 1,
        };
        public static float ShirtNumberSize = 110f, ShirtNumberOpacity = 0.35f, ShirtNumberLeft = 60f;
        public static float[] ConditionLevels = { 59f, 68f, 77f, 86f };              // from-values of heart levels 2..5 (?)
        public static float[] SharpnessLevels = { 15f, 30f, 45f, 60f, 75f, 90f };     // from-values of sharpness levels 2..7 (?)
        public static bool ColourNumbers = true;
        public static Color[] LevelColours =
        {
            new Color(0.90f, 0.30f, 0.30f), new Color(0.95f, 0.55f, 0.25f), new Color(0.95f, 0.80f, 0.25f),
            new Color(0.60f, 0.85f, 0.35f), new Color(0.30f, 0.80f, 0.40f),
        };
        public static readonly List<(string title, List<(string label, string path)> rows)> Boxes = new();
        private static readonly string Path = System.IO.Path.Combine(
            System.IO.Path.GetDirectoryName(typeof(Settings).Assembly.Location) ?? Paths.PluginPath, "PlayerHeader.cfg");

        private static readonly string[] Default =
        {
            "# ProjectFM Player Header: boxes with the player's details in the header of the player page.",
            "# Restart FM after changing this file.",
            "Version = 5",
            "# On: 1 shows the boxes, 0 hides them",
            "On = 1",
            "# Hide FM's own parts of the header that the boxes replace (1 hide, 0 keep):",
            "# name/position/age block, club block, nation block. Value, contract, Actions and scouting stay.",
            "HideName = 1",
            "HideClub = 1",
            "HideNation = 1",
            "# FM's value/wage block (shown in the Club box instead, as Contract and Transfer value)",
            "HideValue = 1",
            "# Pros/cons in the header (skin): show only FM's icons, without the sentences (1 yes, 0 no)",
            "ProsConsIconsOnly = 1",
            "# Morale face when FM has no icon for the word itself: word = face 1..5 (?)",
            "MoraleFaces = Perfect=5, Superb=5, Very Good=4, Good=4, Okay=3, Poor=2, Very Poor=1, Abysmal=1",
            "# The picture on a card in the club's colour with the big squad number beside it (1 on, 0 off)",
            "ShirtNumber = 1",
            "CardWidth = 260",
            "ShirtNumberSize = 110",
            "ShirtNumberOutline = 4",
            "# Card colour: auto (the club's colour from FM) or a colour like #1E5C4A",
            "CardColour = auto",
            "# Coach report pill beside the ability stars (1 on, 0 off) and its width",
            "CoachPill = 1",
            "CoachPillWidth = 280",
            "# Labels in front of the pros/cons icons (the count is added: PROS (16))",
            "ProsLabel = PROS",
            "ConsLabel = CONS",
            "# Widths of the label and value columns, text size and row height (pixels)",
            "LabelWidth = 110",
            "ValueWidth = 200",
            "FontSize = 12",
            "RowHeight = 21",
            "#",
            "# Icons: FM's morale face, condition heart and sharpness icon. FM picks its icon level with rules",
            "# this plugin does not know, so these are the from-values (percent) for each level (?):",
            "# condition hearts 2,3,4,5 and sharpness levels 2..7. Below the first value is level 1.",
            "ConditionLevels = 59, 68, 77, 86",
            "SharpnessLevels = 15, 30, 45, 60, 75, 90",
            "# Rating pill colours like FM's Av Rat column: green from this rating, red below this one, grey between (?)",
            "RatingGreenFrom = 7.0",
            "RatingRedBelow = 6.0",
            "# Colour the percent numbers by those levels (1 yes, 0 no)",
            "ColourNumbers = 1",
            "#",
            "# Boxes: a line [Title] starts a box, each line under it is  Label = FM data path.",
            "# [Title | 300] gives that box its own value width. Text that does not fit shows in full on hover.",
            "# Several parts joined with + are shown side by side. Special parts:",
            "#   fm:age          FM's own age text (\"29 years old (23/4/1999)\")",
            "#   fm:value        FM's own transfer value button (with its tooltip)",
            "#   fm:flag, fm:crest, fm:leaguelogo   FM's nation flag, club crest and league logo (header skin)",
            "#   icon:morale     FM's morale face   (from person.MoraleString)",
            "#   icon:condition  FM's condition heart (from person.Condition)",
            "#   icon:sharpness  FM's sharpness icon (from person.Sharpness)",
            "#   a path ending in %  shows that value as a percent number, e.g. person.Condition%",
            "#   path:0.00       a number with 2 decimals (path:0 whole, path:0.0 one decimal), e.g. person.AverageRating:0.00",
            "#   rating:path     a rating pill like FM's Av Rat column, e.g. rating:person.AverageRating",
            "# The list of FM data names is in PlayerHeader-paths.txt next to this file.",
            "# Add, remove or reorder lines as you like. A row FM has no data for stays empty.",
            "[Personal info | 240]",
            "Name = person.Name",
            "Age = fm:age",
            "Nationality = fm:flag + person.NationalityText",
            "National teams = person.InternationalCapsAndGoalsString",
            "ID = person.UniqueId",
            "[Club]",
            "Club = fm:crest + person.Club.Name",
            "Division = fm:leaguelogo + person.Division.Name",
            "Playing time = person.FullContract.AgreedPlayingTime.DisplayValue",
            "Contract = person.FullContract.Wage.DisplayValue + person.FullContract.EndDateDescription",
            "Transfer value = fm:value",
            "[Status]",
            "Morale = icon:morale + person.MoraleString",
            "Condition = icon:condition + person.ConditionString + person.Condition%",
            "Match sharpness = icon:sharpness + person.Sharpness%",
        };

        private static float[] Floats(string v, float[] fallback)
        {
            var acc = new List<float>();
            foreach (var part in v.Split(','))
                if (float.TryParse(part.Trim().Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var f)) acc.Add(f);
            return acc.Count > 0 ? acc.ToArray() : fallback;
        }

        /// <summary>Level 1..n+1 of a value against ascending from-values.</summary>
        public static int Level(float value, float[] from)
        {
            int l = 1;
            foreach (var f in from) if (value >= f) l++;
            return l;
        }

        /// <summary>1.5 cfg to 1.6, keeping the user's own rows: the target look (club card, coach pill,
        /// pros/cons labels, Contract and Transfer value in the Club box, no Coach report box).</summary>
        private static void Migrate5()
        {
            var old = File.ReadAllLines(Path);
            File.Copy(Path, Path + ".old", true);
            var acc = new List<string>();
            bool skip = false;
            foreach (var raw in old)
            {
                var t = raw.Trim();
                if (t.StartsWith("[")) skip = t.StartsWith("[Coach report");
                if (skip) continue;
                if (t.StartsWith("Version = 4")) { acc.Add("Version = 5"); continue; }
                if (t.StartsWith("ShirtNumberOpacity") || t.StartsWith("ShirtNumberLeft") || t.StartsWith("ShirtNumberSize")
                    || t.StartsWith("# Big shirt number") || t.StartsWith("# and how far right")) continue;
                if (t.StartsWith("Contract ends =")) continue;
                if (t.StartsWith("Wage =") && t.Contains("FullContract.Wage"))
                {
                    acc.Add("Contract = person.FullContract.Wage.DisplayValue + person.FullContract.EndDateDescription");
                    acc.Add("Transfer value = fm:value");
                    continue;
                }
                if (t.StartsWith("HideNation"))
                {
                    acc.Add(raw);
                    acc.Add("# FM's value/wage block (shown in the Club box instead, as Contract and Transfer value)");
                    acc.Add("HideValue = 1");
                    continue;
                }
                if (t.StartsWith("ShirtNumber ="))
                {
                    for (int k = Array.IndexOf(Default, "ShirtNumber = 1") - 1; k < Default.Length && !Default[k].StartsWith("# Widths"); k++) acc.Add(Default[k]);
                    continue;
                }
                acc.Add(raw);
            }
            File.WriteAllLines(Path, acc);
        }

        public static void Load()
        {
            try
            {
                // Fixes for a cfg written by 1.3/1.4, kept in place so own rows stay
                if (File.Exists(Path) && File.ReadAllText(Path).Contains("Version = 4"))
                {
                    var txt = File.ReadAllText(Path);
                    var fixedTxt = txt.Replace("ScoutedProConsList.ProsList.Count", "ScoutedProConsList.ProsCount")
                                      .Replace("ScoutedProConsList.ConsList.Count", "ScoutedProConsList.ConsCount")
                                      .Replace("[Coach report]", "[Coach report | 300]")
                                      .Replace("[Personal info]", "[Personal info | 240]");
                    if (!fixedTxt.Contains("ProsConsIconsOnly"))
                        fixedTxt = fixedTxt.Replace("ShirtNumber = ", "# Pros/cons in the header (skin): show only FM's icons, without the sentences (1 yes, 0 no)\r\nProsConsIconsOnly = 1\r\n# Morale face when FM has no icon for the word itself: word = face 1..5 (?)\r\nMoraleFaces = Perfect=5, Superb=5, Very Good=4, Good=4, Okay=3, Poor=2, Very Poor=1, Abysmal=1\r\nShirtNumber = ");
                    if (fixedTxt != txt) File.WriteAllText(Path, fixedTxt);
                }
                if (File.Exists(Path) && File.ReadAllText(Path).Contains("Version = 4")) Migrate5();
                // 1.9: flag, crest and league logo in the default rows
                if (File.Exists(Path))
                {
                    var txt = File.ReadAllText(Path);
                    var newTxt = txt.Replace("Nationality = person.NationalityText", "Nationality = fm:flag + person.NationalityText")
                                    .Replace("Club = person.Club.Name", "Club = fm:crest + person.Club.Name")
                                    .Replace("Division = person.Division.Name", "Division = fm:leaguelogo + person.Division.Name");
                    if (newTxt != txt) File.WriteAllText(Path, newTxt);
                }
                // 1.6's number was too thin and small: its defaults become 1.7's
                if (File.Exists(Path))
                {
                    var txt = File.ReadAllText(Path);
                    var newTxt = txt.Replace("ShirtNumberSize = 110", "ShirtNumberSize = 120").Replace("ShirtNumberSize = 140", "ShirtNumberSize = 120").Replace("CardWidth = 270", "CardWidth = 260").Replace("CardWidth = 320", "CardWidth = 260").Replace("ShirtNumberSize = 120", "ShirtNumberSize = 110").Replace("ShirtNumberOutline = 2\r", "ShirtNumberOutline = 4\r").Replace("ShirtNumberOutline = 2\n", "ShirtNumberOutline = 4\n");
                    if (newTxt != txt) File.WriteAllText(Path, newTxt);
                }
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
                    switch (k.ToLowerInvariant())
                    {
                        case "cardcolour":
                        case "cardcolor":
                            CardColour = ColorUtility.TryParseHtmlString(v, out var cc) ? cc : null;
                            continue;
                        case "proslabel": ProsLabel = v; continue;
                        case "conslabel": ConsLabel = v; continue;
                    }
                    if (k.ToLowerInvariant() == "moralefaces")
                    {
                        MoraleFaces.Clear();
                        foreach (var pair in v.Split(','))
                        {
                            var bits = pair.Split('=');
                            if (bits.Length == 2 && int.TryParse(bits[1].Trim(), out var face)) MoraleFaces[bits[0].Trim()] = Math.Clamp(face, 1, 5);
                        }
                        continue;
                    }
                    if (k.ToLowerInvariant() == "conditionlevels") { ConditionLevels = Floats(v, ConditionLevels); continue; }
                    if (k.ToLowerInvariant() == "sharpnesslevels") { SharpnessLevels = Floats(v, SharpnessLevels); continue; }
                    if (!float.TryParse(v.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var n)) continue;
                    switch (k.ToLowerInvariant())
                    {
                        case "on": On = n != 0; break;
                        case "hidename": HideName = n != 0; break;
                        case "hideclub": HideClub = n != 0; break;
                        case "hidenation": HideNation = n != 0; break;
                        case "rowheight": RowHeight = Math.Clamp(n, 14f, 60f); break;
                        case "colournumbers": ColourNumbers = n != 0; break;
                        case "ratinggreenfrom": RatingGreenFrom = n; break;
                        case "ratingredbelow": RatingRedBelow = n; break;
                        case "shirtnumber": ShirtNumber = n != 0; break;
                        case "prosconsiconsonly": ProsConsIconsOnly = n != 0; break;
                        case "hidevalue": HideValue = n != 0; break;
                        case "cardwidth": CardWidth = Math.Clamp(n, 120f, 600f); break;
                        case "shirtnumberoutline": ShirtNumberOutline = Math.Clamp(n, 0f, 10f); break;
                        case "coachpill": CoachPill = n != 0; break;
                        case "prosconswidth": ProsConsWidth = Math.Clamp(n, 100f, 1200f); break;
                        case "coachpillwidth": CoachPillWidth = Math.Clamp(n, 100f, 700f); break;
                        case "shirtnumbersize": ShirtNumberSize = Math.Clamp(n, 20f, 300f); break;
                        case "shirtnumberopacity": ShirtNumberOpacity = Math.Clamp(n, 0f, 1f); break;
                        case "shirtnumberleft": ShirtNumberLeft = Math.Clamp(n, -300f, 600f); break;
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
        private const string NumberMark = "pfm-shirt-number";
        private float next;
        private int errors, reported;
        private bool told, toldMissing, toldRight;
        private VisualElement last;

        internal class LiveItem { public SIText Source; public VisualElement Shown; public string Kind; public bool Sharpness; public string Class; public string Format; public string Word; public int Tries; }
        internal static readonly List<LiveItem> Live = new();

        /// <summary>Icons and percent numbers follow their hidden FM texts.</summary>
        [HideFromIl2Cpp]
        private static void UpdateLive()
        {
            for (int i = Live.Count - 1; i >= 0; i--)
            {
                var it = Live[i];
                if (it.Shown.panel == null) { Live.RemoveAt(i); continue; }
                var raw = Plain(it.Source.text);
                if (it.Kind == "count")
                {
                    var l = (Label)it.Shown;
                    var txt = raw.Length > 0 ? $"{it.Format} ({raw})" : it.Format;
                    if (l.text != txt) l.text = txt;
                    continue;
                }
                if (it.Kind == "grade")
                {
                    var l = (Label)it.Shown;
                    if (l.text != raw) l.text = raw;
                    l.style.display = raw.Length > 0 ? DisplayStyle.Flex : DisplayStyle.None;
                    continue;
                }
                if (it.Kind == "morale")
                {
                    // FM's word class first (like its Happiness tile); if FM has no icon for that word,
                    // its numbered face from the cfg list
                    if (raw != it.Word) { it.Word = raw; it.Tries = 0; SetClass(it, raw.Length == 0 ? null : "scaling-icons-morale-morale-" + raw.ToLowerInvariant().Replace(' ', '-')); continue; }
                    if (raw.Length == 0 || Drawn(it.Shown) || ++it.Tries != 3) continue;
                    int face = Settings.MoraleFaces.TryGetValue(raw, out var f) ? f : 3;
                    var faceCls = $"scaling-icons-morale-happiness-{face}-size-small-16px-filled-false";
                    SetClass(it, faceCls);
                    if (!toldMorale) { toldMorale = true; Plugin.L.LogInfo($"player header: FM has no morale icon class for \"{raw}\", using {faceCls}"); }
                    continue;
                }
                if (!float.TryParse(raw.Replace("%", "").Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var n))
                {
                    if (it.Kind == "percent") ((Label)it.Shown).text = raw;
                    continue;
                }
                if (it.Kind == "format")
                {
                    string txt;
                    try { txt = n.ToString(it.Format, CultureInfo.InvariantCulture); } catch { txt = raw; }
                    ((Label)it.Shown).text = txt;
                    continue;
                }
                if (it.Kind == "rating")
                {
                    var pill = (Label)it.Shown;
                    pill.text = n <= 0 ? "-" : n.ToString("0.00", CultureInfo.InvariantCulture);
                    var bg = n <= 0 ? new Color(0.35f, 0.36f, 0.40f)
                        : n >= Settings.RatingGreenFrom ? new Color(0.42f, 0.52f, 0.10f)
                        : n < Settings.RatingRedBelow ? new Color(0.70f, 0.22f, 0.22f)
                        : new Color(0.38f, 0.39f, 0.42f);
                    pill.style.backgroundColor = bg;
                    var edge = new Color(Math.Min(1f, bg.r + 0.25f), Math.Min(1f, bg.g + 0.25f), Math.Min(1f, bg.b + 0.25f));
                    pill.style.borderTopColor = pill.style.borderBottomColor = pill.style.borderLeftColor = pill.style.borderRightColor = edge;
                    continue;
                }
                if (n > 100f) n /= 100f;   // FM keeps some values as 0..10000
                if (it.Kind == "condition")
                    SetClass(it, $"scaling-icons-condition-level-{Settings.Level(n, Settings.ConditionLevels)}-size-small-16px");
                else if (it.Kind == "sharpness")
                    SetClass(it, $"scaling-icons-sharpness-sharpness-{Settings.Level(n, Settings.SharpnessLevels)}-size-small-16px");
                else
                {
                    var l = (Label)it.Shown;
                    l.text = Math.Round(n).ToString(CultureInfo.InvariantCulture) + "%";
                    if (Settings.ColourNumbers)
                    {
                        int lv = it.Sharpness
                            ? (int)Math.Ceiling(Settings.Level(n, Settings.SharpnessLevels) * 5f / (Settings.SharpnessLevels.Length + 1))
                            : Settings.Level(n, Settings.ConditionLevels);
                        l.style.color = Settings.LevelColours[Math.Clamp(lv, 1, 5) - 1];
                    }
                }
            }
        }

        /// <summary>
        /// A card in the club's colour behind FM's picture, like the target: it starts behind the face
        /// (not left of it), is shorter than the picture (the head stands out above it), has faint
        /// stripes and a shadow, and holds the big squad number on its right in the card's colour with
        /// a white outline. The picture is drawn over the card.
        /// </summary>
        [HideFromIl2Cpp]
        private static void AddNumber(VisualElement frame)
        {
            var fs = frame.style;
            fs.width = Settings.CardWidth;
            fs.marginLeft = 24f;
            fs.paddingLeft = 0f;
            fs.overflow = Overflow.Visible;
            fs.justifyContent = Justify.FlexStart;
            var colour = Settings.CardColour ?? new Color(0.12f, 0.36f, 0.29f);

            var shadow = new VisualElement { name = "pfm-card-shadow", pickingMode = PickingMode.Ignore };
            shadow.style.position = Position.Absolute;
            shadow.style.backgroundColor = new Color(0f, 0f, 0f, 0.38f);
            shadow.style.borderTopLeftRadius = shadow.style.borderTopRightRadius = shadow.style.borderBottomLeftRadius = shadow.style.borderBottomRightRadius = 12f;

            var card = new VisualElement { name = CardMark, pickingMode = PickingMode.Ignore };
            var cs = card.style;
            cs.position = Position.Absolute;
            cs.overflow = Overflow.Hidden;
            cs.backgroundColor = colour;
            cs.borderTopLeftRadius = cs.borderTopRightRadius = cs.borderBottomLeftRadius = cs.borderBottomRightRadius = 10f;
            for (int i = 0; i < 40; i++)
            {
                var line = new VisualElement { pickingMode = PickingMode.Ignore };
                line.style.position = Position.Absolute;
                line.style.left = 0; line.style.right = 0;
                line.style.top = i * 7f;
                line.style.height = 3f;
                line.style.backgroundColor = new Color(1f, 1f, 1f, 0.05f);
                card.Add(line);
            }
            var holder = new VisualElement { name = NumberMark, pickingMode = PickingMode.Ignore };
            var hs = holder.style;
            hs.position = Position.Absolute;
            hs.left = 0f; hs.right = 8f + Settings.ShirtNumberOutline; hs.top = 0; hs.bottom = 0;
            hs.alignItems = Align.FlexEnd;
            hs.justifyContent = Justify.Center;
            var t = Text("person.SquadNumberBlankIfInvalid");
            t.AddToClassList("fm-universe-132px");
            t.style.fontSize = Settings.ShirtNumberSize;
            t.style.unityTextAlign = TextAnchor.MiddleRight;
            t.style.paddingRight = Settings.ShirtNumberOutline + 2f;
            t.style.paddingLeft = Settings.ShirtNumberOutline + 6f;
            t.style.color = colour;
            t.style.unityTextOutlineWidth = Settings.ShirtNumberOutline;
            t.style.unityTextOutlineColor = Color.white;
            t.style.textShadow = new TextShadow { offset = new Vector2(2f, 3f), blurRadius = 4f, color = new Color(0f, 0f, 0f, 0.45f) };
            holder.Add(t);
            // Hidden texts with FM's club colour classes (fallback when the header has no gradient)
            var probe = new Label("0") { pickingMode = PickingMode.Ignore };
            probe.AddToClassList("fm-club-primary-color");
            probe.style.position = Position.Absolute; probe.style.opacity = 0; probe.style.width = 0; probe.style.height = 0;
            holder.Add(probe);
            var probe2 = new Label("0") { pickingMode = PickingMode.Ignore };
            probe2.AddToClassList("fm-club-secondary-color");
            probe2.style.position = Position.Absolute; probe2.style.opacity = 0; probe2.style.width = 0; probe2.style.height = 0;
            holder.Add(probe2);
            card.Add(holder);

            // Shadow, then card, then FM's picture (drawn last, over the card)
            frame.Insert(0, shadow);
            frame.Insert(1, card);
            BindableElementUtils.BindHierarchy(card);
            Shadows.Add((frame, card, shadow));
            if (Settings.CardColour == null) Cards.Add((frame, probe, probe2, t));
            if (!toldNumber) { toldNumber = true; Plugin.L.LogInfo("player header: picture card with the shirt number added"); }
        }

        private const string CardMark = "pfm-card";

        private static readonly List<(VisualElement frame, Label probe, Label probe2, SIText number)> Cards = new();
        private static readonly List<(VisualElement frame, VisualElement card, VisualElement shadow)> Shadows = new();

        /// <summary>FM's Actions button at the end of the top right line (stars, coach report), so all the
        /// player's info sits together on the left.</summary>
        [HideFromIl2Cpp]
        private static void ActionsToTop(VisualElement banner)
        {
            var line = First(banner, PillMark);
            var actions = First(banner, "FrameActions");
            if (line == null || actions == null || (actions.parent != null && actions.parent.Pointer == line.Pointer)) return;
            actions.RemoveFromHierarchy();
            actions.style.marginLeft = 16f;
            actions.style.alignSelf = Align.Center;
            line.Add(actions);
        }

        /// <summary>Card colour from FM's club colour class, when FM resolves it (not plain white).</summary>
        [HideFromIl2Cpp]
        private static void UpdateCards()
        {
            // The card follows FM's picture: from a third into it to the frame's right edge, from a
            // little below its top to its bottom
            for (int i = Shadows.Count - 1; i >= 0; i--)
            {
                var (frame, card, shadow) = Shadows[i];
                if (frame.panel == null) { Shadows.RemoveAt(i); continue; }
                VisualElement pic = null;
                // By name: each lookup gives a new wrapper, so != never matched our own elements
                for (int k = 0; k < frame.childCount; k++)
                    if (frame[k].name != CardMark && frame[k].name != "pfm-card-shadow") { pic = frame[k]; break; }
                if (pic == null || pic.worldBound.width < 1) continue;
                var f = frame.worldBound;
                var p = pic.worldBound;
                float left = p.xMin - f.xMin + p.width * 0.3f;
                float top = p.yMin - f.yMin + p.height * 0.14f;
                float bottom = p.yMax - f.yMin;
                float width = f.width - left;
                float height = bottom - top;
                if (width < 20 || height < 20) continue;
                // Always set (an absolute element reads NaN until placed, so a "changed?" test never fired)
                var cs = card.style;
                cs.left = left; cs.top = top; cs.width = width; cs.height = height;
                shadow.style.left = left + 3f; shadow.style.top = top + 6f;
                shadow.style.width = width + 2f; shadow.style.height = height + 2f;
            }
            for (int i = Cards.Count - 1; i >= 0; i--)
            {
                var (frame, probe, probe2, number) = Cards[i];
                if (frame.panel == null) { Cards.RemoveAt(i); continue; }
                // The club's two colours: the card takes the more colourful one (white or grey text
                // colours are no card colour); none colourful: the default card colour
                // FM's club-coloured header gradient (PlayerReportHeaderGradient) holds the club's colours
                var a = probe.resolvedStyle.color;
                var b2 = probe2.resolvedStyle.color;
                for (var p = frame.parent; p != null; p = p.parent)
                {
                    var g = p.TryCast<SIGradient>();
                    if (g == null) continue;
                    a = g.m_startColour; b2 = g.m_endColour;
                    break;
                }
                Color.RGBToHSV(a, out _, out var sa, out var va);
                Color.RGBToHSV(b2, out _, out var sb, out var vb);
                // The more colourful one; neither colourful (black and white clubs): the darker one
                var c = sb * vb > sa * va ? b2 : a;
                Color.RGBToHSV(c, out _, out var sc, out var vc);
                if (sc < 0.2f) { c = vb < va ? b2 : a; Color.RGBToHSV(c, out _, out sc, out vc); if (vc > 0.85f) c = new Color(0.12f, 0.12f, 0.14f); sc = 1f; vc = 1f; }
                if (!toldColours) { toldColours = true; Plugin.L.LogInfo($"player header: club colours #{ColorUtility.ToHtmlStringRGB(a)} and #{ColorUtility.ToHtmlStringRGB(b2)}"); }
                if (sc < 0.2f || vc < 0.1f) continue;
                var bg = new Color(c.r, c.g, c.b, 1f);
                var cardEl = Child(frame, CardMark);
                if (cardEl != null && cardEl.style.backgroundColor.value != bg)
                {
                    cardEl.style.backgroundColor = bg;
                    number.style.color = bg;
                    if (!toldCard) { toldCard = true; Plugin.L.LogInfo($"player header: club colour #{ColorUtility.ToHtmlStringRGB(bg)}"); }
                }
            }
        }
        private static bool toldCard, toldColours;

        /// <summary>Whether a style class gave the element an image (FM's icons are background or --unity-image).</summary>
        [HideFromIl2Cpp]
        private static bool Drawn(VisualElement e)
        {
            try
            {
                var img = e.TryCast<Image>();
                if (img != null && (img.image != null || img.sprite != null || img.vectorImage != null)) return true;
                var bg = e.resolvedStyle.backgroundImage;
                return bg.texture != null || bg.sprite != null || bg.vectorImage != null || bg.renderTexture != null;
            }
            catch { return true; }
        }

        /// <summary>The skin's pros/cons lists in the header: hide each row's sentence so only FM's icon is left.</summary>
        [HideFromIl2Cpp]
        private static void IconsOnly(VisualElement root)
        {
            foreach (var name in new[] { "pfm-pros-list", "pfm-cons-list" })
                foreach (var list in Find(root, name))
                {
                    // Every text in the list's rows (the sentence); the row's icon stays
                    var texts = new List<SIText>();
                    CollectAll(list, texts);
                    foreach (var te in texts)
                        if (te.style.display != DisplayStyle.None)
                        {
                            var row = te.parent;
                            if (row != null && !string.IsNullOrEmpty(te.text)) row.tooltip = te.text;
                            te.style.display = DisplayStyle.None;
                            if (!toldIcons) { toldIcons = true; Plugin.L.LogInfo("player header: pros/cons from the skin shown as icons only"); }
                        }
                }
        }

        [HideFromIl2Cpp]
        private static void CollectAll(VisualElement e, List<SIText> acc, int depth = 0)
        {
            var t = e.TryCast<SIText>();
            if (t != null) acc.Add(t);
            if (depth > 60) return;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) CollectAll(h[i], acc, depth + 1);
        }
        private static bool toldIcons;
        private const string ProsLabelMark = "pfm-proscons-label";
        private const string PillMark = "pfm-coach-pill";
        private static bool toldFmCell;

        /// <summary>"PROS (16)" / "CONS (5)" in front of the icons (in place of the thumbs) and a
        /// green or red tile behind each icon, like the target skin.</summary>
        [HideFromIl2Cpp]
        private static void ProsConsLook(VisualElement root)
        {
            foreach (var (rowName, listName, label, countPath, colour) in new[]
            {
                ("pfm-pros", "pfm-pros-list", Settings.ProsLabel, "person.ClubCoachReport.ScoutedProConsList.ProsCount", new Color(0.45f, 0.85f, 0.35f)),
                ("pfm-cons", "pfm-cons-list", Settings.ConsLabel, "person.ClubCoachReport.ScoutedProConsList.ConsCount", new Color(0.95f, 0.35f, 0.45f)),
            })
            {
                foreach (var row in Find(root, rowName))
                {
                    if (Child(row, ProsLabelMark) == null && row.childCount > 0)
                    {
                        row[0].style.display = DisplayStyle.None;   // FM's thumbs icon
                        var holder = new VisualElement { name = ProsLabelMark, pickingMode = PickingMode.Ignore };
                        holder.style.width = 90f;
                        holder.style.flexShrink = 0f;
                        var src = Text(countPath);
                        src.style.position = Position.Absolute; src.style.width = 0; src.style.height = 0;
                        src.style.opacity = 0; src.style.overflow = Overflow.Hidden;
                        holder.Add(src);
                        var shown = Label(label, Settings.FontSize, colour);
                        shown.style.unityFontStyleAndWeight = FontStyle.Bold;
                        holder.Add(shown);
                        row.Insert(0, holder);
                        BindableElementUtils.BindHierarchy(holder);
                        Live.Add(new LiveItem { Source = src, Shown = shown, Kind = "count", Format = label });
                    }
                    var more = Child(row, "pfm-more") as VisualElement;
                    if (more == null)
                    {
                        var m = Label("", Settings.FontSize, colour);
                        m.name = "pfm-more";
                        m.style.unityFontStyleAndWeight = FontStyle.Bold;
                        m.style.marginLeft = 6f;
                        m.pickingMode = PickingMode.Position;
                        row.Add(m);
                        more = m;
                    }
                    foreach (var list in Find(row, listName))
                    {
                        // A fixed width; icons that do not fit are cut off (hover one to read it)
                        list.style.maxWidth = Settings.ProsConsWidth;
                        list.style.width = Settings.ProsConsWidth;
                        list.style.overflow = Overflow.Hidden;
                        list.style.flexWrap = Wrap.NoWrap;
                        var images = new List<VisualElement>();
                        CollectImages(list, images);
                        // Icons cut off at the list's right edge: "+N" after the row
                        // FM only creates the icons that fit, so the total comes from our "PROS (14)" label
                        var lb = list.worldBound;
                        int shownIcons = 0;
                        foreach (var img in images) if (img.worldBound.width > 0 && img.worldBound.xMax <= lb.xMax + 1f) shownIcons++;
                        int total = 0;
                        var labelHolder = Child(row, ProsLabelMark);
                        if (labelHolder != null)
                            for (int k = 0; k < labelHolder.childCount; k++)
                            {
                                var lt = labelHolder[k].TryCast<Label>()?.text ?? "";
                                int open = lt.LastIndexOf('('), close = lt.LastIndexOf(')');
                                if (open >= 0 && close > open && int.TryParse(lt.Substring(open + 1, close - open - 1), out var n)) total = n;
                            }
                        int hidden = Math.Max(0, total - shownIcons);
                        var ml = more.TryCast<Label>();
                        if (ml != null)
                        {
                            var txt = hidden > 0 ? $"+{hidden}" : "";
                            if (ml.text != txt) ml.text = txt;
                            ml.tooltip = hidden > 0 ? $"{hidden} more not shown (ProsConsWidth in PlayerHeader.cfg)" : "";
                        }
                        foreach (var img in images)
                        {
                            var tile = img.parent;
                            if (tile == null || tile.ClassListContains("pfm-tile")) continue;
                            tile.AddToClassList("pfm-tile");
                            var ts = tile.style;
                            ts.backgroundColor = new Color(colour.r, colour.g, colour.b, 0.22f);
                            ts.borderTopLeftRadius = ts.borderTopRightRadius = ts.borderBottomLeftRadius = ts.borderBottomRightRadius = 4f;
                            ts.paddingLeft = ts.paddingRight = ts.paddingTop = ts.paddingBottom = 3f;
                            ts.marginRight = 4f;
                            img.style.marginRight = 0f;
                        }
                    }
                }
            }
        }

        [HideFromIl2Cpp]
        private static void CollectImages(VisualElement e, List<VisualElement> acc, int depth = 0)
        {
            if (e.TryCast<Image>() != null) { acc.Add(e); return; }
            if (depth > 40) return;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) CollectImages(h[i], acc, depth + 1);
        }

        /// <summary>The coach's recommendation as a pill beside FM's ability stars.</summary>
        [HideFromIl2Cpp]
        private static void AddCoachPill(VisualElement root)
        {
            foreach (var stars in Find(root, "AbilityStarRange"))
            {
                if (First(stars, PillMark) != null || stars.childCount == 0) continue;
                var fmCell = Child(stars, "pfm-coach-cell");
                // Stars and pill side by side, pros/cons (skin) under them
                var line = new VisualElement { name = PillMark, pickingMode = PickingMode.Ignore };
                line.style.flexDirection = FlexDirection.Row;
                line.style.alignItems = Align.FlexEnd;
                var starButton = stars[0];
                stars.Insert(0, line);
                starButton.RemoveFromHierarchy();
                line.Add(starButton);
                var col = new VisualElement { pickingMode = PickingMode.Ignore };
                col.style.marginLeft = 14f;
                col.style.alignItems = Align.FlexEnd;

                if (fmCell != null)
                {
                    // The skin's copy of FM's recommendation button: FM draws it and a click opens the report
                    fmCell.RemoveFromHierarchy();
                    fmCell.style.width = Settings.CoachPillWidth;
                    fmCell.style.marginLeft = 0;
                    col.Add(fmCell);
                    line.Add(col);
                    if (!toldFmCell) { toldFmCell = true; Plugin.L.LogInfo("player header: FM's recommendation button from the skin beside the stars"); }
                    continue;
                }
                var pill = new VisualElement { pickingMode = PickingMode.Position };
                var ps = pill.style;
                ps.flexDirection = FlexDirection.Row;
                ps.alignItems = Align.Center;
                ps.width = Settings.CoachPillWidth;
                ps.backgroundColor = new Color(1f, 1f, 1f, 0.08f);
                ps.borderTopLeftRadius = ps.borderTopRightRadius = ps.borderBottomLeftRadius = ps.borderBottomRightRadius = 6f;
                ps.borderTopWidth = ps.borderBottomWidth = ps.borderLeftWidth = ps.borderRightWidth = 1f;
                ps.borderTopColor = ps.borderBottomColor = ps.borderLeftColor = ps.borderRightColor = new Color(1f, 1f, 1f, 0.18f);
                ps.paddingLeft = 6f; ps.paddingRight = 8f; ps.paddingTop = 4f; ps.paddingBottom = 4f;
                var gradeSrc = Text("person.ClubCoachReport.ScoutedGradeInfo.Grade");
                gradeSrc.style.position = Position.Absolute; gradeSrc.style.width = 0; gradeSrc.style.height = 0;
                gradeSrc.style.opacity = 0; gradeSrc.style.overflow = Overflow.Hidden;
                pill.Add(gradeSrc);
                var badge = Label("", Settings.FontSize - 1f, new Color(0.08f, 0.10f, 0.12f));
                var bs = badge.style;
                bs.unityFontStyleAndWeight = FontStyle.Bold;
                bs.unityTextAlign = TextAnchor.MiddleCenter;
                bs.minWidth = 22f; bs.height = 22f;
                bs.paddingLeft = 4f; bs.paddingRight = 4f;
                bs.borderTopLeftRadius = bs.borderTopRightRadius = bs.borderBottomLeftRadius = bs.borderBottomRightRadius = 11f;
                bs.backgroundColor = new Color(0.62f, 0.85f, 0.25f);
                bs.marginRight = 8f;
                pill.Add(badge);
                Live.Add(new LiveItem { Source = gradeSrc, Shown = badge, Kind = "grade" });
                var text = Text("person.ClubCoachReport.ScoutedGradeInfo.GradeString");
                text.pickingMode = PickingMode.Position;
                text.style.fontSize = Settings.FontSize;
                text.style.flexShrink = 1f;
                text.style.flexGrow = 1f;
                pill.Add(text);
                col.Add(pill);
                line.Add(col);
                BindableElementUtils.BindHierarchy(col);
            }
        }

        [HideFromIl2Cpp]
        private static void SetClass(LiveItem it, string cls)
        {
            if (it.Class == cls) return;
            if (it.Class != null) it.Shown.RemoveFromClassList(it.Class);
            if (cls != null) it.Shown.AddToClassList(cls);
            it.Class = cls;
        }

        [HideFromIl2Cpp]
        private static string Plain(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            var sb = new System.Text.StringBuilder();
            bool tag = false;
            foreach (var c in s)
            {
                if (c == '<') { tag = true; continue; }
                if (c == '>') { tag = false; continue; }
                if (!tag) sb.Append(c);
            }
            return sb.ToString().Trim();
        }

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
                    if (Settings.ProsConsIconsOnly) { IconsOnly(root); ProsConsLook(root); }
                    if (Settings.CoachPill) AddCoachPill(root);
                    if (Settings.ShirtNumber)
                        foreach (var frame in Find(root, "PersonPictureFrame"))
                            if (Child(frame, CardMark) == null) AddNumber(frame);
                    foreach (var banner in banners)
                    {
                        var have = Child(banner, Mark);
                        if (have != null) { Report(have); ActionsToTop(banner); continue; }
                        // FM's banner: [0] name/position/age, [1] status flags + Actions, [2] club | nation | value | scouting
                        var nameFrame = banner.childCount > 0 ? banner[0] : null;
                        var actions = banner.childCount > 1 ? banner[1] : null;
                        var right = banner.childCount > 2 ? banner[2] : null;
                        var age = nameFrame != null ? First(nameFrame, "data_display-cell-standard-regular-2") : null;
                        // FM's transfer value button sits in a remapper with the wage text: keep only the button
                        VisualElement value = null;
                        if (right != null)
                        {
                            var buttons = new List<VisualElement>();
                            FindClass(right, "data-display-data_display-cell-icon-string-transfer-value", buttons);
                            if (buttons.Count > 0 && buttons[0].parent != null)
                            {
                                value = buttons[0].parent;
                                for (int i = 0; i < value.childCount; i++)
                                    if (value[i] != buttons[0]) value[i].style.display = DisplayStyle.None;
                            }
                        }
                        var boxes = Build(age, value, banner);
                        banner.Insert(Math.Min(1, banner.childCount), boxes);
                        BindableElementUtils.BindHierarchy(boxes);
                        if (Settings.HideName && nameFrame != null) nameFrame.style.display = DisplayStyle.None;
                        if (actions != null) actions.style.flexShrink = 0f;
                        if (right != null && right.childCount >= 8)
                        {
                            // divider, club, divider, nation, divider, value/contract, divider, scouting
                            if (Settings.HideClub) { right[0].style.display = DisplayStyle.None; right[1].style.display = DisplayStyle.None; }
                            if (Settings.HideNation) { right[2].style.display = DisplayStyle.None; right[3].style.display = DisplayStyle.None; }
                            if (Settings.HideValue) { right[4].style.display = DisplayStyle.None; right[5].style.display = DisplayStyle.None; }
                        }
                        else if (!toldRight) { toldRight = true; Plugin.L.LogInfo($"player header: FM's right part has {right?.childCount ?? 0} parts, not hiding club/nation; " + (right != null ? Names(right) : "")); }
                        last = boxes;
                        if (!told) { told = true; Plugin.L.LogInfo($"player header: boxes added to the player page header ({Settings.Boxes.Count})"); }
                    }
                }
                UpdateLive();
                UpdateCards();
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
        private static bool toldPanels, toldRoots, toldNumber, toldMorale;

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
        private static VisualElement Build(VisualElement fmAge, VisualElement fmValue, VisualElement banner)
        {
            var wrap = new VisualElement { name = Mark, pickingMode = PickingMode.Ignore };
            wrap.style.flexDirection = FlexDirection.Row;
            wrap.style.alignItems = Align.FlexStart;
            wrap.style.flexShrink = 1f;
            wrap.style.marginRight = 16f;
            foreach (var (fullTitle, rows) in Settings.Boxes)
            {
                var title = fullTitle;
                float valueWidth = Settings.ValueWidth;
                int bar = fullTitle.IndexOf('|');
                if (bar >= 0)
                {
                    title = fullTitle.Substring(0, bar).Trim();
                    if (float.TryParse(fullTitle.Substring(bar + 1).Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var w)) valueWidth = Math.Clamp(w, 40f, 900f);
                }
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
                    cell.style.width = valueWidth;
                    cell.style.flexDirection = FlexDirection.Row;
                    cell.style.justifyContent = Justify.FlexEnd;
                    cell.style.alignItems = Align.Center;
                    cell.style.overflow = Overflow.Hidden;
                    if (path.Trim().ToLowerInvariant() == "fm:value" && fmValue != null)
                    {
                        // FM's own transfer value button (its remapper comes along, so it keeps its data)
                        fmValue.RemoveFromHierarchy();
                        cell.Add(fmValue);
                    }
                    else if (path.Trim().ToLowerInvariant() == "fm:age" && fmAge != null)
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
                            var low = p.ToLowerInvariant();
                            if (low == "fm:age") p = "person.Age";
                            if (low.StartsWith("fm:") && low != "fm:age")
                            {
                                // An FM icon the header skin puts in the banner (pfm-flag, pfm-crest, pfm-leaguelogo)
                                var icon = First(banner, "pfm-" + low.Substring(3));
                                if (icon != null)
                                {
                                    icon.RemoveFromHierarchy();
                                    // Fixed size: FM's icons can stretch (the league logo pushed its name out)
                                    float size = Settings.RowHeight - 4f;
                                    icon.style.flexShrink = 0f;
                                    icon.style.flexGrow = 0f;
                                    icon.style.justifyContent = Justify.Center;
                                    icon.style.alignItems = Align.Center;
                                    icon.style.width = size; icon.style.height = size;
                                    icon.style.maxWidth = size; icon.style.maxHeight = size;
                                    icon.style.overflow = Overflow.Hidden;
                                    if (cell.childCount > 0) icon.style.marginLeft = 6f;
                                    cell.Add(icon);
                                }
                                continue;
                            }
                            VisualElement v;
                            string fmt = null;
                            int colon = p.IndexOf(':');
                            if (colon > 0 && !low.StartsWith("icon:") && !low.StartsWith("rating:")) { fmt = p.Substring(colon + 1).Trim(); p = p.Substring(0, colon).Trim(); }
                            if (low.StartsWith("icon:") || low.StartsWith("rating:") || p.EndsWith("%") || fmt != null)
                            {
                                // A hidden FM text gives the value; the shown icon/number is set from it each tick
                                var kind = low.StartsWith("icon:") ? low.Substring(5).Trim()
                                    : low.StartsWith("rating:") ? "rating"
                                    : fmt != null ? "format" : "percent";
                                var src = Text(kind switch
                                {
                                    "morale" => "person.MoraleString",
                                    "condition" => "person.Condition",
                                    "sharpness" => "person.Sharpness",
                                    "rating" => p.Substring(7).Trim(),
                                    "format" => p,
                                    _ => p.Substring(0, p.Length - 1).Trim(),
                                });
                                src.style.position = Position.Absolute; src.style.width = 0; src.style.height = 0;
                                src.style.opacity = 0; src.style.overflow = Overflow.Hidden;
                                cell.Add(src);
                                if (kind == "rating")
                                {
                                    var pill = Label("", Settings.FontSize, Color.white);
                                    var ps = pill.style;
                                    ps.unityFontStyleAndWeight = FontStyle.Bold;
                                    ps.unityTextAlign = TextAnchor.MiddleCenter;
                                    ps.minWidth = 44f;
                                    ps.paddingLeft = 6f; ps.paddingRight = 6f; ps.paddingTop = 0f; ps.paddingBottom = 0f;
                                    ps.borderTopLeftRadius = ps.borderTopRightRadius = ps.borderBottomLeftRadius = ps.borderBottomRightRadius = 9f;
                                    ps.borderTopWidth = ps.borderBottomWidth = ps.borderLeftWidth = ps.borderRightWidth = 1f;
                                    v = pill;
                                }
                                else if (kind == "percent" || kind == "format")
                                {
                                    var num = Label("", Settings.FontSize, Color.white);
                                    num.style.unityFontStyleAndWeight = FontStyle.Bold;
                                    v = num;
                                }
                                else
                                {
                                    // FM's morale faces are image classes (--unity-image), so an Image; the others are backgrounds
                                    v = kind == "morale" ? new Image { pickingMode = PickingMode.Ignore } : new VisualElement { pickingMode = PickingMode.Ignore };
                                    v.style.width = 16f; v.style.height = 16f; v.style.flexShrink = 0f;
                                }
                                Live.Add(new LiveItem { Source = src, Shown = v, Kind = kind, Format = fmt, Sharpness = low.Contains("sharp") || p.ToLowerInvariant().Contains("sharp") });
                            }
                            else
                            {
                                var t = Text(p);
                                t.pickingMode = PickingMode.Position;   // so FM's tooltip shows on hover
                                t.style.fontSize = Settings.FontSize;
                                t.style.unityTextAlign = TextAnchor.MiddleRight;
                                v = t;
                            }
                            if (cell.childCount > 0) v.style.marginLeft = 6f;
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
            t.DisplayTooltipWhenElided = true;   // FM's own tooltip with the full text when it does not fit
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
