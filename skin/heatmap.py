"""
ProjectFM skin, match heatmap. Builds the edited gameworld UI bundle from a copy of FM's.

Usage (python -I):
    python -I heatmap.py <copy of FM's ui-visualtreeassets_assets_gameworldvisualtreeassetpreload.bundle> <out bundle>

FM's heatmap belongs to a match and is drawn for whoever is selected in it, so the player menu of
the match squad bar (SquadOverviewPlayerDropdownRow: it gets the menu row, the match, and the
clicked player's match info) gets FM's heatmap with that player selected, using FM's own
visual functions:
  fixture   = the match
  list      = the heatmap player list of the human team's side (match.IsHomeTeamHuman)
  slot i    = item i of the list, when the list has more than i items
  picked    = the slot whose player has the clicked person's Unique ID
  heatmap   = the human side's heatmap, with "person" = picked (what FM's heatmap reads)
  FMHeatMap draws heatmap.SubjectTeamPlayerData (as FM's own match heatmap block does), twice:
  possession mode 1 (In Possession) and 2 (Out of Possession).
The ProjectFM Match Faces plugin moves the drawn map into its stats box (element pfm-heatmap).
"""
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools"))
import vta  # noqa: E402
from build import (  # noqa: E402
    CHOOSE, COMPARE_INT, COMPARE_PATHS, COUNT, ITEM, SET, Enum, Path, Tree, func)

DROPDOWN_ROW = "140e068023343cf4cb747bc4f2e58ccc"   # SquadOverviewPlayerDropdownRow
ROOT = 1001                                         # its BindingExpect (row, match, ...)
PLAYER_ICON_GATE = 1004                             # its SIVisible "PlayerIcon" (shown on the player row)
SLOTS = 24                                          # players a side can field in a match, subs included

# Where FM's element types are taken from (same bundle)
SRC = {
    "setter": ("021fa1c24cbb442180c8b3fd528cd632", 1006),     # BindingSetter
    "vars": ("00bb97abb4a48464a9de58563616c509", 1035),       # BindingVariables
    "switch": ("00276d0f9b7926e4da6c13c171b240d3", 1023),     # BindableSwitchElement
    "heatmap": ("508de6382f8092d40821b881698becbe", 1021),    # FMHeatMap
    "plain": ("0014280facad1c948a6d4b327dc65935", 1002),      # VisualElement
    "text": ("0014280facad1c948a6d4b327dc65935", 1007),       # SIText with a direct binding
}
TYPE_HEATMAP_PLAYER = 930179183   # HeatMapPlayerData (the type FM's heatmap block gives "person")
TYPE_FIXTURE = 1718188148
TYPE_HEATMAP = 1749627449
GREATER_EQUAL, EQUAL = Enum(3), Enum(2)


def ref_var(type_id, name):
    return {"m_type": {"id": type_id}, "m_initToNull": 1, "m_name": name}


def value_var(name, value):
    return {"m_name": name, "m_scopeValue": {"m_serializedData": value}}


def switch_binding(f):
    return {"m_kind": 2, "m_direct": {"Path": {"m_path": ""}, "Nullable": 0}, "m_visualFunction": f}


