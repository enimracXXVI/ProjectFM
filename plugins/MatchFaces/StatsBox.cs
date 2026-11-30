using System;
using System.Collections.Generic;
using SI.Bindable;
using UnityEngine;
using UnityEngine.UIElements;

namespace ProjectFM.MatchFaces
{
    /// <summary>
    /// When FM's player menu opens over the match squad bar, a box with that player's live match
    /// stats is shown beside the menu. The box lives inside the clicked player's block (so it is
    /// fed by FM's match player "playerinfo" and its stats "playerinfo.Stats") and is placed next
    /// to the menu; the bar's containers are told not to clip it.
    /// </summary>
    internal static class StatsBox
    {
        private const string Mark = "pfm-match-stats";

        private static readonly (string title, (string label, string path, string path2)[] rows)[] Sections =
        {
            ("Passing", new[]
            {
                ("Passes", "playerinfo.Stats.PassCompleted", "playerinfo.Stats.PassAttempts"),
                ("Pass %", "playerinfo.Stats.PassCompletionPercentage", (string)null),
                ("Key passes", "playerinfo.Stats.KeyPasses", (string)null),
                ("Progressive", "playerinfo.Stats.ProgressivePasses", (string)null),
            }),
            ("Creation", new[]
            {
                ("Chances", "playerinfo.Stats.ChancesCreated", (string)null),
                ("Clear-cut", "playerinfo.Stats.ClearCutChances", (string)null),
                ("xA", "playerinfo.Stats.ExpectedAssists", (string)null),
                ("Dribbles", "playerinfo.Stats.DribblesMade", (string)null),
            }),
            ("Defending", new[]
            {
                ("Tackles", "playerinfo.Stats.TackleCompleted", "playerinfo.Stats.TackleAttempts"),
                ("Interceptions", "playerinfo.Stats.Interceptions", (string)null),
                ("Headers", "playerinfo.Stats.HeaderCompleted", "playerinfo.Stats.HeaderAttempts"),
                ("Poss. won / lost", "playerinfo.Stats.PossessionWon", "playerinfo.Stats.PossessionLost"),
            }),
            ("Shooting", new[]
            {
                ("Goals", "playerinfo.Goals", (string)null),
                ("Shots / on target", "playerinfo.Stats.ShotAttempts", "playerinfo.Stats.ShotsOnTarget"),
                ("xG", "playerinfo.Stats.ExpectedGoals", (string)null),
                ("Assists", "playerinfo.Assists", (string)null),
            }),
            ("Physical", new[]
            {
                ("Distance", "playerinfo.Stats.DistanceRan", (string)null),
                ("Sprints", "playerinfo.Stats.Sprints", (string)null),
                ("Fouls made", "playerinfo.Stats.FoulsMade", (string)null),
                ("Fouls won", "playerinfo.Stats.FoulsAgainst", (string)null),
            }),
        };

        private const string SourceMark = "pfm-match-stats-source";
        private const string NameMark = "pfm-match-stats-name";
        private static VisualElement box;              // the visible box, on FM's top layer
        private static readonly List<Label> shown = new();
        private static bool toldOpen;
        private static Rect menuRect;
        private static VisualElement menuList;
        private static int misses;
        private static bool toldMiss, toldUnused;

        private static VisualElement Up(VisualElement e, string cls)
        {
            for (var p = e; p != null; p = p.parent) if (p.ClassListContains(cls)) return p;
            return null;
        }

