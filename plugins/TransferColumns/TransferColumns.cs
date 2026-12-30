using System;
using System.Collections.Generic;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using Il2CppInterop.Runtime.Attributes;
using Il2CppInterop.Runtime.Injection;
using Il2CppInterop.Runtime.InteropTypes.Arrays;
using SI.Bindable;
using UnityEngine;
using UnityEngine.UIElements;

namespace ProjectFM.TransferColumns
{
    /// <summary>
    /// Transfers screen (News > Transfers): FM's own hidden CA and PA columns (copied from the
    /// squad table, as the column picker's Hidden category shows them) added after Person, and
    /// the table's sorting switched on, so a click on a header sorts by it.
    /// Settings: BepInEx\config\projectFM.FM27.TransferColumns.cfg
    /// </summary>
    [BepInPlugin("projectFM.FM27.TransferColumns", "ProjectFM Transfer Columns", "1.1.0")]
    public class Plugin : BasePlugin
    {
        internal static ManualLogSource L;
        internal static ConfigEntry<string> Columns;
        internal static ConfigEntry<bool> Sorting;

        public override void Load()
        {
            L = Log;
            Columns = Config.Bind("1. Columns", "Add", "hidden-current-ability, hidden-potential-ability",
                "FM squad-table columns added after Person, in this order (names as in projectFM.FM27.MatchColumns-list.txt). Empty: none");
            Sorting = Config.Bind("2. Sorting", "On", true, "Click a header to sort the transfers table by it");
            ClassInjector.RegisterTypeInIl2Cpp<Runner>();
            AddComponent<Runner>();
            L.LogInfo($"transfer columns: loaded ({Columns.Value}; sorting {(Sorting.Value ? "on" : "off")})");
        }
    }

    public class Runner : MonoBehaviour
    {
        public Runner(IntPtr ptr) : base(ptr) { }

        private const string Prefix = "pfm-";
        private float next;
        private int errors;
        private bool toldWaiting, toldPaths;
        // Copies of FM's squad-table columns (FM unloads that table when you leave the squad screen)
        private static readonly Dictionary<string, TableTemplate.RowData> kept = new();
        private static readonly HashSet<string> missing = new();
        private static readonly HashSet<IntPtr> done = new();

        private void Update()
        {
            if (Time.realtimeSinceStartup < next) return;
            next = Time.realtimeSinceStartup + 1f;
            try { Run(); errors = 0; }
            catch (Exception e) { if (++errors <= 3) Plugin.L.LogWarning("transfer columns: " + e); }
        }

        [HideFromIl2Cpp]
        private void Run()
        {
            var tables = new List<StreamedTable>();
            foreach (var doc in FindObjectsOfType<UIDocument>())
            {
                var root = doc.rootVisualElement;
                if (root == null) continue;
                var hub = Find(root, "TransfersTable", 0);
                if (hub != null) Tables(hub, tables, 0);
            }
            if (tables.Count == 0) return;
            Keep();
            foreach (var t in tables)
            {
                if (Plugin.Sorting.Value && t.DisableSorting) { t.DisableSorting = false; Plugin.L.LogInfo($"transfer columns: sorting on in '{t.name}'"); }
                if (!done.Contains(t.Pointer) && AddTo(t)) done.Add(t.Pointer);
            }
        }

        /// <summary>The wanted squad-table columns, copied while FM's squad table is loaded.</summary>
        [HideFromIl2Cpp]
        private void Keep()
        {
            var want = Wanted();
            if (want.TrueForAll(id => kept.ContainsKey(id) || missing.Contains(id))) return;
            TableTemplate players = null;
            foreach (var t in Resources.FindObjectsOfTypeAll<TableTemplate>())
                if (t != null && t.name == "PlayerTableFactory") { players = t; break; }
            if (players == null)
            {
                if (!toldWaiting) { toldWaiting = true; Plugin.L.LogInfo("transfer columns: FM's squad table is not loaded yet; open your squad screen once, then the transfers screen again"); }
                return;
            }
            var rows = players.RowDataList;
            foreach (var id in want)
            {
                if (kept.ContainsKey(id) || missing.Contains(id)) continue;
                TableTemplate.RowData src = null;
                for (int i = 0; i < rows.Length; i++) if (rows[i].m_id == id) { src = rows[i]; break; }
                if (src == null) { missing.Add(id); Plugin.L.LogWarning($"transfer columns: there is no FM column '{id}'"); continue; }
                var copy = src.MemberwiseClone().Cast<TableTemplate.RowData>();
                copy.m_valueBindings = Remaps(src.m_valueBindings, null);
                copy.m_footerValueBindings = Remaps(src.m_footerValueBindings, null);
                kept[id] = copy;
                Plugin.L.LogInfo($"transfer columns: '{id}' copied (values {Describe(src.m_valueBindings)}; sort '{src.m_sortBinding?.m_path}')");
            }
        }

