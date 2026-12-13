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
    [BepInPlugin("projectFM.FM27.ClubFacilities", "ProjectFM Club Facilities", "1.3.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;
        internal static ConfigEntry<bool> Show;
        internal static ConfigEntry<string> Label;
        internal static ConfigEntry<ShowAs> As;

        public override void Load()
        {
            L = Log;
            Show = Config.Bind("1. Show", "Training", true, "Training facilities next to each club in offer tables");
            Label = Config.Bind("1. Show", "Label", "Training: ", "Text before FM's value");
            As = Config.Bind("1. Show", "ShowAs", ShowAs.Word,
                "Word = Superb, Description = Superb training facilities, Number = 19 (FM's 0-20 level), WordAndNumber = Superb (19)");
            ClassInjector.RegisterTypeInIl2Cpp<Runner>();
            AddComponent<Runner>();
            L.LogInfo("club facilities: loaded");
        }
    }

    public enum ShowAs { Word, Description, Number, WordAndNumber }

    public class Runner : MonoBehaviour
    {
        public Runner(IntPtr ptr) : base(ptr) { }

        private const string OfferType = "binding.TransferOfferTypeString";
        private const string Mark = "pfm-facilities";
        // FM's own names (FM.UI.ClubReference.TrainingFacilityRating, a FacilityRatingReference)
        private const string Word = "club.TrainingFacilityRating.DescriptionShort";
        private const string Long = "club.TrainingFacilityRating.Description";
        private const string Number = "club.TrainingFacilityRating.Rating";

        private static string[] PathsFor(ShowAs a) => a switch
        {
            ShowAs.Description => new[] { Long },
            ShowAs.Number => new[] { Number },
            ShowAs.WordAndNumber => new[] { Word, Number },
            _ => new[] { Word },
        };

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
            var mode = Plugin.As.Value;
            var name = Mark + "-" + mode;
            VisualElement row = null;
            for (int i = holder.childCount - 1; i >= 0; i--)
            {
                var c = holder[i];
                if (c.name == name) row = c;
                else if (c.name != null && c.name.StartsWith(Mark)) c.RemoveFromHierarchy(); // ShowAs changed
            }
            if (!Plugin.Show.Value)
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
                foreach (var p in PathsFor(mode)) texts.Add(Bound(p, "pfm-training"));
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
            // (the binding sets the plain value again when it changes)
            for (int i = 1; i < row.childCount; i++)
            {
                var t = row[i].TryCast<SIText>();
                var raw = t?.text;
                if (string.IsNullOrEmpty(raw)) continue;
                if (i == 1 && !raw.StartsWith(" · ")) t.text = " · " + Plugin.Label.Value + raw;
                else if (i == 2 && !raw.StartsWith(" (")) t.text = " (" + raw + ")";
            }
        }
    }
}
