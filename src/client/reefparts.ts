import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, toon } from './chick';

// The seabed's living things and rocks, shaped like the real ones: lumpy boulders with weed on
// them, branching coral that forks and tapers, brain coral with its grooves, lace-like sea fans,
// tube sponges, anemones, starfish, kelp with long ribbon blades and air bladders, and fish with
// fins. Plus the dappled light (caustics) that dances on sand under a sunny sea.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
function noise3(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const s = (t: number) => t * t * (3 - 2 * t), u = s(fx), v = s(fy), w = s(fz);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(ix + dx, iy + dy, iz + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

/** a weathered boulder: a lumpy rounded stone, darker underneath, with green weed on top */
export function boulder(size: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(size, 4);
  const p = g.attributes.position as THREE.BufferAttribute, col: number[] = [], c = new THREE.Color();
  const stone = new THREE.Color('#6d8597'), dark = new THREE.Color('#3f5466'), weed = new THREE.Color('#6f9a5a');
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = v.clone().normalize();
    const k = 0.78 + noise3(n.x * 1.6 + seed, n.y * 1.6, n.z * 1.6) * 0.35 + noise3(n.x * 5 + seed, n.y * 5, n.z * 5) * 0.08;
    v.copy(n).multiplyScalar(size * k); if (v.y < -size * 0.2) v.y = -size * 0.2 - (v.y + size * 0.2) * 0.15; // flat-ish bottom sitting in the sand
    p.setXYZ(i, v.x, v.y, v.z);
    c.copy(dark).lerp(stone, Math.min(1, Math.max(0, (n.y + 0.4) / 1.2)));
    if (n.y > 0.45 && noise3(n.x * 4 + seed, n.y * 4, n.z * 4) > 0.5) c.lerp(weed, 0.7);
    c.multiplyScalar(0.92 + hash(i, seed, 1) * 0.12);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** a tube that tapers and bends along a curve */
function tube(pts: THREE.Vector3[], r0: number, r1: number, segs = 10, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i <= segs; i++) {
    const c = curve.getPointAt(i / segs), r = r0 + (r1 - r0) * (i / segs);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j, v = V(p.getX(k), p.getY(k), p.getZ(k)).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  return geo;
}

/** branching (staghorn) coral: a few trunks that fork twice, tapering to rounded tips */
export function branchCoral(color: string, seed: number) {
  const geos: THREE.BufferGeometry[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const bend = V(hash(seed, depth, len) - 0.5, 0.2, hash(len, seed, depth) - 0.5).multiplyScalar(0.4);
    const mid = from.clone().addScaledVector(dir, len * 0.5).addScaledVector(bend, len * 0.3), end = from.clone().addScaledVector(dir, len).addScaledVector(bend, len * 0.5);
    geos.push(tube([from, mid, end], r, r * 0.65));
    if (depth === 0) { const tip = new THREE.SphereGeometry(r * 0.75, 8, 6); tip.translate(end.x, end.y, end.z); geos.push(tip); return; }
    for (let k = 0; k < 2; k++) {
      const a = (k ? 1 : -1) * (0.45 + hash(seed, k, depth) * 0.3), axis = V(hash(k, depth, seed) - 0.5, 0, hash(depth, k, seed) - 0.5).normalize();
      grow(end, end.clone().sub(mid).normalize().applyAxisAngle(axis, a), len * 0.72, r * 0.68, depth - 1);
    }
  };
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + seed; grow(V(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1), V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(), 0.6 + hash(k, seed, 9) * 0.3, 0.09, 2); }
  const m = new THREE.Mesh(mergeGeometries(geos.map((g) => g.index ? g.toNonIndexed() : g).map((g) => { g.deleteAttribute('uv'); return g; })), toon(color)); m.castShadow = true;
  return m;
}

/** brain coral: a squashed dome covered in winding grooves */
export function brainCoral(color: string, size: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  const base = new THREE.Color(color);
  x.fillStyle = color; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#' + base.clone().multiplyScalar(0.62).getHexString(); x.lineWidth = 4;
  for (let k = 0; k < 14; k++) { x.beginPath(); let px = Math.random() * 128, py = Math.random() * 128; x.moveTo(px, py); for (let s = 0; s < 12; s++) { px += Math.cos(s * 0.9 + k) * 12; py += Math.sin(s * 1.3 + k * 2) * 12; x.lineTo(px, py); } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.SphereGeometry(size, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t })); m.scale.y = 0.62; m.castShadow = true;
  return m;
}

/** a sea fan: a flat lattice of branches standing up, gently curved */
export function seaFan(color: string, size: number) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d')!;
  x.strokeStyle = color; x.lineCap = 'round';
  const branch = (px: number, py: number, a: number, len: number, w: number, d: number) => {
    const ex = px + Math.cos(a) * len, ey = py - Math.sin(a) * len;
    x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (d > 0) for (const s of [-1, 1]) branch(ex, ey, a + s * (0.35 + Math.random() * 0.2), len * 0.72, w * 0.7, d - 1);
  };
  for (const a of [1.2, 1.57, 1.95]) branch(128, 190, a, 50, 7, 5);
  x.globalAlpha = 0.35; x.lineWidth = 1; for (let k = 0; k < 40; k++) { x.beginPath(); x.moveTo(Math.random() * 256, Math.random() * 170); x.lineTo(Math.random() * 256, Math.random() * 170); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(size * 1.4, size, 8, 1); geo.translate(0, size / 2, 0);
  const p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getX(i) / size, 2) * 0.25 * size);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
}

