import * as THREE from 'three';

// Flat faces lying in the same plane, facing the same way and overlapping, in different colours,
// fight for the same pixels and flicker as the camera moves (a window on a wall, a light panel on
// a ceiling, a sign on a board, a road strip over another). This finds every such pair among the
// scene's boxes and planes, and can settle each fight the usual way for decals: the smaller face
// is drawn a hair in front (polygon offset), so nothing actually moves.

interface Face { n: THREE.Vector3; d: number; u: THREE.Vector3; v: THREE.Vector3; box: [number, number, number, number]; m: THREE.Mesh; slot: number; key: string; mid: THREE.Vector3; area: number }

export interface Fight { at: string; a: THREE.Mesh; b: THREE.Mesh; slotA: number; slotB: number; area: number; small: 'a' | 'b'; colA: string; colB: string; n: THREE.Vector3 }

const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]);
const matKey = (mt: THREE.Material) => { const b = mt as THREE.MeshBasicMaterial; return `${b.color?.getHexString?.() ?? ''}${b.map ? `+${b.map.uuid}` : ''}`; };

function facesOf(m: THREE.Mesh, out: Face[]) {
  const gt = m.geometry.type, prm = (m.geometry as THREE.BoxGeometry).parameters as Record<string, number> | undefined;
  if (!prm || (gt !== 'BoxGeometry' && gt !== 'PlaneGeometry')) return;
  // a box or plane can also have been moved or turned inside its geometry (`.translate()`,
  // `.rotateX()`): its corners are then not where its parameters say. Follow a move; skip a turn.
  const geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox!, off = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
  const want = gt === 'PlaneGeometry' ? [prm.width, prm.height, 0] : [prm.width, prm.height, prm.depth];
  if (Math.abs(size.x - want[0]) > 1e-3 || Math.abs(size.y - want[1]) > 1e-3 || Math.abs(size.z - want[2]) > 1e-3) return;
  const ms = mats(m);
  if (ms.every((mt) => mt.side === THREE.BackSide || mt.visible === false)) return; // outlines draw only their back faces
  const quads: [number[][], number][] = [];
  if (gt === 'PlaneGeometry') { const w = prm.width / 2, h = prm.height / 2; quads.push([[[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]], 0]); }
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
    out.push({ n, d: n.dot(p[0]), u, v, box, m, slot, key: matKey(mt), mid: p.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25), area: (box[1] - box[0]) * (box[3] - box[2]) });
  }
}

/** every fighting pair among the static boxes and planes under `root` */
export function findFights(root: THREE.Object3D): Fight[] {
  root.updateMatrixWorld(true);
  const faces: Face[] = [], buckets = new Map<string, Face[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry) return;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q.userData.dynamic) return;
    facesOf(m, faces);
  });
  const bk = (f: Face, dd = 0) => `${Math.round(f.n.x * 50)},${Math.round(f.n.y * 50)},${Math.round(f.n.z * 50)},${Math.round(f.d * 200) + dd}`;
  for (const f of faces) { const k = bk(f); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(f); }
  const out: Fight[] = [], seen = new Set<string>(), pts = [0, 1, 2, 3].map(() => new THREE.Vector3());
  // a face lying on another mesh's face that looks the other way (the bottom of a plank on a deck,
  // the back of a sign on a wall) is covered: whatever it fights with can't be seen either
  const flip = (f: Face, dd: number) => `${Math.round(-f.n.x * 50)},${Math.round(-f.n.y * 50)},${Math.round(-f.n.z * 50)},${Math.round(-f.d * 200) + dd}`;
  const resting = (f: Face) => {
    for (const dd of [-1, 0, 1]) for (const o of buckets.get(flip(f, dd)) ?? []) {
      if (o.m === f.m || Math.abs(o.d + f.d) > 0.004 || o.n.dot(f.n) > -0.999) continue;
      const cu = f.mid.dot(o.u), cv = f.mid.dot(o.v);
      if (cu > o.box[0] && cu < o.box[1] && cv > o.box[2] && cv < o.box[3]) return true;
    }
    return false;
  };
  for (const a of faces) for (const dd of [-1, 0, 1]) for (const b of buckets.get(bk(a, dd)) ?? []) {
    if (a.m === b.m || a.key === b.key || Math.abs(a.d - b.d) > 0.004 || a.n.dot(b.n) < 0.999) continue;
    const pair = a.m.id < b.m.id ? `${a.m.id}-${b.m.id}` : `${b.m.id}-${a.m.id}`;
    if (seen.has(pair)) continue;
    [[b.box[0], b.box[2]], [b.box[1], b.box[2]], [b.box[1], b.box[3]], [b.box[0], b.box[3]]].forEach(([uu, vv], i) => pts[i].copy(b.u).multiplyScalar(uu).addScaledVector(b.v, vv).addScaledVector(b.n, b.d));
    const us = pts.map((p) => p.dot(a.u)), vs = pts.map((p) => p.dot(a.v));
    const ou = Math.min(a.box[1], Math.max(...us)) - Math.max(a.box[0], Math.min(...us)), ov = Math.min(a.box[3], Math.max(...vs)) - Math.max(a.box[2], Math.min(...vs));
    if (ou <= 0.01 || ov <= 0.01) continue;
    seen.add(pair);
    if (resting(a) || resting(b)) continue; // pressed flat against something else: never seen
    out.push({ at: `${a.mid.x.toFixed(1)},${a.mid.y.toFixed(1)},${a.mid.z.toFixed(1)}`, a: a.m, b: b.m, slotA: a.slot, slotB: b.slot, area: +(ou * ov).toFixed(3), small: a.area <= b.area ? 'a' : 'b', colA: a.key, colB: b.key, n: a.n.clone() });
  }
  return out.sort((p, q) => q.area - p.area);
}

/** settle every fight: the smaller of the two (the decal: a window, panel, sign or trim) moves a
 *  few millimetres off the surface toward the side it's seen from. Materials are left alone (some
 *  are shared and recoloured at night). */
export function settleFights(root: THREE.Object3D, gap = 0.008, passes = 5) {
  let total = 0;
  for (let k = 0; k < passes; k++) { const n = settleOnce(root, gap); if (!k) total = n; if (!n) break; } // a lifted decal can land on another: go again
  return total;
}
function settleOnce(root: THREE.Object3D, gap: number) {
  const fights = findFights(root), moved = new Map<number, THREE.Vector3[]>(), wp = new THREE.Vector3();
  // a piece wedged between two others fights on both sides: pushing it out one way and then back
  // the other undoes it, so once a mesh has moved along an axis the next fight moves its partner
  const busy = (m: THREE.Mesh, n: THREE.Vector3) => (moved.get(m.id) ?? []).some((v) => Math.abs(v.dot(n)) > 0.9);
  for (const f of fights) {
    const small = f.small === 'a' ? f.a : f.b, big = small === f.a ? f.b : f.a;
    const m = !busy(small, f.n) ? small : !busy(big, f.n) ? big : null;
    if (!m || !m.parent) continue;
    (moved.get(m.id) ?? moved.set(m.id, []).get(m.id)!).push(f.n);
    m.getWorldPosition(wp).addScaledVector(f.n, m === small ? gap : -gap); // the partner steps back instead
    m.parent.updateMatrixWorld(true); m.parent.worldToLocal(wp); m.position.copy(wp);
    m.updateMatrixWorld(true);
  }
  return fights.length;
}
