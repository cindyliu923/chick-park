import * as THREE from 'three';
import { INK, outline, toon } from './chick';

// Band instruments. Guitar, bass and sax are held; the keyboard and mic stand stay put.
// Held instruments are built with their "up" along +y so the chick can tilt them.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function stringed(bodyCol: string, neckLen: number, size: number) {
  const g = new THREE.Group();
  const body = toon(bodyCol);
  const lower = outline(new THREE.Mesh(new THREE.SphereGeometry(0.28 * size, 20, 14), body), 1.06);
  lower.scale.z = 0.35; g.add(lower);
  const upper = outline(new THREE.Mesh(new THREE.SphereGeometry(0.21 * size, 20, 14), body), 1.06);
  upper.scale.z = 0.35; upper.position.y = 0.3 * size; g.add(upper);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.07 * size, 18), INK); hole.position.set(0, 0.12 * size, 0.1 * size); g.add(hole);
  const neck = outline(new THREE.Mesh(new THREE.BoxGeometry(0.07, neckLen, 0.05), toon('#8a5a3b')), 1.1);
  neck.position.y = 0.3 * size + neckLen / 2; g.add(neck);
  const head = outline(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.05), toon('#3b2a20')), 1.1);
  head.position.y = 0.3 * size + neckLen + 0.06; g.add(head);
  const strings = new THREE.Mesh(new THREE.BoxGeometry(0.04, neckLen + 0.3 * size, 0.005), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
  strings.position.set(0, (neckLen + 0.3 * size) / 2 - 0.05, 0.1 * size); g.add(strings);
  return g;
}

export function guitarModel() { return stringed('#e8473f', 0.55, 1); }
export function bassModel() { return stringed('#5b8def', 0.75, 1.12); }

export function saxModel() {
  const g = new THREE.Group();
  const gold = toon('#f2c14e');
  const curve = new THREE.CatmullRomCurve3([V(0, 0.55, 0), V(0, 0.2, 0.02), V(0, -0.15, 0.05), V(0.05, -0.32, 0.12), V(0.14, -0.3, 0.2)]);
  g.add(outline(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.05, 10), gold), 1.12));
  const bell = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.18, 16, 1, true), toon('#f2c14e', { side: THREE.DoubleSide })), 1.08);
  bell.position.set(0.16, -0.22, 0.22); bell.rotation.z = -0.4; g.add(bell);
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.12, 8), INK); mouth.position.set(0, 0.6, 0); g.add(mouth);
  for (let i = 0; i < 4; i++) { const key = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), toon('#fff6e0')); key.position.set(0, 0.35 - i * 0.13, 0.05); g.add(key); }
  return g;
}

/** Keyboard on an X stand; the keys face the player standing at -z. */
export function keyboardModel() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.05), INK);
    leg.position.set(s * 0.45, 0.45, 0); leg.rotation.x = s * 0.5; g.add(leg);
    const leg2 = leg.clone(); leg2.rotation.x = -s * 0.5; leg2.position.x = -s * 0.45; g.add(leg2);
  }
  const body = outline(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.42), toon('#3b3b40')), 1.04);
  body.position.y = 0.92; g.add(body);
  const keys = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.02, 0.22), toon('#ffffff')); keys.position.set(0, 0.98, -0.06); g.add(keys);
  for (let i = 0; i < 12; i++) {
    if ([2, 6, 9].includes(i % 7)) continue;
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.12), INK); k.position.set(-0.6 + i * 0.105, 1.0, -0.02); g.add(k);
  }
  return g;
}

export function micStandModel() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 16), INK); base.position.y = 0.03; g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8), toon('#9aa3ad')); pole.position.y = 0.7; g.add(pole);
  const mic = outline(new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), toon('#d7dde6')), 1.1); mic.position.set(0, 1.42, -0.06); g.add(mic);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.18, 10), INK); grip.position.set(0, 1.32, -0.02); grip.rotation.x = 0.4; g.add(grip);
  return g;
}

/** A small stand that shows a held instrument when nobody is playing it. */
export function onStand(model: THREE.Object3D) {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 12), INK); stand.position.y = 0.06; g.add(stand);
  model.position.y = 0.45; model.rotation.x = -0.15; g.add(model);
  return g;
}

/** a fishing rod pointing up along +y, with a reel near the handle; the tip is at y = 2.2 */
export function rodModel() {
  const g = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.035, 2.2, 8), toon('#a8784a')); rod.position.y = 1.1; g.add(rod);
  const grip = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.35, 10), toon('#3b5bb5')), 1.1); grip.position.y = 0.15; g.add(grip);
  const reel = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14), toon('#d7dde6')), 1.1); reel.rotation.z = Math.PI / 2; reel.position.set(0.08, 0.4, 0); g.add(reel);
  const tip = new THREE.Object3D(); tip.name = 'tip'; tip.position.y = 2.2; g.add(tip);
  return g;
}

export function heldModel(id: string): THREE.Object3D | null {
  if (id === 'rod') return rodModel();
  if (id === 'guitar') return guitarModel();
  if (id === 'bass') return bassModel();
  if (id === 'sax') return saxModel();
  return null;
}
