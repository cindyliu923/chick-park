import * as THREE from 'three';
const plain = <T extends THREE.Material>(m: T) => { m.userData.plain = true; return m; };
import { toon } from './chick';
import { mergeGroup } from './bake';

// Things you can ride, built like the real ones. Front is +z; they stand on y = 0.
// A Taiwanese 125cc scooter, and an upright city bicycle with a basket.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), m2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  m2.position.copy(a).add(b).multiplyScalar(0.5); m2.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m2); return m2;
}
/** a side profile (points as [forward z, height y]) extruded across to width w, edges rounded */
function profile(pts: [number, number][], w: number, m: THREE.Material, bevel = 0.04) {
  const curve = new THREE.SplineCurve(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const sh = new THREE.Shape(curve.getPoints(pts.length * 5));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12 });
  geo.rotateY(-Math.PI / 2); geo.translate((w - bevel * 2) / 2, 0, 0);
  return new THREE.Mesh(geo, m);
}
const chromeM = () => plain(new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 90, specular: '#ffffff' }));
const paintM = (c: string) => plain(new THREE.MeshPhongMaterial({ color: c, shininess: 60, specular: '#ffffff' }));

function scooterWheel(g: THREE.Group, z: number, r: number) {
  const w = new THREE.Group(); w.position.set(0, r, z); g.add(w);
  const tire = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.055, 10, 24), toon('#202024')); tire.rotation.y = Math.PI / 2; w.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.08, r - 0.08, 0.07, 20), chromeM()); rim.rotation.z = Math.PI / 2; w.add(rim);
  for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, r * 1.4), toon('#3a3d44')); sp.rotation.x = (k / 5) * Math.PI; w.add(sp); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), toon('#3a3d44')); hub.rotation.z = Math.PI / 2; w.add(hub);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.01, 20), chromeM()); disc.rotation.z = Math.PI / 2; disc.position.x = -0.05; w.add(disc);
  return w;
}

/** a 125cc scooter: rounded body panels, leg shield and floorboard, seat, headlight in the handlebar
 *  cover, mirrors, front fork and fender, the engine and swingarm on the left, an exhaust on the right,
 *  tail light, grab rail and number plate */
