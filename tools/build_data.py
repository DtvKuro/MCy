"""Build weapons-catalog/data.js from the Triuve Warriors resource pack (read-only).

Usage:  python tools/build_data.py
"""
import base64
import io
import json
import os
import sys
from collections import Counter, OrderedDict

from PIL import Image

PACK = r"C:\FXKuroo\Gaming\Resource Packs\_Triuve source\§6§lTriuve §c§lWarriors"
ASSETS = os.path.join(PACK, "assets", "minecraft")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "_build", "data.js")      # full models + textures: LOCAL ONLY (gitignored)
CATALOG = os.path.join(ROOT, "catalog.js")                  # public: names/items + picture paths, no models

TIERS = ["wooden", "stone", "iron", "golden", "diamond", "netherite"]
TIER_LABEL = {"wooden": "Wooden", "stone": "Stone", "copper": "Copper", "iron": "Iron", "golden": "Golden",
              "diamond": "Diamond", "netherite": "Netherite"}
CATS = ["sword", "axe", "pickaxe", "shovel"]
SINGLE = {"mace": "Mace", "shield": "Shield", "bow": "Bow", "crossbow": "Crossbow"}
SPEARS = [f"{t}_spear" for t in ("wooden", "stone", "copper", "iron", "golden", "diamond", "netherite")]
ALL_TIERS = ["wooden", "stone", "copper", "iron", "golden", "diamond", "netherite"]  # copper tools: pickaxe/shovel only
ITEM_ORDER = [f"{t}_{c}" for c in CATS for t in ALL_TIERS] + SPEARS + list(SINGLE)


def item_label(item):
    if item in SINGLE:
        return SINGLE[item]
    t, c = item.split("_", 1)
    return f"{TIER_LABEL[t]} {c}"


def item_category(item):
    return SINGLE.get(item) or item.split("_", 1)[1].capitalize()


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def strip_ns(ref):
    return ref.split(":", 1)[1] if ":" in ref else ref


# ---------------------------------------------------------------- item definitions
def idle_model(node):
    """Pick the idle / not-in-use plain model id from an item-model tree."""
    t = strip_ns(node.get("type", ""))
    if t == "model":
        return node["model"]
    if t == "condition":
        return idle_model(node["on_false"])
    if t in ("select", "range_dispatch"):
        if "fallback" in node:
            return idle_model(node["fallback"])
        first = (node.get("cases") or node.get("entries"))[0]
        return idle_model(first["model"])
    if t == "composite":
        return idle_model(node["models"][0])
    raise ValueError(f"unsupported item model node: {node}")


# ---------------------------------------------------------------- textures
textures = OrderedDict()   # tex path -> {"uri", "w", "h"}


def load_texture(ref):
    path_id = strip_ns(ref)
    if path_id in textures:
        return path_id
    png = os.path.join(ASSETS, "textures", *path_id.split("/")) + ".png"
    if not os.path.isfile(png):
        return None
    img = Image.open(png).convert("RGBA")
    if os.path.isfile(png + ".mcmeta") and img.height > img.width:
        img = img.crop((0, 0, img.width, img.width))  # first frame of animated strip
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    textures[path_id] = {"uri": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(),
                         "w": img.width, "h": img.height}
    return path_id


# ---------------------------------------------------------------- models
VANILLA_FLAT = {"item/generated", "item/handheld", "item/handheld_rod", "item/handheld_mace", "builtin/generated"}


def resolve_model(model_id, warnings):
    """Merge the parent chain inside the pack; return a renderable dict."""
    chain_tex, elements, display, flat, texsize = {}, None, {}, False, None
    cur = strip_ns(model_id)
    seen = set()
    while cur and cur not in seen:
        seen.add(cur)
        if cur in VANILLA_FLAT:
            flat = True
            break
        path = os.path.join(ASSETS, "models", *cur.split("/")) + ".json"
        if not os.path.isfile(path):
            warnings.append(f"model not in pack: {cur}")
            break
        m = load_json(path)
        for k, v in m.get("textures", {}).items():
            chain_tex.setdefault(k, v)
        if elements is None and "elements" in m:
            elements = m["elements"]
        for k, v in m.get("display", {}).items():
            display.setdefault(k, v)
        if texsize is None and "texture_size" in m:
            texsize = m["texture_size"]
        cur = strip_ns(m["parent"]) if "parent" in m else None

    def resolve_key(key, depth=0):
        if depth > 10:
            return None
        v = chain_tex.get(key)
        if v is None:
            return None
        if v.startswith("#"):
            return resolve_key(v[1:], depth + 1)
        return load_texture(v)

    gui = display.get("gui")
    if elements is None:  # child elements override a flat vanilla parent (as in-game)
        tex = resolve_key("layer0")
        if tex is None:
            warnings.append(f"{model_id}: flat model without resolvable layer0")
            return None
        return {"flat": True, "texture": tex, "gui": gui, "fixed": display.get("fixed")}

    out_el = []
    for e in elements:
        faces = {}
        for fname, f in e.get("faces", {}).items():
            ref = f.get("texture", "")
            tex = resolve_key(ref[1:]) if ref.startswith("#") else load_texture(ref) if ref else None
            if tex is None:
                continue
            face = {"t": tex}
            if "uv" in f:
                face["uv"] = f["uv"]
            if f.get("rotation"):
                face["r"] = f["rotation"]
            faces[fname] = face
        if not faces:
            continue
        el = {"from": e["from"], "to": e["to"], "faces": faces}
        if e.get("rotation"):
            r = e["rotation"]
            if "axis" in r:
                el["rot"] = {"o": r.get("origin", [8, 8, 8]), "axis": r["axis"], "a": r.get("angle", 0)}
            else:  # newer x/y/z rotation form
                el["rot"] = {"o": r.get("origin", [8, 8, 8]), "xyz": [r.get("x", 0), r.get("y", 0), r.get("z", 0)]}
            if r.get("rescale"):
                el["rot"]["rescale"] = True
        out_el.append(el)
    if not out_el:
        warnings.append(f"{model_id}: no renderable faces")
        return None
    return {"flat": False, "elements": out_el, "gui": gui, "fixed": display.get("fixed")}


