"""
Building blocks for ProjectFM skin edits: copy FM elements into a screen file, and write the
inputs of FM's visual functions (BindFunction / Binding) in FM's own byte format.

Function inputs, as FM stores them: one byte with the number of inputs, then per input a
4-byte length, one byte with the length of the type name, the type name, and the value:
  binding path  01, one byte length, the path
  int / enum    4 bytes, little endian
  bool          1 byte
(read from FM's own screen files, e.g. HeatMapsMatch_Block; checked by test() below)
"""
import copy
import random
import struct

PATH = "SI.VisualScripting.GenericVisualArg`1[SI.Bindable.BindingPath]"
BOOL = "SI.VisualScripting.BooleanVisualArg"
INT = "SI.VisualScripting.Int32VisualArg"
COMPARE = "SI.VisualScripting.EnumVisualArg`1[SI.VisualScripting.GeneralVisualFunction+ComparisonOperator]"


class Path(str):
    pass


class Int(int):
    pass


class Enum(int):
    pass


def _arg(v):
    if isinstance(v, Path):
        b = v.encode()
        typ, val = PATH, b"\x01" + bytes([len(b)]) + b
    elif isinstance(v, bool):
        typ, val = BOOL, bytes([1 if v else 0])
    elif isinstance(v, Enum):
        typ, val = COMPARE, struct.pack("<i", int(v))
    elif isinstance(v, int):
        typ, val = INT, struct.pack("<i", int(v))
    else:
        raise TypeError(v)
    t = typ.encode()
    body = bytes([len(t)]) + t + val
    return struct.pack("<I", len(body)) + body


def args(*values):
    """FM's input bytes for these values (Path, Int/int, Enum, bool)."""
    return list(bytes([len(values)]) + b"".join(_arg(v) for v in values))


def func(guid, *values):
    return {"m_target": {"m_guid": guid}, "m_inputs": {"m_variable": {"m_argumentBytes": args(*values)}},
            "m_outputs": {"m_variable": {"m_argumentBytes": []}}}


# FM's visual functions used here (named by what their inputs show in FM's own files)
SET = "8ca91f1cfa07a3447ad7c8381cadfef5"          # (from, to, bool): copy a value into a variable
CHOOSE = "7401d638fac886647b252bd4c3b8232c"       # (if true, if false, to, bool, condition, bool)
COUNT = "96d2a04b75016c74980995c0eee24c2e"        # (list, to, bool): number of items
ITEM = "21ee6b430323a494099e32901c5497cb"         # (list, to, index, bool, bool): one item
COMPARE_INT = "f6f314e9db56227459137669d87c44e9"  # (operator, number, path): switch on a comparison
COMPARE_PATHS = "c4b7a358e2dfc9f4c8401e06d3fdbc79"  # (operator, path, path)


class Tree:
    """One screen file (VisualTreeAsset typetree): add copies of elements from any screen file."""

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

    def sd(self, rid):
        return self.ids[self.ids[rid]["data"]["m_SerializedData"]["rid"]]["data"]

    def add(self, src, src_rid, parent_rid, name=None, classes=None, **fields):
        """Copy element src_rid (and its serialized data) from src under parent_rid; returns the new rid."""
        el = copy.deepcopy(src.ids[src_rid])
        sd = copy.deepcopy(src.ids[src.ids[src_rid]["data"]["m_SerializedData"]["rid"]])
        rid, sd_rid = self.next_rid, self.next_rid + 1
        self.next_rid += 2
        uid = self.new_id()
        el["rid"], sd["rid"] = rid, sd_rid
        d = el["data"]
        d["m_Id"] = uid
        d["m_Parent"] = {"rid": parent_rid}
        d["m_Children"] = []
        d["m_SerializedData"] = {"rid": sd_rid}
        d["m_Classes"] = list(classes or [])
        d["m_RuleIndex"] = -1
        sd["data"]["uxmlAssetId"] = uid
        self._set(sd["data"], "name", name or "")
        for k, v in fields.items():
            self._set(sd["data"], k, v)
        self.refs.extend([el, sd])
        self.ids[rid], self.ids[sd_rid] = el, sd
        self.ids[parent_rid]["data"]["m_Children"].append({"rid": rid})
        return rid

    def add_subtree(self, src, src_rid, parent_rid, name=None):
        """Copy element src_rid with everything under it; returns the new root rid."""
        root = self.add(src, src_rid, parent_rid, name=name, classes=src.ids[src_rid]["data"].get("m_Classes"))
        if name is None:
            self.sd(root)["name"] = src.sd(src_rid).get("name", "")
        # keep the source's rule index (inline style) only when copying within the same file
        if src is self:
            self.ids[root]["data"]["m_RuleIndex"] = src.ids[src_rid]["data"].get("m_RuleIndex", -1)
        for c in src.ids[src_rid]["data"].get("m_Children", []):
            self.add_subtree(src, c["rid"], root, name=None)
        return root

    @staticmethod
    def _set(d, k, v):
        if k not in d:
            raise KeyError(f"{k} is not a field of this element")
        d[k] = v
        if k + "_UxmlAttributeFlags" in d:
            d[k + "_UxmlAttributeFlags"] = 1 if v not in ("", [], None) else 0


def test(fm_block_tree):
    """Our encoder must give FM's own bytes for FM's own heatmap block (HeatMapsMatch_Block)."""
    sd = fm_block_tree.ids[1011]["data"]
    want = [bytes(i % 256 for i in f["m_inputs"]["m_variable"]["m_argumentBytes"]) for f in sd["BindFunction"]]
    got = [
        bytes(args(Path("selectedperson"), Path("tableselection"), False)),
        bytes(args(Path("tableselection"), Path("person"), False)),
        bytes(args(Path("fixture.HomeHeatMap"), Path("fixture.AwayHeatMap"), Path("heatmap"), True, Path("isHomeTeam"), False)),
    ]
    for i, g in enumerate(got):
        assert g == want[i], (i, g.hex(), want[i].hex())
    return True
