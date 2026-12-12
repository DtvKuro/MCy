/* Armor tab: full sets as cards. A set opens a Minecraft-style inventory (armor slots + the worn set turning in
   the preview); hovering a slot shows the item name, clicking it opens the piece inspector.
   Pictures only (img/armor/<set>/...), made by tools/build_armor.py from in-game renders. */
(function () {
  "use strict";
  const SETS = window.ARMOR || [];
  const FRAMES = 24, COLS = 6, ROWS = FRAMES / COLS; // sprite sheet grid (tools/build_armor.py)
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pic = (set, name) => `img/armor/${set.id}/${name}.webp`;

  /* ------------------------------------------------------------ turntable (sprite sheet: FRAMES frames, COLS x ROWS) */
  function turntable(viewEl, imgEl, onUserDrag) {
    let frame = 0, zoom = 1, timer = 0, drag = null;
    imgEl.style.backgroundSize = `${COLS * 100}% ${ROWS * 100}%`;
    const set = i => {
      frame = ((i % FRAMES) + FRAMES) % FRAMES;
      imgEl.style.backgroundPosition = `${frame % COLS / (COLS - 1) * 100}% ${Math.floor(frame / COLS) / (ROWS - 1) * 100}%`;
    };
    viewEl.addEventListener("pointerdown", e => {
      drag = { x: e.clientX, f: frame }; viewEl.setPointerCapture(e.pointerId); viewEl.classList.add("dragging");
      if (onUserDrag) onUserDrag();
    });
    viewEl.addEventListener("pointermove", e => { if (drag) set(drag.f - Math.round((e.clientX - drag.x) / 12)); });
    const end = () => { drag = null; viewEl.classList.remove("dragging"); };
    viewEl.addEventListener("pointerup", end);
    viewEl.addEventListener("pointercancel", end);
    return {
      show(src) { imgEl.style.backgroundImage = `url("${src}")`; set(0); this.zoom(1); },
      zoom(z) { zoom = Math.min(4, Math.max(0.5, z)); imgEl.style.transform = `scale(${zoom})`; },
      get zoomLevel() { return zoom; },
      play(on) { clearInterval(timer); if (on) timer = setInterval(() => { if (!drag) set(frame + 1); }, 110); },
    };
  }

  /* ------------------------------------------------------------ grid */
  const grid = document.getElementById("armor-grid");
  grid.innerHTML = SETS.map((s, i) => `
    <article class="card enter" data-i="${i}" style="--c:var(--c-armor);--i:${i}">
      <div class="thumb"><span class="idx">#${String(i + 1).padStart(3, "0")}</span>
        ${s.series ? `<span class="series-tag">${esc(s.series)}</span>` : ""}<img src="${pic(s, "thumb")}" alt="${esc(s.name)}" decoding="async"></div>
      <div class="card-body"><div class="name">${esc(s.name)}</div>
        <p class="group">Full set · 4 pieces</p>
        <div class="chips"><span class="chip Armor">Diamond</span><span class="chip Netherite">Netherite + aura</span></div></div>
    </article>`).join("") || `<div class="empty">No armor yet.</div>`;
  grid.addEventListener("click", e => { const c = e.target.closest(".card"); if (c) openInv(SETS[+c.dataset.i]); });

  /* ------------------------------------------------------------ inventory pop-up */
  const inv = document.getElementById("inv-modal");
  const slotsEl = document.getElementById("inv-slots");
  const tip = document.getElementById("mc-tip");
  const preview = document.getElementById("inv-preview");
  const invSpin = turntable(preview, preview.querySelector(".spin-img"), () => invSpin.play(false));
  let curSet = null, mat = "diamond";

  function openInv(s) {
    curSet = s; mat = "diamond";
    document.getElementById("inv-title").textContent = s.name;
    document.getElementById("inv-note").textContent = s.desc;
    slotsEl.innerHTML = s.pieces.map((p, i) => `
      <button class="slot" data-i="${i}" aria-label="${esc(p.name)}"><img src="${pic(s, "icon_" + p.piece)}" alt=""></button>`).join("");
    setMat("diamond");
    inv.hidden = false;
  }
  function setMat(m) {
    mat = m;
    document.querySelectorAll("#inv-mats button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
    document.getElementById("inv-note").textContent = m === "netherite" ? curSet.aura : curSet.desc;
    slotsEl.classList.toggle("netherite", m === "netherite");
    invSpin.show(pic(curSet, "set_" + m));
    invSpin.play(true);
  }
  document.getElementById("inv-mats").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setMat(b.dataset.m); });

  // Minecraft-style tooltip following the cursor
  slotsEl.addEventListener("pointermove", e => {
    const b = e.target.closest(".slot");
    if (!b) { tip.hidden = true; return; }
    const p = curSet.pieces[+b.dataset.i];
    const base = (mat === "netherite" ? "Netherite " : "Diamond ") + p.label;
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
    document.getElementById("p-chips").innerHTML =
      `<span class="chip Armor">Diamond ${esc(p.label.toLowerCase())}</span><span class="chip Netherite">Netherite ${esc(p.label.toLowerCase())}</span>`;
    document.getElementById("p-aura").textContent = "Same look, plus the aura. " + s.aura;
    const copy = document.getElementById("p-copy");
    copy.textContent = "Copy name"; copy.classList.remove("done");
    invSpin.play(false);
    pm.hidden = false;
    pSpin.show(pic(s, p.piece));
    setAuto(true);
  }
  function closePiece() { pm.hidden = true; pSpin.play(false); if (!inv.hidden) invSpin.play(true); }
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
