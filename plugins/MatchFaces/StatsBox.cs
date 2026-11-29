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
            // The visible box sits on FM's top layer beside the menu and shows those values
            var layer = menu.parent;
            if (box == null || box.parent != layer)
            {
                box?.RemoveFromHierarchy();
                box = BuildShown();
                layer.Add(box);
            }
            // Under FM's menu, so the heatmap (drawn in the menu by the skin) shows over the box
            if (layer.IndexOf(box) > layer.IndexOf(menu)) { box.RemoveFromHierarchy(); layer.Insert(layer.IndexOf(menu), box); }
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
            Place(box, menu);
            PlaceHeatmap(menu);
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

            // Left: a place for FM's heatmap (the skin draws it in FM's menu; it is moved over this place)
            heatCol = new VisualElement { pickingMode = PickingMode.Ignore };
            heatCol.style.marginRight = 12;
            var ht = Label("Heat map", 12);
            ht.style.unityFontStyleAndWeight = FontStyle.Bold;
            ht.style.color = new Color(0.75f, 0.78f, 0.85f);
            ht.style.marginBottom = 4;
            heatCol.Add(ht);
            heatSlot = new VisualElement { name = "pfm-heat-slot", pickingMode = PickingMode.Ignore };
            heatSlot.style.width = Settings.HeatmapWidth;
            heatSlot.style.height = Settings.HeatmapHeight;
            heatCol.Add(heatSlot);
            heatCol.style.display = DisplayStyle.None;   // shown once the skin's heatmap is there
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
        private static void PlaceHeatmap(VisualElement menu)
        {
            if (heatCol != null) heatCol.style.display = DisplayStyle.None;   // the map lives in FM's menu now
            var maps = new List<VisualElement>();
            foreach (var m in Find(menu, "pfm-heatmap"))
                if (m.parent != null && m.parent.resolvedStyle.display != DisplayStyle.None) maps.Add(m);
            if (!Settings.Heatmap || maps.Count == 0)
            {
                if (Settings.Heatmap && !toldNoHeat && Find(menu, "pfm-heatmap").Count == 0) { toldNoHeat = true; Plugin.L.LogInfo("match faces: no heatmap in FM's menu (the ProjectFM heatmap skin is not installed)"); }
                return;
            }
            var map = maps[0];
            // FM's menu clips what lies outside it, so it is widened and the map sits inside it,
            // to the right of the options (the menu's own width is kept from before widening)
            var list = Up(map, "si-dropdown__binding-root") ?? menu;
            if (widened != menu) { widened = menu; menuWidth = list.worldBound.width; menuHeight = list.worldBound.height; }
            if (menuWidth < 10) return;
            // Taller than FM's menu (like the target), grown upwards so it stays above the squad bar;
            // the options get more room so role names do not wrap
            float rowsW = menuWidth + Settings.MenuExtraWidth;
            float tall = Mathf.Max(menuHeight, Settings.MenuHeight);
            list.style.minHeight = tall;
            foreach (var sv in FindClassAll(menu, "unity-scroll-view")) sv.style.minHeight = tall;
            menu.style.translate = new Translate(0, -(tall - menuHeight));
            // The map fits the menu's height (title above it), as wide as a pitch of that height
            float mapH = Mathf.Min(Settings.HeatmapHeight, tall - 36f);
            float mapW = Mathf.Min(Settings.HeatmapWidth, mapH * 0.66f);
            if (mapH < 40f) return;
            // Two maps side by side: In Possession and Out of Possession
            float wide = rowsW + 2f * mapW + 36f;
            menu.style.minWidth = wide;
            list.style.minWidth = wide;
            foreach (var sv in FindClassAll(menu, "unity-scroll-view")) sv.style.minWidth = wide;
            foreach (var sv in FindClassAll(menu, "unity-scroll-view__content-container"))
            {
                sv.style.minWidth = wide;
                // The options keep their own width: the space on the right is the map's
                for (int i = 0; i < sv.childCount; i++) { sv[i].style.width = rowsW; sv[i].style.maxWidth = rowsW; }
            }
            if (Child(map, "pfm-heat-title") == null)
            {
                foreach (var (text, i) in new[] { ("In possession", 0), ("Out of possession", 1) })
                {
                    var title = Label(text, 12);
                    title.name = i == 0 ? "pfm-heat-title" : "pfm-heat-title2";
                    title.style.unityFontStyleAndWeight = FontStyle.Bold;
                    title.style.color = new Color(0.85f, 0.88f, 0.93f);
                    title.style.position = Position.Absolute;
                    title.style.top = 0;
                    title.style.left = i * (mapW + 12f);
                    map.Insert(i, title);
                }
            }
            var t2 = Child(map, "pfm-heat-title2");
            if (t2 != null) t2.style.left = mapW + 12f;
            var ms = map.style;
            ms.position = Position.Absolute;
            ms.width = 2f * mapW + 12f;
            ms.height = mapH + 22f;
            float boxX = list.worldBound.xMin + rowsW + 12f, boxY = list.worldBound.yMin + 6f;
            foreach (var (mapName, i) in new[] { ("pfm-hm-map-ip", 0), ("pfm-hm-map-oop", 1), ("pfm-hm-map", 0) })
                foreach (var m in Find(map, mapName))
                {
                    var st = m.style;
                    st.width = mapW; st.height = mapH;
                    st.position = Position.Absolute;
                    if (m.parent == null) continue;
                    var po = m.parent.worldBound;
                    st.left = boxX + i * (mapW + 12f) - po.xMin;
                    st.top = boxY + 22f - po.yMin;
                }
            foreach (var sv in FindClassAll(menu, "unity-scroll-view"))
            {
                var scroll = sv.TryCast<ScrollView>();
                if (scroll != null) { scroll.verticalScrollerVisibility = ScrollerVisibility.Hidden; scroll.horizontalScrollerVisibility = ScrollerVisibility.Hidden; }
            }
            var origin = map.parent.worldBound;
            var lb = list.worldBound;
            ms.left = lb.xMin + rowsW + 12f - origin.xMin;
            ms.top = lb.yMin + 6f - origin.yMin;
            if (!toldHeat && ++heatTicks >= 4)
            {
                toldHeat = true;
                Plugin.L.LogInfo($"match faces: heatmaps (in / out of possession) placed in FM's widened menu (menu {menuWidth:0} -> {wide:0} px, {Find(map, "pfm-hm-map-ip").Count + Find(map, "pfm-hm-map-oop").Count} maps)");
            }
        }

        private static VisualElement widened;
        private static float menuWidth, menuHeight;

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
            bx.style.top = Mathf.Max(0f, m.yMin - origin.yMin);
            var listEl = menuList;
            if (listEl != null)
            {
                var bg = listEl.resolvedStyle.backgroundColor;
                for (var p = listEl; bg.a < 0.5f && p != null && p != layer; p = p.parent) bg = p.resolvedStyle.backgroundColor;
                if (bg.a >= 0.5f) bx.style.backgroundColor = new Color(bg.r, bg.g, bg.b, 1f);
                bx.style.minHeight = m.height;
                bx.style.maxHeight = m.height;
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
