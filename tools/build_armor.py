"""Build the Armor tab: pictures + armor.js from the in-game renders.

The renders come from the Triuve VFX mod's ArmorCatalogExportClientGameTest (run with TRIUVE_ARMOR_EXPORT=1 via
gradlew runClientGameTest, worktree Triuve-VFX-armor). Per set it writes:
  *_armorcat_<set>__<view>_NN.png       24 turntable screenshots per view, 2560x2560, narrow FOV, in a lime green room
  *_armoricon_<set>__<piece>_black.png  the piece's real 3D GUI icon (the pack's item model, as in an inventory slot)
  *_armoricon_<set>__<piece>_white.png  at GUI scale 32 (512 px), once on black and once on white
Copy them into tools/_build/armor_shots/ (or pass the screenshots dir). This script keys out the green, crops every
view to one tight square framing, supersamples down and writes, per set (pictures only, no models or texture files):
  img/armor/<set>/thumb.webp             grid card (full diamond set, three-quarter view)
  img/armor/<set>/<view>/NN.webp         turntable, FRAMES separate frames (00..23; the site decodes them to bitmaps and
                                         draws them on a canvas) for set_diamond, set_netherite, helmet, chestplate,
                                         leggings, boots
  img/armor/<set>/icon_<piece>.webp      inventory slot icon, exact alpha from the black/white pair
  armor.js                               names + picture paths
The flat textures/item/armor/*.png in the pack are NOT used (stale placeholders).

Usage:  python tools/build_armor.py [screenshots dir]
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "tools", "_build", "armor_shots")  # copy of the gametest screenshots (local only, gitignored)
FRAMES = 4                        # views per item: front, left, back, right (keep in sync with armor-view.js)
SET_SIZE, PIECE_SIZE = 768, 1024  # frame size: worn-set sheets (inventory preview), piece sheets (inspector)
ICON_SIZE, THUMB_FRAME = 256, 0

PIECES = [("helmet", "Helmet", "head"), ("chestplate", "Chestplate", "chest"),
          ("leggings", "Leggings", "legs"), ("boots", "Boots", "feet")]

SETS = [
    {
        "id": "golden_king",
        "name": "Golden King's Armor",
        "series": None,
        "desc": "Ornate gold plate with navy engravings, deep red cloth and a gold crown.",
        "aura": "Golden aura: a soft gold flame-mist pours up off the whole armor, with a bright glowing rim and a few rising embers.",
        "pieces": {"helmet": "Golden King's Helm", "chestplate": "Golden King's Chestplate",
                   "leggings": "Golden King's Leggings", "boots": "Golden King's Boots"},
        "wings": {"name": "Golden King's Elytra",
                  "desc": "Rename an elytra: the wings vanish and the king goes shirtless, red tribal marks across the torso."},
    },
    {
        "id": "igris",
        "name": "Igris, Blood-Red Armor",
        "series": "Solo Leveling",
        "desc": "Crimson knight plate: white eye slits, a flowing red ponytail and a tattered cape that sway as you move, "
                "silver ring studs and a black belt.",
        "aura": "Blood-red aura: a crimson flame-mist mantle pours off the whole armor with drifting embers, and the white eyes pulse.",
        "pieces": {"helmet": "Igris's Helm", "chestplate": "Igris's Chestplate",
                   "leggings": "Igris's Leggings", "boots": "Igris's Boots"},
        "wings": {"name": "Igris's Elytra",
                  "desc": "Phoenix wings: big feathered flame wings, gold tips to a dark red root, dripping embers. "
                          "Fully spread with a fire trail while gliding."},
    },
    {
        "id": "shadow_monarch",
        "name": "Shadow Monarch's Armor",
        "series": "Solo Leveling",
        "two_looks": True,  # diamond and netherite look different (set_nplain / set_nench, <piece>_n, icon_<piece>_n)
        "desc": "Diamond: a glossy black shadow bodysuit with violet crack veins and a chest starburst, a ragged hood, "
                "glowing violet eyes and thorny shadow tendrils that writhe off the shoulders and back.",
        "desc_n": "Netherite: the Monarch form. Jagged black plate, white slanted eyes, violet shadow-flame hair, "
                  "a glowing chest core and a long glowing violet cape.",
        "aura": "Violet aura: a black and violet flame-mist mantle pours off the whole armor.",
        "pieces": {"helmet": "Shadow Monarch's Helm", "chestplate": "Shadow Monarch's Chestplate",
                   "leggings": "Shadow Monarch's Leggings", "boots": "Shadow Monarch's Boots"},
        "wings": {"name": "Shadow Monarch's Elytra",
                  "desc": "Shadow wings: two spread wings of black and violet mist pour out of the shoulder blades while "
                          "gliding and dissolve on landing. Rename an elytra, or merge it into a chestplate in an anvil."},
    },
    {
        "id": "berserker",
        "name": "Berserker Armor",
        "series": None,
        "desc": "Black jagged plate with rivets: a wolf-snouted helm with mean red glowing eyes, smooth layered pauldrons, "
                "clawed gauntlets and a long tattered black cape that sways as you move.",
        "aura": "Black aura: dark smoke and shadow mist pour off the armor with a grey rim and a faint red core.",
        "pieces": {"helmet": "Berserker Helm", "chestplate": "Berserker Chestplate",
                   "leggings": "Berserker Leggings", "boots": "Berserker Boots"},
    },
]


def key(img):
    """Lime backdrop -> transparent; strip the green spill from the edges that remain (gold, navy, red are never green)."""
    a = np.asarray(img.convert("RGB")).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = (g > 10) & (g > r * 1.1) & (g > b * 1.25)
    g = np.where(g > np.maximum(r, b), np.maximum(r, b), g)
    out = np.dstack([r, g, b, np.where(green, 0, 255)]).astype(np.uint8)
    out[green, :3] = 0
    return Image.fromarray(out, "RGBA")


def shrink(img, size):
    """Premultiplied downscale (supersampling), so keyed edges don't pick up dark fringes."""
    return img.convert("RGBa").resize((size, size), Image.LANCZOS).convert("RGBA")


