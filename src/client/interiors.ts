import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { INK, toon } from './chick';
import { FONT } from './fx';
import { ledPanel } from './quoteboard';
import { BROKER_CHAIRS, BROKER_TERMINALS } from '../shared/constants';

// What's inside the old-street shops, furnished like the real ones: a Taiwanese convenience
// store, a breakfast shop, a bakery and a florist. Everything here is in the room's own
// coordinates (origin in the middle, the way out at +z, the counter near the back at `cz`).

type Wall = THREE.Mesh;
export interface Room {
  g: THREE.Group; id: string; W: number; D: number; H: number; cz: number;
  walls: { back: Wall; front: Wall; left: Wall; right: Wall };
  decor: (wall: THREE.Object3D, ...things: THREE.Object3D[]) => void;
  solid: (x: number, z: number, r: number) => void;
  seg: (ax: number, az: number, bx: number, bz: number, r: number) => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const texCache = new Map<string, THREE.Texture>();
function tex(file: string, rx: number, ry: number) {
  let base = texCache.get(file);
  if (!base) { base = new THREE.TextureLoader().load(`/scenery/${file}.webp`); base.colorSpace = THREE.SRGBColorSpace; texCache.set(file, base); }
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 6) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(o); return o;
}
/** a sign or board drawn on a canvas: lines of text, optional prices on the right */
function board(lines: (string | [string, string])[], w: number, h: number, bg: string, fg: string, opts: { chalk?: boolean; title?: string; border?: string } = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  if (opts.border) { x.strokeStyle = opts.border; x.lineWidth = 12; x.strokeRect(6, 6, c.width - 12, c.height - 12); }
  x.fillStyle = fg; x.textBaseline = 'middle';
  let y = 30;
  if (opts.title) { x.font = `900 ${Math.min(64, c.height * 0.16)}px ${FONT}`; x.textAlign = 'center'; x.fillText(opts.title, c.width / 2, y + 22, c.width - 30); y += 80; }
  const rowH = (c.height - y - 16) / Math.max(1, lines.length);
  x.font = `${opts.chalk ? 700 : 800} ${Math.min(46, rowH * 0.62)}px ${FONT}`;
  lines.forEach((ln, i) => {
    const yy = y + rowH * (i + 0.5);
    if (Array.isArray(ln)) {
      x.textAlign = 'left'; x.fillText(ln[0], 28, yy); x.textAlign = 'right'; x.fillText(ln[1], c.width - 28, yy);
      x.globalAlpha = 0.25; x.fillRect(28, yy + rowH * 0.36, c.width - 56, 2); x.globalAlpha = 1;
    } else { x.textAlign = 'center'; x.fillText(ln, c.width / 2, yy, c.width - 40); }
  });
  if (opts.chalk) { x.globalAlpha = 0.08; for (let k = 0; k < 400; k++) { x.fillStyle = '#ffffff'; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); } x.globalAlpha = 1; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
/** a floor of square tiles with grout lines (`size` metres a tile) */
function tileFloor(W: number, D: number, a: string, b: string, grout: string, size: number, checker: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    x.fillStyle = checker && (i + j) % 2 ? b : a; x.fillRect(i * 64, j * 64, 64, 64);
    // a faint mottle so the tiles look like stone, not paint
    for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; x.fillRect(i * 64 + Math.random() * 64, j * 64 + Math.random() * 64, 3 + Math.random() * 6, 2 + Math.random() * 4); }
  }
  x.strokeStyle = grout; x.lineWidth = 2; for (let k = 0; k <= 128; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 128); x.moveTo(0, k); x.lineTo(128, k); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / (size * 2), D / (size * 2)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map: t });
}

// ---------------------------------------------------------------------------
// small things
// ---------------------------------------------------------------------------
/** a plastic drinks bottle: body, shoulder, neck, cap and a wrap-around label */
function bottle(liquid: string, labelCol: string, cap: string, h = 0.3) {
  const g = new THREE.Group();
  const prof = [V(0, 0, 0), V(0.05, 0, 0), V(0.055, 0.02, 0), V(0.055, h * 0.62, 0), V(0.035, h * 0.82, 0), V(0.018, h * 0.9, 0), V(0.018, h * 0.94, 0)].map((p) => new THREE.Vector2(p.x, p.y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 12), new THREE.MeshPhongMaterial({ color: liquid, transparent: true, opacity: 0.85, shininess: 80 })));
  mesh(g, new THREE.CylinderGeometry(0.057, 0.057, h * 0.3, 12, 1, true), toon(labelCol, { side: THREE.DoubleSide }), 0, h * 0.35, 0);
  mesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), toon(cap), 0, h * 0.95, 0);
  return g;
}
/** a carton of milk or soy milk with a gable top */
function carton(col: string, h = 0.24) {
  const g = new THREE.Group();
  mesh(g, box(0.09, h, 0.09), toon('#ffffff'), 0, h / 2, 0);
  mesh(g, box(0.092, h * 0.5, 0.092), toon(col), 0, h * 0.35, 0);
  const top = mesh(g, new THREE.ConeGeometry(0.066, 0.06, 4), toon('#ffffff'), 0, h + 0.03, 0); top.rotation.y = Math.PI / 4; top.scale.z = 0.4;
  return g;
}
/** a cup of instant noodles with a foil lid */
function cupNoodle(col: string) {
  const g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.075, 0.055, 0.12, 14), toon(col), 0, 0.06, 0);
  mesh(g, new THREE.CylinderGeometry(0.077, 0.077, 0.008, 14), toon('#d9dee4'), 0, 0.124, 0);
  mesh(g, new THREE.CylinderGeometry(0.076, 0.076, 0.03, 14, 1, true), toon('#ffffff', { side: THREE.DoubleSide }), 0, 0.08, 0);
  return g;
}
/** a puffy bag of crisps */
function snackBag(col: string) {
  const g = new THREE.Group();
  const b = mesh(g, new THREE.SphereGeometry(0.1, 12, 8), toon(col), 0, 0.13, 0); b.scale.set(1, 1.35, 0.45);
  mesh(g, box(0.16, 0.02, 0.03), toon(col), 0, 0.27, 0); mesh(g, box(0.16, 0.02, 0.03), toon(col), 0, 0.0, 0);
  const lbl = mesh(g, new THREE.CircleGeometry(0.045, 12), toon('#ffffff'), 0, 0.14, 0.046); lbl.scale.y = 0.8;
  return g;
}
/** a printed box: cereal, biscuits, tissues */
function packet(col: string, w: number, h: number, d: number) {
  const g = new THREE.Group();
  mesh(g, box(w, h, d), toon(col), 0, h / 2, 0);
  mesh(g, box(w * 0.7, h * 0.3, 0.005), toon('#ffffff'), 0, h * 0.6, d / 2 + 0.003);
  return g;
}
/** a potted plant: terracotta pot, soil, and a clump of leaves on stems */
export function pottedPlant(scale = 1, leafCol = '#4f8f45') {
  const g = new THREE.Group();
  mesh(g, new THREE.CylinderGeometry(0.22, 0.16, 0.36, 16), toon('#b76a4a'), 0, 0.18, 0);
  const rim = mesh(g, new THREE.TorusGeometry(0.22, 0.03, 6, 16), toon('#a55c3e'), 0, 0.36, 0); rim.rotation.x = Math.PI / 2;
  const soil = mesh(g, new THREE.CircleGeometry(0.2, 14), toon('#4a3426'), 0, 0.35, 0); soil.rotation.x = -Math.PI / 2;
  const leaf = new THREE.MeshLambertMaterial({ color: leafCol, side: THREE.DoubleSide });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + k, tilt = 0.35 + (k % 3) * 0.2, len = 0.5 + (k % 4) * 0.12;
    const stemTop = V(Math.sin(a) * Math.sin(tilt) * len, 0.35 + Math.cos(tilt) * len, Math.cos(a) * Math.sin(tilt) * len);
    rod(g, V(0, 0.35, 0), stemTop, 0.008, toon('#3f6f35'), 4);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6), leaf); l.scale.set(0.5, 0.08, 1.2);
    l.position.copy(stemTop); l.lookAt(stemTop.clone().multiplyScalar(2).setY(stemTop.y + 0.2)); g.add(l);
  }
  g.scale.setScalar(scale);
  return g;
}
/** a round wall clock */
export function clock() {
  const g = new THREE.Group();
  const rim = mesh(g, new THREE.TorusGeometry(0.22, 0.03, 8, 24), toon('#2b2d33'), 0, 0, 0.02);
  mesh(g, new THREE.CircleGeometry(0.21, 24), toon('#ffffff'), 0, 0, 0.01);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const tk = mesh(g, box(0.012, k % 3 ? 0.025 : 0.045, 0.004), INK, Math.sin(a) * 0.18, Math.cos(a) * 0.18, 0.015); tk.rotation.z = -a; }
  const hr = mesh(g, box(0.016, 0.11, 0.004), INK, 0.03, 0.04, 0.02); hr.rotation.z = -0.7;
  const mn = mesh(g, box(0.01, 0.16, 0.004), INK, -0.05, 0.06, 0.022); mn.rotation.z = 0.7;
  void rim;
  return g;
}
/** a cash register: base drawer, keypad, a screen on a stalk, a receipt printer */
function register() {
  const g = new THREE.Group();
  mesh(g, box(0.42, 0.1, 0.4), toon('#2b2d33'), 0, 0.05, 0);
  mesh(g, box(0.36, 0.03, 0.18), toon('#4a4e56'), 0, 0.115, 0.07);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) mesh(g, box(0.05, 0.012, 0.03), toon(i === 3 && j === 3 ? '#3fae5a' : '#d9dee4'), -0.1 + i * 0.065, 0.135, 0.02 + j * 0.04);
  rod(g, V(0, 0.1, -0.12), V(0, 0.3, -0.12), 0.015, toon('#2b2d33'));
  const scr = mesh(g, box(0.28, 0.18, 0.02), toon('#2b2d33'), 0, 0.38, -0.12); scr.rotation.x = -0.25;
  const glow = mesh(g, new THREE.PlaneGeometry(0.24, 0.14), new THREE.MeshBasicMaterial({ color: '#9fe3ff' }), 0, 0.38, -0.108); glow.rotation.x = -0.25;
  mesh(g, box(0.14, 0.1, 0.16), toon('#e9ecef'), 0.24, 0.05, 0.05);
  return g;
}
/** a card reader on a little stand */
function cardReader() {
  const g = new THREE.Group();
  const b = mesh(g, box(0.08, 0.14, 0.03), toon('#2b2d33'), 0, 0.08, 0); b.rotation.x = -0.4;
  const s = mesh(g, new THREE.PlaneGeometry(0.06, 0.05), new THREE.MeshBasicMaterial({ color: '#cfeeff' }), 0, 0.11, 0.012); s.rotation.x = -0.4;
  return g;
}

// ---------------------------------------------------------------------------
// the rooms
// ---------------------------------------------------------------------------
/** what every room has: real floor, plaster walls with a skirting board, a door mat, a clock,
 *  ceiling light fittings, and a plant by the door */
