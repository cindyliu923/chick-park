import * as THREE from 'three';
import { CONF, CONF_HALL, CONF_PODIUM, CONF_SCREEN, CONF_SEATS } from '../shared/constants';
import { INK, outline, toon } from './chick';
import { FONT } from './fx';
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
  ['-- 最受歡迎的飲料', 'SELECT drink, COUNT(*) AS cups', 'FROM orders', 'GROUP BY drink', 'ORDER BY cups DESC;'],
];
const KEYWORDS = /\b(function|return|const|for|of|await|in|SELECT|FROM|GROUP|BY|ORDER|DESC|AS|COUNT)\b/g;

export interface Conference {
  /** the slide screen: the shared whiteboard is attached to it */
  screen: THREE.Mesh;
  /** show what the speaker says under the slides */
  setCaption(name: string, text: string): void;
  update(t: number, roomId: string | null): void;
}

export function buildConference(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Conference {
  // ---- the building on the island (faces the castle, to the south) ----
  const b = new THREE.Group(); b.position.set(CONF.x, 0, CONF.z); scene.add(b);
  const { w: W, d: D, h: H } = CONF;
  add(b, new THREE.Mesh(box(W, H, D), toon('#f3f5fb')), 1.01, true).position.y = H / 2;
  // a big glass front, a curved roof line and the event banner
  const glass = new THREE.MeshToonMaterial({ color: 0x9fd3f5, emissive: 0x112233 });
  const front = new THREE.Mesh(box(W - 3, H - 3, 0.1), glass); front.position.set(0, (H - 3) / 2 + 0.2, D / 2 + 0.03); b.add(front);
  for (let k = -3; k <= 3; k++) { const m = new THREE.Mesh(box(0.08, H - 3, 0.14), INK); m.position.set(k * ((W - 3) / 7), (H - 3) / 2 + 0.2, D / 2 + 0.06); b.add(m); }
  add(b, new THREE.Mesh(box(W + 0.6, 0.6, D + 0.6), toon('#5b8def')), 1.02).position.y = H;
  const sign = label('小雞開發者大會 Chick Dev Conf', 12, 1.2, '#ffffff', '#3b5bb5', 96); sign.position.set(0, H - 1.1, D / 2 + 0.08); b.add(sign);
  const code = label('{ 啾 } </> console.log("hi")', 7, 0.7, '#1d2433', '#7ee787', 60); code.position.set(0, H - 2.2, D / 2 + 0.08); b.add(code);
  const doors = new THREE.Mesh(box(3.2, 2.7, 0.14), new THREE.MeshToonMaterial({ color: 0xcdeeff, emissive: 0x223344 })); doors.position.set(0, 1.35, D / 2 + 0.08); b.add(doors);
  // flags along the approach
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
    const x = s * (3 + k * 2.6), z = D / 2 + 3;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6), INK); pole.position.set(x, 1.8, z); b.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.6), toon(['#ff8a3c', '#5bd18b'][k], { side: THREE.DoubleSide })); flag.position.set(x + 0.42, 2.7, z); b.add(flag);
    col.circles.push({ x: CONF.x + x, z: CONF.z + z, r: 0.15 });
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
  const BOOTHS: [string, string, string][] = [['TypeScript', '#3178c6', '#ffffff'], ['Python', '#ffd447', '#3b5bb5'], ['Rust', '#e8743b', '#ffffff'], ['Go', '#5bc8e8', '#1d2433'], ['Web 3D', '#9b6bff', '#ffffff']];
  BOOTHS.forEach(([name, bg, fg], i) => {
    const z = -RD / 2 + 7 + i * 3.4, x = -RW / 2 + 0.8;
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
    update(t, roomId) {
      const inside = roomId === r.id;
      g.visible = inside;
      if (!inside) return;
      if (t - lastPaint > 1 / 15) { lastPaint = t; paintCode(t); }
      if (captionUntil && performance.now() / 1000 > captionUntil) { captionUntil = 0; drawCaption(''); }
    },
  };
}
