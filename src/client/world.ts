import { sharedNow } from './clock';
import * as THREE from 'three';
import { taperedTube } from './boats';
import { markDynamic, mergeGroup } from './bake';
import { futonModel, stoolModel, vendingModel } from './props';
import { softCone } from './soft';
import {
  BAND, BENCHES, VENDING, TRAM_STATIONS, groundHeight, VOLLEY, CAFE_TABLES, CAROUSEL, CINEMA, CINEMA_SEATS, PROJECTOR, CASTLE, CUSHIONS, DRINK_SHOP, GATE, ISLAND_RADIUS, LOUNGERS, SEA_Y, shelfY, MEETINGS, NESTS, PATHS, PLAZA,
  ROADS, SKATE, skateLocal, WALK_RADIUS,
  SPOTS, SPOT_BY_ID, STAGE, TREES, WAFFLE_STAND, WHEEL, ZONES, OBSTACLES, SHOPS, TRAM, LIB_DOOR, CONF_DOOR, GYM_DOOR, EXCH_DOOR, inZone, onPath, ridePose,
} from '../shared/constants';
import { INK, outline, toon } from './chick';
import { buildHedges, buildTrees } from './trees';
import { buildItem, placeOn } from './items';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildPlants } from './plants';
import { drumKitModel, DRUM_SEAT, DRUM_SCALE, heldModel, keyboardModel, micStandModel, onStand } from './instruments';
import { FONT } from './fx';
import { FH, FW, drawProgram } from './films';
import { buildConference, type Conference } from './conf';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const faceOrigin = (x: number, z: number) => Math.atan2(-x, -z);

function add<T extends THREE.Mesh>(parent: THREE.Object3D, mesh: T, ol = 0, shadow = true): T {
  if (ol) outline(mesh, ol);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function textTexture(lines: { text: string; size: number; y: number; color?: string }[], w: number, h: number, bg: string, border = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = '#4a3426'; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const l of lines) { x.fillStyle = l.color ?? '#4a3426'; x.font = `900 ${l.size}px ${FONT}`; x.fillText(l.text, w / 2, l.y, w - 40); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Everything you can bump into, collected while the world is built.
export interface Colliders {
  circles: { x: number; z: number; r: number }[];
  segs: { ax: number; az: number; bx: number; bz: number; r: number }[];
}
const colliders: Colliders = { circles: [], segs: [] };
const glowPoints: THREE.Vector3[] = [];
/** guitar, bass and sax on their stands, hidden while someone plays them */
export const standProps = new Map<string, THREE.Object3D>();
const solid = (x: number, z: number, r: number) => colliders.circles.push({ x, z, r });
/** a solid circle at a point given in an object's own frame */
const solidLocal = (o: THREE.Object3D, x: number, z: number, r: number) => { o.updateMatrixWorld(true); const p = o.localToWorld(new THREE.Vector3(x, 0, z)); solid(p.x, p.z, r); };
/** A wall along local x from -half to +half (at local z = lz) of a placed object. */
function wall(cx: number, cz: number, ry: number, half: number, r: number, lz = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number) => ({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c });
  const a = at(-half), b = at(half);
  colliders.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r });
}

const woodM = toon('#c08d58'), postM = toon('#a8784a');
/** distance from a point to a line segment */
function distSeg(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, k = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
  return Math.hypot(ax + vx * k - x, az + vz * k - z);
}
function boardMesh(w: number, h: number, depth: number, tex: THREE.Texture) {
  const face = new THREE.MeshBasicMaterial({ map: tex });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [woodM, woodM, woodM, woodM, face, face]);
}
/** a little picture for each place, painted on the left of its sign */
const SIGN_ICONS: Record<string, string> = { 露天電影院: 'film', 蛋殼城堡: 'castle', 爵士小舞台: 'note', 美食街: 'cup', 午睡草地: 'moon', '小雞 SPA': 'steam', 貝殼海灘: 'shell', 沙灘排球: 'ball', 摩天輪: 'wheel', 旋轉木馬: 'horse' };
/** simple painted pictures, drawn with shapes (emoji fonts aren't on every phone) */
function drawSignIcon(x: CanvasRenderingContext2D, k: string, cx: number, cy: number) {
  const ink = '#4a3426'; x.save(); x.translate(cx, cy); x.lineWidth = 5; x.strokeStyle = ink; x.fillStyle = ink; x.lineCap = 'round'; x.lineJoin = 'round';
  const P = (pts: number[][], fill?: string) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } x.stroke(); };
  if (k === 'film') { x.fillStyle = '#2b2d33'; x.fillRect(-26, -14, 52, 34); P([[-26, -14], [26, -14], [30, -30], [-22, -30]], '#ffffff'); x.fillStyle = ink; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(-18 + i * 16, -14); x.lineTo(-12 + i * 16, -30); x.stroke(); } }
  else if (k === 'castle') { P([[-28, 26], [-28, -6], [-16, -6], [-16, -16], [-6, -16], [-6, -6], [6, -6], [6, -16], [16, -16], [16, -6], [28, -6], [28, 26]], '#fff6df'); P([[-8, 26], [-8, 10], [8, 10], [8, 26]], '#c9553f'); P([[-6, -16], [0, -34], [6, -16]], '#c9553f'); }
  else if (k === 'note') { x.beginPath(); x.ellipse(-12, 18, 11, 8, -0.4, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(16, 12, 11, 8, -0.4, 0, Math.PI * 2); x.fill(); x.fillRect(-3, -26, 5, 44); x.fillRect(25, -32, 5, 44); P([[-1, -26], [30, -32], [30, -22], [-1, -16]], ink); }
  else if (k === 'cup') { P([[-18, -16], [18, -16], [13, 28], [-13, 28]], '#e8c9a0'); for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(-8 + (i % 3) * 8, 22 - Math.floor(i / 3) * 7, 3, 0, Math.PI * 2); x.fill(); } P([[-20, -16], [20, -16], [20, -22], [-20, -22]], '#ffffff'); x.beginPath(); x.moveTo(4, -22); x.lineTo(12, -38); x.stroke(); }
  else if (k === 'moon') { x.fillStyle = '#fff6df'; x.beginPath(); x.arc(0, 0, 26, 0, Math.PI * 2); x.fill(); x.stroke(); x.fillStyle = '#ffd447'; x.beginPath(); x.arc(12, -8, 24, 0, Math.PI * 2); x.fill(); x.fillStyle = ink; x.font = `900 20px ${FONT}`; x.fillText('z', 22, 14); x.font = `900 14px ${FONT}`; x.fillText('z', 32, 0); }
  else if (k === 'steam') { x.beginPath(); x.ellipse(0, 16, 28, 12, 0, 0, Math.PI * 2); x.fillStyle = '#7fc4e8'; x.fill(); x.stroke(); for (const dx of [-12, 0, 12]) { x.beginPath(); x.moveTo(dx, 2); x.bezierCurveTo(dx - 8, -8, dx + 8, -16, dx, -30); x.stroke(); } }
  else if (k === 'shell') { x.beginPath(); x.moveTo(0, 26); x.lineTo(-26, -4); x.arc(0, -4, 26, Math.PI, 0); x.closePath(); x.fillStyle = '#ffb3a7'; x.fill(); x.stroke(); for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { x.beginPath(); x.moveTo(0, 26); x.lineTo(Math.sin(a) * 24, -4 - Math.cos(a) * 24); x.stroke(); } }
  else if (k === 'ball') { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(0, 0, 28, 0, Math.PI * 2); x.fill(); x.stroke(); x.beginPath(); x.arc(-28, -10, 30, -0.4, 0.9); x.stroke(); x.beginPath(); x.arc(20, -30, 30, 1.2, 2.6); x.stroke(); x.beginPath(); x.arc(10, 34, 30, 3.8, 5.2); x.stroke(); }
  else if (k === 'wheel') { x.beginPath(); x.arc(0, -4, 26, 0, Math.PI * 2); x.stroke(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.beginPath(); x.moveTo(0, -4); x.lineTo(Math.cos(a) * 26, -4 + Math.sin(a) * 26); x.stroke(); x.fillStyle = ['#ff7aa8', '#5bb8f0', '#7ed36a', '#ffffff'][i % 4]; x.beginPath(); x.arc(Math.cos(a) * 26, -4 + Math.sin(a) * 26, 6, 0, Math.PI * 2); x.fill(); x.stroke(); } x.beginPath(); x.moveTo(-14, 34); x.lineTo(0, -4); x.lineTo(14, 34); x.stroke(); }
  else if (k === 'horse') { P([[-22, 6], [-10, -6], [6, -6], [16, -22], [28, -18], [22, -8], [18, 6], [18, 14], [-22, 14]], '#ffffff'); x.fillRect(-18, 14, 5, 14); x.fillRect(10, 14, 5, 14); x.beginPath(); x.moveTo(-2, -38); x.lineTo(-2, 32); x.stroke(); }
  x.restore();
}
/** a park signpost: a painted board (a picture and the name, under a varnished edge) in a frame,
 *  hung between two square posts with carved caps on stone footings, a little shingled roof over
 *  it, and a lantern on one post that lights at night */
function signBoard(text: string, w = 2.4, h = 1.6) {
  const g = new THREE.Group();
  const bh = w * (180 / 512), icon = SIGN_ICONS[text];
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 180; const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 180); gr.addColorStop(0, '#fff8e6'); gr.addColorStop(1, '#f6e6c4'); x.fillStyle = gr; x.fillRect(0, 0, 512, 180);
    x.strokeStyle = 'rgba(160,120,70,0.18)'; x.lineWidth = 2; for (let k = 0; k < 9; k++) { x.beginPath(); x.moveTo(0, 14 + k * 19); x.bezierCurveTo(170, 20 + k * 19, 340, 8 + k * 19, 512, 16 + k * 19); x.stroke(); } // wood grain
    x.strokeStyle = '#c9553f'; x.lineWidth = 5; x.strokeRect(18, 18, 476, 144); // a painted inner border
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (icon) { x.fillStyle = '#ffd447'; x.beginPath(); x.arc(84, 90, 52, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#4a3426'; x.lineWidth = 4; x.stroke(); drawSignIcon(x, icon, 84, 90); }
    x.fillStyle = '#4a3426'; x.font = `900 ${text.length > 4 ? 64 : 76}px ${FONT}`; x.fillText(text, icon ? 300 : 256, 94, icon ? 370 : 460);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const board = boardMesh(w, bh, 0.08, tex); board.position.y = h; board.castShadow = true; g.add(board);
  // the frame round it
  const frameM = toon('#7a5536');
  for (const y of [h + bh / 2 + 0.04, h - bh / 2 - 0.04]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.08, 0.12), frameM); f.position.y = y; g.add(f); }
  // the posts: square, with a carved cap and a stone footing
  for (const sd of [-1, 1]) {
    const px = sd * (w / 2 + 0.1), top = h + bh / 2 + 0.35;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, top, 0.12), frameM); post.position.set(px, top / 2, 0); post.castShadow = true; g.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4).rotateY(Math.PI / 4), toon('#5c3f28')); cap.position.set(px, top + 0.08, 0); g.add(cap);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 8), toon('#bdb6aa')); foot.position.set(px, 0.09, 0); g.add(foot);
  }
  // a little shingled roof over the board
  const roofY = h + bh / 2 + 0.3;
  for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.05, 0.3), toon('#c9553f')); r.position.set(0, roofY, sd * 0.12); r.rotation.x = sd * 0.5; g.add(r); }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w + 0.55, 8).rotateZ(Math.PI / 2), toon('#8a3a2a')); ridge.position.y = roofY + 0.08; g.add(ridge);
  // a lantern hung off one post
  const lp = new THREE.Group(); lp.position.set(w / 2 + 0.1, h + bh / 2 + 0.05, 0.12); g.add(lp);
  lp.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.2).translate(0, 0, 0.06), frameM));
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), signLamp); lantern.position.set(0, -0.12, 0.16); lp.add(lantern);
  lp.add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.06, 8).translate(0, -0.01, 0.16), toon('#2b2d33')));
  return g;
}
/** the signs' little lanterns: glow after dark */
export const signLamp = new THREE.MeshBasicMaterial({ color: '#f4efe3' });
function placeSign(scene: THREE.Scene, text: string, x: number, z: number, w = 2.4, ry = faceOrigin(x, z)) {
  const s = signBoard(text, w);
  s.position.set(x, 0, z); s.rotation.y = ry;
  scene.add(s);
  wall(x, z, ry, w / 2 - 0.1, 0.18, -0.05);
}

