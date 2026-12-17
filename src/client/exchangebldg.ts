import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EXCH, EXCH_RY } from '../shared/constants';
import { INK, live, outline, toon } from './chick';
import { FONT } from './fx';
import { ledPanel } from './quoteboard';
import type { Colliders } from './world';

// 小雞證券交易所: a classical exchange on the lawn by the main road, built like the old stock
// exchanges: a two-storey stucco block on a rusticated stone plinth, its middle bay bowed out in a
// half-round front, the arched doors up curved steps between two columns, display windows either side
// and a curved LED screen above them. A ticker runs round the front between the floors. Arched windows
// with stone surrounds, keystones and flower boxes; pilasters with gilt capitals, quoins, a dentil
// cornice and a teal frieze; chick statues on the parapet corners. Over the bow an attic carries the
// name on a marquee of bulbs, a clock that keeps Taiwan time, and the golden egg with its wings. In
// front: the golden bull on a stepped plinth with spotlights set in the paving, the exchange's own
// flags, lanterns and flower beds. The hall inside is its own room (interiors.ts).

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const placed = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); return m; };
function tex(file: string, rx: number, ry: number) {
  const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** lettering on a board, drawn on a canvas */
function sign(lines: [string, number][], w: number, h: number, bg: string, fg: string) {
  const t = canvasTex(Math.round(w * 300), Math.round(h * 300), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let y = 0; const total = lines.reduce((a, [, s]) => a + s, 0);
    for (const [t2, s] of lines) { const lh = (ch * s) / total; g.font = `900 ${Math.round(lh * 0.68)}px ${FONT}`; g.fillText(t2, cw / 2, y + lh / 2, cw * 0.86); y += lh; }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
/** a chick's face, as on the flag and the marquee */
function chickFace(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = '#e8473f'; for (const [dx, dy, rr] of [[-0.2, -0.98, 0.2], [0.04, -1.06, 0.25], [0.27, -0.97, 0.18]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 7); g.fill(); }
  g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#6b4a2a'; g.lineWidth = r * 0.08; g.stroke();
  g.fillStyle = '#3b2a20'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.36, y - r * 0.05, r * 0.11, 0, 7); g.fill(); }
  g.fillStyle = '#ff9a4a'; g.beginPath(); g.moveTo(x - r * 0.15, y + r * 0.15); g.lineTo(x + r * 0.15, y + r * 0.15); g.lineTo(x, y + r * 0.36); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,140,160,.6)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * r * 0.58, y + r * 0.22, r * 0.14, r * 0.09, 0, 0, 7); g.fill(); }
}

// what changes with the time of day (see exchangeLights / exchangeClock)
const glassUp = live(new THREE.MeshBasicMaterial({ color: '#e2cfa6' }));
let glassIn: THREE.MeshBasicMaterial | null = null;
const bulbM = live(new THREE.MeshBasicMaterial({ color: '#fff3c9' }));
const lanternM = live(new THREE.MeshBasicMaterial({ color: '#fff1cf' }));
const spotM = live(new THREE.MeshBasicMaterial({ color: '#fff6dc' }));
const beams: THREE.MeshBasicMaterial[] = [];
/** the golden bull: bright polished gold, glowing under its spotlights at night */
const bullM = live(new THREE.MeshPhongMaterial({ color: '#f7c94c', shininess: 130, specular: '#fffbe6', emissive: '#6e4c08' }));
/** the golden egg, floodlit at night */
const eggM = live(new THREE.MeshPhongMaterial({ color: '#e6b53c', shininess: 120, specular: '#fff6d0', emissive: '#3a2600' }));
let hands: { hr: THREE.Object3D; mn: THREE.Object3D } | null = null;
/** the windows light up warm, the marquee bulbs and the lanterns glow and the spotlights shine at night */
export function exchangeLights(night: number) {
  glassUp.color.set('#e2cfa6').lerp(new THREE.Color('#ffd27e'), night);
  glassIn?.color.set('#efe6d6').lerp(new THREE.Color('#ffffff'), night);
  bulbM.color.set('#f6e6b8').lerp(new THREE.Color('#fff0a0'), night);
  lanternM.color.set('#fff1cf').lerp(new THREE.Color('#ffc45e'), night);
  spotM.color.set('#e8e2d4').lerp(new THREE.Color('#fff6dc'), night);
  for (const m of beams) m.opacity = night * 0.11; // (a soft haze, not a solid cone)
  eggM.emissive.set('#3a2600').lerp(new THREE.Color('#9a6c12'), night);
  bullM.emissive.set('#6e4c08').lerp(new THREE.Color('#b8800e'), night);
}
/** the clock on the attic keeps Taiwan time */
export function exchangeClock(now: number) {
  if (!hands) return;
  const h = (((now / 3600 + 8) % 12) + 12) % 12, m = (now / 60) % 60;
  hands.hr.rotation.z = -(h / 12) * Math.PI * 2; hands.mn.rotation.z = -(m / 60) * Math.PI * 2;
}

