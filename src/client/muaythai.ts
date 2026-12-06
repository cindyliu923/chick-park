import * as THREE from 'three';
import { MUAY, MUAY_HALL, MUAY_RING, MUAY_RY, type Species } from '../shared/constants';
import { Chick, INK, lookAtVisitor, toon } from './chick';
import { FONT, type FX } from './fx';
import { cutaway, decor } from './town';
import type { Colliders } from './world';

// 啾啾泰拳館: a Thai boxing gym just outside the gate. On the island: a timber gym with a tiered
// Thai roof (red and green tiles, gold finials on the gable ends), open shutters, flags and a
// hand-painted sign. Inside (off the island): a raised ring under string lights, long Thai heavy
// bags, tyres, a wall of mongkol headbands and gloves, and a crowd bench. Step into the ring at
// the red corner and pick an opponent; the fight is played on your own screen against a
// computer-controlled fighter (everyone else sees you training in the ring).

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
function sign(lines: string[], w: number, h: number, bg: string, fg: string, border = '#5c3a1e') {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(5, 5, c.width - 10, c.height - 10);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const rh = c.height / lines.length;
  lines.forEach((l, i) => { x.font = `900 ${Math.round(rh * (i === 0 ? 0.62 : 0.45))}px ${FONT}`; x.fillText(l, c.width / 2, rh * (i + 0.5) + 2, c.width - 24); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
function texPlanks(color: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  const b = new THREE.Color(color);
  for (let k = 0; k < 8; k++) { x.fillStyle = '#' + b.clone().multiplyScalar(0.9 + (k % 3) * 0.05).getHexString(); x.fillRect(k * 8, 0, 8, 64); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(k * 8 + 7, 0, 1, 64); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: t });
}
function tiles(color: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = color; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 2;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(k * 16 + (r % 2) * 8, r * 16 + 16, 8, Math.PI, 0); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
}

// ---------------------------------------------------------------------------
// the opponents
// ---------------------------------------------------------------------------
export interface Fighter { id: string; name: string; title: string; species: Species; color: string; acc: 'none' | 'bow' | 'hat' | 'glasses' | 'headphones'; hp: number; power: number; speed: number; guard: number; stars: number }
export const FIGHTERS: Fighter[] = [
  { id: 'bunny', name: '兔兔練習生', title: '剛入門，動作很快但很輕', species: 'rabbit', color: '#fff6ea', acc: 'bow', hp: 60, power: 5, speed: 1.3, guard: 0.15, stars: 1 },
  { id: 'fox', name: '狐狸小拳手', title: '愛用刺拳，會閃躲', species: 'fox', color: '#f28b3c', acc: 'none', hp: 80, power: 7, speed: 1.1, guard: 0.3, stars: 2 },
  { id: 'penguin', name: '企鵝快腿', title: '踢腿很快，要記得防守', species: 'penguin', color: '#34406a', acc: 'headphones', hp: 90, power: 8, speed: 1.25, guard: 0.3, stars: 3 },
  { id: 'panda', name: '貓熊重拳', title: '動作慢，但一拳很重', species: 'panda', color: '#ffffff', acc: 'none', hp: 120, power: 13, speed: 0.75, guard: 0.35, stars: 3 },
  { id: 'bear', name: '熊熊拳王', title: '泰拳館的冠軍，攻守都強', species: 'bear', color: '#8a5a3b', acc: 'glasses', hp: 140, power: 12, speed: 1.0, guard: 0.5, stars: 4 },
];
const RECORD_KEY = 'chick.muaythai';
export function loadRecord(): Record<string, { w: number; l: number }> { try { return JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}') ?? {}; } catch { return {}; } }
function saveRecord(r: Record<string, { w: number; l: number }>) { try { localStorage.setItem(RECORD_KEY, JSON.stringify(r)); } catch { /* private mode */ } }

// ---------------------------------------------------------------------------
// the building on the island
// ---------------------------------------------------------------------------
export function buildMuayThai(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const b = new THREE.Group(); b.position.set(MUAY.x, 0, MUAY.z); b.rotation.y = MUAY_RY; scene.add(b);
  const { w: W, d: D, h: H } = MUAY;
  const teak = texPlanks('#8a5a34', 6, 1.5), dark = toon('#4a2e1a'), gold = new THREE.MeshPhongMaterial({ color: '#e2b23c', shininess: 80, specular: '#fff0c0' });
  // a stone plinth, timber walls, white posts at the corners
  mesh(b, new THREE.BoxGeometry(W + 0.6, 0.4, D + 0.6), new THREE.MeshLambertMaterial({ color: '#d9cfbf' }), 0, 0.2, 0);
  mesh(b, new THREE.BoxGeometry(W, H - 1.6, D), teak, 0, 0.4 + (H - 1.6) / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(b, new THREE.BoxGeometry(0.35, H - 1.4, 0.35), toon('#f4efe6'), sx * W / 2, 0.4 + (H - 1.4) / 2, sz * D / 2);
  // tall open shutters along the front with the gym's glow behind them
  const inside = new THREE.MeshBasicMaterial({ color: '#ffe2a8' });
  for (const x of [-4, 4]) {
    mesh(b, new THREE.PlaneGeometry(2.2, 2.0), inside, x, 2.4, D / 2 + 0.01);
    for (const s of [-1, 1]) { const sh = mesh(b, new THREE.BoxGeometry(1.1, 2.0, 0.06), toon('#2f6b4a'), x + s * 1.65, 2.4, D / 2 + 0.35); sh.rotation.y = s * 0.9; }
    mesh(b, new THREE.BoxGeometry(2.5, 0.14, 0.2), dark, x, 1.35, D / 2 + 0.1);
  }
  // the doorway with a carved gold frame and a curtain of red cloth
  mesh(b, new THREE.BoxGeometry(2.4, 3.0, 0.06), toon('#6b1e1e'), 0, 1.9, D / 2 + 0.02);
  for (const s of [-1, 1]) mesh(b, new THREE.BoxGeometry(0.2, 3.2, 0.2), gold, s * 1.3, 2.0, D / 2 + 0.08);
  mesh(b, new THREE.BoxGeometry(2.8, 0.25, 0.25), gold, 0, 3.55, D / 2 + 0.08);
  mesh(b, new THREE.BoxGeometry(3.4, 0.15, 1.2), toon('#d9cfbf'), 0, 0.47, D / 2 + 0.9);
  // the roof: two tiers of steep gables, red tiles with a green border, gold finials (chofa) on
  // the ridge ends and serpent-scale bargeboards up the gable edges
  const red = tiles('#c8302c', 6, 3), green = tiles('#2f8a4a', 6, 1);
  for (const [lvl, wd, y0, rise] of [[0, W + 1.4, H - 1.25, 1.6], [1, W - 2.6, H + 0.25, 1.5]] as const) {
    const half = (D + 1.6 - lvl * 1.6) / 2;
    for (const s of [-1, 1]) {
      const slope = Math.atan2(rise, half), len = Math.hypot(rise, half);
      const r = mesh(b, new THREE.BoxGeometry(wd, 0.08, len), red, 0, y0 + rise / 2, s * half / 2); r.rotation.x = s * slope;
      const edge = mesh(b, new THREE.BoxGeometry(wd + 0.02, 0.09, 0.4), green, 0, y0 + 0.1, s * (half - 0.15)); edge.rotation.x = s * slope;
    }
    for (const s of [-1, 1]) {
      // the gable triangle in gold-trimmed red, and the bargeboards with their finial
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)])), toon('#8a2a20', { side: THREE.DoubleSide }));
      gable.position.set(s * wd / 2, y0, 0); gable.rotation.y = Math.PI / 2; b.add(gable);
      for (const sz of [-1, 1]) rod(b, V(s * (wd / 2 + 0.05), y0, sz * half), V(s * (wd / 2 + 0.05), y0 + rise, 0), 0.07, gold);
      const fin = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.4, 0), V(0, 0.75, 0.15), V(0, 0.85, 0.4)]), 12, 0.06, 6), gold);
      fin.position.set(s * (wd / 2 + 0.05), y0 + rise, 0); fin.rotation.y = s > 0 ? 0 : Math.PI; b.add(fin);
      for (const sz of [-1, 1]) { const curl = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 10, Math.PI * 1.4), gold); curl.position.set(s * (wd / 2 + 0.05), y0 + 0.1, sz * half); curl.rotation.y = Math.PI / 2; b.add(curl); }
    }
    mesh(b, new THREE.BoxGeometry(wd + 0.1, 0.12, 0.18), gold, 0, y0 + rise, 0);
  }
  // the sign over the door, flags either side, lanterns glowing at night
  const sg = sign(['啾啾泰拳館', 'MUAY THAI GYM'], 4.2, 0.9, '#1d2a6b', '#ffd447', '#e2b23c'); sg.position.set(0, 4.2, D / 2 + 0.1); b.add(sg);
  for (const s of [-1, 1]) {
    rod(b, V(s * (W / 2 + 0.8), 0, D / 2 + 0.8), V(s * (W / 2 + 0.8), 5.5, D / 2 + 0.8), 0.05, toon('#f4efe6'));
    const fc = document.createElement('canvas'); fc.width = 90; fc.height = 60; const fx = fc.getContext('2d')!;
    ['#c8302c', '#ffffff', '#1d2a6b', '#1d2a6b', '#ffffff', '#c8302c'].forEach((c, i) => { fx.fillStyle = c; fx.fillRect(0, i * 10, 90, 10); });
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const fg = new THREE.PlaneGeometry(1.2, 0.8, 6, 1); { const p = fg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.6) * 4) * 0.06); }
    const flag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide })); flag.position.set(s * (W / 2 + 0.8) + s * 0.6, 5.1, D / 2 + 0.8); b.add(flag);
    const lan = mesh(b, new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffb347' }), s * 1.8, 3.3, D / 2 + 0.3); lan.scale.y = 1.3;
    b.updateMatrixWorld(true); glow.push(lan.getWorldPosition(new THREE.Vector3()));
  }
  // a stack of tyres and a bench out front where fighters cool off
  for (let k = 0; k < 3; k++) { const ty = mesh(b, new THREE.TorusGeometry(0.42, 0.16, 10, 20), toon('#1d1e22'), W / 2 - 0.8, 0.56 + k * 0.3, D / 2 + 1.6); ty.rotation.x = Math.PI / 2; }
  mesh(b, new THREE.BoxGeometry(2.0, 0.1, 0.45), teak, -W / 2 + 1.6, 0.85, D / 2 + 1.4);
  for (const s of [-1, 1]) mesh(b, new THREE.BoxGeometry(0.1, 0.45, 0.4), dark, -W / 2 + 1.6 + s * 0.85, 0.62, D / 2 + 1.4);
  b.updateMatrixWorld(true);
  const corner = (lx: number, lz: number) => b.localToWorld(V(lx, 0, lz));
  const cs = [corner(-W / 2, -D / 2), corner(W / 2, -D / 2), corner(W / 2, D / 2), corner(-W / 2, D / 2)];
  for (let k = 0; k < 4; k++) { const p = cs[k], q = cs[(k + 1) % 4]; col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.4 }); }
  for (const [lx, lz, r] of [[W / 2 - 0.8, D / 2 + 1.6, 0.6], [-W / 2 + 1.6, D / 2 + 1.4, 0.7], [-(W / 2 + 0.8), D / 2 + 0.8, 0.2], [W / 2 + 0.8, D / 2 + 0.8, 0.2]] as const) { const p = corner(lx, lz); col.circles.push({ x: p.x, z: p.z, r }); }
}

