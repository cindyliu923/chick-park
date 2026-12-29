import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon } from './chick';
import { FONT } from './fx';
import { mergeGroup } from './bake';
import type { Colliders } from './world';
import { SWIM_RACE, SWIM_CPS, groundHeight, swimAt, swimCheckpoint, swimSlot, SEA_Y } from '../shared/constants';

// 小雞海泳賽 on the shell beach: an inflatable arch at the water's edge (the start, the lap line and
// the finish), held down with sandbags and guyed to stakes, its blower humming at one foot; two big
// orange turn buoys moored out in the deep; small yellow sighting buoys between; a pop-up entry tent
// with a folding table (the sign-up sheet, swim caps, a water jug and cups), a course map on an
// easel beside it, and the lifeguard's rescue board lying on the sand.

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o;
}
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const ORANGE = toon('#ff7a1f'), YELLOW = toon('#ffd23f'), WHITE = toon('#f7f5ef'), ROPE = toon('#d9c9a3'), DARK = toon('#2b2d33');
const ALU = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 70 }), SAND_BAG = toon('#b89a6a'), RED = toon('#e8473f');

// ---------------------------------------------------------------- the AI swimmers
export const SWIM_AI_NAMES = ['企鵝選手', '柴犬選手', '貓咪選手', '熊熊選手'];
/** the rivals' speed in the water, and how they race: the penguin steady and fast all the way, the
 *  shiba off like a shot and fading, the cat slow off the start with a big finish, the bear plodding.
 *  (Holding forward alone, or mashing, swims about 2 m/s; an everyday rhythm about 3.5; a steady
 *  sure one 4.1: you need that to beat the penguin.) */
const SWIM_PACE = [3.75, 3.3, 3.1, 2.7];
const SWIM_STYLE: ((f: number) => number)[] = [() => 1, (f) => 1.18 - f * 0.34, (f) => 0.84 + f * 0.36, () => 1];
/** the line an AI takes: from its place on the start line into the sea, wide round each buoy, up
 *  under the arch, and round again. Each point says whether it's a checkpoint. */
function aiPath(slot: number, who: number) {
  const B = SWIM_RACE.buoys, pts: { x: number; z: number; cp: boolean }[] = [];
  const P = (r: number, l: number, cp = false) => pts.push({ ...swimAt(r, l), cp });
  const s = swimSlot(slot); pts.push({ x: s.x, z: s.z, cp: false });
  for (let lap = 0; lap < SWIM_RACE.laps; lap++) {
    P(104.6, lap ? -2.5 : (-3.75 + slot * 1.5) * 0.6);
    P(B[0].r + 1.8, B[0].l - 1.6, true); P(B[1].r + 1.8, B[1].l + 1.6, true);
    P(104.6, 2.5); P(SWIM_RACE.arch.r, 0.4, true);
  }
  // the time to each point: running on the sand, swimming in the sea
  const T = [0], D = [0], pace = SWIM_PACE[who % SWIM_PACE.length], style = SWIM_STYLE[who % SWIM_STYLE.length];
  for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = D[i] - D[i - 1];
    const mid = Math.hypot((a.x + b.x) / 2, (a.z + b.z) / 2), land = mid < 103.4;
    T.push(T[i - 1] + d / (land ? 4.6 : pace * style(D[i] / D[pts.length - 1])));
  }
  return { pts, T, D };
}
const paths = new Map<number, ReturnType<typeof aiPath>>();
/** where AI swimmer `slot` is, t seconds after the horn */
export function swimAiAt(slot: number, t: number, who = slot) {
  let P = paths.get(slot * 16 + who); if (!P) paths.set(slot * 16 + who, (P = aiPath(slot, who)));
  const te = Math.max(0, t - 0.7); // (a moment's reaction to the horn)
  const n = P.pts.length;
  if (te >= P.T[n - 1]) { const e = P.pts[n - 1], q = P.pts[n - 2]; return { x: e.x, z: e.z, ry: Math.atan2(e.x - q.x, e.z - q.z), moving: false, cp: SWIM_CPS, done: true, d: P.D[n - 1] }; }
  let i = 1; while (P.T[i] < te) i++;
  const a = P.pts[i - 1], b = P.pts[i], f = (te - P.T[i - 1]) / ((P.T[i] - P.T[i - 1]) || 1);
  let cp = 0; for (let k = 1; k < i; k++) if (P.pts[k].cp) cp++;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, ry: Math.atan2(b.x - a.x, b.z - a.z), moving: t > 0.7, cp, done: false, d: P.D[i - 1] + (P.D[i] - P.D[i - 1]) * f };
}
/** how long (ms) AI swimmer `slot` takes */
export function swimAiFinish(slot: number, who = slot) { let P = paths.get(slot * 16 + who); if (!P) paths.set(slot * 16 + who, (P = aiPath(slot, who))); return (P.T[P.T.length - 1] + 0.7) * 1000; }
/** progress for the order on screen: checkpoints done, then how near the next one is */
export function swimProgress(cp: number, x: number, z: number) {
  if (cp >= SWIM_CPS) return cp * 1000;
  const c = swimCheckpoint(cp); return cp * 1000 - Math.hypot(x - c.x, z - c.z);
}