export function buildExchange(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const b = new THREE.Group(); b.position.set(EXCH.x, 0, EXCH.z); b.rotation.y = EXCH_RY; scene.add(b);
  const { w: W, d: D } = EXCH;
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, p: THREE.Object3D = b) => { o.position.set(x, y, z); p.add(o); return o; };
  const M = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = b) => put(new THREE.Mesh(geo, m), x, y, z, p);
  // the materials: cream stucco, warm sandstone trim, a darker rusticated plinth, gilt, a teal frieze
  const stucco = new THREE.MeshLambertMaterial({ map: tex('tex-plaster', 4, 3), color: '#ffdcae' });
  const stone = new THREE.MeshLambertMaterial({ color: '#f1e4c6' });
  const rust = new THREE.MeshLambertMaterial({ map: tex('tex-stone', 6, 1), color: '#f0e2c4' });
  const trim = toon('#fbf4e4'), cream = toon('#f3e6cc');
  const gold = new THREE.MeshPhongMaterial({ color: '#d9ab3c', shininess: 95, specular: '#fff3c4' });
  const bronze = new THREE.MeshPhongMaterial({ color: '#7a5a34', shininess: 60 });
  const wood = toon('#7a4a2c'), darkWood = toon('#5a3520'), iron = toon('#2f3136'), dark = toon('#1f2430');
  const friezeTex = canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#8fc4c2'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6edd6'; g.fillRect(0, 4, w, 4); g.fillRect(0, h - 8, w, 4);
    g.strokeStyle = '#f6edd6'; g.lineWidth = 5;
    for (let k = 0; k < 4; k++) { // a rosette, and a swag to the next, in cream relief
      const x = 64 + k * 128; g.fillStyle = '#f6edd6'; g.beginPath(); g.arc(x, h / 2, 13, 0, 7); g.fill(); g.fillStyle = '#d9c9a4'; g.beginPath(); g.arc(x, h / 2, 6, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x + 18, h / 2 - 6); g.quadraticCurveTo(x + 64, h / 2 + 18, x + 110, h / 2 - 6); g.stroke();
    }
  });
  /** the frieze, its pattern repeated to suit a run `len` long */
  const frieze = (len: number) => { const t = friezeTex.clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(len / 2.2)), 1); t.needsUpdate = true; return new THREE.MeshLambertMaterial({ map: t }); };
  // the lit hall seen through the ground-floor glass: warm walls, screens, the counter and chicks
  const inTex = canvasTex(512, 384, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffeec8'); gr.addColorStop(1, '#f3c47a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(160,110,60,.35)'; for (const x of [40, 230, 420]) g.fillRect(x, 50, 20, h);
    g.fillStyle = '#1d2a36'; g.fillRect(80, 70, 130, 70); g.fillRect(270, 70, 170, 70);
    g.lineWidth = 3; g.strokeStyle = '#4cd964'; g.beginPath(); for (let i = 0; i < 12; i++) g.lineTo(90 + i * 10, 125 - i * 4 - (i % 3) * 5); g.stroke();
    g.strokeStyle = '#ff5a4a'; g.beginPath(); for (let i = 0; i < 15; i++) g.lineTo(280 + i * 10, 95 + Math.sin(i) * 12 + i); g.stroke();
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(256, 24, 20, 0, 7); g.fill();
    g.fillStyle = '#8a5a34'; g.fillRect(0, h * 0.68, w, h * 0.32); g.fillStyle = '#6b4226'; g.fillRect(0, h * 0.68, w, 8);
    for (const [x, y, r] of [[120, 238, 34], [250, 230, 38], [390, 240, 32], [190, 300, 30]]) {
      g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#e8473f'; g.beginPath(); g.arc(x, y - r, r * 0.25, 0, 7); g.fill();
      g.fillStyle = '#3b2a20'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * 0.35, y - r * 0.1, r * 0.09, 0, 7); g.fill(); }
    }
  });
  glassIn = live(new THREE.MeshBasicMaterial({ map: inTex, color: '#efe6d6' }));

  // the heights: plinth, ground floor, the ticker band, the upper floor, the cornice, frieze, parapet
  const P0 = 0.5, F1 = 4.3, B1 = 4.95, F2 = 8.2, CO = 8.5, FR = 9.0, PA = 9.15;
  // the bow: a half-round front of radius R round (0, ZC), meeting the wings' fronts (WF) at x = ±XB
  const R = 4.0, ZC = 1.0, WF = 3.9, PHI = Math.acos((WF - ZC) / R), XB = R * Math.sin(PHI), BL = R * PHI;
  const onBow = (s: number, rad = R) => { const a = s / R; return { x: rad * Math.sin(a), z: ZC + rad * Math.cos(a), a }; };
  /** a slab of the bow: a slice of a cylinder of radius r0 round the bow's centre, `h` high from `y` */
  const arcSlab = (r0: number, h: number, y: number, m: THREE.Material, span = PHI, open = false) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0, h, 48, 1, open, -span, span * 2), m); c.position.set(0, y + h / 2, ZC); b.add(c); return c;
  };
  const onWall = (o: THREE.Object3D, s: number, y: number, out = 0.02) => { const p = onBow(s, R + out); o.position.set(p.x, y, p.z); o.rotation.y = p.a; b.add(o); return o; };

  // ---- the body: the wings in one block behind, on the rusticated plinth; the bow in front ----
  const bodyD = WF + D / 2, bz = (WF - D / 2) / 2;
  M(box(W, FR, bodyD), stucco, 0, FR / 2, bz);
  M(box(W + 0.24, P0, bodyD + 0.24), rust, 0, P0 / 2, bz);
  for (let k = 1; k < 3; k++) M(box(W + 0.26, 0.03, bodyD + 0.26), toon('#a8966f'), 0, (k * P0) / 3, bz); // the plinth's joints
  M(box(W + 0.1, 0.16, bodyD + 0.1), stone, 0, F1 + 0.02, bz); // a string course at the first floor
  M(box(W - 0.5, 0.02, bodyD - 0.5), toon('#8d9196'), 0, FR + 0.01, bz); // the flat roof behind the parapet
  arcSlab(R, FR, 0, stucco);
  arcSlab(R + 0.12, P0, 0, rust);
  arcSlab(R + 0.05, 0.16, F1 - 0.06, stone);

  // ---- the cornice with its dentils, the teal frieze and the parapet cap, round the wings and the bow ----
  const dents: THREE.Matrix4[] = [];
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-W / 2, -XB] : [XB, W / 2], w = x1 - x0, cx = (x0 + x1) / 2;
    M(box(w, 0.14, 0.42), stone, cx, CO - 0.07, WF + 0.12); M(box(w, 0.12, 0.3), stone, cx, CO - 0.2, WF + 0.06);
    for (let x = x0 + 0.12; x < x1 - 0.05; x += 0.22) dents.push(new THREE.Matrix4().makeTranslation(x, CO - 0.32, WF + 0.04));
    M(box(w, FR - CO, 0.06), frieze(w), cx, (CO + FR) / 2, WF + 0.03);
    M(box(w + 0.1, PA - FR, 0.36), stone, cx, (FR + PA) / 2, WF + 0.06);
    const sx = (s * W) / 2; // and along the sides
    M(box(0.42, 0.14, bodyD + 0.3), stone, sx + s * 0.12, CO - 0.07, bz); M(box(0.3, 0.12, bodyD + 0.2), stone, sx + s * 0.06, CO - 0.2, bz);
    M(box(0.06, FR - CO, bodyD), frieze(bodyD), sx + s * 0.03, (CO + FR) / 2, bz);
    M(box(0.36, PA - FR, bodyD + 0.3), stone, sx + s * 0.06, (FR + PA) / 2, bz);
  }
  M(box(W + 0.4, 0.14, 0.42), stone, 0, CO - 0.07, -D / 2 - 0.12); M(box(W + 0.4, PA - CO, 0.3), stone, 0, (CO + PA) / 2, -D / 2 - 0.06);
  { const dm = new THREE.InstancedMesh(box(0.1, 0.12, 0.08), cream, dents.length + 40); dents.forEach((m, i) => dm.setMatrixAt(i, m)); let n = dents.length;
    for (let s = -BL + 0.12; s < BL - 0.05; s += 0.22) { const p = onBow(s, R + 0.04); dm.setMatrixAt(n++, new THREE.Matrix4().compose(V(p.x, CO - 0.32, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.a), V(1, 1, 1))); }
    dm.count = n; b.add(dm); }
  arcSlab(R + 0.3, 0.14, CO - 0.14, stone); arcSlab(R + 0.18, 0.12, CO - 0.26, stone);
  arcSlab(R + 0.04, FR - CO, CO, frieze(BL * 2), PHI, true);
  arcSlab(R + 0.2, PA - FR, FR, stone);

  const bays0 = XB + 1.45, bays1 = W / 2 - 1.45;
  // ---- pilasters with gilt capitals where the wings meet the bow; quoins up the corners ----
  const pilaster = (x: number, zf: number, y0: number, y1: number) => {
    const p = new THREE.Group(); p.position.set(x, 0, zf); b.add(p);
    M(box(0.46, 0.18, 0.2), stone, 0, y0 + 0.09, 0.1, p);
    M(box(0.36, y1 - y0 - 0.4, 0.14), stone, 0, (y0 + y1) / 2, 0.07, p);
    for (let k = 0; k < 3; k++) M(box(0.04, y1 - y0 - 0.6, 0.02), toon('#dccaa4'), -0.1 + k * 0.1, (y0 + y1) / 2, 0.15, p); // its flutes
    M(box(0.46, 0.08, 0.2), gold, 0, y1 - 0.18, 0.1, p); M(box(0.52, 0.1, 0.24), gold, 0, y1 - 0.07, 0.12, p);
    for (const s of [-1, 1]) M(new THREE.TorusGeometry(0.05, 0.02, 6, 12), gold, s * 0.2, y1 - 0.12, 0.23, p); // the volutes
  };
  for (const s of [-1, 1]) for (const [y0, y1] of [[P0, F1 - 0.08], [B1, F2]]) { pilaster(s * (XB + 0.3), WF, y0, y1); pilaster((s * (bays0 + bays1)) / 2, WF, y0, y1); }
  { const qm = new THREE.InstancedMesh(box(0.5, 0.34, 0.5), stone, 4 * 24), m4 = new THREE.Matrix4(); let n = 0;
    for (const sx of [-1, 1]) for (const z of [WF - 0.22, -D / 2 + 0.22]) for (let k = 0; k < 24; k++) {
      const y = P0 + 0.2 + k * 0.38; if (y > CO - 0.35) break; const big = k % 2 ? 1 : 1.2;
      m4.compose(V(sx * (W / 2 - 0.2), y, z), new THREE.Quaternion(), V(big * 0.92, 1, big * 0.92)); qm.setMatrixAt(n++, m4);
    }
    qm.count = n; b.add(qm); }

  // ---- arched windows: a stone surround with a keystone, a cream frame, glazing bars and a fanlight,
  // a sill, and (in front) a flower box on brackets ----
  const flowerCols = ['#ff8fb1', '#ffffff', '#ffd84a', '#ff6b6b', '#c59bff'];
  const arched = (w: number, h: number, m: THREE.Material, flowers: boolean, bars = 3) => {
    const g = new THREE.Group(), t = 0.07;
    M(new THREE.PlaneGeometry(w, h), m, 0, h / 2, 0.01, g);
    M(new THREE.CircleGeometry(w / 2, 24, 0, Math.PI), glassUp, 0, h, 0.01, g);
    for (const s of [-1, 1]) M(box(t, h, 0.2), trim, s * (w / 2 + t / 2), h / 2, 0.0, g);
    M(new THREE.TorusGeometry(w / 2 + t / 2, t / 2, 6, 24, Math.PI), trim, 0, h, 0.04, g).scale.set(1, 1, 2.6);
    M(box(w, 0.05, 0.06), trim, 0, h, 0.04, g); // the transom
    for (let k = 1; k < bars; k++) M(box(0.035, h, 0.04), trim, -w / 2 + (k * w) / bars, h / 2, 0.04, g);
    M(box(w, 0.035, 0.04), trim, 0, h * 0.5, 0.04, g);
    for (const a of [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) { const r2 = M(box(0.03, w / 2, 0.035), trim, (Math.cos(a) * w) / 4, h + (Math.sin(a) * w) / 4, 0.04, g); r2.rotation.z = a - Math.PI / 2; }
    M(new THREE.TorusGeometry(w / 2 + 0.2, 0.1, 6, 24, Math.PI), stone, 0, h, 0.04, g).scale.set(1, 1, 1.4);
    for (const s of [-1, 1]) M(box(0.16, h, 0.14), stone, s * (w / 2 + 0.2), h / 2, 0.03, g);
    M(box(0.24, 0.34, 0.18), stone, 0, h + w / 2 + 0.2, 0.06, g);
    M(box(0.18, 0.05, 0.2), gold, 0, h + w / 2 + 0.36, 0.06, g);
    M(box(w + 0.5, 0.08, 0.26), stone, 0, -0.04, 0.1, g); // the sill
    if (flowers) {
      for (const s of [-1, 1]) M(box(0.06, 0.16, 0.2), darkWood, s * (w / 2 - 0.05), -0.2, 0.2, g); // the brackets
      M(new RoundedBoxGeometry(w + 0.2, 0.22, 0.26, 2, 0.03), wood, 0, -0.17, 0.27, g);
      M(box(w + 0.1, 0.02, 0.2), toon('#4a3020'), 0, -0.05, 0.27, g);
      const n = Math.round(w * 6);
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + ((k + 0.5) * w) / n;
        const lf = M(new THREE.SphereGeometry(0.085, 8, 6), toon(k % 2 ? '#4f9a45' : '#62ad55'), x, (k % 3) * 0.02, 0.27 + (((k * 7) % 3) - 1) * 0.04, g); lf.scale.set(1.1, 0.8, 1);
        M(new THREE.SphereGeometry(0.035, 8, 6), toon(flowerCols[k % flowerCols.length]), x + 0.02, 0.07 + (k % 2) * 0.03, 0.31, g);
      }
    }
    return g;
  };
  // two bays on each wing, a pilaster between them
  const bays = [XB + 1.45, W / 2 - 1.45];
  for (const s of [-1, 1]) for (const x of bays) {
    put(arched(1.2, 1.8, glassIn, true, 3), s * x, P0 + 0.6, WF);
    put(arched(1.1, 1.6, glassUp, true, 3), s * x, B1 + 0.6, WF);
  }
  // the sides: two arched windows a floor and one more upstairs at the back; the left side's fire exit
  for (const s of [-1, 1]) {
    for (const z of [-0.6, 2.0]) for (const [y, w, h, m] of [[P0 + 0.6, 1.3, 1.8, glassIn], [B1 + 0.6, 1.2, 1.6, glassUp]] as const) {
      const wn = arched(w, h, m, true, 3); wn.rotation.y = (s * Math.PI) / 2; put(wn, (s * W) / 2, y, z);
    }
    const wn = arched(1.2, 1.6, glassUp, false, 3); wn.rotation.y = (s * Math.PI) / 2; put(wn, (s * W) / 2, B1 + 0.6, -3.1);
  }
  { const x = -W / 2, z = -3.1;
    M(box(0.06, 2.2, 1.0), toon('#6f7f73'), x - 0.03, P0 + 1.1, z); M(box(0.04, 2.3, 1.14), stone, x - 0.01, P0 + 1.13, z);
    M(box(0.05, 0.05, 0.5), iron, x - 0.09, P0 + 1.0, z + 0.2);
    M(box(0.8, 0.08, 1.4), stone, x - 0.4, P0 + 2.45, z);
    const ex = sign([['安全門 EXIT', 1]], 0.7, 0.22, '#1f9a55', '#ffffff'); ex.rotation.y = -Math.PI / 2; put(ex, x - 0.07, P0 + 2.72, z);
    for (let k = 0; k < 2; k++) M(box(0.9 - k * 0.3, P0 / 2, 1.2), rust, x - 0.45 + k * 0.15, P0 / 4 + (k * P0) / 2, z); }
  // the back: sash windows in their frames, a service door up two steps, air-conditioners on brackets
  for (const x of [-6.2, -3.4, -0.6, 2.2]) for (const y of [P0 + 0.9, B1 + 0.6]) {
    const bzf = -D / 2;
    M(new THREE.PlaneGeometry(1.1, 1.6), glassUp, x, y + 0.8, bzf - 0.012).rotation.y = Math.PI;
    for (const [fx, fy, fw, fh] of [[x, y, 1.26, 0.08], [x, y + 1.6, 1.26, 0.08], [x - 0.59, y + 0.8, 0.08, 1.6], [x + 0.59, y + 0.8, 0.08, 1.6], [x, y + 0.8, 1.1, 0.05]] as const) M(box(fw, fh, 0.1), trim, fx, fy, bzf - 0.02);
    M(box(1.4, 0.08, 0.22), stone, x, y - 0.06, bzf - 0.1);
  }
  M(box(1.0, 2.1, 0.06), toon('#6f7f73'), 5.6, P0 + 1.05, -D / 2 - 0.03); M(box(1.16, 2.2, 0.04), stone, 5.6, P0 + 1.1, -D / 2 - 0.01);
  for (let k = 0; k < 2; k++) M(box(1.3, P0 / 2, 0.9 - k * 0.3), rust, 5.6, P0 / 4 + (k * P0) / 2, -D / 2 - 0.45 + k * 0.15);
  for (const x of [-6.2, -3.4]) {
    M(new RoundedBoxGeometry(0.9, 0.6, 0.38, 2, 0.04), toon('#eef0f2'), x, B1 + 2.95, -D / 2 - 0.21);
    const fn = M(new THREE.CircleGeometry(0.2, 16), toon('#5a5f68'), x - 0.12, B1 + 2.95, -D / 2 - 0.405); fn.rotation.y = Math.PI;
    for (const bx of [-0.3, 0.3]) M(box(0.04, 0.04, 0.42), iron, x + bx, B1 + 2.63, -D / 2 - 0.2);
  }

  // ---- the bow's front: the arched doors between two columns, display windows either side ----
  function lantern(p: THREE.Object3D, post = false) {
    if (!post) { M(box(0.12, 0.2, 0.04), iron, 0, 0, 0.02, p); M(box(0.04, 0.04, 0.34), iron, 0, 0.02, 0.2, p); }
    const l = new THREE.Group(); l.position.set(0, post ? 0 : -0.06, post ? 0 : 0.36); p.add(l);
    M(new THREE.CylinderGeometry(0.06, 0.08, 0.04, 8), iron, 0, post ? 0.02 : -0.2, 0, l);
    M(new THREE.CylinderGeometry(0.09, 0.07, 0.28, 8), lanternM, 0, post ? 0.18 : -0.04, 0, l);
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4; M(box(0.015, 0.3, 0.015), iron, Math.cos(a) * 0.085, post ? 0.18 : -0.04, Math.sin(a) * 0.085, l); }
    M(new THREE.ConeGeometry(0.13, 0.14, 8), iron, 0, post ? 0.39 : 0.17, 0, l); M(new THREE.SphereGeometry(0.025, 8, 6), gold, 0, post ? 0.48 : 0.26, 0, l);
  }
  const column = (s: number, y0: number, y1: number) => {
    const p = onBow(s, R + 0.3), c = new THREE.Group(); c.position.set(p.x, 0, p.z); c.rotation.y = p.a; b.add(c);
    M(box(0.48, 0.16, 0.48), stone, 0, y0 + 0.08, 0, c); M(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18), stone, 0, y0 + 0.21, 0, c);
    M(new THREE.CylinderGeometry(0.17, 0.2, y1 - y0 - 0.55, 18), stone, 0, (y0 + y1) / 2, 0, c);
    M(new THREE.CylinderGeometry(0.25, 0.18, 0.16, 18), gold, 0, y1 - 0.2, 0, c); M(box(0.52, 0.1, 0.52), gold, 0, y1 - 0.06, 0, c);
    M(box(0.14, 0.16, 0.2), stucco, 0, y1 - 0.4, -0.25, c); // tied back to the wall
    const ln = new THREE.Group(); ln.position.set(0, 2.35, 0.2); c.add(ln); lantern(ln); // a lantern on its face
  };
  for (const s of [-1, 1]) column(s * 1.5, P0, F1 - 0.08);
  { const dg = new THREE.Group(), dw = 1.7, dh = 2.3;
    M(new THREE.PlaneGeometry(dw + 0.3, dh + 0.3), darkWood, 0, (dh + 0.3) / 2, -0.02, dg); // the reveal behind the leaves
    for (const s of [-1, 1]) {
      const lf = new THREE.Group(); lf.position.set((s * dw) / 4, 0, 0.04); dg.add(lf);
      M(box(dw / 2 - 0.04, dh, 0.08), wood, 0, dh / 2, 0, lf);
      M(new THREE.PlaneGeometry(dw / 2 - 0.24, dh - 0.5), glassIn, 0, dh / 2 + 0.08, 0.045, lf);
      M(box(0.04, 0.6, 0.04), gold, -s * (dw / 4 - 0.16), 1.15, 0.1, lf);
      for (const y of [0.9, 1.4]) M(box(0.04, 0.04, 0.08), gold, -s * (dw / 4 - 0.16), y, 0.07, lf);
      M(box(dw / 2 - 0.12, 0.2, 0.02), bronze, 0, 0.16, 0.05, lf); // the kick plate
    }
    M(new THREE.CircleGeometry(dw / 2, 24, 0, Math.PI), glassUp, 0, dh, 0.02, dg);
    for (const a of [Math.PI / 6, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, (5 * Math.PI) / 6]) { const r2 = M(box(0.03, dw / 2, 0.04), wood, (Math.cos(a) * dw) / 4, dh + (Math.sin(a) * dw) / 4, 0.04, dg); r2.rotation.z = a - Math.PI / 2; }
    M(new THREE.TorusGeometry(dw / 2 + 0.06, 0.07, 6, 24, Math.PI), wood, 0, dh, 0.05, dg);
    M(box(dw + 0.1, 0.08, 0.1), wood, 0, dh, 0.05, dg);
    for (const s of [-1, 1]) M(box(0.12, dh, 0.16), wood, s * (dw / 2 + 0.06), dh / 2, 0.04, dg);
    M(new THREE.TorusGeometry(dw / 2 + 0.28, 0.13, 6, 24, Math.PI), stone, 0, dh, 0.05, dg).scale.set(1, 1, 1.6);
    for (const s of [-1, 1]) M(box(0.22, dh, 0.22), stone, s * (dw / 2 + 0.28), dh / 2, 0.06, dg);
    M(box(0.3, 0.4, 0.24), stone, 0, dh + dw / 2 + 0.3, 0.08, dg); M(box(0.22, 0.06, 0.26), gold, 0, dh + dw / 2 + 0.52, 0.08, dg);
    onWall(dg, 0, P0, 0.06);
  }
  for (const s of [-1, 1]) {
    const wg = new THREE.Group(), ww = 0.9, wh = 2.2;
    M(new THREE.PlaneGeometry(ww, wh), glassIn, 0, wh / 2, 0.01, wg);
    M(new THREE.CircleGeometry(ww / 2, 20, 0, Math.PI), glassUp, 0, wh, 0.01, wg);
    for (const x of [-ww / 2, 0, ww / 2]) M(box(0.06, wh, 0.2), wood, x, wh / 2, 0, wg);
    M(new THREE.TorusGeometry(ww / 2, 0.035, 6, 20, Math.PI), wood, 0, wh, 0.04, wg).scale.set(1, 1, 2.6);
    for (const y of [0, wh * 0.72, wh]) M(box(ww, 0.06, 0.18), wood, 0, y, 0.0, wg);
    M(box(ww + 0.4, 0.08, 0.3), stone, 0, -0.04, 0.12, wg);
    M(new THREE.TorusGeometry(ww / 2 + 0.16, 0.08, 6, 20, Math.PI), stone, 0, wh, 0.04, wg).scale.set(1, 1, 1.4);
    for (const x of [-1, 1]) M(box(0.12, wh, 0.12), stone, x * (ww / 2 + 0.16), wh / 2, 0.03, wg);
    onWall(wg, s * 2.35, P0 + 0.7, 0.04);
  }
  // upstairs on the bow: the curved LED screen in a dark frame, a small arched window either side
  { const SW = 3.2, span = SW / R, h = 2.15, y = B1 + 0.5;
    const fr = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.12, R + 0.12, h + 0.26, 40, 1, false, -(span / 2 + 0.05), span + 0.1), dark);
    fr.position.set(0, y + h / 2, ZC); b.add(fr);
    const scr = ledPanel('promo', SW, h, 150);
    scr.geometry.dispose(); (scr as THREE.Mesh).geometry = new THREE.CylinderGeometry(R + 0.135, R + 0.135, h, 40, 1, true, -span / 2, span);
    scr.position.set(0, y + h / 2, ZC); b.add(scr);
    for (const s of [-1, 1]) onWall(arched(0.7, 1.6, glassUp, true, 2), s * 2.45, B1 + 0.6, 0.03);
  }
  // the ticker: a dark band round the front between the floors, its LED along the wings and the bow
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-W / 2 + 0.1, -XB] : [XB, W / 2 - 0.1], w = x1 - x0;
    M(box(w, 0.6, 0.18), dark, (x0 + x1) / 2, (F1 + B1) / 2 + 0.03, WF + 0.09);
    put(ledPanel('ticker', w - 0.1, 0.42, 200), (x0 + x1) / 2, (F1 + B1) / 2 + 0.03, WF + 0.185);
  }
  { arcSlab(R + 0.16, 0.6, (F1 + B1) / 2 + 0.03 - 0.3, dark);
    const tk = ledPanel('ticker', BL * 2, 0.42, 200);
    tk.geometry.dispose(); (tk as THREE.Mesh).geometry = new THREE.CylinderGeometry(R + 0.175, R + 0.175, 0.42, 48, 1, true, -PHI, PHI * 2);
    tk.position.set(0, (F1 + B1) / 2 + 0.03, ZC); b.add(tk); }

  // ---- the attic over the bow: the marquee with the name, the clock, the golden egg and its wings ----
  const AS = 0.66, AT = 10.45;
  arcSlab(R - 0.15, AT - PA, PA, stucco, AS);
  arcSlab(R - 0.12, 0.36, AT - 0.5, frieze(R * AS * 2), AS, true);
  arcSlab(R + 0.02, 0.16, AT, stone, AS + 0.02);
  { const span = 4.4 / R, h = 1.0, y0 = PA + 0.08, rr = R + 0.02;
    const back = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h + 0.22, 40, 1, false, -(span / 2 + 0.04), span + 0.08), gold); back.position.set(0, y0 + h / 2, ZC); b.add(back);
    const face = canvasTex(1600, 380, (g, w, hh) => {
      const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#8a5428'); gr.addColorStop(1, '#5e3416'); g.fillStyle = gr; g.fillRect(0, 0, w, hh);
      g.strokeStyle = '#f2c75c'; g.lineWidth = 10; g.strokeRect(26, 26, w - 52, hh - 52);
      chickFace(g, 140, hh / 2 + 18, 80); chickFace(g, w - 140, hh / 2 + 18, 80);
      g.fillStyle = '#fff4d8'; g.font = `900 180px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(255,200,80,.7)'; g.shadowBlur = 18; g.fillText('小雞證券交易所', w / 2, hh / 2 + 8, w - 440);
    });
    const fc = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.1, rr + 0.1, h, 40, 1, true, -span / 2, span), live(new THREE.MeshBasicMaterial({ map: face }))); fc.position.set(0, y0 + h / 2, ZC); b.add(fc);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 8, 6), bulbM, 120), m4 = new THREE.Matrix4(); let n = 0;
    const bulb = (a: number, y: number) => { m4.makeTranslation((rr + 0.14) * Math.sin(a), y, ZC + (rr + 0.14) * Math.cos(a)); bulbs.setMatrixAt(n++, m4); };
    for (let k = 0; k <= 26; k++) for (const y of [y0 - 0.05, y0 + h + 0.05]) bulb(-span / 2 + (k * span) / 26, y);
    for (const a of [-span / 2 - 0.02, span / 2 + 0.02]) for (let k = 1; k < 6; k++) bulb(a, y0 - 0.05 + (k * (h + 0.1)) / 6);
    bulbs.count = n; b.add(bulbs); }
  // the clock: a round-topped pediment on the attic, a white face with roman numerals in a gilt ring
  const CZ = ZC + R - 0.75;
  { const pg = new THREE.Group(); pg.position.set(0, AT + 0.16, CZ); b.add(pg);
    M(box(1.9, 1.0, 1.0), stucco, 0, 0.5, 0, pg);
    const top = M(new THREE.CylinderGeometry(0.95, 0.95, 1.0, 32, 1, false, Math.PI / 2, Math.PI), stucco, 0, 1.0, 0, pg); top.rotation.x = Math.PI / 2;
    M(new THREE.TorusGeometry(0.95, 0.06, 8, 32, Math.PI), stone, 0, 1.0, 0.5, pg);
    M(box(2.05, 0.12, 1.1), stone, 0, 0.06, 0, pg);
    M(new THREE.TorusGeometry(0.6, 0.07, 10, 36), gold, 0, 0.95, 0.52, pg);
    const faceT = canvasTex(512, 512, (g, w) => {
      g.fillStyle = '#fbf6ea'; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill();
      g.fillStyle = '#3b2a20'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 50px Georgia, serif';
      ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, k) => { const a = (k / 12) * Math.PI * 2; g.fillText(t, w / 2 + Math.sin(a) * 192, w / 2 - Math.cos(a) * 192); });
      for (let k = 0; k < 60; k++) { const a = (k / 60) * Math.PI * 2, s = k % 5 ? 4 : 9; g.fillRect(w / 2 + Math.sin(a) * 238 - s / 2, w / 2 - Math.cos(a) * 238 - s / 2, s, s); }
    });
    M(new THREE.CircleGeometry(0.56, 40), new THREE.MeshBasicMaterial({ map: faceT }), 0, 0.95, 0.51, pg);
    const hr = new THREE.Group(), mn = new THREE.Group(); hr.position.set(0, 0.95, 0.525); mn.position.set(0, 0.95, 0.535); pg.add(hr, mn);
    M(box(0.05, 0.28, 0.008), INK, 0, 0.12, 0, hr); M(box(0.035, 0.42, 0.008), INK, 0, 0.18, 0, mn);
    M(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), gold, 0, 0.95, 0.54, pg).rotation.x = Math.PI / 2;
    hands = { hr, mn };
    // the golden egg on a gilt base, a wing either side of it
    const eggY = 1.95;
    M(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 24), gold, 0, eggY + 0.07, 0, pg);
    const prof: THREE.Vector2[] = []; for (let k = 0; k <= 24; k++) { const t = (k / 24) * Math.PI, y = -Math.cos(t); prof.push(new THREE.Vector2(Math.max(0.001, Math.sin(t) * (1 - 0.18 * y) * 0.62), (y + 1) * 0.85)); }
    M(new THREE.LatheGeometry(prof, 32), eggM, 0, eggY + 0.1, 0, pg);
    const ws = new THREE.Shape(); // a wing: a curved leading edge and rounded feather tips
    ws.moveTo(0, 0); ws.bezierCurveTo(0.2, 0.55, 0.65, 0.95, 1.15, 1.05);
    ws.quadraticCurveTo(1.25, 0.85, 1.05, 0.78); ws.quadraticCurveTo(1.12, 0.55, 0.9, 0.5); ws.quadraticCurveTo(0.95, 0.28, 0.7, 0.25);
    ws.quadraticCurveTo(0.6, 0.02, 0.35, 0.05); ws.quadraticCurveTo(0.15, -0.08, 0, 0);
    const wingGeo = new THREE.ExtrudeGeometry(ws, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 });
    for (const s of [-1, 1]) {
      const wg2 = new THREE.Mesh(wingGeo, toon('#fbf4e4')); wg2.position.set(s * 0.3, eggY + 0.5, -0.06); wg2.scale.set(s, 1, 1); wg2.rotation.y = -s * 0.25; pg.add(outline(wg2, 1.02));
      for (let k = 0; k < 3; k++) { const fl = M(box(0.42 - k * 0.08, 0.025, 0.02), toon('#e3d8c0'), 0.62 + k * 0.1, 0.42 + k * 0.2, 0.135, wg2); fl.rotation.z = 0.55 + k * 0.12; }
    }
  }
  // the chick statues sitting on the parapet's corners, looking out
  const statue = (x: number, z: number, ry: number) => {
    const c = new THREE.Group(); c.position.set(x, FR, z); c.rotation.y = ry; b.add(c);
    M(new RoundedBoxGeometry(0.72, 0.3, 0.62, 2, 0.03), stone, 0, 0.15, 0, c);
    const k = new THREE.Group(); k.position.y = 0.15; c.add(k);
    const body = M(new THREE.SphereGeometry(0.34, 20, 14), toon('#ffd84a'), 0, 0.44, 0, k); body.scale.set(1, 0.92, 0.95); outline(body, 1.04);
    for (const s of [-1, 1]) { const wgn = M(new THREE.SphereGeometry(0.13, 12, 8), toon('#f2c43a'), s * 0.3, 0.42, -0.02, k); wgn.scale.set(0.45, 0.9, 0.9); wgn.rotation.z = s * 0.4; }
    for (const s of [-1, 1]) { M(new THREE.SphereGeometry(0.035, 8, 6), INK, s * 0.12, 0.52, 0.3, k); const ch = M(new THREE.SphereGeometry(0.045, 8, 6), toon('#ff9bb0'), s * 0.2, 0.44, 0.27, k); ch.scale.set(1, 0.6, 0.4); }
    const bk = M(new THREE.ConeGeometry(0.06, 0.1, 10), toon('#ff9a4a'), 0, 0.45, 0.35, k); bk.rotation.x = Math.PI / 2;
    for (const [dx, dy, r] of [[-0.06, 0.8, 0.06], [0.02, 0.84, 0.075], [0.09, 0.79, 0.055]]) M(new THREE.SphereGeometry(r, 10, 8), toon('#e8473f'), dx, dy, 0.02, k);
    for (const s of [-1, 1]) { const ft = M(new THREE.SphereGeometry(0.06, 8, 6), toon('#ff9a4a'), s * 0.12, 0.13, 0.24, k); ft.scale.set(1, 0.4, 1.4); }
  };
  for (const s of [-1, 1]) statue(s * (W / 2 - 0.4), WF - 0.12, s * 0.3);

  // ---- the forecourt: curved steps up to the doors, flower beds along the wings, lanterns ----
  const SS = 0.5;
  for (const [rr, h] of [[R + 0.5, P0 * 0.66], [R + 0.85, P0 * 0.33]] as const) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, h, 40, 1, false, -SS, SS * 2), stone); st.position.set(0, h / 2, ZC); b.add(st);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.015, rr + 0.015, 0.03, 40, 1, true, -SS, SS * 2), toon('#cdbb98')); nose.position.set(0, h - 0.015, ZC); b.add(nose);
  }
  const posts: THREE.Object3D[] = [];
  for (const s of [-1, 1]) { // the cheek walls at the steps' ends, each with a lantern on a post
    const p = onBow(s * SS * R * 1.04, R + 0.45), cw = M(box(0.34, P0 + 0.1, 0.9), stone, p.x, (P0 + 0.1) / 2, p.z); cw.rotation.y = p.a;
    const lp = new THREE.Group(); lp.position.set(p.x, P0 + 0.1, p.z); b.add(lp); M(new THREE.CylinderGeometry(0.05, 0.07, 0.8, 10), iron, 0, 0.4, 0, lp);
    const lh = new THREE.Group(); lh.position.y = 0.82; lp.add(lh); lantern(lh, true);
  }
  const beds: [number, number, number][] = [];
  for (const s of [-1, 1]) {
    const x0 = s * (XB + 0.6), x1 = s * (W / 2 - 0.1), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0), z = WF + 0.95;
    M(box(w, 0.32, 1.2), stone, cx, 0.16, z); M(box(w - 0.16, 0.04, 1.04), toon('#4a3020'), cx, 0.31, z);
    const n = Math.round(w * 3);
    for (let k = 0; k < n; k++) {
      const x = cx - w / 2 + 0.3 + (k * (w - 0.6)) / Math.max(1, n - 1);
      const sh = M(new THREE.SphereGeometry(0.2, 10, 8), toon(k % 2 ? '#4f9a45' : '#5fa552'), x, 0.42, z - 0.25); sh.scale.set(1.2, 0.8, 1);
      for (const dz of [0.05, 0.3]) M(new THREE.SphereGeometry(0.06, 8, 6), toon(flowerCols[(k + (dz > 0.1 ? 2 : 0)) % flowerCols.length]), x + (dz > 0.1 ? 0.1 : -0.05), 0.42, z + dz);
      M(new THREE.SphereGeometry(0.1, 8, 6), toon('#62ad55'), x + 0.12, 0.36, z + 0.15).scale.set(1.2, 0.6, 1);
    }
    beds.push([x0, x1, z + 0.6]);
    const lp = new THREE.Group(); lp.position.set(s * (W / 2 + 0.5), 0, WF + 1.9); b.add(lp); posts.push(lp); // a garden lantern
    M(new THREE.CylinderGeometry(0.12, 0.16, 0.2, 10), iron, 0, 0.1, 0, lp); M(new THREE.CylinderGeometry(0.045, 0.06, 1.4, 10), iron, 0, 0.9, 0, lp);
    const lh = new THREE.Group(); lh.position.y = 1.6; lp.add(lh); lantern(lh, true);
  }
  { // a red carpet up the middle of the steps, held by brass rods at each riser, and out over the paving
    const red = toon('#c0322e'), cw = 1.5;
    for (const [z0, z1, y] of [[R + ZC + 0.5, R + ZC + 0.85, P0 * 0.33], [R + ZC + 0.12, R + ZC + 0.5, P0 * 0.66], [R + ZC - 0.4, R + ZC + 0.12, P0]] as const) {
      M(box(cw, 0.012, z1 - z0), red, 0, y + 0.006, (z0 + z1) / 2);
      M(box(cw, y - (y === P0 * 0.33 ? 0 : y === P0 * 0.66 ? P0 * 0.33 : P0 * 0.66), 0.012), red, 0, (y + (y === P0 * 0.33 ? 0 : y === P0 * 0.66 ? P0 * 0.33 : P0 * 0.66)) / 2, z1 + 0.006);
      M(new THREE.CylinderGeometry(0.012, 0.012, cw + 0.1, 8), gold, 0, y + 0.02, z1 - 0.03).rotation.z = Math.PI / 2;
    }
    // out on the paving it lies on top of the flagstones (a centimetre thick), drawn over them
    const over = (k: number) => ({ polygonOffset: true, polygonOffsetFactor: -2 - k * 0.1, polygonOffsetUnits: -30 - k * 2 });
    M(box(cw, 0.012, 2.2), toon('#c0322e', over(0)), 0, 0.019, R + ZC + 0.85 + 1.1);
    for (const s of [-1, 1]) M(box(0.05, 0.014, 2.2), toon('#e8c25a', over(1)), s * (cw / 2 - 0.08), 0.02, R + ZC + 0.85 + 1.1); // its gold border
  }

  // ---- the forecourt: square paving across the whole front, wider than the building, framed by a
  // granite band and kerbs (open where the path comes in from the road) ----
  { const X0 = -10, X1 = 10, Z0 = -D / 2 - 1.0, Z1 = WF + 7.2, lay = (k: number) => ({ polygonOffset: true, polygonOffsetFactor: -0.5 - k * 0.02, polygonOffsetUnits: -1 - k * 0.5 });
    const pave = canvasTex(256, 256, (g, w) => { // flagstones in a running bond, each a slightly different cream
      for (let row = 0; row < 4; row++) for (let c = -1; c < 3; c++) {
        const x = c * 128 + (row % 2) * 64, y = row * 64, v = 236 + ((row * 7 + c * 13) % 5) * 4;
        g.fillStyle = `rgb(${v},${v - 8},${v - 22})`; g.fillRect(x + 2, y + 2, 124, 60);
        for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(120,100,70,${Math.random() * 0.06})`; g.fillRect(x + Math.random() * 124, y + Math.random() * 60, 3 + Math.random() * 5, 2 + Math.random() * 3); }
      }
      g.fillStyle = '#b9ab92'; for (let row = 0; row <= 4; row++) g.fillRect(0, row * 64 - 1, w, 2);
    });
    pave.wrapS = pave.wrapT = THREE.RepeatWrapping; pave.repeat.set((X1 - X0) / 3, (Z1 - Z0) / 1.5);
    const fl = M(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshLambertMaterial({ map: pave, ...lay(40) }), (X0 + X1) / 2, 0.012, (Z0 + Z1) / 2); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true;
    const band = new THREE.MeshLambertMaterial({ color: '#a49884', ...lay(45) });
    for (const [x, z, w, d] of [[(X0 + X1) / 2, Z0 + 0.25, X1 - X0, 0.5], [X0 + 0.25, (Z0 + Z1) / 2, 0.5, Z1 - Z0], [X1 - 0.25, (Z0 + Z1) / 2, 0.5, Z1 - Z0], [(X0 - 1.7) / 2, Z1 - 0.25, -1.7 - X0, 0.5], [(X1 + 1.7) / 2, Z1 - 0.25, X1 - 1.7, 0.5]] as const) {
      const bd = M(new THREE.PlaneGeometry(w, d), band, x, 0.013, z); bd.rotation.x = -Math.PI / 2; bd.receiveShadow = true;
    }
    // the kerb round the outside, a hand's height, with a gap for the path
    for (const [x, z, w, d] of [[(X0 + X1) / 2, Z0, X1 - X0 + 0.24, 0.12], [X0, (Z0 + Z1) / 2, 0.12, Z1 - Z0], [X1, (Z0 + Z1) / 2, 0.12, Z1 - Z0], [(X0 - 1.7) / 2, Z1, -1.7 - X0 + 0.12, 0.12], [(X1 + 1.7) / 2, Z1, X1 - 1.7 + 0.12, 0.12]] as const) M(box(w, 0.08, d), stone, x, 0.04, z);
  }

  // ---- the golden bull on a stepped plinth, with spotlights set in the paving ----
  const bull = new THREE.Group(); bull.position.set(-5.6, 0, WF + 4.4); bull.rotation.y = 0.5; b.add(bull);
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(2.8, 0.3, 1.7, 2, 0.04), stone); plinth.position.y = 0.15; bull.add(plinth);
  bull.add(placed(new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.6, 1.35, 2, 0.05), stone), 0, 0.6, 0));
  bull.add(placed(new THREE.Mesh(box(2.56, 0.06, 1.41), gold), 0, 0.92, 0));
  const plaque = sign([['小雞牛', 0.6], ['CHICK BULL', 0.4]], 0.9, 0.36, '#2b2d33', '#f2c75c'); plaque.position.set(0, 0.6, 0.687); bull.add(plaque);
  bull.add(placed(new THREE.Mesh(box(0.98, 0.44, 0.02), gold), 0, 0.6, 0.675));
  const bg = new THREE.Group(); bg.position.y = 0.95; bull.add(bg);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), bullM); torso.scale.set(1.65, 0.85, 0.75); torso.position.set(0, 0.95, 0); bg.add(outline(torso, 1.03));
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 12), bullM); hump.scale.set(1, 0.8, 0.85); hump.position.set(0.45, 1.25, 0); bg.add(hump);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), bullM); head.scale.set(1.15, 0.9, 0.85); head.position.set(1.05, 1.05, 0); head.rotation.z = -0.5; bg.add(outline(head, 1.04));
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), bullM); muzzle.scale.set(0.9, 0.75, 0.9); muzzle.position.set(1.33, 0.86, 0); bg.add(muzzle);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16, Math.PI * 0.7), bullM); horn.position.set(1.0, 1.32, s * 0.16); horn.rotation.set(0, s * 0.4, Math.PI * 0.15); bg.add(horn);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bullM); ear.scale.set(0.6, 0.4, 1.2); ear.position.set(0.92, 1.2, s * 0.3); bg.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), INK); eye.position.set(1.22, 1.12, s * 0.17); bg.add(eye);
    const nos = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), toon('#a8822e')); nos.position.set(1.5, 0.84, s * 0.07); bg.add(nos);
    for (const fx of [0.55, -0.55]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.62, 12), bullM); leg.position.set(fx + (fx > 0 ? 0.05 : 0), 0.32, s * 0.24); leg.rotation.z = fx > 0 ? -0.15 : 0.12; bg.add(leg);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 12), toon('#a8822e')); hoof.position.set(leg.position.x + (fx > 0 ? 0.05 : -0.04), 0.04, s * 0.24); bg.add(hoof);
    }
  }
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 14, Math.PI * 0.6), bullM); tail.position.set(-0.95, 1.0, 0); tail.rotation.z = Math.PI * 0.55; bg.add(tail);
  b.updateMatrixWorld(true);
  for (const [sx, sz] of [[-1.75, 1.3], [1.75, 1.3], [0, -1.3]] as const) {
    bull.add(placed(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16), toon('#5a5f68')), sx, 0.01, sz)); // the ring in the paving
    const sp = new THREE.Group(); sp.position.set(sx, 0.08, sz); bull.add(sp); sp.updateMatrixWorld(true); sp.lookAt(bull.localToWorld(V(0, 2.2, 0)));
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 14), iron); can.rotation.x = Math.PI / 2; sp.add(can);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), spotM); lens.position.z = 0.092; sp.add(lens);
    const bm = new THREE.MeshBasicMaterial({ color: '#fff2c8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    beams.push(bm); const beam = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 16, 1, true), bm); beam.rotation.x = -Math.PI / 2; beam.position.z = 1.2; sp.add(beam);
  }
  // the flags: the exchange's own, a chick in a white disc on gold with a red hoist, on tall poles
  const flagT = canvasTex(360, 240, (g, w, h) => {
    g.fillStyle = '#ffcf3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8323a'; g.fillRect(0, 0, w * 0.22, h);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w * 0.6, h / 2, h * 0.36, 0, 7); g.fill(); chickFace(g, w * 0.6, h / 2 + 10, h * 0.22);
    g.font = `900 ${h * 0.13}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w * 0.11, h / 2); g.rotate(-Math.PI / 2); g.fillText('小雞證券', 0, 0); g.restore();
  });
  const flag = (x: number, z: number) => {
    const fp = new THREE.Group(); fp.position.set(x, 0, z); b.add(fp);
    fp.add(placed(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 14), stone), 0, 0.15, 0));
    fp.add(placed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 7.5, 10), toon('#d6dbe2')), 0, 3.75, 0));
    fp.add(placed(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), gold), 0, 7.55, 0));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.07, 10, 1), new THREE.MeshLambertMaterial({ map: flagT, side: THREE.DoubleSide }));
    const pos = cloth.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) + 0.8) / 1.6; pos.setZ(i, Math.sin(u * 3.4) * 0.09 * u); }
    cloth.geometry.computeVertexNormals(); cloth.position.set(0.82, 6.85, 0); fp.add(cloth);
    for (const y of [6.35, 7.35]) fp.add(placed(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 10), toon('#d6dbe2')), 0.03, y, 0));
    return fp;
  };
  const f1 = flag(-W / 2 - 1.3, WF + 1.2), f2 = flag(W / 2 + 1.3, WF + 1.2);
  b.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = !(m.material instanceof THREE.MeshBasicMaterial) && !(m.material as THREE.Material).transparent; m.receiveShadow = true; } });
  b.updateMatrixWorld(true);

  // ---- solid: the walls, the bow and its steps, the beds, the bull, the flags, the lanterns ----
  const at = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyMatrix4(b.matrixWorld);
  const seg = (p: THREE.Vector3, q: THREE.Vector3, r = 0.35) => col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r });
  seg(at(-W / 2, -D / 2), at(W / 2, -D / 2)); seg(at(-W / 2, -D / 2), at(-W / 2, WF)); seg(at(W / 2, -D / 2), at(W / 2, WF));
  for (const [x0, x1, z1] of beds) seg(at(x0, z1), at(x1, z1), 0.25);
  for (const s of [-1, 1]) { seg(at((s * W) / 2, WF), at((s * W) / 2, WF + 1.55), 0.25); seg(at(s * XB, WF), at(s * (XB + 0.6), WF + 1.55), 0.25); }
  { let prev: THREE.Vector3 | null = null; // round the bow: along the steps in the middle, the plinth either side
    for (let k = 0; k <= 12; k++) { const a = -PHI + (k * 2 * PHI) / 12, rr = Math.abs(a) <= SS + 0.02 ? R + 0.85 : R + 0.4; const p = at(rr * Math.sin(a), ZC + rr * Math.cos(a)); if (prev) seg(prev, p, 0.2); prev = p; } }
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  { const w = wp(plinth); col.circles.push({ x: w.x, z: w.z, r: 1.45 }); }
  for (const o of [f1, f2]) { const w = wp(o); col.circles.push({ x: w.x, z: w.z, r: 0.3 }); }
  for (const o of posts) { const w = wp(o); col.circles.push({ x: w.x, z: w.z, r: 0.25 }); }
  const g1 = at(0, R + ZC + 1.2); glow.push(new THREE.Vector3(g1.x, 3.0, g1.z)); // the warm light at the doors at night
  return b;
}
