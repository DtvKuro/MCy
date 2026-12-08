"""Build paintings/ (JPEG copies) and paintings.js from the Triuve Warriors pack source (read-only)."""
import json, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = r"C:\FXKuroo\Gaming\Resource Packs\_Triuve source\§6§lTriuve §c§lWarriors"
TEX = os.path.join(PACK, "assets", "minecraft", "textures", "painting")
OUT_DIR = os.path.join(ROOT, "paintings")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    rows = []
    for line in open(os.path.join(PACK, "PAINTINGS.txt"), encoding="utf-8"):
        m = re.match(r"\s*(\d+)x(\d+)\s+(\S+)\s+<-\s+(.+)", line)
        if not m:
            continue
        w, h, variant, label = int(m[1]), int(m[2]), m[3], m[4].strip()
        Image.open(os.path.join(TEX, variant + ".png")).convert("RGB").save(
            os.path.join(OUT_DIR, variant + ".jpg"), quality=88)
        rows.append({"variant": variant, "w": w, "h": h, "label": label})
    with open(os.path.join(ROOT, "paintings.js"), "w", encoding="utf-8") as f:
        f.write("window.PAINTINGS = " + json.dumps(rows, ensure_ascii=False) + ";\n")
    print(f"{len(rows)} paintings")


if __name__ == "__main__":
    main()