/** The outdoor cinema: a big screen showing original chick shorts, beanbags and a projector. */
function buildCinema(scene: THREE.Scene) {
  const g = new THREE.Group(); scene.add(g);
  const { x, screenZ: sz, w, h } = CINEMA, bottom = 1.3;
  // the screen: a canvas we repaint from the shared clock
  const canvas = document.createElement('canvas'); canvas.width = FW; canvas.height = FH;
  const ctx = canvas.getContext('2d')!;
  drawProgram(ctx, sharedNow());
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(x, bottom + h / 2, sz - 0.12); screen.rotation.y = Math.PI; g.add(screen);
  const frameM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 2, 1), color: '#7a5a8a' });
  const back = add(g, new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h + 0.6, 0.2), frameM), 1.02);
  back.position.set(x, bottom + h / 2, sz);
  for (const s of [-1, 1]) {
    const leg = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, bottom + h + 0.6, 12), frameM), 1.04);
    leg.position.set(x + s * (w / 2 + 0.3), (bottom + h + 0.6) / 2, sz);
    // little curtains on each side
    const cur = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, h + 0.6, 16, 1, true, 0, Math.PI), toon('#e8475e', { side: THREE.DoubleSide })), 1.02);
    cur.position.set(x + s * (w / 2 + 0.2), bottom + h / 2, sz - 0.35); cur.rotation.y = Math.PI / 2 * -s;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 16, Math.PI), toon('#e2b23c')); tie.position.set(x + s * (w / 2 + 0.2), bottom + h * 0.35, sz - 0.35); tie.rotation.y = Math.PI / 2 * -s; g.add(tie);
    const pelmet = add(g, new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.5), toon('#c8324a')), 1.03); pelmet.position.set(x + s * (w / 2 + 0.2), bottom + h + 0.15, sz - 0.35);
  }
  // a marquee on top with a row of bulbs
  const top = add(g, new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.1, 0.3), toon('#ffe066')), 1.04);
  for (const dy of [-0.58, 0.58]) { const trim = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.1, 0.36), toon('#e2b23c')); trim.position.set(x, bottom + h + 1.0 + dy, sz); g.add(trim); }
  top.position.set(x, bottom + h + 1.0, sz);
  const title = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 0.95), new THREE.MeshBasicMaterial({ map: textTexture([{ text: '露天電影院', size: 84, y: 64 }], 512, 128, '#ffe066', false) }));
  title.position.set(x, bottom + h + 1.0, sz - 0.16); title.rotation.y = Math.PI; g.add(title);
  for (let i = 0; i < 9; i++) {
    const bx = x - 2.4 + i * 0.6, by = bottom + h + 1.7;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe066 : 0xffffff }));
    b.position.set(bx, by, sz - 0.1); g.add(b); glowPoints.push(new THREE.Vector3(bx, by, sz - 0.1));
  }
  wall(x, sz + 0.05, 0, w / 2 + 0.3, 0.35);
  // beanbags in pastel colours
  const bagCols = ['#ff9fb6', '#9fd8ff', '#ffe08a', '#b9f0a8', '#d6b8ff'].map((c) => toon(c));
  const popcornBox = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x2 = c.getContext('2d')!; for (let k = 0; k < 8; k++) { x2.fillStyle = k % 2 ? '#ffffff' : '#e8473f'; x2.fillRect(k * 8, 0, 8, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t }); })();
  const bagGeo = new THREE.SphereGeometry(0.75, 20, 14);
  CINEMA_SEATS.forEach((s, i) => {
    const ry = Math.atan2(CINEMA.x - s.x, CINEMA.screenZ - s.z);
    const bag = add(g, new THREE.Mesh(bagGeo, bagCols[(i * 3 + s.row) % bagCols.length]), 1.03);
    bag.scale.set(1, 0.42, 1); bag.position.set(s.x - Math.sin(ry) * 0.3, 0.22, s.z - Math.cos(ry) * 0.3);
    const rest = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), bag.material as THREE.Material), 1.03);
    rest.scale.set(1.2, 0.85, 0.6); rest.position.set(s.x - Math.sin(ry) * 0.75, 0.5, s.z - Math.cos(ry) * 0.75); rest.rotation.y = ry;
    // a striped box of popcorn and a drink beside some of the seats
    if (i % 3 === 0) {
      const px = s.x + Math.cos(ry) * 0.85, pz = s.z - Math.sin(ry) * 0.85;
      const pop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.26, 8), popcornBox); pop.position.set(px, 0.13, pz); g.add(pop);
      for (let k = 0; k < 5; k++) { const kn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), toon('#fff6d8')); kn.position.set(px + Math.cos(k * 1.3) * 0.06, 0.29, pz + Math.sin(k * 1.3) * 0.06); g.add(kn); }
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.2, 10).translate(px + 0.2, 0.1, pz + 0.05), toon('#ff5a4f')));
    }
  });
  // the projector on a post behind the seats, with a soft beam at night
  const px = PROJECTOR.x, pz = PROJECTOR.z;
  const post = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 10), toon('#8a5a3b')), 1.05); post.position.set(px, 1.1, pz);
  const box = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 1.0), toon('#4a4f63')), 1.05); box.position.set(px, 2.5, pz);
  for (const s of [-1, 1]) { const reel = add(box, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18), toon('#2f2f36')), 1.05); reel.rotation.z = Math.PI / 2; reel.position.set(0, 0.55, s * 0.3); reels.push(reel); }
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 14), new THREE.MeshBasicMaterial({ color: 0xfff6cc }));
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, 0.55); box.add(lens);
  box.lookAt(x, bottom + h / 2, sz);
  const len = Math.hypot(x - px, sz - pz) - 0.7, beamGeo = new THREE.CylinderGeometry(0.12, 3.2, len, 24, 1, true);
  beamGeo.rotateX(-Math.PI / 2); beamGeo.translate(0, 0, len / 2);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(beamGeo, beamM); beam.position.set(px, 2.5, pz).addScaledVector(new THREE.Vector3(x - px, 0, sz - pz).normalize(), 0.6);
  beam.lookAt(x, bottom + h / 2, sz); g.add(beam);
  placeSign(scene, '露天電影院', -22.5, 41, 2.4, Math.atan2(1, -0.3));
  let last = 0;
  return (cam: THREE.Vector3, night: number) => {
    beamM.opacity = night * 0.05; // only visible after dark
    if (Math.hypot(cam.x - x, cam.z - sz) > 75) return; // nobody can see it: skip the painting
    const now = sharedNow();
    for (const r of reels) r.rotation.x = now * 3;
    if (now - last < 1 / 12) return;
    last = now;
    drawProgram(ctx, now);
    tex.needsUpdate = true;
  };
}
const reels: THREE.Mesh[] = [];
// shared tree parts
function kiosk(title: string, sub: string, color: string, topper: THREE.Object3D) {
  const g = new THREE.Group();
  const plaster = new THREE.MeshLambertMaterial({ map: groundTex2('tex-plaster', 1, 1), color: '#fff1dc' });
  const wood = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 1, 0.5), color: '#c99a6b' });
  const darkWood = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 1, 0.5), color: '#8a5f3c' });
  const awn = toon(color, { side: THREE.DoubleSide }), white = toon('#ffffff', { side: THREE.DoubleSide });
  // a wood-panelled counter with a plank top, and the shop behind it
  add(g, new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 1.2), wood), 1.02).position.set(0, 0.55, 0.55);
  for (let k = -3; k <= 3; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 0.02), darkWood)).position.set(k * 0.42, 0.55, 1.16);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.4), darkWood), 1.03).position.set(0, 1.16, 0.6);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 1.2), plaster), 1.02).position.set(0, 1.3, -0.6);
  // a little roof over the shop, with rounded roof tiles in the shop colour
  const roof = add(g, new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.6), awn), 1.03); roof.position.set(0, 2.68, -0.6);
  // the awning's front posts: from the counter top up to just under the sloping cloth (it is at
  // about 2.38 here), each with a little cap that the cloth rests on
  for (const s of [-1, 1]) {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.1, 8), darkWood), 1.1).position.set(s * 1.4, 1.21 + 0.55, 1.15);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.05, 10), darkWood)).position.set(s * 1.4, 2.33, 1.15);
  }
  // a striped cloth awning that sags a little, with a scalloped edge
  const ag = new THREE.PlaneGeometry(3.4, 1.7, 10, 4);
  { const p = ag.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const x = p.getX(k) / 1.7; p.setZ(k, -(1 - x * x) * 0.08); } ag.computeVertexNormals(); }
  const stripes = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 8; const x = c.getContext('2d')!; for (let k = 0; k < 7; k++) { x.fillStyle = k % 2 ? '#ffffff' : color; x.fillRect(k * (128 / 7), 0, 128 / 7 + 1, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const cloth = new THREE.Mesh(ag, new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide }));
  cloth.rotation.x = -Math.PI / 2 + 0.42; cloth.position.set(0, 2.62, 0.62); g.add(cloth);
  for (let k = 0; k < 10; k++) {
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10, Math.PI, Math.PI), k % 2 ? white : awn);
    sc.position.set(-1.7 + (k + 0.5) * 0.34, 2.28, 1.4); g.add(sc);
  }
  // a framed menu board, and a string of bulbs under the awning
  const tex = textTexture([{ text: title, size: 92, y: 92, color: '#ffffff' }, { text: sub, size: 40, y: 190, color: '#ffffff' }], 512, 256, color, false);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: tex }));
  menu.position.set(0, 1.95, 0.01); g.add(menu);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(2.56, 1.36, 0.04), darkWood)).position.set(0, 1.95, -0.02);
  for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), kioskBulb); b.position.set(-1.4 + k * 0.35, 2.32 - Math.sin((k / 8) * Math.PI) * 0.1, 1.18); g.add(b); }
  // on the counter: stacked cups, a tip jar and a little pot of flowers
  for (let k = 0; k < 3; k++) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.18, 10).translate(-1.05, 1.3 + k * 0.06, 0.75), toon('#ffffff')));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 12).translate(1.0, 1.31, 0.8), new THREE.MeshBasicMaterial({ color: '#d6f0ff', transparent: true, opacity: 0.55 })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 10).translate(0.55, 1.28, 0.85), toon('#d9885a')));
  for (const [dx, c] of [[0.5, '#ff8fb1'], [0.6, '#ffd447'], [0.55, '#ffffff']] as const) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6).translate(dx, 1.4, 0.85), toon(c)));
  // a chalkboard A-frame out front, with today's picks chalked on it
  const chalk = new THREE.MeshBasicMaterial({ map: (() => {
    const c = document.createElement('canvas'); c.width = 192; c.height = 256; const x = c.getContext('2d')!;
    x.fillStyle = '#2f3a35'; x.fillRect(0, 0, 192, 256);
    x.fillStyle = 'rgba(255,255,255,0.05)'; for (let k = 0; k < 40; k++) x.fillRect((k * 53) % 192, (k * 97) % 256, 30, 3); // smudges
    x.textAlign = 'center'; x.fillStyle = '#ffe9a8'; x.font = `900 30px ${FONT}`; x.fillText('今日推薦', 96, 42);
    x.strokeStyle = '#ffe9a8'; x.lineWidth = 2; x.beginPath(); x.moveTo(30, 54); x.lineTo(162, 54); x.stroke();
    x.font = `700 24px ${FONT}`;
    sub.split('・').slice(0, 4).forEach((t, k) => { x.fillStyle = ['#ffffff', '#ffb3c7', '#bfe9ff', '#d6ffb8'][k % 4]; x.fillText(`☆ ${t}`, 96, 92 + k * 36); });
    x.fillStyle = '#ffd447'; x.beginPath(); x.arc(150, 222, 14, 0, Math.PI * 2); x.fill(); // a little chick doodle
    x.fillStyle = '#2f3a35'; x.fillRect(146, 216, 3, 3); x.fillStyle = '#ff8a3c'; x.beginPath(); x.moveTo(161, 222); x.lineTo(170, 225); x.lineTo(161, 228); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })() });
  const ab = new THREE.Group(); ab.position.set(1.9, 0, 1.7); ab.rotation.y = -0.3; g.add(ab);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.04), darkWood); leaf.position.set(0, 0.38, s * 0.12); leaf.rotation.x = s * 0.2; ab.add(leaf);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.6), chalk); board.position.set(0, 0.4, s * 0.15 + s * 0.012); board.rotation.set(-s * 0.2, s > 0 ? 0 : Math.PI, 0); ab.add(board);
  }
  topper.position.set(0, 2.75, -0.6);
  g.add(topper);
  return g;
}

function bobaCup() {
  const cupG = new THREE.Group();
  add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.58, 1.7, 28), toon('#d9b08a')), 1.03).position.y = 0.85;
  add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.25, 28), toon('#ffffff'))).position.y = 1.55;
  const lid = add(cupG, new THREE.Mesh(new THREE.SphereGeometry(0.78, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#fffaf0')), 1.03);
  lid.position.y = 1.72; lid.scale.y = 0.45;
  const straw = add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 12), toon('#ff7aa8')), 1.08);
  straw.position.set(0.2, 2.4, 0); straw.rotation.z = -0.25;
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), INK);
    const a = (i / 14) * Math.PI * 2;
    p.position.set(Math.cos(a) * 0.5, 0.18 + (i % 3) * 0.12, Math.sin(a) * 0.5); cupG.add(p);
  }
  return cupG;
}

function waffle() {
  const g = new THREE.Group();
  const w = add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.35, 32), toon('#f2c14e')), 1.04);
  w.rotation.x = Math.PI / 2 - 0.3; w.position.y = 1.2;
  const dent = toon('#d99a2b');
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), dent);
    d.position.set(i * 0.45, 1.2 + j * 0.43, 0.2); d.rotation.x = -0.3; g.add(d);
  }
  const cream = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10), toon('#ffffff')), 1.06);
  cream.position.set(0.2, 2.05, 0.15); cream.scale.y = 0.7;
  add(g, new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), toon('#ff5a4f')), 1.1).position.set(0.25, 2.35, 0.18);
  return g;
}

// Castle windows: an arch with a white frame, a cross bar, a glint and a sill.
// The glass glows warm at night.
export const windowGlass = new THREE.MeshToonMaterial({ color: '#8fd3f5', emissive: '#000000' });
function archWindow(w: number, h: number) {
  const g = new THREE.Group();
  const arch = (ww: number, hh: number) => {
    const s = new THREE.Shape(), r = ww / 2;
    s.moveTo(-r, 0); s.lineTo(-r, hh - r); s.absarc(0, hh - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0);
    return new THREE.ShapeGeometry(s, 16);
  };
  const frame = new THREE.Mesh(arch(w + 0.1, h + 0.08), toon('#fffaf0'));
  frame.position.set(0, -0.04 - h / 2, 0); g.add(frame);
  const edge = new THREE.Mesh(arch(w + 0.16, h + 0.12), new THREE.MeshBasicMaterial({ color: 0x4a3426 }));
  edge.position.set(0, -0.06 - h / 2, -0.005); g.add(edge);
  const glass = new THREE.Mesh(arch(w, h), windowGlass);
  glass.position.set(0, -h / 2, 0.006); g.add(glass);
  const bar = new THREE.MeshBasicMaterial({ color: 0xfffaf0 });
  const v = new THREE.Mesh(new THREE.PlaneGeometry(0.035, h), bar); v.position.set(0, 0, 0.01); g.add(v);
  const hz = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.035), bar); hz.position.set(0, -h * 0.12, 0.01); g.add(hz);
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.035, h * 0.35), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
  glint.position.set(-w * 0.22, h * 0.12, 0.012); glint.rotation.z = -0.5; g.add(glint);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.06, 0.08), toon('#ffd447'));
  sill.position.set(0, -h / 2 - 0.06, 0.03); g.add(sill);
  return g;
}

/** lantern glass (brighter after dark) and the pools of light under the lamps */
const fountainTime = { value: 0 }, fountainNight = { value: 0 };
const waterVert = 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** the fountain's pool: turquoise with drifting ripples and glints, glowing softly at night */
const fountainWater = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: fountainTime, night: fountainNight },
  vertexShader: waterVert,
  fragmentShader: `uniform float t; uniform float night; varying vec3 vP;
    void main() {
      float r = length(vP.xz);
      float w = sin(r * 14.0 - t * 3.0) * 0.5 + 0.5;
      float g = sin(vP.x * 9.0 + t * 1.3) * sin(vP.z * 11.0 - t * 1.1);
      vec3 col = mix(vec3(0.35, 0.75, 0.9), vec3(0.62, 0.9, 1.0), w * 0.5 + 0.25);
      col += smoothstep(0.75, 0.98, g) * 0.35;
      col = mix(col, vec3(0.45, 0.85, 1.0) * 1.2, night * 0.5);
      gl_FragColor = vec4(col, 0.82);
    }`,
});
/** water falling over the bowl's rim and in the jets: bright streaks running downward */
const fountainFall = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: fountainTime, night: fountainNight },
  vertexShader: waterVert,
  fragmentShader: `uniform float t; varying vec2 vUv;
    void main() {
      float streak = sin(vUv.x * 120.0) * 0.5 + 0.5;
      float run = fract(vUv.y * 3.0 + t * 1.6);
      float a = (0.18 + streak * 0.22) * (0.6 + 0.4 * run) * smoothstep(0.0, 0.15, vUv.y);
      gl_FragColor = vec4(vec3(0.85, 0.96, 1.0), a);
    }`,
});
const fountainJet = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: fountainTime, night: fountainNight },
  vertexShader: waterVert,
  fragmentShader: `uniform float t; uniform float night; varying vec2 vUv;
    void main() {
      // pulses running down the stream, a bright core with clearer edges, thinning to nothing
      // where the stream breaks into drops
      float run = fract(vUv.x * 5.0 - t * 2.6), pulse = smoothstep(0.0, 0.5, run) * (1.0 - smoothstep(0.5, 1.0, run));
      float edge = abs(vUv.y - 0.5) * 2.0, core = 1.0 - edge * edge;
      float a = (0.35 + pulse * 0.35) * (0.55 + core * 0.45) * (1.0 - smoothstep(0.62, 0.95, vUv.x));
      vec3 c = mix(vec3(0.8, 0.94, 1.0), vec3(1.0), pulse * core * 0.6);
      c = mix(c, vec3(0.55, 0.9, 1.0) * 1.25, night * 0.45);
      gl_FragColor = vec4(c, a);
    }`,
});

export const lampGlass = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
/** the bulbs strung over the stage */
/** the phone box's glass (lit after dark) */
export const phoneGlass = new THREE.MeshBasicMaterial({ color: '#cfe6ee' });
/** the carousel's ring of coloured bulbs */
export const carouselBulbs = new THREE.MeshBasicMaterial({ color: '#ffffff' });
/** spa candle jars (glow after dark) */
export const spaCandle = new THREE.MeshBasicMaterial({ color: '#f6e6c8' });
/** bulbs under the food-street kiosk awnings */
export const kioskBulb = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
export const stageBulbs = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
export const lampPool = new THREE.MeshBasicMaterial({
  map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.5, 'rgba(255,190,110,0.45)'); g.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })(),
  transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
});

export interface World {
  update(now: number, drumming: boolean, cam: THREE.Vector3, night?: number): void;
  /** where the meeting whiteboard sits, for the drawing feature */
  whiteboard: THREE.Mesh;
  /** every meeting room's whiteboard, by meeting id */
  whiteboards: Record<string, THREE.Mesh>;
  /** the conference hall: slide screen, speaker captions */
  conf: Conference;
  colliders: Colliders;
  /** spots that glow at night */
  glowPoints: THREE.Vector3[];
}