def main():
    random.seed(20271129)
    env = vta.load(sys.argv[1])
    o, t = vta.asset(env, DROPDOWN_ROW)
    if t is None:
        sys.exit("FM's match player menu row not found")
    tree = Tree(t)
    if any((r.get("data") or {}).get("name") == "pfm-heatmap" for r in tree.refs):
        sys.exit("this bundle already has our heatmap")
    src = {}
    for k, (guid, rid) in SRC.items():
        _, st = vta.asset(env, guid)
        src[k] = (Tree(st), rid)

    def add(kind, parent, name, **fields):
        s, rid = src[kind]
        new = tree.add(s, rid, parent, name=name, **fields)
        sd = tree.sd(new)
        # A copied setter/variables keeps none of its source's variables or functions
        for k in ("ReferenceVariables", "ValueVariables", "BindFunction"):
            if k in sd and k not in fields:
                Tree._set(sd, k, [])
        return new

    # Only in the menu's player row (FM's own "is a person" check, from its player icon), and
    # taking no room in it: the plugin places the map beside the options in the widened menu
    gate = tree.add(tree, PLAYER_ICON_GATE, ROOT, name="pfm-heatmap-gate", classes=["absolute-position-fill-container"])
    box = add("plain", gate, "pfm-heatmap")
    vars_ = add("vars", box, "pfm-hm-vars", ReferenceVariables=[ref_var(TYPE_HEATMAP_PLAYER, "pfmhmp")])
    data = add("setter", vars_, "pfm-hm-data",
               ReferenceVariables=[ref_var(TYPE_FIXTURE, "pfmfix")],
               ValueVariables=[value_var("pfmhmlist", "Unset")],
               BindFunction=[
                   func(SET, Path("match"), Path("pfmfix"), False),
                   func(CHOOSE, Path("pfmfix.HeatMapHomeTeamPlayerList"), Path("pfmfix.HeatMapAwayTeamPlayerList"),
                        Path("pfmhmlist"), True, Path("match.IsHomeTeamHuman"), False),
               ])
    count = add("setter", data, "pfm-hm-count",
                ValueVariables=[value_var("pfmhmn", "Int|0|")],
                BindFunction=[func(COUNT, Path("pfmhmlist"), Path("pfmhmn"), False)])
    for i in range(SLOTS):
        has = add("switch", count, f"pfm-hm-has{i}",
                  Binding=switch_binding(func(COMPARE_INT, GREATER_EQUAL, i + 1, Path("pfmhmn"))))
        add("plain", has, f"pfm-hm-off{i}")
        slot = add("setter", has, f"pfm-hm-slot{i}",
                   ReferenceVariables=[ref_var(TYPE_HEATMAP_PLAYER, f"pfmhm{i}")],
                   BindFunction=[func(ITEM, Path("pfmhmlist"), Path(f"pfmhm{i}"), i, False, False)])
        mine = add("switch", slot, f"pfm-hm-mine{i}",
                   Binding=switch_binding(func(COMPARE_PATHS, EQUAL, Path(f"pfmhm{i}.Player.UniqueId"),
                                               Path("playerinfo.person.UniqueId"))))
        add("plain", mine, f"pfm-hm-no{i}")
        add("setter", mine, f"pfm-hm-pick{i}",
            BindFunction=[func(ITEM, Path("pfmhmlist"), Path("pfmhmp"), i, False, False)])
    # Two maps: FM's possession modes 1 (In Possession) and 2 (Out of Possession), as its own
    # heatmap block's buttons set them (0 is Combined)
    for mode, suffix in ((1, "ip"), (2, "oop")):
        heat_vars = add("vars", data, f"pfm-hm-heatvars-{suffix}", ValueVariables=[value_var("possessionmode", f"Int|{mode}|")])
        person = add("setter", heat_vars, f"pfm-hm-person-{suffix}",
                     ReferenceVariables=[ref_var(TYPE_HEATMAP_PLAYER, "person"), ref_var(TYPE_HEATMAP, "pfmheat")],
                     BindFunction=[
                         func(SET, Path("pfmhmp"), Path("person"), False),
                         func(CHOOSE, Path("pfmfix.HomeHeatMap"), Path("pfmfix.AwayHeatMap"), Path("pfmheat"), True,
                              Path("match.IsHomeTeamHuman"), False),
                     ])
        hm = add("heatmap", person, f"pfm-hm-map-{suffix}",
                 DataBinding={"m_path": "pfmheat.SubjectTeamPlayerData"},
                 GridCellsAlongLengthBinding={"m_path": "pfmheat.HeatMapXResolution"},
                 GridCellsAcrossWidthBinding={"m_path": "pfmheat.HeatMapYResolution"})
        tree.ids[hm]["data"]["m_Classes"] = ["colours-heat-maps-key"]
        # The pitch settings stay FM's defaults: marked as set (even empty) they replace them
        hsd = tree.sd(hm)
        for k in ("PitchLengthBinding", "PitchWidthBinding", "OrientationBindingPath", "ZoneBindingPath"):
            if k + "_UxmlAttributeFlags" in hsd:
                hsd[k + "_UxmlAttributeFlags"] = 0

    o.save_typetree(t)
    print("saved", vta.save(env, sys.argv[2]), "bytes")
    _, t2 = vta.asset(vta.load(sys.argv[2]), DROPDOWN_ROW)
    names = [r["data"].get("name") for r in t2["references"]["RefIds"] if isinstance(r.get("data"), dict) and str(r["data"].get("name", "")).startswith("pfm-")]
    print("read back:", len(names), "of our elements, e.g.", names[:6], names[-3:])


if __name__ == "__main__":
    main()
