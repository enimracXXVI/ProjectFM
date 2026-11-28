"""
ProjectFM skin, player page header. Builds the edited global bundle from a copy of FM's.

Usage (python -I):
    python -I header.py <FM's ui-visualtreeassets_assets_globalvisualtreeassetpreload.bundle copy> <out bundle>

Step 1 (test): the player's name in the header banner goes from 20px to 30px, to prove FM loads
our bundle. The full layout comes after.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools"))
import vta  # noqa: E402

BANNER_MAX = "528775c3a6df3ee44a81b3d826326f09"   # report-player-banner-max


def main():
    env = vta.load(sys.argv[1])
    o, t = vta.asset(env, BANNER_MAX)
    if t is None:
        sys.exit("banner not found")
    changed = 0
    for r in t["references"]["RefIds"]:
        d = r.get("data") or {}
        cls = d.get("m_Classes")
        if isinstance(cls, list) and "fm-universe-20px" in cls and "content-ellipsis" in cls:
            d["m_Classes"] = ["fm-universe-xlarge-30px" if c == "fm-universe-20px" else c for c in cls]
            changed += 1
    if changed != 1:
        sys.exit(f"expected the name text once, found {changed}")
    o.save_typetree(t)
    print("saved", vta.save(env, sys.argv[2]), "bytes")
    o2, t2 = vta.asset(vta.load(sys.argv[2]), BANNER_MAX)
    print("read back:", [r["data"]["m_Classes"] for r in t2["references"]["RefIds"]
                         if "fm-universe-xlarge-30px" in (r.get("data") or {}).get("m_Classes", [])])


if __name__ == "__main__":
    main()