export function scooterModel(color: string, riding = false) {
  const g = new THREE.Group();
  const body = paintM(color), trim = toon('#3a3d44'), black = toon('#1d1e22'), chrome = chromeM();
  const R = 0.24, FZ = 0.62, RZ = -0.62;
  // rear body round the engine, under the seat
  const rear = profile([[-0.94, 0.5], [-0.96, 0.62], [-0.84, 0.73], [-0.4, 0.76], [0.02, 0.7], [0.1, 0.5], [0.0, 0.34], [-0.5, 0.36], [-0.9, 0.44]], 0.4, body);
  g.add(rear);
  // the seat: a padded saddle with a seam
  const seat = profile([[-0.86, 0.72], [-0.84, 0.82], [-0.6, 0.87], [-0.2, 0.86], [0.04, 0.8], [0.02, 0.72], [-0.4, 0.74]], 0.34, toon('#2b2420'), 0.05);
  g.add(seat);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.006, 4, 24, Math.PI), toon('#6b5a4a')); seam.rotation.set(0, Math.PI / 2, Math.PI / 2); seam.scale.set(1, 3.5, 1); seam.position.set(0, 0.84, -0.4); g.add(seam);
  // floorboard with a rubber mat, and the side skirt under it
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.42), trim); floor.position.set(0, 0.32, 0.22); g.add(floor);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.01, 0.36), black); mat.position.set(0, 0.35, 0.22); g.add(mat);
  const skirt = profile([[-0.1, 0.18], [0.45, 0.18], [0.48, 0.3], [-0.1, 0.32]], 0.36, trim, 0.02); g.add(skirt);
  // leg shield and front body
  g.add(profile([[0.4, 0.3], [0.5, 0.34], [0.66, 0.62], [0.7, 0.88], [0.62, 1.0], [0.5, 1.0], [0.44, 0.86], [0.4, 0.55]], 0.44, body));
  // handlebar cover with the headlight in front and the speedo on top
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), body); head.rotation.z = Math.PI / 2; head.position.set(0, 1.1, 0.56); head.scale.set(1, 1, 0.9); g.add(head);
  const light = new THREE.Mesh(new THREE.CircleGeometry(0.075, 18), new THREE.MeshBasicMaterial({ color: '#fff4cc' })); light.scale.x = 1.6; light.position.set(0, 1.1, 0.665); g.add(light);
  const lightRim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 18), chrome); lightRim.scale.x = 1.6; lightRim.position.set(0, 1.1, 0.66); g.add(lightRim);
  const speedo = new THREE.Mesh(new THREE.CircleGeometry(0.06, 18), new THREE.MeshBasicMaterial({ color: '#cfeeff' })); speedo.rotation.x = -1.0; speedo.position.set(0, 1.2, 0.5); g.add(speedo);
  const winker = new THREE.MeshBasicMaterial({ color: '#ffb347' });
  for (const s of [-1, 1]) {
    const wk = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), winker); wk.scale.set(1.6, 1, 1); wk.position.set(s * 0.25, 1.1, 0.6); g.add(wk);
    // bars, grips and brake levers
    // (while riding, the bars reach out past the rider so you can see your hands on the grips)
    const bw = riding ? 0.8 : 0.48;
    rod(g, V(s * 0.12, 1.13, 0.5), V(s * (bw - 0.12), 1.15, 0.44), 0.016, chrome);
    rod(g, V(s * (bw - 0.12), 1.15, 0.44), V(s * bw, 1.15, 0.41), 0.03, black);
    rod(g, V(s * (bw - 0.15), 1.17, 0.46), V(s * (bw - 0.02), 1.14, 0.5), 0.008, chrome);
    // mirrors on stalks
    const mw = riding ? 0.72 : 0.39;
    rod(g, V(s * 0.28, 1.16, 0.46), V(s * mw, 1.5, 0.43), 0.009, black);
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), black); mir.scale.set(1.2, 0.8, 0.35); mir.position.set(s * (mw + 0.01), 1.52, 0.43); g.add(mir);
  }
  // front fork, fender and wheel
  for (const s of [-1, 1]) rod(g, V(s * 0.07, 0.95, 0.56), V(s * 0.07, R, FZ), 0.022, chrome);
  const fender = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.06, 6, 16, Math.PI * 0.65), body); fender.rotation.set(0, Math.PI / 2, 0.55); fender.position.set(0, R, FZ); fender.scale.set(1, 1, 1.4); g.add(fender);
  scooterWheel(g, FZ, R);
  // engine and swingarm on the left, the exhaust on the right, the rear wheel
  const eng = profile([[-0.66, 0.12], [-0.05, 0.22], [0.02, 0.36], [-0.3, 0.42], [-0.66, 0.34]], 0.12, toon('#4a4e56'), 0.02); eng.position.x = -0.2; g.add(eng);
  const fins = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.25), toon('#5d6370')); fins.position.set(-0.27, 0.3, -0.15); g.add(fins);
  const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.45, 14), chrome); muff.rotation.x = Math.PI / 2 - 0.25; muff.position.set(0.2, 0.33, -0.66); g.add(muff);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.3), toon('#2b2d33')); shield.position.set(0.265, 0.36, -0.62); shield.rotation.x = -0.25; g.add(shield);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), toon('#2b2d33')); tip.rotation.x = Math.PI / 2 - 0.25; tip.position.set(0.2, 0.39, -0.9); g.add(tip);
  scooterWheel(g, RZ, R - 0.01);
  const shock = rod(g, V(0.18, 0.28, -0.6), V(0.18, 0.62, -0.5), 0.02, toon('#e8473f'));
  shock.add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 10), chrome));
  // tail: light, number plate, grab rail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); tail.position.set(0, 0.66, -0.97); tail.rotation.x = 0.4; g.add(tail);
  const pc = document.createElement('canvas'); pc.width = 128; pc.height = 64; const px = pc.getContext('2d')!;
  px.fillStyle = '#ffffff'; px.fillRect(0, 0, 128, 64); px.strokeStyle = '#2b2d33'; px.lineWidth = 4; px.strokeRect(2, 2, 124, 60);
  px.fillStyle = '#1d1e22'; px.font = '900 30px sans-serif'; px.textAlign = 'center'; px.textBaseline = 'middle'; px.fillText('CHK-123', 64, 34);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc) })); plate.position.set(0, 0.46, -0.98); plate.rotation.y = Math.PI; plate.rotation.x = 0.2; g.add(plate);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 6, 20, Math.PI), chrome); rail.rotation.set(-Math.PI / 2, 0, 0); rail.position.set(0, 0.8, -0.82); rail.scale.set(1, 0.8, 1); g.add(rail);
  // the side stand: down while parked, folded up along the frame while riding
  if (riding) rod(g, V(-0.18, 0.2, -0.05), V(-0.2, 0.24, -0.32), 0.012, trim);
  else rod(g, V(-0.18, 0.2, -0.05), V(-0.3, 0.01, -0.12), 0.012, trim);
  return g;
}

