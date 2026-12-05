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

/** a drinks vending machine: a rounded cabinet on feet, a lit window of cans and bottles on
 *  three shelves with a price and a button under each, coin and note slots, a change cup,
 *  a recessed pick-up flap, a lit header, and vents on the back */
export function vendingModel(color: string, seed: number) {
  const g = new THREE.Group();
  const body = toon(color), dark = toon('#2b2d33'), chrome = new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90 });
  const cab = roundBox(1.25, 2.05, 0.85, 0.08, body); cab.position.y = 0.1; cab.castShadow = true; g.add(cab);
  for (const [x, z] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) mesh(g, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), dark, x, 0.05, z);
  mesh(g, new THREE.BoxGeometry(1.27, 0.06, 0.87), toon('#ffffff'), 0, 1.6, 0);                       // a white band round it
  // the lit window, set in a dark frame
  // the window stands proud of the front: a lit back panel, the goods, a frame and glass
  mesh(g, new THREE.PlaneGeometry(0.92, 1.02), new THREE.MeshBasicMaterial({ color: '#f2f8ff' }), -0.09, 1.46, 0.432);
  for (const [w, h, x, y] of [[0.98, 0.04, -0.09, 1.98], [0.98, 0.04, -0.09, 0.94], [0.04, 1.08, -0.56, 1.46], [0.04, 1.08, 0.38, 1.46]] as const) mesh(g, new THREE.BoxGeometry(w, h, 0.14), dark, x, y, 0.49);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.02), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.18, shininess: 100, depthWrite: false })); glass.position.set(-0.09, 1.46, 0.555); g.add(glass);
  const drinks = [['#e8473f', 'can'], ['#3b5bb5', 'can'], ['#c98d3a', 'pet'], ['#3fae5a', 'pet'], ['#ffd447', 'can'], ['#f1e2c9', 'pet'], ['#7a2a1a', 'can'], ['#e9f6ff', 'pet']] as const;
  for (let r = 0; r < 3; r++) {
    const y = 1.06 + r * 0.33;
    mesh(g, new THREE.BoxGeometry(0.9, 0.015, 0.1), toon('#c9ced6'), -0.09, y, 0.49);
    for (let k = 0; k < 6; k++) {
      const [c, kind] = drinks[(k + r * 3 + seed) % drinks.length], x = -0.47 + k * 0.152;
      if (kind === 'can') { mesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.15, 12), toon(c), x, y + 0.085, 0.49); mesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.012, 12), chrome, x, y + 0.166, 0.49); }
      else { mesh(g, new THREE.CylinderGeometry(0.042, 0.045, 0.16, 12), toon(c), x, y + 0.09, 0.49); mesh(g, new THREE.CylinderGeometry(0.02, 0.035, 0.05, 10), toon(c), x, y + 0.195, 0.49); mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.025, 10), toon('#ffffff'), x, y + 0.23, 0.49); }
      mesh(g, new THREE.BoxGeometry(0.1, 0.035, 0.01), toon('#ffffff'), x, y - 0.035, 0.545);          // price tag
      mesh(g, new THREE.BoxGeometry(0.05, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: '#ffd447' }), x, y - 0.07, 0.545); // button
    }
  }
  // the money panel on the right: coin slot, note slot, a small display, the return lever
  const px = 0.5;
  mesh(g, new THREE.BoxGeometry(0.2, 0.9, 0.03), dark, px, 1.4, 0.44);
  mesh(g, new THREE.PlaneGeometry(0.14, 0.06), new THREE.MeshBasicMaterial({ color: '#7fe0a0' }), px, 1.75, 0.457);
  mesh(g, new THREE.BoxGeometry(0.06, 0.1, 0.02), chrome, px, 1.58, 0.46);
  mesh(g, new THREE.BoxGeometry(0.004, 0.06, 0.03), INK, px, 1.58, 0.47);
  mesh(g, new THREE.BoxGeometry(0.14, 0.05, 0.02), chrome, px, 1.42, 0.46);
  mesh(g, new THREE.BoxGeometry(0.11, 0.008, 0.03), INK, px, 1.42, 0.47);
  rod(g, V(px - 0.03, 1.25, 0.47), V(px + 0.04, 1.25, 0.47), 0.012, chrome);
  mesh(g, new THREE.BoxGeometry(0.1, 0.08, 0.06), dark, px, 1.05, 0.45);                            // change cup
  // the pick-up flap, recessed under a lip
  mesh(g, new THREE.BoxGeometry(0.9, 0.3, 0.05), dark, -0.09, 0.42, 0.43);
  const flap = mesh(g, new THREE.BoxGeometry(0.84, 0.24, 0.02), toon('#3a3d44'), -0.09, 0.42, 0.455); flap.rotation.x = 0.12;
  mesh(g, new THREE.BoxGeometry(0.94, 0.04, 0.06), body, -0.09, 0.58, 0.45);
  const head = text('啾啾 DRINKS', 1.1, 0.22, '#ffffff', color); head.position.set(0, 1.93, 0.452); g.add(head);
  const lab = text('冷飲 ・ 熱飲', 0.5, 0.1, color, '#ffffff'); lab.position.set(-0.09, 0.8, 0.452); g.add(lab);
  // vents and a plug on the back
  for (let k = 0; k < 6; k++) mesh(g, new THREE.BoxGeometry(0.7, 0.03, 0.01), dark, 0, 0.45 + k * 0.08, -0.43);
  rod(g, V(0.4, 0.3, -0.43), V(0.55, 0.01, -0.6), 0.012, dark);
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
