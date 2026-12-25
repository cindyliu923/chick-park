import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { INK, toon } from './chick';
import { FONT } from './fx';
import { ledPanel } from './quoteboard';
import { BROKER_DESK, BROKER_TERMINALS, BROKER_WINDOWS, FURNITURE, FURN_SHOW, footprint, isFlat } from '../shared/constants';
import { buildFurniture } from './furniture';
import { Chick } from './chick';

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
/** the full bottle's body: glossy, and solid (a filled bottle doesn't show through; drawn see-through
 *  each of the hundreds in the fridges was its own draw call). One material per drink colour, shared. */
const bottleBodies = new Map<string, THREE.MeshPhongMaterial>();
function bottleBody(c: string) { let m = bottleBodies.get(c); if (!m) bottleBodies.set(c, (m = new THREE.MeshPhongMaterial({ color: c, shininess: 80, specular: '#ffffff' }))); return m; }
/** a plastic drinks bottle: body, shoulder, neck, cap and a wrap-around label */
function bottle(liquid: string, labelCol: string, cap: string, h = 0.3) {
  const g = new THREE.Group();
  const prof = [V(0, 0, 0), V(0.05, 0, 0), V(0.055, 0.02, 0), V(0.055, h * 0.62, 0), V(0.035, h * 0.82, 0), V(0.018, h * 0.9, 0), V(0.018, h * 0.94, 0)].map((p) => new THREE.Vector2(p.x, p.y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 12), bottleBody(liquid)));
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
/** the fronts printed on the crisps bags: one sheet for every bag in the shop (made brands) */
let bagSheet: THREE.MeshLambertMaterial | null = null;
const BAG_BRANDS: [string, string, string][] = [['啾洋芋', '#e8473f', '#ffd447'], ['蛋黃酥', '#ffd447', '#e8473f'], ['海苔脆', '#3fae5a', '#ffffff'], ['玉米棒', '#ff8a3c', '#ffffff'], ['蝦蝦條', '#5b8def', '#ffffff'], ['小雞圈', '#c97bd6', '#ffffff']];
function bagFront(i: number) {
  if (!bagSheet) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 256; const x = c.getContext('2d')!;
    BAG_BRANDS.forEach(([name, bg, fg], k) => {
      const ox = (k % 3) * 256, oy = Math.floor(k / 3) * 128;
      x.fillStyle = bg; x.fillRect(ox, oy, 256, 128);
      x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.arc(ox + 200, oy + 30, 60, 0, Math.PI * 2); x.fill();
      x.fillStyle = fg; x.font = `900 46px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, ox + 128, oy + 52, 230);
      x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(ox + 128, oy + 100, 46, 18, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = bg; x.font = `900 22px ${FONT}`; x.fillText('NEW!', ox + 128, oy + 101);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    bagSheet = new THREE.MeshLambertMaterial({ map: t });
  }
  const geo = new THREE.PlaneGeometry(0.15, 0.17), uv = geo.attributes.uv as THREE.BufferAttribute;
  const u0 = (i % 3) / 3, v1 = 1 - Math.floor(i / 3) / 2;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / 3, v1 - 0.5 + uv.getY(k) / 2);
  return new THREE.Mesh(geo, bagSheet);
}
/** a bag of crisps: a puffed foil pillow, crimped seals top and bottom, a printed front */
function snackBag(col: string) {
  const g = new THREE.Group(), i = Math.abs([...col].reduce((n, ch) => n + ch.charCodeAt(0), 0)) % BAG_BRANDS.length;
  const foil = toon(BAG_BRANDS[i][1]);
  const b = mesh(g, new RoundedBoxGeometry(0.17, 0.24, 0.07, 3, 0.03), foil, 0, 0.14, 0); b.scale.z = 1.15;
  for (const y of [0.015, 0.265]) { mesh(g, box(0.17, 0.025, 0.012), foil, 0, y, 0); for (let k = 0; k < 6; k++) mesh(g, box(0.004, 0.022, 0.014), toon('#ffffff'), -0.07 + k * 0.028, y, 0); }
  const f = bagFront(i); f.position.set(0, 0.14, 0.042); g.add(f);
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
    : id === 'broker' ? tileFloor(W, D, '#f6ead6', '#dcc29a', '#cdb48c', 1.0, true)
    : id === 'household' ? tileFloor(W, D, '#ecebe6', '#e2e0da', '#c9c6bd', 0.6, false)
    : new THREE.MeshLambertMaterial({ map: tex('tex-wood', W / 2.4, D / 2.4), color: '#e6c9a4' });
  const fl = mesh(g, new THREE.PlaneGeometry(W, D), floorM, 0, 0.005, 0); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
  // plaster on the walls (a thin skin on each wall's inner face) and a skirting board
  const plaster = new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2, map: tex('tex-plaster', 3, 1.2), color: id === 'florist' ? '#fff1f4' : id === 'bakery' ? '#fff1dc' : id === 'breakfast' ? '#fffaf0' : id === 'broker' ? '#f7e8cc' : '#fbfbf8' });
  const skirtM = toon(id === 'store' ? '#9aa3ad' : '#8a5f3c');
  const faces: [Wall, number, number, number, number][] = [[walls.back, 0, -D / 2 + 0.01, W, 0], [walls.front, 0, D / 2 - 0.01, W, Math.PI], [walls.left, -W / 2 + 0.01, 0, D, Math.PI / 2], [walls.right, W / 2 - 0.01, 0, D, -Math.PI / 2]];
  // (the exchange's tall hall: one even warm plaster on every wall, its grain the same size on each,
  // so the walls don't change colour with which way they face the light)
  const hallPlaster = (len: number) => new THREE.MeshBasicMaterial({ map: tex('tex-plaster', len / 5, H / 5), color: '#f0dcb8' });
  for (const [wall, x, z, len, ry] of faces) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, H), id === 'broker' ? hallPlaster(len) : plaster); p.position.set(x, H / 2, z); p.rotation.y = ry; g.add(p);
    const sk = new THREE.Mesh(box(len, 0.14, 0.03), skirtM); sk.position.set(x, 0.07, z); sk.rotation.y = ry; sk.translateZ(0.015); g.add(sk);
    r.decor(wall, p, sk);
  }
  // a door mat inside the way out
  const mat = mesh(g, box(2.0, 0.02, 0.9), toon('#5a4a3c'), 0, 0.015, D / 2 - 0.75);
  const matIn = mesh(g, box(1.8, 0.022, 0.72), toon('#7a6a58'), 0, 0.016, D / 2 - 0.75); void mat; void matIn;
  // a clock on the right wall (the brokerage has its world clocks instead)
  if (id !== 'broker') { const c = clock(); c.position.set(W / 2 - 0.03, H - 1.3, -D / 2 + 2.2); c.rotation.y = -Math.PI / 2; g.add(c); r.decor(walls.right, c); }
  // light fittings: a frame round each ceiling panel
  if (id !== 'broker') for (let i = -1; i <= 1; i++) for (const lx of [-W / 4, W / 4]) mesh(g, box(2.34, 0.04, 0.54), toon('#d9dee4'), lx, H - 0.03, i * D / 3.2);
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


/** 小雞戶政事務所, like a real district household registration office: a long service counter of
 *  numbered windows behind clear screens, a queue-number display, a ticket machine by the door,
 *  rows of linked waiting seats, a form-filling desk with pens on chains, a notice board, a water
 *  dispenser, and the photo corner where newly-weds have their picture taken */
function household(r: Room) {
  const { g, W, D, H, cz, walls } = r;
  const white = toon('#f7f7f4'), grey = toon('#c9ccd1'), dark = toon('#4a4f57'), steel = toon('#b7bcc4'), blue = toon('#3b6fb5'), woodL = toon('#d8c3a2');
  const glass = new THREE.MeshLambertMaterial({ color: '#e9f6ff', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const led = (text: string, w: number, h: number, col = '#ff3b30') => printed(w, h, 600, (c, W2, H2) => {
    c.fillStyle = '#111316'; c.fillRect(0, 0, W2, H2); c.fillStyle = col; c.font = `900 ${H2 * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = col; c.shadowBlur = H2 * 0.12; c.fillText(text, W2 / 2, H2 * 0.54, W2 * 0.92);
  }, 'basic');
  const plate = (text: string, sub: string, w: number, h: number, bg = '#3b6fb5') => printed(w, h, 600, (c, W2, H2) => {
    c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 ${H2 * 0.5}px ${FONT}`; c.fillText(text, W2 / 2, H2 * (sub ? 0.38 : 0.52), W2 * 0.9);
    if (sub) { c.font = `700 ${H2 * 0.24}px ${FONT}`; c.fillText(sub, W2 / 2, H2 * 0.78, W2 * 0.9); }
  });

  // ---- the service counter across the back: laminate front, a stone-grey top, three windows ----
  const CW = 14.4, CH = 1.05, top = toon('#e6e4df');
  mesh(g, box(CW, CH, 0.7), woodL, 0, CH / 2, cz).castShadow = true;
  mesh(g, box(CW, 0.1, 0.66), dark, 0, 0.05, cz + 0.03); // kick plinth
  mesh(g, box(CW + 0.1, 0.05, 0.9), top, 0, CH + 0.025, cz + 0.08);
  for (let k = -3; k <= 3; k++) mesh(g, box(0.03, CH - 0.2, 0.02), toon('#c4ad8a'), k * 2.05, CH / 2, cz + 0.36); // panel joints down the front
  r.seg(-W / 2, cz, W / 2, cz, 0.55); // (the whole width: the staff side is behind it)
  const WINDOWS: [number, string, string, string][] = [[-4.6, '1', '戶籍謄本', '0021'], [0, '2', '結婚・離婚登記', '0012'], [4.6, '3', '身分證・門牌', '0034']];
  for (const [wx, num, job, now] of WINDOWS) {
    // a clear screen with a slot to pass papers through, framed in aluminium
    const sc = mesh(g, new THREE.PlaneGeometry(1.7, 0.72), glass, wx, CH + 0.05 + 0.42, cz - 0.05); sc.renderOrder = 2;
    for (const sx of [-0.86, 0.86]) mesh(g, box(0.04, 0.8, 0.04), steel, wx + sx, CH + 0.45, cz - 0.05);
    mesh(g, box(1.76, 0.04, 0.04), steel, wx, CH + 0.83, cz - 0.05);
    // the window's number and what it does, hung above, and its own little now-serving display
    const ps = plate(`${num} 號櫃台`, job, 1.6, 0.5); ps.position.set(wx, 2.75, cz + 0.02); g.add(ps);
    for (const sx of [-0.6, 0.6]) rod(g, V(wx + sx, 3.0, cz + 0.02), V(wx + sx, H, cz + 0.02), 0.008, steel);
    const nowServing = led(now, 0.62, 0.22); nowServing.position.set(wx, CH + 0.98, cz - 0.03); g.add(nowServing);
    mesh(g, box(0.66, 0.26, 0.05), dark, wx, CH + 0.98, cz - 0.06);
    // the clerk's side: a monitor, keyboard, an in-tray of forms, the stamp and its red ink pad
    const mon = new THREE.Group(); mon.position.set(wx + 0.45, CH + 0.05, cz - 0.15); mon.rotation.y = Math.PI + 0.25; g.add(mon);
    mesh(mon, box(0.5, 0.32, 0.03), dark, 0, 0.32, 0); mesh(mon, new THREE.PlaneGeometry(0.46, 0.28), new THREE.MeshBasicMaterial({ color: '#cfe6ff' }), 0, 0.32, -0.017).rotation.y = Math.PI;
    mesh(mon, box(0.04, 0.16, 0.04), dark, 0, 0.1, 0.02); mesh(mon, box(0.2, 0.015, 0.14), dark, 0, 0.008, 0.02);
    mesh(g, box(0.42, 0.02, 0.14), toon('#2f3338'), wx + 0.25, CH + 0.06, cz - 0.05);
    mesh(g, box(0.3, 0.06, 0.24), grey, wx - 0.45, CH + 0.08, cz - 0.12); mesh(g, box(0.26, 0.012, 0.2), white, wx - 0.45, CH + 0.115, cz - 0.12);
    mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14), toon('#c8323a'), wx - 0.1, CH + 0.065, cz - 0.1);
    const seal = new THREE.Group(); seal.position.set(wx - 0.18, CH + 0.05, cz - 0.08); g.add(seal);
    mesh(seal, new THREE.CylinderGeometry(0.012, 0.014, 0.07, 10), toon('#e8dcc0'), 0, 0.035, 0); mesh(seal, new THREE.SphereGeometry(0.016, 10, 8), toon('#e8dcc0'), 0, 0.075, 0);
    // a pen on a little chain on the customers' side, and two chairs (you come here together)
    const pen = mesh(g, new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), blue, wx + 0.55, CH + 0.06, cz + 0.4); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.4;
    for (const sx of [-0.42, 0.42]) {
      const ch = new THREE.Group(); ch.position.set(wx + sx, 0, cz + 1.05); ch.rotation.y = Math.PI; g.add(ch);
      mesh(ch, box(0.44, 0.06, 0.42), blue, 0, 0.46, 0); mesh(ch, box(0.44, 0.42, 0.05), blue, 0, 0.72, 0.2);
      for (const lx of [-0.19, 0.19]) for (const lz of [-0.17, 0.17]) mesh(ch, new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), steel, lx, 0.22, lz);
    }
  }
  // the clerks at windows 1 and 3 (the one at 2 is the office's own, town.ts), on their chairs
  for (const [wx, acc] of [[-4.6, 'glasses'], [4.6, 'none']] as const) {
    const c = new Chick({ species: 'chick', style: 'mochi', color: '#ffe48a', acc, name: '承辦員', npc: true });
    c.root.traverse((o) => { if (o instanceof THREE.Sprite) o.visible = false; });
    c.root.position.set(wx, 0, cz - 1.0); g.add(c.root);
  }
  // ---- the queue display high on the back wall: now serving, and which window ----
  // (to the right of the office's name over the middle)
  const call = led('請 0012 號 到 2 號櫃台', 3.3, 0.56); call.position.set(5.3, 3.5, -D / 2 + 0.07); g.add(call); r.decor(walls.back, call);
  const callFrame = mesh(g, box(3.44, 0.7, 0.06), dark, 5.3, 3.5, -D / 2 + 0.02); r.decor(walls.back, callFrame);
  // a wall clock beside it
  const clock = printed(0.6, 0.6, 600, (c, W2) => {
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(W2 / 2, W2 / 2, W2 * 0.47, 0, Math.PI * 2); c.fill(); c.lineWidth = W2 * 0.04; c.strokeStyle = '#4a4f57'; c.stroke();
    c.fillStyle = '#4a4f57'; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; c.fillRect(W2 / 2 + Math.sin(a) * W2 * 0.38 - 3, W2 / 2 - Math.cos(a) * W2 * 0.38 - 3, 6, 6); }
    c.lineCap = 'round'; c.lineWidth = W2 * 0.035; c.beginPath(); c.moveTo(W2 / 2, W2 / 2); c.lineTo(W2 / 2 + W2 * 0.16, W2 / 2 - W2 * 0.12); c.stroke();
    c.lineWidth = W2 * 0.025; c.beginPath(); c.moveTo(W2 / 2, W2 / 2); c.lineTo(W2 / 2 - W2 * 0.05, W2 / 2 - W2 * 0.3); c.stroke();
  }, 'basic');
  (clock.material as THREE.MeshBasicMaterial).transparent = true; clock.position.set(-5.0, 3.5, -D / 2 + 0.05); g.add(clock); r.decor(walls.back, clock);

  // ---- the ticket machine by the door: press a button, take a number ----
  const tm = new THREE.Group(); tm.position.set(-W / 2 + 1.6, 0, D / 2 - 2.0); tm.rotation.y = Math.PI / 2; g.add(tm);
  mesh(tm, box(0.5, 1.1, 0.42), white, 0, 0.55, 0); mesh(tm, box(0.54, 0.06, 0.46), grey, 0, 0.03, 0);
  const head = mesh(tm, box(0.5, 0.36, 0.08), white, 0, 1.25, 0.08); head.rotation.x = -0.35;
  const scr = printed(0.44, 0.3, 600, (c, W2, H2) => {
    c.fillStyle = '#eaf3fb'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#3b6fb5'; c.font = `900 ${H2 * 0.16}px ${FONT}`; c.textAlign = 'center'; c.fillText('請按鈕抽號碼牌', W2 / 2, H2 * 0.2);
    const bt = (y: number, col: string, t: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(W2 * 0.1, y, W2 * 0.8, H2 * 0.26, H2 * 0.06); c.fill(); c.fillStyle = '#fff'; c.font = `800 ${H2 * 0.14}px ${FONT}`; c.fillText(t, W2 / 2, y + H2 * 0.17); };
    bt(H2 * 0.32, '#e8473f', '結婚・離婚登記'); bt(H2 * 0.64, '#3b6fb5', '其他戶籍業務');
  }, 'basic');
  scr.position.set(0, 1.25, 0.125); scr.rotation.x = -0.35; tm.add(scr);
  mesh(tm, box(0.16, 0.012, 0.05), dark, 0, 0.98, 0.215); // the slot
  const tk = mesh(tm, box(0.09, 0.005, 0.07), white, 0.01, 0.975, 0.25); tk.rotation.x = 0.3; // a ticket half out
  const sign = plate('抽號碼牌', '', 0.5, 0.16, '#e8473f'); sign.position.set(0, 0.82, 0.212); tm.add(sign);
  r.solid(tm.position.x, tm.position.z, 0.4);

  // ---- waiting seats: linked rows on a steel beam, facing the windows ----
  const seatRow = (x0: number, z: number, n: number) => {
    const row = new THREE.Group(); row.position.set(x0, 0, z); g.add(row);
    const len = n * 0.56;
    mesh(row, box(len, 0.06, 0.08), steel, len / 2 - 0.28, 0.36, 0);
    for (const lx of [0, len - 0.56]) { mesh(row, box(0.06, 0.36, 0.06), steel, lx, 0.18, 0); mesh(row, box(0.5, 0.03, 0.08), steel, lx, 0.015, 0); }
    for (let k = 0; k < n; k++) {
      const seat = mesh(row, new RoundedBoxGeometry(0.5, 0.06, 0.46, 2, 0.02), blue, k * 0.56, 0.42, -0.02);
      const back = mesh(row, new RoundedBoxGeometry(0.5, 0.42, 0.05, 2, 0.02), blue, k * 0.56, 0.68, 0.22); back.rotation.x = 0.12;
      void seat;
    }
    r.seg(x0 - 0.3, z, x0 + len - 0.26, z, 0.35);
  };
  for (const z of [-0.6, 1.2]) { seatRow(-6.3, z, 5); seatRow(3.5, z, 5); }

  // ---- the form desk along the left wall: a slanted top, forms in a rack, pens on chains ----
  const fd = new THREE.Group(); fd.position.set(-W / 2 + 0.5, 0, -1.4); fd.rotation.y = Math.PI / 2; g.add(fd);
  mesh(fd, box(2.2, 0.9, 0.5), woodL, 0, 0.45, 0); const slope = mesh(fd, box(2.2, 0.04, 0.56), top, 0, 0.94, 0.02); slope.rotation.x = 0.12;
  const rack = mesh(fd, box(2.0, 0.42, 0.1), grey, 0, 1.18, -0.2);
  for (let k = 0; k < 5; k++) { const f = printed(0.3, 0.36, 400, (c, W2, H2) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#c8323a'; c.font = `800 ${H2 * 0.1}px ${FONT}`; c.textAlign = 'center'; c.fillText(['結婚登記書', '離婚協議書', '戶籍謄本申請', '遷入登記', '身分證換發'][k], W2 / 2, H2 * 0.14); c.fillStyle = '#9aa3ad'; for (let l = 0; l < 8; l++) c.fillRect(W2 * 0.1, H2 * (0.26 + l * 0.08), W2 * 0.8, 2); }); f.position.set(-0.8 + k * 0.4, 1.2, -0.144); fd.add(f); }
  void rack;
  for (const px of [-0.5, 0.5]) { const p2 = mesh(fd, new THREE.CylinderGeometry(0.007, 0.007, 0.14, 6), blue, px, 0.97, 0.15); p2.rotation.z = Math.PI / 2; rod(fd, V(px - 0.07, 0.97, 0.15), V(px - 0.12, 0.96, -0.1), 0.003, steel, 4); }
  const sample = plate('填寫範例', '請參考後再填寫', 0.7, 0.3, '#5a8a4a'); sample.position.set(0, 1.62, -0.24); fd.add(sample);
  r.seg(-W / 2 + 0.5, -2.5, -W / 2 + 0.5, -0.3, 0.45);

  // ---- a notice board on the left wall ----
  const nb = board(['結婚登記：雙方本人親自到場', '離婚登記：本人到 2 號櫃台', '戶籍謄本：免費申請', '服務時間 08:00–17:00'], 1.8, 1.1, '#f4efe3', '#3a3f46', { title: '公告', border: '#8a5f3c' });
  nb.position.set(-W / 2 + 0.04, 1.75, 2.6); nb.rotation.y = Math.PI / 2; g.add(nb); r.decor(walls.left, nb);

  // ---- the photo corner on the right wall: a heart arch of flowers, the wall behind it ----
  const pc = new THREE.Group(); pc.position.set(W / 2 - 0.15, 0, 2.2); pc.rotation.y = -Math.PI / 2; g.add(pc); r.decor(walls.right, pc);
  const backdrop = printed(2.8, 2.4, 500, (c, W2, H2) => {
    const gr = c.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#ffe3ec'); gr.addColorStop(1, '#ffc9d8'); c.fillStyle = gr; c.fillRect(0, 0, W2, H2);
    c.fillStyle = 'rgba(255,255,255,.55)';
    for (let k = 0; k < 40; k++) { const x = (k * 137) % W2, y = (k * 211) % H2, s = 10 + (k % 4) * 6; c.beginPath(); c.moveTo(x, y + s * 0.3); c.bezierCurveTo(x, y, x - s, y, x - s, y + s * 0.4); c.bezierCurveTo(x - s, y + s, x, y + s * 1.3, x, y + s * 1.6); c.bezierCurveTo(x, y + s * 1.3, x + s, y + s, x + s, y + s * 0.4); c.bezierCurveTo(x + s, y, x, y, x, y + s * 0.3); c.fill(); }
    c.fillStyle = '#d6336c'; c.textAlign = 'center'; c.font = `900 ${H2 * 0.11}px ${FONT}`; c.fillText('我們結婚了', W2 / 2, H2 * 0.2);
    c.font = `700 ${H2 * 0.055}px ${FONT}`; c.fillStyle = '#b3446c'; c.fillText('小雞戶政事務所 ・ 幸福從這裡開始 ♥', W2 / 2, H2 * 0.29);
  });
  backdrop.position.set(0, 1.3, 0.02); pc.add(backdrop);
  // the arch: a heart traced in roses and leaves, standing on two weighted feet
  const rose = [toon('#ff6f91'), toon('#ffffff'), toon('#ffb3c6')], leaf = toon('#6aa84f');
  const heartPt = (t: number) => { const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return V(x * 0.06, 1.25 + y * 0.06, 0.35); };
  for (let k = 0; k < 46; k++) {
    const p = heartPt((k / 46) * Math.PI * 2);
    if (p.y < 0.35) continue; // (open at the bottom: you stand inside it)
    mesh(pc, new THREE.SphereGeometry(0.075, 10, 8), rose[k % 3], p.x, p.y, p.z);
    if (k % 2) mesh(pc, new THREE.SphereGeometry(0.045, 8, 6), leaf, p.x * 1.06, p.y + 0.05, p.z - 0.04).scale.set(1.4, 0.6, 1);
  }
  for (const sx of [-0.72, 0.72]) { rod(pc, V(sx, 0, 0.35), V(sx, 0.5, 0.35), 0.02, toon('#e8dcc0')); mesh(pc, new THREE.CylinderGeometry(0.16, 0.18, 0.05, 16), toon('#e8dcc0'), sx, 0.025, 0.35); }
  const mat = mesh(pc, new THREE.CircleGeometry(0.7, 24), toon('#ffd6e2'), 0, 0.012, 0.9); mat.rotation.x = -Math.PI / 2;
  const hearts = plate('♥ 結婚登記拍照區 ♥', '', 1.1, 0.24, '#d6336c'); hearts.position.set(0, 2.62, 0.04); pc.add(hearts);

  // ---- a water dispenser and plants ----
  const wd = new THREE.Group(); wd.position.set(W / 2 - 0.5, 0, -1.6); wd.rotation.y = -Math.PI / 2; g.add(wd);
  mesh(wd, box(0.36, 1.0, 0.36), white, 0, 0.5, 0); mesh(wd, new THREE.CylinderGeometry(0.15, 0.15, 0.42, 16), new THREE.MeshLambertMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.7 }), 0, 1.21, 0);
  for (const [sx, col] of [[-0.07, '#e8473f'], [0.07, '#3b6fb5']] as const) mesh(wd, box(0.05, 0.05, 0.05), toon(col), sx, 0.78, 0.2);
  mesh(wd, box(0.26, 0.03, 0.12), grey, 0, 0.6, 0.17);
  r.solid(W / 2 - 0.5, -1.6, 0.35);
  for (const [px, pz] of [[-W / 2 + 0.6, D / 2 - 0.6], [W / 2 - 0.6, D / 2 - 0.6], [-W / 2 + 0.6, cz + 1.6]] as const) { const pl = snakePlant(1.1); pl.position.set(px, 0, pz); g.add(pl); r.solid(px, pz, 0.3); }
}

/** furnish one shop's room */
/** 小雞家具行: the showroom set out as rooms (a bedroom, a living room, dining, a study corner), every
 *  piece the real one you'd take home, each with a price card on a little stand; a sign over each
 *  corner, catalogues on the counter. (All the cards share one printed sheet, so the room's
 *  eighteen labels cost one texture.) */
function furnitureShop(r: Room) {
  const { g, D } = r;
  for (const p of FURN_SHOW) {
    const o = buildFurniture(p.t); o.position.set(p.x, 0, p.z); o.rotation.y = p.r * Math.PI / 2; g.add(o);
    if (isFlat(p.t)) continue;
    const { hw, hd } = footprint(p);
    r.seg(p.x - hw, p.z - hd, p.x + hw, p.z - hd, 0.1); r.seg(p.x + hw, p.z - hd, p.x + hw, p.z + hd, 0.1);
    r.seg(p.x + hw, p.z + hd, p.x - hw, p.z + hd, 0.1); r.seg(p.x - hw, p.z + hd, p.x - hw, p.z - hd, 0.1);
  }
  // the price cards: one sheet, a cell each
  const cols = 4, rows = Math.ceil(FURN_SHOW.length / cols), CW = 256, CH = 150;
  const cv = document.createElement('canvas'); cv.width = cols * CW; cv.height = rows * CH; const c = cv.getContext('2d')!;
  FURN_SHOW.forEach((p, i) => {
    const x = (i % cols) * CW, y = Math.floor(i / cols) * CH, f = FURNITURE[p.t];
    c.fillStyle = '#fffaf0'; c.fillRect(x + 4, y + 4, CW - 8, CH - 8); c.strokeStyle = '#8a5a3a'; c.lineWidth = 6; c.strokeRect(x + 8, y + 8, CW - 16, CH - 16);
    c.fillStyle = '#4a3426'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 40px ${FONT}`; c.fillText(f.name, x + CW / 2, y + 52, CW - 30);
    c.fillStyle = '#c8553d'; c.font = `900 36px ${FONT}`; c.fillText(`🪙 ${f.price.toLocaleString('en-US')}`, x + CW / 2, y + 104, CW - 30);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const cardM = new THREE.MeshLambertMaterial({ map: t }), stand = toon('#6b4a32'), brass = toon('#d9b45a');
  FURN_SHOW.forEach((p, i) => {
    const { hw, hd } = footprint(p), flat = isFlat(p.t);
    // at the front corner of each piece, facing the way you'd come up to it (toward the door)
    const cx = p.x + (p.x > 0 ? -1 : 1) * Math.min(hw, 0.9) * (flat ? 0.6 : 1), cz = Math.min(D / 2 - 0.5, p.z + hd + 0.28);
    const sg = new THREE.Group(); sg.position.set(cx, 0, cz); g.add(sg);
    mesh(sg, new THREE.CylinderGeometry(0.1, 0.12, 0.03, 12), stand, 0, 0.015, 0);
    rod(sg, V(0, 0.03, 0), V(0, 0.62, 0), 0.012, brass);
    const geo = new THREE.PlaneGeometry(0.42, 0.25), uv = geo.attributes.uv as THREE.BufferAttribute;
    const u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / rows, du = 1 / cols, dv = 1 / rows;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * du, v1 - dv + uv.getY(k) * dv);
    const card = mesh(sg, geo, cardM, 0, 0.74, 0.012); card.rotation.x = -0.35;
    mesh(sg, box(0.44, 0.27, 0.01), stand, 0, 0.74, 0.0).rotation.x = -0.35;
  });
  // a hanging sign over each corner of the showroom
  for (const [x, text] of [[-7.4, '🛏️ 臥室'], [0, '🛋️ 客廳'], [7.2, '🍽️ 餐廳・書房']] as const) {
    const s = board([text], 2.2, 0.55, '#8a5a3a', '#fff6df'); s.position.set(x, 3.35, -2.6); g.add(s);
    for (const sx of [-0.9, 0.9]) rod(g, V(x + sx, 3.62, -2.6), V(x + sx, 4.4, -2.6), 0.008, toon('#9aa1ab'));
  }
  // the counter in timber, catalogues fanned on it and a tape measure beside the till
  counter(r, '#b5835a', '#e9dcc0', true);
  const cz = r.cz;
  for (let k = 0; k < 3; k++) { const b = mesh(g, box(0.3, 0.02, 0.22), toon(['#c8553d', '#4f7fb0', '#6aa36a'][k]), -1.2 + k * 0.08, 1.07 + k * 0.02, cz + 0.05 + k * 0.01); b.rotation.y = -0.2 + k * 0.15; }
  mesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), toon('#ffd447'), 0.4, 1.08, cz + 0.12);
}

