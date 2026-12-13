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
    [BepInPlugin("projectFM.FM27.ClubFacilities", "ProjectFM Club Facilities", "1.1.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;
        internal static ConfigEntry<bool> Show;
        internal static ConfigEntry<string> Label;

        public override void Load()
        {
            L = Log;
            Show = Config.Bind("1. Show", "Training", true, "Training facilities next to each club in offer tables");
            Label = Config.Bind("1. Show", "Label", "Training: ", "Text before FM's word");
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
        private const string ProbeMark = "pfm-facilities-probe";
        // "club.name" first: shows whether the row's club can be read at all (FM's own club name
        // there reads it). Then FM's possible names for the training facilities: all are tried
        // at once on the first row and every result is logged; the first one giving a value is used
        private static readonly string[] Paths =
        {
            "club.name",
            "club.TrainingFacilities",
            "club.TrainingFacilitiesRating",
            "club.TrainingFacilitiesLevel",
            "club.TrainingFacilitiesString",
            "club.TrainingFacilitiesDescription",
            "club.TrainingGround",
            "club.Training",
            "club.Facilities",
            "club.YouthFacilities",
            "club.Club.TrainingFacilities",
        };
        private static string path;
        private static bool probed;
        private static float probeAt;
        private static VisualElement probeBox;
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

        /// <summary>Every possible name on one row, hidden; after a moment, each result logged.</summary>
        private static void Probe(VisualElement loan)
        {
            var holder = loan.parent;
            if (probeBox == null)
            {
                probeBox = new VisualElement { name = ProbeMark };
                probeBox.style.display = DisplayStyle.None;
                foreach (var p in Paths) probeBox.Add(Bound(p, "probe"));
                holder.Add(probeBox);
                for (int i = 0; i < probeBox.childCount; i++) { try { probeBox[i].TryCast<SIText>()?.BindToData(); } catch { } }
                probeAt = Time.realtimeSinceStartup;
                return;
            }
            if (Time.realtimeSinceStartup - probeAt < 2f) return;
            probed = true;
            var results = new List<string>();
            for (int i = 0; i < probeBox.childCount && i < Paths.Length; i++)
            {
                var v = probeBox[i].TryCast<SIText>()?.text;
                results.Add($"{Paths[i]} = \"{v}\"");
                if (i > 0 && path == null && !string.IsNullOrEmpty(v) && Paths[i] != "club.YouthFacilities") path = Paths[i];
            }
            Plugin.L.LogInfo("club facilities: " + string.Join(", ", results));
            Plugin.L.LogInfo(path != null ? "club facilities: training read as " + path : "club facilities: none of these names gives the training facilities");
            probeBox.RemoveFromHierarchy();
        }

        private static void Handle(VisualElement loan)
        {
            var holder = loan.parent;
            if (holder == null) return;
            if (!probed && probeBox != null && probeBox.panel == null) probeBox = null; // screen closed mid-probe
            if (!probed) { if (probeBox == null || probeBox.parent == holder) Probe(loan); return; }
            VisualElement row = null;
            for (int i = 0; i < holder.childCount; i++)
                if (holder[i].name == Mark) { row = holder[i]; break; }
            if (!Plugin.Show.Value || path == null)
            {
                row?.RemoveFromHierarchy();
                loan.style.display = DisplayStyle.Flex;
                return;
            }
            if (row == null)
            {
                // FM's "Loan" again, then the facilities, on one line in FM's own text style
                row = new VisualElement { name = Mark };
                row.style.flexDirection = FlexDirection.Row;
                row.style.alignItems = Align.Center;
                row.pickingMode = PickingMode.Ignore;
                var type = Bound(OfferType, "pfm-type");
                var fac = Bound(path, "pfm-training");
                var classes = loan.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                if (classes != null)
                    for (int i = 0; i < classes.Count; i++) { type.AddToClassList(classes[i]); fac.AddToClassList(classes[i]); }
                fac.style.marginLeft = 0;
                row.Add(type);
                row.Add(fac);
                holder.Insert(holder.IndexOf(loan), row);
                try { type.BindToData(); } catch { }
                try { fac.BindToData(); } catch { }
                loan.style.display = DisplayStyle.None;
                return;
            }
            var facText = row.childCount > 1 ? row[1].TryCast<SIText>() : null;
            var raw = facText?.text;
            // FM's value with the label in front (the binding sets the plain value again on change)
            if (!string.IsNullOrEmpty(raw) && !raw.StartsWith(" · ")) facText.text = " · " + Plugin.Label.Value + raw;
        }
    }
}
