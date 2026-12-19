import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA_Y } from '../shared/constants';
import { toon } from './chick';
import { softCone } from './soft';

// The view out to sea: far-off islands (palm islets, a volcano, a green mountain, a lighthouse on
// its rock), sailboats and a whale, built in 3D in the island's own style (toon-shaded, soft
// shapes) so they belong to the same world. They sit on the water: beaches and rocks meet the sea
// in a ring of foam, boats ride low and rock, and the whale swims under the surface, showing its
// back and a spout now and then before it dives with a flick of its tail. Too far for the fog,
// they're hazed toward the sky colour by hand and dimmed with the light at night.
// Clouds are still painted cut-outs (FLUX.2 [klein] 4B, Apache-2.0), drifting overhead.

/** where each thing sits: compass angle (degrees), distance, size. Chosen to stay clear of the
 *  rooms built off the island (the gym floors, the halls), which are hidden but still there. */
type Kind = 'palms' | 'volcano' | 'mountain' | 'lighthouse' | 'rock' | 'sailboat' | 'whale';
const HORIZON: { a: number; r: number; size: number; kind: Kind; sail?: number }[] = [
  { a: 64, r: 300, size: 22, kind: 'palms' },
  { a: 74, r: 330, size: 30, kind: 'volcano' }, // behind the water park
  { a: 100, r: 215, size: 6, kind: 'sailboat', sail: 1 }, // (out past 小雞村's islet as they sail round)
  { a: 130, r: 320, size: 16, kind: 'lighthouse' },
  { a: 160, r: 218, size: 16, kind: 'whale' },
  { a: 205, r: 330, size: 28, kind: 'palms' },
  { a: 245, r: 230, size: 6, kind: 'rock' },
  { a: 280, r: 340, size: 30, kind: 'mountain' },
  { a: 300, r: 222, size: 5.5, kind: 'sailboat', sail: -1 },
  { a: 322, r: 310, size: 24, kind: 'palms' },
  { a: 342, r: 350, size: 16, kind: 'lighthouse' },
];

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** colour a geometry's vertices by height: `stops` are [height, colour] from low to high */
function paintByHeight(g: THREE.BufferGeometry, stops: [number, string][], speckle = 0.06, seed = 1) {
  const p = g.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 3), c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0, c0] = stops[k], [y1, c1] = stops[k + 1], t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0 || 1)));
    c.copy(a.set(c0)).lerp(b.set(c1), t).multiplyScalar(1 + (hash(p.getX(i) + seed, y, p.getZ(i)) - 0.5) * speckle * 2);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}
/** push each vertex out or in a little, so a smooth shape reads as natural ground or rock */
function lumpy(g: THREE.BufferGeometry, amount: number, seed: number, keepBelow = -Infinity) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < keepBelow) continue;
    const n = (hash(Math.round(x * 4) / 4 + seed, Math.round(y * 4) / 4, Math.round(z * 4) / 4) - 0.5) * 2 * amount;
    const r = Math.hypot(x, z) || 1; p.setXYZ(i, x + (x / r) * n, y + n * 0.4, z + (z / r) * n);
  }
  g.computeVertexNormals(); return g;
}

