import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, toon } from './chick';
import { FONT } from './fx';
import { mergeGroup, mergeRoom, markDynamic } from './bake';
import { outsideView, viewSlice } from './gym';
import { pottedPlant } from './interiors';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { softCone } from './soft';
import { buildTrees } from './trees';
import { clock } from './interiors';
import { cameraBlockers, cutaway, decor } from './town';
import { lazyRoom } from './lazy';
import type { Colliders } from './world';
import { HOME_FIXTURES, HOME_USES, homeSeatId, HOME_H, HOME_PLOTS, HOME_ROOM, HOME_SIZE, SEA_Y, STARTER_HOME, VILLAGE, bridgeY, footprint, isFlat, shelfY, type Placed } from '../shared/constants';
import { buildFurniture } from './furniture';

// 小雞村: a small island of cottages off the west coast, reached over a wooden bridge from the end
// of the old street. Eight houses stand along one lane, each behind its own little front garden.
// Who lives in them is the viewer's own: their house first, then their spouse's and friends'
// (the rest stand empty). Inside your house is your home, a room far off the map only you see.

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o;
}
const texLoader = new THREE.TextureLoader();
const texBase = new Map<string, THREE.Texture>();
/** a painted texture (fetched once), repeated */
function tex(file: string, rx: number, ry = rx) {
  let b = texBase.get(file);
  if (!b) { b = texLoader.load(`/scenery/${file}.webp`); b.colorSpace = THREE.SRGBColorSpace; texBase.set(file, b); }
  const t = b.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** a canvas drawn once, as a texture */
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** painted wood lettering: a carved-looking board */
function woodSign(lines: { t: string; s: number }[], w: number, h: number, bg = '#b98a5a', fg = '#4a2e1a') {
  return canvasTex(Math.round(w * 320), Math.round(h * 320), (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, bg); g.addColorStop(1, '#a87a4c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the grain, and a darker edge
    c.strokeStyle = 'rgba(90,55,30,0.18)'; c.lineWidth = 2;
    for (let y = 6; y < H; y += 9 + ((y * 7) % 5)) { c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(W * 0.3, y + 3, W * 0.6, y - 3, W, y + 1); c.stroke(); }
    c.strokeStyle = 'rgba(70,40,20,0.55)'; c.lineWidth = Math.max(6, H * 0.05); c.strokeRect(0, 0, W, H);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    const total = lines.reduce((n, l) => n + l.s, 0); let y = (H - total * H) / 2;
    for (const l of lines) { c.font = `900 ${l.s * H * 0.78}px ${FONT}`; c.fillText(l.t, W / 2, y + (l.s * H) / 2, W * 0.88); y += l.s * H; }
  });
}

// ---- materials shared by every house ----
const STONE = new THREE.MeshLambertMaterial({ map: tex('tex-stone', 2, 0.5), color: '#cfc6b8' });
const TIMBER = toon('#6b4a32'), TRIM = toon('#f4efe6'), DOORWOOD = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 2), color: '#8a5a3a' });
const BRASS = toon('#d9b45a'), IRON = toon('#3f3a38'), SOIL = toon('#6e4b33'), LEAF = toon('#5f9a4a'), LEAF2 = toon('#4c8a3e');
const BRICK = new THREE.MeshLambertMaterial({ map: tex('tex-brick', 1, 2), color: '#c9826a' });
const FENCE = toon('#fbf7ee');
/** each house's walls and roof: soft pastel plaster under a tiled roof */
const PALETTES: [string, string, string][] = [
  ['#fff1d6', '#c8553d', '#5b8fbf'], ['#e8f2ff', '#4f6f9a', '#e9a23b'], ['#ffe6e6', '#a65a4a', '#6aa36a'], ['#eef7e4', '#5f7f4a', '#d06a6a'],
  ['#fff6c8', '#b5683a', '#4f7fb0'], ['#f3e8ff', '#7a5a9a', '#e3a04b'], ['#e7f6f4', '#4a7f7a', '#c9653f'], ['#fdebd8', '#8a5a3a', '#5a8a6a'],
];

/** a window: frame, glass, glazing bars, a sill and a pair of open shutters */
function windowUnit(w: number, h: number, shutter: THREE.Material, glass: THREE.Material) {
  const g = new THREE.Group();
  mesh(g, new THREE.PlaneGeometry(w - 0.08, h - 0.08), glass, 0, 0, 0.012, false);
  const f = 0.07;
  mesh(g, box(w, f, 0.08), TRIM, 0, h / 2 - f / 2, 0.03); mesh(g, box(w, f, 0.08), TRIM, 0, -h / 2 + f / 2, 0.03);
  mesh(g, box(f, h, 0.08), TRIM, -w / 2 + f / 2, 0, 0.03); mesh(g, box(f, h, 0.08), TRIM, w / 2 - f / 2, 0, 0.03);
  mesh(g, box(0.035, h - 0.1, 0.04), TRIM, 0, 0, 0.035, false); mesh(g, box(w - 0.1, 0.035, 0.04), TRIM, 0, 0.04, 0.035, false);
  mesh(g, box(w + 0.18, 0.06, 0.2), TRIM, 0, -h / 2 - 0.03, 0.09); // the sill
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (w / 2 + 0.02), 0, 0.05); g.add(sh);
    const leaf = mesh(sh, box(w * 0.48, h, 0.04), shutter, s * w * 0.24, 0, 0);
    leaf.rotation.y = s * -0.35; leaf.position.z = 0.05;
    for (const y of [-h * 0.3, 0, h * 0.3]) mesh(sh, box(w * 0.42, 0.03, 0.02), TRIM, s * w * 0.235, y, 0.075).rotation.y = s * -0.35;
  }
  return g;
}

interface House {
  plot: (typeof HOME_PLOTS)[number];
  group: THREE.Group;
  glass: THREE.MeshLambertMaterial;
  lampGlass: THREE.MeshBasicMaterial;
  plate: { mat: THREE.MeshLambertMaterial; name: string };
  vacant: THREE.Object3D;
  lit: boolean;
}

export type Owner = { name: string; kind: 'me' | 'spouse' | 'friend'; k?: string };