        public static void Tick()
        {
            var menu = OpenPlayerMenu();
            if (menu == null) { Hide(); return; }
            var block = ClickedBlock(menu);
            if (block == null) { Hide(); return; }
            // Hidden texts inside the clicked player's block read FM's live values for him
            var source = Child(block, SourceMark) ?? BuildSource(block);
            var texts = new List<TextElement>();
            Collect(source, texts);
            // With the heatmap skin: one box, FM's menu widened to hold options | maps | stats (FM's
            // menu clips what lies outside it). Without: the stats box beside the menu
            var layer = menu.parent;
            var maps = VisibleMaps(menu);
            bool combined = Settings.Heatmap && maps.Count > 0;
            var host = combined ? menu : layer;
            if (box == null || !Same(box.parent, host))
            {
                box?.RemoveFromHierarchy();
                box = BuildShown();
                host.Add(box);
            }
            // Unused subs: no rating yet, nothing to show (unless the cfg says so)
            if (!Settings.StatsBoxUnused && texts.Count > 1 && !(double.TryParse((texts[1].text ?? "").Replace(',', '.'),
                    System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var rating) && rating > 0))
            {
                if (box != null) box.style.display = DisplayStyle.None;
                if (!toldUnused) { toldUnused = true; Plugin.L.LogInfo($"match faces: no box for {texts[0].text} (rating \"{texts[1].text}\", StatsBoxUnused = 0)"); }
                return;
            }
            var paths = new List<string>(Paths());
            for (int i = 0; i < shown.Count && i < texts.Count; i++)
            {
                var v = Format(i < paths.Count ? paths[i] : "", texts[i].text ?? "");
                if (shown[i].text != v) shown[i].text = v;
            }
            box.style.display = DisplayStyle.Flex;
            if (combined) Combine(menu, maps[0], box);
            else Place(box, menu);
            if (!toldProbe && texts.Count >= paths.Count + Probes.Length && texts[1].text is { Length: > 0 })
            {
                toldProbe = true;
                var parts = new List<string>();
                for (int i = 0; i < Probes.Length; i++) parts.Add($"{Probes[i]} = \"{texts[paths.Count + i].text}\"");
                Plugin.L.LogInfo("match faces: heatmap probe " + string.Join(", ", parts));
            }
            if (!toldOpen && texts.Count > 0) { toldOpen = true; Plugin.L.LogInfo($"match faces: stats box shown beside FM's menu ({texts.Count} values, menu at {menu.worldBound})"); }
        }

        /// <summary>FM gives raw numbers (6.69999980926514): rating and distance to one decimal, xG/xA to two, % whole.</summary>
        /// <summary>FM's names come wrapped in rich text tags (&lt;color&gt;&lt;link&gt;&lt;style&gt;): keep the plain text.</summary>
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
            return sb.ToString().Replace('…', ' ').Trim();
        }

        private static string Format(string path, string raw)
        {
            if (!double.TryParse(raw.Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n)) return raw;
            var inv = System.Globalization.CultureInfo.InvariantCulture;
            if (path.EndsWith("MatchRating")) return n <= 0 ? "-" : n.ToString("0.0", inv);
            if (path.EndsWith("DistanceRan")) return n.ToString("0.0", inv);
            if (path.EndsWith("ExpectedGoals") || path.EndsWith("ExpectedAssists")) return n.ToString("0.00", inv);
            if (path.EndsWith("Percentage")) return Math.Round(n).ToString(inv) + "%";
            if (Math.Abs(n - Math.Round(n)) < 0.0001) return Math.Round(n).ToString(inv);
            return n.ToString("0.##", inv);
        }

        private static void Hide()
        {
            if (box != null) box.style.display = DisplayStyle.None;
        }

        private static void Collect(VisualElement e, List<TextElement> acc)
        {
            var t = e.TryCast<SIText>();
            if (t != null) { acc.Add(t); return; }
            for (int i = 0; i < e.childCount; i++) Collect(e[i], acc);
        }

        /// <summary>FM's floating player menu (it starts with the player's picture row).</summary>
        private static VisualElement OpenPlayerMenu()
        {
            foreach (var doc in UnityEngine.Object.FindObjectsOfType<UIDocument>())
            {
                var root = doc.rootVisualElement;
                if (root == null) continue;
                foreach (var f in Find(root, "floating-element-root"))
                {
                    if (f.resolvedStyle.display == DisplayStyle.None) continue;
                    for (int i = 0; i < f.childCount; i++)
                    {
                        var frame = f[i];
                        if (frame.name == Mark) continue;
                        var icons = Find(frame, "PlayerIcon");
                        if (icons.Count == 0) continue;
                        // The menu's visible list (the frame itself can be a zero-size anchor)
                        var list = Up(icons[0], "si-dropdown__binding-root") ?? Up(icons[0], "streamed-list-view") ?? frame;
                        menuRect = list.worldBound;
                        menuList = list;
                        if (menuRect.width < 10) menuRect = frame.worldBound;
                        return frame;
                    }
                }
            }
            return null;
        }