export class Scenery {
  readonly group = new THREE.Group();
  /** materials to haze: their colour in clear air */
  private hazed: { m: THREE.MeshToonMaterial | THREE.MeshBasicMaterial; base: THREE.Color; k: number }[] = [];
  private lamps: THREE.MeshBasicMaterial[] = [];
  private boats: { g: THREE.Group; a: number; r: number; sail: number; phase: number }[] = [];
  private whale: { g: THREE.Group; body: THREE.Group; spout: THREE.Mesh[]; a: number; r: number } | null = null;
  private clouds: { s: THREE.Sprite; speed: number }[] = [];
  private loader = new THREE.TextureLoader();
  private tex = new Map<string, { t: THREE.Texture | null; waiting: ((t: THREE.Texture) => void)[] }>();
  private tint = new THREE.Color();
  private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (const h of HORIZON) {
      const a = (h.a * Math.PI) / 180, x = Math.sin(a) * h.r, z = Math.cos(a) * h.r, seed = h.a;
      if (h.kind === 'sailboat') { const g = this.sailboat(h.size, seed); this.group.add(g); this.boats.push({ g, a, r: h.r, sail: h.sail ?? 1, phase: seed }); continue; }
      if (h.kind === 'whale') { this.whale = { ...this.buildWhale(h.size), a, r: h.r }; continue; }
      const g = new THREE.Group(); g.position.set(x, SEA_Y, z); g.rotation.y = hash(seed, 1, 2) * Math.PI * 2; this.group.add(g);
      if (h.kind === 'palms') this.palmIsland(g, h.size, seed);
      else if (h.kind === 'volcano') this.volcano(g, h.size, seed);
      else if (h.kind === 'mountain') this.mountain(g, h.size, seed);
      else if (h.kind === 'lighthouse') this.lighthouseIsland(g, h.size, seed);
      else this.rockWithLight(g, h.size, seed);
    }
    // a sky full of clouds, the same every visit
    let cs = 11;
    const rnd = () => ((cs = (cs * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 7; i++) {
      const s = this.sprite(`cloud-${i % 5}`, 30 + rnd() * 34, 0.5);
      (s.material as THREE.SpriteMaterial).opacity = 0.88;
      const a = (i / 7) * Math.PI * 2 + rnd() * 0.5, r = 130 + rnd() * 130;
      s.position.set(Math.cos(a) * r, 42 + rnd() * 38, Math.sin(a) * r);
      this.clouds.push({ s, speed: 0.5 + rnd() * 0.8 });
    }
  }

  /** a material for something far out: no fog (it's past the fog's end), hazed by hand instead */
  private mat(color: string, vc = false, k = 1) {
    const m = toon(vc ? '#ffffff' : color, { fog: false, vertexColors: vc });
    m.userData.plain = false; // (each is hazed on its own, don't let the baker share it)
    this.hazed.push({ m, base: new THREE.Color(vc ? '#ffffff' : color), k }); return m;
  }
  private add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material) { const o = new THREE.Mesh(geo, m); g.add(o); return o; }

