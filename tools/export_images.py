"""Pre-render every weapon model to pictures for the public site (no models/textures are published).

Writes, per model (slug = model id with "/" -> "__"):
  img/thumb/<slug>.webp   grid thumbnail (same renderer/framing as before, lossless)
  img/spin/<slug>.webp    turntable sprite sheet: SPIN_FRAMES frames side by side (pop-up drag-to-rotate)
  img/frame/<slug>.jpg    "In item frame" view

Needs tools/_build/data.js (run tools/build_data.py first). Renders in several headless pages at once.
Usage:  python tools/export_images.py [--force] [--only <model id> ...] [--workers N]
"""
import asyncio
import base64
import io
import os
import sys
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
STUDIO = ROOT / "tools" / "studio" / "studio.html"
IMG = ROOT / "img"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
SPIN_FRAMES, SPIN_SIZE = 24, 512
FRAME_W, FRAME_H = 800, 700


def slug(model_id):
    return model_id.replace("/", "__")


def decode(url):
    return Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGBA")


def paths(mid):
    s = slug(mid)
    return IMG / "thumb" / f"{s}.webp", IMG / "spin" / f"{s}.webp", IMG / "frame" / f"{s}.jpg"


def save(mid, thumb, frames, frame):
    pt, ps, pf = paths(mid)
    decode(thumb).save(pt, "WEBP", lossless=True, method=6)
    sheet = Image.new("RGBA", (SPIN_SIZE * len(frames), SPIN_SIZE))
    for i, f in enumerate(frames):
        sheet.paste(decode(f), (i * SPIN_SIZE, 0))
    sheet.save(ps, "WEBP", quality=88, alpha_quality=90, method=6)
    decode(frame).convert("RGB").save(pf, "JPEG", quality=88, optimize=True)


async def worker(browser, queue, done, total, failed):
    page = await browser.new_page()
    await page.goto(STUDIO.as_uri() + "?export")
    await page.wait_for_function("window.__exportReady === true", timeout=120000)
    while True:
        try:
            mid = queue.get_nowait()
        except asyncio.QueueEmpty:
            break
        try:
            thumb = await page.evaluate("id => window.__export.thumb(id)", mid)
            frames = await page.evaluate("([id, n, s]) => window.__export.spin(id, n, s)", [mid, SPIN_FRAMES, SPIN_SIZE])
            frame = await page.evaluate("([id, w, h]) => window.__export.frame(id, w, h)", [mid, FRAME_W, FRAME_H])
            await asyncio.to_thread(save, mid, thumb, frames, frame)
        except Exception as e:  # keep going; report at the end
            failed.append((mid, str(e).splitlines()[0]))
        done.append(mid)
        if len(done) % 10 == 0 or len(done) == total:
            print(f"  {len(done)}/{total}", flush=True)
    await page.close()


async def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    force = "--force" in args
    workers = int(args[args.index("--workers") + 1]) if "--workers" in args else max(2, (os.cpu_count() or 4) // 2)
    only = args[args.index("--only") + 1:] if "--only" in args else None
    for d in ("thumb", "spin", "frame"):
        (IMG / d).mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        kw = {"executable_path": CHROME} if os.path.isfile(CHROME) else {}
        browser = await p.chromium.launch(
            args=["--allow-file-access-from-files", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], **kw)
        probe = await browser.new_page()
        await probe.goto(STUDIO.as_uri() + "?export")
        await probe.wait_for_function("window.__exportReady === true", timeout=120000)
        models = only or await probe.evaluate("window.__export.models()")
        await probe.close()
        todo = [m for m in models if force or only or not all(x.exists() for x in paths(m))]
        print(f"models: {len(models)}  to render: {len(todo)}  workers: {workers}")
        queue = asyncio.Queue()
        for m in todo:
            queue.put_nowait(m)
        done, failed = [], []
        await asyncio.gather(*(worker(browser, queue, done, len(todo), failed) for _ in range(min(workers, len(todo)) or 1)))
        await browser.close()
    for mid, err in failed:
        print("FAILED", mid, err)
    size = sum(f.stat().st_size for f in IMG.rglob("*") if f.is_file())
    print(f"done. img/ total {size / 1e6:.1f} MB")


if __name__ == "__main__":
    asyncio.run(main())
