import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLAND_RADIUS } from '../shared/constants';

// Round, natural-looking 3D trees: lumpy canopies made of noisy blobs, shaded darker
// underneath and lighter on top (in the vertex colours), on gently bent trunks.
// No ink outline, so they read soft rather than cartoon-stiff. Each kind of tree is one
// merged shape drawn with an InstancedMesh, so ~200 trees cost only a handful of draw calls.

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t: number) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x: number, y: number, z: number) => noise(x, y, z) * 0.6 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.3 + noise(x * 5.1, y * 5.1, z * 5.1) * 0.1;

/** colour every vertex: darker low down, lighter on top, with a little speckle */
function paint(g: THREE.BufferGeometry, base: THREE.Color, lo: number, hi: number, seed: number, light = 0.28) {
  const p = g.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = Math.min(1, Math.max(0, (y - lo) / (hi - lo)));
    const k = 0.72 + t * light + (hash(p.getX(i) * 3 + seed, y * 3, p.getZ(i) * 3) - 0.5) * 0.08;
    c.copy(base).multiplyScalar(k);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/** a lumpy leaf blob */
function blob(r: number, seed: number, cx: number, cy: number, cz: number) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + (fbm(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4 - seed) - 0.5) * 0.42;
    v.multiplyScalar(d);
    if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.55; // a flatter underside
    p.setXYZ(i, v.x * r + cx, v.y * r + cy, v.z * r + cz);
  }
  // join the shared corners so the shading is smooth instead of faceted
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const m = mergeVertices(g);
  m.computeVertexNormals();
  return m;
}

function trunk(h: number, r: number, bend: number, col: THREE.Color) {
  const g = new THREE.CylinderGeometry(r * 0.6, r, h, 9, 6);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y / h) * 2.2) * bend); }
  g.computeVertexNormals();
  return paint(g, col, 0, h, 3, 0.2);
}

/** merge a tree's parts into one shape (same attributes on every part) */
function join(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n.getAttribute('uv')) n.deleteAttribute('uv'); return n; }));
}

const BARK = new THREE.Color('#9a6a44');
function leafy(seed: number, colors: string[], blooms?: string[]) {
  const parts: THREE.BufferGeometry[] = [trunk(1.5, 0.16, 0.06, BARK)];
  // two little branches
  for (const s of [-1, 1]) { const b = new THREE.CylinderGeometry(0.04, 0.07, 0.7, 6); b.translate(0, 0.35, 0); b.rotateZ(s * 0.9); b.translate(s * 0.05, 1.05, 0); parts.push(paint(b, BARK, 0.8, 1.6, 2, 0.2)); }
  const spots: [number, number, number, number][] = [[0, 2.05, 0, 0.95], [0.6, 1.75, 0.25, 0.62], [-0.55, 1.8, -0.2, 0.66], [0.1, 1.7, -0.6, 0.6], [-0.15, 1.65, 0.6, 0.58], [0.2, 2.6, 0.1, 0.55]];
  spots.forEach(([x, y, z, r], k) => {
    const c = new THREE.Color(colors[k % colors.length]);
    parts.push(paint(blob(r, seed + k * 3.1, x, y, z), c, 1.1, 3.0, seed + k));
  });
  if (blooms) for (let k = 0; k < 14; k++) {
    const a = k * 2.4 + seed, y = 1.5 + hash(k, seed, 1) * 1.3, rr = 0.95 - Math.abs(y - 2.05) * 0.45;
    const f = new THREE.IcosahedronGeometry(0.09, 1); f.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    parts.push(paint(f, new THREE.Color(blooms[k % blooms.length]), 0, 3, k, 0.1));
  }
  return join(parts);
}

function pine(seed: number) {
  const parts: THREE.BufferGeometry[] = [trunk(1.0, 0.14, 0.02, BARK)];
  const green = new THREE.Color('#3f8f5a');
  [[1.15, 1.3, 0.7], [0.92, 1.2, 1.4], [0.7, 1.1, 2.05], [0.45, 0.95, 2.65]].forEach(([r, h, y], k) => {
    const g = new THREE.ConeGeometry(r, h, 11, 3);
    const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const rad = Math.hypot(v.x, v.z);
      if (rad > 0.01) { const j = 1 + (hash(v.x * 9 + k, v.y, v.z * 9 + seed) - 0.5) * 0.35; v.x *= j; v.z *= j; }
      if (v.y < -h / 2 + 0.01) v.y -= 0.12 * hash(v.x, k, v.z); // ragged, drooping hem
      p.setXYZ(i, v.x, v.y + y + h / 2, v.z);
    }
    g.computeVertexNormals();
    parts.push(paint(g, green, 0.6, 3.4, seed + k));
  });
  return join(parts);
}

function palm(seed: number) {
  const parts: THREE.BufferGeometry[] = [trunk(2.8, 0.15, 0.35, new THREE.Color('#b08a5a'))];
  const leaf = new THREE.Color('#5fae55');
  for (let k = 0; k < 8; k++) {
    // a drooping frond: a narrow strip bent down along its length
    const g = new THREE.PlaneGeometry(0.42, 1.7, 1, 6);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 0.85) / 1.7; // 0 at the trunk, 1 at the tip
      const w = Math.sin(Math.PI * Math.min(1, t * 1.1)) * (p.getX(i) > 0 ? 1 : -1) * 0.22;
      p.setXYZ(i, w, -t * t * 0.9, t * 1.7);
    }
    g.rotateY((k / 8) * Math.PI * 2 + seed);
    g.translate(Math.sin(2.2) * 0.35, 2.8, 0);
    g.computeVertexNormals();
    parts.push(paint(g, leaf, 1.6, 2.9, k, 0.35));
  }
  for (let k = 0; k < 3; k++) { const c = new THREE.IcosahedronGeometry(0.12, 1); c.translate(0.3 + Math.cos(k * 2) * 0.12, 2.7, Math.sin(k * 2) * 0.12); parts.push(paint(c, new THREE.Color('#7a5a3a'), 2.5, 2.9, k, 0.1)); }
  return join(parts);
}

/** Build the island's trees. `trees` are the shared, seeded positions (same for everyone). */
export function buildTrees(scene: THREE.Scene, trees: { x: number; z: number; s: number }[]) {
  const kinds = [
    leafy(1, ['#6cc46f', '#7fd07a', '#5bb664']),
    leafy(7, ['#80c862', '#93d36c', '#71bb57']),
    leafy(13, ['#5fb87a', '#6fc486', '#55a96e'], ['#ff8fb1', '#ffd447', '#ffffff']),
    leafy(19, ['#ffc4d6', '#ffd3e0', '#f7b3c8']), // cherry blossom
    pine(3),
    palm(0.4),
  ];
  const pick = (t: { x: number; z: number }, i: number) => {
    if (i % 7 === 0) return 3;
    if (Math.hypot(t.x, t.z) > ISLAND_RADIUS - 16 && i % 3 !== 0) return 5;
    return [0, 1, 0, 4, 2][i % 5];
  };
  const groups = kinds.map(() => [] as { x: number; z: number; s: number; r: number }[]);
  trees.forEach((t, i) => groups[pick(t, i)].push({ x: t.x, z: t.z, s: t.s * 1.25, r: hash(i, 3, 7) * Math.PI * 2 }));
  // smooth, soft light (the stepped cartoon shading made the lumps look faceted)
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#1d2a14') });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  kinds.forEach((geo, k) => {
    const list = groups[k];
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { q.setFromAxisAngle(up, t.r); m4.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); mesh.setMatrixAt(i, m4); });
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  });
}
