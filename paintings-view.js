// Paintings tab: shows every custom painting drawn to scale (blocks wide x tall).
(function () {
  const BLOCK = 52; // px per block on screen
  const list = window.PAINTINGS || [];
  const pane = document.getElementById("paintings");
  const nice = s => s.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  // group by size, largest first
  const groups = {};
  for (const p of list) (groups[p.w + "x" + p.h] ||= []).push(p);
  const sizes = Object.keys(groups).sort((a, b) => {
    const [aw, ah] = a.split("x").map(Number), [bw, bh] = b.split("x").map(Number);
    return bw * bh - aw * ah || bw - aw;
  });

  pane.innerHTML = sizes.map(size => {
    const [w, h] = size.split("x").map(Number);
    return `<section class="p-size">
      <h2>${w} × ${h} <span class="dim">blocks · ${groups[size].length} painting${groups[size].length > 1 ? "s" : ""}</span></h2>
      <div class="p-row">${groups[size].map(p => `
        <figure class="p-card" data-src="paintings/${p.variant}.jpg" data-title="${p.label} — ${nice(p.variant)} (${w}×${h})">
          <img src="paintings/${p.variant}.jpg" alt="${p.label}" loading="lazy" style="width:${w * BLOCK}px;height:${h * BLOCK}px">
          <figcaption><b>${p.label}</b><span>replaces ${nice(p.variant)}</span></figcaption>
        </figure>`).join("")}
      </div></section>`;
  }).join("");

  // simple lightbox
  const box = document.createElement("div");
  box.className = "p-lightbox"; box.hidden = true;
  box.innerHTML = `<img alt=""><p></p>`;
  document.body.appendChild(box);
  pane.addEventListener("click", e => {
    const card = e.target.closest(".p-card"); if (!card) return;
    box.querySelector("img").src = card.dataset.src;
    box.querySelector("p").textContent = card.dataset.title;
    box.hidden = false;
  });
  box.addEventListener("click", () => { box.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") box.hidden = true; });

  // tabs: weapons / armor / mounts / paintings
  const show = tab => {
    const w = tab === "weapons";
    document.getElementById("grid").hidden = !w;
    document.getElementById("weapon-controls").hidden = !w;
    document.getElementById("hint-weapons").hidden = !w;
    document.getElementById("hint-armor").hidden = tab !== "armor";
    document.getElementById("hint-mounts").hidden = tab !== "mounts";
    document.getElementById("hint-paintings").hidden = tab !== "paintings";
    document.getElementById("armor-pane").hidden = tab !== "armor";
    document.getElementById("mounts-pane").hidden = tab !== "mounts";
    pane.hidden = tab !== "paintings";
    for (const id of ["showcase", "stats", "armory"]) document.getElementById(id).hidden = !w;
    document.querySelector(".cta").hidden = !w;
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    history.replaceState(null, "", "#" + tab);
  };
  document.getElementById("tabs").addEventListener("click", e => {
    const b = e.target.closest("button"); if (b) show(b.dataset.tab);
  });
  if (["#paintings", "#armor", "#mounts"].includes(location.hash)) show(location.hash.slice(1));
})();
