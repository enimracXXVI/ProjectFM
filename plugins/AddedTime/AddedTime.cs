using System;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.UIElements;

namespace ProjectFM.AddedTime
{
    /// <summary>
    /// Match scoreboard: the added time ("+5") in its own box between the clock and the score,
    /// instead of FM's small "(+5)" next to the clock. FM's text (SIText #AdditionalTime in the
    /// scoreboard's #scorebar) keeps updating itself; the box copies it.
    /// Settings: BepInEx\config\projectFM.FM27.AddedTime.cfg
    /// </summary>
    [BepInPlugin("projectFM.FM27.AddedTime", "ProjectFM Added Time", "1.0.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;
        internal static ConfigEntry<bool> Show;
        internal static ConfigEntry<float> FontSize;
        internal static ConfigEntry<string> TextColour;
        internal static ConfigEntry<string> BoxColour;

        public override void Load()
        {
            L = Log;
            Show = Config.Bind("1. Show", "Box", true, "Added time in its own box between the clock and the score (false: FM's own small text)");
            FontSize = Config.Bind("2. Look", "FontSize", 16f, new ConfigDescription("Size of the added time in pixels", new AcceptableValueRange<float>(10f, 30f)));
            TextColour = Config.Bind("2. Look", "TextColour", "#FFFFFF", "Colour of the added time (#RRGGBB)");
            BoxColour = Config.Bind("2. Look", "BoxColour", "fm", "Box colour (#RRGGBB), or fm for the violet FM gives its own added time");
            ClassInjector.RegisterTypeInIl2Cpp<Runner>();
            AddComponent<Runner>();
            L.LogInfo("added time: loaded");
        }
    }

    public class Runner : MonoBehaviour
    {
        public Runner(IntPtr ptr) : base(ptr) { }

        private const string Mark = "pfm-added-time";
        private float next;
        private static float nextSearch;
        private static VisualElement bar;
        private int errors;
        private static bool told;

        private void Update()
        {
            if (Time.realtimeSinceStartup < next) return;
            next = Time.realtimeSinceStartup + 0.25f;
            try
            {
                // The scoreboard found last time, while it is still on screen; else a search
                // (at most once a second)
                if (bar == null || bar.panel == null)
                {
                    bar = null;
                    if (Time.realtimeSinceStartup < nextSearch) return;
                    nextSearch = Time.realtimeSinceStartup + 1f;
                    foreach (var doc in FindObjectsOfType<UIDocument>())
                    {
                        var root = doc.rootVisualElement;
                        if (root != null && (bar = Find(root, "scorebar", 0)) != null) break;
                    }
                }
                if (bar != null) Handle(bar);
                errors = 0;
            }
            catch (Exception e) { if (++errors <= 3) Plugin.L.LogWarning("added time: " + e.Message); }
        }

        private static void Handle(VisualElement scorebar)
        {
            var fm = FindText(scorebar, "AdditionalTime", 0);
            // The scoreboard block holding the clock: the box goes right after it
            var clock = fm == null ? null : Below(scorebar, fm);
            var box = Child(scorebar, Mark);
            if (fm == null || clock == null || !Plugin.Show.Value)
            {
                box?.RemoveFromHierarchy();
                if (fm != null) Restore(fm);
                return;
            }
            if (box == null)
            {
                box = new VisualElement { name = Mark };
                box.pickingMode = PickingMode.Ignore;
                box.style.flexDirection = FlexDirection.Row;
                box.style.alignItems = Align.Center;
                box.style.justifyContent = Justify.Center;
                box.style.alignSelf = Align.Center;
                box.style.paddingLeft = 8; box.style.paddingRight = 8;
                box.style.borderTopLeftRadius = 4; box.style.borderTopRightRadius = 4;
                box.style.borderBottomLeftRadius = 4; box.style.borderBottomRightRadius = 4;
                box.style.flexShrink = 0f;
                var label = new Label { name = Mark + "-text" };
                label.pickingMode = PickingMode.Ignore;
                label.style.unityFontStyleAndWeight = FontStyle.Bold;
                label.style.unityTextAlign = TextAnchor.MiddleCenter;
                label.style.marginLeft = 0; label.style.marginRight = 0;
                label.style.paddingLeft = 0; label.style.paddingRight = 0;
                box.Add(label);
                scorebar.Insert(scorebar.IndexOf(clock) + 1, box);
                if (!told) { told = true; Plugin.L.LogInfo("added time: box added to the scoreboard"); }
            }
            // FM's text keeps its place in the layout but is not drawn (its binding still updates it)
            var shown = Showing(fm, scorebar);
            var text = (fm.text ?? "").Trim().Trim('(', ')').Trim();
            fm.style.opacity = 0f;
            fm.style.position = Position.Absolute;
            box.style.display = shown && text.Length > 0 ? DisplayStyle.Flex : DisplayStyle.None;
            var lab = box[0].TryCast<Label>();
            if (lab != null && lab.text != text) lab.text = text;
            // The look: the settings; the box as tall as the clock's block
            var bg = Plugin.BoxColour.Value?.Trim() ?? "fm";
            box.style.backgroundColor = new StyleColor(
                bg.Equals("fm", StringComparison.OrdinalIgnoreCase) || !ColorUtility.TryParseHtmlString(bg, out var c)
                    ? fm.resolvedStyle.color : c);
            if (lab != null)
            {
                lab.style.fontSize = Plugin.FontSize.Value;
                lab.style.color = ColorUtility.TryParseHtmlString(Plugin.TextColour.Value?.Trim(), out var tc) ? tc : Color.white;
            }
            var h = clock.resolvedStyle.height;
            if (h > 4f && !float.IsNaN(h)) box.style.height = h;
            box.style.marginRight = clock.resolvedStyle.marginRight;
        }

        private static void Restore(VisualElement fm)
        {
            fm.style.opacity = StyleKeyword.Null;
            fm.style.position = StyleKeyword.Null;
        }

        /// <summary>Whether FM shows its added time (no hidden ancestor up to the scoreboard).</summary>
        private static bool Showing(VisualElement e, VisualElement top)
        {
            for (var p = e.parent; p != null && p != top; p = p.parent)
                if (p.resolvedStyle.display == DisplayStyle.None || p.ClassListContains("hidden")) return false;
            return true;
        }

        /// <summary>The child of `top` that holds `e`.</summary>
        private static VisualElement Below(VisualElement top, VisualElement e)
        {
            for (var p = e; p != null; p = p.parent) if (p.parent == top) return p;
            return null;
        }

        private static TextElement FindText(VisualElement e, string name, int depth)
        {
            if (e.name == name)
            {
                var t = e.TryCast<TextElement>();
                if (t != null) return t;
            }
            if (depth > 30) return null;
            for (int i = 0; i < e.childCount; i++) { var r = FindText(e[i], name, depth + 1); if (r != null) return r; }
            return null;
        }

        private static VisualElement Child(VisualElement e, string name)
        {
            for (int i = 0; i < e.childCount; i++) if (e[i].name == name) return e[i];
            return null;
        }

        private static VisualElement Find(VisualElement e, string name, int depth)
        {
            if (e.name == name) return e;
            if (depth > 60) return null;
            for (int i = 0; i < e.childCount; i++) { var r = Find(e[i], name, depth + 1); if (r != null) return r; }
            return null;
        }
    }
}
