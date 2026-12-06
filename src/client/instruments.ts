import * as THREE from 'three';
const plain = <T extends THREE.Material>(m: T) => { m.userData.plain = true; return m; };
import { INK, outline, toon } from './chick';
import { taperedTube } from './boats';

// Band instruments. Guitar, bass and sax are held; the keyboard and mic stand stay put.
// Held instruments are built with their "up" along +y so the chick can tilt them.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const steel = () => plain(new THREE.MeshPhongMaterial({ color: '#d9dee4', shininess: 80, specular: '#ffffff' }));
const lacquer = (c: string) => plain(new THREE.MeshPhongMaterial({ color: c, shininess: 70, specular: '#ffffff' }));
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), m2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  m2.position.copy(a).add(b).multiplyScalar(0.5); m2.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m2); return m2;
}
/** a flat outline (right half given as [halfWidth, y] points, bottom to top), extruded to a body */
function bodyShape(half: [number, number][], depth: number, faceMat: THREE.Material, sideMat: THREE.Material) {
  const right = new THREE.SplineCurve(half.map(([w, y]) => new THREE.Vector2(w, y))).getPoints(60);
  const sh = new THREE.Shape([...right, ...right.slice().reverse().map((p) => new THREE.Vector2(-p.x, p.y))]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, [faceMat, sideMat]);
}
/** neck, fretboard, frets, nut, headstock with tuners, and the strings down to `bridgeY` */
function neckAndStrings(g: THREE.Group, y0: number, len: number, strings: number, bridgeY: number, front: number, oneSidedHead: boolean) {
  const maple = toon('#c99a5e'), rosewood = toon('#3a2418');
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.07, len, 0.045), maple); neck.position.set(0, y0 + len / 2, front - 0.03); g.add(neck);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.068, len + 0.08, 0.012), rosewood); board.position.set(0, y0 + len / 2 - 0.04, front - 0.002); g.add(board);
  const fretM = toon('#e6e6e6');
  for (let k = 1; k < 16; k++) {
    const y = y0 + len - len * (1 - Math.pow(2, -k / 12)) * 1.55; // frets crowd together toward the body
    if (y < y0 - 0.02) break;
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.005, 0.016), fretM); f.position.set(0, y, front + 0.002); g.add(f);
    if ([3, 5, 7, 9, 12].includes(k)) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10), toon('#f4efe6')); dot.position.set(0, y + 0.02, front + 0.005); g.add(dot); }
  }
  const top = y0 + len;
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.02), toon('#f4efe6')); nut.position.set(0, top, front + 0.004); g.add(nut);
  const head = new THREE.Mesh(new THREE.BoxGeometry(oneSidedHead ? 0.1 : 0.09, 0.2, 0.03), rosewood); head.position.set(oneSidedHead ? 0.02 : 0, top + 0.1, front - 0.03); head.rotation.x = -0.18; g.add(head);
  const chrome = steel();
  for (let i = 0; i < strings; i++) {
    const side = oneSidedHead ? 1 : (i < strings / 2 ? -1 : 1), row = oneSidedHead ? i : i % (strings / 2);
    const py = top + 0.05 + row * (oneSidedHead ? 0.045 : 0.06);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), chrome); peg.rotation.z = Math.PI / 2; peg.position.set(side * 0.07 + (oneSidedHead ? 0.02 : 0), py, front - 0.04); g.add(peg);
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.02), chrome); btn.position.set(side * 0.1 + (oneSidedHead ? 0.02 : 0), py, front - 0.04); g.add(btn);
  }
  const strM = new THREE.MeshBasicMaterial({ color: '#f1ead8' });
  for (let i = 0; i < strings; i++) {
    const x = (i / (strings - 1) - 0.5) * (strings > 4 ? 0.05 : 0.045), xb = (i / (strings - 1) - 0.5) * (strings > 4 ? 0.07 : 0.06);
    rod(g, V(xb, bridgeY, front + 0.012), V(x, top, front + 0.012), 0.0018 + (strings - i) * 0.0003, strM, 4);
  }
}