        /// <summary>The squad bar block the menu was opened from (FM opens it just above, lined up).</summary>
        private static VisualElement ClickedBlock(VisualElement menu)
        {
            // FM's menu starts with the player's full name: find the bar block of that player
            var menuTexts = new List<TextElement>();
            Collect(menu, menuTexts);
            var names = new List<string>();
            foreach (var t in menuTexts) { var x = Plain(t.text); if (x.Length > 1) names.Add(x); }
            VisualElement byName = null;
            var seen = new List<string>();
            foreach (var doc in UnityEngine.Object.FindObjectsOfType<UIDocument>())
            {
                var root = doc.rootVisualElement;
                if (root == null) continue;
                foreach (var b in Find(root, "BindingRoot_SquadOverviewPlayerBlock"))
                {
                    if (b.worldBound.width < 5) continue;
                    var tagEl = Child(b, NameMark);
                    if (tagEl == null)
                    {
                        // A hidden holder with the name text inside, bound like the stats source (which works)
                        var holder = new VisualElement { name = NameMark, pickingMode = PickingMode.Ignore };
                        holder.style.position = Position.Absolute; holder.style.width = 0; holder.style.height = 0;
                        holder.style.opacity = 0; holder.style.overflow = Overflow.Hidden;
                        holder.Add(Text("playerinfo.person.Name", "body-sm", false));
                        b.Add(holder);
                        BindableElementUtils.BindHierarchy(holder);
                        continue;
                    }
                    var tags = new List<TextElement>();
                    Collect(tagEl, tags);
                    if (tags.Count == 0) continue;
                    var tag = tags[0];
                    var n = Plain(tag.text);
                    if (seen.Count < 30) seen.Add(n);
                    if (n.Length < 2) continue;
                    foreach (var x in names)
                        if (x == n) { misses = 0; return b; }
                        else if (byName == null && x.Length > 3 && (x.StartsWith(n) || n.StartsWith(x))) byName = b;
                }
            }
            if (byName != null) { misses = 0; return byName; }
            if (names.Count > 0)
            {
                // No guessing: a wrong player is worse than no box
                if (++misses >= 4 && !toldMiss) { toldMiss = true; Plugin.L.LogInfo($"match faces: menu names [{string.Join(" | ", names)}] not found in the bar [{string.Join(" | ", seen)}]"); }
                return null;
            }
            var m = menuRect;
            VisualElement best = null;
            float bestD = float.MaxValue;
            foreach (var doc in UnityEngine.Object.FindObjectsOfType<UIDocument>())
            {
                var root = doc.rootVisualElement;
                if (root == null) continue;
                foreach (var b in Find(root, "BindingRoot_SquadOverviewPlayerBlock"))
                {
                    var r = b.worldBound;
                    if (r.width < 5) continue;
                    float d = Mathf.Abs(r.center.x - m.center.x) + Mathf.Abs(r.yMin - m.yMax) * 2f;
                    if (d < bestD) { bestD = d; best = b; }
                }
            }
            return best;
        }

        private static readonly string[] Probes =
        {
            "team.HeatMap", "team.HeatMap.HeatMapXResolution", "team.HeatMap.HeatMapYResolution", "team.HeatMap.HeatMapSubjectPlayer",
            "team.HeatMapDefaultPlayer", "team.HeatMapPlayerList", "playerinfo.HeatMap", "playerinfo.person.HeatMap",
            "fixture.HomeHeatMap", "match.HomeHeatMap", "playerinfo.Fixture", "team.Name",
        };
        private static bool toldProbe;