  /** where land meets the sea: a beach shelving into the water and a ring of foam round it */
  private shore(g: THREE.Group, R: number, seed: number, sand = '#f1dcae') {
    const prof = [V(0, 0.9, 0), V(R * 0.9, 0.85, 0), V(R * 1.0, 0.35, 0), V(R * 1.08, -0.6, 0), V(R * 1.12, -2, 0)].map((v) => new THREE.Vector2(v.x, v.y));
    const beach = lumpy(new THREE.LatheGeometry(prof, 40), R * 0.03, seed, -0.5);
    this.add(g, paintByHeight(beach, [[-2, '#c9b285'], [0.1, '#e9d3a2'], [0.9, sand]], 0.05, seed), this.mat('#ffffff', true));
    const foam = new THREE.Mesh(new THREE.RingGeometry(R * 1.02, R * 1.13, 48, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, fog: false, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.y = 0.06; g.add(foam);
    this.hazed.push({ m: foam.material as THREE.MeshBasicMaterial, base: new THREE.Color('#ffffff'), k: 1 });
  }
  /** a palm: a leaning, ringed trunk, a crown of drooping fronds and a cluster of coconuts */
  private palm(g: THREE.Group, x: number, z: number, h: number, seed: number, y = 0.85) {
    const lean = V(hash(seed, 2, 3) - 0.5, 0, hash(seed, 4, 5) - 0.5).normalize().multiplyScalar(h * 0.25);
    const curve = new THREE.QuadraticBezierCurve3(V(x, y, z), V(x + lean.x * 0.3, y + h * 0.55, z + lean.z * 0.3), V(x + lean.x, y + h, z + lean.z));
    const trunk = new THREE.TubeGeometry(curve, 10, h * 0.035, 7);
    const p = trunk.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const ring = Math.floor(i / 8), k = 1 - ring * 0.025; const c = curve.getPoint(ring / 10); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, p.getY(i), c.z + (p.getZ(i) - c.z) * k); }
    trunk.computeVertexNormals();
    this.add(g, trunk, this.mat('#a98559'));
    const top = curve.getPoint(1), fronds: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + seed, L = h * (0.42 + hash(k, seed, 1) * 0.1);
      const f = new THREE.ConeGeometry(h * 0.07, L, 4, 3); f.scale(1, 1, 0.25); f.translate(0, L / 2, 0); // a long flat leaf
      const fp = f.attributes.position as THREE.BufferAttribute; for (let i = 0; i < fp.count; i++) { const t = fp.getY(i) / L; fp.setZ(i, fp.getZ(i) - t * t * L * 0.45); } // drooping toward its tip
      f.rotateX(Math.PI / 2 - 0.25); f.rotateY(a); f.translate(top.x, top.y, top.z); fronds.push(f);
    }
    const fg = mergeGeometries(fronds.map((q) => q.toNonIndexed())); fg.computeVertexNormals();
    this.add(g, fg, this.mat('#4f9a50'));
    for (let k = 0; k < 3; k++) { const n = this.add(g, new THREE.SphereGeometry(h * 0.035, 8, 6), this.mat('#6b4a2a')); n.position.set(top.x + Math.cos(k * 2.1) * h * 0.04, top.y - h * 0.04, top.z + Math.sin(k * 2.1) * h * 0.04); }
  }
  private palmIsland(g: THREE.Group, R: number, seed: number) {
    this.shore(g, R, seed);
    const hill = lumpy(new THREE.SphereGeometry(R * 0.72, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), R * 0.05, seed); hill.scale(1, 0.32, 1); hill.translate(0, 0.7, 0);
    this.add(g, paintByHeight(hill, [[0.7, '#8fbf5a'], [R * 0.2, '#5ea24a']], 0.1, seed), this.mat('#ffffff', true));
    for (let k = 0; k < 6; k++) { const a = hash(k, seed, 7) * Math.PI * 2, d = R * (0.2 + hash(k, seed, 8) * 0.55); const y = 0.7 + R * 0.32 * Math.sqrt(Math.max(0, 1 - (d / (R * 0.72)) ** 2)) - 0.3; this.palm(g, Math.cos(a) * d, Math.sin(a) * d, R * (0.32 + hash(k, seed, 9) * 0.12), seed + k, y); }
    for (let k = 0; k < 4; k++) { const a = hash(k, seed, 11) * Math.PI * 2, rock = this.add(g, lumpy(mergeVertices((() => { const q = new THREE.IcosahedronGeometry(R * 0.08, 2); q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; })()), R * 0.015, k), this.mat('#9a948a')); rock.position.set(Math.cos(a) * R * 0.95, 0.3, Math.sin(a) * R * 0.95); rock.scale.y = 0.6; }
  }
  private volcano(g: THREE.Group, R: number, seed: number) {
    this.shore(g, R, seed, '#dcc69a');
    const H = R * 1.15, prof = [V(0.01, H * 0.82, 0), V(R * 0.2, H * 0.94, 0), V(R * 0.26, H, 0), V(R * 0.42, H * 0.7, 0), V(R * 0.7, H * 0.25, 0), V(R * 0.95, 0.6, 0)].map((v) => new THREE.Vector2(v.x, v.y)); // from the crater out and down, so the faces look outward
    const cone = lumpy(new THREE.LatheGeometry(prof, 48, 0, Math.PI * 2), R * 0.05, seed, 0.8);
    this.add(g, paintByHeight(cone, [[0.6, '#6aa84f'], [H * 0.35, '#4f8f45'], [H * 0.55, '#8a7a6a'], [H, '#6b5f58']], 0.12, seed), this.mat('#ffffff', true));
    const smoke = new THREE.MeshBasicMaterial({ color: '#f4f1ec', transparent: true, opacity: 0.55, fog: false, depthWrite: false });
    this.hazed.push({ m: smoke, base: new THREE.Color('#f4f1ec'), k: 1 });
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(R * (0.12 + k * 0.04), 12, 8), smoke); s.position.set(k * R * 0.08, H + R * (0.1 + k * 0.17), k * R * 0.03); g.add(s); } // a lazy wisp from the crater
    for (let k = 0; k < 3; k++) { const a = 1 + k * 2, d = R * 0.82; this.palm(g, Math.cos(a) * d, Math.sin(a) * d, R * 0.28, seed + k, 0.8); }
  }
  private mountain(g: THREE.Group, R: number, seed: number) {
    this.shore(g, R, seed);
    for (const [ox, oz, h, r] of [[-R * 0.25, 0, R * 1.0, R * 0.62], [R * 0.3, R * 0.15, R * 0.72, R * 0.5]]) {
      const peak = lumpy(new THREE.ConeGeometry(r, h, 40, 8), r * 0.07, seed + ox); peak.translate(ox, h / 2 + 0.5, oz);
      this.add(g, paintByHeight(peak, [[0.5, '#6fb05a'], [h * 0.45, '#4e8f48'], [h * 0.75, '#8b8f86'], [h + 0.5, '#f4f6f7']], 0.1, seed), this.mat('#ffffff', true)); // snow-capped
    }
    for (let k = 0; k < 4; k++) { const a = 2.5 + k * 0.5, d = R * 0.85; this.palm(g, Math.cos(a) * d, Math.sin(a) * d, R * 0.22, seed + k, 0.8); }
  }
  /** a lighthouse: a tapering tower in red and white bands, a gallery with a railing, a glazed
   *  lantern room that lights up at night, a red cap and a keeper's cottage at its foot */
  private lighthouse(g: THREE.Group, H: number, x: number, y: number, z: number) {
    const lh = new THREE.Group(); lh.position.set(x, y, z); g.add(lh);
    const bands = 5, r0 = H * 0.13, r1 = H * 0.095;
    for (let k = 0; k < bands; k++) { const ya = (k / bands) * H * 0.78, yb = ((k + 1) / bands) * H * 0.78, ra = r0 + (r1 - r0) * (k / bands), rb = r0 + (r1 - r0) * ((k + 1) / bands); this.add(lh, new THREE.CylinderGeometry(rb, ra, yb - ya, 20).translate(0, (ya + yb) / 2, 0), this.mat(k % 2 ? '#d8362e' : '#fbfaf6')); }
    const gy = H * 0.78;
    this.add(lh, new THREE.CylinderGeometry(r1 * 1.45, r1 * 1.3, H * 0.03, 20).translate(0, gy + H * 0.015, 0), this.mat('#3a3d44'));
    this.add(lh, new THREE.TorusGeometry(r1 * 1.4, H * 0.006, 6, 24).rotateX(Math.PI / 2).translate(0, gy + H * 0.07, 0), this.mat('#3a3d44'));
    const glow = new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }); this.lamps.push(glow);
    this.add(lh, new THREE.CylinderGeometry(r1 * 0.8, r1 * 0.8, H * 0.1, 16).translate(0, gy + H * 0.08, 0), glow);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; this.add(lh, new THREE.BoxGeometry(H * 0.008, H * 0.1, H * 0.008).translate(Math.cos(a) * r1 * 0.82, gy + H * 0.08, Math.sin(a) * r1 * 0.82), this.mat('#3a3d44')); }
    this.add(lh, softCone(r1 * 1.05, H * 0.1, 20).translate(0, gy + H * 0.18, 0), this.mat('#d8362e'));
    const cot = new THREE.Group(); cot.position.set(r0 * 2.2, 0, 0); lh.add(cot);
    this.add(cot, new THREE.BoxGeometry(H * 0.2, H * 0.12, H * 0.16).translate(0, H * 0.06, 0), this.mat('#fbfaf6'));
    this.add(cot, softCone(H * 0.15, H * 0.08, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(0, H * 0.16, 0), this.mat('#d8362e'));
  }
  private lighthouseIsland(g: THREE.Group, R: number, seed: number) {
    // a rocky islet: a heap of boulders with grass on top
    const rocks: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, d = R * (k ? 0.45 : 0), r = R * (k ? 0.32 : 0.55); const b = new THREE.IcosahedronGeometry(r, 3); b.deleteAttribute('uv'); b.deleteAttribute('normal'); b.scale(1, 0.6, 1); b.translate(Math.cos(a) * d, r * 0.2 - (k ? 0.3 : 0), Math.sin(a) * d); rocks.push(b); }
    const rk = lumpy(mergeVertices(mergeGeometries(rocks)), R * 0.03, seed); // (joined at the corners, so it shades round, not in facets)
    this.add(g, paintByHeight(rk, [[-1, '#6f6a62'], [R * 0.2, '#958e83'], [R * 0.4, '#7fae5a']], 0.12, seed), this.mat('#ffffff', true));
    const foam = new THREE.Mesh(new THREE.RingGeometry(R * 0.7, R * 0.95, 40, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, fog: false, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.y = 0.06; g.add(foam); this.hazed.push({ m: foam.material as THREE.MeshBasicMaterial, base: new THREE.Color('#ffffff'), k: 1 });
    this.lighthouse(g, R * 1.1, 0, R * 0.38, 0);
  }
  /** a single rock off the coast with a little lighthouse on it */
  private rockWithLight(g: THREE.Group, R: number, seed: number) { this.lighthouseIsland(g, R, seed); }

  /** a sailboat: a rounded white hull with a stripe, a deck and cabin, a mast and boom, striped
   *  main sail and jib; it heels and rocks on the swell */
  private sailboat(L: number, seed: number) {
    const g = new THREE.Group(), boat = new THREE.Group(); g.add(boat); g.userData.boat = boat;
    const hull = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(L * 0.5, L * 0.16, L * 0.17);
    const hp = hull.attributes.position as THREE.BufferAttribute; for (let i = 0; i < hp.count; i++) { const x = hp.getX(i); if (x > 0) hp.setZ(i, hp.getZ(i) * (1 - (x / (L * 0.5)) ** 2 * 0.7)); } // a pointed bow
    hull.computeVertexNormals();
    this.add(boat, hull, this.mat('#fbfaf6'));
    const stripe = new THREE.TorusGeometry(1, 0.035, 4, 32); stripe.rotateX(Math.PI / 2); stripe.scale(L * 0.5, 1, L * 0.17); stripe.translate(0, -L * 0.01, 0); this.add(boat, stripe, this.mat('#3b6fd8'));
    const deck = new THREE.CircleGeometry(1, 24); deck.rotateX(-Math.PI / 2); deck.scale(L * 0.49, 1, L * 0.16); deck.translate(0, 0.01, 0); this.add(boat, deck, this.mat('#c99a6b'));
    this.add(boat, new THREE.BoxGeometry(L * 0.22, L * 0.08, L * 0.16).translate(-L * 0.12, L * 0.04, 0), this.mat('#fbfaf6'));
    this.add(boat, new THREE.CylinderGeometry(L * 0.012, L * 0.015, L * 0.95, 8).translate(L * 0.05, L * 0.475, 0), this.mat('#c9a46a'));
    this.add(boat, new THREE.CylinderGeometry(L * 0.01, L * 0.01, L * 0.42, 6).rotateZ(Math.PI / 2).translate(-L * 0.16, L * 0.14, 0), this.mat('#c9a46a'));
    const stripes = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!; const cols = ['#ffffff', '#ffb3c7', '#ffffff', '#9fd8ff']; for (let k = 0; k < 8; k++) { x.fillStyle = cols[k % 4]; x.fillRect(0, k * 8, 64, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const sailM = new THREE.MeshBasicMaterial({ map: stripes, side: THREE.DoubleSide, fog: false }); this.hazed.push({ m: sailM, base: new THREE.Color('#ffffff'), k: 0.8 });
    const main = new THREE.Shape(); main.moveTo(0, 0); main.lineTo(-L * 0.4, 0); main.quadraticCurveTo(-L * 0.2, L * 0.4, 0, L * 0.88); main.closePath();
    const mg = new THREE.ShapeGeometry(main, 6); mg.translate(L * 0.04, L * 0.15, 0); this.add(boat, mg, sailM);
    const jib = new THREE.Shape(); jib.moveTo(0, 0); jib.lineTo(L * 0.4, 0); jib.lineTo(0, L * 0.7); jib.closePath();
    const jg = new THREE.ShapeGeometry(jib); jg.translate(L * 0.06, L * 0.1, 0.02); this.add(boat, jg, sailM);
    const uv = (geo: THREE.BufferGeometry) => { const p = geo.attributes.position as THREE.BufferAttribute, u = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) u.setXY(i, 0.5, p.getY(i) / L); };
    uv(mg); uv(jg);
    void seed;
    return g;
  }

  /** a whale, mostly under water: a long body that's dark above and pale beneath, a ridged back
   *  with a small fin, flippers, broad tail flukes, and a spray from its blowhole */
  private buildWhale(L: number) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); this.group.add(g);
    const geo = new THREE.SphereGeometry(1, 32, 16); const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i); // x: -1 tail .. +1 head
      const taper = x < 0 ? 1 - Math.pow(-x, 1.6) * 0.82 : 1 - Math.pow(x, 3) * 0.25;
      p.setXYZ(i, x * L * 0.5, (y * 0.18 * L) * taper * (y < 0 ? 1.1 : 1), z * 0.2 * L * taper);
    }
    geo.computeVertexNormals();
    paintByHeight(geo, [[-L * 0.2, '#e6ecf2'], [-L * 0.03, '#cfd8e2'], [L * 0.02, '#47607e'], [L * 0.2, '#3a5170']], 0.04, 3);
    this.add(body, geo, this.mat('#ffffff', true));
    const dark = this.mat('#3a5170');
    const fin = new THREE.ConeGeometry(L * 0.03, L * 0.07, 8); fin.rotateZ(0.6); fin.translate(-L * 0.18, L * 0.13, 0); this.add(body, fin, dark);
    for (const s of [-1, 1]) { const fl = new THREE.SphereGeometry(1, 12, 6); fl.scale(L * 0.12, L * 0.015, L * 0.05); fl.rotateY(s * 0.5); fl.rotateX(s * 0.4); fl.translate(L * 0.18, -L * 0.07, s * L * 0.16); this.add(body, fl, dark); }
    const fluke = new THREE.Shape(); fluke.moveTo(0, 0); fluke.quadraticCurveTo(-L * 0.08, L * 0.12, -L * 0.04, L * 0.22); fluke.quadraticCurveTo(-L * 0.12, L * 0.1, -L * 0.14, L * 0.02); fluke.quadraticCurveTo(-L * 0.1, 0, -L * 0.14, -L * 0.02); fluke.quadraticCurveTo(-L * 0.12, -L * 0.1, -L * 0.04, -L * 0.22); fluke.quadraticCurveTo(-L * 0.08, -L * 0.12, 0, 0);
    const fg = new THREE.ExtrudeGeometry(fluke, { depth: L * 0.012, bevelEnabled: true, bevelSize: L * 0.006, bevelThickness: L * 0.006, bevelSegments: 2 });
    fg.rotateX(Math.PI / 2); fg.translate(-L * 0.47, 0, 0); this.add(body, fg, dark); // the flukes lie flat, at the end of the tail stock
    const spray = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, fog: false, depthWrite: false }); this.hazed.push({ m: spray, base: new THREE.Color('#ffffff'), k: 1 });
    const spout: THREE.Mesh[] = [];
    for (let k = 0; k < 7; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(L * (0.025 + k * 0.006), 10, 8), spray); s.position.set(L * 0.3 + (k % 2 ? 0.1 : -0.1), L * 0.18 + k * L * 0.05, (k % 3 - 1) * L * 0.02); body.add(s); spout.push(s); }
    return { g, body, spout };
  }

  private sprite(pic: string, width: number, anchorY: number) {
    const m = new THREE.SpriteMaterial({ transparent: true, fog: false, depthWrite: false, visible: false });
    const s = new THREE.Sprite(m);
    s.center.set(0.5, anchorY);
    this.group.add(s);
    // once the picture arrives, show it at its own shape
    const show = (t: THREE.Texture) => {
      const img = t.image as { width: number; height: number };
      s.scale.set(width, (width * img.height) / img.width, 1);
      m.map = t; m.visible = true; m.needsUpdate = true;
    };
    let entry = this.tex.get(pic);
    if (!entry) {
      entry = { t: null, waiting: [] };
      this.tex.set(pic, entry);
      const e = entry;
      this.loader.load(`/scenery/${pic}.webp`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        e.t = t; for (const f of e.waiting) f(t); e.waiting = [];
      });
    }
    if (entry.t) show(entry.t); else entry.waiting.push(show);
    return s;
  }

  /** `horizon` is the sky's colour at the horizon right now; `night` 0..1 */
  update(t: number, horizon: THREE.Color, night: number, indoors: boolean) {
    this.group.visible = !indoors;
    if (indoors) return;
    // far things take on the haze of the sky behind them (the scene's lights already dim them at night)
    const haze = 0.3 + night * 0.15;
    for (const h of this.hazed) h.m.color.copy(h.base).lerp(horizon, haze * h.k);
    for (const l of this.lamps) l.color.set('#8a8270').lerp(this.c.set('#fff1b0'), Math.min(1, night * 1.4)); // the lighthouse's lamp, lit after dusk
    for (const b of this.boats) {
      const a = b.a + Math.sin(t * 0.01) * 0.06 * b.sail + t * 0.002 * b.sail;
      b.g.position.set(Math.sin(a) * b.r, SEA_Y - 0.05, Math.cos(a) * b.r);
      b.g.rotation.y = a + (b.sail > 0 ? Math.PI : 0); // sailing round the island
      const boat = b.g.userData.boat as THREE.Group;
      boat.rotation.x = Math.sin(t * 0.9 + b.phase) * 0.04 + 0.06 * b.sail; boat.rotation.z = Math.sin(t * 0.7 + b.phase) * 0.03; boat.position.y = Math.sin(t * 1.1 + b.phase) * 0.08;
    }
    if (this.whale) {
      // a 40 s cycle: under water, then the back rolls up with a blow, then it dives tail-up
      const w = this.whale, P = 40, u = t % P, L = HORIZON.find((q) => q.kind === 'whale')!.size;
      const a = w.a + Math.sin(t * 0.004) * 0.05, dir = a + Math.PI / 2;
      w.g.position.set(Math.sin(a) * w.r, SEA_Y, Math.cos(a) * w.r); w.g.rotation.y = dir;
      let depth = L * 0.6, pitch = 0, show = false, blow = 0;
      if (u > 22 && u < 31) { const k = (u - 22) / 9; show = true; depth = L * 0.18 - Math.sin(k * Math.PI) * L * 0.04; pitch = (k - 0.5) * 0.12; blow = u > 23.5 && u < 26 ? Math.sin(((u - 23.5) / 2.5) * Math.PI) : 0; } // the back shows, a blow
      else if (u >= 31 && u < 37) { const k = (u - 31) / 6; show = true; depth = L * 0.2 + k * L * 0.35; pitch = -0.25 - k * 1.1; } // rolls forward and down, the tail lifting clear
      w.g.visible = show;
      w.body.position.set(0, -depth, 0); w.body.rotation.z = pitch;
      w.spout.forEach((s, k) => { s.visible = blow > 0.05 && k / w.spout.length < blow; s.scale.setScalar(0.6 + blow * 0.6); });
    }
    const cloudTint = this.tint.set('#ffffff').lerp(horizon, 0.42 + night * 0.3).multiplyScalar(1 - night * 0.62).lerp(this.c.set('#ffffff'), 0.5).lerp(this.c.set('#8a90c8'), night * 0.6);
    for (const c of this.clouds) {
      c.s.position.x += c.speed * 0.02;
      if (c.s.position.x > 260) c.s.position.x = -260;
      (c.s.material as THREE.SpriteMaterial).color.copy(cloudTint);
    }
  }
}