        /// <summary>Adds the columns to one transfers table, fed by its row's person. True when done.</summary>
        [HideFromIl2Cpp]
        private bool AddTo(StreamedTable table)
        {
            var ids = table.m_columnIDs;
            if (ids == null || ids.Count == 0) return false;
            // The person column: the one whose cell is fed a person; its path is where each row keeps him
            string personCol = null, person = null;
            for (int i = 0; i < ids.Count && person == null; i++)
            {
                var e = table.GetColumnEntry(ids[i]);
                var maps = e?.m_valueBindings;
                if (maps == null) continue;
                for (int j = 0; j < maps.Count; j++)
                    if (string.Equals(maps[j].from, "person", StringComparison.OrdinalIgnoreCase) && maps[j].to != null)
                    { person = maps[j].to.m_path; personCol = ids[i]; break; }
            }
            // Else: a person or name column, fed through its cell's binding
            for (int i = 0; i < ids.Count && person == null; i++)
            {
                var id = ids[i].ToLowerInvariant();
                if (!id.Contains("person") && !id.Contains("name")) continue;
                var maps = table.GetColumnEntry(ids[i])?.m_valueBindings;
                if (maps == null) continue;
                for (int j = 0; j < maps.Count; j++)
                    if (string.Equals(maps[j].from, "binding", StringComparison.OrdinalIgnoreCase) && maps[j].to != null)
                    { person = maps[j].to.m_path; personCol = ids[i]; break; }
            }
            if (!toldPaths)
            {
                toldPaths = true;
                for (int i = 0; i < ids.Count; i++)
                {
                    var e = table.GetColumnEntry(ids[i]);
                    Plugin.L.LogInfo($"transfer columns: FM column '{ids[i]}': values {Describe(e?.m_valueBindings)}; sort '{e?.m_sortBinding?.m_path}'; sortable {table.CanSortColumn(ids[i])}");
                }
            }
            if (person == null) { Plugin.L.LogWarning($"transfer columns: no person column in '{table.name}'"); return true; }
            // FM's table definition: the one holding this table's person column
            var mine = table.GetColumnEntry(personCol);
            TableTemplate template = null;
            foreach (var t in Resources.FindObjectsOfTypeAll<TableTemplate>())
            {
                if (t == null) continue;
                var rows = t.RowDataList;
                for (int i = 0; i < rows.Length && template == null; i++) if (rows[i].Pointer == mine.Pointer) template = t;
                if (template != null) break;
            }
            if (template == null) { Plugin.L.LogWarning("transfer columns: FM's table definition not found"); return false; }
            var add = new List<TableTemplate.RowData>();
            foreach (var id in Wanted())
            {
                if (!kept.TryGetValue(id, out var src)) continue;
                bool there = false;
                foreach (var r in template.RowDataList) if (r.m_id == Prefix + id) there = true;
                if (there) continue;
                var row = src.MemberwiseClone().Cast<TableTemplate.RowData>();
                row.m_id = Prefix + id;
                row.m_sortBinding = new BindingPath(Move(src.m_sortBinding?.m_path ?? "", person));
                row.m_valueBindings = Remaps(src.m_valueBindings, person);
                row.m_footerValueBindings = Remaps(src.m_footerValueBindings, null);
                add.Add(row);
            }
            if (add.Count > 0)
            {
                var old = template.RowDataList;
                var grown = new Il2CppReferenceArray<TableTemplate.RowData>(old.Length + add.Count);
                for (int i = 0; i < old.Length; i++) grown[i] = old[i];
                for (int i = 0; i < add.Count; i++) grown[old.Length + i] = add[i];
                template.m_rowData = grown;
                var lookup = template.m_rowDataLookup;
                if (lookup != null) foreach (var r in add) lookup[r.m_id] = r;
                Plugin.L.LogInfo($"transfer columns: {add.Count} columns added to '{template.name}' (person is '{person}')");
            }
            // Into the table on screen, after Person. This table has no view list, so FM's own
            // InsertColumnBeside fails: the columns go into its view, then FM applies the view again
            var view = table.m_streamedTableView ?? table.m_sourceView;
            var cfg = view?.m_tableConfig;
            if (cfg == null) { Plugin.L.LogWarning("transfer columns: the table has no view"); return true; }
            int at = -1;
            for (int i = 0; i < cfg.Count; i++) if (cfg[i].m_columnID == personCol) at = i;
            if (at < 0) { Plugin.L.LogWarning($"transfer columns: '{personCol}' is not in the view"); return true; }
            var model = cfg[at];
            int n = 0;
            foreach (var id in Wanted())
            {
                if (!kept.TryGetValue(id, out var src)) continue;
                at++;
                if (Has(cfg, Prefix + id)) continue;
                cfg.Insert(at, Column(model, Prefix + id, src.m_defaultWidth));
                n++;
            }
            if (n > 0)
            {
                table.ApplyViewColumns();
                if (!table.m_columnIDs.Contains(Prefix + Wanted()[0])) table.TrySetColumnsAndSort();
                Plugin.L.LogInfo($"transfer columns: {n} columns put in '{table.name}' ({(table.m_columnIDs.Contains(Prefix + Wanted()[0]) ? "shown" : "not shown yet")})");
            }
            return kept.Count > 0;
        }