        private static IEnumerable<string> Paths()
        {
            yield return "playerinfo.person.Name";
            yield return "playerinfo.MatchRating";
            yield return "playerinfo.Condition";
            foreach (var (_, rows) in Sections)
                foreach (var (_, path, path2) in rows) { yield return path; if (path2 != null) yield return path2; }
        }

        private static VisualElement BuildSource(VisualElement block)
        {
            var src = new VisualElement { name = SourceMark, pickingMode = PickingMode.Ignore };
            var st = src.style;
            st.position = Position.Absolute;
            st.width = 0; st.height = 0; st.opacity = 0; st.overflow = Overflow.Hidden;
            foreach (var p in Paths()) src.Add(Text(p, "body-sm", false));
            // Heatmap probe (log only): which heatmap data the bar block can reach, for the next step
            foreach (var p in Probes) src.Add(Text(p, "body-sm", false));
            block.Add(src);
            BindableElementUtils.BindHierarchy(src);
            return src;
        }

        private static VisualElement BuildShown()
        {
            shown.Clear();
            var outer = new VisualElement { name = Mark, pickingMode = PickingMode.Ignore };
            var st = outer.style;
            st.position = Position.Absolute;
            st.flexDirection = FlexDirection.Row;
            st.backgroundColor = new Color(0.13f, 0.14f, 0.17f, 0.97f);
            st.borderTopLeftRadius = 6; st.borderTopRightRadius = 6; st.borderBottomLeftRadius = 6; st.borderBottomRightRadius = 6;
            st.paddingLeft = 10; st.paddingRight = 10; st.paddingTop = 8; st.paddingBottom = 8;
            var b = new StyleColor(new Color(1, 1, 1, 0.12f));
            st.borderTopColor = b; st.borderBottomColor = b; st.borderLeftColor = b; st.borderRightColor = b;
            st.borderTopWidth = 1; st.borderBottomWidth = 1; st.borderLeftWidth = 1; st.borderRightWidth = 1;

            // Left: places for FM's two heatmaps (the skin draws them in FM's menu; they are laid over these)
            heatCol = new VisualElement { pickingMode = PickingMode.Ignore };
            heatCol.style.flexDirection = FlexDirection.Row;
            heatCol.style.marginRight = 14;
            heatSlots.Clear();
            foreach (var text in new[] { "In possession", "Out of possession" })
            {
                var c = new VisualElement { pickingMode = PickingMode.Ignore };
                c.style.marginRight = 10;
                var ht = Label(text, 12);
                ht.style.unityFontStyleAndWeight = FontStyle.Bold;
                ht.style.color = new Color(0.85f, 0.88f, 0.93f);
                ht.style.marginBottom = 4;
                c.Add(ht);
                var slot = new VisualElement { pickingMode = PickingMode.Ignore };
                slot.style.width = Settings.HeatmapWidth;
                slot.style.height = Settings.HeatmapHeight;
                c.Add(slot);
                heatSlots.Add(slot);
                heatCol.Add(c);
            }
            heatCol.style.display = DisplayStyle.None;   // shown once the skin's heatmaps are there
            outer.Add(heatCol);
            var bx = new VisualElement { pickingMode = PickingMode.Ignore };
            outer.Add(bx);
            var head = Row();
            head.style.justifyContent = Justify.SpaceBetween;
            head.style.marginBottom = 4;
            var name = Value(14, true);
            name.style.display = DisplayStyle.None;   // FM's menu shows the name already
            head.Add(name);
            head.style.justifyContent = Justify.FlexEnd;
            var right = Row();
            var lr = Label("Rating", 12); lr.style.marginRight = 4; right.Add(lr);
            right.Add(Value(13, true));
            var lc = Label("Con", 12); lc.style.marginLeft = 12; lc.style.marginRight = 4; right.Add(lc);
            right.Add(Value(13, true));
            head.Add(right);
            bx.Add(head);

            // Two columns, like the target: Passing and Defending (and Physical) | Creation and Shooting
            var cols = Row();
            cols.style.alignItems = Align.FlexStart;
            var col1 = new VisualElement { pickingMode = PickingMode.Ignore };
            var col2 = new VisualElement { pickingMode = PickingMode.Ignore };
            var col3 = new VisualElement { pickingMode = PickingMode.Ignore };
            col1.style.width = 180; col2.style.width = 180; col3.style.width = 150;
            col2.style.marginLeft = 14; col3.style.marginLeft = 14;
            cols.Add(col1); cols.Add(col2); cols.Add(col3);
            bx.Add(cols);
            foreach (var (title, rows) in Sections)
            {
                var col = title == "Creation" || title == "Shooting" ? col2 : title == "Physical" ? col3 : col1;
                var t = Label(title, 12);
                t.style.unityFontStyleAndWeight = FontStyle.Bold;
                t.style.color = new Color(0.85f, 0.88f, 0.93f);
                t.style.marginTop = 2;
                t.style.marginBottom = 0;
                col.Add(t);
                foreach (var (label, path, path2) in rows)
                {
                    var r = Row();
                    r.style.justifyContent = Justify.SpaceBetween;
                    r.style.borderBottomWidth = 1;
                    r.style.borderBottomColor = new Color(1, 1, 1, 0.06f);
                    r.style.paddingTop = 0; r.style.paddingBottom = 0;
                    r.style.height = 22;
                    r.Add(Label(label, 12));
                    var v = Row();
                    v.Add(Value(12, false));
                    if (path2 != null) { var sl = Label("/", 12); sl.style.marginLeft = 4; sl.style.marginRight = 4; v.Add(sl); v.Add(Value(12, false)); }
                    r.Add(v);
                    col.Add(r);
                }
            }
            return outer;
        }

