"""Copy mount screenshots into img/mounts/ as cropped, compressed WebP (16:9, max 960 wide).
Sources are local test screenshots / model previews under Gaming/minecraft/Notes/feedback/.

  python tools/build_mounts.py [name prefix ...]   e.g. "kamish" rebuilds only those
"""
import os
import sys
from PIL import Image

FB = r"C:\FXKuroo\Gaming\minecraft\Notes\feedback"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "img", "mounts")

# (output name, source relative to FB, crop box or None)
SHOTS = [
    ("kamish_1", r"kamish_catalog\0001_sd_01b_three_quarter_day.png", (340, 20, 1140, 470)),
    ("kamish_2", r"kamish_catalog\0002_sd_01c_head_closeup.png", (260, 250, 960, 644)),
    ("kamish_3", r"kamish_catalog\0017_sd_04_scale_vs_ender_dragon.png", (330, 160, 970, 520)),
    ("kamish_4", r"kamish_catalog\0026_sd_21_live_fly_1.png", (100, 0, 1060, 540)),
    ("kaisel_1", r"kaisel_round3\0004_sd_r01c_idle_day_threequarter.png", (190, 20, 990, 470)),
    ("kaisel_2", r"kaisel_round3\0012_sd_r04_fly_day_3.png", (235, 30, 1035, 480)),
    ("kaisel_3", r"kaisel_round3\0045_sd_r16_ride_glide.png", None),
    ("kaisel_4", r"kaisel_round1\0030_sd_k3_flare_threequarter.png", (180, 0, 980, 450)),
    ("murakan_1", r"vorhaal\body_v06\body_34.png", (35, 60, 755, 465)),
    ("murakan_2", r"vorhaal\body_v06\body_low_hero.png", (0, 40, 760, 467)),
    ("murakan_3", r"vorhaal\body_v06\head_34.png", (0, 25, 760, 452)),
]

os.makedirs(OUT, exist_ok=True)
for name, src, box in SHOTS:
    if sys.argv[1:] and not name.startswith(tuple(sys.argv[1:])):
        continue
    im = Image.open(os.path.join(FB, src)).convert("RGB")
    if box:
        im = im.crop(box)
    if im.width > 960:
        im = im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, name + ".webp")
    im.save(path, "WEBP", quality=78, method=6)
    print(f"{name}.webp {im.width}x{im.height} {os.path.getsize(path) // 1024} KB")