/** tube sponges: a cluster of open, slightly flared tubes */
export function tubeSponge(color: string, seed: number) {
  const g = new THREE.Group(), m = toon(color, { side: THREE.DoubleSide }), inside = toon('#' + new THREE.Color(color).multiplyScalar(0.55).getHexString());
  for (let k = 0; k < 4; k++) {
    const h = 0.5 + hash(k, seed, 3) * 0.7, r = 0.1 + hash(seed, k, 4) * 0.06, a = (k / 4) * Math.PI * 2;
    const prof = [V(r * 0.8, 0, 0), V(r, h * 0.5, 0), V(r * 1.15, h, 0), V(r * 1.05, h * 1.02, 0)].map((v) => new THREE.Vector2(v.x, v.y));
    const s = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), m); s.position.set(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14); s.rotation.set(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15); g.add(s);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 1.0, 14), inside); hole.rotation.x = -Math.PI / 2; hole.position.y = h * 0.97; s.add(hole);
  }
  return g;
}

/** an anemone: a soft column and a crown of tentacles with round tips (they sway) */
export function anemone(color: string, sway: { m: THREE.Object3D; ph: number }[]) {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.25, 16), toon('#f2c9b8')); col.position.y = 0.12; g.add(col);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, ring = k % 2 ? 0.17 : 0.1;
    const t = new THREE.Group(); t.position.set(Math.cos(a) * ring, 0.25, Math.sin(a) * ring); t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(t);
    const m = new THREE.Mesh(tube([V(0, 0, 0), V(0, 0.18, 0), V(0, 0.34, 0)], 0.035, 0.022, 6, 6), toon(color)); t.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toon('#ffffff')); tip.position.y = 0.35; t.add(tip);
    sway.push({ m: t, ph: a });
  }
  return g;
}

/** a five-armed starfish lying on the sand, with bumps along its arms */
export function starfish(color: string) {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.08 : 0.22; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (k) s.lineTo(px, py); else s.moveTo(px, py); }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.04, bevelSegments: 4, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, toon(color)));
  for (let k = 0; k < 5; k++) for (let j = 1; j < 4; j++) { const a = (k / 5) * Math.PI * 2 + Math.PI / 2, d = j * 0.055; const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), toon('#fff1dc')); b.position.set(Math.cos(a) * d, 0.07, -Math.sin(a) * d); g.add(b); }
  return g;
}

