import * as THREE from 'three';
import { ITEMS } from '../shared/constants';

// Eating and drinking go down as you go. Each item is marked when it's built (items.ts):
// containers stay, a drink's level drops (what floats on it rides down with it, ice and bubbles
// show only below the surface), and food goes a piece at a time from the top (the top ball off
// a skewer, a slice of 蛋餅, a pod from the bowl) or, if it's one thing (a sandwich, a bun, a
// burger), bitten into from the top down: each bite a small round mouthful off the top edge, a
// scalloped edge of tooth marks, the inside showing (the soft white of the bread, the filling),
// and the next bite goes in further.

/** one big thing eaten down rather than piece by piece, even if built from several parts */
const WHOLE = new Set(['porkburger', 'sandwich', 'toast', 'waffle', 'chocowaffle', 'pineapplebun', 'onigiri', 'purplerice', 'scallion', 'teaegg', 'bunnyapple', 'flan', 'grilledcorn']);
export const BITES = 5; // (main.ts finishes an item after this many)

interface Liquid { o: THREE.Object3D; y0: number; sy0: number; bottom: number; h: number; flat: number }
export interface EatPlan {
  liquids: Liquid[]; top: number; bottom: number;
  floats: { o: THREE.Object3D; y0: number }[]; insides: THREE.Object3D[];
  pieces: THREE.Object3D[][]; // eaten in this order
  whole: THREE.Object3D[]; anchor: THREE.Vector3;
  /** the bites, as balls (centre, radius) in the item's own space, three to a bite for the tooth marks */
  bite: { item: THREE.Object3D; local: THREE.Vector4[]; world: { value: THREE.Vector4[] }; n: { value: number } } | null;
}
const MAX_BALLS = 24, PER_BITE = 2; // (each time you eat, two small mouthfuls; three balls each for the tooth marks)