function common(r: Room) {
  const { g, id, W, D, H, walls } = r;
  // the floor goes over the old one, a hair higher
  const floorM = id === 'store' ? tileFloor(W, D, '#f4f4f1', '#f4f4f1', '#d6d6d0', 0.6, false)
    : id === 'breakfast' ? tileFloor(W, D, '#f3efe6', '#c9553f', '#b8b1a3', 0.3, true)
    : id === 'florist' ? tileFloor(W, D, '#c97a55', '#b86b48', '#e9ddc9', 0.3, true)
    : id === 'broker' ? tileFloor(W, D, '#d9dde3', '#cfd4db', '#b7bdc6', 0.6, true)
    : new THREE.MeshLambertMaterial({ map: tex('tex-wood', W / 2.4, D / 2.4), color: '#e6c9a4' });
  const fl = mesh(g, new THREE.PlaneGeometry(W, D), floorM, 0, 0.005, 0); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  // plaster on the walls (a thin skin on each wall's inner face) and a skirting board
  const plaster = new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2, map: tex('tex-plaster', 3, 1.2), color: id === 'florist' ? '#fff1f4' : id === 'bakery' ? '#fff1dc' : id === 'breakfast' ? '#fffaf0' : '#fbfbf8' });
  const skirtM = toon(id === 'store' ? '#9aa3ad' : '#8a5f3c');
  const faces: [Wall, number, number, number, number][] = [[walls.back, 0, -D / 2 + 0.01, W, 0], [walls.front, 0, D / 2 - 0.01, W, Math.PI], [walls.left, -W / 2 + 0.01, 0, D, Math.PI / 2], [walls.right, W / 2 - 0.01, 0, D, -Math.PI / 2]];
  for (const [wall, x, z, len, ry] of faces) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H), plaster); p.position.set(x, H / 2, z); p.rotation.y = ry; g.add(p);
    const sk = new THREE.Mesh(box(len, 0.14, 0.03), skirtM); sk.position.set(x, 0.07, z); sk.rotation.y = ry; sk.translateZ(0.015); g.add(sk);
    r.decor(wall, p, sk);
  }
  // a door mat inside the way out
  const mat = mesh(g, box(2.0, 0.02, 0.9), toon('#5a4a3c'), 0, 0.015, D / 2 - 0.75);
  const matIn = mesh(g, box(1.8, 0.022, 0.72), toon('#7a6a58'), 0, 0.016, D / 2 - 0.75); void mat; void matIn;
  // a clock on the right wall (the brokerage has its world clocks instead)
  if (id !== 'broker') { const c = clock(); c.position.set(W / 2 - 0.03, H - 1.3, -D / 2 + 2.2); c.rotation.y = -Math.PI / 2; g.add(c); r.decor(walls.right, c); }
  // light fittings: a frame round each ceiling panel
  for (let i = -1; i <= 1; i++) for (const lx of [-W / 4, W / 4]) mesh(g, box(2.34, 0.04, 0.54), toon('#d9dee4'), lx, H - 0.03, i * D / 3.2);
  // a plant by the door, on the side away from the window display
  const pl = pottedPlant(1.1); pl.position.set(W / 2 - 0.8, 0, D / 2 - 0.9); g.add(pl); r.solid(W / 2 - 0.8, D / 2 - 0.9, 0.35);
}

/** the counter: a panelled front, a worktop, and the till */
function counter(r: Room, front: string, top: string, till = true) {
  const { g, cz } = r;
  const c = new THREE.Group(); c.position.set(0, 0, cz); g.add(c);
  // the body with rounded corners, raised panels on its front with a frame round each, a kick plate
  // set back at the foot, and a top that overhangs with a rounded edge and a darker edge band
  const shade = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  mesh(c, new RoundedBoxGeometry(4.2, 0.92, 0.8, 2, 0.03), toon(front), 0, 0.54, 0);
  mesh(c, box(4.1, 0.08, 0.72), toon('#2b2d33'), 0, 0.04, -0.03);                // kick plate, set back
  for (let k = 0; k < 4; k++) {
    mesh(c, new RoundedBoxGeometry(0.9, 0.62, 0.03, 2, 0.012), toon(shade(front, 0.88)), -1.5 + k * 1.0, 0.55, 0.405);
    mesh(c, new RoundedBoxGeometry(0.74, 0.46, 0.03, 2, 0.012), toon(shade(front, 0.95)), -1.5 + k * 1.0, 0.55, 0.42);
  }
  for (const sx of [-2.1, 2.1]) mesh(c, new RoundedBoxGeometry(0.08, 0.92, 0.82, 2, 0.03), toon(shade(front, 0.85)), sx, 0.54, 0); // end posts
  mesh(c, new RoundedBoxGeometry(4.4, 0.06, 0.95, 2, 0.025), toon(top), 0, 1.03, 0.02);
  mesh(c, new RoundedBoxGeometry(4.42, 0.05, 0.05, 2, 0.02), toon(shade(top, 0.8)), 0, 1.025, 0.475); // edge band
  if (till) { const reg = register(); reg.position.set(1.3, 1.06, 0); c.add(reg); const cr = cardReader(); cr.position.set(0.85, 1.06, 0.25); c.add(cr); }
  return c;
}

function store(r: Room) {
  const { g, W, D, cz } = r;
  counter(r, '#ffffff', '#e9ecef');
  const liquids: [string, string, string][] = [['#c98d3a', '#3fae5a', '#ffffff'], ['#a7d36a', '#2f7a3a', '#2f7a3a'], ['#e9f6ff', '#5b8def', '#5b8def'], ['#7a2a1a', '#e8473f', '#e8473f'], ['#f4a340', '#ff7a1a', '#ffffff'], ['#f1e2c9', '#a87a4a', '#ffffff']];
  // a wall of drinks fridges on the left: glass doors in black frames with long handles,
  // four lit shelves of bottles and cartons behind them, a sign over the top
  const fx = -W / 2 + 0.45;
  for (let i = 0; i < 5; i++) {
    const z = -D / 2 + 2.2 + i * 1.75;
    const f = new THREE.Group(); f.position.set(fx, 0, z); g.add(f);
    // a hollow cabinet: back, sides, top and base, lit from inside
    const cab = toon('#e9ecef');
    mesh(f, box(0.06, 2.5, 1.7), cab, -0.37, 1.25, 0);
    for (const sz of [-1, 1]) mesh(f, box(0.8, 2.5, 0.06), cab, 0, 1.25, sz * 0.82);
    mesh(f, box(0.8, 0.2, 1.7), cab, 0, 2.4, 0); mesh(f, box(0.8, 0.18, 1.7), cab, 0, 0.09, 0);
    mesh(f, box(0.02, 2.1, 1.56), new THREE.MeshBasicMaterial({ color: '#f6fbff' }), -0.33, 1.25, 0); // the lit back
    // five shelves packed right to the front, two deep: tea, juice, water, milk cartons, cans
    for (let lv = 0; lv < 5; lv++) {
      const y = 0.3 + lv * 0.42;
      mesh(f, box(0.62, 0.02, 1.5), toon('#c9ced6'), 0.24, y, 0);
      mesh(f, box(0.02, 0.05, 1.5), toon('#ffd447'), 0.56, y + 0.01, 0);     // price strip
      for (let row = 0; row < 2; row++) for (let k = 0; k < 12; k++) {
        const [liq, lab, cap] = liquids[(k + lv * 2 + i + row) % liquids.length];
        let item: THREE.Object3D;
        if (lv === 0) item = carton(['#5b8def', '#e8b04a', '#3fae5a', '#e8473f'][(k + row) % 4], 0.22);
        else if (lv === 4) { item = new THREE.Group(); mesh(item, new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), toon(['#e8473f', '#3b5bb5', '#3fae5a', '#ffd447', '#c97bd6'][(k + i) % 5]), 0, 0.06, 0); mesh(item, new THREE.CylinderGeometry(0.03, 0.035, 0.01, 10), toon('#d9dee4'), 0, 0.125, 0); }
        else item = bottle(liq, lab, cap, lv === 3 ? 0.24 : 0.3);
        item.position.set(0.44 - row * 0.16, y + 0.01, -0.68 + k * 0.124); f.add(item);
      }
    }
    // the door: glass in a black frame, with a long chrome handle
    mesh(f, box(0.04, 2.25, 1.62), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.22, depthWrite: false }), 0.6, 1.3, 0);
    for (const dz of [-0.8, 0.8]) mesh(f, box(0.06, 2.3, 0.05), INK, 0.6, 1.3, dz);
    for (const y of [0.17, 2.43]) mesh(f, box(0.06, 0.06, 1.62), INK, 0.6, y, 0);
    rod(f, V(0.66, 0.9, 0.62), V(0.66, 1.7, 0.62), 0.015, new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 }));
  }
  const fsign = board(['冷藏飲料 ・ 牛奶 ・ 茶'], 6.4, 0.35, '#3fae5a', '#ffffff'); fsign.position.set(fx + 0.42, 2.75, -D / 2 + 5.7); fsign.rotation.y = Math.PI / 2; g.add(fsign);
  r.seg(fx, -D / 2 + 1.3, fx, -D / 2 + 10.0, 0.5);
  // three gondola shelves on the right: a plinth, a pegboard back, four shelves with yellow price
  // strips, stocked with cup noodles, crisps, biscuits and bottles, and a promo card on each end
  const goods = (k: number, lv: number) => {
    const cols = ['#e8473f', '#ffd447', '#5b8def', '#3fae5a', '#ff8a3c', '#c97bd6', '#ffffff'];
    const c = cols[(k * 3 + lv) % cols.length];
    if (lv === 0) return packet(c, 0.2, 0.3, 0.12);
    if (lv === 1) return cupNoodle(c);
    if (lv === 2) return snackBag(c);
    return bottle(['#c98d3a', '#e9f6ff', '#7a2a1a'][k % 3], c, '#ffffff', 0.26);
  };
  for (const x of [2.6, 5.0, 7.4]) {
    const s = new THREE.Group(); s.position.set(x, 0, 0.3); g.add(s);
    mesh(s, box(0.9, 0.14, 5.4), toon('#9aa3ad'), 0, 0.07, 0);
    mesh(s, box(0.06, 1.75, 5.4), toon('#f0ede6'), 0, 0.88, 0);
    for (const sd of [-1, 1]) for (let lv = 0; lv < 4; lv++) {
      const y = 0.16 + lv * 0.42;
      mesh(s, box(0.4, 0.025, 5.3), toon('#f0ede6'), sd * 0.23, y, 0);
      mesh(s, box(0.012, 0.04, 5.3), toon('#ffd447'), sd * 0.43, y, 0);
      for (let k = 0; k < 13; k++) { const it = goods(k + (sd > 0 ? 5 : 0), lv); it.position.set(sd * 0.25, y + 0.013, -2.4 + k * 0.4); it.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2; s.add(it); }
    }
    for (const ez of [-2.75, 2.75]) { const promo = board(['買一送一'], 0.7, 0.4, '#e8473f', '#ffffff'); promo.position.set(0, 1.95, ez + Math.sign(ez) * 0.01); promo.rotation.y = ez > 0 ? 0 : Math.PI; s.add(promo); }
    r.seg(x, -2.4, x, 3.0, 0.55);
  }
  // on the counter: a coffee machine with a cup stack, and a pot of tea eggs simmering
  const coffee = new THREE.Group(); coffee.position.set(-1.6, 1.06, cz); g.add(coffee);
  mesh(coffee, box(0.5, 0.75, 0.5), toon('#2b2d33'), 0, 0.375, 0);
  mesh(coffee, box(0.42, 0.22, 0.02), new THREE.MeshBasicMaterial({ color: '#7fd6ff' }), 0, 0.58, 0.26);
  mesh(coffee, box(0.3, 0.2, 0.2), toon('#111114'), 0, 0.15, 0.2);
  mesh(coffee, new THREE.CylinderGeometry(0.05, 0.04, 0.11, 12), toon('#ffffff'), 0, 0.1, 0.22);
  for (let k = 0; k < 5; k++) mesh(coffee, new THREE.CylinderGeometry(0.05, 0.04, 0.03, 12), toon('#ffffff'), 0.4, 0.03 + k * 0.025, 0);
  const pot = new THREE.Group(); pot.position.set(-0.6, 1.06, cz + 0.1); g.add(pot);
  mesh(pot, new THREE.CylinderGeometry(0.24, 0.22, 0.22, 20), new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 80 }), 0, 0.11, 0);
  mesh(pot, new THREE.CircleGeometry(0.22, 20), toon('#5a3a22'), 0, 0.2, 0).rotation.x = -Math.PI / 2;
  for (let k = 0; k < 8; k++) { const e = mesh(pot, new THREE.SphereGeometry(0.045, 10, 8), toon('#8a5a3a'), Math.cos(k) * 0.13, 0.21, Math.sin(k) * 0.13); e.scale.y = 1.25; }
  const egglbl = board(['茶葉蛋 $10'], 0.5, 0.16, '#fff6df', '#4a3426'); egglbl.position.set(-0.6, 1.4, cz + 0.36); g.add(egglbl);
  // by the door: a stack of shopping baskets, an umbrella stand, an ibon kiosk and an ATM
  const bk = new THREE.Group(); bk.position.set(-2.4, 0, D / 2 - 1.2); g.add(bk);
  for (let k = 0; k < 5; k++) { const b = mesh(bk, box(0.5, 0.26, 0.36), new THREE.MeshLambertMaterial({ color: '#e8473f', transparent: true, opacity: 0.9 }), 0, 0.13 + k * 0.08, 0); b.scale.setScalar(1 - k * 0.01); }
  rod(bk, V(-0.22, 0.5, 0), V(0.22, 0.5, 0), 0.015, toon('#2b2d33'));
  r.solid(-2.4, D / 2 - 1.2, 0.35);
  const um = new THREE.Group(); um.position.set(2.2, 0, D / 2 - 0.9); g.add(um);
  mesh(um, new THREE.CylinderGeometry(0.2, 0.18, 0.55, 14, 1, true), new THREE.MeshPhongMaterial({ color: '#9aa3ad', side: THREE.DoubleSide }), 0, 0.28, 0);
  for (const [c, a] of [['#3b5bb5', 0.2], ['#e8473f', -0.15], ['#2b2d33', 0.05]] as const) { const st = rod(um, V(Math.sin(a) * 0.08, 0.05, Math.cos(a) * 0.08), V(Math.sin(a) * 0.2, 0.95, Math.cos(a) * 0.1), 0.035, toon(c)); void st; const hk = mesh(um, new THREE.TorusGeometry(0.05, 0.012, 6, 10, Math.PI), toon('#4a3426'), Math.sin(a) * 0.2 + 0.04, 0.97, Math.cos(a) * 0.1); hk.rotation.y = Math.PI / 2; }
  r.solid(2.2, D / 2 - 0.9, 0.3);
  const kiosk = new THREE.Group(); kiosk.position.set(W / 2 - 0.6, 0, 3.6); kiosk.rotation.y = -Math.PI / 2; g.add(kiosk);
  mesh(kiosk, box(0.7, 1.5, 0.5), toon('#ffffff'), 0, 0.75, 0);
  const ks = mesh(kiosk, new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshBasicMaterial({ color: '#8fd4ff' }), 0, 1.15, 0.26); ks.rotation.x = -0.15;
  const kl = board(['ibon'], 0.5, 0.16, '#e8473f', '#ffffff'); kl.position.set(0, 1.42, 0.26); kiosk.add(kl);
  mesh(kiosk, box(0.3, 0.04, 0.1), INK, 0, 0.8, 0.26);
  const atm = new THREE.Group(); atm.position.set(W / 2 - 0.6, 0, 5.0); atm.rotation.y = -Math.PI / 2; g.add(atm);
  mesh(atm, box(0.8, 1.7, 0.6), toon('#3b5bb5'), 0, 0.85, 0);
  mesh(atm, new THREE.PlaneGeometry(0.36, 0.26), new THREE.MeshBasicMaterial({ color: '#cfeeff' }), 0, 1.25, 0.31);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) mesh(atm, box(0.05, 0.02, 0.04), toon('#d9dee4'), -0.06 + i * 0.06, 0.95, 0.31 - j * 0.0 + 0.0).position.y = 1.02 - j * 0.05;
  const al = board(['ATM 提款機'], 0.7, 0.18, '#ffffff', '#3b5bb5'); al.position.set(0, 1.58, 0.31); atm.add(al);
  r.solid(W / 2 - 0.6, 3.6, 0.45); r.solid(W / 2 - 0.6, 5.0, 0.5);
}