# ---------------------------------------------------------------- series (anime / game) for the site's Series filter
# Merged anime packs live in models/item/anime/<folder>/ -> one series per folder.
SERIES_BY_PACK = {
    "demon_slayer": "Demon Slayer", "nichirin_katanas": "Demon Slayer", "bleach": "Bleach",
    "teyvat": "Genshin Impact", "sao": "Sword Art Online", "mushoku_tensei": "Mushoku Tensei",
    "legendsmith": "Final Fantasy", "zoro_katanas": "One Piece", "enma": "One Piece", "yoru": "One Piece",
    "shusui": "One Piece", "kusanagi": "Naruto", "minato_kunai": "Naruto", "sasuke_katana": "Naruto",
    "rimuru_sword": "Tensura", "drago_blade": "Tensura", "chainsaw_man": "Chainsaw Man",
}
# Original Triuve weapons that are recognisably from a series (by exact name). Everything else = no series.
SERIES_BY_NAME = {
    "Solo Leveling": ["Awakened Kasaka's Fang", "Venom Fang", "Kamish Wrath Alpha", "Kamish Wrath Beta",
                      "Demonking Dagger", "Demonking Longsword", "Baruka's Dagger", "Knight Killer",
                      "Bloody Crimson Longsword"],
    "Devil May Cry": ["Yamato", "Vergil's Sheathe", "Devil Sword Dante", "Devil Sword Awakened", "Red Queen"],
    "Metal Gear Rising": ["Murasama", "Sam's Sheathe"],
    "Sword Art Online": ["Elucidator", "Dark Repulsor"],
    "Demon Slayer": ["Tengen's Blade"],
    "One Piece": ["Yoru", "Shusui no Yeri"],
    "Noragami": ["Noragami"],
    "RWBY": ["Crescent Rose"],
    "Seven Deadly Sins": ["Divine Axe Rhitta"],
    "Kill la Kill": ["Scissor Blade"],
    "Elden Ring": ["Rivers Of Blood", "Hand of Malenia", "Godskin Stitcher", "Carian Knight's Sword"],
    "Bloodborne": ["Holy Moonlight Sword"],
    "Warcraft": ["Frostmorne"],
    "Terraria": ["Terra Blade"],
    # magic staffs (item/anime/staffs/)
    "Frieren": ["Frieren Staff", "Frieren Staff 2", "Frieren Staff 3", "Frieren Staff 4", "Fern Staff"],
    "Konosuba": ["Megumin's Staff", "Megumin's Staff 2"],
    "Overlord": ["Staff of Ainz Ooal Gown"],
    "Black Myth: Wukong": ["Ruyi Jingu Bang"],
    "Mushoku Tensei": ["Roxy Staff 2"],
    "Harry Potter": ["Phoenix Wand", "Incendio Wand"],
    "Lord of the Rings": ["Gandalf's Staff"],
    "Ninjago": ["Anacondrai Staff", "Constrictai Staff", "Fangpyre Staff", "Hypnobrai Staff", "Venomari Staff",
                "Remnant Staff"],
    "Wynncraft": ["Nordic Staff"],
}
NAME_SERIES = {n: s for s, names in SERIES_BY_NAME.items() for n in names}


def series_of(name, model_ids):
    if name in NAME_SERIES:
        return NAME_SERIES[name]
    for mid in model_ids:
        parts = strip_ns(mid).split("/")
        if len(parts) > 2 and parts[1] == "anime":
            return SERIES_BY_PACK.get(parts[2])
    return None


