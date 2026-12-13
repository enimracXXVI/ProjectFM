using System;
using System.IO;
using System.Text;
using BepInEx;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

namespace ProjectFM.ScreenDump
{
    /// <summary>
    /// Press F9 in FM27 to write what the screen is made of (every element's type, name, style
    /// classes and text) to a file next to this plugin. Reads only; changes nothing in the game.
    /// Used to build ProjectFM's plugins for a screen without guessing.
    /// </summary>
    [BepInPlugin("projectfm.screendump", "ProjectFM Screen Dump", "1.5.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;

        public override void Load()
        {
            L = Log;
            ClassInjector.RegisterTypeInIl2Cpp<Dumper>();
            AddComponent<Dumper>();
            L.LogInfo("ProjectFM screen dump loaded: press F9 on a screen to save it.");
        }
    }

    public class Dumper : MonoBehaviour
    {
        public Dumper(IntPtr ptr) : base(ptr) { }

        private static readonly string Folder =
            Path.GetDirectoryName(typeof(Dumper).Assembly.Location) ?? Paths.PluginPath;

        private void Update()
        {
            try
            {
                var kb = Keyboard.current;
                if (kb == null || !kb.f9Key.wasPressedThisFrame) return;
                var file = Path.Combine(Folder, $"screen-{DateTime.Now:yyyyMMdd-HHmmss}.txt");
                int n = Dump(file);
                Plugin.L.LogInfo($"screen dump: {n} elements written to {file}");
            }
            catch (Exception e) { Plugin.L.LogWarning("screen dump: " + e.Message); }
        }

        private static string Classes(VisualElement e)
        {
            try
            {
                var list = e.GetClasses().TryCast<Il2CppSystem.Collections.Generic.List<string>>();
                if (list == null) return "";
                var sb = new StringBuilder();
                int n = list.Count;
                for (int i = 0; i < n && i < list.Count; i++)
                {
                    if (sb.Length > 0) sb.Append(' ');
                    sb.Append(list[i]);
                }
                return sb.ToString();
            }
            catch { return "?"; }
        }

        private static int Dump(string file)
        {
            int count = 0;
            var sb = new StringBuilder();
            // Every runtime panel's whole tree (FM draws some parts, like the player page header,
            // outside its UIDocuments); the UIDocuments only if the panel list is not available
            bool any = false;
            try
            {
                var panels = UIElementsRuntimeUtility.GetSortedPlayerPanels();
                for (int i = 0; i < panels.Count; i++)
                {
                    var tree = panels[i]?.visualTree;
                    if (tree == null) continue;
                    any = true;
                    sb.Append("##### Panel ").Append(i).Append('\n');
                    Walk(tree, 0, sb, ref count);
                }
            }
            catch (System.Exception e) { sb.Append("##### panels: ").Append(e.Message).Append('\n'); }
            if (!any)
                foreach (var doc in UnityEngine.Object.FindObjectsOfType<UIDocument>())
                {
                    var root = doc.rootVisualElement;
                    if (root == null) continue;
                    sb.Append("##### UIDocument ").Append(doc.name).Append('\n');
                    Walk(root, 0, sb, ref count);
                }
            File.WriteAllText(file, sb.ToString());
            return count;
        }

        private static readonly string[] BoundTypes =
        {
            "SIText", "SIImage", "SIVisible", "BindableSwitchElement", "SIStyleSetter", "BindingRemapper",
            "BindingSetter", "BindingVariables", "SIStepper",
        };

        /// <summary>
        /// The data paths an element is bound to: its stored fields only (never a getter that
        /// runs game code), followed a few levels into FM's binding objects; paths inside a visual
        /// function's arguments are the readable words in its argument bytes.
        /// </summary>
        private static string Bindings(VisualElement e, string type)
        {
            if (Array.IndexOf(BoundTypes, type) < 0) return "";
            var t = Type.GetType("SI.Bindable." + type + ", SI.Bindable") ?? FindType(type);
            if (t == null) return "";
            var cast = typeof(Il2CppInterop.Runtime.InteropTypes.Il2CppObjectBase).GetMethod("TryCast")!.MakeGenericMethod(t);
            var obj = cast.Invoke(e, null);
            if (obj == null) return "";
            var found = new System.Collections.Generic.List<string>();
            // A remapper's mappings (what each name inside it reads): a list, so read here
            if (type == "BindingRemapper") Remaps(e, found);
            // A text worked out by a visual function: what goes into it (data paths, words)
            if (type == "SIText") FunctionInputs(e, found);
            Collect(obj, 0, "", found);
            return string.Join("; ", found);
        }

        private static void FunctionInputs(VisualElement e, System.Collections.Generic.List<string> found)
        {
            try
            {
                var t = e.TryCast<SI.Bindable.SIText>();
                if (t == null) return;
                var b = t.m_textBinding;
                if (b == null || b.m_kind != SI.Bindable.BindingMethodKind.VisualFunction) return;
                var vf = b.m_visualFunction;
                if (vf == null) return;
                try { found.Add("fn " + vf.Target); } catch { }
                var ins = vf.m_inputs;
                if (ins == null) return;
                int n = ins.Count;
                for (int i = 0; i < n && i < 8; i++)
                {
                    string v = null;
                    try
                    {
                        var arg = ins[i];
                        var o = arg?.TryCast<Il2CppSystem.Object>();
                        string kind = null;
                        try { kind = o?.GetIl2CppType().Name; } catch { }
                        string path = null;
                        try { path = arg.TryCast<SI.VisualScripting.VisualArg<SI.Bindable.BindingPath>>()?.m_value?.m_path; } catch { }
                        string str = null;
                        try { str = arg.TryCast<SI.VisualScripting.VisualArg<string>>()?.m_value; } catch { }
                        v = path ?? (str != null ? "'" + str + "'" : null) ?? o?.ToString();
                        if (kind != null) v = kind + ":" + v;
                    }
                    catch (Exception ex) { v = "?" + ex.GetType().Name; }
                    if (!string.IsNullOrEmpty(v)) found.Add("in" + i + "=" + (v.Length > 100 ? v.Substring(0, 100) : v));
                }
            }
            catch (Exception ex) { found.Add("fn error " + ex.GetType().Name); }
        }

        private static void Remaps(VisualElement e, System.Collections.Generic.List<string> found)
        {
            try
            {
                var rm = e.TryCast<SI.Bindable.BindingRemapper>();
                var maps = rm?.Mappings;
                if (maps == null) return;
                for (int i = 0; i < maps.Count && i < 12; i++)
                {
                    var m = maps[i];
                    string to = null;
                    try { to = m.to?.m_path; } catch { }
                    found.Add("map " + m.from + "->" + (to ?? "?"));
                }
            }
            catch (Exception ex) { found.Add("map error " + ex.GetType().Name); }
        }

        private static Type FindType(string name)
        {
            foreach (var a in AppDomain.CurrentDomain.GetAssemblies())
            {
                if (!a.GetName().Name.StartsWith("SI.")) continue;
                foreach (var t in SafeTypes(a))
                    if (t.Name == name && typeof(VisualElement).IsAssignableFrom(t)) return t;
            }
            return null;
        }

        private static Type[] SafeTypes(System.Reflection.Assembly a)
        {
            try { return a.GetTypes(); } catch { return Array.Empty<Type>(); }
        }

        private static void Collect(object obj, int depth, string at, System.Collections.Generic.List<string> found)
        {
            if (obj == null || depth > 4 || found.Count > 12) return;
            var t = obj.GetType();
            for (var tt = t; tt != null && tt.Namespace != null && (tt.Namespace.StartsWith("SI") || tt.Namespace.StartsWith("Il2CppSI")); tt = tt.BaseType)
            {
                foreach (var pr in tt.GetProperties(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.DeclaredOnly))
                {
                    // Stored fields only: Il2CppInterop gives each one a NativeFieldInfoPtr_ entry
                    if (tt.GetField("NativeFieldInfoPtr_" + pr.Name, System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static) == null) continue;
                    object v;
                    try { v = pr.GetValue(obj); } catch { continue; }
                    if (v == null) continue;
                    var name = at.Length > 0 ? at + "." + pr.Name : pr.Name;
                    if (v is string str)
                    {
                        if (str.Length > 0 && str.Length < 120 && (pr.Name.Contains("path", StringComparison.OrdinalIgnoreCase) || str.Contains('.')))
                            found.Add(name + "=" + str);
                    }
                    else if (v is Il2CppInterop.Runtime.InteropTypes.Arrays.Il2CppStructArray<byte> bytes)
                    {
                        var words = Words(bytes);
                        if (words.Length > 0) found.Add(name + "=[" + words + "]");
                    }
                    else if (v.GetType().IsEnum || v is bool || v is int)
                    {
                        if (pr.Name == "m_kind") found.Add(name + "=" + v);
                    }
                    else if (v.GetType().Namespace != null && v.GetType().Namespace.StartsWith("SI") && Followed(v.GetType().Name))
                        Collect(v, depth + 1, name, found);
                }
            }
        }

        // Binding objects only (not the game data a binder holds)
        private static bool Followed(string type) =>
            type.Contains("Binding") || type.Contains("Path") || type.Contains("Visual") || type.Contains("Args")
            || type.Contains("Config") || type.Contains("Core") || type.Contains("Method");

        private static string Words(Il2CppInterop.Runtime.InteropTypes.Arrays.Il2CppStructArray<byte> bytes)
        {
            var sb = new StringBuilder();
            var cur = new StringBuilder();
            int n = Math.Min(bytes.Length, 4000);
            for (int i = 0; i <= n; i++)
            {
                char c = i < n ? (char)bytes[i] : '\0';
                if (char.IsLetterOrDigit(c) || c == '.' || c == '_') { cur.Append(c); continue; }
                var w = cur.ToString();
                if (w.Length >= 4 && !w.StartsWith("SI.") && !w.StartsWith("System") && sb.Length < 400)
                {
                    if (sb.Length > 0) sb.Append(", ");
                    sb.Append(w);
                }
                cur.Clear();
            }
            return sb.ToString();
        }

        private static void Walk(VisualElement e, int depth, StringBuilder sb, ref int count)
        {
            if (depth > 150) return;
            count++;
            string type;
            try { type = e.GetIl2CppType().Name; } catch { type = "?"; }
            bool shown = true;
            try { shown = e.resolvedStyle.display != DisplayStyle.None; } catch { }
            sb.Append(' ', depth).Append(type);
            if (!string.IsNullOrEmpty(e.name)) sb.Append(" #").Append(e.name);
            var cls = Classes(e);
            if (cls.Length > 0) sb.Append(" .").Append(cls.Replace(" ", " ."));
            if (!shown) sb.Append(" [hidden]");
            try
            {
                var te = e.TryCast<TextElement>();
                if (te != null && !string.IsNullOrEmpty(te.text))
                {
                    var t = te.text.Replace('\n', ' ');
                    sb.Append(" \"").Append(t.Length > 80 ? t.Substring(0, 80) + "…" : t).Append('"');
                }
            }
            catch { }
            // What the element is bound to (FM's data paths), so a plugin reads the same data
            try
            {
                var b = Bindings(e, type);
                if (b.Length > 0) sb.Append(" {").Append(b).Append('}');
            }
            catch { }
            sb.Append('\n');
            int n;
            // The full hierarchy: e[i] only lists an element's content box, so a scroll view or
            // grid would hide whatever sits beside it (FM's player page header does)
            try { n = e.hierarchy.childCount; } catch { return; }
            for (int i = 0; i < n; i++)
            {
                VisualElement c;
                try { c = e.hierarchy[i]; } catch { continue; }
                if (c != null) Walk(c, depth + 1, sb, ref count);
            }
        }
    }
}