/** an acoustic guitar: a figure-of-eight spruce top with dark binding, round soundhole and bridge */
export function guitarModel() {
  const g = new THREE.Group();
  const top = toon('#e9bf84'), sides = toon('#7a3b22');
  const body = bodyShape([[0, -0.36], [0.17, -0.34], [0.26, -0.27], [0.29, -0.14], [0.24, -0.02], [0.19, 0.04], [0.21, 0.13], [0.2, 0.22], [0.13, 0.29], [0, 0.31]], 0.1, top, sides);
  g.add(body);
  const front = 0.058;
  // a ring of red and cream round the soundhole
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), INK); hole.position.set(0, 0.1, front); g.add(hole);
  for (const [r, c] of [[0.085, '#c0392b'], [0.095, '#f4efe6'], [0.1, '#3a2418']] as const) { const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.008, r, 32), toon(c)); ring.position.set(0, 0.1, front + 0.001); g.add(ring); }
  const guard = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20, -0.4, 1.6), toon('#3a2418')); guard.position.set(0.04, 0.03, front + 0.001); g.add(guard);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.014), toon('#3a2418')); bridge.position.set(0, -0.17, front + 0.004); g.add(bridge);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.005, 0.01), toon('#f4efe6')); saddle.position.set(0, -0.16, front + 0.012); g.add(saddle);
  neckAndStrings(g, 0.28, 0.5, 6, -0.16, front, false);
  return g;
}

/** an electric bass: an offset double-cutaway body, pickguard, two pickups and four strings */
export function bassModel() {
  const g = new THREE.Group();
  const paint = lacquer('#3d6fd6');
  const body = bodyShape([[0, -0.4], [0.16, -0.38], [0.26, -0.3], [0.28, -0.17], [0.2, -0.03], [0.21, 0.08], [0.27, 0.2], [0.2, 0.24], [0.1, 0.12], [0.06, 0.16], [0, 0.17]], 0.07, paint, paint);
  g.add(body);
  const front = 0.043;
  const guard = bodyShape([[0, -0.3], [0.14, -0.28], [0.19, -0.18], [0.13, -0.04], [0.14, 0.08], [0.06, 0.12], [0, 0.13]], 0.004, toon('#f4f1ea'), toon('#f4f1ea'));
  guard.position.set(-0.03, 0, front); g.add(guard);
  for (const [y, w] of [[-0.06, 0.12], [-0.17, 0.11]] as const) {
    const pu = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, 0.016), INK); pu.position.set(0, y, front + 0.008); g.add(pu);
    for (let k = 0; k < 4; k++) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 8), steel()); pole.rotation.x = Math.PI / 2; pole.position.set(-0.03 + k * 0.02, y, front + 0.017); g.add(pole); }
  }
  for (const [x, y] of [[0.13, -0.24], [0.16, -0.3], [0.19, -0.36]] as const) { const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 12), steel()); knob.rotation.x = Math.PI / 2; knob.position.set(x, y, front + 0.012); g.add(knob); }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.015), steel()); bridge.position.set(0, -0.3, front + 0.007); g.add(bridge);
  neckAndStrings(g, 0.15, 0.75, 4, -0.3, front, true);
  return g;
}

