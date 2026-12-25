import * as THREE from 'three';
import { mergeRoom } from './bake';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONF, CONF_HALL, CONF_PODIUM, CONF_SCREEN, CONF_SEATS, CONF_STAGE } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import { cutaway, decor } from './town';
import { lazyRoom } from './lazy';
import type { Colliders } from './world';

// 小雞開發者大會: a programming conference. The building on the island, and inside it
// a big hall with a stage, a podium, a shared slide screen (a whiteboard the speaker
// draws on), a live-coding screen, rows of seats, booths and a coffee bar.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0, shadow = false): T {
  if (ol) outline(m, ol);
  m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** a painted texture from public/scenery, repeated */
const texCache = new Map<string, THREE.Texture>();
function paintTex(file: string, rx: number, ry: number) {
  let base = texCache.get(file);
  if (!base) { base = new THREE.TextureLoader().load(`/scenery/${file}.webp`); base.colorSpace = THREE.SRGBColorSpace; texCache.set(file, base); }
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** a round rod from a to b */
function rodTo(p: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); p.add(o); return o;
}

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

// little programs that type themselves out on the live-coding screen
const SNIPPETS = [
  ['// 小雞打招呼', 'function greet(name) {', '  return `啾！你好，${name}`;', '}', '', 'greet("小雞");'],
  ['# 數數看今天來了幾隻小雞', 'chicks = ["小黃", "小粉", "小藍"]', 'for i, c in enumerate(chicks):', '    print(i + 1, c, "到！")'],
  ['// 一起擊掌', 'const friends = await island.players();', 'for (const f of friends) {', '  me.highFive(f);', '}', 'console.log("❤️ x", friends.length);'],
  ['# Ruby：讓每隻小雞都開心', 'chicks = %w[小黃 小粉 小藍]', 'chicks.each_with_index do |c, i|', '  puts "#{i + 1}. #{c} 啾～"', 'end', '3.times { print "💎" }'],
  ['-- 最受歡迎的飲料', 'SELECT drink, COUNT(*) AS cups', 'FROM orders', 'GROUP BY drink', 'ORDER BY cups DESC;'],
];
/** guest speakers who take turns at the podium: each talk runs SESSION seconds on the shared clock */
const SESSION = 72;
const SPEAKERS = [
  { name: '狐狸講者', species: 'fox' as const, color: '#f28b3c', acc: 'glasses' as const, lines: ['大家好！今天來聊聊 Ruby 💎', 'Ruby 的設計目標，是讓寫程式的人開心', '看這行：3.times { puts "啾" }', '在 Ruby 裡什麼都是物件，連數字 5 也是', '區塊（block）讓程式讀起來像一句話', '寫測試，就像幫程式打預防針', '小步提交，常常重構', '想多聊的話，來 Ruby 攤位找我！', '謝謝大家，啾～'] },
  { name: '貓熊工程師', species: 'panda' as const, color: '#ffffff', acc: 'headphones' as const, lines: ['今天的主題：用 three.js 做一座小島 🏝️', '每棵樹其實是一堆會轉向你的葉子卡片', '海浪是在顯示卡上算的，手機也跑得動', '不會動的東西合併起來，效能差很多', '細節要像真的：東西不能浮在空中', '晚上的燈要有光源，看起來才自然', '白天晚上都要截圖檢查喔', '有問題可以按揮手舉手', '謝謝聆聽！'] },
  { name: '企鵝架構師', species: 'penguin' as const, color: '#34406a', acc: 'none' as const, lines: ['大家好，我負責小島的伺服器 🐧', '每座島都是一個 Durable Object', '連線用 WebSocket，沒人時會休眠', '玩家能觸發的每件事都要限速', '伺服器不跑遊戲迴圈，省錢又安全', '金鑰永遠不要寫進程式碼裡', '記錄錯誤，但不要記個資', '免費方案也能做很多事', '謝謝大家，下一位講者馬上登場！'] },
];
const KEYWORDS = /\b(function|return|const|for|of|await|in|do|end|puts|SELECT|FROM|GROUP|BY|ORDER|DESC|AS|COUNT)\b/g;

export interface Conference {
  /** the slide screen: the shared whiteboard is attached to it */
  screen: THREE.Mesh;
  /** show what the speaker says under the slides */
  setCaption(name: string, text: string): void;
  /** `now` is the shared clock (seconds), so everyone hears the same talk; `podiumTaken` when a player is speaking */
  update(t: number, roomId: string | null, dt?: number, fx?: FX, camDir?: THREE.Vector3, now?: number, podiumTaken?: boolean): void;
}

/** the lit inside behind the conference hall's glass, and its strip lights */
export const confInside = new THREE.MeshBasicMaterial({ color: '#ffffff' });
export const confStrip = new THREE.MeshBasicMaterial({ color: '#f4f6fb' });