        private static bool Has(Il2CppSystem.Collections.Generic.List<StreamedTableView.ColumnConfiguration> list, string id)
        {
            for (int i = 0; i < list.Count; i++) if (list[i].m_columnID == id) return true;
            return false;
        }

        /// <summary>A view column like `model` (FM's Person column) for one of ours, at FM's width.</summary>
        private static StreamedTableView.ColumnConfiguration Column(StreamedTableView.ColumnConfiguration model, string id, float width)
        {
            var c = model.MemberwiseClone().Cast<StreamedTableView.ColumnConfiguration>();
            c.m_columnID = id;
            if (model.m_columnMetadata != null)
            {
                var m = model.m_columnMetadata.MemberwiseClone().Cast<StreamedTableView.ColumnMetadata>();
                float w = width > 0 ? width : 60f;
                m.m_widthOverride = w;
                m.m_minWidthOverride = w;
                c.m_columnMetadata = m;
            }
            return c;
        }

        [HideFromIl2Cpp]
        private static List<string> Wanted()
        {
            var l = new List<string>();
            foreach (var p in (Plugin.Columns.Value ?? "").Split(','))
            {
                var id = p.Trim().ToLowerInvariant();
                if (id.Length > 0) l.Add(id);
            }
            return l;
        }

        /// <summary>A squad-table path for the transfers table: binding.X (the player) becomes person.X.</summary>
        private static string Move(string path, string person)
        {
            if (string.IsNullOrEmpty(path) || person == null) return path;
            if (path.Equals("binding", StringComparison.OrdinalIgnoreCase)) return person;
            if (path.StartsWith("binding.", StringComparison.OrdinalIgnoreCase)) return person + path.Substring(7);
            return path;
        }

        private static Il2CppSystem.Collections.Generic.List<RemapInfo> Remaps(Il2CppSystem.Collections.Generic.List<RemapInfo> src, string person)
        {
            var list = new Il2CppSystem.Collections.Generic.List<RemapInfo>();
            if (src == null) return list;
            // The interop's List<struct>.Add drops the value; FM's own Add, called through reflection, keeps it
            var add = list.GetIl2CppType().GetMethod("Add");
            for (int i = 0; i < src.Count; i++)
            {
                var m = src[i];
                if (person != null && m.to != null) m.to = new BindingPath(Move(m.to.m_path, person));
                var args = new Il2CppReferenceArray<Il2CppSystem.Object>(1);
                args[0] = m;
                add.Invoke(list, args);
            }
            return list;
        }

        private static string Describe(Il2CppSystem.Collections.Generic.List<RemapInfo> maps)
        {
            if (maps == null || maps.Count == 0) return "none";
            var parts = new List<string>();
            for (int i = 0; i < maps.Count; i++) parts.Add($"{maps[i].from}->{maps[i].to?.m_path}");
            return string.Join(", ", parts);
        }

        private static void Tables(VisualElement e, List<StreamedTable> into, int depth)
        {
            var t = e.TryCast<StreamedTable>();
            if (t != null) { into.Add(t); return; }
            if (depth > 40) return;
            for (int i = 0; i < e.childCount; i++) Tables(e[i], into, depth + 1);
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