/** an alto sax: a conical brass body with a U-bend and flared bell, key cups up the front, neck and mouthpiece */
export function saxModel() {
  const g = new THREE.Group();
  const brass = new THREE.MeshPhongMaterial({ color: '#e3b44a', shininess: 90, specular: '#fff2c4', side: THREE.DoubleSide });
  const body = new THREE.CatmullRomCurve3([V(0, 0.42, 0), V(0, 0.1, 0.005), V(0, -0.2, 0.01), V(0.02, -0.33, 0.05), V(0.08, -0.38, 0.12), V(0.13, -0.32, 0.18), V(0.15, -0.18, 0.21)]);
  g.add(new THREE.Mesh(taperedTube(body, (t) => 0.026 + t * 0.045, 50, 14), brass));
  // the bell: a flare opening up and out, with a rolled rim
  const prof: THREE.Vector2[] = []; for (let i = 0; i <= 10; i++) { const u = i / 10; prof.push(new THREE.Vector2(0.07 + Math.pow(u, 2.2) * 0.075, u * 0.14)); }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), brass); bell.position.set(0.15, -0.19, 0.21); bell.rotation.z = -0.12; g.add(bell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.009, 6, 28), brass); rim.rotation.x = Math.PI / 2; rim.position.set(0.15 + 0.017, -0.05, 0.21); g.add(rim);
  // neck bending toward the player, a black mouthpiece with its ligature
  const neckC = new THREE.CatmullRomCurve3([V(0, 0.41, 0), V(0, 0.5, -0.01), V(0, 0.56, -0.06), V(0, 0.58, -0.12)]);
  g.add(new THREE.Mesh(taperedTube(neckC, (t) => 0.024 - t * 0.008, 16, 10), brass));
  const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.017, 0.08, 10), INK); mp.rotation.x = Math.PI / 2 - 0.2; mp.position.set(0, 0.585, -0.16); g.add(mp);
  const lig = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 6, 12), steel()); lig.position.set(0, 0.583, -0.145); lig.rotation.x = 0.2; g.add(lig);
  // key cups with pearl touches down the front, and the rods linking them
  const pearl = toon('#f6efe2');
  for (let i = 0; i < 9; i++) {
    const t = 0.06 + i * 0.07, p = body.getPointAt(t), r = 0.026 + t * 0.045;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.012, 14), brass); cup.rotation.x = Math.PI / 2; cup.position.set(p.x, p.y, p.z + r + 0.004); g.add(cup);
    if (i % 2 === 0) { const touch = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 10), pearl); touch.rotation.x = Math.PI / 2; touch.position.set(p.x, p.y, p.z + r + 0.013); g.add(touch); }
    const side = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.01, 12), brass); side.rotation.z = Math.PI / 2; side.position.set(p.x + r + 0.004, p.y - 0.02, p.z); g.add(side);
  }
  rod(g, V(0.03, 0.36, 0.03), V(0.035, -0.18, 0.04), 0.004, brass, 5);
  return g;
}

/** a stage piano on an X stand, its keys facing the player at -z, with a sustain pedal on the floor */
export function keyboardModel() {
  const g = new THREE.Group();
  const tube = toon('#2b2d33'), rubber = toon('#151515');
  // the X stand: two crossed frames of square tube, rubber feet, a lock knob in the middle
  for (const sx of [-0.5, 0.5]) {
    rod(g, V(sx, 0.02, -0.28), V(sx, 0.86, 0.22), 0.025, tube); rod(g, V(sx, 0.02, 0.28), V(sx, 0.86, -0.22), 0.025, tube);
    for (const z of [-0.28, 0.28]) { const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.08), rubber); foot.position.set(sx, 0.02, z); g.add(foot); }
    for (const z of [-0.22, 0.22]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.14), rubber); arm.position.set(sx, 0.88, z * 0.8); g.add(arm); }
  }
  rod(g, V(-0.5, 0.44, 0), V(0.5, 0.44, 0), 0.02, tube);
  const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12), toon('#c0392b')); lock.rotation.z = Math.PI / 2; lock.position.set(0.54, 0.44, 0); g.add(lock);
  // the piano: a dark body with rounded end cheeks
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.36), lacquer('#26272c')); body.position.set(0, 0.95, 0); g.add(body);
  for (const sx of [-1, 1]) { const cheek = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 4, 10), lacquer('#26272c')); cheek.rotation.x = Math.PI / 2; cheek.position.set(sx * 0.66, 0.96, 0); cheek.scale.set(0.8, 1, 1); g.add(cheek); }
  // keys: four octaves of white keys with the black keys in twos and threes
  const whites = 28, kw = 1.12 / whites, x0 = -0.5;
  const white = toon('#fbfaf6'), black = toon('#121214');
  for (let i = 0; i < whites; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(kw - 0.003, 0.022, 0.17), white); k.position.set(x0 + (i + 0.5) * kw, 1.005, -0.09); g.add(k); }
  for (let i = 0; i < whites - 1; i++) {
    if (![0, 1, 3, 4, 5].includes(i % 7)) continue;
    const k = new THREE.Mesh(new THREE.BoxGeometry(kw * 0.55, 0.03, 0.1), black); k.position.set(x0 + (i + 1) * kw, 1.022, -0.05); g.add(k);
  }
  // pitch and mod wheels to the left, a panel with knobs, sliders and a little screen behind the keys
  for (const dx of [-0.6, -0.56]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 16), rubber); w.rotation.z = Math.PI / 2; w.position.set(dx, 1.0, -0.1); g.add(w); }
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.02, 0.12), toon('#3a3c44')); panel.position.set(0, 1.008, 0.1); g.add(panel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.05), new THREE.MeshBasicMaterial({ color: '#7fe0ff' })); screen.rotation.x = -Math.PI / 2; screen.position.set(0, 1.02, 0.1); g.add(screen);
  for (let k = 0; k < 6; k++) { const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), k % 3 ? toon('#d9dee4') : toon('#e8473f')); kn.position.set(-0.45 + k * 0.06, 1.025, 0.1); g.add(kn); }
  for (let k = 0; k < 4; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.06), toon('#d9dee4')); sl.position.set(0.2 + k * 0.05, 1.022, 0.1); g.add(sl); }
  // sustain pedal on the floor with its cable up to the back
  const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.2), rubber); pedal.position.set(0.15, 0.02, -0.45); pedal.rotation.x = 0.08; g.add(pedal);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.15, 0.03, -0.35), V(0.3, 0.02, 0.05), V(0.45, 0.4, 0.2), V(0.5, 0.95, 0.18)]), 20, 0.008, 5), rubber));
  return g;
}

