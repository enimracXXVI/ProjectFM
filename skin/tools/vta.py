"""
ProjectFM skin tools: read and edit FM's UI screen files (UXML trees, VisualTreeAssets) inside
FM's asset bundles, and save the bundle again.

Usage (python -I, the bundle is a copy of FM's file, never the original in the game folder):
    python -I vta.py tree   <bundle> <asset guid>          print an asset's element tree
    python -I vta.py find   <bundle> <name part>           list assets whose name contains it
    python -I vta.py test   <bundle> <asset guid> <out>    round trip: add a class, save, read back

UnityPy 1.25 cannot write managed references with a null entry (rid -2); write_value is
patched here to skip them, as its reader does.
"""
import json
import re
import sys

import UnityPy
from UnityPy.helpers import TypeTreeHelper as TTH

_orig_get = TTH.get_ref_type_node


def _write_value(value, node, writer, config):
    align = TTH.metaflag_is_aligned(node.m_MetaFlag)
    func = TTH.FUNCTION_WRITE_MAP.get(node.m_Type)
    if func:
        func(writer, value)
    elif node.m_Type == "pair":
        _write_value(value[0], node.m_Children[0], writer, config)
        _write_value(value[1], node.m_Children[1], writer, config)
    elif node.m_Type == "ReferencedObject":
        for child in node.m_Children:
            if child.m_Type == "ReferencedObjectData":
                ref = _orig_get(value, config.assetsfile)
                if ref is None:
                    continue
                _write_value(value[child.m_Name], ref, writer, config)
            else:
                _write_value(value[child.m_Name], child, writer, config)
    elif node.m_Children and node.m_Children[0].m_Type == "Array":
        if TTH.metaflag_is_aligned(node.m_Children[0].m_MetaFlag):
            align = True
        writer.write_int(len(value))
        sub = node.m_Children[0].m_Children[1]
        for v in value:
            _write_value(v, sub, writer, config)
    else:
        for child in node.m_Children:
            if child.m_Type == "ManagedReferencesRegistry":
                if config.has_registry:
                    continue
                config = config.copy()
                config.has_registry = True
            v = value[child.m_Name] if isinstance(value, dict) else getattr(value, child._clean_name)
            _write_value(v, child, writer, config)
    if align:
        writer.align_stream()


TTH.write_value = _write_value


def load(path):
    return UnityPy.load(path)


def asset(env, guid, name=None):
    """The VisualTreeAsset stored under an Addressables key (FM's asset guid)."""
    for k, v in env.container.items():
        if k != guid:
            continue
        o = v.deref()
        if o.type.name != "MonoBehaviour":
            continue
        if name is None or o.peek_name() == name:
            t = o.read_typetree()
            if "references" in t:
                return o, t
    return None, None


def tree(t, width=300):
    ids = {r["rid"]: r for r in t["references"]["RefIds"]}

    def show(rid, d=0):
        r = ids.get(rid)
        if not r or "data" not in r:
            return
        x = r["data"]
        sd = x.get("m_SerializedData", {}).get("rid", -2)
        sdd = ids.get(sd, {}).get("data", {}) if sd != -2 else {}
        extra = {k: v for k, v in sdd.items() if not k.endswith("_UxmlAttributeFlags") and v not in ("", 0, None, [])
                 and k not in ("uxmlAssetId", "dataSourceUnityObject")}
        s = json.dumps(extra, default=str)
        s = re.sub(r"\[(\d+, )+\d+\]", lambda m: repr(bytes(int(q) % 256 for q in re.findall(r"\d+", m.group(0))).decode("latin1")), s)
        print("  " * d + f"[{rid}] {(x.get('m_FullTypeName') or '').split('.')[-1]} cls={x.get('m_Classes')} {s[:width]}")
        for c in x.get("m_Children", []):
            show(c["rid"], d + 1)

    show(1000)


def save(env, out):
    data = env.file.save(packer="lz4")
    with open(out, "wb") as f:
        f.write(data)
    return len(data)


if __name__ == "__main__":
    cmd = sys.argv[1]
    env = load(sys.argv[2])
    if cmd == "find":
        part = sys.argv[3].lower()
        for k, v in env.container.items():
            try:
                o = v.deref()
                if o.type.name == "MonoBehaviour" and part in o.peek_name().lower():
                    print(k, o.peek_name())
            except Exception:
                pass
    elif cmd == "tree":
        o, t = asset(env, sys.argv[3])
        tree(t)
    elif cmd == "test":
        o, t = asset(env, sys.argv[3])
        ids = {r["rid"]: r for r in t["references"]["RefIds"]}
        first = ids[ids[1000]["data"]["m_Children"][0]["rid"]]["data"]
        first["m_Classes"] = list(first.get("m_Classes", [])) + ["pfm-skin-test"]
        o.save_typetree(t)
        print("saved", save(env, sys.argv[4]))
        o2, t2 = asset(load(sys.argv[4]), sys.argv[3])
        ids2 = {r["rid"]: r for r in t2["references"]["RefIds"]}
        print("read back", ids2[ids2[1000]["data"]["m_Children"][0]["rid"]]["data"]["m_Classes"])