// ---------------------------------------------------------------- the course
const ground = (x: number, z: number) => Math.max(groundHeight(x, z), 0);

/** the inflatable arch: one fat tube up, over and down, in yellow and orange sections, the race's
 *  banner laced under the top; flat feet on the sand with sandbags over them */
function arch(g: THREE.Group, col: Colliders) {
  const A = SWIM_RACE.arch, root = new THREE.Group();
  const c = swimAt(A.r, 0); root.position.set(c.x, ground(c.x, c.z), c.z); root.rotation.y = SWIM_RACE.a; // (its span along the shore, across the way out: its own x runs along the beach, the banner faces the start)
  g.add(root);
  const H = 3.4, R = 0.95, TR = 0.36, hw = A.hw;
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(V3(-hw, 0.2, 0), V3(-hw, H - R, 0)));
  path.add(new THREE.QuadraticBezierCurve3(V3(-hw, H - R, 0), V3(-hw, H, 0), V3(-hw + R, H, 0)));
  path.add(new THREE.LineCurve3(V3(-hw + R, H, 0), V3(hw - R, H, 0)));
  path.add(new THREE.QuadraticBezierCurve3(V3(hw - R, H, 0), V3(hw, H, 0), V3(hw, H - R, 0)));
  path.add(new THREE.LineCurve3(V3(hw, H - R, 0), V3(hw, 0.2, 0)));
  // the tube's colour bands are painted along its length
  const bands = canvasTex(1024, 16, (x, W, Hh) => { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#ff7a1f' : '#ffd23f'; x.fillRect((i / 12) * W, 0, W / 12 + 1, Hh); } x.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 1; i < 12; i++) x.fillRect((i / 12) * W - 2, 0, 4, Hh); });
  const tube = mesh(root, new THREE.TubeGeometry(path, 96, TR, 16, false), toon('#ffffff', { map: bands }), 0, 0, 0); void tube;
  // the ends of the tube sit in round inflated feet, flat on the sand
  for (const s of [-1, 1]) {
    const foot = mesh(root, new THREE.CylinderGeometry(0.55, 0.6, 0.3, 20), ORANGE, s * hw, 0.15, 0); void foot;
    // a sandbag either side of each foot, draped over it
    for (const f of [-1, 1]) { const bag = mesh(root, new RoundedBoxGeometry(0.42, 0.18, 0.62, 2, 0.08), SAND_BAG, s * hw, 0.26, f * 0.52); bag.rotation.x = f * 0.35; }
    col.circles.push({ x: c.x + Math.cos(-root.rotation.y) * s * hw, z: c.z + Math.sin(-root.rotation.y) * s * hw, r: 0.6 });
  }
  // guy ropes from the top corners out to stakes in the sand, both ways
  for (const s of [-1, 1]) for (const f of [-1, 1]) {
    const top = V3(s * (hw - 0.3), H - 0.2, f * 0.25), peg = V3(s * (hw + 1.4), 0.08, f * 2.2);
    const d = peg.clone().sub(top), len = d.length();
    const r = mesh(root, new THREE.CylinderGeometry(0.012, 0.012, len, 4), ROPE, 0, 0, 0, false);
    r.position.copy(top).addScaledVector(d, 0.5); r.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    mesh(root, new THREE.CylinderGeometry(0.025, 0.015, 0.3, 6), toon('#8a6a45'), peg.x, 0.08, peg.z).rotation.z = s * 0.3;
  }
  // the banner under the top beam, laced to it at its corners
  const ban = canvasTex(1024, 192, (x, W, Hh) => {
    x.fillStyle = '#1e5fbf'; x.fillRect(0, 0, W, Hh);
    x.fillStyle = '#ffffff'; x.fillRect(0, 10, W, 6); x.fillRect(0, Hh - 16, W, 6);
    x.font = `900 92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🐥 小雞海泳賽', W / 2, Hh / 2 - 4);
    x.font = `700 30px ${FONT}`; x.fillStyle = '#ffd23f'; x.fillText('START · FINISH', W / 2, Hh - 36);
  });
  // (printed on both faces, so it reads the right way round from the beach and from the sea)
  const bw = 2 * hw - 1.6, banMat = toon('#ffffff', { map: ban });
  for (const face of [1, -1]) { const bm = mesh(root, new THREE.PlaneGeometry(bw, bw * 192 / 1024), banMat, 0, H - TR - 0.06 - (bw * 192 / 1024) / 2, 0.02 + face * 0.006, false); if (face < 0) bm.rotation.y = Math.PI; }
  for (const s of [-1, 1]) mesh(root, new THREE.CylinderGeometry(0.01, 0.01, 0.12, 4), ROPE, s * (bw / 2 - 0.05), H - TR - 0.02, 0.02, false);
  // the blower at the left foot, its hose up into the tube
  const bl = mesh(root, new RoundedBoxGeometry(0.42, 0.34, 0.36, 2, 0.05), DARK, -hw - 0.75, 0.17, 0.35); void bl;
  mesh(root, new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16).rotateZ(Math.PI / 2), ALU, -hw - 0.97, 0.18, 0.35);
  const hose = new THREE.CatmullRomCurve3([V3(-hw - 0.55, 0.2, 0.35), V3(-hw - 0.35, 0.18, 0.3), V3(-hw - 0.1, 0.35, 0.12)]);
  mesh(root, new THREE.TubeGeometry(hose, 12, 0.07, 8), toon('#3a5f9f'), 0, 0, 0);
  // the line itself, taped on the sand between the feet
  mesh(root, new THREE.PlaneGeometry(2 * hw - 1.2, 0.12).rotateX(-Math.PI / 2), WHITE, 0, 0.012, 0, false);
}

/** a big inflatable turn buoy: a tall orange cylinder with a rounded top, its number on a white
 *  band, a towing loop at the waterline and the mooring line down to the bottom */
function turnBuoy(n: number) {
  const g = new THREE.Group();
  const prof = [V3(0, -0.5, 0), V3(0.62, -0.5, 0), V3(0.72, -0.35, 0), V3(0.72, 1.15, 0), V3(0.62, 1.42, 0), V3(0.38, 1.56, 0), V3(0, 1.6, 0)].map((p) => new THREE.Vector2(p.x, p.y));
  const tex = canvasTex(512, 256, (x, W, H) => {
    x.fillStyle = '#ff7a1f'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f7f5ef'; x.fillRect(0, H * 0.28, W, H * 0.34);
    x.fillStyle = '#2b2d33'; x.font = `900 76px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) x.fillText(String(n), W * ((k + 0.5) / 3), H * 0.455); // (seen from any side)
  });
  const lathe = new THREE.LatheGeometry(prof, 28);
  // (the band sits round the middle: the lathe's v runs bottom to top, so stretch it there)
  const uv = lathe.attributes.uv as THREE.BufferAttribute, pos = lathe.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) { uv.setY(i, Math.min(1, Math.max(0, (pos.getY(i) + 0.5) / 2.1))); uv.setX(i, 1 - uv.getX(i)); } // (upright, and reading the right way round from outside)
  mesh(g, lathe, toon('#ffffff', { map: tex }), 0, 0, 0);
  // the loop the line ties to, and the line going down
  mesh(g, new THREE.TorusGeometry(0.14, 0.03, 6, 14), DARK, 0, -0.42, 0.7).rotation.y = Math.PI / 2;
  const line = mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 3.2, 4), toon('#e9e3d2'), 0, -2.0, 0.7, false); line.rotation.x = 0.12;
  g.userData.dynamic = true;
  return g;
}
/** a small sighting buoy: a yellow ball with a grab handle on top */
function markerBuoy() {
  const g = new THREE.Group();
  mesh(g, new THREE.SphereGeometry(0.32, 16, 12), YELLOW, 0, 0.12, 0);
  mesh(g, new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), DARK, 0, 0.42, 0);
  g.userData.dynamic = true;
  return g;
}

