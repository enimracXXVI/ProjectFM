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
import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools"))
import vta  # noqa: E402

SCOUT_SECTION = "f668ed18d56d6f44cb0723d8544a7475"   # PlayerReportHeaderScoutSection
PROS_AND_CONS = "9924b510914c26d45a48ea396a2feb29"   # ScoutedProsAndCons (source of the copies)
ABILITY_ROW = 1009                                    # BindingRemapper "AbilityStarRange" (row with the stars)
LIST_HORIZONTAL = 1                                   # SI.UI.ListDirection.Horizontal


class Tree:
    def __init__(self, t):
        self.t = t
        self.refs = t["references"]["RefIds"]
        self.ids = {r["rid"]: r for r in self.refs}
        self.next_rid = max(self.ids) + 1
        self.used_ids = {r["data"].get("m_Id") for r in self.refs if isinstance(r.get("data"), dict)}

    def new_id(self):
        while True:
            i = random.randint(-2**31, 2**31 - 1)
            if i not in self.used_ids and i != 0:
                self.used_ids.add(i)
                return i

    def add(self, src_tree, src_rid, parent_rid, name=None, classes=None, **fields):
        """Copy element src_rid (and its serialized data) from src_tree under parent_rid; returns the new rid."""
        src = src_tree.ids[src_rid]
        src_sd = src_tree.ids[src["data"]["m_SerializedData"]["rid"]]
        el, sd = copy.deepcopy(src), copy.deepcopy(src_sd)
        rid, sd_rid = self.next_rid, self.next_rid + 1
        self.next_rid += 2
        uid = self.new_id()
        el["rid"], sd["rid"] = rid, sd_rid
        d = el["data"]
        d["m_Id"] = uid
        d["m_Parent"] = {"rid": parent_rid}
        d["m_Children"] = []
        d["m_SerializedData"] = {"rid": sd_rid}
        if classes is not None:
            d["m_Classes"] = list(classes)
        sd["data"]["uxmlAssetId"] = uid
        if name is not None:
            sd["data"]["name"] = name
            if "name_UxmlAttributeFlags" in sd["data"]:
                sd["data"]["name_UxmlAttributeFlags"] = 1
        for k, v in fields.items():
            sd["data"][k] = v
            if k + "_UxmlAttributeFlags" in sd["data"]:
                sd["data"][k + "_UxmlAttributeFlags"] = 1
        self.refs.extend([el, sd])
        self.ids[rid], self.ids[sd_rid] = el, sd
        self.ids[parent_rid]["data"]["m_Children"].append({"rid": rid})
        return rid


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

    o.save_typetree(t)
    print("saved", vta.save(env, sys.argv[2]), "bytes")
    _, t2 = vta.asset(vta.load(sys.argv[2]), SCOUT_SECTION)
    vta.tree(t2, width=160)


if __name__ == "__main__":
    main()
