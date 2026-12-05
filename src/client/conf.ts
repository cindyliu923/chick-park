import * as THREE from 'three';
import { CONF, CONF_HALL, CONF_PODIUM, CONF_SCREEN, CONF_SEATS } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import { cutaway, decor } from './town';
import type { Colliders } from './world';

// 小雞開發者大會: a programming conference. The building on the island, and inside it
// a big hall with a stage, a podium, a shared slide screen (a whiteboard the speaker
// draws on), a live-coding screen, rows of seats, booths and a coffee bar.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0, shadow = false): T {
  if (ol) outline(m, ol);
  m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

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
  // carpet floor, walls (cut away when they block the camera), a ceiling seen only from below
  const carpet = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#3b4a7a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#44558a'; for (let i = 0; i < 64; i += 8) x.fillRect(i, 0, 3, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(RW / 2, RD / 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const floor = new THREE.Mesh(box(RW + 1, 0.4, RD + 1), [toon('#2b3355'), toon('#2b3355'), new THREE.MeshToonMaterial({ map: carpet }), toon('#2b3355'), toon('#2b3355'), toon('#2b3355')]);
  floor.position.y = -0.2; g.add(floor);
  const wallM = toon('#f6f7fb');
  const back = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); back.position.set(0, HH / 2, -RD / 2 - 0.25);
  const frontW = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); frontW.position.set(0, HH / 2, RD / 2 + 0.25);
  const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, HH, RD + 1), wallM)); w.position.set(s * (RW / 2 + 0.25), HH / 2, 0); return w; });
  for (const w of [back, frontW, ...sides]) cutaway(w);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), toon('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = HH; g.add(ceil);
  const lightM = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  for (let i = -2; i <= 2; i++) for (const lx of [-8, 0, 8]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.4), lightM); l.rotation.x = Math.PI / 2; l.position.set(lx, HH - 0.05, i * 4.4); g.add(l); }
  // the stage across the back, with the slide screen above it
  const stage = add(g, new THREE.Mesh(box(RW - 4, 0.12, 5.6), toon('#2b2f45')), 1.01); stage.position.set(0, 0.06, -RD / 2 + 2.8);
  const edge = new THREE.Mesh(box(RW - 4, 0.04, 0.12), new THREE.MeshBasicMaterial({ color: 0x7ee787 })); edge.position.set(0, 0.13, -RD / 2 + 5.6); g.add(edge);
  const screen = add(g, new THREE.Mesh(box(10.2, 6.05, 0.1), toon('#ffffff')), 1.01);
  screen.position.set(CONF_SCREEN.x - r.x, 3.9, CONF_SCREEN.z - r.z); decor(back, screen);
  // what the speaker says, under the slides
  const capCanvas = document.createElement('canvas'); capCanvas.width = 1024; capCanvas.height = 96;
  const cap = capCanvas.getContext('2d')!, capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
  const capMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 0.95), new THREE.MeshBasicMaterial({ map: capTex, transparent: true }));
  capMesh.position.set(CONF_SCREEN.x - r.x, 0.75 + 0.15, CONF_SCREEN.z - r.z + 0.08); g.add(capMesh); decor(back, capMesh);
  const drawCaption = (text: string) => {
    cap.clearRect(0, 0, 1024, 96);
    if (!text) { capTex.needsUpdate = true; return; }
    cap.fillStyle = 'rgba(20,24,40,0.85)'; cap.fillRect(0, 0, 1024, 96);
    cap.fillStyle = '#ffffff'; cap.font = `900 44px ${FONT}`; cap.textAlign = 'center'; cap.textBaseline = 'middle';
    cap.fillText(text, 512, 50, 990);
    capTex.needsUpdate = true;
  };
  drawCaption('');
  let captionUntil = 0;
  // the live-coding screen, angled toward the audience
  const lcCanvas = document.createElement('canvas'); lcCanvas.width = 512; lcCanvas.height = 320;
  const lc = lcCanvas.getContext('2d')!, lcTex = new THREE.CanvasTexture(lcCanvas); lcTex.colorSpace = THREE.SRGBColorSpace;
  const lcMesh = add(g, new THREE.Mesh(box(4.2, 2.6, 0.1), [toon('#1d2433'), toon('#1d2433'), toon('#1d2433'), toon('#1d2433'), new THREE.MeshBasicMaterial({ map: lcTex }), toon('#1d2433')]), 1.02);
  lcMesh.position.set(RW / 2 - 3.2, 3.3, -RD / 2 + 1.4); lcMesh.rotation.y = -0.45; decor(back, lcMesh);
  const lcTitle = label('Live Coding', 2.4, 0.45, '#7ee787', '#1d2433', 44); lcTitle.position.set(RW / 2 - 3.2, 4.95, -RD / 2 + 1.38); lcTitle.rotation.y = -0.45; g.add(lcTitle); decor(back, lcTitle);
  // the podium, on the stage to the left of the screen
  const pod = new THREE.Group(); pod.position.set(CONF_PODIUM.x - r.x, 0.12, CONF_PODIUM.z - r.z - 0.9); g.add(pod);
  add(pod, new THREE.Mesh(box(1.3, 1.15, 0.7), toon('#5b8def')), 1.03).position.y = 0.58;
  const podTop = add(pod, new THREE.Mesh(box(1.4, 0.08, 0.8), toon('#ffffff')), 1.03); podTop.position.y = 1.18; podTop.rotation.x = -0.25;
  const podSign = label('</> 啾', 1.0, 0.45, '#ffffff', '#3b5bb5', 50); podSign.position.set(0, 0.7, 0.36); pod.add(podSign);
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), INK); mic.position.set(0.3, 1.45, 0.1); mic.rotation.x = 0.5; pod.add(mic);
  col.circles.push({ x: CONF_PODIUM.x, z: CONF_PODIUM.z - 0.9, r: 0.7 });
  // the guest speakers wait at the side of the stage until it's their turn
  const speakers = SPEAKERS.map((sp, i) => {
    const c = new Chick({ species: sp.species, style: 'mochi', color: sp.color, acc: sp.acc, name: sp.name, npc: true });
    c.root.position.set(CONF_PODIUM.x - r.x - 4.2 - i * 1.1, 0.12, CONF_PODIUM.z - r.z - 1.2); g.add(c.root);
    return { c, said: -1, waved: -1 };
  });
  // rows of seats facing the stage
  const seatM = toon('#ff8a3c'), legM = toon('#3a3a40');
  for (const s of CONF_SEATS) {
    const c = new THREE.Group(); c.position.set(s.x - r.x, 0, s.z - r.z); g.add(c);
    add(c, new THREE.Mesh(box(0.8, 0.12, 0.8), seatM), 1.04).position.y = 0.42;
    add(c, new THREE.Mesh(box(0.8, 0.75, 0.12), seatM), 1.04).position.set(0, 0.8, 0.4);
    const leg = new THREE.Mesh(box(0.1, 0.4, 0.1), legM); leg.position.y = 0.2; c.add(leg);
    col.circles.push({ x: s.x, z: s.z + 0.35, r: 0.3 });
  }
  // booths down the left wall: one per language or tool, each with a poster and a little table
  const BOOTHS: [string, string, string][] = [['Ruby 💎', '#cc342d', '#ffffff'], ['TypeScript', '#3178c6', '#ffffff'], ['Python', '#ffd447', '#3b5bb5'], ['Rust', '#e8743b', '#ffffff'], ['Go', '#5bc8e8', '#1d2433'], ['Web 3D', '#9b6bff', '#ffffff']];
  BOOTHS.forEach(([name, bg, fg], i) => {
    const z = -RD / 2 + 5.5 + i * 2.9, x = -RW / 2 + 0.8;
    if (i === 0) rubyBooth(g, x + 0.4, z);
    const poster = label(name, 2.2, 1.0, bg, fg, 80); poster.position.set(-RW / 2 + 0.03, 2.4, z); poster.rotation.y = Math.PI / 2; g.add(poster); decor(sides[0], poster);
    add(g, new THREE.Mesh(box(1.0, 0.9, 2.2), toon('#ffffff')), 1.03).position.set(x + 0.4, 0.45, z);
    const cloth = new THREE.Mesh(box(1.02, 0.35, 2.22), toon(bg)); cloth.position.set(x + 0.4, 0.75, z); g.add(cloth);
    for (let k = 0; k < 3; k++) { const sticker = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), toon(['#ffffff', bg, '#ffd447'][k])); sticker.position.set(x + 0.4, 0.92, z - 0.6 + k * 0.6); g.add(sticker); }
    col.segs.push({ ax: r.x + x + 0.4, az: r.z + z - 1.1, bx: r.x + x + 0.4, bz: r.z + z + 1.1, r: 0.6 });
  });
  // the coffee bar by the entrance, on the right
  const barX = RW / 2 - 1.2, barZ = RD / 2 - 4.6;
  add(g, new THREE.Mesh(box(1.0, 1.05, 3.2), toon('#a8784a')), 1.03).position.set(barX, 0.53, barZ);
  add(g, new THREE.Mesh(box(1.1, 0.08, 3.3), toon('#fffaf0'))).position.set(barX, 1.09, barZ);
  const machine = add(g, new THREE.Mesh(box(0.6, 0.7, 0.5), toon('#3a3a40')), 1.05); machine.position.set(barX, 1.48, barZ - 0.9);
  const barSign = label('咖啡吧 ☕', 2.0, 0.5, '#fff6df', '#4a3426', 52); barSign.position.set(RW / 2 - 0.03, 2.6, barZ); barSign.rotation.y = -Math.PI / 2; g.add(barSign); decor(sides[1], barSign);
  col.segs.push({ ax: r.x + barX, az: r.z + barZ - 1.6, bx: r.x + barX, bz: r.z + barZ + 1.6, r: 0.55 });
  // the welcome banner over the entrance, and the way out
  const day = new THREE.MeshBasicMaterial({ color: 0xcdeeff });
  const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), day); exitDoor.position.set(0, 1.4, RD / 2 - 0.01); exitDoor.rotation.y = Math.PI; g.add(exitDoor); decor(frontW, exitDoor);
  const welcome = label('歡迎來到 小雞開發者大會', 8, 0.9, '#3b5bb5', '#ffffff', 80); welcome.position.set(0, 4.6, RD / 2 - 0.03); welcome.rotation.y = Math.PI; g.add(welcome); decor(frontW, welcome);
  col.segs.push(
    { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z - RD / 2, r: 0.4 },
    { ax: r.x - RW / 2, az: r.z + RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
    { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x - RW / 2, bz: r.z + RD / 2, r: 0.4 },
    { ax: r.x + RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
  );

  // live coding: type a snippet line by line, pause, then the next one
  let lastPaint = 0;
  const paintCode = (t: number) => {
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

  return {
    screen,
    setCaption(name, text) { drawCaption(`${name}：${text}`); captionUntil = performance.now() / 1000 + 8 + [...text].length * 0.15; },
    update(t, roomId, dt, fx, camDir, now, podiumTaken) {
      const inside = roomId === r.id;
      g.visible = inside;
      if (!inside) return;
      if (t - lastPaint > 1 / 15) { lastPaint = t; paintCode(t); }
      if (roomId === "conf") spinRubies(t);
      if (dt !== undefined && fx && camDir && now !== undefined) {
        const k = Math.floor(now / SESSION) % SPEAKERS.length, u = now % SESSION;
        const podium = new THREE.Vector3(CONF_PODIUM.x - r.x, 0.12, CONF_PODIUM.z - r.z - 0.15);
        speakers.forEach((s2, i) => {
          const c = s2.c, wait = new THREE.Vector3(CONF_PODIUM.x - r.x - 4.2 - i * 1.1, 0.12, CONF_PODIUM.z - r.z - 1.2);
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
  const holder = new THREE.Group(); holder.position.set(x, 1.38, z); holder.add(gem); g.add(holder); rubyGems.push(holder);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 16), new THREE.MeshPhongMaterial({ color: '#2b2d33', shininess: 60 })); stand.position.set(x, 1.07, z); g.add(stand);
  // books, stickers and a card
  for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(box(0.3, 0.05, 0.42), toon(['#cc342d', '#ffffff', '#cc342d'][k])); b.position.set(x - 0.15, 0.95 + k * 0.05, z + 0.65); b.rotation.y = k * 0.08; g.add(b); }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.08, 16, 1, true), toon('#ffffff', { side: THREE.DoubleSide })); bowl.position.set(x - 0.1, 0.96, z - 0.7); g.add(bowl);
  for (let k = 0; k < 5; k++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), ruby); st.position.set(x - 0.1 + Math.cos(k * 1.3) * 0.07, 1.0, z - 0.7 + Math.sin(k * 1.3) * 0.07); g.add(st); }
  const card = label('Hello, Ruby!', 0.5, 0.18, '#ffffff', '#cc342d', 40); card.position.set(x + 0.5, 1.0, z - 0.3); card.rotation.y = Math.PI / 2; card.rotation.order = 'YXZ'; card.rotation.x = -0.4; g.add(card);
}
