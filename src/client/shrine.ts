import * as THREE from 'three';
import { ITEMS, SHRINE, SHRINE_OMIKUJI, SHRINE_PRAY, ZONES } from '../shared/constants';
import { outline, toon } from './chick';
import { FONT } from './fx';
import type { Colliders } from './world';

// 啾啾神社: torii tunnel, stone lanterns, sakura, a small hall with a bell,
// an omikuji stand and an ema rack.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0): T {
  if (ol) outline(m, ol);
  m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function torii(scale = 1, plaque = false) {
  const g = new THREE.Group();
  const vermilion = toon('#e8473f'), black = toon('#3b2a20');
  for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.4, 12), vermilion), 1.06).position.set(s * 1.5, 1.7, 0);
  const kasagi = add(g, new THREE.Mesh(box(4.2, 0.28, 0.4), black), 1.04); kasagi.position.y = 3.55;
  for (const s of [-1, 1]) { const tip = add(g, new THREE.Mesh(box(0.5, 0.2, 0.4), black)); tip.position.set(s * 2.15, 3.62, 0); tip.rotation.z = s * 0.25; }
  add(g, new THREE.Mesh(box(3.8, 0.22, 0.3), vermilion), 1.04).position.y = 3.2;
  add(g, new THREE.Mesh(box(3.4, 0.18, 0.22), vermilion), 1.04).position.y = 2.75;
  if (plaque) {
    // the name plaque hangs in the middle, across both beams, readable from either side
    const board = add(g, new THREE.Mesh(box(0.62, 0.95, 0.08), toon('#3b2a20')), 1.05); board.position.set(0, 3.02, 0);
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.87), new THREE.MeshBasicMaterial({ map: plaqueTexture() })); p.position.set(0, 3.02, s * 0.045); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  }
  g.scale.setScalar(scale);
  return g;
}

let plaqueTex: THREE.Texture | null = null;
function plaqueTexture() {
  if (plaqueTex) return plaqueTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 204;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3b2a20'; x.fillRect(0, 0, 128, 204);
  x.strokeStyle = '#ffd447'; x.lineWidth = 7; x.strokeRect(5, 5, 118, 194);
  x.fillStyle = '#ffd447'; x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  ['啾', '啾', '神', '社'].forEach((ch, i) => x.fillText(ch, 64, 32 + i * 46));
  plaqueTex = new THREE.CanvasTexture(c); plaqueTex.colorSpace = THREE.SRGBColorSpace;
  return plaqueTex;
}

function stoneLantern() {
  const g = new THREE.Group(), stone = toon('#c9c4ba');
  add(g, new THREE.Mesh(box(0.6, 0.2, 0.6), stone), 1.05).position.y = 0.1;
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.8, 8), stone), 1.05).position.y = 0.6;
  add(g, new THREE.Mesh(box(0.55, 0.45, 0.55), toon('#fff1c8')), 1.05).position.y = 1.2;
  add(g, new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.4, 4), stone), 1.05).position.y = 1.62;
  return g;
}

