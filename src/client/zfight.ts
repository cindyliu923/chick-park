import * as THREE from 'three';

// Flat faces lying in the same plane, facing the same way and overlapping, in different colours,
// fight for the same pixels and flicker as the camera moves (a window on a wall, a light panel on
// a ceiling, a sign on a board, a road strip over another). This finds every such pair among the
// scene's boxes and planes, and can settle each fight the usual way for decals: the smaller face
// is drawn a hair in front (polygon offset), so nothing actually moves.

interface Face { n: THREE.Vector3; d: number; u: THREE.Vector3; v: THREE.Vector3; box: [number, number, number, number]; m: THREE.Mesh; slot: number; key: string; mid: THREE.Vector3; area: number; cells: number[] }

export interface Fight { at: string; a: THREE.Mesh; b: THREE.Mesh; slotA: number; slotB: number; area: number; small: 'a' | 'b'; ratio: number; colA: string; colB: string; n: THREE.Vector3 }

const CELL = 6;
const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]);
const matKey = (mt: THREE.Material) => { const b = mt as THREE.MeshBasicMaterial; return `${b.color?.getHexString?.() ?? ''}${b.map ? `+${b.map.uuid}` : ''}`; };

function facesOf(m: THREE.Mesh, out: Face[]) {
  const gt = m.geometry.type, prm = (m.geometry as THREE.BoxGeometry).parameters as Record<string, number> | undefined;
  if (!prm || !['BoxGeometry', 'PlaneGeometry', 'CircleGeometry', 'CylinderGeometry'].includes(gt)) return;
  // a box or plane can also have been moved or turned inside its geometry (`.translate()`,
  // `.rotateX()`): its corners are then not where its parameters say. Follow a move; skip a turn.
  // (A disc, or a cylinder's flat end, counts as the square inside it.)
  const geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!, off = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
  const R = gt === 'CylinderGeometry' ? Math.max(prm.radiusTop, prm.radiusBottom) : prm.radius;
  const want = gt === 'PlaneGeometry' ? [prm.width, prm.height, 0] : gt === 'BoxGeometry' ? [prm.width, prm.height, prm.depth] : gt === 'CircleGeometry' ? [2 * R, 2 * R, 0] : [2 * R, prm.height, 2 * R];
  if (Math.abs(size.x - want[0]) > 1e-3 || Math.abs(size.y - want[1]) > 1e-3 || Math.abs(size.z - want[2]) > 1e-3) return;
  if ((gt === 'CircleGeometry' || gt === 'CylinderGeometry') && (prm.thetaLength ?? Math.PI * 2) < Math.PI * 2 - 1e-3) return;
  if (gt === 'CylinderGeometry' && prm.openEnded) return;
  const ms = mats(m);
  if (ms.every((mt) => mt.side === THREE.BackSide || mt.visible === false)) return; // outlines draw only their back faces
  const quads: [number[][], number][] = [];
  if (gt === 'PlaneGeometry') { const w = prm.width / 2, h = prm.height / 2; quads.push([[[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]], 0]); }
  else if (gt === 'CircleGeometry') { const q = prm.radius * 0.7; quads.push([[[-q, -q, 0], [q, -q, 0], [q, q, 0], [-q, q, 0]], 0]); }
  else if (gt === 'CylinderGeometry') {
    const h = prm.height / 2, t = prm.radiusTop * 0.7, b = prm.radiusBottom * 0.7;
    if (t > 0.005) quads.push([[[-t, h, -t], [-t, h, t], [t, h, t], [t, h, -t]], 1]); // the top, facing up
    if (b > 0.005) quads.push([[[-b, -h, -b], [b, -h, -b], [b, -h, b], [-b, -h, b]], 2]); // the bottom, facing down
  }
  else {
    const [w, h, d] = [prm.width / 2, prm.height / 2, prm.depth / 2];
    quads.push([[[w, -h, -d], [w, h, -d], [w, h, d], [w, -h, d]], 0], [[[-w, -h, -d], [-w, -h, d], [-w, h, d], [-w, h, -d]], 1], [[[-w, h, -d], [-w, h, d], [w, h, d], [w, h, -d]], 2],
      [[[-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d]], 3], [[[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]], 4], [[[-w, -h, -d], [-w, h, -d], [w, h, -d], [w, -h, -d]], 5]);
  }
  const tmp = new THREE.Vector3();
  for (const [q, k] of quads) {
    const slot = Math.min(k, ms.length - 1), mt = ms[slot];
    if (!mt || mt.side === THREE.BackSide || mt.visible === false) continue;
    const p = q.map(([x, y, z]) => new THREE.Vector3(x, y, z).add(off).applyMatrix4(m.matrixWorld));
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(tmp.subVectors(p[2], p[0])).normalize();
    if (!isFinite(n.x)) continue;
    const u = new THREE.Vector3().subVectors(p[1], p[0]).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    const us = p.map((c) => c.dot(u)), vs = p.map((c) => c.dot(v));
    const box: [number, number, number, number] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    // the 6 m squares of ground it lies over (looked up in these only)
    const cells: number[] = [], x0 = Math.floor(Math.min(...p.map((c) => c.x)) / CELL), x1 = Math.floor(Math.max(...p.map((c) => c.x)) / CELL), z0 = Math.floor(Math.min(...p.map((c) => c.z)) / CELL), z1 = Math.floor(Math.max(...p.map((c) => c.z)) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) cells.push((cx + 5000) * 10000 + cz + 5000);
    out.push({ n, d: n.dot(p[0]), u, v, box, m, slot, key: matKey(mt), mid: p.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25), area: (box[1] - box[0]) * (box[3] - box[2]), cells });
  }
}

