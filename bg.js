/* Live background: drifting light-purple glow particles over black/dark violet. Pure canvas, no assets. */
(function () {
  "use strict";
  const c = document.createElement("canvas");
  c.id = "bg-canvas";
  document.body.prepend(c);
  const g = c.getContext("2d");
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1, parts = [], orbs = [];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function particle(y) {
    return { x: rand(0, W), y: y == null ? rand(0, H) : y, r: rand(0.6, 2.2), vy: rand(6, 22), vx: rand(-4, 4),
      tw: rand(0, Math.PI * 2), ts: rand(0.6, 2), hue: rand(258, 285), sq: Math.random() < 0.35 };
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(140, W * H / 14000));
    parts = Array.from({ length: n }, () => particle());
    orbs = Array.from({ length: 4 }, (_, i) => ({ x: rand(0, W), y: rand(0, H), r: rand(180, 360),
      a: rand(0, Math.PI * 2), s: rand(0.02, 0.05) * (i % 2 ? 1 : -1), hue: rand(262, 280) }));
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H);
    // slow drifting nebula orbs
    for (const o of orbs) {
      o.a += o.s * dt;
      const x = o.x + Math.cos(o.a) * 60, y = o.y + Math.sin(o.a * 1.3) * 40;
      const grd = g.createRadialGradient(x, y, 0, x, y, o.r);
      grd.addColorStop(0, `hsla(${o.hue},80%,45%,0.10)`);
      grd.addColorStop(1, "hsla(270,80%,30%,0)");
      g.fillStyle = grd; g.fillRect(x - o.r, y - o.r, o.r * 2, o.r * 2);
    }
    // rising glow particles
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.y -= p.vy * dt; p.x += p.vx * dt; p.tw += p.ts * dt;
      if (p.y < -10) parts[i] = particle(H + 10);
      const a = 0.35 + 0.35 * Math.sin(p.tw);
      g.shadowBlur = 12; g.shadowColor = `hsla(${p.hue},100%,75%,${a})`;
      g.fillStyle = `hsla(${p.hue},100%,${p.sq ? 70 : 82}%,${a})`;
      if (p.sq) g.fillRect(p.x, p.y, p.r * 1.6, p.r * 1.6);   // little "pixel" particles, Minecraft-style
      else { g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
    }
    g.shadowBlur = 0; g.globalCompositeOperation = "source-over";
    if (!still && !document.hidden) requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !still) { last = performance.now(); requestAnimationFrame(frame); }
  });
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
})();
