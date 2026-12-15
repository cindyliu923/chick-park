import * as THREE from 'three';
import { MUAY, MUAY_HALL, MUAY_RING, MUAY_RY, type Species } from '../shared/constants';
import { Chick, INK, lookAtVisitor, toon } from './chick';
import { FONT, type FX } from './fx';
import { cutaway, decor } from './town';
import type { Colliders } from './world';

// 啾啾泰拳館: a Thai boxing gym just outside the gate. On the island: a teak house up on a deck with
// a veranda and steps, a tall Thai cross-gable in two tiers (red and green tiles, gold bargeboards and
// chofa, the carved gable with a chick medallion), the open front showing the ring and bags inside,
// lattice windows, bags on chains, paper lanterns, textile banners, a boxer-chick statue out front. Inside (off the island): a raised ring under string lights, long Thai heavy
// bags, tyres, a wall of mongkol headbands and gloves, and a crowd bench. Step into the ring at
// the red corner and pick an opponent; the fight is played on your own screen against a
// computer-controlled fighter (everyone else sees you training in the ring).

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
function sign(lines: string[], w: number, h: number, bg: string, fg: string, border = '#5c3a1e') {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(5, 5, c.width - 10, c.height - 10);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const rh = c.height / lines.length;
  lines.forEach((l, i) => { x.font = `900 ${Math.round(rh * (i === 0 ? 0.62 : 0.45))}px ${FONT}`; x.fillText(l, c.width / 2, rh * (i + 0.5) + 2, c.width - 24); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
function texPlanks(color: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  const b = new THREE.Color(color);
  for (let k = 0; k < 8; k++) { x.fillStyle = '#' + b.clone().multiplyScalar(0.9 + (k % 3) * 0.05).getHexString(); x.fillRect(k * 8, 0, 8, 64); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(k * 8 + 7, 0, 1, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: t });
}
function tiles(color: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = color; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 2;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(k * 16 + (r % 2) * 8, r * 16 + 16, 8, Math.PI, 0); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
}

// ---------------------------------------------------------------------------
// the opponents
// ---------------------------------------------------------------------------
export interface Fighter { id: string; name: string; title: string; species: Species; color: string; acc: 'none' | 'bow' | 'hat' | 'glasses' | 'headphones'; hp: number; power: number; speed: number; guard: number; stars: number }
export const FIGHTERS: Fighter[] = [
  { id: 'bunny', name: '兔兔練習生', title: '剛入門，動作很快但很輕', species: 'rabbit', color: '#fff6ea', acc: 'bow', hp: 60, power: 5, speed: 1.3, guard: 0.15, stars: 1 },
  { id: 'fox', name: '狐狸小拳手', title: '愛用刺拳，會閃躲', species: 'fox', color: '#f28b3c', acc: 'none', hp: 80, power: 7, speed: 1.1, guard: 0.3, stars: 2 },
  { id: 'penguin', name: '企鵝快腿', title: '踢腿很快，要記得防守', species: 'penguin', color: '#34406a', acc: 'headphones', hp: 90, power: 8, speed: 1.25, guard: 0.3, stars: 3 },
  { id: 'panda', name: '貓熊重拳', title: '動作慢，但一拳很重', species: 'panda', color: '#ffffff', acc: 'none', hp: 120, power: 13, speed: 0.75, guard: 0.35, stars: 3 },
  { id: 'bear', name: '熊熊拳王', title: '泰拳館的冠軍，攻守都強', species: 'bear', color: '#8a5a3b', acc: 'glasses', hp: 140, power: 12, speed: 1.0, guard: 0.5, stars: 4 },
];
const RECORD_KEY = 'chick.muaythai';
export function loadRecord(): Record<string, { w: number; l: number }> { try { return JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}') ?? {}; } catch { return {}; } }
function saveRecord(r: Record<string, { w: number; l: number }>) { try { localStorage.setItem(RECORD_KEY, JSON.stringify(r)); } catch { /* private mode */ } }

// ---------------------------------------------------------------------------
// the building on the island
// ---------------------------------------------------------------------------
// what glows at night: the gym seen through its front, the paper lanterns (see muayLights)
const glowIn = new THREE.MeshBasicMaterial({ color: '#f3dcb0' });
const lanternGlow = new THREE.MeshBasicMaterial({ color: '#ffd27a' });
export function muayLights(night: number) {
  glowIn.color.set('#f3dcb0').lerp(new THREE.Color('#ffcf86'), night);
  lanternGlow.color.set('#f6c870').lerp(new THREE.Color('#ffb84a'), night);
}
/** a canvas texture drawn by f */
function drawn(w: number, h: number, f: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** a boxer chick's face: mongkol headband, red gloves up by the cheeks */
function boxerFace(g: CanvasRenderingContext2D, x: number, y: number, r: number, shorts: string) {
  g.fillStyle = shorts; g.beginPath(); g.ellipse(x, y + r * 1.15, r * 0.75, r * 0.35, 0, 0, 7); g.fill();
  g.fillStyle = '#e8473f'; for (const [dx, dy, rr] of [[-0.2, -1.0, 0.18], [0.04, -1.08, 0.22], [0.27, -0.99, 0.16]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 7); g.fill(); }
  g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#6b4a2a'; g.lineWidth = r * 0.07; g.stroke();
  g.fillStyle = '#f4efe6'; g.fillRect(x - r * 0.95, y - r * 0.62, r * 1.9, r * 0.22); g.fillStyle = '#2f5fbf'; for (let k = -4; k <= 4; k++) g.fillRect(x + k * r * 0.2 - r * 0.04, y - r * 0.62, r * 0.08, r * 0.22);
  g.fillStyle = '#3b2a20'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.35, y - r * 0.12, r * 0.1, 0, 7); g.fill(); }
  g.fillStyle = '#ff9a4a'; g.beginPath(); g.moveTo(x - r * 0.14, y + r * 0.08); g.lineTo(x + r * 0.14, y + r * 0.08); g.lineTo(x, y + r * 0.28); g.closePath(); g.fill();
  g.fillStyle = '#d93a32'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.78, y + r * 0.42, r * 0.33, 0, 7); g.fill(); g.strokeStyle = '#8a1f1a'; g.lineWidth = r * 0.05; g.stroke(); }
}

export function buildMuayThai(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const b = new THREE.Group(); b.position.set(MUAY.x, 0, MUAY.z); b.rotation.y = MUAY_RY; scene.add(b);
  const { w: W, d: D } = MUAY;
  const teak = texPlanks('#8a5a34', 8, 2), teakV = texPlanks('#7a4c2a', 10, 1), dark = toon('#4a2e1a'), wood = toon('#7a4a2a');
  const gold = new THREE.MeshPhongMaterial({ color: '#e2b23c', shininess: 80, specular: '#fff0c0' }), redPaint = toon('#9e2a22');
  const stone = new THREE.MeshLambertMaterial({ color: '#d9cfbf' });
  // ---- the deck: the gym stands on posts on a stone footing, its floor 0.7 m up, a veranda along
  // the front with a turned railing and wide steps up the middle ----
  const FL = 0.7, VZ = D / 2 - 1.7, WH = 3.1; // floor height, the front wall's z, the wall height
  mesh(b, new THREE.BoxGeometry(W + 0.2, 0.2, D + 0.2), stone, 0, 0.1, 0);
  mesh(b, new THREE.BoxGeometry(W, 0.12, D), teak, 0, FL - 0.06, 0);
  mesh(b, new THREE.BoxGeometry(W + 0.04, 0.32, 0.12), dark, 0, FL - 0.26, D / 2 - 0.05); // the skirt board
  for (const s of [-1, 1]) mesh(b, new THREE.BoxGeometry(0.12, 0.32, D), dark, s * (W / 2 - 0.05), FL - 0.26, 0);
  for (let x = -W / 2 + 0.3; x <= W / 2 - 0.2; x += 1.15) mesh(b, new THREE.BoxGeometry(0.16, FL - 0.2, 0.16), dark, x, 0.2 + (FL - 0.2) / 2 - 0.1, D / 2 - 0.25); // the posts under it
  { const deck = texPlanks('#a87148', 1, 12); const vd = mesh(b, new THREE.PlaneGeometry(W - 0.1, 1.7), deck, 0, FL + 0.005, VZ + 0.85); vd.rotation.x = -Math.PI / 2; }
  // the steps: five treads between cheek boards, a newel post with a gold cap each side
  const SW = 3.2;
  for (let k = 0; k < 4; k++) { const y = FL - (k + 1) * (FL / 5), z = D / 2 + 0.15 + k * 0.28;
    mesh(b, new THREE.BoxGeometry(SW, 0.06, 0.3), teak, 0, y + 0.03, z); mesh(b, new THREE.BoxGeometry(SW, y, 0.04), dark, 0, y / 2, z + 0.13); }
  for (const s of [-1, 1]) {
    const ch = mesh(b, new THREE.BoxGeometry(0.1, 0.22, 1.35), dark, s * (SW / 2 + 0.05), FL / 2, D / 2 + 0.55); ch.rotation.x = Math.atan2(FL, 1.2);
    mesh(b, new THREE.BoxGeometry(0.16, 1.0, 0.16), wood, s * (SW / 2 + 0.05), FL + 0.4, D / 2 - 0.1); mesh(b, new THREE.SphereGeometry(0.1, 12, 8), gold, s * (SW / 2 + 0.05), FL + 0.96, D / 2 - 0.1);
  }
  // the railing along the veranda's front and ends (not across the steps): rails and turned balusters
  const balG = new THREE.LatheGeometry([[0.03, 0], [0.03, 0.05], [0.045, 0.12], [0.022, 0.32], [0.04, 0.5], [0.025, 0.62], [0.035, 0.66]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
  const bals = new THREE.InstancedMesh(balG, toon('#8a5a34'), 80), m4 = new THREE.Matrix4(); let nb = 0;
  for (const s of [-1, 1]) {
    const x0 = s * (SW / 2 + 0.1), x1 = s * (W / 2 - 0.1);
    for (const y of [FL + 0.08, FL + 0.74]) mesh(b, new THREE.BoxGeometry(Math.abs(x1 - x0), 0.07, 0.1), wood, (x0 + x1) / 2, y, D / 2 - 0.1);
    for (let x = Math.min(x0, x1) + 0.15; x < Math.max(x0, x1) - 0.05; x += 0.22) { m4.makeTranslation(x, FL + 0.1, D / 2 - 0.1); bals.setMatrixAt(nb++, m4); }
    for (const y of [FL + 0.08, FL + 0.74]) mesh(b, new THREE.BoxGeometry(0.1, 0.07, 1.7), wood, x1, y, VZ + 0.85);
    for (let z = VZ + 0.2; z < D / 2 - 0.15; z += 0.22) { m4.makeTranslation(x1, FL + 0.1, z); bals.setMatrixAt(nb++, m4); }
  }
  bals.count = nb; b.add(bals);
  // ---- the walls: teak boards, a gold-trimmed red post at each bay ----
  // (the body behind; the front wall in pieces round the doorway, so you see into the gym through it)
  const BZ = VZ - 2.5, IW = W - 0.3, DW0 = 3.4, DH0 = 2.7;
  mesh(b, new THREE.BoxGeometry(IW, WH, BZ + D / 2), teakV, 0, FL + WH / 2, (BZ - D / 2) / 2);
  for (const s of [-1, 1]) {
    mesh(b, new THREE.BoxGeometry((IW - DW0) / 2, WH, 0.15), teakV, s * (DW0 / 2 + (IW - DW0) / 4), FL + WH / 2, VZ - 0.075);
    mesh(b, new THREE.BoxGeometry(0.15, WH, VZ - BZ), teakV, s * (IW / 2 - 0.075), FL + WH / 2, (VZ + BZ) / 2);
  }
  mesh(b, new THREE.BoxGeometry(DW0, WH - DH0, 0.15), teakV, 0, FL + DH0 + (WH - DH0) / 2, VZ - 0.075);
  mesh(b, new THREE.BoxGeometry(IW, 0.1, VZ - BZ), teakV, 0, FL + WH - 0.05, (VZ + BZ) / 2);
  const post = (x: number, z: number, h: number) => {
    mesh(b, new THREE.BoxGeometry(0.26, h, 0.26), redPaint, x, FL + h / 2, z);
    mesh(b, new THREE.BoxGeometry(0.34, 0.14, 0.34), gold, x, FL + 0.07, z); mesh(b, new THREE.BoxGeometry(0.34, 0.1, 0.34), gold, x, FL + h - 0.32, z);
    for (let k = 0; k < 4; k++) { const lt = mesh(b, new THREE.BoxGeometry(0.12, 0.3, 0.02), gold, x + [0, 0.14, 0, -0.14][k], FL + h - 0.55, z + [0.14, 0, -0.14, 0][k]); lt.rotation.y = (k * Math.PI) / 2; } // a lotus leaf on each face
  };
  const PH = WH + 0.6;
  for (const x of [-W / 2 + 0.15, -SW / 2 - 0.15, SW / 2 + 0.15, W / 2 - 0.15]) post(x, D / 2 - 0.15, PH);
  mesh(b, new THREE.BoxGeometry(W, 0.3, 0.3), dark, 0, FL + PH - 0.15, D / 2 - 0.15); // the veranda beam the roof rests on
  mesh(b, new THREE.BoxGeometry(W, 0.06, 0.34), gold, 0, FL + PH - 0.32, D / 2 - 0.15);
  // the open front: a wide doorway into the lit gym, the bags and the ring inside
  const DW = 3.4, DH = 2.7;
  { const ig = new THREE.Group(); ig.position.set(0, FL, VZ); b.add(ig);
    mesh(ig, new THREE.BoxGeometry(DW, DH, 0.1), dark, 0, DH / 2, 0.02).visible = false;
    const inT = drawn(512, 400, (g, w, h) => { // the far wall of the gym
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fbe3b8'); gr.addColorStop(1, '#e9c48a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(122,76,42,.5)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h);
      g.fillStyle = '#1d2a6b'; g.fillRect(w * 0.3, h * 0.14, w * 0.4, h * 0.14); g.fillStyle = '#ffd447'; g.font = `900 ${h * 0.09}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('啾啾泰拳館', w / 2, h * 0.21);
      for (const [x, c] of [[0.12, '#c8302c'], [0.88, '#2f5fbf']] as const) { g.fillStyle = c; g.fillRect(w * x - 18, h * 0.4, 36, h * 0.26); }
    });
    mesh(ig, new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ map: inT, color: '#ffffff' }), 0, DH / 2, -2.4);
    mesh(ig, new THREE.PlaneGeometry(DW, 2.4), texPlanks('#a87148', 3, 2), 0, 0.005, -1.2).rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) mesh(ig, new THREE.PlaneGeometry(2.4, DH), new THREE.MeshLambertMaterial({ color: '#e9cfa0', side: THREE.DoubleSide }), s * DW / 2, DH / 2, -1.2).rotation.y = Math.PI / 2;
    mesh(ig, new THREE.PlaneGeometry(DW, 2.4), glowIn, 0, DH, -1.2).rotation.x = Math.PI / 2;
    // the corner of the ring: a canvas-wrapped edge on its apron, a post and three ropes
    mesh(ig, new THREE.BoxGeometry(2.6, 0.45, 1.4), toon('#1d1e22'), 0.4, 0.225, -1.6);
    mesh(ig, new THREE.BoxGeometry(2.6, 0.04, 1.4), toon('#e9e2d2'), 0.4, 0.47, -1.6);
    mesh(ig, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 10), toon('#2f5fbf'), -0.85, 1.05, -0.95);
    for (const [y, c] of [[0.8, '#c8302c'], [1.1, '#f4efe6'], [1.4, '#2f5fbf']] as const) { rod(ig, V(-0.85, y, -0.95), V(1.7, y, -0.95), 0.022, toon(c)); rod(ig, V(-0.85, y, -0.95), V(-0.85, y, -2.3), 0.022, toon(c)); }
    // the bags hanging from the ceiling, one black, one red, a speed bag
    for (const [x, z, c] of [[-1.1, -0.6, '#1d1e22'], [-0.3, -1.9, '#b8282e'], [1.2, -0.5, '#1d1e22']] as const) {
      rod(ig, V(x, DH, z), V(x, 1.85, z), 0.012, toon('#9aa1a8'));
      const bg = mesh(ig, new THREE.CapsuleGeometry(0.17, 0.6, 6, 14), toon(c), x, 1.4, z); void bg;
    }
    // the frame round the doorway: red posts, a gold lintel carved in a wave
    for (const s of [-1, 1]) mesh(ig, new THREE.BoxGeometry(0.16, DH, 0.16), redPaint, s * (DW / 2 + 0.08), DH / 2, 0.05);
    mesh(ig, new THREE.BoxGeometry(DW + 0.32, 0.2, 0.18), gold, 0, DH + 0.1, 0.05);
    for (let k = 0; k < 7; k++) { const sc = mesh(ig, new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), gold, -DW / 2 + 0.25 + k * (DW - 0.5) / 6, DH - 0.02, 0.06); sc.rotation.x = Math.PI; sc.scale.set(2.2, 0.8, 0.6); }
    b.updateMatrixWorld(true); glow.push(ig.localToWorld(V(0, 1.5, 0.5)));
  }
  // the windows either side: a lit room seen through a carved wooden lattice, shutters folded back
  for (const s of [-1, 1]) {
    const wg = new THREE.Group(); wg.position.set(s * (W / 4 + 0.9), FL + 0.9, VZ + 0.02); b.add(wg);
    const ww = 1.9, wh = 1.5;
    const roomT = drawn(400, 320, (g, w, h) => { g.fillStyle = '#fbe0b0'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(122,76,42,.45)'; for (let x = 0; x < w; x += 30) g.fillRect(x, 0, 3, h);
      for (const [x, y] of [[0.3, 0.6], [0.7, 0.55]]) { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(w * x, h * y, h * 0.16, 0, 7); g.fill(); g.fillStyle = '#d93a32'; g.beginPath(); g.arc(w * x + h * 0.15, h * y + h * 0.06, h * 0.07, 0, 7); g.fill(); } });
    mesh(wg, new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: roomT }), 0, wh / 2, 0);
    // the lattice: a grid of slats with a diamond in each square
    for (let k = 0; k <= 6; k++) mesh(wg, new THREE.BoxGeometry(0.04, wh, 0.04), wood, -ww / 2 + (k * ww) / 6, wh / 2, 0.03);
    for (let k = 0; k <= 4; k++) mesh(wg, new THREE.BoxGeometry(ww, 0.04, 0.04), wood, 0, (k * wh) / 4, 0.03);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const dm = mesh(wg, new THREE.BoxGeometry(0.1, 0.1, 0.03), gold, -ww / 2 + (i + 0.5) * ww / 6, (j + 0.5) * wh / 4, 0.035); dm.rotation.z = Math.PI / 4; }
    mesh(wg, new THREE.BoxGeometry(ww + 0.3, 0.1, 0.18), dark, 0, -0.05, 0.06); mesh(wg, new THREE.BoxGeometry(ww + 0.3, 0.14, 0.14), dark, 0, wh + 0.07, 0.05);
    for (const f of [-1, 1]) { mesh(wg, new THREE.BoxGeometry(0.1, wh + 0.2, 0.12), dark, f * (ww / 2 + 0.1), wh / 2, 0.05);
      const sh = mesh(wg, new THREE.BoxGeometry(ww / 2, wh, 0.05), teakV, f * (ww / 2 + 0.15 + ww / 4 * 0.9), wh / 2, 0.08); sh.rotation.y = f * 1.35; sh.position.x = f * (ww / 2 + 0.17); sh.position.z = 0.08 + ww / 4; }
  }
  // the heavy bags hung on chains from the veranda beam, in front of each window
  const bagT = drawn(256, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w * 0.25, h / 2, h * 0.36, 0, 7); g.fill(); boxerFace(g, w * 0.25, h / 2 + 4, h * 0.22, '#c8302c'); });
  for (const [x, c] of [[-(W / 4 + 0.9), '#1d1e22'], [W / 4 + 0.9, '#b8282e']] as const) {
    const top = FL + PH - 0.3, z = D / 2 - 0.55;
    mesh(b, new THREE.BoxGeometry(0.12, 0.12, 0.6), dark, x, top - 0.06, D / 2 - 0.35); // a bracket off the beam
    for (let k = 0; k < 8; k++) { const ln = mesh(b, new THREE.TorusGeometry(0.03, 0.008, 4, 8), toon('#9aa1a8'), x, top - 0.12 - k * 0.07, z); ln.rotation.y = k % 2 ? Math.PI / 2 : 0; }
    const bagY = top - 0.75 - 0.6;
    mesh(b, new THREE.CylinderGeometry(0.19, 0.19, 0.05, 16), toon('#9aa1a8'), x, bagY + 0.6, z);
    const bag = mesh(b, new THREE.CapsuleGeometry(0.21, 0.9, 6, 16), new THREE.MeshLambertMaterial({ color: c }), x, bagY, z); void bag;
    const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.3, 24, 1, true, -0.6, 1.2), new THREE.MeshLambertMaterial({ map: bagT, transparent: true })); lg.position.set(x, bagY + 0.05, z); b.add(lg);
  }
  // the textile banners hung down the outer posts: red and gold diamonds, a fringe at the foot
  const banT = drawn(64, 320, (g, w, h) => { g.fillStyle = '#b8282e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c14a';
    for (let y = 30; y < h - 30; y += 40) { g.beginPath(); g.moveTo(w / 2, y - 16); g.lineTo(w - 10, y); g.lineTo(w / 2, y + 16); g.lineTo(10, y); g.closePath(); g.fill(); }
    g.fillRect(0, 0, w, 8); g.fillRect(0, h - 22, w, 6); for (let x = 2; x < w; x += 6) g.fillRect(x, h - 16, 2, 16); });
  for (const s of [-1, 1]) { const bn = mesh(b, new THREE.PlaneGeometry(0.34, 1.7), new THREE.MeshLambertMaterial({ map: banT, side: THREE.DoubleSide }), s * (W / 2 - 0.15), FL + PH - 1.35, D / 2 + 0.01); void bn;
    rod(b, V(s * (W / 2 - 0.15) - 0.22, FL + PH - 0.47, D / 2 + 0.02), V(s * (W / 2 - 0.15) + 0.22, FL + PH - 0.47, D / 2 + 0.02), 0.015, gold); }
  // two paper lanterns hung either side of the doorway: ribbed globes, gold caps, a red tassel
  for (const s of [-1, 1]) {
    const lg = new THREE.Group(); lg.position.set(s * 1.25, FL + PH - 0.3, D / 2 - 0.35); b.add(lg);
    rod(lg, V(0, 0, 0), V(0, -0.35, 0), 0.008, dark);
    const gl = mesh(lg, new THREE.SphereGeometry(0.26, 18, 12), lanternGlow, 0, -0.62, 0); gl.scale.y = 0.9;
    for (let k = 0; k < 8; k++) { const rb = mesh(lg, new THREE.TorusGeometry(0.262, 0.008, 4, 20, Math.PI), gold, 0, -0.62, 0); rb.rotation.set(0, (k * Math.PI) / 8, Math.PI / 2); rb.scale.set(0.9, 1, 1); }
    for (const y of [-0.38, -0.86]) mesh(lg, new THREE.CylinderGeometry(0.1, 0.12, 0.06, 14), gold, 0, y, 0);
    rod(lg, V(0, -0.89, 0), V(0, -1.15, 0), 0.02, toon('#c8302c'));
    b.updateMatrixWorld(true); glow.push(lg.localToWorld(V(0, -0.62, 0)));
  }
  // ---- the roof: the wings' roof across the whole building, its slopes front and back; over the
  // middle a tall cross-gable facing out, in two telescoped tiers, the carved gold gable with the chick
  // medallion, bargeboards with a crest of scales ending in curls, and the chofa at each apex ----
  const red = tiles('#c8302c', 8, 3), green = tiles('#2f8a4a', 8, 1);
  const EY = FL + PH, RISE = 1.5, HALF = D / 2 + 0.6;
  for (const sz of [-1, 1]) {
    const len = Math.hypot(RISE, HALF), a = Math.atan2(RISE, HALF);
    const r = mesh(b, new THREE.BoxGeometry(W + 1.2, 0.08, len), red, 0, EY + RISE / 2, sz * HALF / 2); r.rotation.x = sz * a;
    const e = mesh(b, new THREE.BoxGeometry(W + 1.22, 0.09, 0.42), green, 0, EY + 0.12, sz * (HALF - 0.2)); e.rotation.x = sz * a;
  }
  mesh(b, new THREE.BoxGeometry(W + 1.25, 0.14, 0.22), gold, 0, EY + RISE, 0);
  for (const sx of [-1, 1]) { // the wings' gable ends: red boarding, gold bargeboards, a little finial
    const gb = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-HALF, 0), new THREE.Vector2(HALF, 0), new THREE.Vector2(0, RISE)])), toon('#7a2a20', { side: THREE.DoubleSide }));
    gb.position.set(sx * (W / 2 + 0.55), EY, 0); gb.rotation.y = Math.PI / 2; b.add(gb);
    for (const sz of [-1, 1]) rod(b, V(sx * (W / 2 + 0.6), EY + 0.05, sz * HALF), V(sx * (W / 2 + 0.6), EY + RISE + 0.05, 0), 0.06, gold);
    const fin = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.3, 0), V(0, 0.55, 0.1), V(0, 0.62, 0.28)]), 12, 0.05, 6), gold); fin.position.set(sx * (W / 2 + 0.6), EY + RISE, 0); b.add(fin);
    mesh(b, new THREE.SphereGeometry(0.06, 8, 6), gold, sx * (W / 2 + 0.6), EY + RISE + 0.62, 0.28);
  }
  const gable = (w: number, rise: number, z0: number, z1: number, y0: number, face: boolean) => {
    const half = w / 2, len = Math.hypot(rise, half), a = Math.atan2(rise, half), d = z1 - z0, cz = (z0 + z1) / 2;
    for (const sx of [-1, 1]) {
      const r = mesh(b, new THREE.BoxGeometry(len, 0.08, d), red, sx * half / 2, y0 + rise / 2, cz); r.rotation.z = -sx * a;
      const e = mesh(b, new THREE.BoxGeometry(0.42, 0.09, d + 0.02), green, sx * (half - 0.2), y0 + 0.12, cz); e.rotation.z = -sx * a;
    }
    mesh(b, new THREE.BoxGeometry(0.2, 0.14, d + 0.05), gold, 0, y0 + rise, cz);
    // the gable face
    const tri = new THREE.Shape([new THREE.Vector2(-half + 0.1, 0), new THREE.Vector2(half - 0.1, 0), new THREE.Vector2(0, rise - 0.08)]);
    const tg = new THREE.ShapeGeometry(tri); const uv = tg.attributes.uv, pos = tg.attributes.position;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + half) / w, pos.getY(i) / rise);
    const gT = drawn(512, Math.round(512 * rise / w), (g, gw, gh) => {
      g.fillStyle = '#7a2a20'; g.fillRect(0, 0, gw, gh);
      if (!face) return;
      g.strokeStyle = '#e2b23c'; g.lineWidth = 7; g.lineCap = 'round';
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { // the kranok flames curling out from the middle
        const cx = gw / 2 + s * (70 + k * 34), cy = gh * (0.66 - k * 0.07);
        g.beginPath(); g.arc(cx, cy, 20 - k * 2, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.6 : Math.PI * 1.6, s < 0); g.stroke();
        g.beginPath(); g.moveTo(cx - s * 22, cy + 18); g.quadraticCurveTo(cx + s * 30, cy - 10, cx + s * 10, cy - 34); g.stroke();
      }
      // the medallion, high enough to clear the sign below it
      g.fillStyle = '#e2b23c'; g.beginPath(); g.arc(gw / 2, gh * 0.42, gh * 0.2, 0, 7); g.fill();
      g.fillStyle = '#7a2a20'; g.beginPath(); g.arc(gw / 2, gh * 0.42, gh * 0.165, 0, 7); g.fill();
      boxerFace(g, gw / 2, gh * 0.44, gh * 0.115, '#2f5fbf');
    });
    const gf = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ map: gT })); gf.position.set(0, y0, z1 + 0.02); b.add(gf);
    // the bargeboards: a gold board up each rake, a crest of rounded scales along it, a curl at the foot
    for (const sx of [-1, 1]) {
      const p0 = V(sx * half, y0 + 0.02, z1 + 0.06), p1 = V(0, y0 + rise + 0.02, z1 + 0.06);
      rod(b, p0, p1, 0.07, gold);
      for (let k = 1; k < 9; k++) { const q = p0.clone().lerp(p1, k / 9); const sc = mesh(b, new THREE.SphereGeometry(0.07, 8, 6), gold, q.x, q.y + 0.08, q.z); sc.scale.set(0.6, 1.3, 0.5); sc.rotation.z = sx * (Math.PI / 2 - a) * 0.6; }
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI * 1.5), gold); curl.position.set(sx * (half + 0.12), y0 + 0.1, z1 + 0.06); curl.rotation.z = sx > 0 ? -0.4 : Math.PI + 0.4; b.add(curl);
    }
    const chofa = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.45, -0.02), V(0, 0.8, 0.12), V(0, 0.9, 0.38)]), 14, 0.065, 8), gold);
    chofa.position.set(0, y0 + rise, z1 + 0.06); b.add(chofa); mesh(b, new THREE.SphereGeometry(0.08, 10, 8), gold, 0, y0 + rise + 0.9, z1 + 0.44);
  };
  gable(6.2, 2.75, -1.6, D / 2 + 0.25, EY + 0.75, false); // the upper tier behind, rising over it
  gable(7.4, 2.9, -2.2, D / 2 + 0.75, EY - 0.05, true); // the front tier: the carved gable
  // the sign under the gable, on the beam: gold frame, blue board, boxer chicks either side
  { const sT = drawn(1400, 320, (g, w, h) => {
      g.fillStyle = '#e2b23c'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a4a1a'; g.fillRect(12, 12, w - 24, h - 24); g.fillStyle = '#f2c14a'; g.fillRect(22, 22, w - 44, h - 44);
      g.fillStyle = '#7a2a20'; g.fillRect(40, 40, w - 80, h - 80);
      boxerFace(g, 170, h / 2 - 6, 80, '#2f5fbf'); boxerFace(g, w - 170, h / 2 - 6, 80, '#c8302c');
      g.fillStyle = '#ffe08a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 120px ${FONT}`; g.fillText('啾啾泰拳館', w / 2, h * 0.4, w - 480);
      g.font = `800 62px ${FONT}`; g.fillText('MUAY THAI GYM', w / 2, h * 0.76, w - 480);
    });
    const sg = mesh(b, new THREE.PlaneGeometry(4.6, 1.05), new THREE.MeshBasicMaterial({ map: sT }), 0, EY + 0.25, D / 2 + 0.79); void sg;
    mesh(b, new THREE.BoxGeometry(4.7, 1.12, 0.08), dark, 0, EY + 0.25, D / 2 + 0.74); }
  // flags on white poles either side
  for (const s of [-1, 1]) {
    rod(b, V(s * (W / 2 + 0.9), 0, D / 2 + 0.6), V(s * (W / 2 + 0.9), 6.2, D / 2 + 0.6), 0.05, toon('#f4efe6'));
    mesh(b, new THREE.SphereGeometry(0.08, 8, 6), gold, s * (W / 2 + 0.9), 6.25, D / 2 + 0.6);
    const fc = document.createElement('canvas'); fc.width = 90; fc.height = 60; const fx = fc.getContext('2d')!;
    ['#c8302c', '#ffffff', '#1d2a6b', '#1d2a6b', '#ffffff', '#c8302c'].forEach((c, i) => { fx.fillStyle = c; fx.fillRect(0, i * 10, 90, 10); });
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const fg = new THREE.PlaneGeometry(1.2, 0.8, 6, 1); { const p = fg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.6) * 4) * 0.06); }
    const flag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide })); flag.position.set(s * (W / 2 + 0.9) + s * 0.6, 5.75, D / 2 + 0.6); b.add(flag);
  }
  // ---- out front: the boxer chick on its plinth, a rack of woven cloth, stepping stones, a lantern ----
  { const st = new THREE.Group(); st.position.set(-2.9, 0, D / 2 + 2.3); st.rotation.y = 0.25; b.add(st);
    mesh(st, new THREE.CylinderGeometry(0.62, 0.7, 0.2, 8), stone, 0, 0.1, 0); mesh(st, new THREE.CylinderGeometry(0.52, 0.56, 0.5, 8), stone, 0, 0.45, 0);
    const pl = sign(['小雞拳王', 'CHAMPION'], 0.46, 0.2, '#c89a3a', '#3b2a20', '#8a6a2a'); pl.position.set(0, 0.45, 0.5); pl.rotation.x = -0.05; st.add(pl);
    const k = new THREE.Group(); k.position.y = 0.7; st.add(k);
    const yel = toon('#ffd84a'), red2 = toon('#d93a32');
    const body = mesh(k, new THREE.SphereGeometry(0.42, 22, 16), yel, 0, 0.72, 0); body.scale.set(1, 0.95, 0.92);
    mesh(k, new THREE.CylinderGeometry(0.4, 0.36, 0.26, 20), red2, 0, 0.38, 0); // the shorts
    mesh(k, new THREE.TorusGeometry(0.405, 0.03, 6, 24), toon('#f4efe6'), 0, 0.5, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { rod(k, V(s * 0.13, 0.26, 0), V(s * 0.15, 0.0, 0.02), 0.035, toon('#ff9a4a')); const ft = mesh(k, new THREE.SphereGeometry(0.07, 8, 6), toon('#ff9a4a'), s * 0.15, 0.02, 0.07); ft.scale.set(1, 0.4, 1.5);
      mesh(k, new THREE.SphereGeometry(0.16, 14, 10), red2, s * 0.32, 0.88, 0.32); // the gloves up
      mesh(k, new THREE.SphereGeometry(0.035, 8, 6), INK, s * 0.13, 0.86, 0.38); }
    mesh(k, new THREE.TorusGeometry(0.4, 0.045, 8, 24), toon('#f4efe6'), 0, 1.0, 0).rotation.x = Math.PI / 2 - 0.15; // the mongkol
    for (const s of [-1, 1]) rod(k, V(s * 0.06, 0.98, -0.38), V(s * 0.12, 0.78, -0.5), 0.02, toon('#f4efe6'));
    const bk = mesh(k, new THREE.ConeGeometry(0.06, 0.1, 10), toon('#ff9a4a'), 0, 0.76, 0.42); bk.rotation.x = Math.PI / 2;
    for (const [dx, dy, r] of [[-0.06, 1.12, 0.06], [0.02, 1.16, 0.075], [0.09, 1.11, 0.055]]) mesh(k, new THREE.SphereGeometry(r, 10, 8), toon('#e8473f'), dx, dy, 0);
    b.updateMatrixWorld(true); const w = st.getWorldPosition(V(0, 0, 0)); col.circles.push({ x: w.x, z: w.z, r: 0.75 }); }
  { const rk = new THREE.Group(); rk.position.set(-4.9, 0, D / 2 + 1.9); rk.rotation.y = 0.15; b.add(rk);
    for (const s of [-1, 1]) { mesh(rk, new THREE.BoxGeometry(0.08, 1.2, 0.08), wood, s * 0.6, 0.6, 0); mesh(rk, new THREE.BoxGeometry(0.08, 0.06, 0.5), wood, s * 0.6, 0.03, 0); }
    mesh(rk, new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8), wood, 0, 1.15, 0).rotation.z = Math.PI / 2;
    const clothT = drawn(128, 160, (g, w, h) => { g.fillStyle = '#b8282e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 20) for (let x = 0; x < w; x += 20) { g.fillStyle = (x + y) % 40 ? '#f2c14a' : '#2f5fbf'; g.beginPath(); g.moveTo(x + 10, y + 2); g.lineTo(x + 18, y + 10); g.lineTo(x + 10, y + 18); g.lineTo(x + 2, y + 10); g.fill(); } g.fillStyle = '#f4efe6'; for (let x = 2; x < w; x += 6) g.fillRect(x, h - 10, 2, 10); });
    const cl = new THREE.PlaneGeometry(1.1, 0.95, 8, 1); { const p = cl.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6) * 0.025); }
    mesh(rk, cl, new THREE.MeshLambertMaterial({ map: clothT, side: THREE.DoubleSide }), 0, 0.66, 0);
    b.updateMatrixWorld(true); const w = rk.getWorldPosition(V(0, 0, 0)); col.segs.push(((a, c) => ({ ax: a.x, az: a.z, bx: c.x, bz: c.z, r: 0.2 }))(rk.localToWorld(V(-0.6, 0, 0)), rk.localToWorld(V(0.6, 0, 0)))); void w; }
  for (const [x, z, s] of [[0.1, D / 2 + 1.7, 1], [-0.25, D / 2 + 2.5, 0.9], [0.2, D / 2 + 3.3, 1.05], [-0.15, D / 2 + 4.1, 0.95]] as const) {
    const ss = mesh(b, new THREE.CylinderGeometry(0.42 * s, 0.45 * s, 0.06, 10), toon('#cfc8bb'), x, 0.03, z); ss.scale.set(1.3, 1, 0.8);
  }
  { const gl = new THREE.Group(); gl.position.set(W / 2 + 0.3, 0, D / 2 + 2.6); b.add(gl);
    mesh(gl, new THREE.BoxGeometry(0.3, 0.1, 0.3), dark, 0, 0.05, 0); mesh(gl, new THREE.BoxGeometry(0.1, 0.5, 0.1), dark, 0, 0.35, 0);
    mesh(gl, new THREE.BoxGeometry(0.28, 0.3, 0.28), lanternGlow, 0, 0.75, 0); mesh(gl, new THREE.ConeGeometry(0.26, 0.16, 4), dark, 0, 0.98, 0).rotation.y = Math.PI / 4;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(gl, new THREE.BoxGeometry(0.03, 0.32, 0.03), dark, dx * 0.14, 0.75, dz * 0.14);
    b.updateMatrixWorld(true); const w = gl.getWorldPosition(V(0, 0, 0)); col.circles.push({ x: w.x, z: w.z, r: 0.25 }); }
  // potted plants on the veranda by the posts
  for (const s of [-1, 1]) { const pg = new THREE.Group(); pg.position.set(s * (W / 2 - 0.55), FL, D / 2 - 0.6); b.add(pg);
    mesh(pg, new THREE.CylinderGeometry(0.2, 0.15, 0.35, 14), toon('#b86b48'), 0, 0.175, 0);
    for (let k = 0; k < 6; k++) { const a = k * 1.05; const lf = mesh(pg, new THREE.SphereGeometry(0.15, 8, 6), toon(k % 2 ? '#4f9a45' : '#62ad55'), Math.cos(a) * 0.1, 0.45 + (k % 3) * 0.05, Math.sin(a) * 0.1); lf.scale.y = 0.8; }
    for (let k = 0; k < 3; k++) mesh(pg, new THREE.SphereGeometry(0.04, 6, 4), toon(['#ff8fb1', '#ffd84a', '#ffffff'][k]), Math.cos(k * 2) * 0.12, 0.6, Math.sin(k * 2) * 0.12); }
  b.updateMatrixWorld(true);
  // solid: the building, the steps' sides, the flags
  const corner = (lx: number, lz: number) => b.localToWorld(V(lx, 0, lz));
  const cs = [corner(-W / 2, -D / 2), corner(W / 2, -D / 2), corner(W / 2, D / 2), corner(-W / 2, D / 2)];
  for (let k = 0; k < 4; k++) { const p = cs[k], q = cs[(k + 1) % 4]; col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.4 }); }
  { const p = corner(-SW / 2, D / 2 + 1.25), q = corner(SW / 2, D / 2 + 1.25); col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.15 }); // the foot of the steps
    for (const s of [-1, 1]) { const a = corner(s * (SW / 2 + 0.05), D / 2), c = corner(s * (SW / 2 + 0.05), D / 2 + 1.25); col.segs.push({ ax: a.x, az: a.z, bx: c.x, bz: c.z, r: 0.15 }); } }
  for (const s of [-1, 1]) { const p = corner(s * (W / 2 + 0.9), D / 2 + 0.6); col.circles.push({ x: p.x, z: p.z, r: 0.2 }); }
}

