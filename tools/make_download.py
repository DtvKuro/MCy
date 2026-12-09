"""Zip the resource pack source into weapons-catalog/download/ for the site's Download button.

Usage:  python tools/make_download.py   (re-run after changing the pack)
"""
import os
import sys
import zipfile
from pathlib import Path

PACK = Path(r"C:\FXKuroo\Gaming\Resource Packs\_Triuve source\§6§lTriuve §c§lWarriors")
OUT = Path(__file__).resolve().parent / "_build" / "Triuve-Warriors.zip"  # local only, not published


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    OUT.parent.mkdir(exist_ok=True)
    tmp = OUT.with_suffix(".zip.tmp")
    files = sorted(p for p in PACK.rglob("*") if p.is_file())
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files:  # pack.mcmeta must sit at the zip root
            z.write(p, p.relative_to(PACK).as_posix())
    os.replace(tmp, OUT)
    print(f"{len(files)} files -> {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
