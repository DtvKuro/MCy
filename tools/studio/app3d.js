/* Triuve Warriors — Weapon Catalog. Classic script (works from file://). */
(function () {
  "use strict";
  const T = window.THREE;
  const WEAPONS = window.WEAPONS, MODELS = window.MODELS, TEXTURES = window.TEXTURES;
  const CATEGORIES = ["Sword", "Axe", "Mace", "Shield", "Bow", "Crossbow", "Pickaxe", "Shovel"];
  const THUMB = 256;
  const DEG = Math.PI / 180;

  /* ------------------------------------------------------------ textures */
  const texCache = {};   // id -> THREE.Texture
  function loadTextures() {
    return Promise.all(Object.keys(TEXTURES).map(id => new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const t = new T.Texture(img);
        t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter;
        t.generateMipmaps = false; t.flipY = false; t.colorSpace = T.SRGBColorSpace;
        t.needsUpdate = true; texCache[id] = t; res();
      };
      img.onerror = () => res();
      img.src = TEXTURES[id].uri;
    })));
  }
  const matCache = {};
  function material(texId, doubleSided) {
    const key = texId + (doubleSided ? "|2" : "|1");
    if (!matCache[key]) {
      matCache[key] = new T.MeshLambertMaterial({
        map: texCache[texId], alphaTest: 0.1, transparent: false,
        side: doubleSided ? T.DoubleSide : T.FrontSide,
      });
    }
    return matCache[key];
  }

  /* ------------------------------------------------------------ Minecraft element -> geometry */
  // Corners per face, as seen from outside: TL, TR, BR, BL. Indexing into box [x1,y1,z1,x2,y2,z2].
  const FACE_CORNERS = {
    north: [[3, 4, 2], [0, 4, 2], [0, 1, 2], [3, 1, 2]],
    south: [[0, 4, 5], [3, 4, 5], [3, 1, 5], [0, 1, 5]],
    east:  [[3, 4, 5], [3, 4, 2], [3, 1, 2], [3, 1, 5]],
    west:  [[0, 4, 2], [0, 4, 5], [0, 1, 5], [0, 1, 2]],
    up:    [[0, 4, 2], [3, 4, 2], [3, 4, 5], [0, 4, 5]],
    down:  [[0, 1, 5], [3, 1, 5], [3, 1, 2], [0, 1, 2]],
  };
  const FACE_NORMAL = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };

  function autoUV(face, f, t) {
    switch (face) {
      case "down":  return [f[0], 16 - t[2], t[0], 16 - f[2]];
      case "up":    return [f[0], f[2], t[0], t[2]];
      case "north": return [16 - t[0], 16 - t[1], 16 - f[0], 16 - f[1]];
      case "south": return [f[0], 16 - t[1], t[0], 16 - f[1]];
      case "west":  return [f[2], 16 - t[1], t[2], 16 - f[1]];
      case "east":  return [16 - t[2], 16 - t[1], 16 - f[2], 16 - f[1]];
    }
  }

  function elementMatrix(rot) {
    const m = new T.Matrix4();
    if (!rot) return m;
    const o = rot.o;
    let r;
    if (rot.xyz) {
      r = new T.Matrix4().makeRotationFromEuler(new T.Euler(rot.xyz[0] * DEG, rot.xyz[1] * DEG, rot.xyz[2] * DEG, "XYZ"));
    } else {
      const a = rot.a * DEG;
      r = rot.axis === "x" ? new T.Matrix4().makeRotationX(a) : rot.axis === "y" ? new T.Matrix4().makeRotationY(a) : new T.Matrix4().makeRotationZ(a);
      if (rot.rescale && rot.a % 90 !== 0) {
        const s = 1 / Math.cos(Math.abs(a) > Math.PI / 4 ? Math.PI / 4 : Math.abs(a));
        const sv = rot.axis === "x" ? [1, s, s] : rot.axis === "y" ? [s, 1, s] : [s, s, 1];
        r.multiply(new T.Matrix4().makeScale(sv[0], sv[1], sv[2]));
      }
    }
    m.makeTranslation(o[0], o[1], o[2]).multiply(r).multiply(new T.Matrix4().makeTranslation(-o[0], -o[1], -o[2]));
    return m;
  }

  // Returns a Group in Minecraft model space centred at origin (model coords minus 8).
  function buildMesh(model) {
    const buckets = {};  // material key -> {pos, nrm, uv, tex, dbl}
    const v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3();
    for (const el of model.elements) {
      const f = el.from, t = el.to;
      const box = [f[0], f[1], f[2], t[0], t[1], t[2]];
      const thin = f[0] === t[0] || f[1] === t[1] || f[2] === t[2];
      const mat = elementMatrix(el.rot);
      for (const face in el.faces) {
        const fc = el.faces[face];
        if (!texCache[fc.t] || !FACE_CORNERS[face]) continue;
        const corners = FACE_CORNERS[face].map(c => new T.Vector3(box[c[0]], box[c[1]], box[c[2]]));
        // zero-area face?
        a.subVectors(corners[1], corners[0]); b.subVectors(corners[3], corners[0]);
        if (a.lengthSq() === 0 || b.lengthSq() === 0) continue;
        const uv = fc.uv || autoUV(face, f, t);
        const uvc = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
        const k = ((fc.r || 0) / 90) & 3;
        const vuv = [0, 1, 2, 3].map(i => uvc[(i - k + 4) & 3]);
        corners.forEach(c => c.applyMatrix4(mat).subScalar(8));
        // winding: make triangles CCW seen from outside
        n.fromArray(FACE_NORMAL[face]).transformDirection(mat);
        a.subVectors(corners[3], corners[0]); b.subVectors(corners[2], corners[0]);
        const ccw = v.crossVectors(a, b).dot(n) > 0;
        const order = ccw ? [0, 3, 2, 0, 2, 1] : [0, 2, 3, 0, 1, 2];
        const key = fc.t + (thin ? "|2" : "|1");
        const bk = buckets[key] || (buckets[key] = { pos: [], nrm: [], uv: [], tex: fc.t, dbl: thin });
        for (const i of order) {
          bk.pos.push(corners[i].x, corners[i].y, corners[i].z);
          bk.nrm.push(n.x, n.y, n.z);
          bk.uv.push(vuv[i][0] / 16, vuv[i][1] / 16);
        }
      }
    }
    const g = new T.Group();
    for (const key in buckets) {
      const bk = buckets[key];
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(bk.pos, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(bk.nrm, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(bk.uv, 2));
      g.add(new T.Mesh(geo, material(bk.tex, bk.dbl)));
    }
    return g;
  }

  // Wrap mesh in the display.gui transform (translation in model pixels, rotation XYZ, scale).
  function buildGuiObject(model, ctx) {
    const outer = new T.Group();
    outer.add(buildMesh(model));
    const gui = model[ctx || "gui"] || {};
    const r = gui.rotation || [0, 0, 0], tr = gui.translation || [0, 0, 0], s = gui.scale || [1, 1, 1];
    outer.position.set(clamp(tr[0], -80, 80), clamp(tr[1], -80, 80), clamp(tr[2], -80, 80));
    outer.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, "XYZ");
    outer.scale.set(clamp(s[0], -4, 4), clamp(s[1], -4, 4), clamp(s[2], -4, 4));
    return outer;
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

  function disposeObject(obj) {
    obj.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  function addLights(scene) {
    scene.add(new T.AmbientLight(0xffffff, 1.6));
    const d = new T.DirectionalLight(0xffffff, 1.6); d.position.set(-0.4, 0.8, 1); scene.add(d);
    const d2 = new T.DirectionalLight(0xffffff, 0.5); d2.position.set(0.6, -0.3, -1); scene.add(d2);
  }

  /* ------------------------------------------------------------ thumbnails (one shared renderer) */
  let thumbRenderer, thumbScene, thumbCam;
  function initThumbRenderer() {
    thumbRenderer = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setSize(THUMB, THUMB);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbScene = new T.Scene();
    addLights(thumbScene);
    thumbCam = new T.OrthographicCamera(-8, 8, 8, -8, 0.1, 1000);
    thumbCam.position.set(0, 0, 200); thumbCam.lookAt(0, 0, 0);
  }
  const thumbCache = {};
  function renderThumb(modelId) {
    if (thumbCache[modelId]) return thumbCache[modelId];
    const model = MODELS[modelId];
    if (!model) return null;
    if (model.flat) return (thumbCache[modelId] = TEXTURES[model.texture].uri);
    const obj = buildGuiObject(model);
    thumbScene.add(obj);
    obj.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(obj);
    let cx = 0, cy = 0, half = 8;
    if (bb.isEmpty()) { thumbScene.remove(obj); return null; }
    if (bb.min.x < -8.5 || bb.max.x > 8.5 || bb.min.y < -8.5 || bb.max.y > 8.5) {
      cx = (bb.min.x + bb.max.x) / 2; cy = (bb.min.y + bb.max.y) / 2;
      half = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) / 2 * 1.04;
    }
    thumbCam.left = cx - half; thumbCam.right = cx + half; thumbCam.top = cy + half; thumbCam.bottom = cy - half;
    thumbCam.updateProjectionMatrix();
    thumbRenderer.render(thumbScene, thumbCam);
    const url = thumbRenderer.domElement.toDataURL("image/png");
    thumbScene.remove(obj); disposeObject(obj);
    return (thumbCache[modelId] = url);
  }

  /* ------------------------------------------------------------ grid UI */
  const grid = document.getElementById("grid");
  const search = document.getElementById("search");
  const filtersEl = document.getElementById("filters");
  const statusEl = document.getElementById("status");
  const active = new Set();
  const cards = [];

  function chipsHtml(w) {
    return w.itemLabels.map((l, i) => `<span class="chip ${cat(w.items[i])}">${esc(l)}</span>`).join("");
  }
  function cat(item) {
    const s = { mace: "Mace", shield: "Shield", bow: "Bow", crossbow: "Crossbow" }[item];
    if (s) return s;
    const c = item.split("_").slice(1).join("_");
    return c.charAt(0).toUpperCase() + c.slice(1);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Compact chip list for cards: collapse full tier sets.
  function cardChips(w) {
    const out = [];
    const cats = {};
    w.items.forEach(i => { (cats[cat(i)] = cats[cat(i)] || []).push(i); });
    for (const c of CATEGORIES) {
      const its = cats[c]; if (!its) continue;
      if (its.length === 6) out.push(`<span class="chip ${c}">All ${c === "Axe" ? "axes" : c.toLowerCase() + "s"}</span>`);
      else its.forEach(i => out.push(`<span class="chip ${c}">${esc(w.itemLabels[w.items.indexOf(i)])}</span>`));
    }
    return out.join("");
  }

  function buildGrid() {
    const frag = document.createDocumentFragment();
    WEAPONS.forEach((w, idx) => {
      const el = document.createElement("article");
      el.className = "card";
      el.dataset.idx = idx;
      el.innerHTML = `<div class="thumb"><div class="spin"></div></div>
        <div class="name">${esc(w.name)}</div>
        <p class="group">${esc(w.group)}</p>
        <div class="chips">${cardChips(w)}</div>`;
      el.addEventListener("click", () => openModal(w));
      frag.appendChild(el);
      cards.push({ el, w, text: (w.name + " " + w.group + " " + w.itemLabels.join(" ")).toLowerCase() });
    });
    grid.appendChild(frag);
    const empty = document.createElement("div");
    empty.className = "empty"; empty.textContent = "No weapons match."; empty.hidden = true; empty.id = "empty";
    grid.appendChild(empty);

    const all = document.createElement("button");
    all.textContent = "All"; all.className = "on"; all.dataset.cat = "";
    filtersEl.appendChild(all);
    CATEGORIES.forEach(c => {
      const n = WEAPONS.filter(w => w.categories.includes(c)).length;
      const b = document.createElement("button");
      b.textContent = `${c} (${n})`; b.dataset.cat = c;
      filtersEl.appendChild(b);
    });
    filtersEl.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      const c = b.dataset.cat;
      if (!c) active.clear(); else if (active.has(c)) active.delete(c); else active.add(c);
      filtersEl.querySelectorAll("button").forEach(x => x.classList.toggle("on", x.dataset.cat ? active.has(x.dataset.cat) : active.size === 0));
      applyFilter();
    });
    search.addEventListener("input", applyFilter);
    applyFilter();
  }

  function applyFilter() {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) {
      const ok = (!q || c.text.includes(q)) && (active.size === 0 || c.w.categories.some(x => active.has(x)));
      c.el.hidden = !ok; if (ok) shown++;
    }
    document.getElementById("empty").hidden = shown > 0;
    statusEl.textContent = `${shown} of ${WEAPONS.length} weapons`;
  }

  function renderAllThumbs() {
    let i = 0;
    window.__thumbStats = { done: 0, failed: [] };
    function step() {
      const t0 = performance.now();
      while (i < cards.length && performance.now() - t0 < 30) {
        const c = cards[i++];
        const box = c.el.querySelector(".thumb");
        let url = null;
        try { url = renderThumb(c.w.variants[0].model); } catch (e) { console.error(c.w.name, e); }
        if (url) {
          const img = new Image(); img.alt = c.w.name; img.src = url;
          box.replaceChildren(img);
        } else {
          box.textContent = "?"; window.__thumbStats.failed.push(c.w.name);
        }
        window.__thumbStats.done++;
      }
      if (i < cards.length) setTimeout(step, 0); else window.__thumbsDone = true;
    }
    step();
  }

  /* ------------------------------------------------------------ modal 3D viewer */
  const modal = document.getElementById("modal");
  const viewer = document.getElementById("viewer");
  let vRenderer, vScene, vCam, vControls, vObj, vRaf = 0, current;

  function initViewer() {
    vRenderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    vRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    vRenderer.setClearColor(0x000000, 0);
    viewer.appendChild(vRenderer.domElement);
    vScene = new T.Scene();
    vCam = new T.PerspectiveCamera(35, 1, 0.1, 1000);
    vScene.add(vCam);
    addLights(vScene);
    vControls = new T.OrbitControls(vCam, vRenderer.domElement);
    vControls.enableDamping = true;
  }
  function resizeViewer() {
    const w = viewer.clientWidth, h = viewer.clientHeight;
    vRenderer.setSize(w, h, false);
    vCam.aspect = w / h; vCam.updateProjectionMatrix();
  }
  function showVariant(vi) {
    const variant = current.variants[vi]; curVariant = vi;
    document.querySelectorAll("#m-variants button").forEach((b, i) => b.classList.toggle("on", i === vi));
    if (vObj) { vScene.remove(vObj); disposeObject(vObj); vObj = null; }
    const model = MODELS[variant.model];
    if (viewMode === "frame") {
      vObj = buildFrameScene(model);
    } else if (model.flat) {
      const geo = new T.PlaneGeometry(16, 16);
      const tx = texCache[model.texture].clone(); tx.flipY = true; tx.needsUpdate = true;
      vObj = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tx, alphaTest: 0.1, side: T.DoubleSide }));
    } else {
      vObj = buildGuiObject(model);
    }
    vScene.add(vObj);
    vObj.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(vObj);
    const c = bb.getCenter(new T.Vector3()), size = bb.getSize(new T.Vector3()).length();
    if (viewMode === "frame") {  // frame view: fixed camera on the wall, ~3 blocks tall
      vControls.target.set(0, 0, 0);
      vCam.position.set(10, 6, 62);
      vCam.near = 0.5; vCam.far = 1000; vCam.updateProjectionMatrix(); vControls.update();
      return;
    }
    vControls.target.copy(c);
    vCam.position.set(c.x, c.y, c.z + size * 1.55);
    vCam.near = size / 100; vCam.far = size * 20; vCam.updateProjectionMatrix();
    vControls.update();
  }
  /* Item-frame preview: wall of blocks + vanilla-sized frame (12x12 px) + item with display.fixed at 0.5 scale. */
  let viewMode = "icon", curVariant = 0, wallTex = null;
  function makeWallTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const g = c.getContext("2d");
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = 105 + Math.floor(rnd() * 30); g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16);
    const t = new T.CanvasTexture(c);
    t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 5);
    return t;
  }
  function buildFrameScene(model) {
    const root = new T.Group();
    wallTex = wallTex || makeWallTexture();
    const wall = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshLambertMaterial({ map: wallTex }));
    wall.position.z = -8.01; root.add(wall);                       // wall face; frame hangs on it
    const wood = new T.MeshLambertMaterial({ color: 0x8a5a2b }), leather = new T.MeshLambertMaterial({ color: 0x9c6b3c });
    const box = (w, h, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); root.add(b); };
    box(10, 10, 0.5, 0, 0, -7.75, leather);                          // back panel
    box(12, 1, 1, 0, 5.5, -7.5, wood); box(12, 1, 1, 0, -5.5, -7.5, wood);
    box(1, 10, 1, 5.5, 0, -7.5, wood); box(1, 10, 1, -5.5, 0, -7.5, wood);
    let item;
    if (model.flat) {
      const tx = texCache[model.texture].clone(); tx.flipY = true; tx.needsUpdate = true;
      item = new T.Mesh(new T.PlaneGeometry(16, 16), new T.MeshLambertMaterial({ map: tx, alphaTest: 0.1, side: T.DoubleSide }));
    } else {
      item = buildGuiObject(model, "fixed");
    }
    const holder = new T.Group(); holder.scale.setScalar(0.5); holder.rotation.y = Math.PI; holder.position.z = -7.0; holder.add(item);  // frames show the item from its north side
    root.add(holder);
    return root;
  }
  document.getElementById("m-view").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    viewMode = b.dataset.v;
    document.querySelectorAll("#m-view button").forEach(x => x.classList.toggle("on", x === b));
    showVariant(curVariant);
  });

  function openModal(w) {
    current = w;
    if (!vRenderer) initViewer();
    document.getElementById("m-name").textContent = w.name;
    document.getElementById("m-group").textContent = w.group;
    document.getElementById("m-chips").innerHTML = chipsHtml(w);
    const vEl = document.getElementById("m-variants");
    vEl.innerHTML = w.variants.length > 1
      ? w.variants.map((v, i) => `<button data-i="${i}">Model ${i + 1}: ${esc(v.itemLabels.length > 3 ? v.itemLabels.length + " items" : v.itemLabels.join(", "))}</button>`).join("")
      : "";
    const copy = document.getElementById("m-copy");
    copy.textContent = "Copy name"; copy.classList.remove("done");
    modal.hidden = false;
    resizeViewer();
    showVariant(0);
    cancelAnimationFrame(vRaf);
    const loop = () => { vControls.update(); vRenderer.render(vScene, vCam); vRaf = requestAnimationFrame(loop); };
    loop();
  }
  function closeModal() {
    modal.hidden = true; cancelAnimationFrame(vRaf);
  }
  document.getElementById("m-variants").addEventListener("click", e => {
    const b = e.target.closest("button"); if (b) showVariant(+b.dataset.i);
  });
  document.getElementById("modal-close").addEventListener("click", closeModal);
  modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
  window.addEventListener("resize", () => { if (!modal.hidden) resizeViewer(); });
  document.getElementById("m-copy").addEventListener("click", async () => {
    const btn = document.getElementById("m-copy");
    try { await navigator.clipboard.writeText(current.name); }
    catch (_) {
      const ta = document.createElement("textarea"); ta.value = current.name; document.body.appendChild(ta);
      ta.select(); document.execCommand("copy"); ta.remove();
    }
    btn.textContent = "Copied!"; btn.classList.add("done");
  });

  /* ------------------------------------------------------------ picture export (used by tools/export_images.py) */
  let exR = null;
  function exRenderer(w, h) {
    if (!exR) {
      exR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      exR.setPixelRatio(1);
    }
    exR.setSize(w, h, false);
    return exR;
  }
  function viewObject(model) {
    if (!model.flat) return buildGuiObject(model);
    const tx = texCache[model.texture].clone(); tx.flipY = true; tx.needsUpdate = true;
    return new T.Mesh(new T.PlaneGeometry(16, 16), new T.MeshLambertMaterial({ map: tx, alphaTest: 0.1, side: T.DoubleSide }));
  }
  // Turntable: n frames around the vertical axis, framed like the 3D pop-up viewer.
  function spinFrames(modelId, n, size) {
    const scene = new T.Scene(); addLights(scene);
    const obj = viewObject(MODELS[modelId]);
    const pivot = new T.Group(); pivot.add(obj); scene.add(pivot);
    obj.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(obj);
    obj.position.sub(bb.getCenter(new T.Vector3()));
    const r = bb.getBoundingSphere(new T.Sphere()).radius;
    const cam = new T.PerspectiveCamera(35, 1, r / 50, r * 20);
    cam.position.set(0, 0, r / Math.sin(17.5 * DEG) * 1.02); cam.lookAt(0, 0, 0);
    const R = exRenderer(size, size); R.setClearColor(0x000000, 0);
    const out = [];
    for (let i = 0; i < n; i++) {
      pivot.rotation.y = i * 2 * Math.PI / n;
      R.render(scene, cam);
      out.push(R.domElement.toDataURL("image/png"));
    }
    disposeObject(pivot);
    return out;
  }
  // Item-frame picture (same scene + camera as the pop-up's "In item frame" view).
  function frameShot(modelId, w, h) {
    const scene = new T.Scene(); addLights(scene);
    const obj = buildFrameScene(MODELS[modelId]); scene.add(obj);
    const cam = new T.PerspectiveCamera(35, w / h, 0.5, 1000);
    cam.position.set(10, 6, 62); cam.lookAt(0, 0, 0);
    const R = exRenderer(w, h); R.setClearColor(0x000000, 1);
    R.render(scene, cam);
    const url = R.domElement.toDataURL("image/png");
    disposeObject(obj);
    return url;
  }
  window.__export = {
    models: () => Object.keys(MODELS),
    thumb: id => renderThumb(id),
    spin: (id, n, size) => spinFrames(id, n, size),
    frame: (id, w, h) => frameShot(id, w, h),
  };

  /* ------------------------------------------------------------ boot */
  const exportMode = location.search.includes("export");
  if (!exportMode) buildGrid();
  loadTextures().then(() => {
    initThumbRenderer();
    if (exportMode) window.__exportReady = true; else renderAllThumbs();
  });
  window.__setView = v => document.querySelector(`#m-view button[data-v="${v}"]`).click();
  window.__openByName = name => { const w = WEAPONS.find(x => x.name === name); if (w) openModal(w); };
})();