// ---- the finer things in the old street's shops ----

/** a poster on a wall: printed, in a thin frame, standing a hair off the wall */
function poster(r: Room, wall: THREE.Object3D, lines: (string | [string, string])[], w: number, h: number, bg: string, fg: string, x: number, y: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; r.g.add(g);
  mesh(g, box(w + 0.06, h + 0.06, 0.02), toon('#4a3426'), 0, 0, 0);
  const b = board(lines, w, h, bg, fg); b.position.z = 0.012; g.add(b);
  r.decor(wall, g); return g;
}

function householdMore(r: Room) {
  const { g, W, D, cz, walls } = r;
  const plate = (text: string, sub: string, w: number, h: number, bg = '#3b6fb5') => printed(w, h, 600, (c, W2, H2) => {
    c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.fillStyle = bg === '#ffffff' ? '#2c3e70' : '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 ${H2 * 0.5}px ${FONT}`; c.fillText(text, W2 / 2, H2 * (sub ? 0.38 : 0.52), W2 * 0.9);
    if (sub) { c.font = `700 ${H2 * 0.24}px ${FONT}`; c.fillText(sub, W2 / 2, H2 * 0.78, W2 * 0.9); }
  });
  const steel = toon('#b7bcc4'), dark = toon('#4a4f57'), white = toon('#f7f7f4');
  // a yellow line on the floor in front of the windows: wait behind it until you're called
  const line = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 0.1), new THREE.MeshLambertMaterial({ color: '#f2c200', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  line.rotation.x = -Math.PI / 2; line.position.set(0, 0.012, cz + 1.75); g.add(line);
  const ln = printed(1.6, 0.26, 700, (c, Wc, Hc) => { c.fillStyle = '#f2c200'; c.font = `900 ${Hc * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('請在此線後等候', Wc / 2, Hc / 2); });
  (ln.material as THREE.MeshLambertMaterial).transparent = true; (ln.material as THREE.MeshLambertMaterial).polygonOffset = true; (ln.material as THREE.MeshLambertMaterial).polygonOffsetFactor = -2;
  ln.rotation.x = -Math.PI / 2; ln.position.set(0, 0.013, cz + 2.05); g.add(ln);
  // belt barriers marking a short queue to window 2: weighted posts, a red belt between them
  const posts: [number, number][] = [[-1.3, cz + 2.4], [-1.3, cz + 3.7], [1.3, cz + 2.4], [1.3, cz + 3.7]];
  for (const [x, z] of posts) {
    mesh(g, new THREE.CylinderGeometry(0.17, 0.19, 0.04, 18), steel, x, 0.02, z);
    mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.92, 10), steel, x, 0.48, z);
    mesh(g, new THREE.CylinderGeometry(0.045, 0.04, 0.06, 12), dark, x, 0.95, z);
    r.solid(x, z, 0.2);
  }
  for (const sx of [-1.3, 1.3]) { const belt = mesh(g, box(0.012, 0.05, 1.3), toon('#c8323a'), sx, 0.88, cz + 3.05); void belt; }
  // at each window: the satisfaction buttons (滿意・普通・不滿意) and the clerk's name on an acrylic stand
  const names = ['承辦員 小雞', '承辦員 熊熊', '承辦員 兔兔'];
  [-4.6, 0, 4.6].forEach((wx, i) => {
    const sb = new THREE.Group(); sb.position.set(wx + 0.62, 1.1, cz + 0.32); sb.rotation.x = -0.25; g.add(sb);
    mesh(sb, new RoundedBoxGeometry(0.3, 0.06, 0.12, 2, 0.015), white, 0, 0.03, 0);
    ['#3fae5a', '#ffd447', '#e8473f'].forEach((c, k) => mesh(sb, new THREE.CylinderGeometry(0.025, 0.025, 0.02, 14), toon(c), -0.09 + k * 0.09, 0.065, 0.01));
    const sl = plate('您滿意嗎？', '', 0.28, 0.07, '#3b6fb5'); sl.position.set(0, 0.11, -0.05); sb.add(sl);
    const ns = new THREE.Group(); ns.position.set(wx - 0.65, 1.1, cz + 0.3); ns.rotation.y = 0.2; g.add(ns);
    mesh(ns, box(0.3, 0.012, 0.1), new THREE.MeshLambertMaterial({ color: '#e9f6ff', transparent: true, opacity: 0.6 }), 0, 0.006, 0);
    const nm = plate(names[i], '', 0.28, 0.1, '#ffffff'); nm.position.set(0, 0.065, 0); nm.rotation.x = -0.15; ns.add(nm);
  });
  // the left wall: the fees for each service over the form desk, and a framed plaque nearer the door
  const fee = board(['規費一覽', ['戶籍謄本', '15'], ['身分證換發', '50'], ['結婚登記', '免費'], ['離婚登記', '免費']], 1.5, 1.0, '#ffffff', '#2c3e70');
  fee.position.set(-W / 2 + 0.045, 2.55, -1.4); fee.rotation.y = Math.PI / 2; g.add(fee); r.decor(walls.left, fee);
  mesh(g, box(0.03, 1.06, 1.56), toon('#3b6fb5'), -W / 2 + 0.015, 2.55, -1.4).castShadow = false;
  poster(r, walls.left, ['為民服務', '親切・效率・便民'], 1.2, 0.6, '#fff6df', '#8a5a3a', -W / 2 + 0.02, 2.3, 0.6, Math.PI / 2);
  // the right wall: a rack of information leaflets, and a television playing the office's notices
  const lr = new THREE.Group(); lr.position.set(W / 2 - 0.2, 0, -0.15); lr.rotation.y = -Math.PI / 2; g.add(lr);
  mesh(lr, box(0.7, 1.4, 0.05), toon('#d9dee4'), 0, 0.7, -0.1);
  for (const sx of [-0.33, 0.33]) mesh(lr, box(0.04, 1.4, 0.2), toon('#d9dee4'), sx, 0.7, 0);
  const leaf = ['#e8473f', '#3b6fb5', '#3fae5a', '#f2a541', '#c97bd6', '#5bc0de'];
  for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 3; k++) {
    const y = 0.4 + lv * 0.38, x = -0.2 + k * 0.2;
    mesh(lr, new THREE.BoxGeometry(0.19, 0.04, 0.12), new THREE.MeshLambertMaterial({ color: '#e9f6ff', transparent: true, opacity: 0.5 }), x, y, 0.05);
    const lf = mesh(lr, box(0.15, 0.22, 0.01), toon(leaf[(k + lv * 2) % leaf.length]), x, y + 0.1, 0.02); lf.rotation.x = -0.15;
    mesh(lr, box(0.11, 0.05, 0.002), white, x, y + 0.15, 0.03).rotation.x = -0.15;
  }
  const lrl = plate('宣導摺頁', '歡迎取閱', 0.6, 0.18, '#3b6fb5'); lrl.position.set(0, 1.5, 0.02); lr.add(lrl);
  r.solid(W / 2 - 0.25, -0.15, 0.4);
  const tv = new THREE.Group(); tv.position.set(W / 2 - 0.05, 2.75, -0.15); tv.rotation.y = -Math.PI / 2; g.add(tv); r.decor(walls.right, tv);
  mesh(tv, box(1.3, 0.76, 0.06), dark, 0, 0, 0.03);
  const scr = printed(1.22, 0.68, 600, (c, Wc, Hc) => {
    const gr = c.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, '#eaf3ff'); gr.addColorStop(1, '#cfe0f7'); c.fillStyle = gr; c.fillRect(0, 0, Wc, Hc);
    c.fillStyle = '#3b6fb5'; c.fillRect(0, 0, Wc, Hc * 0.2); c.fillStyle = '#ffffff'; c.font = `900 ${Hc * 0.11}px ${FONT}`; c.textBaseline = 'middle'; c.fillText('戶政宣導', Wc * 0.04, Hc * 0.1);
    c.fillStyle = '#2c3e70'; c.font = `900 ${Hc * 0.1}px ${FONT}`; c.fillText('結婚・離婚登記', Wc * 0.06, Hc * 0.38); c.fillText('請雙方一起到 2 號櫃台', Wc * 0.06, Hc * 0.55);
    c.fillStyle = '#d6336c'; c.font = `900 ${Hc * 0.16}px ${FONT}`; c.fillText('💍 祝福每一對新人', Wc * 0.06, Hc * 0.8);
  }, 'basic');
  scr.position.z = 0.062; tv.add(scr);
  // by the door: a hand sanitiser on its stand, and an umbrella stand
  const hs = new THREE.Group(); hs.position.set(1.95, 0, D / 2 - 0.95); g.add(hs);
  mesh(hs, new THREE.CylinderGeometry(0.16, 0.18, 0.03, 16), steel, 0, 0.015, 0);
  mesh(hs, new THREE.CylinderGeometry(0.025, 0.025, 1.0, 10), steel, 0, 0.52, 0);
  mesh(hs, box(0.16, 0.24, 0.12), white, 0, 1.12, 0);
  mesh(hs, box(0.06, 0.03, 0.06), dark, 0, 1.0, 0.04);
  const hl = plate('酒精消毒', '', 0.15, 0.06, '#3fae5a'); hl.position.set(0, 1.15, 0.061); hs.add(hl);
  r.solid(1.95, D / 2 - 0.95, 0.22);
  const um = new THREE.Group(); um.position.set(-1.95, 0, D / 2 - 0.95); g.add(um);
  mesh(um, new THREE.CylinderGeometry(0.2, 0.18, 0.55, 16, 1, true), new THREE.MeshPhongMaterial({ color: '#9aa3ad', side: THREE.DoubleSide }), 0, 0.28, 0);
  mesh(um, new THREE.CircleGeometry(0.18, 16), dark, 0, 0.02, 0).rotation.x = -Math.PI / 2;
  for (const [c, a] of [['#3b6fb5', 0.3], ['#e8473f', -0.4]] as const) { const st = rod(um, V(Math.sin(a) * 0.08, 0.05, Math.cos(a) * 0.08), V(Math.sin(a) * 0.18, 0.92, Math.cos(a) * 0.18), 0.03, toon(c)); void st; mesh(um, new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), dark, Math.sin(a) * 0.2, 0.98, Math.cos(a) * 0.18); }
  r.solid(-1.95, D / 2 - 0.95, 0.24);
}

function storeMore(r: Room) {
  const { g, D, cz, walls } = r;
  // 關東煮: a steel warmer on its own cart beside the counter, its broth in square wells, skewers standing up
  const od = new THREE.Group(); od.position.set(2.75, 0, cz); g.add(od);
  const steel = new THREE.MeshPhongMaterial({ color: '#d7dde6', shininess: 90 });
  mesh(od, box(0.7, 0.85, 0.55), toon('#e9ecef'), 0, 0.425, 0);
  for (const [lx, lz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) mesh(od, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), toon('#2b2d33'), lx, 0.025, lz);
  mesh(od, box(0.66, 0.16, 0.5), steel, 0, 0.93, 0);
  mesh(od, box(0.62, 0.01, 0.46), toon('#b08a4e'), 0, 1.005, 0); // the broth
  for (const lx of [-0.1, 0.1]) mesh(od, box(0.01, 0.03, 0.46), steel, lx, 1.01, 0);
  mesh(od, box(0.62, 0.03, 0.01), steel, 0, 1.01, 0);
  const oden = [['#fffaf0', 'cube'], ['#e9d7a8', 'disc'], ['#c9a57a', 'ball'], ['#f6e3b8', 'cube'], ['#8a5a3a', 'egg'], ['#e8c47a', 'disc']] as const;
  for (let k = 0; k < 12; k++) {
    const [c, kind] = oden[k % oden.length], x = -0.24 + (k % 6) * 0.095, z = k < 6 ? -0.11 : 0.11;
    const o = kind === 'cube' ? mesh(od, box(0.06, 0.05, 0.06), toon(c), x, 1.02, z) : kind === 'disc' ? mesh(od, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), toon(c), x, 1.015, z) : mesh(od, new THREE.SphereGeometry(0.032, 10, 8), toon(c), x, 1.025, z);
    if (kind === 'egg') o.scale.y = 1.3;
    if (k % 2 === 0) rod(od, V(x, 1.0, z), V(x + 0.02, 1.2, z + 0.01), 0.004, toon('#d9b48a'), 4);
  }
  mesh(od, box(0.2, 0.18, 0.12), toon('#ffffff'), 0.22, 1.1, -0.18); // the cup stack
  const ol = board(['關東煮'], 0.46, 0.16, '#e8473f', '#ffffff'); ol.position.set(0, 0.62, 0.28); od.add(ol);
  r.solid(2.75, cz, 0.45);
  // behind the counter: a tall shelf of the little things you ask for (batteries, cables, umbrellas, plasters)
  const bs = new THREE.Group(); bs.position.set(0, 0, -D / 2 + 0.25); g.add(bs); r.decor(walls.back, bs);
  mesh(bs, box(4.4, 2.2, 0.04), toon('#f0ede6'), 0, 1.1, -0.18);
  for (const sx of [-2.2, 2.2]) mesh(bs, box(0.05, 2.2, 0.4), toon('#d9dee4'), sx, 1.1, 0);
  const small = ['#3b5bb5', '#e8473f', '#ffd447', '#3fae5a', '#2b2d33', '#ff8a3c', '#ffffff', '#c97bd6'];
  for (let lv = 0; lv < 4; lv++) {
    const y = 0.75 + lv * 0.42; mesh(bs, box(4.35, 0.025, 0.36), toon('#d9dee4'), 0, y, 0);
    mesh(bs, box(4.35, 0.035, 0.01), toon('#ffd447'), 0, y + 0.005, 0.18);
    for (let k = 0; k < 22; k++) { const h = 0.12 + ((k * 7 + lv) % 4) * 0.04; mesh(bs, box(0.14, h, 0.12), toon(small[(k * 3 + lv) % small.length]), -2.05 + k * 0.195, y + 0.013 + h / 2, 0.06); }
  }
  // signs hung from the ceiling over the aisles, on fine wires
  for (const [x, t, c] of [[5.0, '新品上市', '#3fae5a'], [-1.4, '第二件六折', '#e8473f']] as const) {
    const sg = board([t], 1.4, 0.4, c, '#ffffff'); sg.position.set(x, r.H - 0.85, 0.3); g.add(sg);
    const sg2 = board([t], 1.4, 0.4, c, '#ffffff'); sg2.position.set(x, r.H - 0.85, 0.29); sg2.rotation.y = Math.PI; g.add(sg2);
    for (const sx of [-0.6, 0.6]) rod(g, V(x + sx, r.H - 0.65, 0.3), V(x + sx, r.H, 0.3), 0.005, toon('#9aa3ad'), 4);
  }
  // posters along the right wall
  poster(r, walls.right, ['夏日冰品', '霜淇淋 $35'], 1.0, 1.3, '#5b8def', '#ffffff', r.W / 2 - 0.02, 1.9, -3.2, -Math.PI / 2);
  poster(r, walls.right, ['集點換', '小雞公仔'], 1.0, 1.3, '#ffd447', '#4a3426', r.W / 2 - 0.02, 1.9, -1.6, -Math.PI / 2);
}

function breakfastMore(r: Room) {
  const { g, W, D, cz, walls } = r;
  // the kitchen behind the counter: a steel worktable on the back wall, a toaster oven, trays of eggs,
  // a sliced loaf in its bag, sauce pumps, and a shelf of bowls and jars above
  const steel = new THREE.MeshPhongMaterial({ color: '#d7dde6', shininess: 80 });
  const wt = new THREE.Group(); wt.position.set(0.6, 0, -D / 2 + 0.35); g.add(wt);
  mesh(wt, box(3.2, 0.05, 0.6), steel, 0, 0.9, 0);
  for (const sx of [-1.55, 1.55]) for (const sz of [-0.27, 0.27]) mesh(wt, box(0.04, 0.9, 0.04), steel, sx, 0.45, sz);
  mesh(wt, box(3.1, 0.03, 0.55), steel, 0, 0.25, 0); // the low shelf
  for (let k = 0; k < 3; k++) mesh(wt, box(0.5, 0.2, 0.4), toon(['#e9d7a8', '#f4efe6', '#c9a57a'][k]), -1.0 + k * 0.6, 0.37, 0); // flour and stock under it
  const ov = new THREE.Group(); ov.position.set(-1.0, 0.925, -0.02); wt.add(ov);
  mesh(ov, box(0.6, 0.36, 0.42), toon('#2b2d33'), 0, 0.18, 0);
  mesh(ov, box(0.42, 0.24, 0.01), new THREE.MeshBasicMaterial({ color: '#ff9a4d' }), -0.06, 0.18, 0.215);
  for (const y of [0.24, 0.12]) mesh(ov, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10).rotateX(Math.PI / 2), toon('#d9dee4'), 0.22, y, 0.22);
  rod(ov, V(-0.26, 0.33, 0.24), V(0.14, 0.33, 0.24), 0.01, toon('#d9dee4'));
  for (let k = 0; k < 2; k++) {
    const tray = new THREE.Group(); tray.position.set(-0.25, 0.925 + k * 0.05, 0.05); wt.add(tray);
    mesh(tray, box(0.36, 0.04, 0.3), toon('#c9b48e'), 0, 0.02, 0);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const e = mesh(tray, new THREE.SphereGeometry(0.03, 10, 8), toon('#f1d9b5'), -0.14 + i * 0.07, 0.055, -0.105 + j * 0.07); e.scale.y = 1.25; }
  }
  { const lf = new THREE.Group(); lf.position.set(0.35, 0.925, 0.02); wt.add(lf);
    mesh(lf, new RoundedBoxGeometry(0.42, 0.2, 0.2, 2, 0.05), new THREE.MeshLambertMaterial({ color: '#f6efe0', transparent: true, opacity: 0.75 }), 0, 0.1, 0);
    for (let k = 0; k < 8; k++) mesh(lf, box(0.04, 0.17, 0.17), toon('#f2dcae'), -0.16 + k * 0.045, 0.09, 0);
    mesh(lf, box(0.06, 0.06, 0.06), toon('#e8473f'), 0.23, 0.12, 0); }
  for (const [x, c] of [[0.85, '#d8262e'], [1.0, '#f4d35e'], [1.15, '#3b2a20']] as const) {
    mesh(wt, new THREE.CylinderGeometry(0.06, 0.06, 0.22, 14), toon(c), x, 1.035, 0.05);
    rod(wt, V(x, 1.15, 0.05), V(x, 1.24, 0.05), 0.008, toon('#ffffff')); mesh(wt, box(0.08, 0.02, 0.025), toon('#ffffff'), x + 0.03, 1.24, 0.05);
  }
  const sh = new THREE.Group(); sh.position.set(0.6, 1.55, -D / 2 + 0.17); g.add(sh); r.decor(walls.back, sh);
  mesh(sh, box(3.0, 0.04, 0.3), steel, 0, 0, 0);
  for (const sx of [-1.3, 1.3]) { const br = mesh(sh, box(0.03, 0.2, 0.25), steel, sx, -0.1, -0.02); br.rotation.x = 0; }
  for (let k = 0; k < 4; k++) for (let n = 0; n < 4; n++) mesh(sh, new THREE.CylinderGeometry(0.09, 0.06, 0.05, 16), toon('#ffffff'), -1.2 + k * 0.24, 0.045 + n * 0.035, 0);
  for (let k = 0; k < 5; k++) { mesh(sh, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 14), new THREE.MeshLambertMaterial({ color: '#e6f4ff', transparent: true, opacity: 0.5 }), 0.1 + k * 0.22, 0.1, 0); mesh(sh, new THREE.CylinderGeometry(0.05, 0.05, 0.11, 14), toon(['#c0392b', '#f1c40f', '#8e5a2b', '#6aa36a', '#e67e22'][k]), 0.1 + k * 0.22, 0.075, 0); mesh(sh, new THREE.CylinderGeometry(0.065, 0.065, 0.025, 14), toon('#c9ced6'), 0.1 + k * 0.22, 0.19, 0); }
  // a drinks fridge on the left wall: bottled milk tea, soy milk and juice behind glass
  const fr = new THREE.Group(); fr.position.set(-W / 2 + 0.4, 0, 3.4); fr.rotation.y = Math.PI / 2; g.add(fr); r.decor(walls.left, fr);
  cabinet(fr, 0.9, 1.9, 0.7, toon('#e9ecef'));
  mesh(fr, box(0.78, 1.55, 0.02), new THREE.MeshBasicMaterial({ color: '#f6fbff' }), 0, 1.0, -0.3);
  for (let lv = 0; lv < 4; lv++) { const y = 0.3 + lv * 0.38; mesh(fr, box(0.78, 0.02, 0.55), toon('#c9ced6'), 0, y, 0); for (let k = 0; k < 6; k++) { const b2 = bottle(['#d9b48a', '#f3ead7', '#ff9a4d', '#ead8b5'][(k + lv) % 4], ['#3fae5a', '#e8473f', '#5b8def'][k % 3], '#ffffff', 0.26); b2.position.set(-0.32 + k * 0.13, y + 0.01, 0.05); fr.add(b2); } }
  mesh(fr, box(0.84, 1.62, 0.03), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.2, depthWrite: false }), 0, 1.0, 0.36);
  rod(fr, V(0.36, 0.7, 0.4), V(0.36, 1.3, 0.4), 0.012, toon('#c9ced6'));
  const fl = board(['冰飲 自取'], 0.7, 0.2, '#3b5bb5', '#ffffff'); fl.position.set(0, 1.8, 0.36); fr.add(fl);
  r.solid(-W / 2 + 0.4, 3.4, 0.55);
  poster(r, walls.left, ['早餐組合', ['A 蛋餅＋紅茶', '55'], ['B 漢堡＋奶茶', '70'], ['C 鐵板麵＋豆漿', '75']], 1.5, 1.1, '#fff6df', '#4a3426', -W / 2 + 0.02, 1.9, -0.4, Math.PI / 2);
  // on the right wall: the morning news on a television up high, a tear-off calendar, and a water dispenser
  const tv = new THREE.Group(); tv.position.set(W / 2 - 0.05, 2.45, -0.6); tv.rotation.y = -Math.PI / 2; g.add(tv); r.decor(walls.right, tv);
  mesh(tv, box(1.2, 0.72, 0.06), toon('#2b2d33'), 0, 0, 0.03);
  const news = printed(1.12, 0.64, 600, (c, Wc, Hc) => { const gr = c.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, '#3a6ea5'); gr.addColorStop(1, '#1e3a5f'); c.fillStyle = gr; c.fillRect(0, 0, Wc, Hc); c.fillStyle = '#ffd447'; c.fillRect(0, Hc * 0.78, Wc, Hc * 0.22); c.fillStyle = '#1e3a5f'; c.font = `900 ${Hc * 0.11}px ${FONT}`; c.textBaseline = 'middle'; c.fillText('今日天氣：晴時多雲 ☀️ 26°C', Wc * 0.04, Hc * 0.89); c.fillStyle = '#ffffff'; c.font = `900 ${Hc * 0.14}px ${FONT}`; c.fillText('小雞晨間新聞', Wc * 0.05, Hc * 0.14); c.fillStyle = '#f4efe6'; c.beginPath(); c.arc(Wc * 0.7, Hc * 0.45, Hc * 0.2, 0, Math.PI * 2); c.fill(); }, 'basic');
  news.position.z = 0.062; tv.add(news);
  mesh(tv, box(0.1, 0.3, 0.1), toon('#9aa3ad'), 0, 0.45, -0.02);
  const cal = new THREE.Group(); cal.position.set(W / 2 - 0.02, 1.75, 2.6); cal.rotation.y = -Math.PI / 2; g.add(cal); r.decor(walls.right, cal);
  mesh(cal, box(0.36, 0.5, 0.02), toon('#e8473f'), 0, 0.05, 0);
  const pg = board(['12月', '19', '星期六'], 0.3, 0.36, '#ffffff', '#c0392b'); pg.position.set(0, -0.02, 0.015); cal.add(pg);
  for (let k = 0; k < 4; k++) mesh(cal, box(0.3, 0.004, 0.006), toon('#e9e2d4'), 0, -0.2 - k * 0.005, 0.02 + k * 0.002);
  const wc = waterCooler(); wc.position.set(W / 2 - 0.45, 0, 3.6); wc.rotation.y = -Math.PI / 2; g.add(wc); r.solid(W / 2 - 0.45, 3.6, 0.35);
  // on every table: a tube of chopsticks and spoons, and an order sheet with a pencil
  for (const [tx, tz] of [[-4, 1.2], [4, 1.2], [-4, -1.6], [4, -1.6]]) {
    const tube = mesh(g, new THREE.CylinderGeometry(0.045, 0.04, 0.14, 14), toon('#c08d58'), tx - 0.32, 0.86, tz + 0.3); void tube;
    for (let k = 0; k < 5; k++) rod(g, V(tx - 0.33 + (k % 3) * 0.012, 0.84, tz + 0.29 + (k % 2) * 0.012), V(tx - 0.33 + (k % 3) * 0.02, 1.0, tz + 0.29), 0.004, toon(k % 2 ? '#e9d7a8' : '#ffffff'), 4);
    const sheet = board(['點餐單', '□ 蛋餅  □ 漢堡', '□ 吐司  □ 奶茶'], 0.21, 0.28, '#ffffff', '#4a3426'); sheet.rotation.x = -Math.PI / 2; sheet.rotation.z = 0.2; sheet.position.set(tx + 0.2, 0.792, tz + 0.18); g.add(sheet);
    rod(g, V(tx + 0.32, 0.795, tz + 0.08), V(tx + 0.4, 0.795, tz + 0.3), 0.005, toon('#ffd447'), 5);
  }
  void cz;
}

function bakeryMore(r: Room) {
  const { g, W, D, walls } = r;
  // a cake fridge on legs near the door: a curved glass front, two shelves of whole cakes and slices
  const cf = new THREE.Group(); cf.position.set(2.7, 0, 0.55); g.add(cf); // (clear of where you come in, and of the way to the counter)
  mesh(cf, box(1.8, 0.8, 0.8), toon('#f4efe6'), 0, 0.45, 0);
  legs(cf, 1.7, 0.7, 0.05, toon('#9aa3ad'));
  mesh(cf, box(1.76, 0.4, 0.76), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.2, shininess: 100, depthWrite: false }), 0, 1.05, 0).castShadow = false;
  for (const [ex, ez] of [[-0.88, -0.38], [0.88, -0.38], [-0.88, 0.38], [0.88, 0.38]]) mesh(cf, box(0.03, 0.4, 0.03), toon('#c9ced6'), ex, 1.05, ez);
  mesh(cf, box(1.8, 0.04, 0.8), toon('#e9e2d4'), 0, 1.25, 0);
  const cakeCols = [['#fff6ea', '#ff7aa2'], ['#5a3a22', '#f4efe6'], ['#fff1c4', '#ffd447'], ['#ffe0ea', '#e8473f']];
  for (let k = 0; k < 4; k++) {
    const [body, top] = cakeCols[k], x = -0.6 + k * 0.4;
    mesh(cf, new THREE.CylinderGeometry(0.15, 0.15, 0.13, 20), toon(body), x, 0.92, 0);
    mesh(cf, new THREE.CylinderGeometry(0.152, 0.152, 0.025, 20), toon(top), x, 0.995, 0);
    for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI * 2; mesh(cf, new THREE.SphereGeometry(0.02, 8, 6), toon(j % 2 ? '#e8473f' : '#ffffff'), x + Math.cos(a) * 0.11, 1.02, Math.sin(a) * 0.11); }
    const tg = board([`$${280 + k * 40}`], 0.14, 0.07, '#ffffff', '#4a3426'); tg.position.set(x, 0.88, 0.28); tg.rotation.x = -0.4; cf.add(tg);
  }
  r.seg(1.8, 0.55, 3.6, 0.55, 0.45);
  // a tall wire rack of loaves in their bags by the right display
  const wr = new THREE.Group(); wr.position.set(W / 2 - 0.55, 0, 3.7); wr.rotation.y = -Math.PI / 2; g.add(wr);
  const wire = toon('#c9ced6');
  for (const sx of [-0.45, 0.45]) for (const sz of [-0.2, 0.2]) rod(wr, V(sx, 0, sz), V(sx, 1.7, sz), 0.012, wire);
  for (let lv = 0; lv < 4; lv++) {
    const y = 0.25 + lv * 0.42; mesh(wr, box(0.92, 0.015, 0.42), wire, 0, y, 0);
    for (let k = 0; k < 3; k++) { const bag = mesh(wr, new RoundedBoxGeometry(0.26, 0.15, 0.17, 2, 0.04), new THREE.MeshLambertMaterial({ color: '#fbf5e8', transparent: true, opacity: 0.85 }), -0.3 + k * 0.3, y + 0.085, 0); void bag; mesh(wr, new RoundedBoxGeometry(0.24, 0.12, 0.15, 2, 0.04), toon(['#e8b04a', '#c98d3a', '#f2dcae'][(k + lv) % 3]), -0.3 + k * 0.3, y + 0.07, 0); mesh(wr, box(0.03, 0.04, 0.03), toon('#e8473f'), -0.3 + k * 0.3 + 0.13, y + 0.08, 0); }
  }
  r.solid(W / 2 - 0.55, 3.7, 0.5);
  // flour sacks stacked by the oven, and menu boards over the displays on both walls
  for (const [x, y, z, ry] of [[-W / 2 + 0.5, 0.18, -D / 2 + 1.7, 0.2], [-W / 2 + 0.55, 0.5, -D / 2 + 1.75, -0.1], [-W / 2 + 0.5, 0.18, -D / 2 + 2.35, -0.15]] as const) {
    const sk = mesh(g, new RoundedBoxGeometry(0.55, 0.32, 0.4, 2, 0.08), toon('#efe6d2'), x, y, z); sk.rotation.y = ry;
    const lb = board(['麵粉', '25kg'], 0.3, 0.2, '#efe6d2', '#8a5a3a'); lb.position.set(x + 0.28, y, z); lb.rotation.y = Math.PI / 2 + ry; g.add(lb);
  }
  r.solid(-W / 2 + 0.5, -D / 2 + 2.0, 0.5);
  poster(r, walls.left, ['今日現烤', ['菠蘿麵包', '25'], ['可頌', '35'], ['法國麵包', '45'], ['生吐司', '80']], 1.6, 1.0, '#5a3a22', '#fff6df', -W / 2 + 0.02, 2.2, 0, Math.PI / 2);
  poster(r, walls.right, ['蛋糕預訂', '生日・彌月', '請洽櫃台'], 1.4, 0.9, '#fff1c4', '#8a5a3a', W / 2 - 0.02, 2.2, -0.2, -Math.PI / 2);
}

function floristMore(r: Room) {
  const { g, W, D, walls } = r;
  // a flower cooler against the back wall: glass doors, bouquets ready in vases on two shelves
  const fc = new THREE.Group(); fc.position.set(-3.6, 0, -D / 2 + 0.45); g.add(fc); r.decor(walls.back, fc);
  cabinet(fc, 1.6, 2.0, 0.7, toon('#f4efe6'));
  mesh(fc, box(1.45, 1.6, 0.02), new THREE.MeshBasicMaterial({ color: '#f2fbff' }), 0, 1.05, -0.3);
  const pet = ['#ff6f91', '#ffd447', '#ffffff', '#c58bff', '#ff9a4d'];
  for (let lv = 0; lv < 2; lv++) {
    const y = 0.35 + lv * 0.8; mesh(fc, box(1.45, 0.02, 0.6), toon('#c9ced6'), 0, y, 0);
    for (let k = 0; k < 4; k++) {
      const x = -0.55 + k * 0.37;
      mesh(fc, new THREE.CylinderGeometry(0.07, 0.06, 0.22, 14), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.55 }), x, y + 0.12, 0);
      for (let f = 0; f < 7; f++) { const a = f * 2.2, rr = f ? 0.06 : 0; rod(fc, V(x, y + 0.15, 0), V(x + Math.cos(a) * rr, y + 0.42, Math.sin(a) * rr), 0.005, toon('#4f8f45'), 4); mesh(fc, new THREE.SphereGeometry(0.04, 10, 8), toon(pet[(k + f + lv) % pet.length]), x + Math.cos(a) * rr, y + 0.45, Math.sin(a) * rr); }
    }
  }
  mesh(fc, box(1.5, 1.7, 0.03), new THREE.MeshLambertMaterial({ color: '#dff3ff', transparent: true, opacity: 0.2, depthWrite: false }), 0, 1.05, 0.36);
  for (const sx of [-0.05, 0.05]) rod(fc, V(sx, 0.7, 0.4), V(sx, 1.4, 0.4), 0.01, toon('#c9ced6'));
  r.solid(-3.6, -D / 2 + 0.45, 0.8);
  // dried bunches hung upside down from a rail on the left wall
  const rail = new THREE.Group(); rail.position.set(-W / 2 + 0.12, 2.5, 0.2); rail.rotation.y = Math.PI / 2; g.add(rail); r.decor(walls.left, rail);
  rod(rail, V(-1.6, 0, 0), V(1.6, 0, 0), 0.02, toon('#8a5f3c'));
  for (const ex of [-1.6, 1.6]) mesh(rail, box(0.04, 0.12, 0.12), toon('#8a5f3c'), ex, 0, -0.06);
  for (let k = 0; k < 7; k++) {
    const x = -1.35 + k * 0.45, dry = ['#c9a57a', '#b5838d', '#d9c28a', '#a3b18a'][k % 4];
    rod(rail, V(x, 0, 0), V(x, -0.15, 0), 0.004, toon('#c9ced6'), 4);
    mesh(rail, new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), toon('#e8473f'), x, -0.17, 0);
    for (let f = 0; f < 6; f++) { const a = f * 1.05; rod(rail, V(x, -0.18, 0), V(x + Math.cos(a) * 0.06, -0.55, Math.sin(a) * 0.06), 0.004, toon('#8a7a5a'), 4); mesh(rail, new THREE.SphereGeometry(0.035, 8, 6), toon(dry), x + Math.cos(a) * 0.065, -0.58, Math.sin(a) * 0.065); }
  }
  // a three-step plant stand of potted greens by the door
  const ps = new THREE.Group(); ps.position.set(2.6, 0, D / 2 - 1.3); ps.rotation.y = -0.3; g.add(ps);
  for (let st = 0; st < 3; st++) {
    mesh(ps, box(1.2, 0.04, 0.32), toon('#c08d58'), 0, 0.3 + st * 0.35, -st * 0.3);
    for (let k = 0; k < 3; k++) { const pl = pottedPlant(0.5 + (k % 2) * 0.1, ['#4f8f45', '#6aa36a', '#3f7f3a'][k]); pl.position.set(-0.4 + k * 0.4, 0.32 + st * 0.35, -st * 0.3); ps.add(pl); }
  }
  for (const sx of [-0.58, 0.58]) { rod(ps, V(sx, 0, 0.14), V(sx, 1.05, -0.74), 0.02, toon('#a8784a')); rod(ps, V(sx, 0, -0.75), V(sx, 1.05, -0.74), 0.02, toon('#a8784a')); }
  r.solid(2.6, D / 2 - 1.6, 0.75);
  // ribbon spools on the counter, and posters on the right wall
  for (let k = 0; k < 4; k++) { const sp = mesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), toon(['#ff6f91', '#ffd447', '#c58bff', '#ffffff'][k]), 1.2 + k * 0.17, 1.09, r.cz - 0.1); sp.rotation.x = Math.PI / 2; }
  poster(r, walls.right, ['花束訂製', '生日・告白・畢業'], 1.2, 1.0, '#ffe6ef', '#c0392b', W / 2 - 0.02, 2.3, 2.4, -Math.PI / 2);
}

/** a hollow cabinet open at the front (+z): back, sides, top and base, so what's on its shelves shows */
function cabinet(g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, y0 = 0) {
  const t = 0.05;
  mesh(g, box(w, h, t), m, 0, y0 + h / 2, -d / 2 + t / 2);
  for (const sx of [-1, 1]) mesh(g, box(t, h, d), m, sx * (w / 2 - t / 2), y0 + h / 2, 0);
  mesh(g, box(w, t * 2, d), m, 0, y0 + h - t, 0); mesh(g, box(w, 0.12, d), m, 0, y0 + 0.06, 0);
}
/** four legs under a cabinet */
function legs(g: THREE.Object3D, w: number, d: number, h: number, m: THREE.Material) {
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mesh(g, new THREE.CylinderGeometry(0.025, 0.025, h, 8), m, sx * w / 2, h / 2, sz * d / 2);
}

export function furnish(r: Room) {
  common(r);
  if (r.id === 'store') { store(r); storeMore(r); }
  else if (r.id === 'breakfast') { breakfast(r); breakfastMore(r); }
  else if (r.id === 'bakery') { bakery(r); bakeryMore(r); }
  else if (r.id === 'florist') { florist(r); floristMore(r); }
  else if (r.id === 'broker') broker(r);
  else if (r.id === 'household') { household(r); householdMore(r); }
  else if (r.id === 'furniture') furnitureShop(r);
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
 * 小雞證券交易所's hall: a two-storey banking hall under a coffered barrel vault, like the old stock
 * exchanges. A gallery runs down both sides on timber columns and brackets, with a turned balustrade
 * and arched windows above it. In the middle stands the round trading desk with its terminals facing
 * out (you trade at them) and the staff inside; over it a ring ticker hangs from the vault round a
 * golden-egg chandelier. At the back the long counter with the fox broker and two clerks, under a wall
 * of screens; down the sides, arched teller windows behind glass, with brass posts and red ropes to
 * queue at. In the front-left corner the lounge: two benches over a coffee table, a coffee machine,
 * posters and a little golden bull; by the way out a bench, plants, a water cooler and the notice.
 * The screens are painted by the stock module as prices move.
 */
function broker(r: Room) {
  const { g, W, D, H, walls, cz } = r;
  const wood = toon('#8a5a32'), woodL = toon('#a8744a'), woodD = toon('#5e3a1e'), brass = new THREE.MeshPhongMaterial({ color: '#d4a43c', shininess: 90, specular: '#fff0c0' });
  const cream = toon('#f6ead2'), frameM = toon('#1c1f25'), white = toon('#fbf7ee'), steel = toon('#3a3f4a');
  const red = toon('#b8282e');
  /** wood with sunk panels: a canvas grain with darker panel lines, repeated every `pw` metres */
  const panelWood = (len: number, h: number, pw = 0.9) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d')!;
    x.fillStyle = '#93603a'; x.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 140; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '60,35,15' : '190,140,90'},${0.08 + Math.random() * 0.08})`; x.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 2); }
    x.strokeStyle = 'rgba(50,28,12,.75)'; x.lineWidth = 6; x.strokeRect(26, 26, 204, 204);
    x.strokeStyle = 'rgba(230,180,120,.45)'; x.lineWidth = 3; x.strokeRect(32, 32, 192, 192);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(len / pw)), Math.max(1, Math.round(h / pw))); t.anisotropy = 8;
    return new THREE.MeshLambertMaterial({ map: t });
  };
  const signBoard = (text: string, w: number, h: number, bg = '#5e3a1e', fg = '#f6dc8a') => printed(w, h, 600, (c, W2, H2) => {
    c.fillStyle = '#d4a43c'; c.fillRect(0, 0, W2, H2); c.fillStyle = bg; c.fillRect(H2 * 0.07, H2 * 0.07, W2 - H2 * 0.14, H2 * 0.86);
    c.fillStyle = fg; c.font = `900 ${H2 * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W2 / 2, H2 * 0.54, W2 * 0.84);
  });
  /** a person-sized chick at work, its name tag hidden (they're staff, not players) */
  const staff = (x: number, y: number, z: number, ry: number, acc: 'none' | 'glasses' | 'headphones' = 'none', role = '') => {
    const c = new Chick({ species: 'chick', style: 'mochi', color: '#ffd84a', acc, name: role || '交易員', npc: true });
    if (!role) c.root.traverse((o) => { if (o instanceof THREE.Sprite) o.visible = false; }); // (a clerk with a job to tell you about wears a name tag)
    c.root.position.set(x, y, z); c.root.rotation.y = ry; g.add(c.root); return c;
  };

  // ---- the walls: a panelled timber dado all round, pilasters, sconces ----
  const DADO = 1.15;
  for (const [wall, x, z, len, ry] of [[walls.back, 0, -D / 2 + 0.03, W, 0], [walls.front, 0, D / 2 - 0.03, W, Math.PI], [walls.left, -W / 2 + 0.03, 0, D, Math.PI / 2], [walls.right, W / 2 - 0.03, 0, D, -Math.PI / 2]] as const) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, DADO), panelWood(len, DADO, 1.15)); p.position.set(x, DADO / 2 + 0.14, z); p.rotation.y = ry; g.add(p);
    const cap = new THREE.Mesh(box(len, 0.06, 0.06), woodD); cap.position.set(x, DADO + 0.17, z); cap.rotation.y = ry; g.add(cap);
    r.decor(wall, p, cap);
  }
  const sconce = (wall: Wall, x: number, y: number, z: number, ry: number) => {
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = ry; g.add(s); r.decor(wall, s);
    mesh(s, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), brass, 0, 0, 0.015).rotation.x = Math.PI / 2;
    rod(s, V(0, 0, 0.02), V(0, 0.08, 0.2), 0.012, brass); rod(s, V(0, 0.08, 0.2), V(0, 0.12, 0.24), 0.012, brass);
    mesh(s, new THREE.CylinderGeometry(0.035, 0.05, 0.05, 12), brass, 0, 0.14, 0.24);
    mesh(s, new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff1cc' }), 0, 0.24, 0.24);
  };

  // ---- the vault: a barrel vault across the hall, coffered between transverse ribs, the end walls
  // filled up to it ----
  const RV = 16, AV = Math.asin(W / 2 / RV), YC = H - RV * Math.cos(AV), crown = YC + RV;
  { const vg = new THREE.CylinderGeometry(RV, RV, D, 40, 1, true, Math.PI - AV, AV * 2); vg.rotateX(Math.PI / 2);
    const vc = document.createElement('canvas'); vc.width = vc.height = 256; const x = vc.getContext('2d')!;
    x.fillStyle = '#f3e2c2'; x.fillRect(0, 0, 256, 256); // a coffer: a sunk square with a rosette
    x.fillStyle = '#e2cba2'; x.fillRect(20, 20, 216, 216); x.fillStyle = '#f0dcb6'; x.fillRect(40, 40, 176, 176);
    x.fillStyle = '#d9b97e'; x.beginPath(); x.arc(128, 128, 26, 0, 7); x.fill(); x.fillStyle = '#f6e7c8'; x.beginPath(); x.arc(128, 128, 12, 0, 7); x.fill();
    const vt = new THREE.CanvasTexture(vc); vt.colorSpace = THREE.SRGBColorSpace; vt.wrapS = vt.wrapT = THREE.RepeatWrapping; vt.repeat.set(12, 9); vt.anisotropy = 8;
    mesh(g, vg, new THREE.MeshLambertMaterial({ map: vt, side: THREE.BackSide }), 0, YC, 0);
    for (let k = 0; k <= 6; k++) { // the ribs, in timber
      const z = -D / 2 + 0.15 + (k * (D - 0.3)) / 6, rib = mesh(g, new THREE.TorusGeometry(RV - 0.08, 0.14, 8, 40, AV * 2), wood, 0, YC, z); rib.rotation.z = Math.PI / 2 - AV;
    }
    for (const s of [-1, 1]) mesh(g, box(0.4, 0.3, D), woodD, s * (W / 2 - 0.2), H - 0.1, 0); // the wall plates the vault springs from
    const lun = new THREE.Shape(); lun.moveTo(-W / 2, H);
    for (let k = 0; k <= 24; k++) { const a = -AV + (k * 2 * AV) / 24; lun.lineTo(RV * Math.sin(a), YC + RV * Math.cos(a)); }
    lun.lineTo(W / 2, H); lun.lineTo(-W / 2, H);
    const lg = new THREE.ShapeGeometry(lun, 4), plasterM = new THREE.MeshBasicMaterial({ map: tex('tex-plaster', W / 5, (crown - H) / 5), color: '#f0dcb8' });
    { const uv = lg.attributes.uv, pos = lg.attributes.position; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + W / 2) / W, (pos.getY(i) - H) / (crown - H)); }
    const lb = mesh(g, lg, plasterM, 0, 0, -D / 2 + 0.02); r.decor(walls.back, lb);
    const lf = mesh(g, lg, plasterM, 0, 0, D / 2 - 0.02); lf.rotation.y = Math.PI; r.decor(walls.front, lf);
    // the name in gilt letters on the back lunette, a fan window in the front one
    const nm = printed(6.4, 0.9, 400, (c, W2, H2) => { c.clearRect(0, 0, W2, H2); c.fillStyle = '#b8862c'; c.font = `900 ${H2 * 0.72}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('小雞證券交易所', W2 / 2 + 3, H2 / 2 + 3, W2 * 0.96); c.fillStyle = '#f2c75c'; c.fillText('小雞證券交易所', W2 / 2, H2 / 2, W2 * 0.96); });
    (nm.material as THREE.MeshLambertMaterial).transparent = true; nm.position.set(0, H + 1.1, -D / 2 + 0.05); g.add(nm); r.decor(walls.back, nm);
    const fan = new THREE.Group(); fan.position.set(0, H + 0.2, D / 2 - 0.05); fan.rotation.y = Math.PI; g.add(fan); r.decor(walls.front, fan);
    mesh(fan, new THREE.CircleGeometry(2.0, 32, 0, Math.PI), skyGlass, 0, 0, 0);
    mesh(fan, new THREE.TorusGeometry(2.05, 0.1, 8, 32, Math.PI), wood, 0, 0, 0.03);
    for (let k = 1; k < 8; k++) { const a = (k * Math.PI) / 8, b2 = mesh(fan, box(0.05, 2.0, 0.05), wood, Math.cos(a), Math.sin(a), 0.03); b2.rotation.z = a - Math.PI / 2; }
    mesh(fan, new THREE.TorusGeometry(0.8, 0.05, 6, 24, Math.PI), wood, 0, 0, 0.03);
    mesh(fan, box(4.3, 0.12, 0.08), wood, 0, 0, 0.03);
  }

  // ---- the galleries down both sides: a timber deck on brackets and columns, a turned balustrade ----
  const GD = 2.0, GY = 4.6, GX = W / 2 - GD; // depth, the deck's underside, its front edge's x
  const balGeo = new THREE.LatheGeometry([V(0.035, 0, 0), V(0.035, 0.06, 0), V(0.05, 0.12, 0), V(0.025, 0.3, 0), V(0.045, 0.55, 0), V(0.03, 0.7, 0), V(0.04, 0.74, 0)].map((v) => new THREE.Vector2(v.x, v.y)), 10);
  const bals = new THREE.InstancedMesh(balGeo, woodL, 2 * 80), m4 = new THREE.Matrix4(); let nb = 0;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - GD / 2);
    mesh(g, box(GD, 0.3, D - 0.1), wood, x, GY + 0.15, 0);
    mesh(g, box(0.12, 0.42, D - 0.1), woodD, s * GX, GY + 0.1, 0); // the fascia
    mesh(g, box(0.18, 0.06, D - 0.1), woodL, s * GX, GY + 0.33, 0);
    mesh(g, box(0.16, 0.07, D - 0.1), woodD, s * GX, GY + 0.36 + 0.78, 0); // the handrail
    mesh(g, box(0.1, 0.05, D - 0.1), woodD, s * GX, GY + 0.36 + 0.03, 0);
    for (let z = -D / 2 + 0.3; z < D / 2 - 0.2; z += 0.22) { m4.makeTranslation(s * GX, GY + 0.36 + 0.04, z); bals.setMatrixAt(nb++, m4); }
    for (const z of [-D / 2 + 0.25, -D / 4, 0, D / 4, D / 2 - 0.25]) mesh(g, box(0.16, 0.9, 0.16), woodD, s * GX, GY + 0.75, z); // newel posts
    // the columns under it, square and panelled, with a moulded capital and base
    for (const z of [-8.2, 0, 8.2]) {
      mesh(g, box(0.36, GY - 0.3, 0.36), woodL, s * GX, (GY - 0.3) / 2 + 0.15, z);
      mesh(g, box(0.48, 0.15, 0.48), woodD, s * GX, 0.075, z); mesh(g, box(0.48, 0.15, 0.48), woodD, s * GX, GY - 0.08, z);
      for (const f of [-1, 1]) mesh(g, box(0.02, GY - 0.8, 0.12), wood, s * GX + f * 0.185, GY / 2, z);
      r.solid(s * GX, z, 0.32);
      // a sconce on its face to the hall
      sconce(walls[s < 0 ? 'left' : 'right'], s * GX - s * 0.19, 3.0, z, -s * Math.PI / 2);
    }
    // brackets under the deck along the wall
    for (let z = -6; z <= 6; z += 3) { const br = new THREE.Group(); br.position.set(s * (W / 2 - 0.02), GY - 0.02, z); g.add(br);
      mesh(br, box(0.5, 0.12, 0.14), woodD, -s * 0.25, -0.06, 0); rod(br, V(0, -0.6, 0), V(-s * 0.48, -0.08, 0), 0.04, woodD); r.decor(walls[s < 0 ? 'left' : 'right'], br); }
    // upstairs: arched windows in the wall over the gallery, a sconce between each
    for (const z of [-6, -2, 2, 6]) {
      const wn = archWindow(1.3, 1.9, wood); wn.position.set(s * (W / 2 - 0.04), GY + 1.0, z); wn.rotation.y = -s * Math.PI / 2; g.add(wn); r.decor(walls[s < 0 ? 'left' : 'right'], wn);
    }
    for (const z of [-4, 0, 4]) sconce(walls[s < 0 ? 'left' : 'right'], s * (W / 2 - 0.03), GY + 2.4, z, -s * Math.PI / 2);
  }
  bals.count = nb; g.add(bals);

  // ---- the floor: an inlaid ring round the desk ----
  { const ring = mesh(g, new THREE.RingGeometry(3.9, 4.15, 64), toon('#b48a5a'), BROKER_DESK.x, 0.009, BROKER_DESK.z); ring.rotation.x = -Math.PI / 2;
    const ring2 = mesh(g, new THREE.RingGeometry(4.25, 4.3, 64), toon('#b48a5a'), BROKER_DESK.x, 0.009, BROKER_DESK.z); ring2.rotation.x = -Math.PI / 2; }

  // ---- the round trading desk: a panelled ring of timber with a gap at the back for the staff, a
  // worktop, terminals facing out, the staff inside on a raised floor ----
  { const dk = new THREE.Group(); dk.position.set(BROKER_DESK.x, 0, BROKER_DESK.z); g.add(dk);
    const RO = BROKER_DESK.r - 0.1, RI = 2.05, GAP = 0.5, T0 = Math.PI + GAP, TL = Math.PI * 2 - GAP * 2, DH = 1.0;
    mesh(dk, new THREE.CylinderGeometry(RO, RO, DH - 0.12, 64, 1, true, T0, TL), panelWood(RO * TL, DH, 0.8), 0, 0.12 + (DH - 0.12) / 2, 0);
    mesh(dk, new THREE.CylinderGeometry(RO + 0.02, RO + 0.04, 0.12, 64, 1, true, T0, TL), woodD, 0, 0.06, 0); // the plinth
    mesh(dk, new THREE.CylinderGeometry(RI, RI, DH, 48, 1, true, T0, TL), toon('#7a4e2c', { side: THREE.BackSide }), 0, DH / 2, 0);
    const top = new THREE.Shape(); const a0 = Math.PI / 2 + GAP, a1 = Math.PI / 2 - GAP + Math.PI * 2;
    top.absarc(0, 0, RO + 0.12, a0, a1, false); top.absarc(0, 0, RI - 0.08, a1, a0, true);
    const tg = new THREE.ExtrudeGeometry(top, { depth: 0.06, bevelEnabled: false, curveSegments: 64 }); tg.rotateX(-Math.PI / 2);
    mesh(dk, tg, toon('#6b4226'), 0, DH, 0);
    const lip = new THREE.CylinderGeometry(RO + 0.12, RO + 0.12, 0.03, 64, 1, true, T0, TL); mesh(dk, lip, brass, 0, DH + 0.045, 0); // a brass edge
    for (const s of [-1, 1]) { const a = Math.PI + s * GAP, end = mesh(dk, box(0.08, DH, RO - RI + 0.1), woodD, Math.sin(a) * (RO + RI) / 2, DH / 2, Math.cos(a) * (RO + RI) / 2); end.rotation.y = a; }
    // the staff's raised floor inside, and its step at the gap
    mesh(dk, new THREE.CylinderGeometry(RI - 0.02, RI - 0.02, 0.34, 48), toon('#a07850'), 0, 0.17, 0);
    mesh(dk, box(0.9, 0.17, 0.4), toon('#a07850'), 0, 0.085, -RI - 0.1);
    // the terminals: each a monitor on a stand facing out, with its keyboard and mouse
    const keyGeo = new RoundedBoxGeometry(0.017, 0.009, 0.017, 1, 0.003), keyM = toon('#3a3e46'), caseM = toon('#22252b');
    for (const a of BROKER_TERMINALS) {
      const t = new THREE.Group(); t.position.set(Math.sin(a) * 2.42, DH + 0.06, Math.cos(a) * 2.42); t.rotation.y = a; dk.add(t);
      mesh(t, new THREE.CylinderGeometry(0.09, 0.1, 0.012, 20), caseM, 0, 0.006, -0.05).scale.set(1.3, 1, 0.9);
      const nk = mesh(t, new RoundedBoxGeometry(0.06, 0.3, 0.025, 2, 0.01), caseM, 0, 0.16, -0.07); nk.rotation.x = 0.12;
      const mon = new THREE.Group(); mon.position.set(0, 0.4, -0.04); mon.rotation.x = -0.06; t.add(mon);
      mesh(mon, new RoundedBoxGeometry(0.62, 0.38, 0.035, 2, 0.008), caseM, 0, 0, 0);
      mesh(mon, new RoundedBoxGeometry(0.28, 0.18, 0.05, 2, 0.02), caseM, 0, 0, -0.03);
      const scr = ledPanel('terminal', 0.59, 0.335, 1000); scr.position.z = 0.0185; mon.add(scr);
      mesh(mon, new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: '#4cd964' }), 0.28, -0.176, 0.018);
      const kb = new THREE.Group(); kb.position.set(0, 0.0, 0.26); t.add(kb);
      mesh(kb, new RoundedBoxGeometry(0.44, 0.016, 0.15, 2, 0.006), caseM, 0, 0.008, 0);
      const keys = new THREE.InstancedMesh(keyGeo, keyM, 101); let n = 0; const k4 = new THREE.Matrix4();
      for (let row = 0; row < 5; row++) for (let c = 0; c < 20; c++) { if (row === 4 && c > 4 && c < 15) continue; k4.makeTranslation(-0.2 + c * 0.021, 0.02, -0.055 + row * 0.027); keys.setMatrixAt(n++, k4); }
      k4.compose(V(0, 0.02, 0.053), new THREE.Quaternion(), V(11, 1, 1)); keys.setMatrixAt(n++, k4); keys.count = n; kb.add(keys);
      const ms = mesh(t, new THREE.SphereGeometry(0.03, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), white, 0.33, 0.002, 0.25); ms.scale.set(1, 0.55, 1.5);
      mesh(t, new RoundedBoxGeometry(0.2, 0.004, 0.2, 2, 0.002), toon('#1f3a5f'), 0.33, 0.0, 0.25);
    }
    // inside: the staff's own screens facing in, and three traders at them (one on the phone)
    for (const a of [Math.PI * 0.78, -Math.PI * 0.78]) {
      const t = new THREE.Group(); t.position.set(Math.sin(a) * 2.2, DH + 0.06, Math.cos(a) * 2.2); t.rotation.y = a + Math.PI; dk.add(t);
      mesh(t, new RoundedBoxGeometry(0.5, 0.32, 0.03, 2, 0.008), caseM, 0, 0.32, 0.0);
      const ss = ledPanel('terminal', 0.47, 0.28, 900); ss.position.set(0, 0.32, 0.016); t.add(ss);
      rod(t, V(0, 0.0, -0.02), V(0, 0.17, -0.01), 0.015, caseM);
      // (a trader's chair, pushed in: the desk is too tight for a chick our size to stand in it)
      const ch = new THREE.Group(); ch.position.set(Math.sin(a) * 1.65, 0.34, Math.cos(a) * 1.65); ch.rotation.y = a; dk.add(ch);
      mesh(ch, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), steel, 0, 0.21, 0);
      for (let k = 0; k < 5; k++) { const la = (k / 5) * Math.PI * 2; rod(ch, V(0, 0.04, 0), V(Math.cos(la) * 0.26, 0.03, Math.sin(la) * 0.26), 0.015, steel); mesh(ch, new THREE.SphereGeometry(0.03, 8, 6), toon('#1c1f25'), Math.cos(la) * 0.26, 0.03, Math.sin(la) * 0.26); }
      mesh(ch, new RoundedBoxGeometry(0.46, 0.08, 0.44, 2, 0.03), toon('#2b2d33'), 0, 0.46, 0);
      const bk2 = mesh(ch, new RoundedBoxGeometry(0.44, 0.5, 0.07, 2, 0.03), toon('#2b2d33'), 0, 0.78, -0.22); bk2.rotation.x = -0.08;
    }
    // the desk's little BUY / SELL signs, as traders hold up
    for (const [a, t, c] of [[0.3, 'BUY', '#2f9e4a'], [-0.32, 'SELL', '#c8323a'], [Math.PI * 0.5, 'BUY', '#2f7fd3']] as const) {
      const sg = new THREE.Group(); sg.position.set(Math.sin(a) * 2.25, DH + 0.06, Math.cos(a) * 2.25); sg.rotation.y = a; dk.add(sg);
      rod(sg, V(0, 0, 0), V(0, 0.3, 0), 0.008, steel);
      const pl = printed(0.24, 0.14, 1200, (x, W2, H2) => { x.fillStyle = c; x.fillRect(0, 0, W2, H2); x.fillStyle = '#ffffff'; x.font = `900 ${H2 * 0.6}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, W2 / 2, H2 / 2); });
      pl.position.set(0, 0.36, 0); sg.add(pl); const bk = pl.clone(); bk.rotation.y = Math.PI; bk.position.z = -0.002; sg.add(bk);
    }
    r.solid(BROKER_DESK.x, BROKER_DESK.z, BROKER_DESK.r);
  }

  // ---- over it: the ring ticker hung from the vault, and the golden-egg chandelier ----
  { const TY = 6.4, TR = 3.6;
    mesh(g, new THREE.CylinderGeometry(TR, TR, 0.9, 64, 1, true), toon('#1c1f25', { side: THREE.DoubleSide }), BROKER_DESK.x, TY, BROKER_DESK.z);
    for (const y of [TY - 0.47, TY + 0.47]) mesh(g, new THREE.TorusGeometry(TR, 0.04, 6, 64), brass, BROKER_DESK.x, y, BROKER_DESK.z).rotation.x = Math.PI / 2;
    for (const [rr, side] of [[TR + 0.012, THREE.FrontSide], [TR - 0.012, THREE.BackSide]] as const) {
      const tk = ledPanel('ticker', Math.PI * 2 * TR, 0.6, 200);
      const cg = new THREE.CylinderGeometry(rr, rr, 0.6, 64, 1, true);
      if (side === THREE.BackSide) { const uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); } // read from inside, so not mirrored
      (tk as THREE.Mesh).geometry = cg; (tk.material as THREE.MeshBasicMaterial).side = side;
      tk.position.set(BROKER_DESK.x, TY, BROKER_DESK.z); g.add(tk);
    }
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; rod(g, V(BROKER_DESK.x + Math.sin(a) * TR, TY + 0.47, BROKER_DESK.z + Math.cos(a) * TR), V(BROKER_DESK.x + Math.sin(a) * 1.0, crown - 0.05, BROKER_DESK.z + Math.cos(a) * 1.0), 0.012, brass); }
    // the chandelier: a brass rose on the vault, a chain, a ring of arms with glass globes, crystal
    // drops, and the golden egg at its heart
    const ch = new THREE.Group(); ch.position.set(BROKER_DESK.x, 5.4, BROKER_DESK.z); g.add(ch);
    mesh(g, new THREE.CylinderGeometry(0.35, 0.2, 0.12, 20), brass, BROKER_DESK.x, crown - 0.06, BROKER_DESK.z);
    rod(g, V(BROKER_DESK.x, 6.9, BROKER_DESK.z), V(BROKER_DESK.x, crown - 0.1, BROKER_DESK.z), 0.018, brass);
    const prof: THREE.Vector2[] = []; for (let k = 0; k <= 20; k++) { const t = (k / 20) * Math.PI, y = -Math.cos(t); prof.push(new THREE.Vector2(Math.max(0.001, Math.sin(t) * (1 - 0.18 * y) * 0.42), (y + 1) * 0.58)); }
    mesh(ch, new THREE.LatheGeometry(prof, 32), new THREE.MeshPhongMaterial({ color: '#e6b53c', shininess: 120, specular: '#fff6d0', emissive: '#4a3000' }), 0, 0.15, 0);
    mesh(ch, new THREE.TorusGeometry(0.75, 0.025, 6, 40), brass, 0, 0.3, 0).rotation.x = Math.PI / 2;
    mesh(ch, new THREE.CylinderGeometry(0.06, 0.04, 0.3, 12), brass, 0, 1.4, 0);
    const globeM = new THREE.MeshBasicMaterial({ color: '#fff3d2' });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, x = Math.cos(a) * 0.95, z = Math.sin(a) * 0.95;
      const arm = new THREE.CatmullRomCurve3([V(Math.cos(a) * 0.3, 0.55, Math.sin(a) * 0.3), V(Math.cos(a) * 0.7, 0.4, Math.sin(a) * 0.7), V(x, 0.5, z)]);
      ch.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 10, 0.018, 6), brass));
      mesh(ch, new THREE.CylinderGeometry(0.05, 0.035, 0.06, 12), brass, x, 0.52, z);
      mesh(ch, new THREE.SphereGeometry(0.09, 14, 10), globeM, x, 0.62, z);
    }
    const crys = new THREE.MeshPhongMaterial({ color: '#f4fbff', transparent: true, opacity: 0.75, shininess: 120, specular: '#ffffff' });
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const cr = mesh(ch, new THREE.OctahedronGeometry(0.035, 0), crys, Math.cos(a) * 0.75, 0.2 - (k % 2) * 0.06, Math.sin(a) * 0.75); cr.scale.set(0.7, 1.6, 0.7); rod(ch, V(Math.cos(a) * 0.75, 0.3, Math.sin(a) * 0.75), V(Math.cos(a) * 0.75, 0.25 - (k % 2) * 0.06, Math.sin(a) * 0.75), 0.003, brass); }
  }

  // ---- the back: the long counter with the fox broker and two clerks, the wall of screens ----
  { const CL = 10.4, cg = new THREE.Group(); cg.position.set(0, 0, cz); g.add(cg);
    mesh(cg, box(CL, 0.98, 0.6), panelWood(CL, 0.98, 0.98), 0, 0.12 + 0.49, 0.0);
    mesh(cg, box(CL + 0.04, 0.12, 0.64), woodD, 0, 0.06, 0);
    mesh(cg, new RoundedBoxGeometry(CL + 0.2, 0.06, 0.78, 2, 0.02), toon('#e9dcc2'), 0, 1.13, 0.04); // a marble top
    mesh(cg, box(CL + 0.2, 0.02, 0.02), brass, 0, 1.1, 0.43);
    // the staff's raised floor behind it
    mesh(cg, new RoundedBoxGeometry(CL + 0.6, 0.36, 1.6, 2, 0.03), toon('#a07850'), 0, 0.18, -1.1);
    mesh(cg, box(CL + 0.6, 0.02, 1.6), new THREE.MeshLambertMaterial({ map: tex('tex-wood', 5, 1), color: '#d9b48a' }), 0, 0.37, -1.1);
    // on it: numbered windows, the clerks' screens (their backs to you), a bell, pens, leaflets
    ([[-3.4, '1', '開戶・查詢'], [0, '2', '交易・領款'], [3.4, '3', '理財諮詢']] as const).forEach(([x, n, t]) => {
      const st = printed(0.62, 0.2, 1400, (c, W2, H2) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#8a5a32'; c.beginPath(); c.arc(H2 * 0.55, H2 / 2, H2 * 0.36, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.font = `900 ${H2 * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, H2 * 0.55, H2 * 0.53); c.fillStyle = '#3b2a20'; c.font = `800 ${H2 * 0.34}px ${FONT}`; c.textAlign = 'left'; c.fillText(t, H2 * 1.08, H2 / 2, W2 - H2 * 1.08 - 10); });
      st.position.set(x + 0.55, 1.28, 0.36); st.rotation.x = -0.22; cg.add(st);
      mesh(cg, new RoundedBoxGeometry(0.44, 0.02, 0.1, 2, 0.008), brass, x + 0.55, 1.17, 0.32);
      const sm = new THREE.Group(); sm.position.set(x - 0.45, 1.16, -0.15); sm.rotation.y = 0.3; cg.add(sm);
      mesh(sm, new THREE.CylinderGeometry(0.09, 0.1, 0.012, 20), toon('#2b2d33'), 0, 0.006, 0);
      rod(sm, V(0, 0.01, 0.03), V(0, 0.2, 0.05), 0.016, toon('#2b2d33'));
      mesh(sm, new RoundedBoxGeometry(0.5, 0.3, 0.03, 2, 0.008), frameM, 0, 0.3, 0.05);
      for (let k = 0; k < 4; k++) mesh(sm, box(0.3, 0.008, 0.004), steel, 0, 0.22 + k * 0.03, 0.068);
    });
    { const bell = new THREE.Group(); bell.position.set(-1.6, 1.16, 0.25); cg.add(bell);
      mesh(bell, new THREE.CylinderGeometry(0.05, 0.055, 0.015, 18), toon('#2b2d33'), 0, 0.008, 0);
      mesh(bell, new THREE.SphereGeometry(0.045, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0.016, 0);
      rod(bell, V(0, 0.06, 0), V(0, 0.075, 0), 0.006, steel); }
    { const pen = new THREE.Group(); pen.position.set(1.6, 1.16, 0.3); cg.add(pen);
      mesh(pen, new THREE.CylinderGeometry(0.035, 0.04, 0.015, 16), brass, 0, 0.008, 0); rod(pen, V(0, 0.015, 0), V(0, 0.13, -0.04), 0.006, toon('#2f5fbf')); }
    staff(-3.4, 0.38, cz - 1.0, 0, 'glasses', '開戶專員'); staff(3.4, 0.38, cz - 1.0, 0, 'none', '理財專員'); // (in the room's frame, behind the counter)
    r.seg(-CL / 2, cz, CL / 2, cz, 0.5); r.seg(-CL / 2 - 0.3, cz - 0.3, -CL / 2 - 0.3, -D / 2, 0.3); r.seg(CL / 2 + 0.3, cz - 0.3, CL / 2 + 0.3, -D / 2, 0.3);
  }
  // the screens: three big boards high on the back wall (prices, the index's day, more prices), and a
  // row of three over the counter; each in a dark frame with a brass edge
  const screen = (kind: 'hall' | 'terminal' | 'index', x: number, y: number, w: number, h: number, px: number) => {
    const f = mesh(g, box(w + 0.2, h + 0.2, 0.1), frameM, x, y, -D / 2 + 0.06); const e = mesh(g, box(w + 0.26, h + 0.26, 0.06), brass, x, y, -D / 2 + 0.03);
    const s = ledPanel(kind, w, h, px); s.position.set(x, y, -D / 2 + 0.115); g.add(s); r.decor(walls.back, f, e, s);
  };
  screen('hall', -5.6, 6.0, 3.8, 2.5, 120); screen('terminal', 0, 6.0, 5.0, 2.8, 170); screen('hall', 5.6, 6.0, 3.8, 2.5, 120);
  screen('terminal', -3.0, 3.0, 2.2, 1.2, 300); screen('index', 0, 3.0, 2.6, 1.0, 220); screen('terminal', 3.0, 3.0, 2.2, 1.2, 300);
  // a framed certificate and a small notice either side of the lower screens
  { const cert = printed(0.7, 0.5, 900, (c, W2, H2) => { c.fillStyle = '#fbf4e2'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#c89a3a'; c.lineWidth = H2 * 0.04; c.strokeRect(H2 * 0.06, H2 * 0.06, W2 - H2 * 0.12, H2 * 0.88); c.fillStyle = '#5e3a1e'; c.font = `900 ${H2 * 0.13}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('營業執照', W2 / 2, H2 * 0.28); c.font = `700 ${H2 * 0.08}px ${FONT}`; c.fillText('小雞證券股份有限公司', W2 / 2, H2 * 0.5); c.fillText('許可證照字號 啾字第 0001 號', W2 / 2, H2 * 0.66); c.fillStyle = '#c8323a'; c.beginPath(); c.arc(W2 * 0.78, H2 * 0.8, H2 * 0.08, 0, 7); c.fill(); });
    const cf = mesh(g, box(0.8, 0.6, 0.04), woodD, -5.0, 3.0, -D / 2 + 0.03); cert.position.set(-5.0, 3.0, -D / 2 + 0.06); g.add(cert); r.decor(walls.back, cf, cert);
    const ck = clock(); ck.position.set(5.0, 3.0, -D / 2 + 0.03); g.add(ck); r.decor(walls.back, ck); }

  // ---- the arched teller windows down both sides, under the galleries, with queue ropes ----
  const teller = (s: number, z: number, text: string, role: string) => {
    const tg = new THREE.Group(); tg.position.set(s * (W / 2), 0, z); tg.rotation.y = -s * Math.PI / 2; g.add(tg); r.decor(walls[s < 0 ? 'left' : 'right'], tg);
    // (in the group's frame +z points into the hall, the wall at z = 0)
    const AW = 2.0, AH = 2.5;
    { const al = new THREE.Shape(); al.moveTo(-AW / 2, 0); al.lineTo(AW / 2, 0); al.lineTo(AW / 2, AH); al.absarc(0, AH, AW / 2, 0, Math.PI, false); al.lineTo(-AW / 2, 0);
      mesh(tg, new THREE.ShapeGeometry(al, 16), toon('#e8d6b4'), 0, 0, 0.04); } // the alcove's back, the shape of the arch
    for (const f of [-1, 1]) mesh(tg, box(0.2, AH, 0.16), wood, f * (AW / 2 + 0.1), AH / 2, 0.08);
    mesh(tg, new THREE.TorusGeometry(AW / 2 + 0.1, 0.1, 8, 28, Math.PI), wood, 0, AH, 0.08).scale.set(1, 1, 0.8);
    mesh(tg, box(0.26, 0.32, 0.18), woodD, 0, AH + AW / 2 + 0.12, 0.1); // the keystone
    // the counter in the arch, a glass screen on it with a slot to pass papers, a brass rail
    const CZ = 1.35; // the counter stands out from the wall, the clerk between it and the wall
    mesh(tg, box(AW, 1.0, 0.55), panelWood(AW, 1.0, 1.0), 0, 0.5 + 0.06, CZ);
    mesh(tg, new RoundedBoxGeometry(AW + 0.1, 0.05, 0.66, 2, 0.015), toon('#e9dcc2'), 0, 1.08, CZ + 0.02);
    mesh(tg, box(AW - 0.1, 0.7, 0.012), new THREE.MeshPhongMaterial({ color: '#e6f2f8', transparent: true, opacity: 0.28, shininess: 100 }), 0, 1.47, CZ - 0.1);
    for (const f of [-1, 0, 1]) mesh(tg, box(0.03, 0.72, 0.03), brass, f * (AW / 2 - 0.06), 1.47, CZ - 0.1);
    mesh(tg, box(AW - 0.1, 0.03, 0.03), brass, 0, 1.83, CZ - 0.1); mesh(tg, box(0.4, 0.03, 0.03), brass, 0, 1.17, CZ - 0.1);
    for (const f of [-1, 1]) mesh(tg, box(0.1, 1.06, CZ - 0.27), wood, f * (AW / 2 - 0.05), 0.53, (CZ - 0.27) / 2); // its ends, back to the wall
    // the hanging sign under the arch, on two chains
    const sb = signBoard(text, 1.2, 0.36); sb.position.set(0, AH + 0.6, 0.12); tg.add(sb); // up in the arch, clear of the clerk's head
    for (const f of [-1, 1]) rod(tg, V(f * 0.45, AH + 0.78, 0.12), V(f * 0.4, AH + 0.92, 0.06), 0.006, brass);
    // the clerk behind, on a step, with a screen and a stamp pad
    const st = new THREE.Group(); st.position.set(0.5, 1.1, CZ - 0.02); tg.add(st);
    mesh(st, new RoundedBoxGeometry(0.42, 0.26, 0.03, 2, 0.008), frameM, 0, 0.2, -0.1); rod(st, V(0, 0, -0.12), V(0, 0.08, -0.11), 0.012, frameM);
    mesh(tg, new RoundedBoxGeometry(0.12, 0.02, 0.08, 2, 0.006), red, -0.5, 1.115, CZ + 0.15);
    mesh(tg, box(AW, 0.36, CZ - 0.27), toon('#a07850'), 0, 0.18, (CZ - 0.27) / 2);
    const c = staff(0, 0.36, 0, 0, Math.abs(z) > 4 ? 'glasses' : 'none', role); tg.add(c.root); c.root.position.set(0, 0.36, 0.55);
  };
  for (const [s2, z, t, role] of BROKER_WINDOWS) teller(s2, z, t, role);
  for (const s of [-1, 1]) r.seg(s * (W / 2 - 1.62), -6.8, s * (W / 2 - 1.62), -1.2, 0.35);
  // brass posts with red ropes, a lane to the windows on each side
  const ropeM = toon('#a8202a');
  for (const s of [-1, 1]) {
    const x = s * 7.4, zs = [-6.9, -5.4, -3.9, -2.4, -0.9];
    for (const z of zs) {
      mesh(g, new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20), brass, x, 0.02, z);
      mesh(g, new THREE.CylinderGeometry(0.025, 0.03, 0.9, 12), brass, x, 0.47, z);
      mesh(g, new THREE.SphereGeometry(0.05, 12, 8), brass, x, 0.95, z);
    }
    for (let k = 0; k < zs.length - 1; k++) {
      const a = V(x, 0.88, zs[k] + 0.04), b2 = V(x, 0.88, zs[k + 1] - 0.04), m2 = a.clone().add(b2).multiplyScalar(0.5).add(V(0, -0.16, 0));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m2, b2), 12, 0.022, 6), ropeM));
      for (const e of [a, b2]) mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), brass, e.x, e.y, e.z).rotation.x = Math.PI / 2;
    }
    r.seg(x, zs[0], x, zs[zs.length - 1], 0.12);
  }

  // ---- the lounge in the front-left corner ----
  const bench = (x: number, z: number, ry: number, len: number) => {
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; g.add(b);
    // (in its frame you sit facing +z)
    for (let k = 0; k < 4; k++) mesh(b, new RoundedBoxGeometry(len, 0.05, 0.11, 2, 0.015), woodL, 0, 0.44, -0.18 + k * 0.12);
    for (let k = 0; k < 3; k++) { const sl = mesh(b, new RoundedBoxGeometry(len, 0.1, 0.035, 2, 0.012), woodL, 0, 0.62 + k * 0.13, -0.27 - k * 0.02); sl.rotation.x = -0.12; }
    for (const f of [-1, 1]) {
      const fr = new THREE.Group(); fr.position.x = f * (len / 2 - 0.12); b.add(fr);
      mesh(fr, new RoundedBoxGeometry(0.06, 0.06, 0.52, 2, 0.02), steel, 0, 0.4, -0.02);
      mesh(fr, box(0.05, 0.42, 0.05), steel, 0, 0.2, 0.2); mesh(fr, box(0.05, 0.9, 0.05), steel, 0, 0.45, -0.26).rotation.x = -0.1;
      mesh(fr, new RoundedBoxGeometry(0.06, 0.05, 0.46, 2, 0.02), steel, 0, 0.66, -0.03);
      mesh(fr, box(0.05, 0.25, 0.05), steel, 0, 0.53, 0.18);
    }
    return b;
  };
  bench(-10.15, 5.0, Math.PI / 2, 2.6); bench(-6.95, 5.0, -Math.PI / 2, 2.6);
  // (each bench solid along its back, so you stand up off the front of it, not into the wall)
  r.seg(-10.45, 3.6, -10.45, 6.4, 0.2); r.seg(-6.65, 3.6, -6.65, 6.4, 0.2);
  { const tb = new THREE.Group(); tb.position.set(-8.55, 0, 5.0); g.add(tb); // a coffee table with the paper on it, cups and a plant
    mesh(tb, new RoundedBoxGeometry(0.7, 0.05, 1.3, 2, 0.02), woodD, 0, 0.45, 0);
    for (const [lx, lz] of [[-0.28, -0.58], [0.28, -0.58], [-0.28, 0.58], [0.28, 0.58]]) mesh(tb, box(0.05, 0.43, 0.05), woodD, lx, 0.215, lz);
    mesh(tb, box(0.6, 0.02, 1.2), woodD, 0, 0.1, 0);
    const paper = printed(0.34, 0.44, 1100, (c, W2, H2) => { c.fillStyle = '#f4efe2'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#2b2d33'; c.font = `900 ${H2 * 0.09}px ${FONT}`; c.textAlign = 'center'; c.fillText('小雞財經報', W2 / 2, H2 * 0.11); c.fillRect(W2 * 0.06, H2 * 0.14, W2 * 0.88, H2 * 0.008); c.font = `800 ${H2 * 0.055}px ${FONT}`; c.fillText('台股再創新高！', W2 / 2, H2 * 0.22); c.fillStyle = '#c9c4ba'; for (let l = 0; l < 10; l++) c.fillRect(W2 * 0.06, H2 * (0.3 + l * 0.06), W2 * (l % 3 === 2 ? 0.5 : 0.88), H2 * 0.02); c.fillStyle = '#d9c9a4'; c.fillRect(W2 * 0.55, H2 * 0.62, W2 * 0.39, H2 * 0.3); });
    paper.rotation.set(-Math.PI / 2, 0, 0.3); paper.position.set(0.05, 0.476, -0.2); tb.add(paper);
    for (const z of [0.3, 0.45]) { mesh(tb, new THREE.CylinderGeometry(0.04, 0.032, 0.08, 14), white, z > 0.4 ? 0.15 : -0.12, 0.515, z); mesh(tb, new THREE.CylinderGeometry(0.035, 0.035, 0.005, 14), toon('#6b3e22'), z > 0.4 ? 0.15 : -0.12, 0.552, z); }
    r.solid(-8.55, 5.0, 0.6); }
  // the coffee machine on a sideboard by the front wall
  { const sb = new THREE.Group(); sb.position.set(-8.6, 0, D / 2 - 0.35); sb.rotation.y = Math.PI; g.add(sb);
    mesh(sb, box(2.0, 0.85, 0.55), panelWood(2.0, 0.85, 0.85), 0, 0.425, 0); mesh(sb, new RoundedBoxGeometry(2.06, 0.05, 0.6, 2, 0.015), woodD, 0, 0.875, 0);
    const cm = new THREE.Group(); cm.position.set(-0.4, 0.9, -0.02); sb.add(cm);
    mesh(cm, new RoundedBoxGeometry(0.42, 0.42, 0.36, 2, 0.03), toon('#c9ced6'), 0, 0.21, 0);
    mesh(cm, box(0.3, 0.14, 0.02), toon('#2b2d33'), 0, 0.3, 0.18);
    mesh(cm, box(0.08, 0.04, 0.06), toon('#2b2d33'), 0, 0.2, 0.2);
    mesh(cm, box(0.26, 0.015, 0.14), toon('#5c646c'), 0, 0.03, 0.14);
    mesh(cm, new THREE.CylinderGeometry(0.035, 0.03, 0.07, 14), white, 0, 0.075, 0.14);
    for (let k = 0; k < 3; k++) mesh(cm, new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: k ? '#4cd964' : '#ffb02e' }), -0.08 + k * 0.08, 0.34, 0.185);
    for (let k = 0; k < 4; k++) mesh(sb, new THREE.CylinderGeometry(0.04, 0.032, 0.08, 14), white, 0.25 + k * 0.1, 0.94, -0.1); // a row of cups
    mesh(sb, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 18), toon('#5a3520'), 0.7, 1.0, 0.05); // the beans tin
    r.seg(-9.6, D / 2 - 0.45, -7.6, D / 2 - 0.45, 0.35); }
  // the lounge's sign on the gallery front, posters on the wall, the little golden bull
  { const ls = signBoard('股戶休息區', 1.7, 0.46); ls.position.set(-GX + 0.08, GY - 0.45, 5.0); ls.rotation.y = Math.PI / 2; g.add(ls);
    for (const f of [-1, 1]) rod(g, V(-GX + 0.08, GY - 0.22, 5.0 + f * 0.65), V(-GX + 0.08, GY - 0.02, 5.0 + f * 0.65), 0.006, brass);
    const poster = (z: number, draw: (c: CanvasRenderingContext2D, W2: number, H2: number) => void) => {
      const p = printed(0.8, 1.1, 900, draw); p.position.set(-W / 2 + 0.05, 2.25, z); p.rotation.y = Math.PI / 2; g.add(p);
      const fr = mesh(g, box(0.03, 1.16, 0.86), woodD, -W / 2 + 0.03, 2.25, z); r.decor(walls.left, p, fr);
    };
    poster(3.9, (c, W2, H2) => { c.fillStyle = '#e9f4e2'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#2f7a3a'; c.font = `900 ${H2 * 0.11}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('把握牛市！', W2 / 2, H2 * 0.12, W2 * 0.9);
      c.fillStyle = '#d7a83a'; c.beginPath(); c.ellipse(W2 * 0.5, H2 * 0.5, W2 * 0.3, H2 * 0.12, 0, 0, 7); c.fill(); c.beginPath(); c.arc(W2 * 0.78, H2 * 0.43, W2 * 0.1, 0, 7); c.fill();
      for (const lx of [0.3, 0.42, 0.58, 0.7]) c.fillRect(W2 * lx, H2 * 0.55, W2 * 0.05, H2 * 0.14);
      c.strokeStyle = '#2f9e4a'; c.lineWidth = H2 * 0.02; c.beginPath(); c.moveTo(W2 * 0.15, H2 * 0.88); c.lineTo(W2 * 0.4, H2 * 0.8); c.lineTo(W2 * 0.55, H2 * 0.84); c.lineTo(W2 * 0.85, H2 * 0.72); c.stroke(); });
    poster(6.1, (c, W2, H2) => { c.fillStyle = '#fff6e4'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#8a1f2a'; c.font = `900 ${H2 * 0.08}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('投資一定有風險', W2 / 2, H2 * 0.14, W2 * 0.9); c.fillText('有賺有賠', W2 / 2, H2 * 0.25, W2 * 0.9);
      c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(W2 / 2, H2 * 0.55, W2 * 0.2, 0, 7); c.fill(); c.fillStyle = '#3b2a20'; for (const f of [-1, 1]) { c.beginPath(); c.arc(W2 / 2 + f * W2 * 0.07, H2 * 0.53, W2 * 0.025, 0, 7); c.fill(); }
      c.fillStyle = '#3b2a20'; c.font = `700 ${H2 * 0.045}px ${FONT}`; c.fillText('申購前請詳閱公開說明書', W2 / 2, H2 * 0.86, W2 * 0.9); });
    const pd = new THREE.Group(); pd.position.set(-10.3, 0, 1.4); g.add(pd);
    mesh(pd, box(0.6, 1.0, 0.6), panelWood(0.6, 1.0, 1.0), 0, 0.5, 0); mesh(pd, box(0.68, 0.06, 0.68), woodD, 0, 1.03, 0);
    const gold = new THREE.MeshPhongMaterial({ color: '#d7a83a', shininess: 95, specular: '#fff3c4' });
    const bl = new THREE.Group(); bl.position.y = 1.06; bl.rotation.y = 0.6; pd.add(bl);
    const tor = mesh(bl, new THREE.SphereGeometry(0.16, 16, 12), gold, 0, 0.26, 0); tor.scale.set(1.6, 0.85, 0.75);
    const hd = mesh(bl, new THREE.SphereGeometry(0.09, 14, 10), gold, 0.28, 0.3, 0); hd.scale.set(1.15, 0.9, 0.85);
    for (const f of [-1, 1]) { mesh(bl, new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI * 0.7), gold, 0.28, 0.38, f * 0.05).rotation.set(0, f * 0.4, 0.4);
      for (const lx of [0.15, -0.15]) mesh(bl, new THREE.CylinderGeometry(0.03, 0.025, 0.18, 10), gold, lx, 0.09, f * 0.07); }
    r.solid(-10.3, 1.4, 0.45);
    for (const [x, z] of [[-5.6, 7.9]]) { const pl = pottedPlant(1.3); pl.position.set(x, 0, z); g.add(pl); r.solid(x, z, 0.4); }
    // the newspaper rack (報架) in the corner: a timber floor stand, its bars stepped back like a
    // ladder, each paper clamped in a long wooden clip and hanging folded over its bar
    { const rk = new THREE.Group(); rk.position.set(-10.4, 0, 7.4); rk.rotation.y = Math.PI / 2; g.add(rk);
      for (const sx of [-0.5, 0.5]) {
        rod(rk, V(sx, 0.04, -0.28), V(sx, 1.45, 0.02), 0.025, woodD); rod(rk, V(sx, 0.04, 0.28), V(sx, 1.05, -0.06), 0.022, woodD);
        mesh(rk, new RoundedBoxGeometry(0.08, 0.04, 0.66, 2, 0.015), woodD, sx, 0.02, 0);
      }
      const papers: [string, string, string][] = [['小雞財經報', '台股收盤', '#c4232c'], ['啾啾日報', '遊樂園新設施', '#2a2420'], ['小雞財經報', '預約單教學', '#1d2a6b'], ['島民晚報', '夜市大排長龍', '#2a2420']];
      papers.forEach(([name, head, hc], k) => {
        const y = 0.62 + k * 0.24, z = -0.28 + ((y - 0.04) / 1.41) * 0.3 + 0.03; // on the slope of the front legs
        rod(rk, V(-0.5, y, z), V(0.5, y, z), 0.014, woodL); // the bar
        const pt = printed(0.38, 0.44, 600, (c, W2, H2) => { c.fillStyle = '#f1ebdd'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#2a2420'; c.font = `900 ${H2 * 0.1}px ${FONT}`; c.textAlign = 'center'; c.fillText(name, W2 / 2, H2 * 0.13);
          c.fillRect(W2 * 0.05, H2 * 0.16, W2 * 0.9, H2 * 0.008); c.fillStyle = hc; c.font = `900 ${H2 * 0.08}px ${FONT}`; c.fillText(head, W2 / 2, H2 * 0.27);
          c.fillStyle = 'rgba(42,36,32,.5)'; for (let col = 0; col < 2; col++) for (let l = 0; l < 12; l++) c.fillRect(W2 * (0.06 + col * 0.46), H2 * (0.33 + l * 0.05), W2 * (l % 4 === 3 ? 0.22 : 0.4), H2 * 0.016);
          c.fillStyle = '#bdb3a0'; c.fillRect(W2 * 0.52, H2 * 0.68, W2 * 0.42, H2 * 0.22); });
        (pt.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
        pt.position.set(0, y - 0.21, z + 0.012); pt.rotation.x = -0.12; rk.add(pt);
        const bk = mesh(rk, new THREE.PlaneGeometry(0.38, 0.3), toon('#e6dfcd', { side: THREE.DoubleSide }), 0, y - 0.14, z - 0.02); bk.rotation.x = 0.18; // folded back over the bar
        mesh(rk, new RoundedBoxGeometry(0.46, 0.035, 0.03, 2, 0.01), woodD, 0, y + 0.005, z + 0.022); // its clip
      });
      mesh(rk, new RoundedBoxGeometry(1.1, 0.04, 0.05, 2, 0.015), woodD, 0, 1.43, 0.02);
      const tag = printed(0.5, 0.12, 900, (c, W2, H2) => { c.fillStyle = '#5e3a1e'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#f6dc8a'; c.font = `900 ${H2 * 0.6}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('報紙・看完請放回', W2 / 2, H2 / 2, W2 - 10); });
      tag.position.set(0, 1.52, 0.03); rk.add(tag);
      r.solid(-10.4, 7.4, 0.5); }
  }
  // ---- by the way out: an arched frame round the doors, a bench, plants, a water cooler, the notice ----
  { const fr = new THREE.Group(); fr.position.set(0, 0, D / 2 - 0.04); fr.rotation.y = Math.PI; g.add(fr); r.decor(walls.front, fr);
    for (const f of [-1, 1]) mesh(fr, box(0.24, 2.75, 0.14), wood, f * 1.34, 1.375, 0.05);
    mesh(fr, box(2.92, 0.2, 0.14), wood, 0, 2.8, 0.05);
    mesh(fr, new THREE.CircleGeometry(1.2, 24, 0, Math.PI), skyGlass, 0, 2.9, 0.0);
    mesh(fr, new THREE.TorusGeometry(1.3, 0.11, 8, 28, Math.PI), wood, 0, 2.9, 0.05);
    for (let k = 1; k < 5; k++) { const a = (k * Math.PI) / 5, sp = mesh(fr, box(0.04, 1.2, 0.04), wood, Math.cos(a) * 0.6, 2.9 + Math.sin(a) * 0.6, 0.04); sp.rotation.z = a - Math.PI / 2; } }
  for (const s of [-1, 1]) { const wn = archWindow(1.6, 2.4, wood); wn.position.set(s * 5.2, GY + 0.3, D / 2 - 0.04); wn.rotation.y = Math.PI; g.add(wn); r.decor(walls.front, wn); }
  bench(7.0, D / 2 - 0.55, Math.PI, 2.6); r.seg(5.6, D / 2 - 0.5, 8.4, D / 2 - 0.5, 0.35);
  for (const x of [-1.95, 1.95]) { const sp = snakePlant(1.2); sp.position.set(x, 0, D / 2 - 0.5); g.add(sp); r.solid(x, D / 2 - 0.5, 0.32); }
  { const wc = waterCooler(); wc.position.set(W / 2 - 0.45, 0, 4.0); wc.rotation.y = -Math.PI / 2; g.add(wc); r.solid(W / 2 - 0.45, 4.0, 0.42); }
  { const pl = pottedPlant(1.3); pl.position.set(W / 2 - 0.6, 0, 1.6); g.add(pl); r.solid(W / 2 - 0.6, 1.6, 0.4); }
  const note = printed(1.4, 0.9, 1400, (c, W2, H2) => {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W2, H2); c.strokeStyle = '#8a5a32'; c.lineWidth = H2 * 0.025; c.strokeRect(H2 * 0.03, H2 * 0.03, W2 - H2 * 0.06, H2 * 0.94);
    c.fillStyle = '#8a5a32'; c.fillRect(H2 * 0.03, H2 * 0.03, W2 - H2 * 0.06, H2 * 0.2); c.fillStyle = '#ffffff'; c.font = `900 ${H2 * 0.12}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('小雞證券　公告', W2 / 2, H2 * 0.13);
    c.fillStyle = '#3b2a20'; c.font = `700 ${H2 * 0.085}px ${FONT}`; c.textAlign = 'left';
    ['・股價用前一個交易日的真實行情模擬', '・只用遊戲幣「啾幣」，不能換成真錢', '・不是投資建議，投資要分散風險喔', '・交易時間：週一到週五 09:00–13:30'].forEach((l, k) => c.fillText(l, W2 * 0.06, H2 * (0.35 + k * 0.15), W2 * 0.9));
  });
  const nf = mesh(g, box(0.03, 0.98, 1.48), woodD, W / 2 - 0.015, 1.9, 6.2); note.position.set(W / 2 - 0.035, 1.9, 6.2); note.rotation.y = -Math.PI / 2; g.add(note); r.decor(walls.right, nf, note);
  sconce(walls.front, -2.4, 2.6, D / 2 - 0.03, Math.PI); sconce(walls.front, 2.4, 2.6, D / 2 - 0.03, Math.PI);
  void cream; void white;
}
/** the sky through the hall's upper windows: day blue, deep blue at night (see hallSky) */
const skyGlass = new THREE.MeshBasicMaterial({ color: '#bfe3ff' });
export function hallSky(night: number) { skyGlass.color.set('#bfe3ff').lerp(new THREE.Color('#1d2c5a'), night); }
/** an arched window seen from inside: the sky, glazing bars, a fanlight, a timber frame and sill */
function archWindow(w: number, h: number, frameM: THREE.Material) {
  const g = new THREE.Group();
  mesh(g, new THREE.PlaneGeometry(w, h), skyGlass, 0, h / 2, 0.0);
  mesh(g, new THREE.CircleGeometry(w / 2, 24, 0, Math.PI), skyGlass, 0, h, 0.0);
  for (const f of [-1, 1]) mesh(g, box(0.1, h, 0.1), frameM, f * (w / 2 + 0.05), h / 2, 0.03);
  mesh(g, new THREE.TorusGeometry(w / 2 + 0.05, 0.05, 6, 24, Math.PI), frameM, 0, h, 0.03);
  for (const y of [h / 2, h]) mesh(g, box(w, 0.05, 0.05), frameM, 0, y, 0.03);
  for (let k = 1; k < 3; k++) mesh(g, box(0.04, h, 0.04), frameM, -w / 2 + (k * w) / 3, h / 2, 0.03);
  for (const a of [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) { const b = mesh(g, box(0.03, w / 2, 0.035), frameM, (Math.cos(a) * w) / 4, h + (Math.sin(a) * w) / 4, 0.03); b.rotation.z = a - Math.PI / 2; }
  mesh(g, box(w + 0.3, 0.07, 0.2), frameM, 0, -0.03, 0.08);
  return g;
}
