import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Fewer draw calls. The island is built from ~10,000 little meshes (every plank, bolt and
// dentil), and each one is a separate draw call, twice over with shadows: too much for a phone.
// Once the world has loaded we watch it for a few seconds; every mesh that never moved and
// isn't marked as moving (characters, doors, boats, things that only move now and then) is
// merged with its neighbours: one mesh per material, per patch of ground, so what's off-screen
// is still skipped.

/** this object (and everything on it) moves or comes and goes: never merge it */
export function markDynamic(...objs: (THREE.Object3D | null | undefined)[]) { for (const o of objs) if (o) o.userData.dynamic = true; }

const CELL = 48;
const WATCH = 2.5; // seconds

interface Cand { m: THREE.Mesh; e: Float64Array }

export class Baker {
  private cands: Cand[] = [];
  why: Record<string, number> = {};
  movers: Record<string, number> = {};
  private started = -1;
  private first = -1;
  done = false;
  constructor(private scene: THREE.Scene) {}

  /** call every frame after rendering; it watches, then merges once */
  tick(t: number) {
    if (this.done) return;
    // give anything built a moment after loading (fonts, textures) time to arrive first
    if (this.started < 0) { if (this.first < 0) this.first = t; if (t - this.first < 2) return; this.collect(); this.started = t; return; }
    // anything that moves while we watch is left alone
    this.cands = this.cands.filter((c) => {
      const a = c.m.matrixWorld.elements;
      for (let i = 0; i < 16; i++) if (Math.abs(a[i] - c.e[i]) > 1e-6) { this.why.moved = (this.why.moved ?? 0) + 1; let r: THREE.Object3D = c.m; while (r.parent && r.parent.type !== 'Scene') r = r.parent; const k = `${r.name || r.type}@${Math.round(r.position.x)},${Math.round(r.position.z)}:${c.m.geometry.type}`; this.movers[k] = (this.movers[k] ?? 0) + 1; return false; }
      return true;
    });
    if (t - this.started > WATCH) { this.merge(); this.done = true; }
  }

  private collect() {
    this.scene.updateMatrixWorld(true);
    const why = (this.why = {} as Record<string, number>);
    const no = (k: string) => { why[k] = (why[k] ?? 0) + 1; };
    const walk = (o: THREE.Object3D) => {
      if (!o.visible) { o.traverse((q) => { if ((q as THREE.Mesh).isMesh) no('hidden'); }); return; }
      if (o.userData.dynamic) { o.traverse((q) => { if ((q as THREE.Mesh).isMesh) no('dynamic'); }); return; }
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) no('instanced');
        else if (Array.isArray(m.material)) no('multi');
        else if (m.material.transparent) no('transparent');
        else if (m.customDepthMaterial || m.userData.cutaway || m.morphTargetInfluences) no('special');
        else this.cands.push({ m, e: Float64Array.from(m.matrixWorld.elements) });
      }
      for (const c of o.children) walk(c);
    };
    walk(this.scene);
  }

  /** the merged patches of little things, each with how far off it stops being worth drawing */
  private details: THREE.Mesh[] = [];
  /** (testing) draw every little thing however far, to compare */
  farAll(on = true) { for (const d of this.details) { d.userData.far0 ??= d.userData.far; d.userData.far = on ? Infinity : d.userData.far0; } this.cullAt = 0; }
  private cullAt = 0;
  /** call every frame: little things far from the camera aren't drawn (a few checks a second) */
  cull(cam: THREE.Vector3, t: number) {
    if (!this.done || t - this.cullAt < 0.25) return;
    this.cullAt = t;
    for (const d of this.details) {
      const sp = d.geometry.boundingSphere!;
      d.visible = cam.distanceTo(sp.center) - sp.radius < (d.userData.far as number);
    }
  }

  private merge() {
    const groups = new Map<string, THREE.Mesh[]>();
    const p = new THREE.Vector3();
    for (const { m } of this.cands) {
      // whose children are all candidates too? we only lift the mesh itself; its children stay
      m.getWorldPosition(p);
      const mat = m.material as THREE.Material;
      const vc = paintable(mat);
      const sig = Object.keys(m.geometry.attributes).filter((a) => !vc || (a !== 'uv' && a !== 'uv1' && a !== 'uv2' && a !== 'color')).sort().join(',');
      const tier = detailTier(m);
      const cell = tier ? TIERS[tier - 1].cell : CELL;
      const key = `${vc ? vc : look(mat)}|${sig}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${Math.floor(p.x / cell)},${Math.floor(p.z / cell)},${m.renderOrder}|${tier}`;
      let list = groups.get(key); if (!list) groups.set(key, (list = []));
      list.push(m);
    }
    let removed = 0, added = 0;
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      const vc = paintable(list[0].material as THREE.Material);
      for (const m of list) {
        const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
        if (vc) {
          // paint the material's colour into the vertices (times any vertex colours it had)
          const mc = (m.material as THREE.MeshToonMaterial).color, had = (m.material as THREE.Material).vertexColors ? g.getAttribute('color') : null;
          const n = g.attributes.position.count, cols = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) cols.set(had ? [mc.r * had.getX(i), mc.g * had.getY(i), mc.b * had.getZ(i)] : [mc.r, mc.g, mc.b], i * 3);
          for (const a of ['uv', 'uv1', 'uv2']) g.deleteAttribute(a);
          g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        }
        // a mirrored mesh (negative scale) turns its faces inside out once its matrix is baked in
        if (m.matrixWorld.determinant() < 0) flip(g);
        g.morphAttributes = {};
        geos.push(g);
      }
      let merged: THREE.BufferGeometry | null = null;
      try { merged = mergeGeometries(geos, false); } catch { merged = null; }
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const first = list[0];
      const out = new THREE.Mesh(merged, vc ? sharedPaint(first.material as THREE.MeshToonMaterial, vc) : first.material);
      out.castShadow = first.castShadow; out.receiveShadow = first.receiveShadow; out.renderOrder = first.renderOrder;
      out.matrixAutoUpdate = false; out.updateMatrix();
      this.scene.add(out); added++;
      const tier = detailTier(first);
      if (tier) { out.userData.far = TIERS[tier - 1].far; this.details.push(out); }
      // take the originals off the drawing layer (only that mesh, not its children, unlike
      // hiding it), but keep them in the tree: code may still hold them
      for (const m of list) { m.layers.set(31); m.userData.baked = true; removed++; }
    }
    const fz = freezeBaked(this.scene);
    let single = 0; for (const l of groups.values()) if (l.length < 2) single++;
    console.info(`froze ${fz} objects`);
    console.info('movers', JSON.stringify(Object.entries(this.movers).sort((a, b) => b[1] - a[1]).slice(0, 25)));
    console.info(`baked ${removed} meshes into ${added}; ${single} had nothing to merge with; skipped ${JSON.stringify(this.why)}`);
  }
}