function breakfast(r: Room) {
  const { g, W, D, cz, walls } = r;
  counter(r, '#f2a541', '#e9e2d4');
  // the griddle: a steel plate with burger patties, fried eggs and a spatula; toast stacked beside it
  const gr = new THREE.Group(); gr.position.set(-0.9, 1.06, cz); g.add(gr);
  mesh(gr, box(1.6, 0.06, 0.62), new THREE.MeshPhongMaterial({ color: '#5d636c', shininess: 70 }), 0, 0.03, 0);
  mesh(gr, box(1.64, 0.08, 0.04), toon('#9aa3ad'), 0, 0.05, -0.31);
  for (let k = 0; k < 3; k++) {
    const egg = mesh(gr, new THREE.CylinderGeometry(0.13, 0.15, 0.015, 14), toon('#ffffff'), -0.55 + k * 0.3, 0.07, 0.08); egg.scale.z = 0.8;
    const yolk = mesh(gr, new THREE.SphereGeometry(0.05, 10, 8), toon('#ffb52e'), -0.55 + k * 0.3, 0.08, 0.08); yolk.scale.y = 0.5;
  }
  for (let k = 0; k < 2; k++) mesh(gr, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), toon('#7a4a2a'), 0.35 + k * 0.25, 0.075, -0.1);
  const sp = mesh(gr, box(0.12, 0.01, 0.16), new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 }), 0.55, 0.075, 0.15); sp.rotation.y = 0.4;
  rod(gr, V(0.6, 0.08, 0.25), V(0.75, 0.12, 0.45), 0.012, toon('#2b2d33'));
  const toast = new THREE.Group(); toast.position.set(0.15, 1.06, cz + 0.2); g.add(toast);
  for (let k = 0; k < 6; k++) { const sl = mesh(toast, box(0.2, 0.025, 0.2), toon('#f6e3b8'), 0, 0.013 + k * 0.026, 0); sl.rotation.y = (k % 2) * 0.08; mesh(toast, box(0.205, 0.024, 0.205), toon('#c98e5a'), 0, 0.013 + k * 0.026, 0).scale.set(1, 1, 1); sl.scale.set(0.96, 1.05, 0.96); }
  // big drink dispensers of soy milk and black tea with taps, on a table against the back wall
  const dt = new THREE.Group(); dt.position.set(-4.4, 0, -D / 2 + 0.6); g.add(dt);
  mesh(dt, box(2.2, 0.9, 0.7), toon('#c08d58'), 0, 0.45, 0);
  for (const [k, liq, name] of [[0, '#f3ead7', '豆漿'], [1, '#8a4a22', '紅茶'], [2, '#ead8b5', '米漿']] as const) {
    const x = -0.7 + k * 0.7;
    mesh(dt, new THREE.CylinderGeometry(0.2, 0.2, 0.5, 18), new THREE.MeshPhongMaterial({ color: '#e6f4ff', transparent: true, opacity: 0.35, shininess: 90, depthWrite: false }), x, 1.18, 0);
    mesh(dt, new THREE.CylinderGeometry(0.185, 0.185, 0.36, 18), toon(liq), x, 1.11, 0);
    mesh(dt, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 18), toon('#9aa3ad'), x, 1.45, 0);
    mesh(dt, box(0.04, 0.06, 0.08), toon('#2b2d33'), x, 0.98, 0.22);
    const lb = board([name], 0.32, 0.14, '#ffffff', '#4a3426'); lb.position.set(x, 1.25, 0.205); dt.add(lb);
  }
  r.solid(-4.4, -D / 2 + 0.6, 1.1); r.solid(-3.5, -D / 2 + 0.6, 0.5); r.solid(-5.3, -D / 2 + 0.6, 0.5);
  // the menu with prices over the counter
  const menu = board([['起司蛋餅', '40'], ['豬排漢堡', '55'], ['果醬吐司', '30'], ['蘿蔔糕', '35'], ['黑胡椒鐵板麵', '50'], ['紫米飯糰', '45'], ['大冰奶', '25'], ['豆漿 / 米漿', '20']], 3.4, 1.9, '#2f3a2f', '#fff6df', { chalk: true, title: '啾早餐 MENU', border: '#8a5f3c' });
  menu.position.set(0, 2.55, -D / 2 + 0.03); g.add(menu); r.decor(walls.back, menu);
  // takeaway bags hanging on hooks by the counter
  for (let k = 0; k < 4; k++) {
    const bag = new THREE.Group(); bag.position.set(2.4 + k * 0.32, 1.7, -D / 2 + 0.12); g.add(bag); r.decor(walls.back, bag);
    mesh(bag, box(0.22, 0.3, 0.12), toon('#f4efe6'), 0, -0.15, 0);
    mesh(bag, new THREE.TorusGeometry(0.05, 0.008, 4, 10, Math.PI), toon('#c9ced6'), 0, 0.02, 0);
  }
  // square tables with stools, each set with a napkin box, chilli sauce and soy paste
  for (const [tx, tz] of [[-4, 1.2], [4, 1.2], [-4, -1.6], [4, -1.6]]) {
    const t = new THREE.Group(); t.position.set(tx, 0, tz); g.add(t);
    // a laminate top with a rounded wooden edge on a steel frame with a footrest rail and floor glides
    mesh(t, new RoundedBoxGeometry(1.1, 0.05, 1.1, 2, 0.02), toon('#f4efe6'), 0, 0.765, 0);
    mesh(t, new RoundedBoxGeometry(1.14, 0.045, 1.14, 2, 0.02), toon('#c08d58'), 0, 0.725, 0);
    for (const [lx, lz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) { mesh(t, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), toon('#9aa3ad'), lx, 0.36, lz); mesh(t, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), toon('#2b2d33'), lx, 0.01, lz); }
    for (const [a, b2] of [[[-0.48, -0.48], [0.48, -0.48]], [[-0.48, 0.48], [0.48, 0.48]], [[-0.48, -0.48], [-0.48, 0.48]], [[0.48, -0.48], [0.48, 0.48]]] as const) { const d = Math.hypot(b2[0] - a[0], b2[1] - a[1]), r2 = mesh(t, new THREE.CylinderGeometry(0.015, 0.015, d, 6).rotateZ(Math.PI / 2), toon('#9aa3ad'), (a[0] + b2[0]) / 2, 0.18, (a[1] + b2[1]) / 2); r2.rotation.y = Math.atan2(-(b2[1] - a[1]), b2[0] - a[0]); }
    mesh(t, box(0.18, 0.1, 0.12), toon('#ffffff'), 0.25, 0.83, -0.3);
    mesh(t, box(0.1, 0.05, 0.02), toon('#ffffff'), 0.25, 0.9, -0.3);
    mesh(t, new THREE.CylinderGeometry(0.03, 0.035, 0.16, 10), toon('#d8262e'), -0.2, 0.86, -0.32);
    mesh(t, new THREE.CylinderGeometry(0.03, 0.035, 0.16, 10), toon('#4a2a1a'), -0.12, 0.86, -0.32);
    for (const s of [-1, 1]) {
      const st = new THREE.Group(); st.position.set(s * 0.85, 0, 0); t.add(st);
      mesh(st, new THREE.CylinderGeometry(0.17, 0.15, 0.04, 16), toon('#e8473f'), 0, 0.45, 0);
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; rod(st, V(Math.sin(a) * 0.1, 0.44, Math.cos(a) * 0.1), V(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15), 0.015, toon('#e8473f')); }
    }
    r.solid(tx, tz, 0.75); r.solid(tx - 0.85, tz, 0.25); r.solid(tx + 0.85, tz, 0.25);
  }
  // a ceiling fan turning slowly overhead
  const fan = new THREE.Group(); fan.position.set(0, r.H - 0.5, 0.4); g.add(fan);
  rod(fan, V(0, 0, 0), V(0, 0.45, 0), 0.02, toon('#f4efe6'));
  mesh(fan, new THREE.CylinderGeometry(0.12, 0.1, 0.14, 14), toon('#f4efe6'), 0, 0, 0);
  const blades = new THREE.Group(); fan.add(blades);
  for (let k = 0; k < 4; k++) { const b = mesh(blades, box(0.9, 0.015, 0.16), toon('#c08d58'), 0, -0.03, 0); b.geometry.translate(0.55, 0, 0); b.rotation.y = (k / 4) * Math.PI * 2; }
  g.userData.spin = blades;
}