# ---------------------------------------------------------------- grouping label
def group_label(items):
    s = set(items)
    parts = []
    full = {c: all(f"{t}_{c}" in s for t in TIERS) for c in CATS}
    if full["sword"] and full["axe"]:
        parts.append("All swords & axes")
        done = {f"{t}_{c}" for t in TIERS for c in ("sword", "axe")}
    else:
        done = set()
    for c in CATS:
        if full[c] and not any(f"{t}_{c}" in done for t in TIERS):
            parts.append(f"All {c}s" if c != "axe" else "All axes")
            done |= {f"{t}_{c}" for t in ALL_TIERS}
    if all(sp in s for sp in SPEARS):
        parts.append("All spears")
        done |= set(SPEARS)
    rest = [item_label(i) for i in ITEM_ORDER if i in s and i not in done]
    if parts:
        label = ", ".join(parts)
        if rest:
            label += " (+ " + ", ".join(r.lower() for r in rest) + ")"
        return label
    return ", ".join(rest)


def image_slug(model_id):
    """File-name for a model's pre-rendered pictures (img/thumb|spin|frame/<slug>.*)."""
    return model_id.replace("/", "__")


# ---------------------------------------------------------------- main
def main():
    warnings = []
    names = OrderedDict()  # name -> {item: model_id}
    item_files = sorted(f for f in os.listdir(os.path.join(ASSETS, "items")) if f.endswith(".json"))
    for fn in item_files:
        item = fn[:-5]
        if item == "elytra" or item.endswith(("_helmet", "_chestplate", "_leggings", "_boots")):
            continue  # renamed armor / elytra looks: the Armor tab (build_armor.py)
        root = load_json(os.path.join(ASSETS, "items", fn))["model"]
        if strip_ns(root.get("type", "")) != "select" or root.get("component") != "minecraft:custom_name":
            warnings.append(f"{fn}: top-level is not a custom_name select")
            continue
        for case in root["cases"]:
            whens = case["when"] if isinstance(case["when"], list) else [case["when"]]
            mid = idle_model(case["model"])
            for w in whens:
                names.setdefault(w, {})[item] = mid

    models = OrderedDict()
    weapons = []
    for name, per_item in names.items():
        items = [i for i in ITEM_ORDER if i in per_item] + [i for i in per_item if i not in ITEM_ORDER]
        # group items by model -> variants
        by_model = OrderedDict()
        for i in items:
            by_model.setdefault(per_item[i], []).append(i)
        variants = []
        for mid, its in sorted(by_model.items(), key=lambda kv: -len(kv[1])):
            key = strip_ns(mid)
            if key not in models:
                models[key] = resolve_model(mid, warnings)
            variants.append({"model": key, "items": its, "itemLabels": [item_label(i) for i in its]})
        weapons.append({
            "name": name,
            "items": items,
            "itemLabels": [item_label(i) for i in items],
            "categories": list(OrderedDict.fromkeys(item_category(i) for i in items)),
            "group": group_label(items),
            "series": series_of(name, [v["model"] for v in variants]),
            "variants": variants,
        })

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    public = []
    for w in weapons:
        pw = {k: v for k, v in w.items() if k != "variants"}
        pw["variants"] = [{"img": image_slug(v["model"]), "items": v["items"], "itemLabels": v["itemLabels"]}
                          for v in w["variants"]]
        public.append(pw)
    with open(CATALOG, "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_data.py. Names + picture paths only (no models or textures).\n")
        f.write("window.WEAPONS = " + json.dumps(public, ensure_ascii=False, separators=(",", ":")) + ";\n")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// Generated by tools/build_data.py from the Triuve Warriors resource pack. Do not edit.\n")
        f.write("window.TEXTURES = " + json.dumps(textures, separators=(",", ":")) + ";\n")
        f.write("window.MODELS = " + json.dumps(models, separators=(",", ":")) + ";\n")
        f.write("window.WEAPONS = " + json.dumps(weapons, ensure_ascii=False, separators=(",", ":")) + ";\n")

    # cross-check with NAMES.txt
    nt = os.path.join(PACK, "NAMES.txt")
    missing_from_txt = []
    if os.path.isfile(nt):
        with open(nt, encoding="utf-8", errors="replace") as f:
            txt = f.read()
        missing_from_txt = [n for n in names if n not in txt]

    print(f"names: {len(weapons)}  models: {len(models)}  textures: {len(textures)}  "
          f"data.js: {os.path.getsize(OUT) / 1e6:.1f} MB")
    print(f"unrenderable models: {[k for k, v in models.items() if v is None]}")
    multi = [w['name'] for w in weapons if len(w['variants']) > 1]
    print(f"names with >1 model variant: {len(multi)}")
    if missing_from_txt:
        print(f"names not found in NAMES.txt: {missing_from_txt}")
    for w in sorted(set(warnings)):
        print("WARN", w)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
