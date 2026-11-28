"""
Which FM bundle holds an asset: reads FM's Addressables catalog.bin (binary catalog, version 2).

Usage (python -I, the catalog is a copy of FM's file):
    python -I catalog.py <catalog.bin> <asset guid> [<asset guid> ...]

A key's location points to its dependency list; the first entry there is the bundle that holds it.
Strings are stored as a 4-byte length followed by the text; every offset is a 4-byte position.
"""
import re
import struct
import sys


def main():
    b = open(sys.argv[1], "rb").read()
    u = lambda o: struct.unpack_from("<I", b, o)[0]

    def s(o):
        n = u(o - 4)
        return b[o:o + n].decode("latin1") if 0 < n < 1000 else None

    for key in sys.argv[2:]:
        found = None
        for m in re.finditer(re.escape(key.encode()), b):
            p = m.start()
            if u(p - 4) != len(key):
                continue
            for r in re.finditer(re.escape(struct.pack("<I", p) * 2), b):
                deps = u(r.start() + 12)
                if 0 < deps < len(b):
                    found = s(u(u(deps)))
                    break
            if found:
                break
        print(key, found or "not found")


if __name__ == "__main__":
    main()