function bakery(r: Room) {
  const { g, W, D, cz, walls } = r;
  counter(r, '#c08d58', '#f4efe6');
  const crust = ['#d9953f', '#c98443', '#e2aa55'];
  /** some real bread: pineapple buns, croissants, baguettes, a tin loaf, a cream roll */
  const bread = (k: number) => {
    const b = new THREE.Group();
    const kind = k % 5;
    if (kind === 0) { // 菠蘿麵包: a dome with a crackled sugar top
      const d = mesh(b, new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#e8b35a'), 0, 0, 0); d.scale.y = 0.75;
      for (let i = 0; i < 6; i++) { const c = mesh(b, box(0.2, 0.006, 0.012), toon('#b97a32'), 0, 0.085, 0); c.rotation.y = (i / 6) * Math.PI; c.position.y = 0.06 + (i % 2) * 0.02; c.scale.x = 0.8; }
    } else if (kind === 1) { // croissant
      const c = mesh(b, new THREE.TorusGeometry(0.08, 0.045, 8, 14, Math.PI * 1.2), toon('#d28a3a'), 0, 0.035, 0); c.rotation.x = Math.PI / 2; c.rotation.z = -0.9;
    } else if (kind === 2) { // baguette with slashes
      const c = mesh(b, new THREE.CapsuleGeometry(0.04, 0.38, 6, 10), toon('#d9953f'), 0, 0.04, 0); c.rotation.z = Math.PI / 2;
      for (let i = 0; i < 4; i++) { const s = mesh(b, box(0.05, 0.006, 0.02), toon('#f1d49b'), -0.13 + i * 0.09, 0.08, 0); s.rotation.y = 0.6; }
    } else if (kind === 3) { // a tin loaf with a domed top
      mesh(b, box(0.2, 0.1, 0.12), toon('#d29a54'), 0, 0.05, 0);
      const top = mesh(b, new THREE.CylinderGeometry(0.06, 0.06, 0.2, 14, 1, false, 0, Math.PI), toon('#b9772f'), 0, 0.1, 0); top.rotation.z = Math.PI / 2;
    } else { // a little cream roll
      const c = mesh(b, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 16), toon('#f2d08f'), 0, 0.06, 0); c.rotation.z = Math.PI / 2;
      mesh(b, new THREE.CircleGeometry(0.045, 14), toon('#fffaf0'), 0.071, 0.06, 0).rotation.y = Math.PI / 2;
    }
    return b;
  };
  // glass display cases on both sides: a wooden base, glass on top, two shelves of bread on trays with tags
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) {
    const x = sx * (W / 2 - 1.2), z = -1.4 + i * 2.6;
    const c = new THREE.Group(); c.position.set(x, 0, z); g.add(c);
    mesh(c, box(1.4, 0.8, 2.2), toon('#a8784a'), 0, 0.4, 0);
    mesh(c, box(1.44, 0.05, 2.24), toon('#f4efe6'), 0, 0.82, 0);
    mesh(c, box(1.4, 0.62, 2.2), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.18, shininess: 100, depthWrite: false }), 0, 1.15, 0);
    for (const [ex, ez] of [[-0.7, -1.1], [0.7, -1.1], [-0.7, 1.1], [0.7, 1.1]]) mesh(c, box(0.03, 0.62, 0.03), toon('#c9ced6'), ex, 1.15, ez);
    mesh(c, box(1.3, 0.02, 2.1), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.3, depthWrite: false }), 0, 1.12, 0);
    for (const [y, row] of [[0.85, 0], [1.13, 1]] as const) for (let k = 0; k < 4; k++) {
      const tz = -0.75 + k * 0.5;
      mesh(c, box(0.9, 0.01, 0.4), toon('#c9ced6'), 0, y, tz);
      const br = bread(k + row * 2 + i * 3 + (sx > 0 ? 1 : 0)); br.position.set(-0.15, y + 0.01, tz); c.add(br);
      const br2 = bread(k + row * 2 + i * 3 + (sx > 0 ? 1 : 0)); br2.position.set(0.15, y + 0.01, tz); br2.rotation.y = 0.5; c.add(br2);
      const tag = board([`$${25 + ((k * 7 + row * 5) % 30)}`], 0.16, 0.08, '#ffffff', '#4a3426'); tag.position.set(-sx * 0.42, y + 0.06, tz); tag.rotation.y = -sx * Math.PI / 2; tag.rotation.order = 'YXZ'; tag.rotation.x = -0.4; c.add(tag);
    }
    r.seg(x, z - 1.1, x, z + 1.1, 0.75);
  }
  // wooden racks of bread on the back wall
  for (const y of [1.5, 2.15]) {
    mesh(g, box(W - 6, 0.06, 0.45), toon('#a8784a'), 0, y, -D / 2 + 0.3);
    for (let k = 0; k < 10; k++) { const br = bread(k + (y > 2 ? 2 : 0)); br.position.set(-3.6 + k * 0.8, y + 0.03, -D / 2 + 0.3); g.add(br); r.decor(walls.back, br); }
  }
  for (const sx of [-1, 1]) mesh(g, box(0.06, 1.6, 0.45), toon('#8a5f3c'), sx * (W / 2 - 3), 1.6, -D / 2 + 0.3);
  // a deck oven with a warm glow behind the glass, in the corner behind the counter
  const ov = new THREE.Group(); ov.position.set(-3.7, 0, -D / 2 + 0.6); g.add(ov);
  const steel = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 70 });
  mesh(ov, box(1.6, 1.8, 0.9), steel, 0, 0.9, 0);
  for (const y of [0.75, 1.35]) {
    mesh(ov, box(1.3, 0.45, 0.02), toon('#3a3d44'), 0, y, 0.46);
    mesh(ov, new THREE.PlaneGeometry(0.8, 0.22), new THREE.MeshBasicMaterial({ color: '#ffb35a' }), 0, y, 0.475);
    rod(ov, V(-0.5, y + 0.28, 0.5), V(0.5, y + 0.28, 0.5), 0.015, toon('#2b2d33'));
  }
  for (let k = 0; k < 3; k++) mesh(ov, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), toon('#2b2d33'), -0.4 + k * 0.4, 1.68, 0.46).rotation.x = Math.PI / 2;
  r.solid(-3.7, -D / 2 + 0.6, 0.9);
  // a tray and tongs station by the door, and paper bags on the counter
  const tr = new THREE.Group(); tr.position.set(-2.2, 0, D / 2 - 1.4); g.add(tr);
  mesh(tr, box(0.8, 0.85, 0.6), toon('#c08d58'), 0, 0.425, 0);
  for (let k = 0; k < 8; k++) mesh(tr, new THREE.CylinderGeometry(0.2, 0.18, 0.012, 20), new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 }), -0.15, 0.86 + k * 0.014, 0);
  const cup = mesh(tr, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12), steel, 0.25, 0.94, 0);
  for (const a of [-0.15, 0.15]) rod(tr, V(0.25 + a * 0.2, 0.95, 0), V(0.25 + a, 1.18, 0.03), 0.008, steel);
  void cup;
  const trl = board(['請拿托盤夾子'], 0.7, 0.16, '#fff6df', '#4a3426'); trl.position.set(0, 0.7, 0.305); tr.add(trl);
  r.solid(-2.2, D / 2 - 1.4, 0.5);
  for (let k = 0; k < 3; k++) mesh(g, box(0.2, 0.3, 0.12), toon('#c9a36a'), -0.4 + k * 0.25, 1.21, cz + 0.1);
  // today's specials on a chalkboard easel
  const ch = board(['剛出爐 ✦ 菠蘿麵包', '奶油可頌', '法國長棍'], 0.8, 1.0, '#2f3a2f', '#fff6df', { chalk: true, title: '今日推薦', border: '#8a5f3c' });
  const easel = new THREE.Group(); easel.position.set(2.4, 0, D / 2 - 1.6); easel.rotation.y = -0.3; g.add(easel);
  ch.position.set(0, 0.95, 0.05); ch.rotation.x = -0.12; easel.add(ch);
  for (const sx of [-0.38, 0.38]) rod(easel, V(sx, 0, 0.18), V(sx, 1.5, 0), 0.02, toon('#8a5f3c'));
  rod(easel, V(0, 0, -0.35), V(0, 1.45, -0.02), 0.02, toon('#8a5f3c'));
  r.solid(2.4, D / 2 - 1.6, 0.4);
}

