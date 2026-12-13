using System;
using System.Collections.Generic;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Injection;
using SI.Bindable;
using UnityEngine;
using UnityEngine.UIElements;

namespace ProjectFM.ClubFacilities
{
    /// <summary>
    /// Transfer and loan offer tables (news "Loan offers made for ..."): each club's training
    /// facilities next to the offer type, "Loan · Training: Superb". FM's row is the offer
    /// (binding.TransferOfferTypeString); the club cell sees the offering club as "club" (FM's
    /// own remapper there reads club.name). Settings: BepInEx\config\projectFM.FM27.ClubFacilities.cfg
    /// </summary>
    [BepInPlugin("projectFM.FM27.ClubFacilities", "ProjectFM Club Facilities", "1.4.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;
        internal static ConfigEntry<bool> Show;
        internal static ConfigEntry<string> Label;
        internal static ConfigEntry<bool> Word;
        internal static ConfigEntry<bool> Number;

        public override void Load()
        {
            L = Log;
            Show = Config.Bind("1. Show", "Training", true, "Training facilities next to each club in offer tables");
            Word = Config.Bind("1. Show", "Word", true, "FM's word, e.g. Superb");
            Number = Config.Bind("1. Show", "Number", true, "FM's 0-20 level, e.g. 19 (in brackets after the word)");
            Label = Config.Bind("1. Show", "Label", "Training:", "Text before the facilities (empty for none)");
            try
            {
                // settings from older versions (ShowAs) dropped from the file
                var prop = typeof(ConfigFile).GetProperty("OrphanedEntries",
                    System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public);
                if (prop?.GetValue(Config) is System.Collections.IDictionary o && o.Count > 0) { o.Clear(); Config.Save(); }
            }
            catch { }
            ClassInjector.RegisterTypeInIl2Cpp<Runner>();
            AddComponent<Runner>();
            L.LogInfo("club facilities: loaded");
        }
    }

    public class Runner : MonoBehaviour
    {
        public Runner(IntPtr ptr) : base(ptr) { }

        private const string OfferType = "binding.TransferOfferTypeString";
        private const string Mark = "pfm-facilities";
        // FM's own names (FM.UI.ClubReference.TrainingFacilityRating, a FacilityRatingReference)
        private const string Word = "club.TrainingFacilityRating.DescriptionShort";
        private const string Number = "club.TrainingFacilityRating.Rating";

        private static string[] Paths()
        {
            var p = new List<string>();
            if (Plugin.Word.Value) p.Add(Word);
            if (Plugin.Number.Value) p.Add(Number);
            return p.ToArray();
        }

        // what the row was built with: a settings change rebuilds it
        private static string Key() => (Plugin.Word.Value ? "w" : "") + (Plugin.Number.Value ? "n" : "");

        /// <summary>Label (with a space after it) before the first value, the number in brackets after the word.</summary>
        private static string Decorate(string raw, bool first, bool bracket)
        {
            var label = Plugin.Label.Value?.Trim() ?? "";
            var v = bracket ? "(" + raw + ")" : raw;
            if (!first) return " " + v;
            return " · " + (label.Length > 0 ? label + " " : "") + v;
        }

        private float next;
        private int errors;

        private void Update()
        {
            if (Time.realtimeSinceStartup < next) return;
            next = Time.realtimeSinceStartup + 0.3f;
            try
            {
                foreach (var doc in FindObjectsOfType<UIDocument>())
                {
                    var root = doc.rootVisualElement;
                    if (root != null) Walk(root, 0);
                }
                errors = 0;
            }
            catch (Exception e) { if (++errors <= 3) Plugin.L.LogWarning("club facilities: " + e.Message); }
        }

        private static void Walk(VisualElement e, int depth)
        {
            if (depth > 120) return;
            if (e.name == "text" && IsOfferType(e)) { Handle(e); return; }
            for (int i = 0; i < e.childCount; i++) Walk(e[i], depth + 1);
        }

        private static bool IsOfferType(VisualElement e)
        {
            var t = e.TryCast<SIText>();
            if (t == null) return false;
            try
            {
                var b = t.m_textBinding;
                return b != null && b.m_kind == BindingMethodKind.Direct && b.m_direct?.Path?.m_path == OfferType;
            }
            catch { return false; }
        }

        private static SIText Bound(string p, string name)
        {
            var t = new SIText { name = name };
            var m = new BindingMethod<SIText>();
            m.m_kind = BindingMethodKind.Direct;
            var d = new DirectBinding();
            d.Path = new BindingPath(p);
            m.m_direct = d;
            t.TextBinding = m;
            t.pickingMode = PickingMode.Ignore;
            return t;
        }

        private static void Handle(VisualElement loan)
        {
            var holder = loan.parent;
            if (holder == null) return;
            var name = Mark + "-" + Key();
            VisualElement row = null;
            for (int i = holder.childCount - 1; i >= 0; i--)
            {
                var c = holder[i];
                if (c.name == name) row = c;
                else if (c.name != null && c.name.StartsWith(Mark)) c.RemoveFromHierarchy(); // settings changed
            }
            if (!Plugin.Show.Value || Key() == "")
            {
                row?.RemoveFromHierarchy();
                loan.style.display = DisplayStyle.Flex;
                return;
            }
            if (row == null)
            {
                // FM's "Loan" again, then the facilities, on one line in FM's own text style
                row = new VisualElement { name = name };
                row.style.flexDirection = FlexDirection.Row;
                row.style.alignItems = Align.Center;
                row.pickingMode = PickingMode.Ignore;
                var texts = new List<SIText> { Bound(OfferType, "pfm-type") };
                foreach (var p in Paths()) texts.Add(Bound(p, "pfm-training"));
                var classes = loan.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                foreach (var t in texts)
                {
                    if (classes != null)
                        for (int i = 0; i < classes.Count; i++) t.AddToClassList(classes[i]);
                    t.style.marginLeft = 0;
                    row.Add(t);
                }
                holder.Insert(holder.IndexOf(loan), row);
                foreach (var t in texts) { try { t.BindToData(); } catch { } }
                loan.style.display = DisplayStyle.None;
                return;
            }
            // FM's values with the label in front, the number in brackets after a word
            // (the binding sets the plain value again when it changes; decorated text starts with a space)
            for (int i = 1; i < row.childCount; i++)
            {
                var t = row[i].TryCast<SIText>();
                var raw = t?.text;
                if (string.IsNullOrEmpty(raw) || raw.StartsWith(" ")) continue;
                t.text = Decorate(raw, i == 1, i == 2);
            }
        }
    }
}
