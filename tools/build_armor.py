"""Build the Armor tab: pictures + armor.js from the in-game turntable renders.

The renders come from the Triuve VFX mod's ArmorCatalogExportClientGameTest (run with TRIUVE_ARMOR_EXPORT=1):
24 screenshots per view in a lime green room. Copy its *armorcat_* screenshots into tools/_build/armor_shots/. This script keys out the green, crops every view to one square
framing and writes, per set (pictures only, no models or texture files):
  img/armor/<set>/thumb.webp             grid card (full diamond set, three-quarter view)
  img/armor/<set>/<view>.webp            24-frame turntable sprite: set_diamond, set_netherite, helmet, chestplate, leggings, boots
  img/armor/<set>/icon_<piece>.webp      inventory slot icon (pack icon, enlarged)
  armor.js                               names + picture paths

Usage:  python tools/build_armor.py [screenshots dir]
"""
import json
import os
import re
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "tools", "_build", "armor_shots")  # copy of the gametest screenshots (local only, gitignored)
PACK_ICONS = os.path.join(r"C:\FXKuroo\Gaming\Resource Packs\_Triuve source\§6§lTriuve §c§lWarriors",
                          "assets", "minecraft", "textures", "item", "armor")
FRAMES, SIZE, THUMB_FRAME = 24, 512, 3

PIECES = [("helmet", "Helmet", "head"), ("chestplate", "Chestplate", "chest"),
          ("leggings", "Leggings", "legs"), ("boots", "Boots", "feet")]

SETS = [
    {
        "id": "golden_king",
        "name": "Golden King's Armor",
        "series": None,
        "desc": "Ornate gold plate with navy engravings, deep red cloth and a gold crown.",
        "aura": "Golden aura: soft gold motes rise from the crown and the armor, with a faint ripple behind the back.",
        "pieces": {"helmet": "Golden King's Helm", "chestplate": "Golden King's Chestplate",
                   "leggings": "Golden King's Leggings", "boots": "Golden King's Boots"},
        "icons": {"helmet": "golden_king_helm", "chestplate": "golden_king_chestplate",
                  "leggings": "golden_king_leggings", "boots": "golden_king_boots"},
    },
]


def is_green(r, g, b):
    # the lime room in every light level, down to the dark corners; gold (r > g), navy and red are never green
    return g > 10 and g > r * 1.1 and g > b * 1.25


def key(img):
    """Lime backdrop -> transparent; strip the green spill from the edges that remain."""
    img = img.convert("RGBA")
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if is_green(r, g, b):
                px[x, y] = (0, 0, 0, 0)
            elif g > max(r, b):
                px[x, y] = (r, max(r, b), b, a)
    return img


def load_view(shots, set_id, view):
    pat = re.compile(rf"^\d+_armorcat_{re.escape(set_id)}__{re.escape(view)}_(\d\d)\.png$")
    files = sorted((int(m.group(1)), f) for f in os.listdir(shots) if (m := pat.match(f)))
    if len(files) != FRAMES:
        raise SystemExit(f"{set_id}/{view}: expected {FRAMES} frames, found {len(files)} in {shots}")
    return [key(Image.open(os.path.join(shots, f))) for _, f in files]


def square_crop(frames, pad=0.06):
    box = None
    for f in frames:
        b = f.getbbox()
        if b:
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    if box is None:
        raise SystemExit("empty render")
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    side = max(box[2] - box[0], box[3] - box[1]) * (1 + 2 * pad)
    c = (round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2))
    return [f.crop(c).resize((SIZE, SIZE), Image.LANCZOS) for f in frames]


def main():
    shots = sys.argv[1] if len(sys.argv) > 1 else SHOTS
    out = []
    for s in SETS:
        d = os.path.join(ROOT, "img", "armor", s["id"])
        os.makedirs(d, exist_ok=True)
        views = ["set_diamond", "set_netherite"] + [p for p, _, _ in PIECES]
        for view in views:
            frames = square_crop(load_view(shots, s["id"], view))
            sheet = Image.new("RGBA", (SIZE * FRAMES, SIZE))
            for i, f in enumerate(frames):
                sheet.paste(f, (i * SIZE, 0))
            sheet.save(os.path.join(d, view + ".webp"), "WEBP", quality=88, alpha_quality=90, method=6)
            if view == "set_diamond":
                frames[THUMB_FRAME].save(os.path.join(d, "thumb.webp"), "WEBP", lossless=True, method=6)
            print(f"{s['id']}/{view}")
        for p, _, _ in PIECES:
            icon = Image.open(os.path.join(PACK_ICONS, s["icons"][p] + ".png")).convert("RGBA")
            icon.resize((128, 128), Image.NEAREST).save(os.path.join(d, f"icon_{p}.webp"), "WEBP", lossless=True)
        out.append({
            "id": s["id"], "name": s["name"], "series": s["series"], "desc": s["desc"], "aura": s["aura"],
            "pieces": [{"piece": p, "label": label, "slot": slot, "name": s["pieces"][p]} for p, label, slot in PIECES],
        })
    with open(os.path.join(ROOT, "armor.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// Generated by tools/build_armor.py. Names + picture paths only (no models or textures).\n")
        f.write("window.ARMOR = " + json.dumps(out, ensure_ascii=False) + ";\n")
    print("armor.js:", len(out), "set(s)")


if __name__ == "__main__":
    main()