/** an upright city bicycle: spoked wheels, a step-through frame, fork, mudguards, saddle, bars and grips,
 *  chain and pedals, a kickstand, and (optionally) a wire basket on the front */
export function bikeModel(color: string, basket = true, riding = false) {
  const g = new THREE.Group();
  const fr = paintM(color), chrome = chromeM(), rubber = toon('#2b2b30');
  const R = V(0, 0.33, -0.52), F = V(0, 0.33, 0.52), B = V(0, 0.3, -0.04), S = V(0, 0.76, -0.2), H = V(0, 0.8, 0.36), Hb = V(0, 0.64, 0.4);
  for (const w of [R, F]) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 8, 28), rubber); tire.rotation.y = Math.PI / 2; tire.position.copy(w); g.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.01, 6, 28), chrome); rim.rotation.y = Math.PI / 2; rim.position.copy(w); g.add(rim);
    for (let sp = 0; sp < 8; sp++) { const an = (sp / 8) * Math.PI; rod(g, w.clone().add(V(0, Math.sin(an) * 0.28, Math.cos(an) * 0.28)), w.clone().add(V(0, -Math.sin(an) * 0.28, -Math.cos(an) * 0.28)), 0.004, chrome, 4); }
    rod(g, w.clone().add(V(-0.05, 0, 0)), w.clone().add(V(0.05, 0, 0)), 0.025, chrome);
    const mg = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.028, 4, 16, Math.PI * 0.55), fr); mg.rotation.y = Math.PI / 2; mg.rotation.x = w === R ? 0.15 : 1.25; mg.position.copy(w); g.add(mg);
  }
  // a step-through frame: the down tube sweeps low so it's easy to get on
  rod(g, S, B, 0.02, fr);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([B, V(0, 0.36, 0.15), V(0, 0.52, 0.34), Hb]), 16, 0.024, 8), fr));
  for (const sx of [-0.05, 0.05]) { rod(g, B, R.clone().add(V(sx, 0, 0)), 0.012, fr); rod(g, S, R.clone().add(V(sx, 0, 0)), 0.012, fr); rod(g, Hb, F.clone().add(V(sx, 0, 0)), 0.014, chrome); }
  rod(g, Hb, H, 0.022, fr);
  rod(g, H, V(0, 0.95, 0.3), 0.016, chrome);
  // swept-back city bars with grips and a bell
  const bw = riding ? 0.66 : 0.3;
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-bw, 0.97, 0.12), V(-bw * 0.7, 0.97, 0.28), V(0, 0.95, 0.3), V(bw * 0.7, 0.97, 0.28), V(bw, 0.97, 0.12)]), 20, 0.015, 6), chrome));
  for (const sx of [-1, 1]) rod(g, V(sx * bw, 0.97, 0.12), V(sx * (bw + 0.01), 0.97, 0.0), 0.024, rubber);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), chrome); bell.position.set(-0.15, 0.97, 0.29); g.add(bell);
  // seat post and a sprung saddle
  rod(g, S, V(0, 0.86, -0.23), 0.014, chrome);
  const seat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), toon('#3a2a24')); seat.scale.set(1.0, 0.35, 1.5); seat.position.set(0, 0.89, -0.24); g.add(seat);
  for (const sx of [-0.05, 0.05]) { const spring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 4, 10), chrome); spring.position.set(sx, 0.86, -0.32); spring.scale.y = 1.6; g.add(spring); }
  // chainring, chain guard, cranks and pedals
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20), chrome); ring.rotation.z = Math.PI / 2; ring.position.set(0.06, 0.3, -0.04); g.add(ring);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, 0.5), fr); guard.position.set(0.08, 0.32, -0.28); g.add(guard);
  rod(g, V(0.07, 0.3, -0.04), V(0.07, 0.17, 0.03), 0.01, chrome); rod(g, V(-0.07, 0.3, -0.04), V(-0.07, 0.43, -0.11), 0.01, chrome);
  for (const [px, py, pz] of [[0.11, 0.17, 0.03], [-0.11, 0.43, -0.11]]) { const pd = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.05), rubber); pd.position.set(px, py, pz); g.add(pd); }
  // kickstand: down on the left while parked, flipped up against the chainstay while riding
  if (riding) rod(g, V(-0.04, 0.3, -0.12), V(-0.05, 0.33, -0.42), 0.01, chrome);
  else rod(g, V(-0.04, 0.3, -0.12), V(-0.16, 0.01, -0.2), 0.01, chrome);
  // a front lamp and a rear reflector
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.05, 12), chrome); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.72, 0.46); g.add(lamp);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: '#fff4cc' })); lens.position.set(0, 0.72, 0.486); g.add(lens);
  const refl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); refl.position.set(0, 0.6, -0.78); g.add(refl);
  if (basket) {
    const bk = new THREE.Group(); bk.position.set(0, 0.86, 0.5); g.add(bk);
    const wire = toon('#d9dde3');
    bk.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.24), wire));
    for (const [w, d, x, z] of [[0.34, 0.012, 0, 0.12], [0.34, 0.012, 0, -0.12], [0.012, 0.24, 0.17, 0], [0.012, 0.24, -0.17, 0]] as const) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d), new THREE.MeshLambertMaterial({ color: '#d9dde3', transparent: true, opacity: 0.55 })); side.position.set(x, 0.1, z); bk.add(side);
      const rimB = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.015, d + 0.01), wire); rimB.position.set(x, 0.2, z); bk.add(rimB);
    }
    rod(g, V(0, 0.86, 0.38), V(0, 0.6, 0.44), 0.008, chrome);
  }
  return g;
}