// faces are grouped by which way they look and how far their plane is from the origin (as one number)
const key = (nx: number, ny: number, nz: number, d: number) => (((Math.round(nx * 50) + 50) * 101 + Math.round(ny * 50) + 50) * 101 + Math.round(nz * 50) + 50) * 400000 + Math.round(d * 200) + 200000;
const bk = (f: Face, dd = 0) => key(f.n.x, f.n.y, f.n.z, f.d) + dd;
const flip = (f: Face, dd: number) => key(-f.n.x, -f.n.y, -f.n.z, -f.d) + dd;

/** the flat faces of every static mesh under `root`. A hidden group (an indoor room, shown only
 *  while you're in it) is left out and listed in `later`, to be settled when it's first shown. */
function collect(root: THREE.Object3D, only?: Set<THREE.Mesh>, later?: THREE.Object3D[]) {
  const faces: Face[] = [];
  if (only) { for (const m of only) facesOf(m, faces); return faces; }
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    if (o !== root && !o.visible && later && (o as THREE.Mesh).isMesh !== true) { later.push(o); return; }
    const m = o as THREE.Mesh; if (m.isMesh && m.geometry) facesOf(m, faces);
    for (const c of o.children) walk(c);
  };
  walk(root);
  return faces;
}
type Buckets = Map<number, Map<number, Face[]>>;
function bucketsOf(faces: Face[]): Buckets {
  const buckets: Buckets = new Map();
  for (const f of faces) {
    const k = bk(f), b = buckets.get(k) ?? buckets.set(k, new Map()).get(k)!;
    for (const c of f.cells) (b.get(c) ?? b.set(c, []).get(c)!).push(f);
  }
  return buckets;
}
/** the faces in plane-group `k` near face `f` (each once) */
function near(buckets: Buckets, k: number, f: Face) {
  const b = buckets.get(k); if (!b) return [];
  if (f.cells.length === 1) return b.get(f.cells[0]) ?? [];
  const out = new Set<Face>(); for (const c of f.cells) for (const o of b.get(c) ?? []) out.add(o);
  return out;
}

/** the fights that the faces in `from` take part in, against every face in `buckets` */
function fightsOf(from: Face[], buckets: Buckets): Fight[] {
  const out: Fight[] = [], seen = new Set<string>(), pts = [0, 1, 2, 3].map(() => new THREE.Vector3());
  // a face lying on another mesh's face that looks the other way (the bottom of a plank on a deck,
  // the back of a sign on a wall) is covered: whatever it fights with can't be seen either
  const resting = (f: Face) => {
    for (const dd of [-1, 0, 1]) for (const o of near(buckets, flip(f, dd), f)) {
      if (o.m === f.m || Math.abs(o.d + f.d) > 0.004 || o.n.dot(f.n) > -0.999) continue;
      const cu = f.mid.dot(o.u), cv = f.mid.dot(o.v);
      if (cu > o.box[0] && cu < o.box[1] && cv > o.box[2] && cv < o.box[3]) return true;
    }
    return false;
  };
  for (const a of from) for (const dd of [-1, 0, 1]) for (const b of near(buckets, bk(a, dd), a)) {
    if (a.m === b.m || a.key === b.key || Math.abs(a.d - b.d) > 0.004 || a.n.dot(b.n) < 0.999) continue;
    const pair = a.m.id < b.m.id ? `${a.m.id}-${b.m.id}` : `${b.m.id}-${a.m.id}`;
    if (seen.has(pair)) continue;
    [[b.box[0], b.box[2]], [b.box[1], b.box[2]], [b.box[1], b.box[3]], [b.box[0], b.box[3]]].forEach(([uu, vv], i) => pts[i].copy(b.u).multiplyScalar(uu).addScaledVector(b.v, vv).addScaledVector(b.n, b.d));
    const us = pts.map((p) => p.dot(a.u)), vs = pts.map((p) => p.dot(a.v));
    const ou = Math.min(a.box[1], Math.max(...us)) - Math.max(a.box[0], Math.min(...us)), ov = Math.min(a.box[3], Math.max(...vs)) - Math.max(a.box[2], Math.min(...vs));
    if (ou <= 0.01 || ov <= 0.01) continue;
    seen.add(pair);
    if (resting(a) || resting(b)) continue; // pressed flat against something else: never seen
    out.push({ at: `${a.mid.x.toFixed(1)},${a.mid.y.toFixed(1)},${a.mid.z.toFixed(1)}`, a: a.m, b: b.m, slotA: a.slot, slotB: b.slot, area: +(ou * ov).toFixed(3), small: a.area <= b.area ? 'a' : 'b', ratio: Math.max(a.area, b.area) / Math.max(1e-6, Math.min(a.area, b.area)), colA: a.key, colB: b.key, n: a.n.clone() });
  }
  return out.sort((p, q) => q.area - p.area);
}