/** a boom mic stand on a tripod, with a mic in its clip and the cable running down */
export function micStandModel() {
  const g = new THREE.Group();
  const black = toon('#1d1e22'), chrome = steel();
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; rod(g, V(0, 0.22, 0), V(Math.sin(a) * 0.32, 0.01, Math.cos(a) * 0.32), 0.012, black); }
  rod(g, V(0, 0.18, 0), V(0, 1.15, 0), 0.016, black); rod(g, V(0, 1.15, 0), V(0, 1.28, 0), 0.012, chrome);
  const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), black); clutch.position.y = 1.15; g.add(clutch);
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), black); knuckle.position.y = 1.3; g.add(knuckle);
  rod(g, V(0, 1.3, 0.12), V(0, 1.42, -0.18), 0.01, black);        // boom arm, out toward the singer
  const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), black); weight.rotation.x = 1.2; weight.position.set(0, 1.28, 0.14); g.add(weight);
  // the mic: a tapered handle and a ball grille
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.15, 14), black); handle.position.set(0, 1.44, -0.24); handle.rotation.x = -1.2; g.add(handle);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.02, 14), chrome); ring.position.set(0, 1.46, -0.3); ring.rotation.x = -1.2; g.add(ring);
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d')!;
  gx.fillStyle = '#c9ced6'; gx.fillRect(0, 0, 64, 64); gx.strokeStyle = '#6b7079'; gx.lineWidth = 1;
  for (let k = 0; k < 64; k += 4) { gx.beginPath(); gx.moveTo(k, 0); gx.lineTo(k, 64); gx.moveTo(0, k); gx.lineTo(64, k); gx.stroke(); }
  const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(4, 2);
  const grille = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), new THREE.MeshPhongMaterial({ map: gt, shininess: 60 })); grille.position.set(0, 1.475, -0.33); g.add(grille);
  const clip = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12, Math.PI * 1.4), black); clip.position.set(0, 1.43, -0.2); clip.rotation.y = Math.PI / 2; g.add(clip);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.4, -0.19), V(0, 1.3, -0.05), V(0.02, 0.9, 0.0), V(0.03, 0.5, 0.0), V(0.1, 0.02, -0.15), V(0.4, 0.01, -0.3)]), 30, 0.007, 5), black));
  return g;
}