/** the model for a rideable thing in SCOOTERS */
/** vehicles are built life-size for a chick: a touch bigger than for a person, so the rider sits
 *  on the seat with the bars and mirrors showing either side of them */
export const VEHICLE_SCALE = 1.35;
/** each look is built (and merged) once; every vehicle of that look is a copy sharing its shapes */
const modelCache = new Map<string, THREE.Object3D>();
export function vehicleModel(v: { kind: 'scooter' | 'bike' | 'skate'; color: string; id: string }, riding = false) {
  const key = `${v.kind}|${v.color}|${v.kind === 'bike' && v.id !== 'bike1'}|${riding}`;
  let m = modelCache.get(key);
  if (!m) { m = buildVehicle(v, riding); modelCache.set(key, m); }
  return m.clone();
}
function buildVehicle(v: { kind: 'scooter' | 'bike' | 'skate'; color: string; id: string }, riding: boolean) {
  if (v.kind === 'skate') return mergeGroup(skateboardModel(v.color)); // made to a chick's size already
  const g = v.kind === 'bike' ? bikeModel(v.color, v.id !== 'bike1', riding) : scooterModel(v.color, riding);
  g.scale.setScalar(VEHICLE_SCALE);
  // the rider sits on the back of the seat, so the front of the vehicle shows ahead of them
  if (riding) g.position.z = v.kind === "bike" ? 0.4 : 0.55;
  return mergeGroup(g);
}

