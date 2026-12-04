import * as THREE from 'three';
import { buildTrees } from './trees';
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

/** a painted texture from /scenery, repeated over a surface */
function painted(file: string, rx: number, ry: number, color = '#ffffff') {
  const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`); // the browser caches the file
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map: t, color });
}

/** a twisted straw rope with zigzag paper streamers, hung between two points */
function shimenawa(width: number, y: number, z: number) {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push(new THREE.Vector3(-width / 2 + width * u, y - Math.sin(Math.PI * u) * 0.25, z)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 8), toon('#d9c08a')));
  const paper = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  for (const u of [0.25, 0.5, 0.75]) {
    const p = pts[Math.round(u * 12)];
    const shape = new THREE.Shape(); shape.moveTo(0, 0);
    [[0.14, -0.12], [0.02, -0.12], [0.16, -0.26], [0.04, -0.26], [0.18, -0.42], [0.08, -0.42]].forEach(([a, b]) => shape.lineTo(a, b));
    shape.lineTo(0, -0.3); shape.lineTo(0, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), paper); m.position.set(p.x - 0.08, p.y - 0.06, p.z); g.add(m);
  }
  return g;
}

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
    g.add(shimenawa(3.0, 2.45, 0.2));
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
  const yard = new THREE.Mesh(new THREE.CircleGeometry(zone.r, 48), painted('tex-gravel', zone.r / 1.6, zone.r / 1.6, '#f4efe6'));
  yard.rotation.x = -Math.PI / 2; yard.position.set(zone.x, 0.012, zone.z); yard.receiveShadow = true; scene.add(yard);

  // torii tunnel along the approach (from the carousel side)
  // the gates start a short walk from the carousel, so the two don't run together
  const from = new THREE.Vector2(-28.6, -36), to = new THREE.Vector2(-30, -45);
  const dir = to.clone().sub(from), ry = Math.atan2(dir.x, dir.y);
  for (let i = 0; i < 5; i++) {
    const p = from.clone().lerp(to, i / 4);
    const t = torii(i === 4 ? 1.25 : 0.9, i === 0 || i === 4);
    t.position.set(p.x, 0, p.y); t.rotation.y = ry;
    scene.add(t);
    const s = (i === 4 ? 1.25 : 0.9) * 1.5, c = Math.cos(ry), sn = Math.sin(ry);
    solid(p.x + s * c, p.y - s * sn, 0.25); solid(p.x - s * c, p.y + s * sn, 0.25);
  }
  // a flagstone path through the gates, with low stone railings on both sides
  {
    const len = dir.length(), mid = from.clone().lerp(to, 0.5);
    const flagM = painted('tex-stone', 1.2, len / 2.2, '#e8e4dc');
    const path = new THREE.Mesh(new THREE.PlaneGeometry(2.6, len + 2), flagM);
    path.rotation.x = -Math.PI / 2; path.rotation.z = ry; path.position.set(mid.x, 0.02, mid.y); path.receiveShadow = true; scene.add(path);
    const railM = toon('#cfcac0'), c = Math.cos(ry), sn = Math.sin(ry);
    for (const sd of [-1, 1]) {
      const ox = sd * 2.25 * c, oz = -sd * 2.25 * sn;
      const rail = add(scene, new THREE.Mesh(box(0.12, 0.12, len + 1.5), railM), 1.06);
      rail.position.set(mid.x + ox, 0.62, mid.y + oz); rail.rotation.y = ry;
      for (let k = 0; k <= 5; k++) {
        const p = from.clone().lerp(to, k / 5);
        const post = add(scene, new THREE.Mesh(box(0.22, 0.75, 0.22), railM), 1.06); post.position.set(p.x + ox, 0.37, p.y + oz); post.rotation.y = ry;
        const cap = add(scene, new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 4), railM)); cap.position.set(p.x + ox, 0.82, p.y + oz); cap.rotation.y = ry + Math.PI / 4;
      }
      col.segs.push({ ax: from.x + ox, az: from.y + oz, bx: to.x + ox, bz: to.y + oz, r: 0.2 });
    }
  }
  // a low wooden fence round the courtyard, open toward the gates
  {
    const fenceM = toon('#a8784a');
    const R = zone.r + 0.2, gap = Math.atan2(from.x - zone.x, from.y - zone.z);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2, da = Math.atan2(Math.sin(a - gap), Math.cos(a - gap));
      if (Math.abs(da) < 0.45) continue;
      const x = zone.x + Math.sin(a) * R, z = zone.z + Math.cos(a) * R;
      add(scene, new THREE.Mesh(box(0.14, 0.9, 0.14), fenceM), 1.08).position.set(x, 0.45, z);
      const a2 = ((k + 1) / 28) * Math.PI * 2, da2 = Math.atan2(Math.sin(a2 - gap), Math.cos(a2 - gap));
      if (Math.abs(da2) < 0.45) continue;
      const x2 = zone.x + Math.sin(a2) * R, z2 = zone.z + Math.cos(a2) * R, len = Math.hypot(x2 - x, z2 - z);
      for (const y of [0.4, 0.72]) { const bar = add(scene, new THREE.Mesh(box(0.08, 0.1, len), fenceM), 1.08); bar.position.set((x + x2) / 2, y, (z + z2) / 2); bar.rotation.y = Math.atan2(x2 - x, z2 - z); }
      col.segs.push({ ax: x, az: z, bx: x2, bz: z2, r: 0.15 });
    }
  }
  // stone lanterns line the last stretch, and sakura frame the yard
  for (const [x, z] of [[-32.6, -47.5], [-27.4, -47.5], [-33.5, -51], [-26.5, -51]]) {
    const l = stoneLantern(); l.position.set(x, 0, z); scene.add(l); solid(x, z, 0.4);
    glow.push(new THREE.Vector3(x, 1.2, z));
  }
  const sakura = [[-39, -50, 1.4], [-21, -50, 1.3], [-38, -59, 1.2], [-22, -59, 1.3], [-36, -43, 1.1], [-24, -43, 1.0]];
  buildTrees(scene, sakura.map(([x, z, sc]) => ({ x, z, s: sc * 0.75 })), 'sakura');
  for (const [x, z, sc] of sakura) solid(x, z, 0.3 * sc);

  // the hall (faces south, toward the approach)
  {
    const g = new THREE.Group();
    const wood = toon('#e8473f'), white = toon('#fff8ee'), roof = painted('tex-tile', 4, 1.6, '#8a93a8'), base = toon('#c9c4ba');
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