/** A small stand that shows a held instrument when nobody is playing it. */
export function onStand(model: THREE.Object3D) {
  const g = new THREE.Group();
  const black = toon('#1d1e22');
  // a folding guitar stand: three splayed legs, a padded cradle, and a neck yoke at the top
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI; rod(g, V(0, 0.2, 0.05), V(Math.sin(a) * 0.22, 0.01, Math.cos(a) * 0.22 + 0.05), 0.012, black); }
  rod(g, V(0, 0.15, 0.05), V(0, 0.95, -0.05), 0.012, black);
  const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.08), toon('#3a3a40')); cradle.position.set(0, 0.12, 0.1); g.add(cradle);
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 12, Math.PI), black); yoke.position.set(0, 0.95, -0.05); yoke.rotation.z = Math.PI; g.add(yoke);
  model.position.set(0, 0.5, 0.08); model.rotation.x = -0.12; g.add(model);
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

/** a five-piece drum kit for a drummer sitting at -z facing +z: kick, rack tom, floor tom, snare,
 *  hi-hat, crash and ride on boom stands, and a stool. Returns the crash so it can shake. */
/** where the drummer sits, in the kit's frame (before its scale) */
export const DRUM_SEAT = { z: -0.78, y: 0.34 };
/** the kit is built life-size and scaled up to suit the chicks */
export const DRUM_SCALE = 1.3;