/** A skateboard, to a chick's size: a seven-ply maple deck in the popsicle shape with the nose and
 *  tail kicked up, black grip tape on top (a little short of the edge, so the wood shows), a printed
 *  graphic underneath; two trucks (baseplate, kingpin with its rubber bushings, hanger and axle) and
 *  four urethane wheels with their bearings. Front is +z; the wheels stand on y = 0. */
export function skateboardModel(color: string) {
  const g = new THREE.Group();
  const L = 1.5, W = 0.42, T = 0.035, kick = 0.3, rise = 0.12, deckY = 0.17;
  // the deck: a stadium outline, the ends bent up into the kicks
  const outline = (w: number, l: number) => { const sh = new THREE.Shape(), r = w / 2; sh.moveTo(-r, -l / 2 + r); sh.lineTo(-r, l / 2 - r); sh.absarc(0, l / 2 - r, r, Math.PI, 0, true); sh.lineTo(r, -l / 2 + r); sh.absarc(0, -l / 2 + r, r, 0, Math.PI, true); return sh; };
  const bend = (geo: THREE.BufferGeometry) => {
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const z = P.getZ(i), e = Math.abs(z) - (L / 2 - kick); if (e > 0) P.setY(i, P.getY(i) + Math.pow(e / kick, 1.6) * rise); }
    geo.computeVertexNormals(); return geo;
  };
  const slab = (w: number, l: number, t: number) => { const geo = new THREE.ExtrudeGeometry(outline(w, l), { depth: t, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }); geo.rotateX(Math.PI / 2); geo.translate(0, t, 0); return bend(geo); };
  const ply = new THREE.Mesh(slab(W, L, T), toon('#e3c48f')); ply.position.y = deckY; g.add(ply); // the maple edge
  const graphic = new THREE.Mesh(slab(W - 0.012, L - 0.012, 0.012), toon(color)); graphic.position.y = deckY - 0.008; g.add(graphic); // the printed underside
  const grip = new THREE.Mesh(slab(W - 0.03, L - 0.03, 0.006), toon('#26262b')); grip.position.y = deckY + T + 0.004; g.add(grip);
  // a stripe of the graphic across the underside
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, 0.004, 0.12), toon('#fff6df')); stripe.position.set(0, deckY - 0.012, 0.1); g.add(stripe);
  const metal = toon('#c9ced6'), dark = toon('#5a6068'), bush = toon('#ffb347'), wheelM = toon('#fff1d0'), bearing = toon('#8f969e');
  for (const z of [-0.5, 0.5]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.2), dark); base.position.set(0, deckY - 0.015, z); g.add(base);
    for (const sx of [-0.05, 0.05]) for (const sz of [-0.07, 0.07]) { const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6), metal); bolt.position.set(sx, deckY + T + 0.012, z + sz); g.add(bolt); }
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 8), metal); pin.position.set(0, deckY - 0.06, z - Math.sign(z) * 0.03); pin.rotation.x = Math.sign(z) * 0.5; g.add(pin);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), bush); b1.position.set(0, deckY - 0.05, z - Math.sign(z) * 0.03); g.add(b1);
    const hanger = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.2, 4, 10), metal); hanger.rotation.z = Math.PI / 2; hanger.position.set(0, 0.075, z); g.add(hanger);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.07, 8), metal); neck.position.set(0, 0.115, z); g.add(neck);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), metal); axle.rotation.z = Math.PI / 2; axle.position.set(0, 0.07, z); g.add(axle);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), wheelM); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.21, 0.07, z); g.add(w);
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.062, 10), bearing); br.rotation.z = Math.PI / 2; br.position.set(sx * 0.21, 0.07, z); g.add(br);
    }
  }
  return g;
}
/** the top of a skateboard's deck, where a rider's feet go */
export const SKATE_DECK = 0.21;

