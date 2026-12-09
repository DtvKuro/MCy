/* Live background: drifting light-purple glow particles over black/dark violet.
   Kept cheap: one pre-drawn glow sprite (no canvas shadowBlur), ~30 fps cap, devicePixelRatio 1,
   paused while the tab is hidden or the weapon pop-up is open. The slow nebula is pure CSS (styles.css). */
(function () {
  "use strict";
  const c = document.createElement("canvas");
  c.id = "bg-canvas";
  document.body.prepend(c);
  const g = c.getContext("2d");
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const modal = document.getElementById("modal");
  let W = 0, H = 0, parts = [];

  // pre-drawn glow sprites (round + square "pixel"), tinted light purple
  function sprite(square) {
    const s = document.createElement("canvas"); s.width = s.height = 32;
    const x = s.getContext("2d");
    const grd = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, "rgba(235,215,255,1)");
    grd.addColorStop(0.18, "rgba(200,160,255,.9)");
    grd.addColorStop(0.45, "rgba(150,90,255,.25)");
    grd.addColorStop(1, "rgba(120,60,255,0)");
    x.fillStyle = grd; x.fillRect(0, 0, 32, 32);
    if (square) { x.fillStyle = "rgba(240,225,255,1)"; x.fillRect(14, 14, 4, 4); }
    return s;
  }
  const SPR = [sprite(false), sprite(true)];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function particle(y) {
    return { x: rand(0, W), y: y == null ? rand(0, H) : y, s: rand(8, 22), vy: rand(6, 20), vx: rand(-3, 3),
      tw: rand(0, Math.PI * 2), ts: rand(0.6, 1.8), k: Math.random() < 0.35 ? 1 : 0 };
  }
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    c.width = W; c.height = H;
    const n = Math.round(Math.min(70, W * H / 22000));
    parts = Array.from({ length: n }, () => particle());
  }

  let last = performance.now(), acc = 0, running = false;
  function draw() {
    g.clearRect(0, 0, W, H);
    for (const p of parts) {
      g.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(p.tw));
      g.drawImage(SPR[p.k], p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    g.globalAlpha = 1;
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
    if (acc >= 1 / 30) {                       // ~30 fps is plenty for slow drift
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.y -= p.vy * acc; p.x += p.vx * acc; p.tw += p.ts * acc;
        if (p.y < -20) parts[i] = particle(H + 20);
      }
      acc = 0;
      draw();
    }
    if (shouldRun()) requestAnimationFrame(frame); else running = false;
  }
  function shouldRun() { return !still && !document.hidden && !(modal && !modal.hidden); }
  function kick() {
    if (!running && shouldRun()) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  document.addEventListener("visibilitychange", kick);
  if (modal) new MutationObserver(kick).observe(modal, { attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("resize", () => { resize(); draw(); });
  resize(); draw(); kick();
})();