function florist(r: Room) {
  const { g, W, D, cz, walls } = r;
  counter(r, '#7a9a6a', '#f4efe6');
  const petals = ['#ff7aa8', '#ffd447', '#ffffff', '#c9a7ff', '#ff6a5a', '#ffb3c7', '#f4a340'];
  const stem = toon('#4f8f45'), leafM = new THREE.MeshLambertMaterial({ color: '#5aa55a', side: THREE.DoubleSide });
  /** one flower: a stem, two leaves and a head of petals round a centre */
  const flower = (g2: THREE.Object3D, base: THREE.Vector3, top: THREE.Vector3, col: string, kind: number) => {
    rod(g2, base, top, 0.008, stem, 4);
    const mid = base.clone().lerp(top, 0.5);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 4), leafM); l.scale.set(0.35, 0.08, 1); l.position.copy(mid).add(V(s * 0.03, 0, 0)); l.rotation.set(0.4, s * 0.8, 0); g2.add(l); }
    const pm = toon(col);
    if (kind === 0) { // a rose: a cupped ball of petals
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), pm); h.position.copy(top); h.scale.y = 0.85; g2.add(h);
      for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), pm); const a = (k / 5) * Math.PI * 2; p.position.copy(top).add(V(Math.cos(a) * 0.04, -0.01, Math.sin(a) * 0.04)); p.scale.set(1, 0.6, 0.5); p.lookAt(top); g2.add(p); }
    } else if (kind === 1) { // a daisy / gerbera: a ring of flat petals and a dark centre
      for (let k = 0; k < 10; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), pm); const a = (k / 10) * Math.PI * 2; p.position.copy(top).add(V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05)); p.scale.set(1.6, 0.15, 0.5); p.rotation.y = -a; g2.add(p); }
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), toon('#6b4a22')); c.position.copy(top); c.scale.y = 0.6; g2.add(c);
    } else { // a tulip: a closed cup
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), pm); h.position.copy(top); h.scale.set(0.85, 1.3, 0.85); g2.add(h);
    }
  };
  // galvanised buckets of cut flowers down both sides, each bucket one kind and colour
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = sx * (W / 2 - 0.8), z = -D / 2 + 2.0 + i * 1.3;
    const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
    mesh(b, new THREE.CylinderGeometry(0.28, 0.22, 0.5, 18, 1, true), new THREE.MeshPhongMaterial({ color: '#b9c0c8', shininess: 60, side: THREE.DoubleSide }), 0, 0.25, 0);
    mesh(b, new THREE.CircleGeometry(0.26, 16), toon('#7fa7c4'), 0, 0.42, 0).rotation.x = -Math.PI / 2;
    for (const y of [0.1, 0.4]) { const ring = mesh(b, new THREE.TorusGeometry(0.255 - (0.4 - y) * 0.06, 0.008, 4, 18), toon('#8f969e'), 0, y, 0); ring.rotation.x = Math.PI / 2; }
    const col = petals[(i * 2 + (sx > 0 ? 1 : 0)) % petals.length], kind = (i + (sx > 0 ? 1 : 0)) % 3;
    for (let f = 0; f < 9; f++) {
      const a = f * 2.4, rr = 0.05 + (f % 3) * 0.06;
      flower(b, V(Math.cos(a) * rr * 0.5, 0.4, Math.sin(a) * rr * 0.5), V(Math.cos(a) * rr * 1.6, 0.85 + (f % 4) * 0.08, Math.sin(a) * rr * 1.6), col, kind);
    }
    const tag = board([`$${50 + ((i * 13) % 50)}/枝`], 0.3, 0.1, '#ffffff', '#4a3426'); tag.position.set(-sx * 0.29, 0.3, 0); tag.rotation.y = -sx * Math.PI / 2; b.add(tag);
    r.solid(x, z, 0.35);
  }
  // rolls of wrapping paper on a wall rack, and spools of ribbon on a rod
  const rack = new THREE.Group(); rack.position.set(3.5, 0, -D / 2 + 0.25); g.add(rack); r.decor(walls.back, rack);
  ['#ffd6e0', '#f4efe6', '#c9a7ff', '#b7e1c8', '#8a6a4a'].forEach((c, k) => {
    const roll = mesh(rack, new THREE.CylinderGeometry(0.07, 0.07, 1.0, 14), toon(c), -0.6 + k * 0.3, 1.6, 0); roll.rotation.z = 0;
    const sheet = mesh(rack, new THREE.PlaneGeometry(0.24, 0.5), toon(c, { side: THREE.DoubleSide }), -0.6 + k * 0.3, 0.85, 0.08); void sheet;
  });
  rod(rack, V(-0.85, 2.15, 0.02), V(0.85, 2.15, 0.02), 0.02, toon('#8a5f3c'));
  rod(rack, V(-0.85, 2.5, 0.05), V(0.85, 2.5, 0.05), 0.015, toon('#c9ced6'));
  ['#e8473f', '#ffd447', '#ff7aa8', '#5b8def', '#ffffff', '#3fae5a'].forEach((c, k) => { const sp = mesh(rack, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), toon(c), -0.7 + k * 0.28, 2.5, 0.05); sp.rotation.z = Math.PI / 2; });
  // on the workbench: a bouquet half wrapped, scissors and a reel of ribbon
  const wb = new THREE.Group(); wb.position.set(-3.0, 0, 2.3); g.add(wb);
  mesh(wb, box(2.4, 0.06, 1.0), toon('#c9a06a'), 0, 0.9, 0);
  for (const [lx, lz] of [[-1.1, -0.42], [1.1, -0.42], [-1.1, 0.42], [1.1, 0.42]]) mesh(wb, box(0.07, 0.88, 0.07), toon('#8a5f3c'), lx, 0.44, lz);
  mesh(wb, box(2.2, 0.04, 0.85), toon('#a8784a'), 0, 0.25, 0);
  const bq = new THREE.Group(); bq.position.set(-0.3, 0.93, 0); bq.rotation.z = Math.PI / 2 - 0.25; wb.add(bq);
  mesh(bq, new THREE.ConeGeometry(0.2, 0.55, 16, 1, true), toon('#ffd6e0', { side: THREE.DoubleSide }), 0, 0.27, 0).rotation.x = Math.PI;
  for (let f = 0; f < 7; f++) { const a = f * 2.1; flower(bq, V(0, 0.05, 0), V(Math.cos(a) * 0.1, 0.55 + (f % 2) * 0.05, Math.sin(a) * 0.1), petals[f % petals.length], f % 3); }
  const bow = mesh(bq, new THREE.TorusGeometry(0.06, 0.02, 6, 12), toon('#e8473f'), 0, 0.12, 0.05); void bow;
  const sc = new THREE.Group(); sc.position.set(0.5, 0.935, 0.15); sc.rotation.y = 0.6; wb.add(sc);
  for (const s of [-1, 1]) { const bl = mesh(sc, box(0.02, 0.006, 0.16), new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 }), 0, 0, -0.08); bl.rotation.y = s * 0.12; const ring = mesh(sc, new THREE.TorusGeometry(0.03, 0.008, 6, 12), toon('#e8473f'), s * 0.03, 0, 0.04); ring.rotation.x = Math.PI / 2; }
  const reel = mesh(wb, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), toon('#ffd447'), 0.85, 0.955, -0.2); void reel;
  r.seg(-4.1, 2.3, -1.9, 2.3, 0.6);
  // a shelf of little potted succulents on the right wall
  const sh = new THREE.Group(); sh.position.set(W / 2 - 0.25, 0, -1.2); sh.rotation.y = -Math.PI / 2; g.add(sh); r.decor(walls.right, sh);
  for (const y of [1.2, 1.7]) {
    mesh(sh, box(1.8, 0.04, 0.3), toon('#c9a06a'), 0, y, 0);
    for (let k = 0; k < 5; k++) {
      const p = new THREE.Group(); p.position.set(-0.7 + k * 0.35, y + 0.02, 0); sh.add(p);
      mesh(p, new THREE.CylinderGeometry(0.07, 0.055, 0.1, 12), toon(['#f4efe6', '#b76a4a', '#7fa7c4'][k % 3]), 0, 0.05, 0);
      for (let l = 0; l < 6; l++) { const lf = mesh(p, new THREE.SphereGeometry(0.035, 8, 6), toon(['#7fb88a', '#9cc59a', '#6aa67a'][l % 3]), Math.cos(l) * 0.035, 0.12 + (l % 2) * 0.02, Math.sin(l) * 0.035); lf.scale.set(0.6, 1.2, 0.6); lf.rotation.set(Math.sin(l) * 0.5, 0, Math.cos(l) * 0.5); }
    }
  }
  // a chalkboard sign on the counter end
  const cb = board(['玫瑰 ・ 鬱金香', '向日葵 ・ 雛菊', '包花・送花'], 0.8, 0.7, '#2f3a2f', '#fff6df', { chalk: true, title: '今日花材', border: '#8a5f3c' });
  cb.position.set(-1.6, 1.42, cz + 0.42); g.add(cb);
}

/** furnish one shop's room */
export function furnish(r: Room) {
  common(r);
  if (r.id === 'store') store(r);
  else if (r.id === 'breakfast') breakfast(r);
  else if (r.id === 'bakery') bakery(r);
  else if (r.id === 'florist') florist(r);
  else if (r.id === 'broker') broker(r);
}


// ---- 小雞證券 ----

/** the brokerage's world clocks: their hands, kept to the time in each city */
const worldClocks: { hr: THREE.Object3D; mn: THREE.Object3D; tz: number }[] = [];
export function tickClocks(nowSec: number) {
  for (const c of worldClocks) {
    const t = nowSec / 3600 + c.tz, h = ((t % 12) + 12) % 12, m = ((t * 60) % 60 + 60) % 60;
    c.hr.rotation.z = -(h / 12) * Math.PI * 2; c.mn.rotation.z = -(m / 60) * Math.PI * 2;
  }
}
/** a canvas for printed things: f draws on it */
function printed(w: number, h: number, px: number, f: (g: CanvasRenderingContext2D, W: number, H: number) => void, m: 'basic' | 'lambert' = 'lambert') {
  px = Math.min(2048 / Math.max(w, h), Math.max(px, 1100)); // sharp enough to read up close
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
  f(c.getContext('2d')!, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m === 'basic' ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t }));
}
/** a snake plant (虎尾蘭) in a ceramic pot: upright blades banded in two greens with yellow edges */
function snakePlant(scale = 1) {
  const g = new THREE.Group();
  const potM = toon('#ece6dc');
  mesh(g, new THREE.CylinderGeometry(0.2, 0.15, 0.42, 20), potM, 0, 0.21, 0);
  mesh(g, new THREE.TorusGeometry(0.2, 0.022, 8, 24), potM, 0, 0.42, 0).rotation.x = Math.PI / 2;
  mesh(g, new THREE.CircleGeometry(0.19, 20), toon('#4a3626'), 0, 0.4, 0).rotation.x = -Math.PI / 2;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#2f6a35'; x.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 14) { x.fillStyle = 'rgba(160,200,140,.35)'; x.beginPath(); x.moveTo(6, y); for (let k = 0; k <= 8; k++) x.lineTo(6 + k * 6.5, y + Math.sin(k * 1.3 + y) * 3); x.lineTo(58, y + 5); x.lineTo(6, y + 5); x.fill(); }
  x.fillStyle = '#d9c95a'; x.fillRect(0, 0, 6, 256); x.fillRect(58, 0, 6, 256);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const leafM = new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide });
  for (let k = 0; k < 9; k++) {
    const hgt = 0.6 + ((k * 37) % 10) * 0.045, wid = 0.075 + (k % 3) * 0.012;
    const sh = new THREE.Shape(); sh.moveTo(-wid / 2, 0); sh.quadraticCurveTo(-wid * 0.62, hgt * 0.6, 0, hgt); sh.quadraticCurveTo(wid * 0.62, hgt * 0.6, wid / 2, 0); sh.lineTo(-wid / 2, 0);
    const geo = new THREE.ShapeGeometry(sh, 6), uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + wid / 2) / wid, pos.getY(i) / hgt);
    const a = (k / 9) * Math.PI * 2 + k * 0.4, rr = 0.03 + (k % 3) * 0.04;
    const leaf = new THREE.Mesh(geo, leafM); leaf.position.set(Math.cos(a) * rr, 0.4, Math.sin(a) * rr); leaf.rotation.set(Math.sin(a) * 0.12, -a, Math.cos(a) * 0.12); g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}
/** an office water cooler: a 19-litre bottle upside down on a cabinet, hot and cold taps in a bay
 *  over a drip tray, lights, vents, a paper-cup holder on its side and a bin beside it */
