import * as THREE from 'three';
import { INK, toon } from './chick';
import { FONT } from './fx';

// Small street furniture built like the real things: a drinks vending machine, bistro stools,
// spa futons and Taiwanese post boxes. Front is +z; everything stands on y = 0.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(o); return o;
}
/** a box with rounded vertical edges */
function roundBox(w: number, h: number, d: number, r: number, m: THREE.Material) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); s.lineTo(-w / 2 + r, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2); // extrude upward; shape's y becomes -z
  return new THREE.Mesh(geo, m);
}
function text(t: string, w: number, h: number, bg: string, fg: string, size = 0.7) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 200); c.height = Math.round(h * 200);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.round(c.height * size)}px ${FONT}`;
  x.fillText(t, c.width / 2, c.height / 2 + 2, c.width - 10);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx }));
}

/** a canvas texture drawn by `draw` on a w×h (metres) plane, 256 px per metre */
function painted(w: number, h: number, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void, basic = true) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 256); c.height = Math.round(h * 256);
  const x = c.getContext('2d')!; draw(x, c.width, c.height);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map: tx }) : new THREE.MeshLambertMaterial({ map: tx }));
}
const DRINKS = [
  { c: '#e8473f', kind: 'can', name: '可樂', p: 25, hot: false }, { c: '#3b5bb5', kind: 'can', name: '運動飲料', p: 25, hot: false },
  { c: '#c98d3a', kind: 'pet', name: '麥茶', p: 20, hot: false }, { c: '#3fae5a', kind: 'pet', name: '綠茶', p: 25, hot: false },
  { c: '#ffd447', kind: 'can', name: '檸檬', p: 25, hot: false }, { c: '#f1e2c9', kind: 'pet', name: '奶茶', p: 30, hot: true },
  { c: '#7a2a1a', kind: 'can', name: '咖啡', p: 30, hot: true }, { c: '#e9f6ff', kind: 'pet', name: '礦泉水', p: 20, hot: false },
] as const;

/** a drinks vending machine as they stand on Taiwanese streets: a rounded steel cabinet on
 *  levelling feet; a lit header; a deep window with three rows of sample cans and bottles, each
 *  over a price strip (blue for cold, red for hot) and a lit push button; a money panel with a
 *  small display, coin and note slots, a card reader, a return lever and a change cup; a
 *  recessed pick-up flap; adverts on both sides; vents and a plug on the back; and a two-hole
 *  bottle-and-can recycling bin beside it (on its right, +x) */
// (materials shared by every machine, so the island's merging can draw all of a kind at once)
const LED_GREEN = new THREE.MeshBasicMaterial({ color: '#7fe08a' });
const bottleMs = new Map<string, THREE.MeshPhongMaterial>();
const bottleM = (c: string) => { let m = bottleMs.get(c); if (!m) bottleMs.set(c, (m = new THREE.MeshPhongMaterial({ color: c, transparent: true, opacity: 0.85, shininess: 80 }))); return m; };
export function vendingModel(color: string, seed: number) {
  const g = new THREE.Group();
  const body = toon(color), dark = toon('#2b2d33'), chrome = new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 });
  const W = 1.25, D = 0.85, F = D / 2; // F: the front face
  const cab = roundBox(W, 2.1, D, 0.07, body); cab.position.y = 0.06; cab.castShadow = true; g.add(cab);
  mesh(g, new THREE.BoxGeometry(W - 0.06, 0.08, D - 0.04), dark, 0, 0.1, 0.01);                       // kick plate
  for (const [x, z] of [[-0.52, -0.33], [0.52, -0.33], [-0.52, 0.33], [0.52, 0.33]]) { mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8), chrome, x, 0.03, z); mesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.012, 12), dark, x, 0.006, z); }
  // the lit header across the top
  const head = painted(W - 0.08, 0.2, (x, Wc, Hc) => {
    const gr = x.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e8eef5'); x.fillStyle = gr; x.fillRect(0, 0, Wc, Hc);
    x.fillStyle = color; x.font = `900 ${Hc * 0.62}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('啾啾 DRINKS', Wc / 2, Hc / 2 + 2);
  });
  head.position.set(0, 2.03, F + 0.003); g.add(head);
  // the window: a recess with a lit back wall, three shelves of samples, a frame and glass
  // (the window box stands proud of the cabinet front: its lit back on the front face, glass at fz)
  const wx = -0.12, ww = 0.88, wy0 = 0.98, wy1 = 1.9, wh = wy1 - wy0, wc = (wy0 + wy1) / 2, back = F + 0.005, fz = F + 0.15;
  mesh(g, new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ color: '#f4f9ff' }), wx, wc, back);
  for (const s of [-1, 1]) { const side = mesh(g, new THREE.PlaneGeometry(fz - back, wh), toon('#d9dee4'), wx + s * ww / 2, wc, (back + fz) / 2); side.rotation.y = -s * Math.PI / 2; }
  for (const y of [wy0, wy1]) { const lid = mesh(g, new THREE.PlaneGeometry(ww, fz - back), toon('#c9ced6'), wx, y, (back + fz) / 2); lid.rotation.x = y === wy0 ? -Math.PI / 2 : Math.PI / 2; }
  mesh(g, new THREE.BoxGeometry(ww - 0.04, 0.012, 0.03), new THREE.MeshBasicMaterial({ color: '#ffffff' }), wx, wy1 - 0.02, back + 0.08); // the strip light inside
  for (let r = 0; r < 3; r++) {
    const y = wy0 + 0.04 + r * 0.3;
    mesh(g, new THREE.BoxGeometry(ww, 0.012, 0.11), toon('#c9ced6'), wx, y, back + 0.055);
    const row = [0, 1, 2, 3, 4, 5].map((k) => DRINKS[(k + r * 3 + seed) % DRINKS.length]);
    row.forEach((d, k) => {
      const x = wx - ww / 2 + 0.075 + k * 0.146, c = toon(d.c);
      if (d.kind === 'can') {
        mesh(g, new THREE.CylinderGeometry(0.038, 0.038, 0.14, 14), c, x, y + 0.076, back + 0.06);
        mesh(g, new THREE.CylinderGeometry(0.03, 0.038, 0.014, 14), chrome, x, y + 0.153, back + 0.06);
        mesh(g, new THREE.CylinderGeometry(0.039, 0.039, 0.035, 14), toon('#ffffff'), x, y + 0.08, back + 0.06); // the label band
      } else {
        const prof = [[0, 0], [0.04, 0], [0.043, 0.01], [0.043, 0.12], [0.03, 0.15], [0.017, 0.175], [0.017, 0.19], [0, 0.19]].map(([a, b]) => new THREE.Vector2(a, b));
        mesh(g, new THREE.LatheGeometry(prof, 14), bottleM(d.c), x, y + 0.006, back + 0.06);
        mesh(g, new THREE.CylinderGeometry(0.044, 0.044, 0.05, 14), toon('#ffffff'), x, y + 0.075, back + 0.06);
        mesh(g, new THREE.CylinderGeometry(0.019, 0.019, 0.022, 10), toon(d.hot ? '#e8473f' : '#ffffff'), x, y + 0.205, back + 0.06);
      }
    });
    // under each row, behind the glass: a price strip per sample and a lit button under it
    const strip = painted(ww, 0.05, (x, Wc, Hc) => {
      row.forEach((d, k) => {
        const sx = (k / 6) * Wc; x.fillStyle = d.hot ? '#d8262e' : '#2a5fc8'; x.fillRect(sx + 2, 0, Wc / 6 - 4, Hc);
        x.fillStyle = '#ffffff'; x.font = `900 ${Hc * 0.7}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`${d.hot ? '熱' : '冷'} $${d.p}`, sx + Wc / 12, Hc / 2 + 1);
      });
    });
    strip.position.set(wx, y - 0.03, fz - 0.012); g.add(strip);
    row.forEach((_, k) => {
      const x = wx - ww / 2 + 0.075 + k * 0.146;
      mesh(g, new THREE.BoxGeometry(0.075, 0.03, 0.025), chrome, x, y - 0.075, fz - 0.005);
      mesh(g, new THREE.BoxGeometry(0.055, 0.016, 0.01), LED_GREEN, x, y - 0.075, fz + 0.01);
    });
  }
  // the window frame stands proud of the front, glass across it
  for (const [w, h, x, y] of [[ww + 0.08, 0.04, wx, wy1 + 0.02], [ww + 0.08, 0.04, wx, wy0 - 0.12], [0.04, wh + 0.18, wx - ww / 2 - 0.02, wc - 0.05], [0.04, wh + 0.18, wx + ww / 2 + 0.02, wc - 0.05]] as const) mesh(g, new THREE.BoxGeometry(w, h, fz - F + 0.02), dark, x, y, (F + fz) / 2 + 0.01);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh + 0.14), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.16, shininess: 120, depthWrite: false })); glass.position.set(wx, wc - 0.05, fz + 0.02); g.add(glass);
  // the money panel on the right
  const px = 0.47, panel = painted(0.2, 0.84, (x, Wc, Hc) => {
    x.fillStyle = '#2b2d33'; x.fillRect(0, 0, Wc, Hc);
    x.fillStyle = '#0d2a14'; x.fillRect(8, 10, Wc - 16, 36); x.fillStyle = '#7fe08a'; x.font = `700 22px monospace`; x.textAlign = 'center'; x.fillText('$ 0', Wc / 2, 36);
    x.fillStyle = '#ffffff'; x.font = `900 15px ${FONT}`; x.fillText('投幣', Wc / 2, 70); x.fillText('紙鈔', Wc / 2, 122); x.fillText('感應卡', Wc / 2, 166);
    x.fillStyle = '#2a8de0'; x.beginPath(); x.roundRect(10, 172, Wc - 20, 34, 6); x.fill(); x.fillStyle = '#ffffff'; x.font = `900 13px ${FONT}`; x.fillText('))) 嗶', Wc / 2, 194);
  });
  panel.position.set(px, 1.48, F + 0.004); g.add(panel);
  mesh(g, new THREE.BoxGeometry(0.06, 0.09, 0.025), chrome, px, 1.61, F + 0.014); mesh(g, new THREE.BoxGeometry(0.006, 0.05, 0.03), INK, px, 1.61, F + 0.016); // coin slot
  mesh(g, new THREE.BoxGeometry(0.15, 0.045, 0.03), chrome, px, 1.4, F + 0.016); mesh(g, new THREE.BoxGeometry(0.12, 0.006, 0.035), INK, px, 1.4, F + 0.018);  // note slot
  mesh(g, new THREE.BoxGeometry(0.012, 0.012, 0.01), LED_GREEN, px + 0.065, 1.43, F + 0.03);
  rod(g, V(px - 0.03, 1.18, F + 0.02), V(px + 0.045, 1.18, F + 0.05), 0.012, chrome);                       // return lever
  mesh(g, new THREE.BoxGeometry(0.11, 0.08, 0.06), dark, px, 1.02, F + 0.025); mesh(g, new THREE.BoxGeometry(0.08, 0.05, 0.01), INK, px, 1.03, F + 0.056); // change cup
  // the pick-up: a dark mouth under a lip, its flap hinged at the top
  mesh(g, new THREE.BoxGeometry(0.86, 0.3, 0.04), INK, wx, 0.42, F - 0.005);
  const flap = painted(0.82, 0.25, (x, Wc, Hc) => { x.fillStyle = '#3a3d44'; x.fillRect(0, 0, Wc, Hc); x.fillStyle = '#c9ced6'; x.font = `900 ${Hc * 0.28}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('取 出 口  PUSH', Wc / 2, Hc / 2); }, false);
  flap.position.set(wx, 0.43, F + 0.012); flap.rotation.x = 0.1; g.add(flap);
  mesh(g, new THREE.BoxGeometry(0.94, 0.04, 0.06), dark, wx, 0.59, F + 0.01);
  const ad = painted(0.86, 0.22, (x, Wc, Hc) => { x.fillStyle = color; x.fillRect(0, 0, Wc, Hc); x.fillStyle = '#ffffff'; x.font = `900 ${Hc * 0.5}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('冰涼一下 ❄', Wc / 2, Hc / 2 + 2); }, false);
  ad.position.set(wx, 0.74, F + 0.004); g.add(ad);
  // adverts down both sides: a big bottle and a slogan
  for (const s of [-1, 1]) {
    const side = painted(D - 0.14, 1.5, (x, Wc, Hc) => {
      const gr = x.createLinearGradient(0, 0, 0, Hc); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#dff1ff'); x.fillStyle = gr; x.fillRect(0, 0, Wc, Hc);
      const d = DRINKS[(seed + (s > 0 ? 3 : 0)) % DRINKS.length];
      x.fillStyle = d.c; x.beginPath(); x.roundRect(Wc * 0.3, Hc * 0.28, Wc * 0.4, Hc * 0.6, 26); x.fill();
      x.beginPath(); x.roundRect(Wc * 0.42, Hc * 0.18, Wc * 0.16, Hc * 0.12, 8); x.fill();
      x.fillStyle = '#ffffff'; x.fillRect(Wc * 0.3, Hc * 0.5, Wc * 0.4, Hc * 0.14); x.fillStyle = d.c; x.font = `900 ${Wc * 0.09}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.name, Wc / 2, Hc * 0.57);
      x.fillStyle = color; x.font = `900 ${Wc * 0.12}px ${FONT}`; x.fillText('清涼暢快', Wc / 2, Hc * 0.1);
      x.globalAlpha = 0.5; x.fillStyle = '#ffffff'; for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(Wc * (0.2 + (k * 37 % 60) / 100), Hc * (0.35 + (k * 23 % 50) / 100), 6 + (k % 3) * 4, 0, Math.PI * 2); x.fill(); }
    }, false);
    side.position.set(s * (W / 2 + 0.003), 1.15, 0); side.rotation.y = s * Math.PI / 2; g.add(side);
  }
  // vents and a plug on the back
  for (let k = 0; k < 6; k++) mesh(g, new THREE.BoxGeometry(0.7, 0.03, 0.01), dark, 0, 0.45 + k * 0.08, -F - 0.005);
  rod(g, V(0.4, 0.3, -F - 0.01), V(0.55, 0.01, -F - 0.18), 0.012, dark);
  // the recycling bin beside it: two round mouths, one for bottles and one for cans
  const bin = new THREE.Group(); bin.position.set(W / 2 + 0.33, 0, 0.12); g.add(bin);
  const binB = roundBox(0.48, 0.82, 0.42, 0.06, toon('#3d8c5a')); bin.add(binB);
  const lid = roundBox(0.5, 0.05, 0.44, 0.06, toon('#2f6e47')); lid.position.y = 0.82; bin.add(lid);
  for (const [x, lab] of [[-0.11, '瓶'], [0.11, '罐']] as const) {
    mesh(bin, new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18), INK, x, 0.875, 0.02);
    const ring = mesh(bin, new THREE.TorusGeometry(0.078, 0.012, 6, 18), chrome, x, 0.876, 0.02); ring.rotation.x = Math.PI / 2;
    const t = painted(0.16, 0.12, (c, Wc, Hc) => { c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(0, 0, Wc, Hc, 8); c.fill(); c.fillStyle = '#2f6e47'; c.font = `900 ${Hc * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lab, Wc / 2, Hc / 2 + 1); }, false);
    t.position.set(x, 0.62, 0.213); bin.add(t);
  }
  const rec = painted(0.36, 0.14, (c, Wc, Hc) => { c.fillStyle = '#ffffff'; c.font = `900 ${Hc * 0.55}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♻ 資源回收', Wc / 2, Hc / 2 + 1); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#3d8c5a'; c.fillRect(0, 0, Wc, Hc); }, false);
  rec.position.set(0, 0.35, 0.213); bin.add(rec);
  return g;
}

