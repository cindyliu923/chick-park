// 射氣球: the night-market balloon darts game, played on your own screen.
// Ten darts at a board of balloons pinned in rows; the top row slides back and forth, and your
// aim sways a little like a real hand. Tap to throw. When the darts are gone, the number you
// popped picks your prize from the shelf: a balloon, a pinwheel, a chick plush, or the big bear.

export const BALLOON_PRIZES = [
  { min: 10, item: 'plushbear', label: '大熊娃娃', note: '全部射中！最大的獎品給你 🧸' },
  { min: 7, item: 'plushchick', label: '小雞娃娃', note: '好厲害！' },
  { min: 4, item: 'pinwheel', label: '彩色風車', note: '不錯喔～' },
  { min: 1, item: 'balloon', label: '氣球', note: '有射中就有獎！' },
] as const;
export const balloonPrize = (n: number) => BALLOON_PRIZES.find((p) => n >= p.min) ?? null;

interface Balloon { x: number; y: number; r: number; col: string; popped: number; row: number; ph: number }

const DARTS = 10;
const COLS = ['#ff5a6e', '#ffd447', '#5bb8f0', '#7ed36a', '#c79bff', '#ff9e3a'];

export function playBalloons(onDone: (popped: number) => void) {
  const wrap = document.createElement('div'); wrap.className = 'goldfish-game balloon-game';
  wrap.innerHTML = `
    <div class="gf-card">
      <div class="gf-head"><b>射氣球 🎯</b><span class="gf-tip">瞄準氣球點一下就丟飛鏢！最上面那排會動喔</span></div>
      <canvas width="640" height="420"></canvas>
      <div class="gf-foot"><span class="bg-darts"></span><span class="gf-bowl">射破：<b>0</b> 顆</span><button class="gf-quit">不玩了</button></div>
    </div>`;
  document.body.append(wrap);
  const cv = wrap.querySelector('canvas')!, x = cv.getContext('2d')!;
  const dartsEl = wrap.querySelector('.bg-darts')!, poppedEl = wrap.querySelector('.gf-bowl b')!, tip = wrap.querySelector('.gf-tip')!;
  const W = cv.width, H = cv.height;
  // the board: four rows of six, pinned on a pegboard inside a painted frame
  const balloons: Balloon[] = [];
  for (let row = 0; row < 4; row++) for (let k = 0; k < 6; k++) {
    balloons.push({ x: 110 + k * 84 + (row % 2) * 20, y: 92 + row * 78, r: 24, col: COLS[(k + row * 2) % COLS.length], popped: 0, row, ph: Math.random() * 6 });
  }
  let left = DARTS, popped = 0, done = false, t = 0, last = performance.now();
  // the feel of a pop: the board jolts, a white flash and a star where it burst, a run of hits counts up
  let shake = 0, streak = 0; const flashes: { x: number; y: number; r: number; life: number }[] = [];
  if (localStorage.getItem('chick.debug')) Object.assign(window, { __balloon: { balloons, get stuck() { return stuck; }, get t() { return t; } } });
  const aim = { x: W / 2, y: H / 2 };
  const flying: { x: number; y: number; t: number; hit: Balloon | null }[] = [];
  const stuck: { x: number; y: number; a: number }[] = [];
  const bits: { x: number; y: number; vx: number; vy: number; col: string; life: number }[] = [];
  const words: { x: number; y: number; life: number; text: string }[] = [];

  const rowShift = (row: number) => (row === 0 ? Math.sin(t * 1.3) * 60 : 0);
  const sway = () => ({ x: Math.sin(t * 2.1) * 9 + Math.sin(t * 5.3) * 3, y: Math.cos(t * 1.7) * 7 + Math.sin(t * 4.1) * 3 });
  const where = (b: Balloon) => ({ x: b.x + rowShift(b.row), y: b.y + Math.sin(t * 2 + b.ph) * 3 });
  const showDarts = () => { dartsEl.textContent = `飛鏢 剩 ${left} 支`; }; // plain text: the card mustn't change size as you throw
  showDarts();

  const toCanvas = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  cv.addEventListener('pointermove', (e) => { const p = toCanvas(e); aim.x = p.x; aim.y = p.y; });
  cv.addEventListener('pointerdown', (e) => {
    if (done || left <= 0) return;
    const p = toCanvas(e); aim.x = p.x; aim.y = p.y;
    const s = sway(), tx = aim.x + s.x, ty = aim.y + s.y;
    left--; showDarts();
    // where it lands decides it: the balloon under that point as the dart arrives
    flying.push({ x: tx, y: ty, t: 0, hit: null });
  });

  const finish = (quit = false) => {
    if (done) return; done = true;
    const prize = quit ? null : balloonPrize(popped);
    const card = wrap.querySelector('.gf-card')!;
    const res = document.createElement('div'); res.className = 'bg-result';
    res.innerHTML = prize
      ? `<b>射破 ${popped} 顆！</b><span>${prize.note}</span><span>獎品：<em>${prize.label}</em></span><button class="bg-take">領獎品 🎁</button>`
      : `<b>${quit ? '不玩了' : '一顆都沒射中…'}</b><span>${quit ? '下次再來玩～' : '老闆說：再來一次吧！'}</span><button class="bg-take">好</button>`;
    card.append(res);
    res.querySelector('button')!.addEventListener('click', () => { wrap.remove(); onDone(quit ? 0 : popped); });
  };
  wrap.querySelector('.gf-quit')!.addEventListener('click', () => finish(true));

  const frame = () => {
    if (!wrap.isConnected) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    // darts in flight: a short throw, then they land
    for (const d of [...flying]) {
      d.t += dt;
      if (d.t >= 0.18) {
        flying.splice(flying.indexOf(d), 1);
        const b = balloons.find((q) => !q.popped && Math.hypot(where(q).x - d.x, where(q).y - d.y) < q.r);
        if (b) {
          b.popped = 1; popped++; poppedEl.textContent = String(popped);
          const c = where(b);
          for (let k = 0; k < 10; k++) bits.push({ x: c.x, y: c.y, vx: Math.cos(k * 0.63) * (80 + Math.random() * 80), vy: Math.sin(k * 0.63) * (80 + Math.random() * 80) - 40, col: b.col, life: 0.6 });
          streak++; shake = 0.14; flashes.push({ x: c.x, y: c.y, r: b.r, life: 0.22 });
          words.push({ x: c.x, y: c.y - 10, life: 0.8, text: streak > 1 ? `連中 ×${streak}！` : '啪！+1' });
          navigator.vibrate?.(25);
        } else {
          words.push({ x: d.x, y: d.y - 14, life: 0.5, text: '咚' }); streak = 0;
        }
        stuck.push({ x: d.x, y: d.y, a: -0.5 + Math.random() * 0.3 });
        if (left === 0 && flying.length === 0) { tip.textContent = popped ? '飛鏢射完了！看看你能換什麼獎品～' : '飛鏢射完了…'; setTimeout(() => finish(), 700); }
      }
    }
    // the pegboard and its painted frame (jolted for an instant when one pops)
    x.save(); if (shake > 0) { shake -= dt; const k = Math.max(0, shake) * 40; x.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
    x.fillStyle = '#7a4a2a'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f2d9a6'; x.fillRect(24, 24, W - 48, H - 48);
    x.fillStyle = 'rgba(122,74,42,0.25)'; for (let gx = 40; gx < W - 30; gx += 22) for (let gy = 40; gy < H - 30; gy += 22) { x.beginPath(); x.arc(gx, gy, 2, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = '#e8473f'; x.lineWidth = 6; x.strokeRect(30, 30, W - 60, H - 60);
    // the balloons, each tied to a pin, a shine on top; popped ones leave a scrap of rubber
    for (const b of balloons) {
      const c = where(b);
      x.strokeStyle = '#8a8f98'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(c.x, c.y + b.r * 1.1); x.lineTo(c.x, c.y + b.r * 1.6); x.stroke();
      x.fillStyle = '#c9ced6'; x.beginPath(); x.arc(c.x, c.y + b.r * 1.6, 3, 0, Math.PI * 2); x.fill();
      if (b.popped) { x.fillStyle = b.col; x.beginPath(); x.moveTo(c.x - 6, c.y + b.r * 1.05); x.lineTo(c.x + 6, c.y + b.r * 1.05); x.lineTo(c.x + 2, c.y + b.r * 0.7); x.lineTo(c.x - 3, c.y + b.r * 0.8); x.fill(); continue; }
      x.fillStyle = b.col; x.beginPath(); x.ellipse(c.x, c.y, b.r, b.r * 1.15, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.stroke();
      x.beginPath(); x.moveTo(c.x - 4, c.y + b.r * 1.12); x.lineTo(c.x + 4, c.y + b.r * 1.12); x.lineTo(c.x, c.y + b.r * 1.05); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.ellipse(c.x - b.r * 0.35, c.y - b.r * 0.45, b.r * 0.18, b.r * 0.28, -0.5, 0, Math.PI * 2); x.fill();
    }
    // darts stuck in the board
    // a dart: steel point at (0,0) in the board, the shaft back from it, red flights at the end
    const dart = (s: number) => { x.fillStyle = '#c9ced6'; x.fillRect(0, -1, 8 * s, 2); x.fillStyle = '#4a3426'; x.fillRect(8 * s, -1.6, 18 * s, 3.2); x.fillStyle = '#e8473f'; x.beginPath(); x.moveTo(20 * s, 0); x.lineTo(32 * s, -7 * s); x.lineTo(32 * s, 7 * s); x.fill(); };
    for (const d of stuck) { x.save(); x.translate(d.x, d.y); x.rotate(d.a); dart(1); x.restore(); }
    // darts in flight: shrinking toward the board
    for (const d of flying) { const k = 1 - d.t / 0.18; x.save(); x.translate(d.x + k * 60, d.y + k * 80); x.rotate(-0.4); dart(1 + k * 2.5); x.restore(); }
    for (const p of [...bits]) { p.life -= dt; if (p.life <= 0) { bits.splice(bits.indexOf(p), 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; x.fillStyle = p.col; x.globalAlpha = p.life / 0.6; x.fillRect(p.x - 3, p.y - 3, 6, 6); x.globalAlpha = 1; }
    for (const w of [...words]) { w.life -= dt; if (w.life <= 0) { words.splice(words.indexOf(w), 1); continue; } x.globalAlpha = Math.min(1, w.life * 2); x.fillStyle = '#4a3426'; x.font = '900 26px sans-serif'; x.textAlign = 'center'; x.fillText(w.text, w.x, w.y - (0.7 - w.life) * 30); x.globalAlpha = 1; }
    for (const f of [...flashes]) {
      f.life -= dt; if (f.life <= 0) { flashes.splice(flashes.indexOf(f), 1); continue; }
      const u = 1 - f.life / 0.22; x.globalAlpha = 1 - u;
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(f.x, f.y, f.r * (0.8 + u * 1.2), 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#ffd447'; x.lineWidth = 4; x.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + u; x.moveTo(f.x + Math.cos(a) * f.r * (0.6 + u), f.y + Math.sin(a) * f.r * (0.6 + u)); x.lineTo(f.x + Math.cos(a) * f.r * (1.3 + u * 1.8), f.y + Math.sin(a) * f.r * (1.3 + u * 1.8)); } x.stroke();
      x.globalAlpha = 1;
    }
    x.restore();
    // the sight, wobbling with your hand
    if (!done && left > 0) {
      const s = sway(), ax = aim.x + s.x, ay = aim.y + s.y;
      x.strokeStyle = 'rgba(232,71,63,0.9)'; x.lineWidth = 3; x.beginPath(); x.arc(ax, ay, 16, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(ax - 24, ay); x.lineTo(ax - 8, ay); x.moveTo(ax + 8, ay); x.lineTo(ax + 24, ay); x.moveTo(ax, ay - 24); x.lineTo(ax, ay - 8); x.moveTo(ax, ay + 8); x.lineTo(ax, ay + 24); x.stroke();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
