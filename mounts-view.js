// Mounts tab: the rideable dragons. Facts come from the mod docs and design notes; nothing here is guessed.
(function () {
  const MOUNTS = [
    {
      name: "Kamish", kind: "Shadow dragon",
      lore: "A shadow dragon four times the size of the Ender Dragon, with glowing violet cracks and torn shadow wings.",
      unlock: "Defeat the Ender Dragon. Whoever breaks its egg becomes Kamish's ruler, forever. There is only ever one ruler: he can't be traded, and killing him doesn't take him.",
      abilities: [
        "<b>Shadow Breath</b> on <kbd>F</kbd> while riding: a 1.5 s charge, then a 2 s stream. About 10 damage in a 24-block cone, plus wither and an undead curse. No block damage.",
        "<b>Walkable back:</b> while he is parked or slow, players can stand on his back and are carried along.",
        "Ride: right-click him (owner only). <kbd>W A S D</kbd> walk, sprint runs, <kbd>Space</kbd> takes off and climbs, in the air he flies where you look.",
        "<b>Arise:</b> sneak + right-click with an empty hand dismisses him; type <code>arise</code> in chat to call him back.",
        "Mortal, 200 HP. His owner, riders and trusted players can't hurt him. After he dies, Arise waits 60 s.",
      ],
      facts: [["Length", "~70 blocks"], ["Wingspan", "~65 blocks"], ["Height", "~34 blocks"], ["Walk / run", "7 / 10 m/s"], ["Cruise / sprint", "20 / 25 m/s"]],
      shots: [
        ["kamish_1", "Kamish, three-quarter view"], ["kamish_3", "Next to the vanilla Ender Dragon"],
        ["kamish_2", "Head and horns"], ["kamish_4", "At night"],
      ],
    },
    {
      name: "Kaisel", kind: "Wyvern",
      lore: "A true wyvern whose wings are his arms. On the ground he walks on bent wrists, the folded wing fingers rising as spires; a long S-neck, thin body and tail, navy-black hide with cyan glow, wrapped in ink-smoke and frost.",
      unlock: "Kill Bellion, the Grand Marshal, boss of the S Class Dungeon. Anyone who kills him unlocks Kaisel.",
      abilities: [
        "<b>Frost Breath</b> on <kbd>F</kbd>: an 18-block cone, 8 damage plus Slowness III and freezing.",
        "Ride: the owner right-clicks to mount; a trusted friend gets the second seat. <kbd>W A S D</kbd> along your view, sprint runs.",
        "<kbd>Space</kbd> on the ground crouches and leaps into the air; <kbd>Space</kbd> in the air climbs; look up or down to steer.",
        "Land by flying low with no keys: he flares and touches down on his hind feet.",
        "Shift + empty hand dismisses him. 150 HP.",
      ],
      facts: [["Walk", "5 m/s"], ["Run", "12 m/s"], ["Cruise", "21 m/s"], ["Sprint-fly", "27 m/s"]],
      shots: [
        ["kaisel_1", "Kaisel standing on his wrists, wing spires up"], ["kaisel_2", "In flight, trailing ink-smoke"],
        ["kaisel_3", "Riding: gliding"], ["kaisel_4", "Flaring to land"],
      ],
    },
    {
      name: "Murakan", kind: "Dragon lord", wip: true,
      lore: "An upright black dragon lord with a mane of blue spirit fire, steel-blue armour plates and huge ragged bat wings.",
      unlock: "Not decided yet.",
      abilities: ["Still being built: abilities and controls aren't decided yet."],
      facts: [["Height", "~4.5 blocks standing (design target)"]],
      shots: [
        ["murakan_1", "Model preview (not in-game yet)"], ["murakan_2", "Model preview, low angle"],
        ["murakan_3", "Head with the blue flame mane"],
      ],
    },
  ];

  const pane = document.getElementById("mounts");
  pane.innerHTML = MOUNTS.map((m, mi) => `
    <article class="mount${m.wip ? " wip" : ""}">
      <div class="m-gallery">
        <button class="m-main" data-m="${mi}" aria-label="View larger"><img src="img/mounts/${m.shots[0][0]}.webp" alt="${m.shots[0][1]}" loading="lazy"></button>
        <p class="m-cap">${m.shots[0][1]}</p>
        <div class="m-thumbs">${m.shots.map(([f, cap], i) => `
          <button class="${i ? "" : "on"}" data-f="${f}" data-cap="${cap}" aria-label="${cap}"><img src="img/mounts/${f}.webp" alt="" loading="lazy"></button>`).join("")}
        </div>
      </div>
      <div class="m-info">
        <p class="eyebrow">${m.kind} · mount${m.wip ? ` <span class="m-badge">In progress</span>` : ""}</p>
        <h2>${m.name}</h2>
        <p class="m-lore">${m.lore}</p>
        <h3>How to unlock</h3>
        <p>${m.unlock}</p>
        <h3>Abilities &amp; controls</h3>
        <ul>${m.abilities.map(a => `<li>${a}</li>`).join("")}</ul>
        <dl class="m-facts">${m.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      </div>
    </article>`).join("");

  // thumbnails swap the main picture; the main picture opens a lightbox
  const box = document.createElement("div");
  box.className = "p-lightbox"; box.hidden = true;
  box.innerHTML = `<img alt=""><p></p>`;
  document.body.appendChild(box);
  pane.addEventListener("click", e => {
    const t = e.target.closest(".m-thumbs button");
    if (t) {
      const g = t.closest(".m-gallery");
      const img = g.querySelector(".m-main img");
      img.src = `img/mounts/${t.dataset.f}.webp`; img.alt = t.dataset.cap;
      g.querySelector(".m-cap").textContent = t.dataset.cap;
      g.querySelectorAll(".m-thumbs button").forEach(b => b.classList.toggle("on", b === t));
      return;
    }
    const main = e.target.closest(".m-main");
    if (main) {
      const img = main.querySelector("img");
      box.querySelector("img").src = img.src;
      box.querySelector("p").textContent = `${MOUNTS[main.dataset.m].name} · ${img.alt}`;
      box.hidden = false;
    }
  });
  box.addEventListener("click", () => { box.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") box.hidden = true; });
})();
