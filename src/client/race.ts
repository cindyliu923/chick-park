import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, toon } from './chick';
import { FONT } from './fx';
import { mergeGroup } from './bake';
import { lazyRoom } from './lazy';
import { buildTrees } from './trees';
import type { Colliders } from './world';
import { CIRCUIT, FERRY, RACE, RACE_CARS, STREET_CARS, TRAFFIC_CARS, SEA_Y, TRACK, groundHeight, shelfY, trackAt } from '../shared/constants';
import { ferryPier } from './ferry';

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
// The body, worked out as a surface: for each station along the car (z) a rounded section, wide at
// the front and rear wheels and pinched in at the doors (the hips and the waist), its top rising
// into a crown over each wheel, a headrest fairing behind the driver, the cockpit dished out of the
// top, and an arch cut over every wheel. Nose and tail close off in a blunt round.
const ZN = 2.3, ZT = -2.3, CAR_L = ZN - ZT;
const WHEEL_Z = 1.42, WHEEL_R = 0.42, ARCH_R = 0.5;
/** smooth curve through [z, value] points (z ascending) */
function curve(pts: [number, number][]) {
  return (z: number) => {
    if (z <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const [z0, a] = pts[i], [z1, b] = pts[i + 1];
      if (z <= z1) { const t = (z - z0) / (z1 - z0), s = t * t * (3 - 2 * t); return a + (b - a) * s; }
    }
    return pts[pts.length - 1][1];
  };
}
const halfW = curve([[-2.3, 0.98], [-1.85, 1.1], [-1.42, 1.15], [-0.95, 1.07], [-0.2, 1.02], [0.6, 1.05], [1.42, 1.13], [1.95, 1.05], [2.3, 0.92]]);
const topC = curve([[-2.3, 0.74], [-1.9, 0.86], [-1.2, 0.9], [-0.9, 0.92], [0.7, 0.88], [1.3, 0.82], [2.0, 0.68], [2.3, 0.6]]);
const botC = curve([[-2.3, 0.42], [-2.0, 0.3], [-1.6, 0.27], [1.7, 0.27], [2.05, 0.3], [2.3, 0.36]]);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const COCKPIT = { x: 0.78, z0: -0.88, z1: 0.68, r: 0.32, floor: 0.46 };
/** signed distance to the cockpit opening (negative inside) */
function cockpitD(x: number, z: number) {
  const cz = (COCKPIT.z0 + COCKPIT.z1) / 2, hz = (COCKPIT.z1 - COCKPIT.z0) / 2;
  const qx = Math.abs(x) - (COCKPIT.x - COCKPIT.r), qz = Math.abs(z - cz) - (hz - COCKPIT.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - COCKPIT.r;
}
/** a point on the body: z along, a = angle round the section (0 = right side, π/2 = top) */
function bodyAt(z: number, a: number) {
  // nose and tail round off (a blunt superellipse cap) over their last 40 cm
  const d = Math.max(0, z - (ZN - 0.4), (ZT + 0.4) - z) / 0.4;
  const cap = Math.pow(Math.max(0, 1 - d ** 4), 0.25);
  const w = halfW(z) * cap, top = topC(z), bot = botC(z), yc = (top + bot) / 2, hh = ((top - bot) / 2) * (0.35 + 0.65 * cap);
  const c = Math.cos(a), s = Math.sin(a), n = 2 / 3.2;
  let x = w * Math.sign(c) * Math.abs(c) ** n, y = yc + hh * Math.sign(s) * Math.abs(s) ** n;
  let dark = 0;
  if (s > 0) {
    const ax = Math.abs(x) / Math.max(w, 1e-3);
    // a crown over each wheel, the bonnet and the rear deck lower between them
    const crown = 0.11 * (Math.exp(-(((z - WHEEL_Z) / 0.55) ** 2)) + Math.exp(-(((z + WHEEL_Z) / 0.6) ** 2)));
    y += crown * smooth(0.3, 0.85, ax) * s * cap;
    // the headrest fairing behind the driver, falling away towards the tail
    const hump = z < COCKPIT.z0 + 0.05 ? smooth(-2.15, -1.05, z) * (1 - smooth(COCKPIT.z0 - 0.12, COCKPIT.z0 + 0.02, z)) : 0;
    y += 0.3 * hump * Math.exp(-((x / 0.34) ** 2)) * s;
    // the cockpit, dished out of the top
    const inside = smooth(0.05, -0.07, cockpitD(x, z));
    if (inside > 0 && s > 0.15) { y += (COCKPIT.floor - y) * inside; dark = inside; }
  }
  // an arch over each wheel: anything of the side below it is lifted to the arch line
  for (const wz of [WHEEL_Z, -WHEEL_Z]) {
    const dz = z - wz;
    if (Math.abs(dz) < ARCH_R && Math.abs(x) > halfW(wz) - 0.42) {
      const ay = WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - dz * dz) * 0.92;
      // (only the well's roof goes dark, not the row along the outer edge of the wing)
      if (y < ay) { y = ay; dark = Math.abs(x) < halfW(z) * Math.min(1, cap + 0.2) - 0.07 ? 1 : 0; }
    }
  }
  return { x, y, dark };
}
const AROUND = 64, ALONG = 84;
/** station z for ring i: closer together towards the nose and tail, where it curves most */
const stationZ = (i: number) => { const t = i / (ALONG - 1); return ZT + CAR_L * (0.5 - 0.5 * Math.cos(Math.PI * t)) * 0.6 + CAR_L * t * 0.4; };
function bodyGeometry() {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i < ALONG; i++) {
    const z = stationZ(i);
    const ring: { x: number; y: number; dark: number }[] = [];
    for (let j = 0; j <= AROUND; j++) ring.push(bodyAt(z, -Math.PI / 2 + (j / AROUND) * Math.PI * 2));
    // u by distance round the section, so the paint isn't squeezed where the section curves
    const len = [0]; for (let j = 1; j <= AROUND; j++) len.push(len[j - 1] + Math.hypot(ring[j].x - ring[j - 1].x, ring[j].y - ring[j - 1].y));
    const P = len[AROUND] || 1;
    ring.forEach((p, j) => {
      pos.push(p.x, p.y, z); uv.push((z - ZT) / CAR_L, len[j] / P);
      const k = 1 - 0.78 * p.dark; col.push(k, k, k);
    });
  }
  for (let i = 0; i < ALONG - 1; i++) for (let j = 0; j < AROUND; j++) {
    const a = i * (AROUND + 1) + j, b = a + AROUND + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** distance round the section at station z from the bottom up to angle a, and the whole way round */
function arcTo(z: number, a: number) {
  let s = 0, all = 0, prev = bodyAt(z, -Math.PI / 2);
  for (let j = 1; j <= 256; j++) {
    const aa = -Math.PI / 2 + (j / 256) * Math.PI * 2, p = bodyAt(z, aa), d = Math.hypot(p.x - prev.x, p.y - prev.y);
    all += d; if (aa <= a) s += d; prev = p;
  }
  return [s / all, all];
}
/** the paint: colour, twin stripes over the bonnet and tail, door shut lines, a vent behind each
 *  front wheel, a pinstripe along the waist, race roundels on the doors and the bonnet */
const liveries = new Map<string, THREE.Texture>();
/** every car: the circuit's four, then the town's (plain paint, number plates, no race numbers) */
const ALL_CARS = [...RACE_CARS, ...STREET_CARS, ...TRAFFIC_CARS] as { id: string; name: string; body: string; trim: string; no: number; plate?: string }[];
function livery(k: number) {
  const def = ALL_CARS[k], street = !!def.plate;
  let t = liveries.get(def.id); if (t) return t;
  const TW = 1024, TH = 512, X = (z: number) => ((z - ZT) / CAR_L) * TW, Y = (u: number) => (1 - u) * TH;
  t = canvasTex(TW, TH, (c) => {
    c.fillStyle = def.body; c.fillRect(0, 0, TW, TH);
    // underneath: the dark floor pan
    c.fillStyle = '#2b2d33'; c.fillRect(0, Y(0.07), TW, TH); c.fillRect(0, 0, TW, Y(0.93));
    // twin stripes over the top, broken by the cockpit and running down the headrest
    c.fillStyle = def.trim;
    for (const off of street ? [] : [-0.034, 0.034]) {
      c.fillRect(X(COCKPIT.z1 + 0.06), Y(0.5 + off + 0.016), X(ZN) - X(COCKPIT.z1 + 0.06), TH * 0.032);
      c.fillRect(0, Y(0.5 + off + 0.016), X(COCKPIT.z0 - 0.06), TH * 0.032);
    }
    for (const side of [1, -1]) {
      const U = (a: number) => { const u = arcTo(-0.1, a)[0]; return side > 0 ? u : 1 - u; };
      // the waist pinstripe
      c.fillStyle = street ? def.trim : 'rgba(255,255,255,0.85)'; c.fillRect(X(-1.9), Y(U(0.42)) - 2, X(1.9) - X(-1.9), street ? 3 : 4); // (a town car: one slim coachline)
      // door shut lines and the handle
      c.strokeStyle = 'rgba(20,20,26,0.55)'; c.lineWidth = 3;
      for (const z of [COCKPIT.z1 - 0.02, COCKPIT.z0 + 0.06]) { c.beginPath(); c.moveTo(X(z), Y(U(-1.0))); c.lineTo(X(z), Y(U(1.05))); c.stroke(); }
      c.beginPath(); c.moveTo(X(COCKPIT.z0 + 0.06), Y(U(-1.0))); c.lineTo(X(COCKPIT.z1 - 0.02), Y(U(-1.0))); c.stroke();
      c.fillStyle = '#c9ced6'; c.fillRect(X(-0.72), Y(U(0.62)) - 4, X(-0.5) - X(-0.72), 8);
      // the vent behind the front wheel: slanted slats
      c.fillStyle = '#1d1f24';
      for (let q = 0; q < 3; q++) { const z = 0.76 + q * 0.055; c.beginPath(); c.moveTo(X(z), Y(U(0.3))); c.lineTo(X(z + 0.03), Y(U(0.3))); c.lineTo(X(z + 0.06), Y(U(-0.3))); c.lineTo(X(z + 0.03), Y(U(-0.3))); c.fill(); }
      // the roundel on the door
      const [, per] = arcTo(-0.1, 0), r = 0.3;
      // (read from outside: the right side's paint runs tail to nose leftwards, the left's upside down)
      if (!street) roundel(c, X(-0.12), Y(U(0.08)), r * (TW / CAR_L), r * (TH / per), def.no, side > 0 ? [-1, 0, 0, 1] : [1, 0, 0, -1]);
    }
    // and on the bonnet
    const [, perB] = arcTo(1.15, 0);
    if (!street) roundel(c, X(1.15), Y(0.5), 0.27 * (TW / CAR_L), 0.27 * (TH / perB), def.no, [0, 1, 1, 0]); // (the top of the number towards the nose)
  });
  t.wrapS = THREE.ClampToEdgeWrapping; liveries.set(def.id, t);
  return t;
}
function roundel(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, no: number, m: [number, number, number, number]) {
  c.save(); c.translate(x, y); c.scale(rx / 100, ry / 100); c.transform(m[0], m[1], m[2], m[3], 0, 0);
  c.fillStyle = '#fbfaf5'; c.beginPath(); c.arc(0, 0, 100, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#2b2d33'; c.lineWidth = 9; c.stroke();
  c.fillStyle = '#2b2d33'; c.font = `900 118px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(no), 0, 8);
  c.restore();
}
/** where on the body (and which way out) a fitting goes */
function onBody(z: number, a: number) {
  const p = bodyAt(z, a), pz = bodyAt(z + 0.01, a), pa = bodyAt(z, a + 0.01);
  const dz = V3(pz.x - p.x, pz.y - p.y, 0.01), da = V3(pa.x - p.x, pa.y - p.y, 0);
  const nrm = da.cross(dz).normalize();
  return { p: V3(p.x, p.y, z), n: nrm };
}
/** the angle round the section at which the body reaches out to x (on the top) */
function angleAtX(z: number, x: number) {
  let lo = 0, hi = Math.PI / 2; // from the right side over to the top
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bodyAt(z, m).x > x) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const CHROME = new THREE.MeshPhongMaterial({ color: '#e3e7ec', shininess: 120, specular: '#ffffff' });
const LEATHER = toon('#4a3528'), DASH = toon('#24262b'), DIAL = toon('#f3efe2'), CALIPER = toon('#d8332c'), DISC = toon('#8d939b');
/** a fitting set flush on the body at p, facing out along n */
function fit(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, at: { p: THREE.Vector3; n: THREE.Vector3 }, out = 0) {
  const o = new THREE.Mesh(geo, m); o.position.copy(at.p).addScaledVector(at.n, out);
  o.quaternion.setFromUnitVectors(V3(0, 0, 1), at.n); o.castShadow = true; g.add(o); return o;
}
let tyreGeo: THREE.BufferGeometry | null = null, rimGeo: THREE.BufferGeometry | null = null;
/** a tyre with rounded shoulders, and an alloy wheel: dished rim, five spokes, the knock-off nut */
function wheelGeos() {
  if (tyreGeo && rimGeo) return [tyreGeo, rimGeo];
  const tp: THREE.Vector2[] = [];
  const R = WHEEL_R, r = 0.27, hw = 0.16;
  tp.push(new THREE.Vector2(r, -hw + 0.01));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); tp.push(new THREE.Vector2(R - 0.05 + Math.cos(a) * 0.05, -hw + 0.05 + Math.sin(a) * 0.05)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); tp.push(new THREE.Vector2(R - 0.05 + Math.cos(a) * 0.05, hw - 0.05 + Math.sin(a) * 0.05)); }
  tp.push(new THREE.Vector2(r, hw - 0.01));
  tyreGeo = new THREE.LatheGeometry(tp, 28).rotateZ(Math.PI / 2); // (axle along x)
  // the rim: a dish with a lip, the spokes and the nut on the outer face (+x)
  const rp = [new THREE.Vector2(0.06, 0.02), new THREE.Vector2(0.2, 0.05), new THREE.Vector2(0.255, 0.1), new THREE.Vector2(0.285, 0.13), new THREE.Vector2(0.285, 0.15), new THREE.Vector2(0.26, 0.15), new THREE.Vector2(0.255, -0.14), new THREE.Vector2(0.28, -0.15)];
  const parts: THREE.BufferGeometry[] = [new THREE.LatheGeometry(rp, 24).rotateZ(-Math.PI / 2).toNonIndexed()];
  for (let q = 0; q < 5; q++) {
    const sp = new RoundedBoxGeometry(0.05, 0.22, 0.075, 1, 0.02).toNonIndexed();
    sp.translate(0.07, 0.14, 0); sp.rotateX((q / 5) * Math.PI * 2); parts.push(sp);
  }
  parts.push(new THREE.CylinderGeometry(0.07, 0.085, 0.07, 6).rotateZ(Math.PI / 2).translate(0.1, 0, 0).toNonIndexed());
  for (const s of [-1, 1]) parts.push(new RoundedBoxGeometry(0.04, 0.2, 0.035, 1, 0.012).translate(0.12, s * 0.06, 0).toNonIndexed()); // the nut's two ears
  for (const p of parts) { p.deleteAttribute('uv'); }
  rimGeo = mergeGeometries(parts)!;
  return [tyreGeo, rimGeo];
}
/** an open racing roadster of the old kind at a chick's scale, forward +z: one flowing body with
 *  its wheel arches and crowns, the driver's seat in an open cockpit with a low wrap-round screen
 *  and a headrest fairing behind, round lamps, an oval grille, alloy wheels with the brakes behind */
/** a car; `still` for one standing parked, whose wheels never turn (merged in with the rest: fewer draws) */
export function carModel(id: string, still = false) {
  const def = ALL_CARS.find((c) => c.id === id) ?? ALL_CARS[0], k = ALL_CARS.indexOf(def);
  const g = new THREE.Group();
  const paint = toon('#ffffff', { map: livery(k), vertexColors: true });
  const shell = mesh(g, bodyGeometry(), paint, 0, 0, 0); void shell;
  // ---- the cockpit: a padded rim round the opening, a bucket seat, the dash, the wheel
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2, cz = (COCKPIT.z0 + COCKPIT.z1) / 2;
      // walk round the opening's edge
      let r0 = 0, r1 = 2; const dir = V3(Math.cos(a), 0, Math.sin(a));
      for (let q = 0; q < 24; q++) { const m = (r0 + r1) / 2; if (cockpitD(dir.x * m, cz + dir.z * m) < 0.01) r0 = m; else r1 = m; }
      const x = dir.x * r0, z = cz + dir.z * r0;
      const top = bodyAt(z, angleAtX(z, Math.abs(x) + 0.04)).y;
      pts.push(V3(x, top + 0.005, z));
    }
    mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.045, 8, true), LEATHER, 0, 0, 0);
    // the seat: cushion and a curved back, on the floor of the tub
    mesh(g, new RoundedBoxGeometry(0.95, 0.16, 0.6, 2, 0.06), LEATHER, 0, COCKPIT.floor + 0.08, -0.45);
    const back = mesh(g, new RoundedBoxGeometry(1.0, 0.62, 0.16, 2, 0.07), LEATHER, 0, COCKPIT.floor + 0.42, -0.8); back.rotation.x = -0.18;
    // the dash across the front of the opening: dials and the steering wheel on its column
    mesh(g, new RoundedBoxGeometry(1.36, 0.2, 0.16, 2, 0.05), DASH, 0, 0.76, COCKPIT.z1 - 0.05);
    for (const [dx, r] of [[-0.18, 0.06], [0.18, 0.06], [0.45, 0.04], [-0.45, 0.04]] as const) {
      mesh(g, new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.02, 16).rotateX(Math.PI / 2), CHROME, dx, 0.79, COCKPIT.z1 - 0.135);
      mesh(g, new THREE.CylinderGeometry(r, r, 0.022, 16).rotateX(Math.PI / 2), DIAL, dx, 0.79, COCKPIT.z1 - 0.138);
    }
    const col = mesh(g, new THREE.CylinderGeometry(0.025, 0.03, 0.42, 8), DASH, 0, 0.86, 0.36); col.rotation.x = 1.05;
    const sw = new THREE.Group(); sw.position.set(0, 0.98, 0.18); sw.rotation.x = -0.52; g.add(sw);
    mesh(sw, new THREE.TorusGeometry(0.2, 0.025, 8, 28), DASH, 0, 0, 0);
    for (let q = 0; q < 3; q++) { const sp = mesh(sw, new THREE.BoxGeometry(0.02, 0.19, 0.012), CHROME, 0, 0, 0); sp.rotation.z = (q / 3) * Math.PI * 2; sp.position.set(Math.sin(sp.rotation.z) * -0.1, Math.cos(sp.rotation.z) * 0.1, 0); }
    mesh(sw, new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12).rotateX(Math.PI / 2), DASH, 0, 0, 0);
  }
  // ---- the low wrap-round screen on the scuttle, a chrome frame along its top
  {
    const R = 0.95, zc = COCKPIT.z1 + 0.06 - R, arc = 1.5;
    const base = topC(COCKPIT.z1 + 0.08) + 0.02;
    const glass = new THREE.CylinderGeometry(R, R, 0.3, 24, 1, true, -arc / 2, arc);
    const ws = mesh(g, glass, GLASS, 0, base + 0.14, zc, false); ws.rotation.x = -0.32;
    // the chrome frame along the top edge, and down each end
    const rx = new THREE.Matrix4().makeRotationX(-0.32), c0 = V3(0, base + 0.14, zc);
    const edge = (y: number) => Array.from({ length: 17 }, (_, i) => { const a = -arc / 2 + (i / 16) * arc; return V3(R * Math.sin(a), y, R * Math.cos(a)).applyMatrix4(rx).add(c0); });
    mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge(0.15)), 32, 0.017, 6), CHROME, 0, 0, 0);
    for (const s of [-1, 1]) { const a = s * arc / 2; const p = mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), CHROME, Math.sin(a) * R, base + 0.14, zc + Math.cos(a) * R); p.rotation.x = -0.32; }
  }
  // ---- a roll hoop behind the seat, standing on the deck in front of the fairing
  {
    const z = COCKPIT.z0 - 0.06, hx = 0.4, y0 = bodyAt(z, angleAtX(z, hx)).y - 0.02;
    const hoop = mesh(g, new THREE.TorusGeometry(hx, 0.032, 8, 20, Math.PI), CHROME, 0, y0, z); void hoop;
  }
  // ---- lamps: round headlamps in chrome bezels on the front wings, twin round tail lamps
  for (const s of [-1, 1]) {
    // on the front of the wing, looking ahead (a touch outwards)
    const hz = endZ(0.66, 0.6, 1), hl = onBody(hz, angleAtX(hz, 0.66)); // (worked out on the right, mirrored)
    hl.n.lerp(V3(0.15, 0, 1), 0.35).normalize(); hl.p.x *= s; hl.n.x *= s;
    fit(g, new THREE.TorusGeometry(0.15, 0.025, 8, 20), CHROME, hl, 0.01);
    const lens = fit(g, new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), LAMP, hl, -0.04); lens.scale.set(1, 1, 0.45);
    for (const dx of [0.42, 0.72]) {
      const tl = { p: V3(s * dx, 0.66, endZ(dx, 0.66, -1)), n: V3(s * (dx > 0.6 ? 0.35 : 0.1), 0.15, -1).normalize() };
      fit(g, new THREE.TorusGeometry(0.085, 0.018, 6, 16), CHROME, tl, 0.0);
      fit(g, new THREE.CylinderGeometry(0.08, 0.08, 0.03, 16).rotateX(Math.PI / 2), TAIL, tl, 0.0);
    }
    // the exhaust tips under the tail, the fuel cap on the deck, a mirror on the front wing
    const ex = mesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.34, 12).rotateX(Math.PI / 2), CHROME, s * 0.42, 0.33, -2.18); void ex;
    mesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.36, 10).rotateX(Math.PI / 2), DASH, s * 0.42, 0.33, -2.17);
    const mz = 0.82, mx = 0.86, mt = bodyAt(mz, angleAtX(mz, mx)).y;
    // the bullet mirror: a body-coloured shell on a short chrome stalk, the glass looking back
    mesh(g, new THREE.CylinderGeometry(0.014, 0.022, 0.1, 6), CHROME, s * mx, mt + 0.04, mz);
    const mh = mesh(g, new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), mirrorPaint(def.body), s * mx, mt + 0.12, mz - 0.04); mh.scale.set(1.3, 0.85, 1.5);
    mesh(g, new THREE.CircleGeometry(0.073, 16).rotateY(Math.PI), GLASS_FACE, s * mx, mt + 0.12, mz - 0.041).scale.set(1.3, 0.85, 1);
    // the caliper over the brake disc, front and back (fixed to the upright: it doesn't turn)
    for (const wz of [WHEEL_Z, -WHEEL_Z]) {
      const wx = s * (halfW(wz) - 0.2);
      const cal = mesh(g, new RoundedBoxGeometry(0.07, 0.12, 0.2, 1, 0.025), CALIPER, wx - s * 0.12, WHEEL_R + 0.12, wz - 0.08); cal.rotation.x = 0.6;
    }
  }
  { const fz = -1.75, at = onBody(fz, Math.PI / 2 + 0.55); fit(g, new THREE.CylinderGeometry(0.08, 0.085, 0.025, 18).rotateX(Math.PI / 2), CHROME, at, 0.005); }
  // ---- the oval grille in the nose: a chrome surround, the dark mouth and its bars
  {
    const y = (topC(ZN) + botC(ZN)) / 2 - 0.02, z = ZN - 0.012;
    const ring = mesh(g, new THREE.TorusGeometry(0.2, 0.024, 8, 28), CHROME, 0, y, z); ring.scale.set(2.0, 0.62, 1);
    const mouth = mesh(g, new THREE.CircleGeometry(0.2, 28), DASH, 0, y, z - 0.004); mouth.scale.set(2.0, 0.62, 1);
    for (const dy of [-0.05, 0, 0.05]) mesh(g, new THREE.BoxGeometry(0.7 - Math.abs(dy) * 4, 0.012, 0.012), CHROME, 0, y + dy, z + 0.004);
  }
  // ---- the wheels: tyre and alloy turning together, the brake disc behind the spokes
  const [tg, rg] = wheelGeos();
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const wg = new THREE.Group(); wg.position.set(sx * (halfW(sz * WHEEL_Z) - 0.2), WHEEL_R, sz * WHEEL_Z); g.add(wg); if (!still) { wg.userData.wheel = true; wg.userData.dynamic = true; }
    mesh(wg, tg, TYRE, 0, 0, 0);
    const rim = mesh(wg, rg, RIM, 0, 0, 0); rim.scale.x = sx; // (the spokes and nut on the outside of each wheel)
    mesh(wg, new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20).rotateZ(Math.PI / 2), DISC, -sx * 0.06, 0, 0);
  }
  // a town car's number plates, front and back: white, black border and letters, screwed to a
  // dark mount (the front one on a short bracket under the nose)
  if (def.plate) {
    const pm = plateMat(def.plate), pg = new THREE.PlaneGeometry(0.46, 0.19);
    const rz = endZ(0, 0.5, -1) - 0.012;
    mesh(g, new RoundedBoxGeometry(0.5, 0.23, 0.02, 1, 0.008), DARK, 0, 0.5, rz + 0.006);
    mesh(g, pg, pm, 0, 0.5, rz - 0.006).rotation.y = Math.PI;
    const fz = endZ(0, 0.42, 1) - 0.02;
    mesh(g, new THREE.BoxGeometry(0.06, 0.06, 0.12), DARK, 0, 0.36, fz - 0.04); // (the bracket)
    mesh(g, new RoundedBoxGeometry(0.5, 0.23, 0.02, 1, 0.008), DARK, 0, 0.3, fz + 0.03);
    mesh(g, pg, pm, 0, 0.3, fz + 0.042);
  }
  g.userData.car = def.id;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== GLASS) o.castShadow = true; });
  void INK; void numberDisc;
  // the fittings never move on the car: one mesh per material (the wheels turn, so stay apart)
  return mergeGroup(g);
}
const GLASS_FACE = toon('#a9c6dd');
const plateMats = new Map<string, THREE.Material>();
/** a Taiwanese car plate: white, a black rim, the number big in black */
function plateMat(no: string) {
  let m = plateMats.get(no);
  if (!m) {
    const t = canvasTex(256, 104, (c, Wc, Hc) => {
      c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, Wc, Hc);
      c.strokeStyle = '#1b1b1f'; c.lineWidth = 6; c.strokeRect(5, 5, Wc - 10, Hc - 10);
      c.fillStyle = '#4a4a50'; for (const x of [22, Wc - 22]) { c.beginPath(); c.arc(x, 18, 4, 0, Math.PI * 2); c.fill(); } // (the screws)
      c.fillStyle = '#1b1b1f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 62px ${FONT}`;
      c.fillText(no, Wc / 2, Hc / 2 + 6, Wc - 30);
    });
    plateMats.set(no, (m = toon('#ffffff', { map: t })));
  }
  return m;
}
const mirrorPaints = new Map<string, THREE.Material>();
const mirrorPaint = (c: string) => { let m = mirrorPaints.get(c); if (!m) mirrorPaints.set(c, (m = toon(c))); return m; };
/** is (x, y) inside the body's section at z? */
function insideAt(z: number, x: number, y: number) {
  let inside = false, prev = bodyAt(z, -Math.PI / 2);
  for (let j = 1; j <= 96; j++) {
    const p = bodyAt(z, -Math.PI / 2 + (j / 96) * Math.PI * 2);
    if ((p.y > y) !== (prev.y > y) && x < ((prev.x - p.x) * (y - p.y)) / (prev.y - p.y) + p.x) inside = !inside;
    prev = p;
  }
  return inside;
}
/** how far the nose (dir 1) or the tail (dir -1) reaches at (x, y), to seat the lamps on it */
function endZ(x: number, y: number, dir: 1 | -1) {
  let lo = 0, hi = 0.8; // in from the end
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (insideAt(dir > 0 ? ZN - m : ZT + m, x, y)) hi = m; else lo = m; }
  return dir > 0 ? ZN - hi + 0.005 : ZT + hi - 0.005;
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
  /** where you board the ferry back, at the head of the circuit's jetty (world) */
  readonly stop = W(-98, 72.6);
  /** the ferries lying at each jetty: the park's, and the circuit's (once it's built) */
  readonly ferries: { main: THREE.Object3D; far: THREE.Object3D | null };

  constructor(private scene: THREE.Scene, private col: Colliders) {
    scene.add(this.root); this.root.visible = false;
    lazyRoom({ id: 'circuit', x: CIRCUIT.x, z: CIRCUIT.z, w: CIRCUIT.w, d: CIRCUIT.d }, () => this.build());
    this.ferries = { main: ferryPier(scene, FERRY.main, col, '往 小雞賽車場 🏎️', (x, z) => groundHeight(x, z), (x, z) => Math.min(0, shelfY(x, z))).boat, far: null };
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
    // (the track's heading ry points along the road, so a thing turned by ry has its own x across it:
    // the band's long side and the gantry's two posts go across the road, the lights face the grid)
    band.rotation.set(-Math.PI / 2, 0, s0.ry);
    const gan = new THREE.Group(); gan.position.set(lx0, 0, lz0); gan.rotation.y = s0.ry; g.add(gan);
    const steel = toon('#c9ced6');
    g.updateMatrixWorld(true);
    for (const sx of [-1, 1]) { mesh(gan, box(0.5, 6.2, 0.5), steel, sx * (hw + 1.2), 3.1, 0); mesh(gan, box(1.0, 0.3, 1.0), toon('#9aa3ad'), sx * (hw + 1.2), 0.15, 0); gan.updateMatrixWorld(true); const p = gan.localToWorld(V3(sx * (hw + 1.2), 0, 0)); this.col.circles.push({ x: p.x, z: p.z, r: 0.5 }); }
    mesh(gan, box(C.width + 3.4, 0.9, 0.6), DARK, 0, 6.0, 0);
    const bn = canvasTex(2048, 96, (c, Wc, Hc) => {
      // the start and finish line's sign, drawn at the banner's own long, thin shape (22 : 1):
      // chequered ends, 起點・終點 big in the middle, START / FINISH either side of it
      c.fillStyle = '#e8473f'; c.fillRect(0, 0, Wc, Hc);
      for (const ox of [0, Wc - 192]) for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#111111' : '#ffffff'; c.fillRect(ox + i * 12, j * 12, 12, 12); }
      c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `900 ${Hc * 0.72}px ${FONT}`; c.fillText('起點・終點', Wc / 2, Hc / 2 + 3);
      c.font = `900 ${Hc * 0.42}px ${FONT}`; c.fillText('🏁 START', Wc * 0.25, Hc / 2 + 2); c.fillText('FINISH 🏁', Wc * 0.75, Hc / 2 + 2);
    });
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
      const cm = carModel(car.id); cm.position.set(bx, 0, -5.8); cm.rotation.y = Math.PI; pit.add(cm);
      this.garages.push({ id: car.id, ...W(-54 + bx, 64 - 5.8 - 2.6) });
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
    // the ferry's jetty, back to the park (in the island's own coordinates)
    const F = FERRY.circuit, loc = (q: { x: number; z: number }) => ({ x: q.x - C.x, z: q.z - C.z });
    this.ferries.far = ferryPier(g, { head: loc(F.head), end: loc(F.end), ry: 0 }, this.col, '往 小雞遊樂園 🎡', () => 0, (_x, z) => (z > C.d / 2 + 4 ? -1.8 : -0.1)).boat;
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