// Far off, little things aren't worth drawing: a bolt is under a pixel at 25 m, a cup at 50 m.
// They're merged in smaller patches of their own so each patch can be left out on its own;
// buildings, walls, trees and anything that glows (a lamp you see from across the park) always draw.
const TIERS = [{ size: 0.08, cell: 12, far: 25 }, { size: 0.25, cell: 24, far: 50 }];
function detailTier(m: THREE.Mesh) {
  const mat = m.material as THREE.MeshLambertMaterial;
  // (a material that changes as it runs, like a lantern lighting up at night, counts as glowing)
  if (mat.userData.plain === false || (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial || (mat.emissive && mat.emissive.getHex() !== 0 && (mat.emissiveIntensity ?? 1) > 0)) return 0;
  if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
  const r = m.geometry.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis();
  for (let i = 0; i < TIERS.length; i++) if (r < TIERS[i].size) return i + 1;
  return 0;
}

/** reverse the winding of a non-indexed geometry */
function flip(g: THREE.BufferGeometry) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as THREE.BufferAttribute, n = a.itemSize, arr = a.array as Float32Array;
    for (let t = 0; t + 2 < a.count; t += 3) for (let c = 0; c < n; c++) { const x = arr[(t + 1) * n + c]; arr[(t + 1) * n + c] = arr[(t + 2) * n + c]; arr[(t + 2) * n + c] = x; }
  }
}


/** plain materials that look the same can share one draw; anything else only with itself */
function look(m: THREE.Material) {
  const t = m as THREE.MeshPhongMaterial;
  if (!m.userData.plain || t.map || t.alphaMap || t.normalMap || t.emissiveMap) return m.uuid;
  return [m.type, t.color?.getHexString(), t.emissive?.getHexString(), t.specular?.getHexString(), t.shininess, m.side, m.vertexColors, m.opacity, m.alphaTest, m.depthWrite, m.depthTest, (m as THREE.MeshToonMaterial).gradientMap?.uuid, m.polygonOffset, m.polygonOffsetFactor].join(':');
}

/** a plain toon colour with no texture and no glow can become vertex colour on one shared material */
function paintable(m: THREE.Material): string | null {
  const t = m as THREE.MeshToonMaterial;
  if (!m.userData.plain || m.type !== 'MeshToonMaterial' || t.map || t.alphaMap || t.normalMap || t.emissiveMap || t.emissive.getHex() !== 0 || m.opacity !== 1 || m.alphaTest) return null;
  return `paint:${m.side}:${m.depthWrite}:${m.polygonOffset}:${m.polygonOffsetFactor}:${t.gradientMap?.uuid}`;
}
const paints = new Map<string, THREE.MeshToonMaterial>();
function sharedPaint(like: THREE.MeshToonMaterial, key: string) {
  let m = paints.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: like.gradientMap, side: like.side, depthWrite: like.depthWrite, polygonOffset: like.polygonOffset, polygonOffsetFactor: like.polygonOffsetFactor });
    paints.set(key, m);
  }
  return m;
}

/** merge one moving thing (a scooter, a horse, a gondola) into a few meshes in its own space,
 *  so it still moves as one piece but draws in a couple of calls instead of dozens */