def load_view(shots, set_id, view):
    pat = re.compile(rf"^\d+_armorcat_{re.escape(set_id)}__{re.escape(view)}_(\d\d)\.png$")
    files = sorted((int(m.group(1)), f) for f in os.listdir(shots) if (m := pat.match(f)))
    if not files or len(files) % FRAMES:
        raise SystemExit(f"{set_id}/{view}: expected a multiple of {FRAMES} frames, found {len(files)} in {shots}")
    step = len(files) // FRAMES  # older 24-shot orbits: keep the four quarter turns
    return [key(Image.open(os.path.join(shots, f))) for _, f in files[::step]]


def square_crop(frames, size, pad=0.04):
    box = None
    for f in frames:
        b = f.getbbox()
        if b:
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    if box is None:
        raise SystemExit("empty render")
    w, h = frames[0].size
    if box[0] <= 0 or box[1] <= 0 or box[2] >= w or box[3] >= h:
        print(f"  warning: the armor touches the frame edge {box} of {w}x{h}; move the camera back (FRAMING in the test)")
    print(f"  object {box[2] - box[0]}x{box[3] - box[1]} px of {w}x{h} -> {size} px frames")
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    side = max(box[2] - box[0], box[3] - box[1]) * (1 + 2 * pad)
    c = (round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2))
    return [shrink(f.crop(c), size) for f in frames]


def icon(shots, set_id, piece):
    """Exact alpha from the same icon over black and over white: alpha = 1 - (white - black)."""
    def load(bg):
        pat = re.compile(rf"^\d+_armoricon_{re.escape(set_id)}__{piece}_{bg}\.png$")
        names = sorted(f for f in os.listdir(shots) if pat.match(f))
        if not names:
            raise SystemExit(f"{set_id}/{piece}: no armoricon {bg} screenshot in {shots}")
        return np.asarray(Image.open(os.path.join(shots, names[-1])).convert("RGB")).astype(np.float64) / 255
    blk, wht = load("black"), load("white")
    alpha = np.clip(1 - (wht - blk).mean(axis=2), 0, 1)
    rgb = np.clip(blk / np.maximum(alpha, 1e-6)[..., None], 0, 1) * (alpha[..., None] > 0)
    return Image.fromarray(np.round(np.dstack([rgb, alpha]) * 255).astype(np.uint8), "RGBA")


def entry(s):
    e = {"id": s["id"], "name": s["name"], "series": s["series"], "desc": s["desc"], "aura": s["aura"],
         "pieces": [{"piece": p, "label": label, "slot": slot, "name": s["pieces"][p]} for p, label, slot in PIECES],
         "wings": s.get("wings")}
    if s.get("two_looks"):
        e["twoLooks"], e["descN"] = True, s["desc_n"]
    return e


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--only=")]
    only = next((a[7:].split(",") for a in sys.argv[1:] if a.startswith("--only=")), None)
    shots = args[0] if args else SHOTS
    out = []
    for s in SETS:
        if only and s["id"] not in only:  # keep this set's existing pictures
            out.append(entry(s))
            continue
        d = os.path.join(ROOT, "img", "armor", s["id"])
        os.makedirs(d, exist_ok=True)
        two = s.get("two_looks")
        views = (["set_diamond", "set_netherite"] + (["set_nplain", "set_nench"] if two else []) + [p for p, _, _ in PIECES]
                 + ([p + "_n" for p, _, _ in PIECES] if two else []) + (["wings_set", "wings"] if s.get("wings") else []))
        for view in views:
            print(f"{s['id']}/{view}")
            size = SET_SIZE if view.startswith("set_") else PIECE_SIZE
            frames = square_crop(load_view(shots, s["id"], view), size)
            os.makedirs(os.path.join(d, view), exist_ok=True)
            for i, f in enumerate(frames):
                f.save(os.path.join(d, view, f"{i:02d}.webp"), "WEBP", quality=90, alpha_quality=90, method=6)
            if view in ("set_diamond", "wings_set"):  # grid cards: the set, and the wings worn with the set
                thumb = "thumb" if view == "set_diamond" else "wings_thumb"
                frames[THUMB_FRAME].save(os.path.join(d, thumb + ".webp"), "WEBP", quality=92, alpha_quality=95, method=6)
        for p in [p for p, _, _ in PIECES] + ([p + "_n" for p, _, _ in PIECES] if two else []):
            shrink(icon(shots, s["id"], p), ICON_SIZE).save(os.path.join(d, f"icon_{p}.webp"), "WEBP", lossless=True, method=6)
            print(f"{s['id']}/icon_{p}")
        out.append(entry(s))
    with open(os.path.join(ROOT, "armor.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// Generated by tools/build_armor.py. Names + picture paths only (no models or textures).\n")
        f.write("window.ARMOR = " + json.dumps(out, ensure_ascii=False) + ";\n")
    print("armor.js:", len(out), "set(s)")


if __name__ == "__main__":
    main()