export class Village {
  private houses: House[] = [];
  private lampGlass = new THREE.MeshBasicMaterial({ color: '#fff1c4' });
  /** the pendant lamp over the middle of the home */
  pendant: THREE.Group | null = null;
  private lampPool = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false });
  private owners: (Owner | null)[] = [];
  private home: THREE.Group;
  private homeWin: THREE.MeshBasicMaterial[] = [];
  private homeLamp: THREE.MeshBasicMaterial | null = null;
  private homeName: THREE.MeshLambertMaterial | null = null;
  private homeTitle = '';
  private root = new THREE.Group();

  /** (nothing's built yet: the village is far from where you start, so it's put up a piece at a time
   *  once the game is ready, by build(), instead of holding up the start) */
  constructor(private scene: THREE.Scene, private col: Colliders, private glow: THREE.Vector3[]) {
    scene.add(this.root);
    this.home = new THREE.Group(); this.home.position.set(HOME_ROOM.x, 0, HOME_ROOM.z); this.home.visible = false; scene.add(this.home);
    lazyRoom(HOME_ROOM, () => this.buildHome());
  }
  private built = false;
  private wanted: { list: (Owner | null)[]; signedIn: boolean } = { list: [], signedIn: false };
  /** put the village up, letting a frame be drawn between the parts */
  async build(breathe: () => Promise<void>) {
    if (this.built) return; this.built = true;
    this.ground(); await breathe();
    this.bridge(); await breathe();
    this.lane(); await breathe();
    for (const [i, p] of HOME_PLOTS.entries()) { this.houses.push(this.house(p, i)); await breathe(); }
    this.green();
    this.setOwners(this.wanted.list, this.wanted.signedIn);
  }

  // ---------------------------------------------------------------- the islet
  private ground() {
    const V = VILLAGE, g = this.root;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(V.R - 1.4, V.R - 1.6, 1.2, 96), [toon('#7fbf62'), new THREE.MeshLambertMaterial({ map: tex('ground-grass', (V.R * 2) / 5), color: '#c4d9a6' }), toon('#7fbf62')]);
    top.position.set(V.x, -0.6, V.z); top.receiveShadow = true; g.add(top);
    // the sand round the edge, fading unevenly into the lawn, then the beach shelving under the sea
    const wave = (a: number) => Math.sin(a * 7) * 0.8 + Math.sin(a * 17 + 1.3) * 0.4;
    const sandM = new THREE.MeshLambertMaterial({ map: tex('ground-sand', (V.R * 2) / 7), color: '#f6d9a2', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.4, polygonOffsetUnits: -1 });
    const band = new THREE.RingGeometry(V.grass - 3, V.R - 1.3, 240, 6), bp = band.attributes.position, bc = new Float32Array(bp.count * 4);
    for (let k = 0; k < bp.count; k++) { const x = bp.getX(k), y = bp.getY(k), r = Math.hypot(x, y), a = Math.atan2(y, x); bc.set([1, 1, 1, Math.max(0, Math.min(1, (r - (V.grass - 1.6 + wave(a))) / 1.4))], k * 4); }
    band.setAttribute('color', new THREE.BufferAttribute(bc, 4));
    const sand = new THREE.Mesh(band, sandM); sand.rotation.x = -Math.PI / 2; sand.position.set(V.x, 0.006, V.z); sand.receiveShadow = true; g.add(sand);
    const shelf = new THREE.RingGeometry(V.R - 1.6, V.R + 20, 200, 18); shelf.rotateX(-Math.PI / 2);
    const p = shelf.attributes.position, cols: number[] = [];
    const dry = new THREE.Color('#ffffff'), wet = new THREE.Color('#b99a72'), under = new THREE.Color('#d9cba0');
    for (let i = 0; i < p.count; i++) {
      const y = shelfY(p.getX(i) + V.x, p.getZ(i) + V.z); p.setY(i, y);
      const c = y > SEA_Y + 0.1 ? dry.clone().lerp(wet, Math.max(0, Math.min(1, (SEA_Y + 0.3 - y) / 0.15))) : wet.clone().lerp(under, Math.max(0, Math.min(1, (SEA_Y - 0.1 - y) / 0.4)));
      cols.push(c.r, c.g, c.b);
    }
    shelf.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); shelf.computeVertexNormals();
    const sm = new THREE.Mesh(shelf, new THREE.MeshLambertMaterial({ map: tex('ground-sand', (V.R * 2) / 7), color: '#f6d9a2', vertexColors: true }));
    sm.position.set(V.x, 0, V.z); sm.receiveShadow = true; g.add(sm);
    // a few rounded boulders where the sand meets the sea
    const rockM = toon('#a49c90');
    for (const [a, s] of [[2.2, 1.1], [2.5, 0.7], [-2.4, 0.9], [3.6, 0.8], [-1.0, 0.75]] as const) {
      const r = V.R - 1.2, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r;
      const rk = mesh(g, new THREE.SphereGeometry(s, 12, 9), rockM, x, shelfY(x, z) + s * 0.25, z); rk.scale.set(1.2, 0.6, 1);
    }
  }

  // ---------------------------------------------------------------- the bridge
  private bridge() {
    const V = VILLAGE, g = new THREE.Group(); this.root.add(g);
    const wood = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 0.25), color: '#a8916f' }), dark = toon('#6e5a44'), pile = toon('#5e4b38'); // (weathered grey-brown, the sea's been at it)
    const x0 = V.bx0 + 1, x1 = V.bx1 - 1, hw = V.bw / 2, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const slope = (x: number) => (bridgeY(x + 0.05) - bridgeY(x - 0.05)) / 0.1;
    // the planks across, each tilted to the ramp where it lies, with a gap between them
    const n = Math.floor((x0 - x1) / 0.3), planks = new THREE.InstancedMesh(box(0.26, 0.06, V.bw), wood, n);
    for (let k = 0; k < n; k++) {
      const x = x0 - 0.15 - k * 0.3, y = bridgeY(x) - 0.03;
      e.set(0, 0, Math.atan(slope(x)) * -1); q.setFromEuler(e);
      m4.compose(V3(x, y, 0), q, V3(1, 1, 1 - ((k * 37) % 5) * 0.004)); planks.setMatrixAt(k, m4);
    }
    planks.castShadow = planks.receiveShadow = true; g.add(planks);
    // stringers under the planks, a beam across every 3 m on a pair of piles down into the seabed
    for (const s of [-1, 1]) {
      const pts: THREE.Vector3[] = []; for (let x = x0; x >= x1; x -= 0.5) pts.push(V3(x, bridgeY(x) - 0.14, s * (hw - 0.25)));
      const curve = new THREE.CatmullRomCurve3(pts); g.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.08, 6), dark), { castShadow: true }));
    }
    const beams: number[] = []; for (let x = x0 - 1.5; x > x1 + 1; x -= 3) beams.push(x);
    const pileI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.18, 1, 10), pile, beams.length * 2);
    const beamI = new THREE.InstancedMesh(box(0.22, 0.2, V.bw + 0.5), dark, beams.length);
    beams.forEach((x, i) => {
      const top = bridgeY(x) - 0.2;
      beamI.setMatrixAt(i, m4.makeTranslation(x, top, 0));
      [-1, 1].forEach((s, k) => {
        const bed = shelfY(x, s * (hw + 0.1)) - 0.3, h = top - bed;
        m4.compose(V3(x, bed + h / 2, s * (hw + 0.1)), new THREE.Quaternion(), V3(1, h, 1)); pileI.setMatrixAt(i * 2 + k, m4);
      });
    });
    pileI.castShadow = beamI.castShadow = true; g.add(pileI, beamI);
    // railings: a post every 1.8 m (rounded caps), two rails following the ramp
    const posts: number[] = []; for (let x = x0; x >= x1 - 0.01; x -= 1.8) posts.push(x);
    const postGeo = mergeGeometries([box(0.14, 1.05, 0.14).translate(0, 0.525, 0), new THREE.SphereGeometry(0.09, 10, 8).translate(0, 1.08, 0)].map((q) => q.index ? q.toNonIndexed() : q).map((q) => { q.deleteAttribute('uv'); return q; }));
    const postI = new THREE.InstancedMesh(postGeo, dark, posts.length * 2);
    posts.forEach((x, i) => [-1, 1].forEach((s, k) => postI.setMatrixAt(i * 2 + k, m4.makeTranslation(x, bridgeY(x), s * (hw - 0.07)))));
    postI.castShadow = true; g.add(postI);
    for (const s of [-1, 1]) for (const hgt of [0.55, 0.98]) {
      const pts: THREE.Vector3[] = []; for (let x = x0; x >= x1; x -= 0.6) pts.push(V3(x, bridgeY(x) + hgt, s * (hw - 0.07)));
      g.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, hgt > 0.9 ? 0.05 : 0.035, 6), wood), { castShadow: true }));
    }
    // lanterns on the railing posts at the two ends and the middle, lit at night
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const s of [-1, 1]) this.lantern(g, x, bridgeY(x) + 1.12, s * (hw - 0.07), 0.8);
  }

  /** a small lantern on top of a post: iron frame, glowing glass, a pool of light below at night */
  private lantern(g: THREE.Object3D, x: number, y: number, z: number, s = 1) {
    const l = new THREE.Group(); l.position.set(x, y, z); l.scale.setScalar(s); g.add(l);
    mesh(l, new THREE.CylinderGeometry(0.1, 0.12, 0.06, 8), IRON, 0, 0.03, 0);
    mesh(l, box(0.18, 0.26, 0.18), this.lampGlass, 0, 0.2, 0, false);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mesh(l, box(0.025, 0.28, 0.025), IRON, sx * 0.095, 0.2, sz * 0.095, false);
    mesh(l, softCone(0.17, 0.14, 4).rotateY(Math.PI / 4), IRON, 0, 0.4, 0);
    mesh(l, new THREE.SphereGeometry(0.03, 8, 6), IRON, 0, 0.49, 0, false);
    this.glow.push(V3(x, y + 0.2 * s, z));
  }

  // ---------------------------------------------------------------- the lane and the way in
  private lane() {
    const V = VILLAGE, g = this.root, L = V.lane;
    const path = new THREE.Mesh(new THREE.PlaneGeometry(L.x0 - L.x1, L.w), new THREE.MeshLambertMaterial({ map: tex('ground-path', (L.x0 - L.x1) / 3.2, 1), color: '#efe2c4', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    path.rotation.x = -Math.PI / 2; path.position.set((L.x0 + L.x1) / 2, 0.012, 0); path.receiveShadow = true; g.add(path);
    // the path's edging: low timber kerbs, broken at each garden gate
    const kerbM = toon('#9c7a54');
    for (const s of [-1, 1]) {
      let from = L.x0;
      const gates = HOME_PLOTS.filter((p) => p.side === s).map((p) => p.x).sort((a, b) => b - a);
      for (const gx of [...gates, L.x1]) {
        const to = gx === L.x1 ? L.x1 : gx + 0.8;
        if (from - to > 0.4) mesh(g, box(from - to, 0.1, 0.12), kerbM, (from + to) / 2, 0.05, s * (L.w / 2 + 0.06));
        from = gx - 0.8;
      }
    }
    // the village gate at the bridge's foot: two stout posts on stone feet, a beam, the name hung below
    const gx = V.bx1 + 0.4, post = toon('#7a5434');
    for (const s of [-1, 1]) {
      mesh(g, box(0.5, 0.4, 0.5), STONE, gx, 0.2, s * 2.15);
      mesh(g, new THREE.CylinderGeometry(0.16, 0.18, 3.3, 12), post, gx, 0.4 + 1.65, s * 2.15);
      mesh(g, new THREE.SphereGeometry(0.17, 12, 8), post, gx, 3.72, s * 2.15);
      this.col.circles.push({ x: gx, z: s * 2.15, r: 0.35 });
    }
    mesh(g, box(0.3, 0.26, 5.2), post, gx, 3.45, 0);
    mesh(g, box(0.36, 0.08, 5.5), toon('#5e3f28'), gx, 3.62, 0);
    const signT = new THREE.MeshLambertMaterial({ map: woodSign([{ t: '小雞村', s: 0.62 }, { t: 'CHICK VILLAGE', s: 0.26 }], 2.4, 0.8) }), edge = toon('#8a5f3c');
    // (a board hung across the way: its name on both faces, read from the bridge and from the lane)
    const sign = new THREE.Mesh(box(2.4, 0.8, 0.08), [edge, edge, edge, edge, signT, signT]);
    sign.position.set(gx, 2.75, 0); sign.rotation.y = Math.PI / 2; sign.castShadow = true; g.add(sign);
    for (const s of [-1, 1]) { mesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5), IRON, gx, 3.25, s * 0.95, false); }
    // lamp posts along the lane, between the houses
    const lampAt: [number, number][] = [[-138.5, 1], [-149, -1], [-159.5, 1], [-170, -1], [-178.5, 1]];
    const parts = [
      new THREE.CylinderGeometry(0.2, 0.26, 0.3, 8).translate(0, 0.15, 0), new THREE.CylinderGeometry(0.06, 0.09, 2.8, 8).translate(0, 1.7, 0),
      new THREE.TorusGeometry(0.1, 0.03, 6, 12).rotateX(Math.PI / 2).translate(0, 1.2, 0), new THREE.CylinderGeometry(0.2, 0.12, 0.12, 4).rotateY(Math.PI / 4).translate(0, 3.12, 0),
      softCone(0.36, 0.38, 4).rotateY(Math.PI / 4).translate(0, 3.85, 0), new THREE.SphereGeometry(0.05, 8, 6).translate(0, 4.08, 0),
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => box(0.035, 0.5, 0.035).translate(sx * 0.15, 3.42, sz * 0.15)),
    ].map((q) => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; });
    const frame = new THREE.InstancedMesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ color: '#5a4540' }), lampAt.length);
    const glassI = new THREE.InstancedMesh(box(0.27, 0.46, 0.27).translate(0, 3.42, 0), this.lampGlass, lampAt.length);
    const poolI = new THREE.InstancedMesh(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2).translate(0, 0.03, 0), this.lampPool, lampAt.length);
    const m4 = new THREE.Matrix4();
    lampAt.forEach(([x, s], i) => {
      const z = s * (L.w / 2 + 0.55); m4.makeTranslation(x, 0, z);
      frame.setMatrixAt(i, m4); glassI.setMatrixAt(i, m4); poolI.setMatrixAt(i, m4);
      this.col.circles.push({ x, z, r: 0.25 }); this.glow.push(V3(x, 3.42, z));
    });
    frame.castShadow = true; poolI.renderOrder = 1; g.add(frame, glassI, poolI);
  }

  // ---------------------------------------------------------------- a cottage and its garden
  private house(plot: (typeof HOME_PLOTS)[number], i: number): House {
    const { w: W, d: D, plotW, plotFront, plotBack } = HOME_SIZE; void plotFront;
    const [wallC, roofC, shutC] = PALETTES[i % PALETTES.length];
    const g = new THREE.Group(); g.position.set(plot.x, 0, plot.z); g.rotation.y = plot.ry; this.root.add(g);
    const wallM = new THREE.MeshLambertMaterial({ map: tex('tex-plaster', W / 2.6, 1), color: wallC });
    const roofM = new THREE.MeshLambertMaterial({ map: tex('tex-roof', W / 1.6, 2), color: roofC });
    const shutM = toon(shutC);
    const glass = new THREE.MeshLambertMaterial({ color: '#a9c6d8', emissive: '#000000' });
    const P = 0.36, WH = 2.5, top = P + WH;
    // the stone plinth, the walls, timber at the corners
    mesh(g, box(W + 0.24, P, D + 0.24), STONE, 0, P / 2, 0);
    mesh(g, box(W, WH, D), wallM, 0, P + WH / 2, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mesh(g, box(0.16, WH, 0.16), TIMBER, sx * (W / 2 - 0.05), P + WH / 2, sz * (D / 2 - 0.05));
    mesh(g, box(W + 0.06, 0.12, D + 0.06), TIMBER, 0, top - 0.06, 0); // the wall plate under the eaves
    // the gabled roof: ridge along the house, tiles down to the eaves front and back
    const over = 0.45, half = D / 2 + over, pitch = 0.52, rise = (D / 2) * Math.tan(pitch), ridge = top + rise;
    const L = half / Math.cos(pitch);
    for (const s of [-1, 1]) {
      const panel = mesh(g, box(W + 0.7, 0.12, L), roofM, 0, 0, 0);
      panel.rotation.x = s * pitch; // (+z side slopes down toward +z)
      panel.position.set(0, ridge - (half / 2) * Math.tan(pitch) + 0.06 / Math.cos(pitch), s * (half / 2));
      // the fascia along the eave, and barge boards up each gable
      const ey = ridge - half * Math.tan(pitch);
      mesh(g, box(W + 0.72, 0.16, 0.05), TRIM, 0, ey - 0.02, s * (half + 0.02));
      for (const e of [-1, 1]) { const bb = mesh(g, box(0.06, 0.18, L + 0.02), TRIM, e * (W / 2 + 0.36), 0, 0); bb.rotation.x = s * pitch; bb.position.set(e * (W / 2 + 0.36), ridge - (half / 2) * Math.tan(pitch), s * (half / 2)); }
    }
    mesh(g, new THREE.CylinderGeometry(0.11, 0.11, W + 0.74, 10).rotateZ(Math.PI / 2), toon(new THREE.Color(roofC).multiplyScalar(0.75)), 0, ridge + 0.1, 0);
    // the gable ends: the wall carried up into the triangle under the roof, a round attic vent in each
    const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise)]);
    const gable = new THREE.ExtrudeGeometry(tri, { depth: W, bevelEnabled: false }); gable.rotateY(Math.PI / 2); gable.translate(-W / 2, top, 0);
    mesh(g, gable, wallM, 0, 0, 0);
    for (const e of [-1, 1]) {
      mesh(g, new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16).rotateZ(Math.PI / 2), TRIM, e * (W / 2 + 0.01), top + rise * 0.42, 0);
      mesh(g, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 16).rotateZ(Math.PI / 2), IRON, e * (W / 2 + 0.015), top + rise * 0.42, 0, false);
    }
    // the chimney, coming up through the back slope, with its cap and pot
    {
      const cx = W / 2 - 1.1, cz = -0.9, base = ridge - Math.abs(cz) * Math.tan(pitch) - 0.25;
      const h = ridge + 0.6 - base;
      mesh(g, box(0.62, h, 0.62), BRICK, cx, base + h / 2, cz);
      mesh(g, box(0.76, 0.1, 0.76), STONE, cx, base + h + 0.05, cz);
      mesh(g, new THREE.CylinderGeometry(0.13, 0.15, 0.26, 12), toon('#b5674a'), cx, base + h + 0.23, cz);
    }
    // the front door: panelled, in a frame, brass knob and letter slot, under a little hood on brackets
    const fz = D / 2;
    mesh(g, box(1.24, 2.2, 0.1), TRIM, 0, P + 1.1, fz + 0.02);
    const door = mesh(g, box(1.0, 2.05, 0.08), DOORWOOD, 0, P + 1.025, fz + 0.06);
    for (const [py, ph] of [[0.55, 0.7], [1.45, 0.75]] as const) for (const px of [-0.22, 0.22]) mesh(g, box(0.34, ph, 0.02), toon('#7a4c30'), px, P + py, fz + 0.105, false);
    mesh(g, new THREE.SphereGeometry(0.045, 10, 8), BRASS, 0.38, P + 1.0, fz + 0.13, false);
    mesh(g, box(0.28, 0.05, 0.02), BRASS, 0, P + 1.25, fz + 0.11, false);
    void door;
    for (const s of [-1, 1]) { const br = mesh(g, box(0.06, 0.32, 0.36), TIMBER, s * 0.68, P + 2.25, fz + 0.18); br.rotation.x = 0; }
    { const hood = mesh(g, box(1.6, 0.07, 0.62), roofM, 0, P + 2.48, fz + 0.3); hood.rotation.x = 0.28; }
    // the door step and a door mat
    mesh(g, box(1.5, P - 0.02, 0.6), STONE, 0, (P - 0.02) / 2, fz + 0.42);
    mesh(g, box(0.8, 0.02, 0.45), toon('#8a6a48'), 0, P - 0.01, fz + 0.4, false);
    // the porch lamp beside the door: the light at night
    const lampGlass = new THREE.MeshBasicMaterial({ color: '#d9d2c0' });
    { const lp = new THREE.Group(); lp.position.set(0.86, P + 1.75, fz + 0.06); g.add(lp);
      mesh(lp, box(0.12, 0.18, 0.04), IRON, 0, 0, 0); mesh(lp, box(0.04, 0.04, 0.16), IRON, 0, 0.04, 0.09);
      mesh(lp, box(0.15, 0.22, 0.15), lampGlass, 0, -0.04, 0.2, false); mesh(lp, softCone(0.13, 0.1, 4).rotateY(Math.PI / 4), IRON, 0, 0.12, 0.2); }
    // windows: two at the front, one on each side, one at the back
    for (const s of [-1, 1]) { const w = windowUnit(0.95, 1.05, shutM, glass); w.position.set(s * 1.85, P + 1.4, fz + 0.01); g.add(w); }
    for (const s of [-1, 1]) { const w = windowUnit(0.85, 0.95, shutM, glass); w.position.set(s * (W / 2 + 0.01), P + 1.45, 0); w.rotation.y = s * Math.PI / 2; g.add(w); }
    { const w = windowUnit(1.1, 0.95, shutM, glass); w.position.set(-0.8, P + 1.45, -fz - 0.01); w.rotation.y = Math.PI; g.add(w); }
    // the name plate beside the door (redrawn for whoever lives here)
    const plateMat = new THREE.MeshLambertMaterial({ map: woodSign([{ t: '', s: 0.6 }], 0.7, 0.26) });
    mesh(g, box(0.74, 0.3, 0.04), TIMBER, -0.98, P + 1.55, fz + 0.03);
    mesh(g, new THREE.PlaneGeometry(0.68, 0.24), plateMat, -0.98, P + 1.55, fz + 0.052, false);
    // flower boxes under the front windows: soil, leaves and blooms
    const bloomCols = ['#ff7aa2', '#ffd447', '#ffffff', '#c58bff', '#ff9a4d'];
    for (const s of [-1, 1]) {
      mesh(g, box(1.2, 0.2, 0.28), shutM, s * 1.85, P + 0.72, fz + 0.18);
      mesh(g, box(1.12, 0.04, 0.22), SOIL, s * 1.85, P + 0.83, fz + 0.18, false);
      for (let k = 0; k < 7; k++) {
        const x = s * 1.85 - 0.48 + k * 0.16, z = fz + 0.16 + ((k * 13) % 3 - 1) * 0.05;
        mesh(g, new THREE.SphereGeometry(0.075, 8, 6), k % 2 ? LEAF : LEAF2, x, P + 0.9, z, false);
        mesh(g, new THREE.SphereGeometry(0.05, 8, 6), toon(bloomCols[(k + i) % bloomCols.length]), x + 0.02, P + 0.98, z + 0.03, false);
      }
    }
    // the front garden: a white picket fence with a gap at the gate, a stepping-stone path to the
    // door, a mailbox by the gate, bushes and flowers along the house
    const front = Math.abs(plot.z) - plotFront, back = -(plotBack - Math.abs(plot.z)); // in the house's own frame (+z toward the lane)
    const fenceLine = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.2));
      const seg = new THREE.Group(); seg.position.set(ax, 0, az); seg.rotation.y = ry; g.add(seg);
      for (const y of [0.32, 0.72]) mesh(seg, box(0.05, 0.07, len), FENCE, 0, y, len / 2);
      const pick = mergeGeometries([box(0.025, 0.8, 0.08).translate(0, 0.4, 0), new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10).rotateZ(Math.PI / 2).translate(0, 0.8, 0)].map((q) => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; }));
      const pi = new THREE.InstancedMesh(pick, FENCE, n), m4 = new THREE.Matrix4();
      for (let k = 0; k < n; k++) pi.setMatrixAt(k, m4.makeTranslation(0.035, 0, (k + 0.5) * (len / n)));
      pi.castShadow = true; seg.add(pi);
      for (const t of [0, len]) mesh(seg, box(0.12, 0.95, 0.12), FENCE, 0, 0.475, t);
      // its collider, in world space
      g.updateMatrixWorld(true);
      const a = g.localToWorld(V3(ax, 0, az)), b = g.localToWorld(V3(bx, 0, bz));
      this.col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.12 });
    };
    const hw = plotW / 2, gate = 0.65;
    fenceLine(-hw, front, -gate, front); fenceLine(gate, front, hw, front);
    fenceLine(-hw, back, -hw, front); fenceLine(hw, back, hw, front); fenceLine(-hw, back, hw, back);
    // the gate posts, a little taller, with ball tops
    for (const s of [-1, 1]) { mesh(g, box(0.14, 1.1, 0.14), FENCE, s * gate, 0.55, front); mesh(g, new THREE.SphereGeometry(0.09, 10, 8), FENCE, s * gate, 1.14, front); }
    // stepping stones from the gate to the door step
    const stoneM = toon('#cfc8bb');
    for (let z = front - 0.45, k = 0; z > fz + 0.85; z -= 0.62, k++) { const st = mesh(g, new THREE.CylinderGeometry(0.3, 0.32, 0.06, 14), stoneM, (k % 2 ? 0.06 : -0.06), 0.03, z, false); st.scale.set(1.15, 1, 0.85); }
    // the mailbox on its post, just inside the fence by the gate
    { const mb = new THREE.Group(); mb.position.set(1.25, 0, front - 0.35); g.add(mb);
      mesh(mb, box(0.1, 1.0, 0.1), TIMBER, 0, 0.5, 0);
      mesh(mb, box(0.32, 0.22, 0.46), shutM, 0, 1.11, 0);
      mesh(mb, new THREE.CylinderGeometry(0.16, 0.16, 0.46, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), shutM, 0, 1.22, 0);
      mesh(mb, box(0.03, 0.26, 0.05), toon('#e3483c'), 0.18, 1.3, -0.05);
      mesh(mb, box(0.04, 0.1, 0.12), toon('#e3483c'), 0.18, 1.42, 0.01);
      this.col.circles.push(this.worldXZ(g, 1.25, front - 0.35, 0.16)); }
    // round bushes at the house's front corners, flowers in the beds
    for (const s of [-1, 1]) {
      const bx = s * (W / 2 - 0.1), bz = fz + 0.6;
      const b = mesh(g, new THREE.SphereGeometry(0.48, 14, 10), LEAF2, bx, 0.36, bz); b.scale.y = 0.85;
      mesh(g, new THREE.SphereGeometry(0.32, 12, 9), LEAF, bx + s * 0.32, 0.28, bz + 0.2);
      this.col.circles.push(this.worldXZ(g, bx, bz, 0.45));
      for (let k = 0; k < 6; k++) {
        const x = s * (1.2 + k * 0.42), z = front - 0.45 - (k % 2) * 0.25;
        if (Math.abs(x) > hw - 0.3) continue;
        mesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4), LEAF2, x, 0.13, z, false);
        mesh(g, new THREE.SphereGeometry(0.07, 8, 6), toon(bloomCols[(k + i + 2) % bloomCols.length]), x, 0.28, z, false);
        mesh(g, new THREE.SphereGeometry(0.09, 8, 6), LEAF, x + 0.05, 0.08, z, false);
      }
    }
    // the lawn of the garden a shade greener, and a tidy gravel edge round the house
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(plotW - 0.3, front - back - 0.3), new THREE.MeshLambertMaterial({ map: tex('ground-grass', plotW / 4, (front - back) / 4), color: '#bfe39a', polygonOffset: true, polygonOffsetFactor: -0.6, polygonOffsetUnits: -1.5 }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, 0.008, (front + back) / 2); lawn.receiveShadow = true; g.add(lawn);
    // a sign for when nobody lives here: on a stake in the front garden
    const vacant = new THREE.Group(); vacant.position.set(-1.9, 0, front - 0.8); g.add(vacant);
    mesh(vacant, box(0.07, 1.1, 0.07), TIMBER, 0, 0.55, 0);
    const vs = woodSign([{ t: '空屋', s: 0.5 }, { t: '等新朋友入住', s: 0.24 }], 0.8, 0.5, '#f1e4c8', '#6b4a32');
    mesh(vacant, box(0.82, 0.52, 0.04), TIMBER, 0, 1.15, 0);
    mesh(vacant, new THREE.PlaneGeometry(0.78, 0.48), new THREE.MeshLambertMaterial({ map: vs }), 0, 1.15, 0.022, false);
    // the house is solid: its walls, a body's width out
    g.updateMatrixWorld(true);
    const c = [[-W / 2 - 0.15, -D / 2 - 0.15], [W / 2 + 0.15, -D / 2 - 0.15], [W / 2 + 0.15, D / 2 + 0.15], [-W / 2 - 0.15, D / 2 + 0.15]].map(([x, z]) => g.localToWorld(V3(x, 0, z)));
    for (let k = 0; k < 4; k++) this.col.segs.push({ ax: c[k].x, az: c[k].z, bx: c[(k + 1) % 4].x, bz: c[(k + 1) % 4].z, r: 0.3 });
    // and the camera stops in front of it rather than swinging into its walls (an invisible box of
    // its footprint and height, not in the scene: nothing draws it)
    { const cb = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 7, D + 0.4), new THREE.MeshBasicMaterial()); cb.position.copy(g.localToWorld(V3(0, 3.5, 0))); cb.quaternion.copy(g.getWorldQuaternion(new THREE.Quaternion())); cb.updateMatrixWorld(true); cameraBlockers.push(cb); }
    this.glow.push(g.localToWorld(V3(0.86, P + 1.71, fz + 0.26)));
    markDynamic(vacant);
    g.traverse((o) => { const m = (o as THREE.Mesh).material; if (m === glass || m === lampGlass || m === plateMat) markDynamic(o); });
    mergeGroup(g);
    return { plot, group: g, glass, lampGlass, plate: { mat: plateMat, name: '' }, vacant, lit: false };
  }
  private worldXZ(g: THREE.Object3D, x: number, z: number, r: number) { g.updateMatrixWorld(true); const p = g.localToWorld(V3(x, 0, z)); return { x: p.x, z: p.z, r }; }

  // ---------------------------------------------------------------- the village green
  private green() {
    const V = VILLAGE, G = V.green, g = this.root;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(G.r, 48), new THREE.MeshLambertMaterial({ map: tex('ground-cobble', G.r / 1.6), color: '#f1e6d0', polygonOffset: true, polygonOffsetFactor: -1.2, polygonOffsetUnits: -3 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(G.x, 0.014, G.z); floor.receiveShadow = true; g.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(G.r - 0.18, G.r, 48), new THREE.MeshLambertMaterial({ color: '#b9ad97', polygonOffset: true, polygonOffsetFactor: -1.4, polygonOffsetUnits: -3.5 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(G.x, 0.016, G.z); g.add(ring);
    // the village tree in the middle of the green, a round bench of slats round its trunk
    buildTrees(this.scene, [{ x: G.x - 0.5, z: G.z, s: 1.25 }]);
    this.col.circles.push({ x: G.x - 0.5, z: G.z, r: 1.1 });
    const bench = new THREE.Group(); bench.position.set(G.x - 0.5, 0, G.z); g.add(bench);
    const wood = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 1), color: '#c79a68' });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, r = 1.35;
      const slat = mesh(bench, box(1.02, 0.06, 0.38), wood, Math.cos(a) * r, 0.45, Math.sin(a) * r); slat.rotation.y = -a + Math.PI / 2;
      mesh(bench, box(0.07, 0.45, 0.07), TIMBER, Math.cos(a) * (r + 0.12), 0.225, Math.sin(a) * (r + 0.12));
      mesh(bench, box(0.07, 0.45, 0.07), TIMBER, Math.cos(a) * (r - 0.12), 0.225, Math.sin(a) * (r - 0.12));
    }
    this.col.circles.push({ x: G.x - 0.5, z: G.z, r: 1.7 });
    // the notice board by the lane: two posts, a little roof, a cork board with the village's news
    const nb = new THREE.Group(); nb.position.set(G.x + 1.2, 0, G.z + 3.4); nb.rotation.y = 2.2; g.add(nb);
    for (const s of [-1, 1]) mesh(nb, box(0.12, 2.1, 0.12), TIMBER, s * 0.85, 1.05, 0);
    const cork = canvasTex(640, 420, (c, W, H) => {
      c.fillStyle = '#c99b63'; c.fillRect(0, 0, W, H);
      for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(90,60,30,${0.05 + ((k * 31) % 7) * 0.02})`; c.fillRect((k * 97) % W, (k * 53) % H, 3, 3); }
      const note = (x: number, y: number, w: number, h: number, col: string, ang: number, lines: string[], size: number) => {
        c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h);
        c.fillStyle = '#e3483c'; c.beginPath(); c.arc(0, -h / 2 + 12, 7, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#4a3426'; c.textAlign = 'center'; c.font = `900 ${size}px ${FONT}`;
        lines.forEach((l, i) => c.fillText(l, 0, -h / 2 + 46 + i * size * 1.3, w - 20)); c.restore();
      };
      note(200, 150, 300, 200, '#fffaf0', -0.04, ['歡迎來到小雞村！', '登入的朋友', '都有自己的家 🏠'], 30);
      note(470, 140, 220, 170, '#fff3a8', 0.06, ['走到自己家', '門口就能回家'], 28);
      note(330, 330, 330, 130, '#d9f0ff', 0.02, ['好友的家也住在這條路上'], 26);
    });
    mesh(nb, box(1.6, 1.1, 0.08), TIMBER, 0, 1.45, 0);
    mesh(nb, new THREE.PlaneGeometry(1.5, 1.0), new THREE.MeshLambertMaterial({ map: cork }), 0, 1.45, 0.045, false);
    { const r1 = mesh(nb, box(2.0, 0.06, 0.55), toon('#8a5a3a'), 0, 2.18, 0.05); r1.rotation.x = 0.3; }
    this.col.segs.push((() => { nb.updateMatrixWorld(true); const a = nb.localToWorld(V3(-0.85, 0, 0)), b = nb.localToWorld(V3(0.85, 0, 0)); return { ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.15 }; })());
    // trees along the back of the gardens and by the shore, and two by the gate
    const trees: { x: number; z: number; s: number }[] = [];
    for (const p of HOME_PLOTS) trees.push({ x: p.x + (p.i % 4 < 2 ? 2.6 : -2.6), z: p.side * (HOME_SIZE.plotBack + 2.2), s: 0.8 + ((p.i * 7) % 3) * 0.1 });
    trees.push({ x: -137.5, z: 6.2, s: 0.75 }, { x: -137.5, z: -6.2, s: 0.7 }, { x: -186, z: 9, s: 0.8 }, { x: -186, z: -9, s: 0.85 });
    buildTrees(this.scene, trees.filter((t) => Math.hypot(t.x - V.x, t.z - V.z) < V.grass - 2));
    for (const t of trees) this.col.circles.push({ x: t.x, z: t.z, r: 0.5 });
  }

  // ---------------------------------------------------------------- inside: your home
  private buildHome() {
    const g = this.home, W = HOME_ROOM.w, D = HOME_ROOM.d, H = HOME_H, R = HOME_ROOM;
    const wood = new THREE.MeshLambertMaterial({ map: tex('tex-wood', W / 1.6, D / 1.6), color: '#e2bf92' });
    const fl = mesh(g, new THREE.PlaneGeometry(W, D), wood, 0, 0.005, 0, false); fl.rotation.x = -Math.PI / 2;
    mesh(g, box(W + 1, 0.4, D + 1), toon('#9c7a54'), 0, -0.2, 0, false);
    const plaster = new THREE.MeshLambertMaterial({ map: tex('tex-plaster', 3, 1), color: '#fff6e8' });
    const wallM = toon('#f4e8d4');
    const walls = { back: mesh(g, box(W + 1, H, 0.4), wallM, 0, H / 2, -D / 2 - 0.2), front: mesh(g, box(W + 1, H, 0.4), wallM, 0, H / 2, D / 2 + 0.2), left: mesh(g, box(0.4, H, D + 1), wallM, -W / 2 - 0.2, H / 2, 0), right: mesh(g, box(0.4, H, D + 1), wallM, W / 2 + 0.2, H / 2, 0) };
    for (const w of Object.values(walls)) cutaway(w);
    const faces: [THREE.Mesh, number, number, number, number][] = [[walls.back, 0, -D / 2 + 0.01, W, 0], [walls.front, 0, D / 2 - 0.01, W, Math.PI], [walls.left, -W / 2 + 0.01, 0, D, Math.PI / 2], [walls.right, W / 2 - 0.01, 0, D, -Math.PI / 2]];
    for (const [wall, x, z, len, ry] of faces) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H), plaster); p.position.set(x, H / 2, z); p.rotation.y = ry; g.add(p);
      const sk = new THREE.Mesh(box(len, 0.14, 0.03), toon('#8a5f3c')); sk.position.set(x, 0.07, z); sk.rotation.y = ry; sk.translateZ(0.015); g.add(sk);
      // a timber rail at picture height
      const rail = new THREE.Mesh(box(len, 0.05, 0.03), toon('#a87a4c')); rail.position.set(x, 2.1, z); rail.rotation.y = ry; rail.translateZ(0.015); g.add(rail);
      decor(wall, p, sk, rail);
    }
    // the ceiling with its beams, and the light: a pendant lamp in the middle
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#fffaf0')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    // the beams: seen from below only (from the camera up above the room they'd cut across the view)
    for (let k = -2; k <= 2; k++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.18, D), toon('#9c7048')); b.rotation.x = Math.PI / 2; b.position.set(k * 2.2, H - 0.02, 0); g.add(b); }
    // (kept as one piece of its own: it steps out of the way when the camera comes right up to it)
    const pend = new THREE.Group(); g.add(pend); this.pendant = pend;
    rodTo(pend, V3(0, H, 0.2), V3(0, H - 0.75, 0.2), 0.01, IRON);
    mesh(pend, new THREE.CylinderGeometry(0.12, 0.42, 0.32, 20, 1, true), toon('#f2c46b', { side: THREE.DoubleSide }), 0, H - 0.92, 0.2);
    this.homeLamp = new THREE.MeshBasicMaterial({ color: '#fff4cf' });
    mesh(pend, new THREE.SphereGeometry(0.1, 12, 10), this.homeLamp, 0, H - 1.0, 0.2, false);
    markDynamic(pend);
    // windows: the back wall (two) and the left, curtains drawn to each side
    const view = outsideView();
    const day = (x: number, y: number, z: number, ry: number, w: number, h: number, wall: THREE.Mesh, k = 0, n = 1) => {
      // (the view out: the sea and the far island, at night the moon over it; one picture along each wall)
      const pane = mesh(g, viewSlice(new THREE.PlaneGeometry(w, h), k, n), view, x, y, z, false); pane.rotation.y = ry;
      const fr = new THREE.Group(); fr.position.set(x, y, z); fr.rotation.y = ry; g.add(fr);
      for (const [fx, fy, fw, fh] of [[0, h / 2, w + 0.12, 0.07], [0, -h / 2, w + 0.12, 0.07], [-w / 2, 0, 0.07, h], [w / 2, 0, 0.07, h], [0, 0, 0.04, h], [0, 0.05, w, 0.04]] as const) mesh(fr, box(fw, fh, 0.05), TRIM, fx, fy, 0.02, false);
      mesh(fr, box(w + 0.24, 0.05, 0.18), TRIM, 0, -h / 2 - 0.04, 0.08, false);
      // the curtains: pleated cloth hanging from the rail, gathered back by a tie at each side
      const cur = toon('#f7a6a6', { side: THREE.DoubleSide }), tie = toon('#e07a86');
      for (const s of [-1, 1]) {
        const cg = new THREE.PlaneGeometry(0.4, h + 0.42, 14, 6), P = cg.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const px = P.getX(i), py = P.getY(i), pinch = 1 - Math.max(0, 1 - Math.abs(py + h * 0.12) / 0.32) * 0.45; // (narrower where it's tied)
          P.setX(i, px * pinch); P.setZ(i, Math.sin((px / 0.4) * Math.PI * 5) * 0.03 * (0.6 + 0.4 * pinch));
        }
        cg.computeVertexNormals();
        mesh(fr, cg, cur, s * (w / 2 + 0.2), -0.04, 0.11, false);
        const band = mesh(fr, new THREE.TorusGeometry(0.11, 0.018, 6, 14), tie, s * (w / 2 + 0.2), -h * 0.12, 0.11, false); band.scale.set(1, 0.35, 0.8); band.rotation.x = Math.PI / 2;
      }
      mesh(fr, new THREE.CylinderGeometry(0.02, 0.02, w + 1.0, 8).rotateZ(Math.PI / 2), BRASS, 0, h / 2 + 0.2, 0.12, false);
      decor(wall, pane, fr);
    };
    day(-2.6, 1.55, -D / 2 + 0.02, 0, 1.3, 1.1, walls.back, 1, 4); day(2.0, 1.55, -D / 2 + 0.02, 0, 1.3, 1.1, walls.back, 2, 4);
    day(-W / 2 + 0.02, 1.55, -0.6, Math.PI / 2, 1.2, 1.1, walls.left, 0, 4);
    // a little pot of herbs on the back windows' sill
    { const pp = pottedPlant(0.32, '#5c9a4c'); pp.position.set(-2.95, 1.55 - 0.55 + 0.03, -D / 2 + 0.11); g.add(pp); decor(walls.back, pp); }
    // the front door, seen from inside, and a mat; your name on a little framed sign beside it
    const door = mesh(g, box(1.0, 2.05, 0.06), DOORWOOD, 0, 1.025, D / 2 - 0.05); door.castShadow = false;
    mesh(g, box(1.2, 2.18, 0.04), TRIM, 0, 1.09, D / 2 - 0.02, false);
    mesh(g, new THREE.SphereGeometry(0.045, 10, 8), BRASS, -0.38, 1.0, D / 2 - 0.1, false);
    mesh(g, box(1.1, 0.02, 0.6), toon('#8a6a48'), 0, 0.01, D / 2 - 0.55, false);
    this.homeName = new THREE.MeshLambertMaterial({ map: woodSign([{ t: this.homeTitle || '我的家', s: 0.6 }], 1.2, 0.36) });
    mesh(g, box(1.26, 0.42, 0.03), TIMBER, 1.5, 2.25, D / 2 - 0.04, false);
    const nm = mesh(g, new THREE.PlaneGeometry(1.2, 0.36), this.homeName, 1.5, 2.25, D / 2 - 0.06, false); nm.rotation.y = Math.PI;
    decor(walls.front, door, nm);
    this.homeDetails(g, W, D, H, walls);
    this.drawFurniture();
    { const c = clock(); c.position.set(W / 2 - 0.03, 2.4, -0.8); c.rotation.y = -Math.PI / 2; g.add(c); decor(walls.right, c); }
    { const pic = new THREE.Group(); pic.position.set(-0.4, 1.6, -D / 2 + 0.03); g.add(pic);
      mesh(pic, box(0.9, 0.66, 0.04), TIMBER, 0, 0, 0, false);
      const art = canvasTex(360, 260, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fd3f0'); gr.addColorStop(0.62, '#dff1ff'); gr.addColorStop(0.62, '#7fbf62'); gr.addColorStop(1, '#5f9a4a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd447'; c.beginPath(); c.arc(w * 0.78, h * 0.25, 26, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff1d6'; c.fillRect(w * 0.22, h * 0.42, 90, 60); c.fillStyle = '#c8553d'; c.beginPath(); c.moveTo(w * 0.22 - 10, h * 0.42); c.lineTo(w * 0.22 + 45, h * 0.24); c.lineTo(w * 0.22 + 100, h * 0.42); c.fill(); });
      mesh(pic, new THREE.PlaneGeometry(0.8, 0.56), new THREE.MeshLambertMaterial({ map: art }), 0, 0, 0.022, false);
      decor(walls.back, pic); }
    // the room's walls
    const cs = this.col.segs;
    cs.push({ ax: R.x - W / 2, az: R.z - D / 2, bx: R.x + W / 2, bz: R.z - D / 2, r: 0.4 }, { ax: R.x - W / 2, az: R.z + D / 2, bx: R.x + W / 2, bz: R.z + D / 2, r: 0.4 },
      { ax: R.x - W / 2, az: R.z - D / 2, bx: R.x - W / 2, bz: R.z + D / 2, r: 0.4 }, { ax: R.x + W / 2, az: R.z - D / 2, bx: R.x + W / 2, bz: R.z + D / 2, r: 0.4 });
    // and the built-in shoe cabinet by the door
    for (const f of HOME_FIXTURES) this.col.segs.push({ ax: R.x + f.x - f.hw, az: R.z + f.z, bx: R.x + f.x + f.hw, bz: R.z + f.z, r: f.hd + 0.05 });
    void INK;
    // everything here that never moves drawn together: the walls (each with what hangs on it, so they
    // still fade from the camera), the floor, the ceiling; the furniture you move about kept apart
    markDynamic(this.furn);
    g.traverse((o) => { if ((o as THREE.Mesh).material === this.homeLamp) markDynamic(o); });
    mergeRoom(g);
  }
  /** what makes it a home: wainscot and mouldings, the shoe cabinet and slippers by the door, the
   *  air conditioner, switches and sockets, a calendar, a shelf of photos, the ceiling rose */
  private homeDetails(g: THREE.Group, W: number, D: number, H: number, walls: Record<'back' | 'front' | 'left' | 'right', THREE.Mesh>) {
    // ---- wainscot: painted tongue-and-groove boards up to a little over a metre, a rail on top, and
    // a moulding where the walls meet the ceiling
    const WH = 1.05;
    const boards = canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = '#f2ead9'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) { c.fillStyle = 'rgba(120,96,70,0.28)'; c.fillRect(x, 0, 1.6, h); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 1.6, 0, 1, h); }
      for (let k = 0; k < 40; k++) { c.fillStyle = 'rgba(150,120,90,0.07)'; c.fillRect((k * 53) % w, (k * 29) % h, 6, 2); } // (a little wear)
    });
    boards.wrapS = THREE.RepeatWrapping;
    const panelM = new THREE.MeshLambertMaterial({ map: boards }), railM = toon('#e8dcc4');
    const sides: [THREE.Mesh, number, number, number, number][] = [[walls.back, 0, -D / 2 + 0.02, W, 0], [walls.front, 0, D / 2 - 0.02, W, Math.PI], [walls.left, -W / 2 + 0.02, 0, D, Math.PI / 2], [walls.right, W / 2 - 0.02, 0, D, -Math.PI / 2]];
    for (const [wall, x, z, len, ry] of sides) {
      const t = boards.clone(); t.repeat.set(len / 2.4, 1); t.needsUpdate = true;
      const pg = new THREE.PlaneGeometry(len, WH - 0.14); const uv = pg.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 2.4));
      const pan = mesh(g, pg, panelM, x, 0.14 + (WH - 0.14) / 2, z, false); pan.rotation.y = ry; pan.translateZ(0.005);
      const rail = mesh(g, new RoundedBoxGeometry(len, 0.06, 0.05, 1, 0.015), railM, x, WH, z, false); rail.rotation.y = ry; rail.translateZ(0.02);
      const crown = mesh(g, new RoundedBoxGeometry(len, 0.12, 0.08, 1, 0.03), TRIM, x, H - 0.06, z, false); crown.rotation.y = ry; crown.translateZ(0.03);
      decor(wall, pan, rail, crown);
    }
    // ---- by the door: a low shoe cabinet with two doors, a key dish on top, slippers set out in front
    for (const f of HOME_FIXTURES) {
      const cab = new THREE.Group(); cab.position.set(f.x, 0, f.z); g.add(cab);
      const wood = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 1), color: '#c79a6a' });
      mesh(cab, new RoundedBoxGeometry(f.hw * 2, 0.86, f.hd * 2, 2, 0.02), wood, 0, 0.47, 0);
      mesh(cab, box(f.hw * 2 - 0.06, 0.06, f.hd * 2 - 0.04), toon('#7a5a3e'), 0, 0.03, 0); // (its plinth)
      for (const sx of [-1, 1]) {
        const door = mesh(cab, new RoundedBoxGeometry(f.hw - 0.04, 0.7, 0.02, 1, 0.008), toon('#d7ad7c'), sx * (f.hw / 2), 0.47, -f.hd - 0.005); door.castShadow = false;
        for (let k = 0; k < 4; k++) mesh(cab, box(f.hw - 0.14, 0.012, 0.006), toon('#b68757'), sx * (f.hw / 2), 0.25 + k * 0.13, -f.hd - 0.017, false); // (louvres, to air the shoes)
        mesh(cab, new THREE.SphereGeometry(0.022, 8, 6), BRASS, sx * 0.05, 0.62, -f.hd - 0.025, false);
      }
      const dish = mesh(cab, new THREE.CylinderGeometry(0.11, 0.07, 0.04, 16), toon('#e8eef2'), f.hw * 0.4, 0.92, 0); void dish;
      const key = mesh(cab, box(0.07, 0.01, 0.025), toon('#c9a64a'), f.hw * 0.4, 0.945, 0.01, false); key.rotation.y = 0.6;
      // the slippers: a soft sole and a strap over the toes, side by side, toes into the room
      const sole = toon('#9fd3e8'), strap = toon('#ff9db0');
      for (const sx of [-1, 1]) {
        const sl = new THREE.Group(); sl.position.set(f.x + 0.15 + sx * 0.09, 0, f.z - f.hd - 0.42); sl.rotation.y = Math.PI + sx * 0.08; g.add(sl);
        const so = mesh(sl, new RoundedBoxGeometry(0.11, 0.03, 0.26, 2, 0.012), sole, 0, 0.015, 0, false); void so;
        const st = mesh(sl, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12, 1, true, 0, Math.PI), strap, 0, 0.03, 0.06, false); st.rotation.z = Math.PI / 2; st.scale.set(1, 1, 0.9);
      }
    }
    // ---- the air conditioner, high on the right wall: a rounded white unit with its louvre and a
    // little green light, the pipe running along to the outside wall
    { const ac = new THREE.Group(); ac.position.set(W / 2 - 0.02, H - 0.6, 1.4); ac.rotation.y = -Math.PI / 2; g.add(ac);
      mesh(ac, new RoundedBoxGeometry(1.1, 0.34, 0.24, 3, 0.07), toon('#f7f7f4'), 0, 0, 0.12);
      mesh(ac, box(0.96, 0.05, 0.02), toon('#d9dcdf'), 0, -0.1, 0.245, false);
      for (let k = 0; k < 5; k++) mesh(ac, box(0.9, 0.006, 0.02), toon('#c3c7cc'), 0, 0.02 + k * 0.025, 0.242, false);
      mesh(ac, new THREE.CircleGeometry(0.012, 8), new THREE.MeshBasicMaterial({ color: '#58e08a' }), 0.42, -0.04, 0.242, false);
      // the pipes, in a white cover flat on the wall, from the unit's side along to the corner where they
      // go out through the wall
      const run = D / 2 - 1.4 - 0.55 - 0.03;
      mesh(ac, new RoundedBoxGeometry(run, 0.07, 0.06, 1, 0.015), toon('#f2f2ee'), 0.55 + run / 2, 0.08, 0.03, false);
      mesh(ac, new RoundedBoxGeometry(0.1, 0.1, 0.07, 1, 0.02), toon('#e9e9e4'), 0.56, 0.08, 0.035, false); // (where it leaves the unit)
      decor(walls.right, ac);
      // its remote, in a holder below
      const rh = new THREE.Group(); rh.position.set(W / 2 - 0.02, 1.35, 2.3); rh.rotation.y = -Math.PI / 2; g.add(rh);
      mesh(rh, new RoundedBoxGeometry(0.09, 0.16, 0.04, 1, 0.01), toon('#f2f2ee'), 0, 0, 0.02, false);
      mesh(rh, new RoundedBoxGeometry(0.06, 0.15, 0.025, 1, 0.008), toon('#e6e8ea'), 0, 0.05, 0.035, false);
      decor(walls.right, rh); }
    // ---- light switches by the door and sockets low on the walls
    const plateM = toon('#fbfaf6'), rocker = toon('#e9e7e1');
    { const sw = new THREE.Group(); sw.position.set(0.95, 1.25, D / 2 - 0.02); sw.rotation.y = Math.PI; g.add(sw);
      mesh(sw, new RoundedBoxGeometry(0.12, 0.12, 0.015, 1, 0.006), plateM, 0, 0, 0.008, false);
      for (const dx of [-0.025, 0.025]) mesh(sw, box(0.035, 0.07, 0.012), rocker, dx, 0, 0.018, false);
      decor(walls.front, sw); }
    for (const [wall, x, z, ry] of [[walls.back, 3.0, -D / 2 + 0.02, 0], [walls.left, -W / 2 + 0.02, -2.4, Math.PI / 2], [walls.right, W / 2 - 0.02, -1.9, -Math.PI / 2]] as const) {
      const so = new THREE.Group(); so.position.set(x, 0.32, z); so.rotation.y = ry; g.add(so);
      mesh(so, new RoundedBoxGeometry(0.11, 0.11, 0.015, 1, 0.006), plateM, 0, 0, 0.008, false);
      for (const dx of [-0.016, 0.016]) mesh(so, box(0.008, 0.022, 0.004), INK, dx, 0.005, 0.016, false);
      decor(wall, so);
    }
    // ---- a wall calendar on the right wall, this month's page with the days ruled out
    { const now = new Date(), month = now.getMonth() + 1;
      const cal = canvasTex(180, 240, (c, w, h) => {
        c.fillStyle = '#fffdf8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8473f'; c.fillRect(0, 0, w, 50);
        c.fillStyle = '#ffffff'; c.font = `900 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${month} 月`, w / 2, 26);
        c.fillStyle = '#4a3426'; c.font = `700 15px ${FONT}`;
        for (let k = 0; k < 35; k++) { const cx = 16 + (k % 7) * 24.5, cy = 74 + Math.floor(k / 7) * 34; const d = k - 2; if (d >= 1 && d <= 30) { c.fillStyle = k % 7 === 0 ? '#e8473f' : '#4a3426'; c.fillText(String(d), cx, cy); } }
        c.strokeStyle = '#e8473f'; c.lineWidth = 2.5; c.beginPath(); c.arc(16 + 3 * 24.5, 74 + 2 * 34, 12, 0, Math.PI * 2); c.stroke(); // (a day circled)
      });
      const cg = new THREE.Group(); cg.position.set(W / 2 - 0.02, 1.65, 0.3); cg.rotation.y = -Math.PI / 2; g.add(cg);
      mesh(cg, new THREE.PlaneGeometry(0.36, 0.48), new THREE.MeshLambertMaterial({ map: cal }), 0, 0, 0.006, false);
      mesh(cg, new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6), INK, 0, 0.27, 0.008, false); // (the nail it hangs on)
      decor(walls.right, cg); }
    // ---- a little shelf on the front wall with two framed photos and a tiny succulent
    { const sh = new THREE.Group(); sh.position.set(-3.6, 1.7, D / 2 - 0.02); sh.rotation.y = Math.PI; g.add(sh);
      const plank = new THREE.MeshLambertMaterial({ map: tex('tex-wood', 1, 0.3), color: '#b88a5a' });
      mesh(sh, new RoundedBoxGeometry(1.0, 0.04, 0.2, 1, 0.012), plank, 0, 0, 0.1, false);
      for (const sx of [-0.38, 0.38]) mesh(sh, box(0.03, 0.12, 0.14), IRON, sx, -0.07, 0.07, false); // (brackets)
      const photo = (x: number, wd: number, ht: number, sky: string, sun: boolean) => {
        const art = canvasTex(120, 150, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, sky); gr.addColorStop(1, '#fff6e6'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe066'; c.beginPath(); c.arc(w / 2, h * 0.62, w * 0.24, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ff5a4f'; c.beginPath(); c.ellipse(w / 2, h * 0.36, 8, 12, 0, 0, Math.PI * 2); c.fill(); if (sun) { c.fillStyle = '#ffb347'; c.beginPath(); c.arc(w * 0.82, h * 0.15, 10, 0, Math.PI * 2); c.fill(); } });
        const fr = new THREE.Group(); fr.position.set(x, 0.02 + ht / 2, 0.12); fr.rotation.x = -0.12; sh.add(fr);
        mesh(fr, new RoundedBoxGeometry(wd, ht, 0.025, 1, 0.006), TIMBER, 0, 0, 0, false);
        mesh(fr, new THREE.PlaneGeometry(wd - 0.05, ht - 0.05), new THREE.MeshLambertMaterial({ map: art }), 0, 0, 0.014, false);
      };
      photo(-0.25, 0.2, 0.26, '#9fd3f0', true); photo(0.06, 0.24, 0.2, '#ffc9d6', false);
      const pp = pottedPlant(0.2, '#7fb069'); pp.position.set(0.34, 0.02, 0.1); sh.add(pp);
      decor(walls.front, sh); }
    // ---- the ceiling rose round the lamp's cord
    mesh(g, new THREE.CylinderGeometry(0.15, 0.17, 0.035, 20), TRIM, 0, H - 0.02, 0.2, false);
  }
  // ---------------------------------------------------------------- the furniture in the home
  private layout: Placed[] = STARTER_HOME;
  private furn = new THREE.Group();
  private furnCol: { circles: object[]; segs: object[] } = { circles: [], segs: [] };
  private ghostG: THREE.Group | null = null;
  private ghostKey = '';
  /** everything in the home you can sit on, lie on or use, where it is in the world */
  homeUses() {
    const R = HOME_ROOM, out: { id: string; kind: string; x: number; z: number; ry: number; y: number }[] = [];
    this.layout.forEach((p, k) => (HOME_USES[p.t] ?? []).forEach((u, n) => {
      const a = (p.r * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      out.push({ id: u.kind === 'sit' || u.kind === 'sleep' ? homeSeatId(k, n) : `hu:${k}:${u.kind}`, kind: u.kind, x: R.x + p.x + u.x * c + u.z * s, z: R.z + p.z - u.x * s + u.z * c, ry: u.ry + a, y: 'y' in u ? u.y : 0 });
    }));
    return out;
  }
  /** the televisions' screens (to switch on and off) */
  tvScreens() { const out: THREE.Mesh[] = []; this.furn.traverse((o) => { if (o.name === 'tvScreen') out.push(o as THREE.Mesh); }); return out; }
  /** the home being shown: whose name over the door, and its furniture where it stands */
  setHome(f: Placed[], title: string) {
    this.layout = f;
    if (title !== this.homeTitle) {
      this.homeTitle = title;
      if (this.homeName) { this.homeName.map?.dispose(); this.homeName.map = woodSign([{ t: title, s: title.length > 7 ? 0.44 : 0.56 }], 1.2, 0.36); this.homeName.needsUpdate = true; }
    }
    if (this.home.children.length) this.drawFurniture();
  }
  private drawFurniture() {
    // what was there goes, with what you bumped into
    this.home.remove(this.furn);
    this.furn.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    // (taken out of the same lists in place: other parts of the game hold on to them)
    for (const sg of this.furnCol.segs) { const k = this.col.segs.indexOf(sg as never); if (k >= 0) this.col.segs.splice(k, 1); }
    this.furnCol = { circles: [], segs: [] };
    this.furn = new THREE.Group(); this.home.add(this.furn);
    const R = HOME_ROOM;
    for (const p of this.layout) {
      const o = buildFurniture(p.t); o.position.set(p.x, 0, p.z); o.rotation.y = p.r * Math.PI / 2; this.furn.add(o);
      if (isFlat(p.t)) continue;
      const { hw, hd } = footprint(p), c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => ({ x: R.x + p.x + a, z: R.z + p.z + b }));
      for (let k = 0; k < 4; k++) { const sg = { ax: c[k].x, az: c[k].z, bx: c[(k + 1) % 4].x, bz: c[(k + 1) % 4].z, r: 0.12 }; this.col.segs.push(sg); this.furnCol.segs.push(sg); }
    }
  }
  /** while arranging: the piece being placed, see-through, green where it fits and red where it doesn't */
  ghost(p: Placed | null, ok = true) {
    const key = p ? `${p.t}` : '';
    if (key !== this.ghostKey) {
      if (this.ghostG) this.home.remove(this.ghostG);
      this.ghostG = null; this.ghostKey = key;
      if (p) {
        const g = buildFurniture(p.t);
        g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = false; m.material = new THREE.MeshBasicMaterial({ color: '#7be38a', transparent: true, opacity: 0.55, depthWrite: false }); m.renderOrder = 5; });
        this.ghostG = g; this.home.add(g);
      }
    }
    if (!p || !this.ghostG) return;
    this.ghostG.position.set(p.x, 0.01, p.z); this.ghostG.rotation.y = p.r * Math.PI / 2;
    this.ghostG.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m?.color) m.color.set(ok ? '#7be38a' : '#ff6b6b'); });
  }
  /** hide one placed piece (the one being moved), or show them all again */
  hidePiece(i: number | null) { this.furn.children.forEach((c, k) => (c.visible = k !== i)); }

  private solidHome(x: number, z: number, r: number, hx = 0, hz = 0) {
    const R = HOME_ROOM;
    if (!hx) { this.col.circles.push({ x: R.x + x, z: R.z + z, r }); return; }
    const c = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => ({ x: R.x + x + a, z: R.z + z + b }));
    for (let k = 0; k < 4; k++) this.col.segs.push({ ax: c[k].x, az: c[k].z, bx: c[(k + 1) % 4].x, bz: c[(k + 1) % 4].z, r: 0.1 });
  }

  // ---------------------------------------------------------------- who lives where
  /** the houses' owners, plot by plot: yours first (if you're signed in), then those you love */
  setOwners(list: (Owner | null)[], signedIn: boolean) {
    this.wanted = { list, signedIn };
    this.owners = HOME_PLOTS.map((_, i) => list[i] ?? null);
    this.houses.forEach((h, i) => {
      const o = this.owners[i];
      const name = o ? `${o.name}${o.kind === 'me' ? ' 的家' : o.kind === 'spouse' ? ' 💍' : ''}` : i === 0 && !signedIn ? '登入就能入住' : '';
      h.vacant.visible = !o && !(i === 0 && !signedIn);
      if (name !== h.plate.name) {
        h.plate.name = name;
        h.plate.mat.map?.dispose();
        h.plate.mat.map = woodSign([{ t: name || '　', s: name.length > 6 ? 0.42 : 0.56 }], 0.7, 0.26); h.plate.mat.needsUpdate = true;
      }
    });

  }
  /** the house door you're at, if any: whose it is */
  doorAt(x: number, z: number) {
    for (const h of this.houses) if (Math.hypot(h.plot.step.x - x, h.plot.step.z - z) < 1.6) return { plot: h.plot, owner: this.owners[h.plot.i] };
    return null;
  }
  update(night: number, cam: THREE.Vector3, inHome: boolean) {
    const lit = night > 0.35;
    this.lampGlass.color.set(lit ? '#ffe39a' : '#e8e2d2');
    this.lampPool.opacity = lit ? 0.22 * Math.min(1, (night - 0.35) * 3) : 0;
    this.houses.forEach((h, i) => {
      // lights on in the houses someone lives in, after dark; the porch lamps all lit
      const on = lit && !!this.owners[i];
      if (on !== h.lit) { h.lit = on; h.glass.color.set(on ? '#ffe2a0' : '#a9c6d8'); h.glass.emissive.set(on ? '#ffcf73' : '#000000'); }
      h.lampGlass.color.set(lit ? '#ffe39a' : '#d9d2c0');
    });
    // nothing out here to draw from far across the sea... it still shows, but skip it from indoors
    this.root.visible = !inHome && cam.distanceTo(V3(VILLAGE.x, 0, VILLAGE.z)) < 260;
    this.home.visible = inHome;
    for (const m of this.homeWin) m.color.set(night > 0.5 ? '#2a3a6a' : '#cdeeff');
    if (this.homeLamp) this.homeLamp.color.set(night > 0.5 ? '#fff0b8' : '#fff4cf');
  }
}

function rodTo(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); g.add(o); return o;
}
