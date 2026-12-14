/* Armor tab: full sets as cards. A set opens a Minecraft-style inventory (armor slots + the worn set in the preview,
   front / left / back / right views); hovering a slot shows the item name, clicking it opens the piece inspector.
   Pictures only (img/armor/<set>/...), made by tools/build_armor.py from in-game renders. */
(function () {
  "use strict";
  const SETS = window.ARMOR || [];
  const FRAMES = 4; // views per item: front, left, back, right (tools/build_armor.py)
  const ANGLES = ["Front", "Left", "Back", "Right"];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pic = (set, name) => `img/armor/${set.id}/${name}.webp`;
  const framePic = (set, view, i) => `img/armor/${set.id}/${view}/${String(i).padStart(2, "0")}.webp`;

  /* ------------------------------------------------------------ viewer: the four views decoded off the main thread into
     ImageBitmaps (only for the item that is open) and drawn on a canvas; angle buttons, or drag sideways to turn. */
  function turntable(viewEl, placeholder, onUserDrag) {
    const canvas = document.createElement("canvas");
    canvas.className = placeholder.className;
    placeholder.replaceWith(canvas);
    const ctx = canvas.getContext("2d");
    let frame = 0, zoom = 1, timer = 0, drag = null, playing = false, bitmaps = [], token = 0;

    function fit() { // backing store = displayed size x devicePixelRatio
      const px = Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
      if (canvas.width !== px) { canvas.width = canvas.height = px; draw(); }
    }
    function draw() {
      const b = bitmaps[frame];
      if (!b) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(b, 0, 0, canvas.width, canvas.height);
    }
    const bar = document.createElement("div");
    bar.className = "angles";
    bar.innerHTML = ANGLES.map((a, i) => `<button data-a="${i}">${a}</button>`).join("");
    viewEl.appendChild(bar);
    bar.addEventListener("pointerdown", e => e.stopPropagation());
    bar.addEventListener("click", e => { const b = e.target.closest("button"); if (b && bitmaps[+b.dataset.a]) set(+b.dataset.a); });
    const set = i => {
      frame = ((i % FRAMES) + FRAMES) % FRAMES; draw();
      bar.querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.a === frame));
    };
    const visible = () => canvas.isConnected && !viewEl.closest("[hidden]") && !document.hidden;
    function tick() {
      clearInterval(timer);
      if (playing && visible()) timer = setInterval(() => { if (!drag && bitmaps[(frame + 1) % FRAMES]) set(frame + 1); }, 1800);
    }
    new ResizeObserver(fit).observe(canvas);
    document.addEventListener("visibilitychange", tick);

    viewEl.addEventListener("pointerdown", e => {
      drag = { x: e.clientX, f: frame }; viewEl.setPointerCapture(e.pointerId); viewEl.classList.add("dragging");
      if (onUserDrag) onUserDrag();
    });
    viewEl.addEventListener("pointermove", e => {
      if (!drag) return;
      const f = drag.f - Math.round((e.clientX - drag.x) / 70), i = ((f % FRAMES) + FRAMES) % FRAMES;
      if (bitmaps[i]) set(i);
    });
    const end = () => { drag = null; viewEl.classList.remove("dragging"); };
    viewEl.addEventListener("pointerup", end);
    viewEl.addEventListener("pointercancel", end);
    return {
      show(srcs) { // lazy: fetch + decode this view only, frame 0 first; free the previous view's bitmaps
        const my = ++token;
        bitmaps.forEach(b => b && b.close());
        bitmaps = [];
        set(0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        this.zoom(1);
        fit();
        srcs.forEach((src, i) => fetch(src).then(r => r.blob()).then(createImageBitmap).then(b => {
          if (my !== token) { b.close(); return; }
          bitmaps[i] = b;
          if (i === frame) draw();
        }).catch(() => {}));
      },
      zoom(z) { zoom = Math.min(4, Math.max(0.5, z)); canvas.style.transform = `scale(${zoom})`; },
      get zoomLevel() { return zoom; },
      play(on) { playing = on; tick(); },
    };
  }
  const frames = (set, view) => Array.from({ length: FRAMES }, (_, i) => framePic(set, view, i));

  /* ------------------------------------------------------------ grid */
  const grid = document.getElementById("armor-grid");
  grid.innerHTML = SETS.map((s, i) => `
    <article class="card enter" data-i="${i}" style="--c:var(--c-armor);--i:${i}">
      <div class="thumb"><span class="idx">#${String(i + 1).padStart(3, "0")}</span>
        ${s.series ? `<span class="series-tag">${esc(s.series)}</span>` : ""}<img src="${pic(s, "thumb")}" alt="${esc(s.name)}" decoding="async"></div>
      <div class="card-body"><div class="name">${esc(s.name)}</div>
        <p class="group">Full set · 4 pieces</p>
        <div class="chips"><span class="chip Armor">Rename armor</span><span class="chip Netherite">Aura when enchanted</span></div></div>
    </article>`).join("") || `<div class="empty">No armor yet.</div>`;
  grid.addEventListener("click", e => { const c = e.target.closest(".card"); if (c) openInv(SETS[+c.dataset.i]); });

  /* ------------------------------------------------------------ wings: one card per set elytra (worn with its set),
     opening the inspector with the wings alone on the bare body */
  const WINGS = SETS.filter(s => s.wings).map(s => ({ set: s, piece: "elytra", label: "Elytra", name: s.wings.name, view: "wings" }));
  const wingsGrid = document.getElementById("wings-grid");
  document.getElementById("wings-head").hidden = !WINGS.length;
  wingsGrid.innerHTML = WINGS.map((w, i) => `
    <article class="card enter" data-i="${i}" style="--c:var(--c-armor);--i:${i}">
      <div class="thumb"><span class="idx">#${String(i + 1).padStart(3, "0")}</span>
        ${w.set.series ? `<span class="series-tag">${esc(w.set.series)}</span>` : ""}<img src="${pic(w.set, "wings_thumb")}" alt="${esc(w.name)}" decoding="async"></div>
      <div class="card-body"><div class="name">${esc(w.name)}</div>
        <p class="group">Elytra · goes with ${esc(w.set.name)}</p>
        <div class="chips"><span class="chip Wings">Renamed elytra</span></div></div>
    </article>`).join("");
  wingsGrid.addEventListener("click", e => { const c = e.target.closest(".card"); if (c) openPiece(WINGS[+c.dataset.i].set, WINGS[+c.dataset.i]); });

  /* ------------------------------------------------------------ inventory pop-up */
  const inv = document.getElementById("inv-modal");
  const slotsEl = document.getElementById("inv-slots");
  const tip = document.getElementById("mc-tip");
  const preview = document.getElementById("inv-preview");
  const invSpin = turntable(preview, preview.querySelector(".spin-img"), () => invSpin.play(false));
  // mat: "diamond" = the plain look, "netherite" = enchanted (the look plus the aura; frames set_diamond / set_netherite).
  // metal: only for sets with a different netherite look (twoLooks): "n" = netherite (frames set_nplain / set_nench, <piece>_n).
  let curSet = null, mat = "diamond", metal = "";
  const metalEl = document.getElementById("inv-metal");
  const pieceKey = p => p.piece + metal;

  function openInv(s) {
    curSet = s; mat = "diamond"; metal = "";
    document.getElementById("inv-title").textContent = s.name;
    metalEl.hidden = !s.twoLooks;
    inv.hidden = false; // visible first: the turntable only animates while shown
    setMat("diamond");
  }
  function setMat(m) {
    mat = m;
    document.querySelectorAll("#inv-mats button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
    metalEl.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === metal));
    const desc = metal && curSet.descN ? curSet.descN : curSet.desc;
    document.getElementById("inv-note").textContent = m === "netherite" ? curSet.aura : desc;
    slotsEl.innerHTML = curSet.pieces.map((p, i) => `
      <button class="slot" data-i="${i}" aria-label="${esc(p.name)}"><img src="${pic(curSet, "icon_" + pieceKey(p))}" alt=""></button>`).join("");
    slotsEl.classList.toggle("netherite", m === "netherite");
    const view = metal ? (m === "netherite" ? "set_nench" : "set_nplain") : "set_" + m;
    invSpin.show(frames(curSet, view));
    invSpin.play(false);
  }
  document.getElementById("inv-mats").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setMat(b.dataset.m); });
  metalEl.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { metal = b.dataset.k; setMat(mat); } });

  // Minecraft-style tooltip following the cursor
  slotsEl.addEventListener("pointermove", e => {
    const b = e.target.closest(".slot");
    if (!b) { tip.hidden = true; return; }
    const p = curSet.pieces[+b.dataset.i];
    const base = (mat === "netherite" ? "Enchanted " : "") + (curSet.twoLooks ? (metal ? "Netherite " : "Diamond ") : "") + p.label;
    tip.innerHTML = `<b>${esc(p.name)}</b><span>${esc(base)}</span><span class="blue">Click to inspect</span>`;
    tip.hidden = false;
    tip.style.left = e.clientX + 14 + "px";
    tip.style.top = e.clientY - 18 + "px";
  });
  slotsEl.addEventListener("pointerleave", () => { tip.hidden = true; });
  slotsEl.addEventListener("click", e => { const b = e.target.closest(".slot"); if (b) { tip.hidden = true; openPiece(curSet, curSet.pieces[+b.dataset.i]); } });

  function closeInv() { inv.hidden = true; tip.hidden = true; invSpin.play(false); }
  document.getElementById("inv-close").addEventListener("click", closeInv);
  inv.addEventListener("click", e => { if (e.target === inv) closeInv(); });

  /* ------------------------------------------------------------ piece inspector (same look as the weapon pop-up) */
  const pm = document.getElementById("piece-modal");
  const pView = document.getElementById("p-viewer");
  const autoBtn = document.getElementById("p-auto");
  let auto = true, curPiece = null;
  const pSpin = turntable(pView, pView.querySelector(".spin-img"), () => setAuto(false));
  function setAuto(on) { auto = on; autoBtn.classList.toggle("on", on); autoBtn.setAttribute("aria-pressed", on); pSpin.play(on && !pm.hidden); }
  autoBtn.addEventListener("click", () => setAuto(!auto));
  pView.addEventListener("wheel", e => { e.preventDefault(); pSpin.zoom(pSpin.zoomLevel * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });

  function openPiece(s, p) {
    curPiece = p;
    document.getElementById("p-kind").textContent = `${s.name}  ·  ${p.label}`;
    document.getElementById("p-name").textContent = p.name;
    document.getElementById("p-anvil").textContent = p.name;
    document.getElementById("p-chips").innerHTML = p.view ? `<span class="chip Wings">Elytra</span>` :
      `<span class="chip Armor">${esc(p.label)}</span><span class="chip Netherite">Aura when enchanted</span>`;
    document.getElementById("p-aura").textContent = p.view ? s.wings.desc : (s.twoLooks ? "" : "Same look, plus the aura. ") + s.aura;
    document.getElementById("p-aura-h").textContent = p.view ? "The look" : "When enchanted";
    const copy = document.getElementById("p-copy");
    copy.textContent = "Copy name"; copy.classList.remove("done");
    invSpin.play(false);
    pm.hidden = false;
    pSpin.show(frames(s, p.view || (s.twoLooks ? pieceKey(p) : p.piece)));
    setAuto(false);
  }
  function closePiece() { pm.hidden = true; pSpin.play(false); }
  document.getElementById("p-close").addEventListener("click", closePiece);
  pm.addEventListener("click", e => { if (e.target === pm) closePiece(); });
  document.getElementById("p-copy").addEventListener("click", async () => {
    const btn = document.getElementById("p-copy");
    try { await navigator.clipboard.writeText(curPiece.name); }
    catch (_) {
      const ta = document.createElement("textarea"); ta.value = curPiece.name; document.body.appendChild(ta);
      ta.select(); document.execCommand("copy"); ta.remove();
    }
    btn.textContent = "Copied!"; btn.classList.add("done");
  });

  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!pm.hidden) closePiece(); else if (!inv.hidden) closeInv();
  });
  window.__openArmor = (name, piece) => {
    const s = SETS.find(x => x.name === name); if (!s) return;
    openInv(s);
    if (piece) openPiece(s, s.pieces.find(p => p.piece === piece));
  };
})();
