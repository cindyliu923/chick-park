// Original chick shorts for the outdoor cinema, drawn live on a 2D canvas.
// No video files: every frame is painted from the shared clock, so everyone in
// the audience watches the same moment of the same film.

type Ctx = CanvasRenderingContext2D;
export const FW = 640, FH = 360;

const INK = '#4a3426';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
/** 0→1 over [a, b] */
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

function heart(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath();
  c.moveTo(0, 0.35);
  c.bezierCurveTo(-1.1, -0.35, -0.45, -1.05, 0, -0.45);
  c.bezierCurveTo(0.45, -1.05, 1.1, -0.35, 0, 0.35);
  c.fillStyle = fill; c.fill();
  c.restore();
}

function star(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fillStyle = fill; c.fill();
}

interface ChickPose {
  dir?: 1 | -1; squash?: number; eyes?: 'heart' | 'closed' | 'happy' | 'sad'; wing?: number;
  walk?: number; body?: string; comb?: boolean; ears?: 'panda' | 'bear' | 'cat';
}
/** Our chick, as in the avatar: round, red comb, heart eyes, blush, "3" wings and stick legs. */
function chick(c: Ctx, x: number, y: number, r: number, p: ChickPose = {}) {
  const dir = p.dir ?? 1, sq = p.squash ?? 1, body = p.body ?? '#ffe066';
  c.save(); c.translate(x, y); c.lineWidth = Math.max(2, r * 0.07); c.strokeStyle = INK; c.lineCap = 'round'; c.lineJoin = 'round';
  // legs
  const sw = Math.sin((p.walk ?? 0) * 10) * r * 0.18;
  for (const s of [-1, 1]) {
    const lx = s * r * 0.3, ly = r * 0.85 * sq;
    c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + (p.walk ? sw * s : 0), r * 1.3); c.lineTo(lx + (p.walk ? sw * s : 0) + dir * r * 0.15, r * 1.3); c.stroke();
  }
  c.translate(0, r * (1 - sq) * 0.6);
  // ears for the friends
  if (p.ears) {
    const ec = p.ears === 'panda' ? '#2f2f36' : p.ears === 'bear' ? '#b07a4e' : body;
    for (const s of [-1, 1]) {
      c.beginPath();
      if (p.ears === 'cat') { c.moveTo(s * r * 0.75, -r * 0.45); c.lineTo(s * r * 0.55, -r * 1.15); c.lineTo(s * r * 0.15, -r * 0.8); }
      else c.arc(s * r * 0.6, -r * 0.8, r * 0.28, 0, Math.PI * 2);
      c.fillStyle = ec; c.fill(); c.stroke();
    }
  }
  // comb
  if (p.comb !== false && !p.ears) {
    c.fillStyle = '#ff4d4d';
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.ellipse(i * r * 0.2, -r * sq - r * 0.12 + Math.abs(i) * r * 0.06, r * 0.13, r * 0.22, i * 0.4, 0, Math.PI * 2); c.fill(); c.stroke(); }
  }
  // body
  c.beginPath(); c.ellipse(0, 0, r * (2 - sq), r * sq, 0, 0, Math.PI * 2); c.fillStyle = body; c.fill(); c.stroke();
  if (p.ears === 'panda') for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * r * 0.35, -r * 0.08, r * 0.2, r * 0.25, s * 0.5, 0, Math.PI * 2); c.fillStyle = '#2f2f36'; c.fill(); }
  // wings: a "3" on one side and a "w" on the other, like the avatar
  c.fillStyle = INK; c.font = `bold ${r * 0.55}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(r * 0.98, r * 0.15); c.rotate(-(p.wing ?? 0)); c.fillText('3', 0, 0); c.restore();
  c.save(); c.translate(-r * 0.98, r * 0.15); c.rotate(Math.PI / 2 + (p.wing ?? 0)); c.fillText('w', 0, 0); c.restore();
  // face, shifted a little the way it looks
  const fx = dir * r * 0.12;
  const e = p.eyes ?? 'heart';
  for (const s of [-1, 1]) {
    const ex = fx + s * r * 0.36, ey = -r * 0.12;
    if (e === 'heart') heart(c, ex, ey + r * 0.06, r * 0.2, p.ears === 'panda' ? '#ffffff' : INK);
    else { c.beginPath(); if (e === 'sad') c.arc(ex, ey + r * 0.08, r * 0.1, Math.PI * 1.15, Math.PI * 1.85); else c.arc(ex, ey - (e === 'happy' ? 0 : r * 0.05), r * 0.1, e === 'happy' ? Math.PI : 0.15, e === 'happy' ? Math.PI * 2 : Math.PI - 0.15); c.stroke(); }
    c.beginPath(); c.arc(fx + s * r * 0.58, r * 0.12, r * 0.1, 0, Math.PI * 2); c.fillStyle = '#ff8fa3'; c.fill();
  }
  c.beginPath(); c.ellipse(fx, r * 0.12, r * 0.12, r * 0.08, 0, 0, Math.PI * 2); c.fillStyle = p.ears ? INK : '#ff5a3c'; c.fill();
  c.restore();
}

function cloud(c: Ctx, x: number, y: number, s: number, col = '#ffffff') {
  c.fillStyle = col;
  for (const [dx, dy, r] of [[-1, 0.15, 0.6], [0, -0.2, 0.8], [1, 0.1, 0.6], [0.5, 0.3, 0.5], [-0.5, 0.3, 0.5]]) {
    c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); c.fill();
  }
}

function hills(c: Ctx, off: number, cols: [string, string]) {
  c.fillStyle = cols[0];
  c.beginPath(); c.moveTo(0, FH);
  for (let x = 0; x <= FW; x += 16) c.lineTo(x, 250 + Math.sin((x + off * 0.5) / 90) * 22);
  c.lineTo(FW, FH); c.fill();
  c.fillStyle = cols[1];
  c.beginPath(); c.moveTo(0, FH);
  for (let x = 0; x <= FW; x += 16) c.lineTo(x, 285 + Math.sin((x + off) / 60) * 12);
  c.lineTo(FW, FH); c.fill();
}

function sky(c: Ctx, top: string, bottom: string) {
  const g = c.createLinearGradient(0, 0, 0, FH); g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.fillRect(0, 0, FW, FH);
}

function flower(c: Ctx, x: number, y: number, col: string) {
  c.strokeStyle = '#4f9b4f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 14); c.stroke();
  c.fillStyle = col; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.4, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#ffe066'; c.beginPath(); c.arc(x, y, 2.6, 0, Math.PI * 2); c.fill();
}

// ---------------------------------------------------------------------------
// 1. 抓住那朵雲 — a chick tries to catch a heart-shaped cloud
// ---------------------------------------------------------------------------
function cloudFilm(c: Ctx, t: number) {
  sky(c, '#8fd3ff', '#e8f7ff');
  cloud(c, 120 - t * 3, 70, 26); cloud(c, 520 - t * 2, 50, 20);
  hills(c, t * 8, ['#9fdc8a', '#7cc66b']);
  for (let i = 0; i < 9; i++) flower(c, 30 + i * 72, 300 + (i % 3) * 10, ['#ff8fb1', '#fff', '#c39bff'][i % 3]);
  // the heart cloud drifts, dodges, then comes down to rest on the chick
  const settle = span(t, 19, 23);
  const hx = 330 + Math.sin(t * 0.9) * 40 * (1 - settle), hy = 110 + Math.sin(t * 1.7) * 8 * (1 - settle) + settle * 95;
  let cx = -60 + span(t, 0, 5) * 340, cy = 262, sq = 1, eyes: ChickPose['eyes'] = 'heart', wing = 0;
  if (t > 8 && t < 16) {
    const k = (t - 8) % 2, j = Math.sin(clamp(k / 0.9) * Math.PI);
    cy -= j * 70; wing = j * 0.8; sq = k > 0.9 && k < 1.1 ? 0.82 : 1;
  }
  if (t >= 16 && t < 20) { eyes = 'sad'; sq = 0.92; }
  if (t >= 20) { eyes = 'happy'; wing = Math.sin(t * 8) * 0.4; }
  const lift = span(t, 25, 31) * 120;
  cy -= lift;
  // heart cloud
  c.save(); c.globalAlpha = 0.95;
  heart(c, hx, hy - lift + 10, 46, '#ffffff');
  heart(c, hx, hy - lift + 8, 40, '#ffe3ef');
  c.restore();
  chick(c, cx, cy, 34, { eyes, wing, squash: sq, walk: t < 5 ? t : 0 });
  if (t > 21) for (let i = 0; i < 4; i++) heart(c, cx + Math.sin(t * 2 + i * 1.7) * 60, cy - 60 - ((t * 30 + i * 25) % 90), 9, '#ff6f91');
  return [[1, 5, '今天的天空好藍喔～'], [5.5, 8, '咦？那朵雲……是愛心形狀！'], [8.5, 15.5, '嘿！嘿咻！差一點點！'], [16, 19.5, '嗚……抓不到……'], [20, 24.5, '……它自己飛下來了！'], [25, 31.5, '原來，不用追，喜歡的東西也會來找你']] as const;
}

// ---------------------------------------------------------------------------
// 2. 蛋蛋滾滾 — an egg rolls across the land and hatches at sunrise
// ---------------------------------------------------------------------------
function eggFilm(c: Ctx, t: number) {
  const dawn = span(t, 16, 24);
  sky(c, dawn > 0 ? `rgb(${Math.round(120 + dawn * 135)},${Math.round(150 + dawn * 60)},${Math.round(220 - dawn * 40)})` : '#78a6e6', dawn > 0 ? '#ffd8a8' : '#cfe3ff');
  if (dawn > 0) { c.fillStyle = '#ffb347'; c.beginPath(); c.arc(480, 250 - dawn * 90, 40, 0, Math.PI * 2); c.fill(); }
  const travel = Math.min(t, 18) * 60;
  hills(c, travel, ['#a8d98f', '#86c472']);
  for (let i = 0; i < 12; i++) { const x = ((i * 97 - travel * 1.0) % 760 + 760) % 760 - 60; flower(c, x, 305 + (i % 2) * 12, ['#ff8fb1', '#fff', '#ffd166'][i % 3]); }
  // the nest waits at the end
  const nestX = 320 + Math.max(0, 18 - t) * 60;
  c.fillStyle = '#b07a4e'; c.beginPath(); c.ellipse(nestX, 300, 60, 20, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#8a5a3b'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(nestX, 300, 30 + i * 5, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }
  const ex = t < 18 ? 320 : nestX, bounce = t < 18 ? Math.abs(Math.sin(t * 3)) * 18 : 0;
  const ey = 268 - bounce;
  if (t < 26) {
    c.save(); c.translate(ex, ey); c.rotate(t < 18 ? t * 4 : Math.sin(t * 20) * (t > 23 ? 0.15 : 0));
    c.beginPath(); c.ellipse(0, 0, 26, 33, 0, 0, Math.PI * 2); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    c.fillStyle = '#ffd6e0'; for (const [dx, dy] of [[-8, -10], [10, 6], [-4, 14]]) { c.beginPath(); c.arc(dx, dy, 4, 0, Math.PI * 2); c.fill(); }
    if (t > 23) { c.beginPath(); c.moveTo(-22, -4); c.lineTo(-10, 4); c.lineTo(0, -6); c.lineTo(10, 4); c.lineTo(22, -4); c.stroke(); }
    c.restore();
  } else {
    // hatched! shell cap on its head
    const pop = span(t, 26, 27);
    chick(c, ex, ey - pop * 10, 30, { eyes: t < 27.5 ? 'closed' : 'heart', wing: Math.sin(t * 9) * 0.5 * pop, comb: false });
    c.save(); c.translate(ex, ey - 36 - pop * 22); c.rotate(-0.2);
    c.beginPath(); c.ellipse(0, 0, 26, 18, 0, Math.PI, Math.PI * 2); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-26, 0); c.lineTo(-14, 7); c.lineTo(-3, -1); c.lineTo(8, 7); c.lineTo(26, 0); c.stroke();
    c.restore();
    if (t > 28) for (let i = 0; i < 6; i++) star(c, ex + Math.cos(i + t) * 70, ey - 40 + Math.sin(i * 2 + t) * 40, 6, '#fff3a0');
  }
  return [[1, 6, '咕嚕咕嚕……一顆蛋在旅行'], [6.5, 12, '翻過小山，經過花田'], [12.5, 17.5, '它要去哪裡呢？'], [18.5, 23, '……找到了，一個暖暖的窩'], [23.5, 26, '喀、喀……'], [27, 32, '早安，世界！啾！']] as const;
}

// ---------------------------------------------------------------------------
// 3. 許願流星 — a chick wishes on a shooting star and the stars answer
// ---------------------------------------------------------------------------
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: (Math.sin(i * 91.7) * 0.5 + 0.5) * FW, y: (Math.sin(i * 37.3) * 0.5 + 0.5) * 200, r: 1 + (i % 3) }));
function starFilm(c: Ctx, t: number) {
  sky(c, '#141b42', '#3b3f7a');
  const form = span(t, 15, 22);
  STARS.forEach((s, i) => {
    // during the wish, some stars gather into a heart
    let x = s.x, y = s.y;
    if (i < 30 && form > 0) {
      const a = (i / 30) * Math.PI * 2, hx = 16 * Math.sin(a) ** 3, hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      x += (320 + hx * 6 - x) * form; y += (95 + hy * 6 - y) * form;
    }
    c.globalAlpha = 0.6 + Math.sin(t * 3 + i) * 0.4;
    star(c, x, y, s.r * 2, '#fff7c2');
  });
  c.globalAlpha = 1;
  c.fillStyle = '#f6f0c8'; c.beginPath(); c.arc(560, 60, 26, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#141b42'; c.beginPath(); c.arc(572, 52, 24, 0, Math.PI * 2); c.fill();
  // shooting star
  if (t > 6 && t < 9.5) {
    const k = (t - 6) / 3.5, sx = 80 + k * 420, sy = 40 + k * 120;
    const g = c.createLinearGradient(sx - 90, sy - 26, sx, sy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, '#ffffff');
    c.strokeStyle = g; c.lineWidth = 4; c.beginPath(); c.moveTo(sx - 90, sy - 26); c.lineTo(sx, sy); c.stroke();
    star(c, sx, sy, 7, '#ffffff');
  }
  // the hill
  c.fillStyle = '#2b5a3c'; c.beginPath(); c.ellipse(320, 380, 360, 110, 0, 0, Math.PI * 2); c.fill();
  const wish = t > 9.5 && t < 15;
  chick(c, 320, 238, 30, { eyes: wish ? 'closed' : t > 15 ? 'happy' : 'heart', wing: wish ? 1.2 : 0 });
  // friends come to sit with you
  const come = span(t, 24, 28);
  if (come > 0) {
    chick(c, 320 - 150 + (1 - come) * -200, 246, 24, { ears: 'panda', body: '#ffffff', eyes: 'happy', dir: 1 });
    chick(c, 320 + 150 + (1 - come) * 200, 246, 24, { ears: 'bear', body: '#e8b878', eyes: 'happy', dir: -1 });
    chick(c, 320 + 75 + (1 - come) * 260, 252, 20, { ears: 'cat', body: '#c9ccd6', eyes: 'happy', dir: -1 });
  }
  return [[1, 5.5, '睡不著的晚上，就來山丘看星星'], [6, 9.5, '啊！流星！'], [10, 15, '希望……希望我不再是一個人'], [15.5, 22.5, '星星們……聽到了？'], [24, 32, '原來願望，就是你們']] as const;
}

export interface Film { title: string; dur: number; draw: (c: Ctx, t: number) => readonly (readonly [number, number, string])[] }
export const FILMS: Film[] = [
  { title: '抓住那朵雲', dur: 32, draw: cloudFilm },
  { title: '蛋蛋滾滾', dur: 32, draw: eggFilm },
  { title: '許願流星', dur: 32, draw: starFilm },
];
const CARD = 4, END = 3;
const SLOT = (f: Film) => CARD + f.dur + END;
export const PROGRAM_LEN = FILMS.reduce((s, f) => s + SLOT(f), 0);

/** Which film is on, and how far into its slot, at shared time `now` (seconds). */
export function nowShowing(now: number) {
  let k = ((now % PROGRAM_LEN) + PROGRAM_LEN) % PROGRAM_LEN;
  for (let i = 0; i < FILMS.length; i++) {
    const f = FILMS[i];
    if (k < SLOT(f)) return { i, film: f, k, next: FILMS[(i + 1) % FILMS.length], left: SLOT(f) - k };
    k -= SLOT(f);
  }
  return { i: 0, film: FILMS[0], k: 0, next: FILMS[1], left: SLOT(FILMS[0]) };
}

function caption(c: Ctx, text: string) {
  c.font = 'bold 22px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 28;
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(FW / 2 - w / 2, FH - 46, w, 34);
  c.fillStyle = '#ffffff'; c.fillText(text, FW / 2, FH - 29);
}

/** Paint the screen for shared time `now`. */
export function drawProgram(c: Ctx, now: number) {
  const { film, k, i } = nowShowing(now);
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (k < CARD) {
    // title card
    c.fillStyle = '#2a1f3d'; c.fillRect(0, 0, FW, FH);
    for (let j = 0; j < 30; j++) star(c, (j * 113) % FW, (j * 71) % FH, 2 + (j % 3), `rgba(255,240,180,${0.3 + 0.3 * Math.sin(now * 2 + j)})`);
    chick(c, 110, 190, 30, { eyes: 'happy', wing: Math.sin(now * 6) * 0.4 });
    c.fillStyle = '#ffe066'; c.font = 'bold 20px sans-serif'; c.fillText(`小雞影業 出品 · 第 ${i + 1} 部`, FW / 2 + 40, 120);
    c.fillStyle = '#ffffff'; c.font = 'bold 54px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; c.globalAlpha = ease(k / 1.2);
    c.fillText(`《${film.title}》`, FW / 2 + 40, 190); c.globalAlpha = 1;
  } else if (k < CARD + film.dur) {
    const t = k - CARD;
    const subs = film.draw(c, t);
    const sub = subs.find(([a, b]) => t >= a && t < b);
    if (sub) caption(c, sub[2]);
    // fade in and out
    const fade = Math.min(t / 0.8, (film.dur - t) / 0.8, 1);
    if (fade < 1) { c.fillStyle = `rgba(0,0,0,${1 - fade})`; c.fillRect(0, 0, FW, FH); }
  } else {
    c.fillStyle = '#120d1c'; c.fillRect(0, 0, FW, FH);
    c.fillStyle = '#ffffff'; c.font = 'bold 48px "Noto Sans TC", sans-serif'; c.fillText('完', FW / 2, 150);
    c.fillStyle = '#ffe066'; c.font = '18px sans-serif'; c.fillText(`下一部：《${FILMS[(i + 1) % FILMS.length].title}》`, FW / 2, 210);
    heart(c, FW / 2, 255, 14, '#ff6f91');
  }
  // a soft vignette so it feels like a projector
  const v = c.createRadialGradient(FW / 2, FH / 2, FH * 0.35, FW / 2, FH / 2, FW * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  c.fillStyle = v; c.fillRect(0, 0, FW, FH);
  c.restore();
}
