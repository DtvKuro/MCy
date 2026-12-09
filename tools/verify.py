"""Headless check: load index.html via file://, count blank thumbnails, save screenshots.

Usage:  python tools/verify.py [name-to-open ...]
"""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "_screens"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

CHECK_JS = """() => {
  const res = [];
  document.querySelectorAll('.card').forEach(card => {
    const name = card.querySelector('.name').textContent;
    const img = card.querySelector('.thumb img');
    if (!img) { res.push({name, px: -1}); return; }
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let px = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i+3] > 20) { px++; if (d[i]+d[i+1]+d[i+2] > 60) bright++; }
    res.push({name, px, bright, w: c.width});
  });
  return res;
}"""


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    SHOTS.mkdir(exist_ok=True)
    names = sys.argv[1:] or ["Mjolnir", "Katana"]
    with sync_playwright() as p:
        kw = {"executable_path": CHROME} if os.path.isfile(CHROME) else {}
        b = p.chromium.launch(args=["--allow-file-access-from-files", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], **kw)
        page = b.new_page(viewport={"width": 1440, "height": 1000})
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto((ROOT / "index.html").as_uri())
        page.wait_for_function("window.__thumbsDone === true", timeout=300000)
        stats = page.evaluate(CHECK_JS)
        bad = [s for s in stats if s["px"] < 50 or s.get("bright", 0) < 20]
        print(f"cards: {len(stats)}  blank/failed thumbnails: {len(bad)}")
        for s in bad:
            print("  BAD", s)
        tiny = sorted(stats, key=lambda s: s["px"])[:8]
        print("smallest coverage:", [(s['name'], s['px']) for s in tiny])
        page.screenshot(path=str(SHOTS / "grid.png"))
        page.screenshot(path=str(SHOTS / "grid_full.png"), full_page=True)
        for n in names:  # "Name#2" opens the 2nd model variant (e.g. the shield version)
            base, at, view = n.partition("@")  # "Name@frame" shows the item-frame view
            base, _, vi = base.partition("#")
            page.evaluate("n => window.__openByName(n)", base)
            page.evaluate("v => window.__setView(v)", view if at else "icon")
            if vi:
                page.click(f"#m-variants button[data-i='{int(vi) - 1}']")
            page.wait_for_timeout(800)
            safe = "".join(ch if ch.isalnum() else "_" for ch in n)
            page.screenshot(path=str(SHOTS / f"modal_{safe}.png"))
            page.keyboard.press("Escape")
        if errs:
            print("console errors:", errs[:10])
        b.close()


if __name__ == "__main__":
    main()