const texCache = new Map<string, { t: THREE.Texture; copies: THREE.Texture[] }>();
/** a painted texture from /scenery (fetched once), repeated over a surface */
function groundTex2(file: string, rx: number, ry = rx) {
  let b = texCache.get(file);
  if (!b) {
    const e: { t: THREE.Texture; copies: THREE.Texture[] } = { t: null as unknown as THREE.Texture, copies: [] };
    e.t = new THREE.TextureLoader().load(`/scenery/${file}.webp`, () => { for (const c of e.copies) c.needsUpdate = true; });
    texCache.set(file, e); b = e;
  }
  const t = b.t.clone(); b.copies.push(t);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A prancing carousel horse, nose toward +z; the rider sits on the saddle at the origin. */
function carouselHorse(i: number) {
  const coats = ['#fffaf2', '#f3e6ff', '#fffaf2', '#ffe9f1', '#fffaf2', '#e6f4ff', '#fffaf2', '#fff3d6'];
  const accents = ['#ff7aa8', '#7ec8ff', '#ffb347', '#b48cff', '#5bd18b', '#ff5a4f', '#ffd447', '#5b8def'];
  const coat = toon(coats[i % coats.length]), acc = toon(accents[i % accents.length]), gold = toon('#e2b23c'), dark = toon('#3b2a20');
  const g = new THREE.Group();
  const lean = new THREE.Group(); lean.rotation.x = -0.12; g.add(lean); // rearing a little
  // body
  const body = add(lean, new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.62, 6, 14), coat), 1.05);
  body.rotation.x = Math.PI / 2; body.position.set(0, -0.12, 0.02);
  // neck and head
  const neck = add(lean, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.55, 12), coat), 1.06);
  neck.position.set(0, 0.17, 0.42); neck.rotation.x = 0.55;
  const head = add(lean, new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 6, 12), coat), 1.06);
  head.position.set(0, 0.42, 0.66); head.rotation.x = 1.15;
  const muzzle = add(lean, new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), toon('#ffe0e8')), 1.06); muzzle.position.set(0, 0.3, 0.82);
  for (const s of [-1, 1]) {
    const ear = add(lean, new THREE.Mesh(softCone(0.045, 0.14, 8), coat), 1.1); ear.position.set(s * 0.07, 0.62, 0.6); ear.rotation.z = -s * 0.2;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), dark); eye.position.set(s * 0.1, 0.47, 0.71); lean.add(eye);
  }
  // mane down the neck, a forelock and a flowing tail
  for (let k = 0; k < 6; k++) {
    const m = add(lean, new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), acc), 1.08);
    m.position.set(0, 0.56 - k * 0.09, 0.56 - k * 0.07);
  }
  const tail = add(lean, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, -0.5), new THREE.Vector3(0, -0.1, -0.66), new THREE.Vector3(0, -0.32, -0.72), new THREE.Vector3(0, -0.5, -0.66),
  ]), 10, 0.06, 8), acc), 1.08);
  void tail;
  // saddle, blanket and a strap of gold
  const blanket = add(lean, new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.42, 16, 1, true, -Math.PI / 2 - 0.9, Math.PI + 1.8), toon(accents[(i + 3) % accents.length], { side: THREE.DoubleSide })), 1.04);
  blanket.rotation.x = Math.PI / 2; blanket.rotation.y = Math.PI; blanket.position.set(0, -0.1, -0.02);
  const saddle = add(lean, new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), acc), 1.06);
  saddle.scale.set(1, 0.35, 1.3); saddle.position.set(0, 0.1, -0.02);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.02, 6, 20), gold); strap.position.set(0, -0.1, 0.2); lean.add(strap);
  // legs: front pair tucked up, back pair reaching down, gold hooves
  const legM = coat;
  for (const [x, z, rx] of [[-0.12, 0.3, -1.2], [0.12, 0.3, -0.9], [-0.12, -0.3, 0.5], [0.12, -0.3, 0.3]] as const) {
    const leg = new THREE.Group(); leg.position.set(x, -0.25, z); leg.rotation.x = rx; lean.add(leg);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), legM), 1.1).position.y = -0.15;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.07, 8), gold); hoof.position.y = -0.32; leg.add(hoof);
  }
  return g;
}

/** the doors of the buildings on the island, kept clear of hedges */
const roomBlocked = (x: number, z: number) => [[LIB_DOOR.x, LIB_DOOR.z], [CONF_DOOR.x, CONF_DOOR.z], [GYM_DOOR.x, GYM_DOOR.z], [EXCH_DOOR.x, EXCH_DOOR.z]].some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 4.5);