export function buildConference(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Conference {
  // ---- the building on the island (faces the castle, to the south) ----
  const b = new THREE.Group(); b.position.set(CONF.x, 0, CONF.z); scene.add(b);
  const { w: W, d: D, h: H } = CONF;
  // corrugated blue metal above, a two-storey glass front between concrete pillars below
  const ribs = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d')!;
    for (let k = 0; k < 8; k++) { const gr = x.createLinearGradient(k * 8, 0, k * 8 + 8, 0); gr.addColorStop(0, '#5f86c9'); gr.addColorStop(0.5, '#8fb0e6'); gr.addColorStop(1, '#5f86c9'); x.fillStyle = gr; x.fillRect(k * 8, 0, 8, 8); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W * 2, 1); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const metal = new THREE.MeshLambertMaterial({ map: ribs }), concrete = toon('#e4e6ea'), white = toon('#f6f7fa');
  add(b, new THREE.Mesh(box(W, H, D), metal), 1.01, true).position.y = H / 2;
  add(b, new THREE.Mesh(box(W + 0.5, 0.35, D + 0.5), white), 1.02).position.y = H + 0.1;
  // the lit inside seen through the glass: two floors with warm walls
  const fw = W - 2.2, fh = H - 3.2;
  confInside.map = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
    for (const [y0, y1] of [[0, 124], [132, 256]]) {
      const gr = x.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#f3ece0'); gr.addColorStop(1, '#e2d6c4'); x.fillStyle = gr; x.fillRect(0, y0, 512, y1 - y0);
      x.fillStyle = '#fffbe8'; for (let k = 0; k < 6; k++) x.fillRect(30 + k * 82, y0 + 4, 46, 6); // ceiling lights
      x.fillStyle = '#c8b8a2'; x.fillRect(0, y1 - 14, 512, 14); // floor
    }
    x.fillStyle = '#6a8fd0'; x.fillRect(60, 30, 80, 56); x.fillStyle = '#ffffff'; x.fillRect(68, 38, 64, 8); x.fillRect(68, 52, 44, 6); // a poster
    x.fillStyle = '#3f7a3c'; x.beginPath(); x.arc(420, 220, 18, 0, Math.PI * 2); x.fill(); x.fillStyle = '#a8784a'; x.fillRect(410, 228, 20, 22); // a plant
    x.fillStyle = '#d9c7a8'; x.fillRect(200, 196, 110, 40); x.fillStyle = '#b89b74'; x.fillRect(200, 190, 110, 8); // a reception desk
    x.fillStyle = '#9fb7d9'; x.fillRect(330, 40, 120, 70); x.fillStyle = '#7ee787'; x.fillRect(340, 52, 70, 5); x.fillRect(340, 64, 90, 5); x.fillRect(340, 76, 50, 5); // a code screen
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), confInside); inside.position.set(0, fh / 2 + 0.15, D / 2 + 0.01); b.add(inside);
  
  const glass = new THREE.MeshBasicMaterial({ color: '#cfe6f5', transparent: true, opacity: 0.28, depthWrite: false });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), glass); front.position.set(0, fh / 2 + 0.15, D / 2 + 0.03); b.add(front);
  for (let k = 0; k <= 8; k++) { const m = new THREE.Mesh(box(0.07, fh, 0.1), toon('#4a4f58')); m.position.set(-fw / 2 + k * (fw / 8), fh / 2 + 0.15, D / 2 + 0.05); b.add(m); }
  for (const y of [0.15, fh / 2 + 0.2, fh + 0.15]) { const m = new THREE.Mesh(box(fw, 0.08, 0.1), toon('#4a4f58')); m.position.set(0, y, D / 2 + 0.05); b.add(m); }
  for (const x of [-fw / 2 - 0.45, fw / 2 + 0.45, -2.3, 2.3]) add(b, new THREE.Mesh(box(0.7, fh + 0.4, 0.7), concrete), 1.03).position.set(x, (fh + 0.4) / 2, D / 2 + 0.25);
  // a projecting entrance canopy with a strip of light round its edge
  add(b, new THREE.Mesh(box(W - 3, 0.35, 2.6), white), 1.02).position.set(0, fh + 0.4, D / 2 + 1.2);
  const strip = new THREE.Mesh(box(W - 2.9, 0.06, 0.06), confStrip); strip.position.set(0, fh + 0.22, D / 2 + 2.5); b.add(strip);
  const strip2 = new THREE.Mesh(box(W + 0.5, 0.06, 0.06), confStrip); strip2.position.set(0, H - 0.05, D / 2 + 0.27); b.add(strip2);
  // a glass vestibule round the doors
  const vest = new THREE.Group(); vest.position.set(0, 0, D / 2 + 0.9); b.add(vest);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(box(0.1, 2.7, 1.4), toon('#4a4f58')); p.position.set(sx * 1.7, 1.35, 0); vest.add(p); }
  vest.add(new THREE.Mesh(box(3.5, 0.2, 1.5).translate(0, 2.8, 0), toon('#4a4f58')));
  const doors = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.6), new THREE.MeshBasicMaterial({ color: '#e6f3fb', transparent: true, opacity: 0.4 })); doors.position.set(0, 1.3, 0.7); vest.add(doors);
  const dl = new THREE.Mesh(box(0.05, 2.6, 0.05), toon('#4a4f58')); dl.position.set(0, 1.3, 0.72); vest.add(dl);
  const sign = label('小雞開發者大會 Chick Dev Conf', 12, 1.2, '#ffffff', '#3b5bb5', 96); sign.position.set(0, H - 1.1, D / 2 + 0.08); b.add(sign);
  const code = label('{ 啾 } </> console.log("hi")', 7, 0.7, '#1d2433', '#7ee787', 60); code.position.set(0, H - 2.2, D / 2 + 0.08); b.add(code);
  // a stand with today's programme, a bench, uplights at the pillars' feet
  const board = label('今日議程・歡迎入場', 2.2, 1.4, '#ffffff', '#2f7a3c', 44); board.position.set(-2.6, 1.4, D / 2 + 3.2); b.add(board);
  add(b, new THREE.Mesh(box(2.3, 1.5, 0.06), toon('#3fae5a')), 1.03).position.set(-2.6, 1.4, D / 2 + 3.16);
  for (const sx of [-0.9, 0.9]) b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6).translate(-2.6 + sx, 0.35, D / 2 + 3.16), toon('#4a4f58')));
  for (const x of [-fw / 2 - 0.45, fw / 2 + 0.45, -2.3, 2.3]) { const u = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 10), confStrip); u.position.set(x, 0.05, D / 2 + 0.75); b.add(u); }
  for (const x of [-fw / 2 - 0.45, fw / 2 + 0.45, -2.3, 2.3]) glow.push(new THREE.Vector3(CONF.x + x, 0.6, CONF.z + D / 2 + 0.8));
  {
    const bench = new THREE.Group(); bench.position.set(3.6, 0, D / 2 + 4); b.add(bench);
    for (let k = 0; k < 3; k++) bench.add(outline(new THREE.Mesh(box(1.8, 0.07, 0.16), toon('#c08d58')), 1.04).translateY(0.46).translateZ(-0.2 + k * 0.19));
    for (const sx of [-0.8, 0.8]) bench.add(new THREE.Mesh(box(0.07, 0.46, 0.5).translate(sx, 0.23, 0), toon('#3a3f4a')));
    col.circles.push({ x: CONF.x + 3.6, z: CONF.z + D / 2 + 4, r: 0.9 });
  }
  col.circles.push({ x: CONF.x - 2.6, z: CONF.z + D / 2 + 3.2, r: 0.6 });
  // flowering shrubs either side of the entrance
  const shrubCols = ['#c97bd6', '#ff7aa8', '#9ec9ff', '#ffffff', '#e05a8a'];
  for (let k = 0; k < 18; k++) {
    const sx = k % 2 ? 1 : -1, x = sx * (4.6 + (k % 5) * 0.9), z = D / 2 + 1.0 + ((k * 7) % 4) * 0.6;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55 + (k % 3) * 0.12, 12, 10), toon('#4f9a50')); bush.scale.y = 0.75; bush.position.set(x, 0.4, z); b.add(bush); col.circles.push({ x: CONF.x + x, z: CONF.z + z, r: 0.6 });
    for (let f = 0; f < 6; f++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), toon(shrubCols[(k + f) % shrubCols.length])); fl.position.set(x + Math.cos(f * 1.1 + k) * 0.45, 0.62 + (f % 2) * 0.12, z + Math.sin(f * 1.1 + k) * 0.35); b.add(fl); }
  }
  col.segs.push(
    { ax: CONF.x - W / 2, az: CONF.z + D / 2, bx: CONF.x + W / 2, bz: CONF.z + D / 2, r: 0.35 },
    { ax: CONF.x - W / 2, az: CONF.z - D / 2, bx: CONF.x + W / 2, bz: CONF.z - D / 2, r: 0.35 },
    { ax: CONF.x - W / 2, az: CONF.z - D / 2, bx: CONF.x - W / 2, bz: CONF.z + D / 2, r: 0.35 },
    { ax: CONF.x + W / 2, az: CONF.z - D / 2, bx: CONF.x + W / 2, bz: CONF.z + D / 2, r: 0.35 },
  );
  for (let i = 0; i < 6; i++) glow.push(new THREE.Vector3(CONF.x + (i - 2.5) * 2, H - 1.1, CONF.z + D / 2 + 0.2));

  // ---- the hall (far off the island, shown only while you're inside) ----
  const r = CONF_HALL, HH = 7;
  const g = new THREE.Group(); g.position.set(r.x, 0, r.z); g.visible = false; scene.add(g);
  const RW = r.w, RD = r.d;
  // the slide screen is there from the start (the shared whiteboard draws on it); the rest of the hall
  // is built the first time someone goes in (lazy.ts), not while the game starts
  const screen = add(g, new THREE.Mesh(box(10.2, 6.05, 0.1), toon('#ffffff')), 1.01);
  screen.position.set(CONF_SCREEN.x - r.x, 3.9, CONF_SCREEN.z - r.z);
  let drawCaption: (text: string) => void = () => {}, paintCode: (t: number) => void = () => {};
  let speakers: { c: Chick; said: number; waved: number }[] = [];
  let captionUntil = 0, lastPaint = 0, built = false;
  lazyRoom(CONF_HALL, () => { built = true; buildHall(); screen.userData.dynamic = true; mergeRoom(g); }); // (merged by material once built: the screen stays its own, the whiteboard draws on it)
  function buildHall() {
  // carpet floor: conference carpet, navy with a small woven diamond and the odd gold fleck
  const carpet = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
    x.fillStyle = '#34406e'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#3e4c80'; x.lineWidth = 3; for (let i = -128; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); }
    x.fillStyle = 'rgba(255,212,71,0.55)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 2.2, 0, Math.PI * 2); x.fill(); }
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${k % 2 ? 255 : 0},${k % 2 ? 255 : 0},${k % 2 ? 255 : 30},0.05)`; x.fillRect((k * 53) % 128, (k * 97) % 128, 2, 2); } // pile
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(RW / 3, RD / 3); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const floor = new THREE.Mesh(box(RW + 1, 0.4, RD + 1), [toon('#2b3355'), toon('#2b3355'), new THREE.MeshToonMaterial({ map: carpet }), toon('#2b3355'), toon('#2b3355'), toon('#2b3355')]);
  floor.position.y = -0.2; g.add(floor);
  // walls: plaster above, padded acoustic panels in fabric up to head height, a skirting board
  const wallM = new THREE.MeshLambertMaterial({ map: paintTex('tex-plaster', 6, 2), color: '#f3f1ec' });
  const back = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); back.position.set(0, HH / 2, -RD / 2 - 0.25);
  const frontW = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); frontW.position.set(0, HH / 2, RD / 2 + 0.25);
  const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, HH, RD + 1), wallM)); w.position.set(s * (RW / 2 + 0.25), HH / 2, 0); return w; });
  for (const w of [back, frontW, ...sides]) cutaway(w);
  const fabric = toon('#2f3a63'), skirt = toon('#1d2238');
  /** a run of fabric panels along a wall: `along` is the wall's direction, `inward` points into the room */
  const panelRun = (wall: THREE.Mesh, ax: number, az: number, along: THREE.Vector3, len: number, inward: THREE.Vector3, skip: (u: number) => boolean) => {
    const parts: THREE.BufferGeometry[] = [], sk: THREE.BufferGeometry[] = [], PW = 1.2, ry = Math.atan2(inward.x, inward.z);
    for (let u = 0.05; u + PW <= len + 0.01; u += PW) {
      if (skip(u + PW / 2)) continue;
      const geo = new RoundedBoxGeometry(PW - 0.05, 2.2, 0.07, 2, 0.025); geo.rotateY(ry);
      geo.translate(ax + along.x * (u + PW / 2) + inward.x * 0.035, 1.35, az + along.z * (u + PW / 2) + inward.z * 0.035); parts.push(geo);
    }
    const kick = new THREE.BoxGeometry(len, 0.14, 0.03); kick.rotateY(ry); kick.translate(ax + along.x * len / 2 + inward.x * 0.015, 0.07, az + along.z * len / 2 + inward.z * 0.015); sk.push(kick);
    if (parts.length) { const m = new THREE.Mesh(mergeGeometries(parts), fabric); g.add(m); decor(wall, m); }
    const k = new THREE.Mesh(mergeGeometries(sk), skirt); g.add(k); decor(wall, k);
  };
  panelRun(sides[0], -RW / 2, -RD / 2 + 5.8, V(0, 0, 1), RD - 5.8, V(1, 0, 0), () => false);
  panelRun(sides[1], RW / 2, -RD / 2 + 5.8, V(0, 0, 1), RD - 5.8, V(-1, 0, 0), (u) => Math.abs(u - (RD / 2 - 4.6 + RD / 2 - 5.8)) < 2.2); // not behind the coffee bar
  panelRun(frontW, -RW / 2, RD / 2, V(1, 0, 0), RW, V(0, 0, -1), (u) => Math.abs(u - RW / 2) < 2.1); // not over the doors
  // wall lights: little up-and-down sconces, warm at night like everything lit
  const sconceM = toon('#d7dde6');
  // high on the side walls, between the lights: the event's track banners, hung from a rod on two
  // wall brackets (all four printed on one sheet)
  { const tracks = [['🌐', 'Web 3D', '#6c4cd6'], ['🤖', 'AI 小雞', '#2f8fd8'], ['🌱', '開源分享', '#2fae6a'], ['🐣', '新手友善', '#f2a541']];
    const sheet = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!;
      tracks.forEach(([ico, name, col], k) => { const ox = k * 256;
        x.fillStyle = col; x.fillRect(ox, 0, 256, 512);
        x.fillStyle = 'rgba(255,255,255,0.14)'; for (let d = 0; d < 6; d++) { x.beginPath(); x.arc(ox + 40 + d * 40, 440 - d * 30, 60, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = `120px ${FONT}`; x.fillText(ico, ox + 128, 170);
        x.font = `900 46px ${FONT}`; x.fillText(name, ox + 128, 270); x.font = `700 26px ${FONT}`; x.fillText('ChickConf 2026', ox + 128, 320);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(ox, 0, 256, 10); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const bannerM = new THREE.MeshLambertMaterial({ map: sheet, side: THREE.DoubleSide }), rodM = toon('#c9ced6');
    let k = 0;
    for (const s2 of [-1, 1]) for (const z of [1, 7]) {
      const bn = new THREE.Group(); bn.position.set(s2 * (RW / 2 - 0.35), 5.2, z); bn.rotation.y = -s2 * Math.PI / 2; g.add(bn); decor(sides[(s2 + 1) / 2], bn);
      const geo = new THREE.PlaneGeometry(1.3, 2.6), uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let q = 0; q < uv.count; q++) uv.setX(q, (k + uv.getX(q)) / 4);
      bn.add(new THREE.Mesh(geo, bannerM));
      bn.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8).rotateZ(Math.PI / 2).translate(0, 1.33, 0), rodM));
      bn.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.36, 8).rotateZ(Math.PI / 2).translate(0, -1.32, 0), rodM)); // the weight bar along the foot
      for (const bx of [-0.6, 0.6]) bn.add(new THREE.Mesh(box(0.04, 0.04, 0.36).translate(bx, 1.33, -0.17), rodM)); // the brackets into the wall
      k++;
    }
  }
  for (const s of [-1, 1]) for (const z of [-2, 4, 10]) {
    const sc = new THREE.Group(); sc.position.set(s * (RW / 2 - 0.02), 3.3, z - 0.0); sc.rotation.y = -s * Math.PI / 2; g.add(sc); decor(sides[(s + 1) / 2], sc);
    sc.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.36, 16, 1, false, 0, Math.PI).rotateY(Math.PI / 2).translate(0, 0, 0.0), sconceM));
    const glowUp = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), confStrip); glowUp.position.y = 0.181; sc.add(glowUp);
  }
  // the ceiling: acoustic tiles in a grid, recessed light panels in frames, air vents
  const ceilTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#f4f4f1'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(0,0,0,0.05)'; for (let k = 0; k < 120; k++) x.fillRect((k * 37) % 64, (k * 53) % 64, 1, 1); x.strokeStyle = '#c9ccd2'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(RW / 1.2, RD / 1.2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshBasicMaterial({ map: ceilTex, color: '#e9e9e6' })); ceil.rotation.x = Math.PI / 2; ceil.position.y = HH; g.add(ceil);
  const lightM = new THREE.MeshBasicMaterial({ color: 0xfffbe8 }), frameM = new THREE.MeshBasicMaterial({ color: '#c3c7ce' });
  for (let i = -1; i <= 2; i++) for (const lx of [-8, 0, 8]) {
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), frameM); fr.rotation.x = Math.PI / 2; fr.position.set(lx, HH - 0.02, i * 4.4); g.add(fr);
    const l = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.42), lightM); l.rotation.x = Math.PI / 2; l.position.set(lx, HH - 0.04, i * 4.4); g.add(l);
  }
  const ventTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!; x.fillStyle = '#dfe2e6'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#9aa1ab'; for (let k = 3; k < 30; k += 4) x.fillRect(3, k, 26, 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const [vx, vz] of [[-4, 2.2], [4, 2.2], [-4, 6.6], [4, 6.6]]) { const v = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: ventTex })); v.rotation.x = Math.PI / 2; v.position.set(vx, HH - 0.03, vz); g.add(v); }

  // ---- the stage: raised, a black deck, pleated skirt, a strip of light along its lip, steps up at both front corners
  const ST = CONF_STAGE, SH = ST.h, sx0 = ST.x0 - r.x, sx1 = ST.x1 - r.x, sz0 = ST.z0 - r.z, sz1 = ST.z1 - r.z, SWd = sx1 - sx0, SDp = sz1 - sz0;
  add(g, new THREE.Mesh(box(SWd, SH, SDp), [toon('#1d2028'), toon('#1d2028'), toon('#2a2d38'), toon('#1d2028'), toon('#1d2028'), toon('#1d2028')]), 1.01).position.set((sx0 + sx1) / 2, SH / 2, (sz0 + sz1) / 2);
  const pleat = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d')!; const gr = x.createLinearGradient(0, 0, 16, 0); gr.addColorStop(0, '#15171d'); gr.addColorStop(0.5, '#34373f'); gr.addColorStop(1, '#15171d'); x.fillStyle = gr; for (let k = 0; k < 4; k++) { x.save(); x.translate(k * 16, 0); x.fillRect(0, 0, 16, 8); x.restore(); } const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(SWd / 0.6, 1); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const [a, b] of [[sx0, ST.steps[0] - r.x - ST.stepW / 2], [ST.steps[0] - r.x + ST.stepW / 2, ST.steps[1] - r.x - ST.stepW / 2], [ST.steps[1] - r.x + ST.stepW / 2, sx1]]) {
    const t = pleat.clone(); t.repeat.set((b - a) / 0.6, 1); t.needsUpdate = true;
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(b - a, SH - 0.05), new THREE.MeshBasicMaterial({ map: t })); sk.position.set((a + b) / 2, (SH - 0.05) / 2, sz1 + 0.012); g.add(sk);
  }
  const edge = new THREE.Mesh(box(SWd, 0.04, 0.05), new THREE.MeshBasicMaterial({ color: 0x7ee787 })); edge.position.set((sx0 + sx1) / 2, SH - 0.015, sz1 + 0.026); g.add(edge);
  const tread = toon('#2a2d38'), nosing = toon('#ffd447');
  for (const stx of ST.steps) for (let k = 0; k < 3; k++) {
    const h = SH * (3 - k) / 3, za = sz1 + (k * ST.stepD) / 3, zb = sz1 + ((k + 1) * ST.stepD) / 3;
    add(g, new THREE.Mesh(box(ST.stepW, h, zb - za), tread), 1.02).position.set(stx - r.x, h / 2, (za + zb) / 2);
    const n = new THREE.Mesh(box(ST.stepW - 0.04, 0.012, 0.06), nosing); n.position.set(stx - r.x, h + 0.002, zb - 0.035); g.add(n); // a yellow edge so no one trips
  }
  // you can only get up by the steps: the stage's front and sides are walls
  { const S2 = (ax: number, az: number, bx: number, bz: number) => col.segs.push({ ax: r.x + ax, az: r.z + az, bx: r.x + bx, bz: r.z + bz, r: 0.05 });
    const g0 = ST.steps[0] - r.x, g1 = ST.steps[1] - r.x, hw = ST.stepW / 2;
    S2(sx0, sz1, g0 - hw, sz1); S2(g0 + hw, sz1, g1 - hw, sz1); S2(g1 + hw, sz1, sx1, sz1); S2(sx0, sz0, sx0, sz1); S2(sx1, sz0, sx1, sz1);
    for (const gx of [g0, g1]) for (const s of [-1, 1]) S2(gx + s * hw, sz1, gx + s * hw, sz1 + ST.stepD); }
  // behind it all, a backdrop with the conference's name repeated, like a real event's step-and-repeat
  const backdrop = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
    x.fillStyle = '#1f2a52'; x.fillRect(0, 0, 512, 256);
    x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { x.fillStyle = (i + j) % 2 ? '#3b5bb5' : '#2e4590'; x.fillText((i + j) % 2 ? '</> ChickConf' : '小雞開發者大會', 85 + i * 171 + (j % 2) * 85, 32 + j * 64); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1.5); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const bd = new THREE.Mesh(box(SWd, HH - SH - 0.6, 0.06), [skirt, skirt, skirt, skirt, new THREE.MeshBasicMaterial({ map: backdrop }), skirt]); bd.position.set((sx0 + sx1) / 2, SH + (HH - SH - 0.6) / 2, -RD / 2 + 0.03); g.add(bd); decor(back, bd);
  // the slide screen in a black frame, hanging from the ceiling on two cables
  decor(back, screen);
  { const fm = toon('#15171d'), sx = CONF_SCREEN.x - r.x, sz = CONF_SCREEN.z - r.z, W = 10.2, Hs = 6.05, T = 0.16;
    for (const [w, h, x, y] of [[W + 2 * T, T, 0, Hs / 2 + T / 2], [W + 2 * T, T, 0, -Hs / 2 - T / 2], [T, Hs, -W / 2 - T / 2, 0], [T, Hs, W / 2 + T / 2, 0]]) { const f = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.16, 2, 0.03), fm); f.position.set(sx + x, 3.9 + y, sz); g.add(f); decor(back, f); }
    for (const s of [-1, 1]) { const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, HH - 3.9 - Hs / 2 - T), toon('#9aa1ab')); cb.position.set(sx + s * (W / 2 - 0.6), (HH + 3.9 + Hs / 2 + T) / 2, sz); g.add(cb); decor(back, cb); } }
  // a lighting truss over the front of the stage: a square box truss of tubes with zigzag lacing,
  // hung on two chains, with spotlights clamped under it aimed at the podium; line-array speakers either side
  { const steel = new THREE.MeshLambertMaterial({ color: '#c9ced6' }), black = toon('#1d2028'), TY = 5.6, TZ = sz1 - 0.6, L = SWd - 2, S = 0.32, parts: THREE.BufferGeometry[] = [];
    const tube = (a: THREE.Vector3, b: THREE.Vector3, rr: number) => { const d = b.clone().sub(a), cyl = new THREE.CylinderGeometry(rr, rr, d.length(), 6); cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); cyl.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts.push(cyl); };
    const C = [[-S / 2, -S / 2], [S / 2, -S / 2], [S / 2, S / 2], [-S / 2, S / 2]];
    for (const [dy, dz] of C) tube(V(-L / 2, TY + dy, TZ + dz), V(L / 2, TY + dy, TZ + dz), 0.025);
    const n = Math.round(L / 0.6);
    for (let k = 0; k < n; k++) { const xa = -L / 2 + k * (L / n), xb = xa + L / n; for (let f = 0; f < 4; f++) { const [ay, az] = C[f], [by, bz] = C[(f + 1) % 4]; tube(V(xa, TY + ay, TZ + az), V(xb, TY + by, TZ + bz), 0.012); } }
    const truss = new THREE.Mesh(mergeGeometries(parts), steel); g.add(truss);
    for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, HH - TY - S / 2), black); ch.position.set(s * (L / 2 - 1.2), (HH + TY + S / 2) / 2, TZ); g.add(ch); }
    const lens = new THREE.MeshBasicMaterial({ color: '#fff3c4' }), podX = CONF_PODIUM.x - r.x, podZ = CONF_PODIUM.z - r.z;
    for (let k = 0; k < 6; k++) {
      const lx = -L / 2 + 1.6 + k * ((L - 3.2) / 5), can = new THREE.Group(); can.position.set(lx, TY - S / 2 - 0.08, TZ); g.add(can);
      can.add(new THREE.Mesh(box(0.08, 0.1, 0.12), black)); // the clamp
      const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 12, Math.PI), black); yoke.rotation.z = Math.PI; yoke.position.y = -0.05; can.add(yoke);
      const head = new THREE.Group(); head.position.y = -0.22; can.add(head);
      head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.4, 14).rotateX(Math.PI / 2), black));
      const ln = new THREE.Mesh(new THREE.CircleGeometry(0.12, 14), lens); ln.position.z = 0.201; head.add(ln);
      const aim = V(k % 2 ? podX : (lx * 0.4), SH + 1.0, k % 2 ? podZ : sz0 + 3); head.lookAt(aim.clone().add(g.position)); // (looked at in world space)
    }
    for (const s of [-1, 1]) {
      const arr = new THREE.Group(); arr.position.set(s * (RW / 2 - 1.1), 5.7, sz1 - 0.2); arr.rotation.y = -s * 0.25; g.add(arr);
      const grille = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d')!; x.fillStyle = '#25272e'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#383b44'; for (let i = 0; i < 16; i += 4) for (let j = 0; j < 16; j += 4) x.fillRect(i + 1, j + 1, 2, 2); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2); return t; })();
      for (let k = 0; k < 4; k++) { const cab = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.32, 0.55, 2, 0.03), [black, black, black, black, new THREE.MeshBasicMaterial({ map: grille }), black]); cab.position.y = -k * 0.34; cab.rotation.x = k * 0.06; arr.add(cab); }
      const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, HH - 5.7 - 0.16), black); hang.position.y = (HH - 5.7 - 0.16) / 2 + 0.16; arr.add(hang);
    } }
  // what the speaker says, under the slides
  const capCanvas = document.createElement('canvas'); capCanvas.width = 1024; capCanvas.height = 96;
  const cap = capCanvas.getContext('2d')!, capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
  const capMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 0.8), new THREE.MeshBasicMaterial({ map: capTex, transparent: true }));
  capMesh.position.set(CONF_SCREEN.x - r.x, SH + 0.5, CONF_SCREEN.z - r.z + 0.08); g.add(capMesh); decor(back, capMesh);
  drawCaption = (text: string) => {
    cap.clearRect(0, 0, 1024, 96);
    if (!text) { capTex.needsUpdate = true; return; }
    cap.fillStyle = 'rgba(20,24,40,0.85)'; cap.fillRect(0, 0, 1024, 96);
    cap.fillStyle = '#ffffff'; cap.font = `900 44px ${FONT}`; cap.textAlign = 'center'; cap.textBaseline = 'middle';
    cap.fillText(text, 512, 50, 990);
    capTex.needsUpdate = true;
  };
  drawCaption('');
  // the live-coding screen, angled toward the audience, on a floor stand at the stage's right
  const lcCanvas = document.createElement('canvas'); lcCanvas.width = 512; lcCanvas.height = 320;
  const lc = lcCanvas.getContext('2d')!, lcTex = new THREE.CanvasTexture(lcCanvas); lcTex.colorSpace = THREE.SRGBColorSpace;
  const lcMesh = add(g, new THREE.Mesh(new RoundedBoxGeometry(4.2, 2.6, 0.12, 2, 0.04), [toon('#1d2433'), toon('#1d2433'), toon('#1d2433'), toon('#1d2433'), new THREE.MeshBasicMaterial({ map: lcTex }), toon('#1d2433')]), 1.02);
  lcMesh.position.set(RW / 2 - 3.2, 3.3, -RD / 2 + 1.4); lcMesh.rotation.y = -0.45;
  { const stand = new THREE.Group(); stand.position.set(RW / 2 - 3.2 + Math.sin(-0.45) * -0.15, SH, -RD / 2 + 1.4 - Math.cos(-0.45) * 0.15); stand.rotation.y = -0.45; g.add(stand);
    const steelD = toon('#3a3d44');
    stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0 - 0.0, 10).translate(0, 1.0, 0), steelD));
    stand.add(new THREE.Mesh(box(1.4, 0.05, 0.6).translate(0, 0.025, 0), steelD));
    for (const s of [-1, 1]) stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10).translate(s * 0.6, 0.02, 0.25), toon('#1d2028'))); }
  const lcTitle = label('Live Coding', 2.4, 0.45, '#7ee787', '#1d2433', 44); lcTitle.position.set(RW / 2 - 3.2, 4.85, -RD / 2 + 1.38); lcTitle.rotation.y = -0.45; g.add(lcTitle);
  // the lectern, on the stage to the left of the screen: a wooden body on a plinth with the logo on
  // its front, a sloping top with a laptop and a glass of water, and a gooseneck microphone
  const pod = new THREE.Group(); pod.position.set(CONF_PODIUM.x - r.x, SH, CONF_PODIUM.z - r.z - 0.9); g.add(pod);
  { const wood = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 1, 1), color: '#8a5f3c' }), dark = toon('#3a2a20');
    add(pod, new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.08, 0.72, 2, 0.02), dark), 1.03).position.y = 0.04;
    add(pod, new THREE.Mesh(new RoundedBoxGeometry(1.1, 1.0, 0.6, 2, 0.04), wood), 1.03).position.y = 0.58;
    const top = new THREE.Group(); top.position.set(0, 1.12, 0); top.rotation.x = 0.22; pod.add(top); // sloping toward the speaker (behind, at -z)
    add(top, new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.07, 0.8, 2, 0.025), wood), 1.03);
    const lip = new THREE.Mesh(box(1.2, 0.05, 0.03), dark); lip.position.set(0, 0.05, -0.38); top.add(lip); // stops papers sliding off
    const lap = new THREE.Group(); lap.position.set(-0.15, 0.04, -0.05); lap.rotation.y = Math.PI; top.add(lap);
    lap.add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.025, 0.34, 2, 0.01).translate(0, 0.0125, 0), toon('#c9ced6')));
    const lid = new THREE.Group(); lid.position.set(0, 0.025, -0.17); lid.rotation.x = -1.75; lap.add(lid);
    lid.add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.34, 0.018, 2, 0.008).translate(0, 0.17, 0), toon('#c9ced6')));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.28), new THREE.MeshBasicMaterial({ color: '#2b3a6b' })); scr.position.set(0, 0.17, 0.011); lid.add(scr);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.14, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#dff3ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })); glass.position.set(0.42, 0.11, 0.05); top.add(glass);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.037, 0.09, 14), new THREE.MeshBasicMaterial({ color: '#a9dcff', transparent: true, opacity: 0.6 })); water.position.set(0.42, 0.085, 0.05); top.add(water);
    // the gooseneck: a base on the top's corner, a curved black neck, a foam windscreen on the end
    const neck = new THREE.CatmullRomCurve3([V(0.45, 1.16, 0.15), V(0.45, 1.4, 0.12), V(0.36, 1.55, -0.05), V(0.26, 1.58, -0.22)]);
    pod.add(new THREE.Mesh(new THREE.TubeGeometry(neck, 16, 0.014, 6), INK));
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), toon('#2a2d38')); foam.scale.set(1, 1, 1.5); foam.position.set(0.25, 1.585, -0.25); pod.add(foam);
    const mb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 12), INK); mb.position.set(0.45, 1.15, 0.15); pod.add(mb);
    const logo = label('</> ChickConf', 0.9, 0.36, '#3b5bb5', '#ffffff', 40); logo.position.set(0, 0.7, 0.306); pod.add(logo); }
  col.circles.push({ x: CONF_PODIUM.x, z: CONF_PODIUM.z - 0.9, r: 0.7 });
  // the guest speakers wait at the side of the stage until it's their turn
  speakers = SPEAKERS.map((sp, i) => {
    const c = new Chick({ species: sp.species, style: 'mochi', color: sp.color, acc: sp.acc, name: sp.name, npc: true });
    c.root.position.set(CONF_PODIUM.x - r.x - 4.2 - i * 1.1, SH, CONF_PODIUM.z - r.z - 1.2); g.add(c.root);
    return { c, said: -1, waved: -1 };
  });
  // rows of padded conference chairs on chrome frames, facing the stage
  { const cushion = toon('#e8743b'), chrome = new THREE.MeshLambertMaterial({ color: '#d7dde6' }), glide = toon('#1d2028');
    const seatGeo = new RoundedBoxGeometry(0.8, 0.12, 0.76, 3, 0.05), backGeo = new RoundedBoxGeometry(0.8, 0.6, 0.1, 3, 0.05);
    for (const s of CONF_SEATS) {
      const c = new THREE.Group(); c.position.set(s.x - r.x, 0, s.z - r.z); g.add(c);
      add(c, new THREE.Mesh(seatGeo, cushion), 1.03).position.y = 0.42;
      const bk = add(c, new THREE.Mesh(backGeo, cushion), 1.03); bk.position.set(0, 0.86, 0.42); bk.rotation.x = -0.1;
      for (const sx of [-0.34, 0.34]) {
        rodTo(c, V(sx, 0.36, -0.32), V(sx * 1.08, 0.02, -0.38), 0.02, chrome); // front legs, splayed a little
        rodTo(c, V(sx, 0.36, 0.3), V(sx * 1.08, 0.02, 0.4), 0.02, chrome); // back legs
        rodTo(c, V(sx, 0.36, 0.36), V(sx, 1.08, 0.48), 0.018, chrome); // up the back
        for (const z of [-0.38, 0.4]) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8), glide); gl.position.set(sx * 1.08, 0.01, z); c.add(gl); }
      }
      rodTo(c, V(-0.34, 0.36, -0.32), V(0.34, 0.36, -0.32), 0.016, chrome); rodTo(c, V(-0.34, 0.36, 0.3), V(0.34, 0.36, 0.3), 0.016, chrome);
      col.circles.push({ x: s.x, z: s.z + 0.35, r: 0.3 });
    } }
  // booths down the left wall: one per language or tool. Each has a pop-up display wall with its
  // name and a line of its code, a table draped to the floor with the name on the front, a laptop,
  // stickers and flyers, and a roll-up banner beside it
  const BOOTHS: [string, string, string, string][] = [['Ruby 💎', '#cc342d', '#ffffff', '3.times { puts "啾" }'], ['TypeScript', '#3178c6', '#ffffff', 'let chick: Chick = hatch()'], ['Python', '#ffd447', '#3b5bb5', 'print("啾" * 3)'], ['Rust', '#e8743b', '#ffffff', 'fn main() { chirp(); }'], ['Go', '#5bc8e8', '#1d2433', 'go chirp()'], ['Web 3D', '#9b6bff', '#ffffff', 'scene.add(chick)']];
  BOOTHS.forEach(([name, bg, fg, code], i) => {
    const z = -RD / 2 + 7.0 + i * 2.75, x = -RW / 2 + 1.2;
    // the display wall behind the table: a printed fabric face on a frame, standing on feet
    const dc = document.createElement('canvas'); dc.width = 512; dc.height = 384; const d = dc.getContext('2d')!;
    d.fillStyle = bg; d.fillRect(0, 0, 512, 384); d.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = 0; k < 6; k++) { d.beginPath(); d.arc(420 - k * 30, 330, 60 + k * 40, Math.PI, Math.PI * 1.5); d.lineWidth = 8; d.strokeStyle = 'rgba(255,255,255,0.1)'; d.stroke(); }
    d.fillStyle = fg; d.font = `900 86px ${FONT}`; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText(name, 256, 130, 470);
    d.fillStyle = 'rgba(20,24,40,0.75)'; d.fillRect(40, 220, 432, 70); d.fillStyle = '#e6edf3'; d.font = '30px monospace'; d.fillText(code, 256, 256, 420);
    const dt2 = new THREE.CanvasTexture(dc); dt2.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new RoundedBoxGeometry(0.06, 1.9, 2.5, 2, 0.02), [new THREE.MeshBasicMaterial({ map: dt2 }), toon('#e9ecf1'), toon('#e9ecf1'), toon('#e9ecf1'), toon('#e9ecf1'), toon('#e9ecf1')]);
    disp.position.set(-RW / 2 + 0.25, 1.55, z); g.add(disp); decor(sides[0], disp);
    for (const s of [-1, 1]) { const ft = new THREE.Mesh(box(0.4, 0.04, 0.08), toon('#9aa1ab')); ft.position.set(-RW / 2 + 0.3, 0.02, z + s * 1.15); g.add(ft); const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), toon('#9aa1ab')); pl.position.set(-RW / 2 + 0.25, 0.3, z + s * 1.15); g.add(pl); }
    // the table, draped
    add(g, new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.86, 2.1, 2, 0.04), toon(bg)), 1.03).position.set(x, 0.43, z);
    const front = label(name, 1.5, 0.45, bg, fg, 70); front.position.set(x + 0.452, 0.55, z); front.rotation.y = Math.PI / 2; g.add(front);
    if (i === 0) rubyBooth(g, x, z);
    else {
      // a laptop turned to the visitors, a stack of flyers, three piles of stickers
      const lap = new THREE.Group(); lap.position.set(x - 0.1, 0.86, z - 0.35); lap.rotation.y = -Math.PI / 2; g.add(lap);
      lap.add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.022, 0.32, 2, 0.01).translate(0, 0.011, 0), toon('#c9ced6')));
      const lid = new THREE.Group(); lid.position.set(0, 0.022, -0.16); lid.rotation.x = -1.8; lap.add(lid);
      lid.add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.32, 0.016, 2, 0.007).translate(0, 0.16, 0), toon('#c9ced6')));
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ color: bg })); sc.position.set(0, 0.16, 0.0095); lid.add(sc);
      for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(box(0.21, 0.006, 0.3), toon(k % 2 ? '#ffffff' : bg)); f.position.set(x + 0.15, 0.863 + k * 0.006, z + 0.45); f.rotation.y = k * 0.06; g.add(f); }
      for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.004, 14), toon(['#ffffff', bg, '#ffd447'][k])); st.position.set(x + 0.2, 0.862 + j * 0.0045, z - 0.85 + k * 0.17 + (j % 2) * 0.01); g.add(st); }
    }
    // a roll-up banner on the aisle side: a cassette base, a pole, a printed sheet
    const bx = x + 0.15, bz = z + 1.32;
    add(g, new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.08, 0.55, 2, 0.03), toon('#c9ced6')), 1.04).position.set(bx, 0.04, bz);
    const bc = document.createElement('canvas'); bc.width = 128; bc.height = 384; const bb = bc.getContext('2d')!; bb.fillStyle = '#ffffff'; bb.fillRect(0, 0, 128, 384); bb.fillStyle = bg; bb.fillRect(0, 0, 128, 120); bb.fillRect(0, 330, 128, 54);
    bb.fillStyle = fg; bb.font = `900 26px ${FONT}`; bb.textAlign = 'center'; bb.fillText(name, 64, 66, 120); bb.fillStyle = '#1d2433'; bb.font = `700 18px ${FONT}`; for (const [k, ln] of ['一起來寫', '程式吧！', '攤位活動', '貼紙送完為止'].entries()) bb.fillText(ln, 64, 170 + k * 34, 120);
    const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.5), new THREE.MeshBasicMaterial({ map: bt, side: THREE.DoubleSide })); sheet.position.set(bx, 0.84, bz); sheet.rotation.y = Math.PI / 2; g.add(sheet);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 6).rotateX(Math.PI / 2), toon('#9aa1ab')); bar.position.set(bx, 1.6, bz); g.add(bar);
    col.segs.push({ ax: r.x + x, az: r.z + z - 1.05, bx: r.x + x, bz: r.z + z + 1.35, r: 0.55 });
  });
  // the coffee bar by the entrance, on the right: a wooden counter with a stone top, an espresso
  // machine with two group handles and a steam wand, a grinder, cups, pastries under a glass dome,
  // and a chalkboard menu on the wall
  const barX = RW / 2 - 1.2, barZ = RD / 2 - 4.6;
  { const wood = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 1, 2), color: '#b08060' }), steel = new THREE.MeshPhongMaterial({ color: '#d7dde6', shininess: 90, specular: '#ffffff' }), blk = toon('#2a2d38');
    add(g, new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.0, 3.2, 2, 0.03), wood), 1.03).position.set(barX, 0.5, barZ);
    add(g, new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.07, 3.35, 2, 0.03), toon('#f1ede6')), 1.03).position.set(barX, 1.035, barZ);
    const kick = new THREE.Mesh(box(0.02, 0.12, 3.1), blk); kick.position.set(barX - 0.47, 0.06, barZ); g.add(kick);
    const T = 1.07;
    const em = new THREE.Group(); em.position.set(barX, T, barZ - 0.85); em.rotation.y = -Math.PI / 2; g.add(em); // facing the hall (-x)
    add(em, new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.5, 0.48, 3, 0.05), steel), 1.04).position.y = 0.25;
    add(em, new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.06, 0.5, 2, 0.02), blk)).position.y = 0.53;
    for (const s of [-0.2, 0.2]) {
      const gh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 14), steel); gh.position.set(s, 0.2, 0.27); em.add(gh);
      const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.05, 14), steel); pf.position.set(s, 0.14, 0.3); em.add(pf);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8).rotateX(Math.PI / 2), blk); handle.position.set(s, 0.14, 0.42); em.add(handle);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.06, 12), toon('#ffffff')); cup.position.set(s, 0.04, 0.3); em.add(cup);
    }
    const tray = new THREE.Mesh(box(0.7, 0.02, 0.16), blk); tray.position.set(0, 0.01, 0.31); em.add(tray);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 16).rotateX(Math.PI / 2), toon('#ffffff')); gauge.position.set(0, 0.36, 0.245); em.add(gauge);
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), steel); wand.position.set(0.36, 0.22, 0.28); wand.rotation.z = 0.2; em.add(wand);
    for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 12), toon('#ffffff')); c.position.set(-0.25 + (k % 3) * 0.12, 0.6 + Math.floor(k / 3) * 0.07, -0.05); em.add(c); } // cups warming on top
    // the grinder: a body, a cone hopper of beans
    const gr = new THREE.Group(); gr.position.set(barX + 0.05, T, barZ - 0.2); g.add(gr);
    add(gr, new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.34, 0.26, 2, 0.04), blk), 1.05).position.y = 0.17;
    const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.2, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })); hop.position.y = 0.44; gr.add(hop);
    const beans = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.14, 14), toon('#4a2c1a')); beans.position.y = 0.41; gr.add(beans);
    // stacked cups and saucers, a sugar jar, a milk jug
    for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 12), toon('#ffffff')); c.position.set(barX - 0.2, T + 0.04 + k * 0.06, barZ + 0.25); g.add(c); }
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 14), new THREE.MeshBasicMaterial({ color: '#f4faff', transparent: true, opacity: 0.6 })); jar.position.set(barX - 0.25, T + 0.07, barZ + 0.55); g.add(jar);
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.13, 14), steel); jug.position.set(barX + 0.15, T + 0.065, barZ + 0.55); g.add(jug);
    // pastries on a cake stand under a glass dome
    const stand = new THREE.Group(); stand.position.set(barX - 0.1, T, barZ + 1.1); g.add(stand);
    stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.12, 12).translate(0, 0.06, 0), toon('#ffffff')));
    stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 24).translate(0, 0.13, 0), toon('#ffffff')));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, cr = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), toon(k % 2 ? '#d9a35b' : '#c98a3e')); cr.scale.set(1.4, 0.7, 0.9); cr.rotation.y = a; cr.position.set(Math.cos(a) * 0.13, 0.17, Math.sin(a) * 0.13); stand.add(cr); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.3, depthWrite: false })); dome.position.y = 0.14; stand.add(dome);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), toon('#c9ced6')); knob.position.y = 0.4; stand.add(knob);
    // the chalkboard menu, in a wooden frame on the wall behind
    const mc = document.createElement('canvas'); mc.width = 384; mc.height = 256; const m = mc.getContext('2d')!;
    m.fillStyle = '#2f3a33'; m.fillRect(0, 0, 384, 256); m.fillStyle = 'rgba(255,255,255,0.05)'; for (let k = 0; k < 60; k++) m.fillRect((k * 71) % 384, (k * 43) % 256, 30, 2);
    m.fillStyle = '#fff6df'; m.font = `900 40px ${FONT}`; m.textAlign = 'center'; m.fillText('咖啡吧 ☕', 192, 50);
    m.font = `700 28px ${FONT}`; m.textAlign = 'left'; for (const [k, [n, p]] of [['美式咖啡', '免費'], ['拿鐵', '免費'], ['熱可可', '免費'], ['可頌', '一人一個']].entries()) { m.fillStyle = '#fff6df'; m.fillText(n, 36, 104 + k * 38); m.fillStyle = '#ffd447'; m.textAlign = 'right'; m.fillText(p, 350, 104 + k * 38); m.textAlign = 'left'; }
    const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
    const menu = new THREE.Mesh(new RoundedBoxGeometry(0.06, 1.3, 1.95, 2, 0.02), [wood, wood, wood, wood, wood, wood]); menu.position.set(RW / 2 - 0.05, 2.6, barZ); g.add(menu); decor(sides[1], menu);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.17), new THREE.MeshBasicMaterial({ map: mt })); face.position.set(RW / 2 - 0.082, 2.6, barZ); face.rotation.y = -Math.PI / 2; g.add(face); decor(sides[1], face); }
  col.segs.push({ ax: r.x + barX, az: r.z + barZ - 1.6, bx: r.x + barX, bz: r.z + barZ + 1.6, r: 0.55 });
  // the way out: glass double doors in an aluminium frame with push bars, a lit EXIT sign above
  const day = new THREE.MeshBasicMaterial({ color: 0xcdeeff });
  const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), day); exitDoor.position.set(0, 1.4, RD / 2 - 0.01); exitDoor.rotation.y = Math.PI; g.add(exitDoor); decor(frontW, exitDoor);
  { const al = toon('#aeb5bf'), dz = RD / 2 - 0.05, parts: [number, number, number, number][] = [[2.8, 0.12, 0, 2.86], [0.12, 2.92, -1.36, 1.46], [0.12, 2.92, 1.36, 1.46], [0.08, 2.8, 0, 1.4]];
    for (const [w, h, x, y] of parts) { const f = new THREE.Mesh(box(w, h, 0.1), al); f.position.set(x, y, dz); g.add(f); decor(frontW, f); }
    const gl = new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.35, depthWrite: false });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 2.76), gl); p.position.set(s * 0.68, 1.4, dz - 0.01); p.rotation.y = Math.PI; g.add(p); decor(frontW, p);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8).rotateZ(Math.PI / 2), toon('#d7dde6')); bar.position.set(s * 0.6, 1.05, dz - 0.12); g.add(bar); decor(frontW, bar);
      for (const e of [-0.4, 0.4]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 6).rotateX(Math.PI / 2), toon('#d7dde6')); st.position.set(s * 0.6 + e, 1.05, dz - 0.08); g.add(st); decor(frontW, st); }
    }
    const ex = label('出口 EXIT 🏃', 1.2, 0.34, '#1f9d55', '#ffffff', 40); ex.position.set(0, 3.25, RD / 2 - 0.06); ex.rotation.y = Math.PI; g.add(ex); decor(frontW, ex);
    const exBox = new THREE.Mesh(box(1.26, 0.4, 0.08), toon('#f4f6fb')); exBox.position.set(0, 3.25, RD / 2 - 0.015); g.add(exBox); decor(frontW, exBox);
    // a fire extinguisher on its bracket by the door, and a clock above it
    const fe = new THREE.Group(); fe.position.set(2.3, 0.95, RD / 2 - 0.19); g.add(fe); decor(frontW, fe);
    fe.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 14), toon('#d8262e')));
    const capT = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d8262e')); capT.position.y = 0.25; fe.add(capT);
    const valve = new THREE.Mesh(box(0.06, 0.1, 0.06), toon('#3a3d44')); valve.position.y = 0.36; fe.add(valve);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.03, 0.36, 0), V(0.12, 0.3, 0.02), V(0.11, 0.0, 0.05), V(0.1, -0.15, 0.04)]), 10, 0.012, 6), toon('#1d2028')); fe.add(hose);
    const brk = new THREE.Mesh(box(0.12, 0.05, 0.1), toon('#3a3d44')); brk.position.set(0, 0.1, 0.1); fe.add(brk);
    const clockC = document.createElement('canvas'); clockC.width = clockC.height = 128; const cc = clockC.getContext('2d')!;
    cc.fillStyle = '#ffffff'; cc.beginPath(); cc.arc(64, 64, 62, 0, Math.PI * 2); cc.fill(); cc.fillStyle = '#1d2433'; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; cc.fillRect(64 + Math.sin(a) * 50 - 2, 64 - Math.cos(a) * 50 - 5, 4, 10); }
    cc.strokeStyle = '#1d2433'; cc.lineWidth = 6; cc.beginPath(); cc.moveTo(64, 64); cc.lineTo(64, 28); cc.moveTo(64, 64); cc.lineTo(92, 74); cc.stroke();
    const ct = new THREE.CanvasTexture(clockC); ct.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28).rotateX(Math.PI / 2), [toon('#3a3d44'), new THREE.MeshBasicMaterial({ map: ct }), toon('#3a3d44')]); clock.rotation.y = Math.PI; clock.position.set(-4.5, 4.6, RD / 2 - 0.04); g.add(clock); decor(frontW, clock); }
  const welcome = label('歡迎來到 小雞開發者大會', 8, 0.9, '#3b5bb5', '#ffffff', 80); welcome.position.set(0, 4.6, RD / 2 - 0.03); welcome.rotation.y = Math.PI; g.add(welcome); decor(frontW, welcome);
  // the registration desk inside the door, on the left: name badges laid out, a box of lanyards, a sign
  { const dx = -6.2, dz = RD / 2 - 2.6;
    add(g, new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.86, 0.8, 2, 0.04), toon('#3b5bb5')), 1.03).position.set(dx, 0.43, dz);
    const sign = label('報到處 Registration', 2.4, 0.42, '#ffffff', '#3b5bb5', 44); sign.position.set(dx, 0.55, dz + 0.405); g.add(sign);
    for (let k = 0; k < 10; k++) { const b = new THREE.Mesh(box(0.16, 0.005, 0.22), toon(k % 3 ? '#ffffff' : '#ffd447')); b.position.set(dx - 1.3 + (k % 5) * 0.3, 0.863, dz - 0.15 + Math.floor(k / 5) * 0.28); g.add(b); const strip = new THREE.Mesh(box(0.16, 0.006, 0.05), toon('#3b5bb5')); strip.position.set(b.position.x, 0.864, b.position.z - 0.08); g.add(strip); }
    const lbox = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.16, 0.3, 2, 0.02), toon('#c08d58')); lbox.position.set(dx + 1.1, 0.94, dz); g.add(lbox);
    for (let k = 0; k < 6; k++) { const ly = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 4, 12), toon('#ff7aa8')); ly.position.set(dx + 1.0 + (k % 3) * 0.08, 1.03, dz - 0.05 + Math.floor(k / 3) * 0.1); ly.rotation.x = Math.PI / 2 - 0.3; g.add(ly); }
    col.segs.push({ ax: r.x + dx - 1.6, az: r.z + dz, bx: r.x + dx + 1.6, bz: r.z + dz, r: 0.5 }); }
  col.segs.push(
    { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z - RD / 2, r: 0.4 },
    { ax: r.x - RW / 2, az: r.z + RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
    { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x - RW / 2, bz: r.z + RD / 2, r: 0.4 },
    { ax: r.x + RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
  );

  // live coding: type a snippet line by line, pause, then the next one
  paintCode = (t: number) => {
    const cycle = 14, k = Math.floor(t / cycle) % SNIPPETS.length, u = (t % cycle) / cycle;
    const lines = SNIPPETS[k], total = lines.reduce((a, l) => a + l.length + 4, 0), shown = Math.floor(Math.min(1, u / 0.75) * total);
    lc.fillStyle = '#1d2433'; lc.fillRect(0, 0, 512, 320);
    lc.fillStyle = '#2b3355'; lc.fillRect(0, 0, 512, 28);
    for (const [i, c] of ['#ff5f56', '#ffbd2e', '#27c93f'].entries()) { lc.fillStyle = c; lc.beginPath(); lc.arc(18 + i * 18, 14, 6, 0, Math.PI * 2); lc.fill(); }
    lc.font = '22px monospace'; lc.textBaseline = 'top';
    let left = shown, y = 44;
    for (const line of lines) {
      if (left <= 0) break;
      const part = line.slice(0, Math.max(0, left)); left -= line.length + 4;
      const comment = /^\s*(\/\/|#|--)/.test(line);
      lc.fillStyle = comment ? '#8b949e' : '#e6edf3';
      lc.fillText(part, 16, y);
      if (!comment) { // colour the keywords
        lc.fillStyle = '#ff7b72';
        for (const m of part.matchAll(KEYWORDS)) lc.fillText(m[0], 16 + lc.measureText(part.slice(0, m.index)).width, y);
      }
      y += 34;
    }
    if (Math.floor(t * 2) % 2) { lc.fillStyle = '#7ee787'; lc.fillRect(16, y - 34 + 4, 10, 22); } // cursor
    lcTex.needsUpdate = true;
  };

  }
  return {
    screen,
    setCaption(name, text) { drawCaption(`${name}：${text}`); captionUntil = performance.now() / 1000 + 8 + [...text].length * 0.15; },
    update(t, roomId, dt, fx, camDir, now, podiumTaken) {
      const inside = roomId === r.id;
      g.visible = inside;
      if (!inside || !built) return;
      if (t - lastPaint > 1 / 15) { lastPaint = t; paintCode(t); }
      if (roomId === "conf") spinRubies(t);
      if (dt !== undefined && fx && camDir && now !== undefined) {
        const k = Math.floor(now / SESSION) % SPEAKERS.length, u = now % SESSION;
        const podium = new THREE.Vector3(CONF_PODIUM.x - r.x, CONF_STAGE.h, CONF_PODIUM.z - r.z - 0.15);
        speakers.forEach((s2, i) => {
          const c = s2.c, wait = new THREE.Vector3(CONF_PODIUM.x - r.x - 4.2 - i * 1.1, CONF_STAGE.h, CONF_PODIUM.z - r.z - 1.2);
          const onNow = i === k && !podiumTaken;
          // in from the side (0-3 s), speak, bow (64-67 s), back to the side (67-72 s)
          const target = onNow && u < 67 ? podium : wait;
          const d = target.clone().sub(c.root.position); d.y = 0;
          const dist = d.length(), step = dt * 1.6;
          c.moving = dist > 0.05;
          if (c.moving) { c.root.position.addScaledVector(d.normalize(), Math.min(step, dist)); c.root.rotation.y = Math.atan2(d.x, d.z); }
          else c.root.rotation.y += (0 - c.root.rotation.y) * Math.min(1, dt * 4); // face the audience
          if (onNow && !c.moving && u > 3 && u < 64) {
            const line = Math.min(SPEAKERS[i].lines.length - 1, Math.floor((u - 3) / 7));
            if (line !== s2.said) {
              s2.said = line; c.say(SPEAKERS[i].lines[line]);
              if (performance.now() / 1000 > captionUntil) drawCaption(`${SPEAKERS[i].name}：${SPEAKERS[i].lines[line]}`);
              if (line === 0) c.playEmote('wave'); else if (line % 3 === 2) c.playEmote('dance');
            }
          }
          if (onNow && u >= 64 && s2.waved !== Math.floor(now / SESSION)) { s2.waved = Math.floor(now / SESSION); c.playEmote('bow'); s2.said = -1; }
          if (podiumTaken && i === k && t - s2.said > 25 && !c.moving) { s2.said = t; c.say(['加油！', '講得很好喔 👏', '大家掌聲鼓勵！'][Math.floor(Math.random() * 3)]); c.playEmote('heart'); }
          c.update(dt, t, fx, camDir);
        });
      }
      if (captionUntil && performance.now() / 1000 > captionUntil) { captionUntil = 0; drawCaption(''); }
    },
  };
}

/** the Ruby booth's table top: a big faceted red gem on a little stand (it slowly turns), a
 *  stack of "Ruby 入門" books, a bowl of gem stickers and a "Hello, Ruby!" card */
const rubyGems: THREE.Object3D[] = [];
export function spinRubies(t: number) { for (const gm of rubyGems) gm.rotation.y = t * 0.6; }
function rubyBooth(g: THREE.Group, x: number, z: number) {
  const ruby = new THREE.MeshPhongMaterial({ color: '#d1242f', shininess: 120, specular: '#ffd0d0', flatShading: true });
  // a brilliant-cut gem: a flat table, a crown of facets and a pointed pavilion
  const prof = [new THREE.Vector2(0, -0.28), new THREE.Vector2(0.26, 0.0), new THREE.Vector2(0.2, 0.1), new THREE.Vector2(0.12, 0.14), new THREE.Vector2(0, 0.14)];
  const gem = new THREE.Mesh(new THREE.LatheGeometry(prof, 8), ruby);
  const holder = new THREE.Group(); holder.position.set(x, 1.38, z); holder.add(gem); g.add(holder); rubyGems.push(holder); holder.userData.dynamic = true;
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 16), new THREE.MeshPhongMaterial({ color: '#2b2d33', shininess: 60 })); stand.position.set(x, 1.07, z); g.add(stand);
  // books, stickers and a card
  for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(box(0.3, 0.05, 0.42), toon(['#cc342d', '#ffffff', '#cc342d'][k])); b.position.set(x - 0.15, 0.95 + k * 0.05, z + 0.65); b.rotation.y = k * 0.08; g.add(b); }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.08, 16, 1, true), toon('#ffffff', { side: THREE.DoubleSide })); bowl.position.set(x - 0.1, 0.96, z - 0.7); g.add(bowl);
  for (let k = 0; k < 5; k++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), ruby); st.position.set(x - 0.1 + Math.cos(k * 1.3) * 0.07, 1.0, z - 0.7 + Math.sin(k * 1.3) * 0.07); g.add(st); }
  const card = label('Hello, Ruby!', 0.5, 0.18, '#ffffff', '#cc342d', 40); card.position.set(x + 0.5, 1.0, z - 0.3); card.rotation.y = Math.PI / 2; card.rotation.order = 'YXZ'; card.rotation.x = -0.4; g.add(card);
}