/** a bistro stool: padded seat with piping, a chrome column, a foot ring and a round base */
export function stoolModel(seatCol: string) {
  const g = new THREE.Group();
  const chrome = new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 });
  const seat = mesh(g, new THREE.CylinderGeometry(0.27, 0.25, 0.09, 24), toon(seatCol), 0, 0.46, 0);
  const cushion = mesh(g, new THREE.SphereGeometry(0.27, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(seatCol), 0, 0.5, 0); cushion.scale.y = 0.22;
  const piping = mesh(g, new THREE.TorusGeometry(0.265, 0.012, 6, 28), toon('#ffffff'), 0, 0.505, 0); piping.rotation.x = Math.PI / 2;
  void seat;
  mesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.4, 12), chrome, 0, 0.22, 0);
  const ring = mesh(g, new THREE.TorusGeometry(0.18, 0.012, 6, 24), chrome, 0, 0.18, 0); ring.rotation.x = Math.PI / 2;
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; rod(g, V(0, 0.18, 0), V(Math.sin(a) * 0.18, 0.18, Math.cos(a) * 0.18), 0.01, chrome); }
  mesh(g, new THREE.CylinderGeometry(0.22, 0.24, 0.025, 24), chrome, 0, 0.013, 0);
  return g;
}

/** a spa futon: a quilted mattress with tufted buttons and piping, a rolled towel at the head
 *  and a folded one at the foot (head toward -z) */