/** every fighting pair among the static flat faces under `root` */
export function findFights(root: THREE.Object3D): Fight[] {
  root.updateMatrixWorld(true);
  const faces = collect(root);
  return fightsOf(faces, bucketsOf(faces));
}

/** settle every fight: the smaller of the two (the decal: a window, panel, sign or trim) moves a
 *  few millimetres off the surface toward the side it's seen from. Materials are left alone (some
 *  are shared and recoloured at night). The whole scene is looked at once; after that only the
 *  pieces that moved are looked at again (a lifted decal can land on another). */
export function settleFights(root: THREE.Object3D, gap = 0.008, passes = 5, later?: THREE.Object3D[]) {
  root.updateMatrixWorld(true);
  let faces = collect(root, undefined, later), buckets = bucketsOf(faces), from = faces, total = 0;
  const moved = new Map<number, THREE.Vector3[]>(); // every way each mesh has been moved, over all the passes
  for (let k = 0; k < passes; k++) {
    const fights = fightsOf(from, buckets); if (!k) total = fights.length;
    if (!fights.length) break;
    const meshes = settleOnce(fights, gap, moved);
    if (!meshes.size) break;
    faces = faces.filter((f) => !meshes.has(f.m));
    from = collect(root, meshes); faces.push(...from); buckets = bucketsOf(faces);
  }
  return total;
}
function settleOnce(fights: Fight[], gap: number, moved: Map<number, THREE.Vector3[]>) {
  const meshes = new Set<THREE.Mesh>(), wp = new THREE.Vector3();
  // A piece that fights on two opposite sides (a log with a cut end at each end, a frame between two
  // panels) can't step forward at both: once it has moved along an axis it stays, and the other
  // face settles the fight instead. That face comes forward when it's of a like size (an end cap),
  // or steps back when it's much bigger (a wall behind a sign, which must not cover the sign).
  const along = (m: THREE.Mesh, n: THREE.Vector3) => (moved.get(m.id) ?? []).some((v) => Math.abs(v.dot(n)) > 0.9);
  const push = (m: THREE.Mesh, dir: THREE.Vector3, d: number) => {
    if (!m.parent) return false;
    (moved.get(m.id) ?? moved.set(m.id, []).get(m.id)!).push(dir.clone().multiplyScalar(Math.sign(d))); meshes.add(m);
    m.getWorldPosition(wp).addScaledVector(dir, d);
    m.parent.worldToLocal(wp); m.position.copy(wp); // (the parent's own place is already up to date: nothing above it moved)
    m.updateMatrixWorld(true); return true;
  };
  for (const f of fights) {
    const small = f.small === 'a' ? f.a : f.b, big = small === f.a ? f.b : f.a;
    if (!along(small, f.n)) push(small, f.n, gap);
    else if (!along(big, f.n)) push(big, f.n, f.ratio < 4 ? gap * 2 : -gap); // past the small one's own step
  }
  return meshes;
}

/** settle the scene in parts: what's shown now at once, and each hidden room the first time it's
 *  shown (call `tick()` every frame), so nobody waits for rooms they never visit */
export function settleLater(root: THREE.Object3D) {
  const later: THREE.Object3D[] = [];
  settleFights(root, 0.008, 5, later);
  // rooms built later (lazy.ts) are added to the scene as hidden groups: settle each when first shown
  const seen = new Set(root.children);
  return {
    tick() {
      if (root.children.length !== seen.size) for (const c of root.children) if (!seen.has(c)) { seen.add(c); later.push(c); }
      for (let i = later.length - 1; i >= 0; i--) {
        const o = later[i]; let shown = true;
        for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) { shown = false; break; }
        if (!shown) continue;
        later.splice(i, 1);
        const more: THREE.Object3D[] = []; settleFights(o, 0.008, 5, more); later.push(...more);
      }
    },
  };
}