// ---------------------------------------------------------------------------
// the hall inside, and the fights
// ---------------------------------------------------------------------------
/** how far each fighter walks in from their corner mark once the bout starts, so blows land */
export const FIGHT_CLOSE = 0.45;
/** blows reach this far (centre to centre); further apart, a strike hits only air */
export const REACH = 2.5;
/** where in the ring a fighter may stand (inside the ropes) */
export const inRing = (x: number, z: number) => {
  const h = MUAY_RING.size / 2 - 0.55;
  return { x: Math.max(MUAY_RING.x - h, Math.min(MUAY_RING.x + h, x)), z: Math.max(MUAY_RING.z - h, Math.min(MUAY_RING.z + h, z)) };
};

export class MuayThai {
  private hall = new THREE.Group();
  private opp: Chick | null = null;
  private crowd: Chick[] = [];
  private bags: THREE.Object3D[] = [];
  private coach: Chick;
  private coachHome = new THREE.Vector3(); private coachRy = 0; private pendingEnd: (() => void) | null = null;
  /** after a knockout: the coach climbs in and raises the winner's wing */
  private ceremony: { t: number; win: Chick; lose: Chick; name: string; announced: boolean } | null = null;
  /** the chick whose wing is being raised (main.ts turns you to the crowd if it's you) */
  get champion() { return this.ceremony && this.ceremony.t > 1.2 ? this.ceremony.win : null; }
  private greeted = -1e9;
  private jabs = 0;
  fight: { f: Fighter; you: number; them: number; t: number; next: number; tele: number; move: string; over: number; youCd: number; blocking: boolean; combo: number } | null = null;
  onEnd: (won: boolean, f: Fighter) => void = () => {};
  /** effects the game provides: camera shake, a sound, a big word across the screen */
  onShake: (k: number) => void = () => {};
  onSound: (s: 'punch' | 'kick' | 'block' | 'bell' | 'cheer') => void = () => {};
  onAnnounce: (text: string, kind?: 'big' | 'combo' | 'ko') => void = () => {};
  /** how far each fighter has stepped from their corner mark (+ toward the other), for footwork */
  meStep = 0; approach = 0; private oppStep = 0; private oppX = 0; private oppZ = 0; private oppSide = 0; meKnock = 0; private oppKnock = 0; private lastHitAt = 0;