        private static VisualElement heatCol, heatSlot;
        private static bool toldHeat, toldNoHeat;
        private static int heatTicks;

        /// <summary>
        /// The skin puts FM's heatmap (pfm-heatmap) into every row of FM's player menu, where FM
        /// knows the match and the player. One of them is laid over the box's heat map place; the
        /// others are hidden. Without the skin the heat map column stays hidden.
        /// </summary>
        private static List<VisualElement> VisibleMaps(VisualElement menu)
        {
            var maps = new List<VisualElement>();
            foreach (var m in Find(menu, "pfm-heatmap"))
                if (m.parent != null && m.parent.resolvedStyle.display != DisplayStyle.None) maps.Add(m);
            if (maps.Count == 0 && Settings.Heatmap && !toldNoHeat && Find(menu, "pfm-heatmap").Count == 0)
            {
                toldNoHeat = true;
                Plugin.L.LogInfo("match faces: no heatmap in FM's menu (the ProjectFM heatmap skin is not installed)");
            }
            return maps;
        }

        private static VisualElement measured;
        private static float rowsW0, rowsH0;

        /// <summary>
        /// One box like the target: FM's menu is made wider and taller (grown upwards) and holds the
        /// options (at their own width plus some room), FM's two heatmaps (drawn by the skin in the
        /// player row, laid out here) and the stats box. Measured once per menu, before changing it.
        /// </summary>
        private static void Combine(VisualElement menu, VisualElement map, VisualElement bx)
        {
            if (heatCol != null) heatCol.style.display = DisplayStyle.None;
            var list = Up(map, "si-dropdown__binding-root") ?? menuList ?? menu;
            if (!Same(measured, menu))
            {
                var b0 = list.worldBound;
                if (b0.width < 50 || b0.width > 700 || b0.height < 50 || b0.height > 900) return;   // not laid out yet
                measured = menu; rowsW0 = b0.width; rowsH0 = b0.height;
                Plugin.L.LogInfo($"match faces: FM's menu {rowsW0:0} x {rowsH0:0} px, made one box with the heatmaps and stats");
            }
            float rowsW = rowsW0 + Settings.MenuExtraWidth;
            float tall = Mathf.Max(rowsH0, Settings.MenuHeight);
            float mapH = Mathf.Min(Settings.HeatmapHeight, tall - 44f);
            float mapW = Mathf.Min(Settings.HeatmapWidth, mapH * 0.66f);
            float mapsW = 2f * mapW + 36f;
            float statsW = bx.resolvedStyle.width > 1 ? bx.resolvedStyle.width : 600f;
            float wide = rowsW + mapsW + statsW;

            foreach (var e in new[] { menu, list }) { e.style.minWidth = wide; e.style.minHeight = tall; }
            foreach (var sv in FindClassAll(menu, "unity-scroll-view"))
            {
                sv.style.minWidth = wide; sv.style.minHeight = tall;
                var scroll = sv.TryCast<ScrollView>();
                if (scroll != null) { scroll.verticalScrollerVisibility = ScrollerVisibility.Hidden; scroll.horizontalScrollerVisibility = ScrollerVisibility.Hidden; }
            }
            foreach (var cc in FindClassAll(menu, "unity-scroll-view__content-container"))
            {
                cc.style.minWidth = wide;
                for (int i = 0; i < cc.childCount; i++) { cc[i].style.width = rowsW; cc[i].style.maxWidth = rowsW; }
            }
            // Grown upwards, so the box stays above the squad bar
            menu.style.translate = new Translate(0, -(tall - rowsH0));

            var lb = list.worldBound;
            var fb = menu.worldBound;
            float lx = lb.xMin - fb.xMin, ly = lb.yMin - fb.yMin;
            // The maps, with their titles, after the options
            var mc = map.style;
            mc.position = Position.Absolute; mc.left = 0; mc.top = 0; mc.width = 0; mc.height = 0; mc.overflow = Overflow.Visible;
            for (var p = map.parent; p != null && !Same(p, menu.parent); p = p.parent) p.style.overflow = Overflow.Visible;
            foreach (var (mapName, title, i) in new[] { ("pfm-hm-map-ip", "In possession", 0), ("pfm-hm-map-oop", "Out of possession", 1) })
            {
                float x = rowsW + 12f + i * (mapW + 12f);
                var t = Child(menu, "pfm-heat-title-" + i);
                if (t == null)
                {
                    var l = Label(title, 12);
                    l.name = "pfm-heat-title-" + i;
                    l.style.unityFontStyleAndWeight = FontStyle.Bold;
                    l.style.color = new Color(0.85f, 0.88f, 0.93f);
                    l.style.position = Position.Absolute;
                    menu.Add(l);
                    t = l;
                }
                t.style.left = lx + x; t.style.top = ly + 10f;
                foreach (var m in Find(map, mapName))
                {
                    if (m.parent == null) continue;
                    var st = m.style;
                    st.position = Position.Absolute;
                    st.width = mapW; st.height = mapH;
                    var po = m.parent.worldBound;
                    st.left = lb.xMin + x - po.xMin;
                    st.top = lb.yMin + 32f - po.yMin;
                }
            }
            // The stats after the maps, in the menu's own background
            var bs = bx.style;
            bs.position = Position.Absolute;
            bs.left = lx + rowsW + mapsW; bs.top = ly;
            bs.height = tall; bs.minHeight = tall; bs.maxHeight = tall;
            bs.backgroundColor = new Color(0, 0, 0, 0);
            bs.borderTopWidth = 0; bs.borderBottomWidth = 0; bs.borderLeftWidth = 0; bs.borderRightWidth = 0;
            bs.paddingTop = 10;
            if (!toldHeat && ++heatTicks >= 4)
            {
                toldHeat = true;
                Plugin.L.LogInfo($"match faces: one box {wide:0} x {tall:0} px: options {rowsW:0}, maps {mapW:0} x {mapH:0}, stats {statsW:0}");
            }
        }

