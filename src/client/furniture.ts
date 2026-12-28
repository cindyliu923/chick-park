import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon } from './chick';
import { pottedPlant } from './interiors';
import type { FurnitureId } from '../shared/constants';

// Furniture for the homes in 小雞村. Each piece is built round its own middle on the floor, its
// front toward +z, the size its footprint says (constants.ts FURNITURE), and made like the real
// thing: legs and frames that hold it up, soft corners on anything upholstered, nothing floating.

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const soft = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
const texBase = new Map<string, THREE.Texture>();
function tex(file: string, rx: number, ry = rx) {
  let b = texBase.get(file);
  if (!b) { b = new THREE.TextureLoader().load(`/scenery/${file}.webp`); b.colorSpace = THREE.SRGBColorSpace; texBase.set(file, b); }
  const t = b.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
}
const WOOD = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 1), color: '#b5835a' });
const WOOD_L = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 1), color: '#d9b48a' });
const WOOD_D = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 1), color: '#7a5238' });
const BRASS = toon('#d9b45a'), IRON = toon('#3f3a38'), WHITE = toon('#fbfaf6'), CLOTH = toon('#fffaf0');
const BOOKS = ['#c8553d', '#4f7fb0', '#e9a23b', '#6aa36a', '#7a5a9a', '#f2c46b', '#3f6f6a'];
const legs4 = (g: THREE.Object3D, w: number, d: number, h: number, t: number, m: THREE.Material, inset = 0.04) => {
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mesh(g, box(t, h, t), m, sx * (w / 2 - inset - t / 2), h / 2, sz * (d / 2 - inset - t / 2));
};
/** books standing on a shelf from x0 to x1, at height y */
function books(g: THREE.Object3D, x0: number, x1: number, y: number, z: number, seed: number, depth = 0.24) {
  let x = x0;
  for (let k = 0; x < x1 - 0.05; k++) {
    const w = 0.04 + ((k * 7 + seed * 3) % 4) * 0.014, h = 0.22 + ((k * 5 + seed) % 4) * 0.03;
    if (x + w > x1) break;
    const b = mesh(g, box(w, h, depth), toon(BOOKS[(k + seed * 2) % BOOKS.length]), x + w / 2, y + h / 2, z);
    if ((k + seed) % 9 === 4) { b.rotation.z = -0.18; b.position.x += 0.02; }
    x += w + 0.006;
  }
}

