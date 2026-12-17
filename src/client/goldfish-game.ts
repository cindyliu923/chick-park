// 撈金魚: the night-market goldfish scooping game, played on your own screen.
// You get one paper scoop (a poi). Press to dip it in the water, slide it under a goldfish,
// and lift it (let go) to scoop. The paper goes soft in the water: it tears faster the longer
// it's under and the faster you swish it, and a big fish takes a lot out of it. When it tears,
// the game is over; anything in your bowl goes home with you.

interface Fish { x: number; y: number; vx: number; vy: number; size: number; col: string; tail: number; big: boolean; caught: boolean }

const COLS = [['#ff6a2a', false], ['#ff4d3d', false], ['#ff8a3c', false], ['#ffffff', false], ['#ff6a2a', false], ['#2b2b30', true], ['#ffb347', false], ['#ff4d3d', false], ['#f4f4f2', false], ['#ff6a2a', true]] as const;

export function playGoldfish(onDone: (caught: number) => void) {
  const wrap = document.createElement('div'); wrap.className = 'goldfish-game';
  wrap.innerHTML = `
    <div class="gf-card">
      <div class="gf-head"><b>撈金魚 🐟</b><span class="gf-tip">按住把紙網放進水裡，移到金魚下面，放開就撈起來！</span></div>
      <canvas width="640" height="420"></canvas>
      <div class="gf-foot"><span class="gf-paper">紙網 <i><em></em></i></span><span class="gf-bowl">碗裡：<b>0</b> 隻</span><button class="gf-quit">不玩了</button></div>
    </div>`;
  document.body.append(wrap);
  const cv = wrap.querySelector('canvas')!, x = cv.getContext('2d')!;
  const bar = wrap.querySelector('.gf-paper em') as HTMLElement, bowlN = wrap.querySelector('.gf-bowl b')!, tip = wrap.querySelector('.gf-tip')!;
  const W = cv.width, H = cv.height, R = 46; // poi radius
  const fish: Fish[] = COLS.map(([col, big], i) => ({
    x: 80 + Math.random() * (W - 160), y: 70 + Math.random() * (H - 140), vx: Math.cos(i * 2.3) * 40, vy: Math.sin(i * 1.7) * 30,
    size: big ? 26 : 15 + Math.random() * 6, col, tail: Math.random() * 6, big, caught: false,
  }));
  let paper = 100, dipped = false, torn = false, caught = 0, done = false, last = performance.now();
  const poi = { x: W / 2, y: H / 2, px: W / 2, py: H / 2 };
  const ripples: { x: number; y: number; r: number }[] = [];
  // a catch pops: a splash of drops, a white flash on the paper, and +1 (a big one, more)
  const pops: { x: number; y: number; life: number; text: string; big: boolean }[] = [], drops: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

  const toCanvas = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  cv.addEventListener('pointerdown', (e) => { if (torn || done) return; cv.setPointerCapture(e.pointerId); const p = toCanvas(e); poi.x = p.x; poi.y = p.y; dipped = true; ripples.push({ x: p.x, y: p.y, r: 10 }); });
  cv.addEventListener('pointermove', (e) => { const p = toCanvas(e); poi.x = p.x; poi.y = p.y; });
  const lift = () => {
    if (!dipped || torn) return;
    dipped = false; ripples.push({ x: poi.x, y: poi.y, r: 10 });
    // a fish whose middle is over the paper comes up with it
    const f = fish.find((g) => !g.caught && Math.hypot(g.x - poi.x, g.y - poi.y) < R * 0.62);
    if (!f) return;
    const cost = f.big ? 38 : 16;
    if (paper - cost <= 0) { paper = 0; tear('撈起來的時候紙網破了！金魚溜走了～'); return; }
    paper -= cost; f.caught = true; caught++; bowlN.textContent = String(caught);
    pops.push({ x: poi.x, y: poi.y, life: 0.9, text: f.big ? '大黑金魚！+1' : '+1', big: f.big });
    for (let k = 0; k < 12; k++) drops.push({ x: poi.x, y: poi.y, vx: Math.cos(k * 0.52) * (60 + Math.random() * 90), vy: Math.sin(k * 0.52) * (60 + Math.random() * 60) - 90, life: 0.6 });
    navigator.vibrate?.(f.big ? [30, 40, 30] : 25);
    tip.textContent = f.big ? '哇！撈到一隻大黑金魚 🎉' : '撈到了！再試試看下一隻';
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  const tear = (msg: string) => { torn = true; dipped = false; tip.textContent = msg; setTimeout(finish, 1600); };
  const finish = () => { if (done) return; done = true; wrap.remove(); onDone(caught); };
  wrap.querySelector('.gf-quit')!.addEventListener('click', finish);

  const drawFish = (f: Fish) => {
    const a = Math.atan2(f.vy, f.vx);
    x.save(); x.translate(f.x, f.y); x.rotate(a);
    const s = f.size;
    // tail fins, fluttering
    x.fillStyle = f.col; x.globalAlpha = 0.85;
    const wag = Math.sin(f.tail) * 0.5;
    x.beginPath(); x.moveTo(-s * 0.7, 0); x.quadraticCurveTo(-s * 1.4, -s * 0.9 + wag * s, -s * 1.8, -s * 0.5 + wag * s); x.quadraticCurveTo(-s * 1.3, wag * s * 0.4, -s * 1.8, s * 0.5 + wag * s); x.quadraticCurveTo(-s * 1.4, s * 0.9 + wag * s, -s * 0.7, 0); x.fill();
    x.globalAlpha = 1;
    // the body: a fat teardrop with a pale belly line and an eye (big googly eyes on the black one)
    x.beginPath(); x.ellipse(0, 0, s, s * 0.6, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(s * 0.1, s * 0.18, s * 0.6, s * 0.2, 0, 0, Math.PI * 2); x.fill();
    for (const sy of [-1, 1]) { x.fillStyle = f.big ? '#f4f4f2' : '#1d1e22'; x.beginPath(); x.arc(s * 0.55, sy * s * 0.3, f.big ? s * 0.18 : s * 0.1, 0, Math.PI * 2); x.fill(); if (f.big) { x.fillStyle = '#1d1e22'; x.beginPath(); x.arc(s * 0.6, sy * s * 0.3, s * 0.08, 0, Math.PI * 2); x.fill(); } }
    x.restore();
  };

  const frame = (now: number) => {
    if (done) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // the paper softens under water, faster when you swish it
    const speed = Math.hypot(poi.x - poi.px, poi.y - poi.py) / Math.max(dt, 1e-3);
    poi.px = poi.x; poi.py = poi.y;
    if (dipped && !torn) { paper -= dt * (5 + Math.min(60, speed * 0.06)); if (paper <= 0) { paper = 0; tear('紙網破掉了！'); } }
    bar.style.width = `${Math.max(0, paper)}%`; bar.style.background = paper > 50 ? '#5bd18b' : paper > 25 ? '#ffd447' : '#ff5a4f';
    // fish wander, turn at the edges and dart away from a fast-moving paper
    for (const f of fish) {
      if (f.caught) continue;
      const dx = f.x - poi.x, dy = f.y - poi.y, d = Math.hypot(dx, dy);
      if (dipped && d < R * 2 && speed > 120) { f.vx += (dx / d) * 300 * dt; f.vy += (dy / d) * 300 * dt; }
      f.vx += (Math.random() - 0.5) * 80 * dt; f.vy += (Math.random() - 0.5) * 80 * dt;
      const sp = Math.hypot(f.vx, f.vy), max = f.big ? 45 : 70;
      if (sp > max) { f.vx *= max / sp; f.vy *= max / sp; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.tail += dt * (4 + sp / 12);
      if (f.x < 40 || f.x > W - 40) f.vx = -f.vx, f.x = Math.min(W - 40, Math.max(40, f.x));
      if (f.y < 40 || f.y > H - 40) f.vy = -f.vy, f.y = Math.min(H - 40, Math.max(40, f.y));
    }
    // the pool: a blue plastic tub with a white rim, rippling water
    x.fillStyle = '#2f7fd6'; x.fillRect(0, 0, W, H);
    const gr = x.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.7); gr.addColorStop(0, '#7ec8ff'); gr.addColorStop(1, '#3b8fe0');
    x.fillStyle = gr; x.fillRect(14, 14, W - 28, H - 28);
    x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 2;
    for (let k = 0; k < 7; k++) { const yy = 40 + k * 55 + Math.sin(now / 900 + k) * 6; x.beginPath(); x.moveTo(20, yy); for (let xx = 20; xx < W - 20; xx += 20) x.lineTo(xx, yy + Math.sin(xx / 40 + now / 600 + k) * 4); x.stroke(); }
    x.strokeStyle = '#ffffff'; x.lineWidth = 14; x.strokeRect(7, 7, W - 14, H - 14);
    // fish under the paper are drawn first when it's dipped (seen through the wet paper)
    for (const f of fish) if (!f.caught) drawFish(f);
    for (const rp of ripples) { rp.r += dt * 90; x.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.6 - rp.r / 120)})`; x.lineWidth = 2; x.beginPath(); x.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); x.stroke(); }
    while (ripples.length && ripples[0].r > 80) ripples.shift();
    // the poi: a plastic ring and handle with paper stretched across (torn: a ragged hole)
    x.save(); x.translate(poi.x, poi.y);
    x.fillStyle = '#ff8fb1'; x.fillRect(R - 6, -7, 70, 14);
    x.fillStyle = torn ? 'rgba(255,255,255,0.15)' : dipped ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.85)';
    x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    if (torn) { x.fillStyle = 'rgba(47,127,214,0.6)'; x.beginPath(); for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, rr = R * (0.55 + (k % 2) * 0.25); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); }
    x.strokeStyle = '#ff5a8a'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.stroke();
    x.restore();
    for (const d of [...drops]) { d.life -= dt; if (d.life <= 0) { drops.splice(drops.indexOf(d), 1); continue; } d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 320 * dt; x.fillStyle = `rgba(220,245,255,${d.life / 0.6})`; x.beginPath(); x.arc(d.x, d.y, 3.5, 0, Math.PI * 2); x.fill(); }
    for (const p of [...pops]) {
      p.life -= dt; if (p.life <= 0) { pops.splice(pops.indexOf(p), 1); continue; }
      const u = 1 - p.life / 0.9;
      if (u < 0.3) { x.fillStyle = `rgba(255,255,255,${0.8 * (1 - u / 0.3)})`; x.beginPath(); x.arc(p.x, p.y, R * (1 + u * 2), 0, Math.PI * 2); x.fill(); }
      const sz = (p.big ? 38 : 30) * (u < 0.15 ? 0.6 + u * 4 : 1.2 - u * 0.2);
      x.globalAlpha = Math.min(1, p.life * 2.5); x.font = `900 ${sz}px sans-serif`; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#ffffff';
      x.strokeText(p.text, p.x, p.y - 40 - u * 40); x.fillStyle = p.big ? '#e8473f' : '#ff8a3c'; x.fillText(p.text, p.x, p.y - 40 - u * 40); x.globalAlpha = 1;
    }
    // the bowl in the corner, with what you've caught
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.ellipse(W - 70, H - 55, 50, 32, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#9fd8f5'; x.beginPath(); x.ellipse(W - 70, H - 52, 42, 24, 0, 0, Math.PI * 2); x.fill();
    fish.filter((f) => f.caught).forEach((f, i) => { x.fillStyle = f.col; x.beginPath(); x.ellipse(W - 92 + (i % 4) * 14, H - 58 + Math.floor(i / 4) * 10, 7, 4, Math.sin(now / 300 + i), 0, Math.PI * 2); x.fill(); });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
