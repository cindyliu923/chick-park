import * as THREE from 'three';
import { softCone } from './soft';
import { GATE, OBSTACLES, PLAZA, inZone, onPath, roomAt } from '../shared/constants';
import { INK, live, outline, toon } from './chick';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Colliders } from './world';

// Seasonal decorations. Which festival is on comes from today's date in Taiwan,
// so everyone sees the same thing. Everything is built in the browser: no
// downloads and no server work.

/** set every frame: are you inside a room? */
let indoors = false;

export type FestId = 'xmas' | 'newyear' | 'lunar' | 'halloween';
export interface Festival { id: FestId; name: string; greet: string; lines: string[]; wear: 'santa' | 'witch' | null }

const FESTS: Record<FestId, Festival> = {
  xmas: {
    id: 'xmas', name: '聖誕節', greet: '聖誕快樂！🎄', wear: 'santa',
    lines: ['聖誕快樂！今天有沒有收到禮物呀？', '廣場旁邊的聖誕樹好漂亮，去拍張照吧！', '雪人小雞是我堆的喔，可愛吧？', '今年你也很努力了，聖誕老公公一定知道'],
  },
  newyear: {
    id: 'newyear', name: '跨年', greet: '新年快樂！🎆', wear: null,
    lines: ['新年快樂！晚上海邊會放煙火喔！', '新的一年，也要好好照顧自己', '去年辛苦了，今年一起加油！', '許個新年願望吧，我幫你記著'],
  },
  lunar: {
    id: 'lunar', name: '春節', greet: '新年快樂，恭喜發財！🧧', wear: null,
    lines: ['恭喜發財！紅包拿來～開玩笑的啦', '新年快樂！今年也要平平安安', '過年就是要吃飽飽、睡飽飽', '看到大門的春聯了嗎？福氣都在這裡'],
  },
  halloween: {
    id: 'halloween', name: '萬聖節', greet: '不給糖就搗蛋！🎃', wear: 'witch',
    lines: ['不給糖就搗蛋！嘿嘿', '晚上的南瓜燈會發光喔，有點可怕又有點可愛', '城堡上面有蝙蝠在飛！', '你今天打扮成什麼呀？'],
  },
};

// Lunar New Year's Day for the next few years (the festival runs from a week before to the Lantern Festival)
const LUNAR_NEW_YEAR = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11'];

/** today's festival, or null. `?fest=xmas` (etc.) previews one, `?fest=none` turns them off. */
export function currentFestival(now = new Date()): Festival | null {
  const q = new URLSearchParams(location.search).get('fest');
  if (q === 'none') return null;
  if (q && q in FESTS) return FESTS[q as FestId];
  const ymd = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' }); // YYYY-MM-DD
  const [y, m, d] = ymd.split('-').map(Number);
  const day = Date.UTC(y, m - 1, d) / 86400000;
  for (const s of LUNAR_NEW_YEAR) {
    const [ly, lm, ld] = s.split('-').map(Number), l = Date.UTC(ly, lm - 1, ld) / 86400000;
    if (day >= l - 7 && day <= l + 14) return FESTS.lunar;
  }
  if (m === 12 && d >= 1 && d <= 26) return FESTS.xmas;
  if ((m === 12 && d >= 27) || (m === 1 && d <= 3)) return FESTS.newyear;
  if (m === 10 && d >= 15) return FESTS.halloween;
  return null;
}

/** somewhere near the plaza with enough open grass for something big */
function findClearing(r: number, near: { x: number; z: number }, from: number, to: number) {
  for (let d = from; d <= to; d += 1.5) for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2, x = near.x + Math.sin(a) * d, z = near.z + Math.cos(a) * d;
    if (onPath(x, z, r) || inZone(x, z, r * 0.6)) continue;
    if (OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r)) continue;
    return { x, z };
  }
  return { x: near.x + from, z: near.z };
}

const bulbCols = [0xff5a4f, 0xffd447, 0x5bd18b, 0x5b8def, 0xff8fd1];
/** one material per colour slot, shared by every bulb in that slot, so the bulbs cost a few draws, not one each */
const bulbMats = bulbCols.map((c) => new THREE.MeshBasicMaterial({ color: c }));