  constructor(scene: THREE.Scene, col: Colliders) {
    const r = MUAY_HALL, g = this.hall; g.position.set(r.x, 0, r.z); g.visible = false; scene.add(g);
    const W = r.w, D = r.d, H = 6;
    // floor of worn rubber mats, timber walls with a red band, a ceiling with fans
    const mat = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#2f4a6b'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#24384f'; x.lineWidth = 3; x.strokeRect(0, 0, 64, 64); for (let k = 0; k < 120; k++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; x.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 2, D / 2); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t }); })();
    mesh(g, new THREE.BoxGeometry(W + 1, 0.4, D + 1), mat, 0, -0.2, 0);
    const wallM = texPlanks('#9a6a40', 6, 1.5);
    const walls = [mesh(g, new THREE.BoxGeometry(W + 1, H, 0.4), wallM, 0, H / 2, -D / 2 - 0.2), mesh(g, new THREE.BoxGeometry(W + 1, H, 0.4), wallM, 0, H / 2, D / 2 + 0.2), mesh(g, new THREE.BoxGeometry(0.4, H, D + 1), wallM, -W / 2 - 0.2, H / 2, 0), mesh(g, new THREE.BoxGeometry(0.4, H, D + 1), wallM, W / 2 + 0.2, H / 2, 0)];
    for (const w of walls) cutaway(w);
    const [back, front, left, right] = walls;
    for (const [w, x, z, len, ry] of [[back, 0, -D / 2 + 0.02, W, 0], [front, 0, D / 2 - 0.02, W, Math.PI], [left, -W / 2 + 0.02, 0, D, Math.PI / 2], [right, W / 2 - 0.02, 0, D, -Math.PI / 2]] as const) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.4), toon('#c8302c')); band.position.set(x, 1.3, z); band.rotation.y = ry; g.add(band); decor(w, band);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#5c3a1e')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 4) mesh(g, new THREE.BoxGeometry(0.25, 0.3, D), toon('#4a2e1a'), x, H - 0.15, 0);
    // the ring: a raised platform, a blue canvas, corner posts in red, blue and white, four
    // ropes wrapped in tape, under a frame of string lights
    const R = { x: MUAY_RING.x - r.x, z: MUAY_RING.z - r.z }, S = MUAY_RING.size, RH = MUAY_RING.h, half = S / 2;
    const ring = new THREE.Group(); ring.position.set(R.x, 0, R.z); g.add(ring);
    mesh(ring, new THREE.BoxGeometry(S + 1, RH, S + 1), toon('#1d2a6b'), 0, RH / 2, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d')!;
    cx.fillStyle = '#3b6fd1'; cx.fillRect(0, 0, 256, 256); cx.fillStyle = 'rgba(255,255,255,0.06)'; for (let k = 0; k < 400; k++) cx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    cx.fillStyle = '#ffd447'; cx.font = `900 34px ${FONT}`; cx.textAlign = 'center'; cx.fillText('啾啾泰拳', 128, 140);
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const canvas = mesh(ring, new THREE.PlaneGeometry(S + 1, S + 1), new THREE.MeshLambertMaterial({ map: ct }), 0, RH + 0.005, 0); canvas.rotation.x = -Math.PI / 2;
    const apron = sign(['MUAY THAI · 啾啾泰拳館'], S, RH * 0.7, '#1d2a6b', '#ffd447', '#1d2a6b'); apron.position.set(0, RH / 2, half + 0.51); ring.add(apron);
    for (const [sx, sz, c] of [[-1, 0, '#c8302c'], [1, 0, '#2f5fb3']] as const) void sx, void sz, void c;
    for (const [sx, sz, c] of [[-1, -1, '#c8302c'], [-1, 1, '#c8302c'], [1, -1, '#2f5fb3'], [1, 1, '#2f5fb3']] as const) {
      rod(ring, V(sx * half, RH, sz * half), V(sx * half, RH + 1.6, sz * half), 0.07, toon('#d9dee4'));
      mesh(ring, new THREE.CapsuleGeometry(0.13, 1.0, 6, 12), toon(c), sx * half, RH + 0.95, sz * half);
    }
    for (let k = 0; k < 4; k++) {
      const y = RH + 0.42 + k * 0.36;
      for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const pts: THREE.Vector3[] = []; for (let j = 0; j <= 8; j++) { const u = j / 8; pts.push(V((ax + (bx - ax) * u) * half, y - Math.sin(u * Math.PI) * 0.05, (az + (bz - az) * u) * half)); }
        ring.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 6), toon(k % 2 ? '#ffffff' : '#c8302c')));
      }
    }
    // string lights over the ring
    const bulbM = new THREE.MeshBasicMaterial({ color: '#fff1b8' });
    for (const sx of [-1, 1]) for (let k = 0; k <= 12; k++) { const u = k / 12, z = -half - 0.5 + u * (S + 1); mesh(ring, new THREE.SphereGeometry(0.06, 8, 6), bulbM, sx * (half + 0.5), 4.6 - Math.sin(u * Math.PI) * 0.4, z); }
    for (let k = -2; k <= 2; k++) { const l = mesh(ring, new THREE.CylinderGeometry(0.4, 0.5, 0.2, 16), toon('#2b2d33'), k * 1.4, H - 0.6, 0); void l; mesh(ring, new THREE.CircleGeometry(0.38, 16), new THREE.MeshBasicMaterial({ color: '#fffbe8' }), k * 1.4, H - 0.71, 0).rotation.x = Math.PI / 2; }
    // steps up to the red corner
    for (let k = 0; k < 3; k++) mesh(ring, new THREE.BoxGeometry(0.4, 0.2 * (k + 1), 1.0), toon('#5d636c'), -half - 1.1 + k * 0.4, 0.1 * (k + 1), 0);
    col.segs.push(
      { ax: r.x + R.x - half, az: r.z + R.z - half, bx: r.x + R.x + half, bz: r.z + R.z - half, r: 0.6 },
      { ax: r.x + R.x - half, az: r.z + R.z + half, bx: r.x + R.x + half, bz: r.z + R.z + half, r: 0.6 },
      { ax: r.x + R.x + half, az: r.z + R.z - half, bx: r.x + R.x + half, bz: r.z + R.z + half, r: 0.6 },
    );
    // long Thai heavy bags down the right wall, hung from a beam
    rod(g, V(W / 2 - 2, 4.6, -D / 2 + 2), V(W / 2 - 2, 4.6, D / 2 - 3), 0.1, toon('#2b2d33'));
    for (let k = 0; k < 4; k++) {
      const z = -D / 2 + 3 + k * 3.4, pv = new THREE.Group(); pv.position.set(W / 2 - 2, 4.55, z); g.add(pv); this.bags.push(pv);
      for (const [cx2, cz2] of [[-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]]) rod(pv, V(0, 0, 0), V(cx2, -0.6, cz2), 0.012, toon('#c9ced6'), 4);
      mesh(pv, new THREE.CapsuleGeometry(0.28, 1.8, 8, 16), toon(['#c8302c', '#1d1e22', '#1d2a6b', '#e2b23c'][k]), 0, -1.75, 0);
      for (const y of [-1.0, -2.5]) { const band = mesh(pv, new THREE.TorusGeometry(0.285, 0.02, 6, 24), toon('#f4efe6'), 0, y, 0); band.rotation.x = Math.PI / 2; }
      col.circles.push({ x: r.x + W / 2 - 2, z: r.z + z, r: 0.45 });
    }
    // the back wall: a rack of red and blue gloves, mongkol headbands and prajied armbands,
    // posters of past fights, and a crowd bench along the left
    const rack = new THREE.Group(); rack.position.set(-5, 0, -D / 2 + 0.15); g.add(rack); decor(back, rack);
    mesh(rack, new THREE.BoxGeometry(4, 0.5, 0.06), toon('#6b4a30'), 0, 2.0, 0);
    for (let k = 0; k < 6; k++) { const glove = mesh(rack, new THREE.SphereGeometry(0.15, 12, 10), toon(k % 2 ? '#2f5fb3' : '#c8302c'), -1.5 + k * 0.6, 1.7, 0.15); glove.scale.set(1, 1.1, 1.3); }
    for (let k = 0; k < 4; k++) { const mk = mesh(rack, new THREE.TorusGeometry(0.18, 0.04, 8, 20), toon(['#e2b23c', '#c8302c', '#ffffff', '#1d2a6b'][k]), -1.2 + k * 0.8, 2.7, 0.08); void mk; const tail = mesh(rack, new THREE.BoxGeometry(0.05, 0.35, 0.03), toon(['#e2b23c', '#c8302c', '#ffffff', '#1d2a6b'][k]), -1.2 + k * 0.8, 2.4, 0.08); void tail; }
    const rl = sign(['拳套・頭圈 Mongkol'], 2.0, 0.35, '#fff6df', '#5c3a1e'); rl.position.set(0, 3.2, 0.04); rack.add(rl);
    [['今晚主賽', '熊熊拳王 vs ？？？'], ['新手體驗', '每天都可以挑戰']].forEach((ls, k) => { const p = sign(ls, 1.6, 2.0, k ? '#ffd447' : '#c8302c', k ? '#1d2a6b' : '#ffffff', '#1d1e22'); p.position.set(3 + k * 2.2, 2.8, -D / 2 + 0.03); g.add(p); decor(back, p); });
    const board = sign(['戰績看板', '打贏每一位對手吧！'], 3.0, 1.2, '#2f3a2f', '#fff6df', '#6b4a30'); board.position.set(-W / 2 + 0.03, 3.0, -1); board.rotation.y = Math.PI / 2; g.add(board); decor(left, board);
    const bench = new THREE.Group(); bench.position.set(-W / 2 + 1.4, 0, 2); g.add(bench);
    for (let rr = 0; rr < 2; rr++) { mesh(bench, new THREE.BoxGeometry(0.7, 0.4 + rr * 0.4, 6), toon('#9aa3ad'), -rr * 0.7, (0.4 + rr * 0.4) / 2, 0); mesh(bench, new THREE.BoxGeometry(0.5, 0.06, 5.8), toon('#c8302c'), -rr * 0.7, 0.43 + rr * 0.4, 0); }
    col.segs.push({ ax: r.x - W / 2 + 1.1, az: r.z - 1, bx: r.x - W / 2 + 1.1, bz: r.z + 5, r: 0.9 });
    // tyres for footwork drills on the floor
    for (let k = 0; k < 4; k++) { const ty = mesh(g, new THREE.TorusGeometry(0.42, 0.15, 10, 20), toon('#1d1e22'), 4 + (k % 2) * 1.1, 0.15, 5 + Math.floor(k / 2) * 1.1); ty.rotation.x = Math.PI / 2; }
    // the way out, and the welcome sign over it
    const day = new THREE.MeshBasicMaterial({ color: 0xcdeeff });
    const exitDoor = mesh(g, new THREE.PlaneGeometry(2.4, 2.8), day, 0, 1.4, D / 2 - 0.01); exitDoor.rotation.y = Math.PI; decor(front, exitDoor);
    const ex = sign(['出口 EXIT'], 1.6, 0.4, '#2fae5a', '#ffffff', '#2fae5a'); ex.position.set(0, 3.1, D / 2 - 0.02); ex.rotation.y = Math.PI; g.add(ex); decor(front, ex);
    const cr = sign(['走進紅色角 → 挑戰對手'], 3.6, 0.5, '#c8302c', '#ffffff', '#5c3a1e'); cr.position.set(R.x - half - 0.6, 3.6, R.z - half - 1.5); g.add(cr);
    // walls
    col.segs.push(
      { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z - D / 2, r: 0.4 },
      { ax: r.x - W / 2, az: r.z + D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
      { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x - W / 2, bz: r.z + D / 2, r: 0.4 },
      { ax: r.x + W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
    );
    // the trainer, and a few fighters watching from the bench
    this.coach = new Chick({ species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'headphones', name: '泰拳教練', npc: true });
    this.coach.root.position.set(r.x + R.x - half - 2.4, 0, r.z + R.z + 2.2); this.coach.root.rotation.y = Math.PI / 2; scene.add(this.coach.root);
    this.coachHome.copy(this.coach.root.position); this.coachRy = this.coach.root.rotation.y;
    col.circles.push({ x: this.coach.root.position.x, z: this.coach.root.position.z, r: 0.7 });
    FIGHTERS.slice(0, 3).forEach((f, k) => {
      const c = new Chick({ species: f.species, style: 'mochi', color: f.color, acc: f.acc, name: f.name, npc: true });
      c.root.position.set(r.x - W / 2 + 1.4 - (k % 2) * 0.7, k % 2 ? 0.8 : 0.4, r.z + 0.5 + k * 1.6); c.root.rotation.y = Math.PI / 2; c.activity = 'sit'; scene.add(c.root); this.crowd.push(c);
    });
  }

  /** start a fight against one of the fighters (you are standing in the red corner) */
  start(f: Fighter, scene: THREE.Scene) {
    const r = MUAY_RING;
    if (this.opp) { this.opp.dispose(); this.opp = null; }
    const c = new Chick({ species: f.species, style: 'mochi', color: f.color, acc: f.acc, name: f.name, npc: true });
    c.root.position.set(r.x + 1.6, r.h, r.z); c.root.rotation.y = -Math.PI / 2; scene.add(c.root);
    c.fight = { move: 'guard', t: 0 };
    this.opp = c;
    this.fight = { f, you: 100, them: f.hp, t: 0, next: 2.6 / f.speed, tele: 0, move: '', over: 0, youCd: 0, blocking: false, combo: 0 };
    this.meStep = 0; this.oppStep = 0; this.oppSide = 0; this.meKnock = 0; this.oppKnock = 0; this.approach = 0; this.oppX = r.x + 1.6; this.oppZ = r.z;
    this.onSound('bell'); this.onAnnounce('ROUND 1', 'big'); setTimeout(() => { if (this.fight && !this.fight.over) { this.onAnnounce('FIGHT!', 'big'); this.onSound('cheer'); } }, 1100);
    for (const c of this.crowd) { c.say(['加油！', `打倒${f.name}！`, '衝啊！'][Math.floor(Math.random() * 3)]); c.playEmote('jump'); }
  }

  /** your move: returns what happened, for the HUD */
  act(move: 'jab' | 'kick' | 'knee' | 'block', me: Chick, fx: FX): string {
    const F = this.fight; if (!F || F.over || !this.opp) return '';
    if (move === 'block') { F.blocking = true; me.fight = { move: 'block', t: 0 }; return ''; }
    if (F.youCd > 0) return '';
    const d = { jab: { cd: 0.35, dmg: 6, hitAt: 0.15 }, knee: { cd: 0.6, dmg: 11, hitAt: 0.25 }, kick: { cd: 0.85, dmg: 16, hitAt: 0.3 } }[move];
    F.youCd = d.cd; F.blocking = false;
    this.meStep = move === 'kick' ? 0.55 : 0.75; // step in to reach them
    me.fight = { move: move === 'jab' ? (this.jabs++ % 2 ? 'cross' : 'jab') : move, t: 0 };
    // out of reach: the blow swings through air
    const reachNow = () => this.opp ? Math.hypot(this.opp.root.position.x - me.root.position.x, this.opp.root.position.z - me.root.position.z) : 99;
    if (reachNow() > REACH + 0.35) {
      F.youCd = d.cd; F.blocking = false; F.combo = 0; this.meStep = 0.75;
      me.fight = { move: move === 'jab' ? (this.jabs++ % 2 ? 'cross' : 'jab') : move, t: 0 };
      const mp = me.root.position; fx.spawn('揮空', '#c9ced6', V(mp.x, 2.4, mp.z), V(0, 0.6, 0), 1.0, 0.6);
      return '太遠了，靠近一點再出招！';
    }
    // the opponent may block, more often the slower your move
    const blocked = Math.random() < this.fight!.f.guard * (move === 'jab' ? 0.6 : move === 'knee' ? 1 : 1.3) && F.move !== 'attack';
    const p = this.opp.root.position;
    setTimeout(() => {
      if (!this.fight || this.fight.over || !this.opp) return;
      if (blocked) {
        this.opp.fight = { move: 'block', t: 0 }; this.onSound('block'); this.oppKnock = 0.15; F.combo = 0;
        fx.spawn('擋！', '#9fb4d8', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.2, 0.7); return;
      }
      const counter = F.move === 'windup';
      const dmg = Math.round(d.dmg * (counter ? 1.5 : 1) * (0.9 + Math.random() * 0.2)); // a counter as they wind up hits harder
      this.fight.them = Math.max(0, this.fight.them - dmg);
      this.opp.fight = { move: 'hit', t: 0 }; this.oppKnock = move === 'kick' ? 0.7 : 0.4; this.lastHitAt = performance.now();
      if (counter) { F.move = ''; F.tele = 0; F.next = 1.2 / F.f.speed; this.onAnnounce('反擊！', 'combo'); }
      F.combo++; if (F.combo >= 3) this.onAnnounce(`${F.combo} 連擊！`, 'combo');
      this.onSound(move === 'kick' ? 'kick' : 'punch'); this.onShake(move === 'kick' ? 0.5 : 0.25);
      const hp = V(p.x - 0.4, 1.4 + Math.random() * 0.5, p.z);
      fx.spawn(move === 'kick' ? '💥' : '👊', '#ff8a3c', hp, V(0, 1, 0), move === 'kick' ? 1.8 : 1.3, 0.6);
      fx.spawn(`-${dmg}`, counter ? '#ffd447' : '#ffffff', hp.clone().add(V(0, 0.5, 0)), V(0.3, 1.3, 0), 1.2, 0.9);
      for (let k = 0; k < 5; k++) fx.spawn(k % 2 ? '✦' : '💦', '#ffffff', hp, V((Math.random() - 0.2) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 2), 0.6, 0.45);
      if (this.fight.them <= 0) this.finish(true, me);
    }, d.hitAt * 1000);
    return blocked ? '被擋下了！' : '';
  }
  release(me: Chick) { if (this.fight) { this.fight.blocking = false; if (me.fight?.move === 'block') me.fight = { move: 'guard', t: 0 }; } }

  private finish(won: boolean, me: Chick) {
    const F = this.fight!; F.over = 1;
    me.fight = { move: won ? 'win' : 'ko', t: 0 };
    this.onAnnounce(won ? 'K.O.!' : 'DOWN…', 'ko'); this.onSound('bell'); this.onShake(0.8); if (won) this.onSound('cheer');
    for (const c of this.crowd) { c.playEmote(won ? 'jump' : 'heart'); c.say(won ? '好厲害！🎉' : '再接再厲！'); }
    if (this.opp) this.opp.fight = { move: won ? 'ko' : 'win', t: 0 };
    const rec = loadRecord(); const e = rec[F.f.id] ?? { w: 0, l: 0 }; if (won) e.w++; else e.l++; rec[F.f.id] = e; saveRecord(rec);
    // the bout ends when the ceremony does (on the game's own clock, however slow the device)
    if (this.opp) { this.crown(won ? me : this.opp, won ? this.opp : me, won ? '你' : F.f.name); this.pendingEnd = () => this.onEnd(won, F.f); }
    else setTimeout(() => this.onEnd(won, F.f), 1800);
  }

  /** the coach comes into the ring and holds the winner's wing up for the crowd */
  crown(win: Chick, lose: Chick, name: string) {
    this.ceremony = { t: 0, win, lose, name, announced: false };
  }
  private updateCeremony(dt: number, t: number, fx: FX) {
    const c = this.ceremony; if (!c) return;
    c.t += dt;
    const R = MUAY_RING, co = this.coach.root, w = c.win.root.position;
    // stand at the winner's right (they face the crowd at +z, so that's -x of them)
    const to = new THREE.Vector3(w.x - 2.0, R.h + 0.005, w.z + 0.05);
    if (c.t < 1.2) {
      // over to the ring and up through the ropes
      const u = c.t / 1.2, e = u * u * (3 - 2 * u);
      co.position.lerpVectors(this.coachHome, to, e); co.position.y = (R.h + 0.005) * Math.min(1, Math.max(0, (u - 0.55) / 0.3)) + Math.sin(Math.min(1, u) * Math.PI) * 0.35;
      co.rotation.y = Math.atan2(to.x - this.coachHome.x, to.z - this.coachHome.z);
      this.coach.moving = true;
    } else if (c.t < 4.8) {
      this.coach.moving = false;
      co.position.copy(to); co.rotation.y = 0; c.win.root.rotation.y = 0;
      this.coach.fight = { move: 'ref', t: 0 }; c.win.fight = { move: 'raised', t: c.t };
      if (!c.announced) {
        c.announced = true;
        this.onAnnounce(`WINNER 🏆 ${c.name}`, 'big'); this.onSound('cheer'); this.onSound('bell');
        this.coach.say(c.name === '你' ? '勝者——就是你！' : `勝者——${c.name}！`);
        for (const cr of this.crowd) { cr.playEmote('jump'); cr.say(['好棒！👏', '冠軍！', '太強了！', '🎉🎉'][Math.floor(Math.random() * 4)]); }
      }
      if (Math.floor(c.t / 0.25) !== Math.floor((c.t - dt) / 0.25)) {
        for (let k = 0; k < 4; k++) fx.spawn(['▮', '★', '✦', '▮'][k], ['#ff5a6e', '#ffd447', '#5bb8f0', '#7ed36a'][k], new THREE.Vector3(w.x + (Math.random() - 0.5) * 3, R.h + 3.6, w.z + (Math.random() - 0.5) * 2), new THREE.Vector3((Math.random() - 0.5) * 0.8, -1.2, 0), 1.0, 1.6);
      }
    } else {
      // back to the corner of the hall
      co.position.copy(this.coachHome); co.rotation.y = this.coachRy; this.coach.fight = null;
      if (c.win.fight?.move === 'raised') c.win.fight = { move: 'win', t: 0 };
      this.ceremony = null;
      const end = this.pendingEnd; this.pendingEnd = null; end?.();
    }
    void t;
  }

  /** leave the ring: the opponent goes back to the bench */
  stop(me: Chick | null) {
    if (this.ceremony) { this.coach.root.position.copy(this.coachHome); this.coach.root.rotation.y = this.coachRy; this.coach.fight = null; this.ceremony = null; }
    this.pendingEnd = null;
    if (this.opp) { this.opp.dispose(); this.opp = null; }
    this.fight = null; if (me) me.fight = null;
  }

  /** while the winner is being crowned: the point between them and the coach, for the camera */
  ceremonyMid() { const c = this.ceremony; if (!c || c.t < 1.0) return null; const a = c.win.root.position, b = this.coach.root.position; return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; }

  /** where the opponent stands (for facing it, and for footwork) */
  oppPos() { return this.opp ? this.opp.root.position : null; }

  update(t: number, dt: number, roomId: string | null, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number; chick: Chick } | null) {
    const inside = roomId === MUAY_HALL.id;
    this.hall.visible = inside; this.coach.root.visible = inside; for (const c of this.crowd) c.root.visible = inside;
    if (this.opp) this.opp.root.visible = inside;
    if (!inside) return;
    if (!this.ceremony) lookAtVisitor(this.coach, me, dt);
    this.coach.update(dt, t, fx, camDir);
    this.updateCeremony(dt, t, fx);
    for (const c of this.crowd) { c.update(dt, t, fx, camDir); if (this.fight && Math.random() < dt * 0.4) c.playEmote(Math.random() < 0.5 ? 'jump' : 'heart'); }
    for (const [k, b] of this.bags.entries()) b.rotation.z = Math.sin(t * 1.3 + k) * 0.03;
    if (me && !this.fight && Math.hypot(me.x - this.coach.root.position.x, me.z - this.coach.root.position.z) < 4 && t - this.greeted > 40) {
      this.greeted = t; this.coach.say(['想打一場嗎？走進紅色角就可以挑戰！', '下巴收好，看準對手出招的時機！', '對手舉手準備出招時，按「防守」就擋得住', '踢腿最痛，但動作比較慢喔', '找朋友來！一個站紅角、一個站藍角就能對打'][Math.floor(Math.random() * 5)]); this.coach.playEmote('wave');
    }
    const F = this.fight;
    if (!F || !this.opp || !me) return;
    this.opp.update(dt, t, fx, camDir);
    this.approach = Math.min(1, this.approach + dt * 1.1); // walk in to the middle after the bell
    if (F.over) return;
    F.t += dt; F.youCd = Math.max(0, F.youCd - dt);
    // the opponent: wait, wind up (you see it coming: a "!" over their head), then strike
    if (F.move === '') { F.next -= dt; if (F.next <= 0) { F.move = 'windup'; F.tele = 0.75 / F.f.speed + 0.15; fx.spawn('❗', '#ff5a4f', V(this.opp.root.position.x, 2.6, this.opp.root.position.z), V(0, 0.4, 0), 0.8, 0.8); this.opp.fight = { move: 'guard', t: 0 }; } }
    else if (F.move === 'windup') {
      F.tele -= dt;
      if (F.tele <= 0) {
        const kind = Math.random() < 0.35 ? 'kick' : Math.random() < 0.5 ? 'jab' : 'cross';
        this.opp.fight = { move: kind as 'kick' | 'jab' | 'cross', t: 0 };
        F.move = 'attack'; F.tele = 0.25;
      }
    } else if (F.move === 'attack') {
      F.tele -= dt;
      if (F.tele <= 0) {
        const p = me.chick.root.position;
        this.oppStep = 0.7;
        if (Math.hypot(p.x - this.opp.root.position.x, p.z - this.opp.root.position.z) > REACH + 0.25) {
          // you stepped back out of reach as it came
          fx.spawn('閃開了！', '#7ee7a0', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.3, 0.7); F.combo = 0;
        } else if (F.blocking) { fx.spawn('擋住！', '#7ec8ff', V(p.x, 2.4, p.z), V(0, 0.8, 0), 1.3, 0.7); F.you = Math.max(0, F.you - Math.round(F.f.power * 0.15)); this.onSound('block'); this.meKnock = 0.2; this.onShake(0.1); }
        else {
          const dmg = Math.round(F.f.power * (0.85 + Math.random() * 0.3)); F.you = Math.max(0, F.you - dmg); F.combo = 0;
          me.chick.fight = { move: 'hit', t: 0 }; this.meKnock = 0.55; this.onShake(0.45); this.onSound(this.opp.fight?.move === 'kick' ? 'kick' : 'punch');
          fx.spawn('💢', '#ff5a4f', V(p.x + 0.3, 1.8, p.z), V(0, 0.8, 0), 1.6, 0.6);
          fx.spawn(`-${dmg}`, '#ff5a4f', V(p.x + 0.3, 2.3, p.z), V(-0.3, 1.3, 0), 1.2, 0.9);
        }
        if (F.you <= 0) this.finish(false, me.chick);
        F.move = ''; F.next = (0.8 + Math.random() * 1.4) / F.f.speed;
      }
    }
    // footwork: steps in decay back, knockbacks push apart, the opponent circles and bounces
    this.meStep *= Math.exp(-dt * 7); this.oppStep *= Math.exp(-dt * 7); this.meKnock *= Math.exp(-dt * 6); this.oppKnock *= Math.exp(-dt * 6);
    if (F.move === '') this.oppSide += dt * F.f.speed * 0.9;
    const r = MUAY_RING, o = this.opp.root, mp = me.chick.root.position;
    // the opponent stalks you round the ring: closing to just inside reach, drifting sideways as
    // it waits, and pressing in once it has wound up a strike
    {
      let ux = this.oppX - mp.x, uz = this.oppZ - mp.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
      const want = F.move === 'windup' || F.move === 'attack' ? 1.95 : 2.25, side = Math.sin(this.oppSide) * 0.6;
      const tx = mp.x + ux * want - uz * side * 0.4, tz = mp.z + uz * want + ux * side * 0.4;
      const k = Math.min(1, dt * 1.6 * F.f.speed);
      const nb = inRing(this.oppX + (tx - this.oppX) * k, this.oppZ + (tz - this.oppZ) * k); this.oppX = nb.x; this.oppZ = nb.z;
      // footwork on top: lunging in to strike, knocked back when hit
      o.position.set(this.oppX - ux * this.oppStep * 0.5 + ux * this.oppKnock, r.h + Math.abs(Math.sin(t * 6)) * 0.04, this.oppZ - uz * this.oppStep * 0.5 + uz * this.oppKnock);
    }
    o.rotation.y = Math.atan2(mp.x - o.position.x, mp.z - o.position.z);
    if (F.move === 'windup' && Math.random() < dt * 2) this.opp.say(['看招！', '喝！', '接好了！'][Math.floor(Math.random() * 3)]);
    // settle back into guard after a move
    for (const c of [me.chick, this.opp]) if (c.fight && c.fight.move !== 'block' && c.fight.move !== 'guard' && c.fight.t > 0.6) c.fight = { move: 'guard', t: 0 };
  }
}
void INK;
