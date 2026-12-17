import * as THREE from 'three';

// Eating and drinking go down as you go. Each item is marked when it's built (items.ts):
// containers stay, a drink's level drops (what floats on it rides down with it, ice and bubbles
// show only below the surface), and food goes a piece at a time from the top (the top ball off
// a skewer, a slice of 蛋餅, a pod from the bowl) or, if it's one thing (a bun, a burger), gets
// smaller bite by bite.

/** one big thing eaten down rather than piece by piece, even if built from several parts */
const WHOLE = new Set(['porkburger', 'sandwich', 'toast', 'waffle', 'chocowaffle', 'pineapplebun', 'onigiri', 'purplerice', 'scallion', 'teaegg', 'bunnyapple', 'flan', 'grilledcorn']);
export const BITES = 5; // (main.ts finishes an item after this many)

interface Liquid { o: THREE.Object3D; y0: number; sy0: number; bottom: number; h: number; flat: number }
export interface EatPlan {
  liquids: Liquid[]; top: number; bottom: number;
  floats: { o: THREE.Object3D; y0: number }[]; insides: THREE.Object3D[];
  pieces: THREE.Object3D[][]; // eaten in this order
  whole: { o: THREE.Object3D; p0: THREE.Vector3; s0: THREE.Vector3 }[]; anchor: THREE.Vector3;
}

const _b = new THREE.Box3(), _inv = new THREE.Matrix4();

export function eatPlan(item: THREE.Object3D, id: string): EatPlan {
  item.updateMatrixWorld(true);
  const plan: EatPlan = { liquids: [], top: -Infinity, bottom: Infinity, floats: [], insides: [], pieces: [], whole: [], anchor: new THREE.Vector3() };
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
  // food: what's on the level that holds the parts (past any wrapper groups)
  let root = item;
  while (root.children.length === 1 && !(root.children[0] as THREE.Mesh).isMesh) root = root.children[0];
  _inv.copy(root.matrixWorld).invert();
  const parts = root.children.filter((c) => !c.userData.keep && !c.userData.liquid);
  if (!parts.length) return plan;
  const info = parts.map((o) => { _b.setFromObject(o).applyMatrix4(_inv); return { o, c: _b.getCenter(new THREE.Vector3()), big: _b.getSize(new THREE.Vector3()).length() > 0.09, box: _b.clone() }; });
  const all = new THREE.Box3(); for (const i of info) all.union(i.box);
  plan.anchor.set((all.min.x + all.max.x) / 2, all.min.y, (all.min.z + all.max.z) / 2);
  const big = info.filter((i) => i.big);
  if (WHOLE.has(id) || big.length < 3) {
    plan.whole = parts.map((o) => ({ o, p0: o.position.clone(), s0: o.scale.clone() }));
    return plan;
  }
  // a little thing (a beak, a crack, salt) goes with the big piece it's on
  const groups = big.map((b) => ({ c: b.c, objs: [b.o] }));
  for (const i of info) if (!i.big) { let best = groups[0], d = Infinity; for (const g of groups) { const dd = g.c.distanceTo(i.c); if (dd < d) { d = dd; best = g; } } best.objs.push(i.o); }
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
  const s = left <= 0 ? 0.001 : 0.35 + 0.65 * left;
  for (const w of p.whole) { w.o.position.copy(w.p0).sub(p.anchor).multiplyScalar(s).add(p.anchor); w.o.scale.copy(w.s0).multiplyScalar(s); }
}