function waterCooler() {
  const g = new THREE.Group();
  const shell = toon('#f2f3f1'), grey = toon('#9aa1a8'), dark = toon('#2b2f36');
  mesh(g, new RoundedBoxGeometry(0.34, 0.96, 0.36, 3, 0.03), shell, 0, 0.48, 0);
  mesh(g, new RoundedBoxGeometry(0.36, 0.05, 0.38, 2, 0.02), shell, 0, 0.985, 0);
  mesh(g, new THREE.CylinderGeometry(0.1, 0.11, 0.05, 20), grey, 0, 1.03, 0);
  // the bottle: ridged blue plastic, the water in it, its neck down in the collar
  const bottle = new THREE.MeshPhongMaterial({ color: '#9fd0ee', transparent: true, opacity: 0.5, shininess: 110, specular: '#ffffff' });
  mesh(g, new THREE.CylinderGeometry(0.034, 0.034, 0.07, 14), bottle, 0, 1.075, 0);
  mesh(g, new THREE.CylinderGeometry(0.13, 0.04, 0.09, 24), bottle, 0, 1.15, 0);
  mesh(g, new THREE.CylinderGeometry(0.135, 0.13, 0.36, 24, 1, true), bottle, 0, 1.375, 0);
  mesh(g, new THREE.SphereGeometry(0.135, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), bottle, 0, 1.555, 0).scale.y = 0.35;
  for (const y of [1.27, 1.375, 1.48]) mesh(g, new THREE.TorusGeometry(0.136, 0.008, 6, 28), bottle, 0, y, 0).rotation.x = Math.PI / 2;
  mesh(g, new THREE.CylinderGeometry(0.124, 0.124, 0.3, 24), new THREE.MeshPhongMaterial({ color: '#4fa7de', transparent: true, opacity: 0.45, shininess: 80 }), 0, 1.33, 0);
  // the bay: a dark recess with the drip tray at its foot (a grille over it), two taps over it
  mesh(g, box(0.26, 0.24, 0.02), dark, 0, 0.8, 0.172);
  mesh(g, box(0.22, 0.025, 0.08), grey, 0, 0.69, 0.2);
  for (let k = 0; k < 6; k++) mesh(g, box(0.008, 0.004, 0.07), dark, -0.09 + k * 0.036, 0.704, 0.2);
  for (const [c, x] of [['#d93a32', -0.06], ['#2f7fd3', 0.06]] as const) {
    mesh(g, new RoundedBoxGeometry(0.05, 0.05, 0.05, 2, 0.01), toon(c), x, 0.88, 0.19);
    mesh(g, box(0.02, 0.035, 0.03), toon(c), x, 0.85, 0.2);
    mesh(g, new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: c }), x, 0.95, 0.182);
  }
  const lbl = printed(0.24, 0.07, 400, (x, W, H) => { x.fillStyle = '#f2f3f1'; x.fillRect(0, 0, W, H); x.font = `800 ${H * 0.55}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#d93a32'; x.fillText('熱', W * 0.25, H / 2); x.fillStyle = '#2f7fd3'; x.fillText('冰', W * 0.75, H / 2); });
  lbl.position.set(0, 0.6, 0.181); g.add(lbl);
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) mesh(g, box(0.004, 0.012, 0.2), dark, s * 0.171, 0.12 + k * 0.03, 0);
  // the paper-cup holder on its side, and the bin
  mesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.34, 16, 1, true), new THREE.MeshPhongMaterial({ color: '#dfe9f0', transparent: true, opacity: 0.6, side: THREE.DoubleSide }), 0.215, 0.82, 0.05);
  for (let k = 0; k < 6; k++) mesh(g, new THREE.CylinderGeometry(0.04, 0.03, 0.07, 14, 1, true), toon('#ffffff', { side: THREE.DoubleSide }), 0.215, 0.68 + k * 0.035, 0.05);
  mesh(g, box(0.03, 0.06, 0.03), grey, 0.185, 0.95, 0.05);
  const bin = mesh(g, new THREE.CylinderGeometry(0.13, 0.11, 0.34, 18), toon('#7e8790'), 0.42, 0.17, 0.0); void bin;
  mesh(g, new THREE.CylinderGeometry(0.135, 0.135, 0.025, 18), toon('#5c646c'), 0.42, 0.35, 0.0);
  return g;
}

/**
 * 小雞證券: a brokerage branch like the ones on any Taiwanese street (a 號子). A wall-wide electronic
 * quote board on the left with two rows of plastic chairs facing it; at the back, the counter with
 * its numbered windows and the queue display, the name, the index and a cork notice board; along the
 * right wall the trading terminals between privacy panels, under a row of world clocks; a ticket
 * machine and snake plants by the way in, a leaflet stand and a water cooler. The screens are
 * painted by the stock module as prices move.
 */
function broker(r: Room) {
  const { g, W, D, walls } = r;
  const counterG = counter(r, '#8a1f2a', '#f2efe8', false);
  const steel = toon('#3a3f4a'), frameM = toon('#1c1f25'), wood = toon('#b98a5c'), alu = toon('#c9ced6');
  // ---- the left wall: the quote board, its title painted on the LED itself ----
  const bw = 9.4, bh = 2.3, by = 2.3;
  const frame = mesh(g, box(0.16, bh + 0.24, bw + 0.24), frameM, -W / 2 + 0.08, by, 0); r.decor(walls.left, frame);
  const face = ledPanel('hall', bw, bh, 170); face.rotation.y = Math.PI / 2; face.position.set(-W / 2 + 0.17, by, 0); g.add(face); r.decor(walls.left, face);
  for (const z of [-bw / 2 + 0.6, bw / 2 - 0.6]) { const br = mesh(g, box(0.3, 0.08, 0.08), steel, -W / 2 + 0.15, by - bh / 2 - 0.16, z); r.decor(walls.left, br); }
  // the chairs facing it: blue shells on a steel beam, four to a row, as in a waiting hall
  const seatM = toon('#3b6fd8');
  for (const x of [...new Set(BROKER_CHAIRS.map(([cx]) => cx))]) {
    const zs = BROKER_CHAIRS.filter(([cx]) => cx === x).map(([, z]) => z), z0 = Math.min(...zs), z1 = Math.max(...zs);
    mesh(g, box(0.07, 0.06, z1 - z0 + 0.55), steel, x + 0.05, 0.36, (z0 + z1) / 2); // the beam
    for (const z of [z0 - 0.15, z1 + 0.15]) { rod(g, V(x + 0.05, 0.34, z), V(x - 0.15, 0.0, z), 0.02, steel); rod(g, V(x + 0.05, 0.34, z), V(x + 0.25, 0.0, z), 0.02, steel); mesh(g, box(0.48, 0.02, 0.06), steel, x + 0.05, 0.01, z); }
    for (const z of zs) {
      const c = new THREE.Group(); c.position.set(x, 0, z); g.add(c);
      mesh(c, new RoundedBoxGeometry(0.46, 0.05, 0.44, 2, 0.02), seatM, 0, 0.45, 0);
      const back = mesh(c, new RoundedBoxGeometry(0.05, 0.42, 0.44, 2, 0.02), seatM, 0.22, 0.7, 0); back.rotation.z = -0.12;
      rod(c, V(0.05, 0.39, 0), V(0.05, 0.43, 0), 0.03, steel);
      rod(c, V(0.2, 0.46, 0), V(0.23, 0.52, 0), 0.015, steel);
    }
  }
  // a leaflet stand by the board: a wire frame on an A-frame, brochures in clear pockets
  { const st = new THREE.Group(); st.position.set(-W / 2 + 0.75, 0, D / 2 - 2.3); st.rotation.y = Math.PI / 2; g.add(st);
    for (const sx of [-0.28, 0.28]) { rod(st, V(sx, 0, 0), V(sx, 1.35, 0.02), 0.012, alu); rod(st, V(sx, 1.25, 0.02), V(sx, 0, -0.35), 0.01, alu); }
    const covers: [string, string][] = [['台股入門', '#c8323a'], ['ETF 是什麼', '#2f7fd3'], ['零股怎麼買', '#3fae5a'], ['開戶須知', '#e8a13f'], ['防詐騙', '#7a4fc9'], ['小雞月報', '#d9a43a']];
    covers.forEach(([t, c], k) => {
      const y = 0.45 + Math.floor(k / 2) * 0.36, x = k % 2 ? 0.13 : -0.13;
      mesh(st, box(0.25, 0.2, 0.03), new THREE.MeshPhongMaterial({ color: '#e6eef4', transparent: true, opacity: 0.4 }), x, y, 0.04);
      const bk = printed(0.21, 0.28, 400, (x2, W2, H2) => { x2.fillStyle = '#fbfaf6'; x2.fillRect(0, 0, W2, H2); x2.fillStyle = c; x2.fillRect(0, 0, W2, H2 * 0.38); x2.fillStyle = '#ffffff'; x2.font = `900 ${H2 * 0.12}px ${FONT}`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(t, W2 / 2, H2 * 0.2, W2 - 8); x2.fillStyle = '#c9c4ba'; for (let l = 0; l < 6; l++) x2.fillRect(10, H2 * 0.48 + l * H2 * 0.08, W2 - 20, 3); });
      bk.position.set(x, y + 0.05, 0.03); st.add(bk);
    });
    r.solid(-W / 2 + 0.75, D / 2 - 2.3, 0.4); }
  // ---- the back wall ----
  // the queue display over the counter's left window: who's next, and which window
  const queue = printed(1.2, 0.56, 300, (x, W2, H2) => { x.fillStyle = '#0a0c10'; x.fillRect(0, 0, W2, H2); x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#ff4a3a'; x.font = `900 ${H2 * 0.4}px ${FONT}`; x.fillText('請 0023 號', W2 / 2, H2 * 0.34, W2 - 24); x.fillStyle = '#ffb02e'; x.font = `800 ${H2 * 0.24}px ${FONT}`; x.fillText('→ 1 號櫃台', W2 / 2, H2 * 0.76, W2 - 24); }, 'basic');
  queue.position.set(-1.3, 2.4, -D / 2 + 0.06); g.add(queue); r.decor(walls.back, queue);
  const qf = mesh(g, box(1.32, 0.68, 0.06), frameM, -1.3, 2.4, -D / 2 + 0.02); r.decor(walls.back, qf);
  // the index and the time, right of the counter (in front of its frame, not inside it)
  const idf = mesh(g, box(3.16, 0.96, 0.06), frameM, W / 2 - 2.4, 3.1, -D / 2 + 0.02); r.decor(walls.back, idf);
  const idx = ledPanel('index', 3.0, 0.8, 170); idx.position.set(W / 2 - 2.4, 3.1, -D / 2 + 0.06); g.add(idx); r.decor(walls.back, idx);
  // a cork notice board with notices pinned to it, left of the counter
  { const nb = new THREE.Group(); nb.position.set(-5.2, 1.45, -D / 2 + 0.03); g.add(nb); r.decor(walls.back, nb);
    mesh(nb, box(1.9, 1.2, 0.04), wood, 0, 0, 0);
    const cork = printed(1.78, 1.08, 200, (x, W2, H2) => { x.fillStyle = '#b98a58'; x.fillRect(0, 0, W2, H2); for (let k = 0; k < 2600; k++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(90,55,25,.25)' : 'rgba(240,210,160,.2)'; x.fillRect(Math.random() * W2, Math.random() * H2, 2, 2); } });
    cork.position.z = 0.022; nb.add(cork);
    const notes: [string, string[], number, number, number][] = [
      ['交易時間', ['週一至週五', '09:00–13:30'], -0.55, 0.18, 0.05], ['防詐騙提醒', ['不要把密碼', '告訴任何人'], 0.05, 0.2, -0.04],
      ['本週公告', ['零股交易', '歡迎多利用'], 0.6, 0.16, 0.06], ['手續費', ['0.1425%', '最低 20 元'], -0.3, -0.3, -0.05], ['小雞證券', ['服務專線', '0800-123-456'], 0.38, -0.28, 0.03],
    ];
    for (const [t, lines, nx, ny, rot] of notes) {
      const pp = printed(0.42, 0.42, 300, (x, W2, H2) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#c8323a'; x.fillRect(0, 0, W2, H2 * 0.22); x.fillStyle = '#ffffff'; x.font = `800 ${H2 * 0.13}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, W2 / 2, H2 * 0.11); x.fillStyle = '#3b2a20'; x.font = `700 ${H2 * 0.12}px ${FONT}`; lines.forEach((l, k) => x.fillText(l, W2 / 2, H2 * (0.42 + k * 0.2))); });
      pp.position.set(nx, ny, 0.03); pp.rotation.z = rot; nb.add(pp);
      mesh(nb, new THREE.SphereGeometry(0.018, 8, 6), toon(['#e8473f', '#ffd447', '#3b6fd8', '#3fae5a'][Math.abs(Math.round(nx * 10)) % 4]), nx, ny + 0.17, 0.045);
    }
  }
  // the counter's two windows: numbered stands on its top
  for (const [n, x, t] of [[1, -1.25, '開戶・查詢'], [2, 1.25, '交易・領款']] as const) {
    // an acrylic stand: the number in a red disc, the service beside it
    const st = printed(0.56, 0.2, 1400, (c, W2, H2) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#c8323a'; c.beginPath(); c.arc(H2 * 0.55, H2 / 2, H2 * 0.36, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffffff'; c.font = `900 ${H2 * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), H2 * 0.55, H2 * 0.53); c.fillStyle = '#3b2a20'; c.font = `800 ${H2 * 0.34}px ${FONT}`; c.textAlign = 'left'; c.fillText(t, H2 * 1.08, H2 / 2, W2 - H2 * 1.08 - 10); });
    st.position.set(x, 1.2, 0.37); st.rotation.x = -0.22; counterG.add(st);
    mesh(counterG, box(0.6, 0.24, 0.006), new THREE.MeshPhongMaterial({ color: '#eef4f8', transparent: true, opacity: 0.3, shininess: 90 }), x, 1.2, 0.36).rotation.x = -0.22;
    mesh(counterG, new RoundedBoxGeometry(0.4, 0.02, 0.1, 2, 0.008), alu, x, 1.07, 0.32);
  }
  // on the counter: the broker's screen (its back to you), a signature pad and stylus, a pen on a
  // chain in its stand, a leaflet holder and a bell to ring
  { const sm = new THREE.Group(); sm.position.set(-0.55, 1.06, -0.15); sm.rotation.y = 0.35; counterG.add(sm); // beside the broker, not in front
    mesh(sm, new THREE.CylinderGeometry(0.09, 0.1, 0.012, 20), steel, 0, 0.006, 0).scale.set(1.3, 1, 1);
    rod(sm, V(0, 0.01, 0.03), V(0, 0.2, 0.05), 0.016, steel);
    mesh(sm, new RoundedBoxGeometry(0.5, 0.3, 0.03, 2, 0.008), frameM, 0, 0.3, 0.05);
    for (let k = 0; k < 4; k++) mesh(sm, box(0.3, 0.008, 0.004), steel, 0, 0.22 + k * 0.03, 0.068); // vents on its back
    const logo = printed(0.12, 0.03, 1400, (c, W2, H2) => { c.fillStyle = '#1c1f25'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#9aa1a8'; c.font = `800 ${H2 * 0.7}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CHICK', W2 / 2, H2 / 2); }); logo.position.set(0, 0.4, 0.066); sm.add(logo); }
  { const sp = new THREE.Group(); sp.position.set(0.15, 1.06, 0.25); counterG.add(sp);
    mesh(sp, new RoundedBoxGeometry(0.26, 0.018, 0.17, 2, 0.008), frameM, 0, 0.009, 0);
    mesh(sp, box(0.2, 0.002, 0.11), new THREE.MeshPhongMaterial({ color: '#2a3442', shininess: 90 }), 0, 0.019, 0);
    const sty = rod(sp, V(0.15, 0.02, -0.06), V(0.15, 0.02, 0.07), 0.006, steel); void sty;
    rod(sp, V(0.15, 0.02, -0.06), V(0.13, 0.019, -0.09), 0.002, steel); }
  { const pen = new THREE.Group(); pen.position.set(-0.9, 1.06, 0.3); counterG.add(pen);
    mesh(pen, new THREE.CylinderGeometry(0.035, 0.04, 0.015, 16), alu, 0, 0.008, 0);
    rod(pen, V(0, 0.015, 0), V(0.0, 0.13, -0.04), 0.006, toon('#2f5fbf'));
    for (let k = 0; k < 6; k++) mesh(pen, new THREE.TorusGeometry(0.006, 0.0015, 4, 8), alu, 0.012, 0.02 + k * 0.004, 0.012 + k * 0.01).rotation.y = k * 0.8; }
  { const lh = new THREE.Group(); lh.position.set(1.75, 1.06, 0.15); lh.rotation.y = -0.2; counterG.add(lh);
    mesh(lh, box(0.22, 0.2, 0.06), new THREE.MeshPhongMaterial({ color: '#eef4f8', transparent: true, opacity: 0.35, shininess: 90 }), 0, 0.1, 0);
    const lf = printed(0.2, 0.26, 1100, (c, W2, H2) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#c8323a'; c.fillRect(0, 0, W2, H2 * 0.32); c.fillStyle = '#ffffff'; c.font = `900 ${H2 * 0.11}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('開戶說明', W2 / 2, H2 * 0.16, W2 - 16); c.fillStyle = '#c9c4ba'; for (let l = 0; l < 6; l++) c.fillRect(16, H2 * 0.42 + l * H2 * 0.08, W2 - 32, H2 * 0.02); });
    lf.position.set(0, 0.15, 0.01); lh.add(lf); }
  { const bell = new THREE.Group(); bell.position.set(-1.75, 1.06, 0.25); counterG.add(bell);
    mesh(bell, new THREE.CylinderGeometry(0.05, 0.055, 0.015, 18), toon('#2b2d33'), 0, 0.008, 0);
    mesh(bell, new THREE.SphereGeometry(0.045, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#d9dde2', shininess: 120 }), 0, 0.016, 0);
    rod(bell, V(0, 0.06, 0), V(0, 0.075, 0), 0.006, steel); mesh(bell, new THREE.SphereGeometry(0.009, 8, 6), steel, 0, 0.078, 0); }
  // the staff's side: a raised floor behind the counter, so the broker stands at the right height
  mesh(g, new RoundedBoxGeometry(5.0, 0.36, 1.5, 2, 0.03), toon('#b9a48a'), 0, 0.18, r.cz - 1.05);
  mesh(g, box(5.0, 0.02, 1.5), new THREE.MeshLambertMaterial({ map: tex('tex-wood', 3, 1), color: '#d9b48a' }), 0, 0.37, r.cz - 1.05);
  // the water cooler in the back corner, under the index
  const wc = waterCooler(); wc.position.set(W / 2 - 0.55, 0, -D / 2 + 0.45); wc.rotation.y = -0.25; g.add(wc);
  r.solid(W / 2 - 0.55, -D / 2 + 0.45, 0.42);
  // ---- the right wall: world clocks over the terminals ----
  ([['台北', 8], ['東京', 9], ['倫敦', 0], ['紐約', -5]] as const).forEach(([city, tz], k) => {
    const z = -3.3 + k * 2.2, c = clock(); c.position.set(W / 2 - 0.03, 3.15, z); c.rotation.y = -Math.PI / 2; g.add(c); r.decor(walls.right, c);
    const hands = c.children.filter((o) => (o as THREE.Mesh).geometry?.type === 'BoxGeometry' && (o as THREE.Mesh).geometry !== undefined).slice(-2);
    // the two hands turn about the clock's middle: hang each from a pivot there
    const hr = new THREE.Group(), mn = new THREE.Group(); hr.position.z = 0.02; mn.position.z = 0.022; c.add(hr, mn);
    const [hh, mm] = hands; c.remove(hh, mm); hh.position.set(0, 0.05, 0); hh.rotation.z = 0; mm.position.set(0, 0.075, 0); mm.rotation.z = 0; hr.add(hh); mn.add(mm);
    worldClocks.push({ hr, mn, tz });
    const lb = printed(0.5, 0.14, 300, (x, W2, H2) => { x.fillStyle = '#1f2430'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#f2c75c'; x.font = `800 ${H2 * 0.62}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(city, W2 / 2, H2 / 2); });
    lb.position.set(W / 2 - 0.025, 2.78, z); lb.rotation.y = -Math.PI / 2; g.add(lb); r.decor(walls.right, lb);
  });
  // the terminals: a desk each between frosted privacy panels, a screen on a stand, a keyboard with
  // its keys, a mouse on a pad, a nameplate
  // the terminals, each on its own desk (x toward the wall, you stand on the -x side): a thin-bezel
  // monitor on an angled stand with an oval foot, a keyboard of real keys, a mouse with its wheel on a
  // pad with a wrist rest, the PC tower under the desk, the cable down through a grommet, a desk phone,
  // a pen cup and a notepad, and a nameplate on the desk's edge
  const keyM = toon('#3a3e46'), caseM = toon('#22252b'), padM = toon('#1f3a5f'), white = toon('#f4f5f6');
  const keyGeo = new RoundedBoxGeometry(0.017, 0.009, 0.017, 1, 0.003);
  BROKER_TERMINALS.forEach((z, k) => {
    const d = new THREE.Group(); d.position.set(W / 2 - 0.65, 0, z); g.add(d);
    // the desk
    mesh(d, new RoundedBoxGeometry(0.75, 0.04, 1.3, 2, 0.012), wood, 0, 0.755, 0);
    mesh(d, box(0.76, 0.012, 1.31), toon('#8a6440'), 0, 0.73, 0); // its edge band
    for (const [lx, lz] of [[-0.32, -0.6], [-0.32, 0.6], [0.32, -0.6], [0.32, 0.6]]) { mesh(d, box(0.045, 0.73, 0.045), steel, lx, 0.365, lz); mesh(d, box(0.06, 0.015, 0.06), toon('#2b2d33'), lx, 0.008, lz); }
    mesh(d, box(0.02, 0.42, 1.2), steel, 0.34, 0.5, 0);
    mesh(d, new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16), toon('#2b2d33'), 0.25, 0.776, 0.45);
    // the monitor: an oval foot, a stand rising to a hinge, the case, the screen inset in a thin bezel
    mesh(d, new THREE.CylinderGeometry(0.1, 0.11, 0.012, 24), caseM, 0.17, 0.781, 0).scale.set(0.8, 1, 1.3);
    const neck = mesh(d, new RoundedBoxGeometry(0.03, 0.3, 0.07, 2, 0.01), caseM, 0.19, 0.93, 0); neck.rotation.z = 0.18;
    const mon = new THREE.Group(); mon.position.set(0.1, 1.2, 0); mon.rotation.z = -0.06; d.add(mon);
    mesh(mon, new RoundedBoxGeometry(0.035, 0.4, 0.66, 2, 0.008), caseM, 0, 0, 0);
    mesh(mon, new RoundedBoxGeometry(0.05, 0.2, 0.3, 2, 0.02), caseM, 0.03, 0, 0); // the bulge at the back
    for (let v = 0; v < 5; v++) mesh(mon, box(0.004, 0.006, 0.22), toon('#3a3e46'), 0.056, 0.06 - v * 0.025, 0);
    const scr = ledPanel('terminal', 0.63, 0.355, 1000); scr.rotation.y = -Math.PI / 2; scr.position.set(-0.0185, 0.012, 0); mon.add(scr);
    const logo = printed(0.07, 0.016, 2000, (c, W2, H2) => { c.fillStyle = '#22252b'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#b8bec6'; c.font = `800 ${H2 * 0.75}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CHICK', W2 / 2, H2 / 2); });
    logo.rotation.y = -Math.PI / 2; logo.position.set(-0.0182, -0.188, 0); mon.add(logo);
    mesh(mon, new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: '#4cd964' }), -0.018, -0.188, 0.3);
    // the cable from its back, down through the grommet
    const cable = new THREE.CatmullRomCurve3([V(0.16, 1.1, 0.05), V(0.24, 0.95, 0.2), V(0.25, 0.8, 0.42), V(0.25, 0.77, 0.45)]);
    d.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 16, 0.005, 5), toon('#1c1f25')));
    // the keyboard: a case tilted up at the back, five rows of keys and a space bar
    const kb = new THREE.Group(); kb.position.set(-0.19, 0.78, 0); kb.rotation.z = -0.05; d.add(kb);
    mesh(kb, new RoundedBoxGeometry(0.15, 0.016, 0.44, 2, 0.006), caseM, 0, 0.008, 0);
    const keys = new THREE.InstancedMesh(keyGeo, keyM, 5 * 20 + 1), m4 = new THREE.Matrix4();
    let n = 0;
    for (let row = 0; row < 5; row++) for (let c = 0; c < 20; c++) {
      if (row === 0 && c > 4 && c < 15) continue; // the space bar's row
      m4.makeTranslation(-0.055 + row * 0.027, 0.02, -0.2 + c * 0.021); keys.setMatrixAt(n++, m4);
    }
    m4.compose(V(-0.055, 0.02, 0), new THREE.Quaternion(), V(1, 1, 11)); keys.setMatrixAt(n++, m4);
    keys.count = n; kb.add(keys);
    // the mouse on its pad, with a wrist rest
    mesh(d, new RoundedBoxGeometry(0.22, 0.004, 0.24, 2, 0.002), padM, -0.18, 0.777, 0.42);
    mesh(d, new THREE.CapsuleGeometry(0.018, 0.17, 4, 10), toon('#14263f'), -0.27, 0.792, 0.42).rotation.x = Math.PI / 2;
    const mouse = new THREE.Group(); mouse.position.set(-0.16, 0.779, 0.42); d.add(mouse);
    const mb = mesh(mouse, new THREE.SphereGeometry(0.03, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, 0, 0); mb.scale.set(1.6, 0.55, 1.0);
    mesh(mouse, box(0.03, 0.002, 0.002), toon('#9aa1a8'), 0.022, 0.016, 0);
    mesh(mouse, new THREE.CylinderGeometry(0.005, 0.005, 0.004, 10), toon('#3a3e46'), 0.02, 0.017, 0).rotation.x = Math.PI / 2;
    // the PC tower under the desk: vents, a lit power button, the ports
    const pc = new THREE.Group(); pc.position.set(0.1, 0, 0.42); d.add(pc);
    mesh(pc, new RoundedBoxGeometry(0.42, 0.44, 0.2, 2, 0.01), caseM, 0, 0.23, 0);
    for (let v = 0; v < 8; v++) mesh(pc, box(0.002, 0.012, 0.15), toon('#3a3e46'), -0.211, 0.12 + v * 0.03, 0);
    mesh(pc, new THREE.TorusGeometry(0.012, 0.0025, 6, 14), new THREE.MeshBasicMaterial({ color: '#3fa9ff' }), -0.211, 0.41, 0).rotation.y = Math.PI / 2;
    for (const pz of [-0.04, -0.015]) mesh(pc, box(0.002, 0.006, 0.014), toon('#0d0f12'), -0.211, 0.38, pz);
    // a desk phone, a pen cup, a notepad
    const ph = new THREE.Group(); ph.position.set(-0.06, 0.775, -0.45); ph.rotation.y = 0.3; d.add(ph);
    mesh(ph, new RoundedBoxGeometry(0.16, 0.04, 0.19, 2, 0.01), toon('#2b2d33'), 0, 0.02, 0);
    mesh(ph, new THREE.CapsuleGeometry(0.016, 0.13, 4, 10), toon('#2b2d33'), 0.05, 0.05, 0).rotation.x = Math.PI / 2;
    const pad = printed(0.08, 0.08, 1500, (c, W2, H2) => { c.fillStyle = '#1c1f25'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#c9ced6'; for (let a = 0; a < 3; a++) for (let b2 = 0; b2 < 4; b2++) { c.beginPath(); c.arc(W2 * (0.25 + a * 0.25), H2 * (0.2 + b2 * 0.2), W2 * 0.07, 0, Math.PI * 2); c.fill(); } });
    pad.rotation.x = -Math.PI / 2; pad.position.set(-0.035, 0.041, 0); ph.add(pad);
    const cup = new THREE.Group(); cup.position.set(0.22, 0.775, -0.52); d.add(cup);
    mesh(cup, new THREE.CylinderGeometry(0.035, 0.032, 0.1, 16, 1, true), toon('#5a6472', { side: THREE.DoubleSide }), 0, 0.05, 0);
    mesh(cup, new THREE.CircleGeometry(0.032, 16), toon('#5a6472'), 0, 0.002, 0).rotation.x = -Math.PI / 2;
    (['#2f5fbf', '#c8323a', '#2b2d33'] as const).forEach((pc2, q) => { const pn = rod(cup, V(-0.012 + q * 0.012, 0.02, 0.005 * q), V(-0.02 + q * 0.018, 0.15, -0.01 + q * 0.01), 0.004, toon(pc2)); void pn; });
    const note = printed(0.1, 0.13, 1500, (c, W2, H2) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#9ec4e8'; for (let l = 1; l < 9; l++) c.fillRect(0, H2 * l / 9, W2, H2 * 0.008); c.fillStyle = '#c8323a'; c.fillRect(W2 * 0.12, 0, W2 * 0.01, H2); c.fillStyle = '#3b2a20'; c.font = `700 ${H2 * 0.08}px ${FONT}`; c.fillText('2330 觀察', W2 * 0.17, H2 * 0.16); });
    note.rotation.set(-Math.PI / 2, 0, 0.25); note.position.set(-0.22, 0.778, -0.32); d.add(note);
    mesh(d, box(0.13, 0.004, 0.105), toon('#fffdf4'), -0.22, 0.776, -0.32).rotation.y = 0.25;
    // the nameplate on the desk's edge
    const np = printed(0.34, 0.08, 1600, (x, W2, H2) => { x.fillStyle = '#1f2430'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#f2c75c'; x.font = `800 ${H2 * 0.62}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`看盤電腦 ${k + 1}`, W2 / 2, H2 / 2, W2 - 20); });
    np.position.set(-0.382, 0.69, 0); np.rotation.y = -Math.PI / 2; d.add(np);
    r.seg(W / 2 - 0.65, z - 0.65, W / 2 - 0.65, z + 0.65, 0.45);
  });
  for (const z of [-1.3, 1.3]) { // privacy panels between the desks
    const pz = mesh(g, box(0.9, 1.4, 0.03), new THREE.MeshPhongMaterial({ color: '#dfe7ee', transparent: true, opacity: 0.7, shininess: 40 }), W / 2 - 0.6, 0.85, z); void pz;
    for (const y of [0.15, 1.55]) mesh(g, box(0.92, 0.04, 0.05), alu, W / 2 - 0.6, y, z);
    for (const x of [W / 2 - 1.05, W / 2 - 0.15]) mesh(g, box(0.04, 1.44, 0.05), alu, x, 0.85, z);
  }
  // ---- the shopfront from inside: the windows either side of the way out (the daylight planes the
  // room has) get aluminium frames and mullions, a sill, a frosted band with the name and what's
  // offered across them, and the glass doors a frame, push bars and their PUSH decal ----
  const FZ = D / 2 - 0.02, ww = W / 2 - 2.6, wy = 1.9, wh = 1.6;
  for (const sx of [-1, 1]) {
    const cx = sx * (W / 4 + 0.65);
    for (const [x, y, w2, h2] of [[cx, wy + wh / 2, ww + 0.12, 0.07], [cx, wy - wh / 2, ww + 0.12, 0.07], [cx - ww / 2, wy, 0.07, wh], [cx + ww / 2, wy, 0.07, wh]] as const) { const fr = mesh(g, box(w2, h2, 0.06), alu, x, y, FZ); r.decor(walls.front, fr); }
    for (let k = 1; k < 4; k++) { const mu = mesh(g, box(0.05, wh, 0.05), alu, cx - ww / 2 + (k * ww) / 4, wy, FZ - 0.005); r.decor(walls.front, mu); }
    const sill = mesh(g, box(ww + 0.25, 0.05, 0.22), toon('#d8d3cb'), cx, wy - wh / 2 - 0.05, FZ - 0.1); r.decor(walls.front, sill);
    const band = printed(ww, 0.26, 700, (c, W2, H2) => {
      c.fillStyle = 'rgba(244,246,248,.92)'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#c8323a'; c.fillRect(0, 0, W2, H2 * 0.1); c.fillRect(0, H2 * 0.9, W2, H2 * 0.1);
      c.fillStyle = '#8a1f2a'; c.font = `900 ${H2 * 0.45}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sx < 0 ? '小雞證券 CHICK SEC.' : '台股・ETF・零股', W2 / 2, H2 * 0.52, W2 * 0.8);
    });
    band.material = new THREE.MeshBasicMaterial({ map: (band.material as THREE.MeshLambertMaterial).map, transparent: true });
    band.position.set(cx, wy - 0.15, FZ - 0.07); // just in front of the mullions so none crosses the words band.rotation.y = Math.PI; g.add(band); r.decor(walls.front, band);
  }
  for (const [x, y, w2, h2] of [[0, 2.72, 2.56, 0.08], [-1.24, 1.36, 0.08, 2.72], [1.24, 1.36, 0.08, 2.72]] as const) { const fr = mesh(g, box(w2, h2, 0.07), alu, x, y, FZ); r.decor(walls.front, fr); }
  for (const sx of [-1, 1]) {
    const bar = rod(g, V(sx * 0.12, 0.95, FZ - 0.08), V(sx * 0.12, 1.35, FZ - 0.08), 0.014, alu); r.decor(walls.front, bar);
    for (const y of [0.97, 1.33]) { const st = mesh(g, box(0.02, 0.02, 0.07), alu, sx * 0.12, y, FZ - 0.045); r.decor(walls.front, st); }
    const push = printed(0.22, 0.12, 1400, (c, W2, H2) => { c.clearRect(0, 0, W2, H2); c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#3b2a20'; c.font = `900 ${H2 * 0.42}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('推 PUSH', W2 / 2, H2 / 2, W2 - 10); });
    push.position.set(sx * 0.6, 1.5, FZ - 0.025); push.rotation.y = Math.PI; g.add(push); r.decor(walls.front, push);
  }
  // ---- by the way in: a ticket machine, snake plants either side ----
  { const tm = new THREE.Group(); tm.position.set(2.3, 0, D / 2 - 1.9); tm.rotation.y = -0.4; g.add(tm);
    mesh(tm, new RoundedBoxGeometry(0.42, 1.05, 0.34, 2, 0.03), toon('#c8323a'), 0, 0.525, 0);
    const top = mesh(tm, new RoundedBoxGeometry(0.42, 0.06, 0.4, 2, 0.02), toon('#2b2f36'), 0, 1.08, 0.02); top.rotation.x = 0.35;
    const sc = printed(0.32, 0.24, 400, (x, W2, H2) => { x.fillStyle = '#0d2a4a'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#ffffff'; x.font = `800 ${H2 * 0.16}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('請選擇服務', W2 / 2, H2 * 0.18); [['開戶・查詢', '#2f7fd3'], ['交易・領款', '#3fae5a']].forEach(([t, c], i) => { x.fillStyle = c; x.fillRect(W2 * 0.1, H2 * (0.36 + i * 0.3), W2 * 0.8, H2 * 0.22); x.fillStyle = '#ffffff'; x.fillText(t, W2 / 2, H2 * (0.47 + i * 0.3)); }); }, 'basic');
    sc.position.set(0, 1.12, 0.045); sc.rotation.x = -Math.PI / 2 + 0.35; tm.add(sc);
    const tl = printed(0.36, 0.1, 400, (x, W2, H2) => { x.fillStyle = '#c8323a'; x.fillRect(0, 0, W2, H2); x.fillStyle = '#ffffff'; x.font = `900 ${H2 * 0.62}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('取號機', W2 / 2, H2 / 2); });
    tl.position.set(0, 0.9, 0.172); tm.add(tl);
    mesh(tm, box(0.16, 0.012, 0.02), toon('#1c1f25'), 0, 0.72, 0.172);
    const tk = mesh(tm, box(0.07, 0.002, 0.06), toon('#ffffff'), 0, 0.715, 0.2); tk.rotation.x = 0.3;
    r.solid(2.3, D / 2 - 1.9, 0.35); }
  for (const x of [-W / 2 + 0.7, W / 2 - 0.7]) { const sp = snakePlant(1.15); sp.position.set(x, 0, D / 2 - 0.8); g.add(sp); r.solid(x, D / 2 - 0.8, 0.35); }
  // a notice: play money only
  const note = printed(1.4, 0.9, 1400, (c, W2, H2) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#c8323a'; c.lineWidth = H2 * 0.025; c.strokeRect(H2 * 0.03, H2 * 0.03, W2 - H2 * 0.06, H2 * 0.94);
    c.fillStyle = '#c8323a'; c.fillRect(H2 * 0.03, H2 * 0.03, W2 - H2 * 0.06, H2 * 0.2); c.fillStyle = '#ffffff'; c.font = `900 ${H2 * 0.12}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('小雞證券　公告', W2 / 2, H2 * 0.13);
    c.fillStyle = '#3b2a20'; c.font = `700 ${H2 * 0.085}px ${FONT}`; c.textAlign = 'left';
    ['・股價用前一個交易日的真實行情模擬', '・只用遊戲幣「啾幣」，不能換成真錢', '・不是投資建議，投資要分散風險喔', '・交易時間：週一到週五 09:00–13:30'].forEach((l, k) => c.fillText(l, W2 * 0.06, H2 * (0.35 + k * 0.15), W2 * 0.9));
  });
  const noteFrame = mesh(g, box(0.03, 0.94, 1.44), toon('#c9ced6'), W / 2 - 0.015, 1.55, D / 2 - 1.5); r.decor(walls.right, noteFrame);
  note.position.set(W / 2 - 0.035, 1.55, D / 2 - 1.5); note.rotation.y = -Math.PI / 2; g.add(note); r.decor(walls.right, note);
}
