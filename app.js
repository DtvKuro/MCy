/* Triuve Warriors — Weapon Catalog (public site). Classic script, works from file://.
   Shows PRE-RENDERED PICTURES only (img/thumb, img/spin, img/frame) — no models or textures are shipped.
   The pictures are made locally by tools/export_images.py. */
(function () {
  "use strict";
  const WEAPONS = window.WEAPONS;
  const CATEGORIES = ["Sword", "Axe", "Mace", "Shield", "Bow", "Crossbow", "Pickaxe", "Shovel"];
  const SPIN_FRAMES = 24;
  const pic = (kind, slug) => `img/${kind}/${slug}.${kind === "frame" ? "jpg" : "webp"}`;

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
    let pending = WEAPONS.length;
    const settle = () => { if (--pending === 0) window.__thumbsDone = true; };
    WEAPONS.forEach((w, idx) => {
      const el = document.createElement("article");
      el.className = "card";
      el.dataset.idx = idx;
      el.innerHTML = `<div class="thumb"><div class="spin"></div></div>
        <div class="name">${esc(w.name)}</div>
        <p class="group">${esc(w.group)}</p>
        <div class="chips">${cardChips(w)}</div>`;
      const img = new Image();
      img.alt = w.name; img.decoding = "async";
      img.onload = () => { el.querySelector(".thumb").replaceChildren(img); settle(); };
      img.onerror = () => { el.querySelector(".thumb").textContent = "?"; settle(); };
      img.src = pic("thumb", w.variants[0].img);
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

  /* ------------------------------------------------------------ pop-up viewer (pre-rendered turntable) */
  const modal = document.getElementById("modal");
  const viewer = document.getElementById("viewer");
  viewer.innerHTML = `<div class="spin-view"><div class="spin-img"></div></div><img class="frame-img" alt="" hidden>`;
  const spinView = viewer.querySelector(".spin-view"), spinImg = viewer.querySelector(".spin-img");
  const frameImg = viewer.querySelector(".frame-img");
  let current, curVariant = 0, viewMode = "icon", frameIdx = 0, zoom = 1;

  function setFrame(i) {
    frameIdx = ((i % SPIN_FRAMES) + SPIN_FRAMES) % SPIN_FRAMES;
    spinImg.style.backgroundPosition = `${frameIdx / (SPIN_FRAMES - 1) * 100}% 0`;
  }
  function setZoom(z) {
    zoom = Math.min(4, Math.max(0.5, z));
    spinImg.style.transform = `scale(${zoom})`;
    frameImg.style.transform = `scale(${zoom})`;
  }
  function showVariant(vi) {
    curVariant = vi;
    const v = current.variants[vi];
    document.querySelectorAll("#m-variants button").forEach((b, i) => b.classList.toggle("on", i === vi));
    spinImg.style.backgroundImage = `url("${pic("spin", v.img)}")`;
    frameImg.src = pic("frame", v.img);
    spinView.hidden = viewMode === "frame";
    frameImg.hidden = viewMode !== "frame";
    setFrame(0); setZoom(1);
  }

  // drag to rotate (horizontal), wheel to zoom
  let drag = null;
  viewer.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, f: frameIdx }; viewer.setPointerCapture(e.pointerId); viewer.classList.add("dragging");
  });
  viewer.addEventListener("pointermove", e => {
    if (!drag || viewMode === "frame") return;
    setFrame(drag.f - Math.round((e.clientX - drag.x) / 12));
  });
  const endDrag = () => { drag = null; viewer.classList.remove("dragging"); };
  viewer.addEventListener("pointerup", endDrag);
  viewer.addEventListener("pointercancel", endDrag);
  viewer.addEventListener("wheel", e => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });

  document.getElementById("m-view").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    viewMode = b.dataset.v;
    document.querySelectorAll("#m-view button").forEach(x => x.classList.toggle("on", x === b));
    showVariant(curVariant);
  });

  function openModal(w) {
    current = w;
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
    showVariant(0);
  }
  function closeModal() { modal.hidden = true; }
  document.getElementById("m-variants").addEventListener("click", e => {
    const b = e.target.closest("button"); if (b) showVariant(+b.dataset.i);
  });
  document.getElementById("modal-close").addEventListener("click", closeModal);
  modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
  document.getElementById("m-copy").addEventListener("click", async () => {
    const btn = document.getElementById("m-copy");
    try { await navigator.clipboard.writeText(current.name); }
    catch (_) {
      const ta = document.createElement("textarea"); ta.value = current.name; document.body.appendChild(ta);
      ta.select(); document.execCommand("copy"); ta.remove();
    }
    btn.textContent = "Copied!"; btn.classList.add("done");
  });

  /* ------------------------------------------------------------ boot */
  buildGrid();
  window.__setView = v => document.querySelector(`#m-view button[data-v="${v}"]`).click();
  window.__setFrame = i => setFrame(i);
  window.__openByName = name => { const w = WEAPONS.find(x => x.name === name); if (w) openModal(w); };
})();