// ---------------------------------------------------------------------------
// the hall inside, and the fights
// ---------------------------------------------------------------------------
/** how far each fighter walks in from their corner mark once the bout starts, so blows land */
export const FIGHT_CLOSE = 0.45;
/** blows reach this far (centre to centre); further apart, a strike hits only air */
export const REACH = 2.5;
/** where in the ring a fighter may stand (inside the ropes) */
export const inRing = (x: number, z: number) => {
  const h = MUAY_RING.size / 2 - 0.55;
  return { x: Math.max(MUAY_RING.x - h, Math.min(MUAY_RING.x + h, x)), z: Math.max(MUAY_RING.z - h, Math.min(MUAY_RING.z + h, z)) };
};

export class MuayThai {
  private hall = new THREE.Group();
  private opp: Chick | null = null;
  private crowd: Chick[] = [];
  private bags: THREE.Object3D[] = [];
  private coach: Chick;
  private coachHome = new THREE.Vector3(); private coachRy = 0; private pendingEnd: (() => void) | null = null;
  /** after a knockout: the coach climbs in and raises the winner's wing */
  private ceremony: { t: number; win: Chick; lose: Chick; name: string; announced: boolean } | null = null;
  /** the chick whose wing is being raised (main.ts turns you to the crowd if it's you) */
  get champion() { return this.ceremony && this.ceremony.t > 1.2 ? this.ceremony.win : null; }
  private greeted = -1e9;
  private jabs = 0;
  fight: { f: Fighter; you: number; them: number; t: number; next: number; tele: number; move: string; over: number; youCd: number; blocking: boolean; combo: number } | null = null;
  onEnd: (won: boolean, f: Fighter) => void = () => {};
  /** effects the game provides: camera shake, a sound, a big word across the screen */
  onShake: (k: number) => void = () => {};
  onSound: (s: 'punch' | 'kick' | 'block' | 'bell' | 'cheer') => void = () => {};
  onAnnounce: (text: string, kind?: 'big' | 'combo' | 'ko') => void = () => {};
  /** how far each fighter has stepped from their corner mark (+ toward the other), for footwork */
  meStep = 0; approach = 0; private oppStep = 0; private oppX = 0; private oppZ = 0; private oppSide = 0; meKnock = 0; private oppKnock = 0; private lastHitAt = 0;