export function mergeGroup<T extends THREE.Object3D>(root: T): T {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { m: THREE.Mesh; mat: THREE.Matrix4 }[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (o === root || !m.isMesh || Array.isArray(m.material) || m.material.transparent || m.userData.dynamic) return;
    let p: THREE.Object3D | null = o.parent; while (p && p !== root) { if (p.userData.dynamic || !p.visible) return; p = p.parent; }
    if (!o.visible) return;
    const mat = m.material as THREE.Material, vc = paintable(mat);
    const sig = Object.keys(m.geometry.attributes).filter((a) => !vc || (a !== 'uv' && a !== 'uv1' && a !== 'uv2' && a !== 'color')).sort().join(',');
    const key = `${vc ?? look(mat)}|${sig}|${m.castShadow ? 1 : 0}`;
    let l = groups.get(key); if (!l) groups.set(key, (l = []));
    l.push({ m, mat: inv.clone().multiply(m.matrixWorld) });
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const vc = paintable(list[0].m.material as THREE.Material);
    const geos = list.map(({ m, mat }) => {
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(mat);
      if (mat.determinant() < 0) flip(g);
      if (vc) {
        const mc = (m.material as THREE.MeshToonMaterial).color, had = (m.material as THREE.Material).vertexColors ? g.getAttribute('color') : null;
        const n = g.attributes.position.count, cols = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) cols.set(had ? [mc.r * had.getX(i), mc.g * had.getY(i), mc.b * had.getZ(i)] : [mc.r, mc.g, mc.b], i * 3);
        for (const a of ['uv', 'uv1', 'uv2']) g.deleteAttribute(a);
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      }
      return g;
    });
    let merged: THREE.BufferGeometry | null = null;
    try { merged = mergeGeometries(geos, false); } catch { merged = null; }
    if (!merged) continue;
    const first = list[0].m;
    const out = new THREE.Mesh(merged, vc ? sharedPaint(first.material as THREE.MeshToonMaterial, vc) : first.material);
    out.castShadow = first.castShadow; out.receiveShadow = first.receiveShadow;
    root.add(out);
    for (const { m } of list) m.layers.set(31);
  }
  freezeBaked(root);
  return root;
}

/** Merge a whole room: like mergeGroup, but its cut-away walls (the ones that hide while the
 *  camera is behind them) keep working. Each such wall's own decor (windows, frames, signs on it)
 *  is gathered into one group of its own and merged there, so it still hides with its wall in one
 *  piece, and the wall stays apart. Everything else in the room is merged by material. */
export function mergeRoom<T extends THREE.Object3D>(g: T): T {
  g.updateMatrixWorld(true);
  const walls: THREE.Object3D[] = [];
  g.traverse((o) => { if (o.userData.cutaway) walls.push(o); });
  for (const w of walls) {
    w.userData.dynamic = true;
    const list = (w.userData.decor ?? []) as THREE.Object3D[];
    if (list.length < 2) { for (const d of list) d.userData.dynamic = true; continue; }
    const dg = new THREE.Group(); g.add(dg);
    for (const d of list) dg.attach(d); // (keeping where each is)
    mergeGroup(dg);
    dg.userData.dynamic = true;
    w.userData.decor = [dg];
  }
  return mergeGroup(g);
}

// Every frame three.js works out where every object in the scene is, all ~27,000 of them, even
// the planks and bolts that were merged away and never move again: that was the biggest share of
// a phone's work per frame (and so of its heat). A part whose meshes have all been merged is
// frozen: its matrices are worked out once more, and then it's skipped, by the renderer too. Should anything be added
// to it later, it thaws itself and carries on as normal.
const ownUpdate = THREE.Object3D.prototype.updateMatrixWorld;
const BAKED = 0x80000000; // (layer 31 alone: Layers keeps its mask unsigned)
function freezeBaked(root: THREE.Object3D): number {
  let n = 0;
  const ok = (o: THREE.Object3D): boolean => {
    if (o.userData.dynamic) { for (const c of o.children) ok(c); return false; }
    const m = o as THREE.Mesh;
    let all = m.isMesh ? o.layers.mask === BAKED : (o.type === 'Group' || o.type === 'Object3D') && o.children.length > 0;
    for (const c of o.children) if (!ok(c)) all = false;
    return all;
  };
  const freeze = (o: THREE.Object3D) => {
    o.updateMatrixWorld(true);
    o.traverse((q) => { q.matrixAutoUpdate = false; n++; });
    // nothing in it is drawn any more (its merged copy is): hidden, the renderer and the shadow
    // pass don't walk through it either
    o.visible = false;
    const kids = o.children.length;
    o.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean) {
      if (this.children.length === kids) return;
      // something was added (or taken off): back to normal
      this.traverse((q) => { q.matrixAutoUpdate = true; });
      this.visible = true;
      this.updateMatrixWorld = ownUpdate;
      ownUpdate.call(this, true);
      void force;
    };
  };
  const visit = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (c.updateMatrixWorld !== ownUpdate) continue; // frozen already
      if (ok(c)) freeze(c); else visit(c);
    }
  };
  visit(root);
  return n;
}