export function futonModel(col: string, col2: string) {
  const g = new THREE.Group();
  const mat = roundBox(1.15, 0.16, 1.9, 0.18, toon(col)); g.add(mat);
  const top = roundBox(1.05, 0.03, 1.8, 0.15, toon(col2)); top.position.y = 0.16; g.add(top);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const b = mesh(g, new THREE.SphereGeometry(0.025, 8, 6), toon(col), -0.25 + i * 0.5, 0.19, -0.6 + j * 0.4); b.scale.y = 0.5; }
  for (const z of [-0.95, 0.95]) { const p = mesh(g, new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), toon('#ffffff'), 0, 0.16, z); p.rotation.z = Math.PI / 2; }
  const towel = mesh(g, new THREE.CylinderGeometry(0.11, 0.11, 0.7, 16), toon('#ffffff'), 0, 0.28, -0.72); towel.rotation.z = Math.PI / 2;
  const swirl = mesh(g, new THREE.TorusGeometry(0.06, 0.012, 6, 14), toon('#f1e2d8'), 0.351, 0.28, -0.72); swirl.rotation.y = Math.PI / 2;
  mesh(g, new THREE.BoxGeometry(0.4, 0.05, 0.3), toon('#ffffff'), 0.25, 0.21, 0.7);
  mesh(g, new THREE.BoxGeometry(0.4, 0.04, 0.3), toon('#f6e1e8'), 0.25, 0.255, 0.7);
  return g;
}