  constructor(scene: THREE.Scene, col: Colliders) {
    const r = MUAY_HALL, g = this.hall; g.position.set(r.x, 0, r.z); g.visible = false; scene.add(g);
    const W = r.w, D = r.d, H = 6;
    // floor of worn rubber mats, timber walls with a red band, a ceiling with fans
    const mat = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#2f4a6b'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#24384f'; x.lineWidth = 3; x.strokeRect(0, 0, 64, 64); for (let k = 0; k < 120; k++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; x.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 2, D / 2); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t }); })();
    mesh(g, new THREE.BoxGeometry(W + 1, 0.4, D + 1), mat, 0, -0.2, 0);
    const wallM = texPlanks('#9a6a40', 6, 1.5);
    const walls = [mesh(g, new THREE.BoxGeometry(W + 1, H, 0.4), wallM, 0, H / 2, -D / 2 - 0.2), mesh(g, new THREE.BoxGeometry(W + 1, H, 0.4), wallM, 0, H / 2, D / 2 + 0.2), mesh(g, new THREE.BoxGeometry(0.4, H, D + 1), wallM, -W / 2 - 0.2, H / 2, 0), mesh(g, new THREE.BoxGeometry(0.4, H, D + 1), wallM, W / 2 + 0.2, H / 2, 0)];
    for (const w of walls) cutaway(w);
    const [back, front, left, right] = walls;
    for (const [w, x, z, len, ry] of [[back, 0, -D / 2 + 0.02, W, 0], [front, 0, D / 2 - 0.02, W, Math.PI], [left, -W / 2 + 0.02, 0, D, Math.PI / 2], [right, W / 2 - 0.02, 0, D, -Math.PI / 2]] as const) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.4), toon('#c8302c')); band.position.set(x, 1.3, z); band.rotation.y = ry; g.add(band); decor(w, band);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#5c3a1e')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 4) mesh(g, new THREE.BoxGeometry(0.25, 0.3, D), toon('#4a2e1a'), x, H - 0.15, 0);
    // the ring: a raised platform, a blue canvas, corner posts in red, blue and white, four
    // ropes wrapped in tape, under a frame of string lights
    const R = { x: MUAY_RING.x - r.x, z: MUAY_RING.z - r.z }, S = MUAY_RING.size, RH = MUAY_RING.h, half = S / 2;
    const ring = new THREE.Group(); ring.position.set(R.x, 0, R.z); g.add(ring);
    mesh(ring, new THREE.BoxGeometry(S + 1, RH, S + 1), toon('#1d2a6b'), 0, RH / 2, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d')!;
    cx.fillStyle = '#3b6fd1'; cx.fillRect(0, 0, 256, 256); cx.fillStyle = 'rgba(255,255,255,0.06)'; for (let k = 0; k < 400; k++) cx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    cx.fillStyle = '#ffd447'; cx.font = `900 34px ${FONT}`; cx.textAlign = 'center'; cx.fillText('啾啾泰拳', 128, 140);
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const canvas = mesh(ring, new THREE.PlaneGeometry(S + 1, S + 1), new THREE.MeshLambertMaterial({ map: ct }), 0, RH + 0.005, 0); canvas.rotation.x = -Math.PI / 2;
    const apron = sign(['MUAY THAI · 啾啾泰拳館'], S, RH * 0.7, '#1d2a6b', '#ffd447', '#1d2a6b'); apron.position.set(0, RH / 2, half + 0.51); ring.add(apron);
    for (const [sx, sz, c] of [[-1, 0, '#c8302c'], [1, 0, '#2f5fb3']] as const) void sx, void sz, void c;
    for (const [sx, sz, c] of [[-1, -1, '#c8302c'], [-1, 1, '#c8302c'], [1, -1, '#2f5fb3'], [1, 1, '#2f5fb3']] as const) {
      rod(ring, V(sx * half, RH, sz * half), V(sx * half, RH + 1.6, sz * half), 0.07, toon('#d9dee4'));
      mesh(ring, new THREE.CapsuleGeometry(0.13, 1.0, 6, 12), toon(c), sx * half, RH + 0.95, sz * half);
    }
    for (let k = 0; k < 4; k++) {
      const y = RH + 0.42 + k * 0.36;
      for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const pts: THREE.Vector3[] = []; for (let j = 0; j <= 8; j++) { const u = j / 8; pts.push(V((ax + (bx - ax) * u) * half, y - Math.sin(u * Math.PI) * 0.05, (az + (bz - az) * u) * half)); }
        ring.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 6), toon(k % 2 ? '#ffffff' : '#c8302c')));
      }
    }
    // string lights over the ring
    const bulbM = new THREE.MeshBasicMaterial({ color: '#fff1b8' });
    for (const sx of [-1, 1]) for (let k = 0; k <= 12; k++) { const u = k / 12, z = -half - 0.5 + u * (S + 1); mesh(ring, new THREE.SphereGeometry(0.06, 8, 6), bulbM, sx * (half + 0.5), 4.6 - Math.sin(u * Math.PI) * 0.4, z); }
    for (let k = -2; k <= 2; k++) { const l = mesh(ring, new THREE.CylinderGeometry(0.4, 0.5, 0.2, 16), toon('#2b2d33'), k * 1.4, H - 0.6, 0); void l; mesh(ring, new THREE.CircleGeometry(0.38, 16), new THREE.MeshBasicMaterial({ color: '#fffbe8' }), k * 1.4, H - 0.71, 0).rotation.x = Math.PI / 2; }
    // steps up to the red corner
    for (let k = 0; k < 3; k++) mesh(ring, new THREE.BoxGeometry(0.4, 0.2 * (k + 1), 1.0), toon('#5d636c'), -half - 1.1 + k * 0.4, 0.1 * (k + 1), 0);
    col.segs.push(
      { ax: r.x + R.x - half, az: r.z + R.z - half, bx: r.x + R.x + half, bz: r.z + R.z - half, r: 0.6 },
      { ax: r.x + R.x - half, az: r.z + R.z + half, bx: r.x + R.x + half, bz: r.z + R.z + half, r: 0.6 },
      { ax: r.x + R.x + half, az: r.z + R.z - half, bx: r.x + R.x + half, bz: r.z + R.z + half, r: 0.6 },
    );
    // long Thai heavy bags down the right wall, hung from a beam
    rod(g, V(W / 2 - 2, 4.6, -D / 2 + 2), V(W / 2 - 2, 4.6, D / 2 - 3), 0.1, toon('#2b2d33'));
    for (let k = 0; k < 4; k++) {
      const z = -D / 2 + 3 + k * 3.4, pv = new THREE.Group(); pv.position.set(W / 2 - 2, 4.55, z); g.add(pv); this.bags.push(pv);
      for (const [cx2, cz2] of [[-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]]) rod(pv, V(0, 0, 0), V(cx2, -0.6, cz2), 0.012, toon('#c9ced6'), 4);
      mesh(pv, new THREE.CapsuleGeometry(0.28, 1.8, 8, 16), toon(['#c8302c', '#1d1e22', '#1d2a6b', '#e2b23c'][k]), 0, -1.75, 0);
      for (const y of [-1.0, -2.5]) { const band = mesh(pv, new THREE.TorusGeometry(0.285, 0.02, 6, 24), toon('#f4efe6'), 0, y, 0); band.rotation.x = Math.PI / 2; }
      col.circles.push({ x: r.x + W / 2 - 2, z: r.z + z, r: 0.45 });
    }
    // the back wall: a rack of red and blue gloves, mongkol headbands and prajied armbands,
    // posters of past fights, and a crowd bench along the left
    const rack = new THREE.Group(); rack.position.set(-5, 0, -D / 2 + 0.15); g.add(rack); decor(back, rack);
    mesh(rack, new THREE.BoxGeometry(4, 0.5, 0.06), toon('#6b4a30'), 0, 2.0, 0);
    for (let k = 0; k < 6; k++) { const glove = mesh(rack, new THREE.SphereGeometry(0.15, 12, 10), toon(k % 2 ? '#2f5fb3' : '#c8302c'), -1.5 + k * 0.6, 1.7, 0.15); glove.scale.set(1, 1.1, 1.3); }
    for (let k = 0; k < 4; k++) { const mk = mesh(rack, new THREE.TorusGeometry(0.18, 0.04, 8, 20), toon(['#e2b23c', '#c8302c', '#ffffff', '#1d2a6b'][k]), -1.2 + k * 0.8, 2.7, 0.08); void mk; const tail = mesh(rack, new THREE.BoxGeometry(0.05, 0.35, 0.03), toon(['#e2b23c', '#c8302c', '#ffffff', '#1d2a6b'][k]), -1.2 + k * 0.8, 2.4, 0.08); void tail; }
    const rl = sign(['拳套・頭圈 Mongkol'], 2.0, 0.35, '#fff6df', '#5c3a1e'); rl.position.set(0, 3.2, 0.04); rack.add(rl);
    [['今晚主賽', '熊熊拳王 vs ？？？'], ['新手體驗', '每天都可以挑戰']].forEach((ls, k) => { const p = sign(ls, 1.6, 2.0, k ? '#ffd447' : '#c8302c', k ? '#1d2a6b' : '#ffffff', '#1d1e22'); p.position.set(3 + k * 2.2, 2.8, -D / 2 + 0.03); g.add(p); decor(back, p); });
    const board = sign(['戰績看板', '打贏每一位對手吧！'], 3.0, 1.2, '#2f3a2f', '#fff6df', '#6b4a30'); board.position.set(-W / 2 + 0.03, 3.0, -1); board.rotation.y = Math.PI / 2; g.add(board); decor(left, board);
    const bench = new THREE.Group(); bench.position.set(-W / 2 + 1.4, 0, 2); g.add(bench);
    for (let rr = 0; rr < 2; rr++) { mesh(bench, new THREE.BoxGeometry(0.7, 0.4 + rr * 0.4, 6), toon('#9aa3ad'), -rr * 0.7, (0.4 + rr * 0.4) / 2, 0); mesh(bench, new THREE.BoxGeometry(0.5, 0.06, 5.8), toon('#c8302c'), -rr * 0.7, 0.43 + rr * 0.4, 0); }
    col.segs.push({ ax: r.x - W / 2 + 1.1, az: r.z - 1, bx: r.x - W / 2 + 1.1, bz: r.z + 5, r: 0.9 });
    // tyres for footwork drills on the floor
    for (let k = 0; k < 4; k++) { const ty = mesh(g, new THREE.TorusGeometry(0.42, 0.15, 10, 20), toon('#1d1e22'), 4 + (k % 2) * 1.1, 0.15, 5 + Math.floor(k / 2) * 1.1); ty.rotation.x = Math.PI / 2; }
    // the way out, and the welcome sign over it
    const day = new THREE.MeshBasicMaterial({ color: 0xcdeeff });
    const exitDoor = mesh(g, new THREE.PlaneGeometry(2.4, 2.8), day, 0, 1.4, D / 2 - 0.01); exitDoor.rotation.y = Math.PI; decor(front, exitDoor);
    const ex = sign(['出口 EXIT'], 1.6, 0.4, '#2fae5a', '#ffffff', '#2fae5a'); ex.position.set(0, 3.1, D / 2 - 0.02); ex.rotation.y = Math.PI; g.add(ex); decor(front, ex);
    const cr = sign(['走進紅色角 → 挑戰對手'], 3.6, 0.5, '#c8302c', '#ffffff', '#5c3a1e'); cr.position.set(R.x - half - 0.6, 3.6, R.z - half - 1.5); g.add(cr);
    // walls
    col.segs.push(
      { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z - D / 2, r: 0.4 },
      { ax: r.x - W / 2, az: r.z + D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
      { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x - W / 2, bz: r.z + D / 2, r: 0.4 },
      { ax: r.x + W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
    );
    // the trainer, and a few fighters watching from the bench
    this.coach = new Chick({ species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'headphones', name: '泰拳教練', npc: true });
    this.coach.root.position.set(r.x + R.x - half - 2.4, 0, r.z + R.z + 2.2); this.coach.root.rotation.y = Math.PI / 2; scene.add(this.coach.root);
    this.coachHome.copy(this.coach.root.position); this.coachRy = this.coach.root.rotation.y;
    col.circles.push({ x: this.coach.root.position.x, z: this.coach.root.position.z, r: 0.7 });
    FIGHTERS.slice(0, 3).forEach((f, k) => {
      const c = new Chick({ species: f.species, style: 'mochi', color: f.color, acc: f.acc, name: f.name, npc: true });
      c.root.position.set(r.x - W / 2 + 1.4 - (k % 2) * 0.7, k % 2 ? 0.8 : 0.4, r.z + 0.5 + k * 1.6); c.root.rotation.y = Math.PI / 2; c.activity = 'sit'; scene.add(c.root); this.crowd.push(c);
    });
  }

  /** start a fight against one of the fighters (you are standing in the red corner) */
  start(f: Fighter, scene: THREE.Scene) {
    const r = MUAY_RING;
    if (this.opp) { this.opp.dispose(); this.opp = null; }
    const c = new Chick({ species: f.species, style: 'mochi', color: f.color, acc: f.acc, name: f.name, npc: true });
    c.root.position.set(r.x + 1.6, r.h, r.z); c.root.rotation.y = -Math.PI / 2; scene.add(c.root);
    c.fight = { move: 'guard', t: 0 };
    this.opp = c;
    this.fight = { f, you: 100, them: f.hp, t: 0, next: 2.6 / f.speed, tele: 0, move: '', over: 0, youCd: 0, blocking: false, combo: 0 };
    this.meStep = 0; this.oppStep = 0; this.oppSide = 0; this.meKnock = 0; this.oppKnock = 0; this.approach = 0; this.oppX = r.x + 1.6; this.oppZ = r.z;
    this.onSound('bell'); this.onAnnounce('ROUND 1', 'big'); setTimeout(() => { if (this.fight && !this.fight.over) { this.onAnnounce('FIGHT!', 'big'); this.onSound('cheer'); } }, 1100);
    for (const c of this.crowd) { c.say(['加油！', `打倒${f.name}！`, '衝啊！'][Math.floor(Math.random() * 3)]); c.playEmote('jump'); }
  }

  /** your move: returns what happened, for the HUD */
  act(move: 'jab' | 'kick' | 'knee' | 'block', me: Chick, fx: FX): string {
    const F = this.fight; if (!F || F.over || !this.opp) return '';
    if (move === 'block') { F.blocking = true; me.fight = { move: 'block', t: 0 }; return ''; }
    if (F.youCd > 0) return '';
    const d = { jab: { cd: 0.35, dmg: 6, hitAt: 0.15 }, knee: { cd: 0.6, dmg: 11, hitAt: 0.25 }, kick: { cd: 0.85, dmg: 16, hitAt: 0.3 } }[move];
    F.youCd = d.cd; F.blocking = false;
    this.meStep = move === 'kick' ? 0.55 : 0.75; // step in to reach them
    me.fight = { move: move === 'jab' ? (this.jabs++ % 2 ? 'cross' : 'jab') : move, t: 0 };
    // out of reach: the blow swings through air
    const reachNow = () => this.opp ? Math.hypot(this.opp.root.position.x - me.root.position.x, this.opp.root.position.z - me.root.position.z) : 99;
    if (reachNow() > REACH + 0.35) {
      F.youCd = d.cd; F.blocking = false; F.combo = 0; this.meStep = 0.75;
      me.fight = { move: move === 'jab' ? (this.jabs++ % 2 ? 'cross' : 'jab') : move, t: 0 };
      const mp = me.root.position; fx.spawn('揮空', '#c9ced6', V(mp.x, 2.4, mp.z), V(0, 0.6, 0), 1.0, 0.6);
      return '太遠了，靠近一點再出招！';
    }
    // the opponent may block, more often the slower your move
    const blocked = Math.random() < this.fight!.f.guard * (move === 'jab' ? 0.6 : move === 'knee' ? 1 : 1.3) && F.move !== 'attack';
    const p = this.opp.root.position;
    setTimeout(() => {
      if (!this.fight || this.fight.over || !this.opp) return;
      if (blocked) {
        this.opp.fight = { move: 'block', t: 0 }; this.onSound('block'); this.oppKnock = 0.15; F.combo = 0;
        fx.spawn('擋！', '#9fb4d8', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.2, 0.7); return;
      }
      const counter = F.move === 'windup';
      const dmg = Math.round(d.dmg * (counter ? 1.5 : 1) * (0.9 + Math.random() * 0.2)); // a counter as they wind up hits harder
      this.fight.them = Math.max(0, this.fight.them - dmg);
      this.opp.fight = { move: 'hit', t: 0 }; this.oppKnock = move === 'kick' ? 0.7 : 0.4; this.lastHitAt = performance.now();
      if (counter) { F.move = ''; F.tele = 0; F.next = 1.2 / F.f.speed; this.onAnnounce('反擊！', 'combo'); }
      F.combo++; if (F.combo >= 3) this.onAnnounce(`${F.combo} 連擊！`, 'combo');
      this.onSound(move === 'kick' ? 'kick' : 'punch'); this.onShake(move === 'kick' ? 0.5 : 0.25);
      const hp = V(p.x - 0.4, 1.4 + Math.random() * 0.5, p.z);
      fx.spawn(move === 'kick' ? '💥' : '👊', '#ff8a3c', hp, V(0, 1, 0), move === 'kick' ? 1.8 : 1.3, 0.6);
      fx.spawn(`-${dmg}`, counter ? '#ffd447' : '#ffffff', hp.clone().add(V(0, 0.5, 0)), V(0.3, 1.3, 0), 1.2, 0.9);
      for (let k = 0; k < 5; k++) fx.spawn(k % 2 ? '✦' : '💦', '#ffffff', hp, V((Math.random() - 0.2) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 2), 0.6, 0.45);
      if (this.fight.them <= 0) this.finish(true, me);
    }, d.hitAt * 1000);
    return blocked ? '被擋下了！' : '';
  }
  release(me: Chick) { if (this.fight) { this.fight.blocking = false; if (me.fight?.move === 'block') me.fight = { move: 'guard', t: 0 }; } }

  private finish(won: boolean, me: Chick) {
    const F = this.fight!; F.over = 1;
    me.fight = { move: won ? 'win' : 'ko', t: 0 };
    this.onAnnounce(won ? 'K.O.!' : 'DOWN…', 'ko'); this.onSound('bell'); this.onShake(0.8); if (won) this.onSound('cheer');
    for (const c of this.crowd) { c.playEmote(won ? 'jump' : 'heart'); c.say(won ? '好厲害！🎉' : '再接再厲！'); }
    if (this.opp) this.opp.fight = { move: won ? 'ko' : 'win', t: 0 };
    const rec = loadRecord(); const e = rec[F.f.id] ?? { w: 0, l: 0 }; if (won) e.w++; else e.l++; rec[F.f.id] = e; saveRecord(rec);
    // the bout ends when the ceremony does (on the game's own clock, however slow the device)
    if (this.opp) { this.crown(won ? me : this.opp, won ? this.opp : me, won ? '你' : F.f.name); this.pendingEnd = () => this.onEnd(won, F.f); }
    else setTimeout(() => this.onEnd(won, F.f), 1800);
  }

  /** the coach comes into the ring and holds the winner's wing up for the crowd */
  crown(win: Chick, lose: Chick, name: string) {
    this.ceremony = { t: 0, win, lose, name, announced: false };
  }
  private updateCeremony(dt: number, t: number, fx: FX) {
    const c = this.ceremony; if (!c) return;
    c.t += dt;
    const R = MUAY_RING, co = this.coach.root, w = c.win.root.position;
    // stand at the winner's right (they face the crowd at +z, so that's -x of them)
    const to = new THREE.Vector3(w.x - 2.0, R.h + 0.005, w.z + 0.05);
    if (c.t < 1.2) {
      // over to the ring and up through the ropes
      const u = c.t / 1.2, e = u * u * (3 - 2 * u);
      co.position.lerpVectors(this.coachHome, to, e); co.position.y = (R.h + 0.005) * Math.min(1, Math.max(0, (u - 0.55) / 0.3)) + Math.sin(Math.min(1, u) * Math.PI) * 0.35;
      co.rotation.y = Math.atan2(to.x - this.coachHome.x, to.z - this.coachHome.z);
      this.coach.moving = true;
    } else if (c.t < 4.8) {
      this.coach.moving = false;
      co.position.copy(to); co.rotation.y = 0; c.win.root.rotation.y = 0;
      this.coach.fight = { move: 'ref', t: 0 }; c.win.fight = { move: 'raised', t: c.t };
      if (!c.announced) {
        c.announced = true;
        this.onAnnounce(`WINNER 🏆 ${c.name}`, 'big'); this.onSound('cheer'); this.onSound('bell');
        this.coach.say(c.name === '你' ? '勝者——就是你！' : `勝者——${c.name}！`);
        for (const cr of this.crowd) { cr.playEmote('jump'); cr.say(['好棒！👏', '冠軍！', '太強了！', '🎉🎉'][Math.floor(Math.random() * 4)]); }
      }
      if (Math.floor(c.t / 0.25) !== Math.floor((c.t - dt) / 0.25)) {
        for (let k = 0; k < 4; k++) fx.spawn(['▮', '★', '✦', '▮'][k], ['#ff5a6e', '#ffd447', '#5bb8f0', '#7ed36a'][k], new THREE.Vector3(w.x + (Math.random() - 0.5) * 3, R.h + 3.6, w.z + (Math.random() - 0.5) * 2), new THREE.Vector3((Math.random() - 0.5) * 0.8, -1.2, 0), 1.0, 1.6);
      }
    } else {
      // back to the corner of the hall
      co.position.copy(this.coachHome); co.rotation.y = this.coachRy; this.coach.fight = null;
      if (c.win.fight?.move === 'raised') c.win.fight = { move: 'win', t: 0 };
      this.ceremony = null;
      const end = this.pendingEnd; this.pendingEnd = null; end?.();
    }
    void t;
  }

  /** leave the ring: the opponent goes back to the bench */
  stop(me: Chick | null) {
    if (this.ceremony) { this.coach.root.position.copy(this.coachHome); this.coach.root.rotation.y = this.coachRy; this.coach.fight = null; this.ceremony = null; }
    this.pendingEnd = null;
    if (this.opp) { this.opp.dispose(); this.opp = null; }
    this.fight = null; if (me) me.fight = null;
  }

  /** while the winner is being crowned: the point between them and the coach, for the camera */
  ceremonyMid() { const c = this.ceremony; if (!c || c.t < 1.0) return null; const a = c.win.root.position, b = this.coach.root.position; return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; }

  /** where the opponent stands (for facing it, and for footwork) */
  oppPos() { return this.opp ? this.opp.root.position : null; }

  update(t: number, dt: number, roomId: string | null, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number; chick: Chick } | null) {
    const inside = roomId === MUAY_HALL.id;
    this.hall.visible = inside; this.coach.root.visible = inside; for (const c of this.crowd) c.root.visible = inside;
    if (this.opp) this.opp.root.visible = inside;
    if (!inside) return;
    if (!this.ceremony) lookAtVisitor(this.coach, me, dt);
    this.coach.update(dt, t, fx, camDir);
    this.updateCeremony(dt, t, fx);
    for (const c of this.crowd) { c.update(dt, t, fx, camDir); if (this.fight && Math.random() < dt * 0.4) c.playEmote(Math.random() < 0.5 ? 'jump' : 'heart'); }
    for (const [k, b] of this.bags.entries()) b.rotation.z = Math.sin(t * 1.3 + k) * 0.03;
    if (me && !this.fight && Math.hypot(me.x - this.coach.root.position.x, me.z - this.coach.root.position.z) < 4 && t - this.greeted > 40) {
      this.greeted = t; this.coach.say(['想打一場嗎？走進紅色角就可以挑戰！', '下巴收好，看準對手出招的時機！', '對手舉手準備出招時，按「防守」就擋得住', '踢腿最痛，但動作比較慢喔', '找朋友來！一個站紅角、一個站藍角就能對打'][Math.floor(Math.random() * 5)]); this.coach.playEmote('wave');
    }
    const F = this.fight;
    if (!F || !this.opp || !me) return;
    this.opp.update(dt, t, fx, camDir);
    this.approach = Math.min(1, this.approach + dt * 1.1); // walk in to the middle after the bell
    if (F.over) return;
    F.t += dt; F.youCd = Math.max(0, F.youCd - dt);
    // the opponent: wait, wind up (you see it coming: a "!" over their head), then strike
    if (F.move === '') { F.next -= dt; if (F.next <= 0) { F.move = 'windup'; F.tele = 0.75 / F.f.speed + 0.15; fx.spawn('❗', '#ff5a4f', V(this.opp.root.position.x, 2.6, this.opp.root.position.z), V(0, 0.4, 0), 0.8, 0.8); this.opp.fight = { move: 'guard', t: 0 }; } }
    else if (F.move === 'windup') {
      F.tele -= dt;
      if (F.tele <= 0) {
        const kind = Math.random() < 0.35 ? 'kick' : Math.random() < 0.5 ? 'jab' : 'cross';
        this.opp.fight = { move: kind as 'kick' | 'jab' | 'cross', t: 0 };
        F.move = 'attack'; F.tele = 0.25;
      }
    } else if (F.move === 'attack') {
      F.tele -= dt;
      if (F.tele <= 0) {
        const p = me.chick.root.position;
        this.oppStep = 0.7;
        if (Math.hypot(p.x - this.opp.root.position.x, p.z - this.opp.root.position.z) > REACH + 0.25) {
          // you stepped back out of reach as it came
          fx.spawn('閃開了！', '#7ee7a0', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.3, 0.7); F.combo = 0;
        } else if (F.blocking) { fx.spawn('擋住！', '#7ec8ff', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.3, 0.7); F.you = Math.max(0, F.you - Math.round(F.f.power * 0.15)); this.onSound('block'); this.meKnock = 0.2; this.onShake(0.1); }
        else {
          const dmg = Math.round(F.f.power * (0.85 + Math.random() * 0.3)); F.you = Math.max(0, F.you - dmg); F.combo = 0;
          me.chick.fight = { move: 'hit', t: 0 }; this.meKnock = 0.55; this.onShake(0.45); this.onSound(this.opp.fight?.move === 'kick' ? 'kick' : 'punch');
          fx.spawn('💢', '#ff5a4f', V(p.x + 0.3, 1.8, p.z), V(0, 0.8, 0), 1.6, 0.6);
          fx.spawn(`-${dmg}`, '#ff5a4f', V(p.x + 0.3, 2.3, p.z), V(-0.3, 1.3, 0), 1.2, 0.9);
        }
        if (F.you <= 0) this.finish(false, me.chick);
        F.move = ''; F.next = (0.8 + Math.random() * 1.4) / F.f.speed;
      }
    }
    // footwork: steps in decay back, knockbacks push apart, the opponent circles and bounces
    this.meStep *= Math.exp(-dt * 7); this.oppStep *= Math.exp(-dt * 7); this.meKnock *= Math.exp(-dt * 6); this.oppKnock *= Math.exp(-dt * 6);
    if (F.move === '') this.oppSide += dt * F.f.speed * 0.9;
    const r = MUAY_RING, o = this.opp.root, mp = me.chick.root.position;
    // the opponent stalks you round the ring: closing to just inside reach, drifting sideways as
    // it waits, and pressing in once it has wound up a strike
    {
      let ux = this.oppX - mp.x, uz = this.oppZ - mp.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
      const want = F.move === 'windup' || F.move === 'attack' ? 1.95 : 2.25, side = Math.sin(this.oppSide) * 0.6;
      const tx = mp.x + ux * want - uz * side * 0.4, tz = mp.z + uz * want + ux * side * 0.4;
      const k = Math.min(1, dt * 1.6 * F.f.speed);
      const nb = inRing(this.oppX + (tx - this.oppX) * k, this.oppZ + (tz - this.oppZ) * k); this.oppX = nb.x; this.oppZ = nb.z;
      // footwork on top: lunging in to strike, knocked back when hit
      o.position.set(this.oppX - ux * this.oppStep * 0.5 + ux * this.oppKnock, r.h + Math.abs(Math.sin(t * 6)) * 0.04, this.oppZ - uz * this.oppStep * 0.5 + uz * this.oppKnock);
    }
    o.rotation.y = Math.atan2(mp.x - o.position.x, mp.z - o.position.z);
    if (F.move === 'windup' && Math.random() < dt * 2) this.opp.say(['看招！', '喝！', '接好了！'][Math.floor(Math.random() * 3)]);
    // settle back into guard after a move
    for (const c of [me.chick, this.opp]) if (c.fight && c.fight.move !== 'block' && c.fight.move !== 'guard' && c.fight.t > 0.6) c.fight = { move: 'guard', t: 0 };
  }
}
void INK;
