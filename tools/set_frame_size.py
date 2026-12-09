"""Make weapons show at their in-hand size when placed in an item frame.

Item frames draw items at half size, so display.fixed.scale = 2 x thirdperson_righthand scale
(capped at the game's maximum of 4). Never shrinks a model. Rotation/translation of an existing `fixed` entry are kept.
Only 3D models (with `elements`) under models/item/ are touched.

Usage:  python tools/set_frame_size.py [--dry-run]
"""
import json
import sys
from pathlib import Path

PACK = Path(r"C:\FXKuroo\Gaming\Resource Packs\_Triuve source\§6§lTriuve §c§lWarriors")
MODELS = PACK / "assets" / "minecraft" / "models" / "item"
MAX_SCALE = 4.0


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    dry = "--dry-run" in sys.argv
    changed = 0
    for f in sorted(MODELS.rglob("*.json")):
        m = json.loads(f.read_text(encoding="utf-8"))
        if "elements" not in m:
            continue
        disp = m.setdefault("display", {})
        hand = disp.get("thirdperson_righthand", {}).get("scale", [1, 1, 1])
        target = round(min(MAX_SCALE, 2 * max(abs(v) for v in hand)), 3)
        fixed = disp.setdefault("fixed", {})
        old = fixed.get("scale", [1, 1, 1])
        if max(abs(v) for v in old) >= target:  # only enlarge; keep authors' bigger frame sizes
            continue
        new = [target if v >= 0 else -target for v in old]
        if new == old:
            continue
        fixed["scale"] = new
        changed += 1
        print(f"{f.relative_to(MODELS).as_posix()}: {old} -> {new}")
        if not dry:
            f.write_text(json.dumps(m, indent="\t", ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{'would change' if dry else 'changed'}: {changed} models")


if __name__ == "__main__":
    main()
