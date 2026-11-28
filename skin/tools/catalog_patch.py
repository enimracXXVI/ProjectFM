"""
Let FM load an edited bundle: in a copy of catalog.bin, turn off the bundle's checksum (CRC 0) and set its new size.

Usage (python -I, both files are copies, never FM's originals):
    python -I catalog_patch.py <catalog.bin> <original bundle> <edited bundle> <out catalog.bin>

The bundle's load options in the catalog are [type, hash string, CRC, size, ...]; the original file's
size finds them (it must appear exactly once right after a hash string).
"""
import os
import struct
import sys


def main():
    cat, old, new, out = sys.argv[1:5]
    b = bytearray(open(cat, "rb").read())
    u = lambda o: struct.unpack_from("<I", b, o)[0]
    old_size, new_size = os.path.getsize(old), os.path.getsize(new)
    hits = []
    for o in range(12, len(b) - 4):
        if u(o) != old_size:
            continue
        h = u(o - 8)
        if 4 <= h < len(b) and u(h - 4) == 32 and all(c in b"0123456789abcdef" for c in b[h:h + 32]):
            hits.append(o)
    if len(hits) != 1:
        sys.exit(f"expected one match for size {old_size}, found {len(hits)}")
    o = hits[0]
    print(f"bundle options at {o - 12}: crc {u(o - 4):#x} -> 0, size {old_size} -> {new_size}")
    struct.pack_into("<I", b, o - 4, 0)
    struct.pack_into("<I", b, o, new_size)
    open(out, "wb").write(b)


if __name__ == "__main__":
    main()