/** the entry tent: a pop-up canopy on four legs with weights on its feet, a peaked roof and printed
 *  valance; under it a folding table with the sign-up sheet, swim caps, a water jug and cups, a
 *  chair behind it; the course map on an easel beside */
function tent(g: THREE.Group, col: Colliders) {
  const T = SWIM_RACE.tent, c = swimAt(T.r, T.l), root = new THREE.Group();
  root.position.set(c.x, ground(c.x, c.z), c.z); root.rotation.y = SWIM_RACE.a; // (open towards the sea)
  g.add(root);
  const S = 1.5, LEG = 2.25, canvas = toon('#1e5fbf'), stripe = toon('#f7f5ef');
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    mesh(root, box(0.05, LEG, 0.05), ALU, sx * S, LEG / 2, sz * S);
    mesh(root, new THREE.CylinderGeometry(0.16, 0.18, 0.12, 14), toon('#3a3d44'), sx * S, 0.06, sz * S); // a weight on each foot
    const wc = root.localToWorld(V3(sx * S, 0, sz * S));
    col.circles.push({ x: wc.x, z: wc.z, r: 0.15 });
  }
  // the frame: rails round the top and the scissor bars under the roof
  for (const s of [-1, 1]) { mesh(root, box(2 * S, 0.05, 0.04), ALU, 0, LEG, s * S); mesh(root, box(0.04, 0.05, 2 * S), ALU, s * S, LEG, 0); }
  for (const s of [-1, 1]) { const b = mesh(root, box(0.03, 0.03, 2 * S * 1.41), ALU, 0, LEG - 0.12, 0); b.rotation.y = s * Math.PI / 4; }
  // the roof: a shallow four-sided peak, the valance hanging round it with the race's name
  const roof = mesh(root, new THREE.ConeGeometry(S * 1.414 + 0.05, 0.75, 4, 1, true).rotateY(Math.PI / 4), toon('#1e5fbf', { side: THREE.DoubleSide }), 0, LEG + 0.38, 0);
  void roof; void canvas;
  const val = canvasTex(1024, 96, (x, W, H) => {
    x.fillStyle = '#1e5fbf'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f7f5ef'; x.font = `900 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('報名處 · 小雞海泳賽 🏊', W / 2, H / 2 + 2);
    // a scalloped hem
    for (let i = 0; i < 24; i++) { x.beginPath(); x.arc((i + 0.5) * (W / 24), H, W / 48, Math.PI, 0); x.fillStyle = '#ffd23f'; x.fill(); }
  });
  const vm = toon('#ffffff', { map: val, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2, v = mesh(root, new THREE.PlaneGeometry(2 * S + 0.04, 0.3), vm, Math.sin(a) * (S + 0.02), LEG - 0.13, Math.cos(a) * (S + 0.02), false);
    v.rotation.y = a;
  }
  void stripe;
  // the folding table across the front, and what's on it
  const tz = 0.55, top = 0.74;
  mesh(root, new RoundedBoxGeometry(1.8, 0.05, 0.75, 2, 0.02), WHITE, 0, top, tz);
  for (const sx of [-0.8, 0.8]) for (const sz of [-0.3, 0.3]) mesh(root, new THREE.CylinderGeometry(0.018, 0.018, top - 0.03, 6), ALU, sx, (top - 0.03) / 2, tz + sz);
  { const tw = root.localToWorld(V3(0, 0, tz)); col.circles.push({ x: tw.x, z: tw.z, r: 0.55 }); }
  // the sign-up sheet on its clipboard, a pen beside it
  const sheet = canvasTex(256, 320, (x, W, H) => {
    x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, W, H); x.fillStyle = '#2b2d33'; x.font = `800 28px ${FONT}`; x.fillText('報名表', 18, 40);
    x.strokeStyle = '#9aa3ad'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(16, 70 + i * 28); x.lineTo(W - 16, 70 + i * 28); x.stroke(); }
    x.fillStyle = '#3b6fd8'; x.font = `500 20px ${FONT}`; ['小雞', '兔兔', '狐狸', '企鵝'].forEach((n, i) => x.fillText(`${i + 1}. ${n}`, 22, 64 + i * 28));
  });
  mesh(root, box(0.26, 0.012, 0.34), toon('#a8743f'), -0.35, top + 0.031, tz);
  mesh(root, new THREE.PlaneGeometry(0.23, 0.29).rotateX(-Math.PI / 2), toon('#ffffff', { map: sheet }), -0.35, top + 0.039, tz + 0.01, false);
  mesh(root, box(0.1, 0.02, 0.03), ALU, -0.35, top + 0.045, tz - 0.15);
  mesh(root, new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6).rotateZ(Math.PI / 2), toon('#3b6fd8'), -0.12, top + 0.032, tz + 0.05).rotation.y = 0.5;
  // a tray of swim caps in the race colours
  mesh(root, new RoundedBoxGeometry(0.5, 0.06, 0.34, 2, 0.02), toon('#3a3d44'), 0.25, top + 0.055, tz);
  ['#ff7a1f', '#ffd23f', '#3b6fd8', '#3fbf8a', '#e8473f', '#ffffff'].forEach((cc, i) => {
    const cap = mesh(root, new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(cc), 0.1 + (i % 3) * 0.15, top + 0.085, tz - 0.08 + Math.floor(i / 3) * 0.16);
    cap.scale.set(1, 0.75, 1.1);
  });
  // the water jug on its stand at the end, paper cups stacked beside
  mesh(root, new THREE.CylinderGeometry(0.16, 0.16, 0.36, 18), toon('#e8473f'), 0.72, top + 0.21, tz - 0.05);
  mesh(root, new THREE.CylinderGeometry(0.1, 0.12, 0.06, 16), WHITE, 0.72, top + 0.42, tz - 0.05);
  mesh(root, box(0.05, 0.04, 0.08), WHITE, 0.72, top + 0.08, tz + 0.13);
  for (let i = 0; i < 6; i++) mesh(root, new THREE.CylinderGeometry(0.035, 0.026, 0.07, 10), WHITE, 0.5, top + 0.06 + i * 0.022, tz + 0.2);
  // a folding chair behind the table
  { const ch = new THREE.Group(); ch.position.set(0.1, 0, -0.1); root.add(ch);
    mesh(ch, new RoundedBoxGeometry(0.44, 0.04, 0.42, 2, 0.015), toon('#3a5f9f'), 0, 0.45, 0);
    mesh(ch, new RoundedBoxGeometry(0.44, 0.32, 0.04, 2, 0.015), toon('#3a5f9f'), 0, 0.72, -0.21).rotation.x = -0.1;
    for (const s of [-1, 1]) { const l1 = mesh(ch, new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), ALU, s * 0.2, 0.3, 0); l1.rotation.x = 0.45; const l2 = mesh(ch, new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), ALU, s * 0.2, 0.3, 0); l2.rotation.x = -0.45; mesh(ch, new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), ALU, s * 0.2, 0.68, -0.22).rotation.x = -0.1; } }
  // the course map on an easel beside the tent
  const map = canvasTex(512, 640, (x, W, H) => {
    x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#1e5fbf'; x.fillRect(0, 0, W, 96); x.fillStyle = '#fff'; x.font = `900 46px ${FONT}`; x.textAlign = 'center'; x.fillText('海泳賽路線', W / 2, 64);
    // the sea, the beach
    x.fillStyle = '#7fd0e8'; x.fillRect(30, 120, W - 60, 340); x.fillStyle = '#f2d9a0'; x.fillRect(30, 460, W - 60, 60);
    // the course: from the arch out to buoy 1, across to 2, back in
    const A = [W / 2, 470], B1 = [130, 190], B2 = [W - 130, 190];
    x.strokeStyle = '#2b2d33'; x.lineWidth = 6; x.setLineDash([16, 12]);
    x.beginPath(); x.moveTo(A[0] - 20, A[1]); x.lineTo(B1[0] + 10, B1[1] + 30); x.lineTo(B2[0] - 10, B2[1] + 30); x.lineTo(A[0] + 20, A[1]); x.stroke(); x.setLineDash([]);
    for (const [k, p] of [[1, B1], [2, B2]] as const) { x.fillStyle = '#ff7a1f'; x.beginPath(); x.arc(p[0], p[1], 24, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.font = `900 30px ${FONT}`; x.fillText(String(k), p[0], p[1] + 11); }
    x.fillStyle = '#ffd23f'; x.fillRect(A[0] - 50, A[1] - 8, 100, 16); x.fillStyle = '#2b2d33'; x.font = `800 24px ${FONT}`; x.fillText('拱門 起終點', A[0], A[1] + 44);
    x.font = `700 28px ${FONT}`; x.fillText('浮標在左手邊 · 游 2 圈', W / 2, 570); x.font = `500 24px ${FONT}`; x.fillText('約 150 公尺 · 救生員在場', W / 2, 610);
  });
  const es = new THREE.Group(), ep = root.localToWorld(V3(2.4, 0, 1.0));
  es.position.set(ep.x, ground(ep.x, ep.z), ep.z); es.rotation.y = SWIM_RACE.a - 0.35; g.add(es);
  for (const s of [-1, 1]) { const l = mesh(es, new THREE.CylinderGeometry(0.02, 0.025, 1.7, 6), toon('#a8743f'), s * 0.34, 0.82, 0.08); l.rotation.x = -0.12; }
  const back = mesh(es, new THREE.CylinderGeometry(0.02, 0.025, 1.6, 6), toon('#a8743f'), 0, 0.78, -0.22); back.rotation.x = 0.28;
  mesh(es, box(0.8, 0.03, 0.06), toon('#a8743f'), 0, 0.55, 0.14);
  const board = mesh(es, box(0.76, 0.95, 0.02), WHITE, 0, 1.05, 0.12); board.rotation.x = -0.12;
  const face = mesh(es, new THREE.PlaneGeometry(0.72, 0.9), toon('#ffffff', { map: map }), 0, 1.05, 0.135, false); face.rotation.x = -0.12;
  col.circles.push({ x: ep.x, z: ep.z, r: 0.4 });
}
/** the lifeguard's rescue board lying on the sand by the arch, the rescue tube beside it */
function rescue(g: THREE.Group) {
  const c = swimAt(SWIM_RACE.arch.r - 1.2, -8.8), r = new THREE.Group(); r.position.set(c.x, ground(c.x, c.z), c.z); r.rotation.y = SWIM_RACE.a + 0.2; g.add(r);
  const shape = new THREE.Shape(); shape.moveTo(0, -1.4); shape.quadraticCurveTo(0.34, -1.3, 0.34, -0.6); shape.lineTo(0.34, 0.9); shape.quadraticCurveTo(0.3, 1.4, 0, 1.55); shape.quadraticCurveTo(-0.3, 1.4, -0.34, 0.9); shape.lineTo(-0.34, -0.6); shape.quadraticCurveTo(-0.34, -1.3, 0, -1.4);
  const b = mesh(r, new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }).rotateX(-Math.PI / 2), RED, 0, 0.04, 0); void b;
  mesh(r, box(0.5, 0.012, 0.1), YELLOW, 0, 0.135, 0.2); mesh(r, box(0.1, 0.012, 0.5), YELLOW, 0, 0.136, 0.2);
  for (const s of [-1, 1]) mesh(r, new THREE.TorusGeometry(0.08, 0.018, 6, 12, Math.PI), DARK, s * 0.34, 0.08, -0.2).rotation.set(0, Math.PI / 2, s * Math.PI / 2);
  const tube = mesh(r, new RoundedBoxGeometry(0.16, 0.12, 0.9, 2, 0.05), RED, 0.7, 0.06, 0.1); tube.rotation.y = 0.4;
  mesh(r, new THREE.TorusGeometry(0.6, 0.008, 4, 20, 2.2), toon('#2b2d33'), 0.9, 0.02, 0.8).rotation.x = -Math.PI / 2;
}