/** let a frame be drawn and taps be handled before going on */
const pause = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
export async function buildWorld(scene: THREE.Scene): Promise<World> {
  const cinema = buildCinema(scene);
  const conf = buildConference(scene, colliders, glowPoints);
  // sea, island, beach
  // painted ground textures (FLUX.2 [klein] 4B, made seamless): each tile covers `size` metres
  const texLoader = new THREE.TextureLoader();
  // each picture is fetched once; every surface gets its own copy with its own repeat
  const texBase = new Map<string, { t: THREE.Texture; copies: THREE.Texture[] }>();
  const groundTex = (name: string, repeatX: number, repeatY = repeatX) => {
    let b = texBase.get(name);
    if (!b) {
      const entry: { t: THREE.Texture; copies: THREE.Texture[] } = { t: null as unknown as THREE.Texture, copies: [] };
      entry.t = texLoader.load(`/scenery/ground-${name}.webp`, () => { for (const c of entry.copies) c.needsUpdate = true; });
      texBase.set(name, entry); b = entry;
    }
    const t = b.t.clone(); b.copies.push(t);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeatX, repeatY); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS - 1, 1.2, 160), [
    toon('#7fbf62'), new THREE.MeshLambertMaterial({ map: groundTex('grass', (ISLAND_RADIUS * 2) / 5), color: '#c4d9a6' }), toon('#7fbf62'),
  ]);
  ground.position.y = -0.6; ground.receiveShadow = true; scene.add(ground); // no ink outline: on something this big it shows as a dark band at the shore
  const sandRing = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS - 5.5, ISLAND_RADIUS, 160), new THREE.MeshLambertMaterial({ map: groundTex('sand', (ISLAND_RADIUS * 2) / 7), color: '#f6d9a2' }));
  sandRing.rotation.x = -Math.PI / 2; sandRing.position.y = 0.004; sandRing.receiveShadow = true; scene.add(sandRing);
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // the sand doesn't stop on a perfect circle: an uneven band of sand fades into the lawn,
  // and the sand by the water is darker and wet
  {
    const wave = (ang: number) => Math.sin(ang * 7) * 0.9 + Math.sin(ang * 17 + 1.3) * 0.5 + Math.sin(ang * 41 + 0.4) * 0.25;
    const band = (r0: number, r1: number, alphaAt: (r: number, ang: number) => number, mat: THREE.Material) => {
      const geo = new THREE.RingGeometry(r0, r1, 480, 8);
      const p = geo.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 4);
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), r = Math.hypot(x, y), ang = Math.atan2(y, x);
        cols.set([1, 1, 1, Math.max(0, Math.min(1, alphaAt(r, ang)))], k * 4);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 4));
      const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); return m;
    };
    const sandTex = groundTex('sand', (ISLAND_RADIUS * 2) / 7);
    const edge = ISLAND_RADIUS - 5.5;
    band(edge - 4.5, edge + 0.6, (r, ang) => (r - (edge - 3.2 + wave(ang))) / 1.6,
      new THREE.MeshLambertMaterial({ map: sandTex, color: '#f6d9a2', vertexColors: true, transparent: true, depthWrite: false })).position.y = 0.006;
    band(ISLAND_RADIUS - 2.2, ISLAND_RADIUS + 0.2, (r, ang) => (r - (ISLAND_RADIUS - 1.6 + wave(ang * 1.7) * 0.4)) / 1.2,
      new THREE.MeshLambertMaterial({ map: groundTex('sand', (ISLAND_RADIUS * 2) / 7), color: '#c9a878', vertexColors: true, transparent: true, depthWrite: false })).position.y = 0.007;
  }
  // the beach shelving down under the sea: dry sand at the top, dark wet sand where the waves
  // reach, and pale sand under the shallows
  {
    const geo = new THREE.RingGeometry(ISLAND_RADIUS - 0.05, ISLAND_RADIUS + 26, 540, 40);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, cols: number[] = [];
    const dry = new THREE.Color('#ffffff'), wet = new THREE.Color('#b99a72'), under = new THREE.Color('#d9cba0');
    for (let i = 0; i < p.count; i++) {
      const y = shelfY(p.getX(i), p.getZ(i)); p.setY(i, y);
      const c = y > SEA_Y + 0.1 ? dry.clone().lerp(wet, Math.max(0, Math.min(1, (SEA_Y + 0.3 - y) / 0.15)))
        : wet.clone().lerp(under, Math.max(0, Math.min(1, (SEA_Y - 0.1 - y) / 0.4)));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const shelf = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: groundTex('sand', (ISLAND_RADIUS * 2) / 7), color: '#f6d9a2', vertexColors: true }));
    shelf.receiveShadow = true; scene.add(shelf);
  }

  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // zone floors and walkways. Flat layers on the ground lie a few millimetres apart, which from far
  // off is too little for the depth buffer: each layer also draws a set amount in front of the one
  // below it (paths over the grass, each area's floor over the paths and over its neighbours, the
  // stone edges on top), so where they overlap nothing flickers
  const layer = (k: number) => ({ polygonOffset: true, polygonOffsetFactor: -0.5 - k * 0.02, polygonOffsetUnits: -1 - k * 0.5 });
  for (const zn of ZONES) {
    if (zn.id === 'beach' || zn.id === 'castle' || zn.id === 'town' || zn.id === 'nightmarket') continue;
    if (zn.id === 'shrine' || zn.id === 'skate' || zn.id === 'exchange') continue; // the shrine lays its own gravel, the skate park its concrete, the exchange its forecourt
    // every area gets a painted floor that suits it (see STYLE.md), tinted with the area's colour
    const FLOOR: Record<string, [string, number, string]> = {
      plaza: ['ground-cobble', 3.2, '#ffffff'], gate: ['ground-cobble', 3.2, '#ffffff'], music: ['ground-cobble', 3.2, '#f2e6ff'],
      carousel: ['ground-cobble', 3.2, '#fff0f4'], wheel: ['ground-cobble', 3.2, '#eef6ff'], lib: ['ground-cobble', 3.2, '#fff6ea'],
      conf: ['ground-cobble', 3.2, '#eef0f8'], gym: ['tex-sidewalk', 2.4, '#ffffff'], exchange: ['tex-sidewalk', 2.4, '#f4f1ec'],
      food: ['tex-wood', 3, '#ffe6ec'], spa: ['tex-wood', 3, '#fff0f0'], dock: ['tex-wood', 3, '#ffffff'],
      waterfun: ['ground-sand', 4, '#ffffff'], volley: ['ground-sand', 4, '#ffffff'], beach: ['ground-sand', 4, '#ffffff'],
      nap: ['ground-grass', 5, '#d8ecb8'], cinema: ['ground-grass', 5, '#d4e6b4'],
      beer: ['tex-wood', 3, '#f0d9bd'], gossip: ['ground-cobble', 3.2, '#f6eee2'],
    };
    if (zn.floor === '') continue; // (a place on the open beach: no paved patch of its own)
    const meeting = zn.id.startsWith('meeting');
    const [file, tile, tint] = FLOOR[zn.id] ?? (meeting ? ['ground-path', 3, zn.floor] : ['ground-path', 3, zn.floor]);
    const f = new THREE.Mesh(new THREE.CircleGeometry(zn.r, 64), new THREE.MeshLambertMaterial({ map: groundTex2(file, (zn.r * 2) / tile), color: tint, ...layer(3 + ZONES.indexOf(zn)) }));
    f.rotation.x = -Math.PI / 2; f.position.set(zn.x, 0.008, zn.z); f.receiveShadow = true; scene.add(f);
    // a ring of stone round the paved areas, a wooden edge round the decks
    if (file === 'ground-cobble' || file === 'tex-wood') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(zn.r - 0.05, zn.r + 0.3, 64), file === 'tex-wood'
        ? new THREE.MeshLambertMaterial({ color: '#8a5f3c', ...layer(60) }) : new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 10, 0.4), color: '#e6e0d6', ...layer(60) }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(zn.x, 0.011, zn.z); ring.receiveShadow = true; scene.add(ring);
    }
  }
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // the paths: each one a strip with rounded ends, all in one surface whose gravel is laid by where
  // it is on the ground (not along each strip), so where two paths meet or turn a corner it's one
  // stretch of the same path, not two pieces lying on top of each other and flickering
  {
    const pieces = PATHS.map(([ax, az, bx, bz, w]) => {
      const len = Math.hypot(bx - ax, bz - az), r = w / 2, ang = Math.atan2(bz - az, bx - ax);
      const sh = new THREE.Shape();
      // in the shape's own plane (x, -z), so it lies the right way up once turned flat
      sh.absarc(len, 0, r, -Math.PI / 2, Math.PI / 2, false);
      sh.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      const g = new THREE.ShapeGeometry(sh, 12);
      g.rotateZ(-ang); g.rotateX(-Math.PI / 2); g.translate(ax, 0, az);
      return g;
    });
    const all = mergeGeometries(pieces), pos = all.getAttribute('position'), uv = all.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 3, -pos.getZ(i) / 3);
    const p = new THREE.Mesh(all, new THREE.MeshLambertMaterial({ map: groundTex('path', 1), ...layer(1) }));
    p.position.y = 0.006; p.receiveShadow = true; scene.add(p);
  }
  // round the fountain: a band of darker granite setts laid flush in the cobbles, between two
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // lines of pale kerb stone (it's paving you walk across, not a painted stripe)
  {
    const band = new THREE.Mesh(new THREE.RingGeometry(PLAZA.r - 2.2, PLAZA.r - 1.4, 96, 1),
      new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 9), color: '#9d9488', ...layer(62) }));
    band.rotation.x = -Math.PI / 2; band.position.y = 0.012; band.receiveShadow = true; scene.add(band);
    for (const r of [PLAZA.r - 2.2, PLAZA.r - 1.4]) {
      const kerb = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r + 0.07, 96, 1),
        new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 30), color: '#eee6d8', ...layer(64) }));
      kerb.rotation.x = -Math.PI / 2; kerb.position.y = 0.014; kerb.receiveShadow = true; scene.add(kerb);
    }
  }

  const m4 = new THREE.Matrix4();
  // grass tufts and flower clumps
  buildPlants(scene);
  buildTrees(scene, TREES);
  // hedges along the paths, clear of everything that needs the space
  for (const p of buildHedges(scene, PATHS, (x, z) =>
    !inZone(x, z, 1.2) && !onPath(x, z, 0.4) && Math.hypot(x, z) < ISLAND_RADIUS - 8 && Math.abs(Math.hypot(x, z) - TRAM.r) > 3.2
    && !TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6) && !BENCHES.some((b) => Math.hypot(b.x - x, b.z - z) < 2.4)
    && !SPOTS.some((sp) => Math.hypot(sp.x - x, sp.z - z) < 2.4) && !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.4)
    && !roomBlocked(x, z))) solid(p.x, p.z, 0.75);

  // lamp posts: dark iron posts with square glass lanterns, along the main street, round the
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // plaza and every so often beside the other paths. At night the glass glows and a warm
  // pool of light spreads on the ground under each one.
  const lamps: [number, number][] = [];
  for (let z = 32; z >= 12; z -= 5) lamps.push([-3.7, z], [3.7, z]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    lamps.push([Math.sin(a) * (PLAZA.r + 0.8), Math.cos(a) * (PLAZA.r + 0.8)]);
  }
  const tooClose = (x: number, z: number) => lamps.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 6)
    || OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.2) || TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6);
  PATHS.slice(1).forEach(([ax, az, bx, bz, w], pi) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 8 || w > 6) return;
    const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
    for (let d = 5, k = 0; d < len - 3; d += 11, k++) {
      const side = (k + pi) % 2 ? 1 : -1, x = ax + ux * d + nx * side * (w / 2 + 0.7), z = az + uz * d + nz * side * (w / 2 + 0.7);
      if (inZone(x, z, 1) || tooClose(x, z) || Math.hypot(x, z) > ISLAND_RADIUS - 4) continue;
      // not on another path (a lamp standing in the mouth of a path that joins this one)
      if (PATHS.some((P, j) => j !== pi + 1 && distSeg(x, z, P[0], P[1], P[2], P[3]) < P[4] / 2 + 0.6)) continue;
      lamps.push([x, z]);
    }
  });
  const iron = new THREE.MeshLambertMaterial({ color: '#5a4540' });
  const parts = [
    new THREE.CylinderGeometry(0.2, 0.26, 0.3, 8).translate(0, 0.15, 0),     // foot
    new THREE.CylinderGeometry(0.06, 0.09, 2.8, 8).translate(0, 1.7, 0),     // post
    new THREE.TorusGeometry(0.1, 0.03, 6, 12).rotateX(Math.PI / 2).translate(0, 1.2, 0),
    new THREE.CylinderGeometry(0.2, 0.12, 0.12, 4).rotateY(Math.PI / 4).translate(0, 3.12, 0), // lantern floor
    softCone(0.36, 0.38, 4).rotateY(Math.PI / 4).translate(0, 3.85, 0),         // roof
    new THREE.SphereGeometry(0.05, 8, 6).translate(0, 4.08, 0),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new THREE.BoxGeometry(0.035, 0.5, 0.035).translate(sx * 0.15, 3.42, sz * 0.15)),
  ].map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; });
  const lampFrame = mergeGeometries(parts);
  const frameI = new THREE.InstancedMesh(lampFrame, iron, lamps.length);
  const glassI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.27, 0.46, 0.27).translate(0, 3.42, 0), lampGlass, lamps.length);
  const poolI = new THREE.InstancedMesh(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2).translate(0, 0.03, 0), lampPool, lamps.length);
  lamps.forEach(([x, z], i) => {
    solid(x, z, 0.25);
    m4.makeTranslation(x, 0, z);
    frameI.setMatrixAt(i, m4); glassI.setMatrixAt(i, m4); poolI.setMatrixAt(i, m4);
    glowPoints.push(new THREE.Vector3(x, 3.42, z));
  });
  frameI.castShadow = true; poolI.renderOrder = 1;
  scene.add(frameI, glassI, poolI);

  // wooden edging along both sides of the paths: laid in short steps, stopping where the side
  // meets another path or road, an area's paving or the skate park's slab, so at a junction the
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // edging opens neatly instead of running across; each run ends at a little stake
  const edges: THREE.Matrix4[] = [], stakes: THREE.Matrix4[] = [];
  const ROADSIDE = [...PATHS, ...ROADS];
  const covered = (x: number, z: number, self: number) => {
    if (ROADSIDE.some(([ax, az, bx, bz, w], k) => k !== self && distSeg(x, z, ax, az, bx, bz) < w / 2 + (k < PATHS.length ? 0.03 : 0.08))) return true;
    if (inZone(x, z, 0.1) && !ZONES.some((zn) => zn.id === 'skate' && Math.hypot(x - zn.x, z - zn.z) < zn.r)) return true;
    // under a tram platform (its floor is level with the boards' tops: they'd flicker through it),
    // or anywhere the ground is built up (jetties, the wheel's plinth…)
    for (const st of TRAM_STATIONS) {
      const dx = x - st.x, dz = z - st.z, c = Math.cos(st.a), s = Math.sin(st.a), lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < 3.7 + 0.25 && lz > -1.3 - 0.25 && lz < 1.2 + 0.25) return true;
    }
    if (groundHeight(x, z) > 0.02) return true;
    const L = skateLocal(x, z); return Math.abs(L.lx) < SKATE.hw + 0.7 && Math.abs(L.lz) < SKATE.hd + 0.7;
  };
  const Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  // each path's edge goes all the way round it (its sides and its rounded ends), and is laid only
  // where nothing else is: so at a bend the boards follow the curve of the outer corner, at a
  // junction they open, and where a path runs into a paved area they stop at its kerb
  const board = (x0: number, z0: number, x1: number, z1: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    q.setFromAxisAngle(Y, Math.atan2(x1 - x0, z1 - z0));
    edges.push(new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, 0.06, (z0 + z1) / 2), q, new THREE.Vector3(1, 1, l + 0.04)));
  };
  const stake = (x: number, z: number) => stakes.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.09, z), q.identity(), new THREE.Vector3(1, 1, 1)));
  PATHS.forEach(([ax, az, bx, bz, w], self) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 4 || w > 6) return;
    const dx = (bx - ax) / len, dz = (bz - az) / len, nx = dz, nz = -dx, r = w / 2 + 0.06;
    // the loop round the path: one side, round the far end, back down the other side, round the near end
    const loop: [number, number][] = [];
    const side = (s: number, from: [number, number], to: [number, number]) => {
      const n = Math.max(1, Math.ceil(len / 0.25));
      for (let k = 0; k < n; k++) { const u = k / n; loop.push([from[0] + (to[0] - from[0]) * u + nx * s * r, from[1] + (to[1] - from[1]) * u + nz * s * r]); }
    };
    const arc = (cx: number, cz: number, s: number) => {
      const n = Math.max(4, Math.ceil((Math.PI * r) / 0.2));
      for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI; loop.push([cx + r * (s * nx * Math.cos(t) + s * dx * Math.sin(t)), cz + r * (s * nz * Math.cos(t) + s * dz * Math.sin(t))]); }
    };
    side(1, [ax, az], [bx, bz]); arc(bx, bz, 1); side(-1, [bx, bz], [ax, az]); arc(ax, az, -1);
    const ok = loop.map(([x, z]) => Math.hypot(x, z) < WALK_RADIUS - 1 && !covered(x, z, self));
    const N = loop.length, first = ok.indexOf(false);
    if (first < 0) { for (let k = 0; k < N; k++) board(...loop[k], ...loop[(k + 1) % N]); return; } // all the way round
    // runs of edge, starting from a gap so none is cut in two
    let run: number[] = [];
    const finish = () => {
      if (run.length >= 3) {
        // straight stretches as one long board, curves as short ones
        let s0 = run[0];
        for (let i = 1; i < run.length; i++) {
          const a = loop[s0], b = loop[run[i]], c = i + 1 < run.length ? loop[run[i + 1]] : null;
          const bend = c ? Math.abs(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1])) : 1;
          if (!c || (bend > 0.02 && bend < Math.PI * 2 - 0.02)) { board(...a, ...b); s0 = run[i]; }
        }
        stake(...loop[run[0]]); stake(...loop[run[run.length - 1]]);
      }
      run = [];
    };
    for (let k = 1; k <= N; k++) { const i = (first + k) % N; if (ok[i]) run.push(i); else finish(); }
    finish();
  });
  const edgeM = new THREE.MeshLambertMaterial({ color: '#9a6a44' });
  const edgeI = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.12, 1), edgeM, edges.length);
  edges.forEach((e, i) => edgeI.setMatrixAt(i, e));
  edgeI.receiveShadow = true; scene.add(edgeI);
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // the stakes: a squared post a touch proud of the board, its top rounded off
  const stakeI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.095, 0.18, 8), new THREE.MeshLambertMaterial({ color: '#7d5436' }), stakes.length);
  stakes.forEach((e, i) => stakeI.setMatrixAt(i, e));
  scene.add(stakeI);

  // fountain: a wide stone basin on a step, a fluted column with a scalloped bowl whose water
  // spills over the rim, six jets arcing into the pool and the egg sculpture on top
  const fountain = new THREE.Group();
  const stoneM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 6, 1), color: '#f4efe6' });
  const stoneTop = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 1.5, 1.5), color: '#efe9df' });
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.3, 0.14, 48), stoneTop); step.position.y = 0.07; step.receiveShadow = true; fountain.add(step);
  add(fountain, new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.88, 0.5, 48, 1, true), stoneM)).position.y = 0.39;
  // the ledge: a ring of stone blocks
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, blk = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.34), stoneTop);
    blk.position.set(Math.sin(a) * 1.8, 0.68, Math.cos(a) * 1.8); blk.rotation.y = a; blk.castShadow = true; fountain.add(blk);
  }
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // rippling water (a little glow under the surface at night)
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.66, 48).rotateX(-Math.PI / 2), fountainWater); pool.position.y = 0.55; fountain.add(pool);
  // fluted column and the middle bowl with a scalloped rim
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1.2, 12), stoneM); col.position.y = 1.15; fountain.add(col);
  for (let k = 0; k < 12; k++) { const fl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 0.04), stoneTop); const a = (k / 12) * Math.PI * 2; fl.position.set(Math.sin(a) * 0.25, 1.15, Math.cos(a) * 0.25); fl.rotation.y = a; fountain.add(fl); }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.38, 0.32, 32), stoneM); bowl.position.y = 1.85; fountain.add(bowl);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, sc = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stoneTop);
    sc.scale.set(1, 0.6, 0.6); sc.position.set(Math.sin(a) * 0.95, 1.99, Math.cos(a) * 0.95); fountain.add(sc);
  }
  const bowlWater = new THREE.Mesh(new THREE.CircleGeometry(0.88, 32).rotateX(-Math.PI / 2), fountainWater); bowlWater.position.y = 1.99; fountain.add(bowlWater);
  // a thin sheet of water spilling over the bowl's rim into the pool
  const sheet = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 1.42, 40, 1, true), fountainFall); sheet.position.y = 1.29; fountain.add(sheet);
  // the top: a carved stone sculpture — a cracked egg in a ring of stone leaves, a little chick
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // peeking out with a gold beak and a gold crown, the water rising from the crown
  add(fountain, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 0.22, 24), stoneM)).position.y = 2.35;
  {
    const carved = toon('#f4ead6'), gold = toon('#e2b23c');
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, leaf = add(fountain, new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), stoneM));
      leaf.scale.set(0.55, 0.25, 1.3); leaf.position.set(Math.sin(a) * 0.36, 2.5, Math.cos(a) * 0.36); leaf.rotation.set(0.5, a, 0);
    }
    // the lower half of the shell, its broken rim a ring of jagged points
    const shell = add(fountain, new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), carved), 1.03);
    shell.scale.set(1, 1.25, 1); shell.position.y = 2.95;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, pt = add(fountain, new THREE.Mesh(softCone(0.09, 0.16 + (k % 3) * 0.05, 6), carved));
      pt.position.set(Math.sin(a) * 0.39, 3.0, Math.cos(a) * 0.39); pt.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25);
    }
    const crack = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 4, 40), gold); crack.rotation.x = Math.PI / 2; crack.position.y = 2.8; fountain.add(crack);
    // the chick peeking out: a round head, wing tips on the rim, eyes and a gold beak
    const head = add(fountain, new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), carved), 1.04); head.position.y = 3.12;
    for (const sx of [-1, 1]) {
      const wing = add(fountain, new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), carved)); wing.scale.set(0.5, 0.9, 1.2); wing.position.set(sx * 0.33, 3.02, 0.12); wing.rotation.z = sx * 0.6;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), toon('#8a7a66')); eye.position.set(sx * 0.11, 3.18, 0.27); fountain.add(eye);
    }
    const beakT = add(fountain, new THREE.Mesh(softCone(0.06, 0.14, 10), gold)); beakT.rotation.x = Math.PI / 2; beakT.position.set(0, 3.1, 0.33);
    for (let k = 0; k < 5; k++) { const pt = new THREE.Mesh(softCone(0.045, 0.13, 6), gold); const a = (k / 5) * Math.PI * 2; pt.position.set(Math.sin(a) * 0.1, 3.47, Math.cos(a) * 0.1); fountain.add(pt); }
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 20), gold); crownBand.rotation.x = Math.PI / 2; crownBand.position.y = 3.41; fountain.add(crownBand);
  }
  // six jets arcing from under the bowl into the pool, each from a little carved fish-head spout:
  // a stream thick at the mouth and thinning, wavering slightly, that breaks into drops along the
  // way and lands in a splash ringed by ripples
  const jetCurves: THREE.CatmullRomCurve3[] = [], JET_DROPS = 22;
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.26, pts: THREE.Vector3[] = [];
    // from a spout on the basin's rim, up in an arc toward the middle, down onto the pool
    for (let t = 0; t <= 12; t++) { const u = t / 12, r = 1.72 - u * 0.95, y = 0.86 + u * 0.95 - u * u * 1.26; pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); }
    const curve = new THREE.CatmullRomCurve3(pts); jetCurves.push(curve);
    fountain.add(new THREE.Mesh(taperedTube(curve, (u: number) => 0.05 * (1 - u * 0.6), 28, 8), fountainJet));
    // the spout: a fish head with an open mouth, looking out along the jet
    const head = new THREE.Group(); head.position.set(Math.sin(a) * 1.8, 0.8, Math.cos(a) * 1.8); head.rotation.y = a + Math.PI; head.rotation.x = -0.35; fountain.add(head); // set into the rim, mouth to the middle
    const sk = add(head, new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), stoneM)); sk.scale.set(0.8, 0.75, 1.25);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.02, 6, 12), stoneTop); lip.position.z = 0.16; head.add(lip);
    for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), toon('#5c5448')); eye.position.set(sx * 0.07, 0.05, 0.08); head.add(eye); }
    for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stoneTop); fin.scale.set(0.3, 0.9, 1.2); fin.position.set(sx * 0.08, 0.05, -0.02); fin.rotation.z = sx * 0.5; head.add(fin); }
  }
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // the drops each stream sheds, and the splash where it lands
  const jetDropGeo = new THREE.BufferGeometry(); jetDropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * JET_DROPS * 3), 3));
  const jetDrops = new THREE.Points(jetDropGeo, new THREE.PointsMaterial({ color: 0xf2fbff, size: 0.06, transparent: true, opacity: 0.9, depthWrite: false })); fountain.add(jetDrops);
  const SPLASH = 10, splashGeo = new THREE.BufferGeometry(); splashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * SPLASH * 3), 3));
  const splash = new THREE.Points(splashGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false })); fountain.add(splash);
  const jetRings = jetCurves.map((c) => {
    const end = c.getPoint(1), r = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.1, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(end.x, 0.565, end.z); fountain.add(r); return r;
  });
  const jetSeed = Array.from({ length: 6 * JET_DROPS }, () => ({ ph: Math.random(), sp: 0.55 + Math.random() * 0.25, j: Math.random() * 6.28, s: Math.random() }));
  const splashSeed = Array.from({ length: 6 * SPLASH }, (_, i) => ({ a: (i % SPLASH) / SPLASH * Math.PI * 2 + Math.random() * 0.4, v: 0.5 + Math.random() * 0.6, ph: Math.random() }));
  // spray: fine droplets from the egg's crown falling into the bowl and over its rim
  const N_DROPS = 140;
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_DROPS * 3), 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0xe8f8ff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
  const dropSeed = Array.from({ length: N_DROPS }, (_, i) => ({ a: (i / N_DROPS) * Math.PI * 2 * 7 + Math.random(), sp: 0.75 + Math.random() * 0.35, ph: Math.random() }));
  fountain.add(drops);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.45, 10, 1, true), fountainJet);
  spout.position.y = 3.7; fountain.add(spout);
  const ripples = Array.from({ length: 3 }, () => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.57; fountain.add(r); return r;
  });
  fountain.scale.setScalar(1.45);
  scene.add(fountain);
  // direction signs at the plaza
  {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.1, 8), postM)).position.y = 2.05;
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), postM)).position.y = 4.15; // a round cap on top
    // the arms sit above head height, so you walk under them as at a real signpost
    const arrows: [string, number][] = [['音樂區・旋轉木馬', -Math.PI / 2], ['美食街・摩天輪', Math.PI / 2], ['蛋殼城堡', Math.PI], ['午睡草地・SPA・海灘', 0]];
    arrows.forEach(([t, ry], i) => {
      const b = boardMesh(2.4, 0.48, 0.06, textTexture([{ text: t, size: 58, y: 64 }], 640, 128, '#fff6df'));
      b.position.y = 3.8 - i * 0.52; b.rotation.y = ry; b.castShadow = true; g.add(b);
    });
    g.position.set(-3.2, 0, 11.5);
    solid(-3.2, 11.5, 0.35);
    scene.add(g);
  }

  // entrance gate (south)
  {
    const g = new THREE.Group();
    const cream = toon('#fff4d6'), roof = toon('#ff8a80'), yolk = toon('#ffe066');
    void cream; void roof;
    const stone = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 3, 2.5), color: '#f4ecdc' });
    const brick = new THREE.MeshLambertMaterial({ map: groundTex2('tex-brick', 3, 0.5) });
    const tiles = new THREE.MeshLambertMaterial({ map: groundTex2('tex-roof', 3, 1), color: '#f2b0a0' });
    for (const s of [-1, 1]) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.8, 24), brick), 1.03).position.set(s * 5, 0.4, 0);
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 4.9, 24), stone), 1.03).position.set(s * 5, 3.25, 0);
      for (const y of [0.85, 5.6]) { const band = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 6, 32), toon('#e2b23c')); band.rotation.x = Math.PI / 2; band.position.set(s * 5, y, 0); g.add(band); }
      const cap = add(g, new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14), yolk), 1.03);
      cap.scale.y = 1.3; cap.position.set(s * 5, 6.4, 0);
      add(g, new THREE.Mesh(softCone(0.75, 1.3, 16), tiles), 1.05).position.set(s * 5, 8.0, 0);
      add(g, new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), toon('#e2b23c')), 1.1).position.set(s * 5, 8.72, 0);
      // a lantern on a bracket on the inner face, and a planter of flowers at the foot
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), toon('#4a3a3a')); br.position.set(s * 5 - s * 1.3, 4.2, 0.6); g.add(br);
      const lan = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.3), lampGlass), 1.1); lan.position.set(s * 5 - s * 1.6, 3.9, 0.6);
      add(g, new THREE.Mesh(softCone(0.28, 0.2, 4), toon('#4a3a3a'))).position.set(s * 5 - s * 1.6, 4.2, 0.6);
      glowPoints.push(new THREE.Vector3(GATE.x + s * 5 - s * 1.6, 3.9, GATE.z + 0.6));
      const pot = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.5, 16), new THREE.MeshLambertMaterial({ map: groundTex2('tex-brick', 1, 0.3), color: '#e8b89a' })), 1.04); pot.position.set(s * 5 + s * 1.9, 0.25, 0.8);
      for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), toon(['#ff8fb1', '#ffd447', '#ffffff', '#c9a7ff'][k % 4])); f.position.set(s * 5 + s * 1.9 + Math.cos(k) * 0.28, 0.6 + (k % 2) * 0.08, 0.8 + Math.sin(k) * 0.28); g.add(f); }
      add(g, new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), toon('#6cc46f')), 1.04).position.set(s * 5 + s * 1.9, 0.55, 0.8);
      solid(GATE.x + s * 6.9, GATE.z + 0.8, 0.55);
    }
    // a wooden frame round the name board
    add(g, new THREE.Mesh(new THREE.BoxGeometry(8.9, 3.1, 0.24), new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 2, 1), color: '#a8784a' })), 1.02).position.set(0, 5.2, -0.06);
    const board = boardMesh(8.4, 2.6, 0.3, textTexture([{ text: '小雞遊樂園', size: 120, y: 98 }, { text: 'CHICK PARK', size: 44, y: 200, color: '#ff8a80' }], 768, 256, '#fff6df'));
    board.position.y = 5.2; board.castShadow = true; g.add(board);
    // the name on the inner side too, for everyone leaving the park
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.6), new THREE.MeshBasicMaterial({ map: textTexture([{ text: '小雞遊樂園', size: 120, y: 98 }, { text: '下次再來玩喔！', size: 44, y: 200, color: '#ff8a80' }], 768, 256, '#fff6df') }));
    inner.position.set(0, 5.2, -0.2); inner.rotation.y = Math.PI; g.add(inner);
    g.position.set(GATE.x, 0, GATE.z);
    scene.add(g);
  }

  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // egg castle (north), the big landmark
  {
    const g = new THREE.Group();
    const cream = toon('#fff4d6'), gold = toon('#ffd447');
    const roofTex = groundTex2('tex-roof', 5, 2);
    const roof = new THREE.MeshLambertMaterial({ map: roofTex, color: '#f2b0a0' });
    const egg = add(g, new THREE.Mesh(new THREE.SphereGeometry(2.0, 32, 24), cream), 1.02);
    egg.scale.set(1, 1.35, 1); egg.position.y = 2.6;
    add(g, new THREE.Mesh(softCone(0.5, 1.4, 16), gold), 1.05).position.y = 5.9;
    const door = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.2, 24, 1, false, 0, Math.PI), woodM));
    door.rotation.x = Math.PI / 2; door.rotation.y = Math.PI; door.position.set(0, 0, 1.95); door.scale.set(1, 1, 1.6);
    for (const [x, h, z] of [[-2.1, 2.6, 0.4], [2.1, 2.6, 0.4], [-1.4, 3.4, -1.2], [1.4, 3.4, -1.2], [0, 2.0, -1.6]] as const) {
      const lift = z < -1.5 ? 3.6 : 0;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, h, 16), cream), 1.04).position.set(x, h / 2 + lift, z);
      add(g, new THREE.Mesh(softCone(0.72, 1.25, 24), roof), 1.04).position.set(x, h + 0.62 + lift, z);
      add(g, new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), gold), 1.1).position.set(x, h + 1.3 + lift, z);
      // a gold rim where the roof meets the tower
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 24), gold); rim.rotation.x = Math.PI / 2; rim.position.set(x, h + lift + 0.02, z); g.add(rim);
    }
    // arched windows sitting on the egg's curved front, plus small ones on the towers
    const eggAt = (x: number, y: number) => {
      const ny = (y - 2.6) / 2.7, nx = x / 2;
      const z = 2 * Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const n = new THREE.Vector3(x / 4, (y - 2.6) / 7.29, z / 4).normalize();
      return { p: new THREE.Vector3(x, y, z).addScaledVector(n, 0.02), n };
    };
    const put = (w: THREE.Object3D, p: THREE.Vector3, n: THREE.Vector3) => {
      w.position.copy(p); w.lookAt(p.clone().add(n)); g.add(w);
    };
    for (const [x, y, s] of [[-0.85, 3.3, 1], [0.85, 3.3, 1], [0, 4.5, 0.85], [-0.75, 1.9, 0.8], [0.75, 1.9, 0.8]] as const) {
      const { p, n } = eggAt(x, y);
      put(archWindow(s * 0.42, s * 0.62), p, n);
    }
    for (const x of [-2.1, 2.1]) put(archWindow(0.26, 0.42), new THREE.Vector3(x, 1.7, 0.95), new THREE.Vector3(0, 0, 1));
    // red swags of cloth hanging round the egg, caught up with gold beads, under a gold band
    const eggR = (y: number) => 2 * Math.sqrt(Math.max(0, 1 - ((y - 2.6) / 2.7) ** 2));
    const swagM = toon('#d9414a');
    for (const [y, n] of [[3.95, 12]] as const) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(eggR(y + 0.12) + 0.02, 0.045, 6, 64), gold); band.rotation.x = Math.PI / 2; band.position.y = y + 0.12; g.add(band);
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, pts: THREE.Vector3[] = [];
        for (let t = 0; t <= 8; t++) {
          const u = t / 8, a = a0 + (a1 - a0) * u, yy = y - Math.sin(Math.PI * u) * 0.32, rr = eggR(yy) + 0.06;
          pts.push(new THREE.Vector3(Math.sin(a) * rr, yy, Math.cos(a) * rr));
        }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.075, 8), swagM));
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), gold); bead.position.set(Math.sin(a0) * (eggR(y) + 0.08), y, Math.cos(a0) * (eggR(y) + 0.08)); g.add(bead);
      }
    }
    // a red star emblem in a gold ring above the door
    {
      const { p, n } = eggAt(0, 2.75);
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.1 : 0.24; const q = [Math.sin(a) * rr, Math.cos(a) * rr]; if (i) shape.lineTo(q[0], q[1]); else shape.moveTo(q[0], q[1]); }
      const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), toon('#e8473f'));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 24), gold);
      const em = new THREE.Group(); em.add(outline(star, 1.08), ring); put(em, p, n);
    }
    g.position.set(CASTLE.x, 0, CASTLE.z);
    g.scale.setScalar(2.3);
    scene.add(g);
    placeSign(scene, '蛋殼城堡', CASTLE.x + 5, CASTLE.z + 7.5, 2.4);
  }

  // jazz stage + drum kit (west)
  let cymbal: THREE.Mesh;
  {
    const g = new THREE.Group();
    // a round wooden stage (painted planks) on a ring of stone
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r - 0.25, STAGE.r - 0.25, STAGE.h + 0.02, 48), [
      toon('#a8784a'), new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 3, 3) }), toon('#a8784a'),
    ]);
    deck.position.y = STAGE.h / 2 + 0.01; deck.receiveShadow = true; g.add(deck);
    const rimStone = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 14, 0.6), color: '#e8d8c4' });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r + 0.05, STAGE.r + 0.15, STAGE.h + 0.04, 48, 1, true), rimStone);
    rim.position.y = (STAGE.h + 0.04) / 2; g.add(rim);
    const rimTop = new THREE.Mesh(new THREE.RingGeometry(STAGE.r - 0.25, STAGE.r + 0.05, 48), rimStone);
    rimTop.rotation.x = -Math.PI / 2; rimTop.position.y = STAGE.h + 0.035; g.add(rimTop);
    // a deep-blue band shell behind the players, with a lattice of bulb strings over it
    const shellR = 5.6;
    const shell = add(g, new THREE.Mesh(new THREE.SphereGeometry(shellR, 40, 18, -Math.PI / 2, Math.PI, 0, Math.PI / 2), toon('#2d3f8f', { side: THREE.DoubleSide })));
    shell.position.set(-2.9, STAGE.h, 0); shell.scale.set(0.5, 1.0, 1);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(shellR, 0.09, 8, 48, Math.PI), toon('#c9a86a'));
    frame.rotation.y = Math.PI / 2; frame.position.set(-2.88, STAGE.h, 0); g.add(frame);
    // a point on the shell's front edge at angle a (0..PI), pulled out a touch
    const onShell = (a: number, inset: number) => new THREE.Vector3(-2.9 + 0.5 * shellR * inset, STAGE.h + Math.sin(a) * shellR * (1 - inset * 0.1), -Math.cos(a) * shellR * (1 - inset * 0.1));
    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6), wireM = new THREE.LineBasicMaterial({ color: 0x6b4a2a });
    const bulbs: THREE.Vector3[] = [];
    // strings that swoop between points on the arch, criss-crossing
    for (let k = 0; k < 9; k++) {
      const a0 = (k / 9) * Math.PI, a1 = ((k + 2) / 9) * Math.PI;
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 10; t++) {
        const u = t / 10, a = Math.min(Math.PI, a0 + (a1 - a0) * u);
        const p = onShell(a, 0.02 + Math.sin(Math.PI * u) * 0.35); p.y -= Math.sin(Math.PI * u) * 0.5;
        pts.push(p); if (t % 2 === 1) bulbs.push(p.clone());
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    }
    for (let i = 0; i <= 20; i++) bulbs.push(onShell((i / 20) * Math.PI, 0));
    const bulbI = new THREE.InstancedMesh(bulbGeo, stageBulbs, bulbs.length);
    const bm = new THREE.Matrix4();
    bulbs.forEach((p, i) => { bulbI.setMatrixAt(i, bm.makeTranslation(p.x, p.y, p.z)); if (i % 7 === 0) glowPoints.push(new THREE.Vector3(STAGE.x + p.x, p.y, STAGE.z + p.z)); });
    g.add(bulbI);
    // a warm wash of light on the boards after dark
    const wash = new THREE.Mesh(new THREE.CircleGeometry(STAGE.r - 0.4, 40), lampPool); wash.rotation.x = -Math.PI / 2; wash.position.y = STAGE.h + 0.04; g.add(wash);
    // two speaker boxes at the front edge
    for (const sz of [-1, 1]) {
      const spk = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.8), toon('#2b2f3a')), 1.04);
      spk.position.set(2.6, STAGE.h + 0.28, sz * 3.3); spk.rotation.set(0, 0, 0.35);
      const cone = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), toon('#4a5060')); cone.rotation.y = Math.PI / 2; cone.position.set(0.31, 0, 0); spk.add(cone);
    }
    // stepping stones from the lawn to the stage
    const stepM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 0.4, 0.4), color: '#e6e0d6' });
    for (let k = 0; k < 4; k++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.08, 7), stepM);
      st.position.set(STAGE.r + 0.9 + k * 1.3, 0.04, (k % 2 ? 0.35 : -0.35)); st.rotation.y = k; st.receiveShadow = true; g.add(st);
    }
    // instruments: keyboard and mic always stand there; guitar, bass and sax wait on stands
    for (const b of BAND) {
      if (b.id === 'drum') continue;
      let m: THREE.Object3D | null = null;
      if (b.id === 'keys') { m = keyboardModel(); m.position.set(b.x + 1.25, STAGE.h, b.z); m.rotation.y = Math.PI / 2; } // its keys (local -z) turned to face the player, who stands at -x facing the audience; far enough that the chick's front doesn't sink into it
      else if (b.id === 'mic') { m = micStandModel(); m.position.set(b.x + 0.65, STAGE.h, b.z); m.rotation.y = -Math.PI / 2; }
      else { m = onStand(heldModel(b.id)!); m.position.set(b.x + 0.2, STAGE.h, b.z + (b.z < 0 ? -0.9 : 0.9)); m.rotation.y = Math.PI / 2; standProps.set(b.id, m); markDynamic(m); }
      g.add(m);
      // the instrument (on its stand) is solid; whoever plays it is put at its spot directly
      solid(STAGE.x + m.position.x, STAGE.z + m.position.z, b.id === 'keys' ? 0.45 : 0.25);
    }
    for (const sz of [-1, 1]) solid(STAGE.x + 2.6, STAGE.z + sz * 3.3, 0.45); // the speakers
    g.position.set(STAGE.x, 0, STAGE.z);
    scene.add(g);
    // the band shell is solid all round its curve (a straight wall left gaps at the sides and
    // behind it to walk through): a chain of short walls along the arc, from one end to the other
    { const N = 10, at = (t: number) => ({ x: STAGE.x - 2.9 - 0.5 * shellR * Math.cos(t), z: STAGE.z + shellR * Math.sin(t) });
      for (let k = 0; k < N; k++) { const p = at(-Math.PI / 2 + (k / N) * Math.PI), q = at(-Math.PI / 2 + ((k + 1) / N) * Math.PI); colliders.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.35 }); } }
    const { kit, crash } = drumKitModel(); cymbal = crash; markDynamic(crash);
    const ds = SPOT_BY_ID.drum;
    // the drummer's spot is the throne: the kit stands in front of it, scaled to the chicks
    kit.scale.setScalar(DRUM_SCALE); kit.rotation.y = ds.ry;
    kit.position.set(ds.x - Math.sin(ds.ry) * DRUM_SEAT.z * DRUM_SCALE, STAGE.h, ds.z - Math.cos(ds.ry) * DRUM_SEAT.z * DRUM_SCALE);
    scene.add(kit);
    // the drums in front of the throne: one round of toms and cymbal stands, solid
    { const k = (0.35 - DRUM_SEAT.z) * DRUM_SCALE; solid(ds.x + Math.sin(ds.ry) * k, ds.z + Math.cos(ds.ry) * k, 0.8); }
    placeSign(scene, '爵士小舞台', STAGE.x + 6.8, STAGE.z + 5.8, 2.6);
  }

  // food street (east): drink shop, waffle stand, café tables
  {
    const shop = kiosk('啾啾茶飲', '珍奶・冰沙・小雞限定', '#ff9bb8', bobaCup());
    shop.position.set(DRINK_SHOP.x, 0, DRINK_SHOP.z); shop.rotation.y = -Math.PI / 2; scene.add(shop);
    solidLocal(shop, 1.9, 1.7, 0.35); // its chalkboard out front
    // on the counter: every drink on the menu, ready to go, a sealing machine, and jars of
    // tapioca pearls and fruit on the back shelf
    SHOPS.drink.items.forEach((id, k) => { shop.add(placeOn(buildItem(id), -0.4 + k * 0.32, 1.21, 0.95, 1.25)); }); // straws clear of the awning
    {
      const sealer = new THREE.Group(); sealer.position.set(-1.15, 1.21, 0.55); shop.add(sealer);
      sealer.add(outline(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4).translate(0, 0.25, 0), toon('#e8ecf2')), 1.05));
      sealer.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.3).translate(0, 0.52, 0.04), toon('#ff9bb8')));
      sealer.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12).translate(0, 0.08, 0.22), toon('#4a4f58')));
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.3), new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 1, 0.2), color: '#8a5f3c' }));
      shelf.position.set(0, 1.55, -0.05); shop.add(shelf);
      const jarGlass = new THREE.MeshBasicMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.35, depthWrite: false });
      ([['#3b2a20', 0.6], ['#ffb347', 0.5], ['#ff6b81', 0.45], ['#3b2a20', 0.7], ['#9be07a', 0.45]] as const).forEach(([c, fill], k) => {
        const x = -1.0 + k * 0.5;
        const inside = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3 * fill, 12).translate(x, 1.58 + 0.15 * fill, -0.05), toon(c)); shop.add(inside);
        shop.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 12).translate(x, 1.74, -0.05), jarGlass));
        shop.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12).translate(x, 1.92, -0.05), toon('#c08d58')));
      });
    }
    wall(DRINK_SHOP.x, DRINK_SHOP.z, -Math.PI / 2, 1.5, 0.85, 0.25);
    const stand = kiosk('啾啾鬆餅', '鬆餅・布丁・玉米杯', '#f2a541', waffle());
    stand.position.set(WAFFLE_STAND.x, 0, WAFFLE_STAND.z); stand.rotation.y = -Math.PI / 2; scene.add(stand);
    solidLocal(stand, 1.9, 1.7, 0.35);
    // on the counter: the menu's waffles and cakes on plates, a waffle iron and a jar of syrup
    SHOPS.waffle.items.forEach((id, k) => {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.03, 18), toon('#ffffff')); plate.position.set(-0.25 + k * 0.42, 1.23, 0.95); stand.add(plate);
      stand.add(placeOn(buildItem(id), -0.25 + k * 0.42, 1.245, 0.95, 1.5));
    });
    {
      const iron = new THREE.Group(); iron.position.set(-1.1, 1.21, 0.55); stand.add(iron);
      iron.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.12, 20).translate(0, 0.06, 0), toon('#4a4f58')), 1.05));
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 20), toon('#5a6068')); lid.position.set(0, 0.2, -0.18); lid.rotation.x = -0.9; iron.add(lid);
      iron.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.35).translate(0, 0.08, 0.4), toon('#3b2a20')));
      stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12).translate(1.2, 1.32, 0.6), toon('#b5652b')));
      stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12).translate(1.2, 1.45, 0.6), toon('#ffffff')));
    }
    wall(WAFFLE_STAND.x, WAFFLE_STAND.z, -Math.PI / 2, 1.5, 0.85, 0.25);
    const tableTop = toon('#fffaf0'), umb = toon('#ff9bb8', { side: THREE.DoubleSide }), umb2 = toon('#ffd447', { side: THREE.DoubleSide });
    void tableTop;
    const woodTop = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 0.6, 0.6) }), ironM = toon('#4a3a3a'), white = toon('#ffffff', { side: THREE.DoubleSide });
    CAFE_TABLES.forEach((t, i) => {
      const tg = new THREE.Group();
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.07, 28), woodTop), 1.04).position.y = 0.76;
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 8), ironM)).position.y = 0.37;
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.04, 16), ironM)).position.y = 0.02;
      // the parasol: eight alternating panels, a scalloped valance and a little finial
      const col = i % 2 ? umb2 : umb;
      for (let k = 0; k < 8; k++) tg.add(new THREE.Mesh(softCone(1.15, 0.45, 2, 1, true, (k / 8) * Math.PI * 2, Math.PI / 4).translate(0, 2.3, 0), k % 2 ? white : col));
      for (let k = 0; k < 16; k++) {
        const a = ((k + 0.5) / 16) * Math.PI * 2, sc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10, Math.PI, Math.PI), k % 2 ? white : col);
        sc.position.set(Math.sin(a) * 1.13, 2.08, Math.cos(a) * 1.13); sc.rotation.y = a; tg.add(sc);
      }
      tg.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8).translate(0, 2.56, 0), toon('#e2b23c')));
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 6), ironM)).position.y = 1.52;
      // a little vase of flowers on the table
      tg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 10).translate(0.18, 0.87, 0.1), toon('#bfe3ff')));
      for (const [dx, dz, c] of [[0.16, 0.08, '#ff8fb1'], [0.21, 0.12, '#ffd447'], [0.18, 0.05, '#ffffff']] as const) tg.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6).translate(dx, 1.0, dz), toon(c)));
      tg.position.set(t.x, 0, t.z); scene.add(tg);
    });
    placeSign(scene, '美食街', 18.5, -4.5, 2.2);
  }

  // stools for every "sit" spot (beach loungers are built below)
  const stumpTop = toon('#e8c48f'), stumpBark = toon('#8a5a3b'), gardenChair = toon('#ffffff');
  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // park benches along the paths: wooden slats on curly iron legs
  {
    const slat = toon('#c08d58'), iron = toon('#3a3f4a');
    for (const b of BENCHES) {
      const g = new THREE.Group(); g.position.set(b.x, 0, b.z); g.rotation.y = b.ry; scene.add(g);
      for (let k = 0; k < 3; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.16), slat), 1.04).position.set(0, 0.46, -0.2 + k * 0.19);
      for (let k = 0; k < 2; k++) { const back = add(g, new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.06), slat), 1.04); back.position.set(0, 0.72 + k * 0.22, -0.36); back.rotation.x = -0.15; }
      for (const s of [-1, 1]) {
        add(g, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.5), iron)).position.set(s * 0.82, 0.23, -0.05);
        add(g, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.6, 0.07), iron)).position.set(s * 0.82, 0.75, -0.36);
        const arm = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 12, Math.PI), iron)); arm.rotation.y = Math.PI / 2; arm.position.set(s * 0.82, 0.55, 0.12);
      }
      wall(b.x, b.z, b.ry, 0.9, 0.28, -0.1); // a bench you walk round, not through (you sit on it with the button)
    }
  }
  // (only where nothing else is built to sit on: the conference chairs, library chairs and beanbags,
  // the breakfast shop's stools, the cinema's beanbags and the throne are made where they stand)
  for (const s of SPOTS.filter((sp) => sp.kind === 'sit' && !sp.id.startsWith('beach') && !sp.id.startsWith('bench'))) {
    solid(s.x, s.z, 0.3);
    if (!/^(meet|m\ds|cafe)/.test(s.id)) continue;
    const theme = /^m(\d)s\d$/.exec(s.id)?.[1];
    if (theme === '2' || theme === '0' || s.id.startsWith('meet')) {
      // forest and nest: a tree stump with rings on top
      add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.42, 14), [stumpBark, stumpTop, stumpBark]), 1.06).position.set(s.x, 0.21, s.z);
    } else if (theme === '3') {
      // garden: a little white chair with a back, facing the table
      const g = new THREE.Group(); g.position.set(s.x, 0, s.z); g.rotation.y = s.ry; scene.add(g);
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16), gardenChair), 1.06).position.y = 0.42;
      add(g, new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.06), gardenChair), 1.06).position.set(0, 0.72, -0.32);
      for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), INK)).position.set(lx, 0.21, lz);
    } else {
      const st = stoolModel(theme === '1' ? '#7ec8ff' : s.id.startsWith('meet') ? '#c08d58' : '#ffb3c7'); st.position.set(s.x, 0, s.z); st.rotation.y = s.ry; scene.add(st);
    }
  }

  // vending machines: a lit front of drinks and snacks, a coin slot and a pick-up flap
  {
    const vendCache: THREE.Object3D[] = [];
    VENDING.forEach((v, i) => {
      const g = new THREE.Group(); g.position.set(v.x, 0, v.z); g.rotation.y = v.ry; scene.add(g);
      // three looks (red, blue, green), each built once and copied: the copies share its shapes and paint
      g.add((vendCache[i % 3] ??= vendingModel(['#e8473f', '#3b5bb5', '#3fae5a'][i % 3], i % 3)).clone());
      glowPoints.push(new THREE.Vector3(v.x + Math.sin(v.ry) * 0.5, 1.5, v.z + Math.cos(v.ry) * 0.5));
    });
  }

  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // meeting spots, each with a table and its own whiteboard, dressed for where they are
  const whiteboards: Record<string, THREE.Mesh> = {};
  // every meeting seat (mushroom stools, garden chairs…) is solid to walk into; you sit by pressing
  for (const sp of SPOTS) if (/^m\d+s\d+$/.test(sp.id)) solid(sp.x, sp.z, 0.25);
  for (const m of MEETINGS) {
    const g = new THREE.Group();
    const solidLater: [number, number, number][] = []; // solid things placed in the room's own frame
    const tableTop = m.theme === 'forest' ? toon('#c08d58') : m.theme === 'garden' ? toon('#ffffff') : m.theme === 'beach' ? toon('#fff4d6') : toon('#fff4d6');
    if (m.theme === 'nest') {
      // a packed-earth floor inside a curb of stone blocks
      const dirt = new THREE.Mesh(new THREE.CircleGeometry(4.0, 48), new THREE.MeshLambertMaterial({ map: groundTex2('ground-path', 2.6, 2.6), color: '#e6c9a0' }));
      dirt.rotation.x = -Math.PI / 2; dirt.position.y = 0.012; dirt.receiveShadow = true; g.add(dirt);
      const curbM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 1, 0.5), color: '#d9d4cc' });
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * Math.PI * 2, blk = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.26, 0.42), curbM);
        blk.position.set(Math.sin(a) * 4.2, 0.13, Math.cos(a) * 4.2); blk.rotation.y = a; blk.castShadow = true; blk.receiveShadow = true; g.add(blk);
      }
    } else if (m.theme === 'beach') {
      // a wooden deck and a big striped parasol
      for (let k = -4; k <= 4; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 9), toon(k % 2 ? '#d9b07a' : '#e2bb86'))).position.set(k * 0.95, 0.04, 0);
      const pole = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), INK)); pole.position.y = 1.7;
      const shade = add(g, new THREE.Mesh(softCone(2.6, 0.8, 16, 1, true), toon('#ff8a80', { side: THREE.DoubleSide })), 1.02);
      shade.position.y = 3.5;
      for (let k = 0; k < 8; k += 2) { const st = new THREE.Mesh(softCone(2.62, 0.81, 16, 1, true, (k / 8) * Math.PI * 2, Math.PI / 4), toon('#ffffff', { side: THREE.DoubleSide })); st.position.y = 3.5; g.add(st); }
      // rope posts round the deck, a lifebuoy on one, a surfboard leaning on another
      const postW = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 0.3, 1), color: '#c99a6b' }), rope = toon('#d9c08a');
      const posts: THREE.Vector3[] = [];
      for (let k = 0; k < 6; k++) { const a = Math.PI * 0.2 + (k / 5) * Math.PI * 1.1, p = new THREE.Vector3(Math.sin(a) * 4.6, 0, Math.cos(a) * 4.6); posts.push(p); add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 10), postW), 1.08).position.set(p.x, 0.5, p.z); }
      for (let k = 0; k < posts.length - 1; k++) {
        const a = posts[k], b = posts[k + 1], pts = [0, 0.25, 0.5, 0.75, 1].map((u) => new THREE.Vector3(a.x + (b.x - a.x) * u, 0.85 - Math.sin(Math.PI * u) * 0.18, a.z + (b.z - a.z) * u));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.03, 5), rope));
      }
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 20), toon('#ff5a4f')); buoy.position.set(posts[2].x, 0.62, posts[2].z + 0.14); g.add(outline(buoy, 1.08));
      for (let k = 0; k < 4; k++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.095, 6, 8, 0.5), toon('#ffffff')); band.position.copy(buoy.position); band.rotation.z = k * Math.PI / 2; band.translateX(0.28); g.add(band); }
      const board = add(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.6, 6, 12), toon('#7ec8ff')), 1.05); board.scale.z = 0.25; board.position.set(posts[4].x + 0.3, 1.0, posts[4].z); board.rotation.z = 0.25;
    } else if (m.theme === 'forest') {
      // mossy clearing ringed with mushrooms and ferns
      {
        const bark = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 0.5, 2), color: '#8a5f3c' });
        const log = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.6, 14), bark), 1.04); log.rotation.z = Math.PI / 2; log.rotation.y = 0.5; log.position.set(3.2, 0.3, 2.4);
        // the sawn ends: growth rings and a crack, a hair proud of the log's own end (not in its plane)
        const ringsTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#e8c48f'; x.fillRect(0, 0, 64, 64); for (let r = 4; r < 30; r += 3.5) { x.strokeStyle = r % 7 < 3.5 ? 'rgba(150,100,60,0.45)' : 'rgba(170,120,70,0.3)'; x.lineWidth = 1.2; x.beginPath(); x.ellipse(32 + Math.sin(r) * 0.8, 32, r, r * 0.95, 0, 0, Math.PI * 2); x.stroke(); } x.strokeStyle = 'rgba(110,70,40,0.6)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(32, 32); x.lineTo(50, 14); x.stroke(); x.strokeStyle = '#8a5f3c'; x.lineWidth = 4; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
        for (const sx of [-1, 1]) { const end = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), toon('#ffffff', { map: ringsTex })); end.position.set(3.2 + Math.cos(0.5) * 1.312 * sx, 0.3, 2.4 - Math.sin(0.5) * 1.312 * sx); end.rotation.y = 0.5 + (sx > 0 ? Math.PI / 2 : -Math.PI / 2); g.add(end); }
        const moss = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 0.5, 0.5), color: '#9fbf86' });
        for (const [rx, rz, rs] of [[-3.6, 2.2, 0.45], [-3.1, 2.9, 0.3], [3.8, -1.2, 0.4]] as const) { const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), moss); rk.scale.y = 0.65; rk.position.set(rx, rs * 0.35, rz); rk.castShadow = true; g.add(outline(rk, 1.04)); }
        const post = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), bark), 1.08); post.position.set(-3.4, 1.2, -1.6); post.rotation.z = 0.06;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), toon('#4a3a3a')); arm.position.set(-3.2, 2.35, -1.6); g.add(arm);
        const lan = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), lampGlass), 1.1); lan.position.set(-3.0, 2.1, -1.6);
      }
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + 0.2, r = 4.2 + (k % 3) * 0.3;
        if (Math.abs(Math.sin(a - Math.PI)) < 0.35 && Math.cos(a - Math.PI) > 0) continue; // keep the board side clear
        const cap = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(k % 2 ? '#ff5a4f' : '#f2a541')), 1.06);
        cap.position.set(Math.sin(a) * r, 0.32, Math.cos(a) * r); solidLater.push([Math.sin(a) * r, Math.cos(a) * r, 0.3]);
        const stem = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.32, 8), toon('#fff4e6'))); stem.position.set(Math.sin(a) * r, 0.16, Math.cos(a) * r);
        for (let d = 0; d < 3; d++) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), toon('#ffffff')); dot.position.set(Math.sin(a) * r + (d - 1) * 0.1, 0.5, Math.cos(a) * r + 0.12); g.add(dot); }
      }
    } else {
      // garden: a flower arch behind the seats and a ring of flower pots
      const white = toon('#fbf7f0'), leaf = toon('#5fae55'), leaf2 = toon('#78c46a');
      for (const zz of [3.45, 3.85]) {
        const arch = add(g, new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.06, 6, 32, Math.PI), white), 1.08); arch.position.set(0, 0.4, zz);
        for (const sx of [-2, 2]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), white), 1.08).position.set(sx, 0.2, zz);
      }
      for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI, rung = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.44), white); rung.position.set(Math.cos(a) * 2.0, 0.4 + Math.sin(a) * 2.0, 3.65); g.add(rung); }
      // climbing roses: clumps of leaves with blooms, thicker at the foot of the arch
      let seed = 3; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 46; k++) {
        const a = rr() * Math.PI, rad = 2.0 + (rr() - 0.5) * 0.3, y = 0.4 + Math.sin(a) * rad, x = Math.cos(a) * rad;
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.13 + rr() * 0.08, 8, 6), k % 3 ? leaf : leaf2); l.position.set(x, y, 3.65 + (rr() - 0.5) * 0.5); l.scale.y = 0.7; g.add(l);
        if (k % 2 === 0) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(['#ff7aa8', '#ffb3c7', '#ffffff', '#ff5a7a'][k % 4])); b.position.set(x + 0.05, y + 0.05, 3.65 + (rr() - 0.5) * 0.55); g.add(b); }
      }
      // a lace tablecloth draped over the round table
      const cloth = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.5, 0.3, 32, 1, true), toon('#fffaf0', { side: THREE.DoubleSide })); cloth.position.set(0, 0.68, 0); g.add(cloth);
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, sc = new THREE.Mesh(new THREE.CircleGeometry(0.1, 8, Math.PI, Math.PI), toon('#fffaf0', { side: THREE.DoubleSide })); sc.position.set(Math.sin(a) * 1.5, 0.53, Math.cos(a) * 1.5); sc.rotation.y = a; g.add(sc); }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.5;
        if (Math.cos(a) < -0.6) continue;
        const pot = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.42, 14), new THREE.MeshLambertMaterial({ map: groundTex2('tex-brick', 1, 0.3), color: '#e8b89a' })), 1.06); pot.position.set(Math.sin(a) * 4.3, 0.21, Math.cos(a) * 4.3); solidLater.push([Math.sin(a) * 4.3, Math.cos(a) * 4.3, 0.3]);
        const lv = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), toon('#5fae55')), 1.04); lv.scale.y = 0.6; lv.position.set(Math.sin(a) * 4.3, 0.5, Math.cos(a) * 4.3);
        const bloom = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), toon(['#ff8fb1', '#ffd447', '#c9a7ff'][k % 3])), 1.05); bloom.position.set(Math.sin(a) * 4.3, 0.6, Math.cos(a) * 4.3);
      }
    }
    // the table
    if (m.theme === 'forest') {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.8, 24), [toon('#8a5a3b'), toon('#e8c48f'), toon('#8a5a3b')]), 1.03).position.y = 0.4;
    } else if (m.theme === 'nest') {
      const stoneTop = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 0.6, 0.6), color: '#ebe7e0' });
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.2, 0.18, 32), stoneTop); top.position.y = 0.78; top.castShadow = true; g.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 0.72, 16), stoneTop); leg.position.y = 0.36; g.add(leg);
    } else {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.12, 32), tableTop), 1.03).position.y = 0.78;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 0.75, 12), m.theme === 'garden' ? INK : woodM)).position.y = 0.37;
    }
    // the whiteboard on its stand, facing the table
    const board = add(g, new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 0.08), toon('#ffffff')), 1.02);
    board.position.set(0, 2.0, -3.4);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 0.16), m.theme === 'garden' ? toon('#ffffff') : woodM)).position.set(0, 1.0, -3.36);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), INK)).position.set(s * 1.4, 0.5, -3.4);
    if (m.theme === 'nest') {
      // a sturdy wooden frame round the board, with brass pins at the corners
      for (const sx of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.16), woodM), 1.04).position.set(sx * 1.72, 1.6, -3.42);
      add(g, new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.16), woodM), 1.04).position.set(0, 3.02, -3.42);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const pin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon('#e2b23c')); pin.position.set(sx * 1.5, 2.0 + sy * 0.85, -3.35); g.add(pin); }
    }
    whiteboards[m.id] = board;
    g.position.set(m.x, 0, m.z);
    g.rotation.y = faceOrigin(m.x, m.z) + Math.PI;
    for (const [lx, lz, r] of solidLater) solidLocal(g, lx, lz, r);
    scene.add(g);
    // solid props (in the room's own coordinates)
    g.updateMatrixWorld(true);
    const props: [number, number, number][] = m.theme === 'forest' ? [[3.2, 2.4, 0.5], [2.2, 3.0, 0.45], [4.2, 1.8, 0.45], [-3.6, 2.2, 0.45], [-3.1, 2.9, 0.3], [3.8, -1.2, 0.4], [-3.4, -1.6, 0.2]]
      : m.theme === 'beach' ? Array.from({ length: 6 }, (_, k) => { const a = Math.PI * 0.2 + (k / 5) * Math.PI * 1.1; return [Math.sin(a) * 4.6, Math.cos(a) * 4.6, 0.2] as [number, number, number]; })
      : m.theme === 'garden' ? [[-2, 3.65, 0.2], [2, 3.65, 0.2]] : [];
    for (const [lx, lz, pr] of props) { const w = g.localToWorld(new THREE.Vector3(lx, 0, lz)); solid(w.x, w.z, pr); }
    wall(m.x, m.z, g.rotation.y, 1.6, 0.2, -3.4);
    const side = new THREE.Vector3(3.8, 0, 3.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), m.id === 'm0' ? 0 : g.rotation.y);
    placeSign(scene, m.name, m.x + side.x, m.z + side.z, 2.6);
  }
  const whiteboard = whiteboards.m0;
  whiteboards.conf = conf.screen;

  // nap garden
  const nestBase = toon('#a8784a'), pillowM = toon('#ffffff');
  const nestTwig = ['#a8784a', '#8a5f3c', '#c08d58', '#7a5232'].map((c) => toon(c));
  for (const n of NESTS) {
    const g = new THREE.Group();
    // woven from twigs: several thin tilted rings in different browns, and a soft blanket inside
    for (let k = 0; k < 9; k++) {
      const tw = new THREE.Mesh(new THREE.TorusGeometry(0.85 + (k % 3) * 0.06, 0.07 + (k % 2) * 0.03, 6, 40), nestTwig[k % nestTwig.length]);
      tw.rotation.set(Math.PI / 2 + Math.sin(k * 1.7) * 0.18, Math.cos(k * 2.3) * 0.18, k);
      tw.position.y = 0.12 + (k % 5) * 0.08; g.add(tw);
    }
    const blanket = new THREE.Mesh(new THREE.SphereGeometry(0.78, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(['#ffd6e4', '#d6ecff', '#fff3c8', '#e6dcff'][NESTS.indexOf(n) % 4]));
    blanket.scale.y = 0.3; blanket.position.y = 0.32; blanket.rotation.x = Math.PI; g.add(blanket);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.8, 0.15, 32), nestBase)).position.y = 0.08;
    const pil = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10), pillowM), 1.06);
    pil.scale.set(1.3, 0.5, 0.8); pil.position.set(0, 0.55, -0.75);
    g.position.set(n.x, 0, n.z); g.rotation.y = faceOrigin(n.x, n.z);
    scene.add(g);
  }
  {
    const moon = add(scene, new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff1b8 })));
    moon.position.set(-21, 4.2, 19);
    glowPoints.push(new THREE.Vector3(-21, 4.2, 19));
    add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), postM)).position.set(-21, 1.8, 19);
    solid(-21, 19, 0.25);
    placeSign(scene, '午睡草地', -15.5, 13.5, 2.2);
  }

  // spa
  {
    for (const c of CUSHIONS) {
      // a quilted futon pointing in toward the middle of the spa, a rolled towel at its head
      const ry = Math.atan2(-c.x, -c.z), f = futonModel('#ffc2d1', '#ffe0e8'); f.position.set(c.x + Math.sin(ry) * 0.85, 0, c.z + Math.cos(ry) * 0.85); f.rotation.y = ry + Math.PI; scene.add(f); // the towel under your head as you lie facing the spot's way
    }
    // a curved bamboo screen behind the mats
    {
      const bamboo = [toon('#b9c46a'), toon('#a7b85a'), toon('#c9d27c')];
      for (let k = 0; k < 28; k++) {
        const a = Math.PI * 0.08 + (k / 27) * Math.PI * 0.7, x = 22 + Math.sin(a) * 6.3, z = 20.5 + Math.cos(a) * 6.3, h = 1.8 + (k % 3) * 0.12;
        const stalk = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, h, 8), bamboo[k % 3]), 1.08); stalk.position.set(x, h / 2, z);
        if (k % 2 === 0) solid(x, z, 0.2); // a screen you can't walk through
        for (const y of [0.5, 1.1]) { const node = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 4, 10), bamboo[1]); node.rotation.x = Math.PI / 2; node.position.set(x, y + (k % 2) * 0.1, z); scene.add(node); }
      }
      // candle jars that glow after dark, and two potted palms
      for (const [x, z] of [[19.2, 24.5], [25.2, 17.2], [18.2, 18.8], [26.6, 23.4]]) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12), spaCandle); jar.position.set(x, 0.11, z); scene.add(jar);
        glowPoints.push(new THREE.Vector3(x, 0.25, z));
      }
    }
    for (let i = 0; i < 3; i++) {
      const tw = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 16), toon(i % 2 ? '#ffffff' : '#bfe3ff')), 1.06);
      tw.rotation.z = Math.PI / 2; tw.position.set(25.5, 0.22 + i * 0.4, 21.5 - i * 0.1);
    }
    solid(25.5, 21.4, 0.45);
    placeSign(scene, '小雞 SPA', 16.5, 15.5, 2.2);
  }

  await pause(); // (a breath between parts, so the page stays alive while the island is built)
  // beach loungers + umbrellas
  {
    const lounge = toon('#ffffff'), stripe = toon('#7ec8ff');
    const umbM = [toon('#ff8a80', { side: THREE.DoubleSide }), toon('#7ec8ff', { side: THREE.DoubleSide })];
    void lounge; void stripe; void umbM;
    const frameM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-wood', 0.5, 1), color: '#e8c9a0' });
    const padM = [toon('#5b8def'), toon('#7ec8ff'), toon('#ff8fb1'), toon('#5bd18b')];
    const white = toon('#ffffff', { side: THREE.DoubleSide });
    const parasol = ['#e8473f', '#5b8def', '#ffb347', '#5bd18b'].map((c) => toon(c, { side: THREE.DoubleSide }));
    LOUNGERS.forEach((l, i) => {
      const g = new THREE.Group();
      // a wooden sun lounger with a soft cushion and a raised back
      add(g, new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 2.0), frameM), 1.04).position.set(0, 0.36, -0.2);
      for (const [lx, lz] of [[-0.38, 0.7], [0.38, 0.7], [-0.38, -0.95], [0.38, -0.95]]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.07), frameM)).position.set(lx, 0.18, lz);
      const pad = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 1.3), padM[i % 4]), 1.04); pad.position.set(0, 0.45, 0.15);
      const back = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.85), padM[i % 4]), 1.04); back.position.set(0, 0.72, -0.85); back.rotation.x = -0.75;
      const towel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.5), toon('#ffffff')); towel.position.set(0, 0.51, 0.45); g.add(towel);
      // a striped beach parasol, tilted a little, with a scalloped edge and a round top
      const um = new THREE.Group(); um.position.set(1.3, 0, -0.6); um.rotation.z = 0.08; g.add(um);
      add(um, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.7, 6), toon('#f3efe6'))).position.y = 1.35;
      for (let k = 0; k < 8; k++) um.add(new THREE.Mesh(softCone(1.45, 0.5, 2, 1, true, (k / 8) * Math.PI * 2, Math.PI / 4).translate(0, 2.75, 0), k % 2 ? white : parasol[i % 4]));
      for (let k = 0; k < 16; k++) {
        const a = ((k + 0.5) / 16) * Math.PI * 2, sc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10, Math.PI, Math.PI), k % 2 ? white : parasol[i % 4]);
        sc.position.set(Math.sin(a) * 1.43, 2.5, Math.cos(a) * 1.43); sc.rotation.y = a; um.add(sc);
      }
      g.position.set(l.x, 0, l.z); g.rotation.y = Math.atan2(l.x, l.z);
      scene.add(g);
      // the lounger runs along local z, from the backrest to the foot
      const ry = g.rotation.y;
      wall(l.x, l.z, ry + Math.PI / 2, 1.1, 0.55, 0);
      solid(l.x + Math.cos(ry) * 1.3 - Math.sin(ry) * 0.6, l.z - Math.sin(ry) * 1.3 - Math.cos(ry) * 0.6, 0.15);
    });
    // a red telephone box at the top of the beach (it glows after dark)
    {
      const pb = new THREE.Group(), red = toon('#c8302c');
      const at = { x: 30, z: 80 };
      add(pb, new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.3, 1.0), red), 1.03).position.y = 1.15;
      const cap = add(pb, new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.04, 24, 1, false, 0, Math.PI), red), 1.03);
      cap.rotation.z = Math.PI / 2; cap.position.y = 2.3; cap.scale.set(0.3, 1, 1);
      for (let sd = 0; sd < 4; sd++) {
        const side = new THREE.Group(); side.rotation.y = (sd * Math.PI) / 2; pb.add(side);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.4), phoneGlass); glass.position.set(0, 1.25, 0.505); side.add(glass);
        for (let k = 1; k < 3; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.02), red); bar.position.set(0, 0.55 + k * 0.47, 0.515); side.add(bar); }
        const mid = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.4, 0.02), red); mid.position.set(0, 1.25, 0.515); side.add(mid);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.14), new THREE.MeshBasicMaterial({ color: '#fff6df' })); sign.position.set(0, 2.08, 0.505); side.add(sign);
      }
      pb.position.set(at.x, 0, at.z); pb.rotation.y = Math.atan2(at.x, at.z) + Math.PI;
      scene.add(pb); solid(at.x, at.z, 0.75);
      glowPoints.push(new THREE.Vector3(at.x, 1.4, at.z));
    }
    const shells = [toon('#ffd1dc'), toon('#ffffff')];
    for (let i = 0; i < 14; i++) {
      const a = 0.15 + rnd() * 0.9, r = ISLAND_RADIUS - 5 + rnd() * 3.5;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), shells[i % 2]);
      shell.scale.y = 0.5; shell.position.set(Math.sin(a) * r, 0.05, Math.cos(a) * r); scene.add(shell);
    }
    placeSign(scene, '貝殼海灘', 30, 81, 2.2);
    // flat stepping stones down the last stretch of path, across the track and onto the sand,
    // with a few mossy rocks beside them
    {
      const ax = 27.5, az = 60, bx = 36.5, bz = 92;
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      const stoneM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 0.35, 0.35), color: '#dcd8d0' });
      const geo = new THREE.CylinderGeometry(0.5, 0.55, 0.08, 7);
      const n = Math.floor(len / 1.15), inst = new THREE.InstancedMesh(geo, stoneM, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      let k = 0;
      for (let d = 0.6; d < len && k < n; d += 1.15) {
        const side = (k % 2 ? 1 : -1) * 0.35, x = ax + ux * d - uz * side, z = az + uz * d + ux * side;
        if (Math.abs(Math.hypot(x, z) - TRAM.r) < 0.9) continue; // leave the rails clear
        const sc = 0.8 + rnd() * 0.45;
        inst.setMatrixAt(k++, m.compose(new THREE.Vector3(x, 0.04, z), q.setFromAxisAngle(up, rnd() * 3), new THREE.Vector3(sc, 1, sc * 0.8)));
      }
      inst.count = k; inst.receiveShadow = true; scene.add(inst);
      const rockM = new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 0.6, 0.6), color: '#b8b4ac' });
      for (const [d, side, r] of [[6, 2.2, 0.5], [9, -2.1, 0.4], [13, 2.4, 0.35], [22, -2.3, 0.55], [25, 2.2, 0.4]] as const) {
        const x = ax + ux * d - uz * side, z = az + uz * d + ux * side;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockM); rock.scale.y = 0.7; rock.position.set(x, r * 0.4, z); rock.rotation.set(rnd(), rnd() * 3, 0);
        rock.castShadow = true; scene.add(outline(rock, 1.04)); solid(x, z, r * 0.9);
      }
    }
    placeSign(scene, '沙灘排球', 3.6, VOLLEY.z - VOLLEY.w - 5.5, 2.2, Math.PI);
  }

  // ferris wheel (north-east)
  const wheelSpot = SPOT_BY_ID.wheel;
  const rim = new THREE.Group();
  const gondolas: THREE.Group[] = [];
  {
    const g = new THREE.Group();
    const steel = toon('#ffffff'), pink = toon('#ff9bb8');
    const legLen = Math.hypot(3.2, WHEEL.h);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, legLen, 10), steel), 1.08);
      leg.position.set(sx * 1.6, WHEEL.h / 2, sz * 1.0);
      leg.rotation.z = sx * Math.atan2(3.2, WHEEL.h);
    }
    // rungs between each pair of legs, and a stone plinth under them
    for (const sz of [-1, 1]) for (let k = 1; k < 6; k++) {
      const y = (k / 6) * WHEEL.h, half = 3.2 * (1 - y / WHEEL.h) + 0.1;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, half * 2, 6), steel), 1.1).position.set(0, y, sz * 1.0);
      g.children[g.children.length - 1].rotation.z = Math.PI / 2;
    }
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.4, 3.2), new THREE.MeshLambertMaterial({ map: groundTex2('tex-stone', 4, 1.5), color: '#ece6dc' }));
    plinth.position.y = 0.2; plinth.receiveShadow = true; g.add(plinth);
    const hub = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.2, 16), pink), 1.06);
    hub.rotation.x = Math.PI / 2; hub.position.y = WHEEL.h;
    rim.position.y = WHEEL.h;
    for (const z of [-0.5, 0.5]) add(rim, new THREE.Mesh(new THREE.TorusGeometry(WHEEL.r, 0.14, 8, 96), pink), 1.1).position.z = z;
    const bulbM = carouselBulbs;
    // cross-braces between the two rims, a lighter inner ring, and bulbs all round the rim
    const NB = 24;
    for (let k = 0; k < NB; k++) {
      const a = (k / NB) * Math.PI * 2;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), steel); br.rotation.x = Math.PI / 2; br.position.set(Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, 0); rim.add(br);
      const diag = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6), steel);
      diag.position.set(Math.sin(a + 0.06) * (WHEEL.r - 0.4), Math.cos(a + 0.06) * (WHEEL.r - 0.4), 0); diag.rotation.set(Math.PI / 2, 0, -a); diag.rotateX(0.75); rim.add(diag);
    }
    for (const z of [-0.5, 0.5]) add(rim, new THREE.Mesh(new THREE.TorusGeometry(WHEEL.r - 0.8, 0.07, 6, 96), steel), 1.1).position.z = z;
    {
      const n = 64, bi = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), bulbM, n), bm = new THREE.Matrix4();
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        bi.setMatrixAt(k, bm.makeTranslation(Math.sin(a) * (WHEEL.r + 0.2), Math.cos(a) * (WHEEL.r + 0.2), k % 2 ? 0.55 : -0.55));
        bi.setColorAt(k, new THREE.Color(['#ffe9a8', '#ff9ec4', '#a8e4ff', '#c8ffb0'][k % 4]));
      }
      rim.add(bi);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const z of [-0.5, 0.5]) {
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, WHEEL.r, 6), steel);
        sp.position.set((Math.sin(a) * WHEEL.r) / 2, (Math.cos(a) * WHEEL.r) / 2, z); sp.rotation.z = -a; rim.add(sp);
      }
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), bulbM);
      bulb.position.set(Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, 0.75); rim.add(bulb);
    }
    g.add(rim);
    g.position.set(WHEEL.x, 0, WHEEL.z);
    g.rotation.y = wheelSpot.ry;
    solid(WHEEL.x, WHEEL.z, 1.4); // the lowest gondola swings through here
    scene.add(g);
    const cabCols = ['#ff9bb8', '#7ec8ff', '#ffd447', '#a8e48a', '#c9a7ff', '#ff8a80', '#7ec8ff', '#ffd447'];
    const floorM = toon('#fff4d6');
    for (let i = 0; i < 8; i++) {
      const gd = new THREE.Group();
      const body = toon(cabCols[i], { side: THREE.DoubleSide }), trim = toon('#fff6df');
      // a rounded tub below the windows, swelling out from the floor
      const lower = [[0.82, 0.0], [0.95, 0.12], [1.08, 0.4], [1.14, 0.75], [1.14, 0.92]].map(([r, y]) => new THREE.Vector2(r, y));
      add(gd, new THREE.Mesh(new THREE.LatheGeometry(lower, 28), body));
      add(gd, new THREE.Mesh(new THREE.CircleGeometry(0.84, 28).rotateX(-Math.PI / 2).translate(0, 0.02, 0), floorM));
      // a band of windows in white frames
      gd.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.95, 28, 1, true), new THREE.MeshPhongMaterial({ color: '#dff3ff', transparent: true, opacity: 0.28, shininess: 100, side: THREE.DoubleSide, depthWrite: false })), { renderOrder: 1 })).position.y = 1.4;
      for (const y of [0.93, 1.88]) { const r2 = add(gd, new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.05, 6, 32), trim)); r2.rotation.x = Math.PI / 2; r2.position.y = y; }
      for (let k = 0; k < 8; k++) { const a2 = (k / 8) * Math.PI * 2; add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.07), trim)).position.set(Math.sin(a2) * 1.12, 1.4, Math.cos(a2) * 1.12); }
      // a domed roof with an overhanging lip, a vent and a little gold finial
      const roofP = [[1.24, 1.9], [1.22, 1.98], [1.05, 2.12], [0.7, 2.27], [0.3, 2.34], [0.0, 2.36]].map(([r, y]) => new THREE.Vector2(r, y));
      add(gd, new THREE.Mesh(new THREE.LatheGeometry(roofP, 28), body));
      add(gd, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 14), trim)).position.y = 2.38;
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), toon('#e2b23c')); fin.position.y = 2.48; gd.add(fin);
      // the door (on the side facing out from the wheel) with its handle, and the cabin number
      add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.8, 0.02), toon(cabCols[i]))).position.set(0, 0.5, 1.1);
      add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.03), trim)).position.set(0, 0.9, 1.11);
      add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.04), steel)).position.set(0.22, 0.55, 1.13);
      const num = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), trim); num.position.set(0, 0.62, -1.12); num.rotation.y = Math.PI; gd.add(num);
      const numDot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), toon(cabCols[i])); numDot.position.set(0, 0.62, -1.125); numDot.rotation.y = Math.PI; gd.add(numDot);
      // two padded benches facing each other inside
      for (const sx of [-1, 1]) {
        add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 1.2), trim)).position.set(sx * 0.62, 0.45, 0);
        add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 1.2), trim)).position.set(sx * 0.8, 0.68, 0);
        add(gd, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 1.1), toon('#e9dcc4'))).position.set(sx * 0.62, 0.21, 0);
      }
      // the hanger: a yoke from the roof up to the bar that hangs from the wheel
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8), steel);
      bar.rotation.z = Math.PI / 2; bar.position.y = 2.6; gd.add(bar);
      for (const sxx of [-1, 1]) {
        const rodY = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), steel);
        rodY.position.set(sxx * 0.75, 2.4, 0); rodY.rotation.z = sxx * 0.9; gd.add(rodY);
      }
      gd.rotation.y = wheelSpot.ry;
      scene.add(mergeGroup(gd));
      gondolas.push(gd);
    }
    placeSign(scene, '摩天輪', wheelSpot.x + 2.8, wheelSpot.z + 1.8, 2.0);
  }

  // carousel (north-west)
  const turntable = new THREE.Group();
  const roofMats: THREE.Material[] = [];
  const seats: THREE.Group[] = [];
  const poles: THREE.Group[] = [];
  /** the poles reach from the turning floor up to the underside of the canopy */
  const POLE_FOOT = 0.42, POLE_TOP = 5.3; // where the cone roof is, above the horses' ring
  {
    add(scene, new THREE.Mesh(new THREE.CylinderGeometry(CAROUSEL.r + 0.3, CAROUSEL.r + 0.4, 0.3, 48), toon('#fff4d6')), 1.01).position.set(CAROUSEL.x, 0.15, CAROUSEL.z);
    add(turntable, new THREE.Mesh(new THREE.CylinderGeometry(CAROUSEL.r, CAROUSEL.r, 0.12, 48), toon('#ffd1dc'))).position.y = 0.36;
    add(turntable, new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 4.6, 20), toon('#ffd447')), 1.04).position.y = 2.6;
    turntable.position.set(CAROUSEL.x, 0, CAROUSEL.z);
    scene.add(turntable);
    const roof = new THREE.Group();
    const stripes = [toon('#ff8a80', { side: THREE.DoubleSide, transparent: true }), toon('#ffffff', { side: THREE.DoubleSide, transparent: true })];
    roofMats.push(...stripes);
    for (let i = 0; i < 12; i++) {
      add(roof, new THREE.Mesh(softCone(CAROUSEL.r + 0.8, 1.8, 4, 1, true, (i / 12) * Math.PI * 2, (Math.PI * 2) / 12), stripes[i % 2]));
    }
    add(roof, new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), toon('#ffd447')), 1.06).position.y = 1.1;
    roof.position.set(CAROUSEL.x, 5.6, CAROUSEL.z);
    scene.add(roof);
    // the painted frieze round the canopy (pink and gold, with framed mirrors), gold trim and a ring of bulbs
    {
      const R = CAROUSEL.r + 0.82, H = 1.05;
      const fr = groundTex2('tex-frieze', 3, 1); fr.wrapT = THREE.ClampToEdgeWrapping;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 72, 1, true), new THREE.MeshLambertMaterial({ map: fr, side: THREE.DoubleSide }));
      band.position.set(CAROUSEL.x, 5.6 - 0.9 - H / 2 + 0.05, CAROUSEL.z); scene.add(band);
      for (const y of [5.6 - 0.9 + 0.05, 5.6 - 0.9 - H + 0.05]) {
        const trim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.07, 8, 72), toon('#e2b23c'));
        trim.rotation.x = Math.PI / 2; trim.position.set(CAROUSEL.x, y, CAROUSEL.z); scene.add(trim);
      }
      // scalloped valance under the band
      const vy = 5.6 - 0.9 - H + 0.02;
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        const sc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 12, Math.PI, Math.PI), toon(k % 2 ? '#ffd1dc' : '#ffffff', { side: THREE.DoubleSide }));
        sc.position.set(CAROUSEL.x + Math.sin(a) * (R + 0.01), vy, CAROUSEL.z + Math.cos(a) * (R + 0.01)); sc.rotation.y = a; scene.add(sc);
      }
      const n = 48, bulbI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), carouselBulbs, n), bm = new THREE.Matrix4();
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = CAROUSEL.x + Math.sin(a) * (R + 0.08), z = CAROUSEL.z + Math.cos(a) * (R + 0.08);
        bulbI.setMatrixAt(k, bm.makeTranslation(x, vy - 0.42, z));
        bulbI.setColorAt(k, new THREE.Color(['#ffe9a8', '#ff9ec4', '#a8e4ff', '#c8ffb0'][k % 4]));
        if (k % 6 === 0) glowPoints.push(new THREE.Vector3(x, vy - 0.42, z));
      }
      scene.add(bulbI);
    }
    const seatCols = ['#ffe066', '#ffc6d9', '#c4e4ff', '#fff3d6', '#ffe066', '#ffc6d9', '#c4e4ff', '#e2bf98'];
    const poleM = toon('#e2b23c');
    for (let i = 0; i < 8; i++) {
      const sg = new THREE.Group();
      sg.add(mergeGroup(carouselHorse(i)));
      // the brass pole runs from the floor to the canopy and stays put; the horse slides up and down it
      const pole = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, POLE_TOP - POLE_FOOT, 10), poleM); shaft.position.y = (POLE_TOP + POLE_FOOT) / 2; pole.add(shaft);
      for (let k = 0; k < 7; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 6, 12), poleM); ring.rotation.x = Math.PI / 2; ring.position.y = POLE_FOOT + 0.3 + k * ((POLE_TOP - POLE_FOOT - 0.6) / 6); pole.add(ring); }
      for (const y of [POLE_FOOT + 0.05, POLE_TOP - 0.05]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), poleM); cap.position.y = y; pole.add(cap); }
      scene.add(pole); poles.push(pole);
      scene.add(sg);
      seats.push(sg);
    }
    placeSign(scene, '旋轉木馬', SPOT_BY_ID.carousel.x + 3, SPOT_BY_ID.carousel.z + 1, 2.0);
  }

  return {
    whiteboard,
    whiteboards,
    conf,
    colliders,
    glowPoints,
    update(now: number, drumming: boolean, cam: THREE.Vector3, night = 0) {
      cinema(cam, night);
      // see-through roof when the camera is up against the carousel
      const near = Math.hypot(cam.x - CAROUSEL.x, cam.z - CAROUSEL.z) < CAROUSEL.r + 3 && cam.y > 3;
      for (const m of roofMats) m.opacity += ((near ? 0.25 : 1) - m.opacity) * 0.15;
      // each droplet follows a little parabola from the top of the egg into the pool
      const pos = drops.geometry.attributes.position as THREE.BufferAttribute;
      dropSeed.forEach((d, i) => {
        const u = (now * d.sp + d.ph) % 1, tt = u * 1.1;
        const r = 0.06 + tt * 0.8, y = 3.75 + tt * 0.9 - 2.6 * tt * tt;
        pos.setXYZ(i, Math.cos(d.a) * r, Math.max(r < 0.9 ? 2.0 : 0.57, y), Math.sin(d.a) * r);
      });
      pos.needsUpdate = true;
      fountainTime.value = now; fountainNight.value = night;
      // the jets: drops ride the stream's arc, drifting off it more the further they go
      {
        const jp = jetDrops.geometry.attributes.position as THREE.BufferAttribute, sp2 = splash.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
        jetSeed.forEach((d, i) => {
          const c = jetCurves[Math.floor(i / JET_DROPS)], u = 0.35 + ((now * d.sp + d.ph) % 1) * 0.65;
          c.getPoint(Math.min(1, u), v); const off = (u - 0.35) * 0.12;
          jp.setXYZ(i, v.x + Math.sin(d.j + now * 3) * off, Math.max(0.57, v.y + Math.cos(d.j * 2 + now * 4) * off * 0.6), v.z + Math.cos(d.j + now * 2) * off);
        });
        jp.needsUpdate = true;
        splashSeed.forEach((d, i) => {
          const end = jetCurves[Math.floor(i / SPLASH)].getPoint(1), u = (now * 1.7 + d.ph) % 1;
          sp2.setXYZ(i, end.x + Math.cos(d.a) * u * 0.22, 0.57 + Math.max(0, d.v * u * 1.2 - 2.4 * u * u) * 0.5, end.z + Math.sin(d.a) * u * 0.22);
        });
        sp2.needsUpdate = true;
        jetRings.forEach((r, k) => { const u = (now * 0.9 + k * 0.37) % 1; r.scale.setScalar(1 + u * 3.2); (r.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - u); });
      }
      ripples.forEach((rp, i) => {
        const u = (now * 0.5 + i / ripples.length) % 1;
        rp.scale.setScalar(0.35 + u * 1.1);
        (rp.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - u);
      });
      cymbal.rotation.x = drumming ? Math.sin(now * 12) * 0.08 : 0;
      rim.rotation.z = -(now / WHEEL.period) * Math.PI * 2;
      gondolas.forEach((gd, i) => {
        const p = ridePose(`wheel-${i}`, now)!;
        gd.position.set(p.x, p.y, p.z);
      });
      turntable.rotation.y = (now / CAROUSEL.period) * Math.PI * 2;
      seats.forEach((sg, i) => {
        const p = ridePose(`carousel-${i}`, now)!;
        sg.position.set(p.x, p.y, p.z); sg.rotation.y = p.ry;
        // the pole passes through the horse's rump, which is 0.42 behind the saddle
        poles[i].position.set(p.x - Math.sin(p.ry) * 0.42, 0, p.z - Math.cos(p.ry) * 0.42);
      });
    },
  };
}
