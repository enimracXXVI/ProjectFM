"""
ProjectFM skin, player page header. Builds the edited global UI bundle from a copy of FM's.

Usage (python -I):
    python -I header.py <copy of FM's ui-visualtreeassets_assets_globalvisualtreeassetpreload.bundle> <out bundle>

Adds to FM's header scouting section (PlayerReportHeaderScoutSection), beside the ability stars:
a thumbs-up row with FM's pros list and a thumbs-down row with FM's cons list, laid out left to
right. The elements are copies of the ones in FM's own ScoutedProsAndCons screen file (same
bundle), so FM fills and draws them itself. The ProjectFM Player Header plugin then hides each
row's sentence so only the icons are left (cfg ProsConsIconsOnly).

FM loads an edited bundle without any catalog change (tested).
"""
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools"))
import vta  # noqa: E402
from build import Tree  # noqa: E402

SCOUT_SECTION = "f668ed18d56d6f44cb0723d8544a7475"   # PlayerReportHeaderScoutSection
PROS_AND_CONS = "9924b510914c26d45a48ea396a2feb29"   # ScoutedProsAndCons (source of the copies)
ABILITY_ROW = 1009                                    # BindingRemapper "AbilityStarRange" (row with the stars)
RECOMMENDATION = 1023                                 # BindingRemapper around FM's recommendation cell
LIST_HORIZONTAL = 1                                   # SI.UI.ListDirection.Horizontal


def main():
    random.seed(20271128)
    env = vta.load(sys.argv[1])
    o, t = vta.asset(env, SCOUT_SECTION)
    _, src_t = vta.asset(env, PROS_AND_CONS)
    if t is None or src_t is None:
        sys.exit("FM's header scouting section or pros/cons file not found")
    tree, src = Tree(t), Tree(src_t)
    if any((r.get("data") or {}).get("name") == "pfm-pros-cons" for r in tree.refs):
        sys.exit("this bundle already has our pros/cons")

    # Plain VisualElement source: the thumbs-up icon (VisualElement with no bindings)
    THUMBS_UP, THUMBS_DOWN, PROS_LIST, CONS_LIST = 1013, 1017, 1008, 1011
    # Stars on top, pros/cons under them (the row is too narrow beside the stars)
    tree.ids[ABILITY_ROW]["data"]["m_Classes"] = ["column-direction-normal", "align-items-start"]
    box = tree.add(src, THUMBS_UP, ABILITY_ROW, name="pfm-pros-cons",
                   classes=["column-direction-normal", "margin-top-global-gap-small"])
    # FM's own pros/cons lists read the scouting report ("report"), which is empty for the
    # user's own players; the coach report has them (as FM's coach report card reads it)
    for icon, lst, row_name, list_name, path in (
            (THUMBS_UP, PROS_LIST, "pfm-pros", "pfm-pros-list", "person.ClubCoachReport.ScoutedProConsList.ProsList"),
            (THUMBS_DOWN, CONS_LIST, "pfm-cons", "pfm-cons-list", "person.ClubCoachReport.ScoutedProConsList.ConsList")):
        row = tree.add(src, THUMBS_UP, box, name=row_name, classes=["row-direction-normal", "align-items-center"])
        tree.add(src, icon, row)
        rid = tree.add(src, lst, row, name=list_name, classes=["row-direction-normal"], Direction=LIST_HORIZONTAL)
        sd = tree.ids[tree.ids[rid]["data"]["m_SerializedData"]["rid"]]["data"]
        sd["Binding"]["m_direct"]["Path"]["m_path"] = path

    # FM's recommendation button (grade + verdict; a click opens the full report), from the
    # scouting layout of this same section, also beside the stars of the coach layout
    rec = tree.add_subtree(tree, RECOMMENDATION, ABILITY_ROW, name="pfm-coach-cell")
    tree.ids[rec]["data"]["m_Classes"] = ["margin-left-global-gap-regular"]

    o.save_typetree(t)
    print("saved", vta.save(env, sys.argv[2]), "bytes")
    _, t2 = vta.asset(vta.load(sys.argv[2]), SCOUT_SECTION)
    vta.tree(t2, width=160)


if __name__ == "__main__":
    main()