/** a copy of the material that leaves out whatever is inside a bite, and paints the inside it opens up */
function biteMaterial(mat: THREE.Material, U: NonNullable<EatPlan['bite']>, inner: THREE.Color) {
  const m = mat.clone(), shell = m.side === THREE.BackSide; // (an ink outline: cut, but no inside to paint)
  if (!shell) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.biteS = U.world; sh.uniforms.biteN = U.n; sh.uniforms.biteInner = { value: inner };
    sh.vertexShader = 'varying vec3 vBiteW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vBiteW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let f = `varying vec3 vBiteW;\nuniform vec4 biteS[${MAX_BALLS}];\nuniform int biteN;\nuniform vec3 biteInner;\n` + sh.fragmentShader.replace('void main() {', `void main() {\n  for (int i = 0; i < ${MAX_BALLS}; i++) { if (i >= biteN) break; if (distance(vBiteW, biteS[i].xyz) < biteS[i].w) discard; }`);
    if (!shell) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = biteInner;');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (shell ? 'bite-shell' : 'bite');
  return m;
}

const _b = new THREE.Box3(), _inv = new THREE.Matrix4();

export function eatPlan(item: THREE.Object3D, id: string): EatPlan {
  item.updateMatrixWorld(true);
  const plan: EatPlan = { liquids: [], top: -Infinity, bottom: Infinity, floats: [], insides: [], pieces: [], whole: [], anchor: new THREE.Vector3(), bite: null };
  // drinks: everything marked, wherever it is in the item
  item.traverse((o) => {
    if (o.userData.liquid) {
      const m = o as THREE.Mesh, flat = (o.userData.depth as number | undefined) ?? 0;
      const h = flat ? 0 : ((m.geometry as THREE.CylinderGeometry).parameters?.height ?? 0) * o.scale.y;
      const l: Liquid = { o, y0: o.position.y, sy0: o.scale.y, bottom: o.position.y - h / 2 - flat, h: h + flat, flat };
      plan.liquids.push(l);
      plan.top = Math.max(plan.top, l.bottom + l.h); plan.bottom = Math.min(plan.bottom, l.bottom);
    } else if (o.userData.float) plan.floats.push({ o, y0: o.position.y });
    else if (o.userData.inside) plan.insides.push(o);
  });
  if (plan.liquids.length) return plan;
  // a drink in a carton, a can or a bottle you can't see into: you drink it through the straw or from
  // the neck, never bite pieces off it (it stays whole, just as it is)
  if ((ITEMS as Record<string, { kind?: string }>)[id]?.kind === 'drink') return plan;
  // food: what's on the level that holds the parts (past any wrapper groups)
  let root = item;
  while (root.children.length === 1 && !(root.children[0] as THREE.Mesh).isMesh) root = root.children[0];
  _inv.copy(root.matrixWorld).invert();
  const parts = root.children.filter((c) => !c.userData.keep && !c.userData.liquid);
  if (!parts.length) return plan;
  const info = parts.map((o) => { _b.setFromObject(o).applyMatrix4(_inv); return { o, c: _b.getCenter(new THREE.Vector3()), big: _b.getSize(new THREE.Vector3()).length() > 0.09, box: _b.clone() }; });
  const all = new THREE.Box3(); for (const i of info) all.union(i.box);
  plan.anchor.set((all.min.x + all.max.x) / 2, all.min.y, (all.min.z + all.max.z) / 2);
  // (things eaten one by one are marked: a crisp, a seed)
  const marked = info.filter((i) => i.o.userData.piece);
  const big = marked.length ? marked : info.filter((i) => i.big);
  if (!marked.length && (WHOLE.has(id) || big.length < 3)) {
    plan.whole = parts;
    const toItem = new THREE.Matrix4().copy(item.matrixWorld).invert(), box = new THREE.Box3();
    for (const o of parts) box.union(_b.setFromObject(o).applyMatrix4(toItem));
    // from the top down, the way you eat a sandwich or a bun: each bite a small mouthful taken at the
    // highest part still left (so it always carries on from the last one, never a hole in the middle)
    const sz = box.getSize(new THREE.Vector3());
    const wide = Math.max(sz.x, sz.z), along = sz.x >= sz.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const r = Math.max(0.035, 0.16 * Math.max(wide, sz.y)), local: THREE.Vector4[] = [];
    const pts: THREE.Vector3[] = [], w2i = toItem.clone();
    for (const o of parts) o.traverse((q) => {
      const m = q as THREE.Mesh; if (!m.isMesh || m.material === undefined || (m.material as THREE.Material).side === THREE.BackSide) return; // (not the ink outlines)
      const pa = m.geometry.attributes.position as THREE.BufferAttribute, mw = w2i.clone().multiply(m.matrixWorld), step = Math.max(1, Math.floor(pa.count / 400));
      for (let i = 0; i < pa.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(mw));
    });
    const eaten = (v: THREE.Vector3) => local.some((b) => v.distanceTo(new THREE.Vector3(b.x, b.y, b.z)) < b.w * 0.9);
    for (let k = 0; k < (BITES - 1) * PER_BITE; k++) {
      let top: THREE.Vector3 | null = null;
      for (const v of pts) if (!eaten(v) && (!top || v.y > top.y)) top = v;
      if (!top) break;
      const c = top.clone().add(new THREE.Vector3(0, r * 0.25, 0));
      for (const [o, rr] of [[-0.62, 0.6], [0, 0.72], [0.62, 0.6]] as const) { const q = c.clone().addScaledVector(along, o * r); local.push(new THREE.Vector4(q.x, q.y, q.z, rr * r)); }
    }
    while (local.length < MAX_BALLS) local.push(new THREE.Vector4(0, -999, 0, 0)); // (nothing left to bite)
    const U = (plan.bite = { item, local, world: { value: Array.from({ length: MAX_BALLS }, () => new THREE.Vector4()) }, n: { value: 0 } });
    // each mesh gets its own copy of its material, cut by the bites; the inside is a paler, softer
    // version of the outside (a crust's crumb, the rice of an onigiri)
    for (const o of parts) o.traverse((q) => {
      const mesh = q as THREE.Mesh; if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshToonMaterial, inner = (mat.color ?? new THREE.Color('#ffffff')).clone().lerp(new THREE.Color('#fff6e4'), 0.55);
      mesh.material = biteMaterial(mat, U, inner);
    });
    return plan;
  }
  // a little thing (a beak, a crack, salt) goes with the big piece it's on
  const groups = big.map((b) => ({ c: b.c, objs: [b.o] }));
  for (const i of info) if (!big.includes(i)) { let best = groups[0], d = Infinity; for (const g of groups) { const dd = g.c.distanceTo(i.c); if (dd < d) { d = dd; best = g; } } best.objs.push(i.o); }
  groups.sort((a, b) => b.c.y - a.c.y || b.c.z - a.c.z || b.c.x - a.c.x); // from the top, then the front
  plan.pieces = groups.map((g) => g.objs);
  return plan;
}

/** how much is left: 1 untouched, 0 all gone */
export function setLeft(p: EatPlan, left: number) {
  left = Math.max(0, Math.min(1, left));
  if (p.liquids.length) {
    const L = p.bottom + (p.top - p.bottom) * left, drop = p.top - L;
    for (const l of p.liquids) {
      if (l.flat) { l.o.position.y = l.y0 - l.flat * (1 - left); l.o.visible = left > 0.02; continue; }
      const vt = Math.min(l.bottom + l.h, L), hh = vt - l.bottom;
      l.o.visible = hh > 0.004;
      if (l.o.visible) { l.o.scale.y = l.sy0 * (hh / l.h); l.o.position.y = l.bottom + hh / 2; }
    }
    for (const f of p.floats) { f.o.position.y = f.y0 - drop; f.o.visible = left > 0.02; }
    for (const o of p.insides) o.visible = o.position.y < L - 0.01;
    return;
  }
  if (p.pieces.length) {
    const n = p.pieces.length, gone = n - Math.ceil(left * n - 1e-6);
    p.pieces.forEach((objs, i) => { for (const o of objs) o.visible = i >= gone; });
    return;
  }
  if (p.bite) {
    const bites = Math.round((1 - left) * BITES);
    for (const o of p.whole) o.visible = left > 0.001; // (the last bite: all gone)
    p.bite.n.value = Math.min(bites, BITES - 1) * 3 * PER_BITE;
    eatTick(p);
  }
}

/** each frame, while it's held: the bites follow the item about (they're kept in world space for the shader) */
export function eatTick(p: EatPlan) {
  const b = p.bite; if (!b || !b.n.value) return;
  b.item.updateWorldMatrix(true, false);
  const sc = b.item.getWorldScale(_s).x;
  for (let i = 0; i < b.n.value; i++) { const l = b.local[i]; _v.set(l.x, l.y, l.z).applyMatrix4(b.item.matrixWorld); b.world.value[i].set(_v.x, _v.y, _v.z, l.w * sc); }
}
const _v = new THREE.Vector3(), _s = new THREE.Vector3();
