import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, toon } from './chick';
import { FONT } from './fx';
import { mergeGroup } from './bake';
import { lazyRoom } from './lazy';
import { buildTrees } from './trees';
import type { Colliders } from './world';
import { CIRCUIT, RACE, RACE_CARS, RACE_STOP, SEA_Y, TRACK, trackAt } from '../shared/constants';

// 小雞賽車場: a circuit on its own island far out to sea. A loop of asphalt with red-and-white kerbs
// on the bends, a start gantry with its five lights, a grandstand along the straight, tyre walls on
// the outside of the hairpins, floodlight towers, and a row of garages where the four cars wait
// for whoever wants to race. The shuttle brings you from the stop by the carousel.

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o;
}
const texBase = new Map<string, THREE.Texture>();
function tex(file: string, rx: number, ry = rx) {
  let b = texBase.get(file);
  if (!b) { b = new THREE.TextureLoader().load(`/scenery/${file}.webp`); b.colorSpace = THREE.SRGBColorSpace; texBase.set(file, b); }
  const t = b.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
}
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** circuit coordinates to the world */
const W = (lx: number, lz: number) => ({ x: CIRCUIT.x + lx, z: CIRCUIT.z + lz });

// ---------------------------------------------------------------- the cars
const TYRE = toon('#26262b'), RIM = new THREE.MeshPhongMaterial({ color: '#d7dde6', shininess: 90 }), DARK = toon('#2b2d33');
const LAMP = new THREE.MeshBasicMaterial({ color: '#fffbe8' }), TAIL = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
const GLASS = new THREE.MeshLambertMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.35, depthWrite: false });
let numberSheet: THREE.MeshLambertMaterial | null = null;
/** the race numbers, every car's on one sheet */
function numberDisc(i: number) {
  if (!numberSheet) {
    const t = canvasTex(512, 128, (c) => {
      RACE_CARS.forEach((car, k) => {
        const ox = k * 128; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ox + 64, 64, 60, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#2b2d33'; c.lineWidth = 6; c.stroke();
        c.fillStyle = '#2b2d33'; c.font = `900 70px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(car.no), ox + 64, 68);
      });
    });
    numberSheet = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.5 });
  }
  const geo = new THREE.PlaneGeometry(0.62, 0.62), uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 4);
  return new THREE.Mesh(geo, numberSheet);
}
/** an open two-seater roadster at a chick's scale: forward is +z. The body is a rounded side profile
 *  pushed out to the car's width, the cockpit open for the driver, a wheel at each corner. */
export function carModel(id: string) {
  const def = RACE_CARS.find((c) => c.id === id) ?? RACE_CARS[0], k = RACE_CARS.indexOf(def);
  const g = new THREE.Group(), body = toon(def.body), trim = toon(def.trim);
  const L = 4.6, Wd = 2.3;
  // the side profile (z along, y up), from the nose round to the tail
  const prof = new THREE.Shape();
  prof.moveTo(2.3, 0.32); prof.quadraticCurveTo(2.42, 0.5, 2.25, 0.66); prof.lineTo(1.0, 0.86); prof.lineTo(0.7, 0.9);
  prof.lineTo(0.7, 0.98); prof.lineTo(-0.95, 0.98); prof.lineTo(-1.05, 0.95); prof.quadraticCurveTo(-2.25, 0.98, -2.35, 0.75);
  prof.lineTo(-2.3, 0.32); prof.lineTo(2.3, 0.32);
  const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: Wd - 0.3, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 3, curveSegments: 10 });
  bodyGeo.translate(0, 0, -(Wd - 0.3) / 2); bodyGeo.rotateY(Math.PI / 2); // (profile along +z, width along x)
  const shell = mesh(g, bodyGeo, body, 0, 0, 0); void shell;
  // the cockpit tub, dark inside, the seat back and a steering wheel
  mesh(g, new RoundedBoxGeometry(1.7, 0.5, 1.55, 2, 0.1), DARK, 0, 0.82, -0.12);
  mesh(g, new RoundedBoxGeometry(1.5, 0.7, 0.18, 2, 0.06), toon('#3a3d44'), 0, 1.15, -0.85);
  const wheel = mesh(g, new THREE.TorusGeometry(0.22, 0.035, 8, 20), DARK, 0, 1.2, 0.45); wheel.rotation.x = -0.9;
  mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), DARK, 0, 1.02, 0.6).rotation.x = -0.9;
  // a racing stripe over the bonnet and the tail, the race number on the bonnet and both doors
  mesh(g, box(0.36, 0.02, 1.5), trim, 0, 0.885, 1.55).rotation.x = 0.16;
  mesh(g, box(0.36, 0.02, 1.2), trim, 0, 0.995, -1.6);
  { const n = numberDisc(k); n.rotation.x = -Math.PI / 2 + 0.16; n.position.set(0, 0.9, 1.25); g.add(n); }
  for (const s of [-1, 1]) { const n = numberDisc(k); n.rotation.y = s * Math.PI / 2; n.position.set(s * (Wd / 2 + 0.005), 0.64, -0.1); n.scale.setScalar(0.8); g.add(n); }
  // the windscreen in its frame, side mirrors
  const ws = mesh(g, new THREE.PlaneGeometry(1.6, 0.42), GLASS, 0, 1.12, 0.72, false); ws.rotation.x = -0.5;
  mesh(g, box(1.64, 0.04, 0.04), DARK, 0, 1.31, 0.62).rotation.x = -0.5;
  for (const s of [-1, 1]) { mesh(g, box(0.04, 0.42, 0.04), DARK, s * 0.81, 1.12, 0.72).rotation.x = -0.5; const m = mesh(g, new RoundedBoxGeometry(0.22, 0.14, 0.08, 2, 0.03), body, s * 1.22, 1.0, 0.55); m.rotation.y = s * 0.3; mesh(g, box(0.05, 0.03, 0.2), DARK, s * 1.1, 0.97, 0.55); }
  // lights, the grille, the rear wing on its struts, twin exhausts
  for (const s of [-1, 1]) {
    const hl = mesh(g, new THREE.SphereGeometry(0.17, 14, 10), LAMP, s * 0.72, 0.6, 2.32, false); hl.scale.set(1.2, 0.7, 0.5);
    const tl = mesh(g, box(0.42, 0.13, 0.05), TAIL, s * 0.7, 0.72, -2.42, false); void tl;
    mesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.2, 12).rotateX(Math.PI / 2), RIM, s * 0.35, 0.4, -2.38);
  }
  mesh(g, new RoundedBoxGeometry(1.1, 0.16, 0.06, 2, 0.03), DARK, 0, 0.46, 2.36);
  for (const s of [-0.5, 0.5]) mesh(g, box(0.06, 0.32, 0.12), DARK, s, 1.12, -2.05);
  mesh(g, new RoundedBoxGeometry(2.0, 0.06, 0.42, 2, 0.02), trim, 0, 1.3, -2.08);
  for (const s of [-1, 1]) mesh(g, box(0.04, 0.2, 0.5), trim, s * 0.99, 1.26, -2.08);
  // the wheels: fat tyres, five-spoke rims, brake discs behind them
  const wheelGeo = mergeGeometries([new THREE.CylinderGeometry(0.42, 0.42, 0.34, 22).rotateZ(Math.PI / 2)].map((q) => q.toNonIndexed()));
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const wg = new THREE.Group(); wg.position.set(sx * 1.02, 0.42, sz * 1.42); g.add(wg); wg.userData.wheel = true;
    mesh(wg, wheelGeo, TYRE, 0, 0, 0);
    mesh(wg, new THREE.CylinderGeometry(0.27, 0.27, 0.36, 18).rotateZ(Math.PI / 2), RIM, 0, 0, 0);
    for (let q = 0; q < 5; q++) { const sp = mesh(wg, box(0.04, 0.46, 0.06), toon('#9aa3ad'), sx * 0.19, 0, 0); sp.rotation.x = (q / 5) * Math.PI * 2; }
    mesh(wg, new THREE.CylinderGeometry(0.07, 0.07, 0.38, 10).rotateZ(Math.PI / 2), DARK, 0, 0, 0);
  }
  g.userData.car = def.id;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  void L; void INK;
  return g;
}

// ---------------------------------------------------------------- the AI drivers
/** how fast a car can take each part of the track: slower where it bends tighter */
const SPEED = (() => {
  const n = TRACK.pts.length, v = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const a = TRACK.pts[(k - 6 + n) % n], b = TRACK.pts[(k + 6) % n], d = Math.acos(Math.max(-1, Math.min(1, a.tx * b.tx + a.tz * b.tz)));
    const curv = d / (12 * (TRACK.L / n)); v[k] = Math.min(31, Math.sqrt(15 / Math.max(curv, 1e-4)));
  }
  // smooth it so they brake before a bend and speed up after it
  for (let pass = 0; pass < 3; pass++) for (let k = 0; k < n; k++) v[k] = Math.min(v[k], v[(k + 1) % n] + 2.2, v[(k + 2) % n] + 4);
  // and the time to reach each point round one lap at that pace
  const T = new Float32Array(n + 1); for (let k = 0; k < n; k++) T[k + 1] = T[k] + (TRACK.L / n) / v[k];
  return { v, T, lap: T[n] };
})();
export const AI_NAMES = ['狐狸車手', '企鵝車手', '貓熊車手', '兔兔車手'];
/** where an AI car is, t seconds after the start: its distance round (from the line) and pace */
export function aiAt(slot: number, t: number) {
  const pace = 0.88 + ((slot * 37) % 9) / 100, startS = -10 - Math.floor(slot / 2) * 9;
  if (t <= 0) return { d: startS, v: 0, done: false };
  // away from the grid smoothly (it loses ~2 s getting up to speed), then lapping at its own pace
  const eff = (t - 2 * (1 - Math.exp(-t / 2))) * pace;
  const laps = Math.floor(eff / SPEED.lap), rem = eff - laps * SPEED.lap;
  let lo = 0, hi = TRACK.pts.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (SPEED.T[m] <= rem) lo = m; else hi = m; }
  const f = (rem - SPEED.T[lo]) / ((SPEED.T[lo + 1] - SPEED.T[lo]) || 1), X = laps * TRACK.L + (lo + f) * (TRACK.L / TRACK.pts.length);
  // done when it has crossed the line once to start and then raced every lap
  return { d: startS + X, v: SPEED.v[lo] * pace * (1 - Math.exp(-t / 2)), done: X >= -startS + RACE.laps * TRACK.L };
}
/** how long (s) an AI takes over the whole race */
export function aiFinish(slot: number) { let a = 0, b = 600; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (aiAt(slot, m).done) b = m; else a = m; } return b; }

// ---------------------------------------------------------------- the venue
export class Circuit {
  readonly root = new THREE.Group();
  private built = false;
  private lights: THREE.MeshBasicMaterial[] = [];
  private garages: { id: string; x: number; z: number }[] = [];
  /** the shuttle stop at the circuit (world) */
  readonly stop = W(-84, 56);

  constructor(private scene: THREE.Scene, private col: Colliders) {
    scene.add(this.root); this.root.visible = false;
    lazyRoom({ id: 'circuit', x: CIRCUIT.x, z: CIRCUIT.z, w: CIRCUIT.w, d: CIRCUIT.d }, () => this.build());
    this.shuttleStop(scene, RACE_STOP.x, RACE_STOP.z, 0.6, '往 小雞賽車場');
  }

  /** a bus-stop shelter for the shuttle: a roof on posts, a bench, a timetable, the name on top */
  private shuttleStop(parent: THREE.Object3D, x: number, z: number, ry: number, to: string) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    const post = toon('#9aa3ad'), roof = toon('#3b6fd8');
    for (const sx of [-1.4, 1.4]) mesh(g, box(0.1, 2.5, 0.1), post, sx, 1.25, -0.5);
    mesh(g, box(3.2, 0.12, 1.5), roof, 0, 2.55, 0); mesh(g, box(3.2, 0.06, 1.5), toon('#2f5bb8'), 0, 2.47, 0);
    mesh(g, box(2.9, 1.7, 0.05), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.3, depthWrite: false }), 0, 1.5, -0.55, false);
    mesh(g, box(2.2, 0.06, 0.4), toon('#c79a68'), 0, 0.48, -0.32); for (const sx of [-0.9, 0.9]) mesh(g, box(0.06, 0.45, 0.35), post, sx, 0.24, -0.32);
    const sign = canvasTex(384, 120, (c, Wc, Hc) => { c.fillStyle = '#3b6fd8'; c.fillRect(0, 0, Wc, Hc); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${Hc * 0.36}px ${FONT}`; c.fillText('🏎️ 接駁車', Wc / 2, Hc * 0.34); c.font = `900 ${Hc * 0.26}px ${FONT}`; c.fillText(to, Wc / 2, Hc * 0.74); });
    mesh(g, new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshLambertMaterial({ map: sign }), 0, 2.95, 0.02, false);
    mesh(g, box(1.64, 0.54, 0.04), DARK, 0, 2.95, -0.01);
    mesh(g, box(0.06, 0.4, 0.06), post, 0, 2.7, 0);
    const tt = canvasTex(192, 240, (c, Wc, Hc) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, Wc, Hc); c.fillStyle = '#3b6fd8'; c.fillRect(0, 0, Wc, 50); c.fillStyle = '#ffffff'; c.font = `900 22px ${FONT}`; c.textAlign = 'center'; c.fillText('時刻表', Wc / 2, 34); c.fillStyle = '#2b2d33'; c.font = `700 17px ${FONT}`; ['隨到隨開', '約 1 分鐘一班', '賽車場 ↔ 遊樂園'].forEach((l, k) => c.fillText(l, Wc / 2, 85 + k * 42)); });
    mesh(g, new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshLambertMaterial({ map: tt }), 1.2, 1.45, -0.47, false);
    g.updateMatrixWorld(true);
    for (const sx of [-1.4, 1.4]) { const p = g.localToWorld(V3(sx, 0, -0.5)); this.col.circles.push({ x: p.x, z: p.z, r: 0.15 }); }
  }

  /** the stop at the circuit, the cars' garages: for the game to know what you're next to */
  garageAt(x: number, z: number) { for (const gr of this.garages) if (Math.hypot(gr.x - x, gr.z - z) < 2.6) return gr.id; return null; }

  private build() {
    if (this.built) return; this.built = true;
    const g = this.root, C = CIRCUIT;
    g.position.set(C.x, 0, C.z);
    // ---- the sea round the island, and the island: grass in a rounded rectangle, sand round it
    const rr = (w: number, d: number, r: number) => { const s = new THREE.Shape(), x0 = -w / 2, z0 = -d / 2; s.moveTo(x0 + r, z0); s.lineTo(x0 + w - r, z0); s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r); s.lineTo(x0 + w, z0 + d - r); s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d); s.lineTo(x0 + r, z0 + d); s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r); s.lineTo(x0, z0 + r); s.quadraticCurveTo(x0, z0, x0 + r, z0); return s; };
    const sea = mesh(g, new THREE.PlaneGeometry(900, 700, 1, 1), new THREE.MeshLambertMaterial({ color: '#3aa3d6' }), 0, SEA_Y, 0, false); sea.rotation.x = -Math.PI / 2;
    const shallow = mesh(g, new THREE.ShapeGeometry(rr(C.w + 40, C.d + 40, 60), 24), new THREE.MeshLambertMaterial({ color: '#6fcbe8' }), 0, SEA_Y + 0.02, 0, false); shallow.rotation.x = -Math.PI / 2;
    const sand = mesh(g, new THREE.ShapeGeometry(rr(C.w + 10, C.d + 10, 48), 24), new THREE.MeshLambertMaterial({ map: tex('ground-sand', 30, 20), color: '#f6d9a2' }), 0, -0.08, 0, false); sand.rotation.x = -Math.PI / 2;
    const grass = mesh(g, new THREE.ShapeGeometry(rr(C.w - 6, C.d - 6, 42), 24), new THREE.MeshLambertMaterial({ map: tex('ground-grass', 50, 30), color: '#c4d9a6' }), 0, 0, 0, false); grass.rotation.x = -Math.PI / 2;
    // ---- the track: an asphalt ribbon along the centre line, white edge lines, kerbs on the bends
    const pts = TRACK.pts, n = pts.length, hw = C.width / 2;
    const ribbon = (off0: number, off1: number, y: number, m: THREE.Material, vRep: number) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let k = 0; k <= n; k++) {
        const p = pts[k % n], nx = -p.tz, nz = p.tx;
        pos.push(p.x + nx * off0, y, p.z + nz * off0, p.x + nx * off1, y, p.z + nz * off1);
        const v = (k / n) * vRep; uv.push(0, v, 1, v);
        if (k < n) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o;
    };
    const asphalt = tex('tex-asphalt', 2, 1); asphalt.repeat.set(2, 1);
    ribbon(hw, -hw, 0.03, new THREE.MeshLambertMaterial({ map: tex('tex-asphalt', 2, TRACK.L / 8), color: '#9a9ca3', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 1);
    const lineM = new THREE.MeshLambertMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    for (const s of [-1, 1]) ribbon(s * (hw - 0.35), s * (hw - 0.6), 0.035, lineM, 1);
    // kerbs where the track bends hard: red and white blocks along both edges, a hair proud of the road
    const red = toon('#e8473f'), white = toon('#ffffff'), kerbs: { k: number; s: number }[] = [];
    for (let k = 0; k < n; k++) {
      const a = pts[(k - 3 + n) % n], b = pts[(k + 3) % n], bend = Math.acos(Math.max(-1, Math.min(1, a.tx * b.tx + a.tz * b.tz)));
      if (bend > 0.1) { kerbs.push({ k, s: 1 }, { k, s: -1 }); }
    }
    const kerbGeo = box(1.1, 0.1, (TRACK.L / n) * 1.02), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    const kr = new THREE.InstancedMesh(kerbGeo, red, kerbs.length), kw = new THREE.InstancedMesh(kerbGeo, white, kerbs.length);
    let nr = 0, nw = 0;
    for (const { k, s } of kerbs) {
      const p = pts[k], off = s * (hw + 0.5);
      q.setFromAxisAngle(V3(0, 1, 0), Math.atan2(p.tx, p.tz));
      m4.compose(V3(p.x - p.tz * off, 0.05, p.z + p.tx * off), q, V3(1, 1, 1));
      if ((k >> 1) % 2) kr.setMatrixAt(nr++, m4); else kw.setMatrixAt(nw++, m4);
    }
    kr.count = nr; kw.count = nw; kr.receiveShadow = kw.receiveShadow = true; g.add(kr, kw); kr.userData.dynamic = kw.userData.dynamic = true; // (instanced: kept out of the merge)
    // ---- the start and finish: a chequered band across the road, the gantry over it with its lights
    const s0 = trackAt(0), lx0 = s0.x - C.x, lz0 = s0.z - C.z;
    const chk = canvasTex(256, 64, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#111111' : '#ffffff'; c.fillRect(i * 16, j * 16, 16, 16); } });
    const band = mesh(g, new THREE.PlaneGeometry(C.width, 1.6), new THREE.MeshLambertMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), lx0, 0.04, lz0, false);
    band.rotation.set(-Math.PI / 2, 0, -s0.ry + Math.PI / 2);
    const gan = new THREE.Group(); gan.position.set(lx0, 0, lz0); gan.rotation.y = s0.ry + Math.PI / 2; g.add(gan);
    const steel = toon('#c9ced6');
    g.updateMatrixWorld(true);
    for (const sx of [-1, 1]) { mesh(gan, box(0.5, 6.2, 0.5), steel, sx * (hw + 1.2), 3.1, 0); mesh(gan, box(1.0, 0.3, 1.0), toon('#9aa3ad'), sx * (hw + 1.2), 0.15, 0); gan.updateMatrixWorld(true); const p = gan.localToWorld(V3(sx * (hw + 1.2), 0, 0)); this.col.circles.push({ x: p.x, z: p.z, r: 0.5 }); }
    mesh(gan, box(C.width + 3.4, 0.9, 0.6), DARK, 0, 6.0, 0);
    const bn = canvasTex(1024, 128, (c, Wc, Hc) => { c.fillStyle = '#e8473f'; c.fillRect(0, 0, Wc, Hc); c.fillStyle = '#ffffff'; c.font = `900 ${Hc * 0.6}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('小雞賽車場 CHICK CIRCUIT', Wc / 2, Hc / 2 + 4); });
    for (const sz of [-0.31, 0.31]) { const b2 = mesh(gan, new THREE.PlaneGeometry(C.width + 2.6, 0.7), new THREE.MeshBasicMaterial({ map: bn }), 0, 6.0, sz, false); if (sz < 0) b2.rotation.y = Math.PI; }
    // the five start lights in a black box, facing the grid
    mesh(gan, box(3.6, 0.8, 0.5), DARK, 0, 5.15, -0.3);
    for (let k = 0; k < 5; k++) { const m = new THREE.MeshBasicMaterial({ color: '#3a1010' }); this.lights.push(m); mesh(gan, new THREE.CircleGeometry(0.22, 16), m, -1.4 + k * 0.7, 5.15, -0.56, false).rotation.y = Math.PI; }
    // ---- the grandstand along the straight: tiered seats under a roof on columns
    const gs = new THREE.Group(); gs.position.set(20, 0, 56); g.add(gs);
    const conc = toon('#d9d6cf'), seatCols = [toon('#e8473f'), toon('#ffd23f'), toon('#3b6fd8')];
    for (let t = 0; t < 6; t++) {
      mesh(gs, box(46, 0.5, 1.2), conc, 0, 0.25 + t * 0.5, t * 1.2);
      const seats = new THREE.InstancedMesh(new RoundedBoxGeometry(0.46, 0.4, 0.42, 2, 0.06), seatCols[t % 3], 80);
      for (let k = 0; k < 80; k++) seats.setMatrixAt(k, m4.makeTranslation(-22.8 + k * 0.575, 0.5 + t * 0.5 + 0.2, t * 1.2 - 0.1));
      gs.add(seats); seats.userData.dynamic = true;
    }
    mesh(gs, box(46, 3.2, 0.3), conc, 0, 1.6, 7.4);
    for (const x of [-22, -11, 0, 11, 22]) mesh(gs, box(0.3, 6.5, 0.3), steel, x, 3.25, 7.2);
    const rf = mesh(gs, box(48, 0.2, 9), toon('#f4f4f1'), 0, 6.6, 3.2); rf.rotation.x = 0.08;
    for (let k = 0; k < 5; k++) mesh(gs, box(46, 0.06, 0.2), steel, 0, 6.5, -1 + k * 2);
    this.col.segs.push({ ax: C.x - 3, az: C.z + 55.4, bx: C.x + 43, bz: C.z + 55.4, r: 0.5 });
    // ---- the garages: a pit building with a bay for each car, its name over the door
    const pit = new THREE.Group(); pit.position.set(-54, 0, 64); g.add(pit);
    mesh(pit, box(34, 4.2, 9), toon('#f4f4f1'), 0, 2.1, 1.5);
    mesh(pit, box(34.6, 0.4, 9.6), toon('#3b6fd8'), 0, 4.3, 1.5);
    RACE_CARS.forEach((car, i) => {
      const bx = -12.75 + i * 8.5;
      mesh(pit, box(7.0, 3.4, 0.2), toon('#3a3d44'), bx, 1.7, -3.12); // the open bay (dark inside), standing proud of the wall
      mesh(pit, box(7.4, 0.3, 0.3), toon('#9aa3ad'), bx, 3.55, -3.05);
      const nm = canvasTex(512, 96, (c, Wc, Hc) => { c.fillStyle = car.body; c.fillRect(0, 0, Wc, Hc); c.fillStyle = car.trim === '#ffffff' ? '#ffffff' : '#2b2d33'; c.font = `900 ${Hc * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`#${car.no} ${car.name}`, Wc / 2, Hc / 2 + 2); });
      mesh(pit, new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshLambertMaterial({ map: nm }), bx, 3.95, -3.03, false);
      const cm = carModel(car.id); cm.position.set(bx, 0, -5.2); cm.rotation.y = Math.PI; pit.add(cm);
      this.garages.push({ id: car.id, ...W(-54 + bx, 64 - 5.2 - 2.6) });
      // tool chests and a tyre stack by each bay
      mesh(pit, new RoundedBoxGeometry(0.9, 1.0, 0.5, 2, 0.04), toon('#e8473f'), bx + 3.0, 0.5, -3.6);
      for (let t = 0; t < 3; t++) mesh(pit, new THREE.TorusGeometry(0.34, 0.14, 8, 18), TYRE, bx - 3.0, 0.14 + t * 0.28, -3.6).rotation.x = Math.PI / 2;
    });
    this.col.segs.push({ ax: C.x - 71, az: C.z + 61.1, bx: C.x - 37, bz: C.z + 61.1, r: 0.4 });
    // ---- tyre walls on the outside of the tight bends, floodlight towers, palms
    const tyreI = new THREE.InstancedMesh(new THREE.TorusGeometry(0.38, 0.16, 8, 16).rotateX(Math.PI / 2), TYRE, 900);
    let nt = 0;
    for (let k = 0; k < n; k += 2) {
      const a = pts[(k - 6 + n) % n], b = pts[(k + 6) % n], cross = a.tx * b.tz - a.tz * b.tx, bend = Math.acos(Math.max(-1, Math.min(1, a.tx * b.tx + a.tz * b.tz)));
      if (bend < 0.35) continue;
      const out = cross > 0 ? -1 : 1, p = pts[k], off = out * (hw + 7);
      for (let lv = 0; lv < 3 && nt < 900; lv++) { tyreI.setMatrixAt(nt++, m4.makeTranslation(p.x - p.tz * off, 0.16 + lv * 0.3, p.z + p.tx * off)); }
    }
    tyreI.count = nt; tyreI.castShadow = true; g.add(tyreI); tyreI.userData.dynamic = true;
    for (const [x, z] of [[-100, 50], [100, 50], [-100, -55], [100, -55]]) {
      const tw = new THREE.Group(); tw.position.set(x, 0, z); tw.rotation.y = Math.atan2(-x, -z); g.add(tw);
      mesh(tw, new THREE.CylinderGeometry(0.25, 0.4, 16, 10), steel, 0, 8, 0);
      mesh(tw, box(3.2, 1.6, 0.4), DARK, 0, 16.2, 0.2);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) mesh(tw, new THREE.CircleGeometry(0.4, 14), LAMP, -1 + i, 16.6 - j * 0.8, 0.41, false);
    }
    const palms: { x: number; z: number; s: number }[] = [];
    for (let k = 0; k < 18; k++) { const a = k * 2.3, x = Math.cos(a) * 112, z = Math.sin(a) * 66; palms.push({ ...W(x, z), s: 0.9 + (k % 3) * 0.1 }); }
    palms.push({ ...W(0, 0), s: 1.1 }, { ...W(-30, 5), s: 1 }, { ...W(40, 10), s: 1 }, { ...W(60, -5), s: 0.9 });
    buildTrees(this.scene, palms.map((p) => ({ x: p.x, z: p.z, s: (p as { s?: number }).s ?? 1 })));
    // the shuttle stop, back to the park
    this.shuttleStop(g, this.stop.x - C.x, this.stop.z - C.z, Math.PI, '往 小雞遊樂園');
    mergeGroup(g);
  }

  /** the start lights: lit one by one over the last five seconds, all out at the go */
  update(nowMs: number, start: number | null, camNear: boolean) {
    this.root.visible = this.built && camNear;
    if (!this.built) return;
    const t = start === null ? -99 : (nowMs - start) / 1000;
    this.lights.forEach((m, k) => m.color.set(t >= -5 + k && t < 0 ? '#ff2a2a' : '#3a1010'));
  }
}