/** the surf lanes: a loop of little floats on a rope, a patch of churned-up water inside it; swim
 *  through for a burst of speed. One on each leg, the same each lap. */
export const SWIM_BOOSTS = [[108, -4.5], [120.8, 4.5], [108, 4.5]].map(([r, l]) => swimAt(r, l));
const BOOST_R = 1.7;
export function swimBoostAt(x: number, z: number) { return SWIM_BOOSTS.findIndex((b) => Math.hypot(b.x - x, b.z - z) < BOOST_R); }
function boostLane() {
  const g = new THREE.Group();
  // the floats on their rope: orange and white, as on a real lane line
  const f = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.75, 1), toon('#ffffff'), 12);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, m = new THREE.Matrix4().makeTranslation(Math.cos(a) * BOOST_R, 0.04, Math.sin(a) * BOOST_R); f.setMatrixAt(k, m); f.setColorAt(k, new THREE.Color(k % 2 ? '#ffffff' : '#ff7a1f')); }
  g.add(f);
  mesh(g, new THREE.TorusGeometry(BOOST_R, 0.018, 4, 48).rotateX(Math.PI / 2), toon('#e9e4d6'), 0, 0.03, 0, false);
  // the churned water inside: white foam and arrows pointing the way, drifting forward
  const foam = new THREE.Mesh(new THREE.CircleGeometry(BOOST_R - 0.1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: boostTex(), transparent: true, opacity: 0.85, depthWrite: false }));
  foam.position.y = 0.025; foam.rotation.y = Math.PI; foam.name = 'foam'; g.add(foam); // (turned so the arrows point the way on)
  return g;
}
let _boostTex: THREE.CanvasTexture | null = null;
function boostTex() {
  if (_boostTex) return _boostTex;
  _boostTex = canvasTex(128, 128, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 40; k++) { x.beginPath(); x.arc((k * 37) % W, (k * 53) % H, 3 + (k % 4) * 2, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = 'rgba(255,240,140,0.95)'; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round';
    for (const y of [26, 70, 114]) { x.beginPath(); x.moveTo(34, y + 14); x.lineTo(64, y - 10); x.lineTo(94, y + 14); x.stroke(); }
  });
  _boostTex.wrapS = _boostTex.wrapT = THREE.RepeatWrapping;
  return _boostTex;
}