export function buildShrine(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const solid = (x: number, z: number, r: number) => col.circles.push({ x, z, r });
  const wallSeg = (ax: number, az: number, bx: number, bz: number, r: number) => col.segs.push({ ax, az, bx, bz, r });

  // gravel courtyard
  const zone = ZONES.find((z) => z.id === 'shrine')!;
  const yard = new THREE.Mesh(new THREE.CircleGeometry(zone.r, 48), toon(zone.floor));
  yard.rotation.x = -Math.PI / 2; yard.position.set(zone.x, 0.012, zone.z); yard.receiveShadow = true; scene.add(yard);

  // torii tunnel along the approach (from the carousel side)
  const from = new THREE.Vector2(-27.5, -31), to = new THREE.Vector2(-30, -45);
  const dir = to.clone().sub(from), ry = Math.atan2(dir.x, dir.y);
  for (let i = 0; i < 6; i++) {
    const p = from.clone().lerp(to, i / 5);
    const t = torii(i === 5 ? 1.25 : 0.9, i === 0 || i === 5);
    t.position.set(p.x, 0, p.y); t.rotation.y = ry;
    scene.add(t);
    const s = (i === 5 ? 1.25 : 0.9) * 1.5, c = Math.cos(ry), sn = Math.sin(ry);
    solid(p.x + s * c, p.y - s * sn, 0.25); solid(p.x - s * c, p.y + s * sn, 0.25);
  }
  // stone lanterns line the last stretch, and sakura frame the yard
  for (const [x, z] of [[-32.6, -47.5], [-27.4, -47.5], [-33.5, -51], [-26.5, -51]]) {
    const l = stoneLantern(); l.position.set(x, 0, z); scene.add(l); solid(x, z, 0.4);
    glow.push(new THREE.Vector3(x, 1.2, z));
  }
  const pink = [toon('#ffc2d6'), toon('#ffd6e4')], trunk = toon('#8a5a3b');
  for (const [x, z, s] of [[-39, -50, 1.4], [-21, -50, 1.3], [-38, -59, 1.2], [-22, -59, 1.3], [-36, -43, 1.1], [-24, -43, 1.0]]) {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.1, 8), trunk), 1.1).position.y = 0.55;
    for (const [px, py, pz, r] of [[0, 1.6, 0, 0.8], [0.45, 1.35, 0.2, 0.55], [-0.4, 1.4, -0.15, 0.6], [0.1, 2.0, -0.2, 0.5]]) {
      add(g, new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), pink[(px > 0 ? 1 : 0)]), 1.05).position.set(px, py, pz);
    }
    g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); solid(x, z, 0.3 * s);
  }

  // the hall (faces south, toward the approach)
  {
    const g = new THREE.Group();
    const wood = toon('#e8473f'), white = toon('#fff8ee'), roof = toon('#4f6b5a'), base = toon('#c9c4ba');
    add(g, new THREE.Mesh(box(6.4, 0.5, 4.6), base), 1.02).position.set(0, 0.25, -1.6);
    for (const [x, z] of [[-2.8, 0.3], [2.8, 0.3], [-2.8, -3.5], [2.8, -3.5], [-0.95, 0.3], [0.95, 0.3]]) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 10), wood), 1.08).position.set(x, 1.8, z);
    }
    add(g, new THREE.Mesh(box(5.6, 2.4, 0.15), white)).position.set(0, 1.7, -3.4);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.15, 2.4, 3.6), white)).position.set(s * 2.75, 1.7, -1.6);
    // sweeping roof: two tilted slabs plus a ridge
    for (const s of [-1, 1]) {
      const slab = add(g, new THREE.Mesh(box(7.6, 0.22, 3.4), roof), 1.03);
      slab.position.set(0, 3.55, -1.6 + s * 1.25); slab.rotation.x = s * 0.42;
    }
    add(g, new THREE.Mesh(box(7.8, 0.3, 0.35), toon('#3b2a20')), 1.03).position.set(0, 4.2, -1.6);
    // bell rope and offering box
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), toon('#ffd447')), 1.08).position.set(0, 2.8, 0.25);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), toon('#e8473f')); rope.position.set(0, 1.6, 0.3); g.add(rope);
    for (let i = 0; i < 3; i++) { const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), toon(['#ffffff', '#e8473f', '#5b8def'][i])); tassel.position.set(-0.12 + i * 0.12, 0.6, 0.3); g.add(tassel); }
    const sbox = add(g, new THREE.Mesh(box(1.6, 0.8, 0.8), toon('#a8784a')), 1.04); sbox.position.set(0, 0.4, 1.0);
    for (let i = -3; i <= 3; i++) { const slat = new THREE.Mesh(box(0.06, 0.04, 0.8), toon('#5a3b24')); slat.position.set(i * 0.2, 0.82, 1.0); g.add(slat); }
    // a wide name board hanging just under the front eave, above the bell
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d')!; x.fillStyle = '#3b2a20'; x.fillRect(0, 0, 512, 128);
    x.strokeStyle = '#ffd447'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 116);
    x.fillStyle = '#ffd447'; x.font = `900 84px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('啾啾神社', 256, 68, 470);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const nameBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: tex }));
    nameBoard.position.set(0, 2.62, 1.12); g.add(nameBoard);
    g.position.set(SHRINE.x, 0, SHRINE.z - 1.0);
    scene.add(g);
    const hx = SHRINE.x, hz = SHRINE.z - 1.0;
    wallSeg(hx - 3.2, hz + 0.3, hx + 3.2, hz + 0.3, 0.3); // front edge of the platform (with the pillars)
    wallSeg(hx - 3.2, hz - 3.6, hx + 3.2, hz - 3.6, 0.4);
    wallSeg(hx - 3.2, hz + 0.3, hx - 3.2, hz - 3.6, 0.4);
    wallSeg(hx + 3.2, hz + 0.3, hx + 3.2, hz - 3.6, 0.4);
    solid(hx, hz + 1.0, 0.75); // offering box
  }

  // omikuji stand and ema rack
  {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(box(1.4, 1.1, 0.7), toon('#e8473f')), 1.04).position.y = 0.55;
    const top = add(g, new THREE.Mesh(box(1.6, 0.12, 0.9), toon('#3b2a20'))); top.position.y = 1.16;
    const hexbox = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 6), toon('#fff1c8')), 1.06);
    hexbox.position.set(0.3, 1.5, 0);
    const sign = document.createElement('canvas'); sign.width = 256; sign.height = 96;
    const sx = sign.getContext('2d')!; sx.fillStyle = '#fff6df'; sx.fillRect(0, 0, 256, 96); sx.fillStyle = '#e8473f';
    sx.font = `900 64px ${FONT}`; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.fillText('御神籤', 128, 52);
    const st = new THREE.CanvasTexture(sign); st.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), new THREE.MeshBasicMaterial({ map: st })); sm.position.set(0, 0.7, 0.36); g.add(sm);
    g.position.set(SHRINE_OMIKUJI.x, 0, SHRINE_OMIKUJI.z - 1.3);
    scene.add(g); solid(g.position.x, g.position.z, 0.85);
    // ema: little wooden plaques with hearts
    const rack = new THREE.Group();
    for (const s of [-1, 1]) add(rack, new THREE.Mesh(box(0.15, 1.8, 0.15), toon('#a8784a'))).position.set(s * 1.3, 0.9, 0);
    add(rack, new THREE.Mesh(box(2.8, 0.12, 0.12), toon('#a8784a'))).position.set(0, 1.6, 0);
    add(rack, new THREE.Mesh(box(2.8, 0.12, 0.12), toon('#a8784a'))).position.set(0, 1.05, 0);
    const emaM = toon('#f2d38b'), heartM = toon('#ff7aa8');
    for (let i = 0; i < 10; i++) {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 5), emaM); e.rotation.x = Math.PI / 2;
      e.position.set(-1.1 + (i % 5) * 0.55, i < 5 ? 1.4 : 0.85, 0.08 + (i % 2) * 0.02); rack.add(e);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), heartM); h.position.copy(e.position).add(new THREE.Vector3(0, 0, 0.04)); rack.add(h);
    }
    rack.position.set(SHRINE.x + 6.5, 0, SHRINE.z + 2.6); rack.rotation.y = -0.4;
    scene.add(rack); col.segs.push({ ax: rack.position.x - 1.2, az: rack.position.z - 0.5, bx: rack.position.x + 1.2, bz: rack.position.z + 0.5, r: 0.3 });
  }
  void SHRINE_PRAY;
}

// ---------------------------------------------------------------------------
// Fortunes: only good ones. The same player gets the same fortune all day.
// ---------------------------------------------------------------------------
const LEVELS = ['大吉', '大吉', '中吉', '中吉', '小吉', '吉', '末吉'];
const MESSAGES = [
  '今天的你，會遇到讓你微笑的小事', '努力的種子，正在悄悄發芽', '有人正在默默為你加油',
  '放慢腳步，好運會追上你', '今天適合對自己說一聲謝謝', '你的溫柔，會被好好接住',
  '想見的人，可能就在下一個轉角', '小小的勇氣，會帶來大大的改變', '休息一下，答案會自己出現',
  '你比自己想像的還要閃亮', '今天的煩惱，明天會變輕', '把喜歡的事，多做一點點',
  '一杯奶茶的時間，就能讓心情變好', '你的笑容，是別人今天的好運',
];
const PLACES = ['摩天輪', '旋轉木馬', '啾啾夜市', '啾啾老街', '午睡草地', '小雞 SPA', '貝殼海灘', '鳥巢會議室', '爵士小舞台'];
const COLORS = [['草莓粉', '#ffb3c7'], ['天空藍', '#9fd8ff'], ['小雞黃', '#ffe066'], ['薄荷綠', '#bfe3d0'], ['薰衣草紫', '#d9c7ff'], ['蜜桃橘', '#ffc89a']];

function hash(s: string) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function todaysFortune(guest: string) {
  const d = new Date();
  const day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const h = hash(`${guest}|${day}`);
  const items = Object.values(ITEMS).map((i) => i.label);
  const color = COLORS[(h >>> 12) % COLORS.length];
  return {
    level: LEVELS[h % LEVELS.length], message: MESSAGES[(h >>> 4) % MESSAGES.length],
    item: items[(h >>> 8) % items.length], place: PLACES[(h >>> 16) % PLACES.length], color: color[0], colorHex: color[1],
  };
}

export const BLESSINGS = ['願望有被聽見喔 ✨', '今天也會很順利的 🌸', '神明說：你很棒！', '心裡的願望，正在慢慢靠近', '叮～好運加一'];