function banner(text: string, bg: string, fg: string) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, 768, 128);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  // shrink the lettering until it fits on the cloth, with a margin each side
  let size = 72;
  const font = (n: number) => `900 ${n}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  x.font = font(size);
  while (size > 24 && x.measureText(text).width > 768 - 72) { size -= 2; x.font = font(size); }
  x.fillText(text, 384, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  // two faces back to back, so the words read the right way round from either side
  const m = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: t });
  for (const ry of [0, Math.PI]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.07), mat); f.rotation.y = ry; f.position.z = ry ? -0.01 : 0.01; m.add(f); }
  return m;
}

/** a hanging banner across the entrance gate */
function gateBanner(scene: THREE.Scene, text: string, bg: string, fg: string) {
  const m = banner(text, bg, fg);
  m.position.set(GATE.x, 3.3, GATE.z + 0.25); scene.add(m);
  for (const s of [-1, 1]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), INK);
    rope.position.set(GATE.x + s * 3, 3.95, GATE.z + 0.25); scene.add(rope);
  }
}

export interface FestDeco { update(dt: number, t: number, night: number, cam: THREE.Vector3, me?: { x: number; z: number } | null): void }

export function buildFestival(scene: THREE.Scene, fest: Festival | null, col: Colliders, glow: THREE.Vector3[]): FestDeco {
  const updates: ((dt: number, t: number, night: number, cam: THREE.Vector3) => void)[] = [];
  if (!fest) return { update() {} };
  if (fest.id === 'xmas') christmas(scene, col, glow, updates);
  if (fest.id === 'newyear') newYear(scene, glow, updates);
  if (fest.id === 'lunar') lunar(scene, glow, updates);
  if (fest.id === 'halloween') halloween(scene, col, glow, updates);
  return { update: (dt, t, night, cam, me) => { indoors = !!me && !!roomAt(me.x, me.z, 3); for (const u of updates) u(dt, t, night, cam); } };
}

type Upd = ((dt: number, t: number, night: number, cam: THREE.Vector3) => void)[];

// ---------------------------------------------------------------------------
// Christmas: a giant tree, snow chicks, gifts, lights and gentle snow
// ---------------------------------------------------------------------------
function christmas(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[], updates: Upd) {
  const at = findClearing(4.2, { x: 0, z: 18 }, 9, 26);
  const tree = new THREE.Group(); tree.name = 'xmasTree'; tree.position.set(at.x, 0, at.z); scene.add(tree);
  // a real fir, made the way the island's other trees are: hundreds of painted sprigs of needles
  // on drooping branches, whorl above whorl, lit softly with no ink outline
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.42, 3.2, 12), new THREE.MeshLambertMaterial({ color: '#7a5236' }));
  trunk.position.y = 1.6; tree.add(trunk);
  const H0 = 1.1, H1 = 8.6, radiusAt = (y: number) => 3.7 * Math.pow(1 - (y - H0) / (H1 - H0), 1.05) + 0.12;
  {
    const cards: THREE.BufferGeometry[] = [];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = H0; y < H1; y += 0.2) {
      const R = radiusAt(y), count = Math.max(5, Math.round(R * 6.5));
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + y * 2.3 + rnd() * 0.3, len = R * (0.75 + rnd() * 0.35);
        const g = new THREE.PlaneGeometry(0.75 + R * 0.12, len, 1, 3);
        g.translate(0, len / 2, 0);
        // bend the branch down toward its tip
        const pa = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pa.count; i++) { const u = pa.getY(i) / len; pa.setZ(i, -u * u * len * 0.35); }
        g.rotateX(-Math.PI / 2 + 0.12);              // lie out flat, tipping down a little
        g.rotateZ((rnd() - 0.5) * 0.4);              // a little roll
        g.rotateY(a);
        g.translate(0, y, 0);
        // light it as one soft cone: normals point outward and up; darker deep inside and low down
        const n = g.attributes.normal as THREE.BufferAttribute, col: number[] = [];
        for (let i = 0; i < pa.count; i++) {
          const x = pa.getX(i), z = pa.getZ(i), r = Math.hypot(x, z) || 1, out = new THREE.Vector3(x / r, 0.8, z / r).normalize();
          n.setXYZ(i, out.x, out.y, out.z);
          const shade = 0.55 + Math.min(1, r / (R + 0.2)) * 0.4 + ((pa.getY(i) - H0) / (H1 - H0)) * 0.12 + (rnd() - 0.5) * 0.06;
          col.push(shade, shade, shade);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        cards.push(g);
      }
    }
    // the leader at the top
    const top = new THREE.PlaneGeometry(0.5, 1.0); top.translate(0, H1 + 0.3, 0);
    top.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3)); cards.push(top);
    const crown = new THREE.Mesh(mergeGeometries(cards), new THREE.MeshLambertMaterial({ map: firSprig(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide }));
    crown.castShadow = true; tree.add(crown);
  }
  // glass baubles hanging from the branch tips, each on a short thread
  const ballGeo = new THREE.SphereGeometry(0.17, 14, 10);
  const ballMats = ['#d8262e', '#e9b43a', '#2f5fb3', '#e86fa8', '#f4f1ea'].map((c) => new THREE.MeshPhongMaterial({ color: c, shininess: 90, specular: '#ffffff' }));
  let n = 0;
  for (let y = H0 + 0.5; y < H1 - 0.6; y += 0.62) {
    const R = radiusAt(y), count = Math.max(3, Math.round(R * 2.6));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + y * 1.7, rr = R * 0.92 - 0.1, yy = y - R * 0.3;
      const b = new THREE.Mesh(ballGeo, ballMats[n++ % ballMats.length]); b.position.set(Math.sin(a) * rr, yy - 0.2, Math.cos(a) * rr); tree.add(b);
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 3), toon('#c9a43a')); thread.position.set(b.position.x, yy - 0.06, b.position.z); tree.add(thread);
      const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), toon('#c9a43a')); capB.position.set(b.position.x, yy - 0.03 - 0.2 + 0.16, b.position.z); tree.add(capB);
    }
  }
  // a string of lights wound round the outside of the branches, twinkling at night
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 90; i++) {
    const u = i / 90, y = H0 + 0.2 + u * (H1 - H0 - 0.6), r = radiusAt(y) * 0.85, a = u * Math.PI * 11;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMats[bulbs.length % bulbMats.length]);
    b.position.set(Math.sin(a) * r, y - r * 0.3, Math.cos(a) * r); tree.add(b); bulbs.push(b);
    if (i % 4 === 0) glow.push(new THREE.Vector3(at.x + b.position.x, b.position.y, at.z + b.position.z));
  }
  // the star
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.28 : 0.65; const p = [Math.sin(a) * rr, Math.cos(a) * rr]; if (i) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]); }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), new THREE.MeshBasicMaterial({ color: 0xffd84d }));
  star.position.set(0, 9.35, -0.09); tree.add(star); glow.push(new THREE.Vector3(at.x, 9.35, at.z));
  // presents under the tree
  const giftCols = [['#ff5a4f', '#ffd447'], ['#5b8def', '#ffffff'], ['#5bd18b', '#ff5a4f'], ['#ff8fd1', '#ffffff'], ['#ffd447', '#5b8def']];
  giftCols.forEach(([box, ribbon], i) => {
    const a = (i / giftCols.length) * Math.PI * 2 + 0.4, s = 0.55 + (i % 3) * 0.15;
    const g = new THREE.Group(); g.position.set(Math.sin(a) * 3.9, s / 2, Math.cos(a) * 3.9); g.rotation.y = a; tree.add(g);
    g.add(outline(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), toon(box)), 1.05));
    const rm = toon(ribbon);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(s + 0.02, s + 0.02, 0.12), rm), new THREE.Mesh(new THREE.BoxGeometry(0.12, s + 0.02, s + 0.02), rm));
    for (const sd of [-1, 1]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 12), rm); bow.position.set(sd * 0.09, s / 2 + 0.06, 0); bow.rotation.y = Math.PI / 2; g.add(bow); }
  });
  col.circles.push({ x: at.x, z: at.z, r: 3.7 });
  // snow chicks: two snowballs with a carrot beak, a red comb and a scarf
  const snowM = toon('#ffffff'), scarf = toon('#ff5a4f');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.8;
    const p = findClearing(1.2, { x: at.x + Math.sin(a) * 7, z: at.z + Math.cos(a) * 7 }, 0, 6);
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, -p.z) + (i - 1.5) * 0.3; scene.add(g);
    const low = outline(new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), snowM), 1.04); low.position.y = 0.65; g.add(low);
    const up = outline(new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), snowM), 1.04); up.position.y = 1.65; g.add(up);
    const beak = outline(new THREE.Mesh(softCone(0.1, 0.32, 10), toon('#ff9f3d')), 1.1); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.62, 0.6); g.add(beak);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), INK); eye.position.set(s * 0.2, 1.8, 0.48); g.add(eye);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.8, 6), toon('#8a5a3b')); arm.position.set(s * 0.9, 1.0, 0); arm.rotation.z = s * 1.0; g.add(arm);
    }
    for (let k = -1; k <= 1; k++) { const c = outline(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), toon('#ff4d4d')), 1.1); c.scale.set(0.8, 1.3, 0.8); c.position.set(k * 0.12, 2.22 - Math.abs(k) * 0.04, 0); g.add(c); }
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.09, 8, 24), scarf); sc.rotation.x = Math.PI / 2; sc.position.y = 1.25; g.add(sc);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.06), scarf); tail.position.set(0.25, 1.05, 0.42); tail.rotation.z = 0.2; g.add(tail);
    col.circles.push({ x: p.x, z: p.z, r: 0.8 });
  }
  // a garland of lights round the plaza lamps
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, r = PLAZA.r + 0.8, sag = Math.abs(Math.sin(a * 6)) * 0.5;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), bulbMats[bulbs.length % bulbMats.length]);
    b.position.set(Math.sin(a) * r, 2.75 - sag, Math.cos(a) * r); scene.add(b); bulbs.push(b);
    if (i % 3 === 0) glow.push(b.position.clone());
  }
  gateBanner(scene, 'Merry Christmas 聖誕快樂', '#e8333c', '#ffffff');
  // wreaths on the gate pillars
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.18, 10, 24), toon('#2f9e5b')); w.position.set(GATE.x + s * 5, 3.3, GATE.z + 1.15); scene.add(outline(w, 1.05));
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), toon('#e8333c')); bow.position.set(GATE.x + s * 5, 2.8, GATE.z + 1.3); scene.add(bow);
  }
  snow(scene, updates);
  // twinkle
  updates.push((_dt, t) => {
    bulbMats.forEach((m, k) => m.color.setHex(bulbCols[(k + Math.floor(t * 1.5)) % bulbCols.length]));
    star.rotation.y = Math.sin(t * 0.8) * 0.3;
  });
}

/** soft snow falling in a box that follows the camera */
function snow(scene: THREE.Scene, updates: Upd) {
  const N = 1400, W = 70, H = 30;
  const pos = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * W; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * W; speed[i] = 0.8 + Math.random() * 0.8; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flake = document.createElement('canvas'); flake.width = flake.height = 32;
  const x = flake.getContext('2d')!, grd = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = grd; x.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: new THREE.CanvasTexture(flake), transparent: true, depthWrite: false, opacity: 0.9 }));
  pts.frustumCulled = false; scene.add(pts);
  updates.push((dt, t, _night, cam) => {
    pts.visible = !indoors && !roomAt(cam.x, cam.z, 3); // no snow indoors
    if (!pts.visible) return;
    // every flake stays within half a box of the camera, wrapping round as you move or turn,
    // so there is snow in every direction
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - speed[i] * dt;
      if (y < 0) y += H;
      pos[i * 3 + 1] = y;
      let x = pos[i * 3] + Math.sin(t * 0.7 + i) * dt * 0.3, z = pos[i * 3 + 2];
      if (x - cam.x > W / 2) x -= W; else if (x - cam.x < -W / 2) x += W;
      if (z - cam.z > W / 2) z -= W; else if (z - cam.z < -W / 2) z += W;
      // a big jump (a teleport): spread the flakes round the new spot
      if (Math.abs(x - cam.x) > W || Math.abs(z - cam.z) > W) { x = cam.x + (Math.random() - 0.5) * W; z = cam.z + (Math.random() - 0.5) * W; }
      pos[i * 3] = x; pos[i * 3 + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

// ---------------------------------------------------------------------------
// New Year: a banner and fireworks over the sea every evening
// ---------------------------------------------------------------------------
function newYear(scene: THREE.Scene, _glow: THREE.Vector3[], updates: Upd) {
  const y = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' }).slice(0, 4);
  const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' }).slice(5, 7);
  gateBanner(scene, `Happy ${month === '12' ? Number(y) + 1 : y} 新年快樂`, '#2a1f5c', '#ffd447');
  fireworks(scene, updates);
}

function fireworks(scene: THREE.Scene, updates: Upd) {
  const P = 90;
  const bursts = Array.from({ length: 6 }, () => {
    const pos = new Float32Array(P * 3), vel = new Float32Array(P * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.9, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; scene.add(pts);
    return { pts, pos, vel, mat, age: 99, wait: Math.random() * 3 };
  });
  updates.push((dt, _t, night, cam) => {
    for (const b of bursts) {
      b.age += dt;
      if (b.age > 2.6) {
        b.pts.visible = false;
        if (night < 0.5) continue;
        b.wait -= dt;
        if (b.wait > 0) continue;
        // burst somewhere over the sea, in front of wherever you are looking from
        const a = Math.atan2(cam.x, cam.z) + (Math.random() - 0.5) * 1.6, r = 120 + Math.random() * 40;
        const cx = Math.sin(a) * r, cy = 32 + Math.random() * 18, cz = Math.cos(a) * r;
        b.mat.color.setHSL(Math.random(), 0.9, 0.65);
        for (let i = 0; i < P; i++) {
          const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), sp = 9 + Math.random() * 3;
          b.pos.set([cx, cy, cz], i * 3);
          b.vel.set([s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp], i * 3);
        }
        b.age = 0; b.wait = 0.6 + Math.random() * 2.4; b.pts.visible = true;
      }
      if (!b.pts.visible) continue;
      for (let i = 0; i < P * 3; i += 3) {
        b.vel[i + 1] -= 6 * dt; b.vel[i] *= 0.985; b.vel[i + 1] *= 0.985; b.vel[i + 2] *= 0.985;
        b.pos[i] += b.vel[i] * dt; b.pos[i + 1] += b.vel[i + 1] * dt; b.pos[i + 2] += b.vel[i + 2] * dt;
      }
      b.mat.opacity = Math.max(0, 1 - b.age / 2.6);
      b.pts.geometry.attributes.position.needsUpdate = true;
    }
  });
}

// ---------------------------------------------------------------------------
// Lunar New Year: red lanterns down the main street and round the plaza, couplets on the gate
// ---------------------------------------------------------------------------
function lantern() {
  const g = new THREE.Group();
  const body = outline(new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshToonMaterial({ color: 0xe8333c, emissive: 0x5a0a0a })), 1.05);
  body.scale.y = 0.8; g.add(body);
  const gold = toon('#ffc93c');
  for (const y of [-0.34, 0.34]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 14), gold); c.position.y = y; g.add(c); }
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.1, 0.4, 8), gold); tassel.position.y = -0.58; g.add(tassel);
  return { g, mat: body.material as THREE.MeshToonMaterial };
}

function lunar(scene: THREE.Scene, glow: THREE.Vector3[], updates: Upd) {
  const mats: THREE.MeshToonMaterial[] = [];
  const spots: [number, number, number][] = [];
  for (let z = 32; z >= 12; z -= 5) spots.push([-3.7, z, 2.6], [3.7, z, 2.6]);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + Math.PI / 12; spots.push([Math.sin(a) * (PLAZA.r + 0.8), Math.cos(a) * (PLAZA.r + 0.8), 2.6]); }
  for (const [x, z, y] of spots) {
    const l = lantern(); l.g.position.set(x, y, z); scene.add(l.g); mats.push(live(l.mat)); glow.push(new THREE.Vector3(x, y, z));
  }
  gateBanner(scene, '新年快樂 恭喜發財', '#e8333c', '#ffd447');
  // couplets down the gate pillars and a 福 on each
  const couplet = (text: string) => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 512;
    const x = c.getContext('2d')!; x.fillStyle = '#e8333c'; x.fillRect(0, 0, 96, 512);
    x.fillStyle = '#ffd447'; x.font = '900 64px "Noto Sans TC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    [...text].forEach((ch, i) => x.fillText(ch, 48, 56 + i * 100));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.9), new THREE.MeshBasicMaterial({ map: t }));
  };
  [['春滿乾坤福', -1], ['福臨小雞園', 1]].forEach(([text, s]) => {
    const m = couplet(text as string); m.position.set(GATE.x + (s as number) * 5, 2.6, GATE.z + 1.32); scene.add(m);
  });
  updates.push((_dt, t, night) => { mats.forEach((m, i) => m.emissive.setRGB(0.25 + night * 0.6 + Math.sin(t * 2 + i) * 0.04, 0.03 + night * 0.12, 0.02)); });
}

// ---------------------------------------------------------------------------
// Halloween: jack-o'-lanterns that glow after dark, and bats round the castle
// ---------------------------------------------------------------------------
function halloween(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[], updates: Upd) {
  const faces: THREE.MeshBasicMaterial[] = [];
  const spots: [number, number][] = [];
  for (let z = 30; z >= 14; z -= 4) spots.push([-4.4, z], [4.4, z]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; spots.push([Math.sin(a) * (PLAZA.r + 1.6), Math.cos(a) * (PLAZA.r + 1.6)]); }
  for (const [x, z] of spots) {
    if (onPath(x, z, 0.3) || OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.6)) continue;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); scene.add(g);
    const p = outline(new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), toon('#ff8a1c')), 1.05); p.scale.set(1.15, 0.85, 1.15); p.position.y = 0.42; g.add(p);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.22, 8), toon('#4f7a2a')); stem.position.y = 0.88; g.add(stem);
    const face = new THREE.MeshBasicMaterial({ color: 0x2b1d14 }); faces.push(face);
    for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.CircleGeometry(0.1, 3), face); eye.position.set(s * 0.18, 0.52, 0.56); eye.rotation.z = Math.PI / 2; g.add(eye); }
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16, Math.PI, Math.PI), face); mouth.position.set(0, 0.34, 0.565); g.add(mouth);
    col.circles.push({ x, z, r: 0.55 }); glow.push(new THREE.Vector3(x, 0.5, z));
  }
  gateBanner(scene, 'Happy Halloween 萬聖節快樂', '#3a2f4a', '#ff8a1c');
  // bats
  const batM = toon('#2b2433');
  const bats = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), batM));
    const wings = [-1, 1].map((s) => { const w = new THREE.Mesh(softCone(0.35, 0.7, 3), batM); w.rotation.z = s * Math.PI / 2; w.position.x = s * 0.4; w.scale.z = 0.2; g.add(w); return w; });
    scene.add(g);
    return { g, wings, ph: i * 0.9, r: 9 + (i % 3) * 3, h: 14 + (i % 4) * 2 };
  });
  updates.push((_dt, t, night) => {
    for (const f of faces) f.color.setRGB(0.17 + night * 0.83, 0.11 + night * 0.7, 0.08 + night * 0.1);
    for (const b of bats) {
      const a = t * 0.5 + b.ph;
      b.g.position.set(Math.sin(a) * b.r, b.h + Math.sin(t * 2 + b.ph) * 0.8, -21 + Math.cos(a) * b.r);
      b.g.rotation.y = a + Math.PI / 2;
      b.wings.forEach((w, k) => { w.rotation.x = Math.sin(t * 14 + b.ph) * 0.8 * (k ? 1 : -1); });
    }
  });
}

/** a painted sprig of fir: a twig with rows of needles, darker at the base, fresh green at the tips */
function firSprig() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!;
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.lineCap = 'round';
  const twig = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    g.strokeStyle = '#5b4630'; g.lineWidth = w * 0.25; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    const len = Math.hypot(x1 - x0, y1 - y0), steps = Math.floor(len / 3);
    for (let i = 0; i < steps; i++) {
      const u = i / steps, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, nl = w * (1 - u * 0.45);
      const shade = ['#1f5a34', '#256b3c', '#2e7a45', '#3d8d4f', '#5aa65e'][Math.min(4, Math.floor(u * 3 + rnd() * 2))];
      g.strokeStyle = shade; g.lineWidth = 2.2;
      const dir = Math.atan2(y1 - y0, x1 - x0);
      for (const sd of [-1, 1]) {
        const an = dir + sd * (0.9 + rnd() * 0.35);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * nl, y + Math.sin(an) * nl); g.stroke();
      }
    }
  };
  // the main twig runs up the card (from the trunk end at the bottom), with side shoots
  twig(64, 254, 64, 8, 26);
  for (let k = 0; k < 6; k++) {
    const y = 220 - k * 34, sd = k % 2 ? 1 : -1;
    twig(64, y, 64 + sd * (34 - k * 3), y - 40, 16);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