/** a Taiwanese post box: green for ordinary mail, red for express; a box with a rounded hood,
 *  two posting slots, the post emblem and the box's name, on a short base */
export function postBoxModel(kind: 'green' | 'red') {
  const g = new THREE.Group();
  const col = kind === 'green' ? '#2f8a4a' : '#d8312b', m = toon(col), dark = toon('#1d1e22');
  mesh(g, new THREE.BoxGeometry(0.5, 0.12, 0.42), dark, 0, 0.06, 0);
  const body = roundBox(0.46, 0.95, 0.4, 0.05, m); body.position.y = 0.12; g.add(body);
  const hood = mesh(g, new THREE.CylinderGeometry(0.22, 0.22, 0.48, 20, 1, false, 0, Math.PI), m, 0, 1.07, 0); hood.rotation.z = Math.PI / 2; hood.rotation.x = 0; hood.scale.set(1, 1, 0.92);
  for (const [y, w] of [[0.92, 0.3], [0.74, 0.3]] as const) {
    mesh(g, new THREE.BoxGeometry(w + 0.04, 0.06, 0.03), toon('#3a3d44'), 0, y, 0.205);
    mesh(g, new THREE.BoxGeometry(w, 0.018, 0.035), INK, 0, y, 0.21);
  }
  const emblem = mesh(g, new THREE.CircleGeometry(0.06, 20), toon('#ffffff'), 0, 0.5, 0.203); void emblem;
  mesh(g, new THREE.TorusGeometry(0.045, 0.008, 4, 16), toon(col), 0, 0.5, 0.206);
  const name = text(kind === 'green' ? '平信' : '限時', 0.26, 0.11, '#ffffff', col); name.position.set(0, 0.32, 0.205); g.add(name);
  mesh(g, new THREE.BoxGeometry(0.2, 0.08, 0.01), toon('#ffffff'), 0, 0.62, 0.204);
  return g;
}