export class SwimCourse {
  readonly g = new THREE.Group();
  private buoys: { o: THREE.Object3D; x: number; z: number; k: number }[] = [];
  private ring: THREE.Mesh;
  private lanes: { o: THREE.Object3D; x: number; z: number }[] = [];
  built = false;
  constructor(private scene: THREE.Scene, private col: Colliders) {
    this.g.name = 'swimRace';
    // the ring that shows the racer where to swim next (theirs only)
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.08, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85 }));
    this.ring.visible = false; this.ring.userData.dynamic = true;
  }
  build() {
    if (this.built) return; this.built = true;
    const g = this.g;
    arch(g, this.col); tent(g, this.col); rescue(g);
    SWIM_RACE.buoys.forEach((b, i) => { const p = swimAt(b.r, b.l), o = turnBuoy(i + 1); o.scale.setScalar(1.45); o.position.set(p.x, SEA_Y, p.z); g.add(o); this.col.circles.push({ x: p.x, z: p.z, r: 1.1 }); this.buoys.push({ o, x: p.x, z: p.z, k: i * 1.7 }); });
    // sighting buoys halfway along each leg
    const B = SWIM_RACE.buoys;
    for (const [r, l] of [[(B[0].r + 104) / 2, B[0].l / 2], [B[0].r, 0], [(B[1].r + 104) / 2, B[1].l / 2]] as const) {
      const p = swimAt(r, l), o = markerBuoy(); o.position.set(p.x, SEA_Y, p.z); g.add(o); this.buoys.push({ o, x: p.x, z: p.z, k: r + l });
    }
    g.add(this.ring);
    // the surf lanes, each laid along the way the swimmers go past it
    SWIM_BOOSTS.forEach((p, i) => {
      const o = boostLane(), nx = i === 1 ? SWIM_BOOSTS[1].x - swimAt(120.8, -4.5).x : swimAt(i ? 104 : 112, i ? 2.5 : -6.5).x - p.x;
      const nz = i === 1 ? SWIM_BOOSTS[1].z - swimAt(120.8, -4.5).z : swimAt(i ? 104 : 112, i ? 2.5 : -6.5).z - p.z;
      o.position.set(p.x, SEA_Y, p.z); o.rotation.y = Math.atan2(nx, nz); o.userData.dynamic = true; g.add(o); this.lanes.push({ o, x: p.x, z: p.z });
    });
    this.scene.add(g);
    mergeGroup(g);
  }
  /** the buoys ride the waves; the next-checkpoint ring shows over the one you're making for */
  update(t: number, surface: (x: number, z: number) => number, next: number | null) {
    if (!this.built) return;
    for (const b of this.buoys) {
      b.o.position.y = surface(b.x, b.z) - 0.02;
      b.o.rotation.set(Math.sin(t * 1.1 + b.k) * 0.06, 0, Math.cos(t * 0.9 + b.k) * 0.06);
    }
    for (const l of this.lanes) l.o.position.y = surface(l.x, l.z);
    if (_boostTex) _boostTex.offset.y = -t * 0.6; // (the arrows drift the way to swim)
    if (next === null || next >= SWIM_CPS) { this.ring.visible = false; return; }
    const c = swimCheckpoint(next); this.ring.visible = true;
    const atArch = next % 3 === 2;
    this.ring.position.set(c.x, atArch ? ground(c.x, c.z) + 0.05 : surface(c.x, c.z) + 0.05, c.z);
    const k = 1 + Math.sin(t * 4) * 0.06; this.ring.scale.set(k, 1, k);
  }
}