function bed() {
  const g = new THREE.Group(), bw = 1.6, bl = 2.1;
  mesh(g, box(bw, 0.26, bl), WOOD, 0, 0.27, 0.05);
  legs4(g, bw, bl, 0.16, 0.09, WOOD, 0); // (stubby legs under the frame)
  // the headboard: posts and a panel, a rounded rail on top
  mesh(g, box(bw + 0.1, 0.95, 0.08), WOOD, 0, 0.62, -bl / 2 + 0.02);
  for (const s of [-1, 1]) mesh(g, box(0.1, 1.12, 0.1), WOOD_D, s * (bw / 2 + 0.03), 0.56, -bl / 2 + 0.02);
  mesh(g, new THREE.CylinderGeometry(0.055, 0.055, bw + 0.16, 12).rotateZ(Math.PI / 2), WOOD_D, 0, 1.12, -bl / 2 + 0.02);
  mesh(g, box(bw + 0.06, 0.4, 0.07), WOOD, 0, 0.42, bl / 2 + 0.06); // the footboard
  // mattress, quilt folded back, pillows
  mesh(g, soft(bw - 0.08, 0.2, bl - 0.12, 0.06), CLOTH, 0, 0.5, 0.06);
  mesh(g, soft(bw - 0.02, 0.07, bl * 0.6, 0.03), toon('#8fc7e8'), 0, 0.62, bl * 0.2);
  mesh(g, soft(bw - 0.02, 0.09, 0.22, 0.04), WHITE, 0, 0.63, bl * 0.2 - bl * 0.3);
  for (let k = 0; k < 4; k++) mesh(g, box(bw * 0.97, 0.006, 0.03), toon('#6fa9cf'), 0, 0.657, bl * 0.2 - bl * 0.2 + k * 0.3);
  for (const s of [-1, 1]) mesh(g, soft(0.62, 0.15, 0.38, 0.07), WHITE, s * 0.38, 0.66, -bl / 2 + 0.33);
  return g;
}
function nightstand() {
  const g = new THREE.Group();
  mesh(g, box(0.5, 0.5, 0.42), WOOD, 0, 0.29, 0);
  legs4(g, 0.5, 0.42, 0.05, 0.05, WOOD_D, 0.02);
  mesh(g, box(0.44, 0.17, 0.02), toon('#9c6a44'), 0, 0.42, 0.215); mesh(g, box(0.44, 0.17, 0.02), toon('#9c6a44'), 0, 0.22, 0.215);
  for (const y of [0.42, 0.22]) mesh(g, new THREE.SphereGeometry(0.022, 8, 6), BRASS, 0, y, 0.235);
  // a little lamp on top
  mesh(g, new THREE.CylinderGeometry(0.06, 0.08, 0.04, 14), toon('#e9e0d0'), -0.08, 0.56, -0.04);
  rod(g, V3(-0.08, 0.58, -0.04), V3(-0.08, 0.8, -0.04), 0.012, BRASS);
  mesh(g, new THREE.CylinderGeometry(0.09, 0.14, 0.16, 18, 1, true), toon('#fff1c4', { side: THREE.DoubleSide }), -0.08, 0.84, -0.04);
  mesh(g, box(0.14, 0.03, 0.1), toon('#6aa36a'), 0.12, 0.555, 0.05); // a book on it
  return g;
}
function dining() {
  const g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.62, 0.62, 0.05, 32), WOOD, 0, 0.74, 0);
  mesh(g, new THREE.CylinderGeometry(0.06, 0.08, 0.7, 12), WOOD, 0, 0.37, 0);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; const f = mesh(g, box(0.5, 0.05, 0.07), WOOD, Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22); f.rotation.y = -a; }
  mesh(g, new THREE.CylinderGeometry(0.05, 0.06, 0.2, 12), toon('#7fb6d9'), 0.1, 0.87, -0.05);
  for (let k = 0; k < 5; k++) mesh(g, new THREE.SphereGeometry(0.04, 8, 6), toon(['#ff7aa2', '#ffd447', '#ffffff', '#ff9a4d', '#c58bff'][k]), 0.1 + Math.cos(k * 1.3) * 0.06, 1.02 + (k % 2) * 0.03, -0.05 + Math.sin(k * 1.3) * 0.06);
  for (const s of [-1, 1]) {
    const ch = new THREE.Group(); ch.position.set(0, 0, s * 0.92); ch.rotation.y = s > 0 ? Math.PI : 0; g.add(ch);
    mesh(ch, box(0.44, 0.05, 0.42), WOOD, 0, 0.46, 0);
    legs4(ch, 0.44, 0.42, 0.46, 0.04, WOOD, 0.01);
    for (const sx of [-1, 1]) mesh(ch, box(0.04, 0.5, 0.04), WOOD, sx * 0.19, 0.73, -0.19);
    for (const y of [0.62, 0.9]) mesh(ch, box(0.38, 0.06, 0.03), WOOD, 0, y, -0.19);
    mesh(ch, soft(0.36, 0.05, 0.34, 0.02), toon('#e98f8f'), 0, 0.5, 0.01);
  }
  return g;
}
function bookcase() {
  const g = new THREE.Group(), w = 1.3, h = 1.8, d = 0.4;
  mesh(g, box(w, h, 0.03), WOOD, 0, h / 2, -d / 2 + 0.015);
  for (const s of [-1, 1]) mesh(g, box(0.05, h, d), WOOD, s * (w / 2 - 0.025), h / 2, 0);
  mesh(g, box(w, 0.05, d), WOOD, 0, h - 0.025, 0); mesh(g, box(w - 0.1, 0.08, 0.02), WOOD_D, 0, 0.04, d / 2 - 0.01);
  for (let sh = 0; sh < 4; sh++) {
    const y = 0.08 + sh * 0.43; mesh(g, box(w - 0.1, 0.035, d - 0.03), WOOD, 0, y, 0);
    if (sh < 3) books(g, -w / 2 + 0.07, w / 2 - (sh === 1 ? 0.4 : 0.07), y + 0.018, 0.02, sh);
  }
  { const pl = pottedPlant(0.55); pl.position.set(0.38, 0.08 + 0.43 + 0.018, 0); g.add(pl); }
  mesh(g, new THREE.SphereGeometry(0.07, 12, 10), toon('#ffd447'), 0.35, 0.08 + 3 * 0.43 + 0.09, 0); // a little ornament on top
  return g;
}
function rug() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.CircleGeometry(1.4, 48), toon('#e8c79a')); a.rotation.x = -Math.PI / 2; a.position.y = 0.012; g.add(a);
  const b = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.15, 48), toon('#c8553d')); b.rotation.x = -Math.PI / 2; b.position.y = 0.014; g.add(b);
  const c = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), toon('#c8553d')); c.rotation.x = -Math.PI / 2; c.position.y = 0.014; g.add(c);
  for (const m of [a, b, c]) { (m.material as THREE.Material).polygonOffset = true; (m.material as THREE.Material).polygonOffsetFactor = -1; (m.material as THREE.Material).polygonOffsetUnits = -2; m.receiveShadow = true; }
  return g;
}
function runner() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 480; cv.height = 280; const c = cv.getContext('2d')!;
  c.fillStyle = '#4f6f9a'; c.fillRect(0, 0, 480, 280); c.fillStyle = '#f3e6c8'; c.fillRect(18, 18, 444, 244); c.fillStyle = '#4f6f9a'; c.fillRect(34, 34, 412, 212);
  c.fillStyle = '#e9a23b'; for (let k = 0; k < 5; k++) { c.beginPath(); const x = 80 + k * 80; c.moveTo(x, 140 - 44); c.lineTo(x + 30, 140); c.lineTo(x, 140 + 44); c.lineTo(x - 30, 140); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const r = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  r.rotation.x = -Math.PI / 2; r.position.y = 0.012; r.receiveShadow = true; g.add(r);
  return g;
}
function floorlamp() {
  const g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.18, 0.2, 0.04, 18), IRON, 0, 0.02, 0);
  rod(g, V3(0, 0.03, 0), V3(0, 1.5, 0), 0.02, IRON);
  mesh(g, new THREE.CylinderGeometry(0.16, 0.25, 0.3, 20, 1, true), toon('#fff1c4', { side: THREE.DoubleSide }), 0, 1.6, 0);
  mesh(g, new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff4cf' }), 0, 1.55, 0);
  return g;
}
function plant() { const g = new THREE.Group(); const p = pottedPlant(1.0); g.add(p); return g; }
function fig() {
  const g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.24, 0.19, 0.42, 20), toon('#e9e0d0'), 0, 0.21, 0);
  mesh(g, new THREE.CylinderGeometry(0.22, 0.22, 0.03, 20), toon('#6e4b33'), 0, 0.41, 0);
  const trunk = new THREE.MeshLambertMaterial({ color: '#8a6a48' }), leaf = toon('#3f7f3a'), leaf2 = toon('#5f9a4a');
  rod(g, V3(0, 0.4, 0), V3(0.03, 1.5, 0.02), 0.025, trunk);
  for (let k = 0; k < 22; k++) {
    const y = 0.75 + (k / 22) * 0.95, a = k * 2.4, r = 0.12 + (1 - k / 22) * 0.16;
    const l = mesh(g, new THREE.SphereGeometry(0.11, 10, 8), k % 2 ? leaf : leaf2, Math.cos(a) * r, y, Math.sin(a) * r);
    l.scale.set(1, 0.32, 1.35); l.rotation.set(0.5, -a, 0.3);
    rod(g, V3(0.02, y - 0.05, 0.01), V3(Math.cos(a) * r * 0.7, y, Math.sin(a) * r * 0.7), 0.008, trunk, 5);
  }
  return g;
}
function sofa() {
  const g = new THREE.Group(), w = 2.0, d = 0.88, fab = toon('#8fae7a'), fab2 = toon('#7d9c69');
  legs4(g, w - 0.1, d - 0.1, 0.1, 0.05, WOOD_D);
  mesh(g, soft(w, 0.24, d, 0.06), fab2, 0, 0.22, 0);
  for (const s of [-1, 1]) mesh(g, soft(0.94, 0.16, d - 0.24, 0.07), fab, s * 0.48, 0.41, 0.09); // seat cushions
  mesh(g, soft(w, 0.55, 0.22, 0.08), fab2, 0, 0.55, -d / 2 + 0.11); // back
  for (const s of [-1, 1]) mesh(g, soft(0.48, 0.46, 0.2, 0.08), fab, s * 0.47, 0.62, -d / 2 + 0.26).rotation.x = -0.12; // back cushions
  for (const s of [-1, 1]) mesh(g, soft(0.18, 0.5, d, 0.08), fab2, s * (w / 2 - 0.09), 0.43, 0); // arms
  mesh(g, soft(0.36, 0.3, 0.12, 0.06), toon('#f2c46b'), -0.62, 0.6, -0.08).rotation.set(-0.2, 0.25, 0.1); // a throw pillow
  return g;
}
function armchair() {
  const g = new THREE.Group(), w = 0.88, d = 0.84, fab = toon('#e2a17a'), fab2 = toon('#cf8d66');
  legs4(g, w - 0.08, d - 0.08, 0.12, 0.05, WOOD_D);
  mesh(g, soft(w, 0.24, d, 0.06), fab2, 0, 0.24, 0);
  mesh(g, soft(w - 0.3, 0.14, d - 0.24, 0.06), fab, 0, 0.42, 0.08);
  mesh(g, soft(w, 0.58, 0.2, 0.08), fab2, 0, 0.6, -d / 2 + 0.1);
  for (const s of [-1, 1]) mesh(g, soft(0.15, 0.46, d, 0.07), fab2, s * (w / 2 - 0.075), 0.47, 0);
  return g;
}
function coffee() {
  const g = new THREE.Group(), w = 1.1, d = 0.6;
  mesh(g, soft(w, 0.05, d, 0.02), WOOD_L, 0, 0.42, 0);
  legs4(g, w, d, 0.4, 0.05, WOOD_L, 0.05);
  mesh(g, box(w - 0.2, 0.025, d - 0.16), WOOD_L, 0, 0.12, 0); // the shelf underneath
  mesh(g, box(0.26, 0.04, 0.2), toon('#4f7fb0'), -0.25, 0.155, 0); // magazines on it
  // a mug and a plate of biscuits on top
  mesh(g, new THREE.CylinderGeometry(0.04, 0.035, 0.09, 14), WHITE, 0.25, 0.49, 0.05);
  mesh(g, new THREE.TorusGeometry(0.025, 0.008, 6, 12), WHITE, 0.295, 0.49, 0.05).rotation.y = Math.PI / 2;
  mesh(g, new THREE.CylinderGeometry(0.11, 0.09, 0.015, 20), WHITE, -0.2, 0.452, -0.05);
  for (let k = 0; k < 3; k++) mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.012, 12), toon('#d9a35a'), -0.2 + (k - 1) * 0.05, 0.466, -0.05 + (k % 2) * 0.03);
  return g;
}
function tv() {
  const g = new THREE.Group(), w = 1.6, d = 0.44;
  mesh(g, box(w, 0.42, d), WOOD_L, 0, 0.27, 0);
  legs4(g, w, d, 0.06, 0.05, IRON, 0.04);
  for (const s of [-1, 1]) { mesh(g, box(w / 2 - 0.04, 0.34, 0.02), toon('#c99d6e'), s * w / 4, 0.27, d / 2 + 0.005); mesh(g, box(0.1, 0.02, 0.02), BRASS, s * 0.12, 0.4, d / 2 + 0.02); }
  // the television on its stand: a slim black screen, a grey bezel
  mesh(g, box(0.36, 0.02, 0.2), IRON, 0, 0.49, -0.04); mesh(g, box(0.06, 0.12, 0.04), IRON, 0, 0.55, -0.06);
  mesh(g, box(1.26, 0.74, 0.05), toon('#2b2d31'), 0, 0.98, -0.06);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.68), new THREE.MeshBasicMaterial({ color: '#1b2a3a' })); scr.position.set(0, 0.98, -0.034); scr.name = 'tvScreen'; g.add(scr);
  mesh(g, new THREE.SphereGeometry(0.012, 6, 5), toon('#ff5a4f'), 0.58, 0.63, -0.034);
  return g;
}
function wardrobe() {
  const g = new THREE.Group(), w = 1.2, h = 1.95, d = 0.58;
  mesh(g, box(w, h - 0.1, d), WOOD, 0, 0.1 + (h - 0.1) / 2, 0);
  mesh(g, box(w + 0.06, 0.06, d + 0.04), WOOD_D, 0, h + 0.03, 0); // the cornice
  mesh(g, box(w - 0.04, 0.1, d - 0.04), WOOD_D, 0, 0.05, 0); // plinth
  for (const s of [-1, 1]) {
    mesh(g, box(w / 2 - 0.04, h - 0.22, 0.02), toon('#c08d5e'), s * w / 4, 0.1 + (h - 0.1) / 2, d / 2 + 0.005);
    mesh(g, box(w / 2 - 0.16, h - 0.5, 0.01), toon('#b07d50'), s * w / 4, 0.1 + (h - 0.1) / 2, d / 2 + 0.017);
    mesh(g, new THREE.SphereGeometry(0.025, 8, 6), BRASS, s * 0.06, 1.05, d / 2 + 0.03);
  }
  return g;
}
function desk() {
  const g = new THREE.Group(), w = 1.2, d = 0.6, z0 = -0.27;
  mesh(g, box(w, 0.04, d), WOOD_L, 0, 0.74, z0);
  mesh(g, box(0.42, 0.68, d - 0.04), WOOD_L, w / 2 - 0.23, 0.36, z0); // the drawers' pedestal
  for (const y of [0.58, 0.36, 0.14]) { mesh(g, box(0.38, 0.19, 0.02), toon('#c99d6e'), w / 2 - 0.23, y, z0 + d / 2 - 0.01); mesh(g, box(0.1, 0.02, 0.02), BRASS, w / 2 - 0.23, y + 0.04, z0 + d / 2 + 0.005); }
  for (const sz of [-1, 1]) mesh(g, box(0.04, 0.72, 0.04), WOOD_L, -w / 2 + 0.05, 0.36, z0 + sz * (d / 2 - 0.05));
  // a lamp, a laptop and a pen pot
  rod(g, V3(-0.42, 0.76, z0 - 0.15), V3(-0.38, 1.05, z0 - 0.1), 0.012, IRON); mesh(g, new THREE.CylinderGeometry(0.06, 0.07, 0.02, 12), IRON, -0.42, 0.77, z0 - 0.15);
  mesh(g, new THREE.ConeGeometry(0.08, 0.1, 14, 1, true), toon('#4f7fb0', { side: THREE.DoubleSide }), -0.34, 1.04, z0 - 0.06).rotation.x = 0.9;
  mesh(g, box(0.36, 0.015, 0.25), toon('#c9ccd1'), 0.05, 0.765, z0 + 0.05);
  const lid = mesh(g, box(0.36, 0.24, 0.012), toon('#c9ccd1'), 0.05, 0.88, z0 - 0.08); lid.rotation.x = -0.2;
  mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.1, 12), toon('#e9a23b'), 0.42, 0.81, z0 - 0.15);
  for (let k = 0; k < 3; k++) rod(g, V3(0.42 + (k - 1) * 0.012, 0.85, z0 - 0.15), V3(0.42 + (k - 1) * 0.02, 0.93, z0 - 0.15 + (k - 1) * 0.01), 0.005, toon(BOOKS[k]), 4);
  // the chair, tucked in a little
  const ch = new THREE.Group(); ch.position.set(-0.15, 0, 0.3); g.add(ch);
  mesh(ch, soft(0.44, 0.06, 0.42, 0.02), toon('#4f6f9a'), 0, 0.48, 0);
  rod(ch, V3(0, 0.1, 0), V3(0, 0.45, 0), 0.025, IRON);
  for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; rod(ch, V3(0, 0.08, 0), V3(Math.cos(a) * 0.24, 0.04, Math.sin(a) * 0.24), 0.015, IRON); mesh(ch, new THREE.SphereGeometry(0.03, 8, 6), IRON, Math.cos(a) * 0.24, 0.03, Math.sin(a) * 0.24); }
  mesh(ch, soft(0.42, 0.42, 0.05, 0.02), toon('#4f6f9a'), 0, 0.78, 0.2);
  rod(ch, V3(0, 0.5, 0.18), V3(0, 0.6, 0.2), 0.015, IRON);
  return g;
}
function piano() {
  const g = new THREE.Group(), w = 1.48, d = 0.6, black = new THREE.MeshLambertMaterial({ color: '#1f1c1c' });
  mesh(g, box(w, 1.22, 0.36), black, 0, 0.61, -d / 2 + 0.18);
  mesh(g, box(w, 0.06, 0.42), black, 0, 1.25, -d / 2 + 0.2); // the lid
  for (const s of [-1, 1]) { mesh(g, box(0.06, 0.78, d), black, s * (w / 2 - 0.03), 0.39, 0); mesh(g, box(0.07, 0.06, 0.07), black, s * (w / 2 - 0.04), 0.03, d / 2 - 0.05); }
  mesh(g, box(w - 0.12, 0.08, 0.26), black, 0, 0.7, d / 2 - 0.17); // the keybed
  mesh(g, box(w - 0.16, 0.025, 0.16), WHITE, 0, 0.755, d / 2 - 0.14);
  for (let k = 0; k < 36; k++) { if ([1, 4, 8, 11, 15, 18, 22, 25, 29, 32].every((n) => n !== k % 36)) continue; mesh(g, box(0.022, 0.025, 0.09), black, -w / 2 + 0.1 + k * 0.0365, 0.78, d / 2 - 0.17); }
  for (let k = 0; k < 35; k++) mesh(g, box(0.002, 0.026, 0.16), toon('#d8d4cc'), -w / 2 + 0.08 + k * 0.0378, 0.756, d / 2 - 0.14);
  mesh(g, box(0.5, 0.26, 0.02), WHITE, 0, 1.0, -d / 2 + 0.37).rotation.x = -0.15; // sheet music
  for (const s of [-1, 1]) mesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), BRASS, s * 0.12, 0.12, d / 2 - 0.2).rotation.x = Math.PI / 2; // pedals
  return g;
}
function aquarium() {
  const g = new THREE.Group(), w = 1.0, d = 0.42;
  mesh(g, box(w + 0.04, 0.7, d + 0.02), WOOD_D, 0, 0.35, 0); // the cabinet it stands on
  for (const s of [-1, 1]) mesh(g, box(w / 2 - 0.05, 0.6, 0.02), WOOD, s * w / 4, 0.35, d / 2 + 0.005);
  const glass = new THREE.MeshLambertMaterial({ color: '#cfefff', transparent: true, opacity: 0.25, depthWrite: false });
  const water = new THREE.MeshLambertMaterial({ color: '#5fc1e8', transparent: true, opacity: 0.45, depthWrite: false });
  mesh(g, box(w - 0.04, 0.42, d - 0.04), water, 0, 0.92, 0).castShadow = false;
  const tank = mesh(g, box(w, 0.5, d), glass, 0, 0.96, 0); tank.castShadow = false; tank.renderOrder = 2;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mesh(g, box(0.025, 0.5, 0.025), IRON, x * (w / 2 - 0.012), 0.96, z * (d / 2 - 0.012));
  mesh(g, box(w + 0.02, 0.05, d + 0.02), IRON, 0, 1.235, 0); // the lid with its light
  mesh(g, box(w - 0.04, 0.04, d - 0.04), toon('#e9dcc0'), 0, 0.73, 0); // gravel
  for (let k = 0; k < 5; k++) { const p = mesh(g, new THREE.ConeGeometry(0.03, 0.28 + (k % 3) * 0.06, 6), toon(k % 2 ? '#3f9a4a' : '#5fb85a'), -0.38 + k * 0.18, 0.88, -0.1 + (k % 2) * 0.08); p.rotation.z = (k % 2 ? 0.15 : -0.12); }
  mesh(g, new THREE.SphereGeometry(0.06, 10, 8), toon('#9a948a'), 0.3, 0.77, 0.06).scale.y = 0.6;
  const cols = ['#ff8a3d', '#ffd447', '#ff5a7a', '#5fb2ff'];
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Group(); f.position.set(-0.3 + k * 0.2, 0.86 + (k % 2) * 0.12, -0.05 + (k % 3) * 0.05); f.rotation.y = k % 2 ? Math.PI : 0; g.add(f);
    const body = mesh(f, new THREE.SphereGeometry(0.035, 10, 8), toon(cols[k]), 0, 0, 0); body.scale.set(1.4, 1, 0.6);
    const tail = mesh(f, new THREE.ConeGeometry(0.025, 0.04, 6), toon(cols[k]), -0.06, 0, 0); tail.rotation.z = Math.PI / 2;
  }
  return g;
}
function fridge() {
  const g = new THREE.Group(), w = 0.7, d = 0.68, h = 1.75, body = toon('#eef1f3');
  mesh(g, soft(w, h - 0.04, d, 0.04), body, 0, 0.04 + (h - 0.04) / 2, 0);
  mesh(g, box(w - 0.04, 0.05, d - 0.06), IRON, 0, 0.025, 0); // the kick plate
  mesh(g, box(w - 0.02, 0.008, 0.02), toon('#c9ccd1'), 0, 1.12, d / 2 + 0.002); // the gap between the doors
  for (const [y, l] of [[1.4, 0.3], [0.75, 0.45]] as const) mesh(g, soft(0.035, l, 0.045, 0.015), toon('#b7bcc4'), w / 2 - 0.08, y, d / 2 + 0.03);
  // magnets and a note on the door
  mesh(g, box(0.16, 0.2, 0.004), toon('#fff3a8'), -0.12, 1.42, d / 2 + 0.004);
  for (const [x, y, c] of [[-0.12, 1.53, '#e3483c'], [0.08, 0.9, '#4f7fb0'], [-0.15, 0.7, '#6aa36a']] as const) mesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10).rotateX(Math.PI / 2), toon(c), x, y, d / 2 + 0.008);
  return g;
}

const BUILD: Record<FurnitureId, () => THREE.Group> = { bed, nightstand, dining, bookcase, rug, floorlamp, plant, sofa, armchair, coffee, tv, wardrobe, desk, piano, aquarium, fridge, fig, runner };
/** a piece of furniture, ready to place (its parts share their shape and look with the others of its kind) */
export function buildFurniture(t: FurnitureId) { const g = (BUILD[t] ?? plant)(); g.userData.furniture = t; return g; }