/** a bottled-water cooler as in a gym hallway: a white cabinet with rounded edges, a big blue
 *  ridged bottle upside down on top, a recessed tap bay with a blue cold tap and a red hot tap
 *  (with a child lock), a slotted drip tray, little lit cold/hot lamps, a paper-cup tube on the
 *  side, and a cupboard door at the bottom. Front is +z. */
export function waterCoolerModel() {
  const g = new THREE.Group();
  const white = toon('#f4f6f8'), grey = toon('#c9ced6'), dark = toon('#3a3f4a'), chrome = new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 });
  const W = 0.36, D = 0.36, H = 1.0, F = D / 2;
  const cab = roundBox(W, H, D, 0.05, white); cab.position.y = 0.02; cab.castShadow = true; g.add(cab);
  mesh(g, new THREE.BoxGeometry(W - 0.02, 0.025, D - 0.02), dark, 0, 0.012, 0);                          // plinth
  // the tap bay: a dark recess with the taps, a drip tray with slots under them
  mesh(g, new THREE.BoxGeometry(0.26, 0.26, 0.012), toon('#2b2d33'), 0, 0.73, F + 0.002);
  const lip = roundBox(0.29, 0.03, 0.03, 0.01, grey); lip.position.set(0, 0.86, F + 0.012); g.add(lip);
  for (const [x, c] of [[-0.065, '#3b7fe0'], [0.065, '#e8473f']] as const) {
    mesh(g, new THREE.BoxGeometry(0.06, 0.05, 0.05), toon(c), x, 0.8, F + 0.03);                         // the paddle you press
    mesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), chrome, x, 0.765, F + 0.04);              // the spout
    mesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10), new THREE.MeshBasicMaterial({ color: c }), x, 0.92, F + 0.004).rotation.x = Math.PI / 2; // lamp
  }
  mesh(g, new THREE.BoxGeometry(0.02, 0.012, 0.03), toon('#ffd447'), 0.1, 0.835, F + 0.045);             // the hot tap's child lock
  const tray = roundBox(0.28, 0.025, 0.1, 0.02, grey); tray.position.set(0, 0.6, F + 0.04); g.add(tray);
  for (let k = 0; k < 6; k++) mesh(g, new THREE.BoxGeometry(0.2, 0.004, 0.012), dark, 0, 0.626, F + 0.012 + k * 0.016);
  // the cold / hot labels and the cupboard door below
  const lab = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d')!; x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 128, 32);
    x.font = `900 22px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#3b7fe0'; x.fillText('冰水', 36, 17); x.fillStyle = '#e8473f'; x.fillText('熱水', 92, 17);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), new THREE.MeshBasicMaterial({ map: t })); })();
  lab.position.set(0, 0.95, F + 0.003); g.add(lab);
  mesh(g, new THREE.BoxGeometry(W - 0.06, 0.4, 0.008), toon('#e9ecef'), 0, 0.27, F + 0.004);
  mesh(g, new THREE.BoxGeometry(0.012, 0.1, 0.02), grey, 0.11, 0.33, F + 0.014);                          // its handle
  // the seat ring on top, and the bottle upside down in it: ridged, with a neck going in
  mesh(g, new THREE.CylinderGeometry(0.15, 0.16, 0.03, 24), grey, 0, H + 0.035, 0);
  const prof: THREE.Vector2[] = [];
  const R = 0.135;
  prof.push(new THREE.Vector2(0, 0.0), new THREE.Vector2(0.035, 0.0), new THREE.Vector2(0.035, 0.05), new THREE.Vector2(0.06, 0.08), new THREE.Vector2(R - 0.02, 0.12), new THREE.Vector2(R, 0.15));
  for (let k = 0; k < 5; k++) { const y = 0.17 + k * 0.06; prof.push(new THREE.Vector2(R, y), new THREE.Vector2(R - 0.008, y + 0.02), new THREE.Vector2(R, y + 0.04)); }
  prof.push(new THREE.Vector2(R, 0.5), new THREE.Vector2(R - 0.03, 0.53), new THREE.Vector2(0, 0.535));
  const bottle = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshPhongMaterial({ color: '#7cc4f0', transparent: true, opacity: 0.55, shininess: 110, depthWrite: false }));
  bottle.position.y = H + 0.02; g.add(bottle);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.012, R - 0.012, 0.3, 24), new THREE.MeshBasicMaterial({ color: '#5fb2e8', transparent: true, opacity: 0.45, depthWrite: false })); water.position.y = H + 0.02 + 0.3; g.add(water);
  // a paper-cup tube on the right side, cups peeking out of the bottom
  const tube = new THREE.Group(); tube.position.set(W / 2 + 0.05, 0.72, 0.04); g.add(tube);
  mesh(tube, new THREE.CylinderGeometry(0.04, 0.04, 0.3, 16, 1, true), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0);
  for (let k = 0; k < 6; k++) mesh(tube, new THREE.CylinderGeometry(0.036, 0.026, 0.07, 14, 1, true), toon('#ffffff', { side: THREE.DoubleSide }), 0, -0.17 + k * 0.045, 0);
  mesh(tube, new THREE.BoxGeometry(0.04, 0.04, 0.02), grey, -0.04, 0.05, 0);                              // its bracket
  return g;
}