        private static readonly List<VisualElement> heatSlots = new();

        /// <summary>The same element: each lookup gives a new wrapper, so == and != compare wrappers.</summary>
        private static bool Same(VisualElement a, VisualElement b) =>
            a != null && b != null && a.Pointer == b.Pointer;

        private static List<VisualElement> FindClassAll(VisualElement e, string cls, List<VisualElement> acc = null, int depth = 0)
        {
            acc ??= new List<VisualElement>();
            if (e.ClassListContains(cls)) acc.Add(e);
            if (depth > 60) return acc;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) FindClassAll(h[i], cls, acc, depth + 1);
            return acc;
        }

        private static Label Value(float size, bool bold)
        {
            var l = Label("", size);
            l.style.color = Color.white;
            if (bold) l.style.unityFontStyleAndWeight = FontStyle.Bold;
            shown.Add(l);
            return l;
        }

        /// <summary>Beside FM's menu (to its right), bottoms lined up; positions are the layer's.</summary>
        private static void Place(VisualElement bx, VisualElement menu)
        {
            var layer = menu.parent;
            var m = menuRect;
            var origin = layer.worldBound;
            float h = bx.resolvedStyle.height > 1 ? bx.resolvedStyle.height : 420f;
            float w = bx.resolvedStyle.width > 1 ? bx.resolvedStyle.width : 300f;
            // Joined to the menu's right edge, tops lined up, in the menu's colour (one card with it)
            float left = m.xMax - origin.xMin;
            if (left + w > origin.width - 4f) left = m.xMin - origin.xMin - w - 8f; // no room on the right: go left of the menu
            bx.style.left = Mathf.Max(0f, left);
            bx.style.top = Mathf.Max(0f, m.yMax - origin.yMin - h);
            var listEl = menuList;
            if (listEl != null)
            {
                var bg = listEl.resolvedStyle.backgroundColor;
                for (var p = listEl; bg.a < 0.5f && p != null && !Same(p, layer); p = p.parent) bg = p.resolvedStyle.backgroundColor;
                if (bg.a >= 0.5f) bx.style.backgroundColor = new Color(bg.r, bg.g, bg.b, 1f);
                bx.style.minHeight = Mathf.Max(m.height, Settings.MenuHeight);
                bx.style.borderTopLeftRadius = 0; bx.style.borderBottomLeftRadius = 0;
                bx.style.borderLeftWidth = 0;
            }
        }

        private static VisualElement Row()
        {
            var r = new VisualElement { pickingMode = PickingMode.Ignore };
            r.style.flexDirection = FlexDirection.Row;
            r.style.alignItems = Align.Center;
            return r;
        }

        private static Label Label(string text, float size)
        {
            var l = new Label(text) { pickingMode = PickingMode.Ignore };
            l.style.fontSize = size;
            l.style.color = new Color(0.82f, 0.84f, 0.88f);
            l.style.marginLeft = 0; l.style.marginRight = 0; l.style.paddingLeft = 0; l.style.paddingRight = 0;
            return l;
        }

        private static SIText Text(string path, string cls, bool bold)
        {
            var t = new SIText { pickingMode = PickingMode.Ignore };
            var m = new BindingMethod<SIText>();
            m.m_kind = BindingMethodKind.Direct;
            var d = new DirectBinding();
            d.Path = new BindingPath(path);
            m.m_direct = d;
            t.TextBinding = m;
            t.AddToClassList(cls);
            t.style.color = Color.white;
            if (bold) t.style.unityFontStyleAndWeight = FontStyle.Bold;
            return t;
        }

        private static VisualElement Child(VisualElement e, string name)
        {
            for (int i = 0; i < e.childCount; i++) if (e[i].name == name) return e[i];
            return null;
        }

        private static List<VisualElement> Find(VisualElement e, string name, List<VisualElement> acc = null, int depth = 0)
        {
            acc ??= new List<VisualElement>();
            if (e.name == name) { acc.Add(e); return acc; }
            if (depth > 60) return acc;
            var h = e.hierarchy;
            for (int i = 0; i < h.childCount; i++) Find(h[i], name, acc, depth + 1);
            return acc;
        }
    }
}
