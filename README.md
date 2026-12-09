# MCy — Triuve Warriors Catalog

A static website for the **Triuve Warriors** Minecraft resource pack (Minecraft 26.3).

- **Weapons:** all 312 rename weapons with 3D previews. Rename a sword, axe, mace, shield, bow, crossbow, pickaxe or shovel in an anvil to the exact name to get the model.
- **Paintings:** all 47 custom paintings with their size in blocks and the vanilla painting each one replaces.

Open `index.html` directly, or visit the GitHub Pages site.

## Rebuilding

Run from this folder (needs Python 3 with Pillow):

```
python tools/build_data.py       # weapons -> data.js
python tools/build_paintings.py  # paintings -> paintings/ + paintings.js
```

3D rendering uses [three.js](https://threejs.org) (MIT, see `vendor/THREE-LICENSE.txt`).