/** a kelp plant: a holdfast, a stipe up through the water, and long wavy ribbon blades each with a gas bladder */
export function kelpPlant(height: number, seed: number, sway: { m: THREE.Object3D; ph: number }[]) {
  const g = new THREE.Group();
  const brown = toon('#6b7a2e'), blade = new THREE.MeshLambertMaterial({ color: '#7f9a3a', side: THREE.DoubleSide });
  const hold = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon('#4a5a22')); g.add(hold);
  let parent: THREE.Object3D = g;
  const segs = Math.max(4, Math.round(height / 0.9));
  for (let s = 0; s < segs; s++) {
    const seg = new THREE.Group(); seg.position.y = s === 0 ? 0.05 : 0.9; parent.add(seg);
    seg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.9, 6).translate(0, 0.45, 0), brown));
    // a blade: a long ribbon with rippled edges, on a little gas float
    const side = s % 2 ? 1 : -1, len = 0.9 + hash(s, seed, 2) * 0.5;
    const geo = new THREE.PlaneGeometry(0.22, len, 1, 8); geo.translate(0, len / 2, 0);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const u = p.getY(i) / len; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1))); p.setZ(i, Math.sin(u * 9 + s) * 0.04); }
    geo.computeVertexNormals();
    const b = new THREE.Mesh(geo, blade); b.position.set(side * 0.06, 0.7, 0); b.rotation.set(0, hash(s, seed, 1) * 3, side * 0.7); seg.add(b);
    const bladder = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon('#8a9a3a')); bladder.position.set(side * 0.05, 0.68, 0); seg.add(bladder);
    sway.push({ m: seg, ph: seed * 0.7 + s * 0.5 });
    parent = seg;
  }
  return g;
}

/** a fish with a real fish shape: a deep body, forked tail, dorsal and side fins, an eye with a shine */
export function fishModel(color: string, size: number, stripe?: string) {
  const g = new THREE.Group(), m = toon(color);
  const prof = [[0, -0.32], [0.05, -0.27], [0.11, -0.12], [0.13, 0.04], [0.1, 0.18], [0.04, 0.27], [0, 0.29]].map(([r, y]) => new THREE.Vector2(r * size, y * size));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), m); body.rotation.x = Math.PI / 2; body.scale.set(0.55, 1, 1.0); g.add(body);
  if (stripe) for (const z of [0.05, -0.1]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.11 * size, 0.018 * size, 4, 16), toon(stripe)); st.scale.set(0.55, 1, 1); st.position.z = z * size; g.add(st); }
  const fin = (w: number, h: number) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * 0.3, h, w, h * 0.6); s.quadraticCurveTo(w * 0.7, h * 0.1, w, -h * 0.1); s.lineTo(0, 0); return new THREE.ShapeGeometry(s); };
  const finM = toon(color, { side: THREE.DoubleSide });
  const tail = new THREE.Group(); tail.position.z = -0.3 * size; g.add(tail); g.userData.tail = tail;
  for (const s of [-1, 1]) { const t = new THREE.Mesh(fin(0.2 * size, 0.14 * size), finM); t.rotation.set(0, -Math.PI / 2, s * 0.5); t.scale.y = s; tail.add(t); }
  const dorsal = new THREE.Mesh(fin(0.22 * size, 0.1 * size), finM); dorsal.rotation.y = -Math.PI / 2; dorsal.position.set(0, 0.11 * size, 0.08 * size); g.add(dorsal);
  for (const s of [-1, 1]) { const pf = new THREE.Mesh(fin(0.08 * size, 0.05 * size), finM); pf.position.set(s * 0.06 * size, -0.02 * size, 0.08 * size); pf.rotation.set(0, s * 2.4, 0.6); g.add(pf); }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03 * size, 8, 6), INK); eye.position.set(s * 0.06 * size, 0.04 * size, 0.18 * size); g.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.01 * size, 6, 4), toon('#ffffff')); shine.position.set(s * 0.075 * size, 0.055 * size, 0.2 * size); g.add(shine);
  }
  return g;
}

/** dappled sunlight on the seabed: a bright network that drifts, added on top of the sand */
/** the light patterns sunlight makes through moving water: a tiling net of bright, bent lines
 *  (where the nearest two of a scatter of points are about equally near), white on black, to add on */
export function causticsTexture() {
  const N = 128, G = 6, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, img = x.createImageData(N, N);
  const pts: number[][] = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) pts.push([(gx + 0.15 + rnd() * 0.7) / G, (gy + 0.15 + rnd() * 0.7) / G]);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u0 = px / N, v0 = py / N, u = u0 + 0.035 * Math.sin(2 * Math.PI * (2 * v0 + 0.3)), v = v0 + 0.035 * Math.sin(2 * Math.PI * (2 * u0)); let f1 = 9, f2 = 9;
    for (const [qx, qy] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const d = Math.hypot(qx + ox - u, qy + oy - v); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    const k = Math.max(0, 1 - (f2 - f1) / 0.04) ** 2.6 * 255, o = (py * N + px) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = k; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