export function drumKitModel() {
  const kit = new THREE.Group();
  const shell = new THREE.MeshPhongMaterial({ color: '#2f5fb3', shininess: 90, specular: '#cfe0ff' });
  const head = toon('#f6f1e4'), chrome = steel(), black = toon('#1d1e22');
  const bronze = new THREE.MeshPhongMaterial({ color: '#d8a74a', shininess: 100, specular: '#fff0c0', side: THREE.DoubleSide });
  /** a drum along its local y axis: shell, heads, hoops, and tension lugs round it */
  const drum = (r: number, h: number, lugs: number) => {
    const d = new THREE.Group();
    d.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), shell));
    for (const s of [-1, 1]) {
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.97, 0.004, 28), head); hd.position.y = s * (h / 2 + 0.002); d.add(hd);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 28), chrome); hoop.rotation.x = Math.PI / 2; hoop.position.y = s * h / 2; d.add(hoop);
    }
    for (let k = 0; k < lugs; k++) { const a = (k / lugs) * Math.PI * 2; const lug = new THREE.Mesh(new THREE.BoxGeometry(0.02, h * 0.45, 0.025), chrome); lug.position.set(Math.sin(a) * (r + 0.012), 0, Math.cos(a) * (r + 0.012)); lug.rotation.y = a; d.add(lug); }
    return d;
  };
  const cymbal = (r: number) => {
    const prof = [new THREE.Vector2(0.005, 0.03), new THREE.Vector2(r * 0.18, 0.028), new THREE.Vector2(r * 0.22, 0.012), new THREE.Vector2(r, 0)];
    const c = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), bronze);
    const grooves = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.95, 32, 6), new THREE.MeshBasicMaterial({ color: '#b5862f', transparent: true, opacity: 0.25, side: THREE.DoubleSide })); grooves.rotation.x = -Math.PI / 2; grooves.position.y = 0.005; c.add(grooves);
    return c;
  };
  const tripod = (x: number, z: number, h: number) => {
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; rod(kit, V(x, 0.25, z), V(x + Math.sin(a) * 0.25, 0.01, z + Math.cos(a) * 0.25), 0.01, chrome); }
    rod(kit, V(x, 0.2, z), V(x, h, z), 0.012, chrome);
  };
  // kick drum on its side, front head with the band's name, and its pedal
  const kick = drum(0.34, 0.42, 8); kick.rotation.x = Math.PI / 2; kick.position.set(0, 0.36, 0.5); kit.add(kick);
  const lc = document.createElement('canvas'); lc.width = lc.height = 128; const lx = lc.getContext('2d')!;
  lx.fillStyle = '#f6f1e4'; lx.beginPath(); lx.arc(64, 64, 64, 0, Math.PI * 2); lx.fill();
  lx.fillStyle = '#2f5fb3'; lx.font = '900 34px sans-serif'; lx.textAlign = 'center'; lx.textBaseline = 'middle'; lx.fillText('啾啾', 64, 58); lx.font = '700 16px sans-serif'; lx.fillText('BAND', 64, 88);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lc) })); logo.position.set(0, 0.36, 0.716); kit.add(logo);
  for (const s of [-1, 1]) rod(kit, V(s * 0.25, 0.2, 0.6), V(s * 0.38, 0.0, 0.66), 0.01, chrome); // spurs
  const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.24), black); pedal.position.set(0, 0.03, 0.18); pedal.rotation.x = 0.15; kit.add(pedal);
  rod(kit, V(0, 0.05, 0.28), V(0, 0.3, 0.27), 0.008, chrome);
  const beater = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), toon('#f4efe6')); beater.position.set(0, 0.3, 0.27); kit.add(beater);
  // a rack tom on the kick, tilted toward the drummer
  const tom = drum(0.15, 0.16, 6); tom.position.set(0.12, 0.84, 0.42); tom.rotation.x = -0.45; kit.add(tom);
  rod(kit, V(0, 0.68, 0.5), V(0.1, 0.78, 0.44), 0.012, chrome);
  // floor tom on three legs
  const ftom = drum(0.22, 0.34, 8); ftom.position.set(0.55, 0.42, 0.1); kit.add(ftom);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; rod(kit, V(0.55 + Math.sin(a) * 0.235, 0.5, 0.1 + Math.cos(a) * 0.235), V(0.55 + Math.sin(a) * 0.29, 0, 0.1 + Math.cos(a) * 0.29), 0.01, chrome); }
  // snare on its stand between the knees, a touch tilted
  const snare = drum(0.17, 0.11, 8); snare.position.set(-0.3, 0.6, 0.12); snare.rotation.z = 0.08; kit.add(snare);
  tripod(-0.3, 0.12, 0.55);
  // hi-hat: two cymbals on a stand with a pedal
  tripod(-0.62, 0.2, 0.95);
  for (const y of [0.92, 0.945]) { const hh = cymbal(0.18); hh.position.set(-0.62, y, 0.2); if (y > 0.93) hh.rotation.x = Math.PI; kit.add(hh); }
  rod(kit, V(-0.62, 0.95, 0.2), V(-0.62, 1.1, 0.2), 0.006, chrome);
  const hhPedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.2), black); hhPedal.position.set(-0.62, 0.03, 0.0); kit.add(hhPedal);
  // crash and ride on boom stands
  tripod(-0.5, 0.75, 1.15); rod(kit, V(-0.5, 1.15, 0.75), V(-0.38, 1.38, 0.62), 0.01, chrome);
  const crash = cymbal(0.24); crash.position.set(-0.38, 1.4, 0.62); crash.rotation.z = 0.25; kit.add(crash);
  tripod(0.85, 0.55, 1.05); rod(kit, V(0.85, 1.05, 0.55), V(0.72, 1.25, 0.45), 0.01, chrome);
  const ride = cymbal(0.28); ride.position.set(0.72, 1.27, 0.45); ride.rotation.z = -0.2; kit.add(ride);
  // the drum stool
  // (the drummer is big: the throne sits well back, low enough for them to sit on with their
  // feet reaching the pedals, see DRUM_SEAT)
  const sz = DRUM_SEAT.z, sy = DRUM_SEAT.y;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.1, 20), black); seat.position.set(0, sy, sz); kit.add(seat);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI / 3; rod(kit, V(0, sy - 0.1, sz), V(Math.sin(a) * 0.3, 0.01, sz + Math.cos(a) * 0.3), 0.012, chrome); }
  rod(kit, V(0, sy * 0.4, sz), V(0, sy - 0.05, sz), 0.022, chrome);
  // a pair of sticks resting on the snare
  for (const s of [-1, 1]) rod(kit, V(-0.42, 0.67, 0.08 + s * 0.02), V(-0.12, 0.66, 0.2 + s * 0.02), 0.007, toon('#e1c08a'));
  return { kit, crash };
}
