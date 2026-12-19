using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.UIElements;
using SI.Bindable;

namespace ProjectFM.ConditionRings
{
    /// <summary>
    /// Shows condition and match sharpness as coloured rings with FM's own percentage in them,
    /// in place of the level icons in FM27's player tables. Reads only what FM already shows.
    /// </summary>
    [BepInPlugin("projectFM.FM27.ConditionRings", "ProjectFM Condition Rings", "1.29.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;

        public override void Load()
        {
            L = Log;
            ClassInjector.RegisterTypeInIl2Cpp<Ringer>();
            AddComponent<Ringer>();
            L.LogInfo("ProjectFM condition rings loaded.");
        }
    }

    /// <summary>
    /// The user's settings, in BepInEx\config\projectFM.FM27.ConditionRings.cfg in BepInEx's own format
    /// (as every BepInEx plugin's, so config tools show it). The file is checked
    /// every 2 seconds (only its saved time) and read again when it changes, so edits show in game
    /// without a restart.
    /// </summary>
    internal class Settings
    {
        public bool Condition = true;
        public bool Sharpness = true;
        public bool ShowNumber = true; // no longer a setting
        public bool Bold = true;
        public bool FatigueNumber = true;
        public bool MoraleText = true;
        public bool FatigueFmColours = true; // no longer a setting
        /// <summary>Numbers on fitness cards (news, the player's fitness tiles) in their icon's colour.</summary>
        public bool CardColours = true;
        /// <summary>"ring" or "text": condition and sharpness as a coloured ring or as coloured text only.</summary>
        public bool TextOnly;
        /// <summary>"pill": the number on a filled rounded box, like FM's rating pill.</summary>
        public bool Pill = true;
        /// <summary>Not a ring: the number sits at FM's table text size, as wide as it needs.</summary>
        public bool Flat => TextOnly || Pill;
        /// <summary>Condition and sharpness in FM's own colours (else the percentage bands below).</summary>
        public bool FmColours = true;
        // Colour by FM's own icon level (heart 1-5, sharpness 1-7), as FM's icons show it
        // Live condition (match tables): FM's heart level from these percentages (5 and 4 seen in FM; 3 and 2 not yet (?))
        public int Heart5From = 86, Heart4From = 77, Heart3From = 68, Heart2From = 59;
        public Color Level5 = Hex("#33A854");
        public Color Level4 = Hex("#8CC24A");
        public Color Level3 = Hex("#F5D423");
        public Color Level2 = Hex("#F5A623");
        public Color Level1 = Hex("#EB4236");

        /// <summary>Colour for FM's icon level: hearts 1..5, sharpness 1..7 (scaled to 1..5).</summary>
        public Color? LevelColour(string cls, bool sharpness)
        {
            if (cls == null) return null;
            foreach (var p in cls.Split('-'))
                if (int.TryParse(p, out var n) && n > 0 && n < 10)
                {
                    int l = sharpness ? (int)Math.Ceiling(n / 7.0 * 5) : n;
                    return l >= 5 ? Level5 : l == 4 ? Level4 : l == 3 ? Level3 : l == 2 ? Level2 : Level1;
                }
            return null;
        }

        /// <summary>Colour for FM's fatigue level (its icon class): fresh is the best level, very high the worst.</summary>
        public Color FatigueColour(string cls)
        {
            var c = cls.ToLowerInvariant();
            if (c.Contains("fresh")) return Level5;
            if (c.Contains("very") || c.Contains("extreme") || c.Contains("exhaust") || c.Contains("severe")) return Level1;
            if (c.Contains("high")) return Level2;
            if (c.Contains("medium") || c.Contains("moderate")) return Level3;
            if (c.Contains("low")) return Level4;
            return Text;
        }

        // Pills: the shape of FM's rating pill (measured on its Training Rating column: fixed
        // size, fully rounded, a 1px border of the fill lightened 43%, bold text #EFEFEF, its
        // digits 11/12 of FM's table text); the fill
        // is the level colour, as FM's icons
        public Color PillText = Hex("#EFEFEF");
        /// <summary>The number on a light fill (FM's yellow): dark, as FM's own light badges.</summary>
        public Color PillTextOnLight = Hex("#1A1A1A");
        /// <summary>An edge around the pill's number so it reads on light fills: none, shadow or outline.</summary>
        public string PillEdge = "shadow";
        public Color PillEdgeColour = Hex("#000000");
        public float PillEdgeStrength = 0.6f;
        public float PillWidth = 44f, PillHeight = 16f, PillFontSize = 0f;
        /// <summary>Live condition on the match squad bar's player cards: pill (in the heart's
        /// place), title (in the position bar), bar (the divider as a condition bar) or off.</summary>
        public string CardCondition = "pill";
        public float CardPillWidth = 28f;
        public float Size = 24f;
        public float Border = 2.5f;
        public float FontSize = 9f;
        public float Fill = 0.18f;
        public Color Text = Hex("#FFFFFF");

        public static readonly string Path =
            System.IO.Path.Combine(BepInEx.Paths.ConfigPath, "projectFM.FM27.ConditionRings.cfg");

        public static Color Hex(string h)
        {
            h = h.Trim().TrimStart('#');
            if (h.Length != 6 || !int.TryParse(h, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var v))
                return Color.magenta;
            return new Color(((v >> 16) & 255) / 255f, ((v >> 8) & 255) / 255f, (v & 255) / 255f);
        }

        private static string ToHex(Color c) =>
            "#" + ((int)Math.Round(c.r * 255)).ToString("X2") + ((int)Math.Round(c.g * 255)).ToString("X2") +
            ((int)Math.Round(c.b * 255)).ToString("X2");

        /// <summary>The level colour for a percentage, by FM's heart levels (HeartNFrom).</summary>
        public Color ColourFor(int pct) =>
            pct >= Heart5From ? Level5 : pct >= Heart4From ? Level4 : pct >= Heart3From ? Level3 : pct >= Heart2From ? Level2 : Level1;

        private static ConfigFile cfg;

        /// <summary>One setting in the file: section, name, what it does, its value in a Settings.</summary>
        private sealed class Def
        {
            public string Section, Key, About;
            public Func<Settings, object> Get;
            public AcceptableValueBase Range;
            public Def(string section, string key, string about, Func<Settings, object> get, AcceptableValueBase range = null)
            { Section = section; Key = key; About = about; Get = get; Range = range; }
        }

        private const string Show = "1. Show", Look = "2. Style", Colours = "3. Colours (text and ring)",
            Pills = "4. Pill", Ring = "5. Ring", Advanced = "6. Advanced", MatchBar = "7. Match bar";

        private static readonly Def[] Defs =
        {
            new(Show, "Condition", "Condition as a number (false: FM's own heart icon)", s => s.Condition),
            new(Show, "Sharpness", "Match sharpness as a number (false: FM's own icon)", s => s.Sharpness),
            new(Show, "Fatigue", "Fatigue as a number (false: FM's own icon)", s => s.FatigueNumber),
            new(Show, "MoraleText", "Morale: FM's word next to its arrow", s => s.MoraleText),
            new(Show, "NewsCardColours", "Numbers on fitness cards (news, the player's fitness tiles) in their icon's colour (false: white)", s => s.CardColours),

            new(Look, "Style", "pill = like FM's rating pill; text = coloured number only; ring = coloured ring (condition and sharpness)",
                s => s.Pill ? "pill" : s.TextOnly ? "text" : "ring", new AcceptableValueList<string>("pill", "text", "ring")),
            new(Look, "Bold", "Bold number (text and ring)", s => s.Bold),

            new(Colours, "Best", "FM's best level (heart 5, full sharpness, fresh)", s => ToHex(s.Level5)),
            new(Colours, "Good", "Level 4", s => ToHex(s.Level4)),
            new(Colours, "Average", "Level 3", s => ToHex(s.Level3)),
            new(Colours, "Poor", "Level 2", s => ToHex(s.Level2)),
            new(Colours, "Worst", "FM's worst level (and injured)", s => ToHex(s.Level1)),

            new(Pills, "Text", "Number colour (FM's #EFEFEF); the fill is the level colour of section 3", s => ToHex(s.PillText)),
            new(Pills, "TextOnLight", "Number colour on a light fill such as yellow, where a white number is hard to read (#RRGGBB; the same as Text to always use Text)", s => ToHex(s.PillTextOnLight)),
            new(Pills, "Edge", "Around the number, so it reads on light (yellow) pills: shadow, outline or none", s => s.PillEdge, new AcceptableValueList<string>("shadow", "outline", "none")),
            new(Pills, "EdgeColour", "Colour of the shadow or outline (#RRGGBB)", s => ToHex(s.PillEdgeColour)),
            new(Pills, "EdgeStrength", "How strong the shadow or outline is, 0 to 1", s => s.PillEdgeStrength, new AcceptableValueRange<float>(0f, 1f)),
            new(Pills, "Width", "Width in pixels, the same for every pill", s => s.PillWidth, new AcceptableValueRange<float>(20f, 80f)),
            new(Pills, "Height", "Height in pixels", s => s.PillHeight, new AcceptableValueRange<float>(10f, 40f)),
            new(Pills, "FontSize", "Number size in pixels; 0 = as FM's rating pill (a little smaller than its table text)", s => s.PillFontSize, new AcceptableValueRange<float>(0f, 30f)),

            new(Ring, "Size", "Ring size in pixels", s => s.Size, new AcceptableValueRange<float>(10f, 60f)),
            new(Ring, "Thickness", "Ring thickness in pixels", s => s.Border, new AcceptableValueRange<float>(0f, 10f)),
            new(Ring, "FontSize", "Number size in pixels", s => s.FontSize, new AcceptableValueRange<float>(5f, 30f)),
            new(Ring, "Fill", "Colour inside the ring, 0 (none) to 1 (solid)", s => s.Fill, new AcceptableValueRange<float>(0f, 1f)),
            new(Ring, "Text", "Number colour", s => ToHex(s.Text)),

            new(Advanced, "Heart5From", "Live condition in match tables: heart level 5 from this %", s => s.Heart5From),
            new(Advanced, "Heart4From", "Heart level 4 from this %", s => s.Heart4From),
            new(Advanced, "Heart3From", "Heart level 3 from this % (not yet checked in FM)", s => s.Heart3From),
            new(Advanced, "Heart2From", "Heart level 2 from this % (not yet checked in FM)", s => s.Heart2From),

            new(MatchBar, "CardCondition", "Live condition on the player cards of the match squad bar: pill = a compact pill in the heart's place; title = a pill in the position bar at the top; bar = the line under the name as a condition bar with the number; off = FM's heart",
                s => s.CardCondition, new AcceptableValueList<string>("pill", "title", "bar", "off")),
            new(MatchBar, "CompactPillWidth", "Width of the compact pill (pill and title) in pixels", s => s.CardPillWidth, new AcceptableValueRange<float>(20f, 60f)),
        };

        /// <summary>Reads the settings file (opening it the first time, then reading it again).</summary>
        public static Settings Load(ManualLogSource log)
        {
            var s = new Settings();
            try
            {
                if (cfg == null) cfg = Open(log);
                else cfg.Reload();
                foreach (var d in Defs)
                {
                    var entry = cfg[d.Section, d.Key];
                    try { s.Set(Id(d), entry.GetSerializedValue()); }
                    catch { log.LogWarning($"rings settings: can't read {d.Key}"); }
                }
            }
            catch (Exception e) { log.LogWarning("rings settings: " + e.Message); }
            return s;
        }

        private static ConfigFile Open(ManualLogSource log)
        {
            // Settings of older versions (their own format): carried over once
            var old = OldSettings(log);
            var file = new ConfigFile(Path, true, MetadataHelper.GetMetadata(typeof(Plugin)));
            var defaults = new Settings();
            foreach (var d in Defs)
            {
                var desc = new ConfigDescription(d.About, d.Range);
                ConfigEntryBase entry = d.Get(defaults) switch
                {
                    bool b => file.Bind(d.Section, d.Key, b, desc),
                    float f => file.Bind(d.Section, d.Key, f, desc),
                    int i => file.Bind(d.Section, d.Key, i, desc),
                    _ => file.Bind(d.Section, d.Key, (string)d.Get(defaults), desc),
                };
                if (old != null) entry.BoxedValue = d.Get(old);
            }
            // Pill defaults of 1.25 replaced by the measured ones (a value set by hand stays)
            try
            {
                var pt = file["4. Pill", "Text"];
                if (string.Equals(pt.GetSerializedValue(), "#F0F0F0", StringComparison.OrdinalIgnoreCase)) { pt.BoxedValue = "#EFEFEF"; file.Save(); }
                var pw = file["4. Pill", "Width"];
                if (pw.BoxedValue is float w && Math.Abs(w - 43f) < 0.01f) { pw.BoxedValue = 44f; file.Save(); }
            }
            catch { }
            // Settings no longer used (older versions): out of the file
            bool orphans = false;
            try
            {
                var prop = typeof(ConfigFile).GetProperty("OrphanedEntries",
                    System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public);
                if (prop?.GetValue(file) is System.Collections.IDictionary o && o.Count > 0) { o.Clear(); orphans = true; }
            }
            catch { }
            if (old != null || orphans) file.Save();
            return file;
        }

        /// <summary>
        /// A settings file in the old format (not BepInEx's), if there is one: the file in
        /// BepInEx\config or ConditionRings.cfg next to the plugin. It is removed once read.
        /// </summary>
        private static Settings OldSettings(ManualLogSource log)
        {
            var nextToPlugin = System.IO.Path.Combine(
                System.IO.Path.GetDirectoryName(typeof(Settings).Assembly.Location) ?? BepInEx.Paths.PluginPath,
                "ConditionRings.cfg");
            foreach (var path in new[] { Path, nextToPlugin })
            {
                try
                {
                    if (!File.Exists(path)) continue;
                    var lines = File.ReadAllLines(path);
                    // BepInEx's own format: only the layout before 1.25 (sections Rings, Colours,
                    // Fatigue and morale) is carried over, then the file is written again tidy
                    bool bepin = lines.Any(l => l.StartsWith("## Settings file was created", StringComparison.Ordinal));
                    if (bepin && !lines.Any(l => l.Trim() == "[Rings]")) continue;
                    var s = new Settings();
                    foreach (var raw in lines)
                    {
                        var line = raw.Trim();
                        if (line.Length == 0 || line.StartsWith("#") || line.StartsWith("[")) continue;
                        int eq = line.IndexOf('=');
                        if (eq < 0) continue;
                        var v = line.Substring(eq + 1).Trim();
                        int hash = v.IndexOf(" #", StringComparison.Ordinal);
                        if (hash >= 0) v = v.Substring(0, hash).Trim();
                        var key = line.Substring(0, eq).Trim().ToLowerInvariant();
                        // 1.24's pill number colour was wrong (dark): FM's own is the new default
                        if (key == "pilltext") continue;
                        try { s.Set(key, v); } catch { }
                    }
                    File.Delete(path);
                    log.LogInfo("rings: settings carried over from " + path);
                    return s;
                }
                catch (Exception e) { log.LogWarning("rings: old settings: " + e.Message); }
            }
            return null;
        }

        private static bool Yes(string v) =>
            v.Equals("true", StringComparison.OrdinalIgnoreCase) || v.Equals("yes", StringComparison.OrdinalIgnoreCase) ||
            v.Equals("on", StringComparison.OrdinalIgnoreCase) || v == "1";

        private static float Num(string v) => float.Parse(v.Replace(',', '.'), CultureInfo.InvariantCulture);

        /// <summary>A setting's id: its name, with "pill" / "ring" in front in those sections.</summary>
        private static string Id(Def d) =>
            (d.Section == Pills ? "pill" : d.Section == Ring ? "ring" : "") + d.Key.ToLowerInvariant();

        private void Set(string k, string v)
        {
            switch (k)
            {
                case "condition": Condition = Yes(v); break;
                case "sharpness": Sharpness = Yes(v); break;
                case "fatigue": case "fatiguenumber": FatigueNumber = Yes(v); break;
                case "moraletext": MoraleText = Yes(v); break;
                case "newscardcolours": case "cardcolours": CardColours = Yes(v); break;
                case "style":
                    TextOnly = v.Trim().Equals("text", StringComparison.OrdinalIgnoreCase);
                    Pill = v.Trim().Equals("pill", StringComparison.OrdinalIgnoreCase);
                    break;
                case "bold": Bold = Yes(v); break;
                case "best": case "level5": Level5 = Hex(v); break;
                case "good": case "level4": Level4 = Hex(v); break;
                case "average": case "level3": Level3 = Hex(v); break;
                case "poor": case "level2": Level2 = Hex(v); break;
                case "worst": case "level1": Level1 = Hex(v); break;
                case "pilltext": PillText = Hex(v); break;
                case "pilltextonlight": PillTextOnLight = Hex(v); break;
                case "pilledge": PillEdge = v.Trim().ToLowerInvariant(); break;
                case "pilledgecolour": PillEdgeColour = Hex(v); break;
                case "pilledgestrength": PillEdgeStrength = Math.Clamp(Num(v), 0f, 1f); break;
                case "pillwidth": PillWidth = Math.Clamp(Num(v), 20f, 80f); break;
                case "pillheight": PillHeight = Math.Clamp(Num(v), 10f, 40f); break;
                case "pillfontsize": PillFontSize = Math.Clamp(Num(v), 0f, 30f); break;
                case "ringsize": case "size": Size = Math.Clamp(Num(v), 10f, 60f); break;
                case "ringthickness": case "border": Border = Math.Clamp(Num(v), 0f, 10f); break;
                case "ringfontsize": case "fontsize": FontSize = Math.Clamp(Num(v), 5f, 30f); break;
                case "ringfill": case "fill": Fill = Math.Clamp(Num(v), 0f, 1f); break;
                case "ringtext": case "text": Text = Hex(v); break;
                case "heart5from": Heart5From = (int)Num(v); break;
                case "heart4from": Heart4From = (int)Num(v); break;
                case "heart3from": Heart3From = (int)Num(v); break;
                case "heart2from": Heart2From = (int)Num(v); break;
                case "cardcondition": CardCondition = v.Trim().ToLowerInvariant(); break;
                case "compactpillwidth": CardPillWidth = Math.Clamp(Num(v), 20f, 60f); break;
            }
        }

    }

    public class Ringer : MonoBehaviour
    {
        public Ringer(IntPtr ptr) : base(ptr) { }

        private const string RingName = "pfm-ring";
        private float next;
        private int errors;
        private bool told;
        private static Settings S = new Settings();
        private DateTime stamp = DateTime.MinValue;
        private float nextCheck;
        private bool restyle;

        private void CheckSettings()
        {
            if (Time.realtimeSinceStartup < nextCheck) return;
            nextCheck = Time.realtimeSinceStartup + 2f;
            try
            {
                var t = File.Exists(Settings.Path) ? File.GetLastWriteTimeUtc(Settings.Path) : DateTime.MinValue;
                if (t == stamp && t != DateTime.MinValue) return;
                S = Settings.Load(Plugin.L);
                stamp = File.Exists(Settings.Path) ? File.GetLastWriteTimeUtc(Settings.Path) : DateTime.MinValue;
                restyle = true;
                Plugin.L.LogInfo("rings: settings read");
            }
            catch (Exception e) { Plugin.L.LogWarning("rings settings: " + e.Message); }
        }


        private void Update()
        {
            CheckSettings();
            if (restyle) next = 0f;
            if (Time.realtimeSinceStartup < next) return;
            next = Time.realtimeSinceStartup + 0.4f;
            try
            {
                int done = Pass();
                restyle = false;
                if (done > 0 && !told) { told = true; Plugin.L.LogInfo($"rings: drawing ({done} on screen)"); }
                errors = 0;
            }
            catch (Exception e)
            {
                if (++errors <= 5) Plugin.L.LogWarning("rings: " + e.Message);
                if (errors >= 5) next = Time.realtimeSinceStartup + 10f;
            }
        }

        private static bool HasClassStarting(VisualElement e, string prefix)
        {
            try
            {
                var list = e.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                if (list == null) return false;
                int n = list.Count;
                for (int i = 0; i < n && i < list.Count; i++)
                {
                    var c = list[i];
                    if (c != null && c.StartsWith(prefix, StringComparison.Ordinal)) return true;
                }
            }
            catch { }
            return false;
        }

        private static string ClassStarting(VisualElement e, string prefix)
        {
            try
            {
                var list = e.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                if (list == null) return null;
                int n = list.Count;
                for (int i = 0; i < n && i < list.Count; i++)
                {
                    var c = list[i];
                    if (c != null && c.StartsWith(prefix, StringComparison.Ordinal)) return c;
                }
            }
            catch { }
            return null;
        }

        /// <summary>FM's percentage next to an icon (the sibling it keeps it in), or null.</summary>
        private static int? PercentNear(VisualElement icon, string siblingName)
        {
            var parent = icon.parent;
            if (parent == null) return null;
            for (int i = 0; i < parent.childCount; i++)
            {
                var s = parent[i];
                if (s.name != siblingName) continue;
                var t = FirstText(s, 0);
                if (t == null) return null;
                t = t.Trim().TrimEnd('%').Trim();
                if (int.TryParse(t, NumberStyles.Integer, CultureInfo.InvariantCulture, out var v)) return v;
            }
            return null;
        }

        private static string FirstText(VisualElement e, int depth)
        {
            var te = e.TryCast<TextElement>();
            if (te != null && !string.IsNullOrEmpty(te.text) && te.text.Contains("%")) return te.text;
            if (depth > 4) return null;
            for (int i = 0; i < e.childCount; i++)
            {
                var r = FirstText(e[i], depth + 1);
                if (r != null) return r;
            }
            return null;
        }

        /// <summary>A rough percentage from FM's level icon when the number is not there.</summary>
        private static int FromLevel(string cls, bool sharpness)
        {
            // condition: scaling-icons-condition-level-N-... (1..5); sharpness: ...-sharpness-N-... (1..7)
            var parts = cls.Split('-');
            foreach (var p in parts)
                if (int.TryParse(p, out var n) && n > 0 && n < 10)
                    return sharpness ? (int)Math.Round(n / 7.0 * 100) : n * 20;
            return 0;
        }

        // ---- Live condition in match tables ----
        // Match stats rows only reach the player's club record, whose condition FM updates after
        // the match. The bottom squad bar holds the match players with their live condition: it is
        // read there by shirt number and shown in the rows of the same shirt number.
        private static readonly Dictionary<int, int> live = new Dictionary<int, int>();
        private static readonly string[] LivePaths = { "playerinfo.Condition", "binding.Condition", "matchplayer.Condition", "player.Condition", "binding.MatchPlayer.Condition" };
        private static string livePath;
        private static bool liveLogged;

        private static void ReadLive(VisualElement root)
        {
            foreach (var block in FindNamed(root, "BindingRoot_SquadOverviewPlayerBlock"))
            {
                var shirt = FindNamed(block, "fm-tactics-shirt-number");
                if (shirt.Count == 0) continue;
                var nt = shirt[0].TryCast<TextElement>()?.text;
                if (!int.TryParse(nt?.Trim(), out var number)) continue;
                var icon = FindNamed(block, "Conditionicon");
                var host = icon.Count > 0 ? icon[0].parent : null;
                if (host == null) continue;
                int? value = null;
                for (int i = 0; i < LivePaths.Length && value == null; i++)
                {
                    if (livePath != null && LivePaths[i] != livePath) continue;
                    var t = HiddenText(host, "pfm-live-" + i, LivePaths[i]);
                    var raw = t?.text;
                    if (string.IsNullOrEmpty(raw)) continue;
                    var digits = new string(raw.Where(char.IsDigit).ToArray());
                    if (digits.Length == 0 || digits.Length > 3) continue;
                    value = int.Parse(digits, CultureInfo.InvariantCulture);
                    if (livePath == null)
                    {
                        livePath = LivePaths[i];
                        Plugin.L.LogInfo($"rings: live condition read from the bottom bar as {livePath} (\"{raw}\")");
                    }
                }
                if (value.HasValue) live[number] = value.Value;
                try { CardLive(block, host, value); } catch { }
            }
            if (live.Count > 0 && !liveLogged) { liveLogged = true; Plugin.L.LogInfo($"rings: live condition for {live.Count} players on the bottom bar"); }
        }

        // ---- Live condition on the squad bar's player cards ----
        private const string CardPill = "pfm-card-pill", CardBar = "pfm-card-bar";

        /// <summary>
        /// One player card of the match squad bar: its live condition as a compact pill in the
        /// heart's place, a pill in the position bar, or the divider under the name as a bar
        /// (Settings "7. Match bar"). The heart comes back when off, injured or not readable.
        /// </summary>
        private static void CardLive(VisualElement block, VisualElement heartSwitch, int? value)
        {
            var mode = S.CardCondition;
            var row = heartSwitch.parent;
            var title = FindNamed(block, "title area frame");
            var titleBox = title.Count > 0 ? title[0] : null;
            var dividers = FindNamed(block, "layout-divider-solid-horizontal-2");
            var divider = dividers.Count > 0 ? dividers[0] : null;
            // FM's heart is one child of its switch; the injury icon another
            var icon = FindNamed(heartSwitch, "Conditionicon");
            bool injured = icon.Count > 0 && (icon[0].style.display.value == DisplayStyle.None || icon[0].resolvedStyle.display == DisplayStyle.None);
            bool on = value.HasValue && !injured && (mode == "pill" || mode == "title" || mode == "bar");

            // The pill: next to the heart (A) or at the end of the position bar (B)
            var pillHost = !on ? null : mode == "pill" ? row : mode == "title" ? titleBox : null;
            foreach (var host in new[] { row, titleBox })
            {
                if (host == null) continue;
                var old = Child(host, CardPill);
                if (old != null && host != pillHost) old.RemoveFromHierarchy();
            }
            if (pillHost != null)
            {
                var pill = Child(pillHost, CardPill);
                if (pill == null)
                {
                    pill = new VisualElement { name = CardPill };
                    pill.pickingMode = PickingMode.Ignore;
                    var lab = new Label();
                    lab.pickingMode = PickingMode.Ignore;
                    lab.style.unityFontStyleAndWeight = FontStyle.Bold;
                    lab.style.unityTextAlign = TextAnchor.MiddleCenter;
                    var z = new StyleLength(0f);
                    lab.style.marginLeft = z; lab.style.marginRight = z; lab.style.paddingLeft = z; lab.style.paddingRight = z;
                    pill.Add(lab);
                    if (mode == "pill") pillHost.Insert(pillHost.IndexOf(heartSwitch), pill);
                    else pillHost.Add(pill);
                }
                PillBox(pill.style);
                var w = new StyleLength(S.CardPillWidth);
                pill.style.width = w; pill.style.minWidth = w; pill.style.maxWidth = w;
                if (mode == "title") pill.style.marginLeft = StyleKeyword.Auto;
                var label = pill[0].TryCast<Label>();
                PillColours(pill.style, S.ColourFor(value.Value), label);
                var txt = value.Value.ToString(CultureInfo.InvariantCulture);
                if (label != null && label.text != txt) label.text = txt;
            }

            // The bar (C): the divider under the name, filled to the condition
            if (divider != null)
            {
                var parent = divider.parent;
                var bar = parent == null ? null : Child(parent, CardBar);
                if (on && mode == "bar" && parent != null)
                {
                    if (bar == null)
                    {
                        bar = new VisualElement { name = CardBar };
                        bar.pickingMode = PickingMode.Ignore;
                        bar.style.height = 11;
                        bar.style.alignSelf = Align.Stretch;
                        bar.style.marginTop = 1; bar.style.marginBottom = 1;
                        bar.style.backgroundColor = new Color(1f, 1f, 1f, 0.12f);
                        var r = new StyleLength(6f);
                        bar.style.borderTopLeftRadius = r; bar.style.borderTopRightRadius = r;
                        bar.style.borderBottomLeftRadius = r; bar.style.borderBottomRightRadius = r;
                        bar.style.overflow = Overflow.Hidden;
                        var fill = new VisualElement { name = CardBar + "-fill" };
                        fill.pickingMode = PickingMode.Ignore;
                        fill.style.position = Position.Absolute;
                        fill.style.left = 0; fill.style.top = 0; fill.style.bottom = 0;
                        bar.Add(fill);
                        var lab = new Label { name = CardBar + "-text" };
                        lab.pickingMode = PickingMode.Ignore;
                        lab.style.position = Position.Absolute;
                        lab.style.left = 0; lab.style.right = 0; lab.style.top = 0; lab.style.bottom = 0;
                        lab.style.unityTextAlign = TextAnchor.MiddleCenter;
                        lab.style.unityFontStyleAndWeight = FontStyle.Bold;
                        lab.style.fontSize = 10;
                        var z = new StyleLength(0f);
                        lab.style.marginLeft = z; lab.style.marginRight = z; lab.style.paddingLeft = z; lab.style.paddingRight = z;
                        lab.style.paddingTop = z; lab.style.paddingBottom = z;
                        bar.Add(lab);
                        parent.Insert(parent.IndexOf(divider) + 1, bar);
                    }
                    var colour = S.ColourFor(value.Value);
                    bar[0].style.width = new StyleLength(new Length(Math.Clamp(value.Value, 0, 100), LengthUnit.Percent));
                    bar[0].style.backgroundColor = colour;
                    var text = bar[1].TryCast<Label>();
                    if (text != null)
                    {
                        var txt = value.Value.ToString(CultureInfo.InvariantCulture);
                        if (text.text != txt) text.text = txt;
                        text.style.color = S.PillText;
                        var sh = new TextShadow { offset = new Vector2(0f, 1f), blurRadius = 2f, color = new Color(0f, 0f, 0f, 0.8f) };
                        text.style.textShadow = new StyleTextShadow(sh);
                    }
                    divider.style.display = DisplayStyle.None;
                }
                else
                {
                    bar?.RemoveFromHierarchy();
                    divider.style.display = StyleKeyword.Null;
                }
            }

            // FM's heart only where none of ours replaces it
            heartSwitch.style.display = on && (mode == "pill" || mode == "title" || (mode == "bar" && divider != null))
                ? DisplayStyle.None : StyleKeyword.Null;
        }

        private static VisualElement Child(VisualElement e, string name)
        {
            for (int i = 0; i < e.childCount; i++) if (e[i].name == name) return e[i];
            return null;
        }

        // Hidden texts are bound once when made; FM reuses a row's cells for the player who
        // comes on, so they are bound again every second to follow the row's current player.
        private static bool rebind;
        private static float rebindAt;

        private static void Rebind(VisualElement e)
        {
            if (rebind && e != null) try { e.TryCast<SIText>()?.BindToData(); } catch { }
        }

        // Re-binding is not always enough: in the match bar (and rows) FM can hand a cell to the
        // player who comes on without the old binding noticing. So every second a new hidden
        // text is made, bound afresh, and takes the old one's place once it reads something.
        private static SIText HiddenText(VisualElement parent, string name, string path)
        {
            for (int i = 0; i < parent.childCount; i++)
            {
                if (parent[i].name != name) continue;
                var old = parent[i];
                if (!rebind) return old.TryCast<SIText>();
                var fresh = NewHiddenText(parent, name, path);
                if (fresh != null && !string.IsNullOrEmpty(fresh.text))
                {
                    old.RemoveFromHierarchy();
                    return fresh;
                }
                fresh?.RemoveFromHierarchy();
                Rebind(old);
                return old.TryCast<SIText>();
            }
            return NewHiddenText(parent, name, path);
        }

        private static SIText NewHiddenText(VisualElement parent, string name, string path)
        {
            try
            {
                var text = new SIText { name = name };
                var method = new BindingMethod<SIText>();
                method.m_kind = BindingMethodKind.Direct;
                var direct = new DirectBinding();
                direct.Path = new BindingPath(path);
                method.m_direct = direct;
                text.TextBinding = method;
                var st = text.style;
                st.position = new StyleEnum<Position>(Position.Absolute);
                st.width = new StyleLength(0f);
                st.height = new StyleLength(0f);
                st.opacity = new StyleFloat(0f);
                st.overflow = new StyleEnum<Overflow>(Overflow.Hidden);
                text.pickingMode = PickingMode.Ignore;
                parent.Add(text);
                try { text.BindToData(); } catch { }
                return text;
            }
            catch { return null; }
        }

        private static List<VisualElement> FindNamed(VisualElement e, string name, List<VisualElement> acc = null, int depth = 0)
        {
            acc ??= new List<VisualElement>();
            if (e.name == name) { acc.Add(e); return acc; }
            if (depth > 60) return acc;
            for (int i = 0; i < e.childCount; i++) FindNamed(e[i], name, acc, depth + 1);
            return acc;
        }

        /// <summary>
        /// Condition shown as a number (FM's text condition cell: "Content" > style setter > text,
        /// fed by player.Condition): during a match the number is replaced by the live one of the
        /// same shirt number from the bottom bar, coloured by its heart level.
        /// </summary>
        private static void LiveNumbers(VisualElement root)
        {
            foreach (var content in FindNamed(root, "Content"))
            {
                if (content.childCount == 0 || content.parent == null) continue;
                SIText text = null;
                for (int i = 0; i < content.childCount && text == null; i++)
                {
                    var c = content[i];
                    if (TypeName(c) != "SIStyleSetter") continue;
                    for (int j = 0; j < c.childCount && text == null; j++) text = c[j].TryCast<SIText>();
                }
                if (text == null) continue;
                var t = HiddenText(content, "pfm-shirt", "player.SquadNumber");
                if (t == null || !int.TryParse(t.text?.Trim(), out var n) || !live.TryGetValue(n, out var v)) continue;
                var s = v.ToString(CultureInfo.InvariantCulture);
                if (text.text != s) text.text = s;
                var col = S.LevelColour(LevelClassFor(v), false);
                if (S.FmColours && col.HasValue) text.style.color = new StyleColor(col.Value);
            }
        }

        /// <summary>The live condition for a table row's player, by his shirt number, if on the bottom bar.</summary>
        private static int? LiveFor(VisualElement icon)
        {
            if (live.Count == 0 || icon.parent == null) return null;
            var t = HiddenText(icon.parent, "pfm-shirt", "player.SquadNumber");
            if (t == null || !int.TryParse(t.text?.Trim(), out var n)) return null;
            return live.TryGetValue(n, out var v) ? v : (int?)null;
        }

        /// <summary>FM's heart level for a condition percentage (FM: level 5 from 86%, level 4 from 77%).</summary>
        private static string LevelClassFor(int pct) =>
            "level-" + (pct >= S.Heart5From ? 5 : pct >= S.Heart4From ? 4 : pct >= S.Heart3From ? 3 : pct >= S.Heart2From ? 2 : 1);

        private int Pass()
        {
            int count = 0;
            rebind = Time.realtimeSinceStartup >= rebindAt;
            if (rebind) rebindAt = Time.realtimeSinceStartup + 1f;
            live.Clear();
            foreach (var d in UnityEngine.Object.FindObjectsOfType<UIDocument>())
                if (d.rootVisualElement != null) try { ReadLive(d.rootVisualElement); } catch { }
            if (live.Count > 0)
                foreach (var d in UnityEngine.Object.FindObjectsOfType<UIDocument>())
                    if (d.rootVisualElement != null) try { LiveNumbers(d.rootVisualElement); } catch { }
            var docs = UnityEngine.Object.FindObjectsOfType<UIDocument>();
            var stack = new Stack<VisualElement>();
            foreach (var doc in docs)
            {
                var root = doc.rootVisualElement;
                if (root == null) continue;
                stack.Clear();
                stack.Push(root);
                while (stack.Count > 0)
                {
                    var e = stack.Pop();
                    VisualElement[] kids;
                    try
                    {
                        int n = e.childCount;
                        kids = new VisualElement[n];
                        for (int i = 0; i < n; i++) kids[i] = e[i];
                    }
                    catch { continue; }
                    foreach (var k in kids)
                    {
                        if (k == null) continue;
                        if (k.name == RingName) continue;
                        try
                        {
                            if (Handle(k)) { count++; continue; }
                        }
                        catch { }
                        stack.Push(k);
                    }
                }
            }
            return count;
        }

        private static string TypeName(VisualElement e)
        {
            try { return e.GetIl2CppType().Name; } catch { return ""; }
        }

        private static bool HasClass(VisualElement e, string cls)
        {
            try { return e.ClassListContains(cls); } catch { return false; }
        }

        /// <summary>The first text inside an element (FM's SIText), or null.</summary>
        private static string AnyText(VisualElement e, int depth)
        {
            var te = e.TryCast<TextElement>();
            if (te != null && !string.IsNullOrEmpty(te.text)) return te.text;
            if (depth > 3) return null;
            for (int i = 0; i < e.childCount; i++)
            {
                var r = AnyText(e[i], depth + 1);
                if (r != null) return r;
            }
            return null;
        }

        /// <summary>
        /// Skins that show condition and sharpness as numbers (MrTini23): FM's icon cell then holds
        /// an SIStyleSetter with an SIText. Condition: inside the element named "Content".
        /// Sharpness: inside a centred row that also holds the cell's tooltip (fatigue has none).
        /// </summary>
        private bool HandleSkinned(VisualElement e)
        {
            // Cheap checks first: this runs on every element of the screen
            var parent = e.parent;
            if (parent == null || e.childCount == 0) return false;
            if (parent.name != "Content" && !HasClass(parent, "regular-horizontal-container-center-all"))
                return false;
            if (TypeName(e) != "SIStyleSetter") return false;
            bool sharp;
            if (parent.name == "Content") sharp = false;
            else if (HasClass(parent, "regular-horizontal-container-center-all"))
            {
                bool tooltip = false;
                for (int i = 0; i < parent.childCount; i++)
                    if (HasClass(parent[i], "absolute-position-fill-container")) { tooltip = true; break; }
                if (!tooltip) return false;
                sharp = true;
            }
            else return false;

            var raw = AnyText(e, 0);
            VisualElement ring = null;
            for (int i = 0; i < parent.childCount; i++)
                if (parent[i].name == RingName) { ring = parent[i]; break; }
            var digits = raw == null ? "" : new string(raw.Where(char.IsDigit).ToArray());
            bool on = sharp ? S.Sharpness : S.Condition;
            if (!on || digits.Length == 0 || digits.Length > 3)
            {
                // Turned off, or not a number (injured…): the skin's own text shows
                if (ring != null) ring.RemoveFromHierarchy();
                e.style.display = DisplayStyle.Flex;
                return true;
            }
            if (ring != null && restyle) { ring.RemoveFromHierarchy(); ring = null; }
            if (ring == null)
            {
                ring = MakeRing();
                parent.Insert(parent.IndexOf(e) + 1, ring);
            }
            e.style.display = DisplayStyle.None;
            int value = int.Parse(digits, CultureInfo.InvariantCulture);
            // The skin's text carries FM's colour already
            Color colour = S.ColourFor(value);
            if (S.FmColours)
            {
                var t = FirstTextElement(e, 0);
                if (t != null && !IsWhite(t.resolvedStyle.color)) colour = t.resolvedStyle.color;
                // No colour from FM: FM's heart level for condition, the sharpness level for sharpness
                else colour = (sharp ? S.LevelColour("sharpness-" + Math.Max(1, (int)Math.Ceiling(value / 100.0 * 7)), true) : S.LevelColour(LevelClassFor(value), false)) ?? colour;
            }
            Paint(ring, colour, S.ShowNumber ? value.ToString(CultureInfo.InvariantCulture) : "");
            return true;
        }

        // Fitness cards (news "resumes training", the player's fitness tiles): FM's icon stays and
        // FM's own number goes next to it. The card binds its player as "Player"
        // (Player.MatchLoadDescription...); Condition and Sharpness are the names FM's own
        // bindings use elsewhere. The first path that gives a number is used and logged.
        private const string CardValueName = "pfm-card-value";
        private static readonly string[] CardCondition = { "Player.Condition" };
        private static readonly string[] CardSharpness = { "Player.Sharpness", "Player.MatchSharpness" };
        private static readonly string[] CardFatigue = { "Player.Fatigue", "Player.FatigueValue" };
        private static readonly Dictionary<IntPtr, (int index, float since)> cardTries = new();
        private static readonly HashSet<string> cardLogged2 = new();

        private static bool HandleCard(VisualElement e)
        {
            var parent = e.parent;
            if (parent == null) return false;
            string kind;
            VisualElement box;
            string[] paths;
            bool on;
            if (e.name == "ImageIcon" && parent.name == "scaling-icons-sharpness-large")
            { kind = "sharpness"; box = parent; paths = CardSharpness; on = S.Sharpness; }
            else if (e.name == "IconImage" && parent.name != null && parent.name.StartsWith("icon-fatigue-") && parent.name.EndsWith("_large"))
            { kind = "fatigue"; box = parent; paths = CardFatigue; on = S.FatigueNumber; }
            else if (e.name == "ShowHealthCondition")
            {
                kind = "condition"; paths = CardCondition; on = S.Condition;
                box = parent;
                for (int d = 0; d < 3 && box.parent != null && box.name != "scaling-icons-condition-large"; d++) box = box.parent;
                if (box.name != "scaling-icons-condition-large") box = parent;
            }
            else return false;

            // FM's icon always shows here (earlier versions hid it)
            e.style.display = DisplayStyle.Flex;
            SIText text = null;
            for (int i = 0; i < box.childCount; i++)
                if (box[i].name == CardValueName) { text = box[i].TryCast<SIText>(); break; }
            if (!on || !S.ShowNumber)
            {
                text?.RemoveFromHierarchy();
                return true;
            }
            float now = Time.realtimeSinceStartup;
            if (text == null)
            {
                text = CardText(box, paths[0]);
                if (text != null) cardTries[text.Pointer] = (0, now);
                return true;
            }
            Rebind(text);
            if (!string.IsNullOrEmpty(text.text))
            {
                CardColour(text, kind, box);
                if (cardTries.TryGetValue(text.Pointer, out var ok) && cardLogged2.Add(kind))
                    Plugin.L.LogInfo($"rings: fitness card {kind} read as {paths[ok.index]} (\"{text.text}\")");
                return true;
            }
            // Nothing yet: after a moment the next path
            if (cardTries.TryGetValue(text.Pointer, out var tr) && now - tr.since > 1.5f)
            {
                cardTries.Remove(text.Pointer);
                text.RemoveFromHierarchy();
                if (tr.index + 1 < paths.Length)
                {
                    var next = CardText(box, paths[tr.index + 1]);
                    if (next != null) cardTries[next.Pointer] = (tr.index + 1, now);
                }
                else if (cardLogged2.Add(kind + "-none"))
                    Plugin.L.LogInfo($"rings: fitness card {kind}: no number from {string.Join(", ", paths)}");
            }
            return true;
        }

        /// <summary>
        /// A card number in its icon's colour: condition by FM's heart level, sharpness by its
        /// level (as for skins), fatigue by the level in the icon's name; white with CardColours off.
        /// </summary>
        private static void CardColour(SIText text, string kind, VisualElement box)
        {
            Color? c = null;
            if (S.CardColours)
            {
                if (kind == "fatigue") c = S.FatigueColour(box.name ?? "");
                else if (int.TryParse(text.text.Trim().TrimEnd('%'), NumberStyles.Integer, CultureInfo.InvariantCulture, out var v))
                    c = !S.FmColours ? S.ColourFor(v)
                        : kind == "sharpness" ? S.LevelColour("sharpness-" + Math.Max(1, (int)Math.Ceiling(v / 100.0 * 7)), true)
                        : S.LevelColour(LevelClassFor(v), false);
            }
            text.style.color = c.HasValue ? new StyleColor(c.Value) : new StyleColor(StyleKeyword.Null);
        }

        private static SIText CardText(VisualElement box, string path)
        {
            try
            {
                var text = new SIText { name = CardValueName };
                var method = new BindingMethod<SIText>();
                method.m_kind = BindingMethodKind.Direct;
                var direct = new DirectBinding();
                direct.Path = new BindingPath(path);
                method.m_direct = direct;
                text.TextBinding = method;
                text.AddToClassList("body-md-strong");
                text.AddToClassList("global-text-primary");
                text.pickingMode = PickingMode.Ignore;
                text.style.marginLeft = new StyleLength(8f);
                text.style.alignSelf = new StyleEnum<Align>(Align.Center);
                box.style.flexDirection = new StyleEnum<FlexDirection>(FlexDirection.Row);
                box.style.alignItems = new StyleEnum<Align>(Align.Center);
                box.Add(text);
                try { text.BindToData(); } catch { }
                return text;
            }
            catch { return null; }
        }

        /// <summary>Puts a ring in place of a condition or sharpness icon; true when it did.</summary>
        private bool Handle(VisualElement e)
        {
            if (HandleCard(e)) return true;
            if (HandleSkinned(e)) return true;
            if (HandleFatigue(e)) return true;
            if (HandleMorale(e)) return true;
            string cls;
            bool sharp;
            string path = null;
            if (e.name == "Image" && e.parent != null && e.parent.name == "Fitness")
            {
                // Match screens (team talk): the heart is an image in "Fitness", fed by the match player
                cls = ClassStarting(e, "scaling-icons-condition-level-");
                if (cls == null) return false;
                sharp = false;
                path = "binding.Condition";
            }
            else if (e.name == "ConditionIcon")
            {
                cls = ClassStarting(e, "scaling-icons-condition-level-");
                if (cls == null) return false;
                sharp = false;
            }
            else
            {
                if (e.childCount != 0) return false;
                cls = ClassStarting(e, "scaling-icons-sharpness-");
                if (cls == null || e.parent == null) return false;
                sharp = true;
            }
            var parent = e.parent;
            VisualElement ring = null;
            for (int i = 0; i < parent.childCount; i++)
                if (parent[i].name == RingName) { ring = parent[i]; break; }
            if (!(sharp ? S.Sharpness : S.Condition))
            {
                // Turned off: put FM's own icon and number back
                if (ring != null)
                {
                    ring.RemoveFromHierarchy();
                    e.style.display = DisplayStyle.Flex;
                    for (int i = 0; i < parent.childCount; i++)
                    {
                        var s2 = parent[i];
                        if (s2.name == (sharp ? "KojuroSharp" : "KojuroPct")) s2.style.display = DisplayStyle.Flex;
                    }
                }
                return true;
            }
            if (ring != null && restyle) { ring.RemoveFromHierarchy(); ring = null; }
            bool injured = !sharp && cls.Contains("injured");
            // A number from a skin next to the icon, else FM's own value read through a hidden
            // text bound to the same data the MrTini23 skin shows (player.Condition, binding.Sharpness)
            Color? fm = null;
            int? pct = PercentNear(e, sharp ? "KojuroSharp" : "KojuroPct") ?? BoundValue(e, sharp, path, out fm);
            if (!sharp && pct.HasValue) NoteLevel(cls, pct.Value);
            // Match tables: the live condition from the bottom bar, coloured by its heart level
            if (!sharp && path == null && e.name == "ConditionIcon")
            {
                var lv = LiveFor(e);
                if (lv.HasValue) { pct = lv; fm = null; if (!injured) cls = LevelClassFor(lv.Value); }
            }
            int value = pct ?? FromLevel(cls, sharp);

            if (ring == null)
            {
                ring = MakeRing();
                parent.Insert(parent.IndexOf(e) + 1, ring);
            }
            e.style.display = DisplayStyle.None;
            // FM's own percentage text next to the icon: the ring shows it now
            for (int i = 0; i < parent.childCount; i++)
            {
                var s = parent[i];
                if (s.name == (sharp ? "KojuroSharp" : "KojuroPct")) s.style.display = DisplayStyle.None;
            }

            // FM's own colour when its style table gives one, else the colour of FM's icon level
            var colour = injured ? S.Level1 : !S.FmColours ? S.ColourFor(value) : fm ?? S.LevelColour(cls, sharp) ?? S.ColourFor(value);
            var text = injured ? "INJ" : (pct.HasValue && S.ShowNumber ? Math.Max(0, value).ToString(CultureInfo.InvariantCulture) : "");
            Paint(ring, colour, text);
            return true;
        }

        private const string ValueName = "pfm-value";
        private const string FatigueName = "pfm-fatigue";

        /// <summary>
        /// Fatigue as a number: FM's fatigue cell gives its value as "binding" (the MrTini23 skin
        /// shows that as text); a bold text bound to it replaces the icon.
        /// </summary>
        private bool HandleFatigue(VisualElement e)
        {
            if (e.childCount != 0 || e.parent == null) return false;
            var fcls = ClassStarting(e, "game-concepts-fatigue");
            if (fcls == null || HasClass(e, Skip)) return false;
            // Not in tooltips (the condition tooltip's Energy part is not fed a number: 1.5 printed
            // "FM.UI.PersonReference" there). Elsewhere (news fitness cards...) only a whole number
            // replaces the icon: anything else gives FM's icon back, below.
            if (InTooltip(e)) return false;
            bool inTable = InTableCell(e);
            var parent = e.parent;
            SIText text = null;
            for (int i = 0; i < parent.childCount; i++)
            {
                if (parent[i].name == FatigueName) { Rebind(parent[i]); text = parent[i].TryCast<SIText>(); break; }
                if (parent[i].name == FatigueSetterName && parent[i].childCount > 0) { Rebind(parent[i]); Rebind(parent[i][0]); text = parent[i][0].TryCast<SIText>(); break; }
            }
            if (!S.FatigueNumber)
            {
                if (text != null) Outer(text).RemoveFromHierarchy();
                e.style.display = DisplayStyle.Flex;
                return true;
            }
            if (text != null && restyle) { Outer(text).RemoveFromHierarchy(); text = null; }
            if (text == null)
            {
                try
                {
                    text = new SIText { name = FatigueName };
                    var method = new BindingMethod<SIText>();
                    method.m_kind = BindingMethodKind.Direct;
                    var direct = new DirectBinding();
                    direct.Path = new BindingPath("binding");
                    method.m_direct = direct;
                    text.TextBinding = method;
                    var st = text.style;
                    // The size of FM's own table numbers (Apps, Goals...): its table text class
                    text.AddToClassList(inTable ? "text-regular" : "body-md");
                    st.whiteSpace = new StyleEnum<WhiteSpace>(WhiteSpace.NoWrap);
                    // A pill like FM's rating, the same as condition's and sharpness's
                    if (S.Pill)
                    {
                        PillBox(st);
                    }
                    st.unityFontStyleAndWeight = new StyleEnum<FontStyle>(S.Bold || S.Pill ? FontStyle.Bold : FontStyle.Normal);
                    st.unityTextAlign = new StyleEnum<TextAnchor>(TextAnchor.MiddleCenter);
                    st.alignSelf = new StyleEnum<Align>(Align.Center);
                    text.pickingMode = PickingMode.Ignore;
                    // FM's own colour for the value: a style setter running FM's fatigue style
                    // table on the value, as the MrTini23 skin's fatigue cell does
                    // (A pill takes the level's colour as its fill instead)
                    var setter = S.FatigueFmColours && !S.Pill ? FatigueColourSetter() : null;
                    if (setter != null)
                    {
                        setter.Add(text);
                        parent.Insert(parent.IndexOf(e) + 1, setter);
                        try { setter.BindToData(); } catch { }
                    }
                    else parent.Insert(parent.IndexOf(e) + 1, text);
                    try { text.BindToData(); } catch { }
                    fatigueSince[text.Pointer] = Time.realtimeSinceStartup;
                }
                catch (Exception ex)
                {
                    if (!fatigueFailed) { fatigueFailed = true; Plugin.L.LogWarning("rings: fatigue number: " + ex.Message); }
                    return false;
                }
            }
            var raw = text.text;
            if (!string.IsNullOrEmpty(raw))
            {
                if (!inTable && !cardLogged)
                {
                    cardLogged = true;
                    Plugin.L.LogInfo($"rings: fatigue outside a table reads \"{raw}\"");
                }
                if (!int.TryParse(raw.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n))
                {
                    // Not a number here: FM's icon back, and left alone from now on
                    Outer(text).RemoveFromHierarchy();
                    e.style.display = DisplayStyle.Flex;
                    e.AddToClassList(Skip);
                    return true;
                }
                NoteFatigue(fcls, n);
                // FM's colour came through (the setter added a class)? Else the level's colour from the settings
                bool fmColour = false;
                var holder = text.parent;
                if (holder != null && holder.name == FatigueSetterName)
                {
                    var cl = holder.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                    fmColour = cl != null && cl.Count > baseSetterClasses;
                    if (fmColour)
                    {
                        var names = new List<string>();
                        for (int i = 0; i < cl.Count; i++) names.Add(cl[i]);
                        NoteColour("fatigue", string.Join(" ", names), text.resolvedStyle.color);
                    }
                }
                if (S.Pill) PillColours(text.style, S.FatigueColour(fcls), text);
                else if (fmColour) text.style.color = new StyleColor(StyleKeyword.Null);
                else if (!fatigueSince.TryGetValue(text.Pointer, out var at) || Time.realtimeSinceStartup - at > 1.5f)
                    text.style.color = new StyleColor(S.FatigueColour(fcls));
            }
            e.style.display = DisplayStyle.None;
            return true;
        }

        private static bool fatigueFailed;
        private const string FatigueSetterName = "pfm-fatigue-colour";
        private const int baseSetterClasses = 0;
        private static readonly Dictionary<IntPtr, float> fatigueSince = new Dictionary<IntPtr, float>();

        private static VisualElement Outer(SIText text) =>
            text.parent != null && text.parent.name == FatigueSetterName ? text.parent : text;

        // FM's style tables (the assets FM picks its icons with), run on a value by FM's style
        // function, as the MrTini23 skin's cells do: fatigue, condition and sharpness
        private const string StyleFunction = "ccad53b4192c2ed41ad18bae0726dbe4";
        private const string FatigueTable = "be147936b1349a34ca6722ef089cc248";
        private const string ConditionTable = "256d604ac1ad51a4eaf752c77ba39ef6";
        private const string SharpnessTable = "70baf4c8a65a164498f94427cab0d21c";

        /// <summary>FM's serialised arguments for its style function: key, table, column, flag, path.</summary>
        private static byte[] StyleArgs(string table, string column, string path)
        {
            var o = new List<byte> { 5 };
            void Arg(string type, byte[] payload)
            {
                var t = System.Text.Encoding.ASCII.GetBytes(type);
                o.AddRange(BitConverter.GetBytes(1 + t.Length + payload.Length));
                o.Add((byte)t.Length);
                o.AddRange(t);
                o.AddRange(payload);
            }
            byte[] Str(string v) { var b = System.Text.Encoding.ASCII.GetBytes(v); var r = new List<byte> { 1, (byte)b.Length }; r.AddRange(b); return r.ToArray(); }
            Arg("SI.Bindable.BindingKeyVisualArg", new byte[] { 0 });
            var g = new List<byte> { (byte)table.Length };
            g.AddRange(System.Text.Encoding.ASCII.GetBytes(table));
            g.AddRange(new byte[] { 1, 0, 1, 0 });
            Arg("SI.VisualScripting.AssetReferenceVisualArg", g.ToArray());
            Arg("SI.VisualScripting.StringVisualArg", Str(column));
            Arg("SI.VisualScripting.BooleanVisualArg", new byte[] { 1 });
            Arg("SI.VisualScripting.GenericVisualArg`1[SI.Bindable.BindingPath]", Str(path));
            return o.ToArray();
        }

        private static bool setterFailed;

        private static SIStyleSetter FatigueColourSetter() => StyleSetter(FatigueSetterName, StyleArgs(FatigueTable, "StyleClass", "binding"));

        private static SIStyleSetter StyleSetter(string name, byte[] args)
        {
            // FM 27.2: a style setter made outside FM's own screens has no core set up, and binding
            // it crashes the game (native access violation, which cannot be caught). Rings use the
            // colour of FM's icon level instead.
            if (!setterFailed) { setterFailed = true; Plugin.L.LogInfo("rings: FM's style-table colours off (FM 27.2), using FM's icon level colours"); }
            if (setterFailed) return null;
            try
            {
                var setter = new SIStyleSetter { name = name };
                setter.pickingMode = PickingMode.Ignore;
                setter.style.alignSelf = new StyleEnum<Align>(Align.Center);
                // FM 27.2: the bind function takes the setter interface (ISIStyleSetter), set through BindFunction
                var cfg = new SI.VisualScripting.DataDrivenVisualRunnerConfig<SI.VisualScripting.VisualArgs<BindingBag, ISIStyleSetter>, SI.VisualScripting.VisualArgs>();
                var guid = new SI.Core.AssetGUID(StyleFunction);
                cfg.m_target = guid;
                var vin = new SI.VisualScripting.VariableVisualArgs();
                vin.m_argumentBytes = args;
                vin.OnAfterDeserialize();
                var din = new SI.VisualScripting.DataDrivenVisualArgs<SI.VisualScripting.VisualArgs<BindingBag, ISIStyleSetter>>();
                din.m_variable = vin;
                cfg.m_inputs = din;
                var vout = new SI.VisualScripting.VariableVisualArgs();
                vout.m_argumentBytes = new byte[0];
                vout.OnAfterDeserialize();
                var dout = new SI.VisualScripting.DataDrivenVisualArgs<SI.VisualScripting.VisualArgs>();
                dout.m_variable = vout;
                cfg.m_outputs = dout;
                setter.BindFunction = cfg;
                return setter;
            }
            catch (Exception ex)
            {
                if (!setterFailed) { setterFailed = true; Plugin.L.LogWarning("rings: FM's colours not available, using the settings' colours: " + ex.Message); }
                return null;
            }
        }
        private const string Skip = "pfm-skip";

        private static bool cardLogged;

        private static bool InTooltip(VisualElement e)
        {
            int d = 0;
            for (var p = e.parent; p != null && d < 12; p = p.parent, d++)
                if (HasClass(p, "sitooltip")) return true;
            return false;
        }

        private static bool InTableCell(VisualElement e)
        {
            int d = 0;
            for (var p = e.parent; p != null && d < 12; p = p.parent, d++)
            {
                if (HasClass(p, "sitooltip")) return false;
                if (HasClass(p, "streamed-table__cell")) return true;
            }
            return false;
        }

        // Which fatigue numbers FM draws with which icon, to colour the numbers like FM
        private static readonly SortedDictionary<string, (int min, int max)> fatigueLevels = new SortedDictionary<string, (int, int)>();
        private static float fatigueLogAt;

        private static void NoteFatigue(string cls, int n)
        {
            bool changed = false;
            if (fatigueLevels.TryGetValue(cls, out var r))
            {
                if (n < r.min) { r.min = n; changed = true; }
                if (n > r.max) { r.max = n; changed = true; }
                fatigueLevels[cls] = r;
            }
            else { fatigueLevels[cls] = (n, n); changed = true; }
            if (changed && Time.realtimeSinceStartup > fatigueLogAt)
            {
                fatigueLogAt = Time.realtimeSinceStartup + 5f;
                var parts = new List<string>();
                foreach (var kv in fatigueLevels) parts.Add($"{kv.Key}: {kv.Value.min} to {kv.Value.max}");
                Plugin.L.LogInfo("rings: FM's fatigue icons so far: " + string.Join(", ", parts));
            }
        }

        private const string MoraleName = "pfm-morale";

        /// <summary>
        /// Morale with its word: FM's morale cell without text (the table's) gets the text FM's
        /// own morale cell with text shows, bound to binding.MoraleString, next to the arrow.
        /// </summary>
        private bool HandleMorale(VisualElement e)
        {
            if (e.name != "Morale" || e.parent == null || e.parent.name != "HasPlayer") return false;
            SIText text = null;
            for (int i = 0; i < e.childCount; i++)
                if (e[i].name == MoraleName) { text = e[i].TryCast<SIText>(); break; }
            if (!S.MoraleText) { text?.RemoveFromHierarchy(); return true; }
            if (text != null) { Rebind(text); return true; }
            try
            {
                text = new SIText { name = MoraleName };
                var method = new BindingMethod<SIText>();
                method.m_kind = BindingMethodKind.Direct;
                var direct = new DirectBinding();
                direct.Path = new BindingPath("binding.MoraleString");
                method.m_direct = direct;
                text.TextBinding = method;
                // FM's own morale-with-text cell styles it like this
                foreach (var c in new[] { "text-regular", "white", "padding-left-global-padding-small" }) text.AddToClassList(c);
                text.style.unityTextAlign = new StyleEnum<TextAnchor>(TextAnchor.MiddleLeft);
                text.style.whiteSpace = new StyleEnum<WhiteSpace>(WhiteSpace.NoWrap);
                text.pickingMode = PickingMode.Ignore;
                // The arrow sits in a layer filling the cell: make room beside it
                e.style.flexDirection = new StyleEnum<FlexDirection>(FlexDirection.Row);
                e.style.alignItems = new StyleEnum<Align>(Align.Center);
                e.Add(text);
                try { text.BindToData(); } catch { }
            }
            catch (Exception ex)
            {
                if (!moraleFailed) { moraleFailed = true; Plugin.L.LogWarning("rings: morale text: " + ex.Message); }
            }
            return true;
        }

        private static bool moraleFailed;

        // Which condition percentages FM draws with which heart (its icon level), to match FM
        private static readonly SortedDictionary<string, (int min, int max)> levels = new SortedDictionary<string, (int, int)>();
        private static float levelsLogAt;

        private static void NoteLevel(string cls, int pct)
        {
            var key = cls.Replace("scaling-icons-condition-", "");
            bool changed = false;
            if (levels.TryGetValue(key, out var r))
            {
                if (pct < r.min) { r.min = pct; changed = true; }
                if (pct > r.max) { r.max = pct; changed = true; }
                levels[key] = r;
            }
            else { levels[key] = (pct, pct); changed = true; }
            if (changed && Time.realtimeSinceStartup > levelsLogAt)
            {
                levelsLogAt = Time.realtimeSinceStartup + 5f;
                var parts = new List<string>();
                foreach (var kv in levels) parts.Add($"{kv.Key}: {kv.Value.min}-{kv.Value.max}%");
                Plugin.L.LogInfo("rings: FM's hearts so far: " + string.Join(", ", parts));
            }
        }

        /// <summary>FM's condition or sharpness for the cell, from a hidden bound text.</summary>
        private static int? BoundValue(VisualElement icon, bool sharp, string path = null) => BoundValue(icon, sharp, path, out _);

        private const string HolderName = "pfm-value-holder";

        /// <summary>
        /// FM's condition or sharpness for the cell, from a hidden text bound to it; the text sits in
        /// a style setter running FM's own condition/sharpness table, so it also carries FM's colour.
        /// </summary>
        private static int? BoundValue(VisualElement icon, bool sharp, string path, out Color? fmColour)
        {
            fmColour = null;
            var parent = icon.parent;
            if (parent == null) return null;
            path ??= sharp ? "binding.Sharpness" : "player.Condition";
            SIText text = null;
            VisualElement holder = null;
            for (int i = 0; i < parent.childCount; i++)
            {
                if (parent[i].name == ValueName) { Rebind(parent[i]); text = parent[i].TryCast<SIText>(); break; }
                if (parent[i].name == HolderName && parent[i].childCount > 0) { holder = parent[i]; Rebind(holder); Rebind(holder[0]); text = parent[i][0].TryCast<SIText>(); break; }
            }
            if (text == null)
            {
                try
                {
                    text = new SIText { name = ValueName };
                    var method = new BindingMethod<SIText>();
                    method.m_kind = BindingMethodKind.Direct;
                    var direct = new DirectBinding();
                    direct.Path = new BindingPath(path);
                    method.m_direct = direct;
                    text.TextBinding = method;
                    text.pickingMode = PickingMode.Ignore;
                    holder = S.FmColours ? StyleSetter(HolderName, sharp ? StyleArgs(SharpnessTable, "StyleClass", path) : StyleArgs(ConditionTable, "TextColourStyle", path)) : null;
                    VisualElement hidden = (VisualElement)holder ?? text;
                    var st = hidden.style;
                    st.position = new StyleEnum<Position>(Position.Absolute);
                    st.width = new StyleLength(0f);
                    st.height = new StyleLength(0f);
                    st.opacity = new StyleFloat(0f);
                    st.overflow = new StyleEnum<Overflow>(Overflow.Hidden);
                    hidden.pickingMode = PickingMode.Ignore;
                    if (holder != null) { holder.Add(text); parent.Add(holder); try { holder.TryCast<SIStyleSetter>().BindToData(); } catch { } }
                    else parent.Add(text);
                    try { text.BindToData(); } catch { }
                }
                catch (Exception ex)
                {
                    if (!boundFailed) { boundFailed = true; Plugin.L.LogWarning("rings: can't read FM's value: " + ex.Message); }
                    return null;
                }
            }
            if (holder != null)
            {
                var cl = holder.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                if (cl != null && cl.Count > 0)
                {
                    var c = text.resolvedStyle.color;
                    var names = new List<string>();
                    for (int i = 0; i < cl.Count; i++) names.Add(cl[i]);
                    var tc = text.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                    if (tc != null) for (int i = 0; i < tc.Count; i++) names.Add("text:" + tc[i]);
                    NoteColour(sharp ? "sharpness" : "condition", string.Join(" ", names), c);
                    // White is FM's plain text colour: no colour came through, the bands decide
                    if (!IsWhite(c)) fmColour = c;
                }
            }
            var raw = text.text;
            if (string.IsNullOrEmpty(raw)) return null;
            var digits = new string(raw.Where(char.IsDigit).ToArray());
            if (digits.Length == 0 || digits.Length > 3) return null;
            if (!boundLogged) { boundLogged = true; Plugin.L.LogInfo($"rings: FM's {(sharp ? "sharpness" : "condition")} reads \"{raw}\""); }
            return int.Parse(digits, CultureInfo.InvariantCulture);
        }

        private static bool boundFailed, boundLogged;
        private static readonly HashSet<string> colourNoted = new HashSet<string>();

        /// <summary>Logs once which class FM's style table gave and the colour it makes.</summary>
        private static void NoteColour(string what, string classes, Color c)
        {
            var hex = "#" + ((int)(c.r * 255)).ToString("X2") + ((int)(c.g * 255)).ToString("X2") + ((int)(c.b * 255)).ToString("X2");
            if (colourNoted.Count < 40 && colourNoted.Add(what + classes + hex))
                Plugin.L.LogInfo($"rings: FM's {what} colour: classes '{classes}' give {hex}");
        }

        /// <summary>White or grey: FM's plain text colour, not a colour FM chose for the value.</summary>
        // Also near-white tints (every channel light): a skin's plain text, not a level colour
        private static bool IsWhite(Color c) =>
            Math.Max(c.r, Math.Max(c.g, c.b)) - Math.Min(c.r, Math.Min(c.g, c.b)) < 0.12f ||
            Math.Min(c.r, Math.Min(c.g, c.b)) > 0.7f;

        private static TextElement FirstTextElement(VisualElement e, int depth)
        {
            var t = e.TryCast<TextElement>();
            if (t != null) return t;
            if (depth > 4) return null;
            for (int i = 0; i < e.childCount; i++) { var r = FirstTextElement(e[i], depth + 1); if (r != null) return r; }
            return null;
        }

        private static VisualElement MakeRing()
        {
            float Size = S.Size;
            var ring = new VisualElement { name = RingName };
            var s = ring.style;
            if (S.Pill) PillBox(s);
            else if (S.TextOnly)
            {
                // As wide as the number (100 stays on one line)
            }
            else
            {
                s.width = new StyleLength(Size);
                s.height = new StyleLength(Size);
                s.minWidth = new StyleLength(Size);
            }
            s.flexShrink = new StyleFloat(0f);
            if (!S.Pill)
            {
                var r = new StyleLength(Size / 2f);
                s.borderTopLeftRadius = r;
                s.borderTopRightRadius = r;
                s.borderBottomLeftRadius = r;
                s.borderBottomRightRadius = r;
                var w = new StyleFloat(S.TextOnly ? 0f : S.Border);
                s.borderTopWidth = w;
                s.borderBottomWidth = w;
                s.borderLeftWidth = w;
                s.borderRightWidth = w;
            }
            s.alignItems = new StyleEnum<Align>(Align.Center);
            s.justifyContent = new StyleEnum<Justify>(Justify.Center);
            s.alignSelf = new StyleEnum<Align>(Align.Center);
            // FM's own text element in FM's table text style (body-md), as the fatigue number: the
            // skin's font. Text only: also the table's size; in a ring, the size set for rings
            var label = new SIText { name = "pfm-ring-label" };
            // FM's table text (its morale cell's class, the size of Apps, Goals...)
            label.AddToClassList(S.Flat ? "text-regular" : "body-md");
            label.pickingMode = PickingMode.Ignore;
            var ls = label.style;
            ls.whiteSpace = new StyleEnum<WhiteSpace>(WhiteSpace.NoWrap);
            if (!S.Flat) ls.fontSize = new StyleLength(S.FontSize);
            // FM's rating pill: regular weight
            ls.unityFontStyleAndWeight = new StyleEnum<FontStyle>(S.Bold || S.Pill ? FontStyle.Bold : FontStyle.Normal);
            ls.unityTextAlign = new StyleEnum<TextAnchor>(TextAnchor.MiddleCenter);
            ls.paddingLeft = new StyleLength(0f);
            ls.paddingRight = new StyleLength(0f);
            ls.paddingTop = new StyleLength(0f);
            ls.paddingBottom = new StyleLength(0f);
            ls.marginLeft = new StyleLength(0f);
            ls.marginRight = new StyleLength(0f);
            ls.marginTop = new StyleLength(0f);
            ls.marginBottom = new StyleLength(0f);
            ls.color = new StyleColor(S.Text);
            ring.Add(label);
            return ring;
        }

        /// <summary>
        /// FM's rating pill: the same width and height for every number, fully rounded, a 1px
        /// border; the colours are set by PillColours.
        /// </summary>
        private static void PillBox(IStyle s)
        {
            s.width = new StyleLength(S.PillWidth);
            s.minWidth = new StyleLength(S.PillWidth);
            s.maxWidth = new StyleLength(S.PillWidth);
            s.height = new StyleLength(S.PillHeight);
            s.minHeight = new StyleLength(S.PillHeight);
            s.maxHeight = new StyleLength(S.PillHeight);
            s.flexShrink = new StyleFloat(0f);
            s.flexGrow = new StyleFloat(0f);
            var zero = new StyleLength(0f);
            s.paddingLeft = zero; s.paddingRight = zero; s.paddingTop = zero; s.paddingBottom = zero;
            s.marginTop = zero; s.marginBottom = zero;
            var r = new StyleLength(S.PillHeight / 2f);
            s.borderTopLeftRadius = r; s.borderTopRightRadius = r;
            s.borderBottomLeftRadius = r; s.borderBottomRightRadius = r;
            var w = new StyleFloat(1f);
            s.borderTopWidth = w; s.borderBottomWidth = w; s.borderLeftWidth = w; s.borderRightWidth = w;
            s.alignItems = new StyleEnum<Align>(Align.Center);
            s.justifyContent = new StyleEnum<Justify>(Justify.Center);
            s.alignSelf = new StyleEnum<Align>(Align.Center);
            s.unityTextAlign = new StyleEnum<TextAnchor>(TextAnchor.MiddleCenter);
            s.whiteSpace = new StyleEnum<WhiteSpace>(WhiteSpace.NoWrap);
            s.overflow = new StyleEnum<Overflow>(Overflow.Visible);
        }

        /// <summary>A pill's fill (for its level), border (the fill lightened, as FM's) and text.</summary>
        private static void PillColours(IStyle s, Color level, TextElement text)
        {
            var fill = level;
            s.backgroundColor = new StyleColor(fill);
            var b = new StyleColor(Color.Lerp(fill, Color.white, 0.43f));
            s.borderTopColor = b; s.borderBottomColor = b; s.borderLeftColor = b; s.borderRightColor = b;
            if (text == null) return;
            // A light fill (yellow) takes the dark number, with no edge (a dark shadow under a dark
            // number only blurs it); a dark fill the light number with its edge
            var light = Luminance(fill) > 0.45f;
            text.style.color = new StyleColor(light ? S.PillTextOnLight : S.PillText);
            var ec = S.PillEdgeColour;
            if (light)
            {
                text.style.textShadow = new StyleTextShadow(StyleKeyword.Null);
                text.style.unityTextOutlineWidth = new StyleFloat(StyleKeyword.Null);
            }
            else if (S.PillEdge == "shadow")
            {
                var sh = new TextShadow();
                sh.offset = new Vector2(0f, 1f);
                sh.blurRadius = 2f;
                sh.color = new Color(ec.r, ec.g, ec.b, S.PillEdgeStrength);
                text.style.textShadow = new StyleTextShadow(sh);
                text.style.unityTextOutlineWidth = new StyleFloat(StyleKeyword.Null);
            }
            else if (S.PillEdge == "outline")
            {
                text.style.unityTextOutlineColor = new StyleColor(new Color(ec.r, ec.g, ec.b, 1f));
                text.style.unityTextOutlineWidth = new StyleFloat(0.25f * S.PillEdgeStrength);
                text.style.textShadow = new StyleTextShadow(StyleKeyword.Null);
            }
            else
            {
                text.style.textShadow = new StyleTextShadow(StyleKeyword.Null);
                text.style.unityTextOutlineWidth = new StyleFloat(StyleKeyword.Null);
            }
            // The number's size: set, or FM's rating pill's (its digits 11/12 of the table text's)
            if (S.PillFontSize > 0f) text.style.fontSize = new StyleLength(S.PillFontSize);
            else if (!text.ClassListContains(PillSized) && text.resolvedStyle.fontSize > 1f)
            {
                text.style.fontSize = new StyleLength(text.resolvedStyle.fontSize * 11f / 12f);
                text.AddToClassList(PillSized);
            }
        }
        private const string PillSized = "pfm-pill-sized";

        /// <summary>How light a colour looks (WCAG relative luminance, 0 black to 1 white).</summary>
        private static float Luminance(Color c)
        {
            static float Lin(float v) => v <= 0.03928f ? v / 12.92f : Mathf.Pow((v + 0.055f) / 1.055f, 2.4f);
            return 0.2126f * Lin(c.r) + 0.7152f * Lin(c.g) + 0.0722f * Lin(c.b);
        }

        private static void Paint(VisualElement ring, Color colour, string text)
        {
            var s = ring.style;
            if (S.Pill)
            {
                var lab = ring.childCount > 0 ? ring[0].TryCast<TextElement>() : null;
                PillColours(s, colour, lab);
                if (lab != null && lab.text != text) lab.text = text;
                return;
            }
            var c = new StyleColor(colour);
            s.borderTopColor = c;
            s.borderBottomColor = c;
            s.borderLeftColor = c;
            s.borderRightColor = c;
            s.backgroundColor = new StyleColor(S.Pill ? colour : S.TextOnly ? Color.clear : new Color(colour.r, colour.g, colour.b, S.Fill));
            if (ring.childCount > 0)
            {
                var label = ring[0].TryCast<TextElement>();
                if (label != null)
                {
                    if (label.text != text) label.text = text;
                    // Text only: the number itself in the colour (a dot when the number is off)
                    label.style.color = new StyleColor(S.Pill ? S.PillText : S.TextOnly ? colour : S.Text);
                    if (S.TextOnly && text.Length == 0) label.text = "●";
                }
            }
        }
    }
}
