# MCy — Triuve Warriors Catalog

A static website for the **Triuve Warriors** Minecraft resource pack (Minecraft 26.3).

- **Weapons:** all 312 rename weapons with 3D previews. Rename a sword, axe, mace, shield, bow, crossbow, pickaxe or shovel in an anvil to the exact name to get the model.
- **Armor:** full armor sets. Each set opens a Minecraft-style inventory (hover a piece for its name, click it to inspect it in 3D). The pictures are in-game renders with the Triuve VFX mod (3D parts, and the aura an enchanted piece gets).
- **Paintings:** all 47 custom paintings with their size in blocks and the vanilla painting each one replaces.

Open `index.html` directly, or visit the GitHub Pages site.

## Rebuilding

Run from this folder (needs Python 3 with Pillow):

```
python tools/build_data.py       # weapons -> data.js
python tools/build_paintings.py  # paintings -> paintings/ + paintings.js
python tools/build_armor.py      # armor renders + 3D icon renders (tools/_build/armor_shots/) -> img/armor/ + armor.js
```

3D rendering uses [three.js](https://threejs.org) (MIT, see `vendor/THREE-LICENSE.txt`).
