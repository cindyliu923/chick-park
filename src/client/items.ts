import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ITEMS } from '../shared/constants';
import { INK, buildCup, heartGeo, outline, toon } from './chick';

// Hand-held food and keepsakes. Drinks reuse the clear boba cup.
// Everything is built around the hand at the origin, roughly 0.5 units tall.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sph = (r: number, c: string, ol = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), toon(c)); return ol ? outline(m, ol) : m; };
const stick = (len: number, c = '#e0b07a') => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 6), toon(c)); m.userData.keep = true; return m; };
const box = (w: number, h: number, d: number, c: string, ol = 1.06) => outline(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)), ol);
// what eating does to each part (see eating.ts): a container stays, a drink's level goes down,
// what floats on it goes down with it, and what's inside shows only below the level
const keep = <T extends THREE.Object3D>(o: T) => { o.userData.keep = true; return o; };
const liquid = <T extends THREE.Object3D>(o: T, depth = 0) => { o.userData.liquid = true; if (depth) o.userData.depth = depth; return o; };
const floats = <T extends THREE.Object3D>(o: T) => { o.userData.float = true; return o; };
const inside = <T extends THREE.Object3D>(o: T) => { o.userData.inside = true; return o; };

function waffle(choco: boolean) {
  const g = new THREE.Group();
  const w = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 24), toon('#f2c14e')), 1.06);
  w.rotation.x = Math.PI / 2; g.add(w);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.02), toon('#d99a2b')); d.position.set(i * 0.12, j * 0.12, 0.04); g.add(d);
  }
  if (choco) for (let i = -1; i <= 1; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.02), toon('#6b3f24')); s.position.set(0, i * 0.11, 0.06); s.rotation.z = 0.3; g.add(s); }
  const cream = sph(0.09, '#ffffff', 1.08); cream.position.set(0.05, 0.12, 0.08); g.add(cream);
  const berry = sph(0.055, choco ? '#6b3f24' : '#ff4d4d', 1.1); berry.position.set(0.07, 0.2, 0.1); g.add(berry);
  return g;
}

function chickCakes() {
  const g = new THREE.Group();
  const bag = keep(box(0.34, 0.3, 0.18, '#fff6df')); bag.position.y = -0.05; g.add(bag);
  for (const x of [-0.09, 0.0, 0.09]) {
    const c = sph(0.075, '#ffd447', 1.08); c.position.set(x, 0.14 + (x === 0 ? 0.04 : 0), 0); g.add(c);
    const beak = sph(0.02, '#ff8a3d'); beak.position.set(x, 0.14 + (x === 0 ? 0.04 : 0), 0.075); g.add(beak);
  }
  return g;
}

function flan() {
  const g = new THREE.Group();
  const cup = keep(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.22, 20), toon('#ffffff')), 1.06)); g.add(cup);
  // (eaten with the spoon: the custard goes down in its cup, the caramel staying on top of it)
  const p = liquid(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 20), toon('#ffd166')), 1.06)); p.position.y = 0.17; g.add(p);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 20), toon('#c97b2a')); top.position.y = 0.25; top.userData.float = true; g.add(top);
  const spoon = stick(0.3, '#d7dde6'); spoon.position.set(0.08, 0.3, 0); spoon.rotation.z = -0.4; g.add(spoon);
  return g;
}

/** 地瓜球 as they're really sold: a little paper bag heaped with golden balls and a bamboo pick */
function qqBag() {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.24, 14, 1, true), toon('#e9d3a6', { side: THREE.DoubleSide }));
  bag.position.y = 0.12; g.add(keep(outline(bag, 1.06)));
  g.add(keep(new THREE.Mesh(new THREE.CircleGeometry(0.1, 14).rotateX(-Math.PI / 2).translate(0, 0.005, 0), toon('#e9d3a6'))));
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.121, 0.115, 0.05, 14, 1, true), toon('#e8473f', { side: THREE.DoubleSide })); stripe.position.y = 0.1; g.add(keep(stripe));
  const ball = toon('#f2a541'), ball2 = toon('#e8963a');
  for (let k = 0; k < 9; k++) {
    const a = k * 2.1, r = k < 6 ? 0.06 : 0.02, b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), k % 2 ? ball : ball2);
    b.position.set(Math.cos(a) * r, 0.25 + (k < 6 ? 0 : 0.05), Math.sin(a) * r); g.add(b);
  }
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 5), toon('#d9b77a')); pick.position.set(0.04, 0.33, 0.02); pick.rotation.z = -0.35; g.add(keep(pick));
  return g;
}

function skewer(balls: { r: number; c: string }[], cup?: string) {
  const g = new THREE.Group();
  if (cup) {
    const c = keep(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.22, 16), toon(cup)), 1.06)); c.position.y = -0.1; g.add(c);
  }
  const s = stick(0.75); s.position.y = 0.15; g.add(s);
  let y = cup ? 0.08 : 0.05;
  for (const b of balls) { y += b.r; const m = sph(b.r, b.c, 1.08); m.position.y = y; g.add(m); y += b.r * 0.9; }
  return g;
}

function grilledCorn() {
  const g = new THREE.Group();
  const s = stick(0.6); s.position.y = -0.05; g.add(s);
  const cob = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.42, 14), toon('#e9b44c')), 1.06); cob.position.y = 0.3; g.add(cob);
  for (let i = 0; i < 18; i++) {
    const k = sph(0.025, i % 4 === 0 ? '#9a5a24' : '#f2c14e'); const a = (i / 6) * Math.PI * 2;
    k.position.set(Math.cos(a) * 0.088, 0.14 + Math.floor(i / 6) * 0.12, Math.sin(a) * 0.088); g.add(k);
  }
  return g;
}

function cottonCandy() {
  const g = new THREE.Group();
  const s = stick(0.6); s.position.y = 0; g.add(s);
  for (const [x, y, z, r] of [[0, 0.42, 0, 0.2], [0.12, 0.36, 0.05, 0.14], [-0.12, 0.38, 0, 0.14], [0, 0.55, 0.03, 0.14], [0.02, 0.36, 0.13, 0.13]]) {
    const p = sph(r, '#ffc6d9', 1.05); p.position.set(x, y, z); g.add(p);
  }
  return g;
}

function paperBag(fill: THREE.Object3D) {
  const g = new THREE.Group();
  const bag = keep(box(0.3, 0.3, 0.16, '#ffffff')); bag.position.y = -0.04; g.add(bag);
  const stripe = keep(new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.05, 0.17), toon('#e8473f'))); stripe.position.y = 0.02; g.add(stripe);
  fill.position.y = 0.14; g.add(fill);
  return g;
}

function scallionPancake() {
  const p = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 20), toon('#f6d58e')), 1.06);
  p.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const d = sph(0.018, '#3fae5a'); d.position.set(Math.cos(i) * 0.08, Math.sin(i) * 0.08, 0.03); p.add(d); }
  return paperBag(p);
}

function balloon() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.6, 4), INK); s.position.y = 0.8; g.add(s);
  const cols = ['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a', '#c9a7ff'];
  const b = sph(0.32, cols[Math.floor(Math.random() * cols.length)], 1.05); b.scale.y = 1.18; b.position.y = 1.95; g.add(b);
  const shine = sph(0.06, '#ffffff'); shine.position.set(-0.12, 2.08, 0.25); g.add(shine);
  const knot = sph(0.04, '#ff7aa8'); knot.position.y = 1.58; g.add(knot);
  g.userData.balloon = b;
  return g;
}

/** a paper pinwheel on a stick: four curled vanes in two colours pinned at the middle */
function pinwheel() {
  const g = new THREE.Group();
  const st = stick(0.7, '#ffffff'); st.position.y = 0.35; g.add(st);
  const head = new THREE.Group(); head.position.set(0, 0.72, 0.03); g.add(head);
  const cols = ['#ff5a6e', '#ffd447', '#5bb8f0', '#7ed36a'];
  for (let k = 0; k < 4; k++) {
    // each vane: a triangle from the middle, its tip folded back to the pin
    const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.2, 0.02), new THREE.Vector2(0.17, 0.17)]);
    const v = new THREE.Mesh(new THREE.ShapeGeometry(sh), toon(cols[k], { side: THREE.DoubleSide })); v.rotation.z = (k * Math.PI) / 2; v.rotation.y = 0.25; head.add(v);
  }
  const pin = sph(0.025, '#ffffff', 1.1); pin.position.z = 0.02; head.add(pin);
  g.userData.spin = head;
  return g;
}

/** a soft chick plush: a round yellow body, an orange beak, stitched eyes, stubby wings and a tuft */
function plushChick() {
  const g = new THREE.Group();
  const body = sph(0.17, '#ffd447', 1.05); body.scale.set(1, 0.95, 0.95); body.position.y = 0.17; g.add(body);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 8), toon('#ff8a3c')); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.2, 0.17); g.add(beak);
  for (const s of [-1, 1]) {
    const eye = sph(0.018, '#2b2d33'); eye.position.set(s * 0.06, 0.25, 0.145); g.add(eye);
    const cheek = sph(0.025, '#ffb3c4'); cheek.scale.z = 0.3; cheek.position.set(s * 0.1, 0.19, 0.13); g.add(cheek);
    const wing = sph(0.06, '#f2c230'); wing.scale.set(0.5, 1, 0.8); wing.position.set(s * 0.16, 0.15, 0); wing.rotation.z = s * 0.4; g.add(wing);
    const foot = sph(0.04, '#ff8a3c'); foot.scale.set(1, 0.4, 1.3); foot.position.set(s * 0.06, 0.02, 0.07); g.add(foot);
  }
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), toon('#ffd447')); tuft.position.y = 0.36; tuft.rotation.z = 0.3; g.add(tuft);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.005), toon('#ffffff')); tag.position.set(0.15, 0.05, -0.06); g.add(tag); // the sewn-in label
  return g;
}

/** the big prize: a brown bear plush with a lighter muzzle and tummy, round ears and a red bow */
function plushBear() {
  const g = new THREE.Group();
  const fur = '#b07a4a', light = '#e8c9a0';
  const body = sph(0.2, fur, 1.05); body.scale.set(1, 1.1, 0.9); body.position.y = 0.24; g.add(body);
  const tummy = sph(0.12, light); tummy.scale.z = 0.4; tummy.position.set(0, 0.22, 0.16); g.add(tummy);
  const head = sph(0.17, fur, 1.05); head.position.y = 0.56; g.add(head);
  const muzzle = sph(0.07, light); muzzle.scale.z = 0.7; muzzle.position.set(0, 0.52, 0.15); g.add(muzzle);
  const nose = sph(0.025, '#3a2618'); nose.position.set(0, 0.54, 0.205); g.add(nose);
  for (const s of [-1, 1]) {
    const ear = sph(0.06, fur, 1.06); ear.position.set(s * 0.13, 0.7, 0); g.add(ear);
    const inner = sph(0.035, light); inner.scale.z = 0.4; inner.position.set(s * 0.13, 0.7, 0.04); g.add(inner);
    const eye = sph(0.02, '#2b2d33'); eye.position.set(s * 0.06, 0.6, 0.15); g.add(eye);
    const arm = sph(0.07, fur, 1.05); arm.scale.set(0.8, 1.4, 0.8); arm.position.set(s * 0.2, 0.3, 0.05); arm.rotation.z = s * 0.5; g.add(arm);
    const leg = sph(0.08, fur, 1.05); leg.scale.set(1, 0.8, 1.4); leg.position.set(s * 0.11, 0.07, 0.12); g.add(leg);
    const pad = sph(0.045, light); pad.scale.z = 0.3; pad.position.set(s * 0.11, 0.07, 0.22); g.add(pad);
  }
  for (const s of [-1, 1]) { const loop = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon('#e8473f')); loop.scale.set(1.2, 0.7, 0.5); loop.position.set(s * 0.06, 0.42, 0.13); g.add(loop); }
  const knot = sph(0.025, '#c9302c'); knot.position.set(0, 0.42, 0.15); g.add(knot);
  return g;
}

/**
 * A little goldfish, nose toward +x: a round, deep body, a big floaty double tail, a back fin,
 * small side fins and dark eyes. `s` is its length in metres.
 */
export function goldfishModel(s = 0.16, body = '#ff7a1c', belly = '#ffb347') {
  const g = new THREE.Group();
  const bm = toon(body), fm = new THREE.MeshToonMaterial({ color: belly, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const b = new THREE.Mesh(new THREE.SphereGeometry(s * 0.32, 14, 10), bm); b.scale.set(1.25, 1.0, 0.75); g.add(b);
  const head = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 12, 8), toon(belly)); head.position.set(s * 0.25, -s * 0.02, 0); head.scale.set(1, 0.9, 0.85); g.add(head);
  // the double tail: two wide, rounded fans splayed apart
  for (const sz of [-1, 1]) {
    const fan = new THREE.Mesh(new THREE.CircleGeometry(s * 0.36, 16, -Math.PI / 2.6, Math.PI / 1.3), fm);
    fan.position.set(-s * 0.36, 0, sz * s * 0.06); fan.rotation.set(0, Math.PI + sz * 0.45, 0); fan.scale.set(1, 1.15, 1); g.add(fan);
  }
  const dorsal = new THREE.Mesh(new THREE.CircleGeometry(s * 0.2, 12, 0, Math.PI), fm); dorsal.position.set(-s * 0.02, s * 0.26, 0); dorsal.scale.set(1.3, 0.8, 1); g.add(dorsal);
  for (const sz of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.CircleGeometry(s * 0.1, 10, 0, Math.PI), fm); pec.position.set(s * 0.12, -s * 0.12, sz * s * 0.2); pec.rotation.set(sz * 0.8, 0, -0.6); g.add(pec);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.045, 8, 6), INK); eye.position.set(s * 0.36, s * 0.04, sz * s * 0.13); g.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(s * 0.015, 6, 4), toon('#ffffff')); shine.position.set(s * 0.39, s * 0.06, sz * s * 0.15); g.add(shine);
  }
  return g;
}

function goldfishBag() {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.45, depthWrite: false }));
  bag.scale.y = 1.15; g.add(bag);
  const tie = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 10), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.6 }));
  tie.position.y = 0.27; g.add(tie);
  const fish = goldfishModel(0.2); fish.position.set(0.02, -0.03, 0); g.add(fish);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16), toon('#e8473f')); loop.position.y = 0.38; g.add(loop);
  g.userData.fish = fish;
  return g;
}

function iceCream() {
  const g = new THREE.Group();
  const cone = outline(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 16), toon('#e0a95a')), 1.06);
  cone.rotation.x = Math.PI; cone.position.y = -0.05; g.add(cone);
  [[0.13, 0.15], [0.1, 0.25], [0.065, 0.33]].forEach(([r, y]) => {
    const s = outline(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon('#fff6e6')), 1.06); s.scale.y = 0.75; s.position.y = y; g.add(s);
  });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 10), toon('#fff6e6')); tip.position.y = 0.4; g.add(tip);
  return g;
}

function onigiri() {
  // a soft triangle: rounded corners and bevelled edges, with a strip of nori at the bottom
  const g = new THREE.Group();
  const pts = [V(0, 0.19, 0), V(-0.18, -0.12, 0), V(0.18, -0.12, 0)];
  const sh = new THREE.Shape(), r = 0.075;
  for (let i = 0; i < 3; i++) {
    const p = pts[i], prev = pts[(i + 2) % 3], next = pts[(i + 1) % 3];
    const a = p.clone().lerp(prev, r / p.distanceTo(prev)), b = p.clone().lerp(next, r / p.distanceTo(next));
    if (i === 0) sh.moveTo(a.x, a.y); else sh.lineTo(a.x, a.y);
    sh.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 5, curveSegments: 10 });
  geo.translate(0, 0, -0.04);
  riceTex ??= grainy('#ffffff', ['#ecece2', '#fbfbf6', '#e2e2d6'], 420, 3.2);
  riceTex.repeat.set(4, 4);
  const rice = outline(new THREE.Mesh(geo, toon('#ffffff', { map: riceTex })), 1.05);
  rice.position.y = 0.06; g.add(rice);
  const nori = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.17), toon('#2f3a2f'));
  nori.position.y = -0.01; g.add(nori);
  for (const s of [-1, 1]) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), toon('#2b1d14')); dot.position.set(s * 0.05, 0.12, 0.085); g.add(dot); }
  return g;
}

/** 蛋餅: a rolled egg crepe cut into slices, on a paper plate with a dab of soy paste */
function danbing() {
  const g = new THREE.Group();
  const plate = keep(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.02, 20), toon('#ffffff'))); g.add(plate);
  for (let k = 0; k < 4; k++) {
    const sl = new THREE.Group(); sl.position.set(-0.13 + k * 0.088, 0.055, 0); sl.rotation.y = 0.15; g.add(sl);
    const roll = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 14), toon('#f2d08f')), 1.08); roll.rotation.z = Math.PI / 2; sl.add(roll);
    const egg = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.012, 6, 12), toon('#ffd447')); egg.rotation.y = Math.PI / 2; egg.position.x = 0.041; sl.add(egg);
    const scal = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), toon('#5aa55a')); scal.position.set(0.042, 0.01, 0.01); sl.add(scal);
  }
  const sauce = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 6), toon('#5a2a14')); sauce.scale.y = 0.3; sauce.position.set(0.12, 0.02, 0.1); g.add(sauce);
  return g;
}
/** 蘿蔔糕: pan-fried turnip cakes, golden on top, in a paper tray */
function turnipCake() {
  const g = new THREE.Group();
  const tray = keep(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.2), toon('#f4efe6'))); g.add(tray);
  for (let k = 0; k < 3; k++) { const c = box(0.08, 0.05, 0.12, '#f1e6c8', 1.08); c.position.set(-0.09 + k * 0.09, 0.045, 0); c.rotation.y = (k - 1) * 0.1; g.add(c); const crust = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.115), toon('#d9953f')); crust.position.set(-0.09 + k * 0.09, 0.072, 0); crust.rotation.y = (k - 1) * 0.1; g.add(crust); }
  return g;
}
/** 鐵板麵: noodles in black-pepper sauce with a sunny egg, in a takeaway box */
function ironNoodle() {
  const g = new THREE.Group();
  const bx = keep(box(0.3, 0.08, 0.22, '#ffffff', 1.05)); bx.position.y = 0.04; g.add(bx);
  const sauce = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.01, 0.19), toon('#7a4a2a')); sauce.position.y = 0.085; g.add(sauce);
  for (let k = 0; k < 10; k++) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.03 + (k % 3) * 0.008, 0.006, 4, 10), toon('#e9c77a')); n.rotation.x = Math.PI / 2; n.position.set(-0.1 + (k % 5) * 0.05, 0.092, -0.05 + Math.floor(k / 5) * 0.08); g.add(n); }
  const white = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), toon('#ffffff')); white.rotation.x = -Math.PI / 2; white.position.set(0.06, 0.1, 0.03); g.add(white);
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), toon('#ffb52e')); yolk.scale.y = 0.5; yolk.position.set(0.06, 0.105, 0.03); g.add(yolk);
  return g;
}
/** 豬排漢堡: a sesame bun with a breaded pork cutlet, lettuce and a slice of tomato, half in paper */
function porkBurger() {
  const g = new THREE.Group();
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.05, 18), toon('#e0a95a')); bottom.position.y = 0.025; g.add(outline(bottom, 1.06));
  const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.14, 0.015, 12), toon('#7fc45a')); lettuce.position.y = 0.058; g.add(lettuce);
  const pork = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), toon('#c98443')); pork.position.y = 0.085; pork.scale.z = 0.9; g.add(outline(pork, 1.05));
  const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14), toon('#e8473f')); tom.position.y = 0.112; g.add(tom);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#e0a95a')); top.scale.y = 0.6; top.position.y = 0.118; g.add(outline(top, 1.06));
  for (let k = 0; k < 8; k++) { const sd = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), toon('#fff6df')); const a = k * 0.8; sd.position.set(Math.cos(a) * 0.06, 0.19 - (k % 2) * 0.01, Math.sin(a) * 0.06); g.add(sd); }
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.08, 18, 1, true, Math.PI * 0.2, Math.PI * 1.1), toon('#fff6df', { side: THREE.DoubleSide })); wrap.position.y = 0.05; g.add(wrap); // (the paper goes down with the burger)
  return g;
}
/** 紫米飯糰: a Taiwanese rice roll of purple rice with you tiao inside, in a plastic wrap */
function purpleRice() {
  const g = new THREE.Group();
  const roll = outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.16, 8, 14), toon('#7a3f78')), 1.06); roll.rotation.z = Math.PI / 2; roll.position.y = 0.09; g.add(roll);
  const end = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), toon('#f2d08f')); end.rotation.y = Math.PI / 2; end.position.set(0.175, 0.09, 0); g.add(end);
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 14, 1, true), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); wrap.rotation.z = Math.PI / 2; wrap.position.set(-0.04, 0.09, 0); g.add(wrap);
  return g;
}
function toast() {
  const g = new THREE.Group();
  const crust = box(0.3, 0.3, 0.05, '#c98e5a'); g.add(crust);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#c98e5a')); top.scale.z = 0.17; top.position.y = 0.15; g.add(top);
  const bread = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.26, 0.052), toon('#fff0cc')); bread.position.z = 0.002; g.add(bread);
  const jam = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), toon('#e8473f')); jam.position.z = 0.03; g.add(jam);
  return g;
}

function pineappleBun() {
  const g = new THREE.Group();
  const bun = outline(new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#f2c14e')), 1.06);
  bun.scale.y = 0.75; bun.rotation.x = Math.PI / 2 - 0.2; g.add(bun);
  for (let i = -2; i <= 2; i++) for (const r of [0.6, -0.6]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.012), toon('#c98e2a')); l.position.set(0, i * 0.06, 0.13); l.rotation.z = r; g.add(l);
  }
  return g;
}

function bouquet() {
  const g = new THREE.Group();
  const wrap = outline(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 12, 1, true), toon('#ffd1dc', { side: THREE.DoubleSide })), 1.04);
  wrap.rotation.x = Math.PI; wrap.position.y = 0.05; g.add(wrap);
  const cols = ['#ff7aa8', '#ffd447', '#ffffff', '#c9a7ff', '#ff8a80'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, f = sph(0.075, cols[i % 5], 1.1);
    f.position.set(Math.cos(a) * 0.09, 0.3 + (i % 2) * 0.05, Math.sin(a) * 0.09); g.add(f);
    const c = sph(0.03, '#ffb347'); c.position.copy(f.position).add(V(0, 0.03, 0.05)); g.add(c);
  }
  const ribbon = new THREE.Mesh(heartGeo, toon('#ff4d6d', { side: THREE.DoubleSide })); ribbon.scale.setScalar(0.12); ribbon.position.set(0, -0.02, 0.17); g.add(ribbon);
  return g;
}

/** a canvas texture from a little painting function */
function painted(w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const grainy = (base: string, dots: string[], n: number, r: number) => painted(128, 128, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    x.fillStyle = dots[i % dots.length];
    x.beginPath(); x.ellipse(rnd() * 128, rnd() * 128, r * (0.6 + rnd() * 0.6), r * 0.45, rnd() * 3, 0, Math.PI * 2); x.fill();
  }
});

let breadTex: THREE.Texture | null = null, eggTex: THREE.Texture | null = null, riceTex: THREE.Texture | null = null;
function sandwich() {
  // a Japanese egg sando lying flat, cut side to the front: soft crustless bread,
  // a thick layer of egg salad with chunks of white, and a frill of lettuce
  breadTex ??= grainy('#fbf3e0', ['#efe0bf', '#fffaf0'], 260, 2.2);
  eggTex ??= grainy('#ffd95a', ['#fff8e6', '#ffe9a0', '#f2c040'], 120, 4.5);
  breadTex.repeat.set(5, 5); eggTex.repeat.set(5, 5);
  const g = new THREE.Group();
  const tri = new THREE.Shape(); tri.moveTo(-0.22, 0); tri.lineTo(0.22, 0); tri.lineTo(0, 0.3); tri.closePath();
  const layer = (h: number, bevel: number, grow = 0) => {
    const e = new THREE.ExtrudeGeometry(tri, { depth: h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9 + grow, bevelSegments: 4, curveSegments: 6 });
    e.rotateX(-Math.PI / 2); // lie flat: the cut edge is at the front (+z), the corner points back
    return e;
  };
  const bread = toon('#ffffff', { map: breadTex });
  const bottom = outline(new THREE.Mesh(layer(0.035, 0.018), bread), 1.04); bottom.position.y = 0.018; g.add(bottom);
  const lettuce = new THREE.Mesh(layer(0.012, 0.006, 0.012), toon('#8fd66b')); lettuce.position.y = 0.075; g.add(lettuce);
  const egg = new THREE.Mesh(layer(0.06, 0.02, 0.006), toon('#ffffff', { map: eggTex })); egg.position.y = 0.095; g.add(egg);
  const top = outline(new THREE.Mesh(layer(0.035, 0.018), bread), 1.04); top.position.y = 0.19; g.add(top);
  // a few egg-white chunks and a wavy lettuce edge poking out of the cut
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), toon(i % 2 ? '#fffaf0' : '#ffe9a0'));
    c.position.set(-0.17 + i * 0.068, 0.125 + (i % 3) * 0.012, 0.025); c.scale.set(1.3, 0.8, 0.6); g.add(c);
  }
  for (let i = 0; i < 9; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toon('#7cc95a'));
    l.position.set(-0.2 + i * 0.05, 0.082, 0.03); l.scale.set(1, 0.35, 0.7); g.add(l);
  }
  // stand it up a little so the filling faces whoever is looking
  g.rotation.x = 0.55;
  g.position.y = -0.08;
  const wrap = new THREE.Group(); wrap.add(g);
  return wrap;
}

function bunnyApple() {
  // a real apple wedge, skin side up, with the peel left on the back and cut into two ears
  const g = new THREE.Group(), r = 0.2, L = Math.PI / 3, phi0 = Math.PI / 2 - L / 2;
  const skin = painted(128, 128, (x) => {
    // u runs across the wedge, v from the stalk end (top of the canvas) to the bottom
    x.fillStyle = '#fff1c2'; x.fillRect(0, 0, 128, 128);
    const grd = x.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, '#d8202b'); grd.addColorStop(0.5, '#ff4b4b'); grd.addColorStop(1, '#d8202b');
    x.fillStyle = grd;
    // the peel covers the back half, with a deep V cut in it so two ears stick up
    x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 0); x.lineTo(128, 76); x.lineTo(100, 76); x.lineTo(64, 12); x.lineTo(28, 76); x.lineTo(0, 76); x.closePath(); x.fill();
    x.strokeStyle = '#b5121c'; x.lineWidth = 2; x.beginPath(); x.moveTo(100, 76); x.lineTo(64, 12); x.lineTo(28, 76); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(12, 6, 6, 50); x.fillRect(110, 6, 6, 50); // shine
  });
  const flesh = toon('#fff1c2', { side: THREE.DoubleSide });
  const peel = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 16, phi0, L, 0.12, Math.PI - 0.24), toon('#ffffff', { map: skin, side: THREE.DoubleSide }));
  g.add(peel);
  for (const phi of [phi0, phi0 + L]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.995, 20, -Math.PI / 2, Math.PI), flesh);
    face.rotation.y = Math.PI + phi; g.add(face);
    // the core line and a seed
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.012, r * 1.4), toon('#f0d78f', { side: THREE.DoubleSide }));
    core.rotation.y = Math.PI + phi; g.add(core);
  }
  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), toon('#5a3420')); seed.scale.set(0.7, 1.3, 0.7); seed.position.set(0, 0, 0.012); g.add(seed);
  g.scale.set(1, 0.95, 1.15);
  // lie it down: skin up, the ears (stalk end) at the back
  const lay = new THREE.Group(); g.rotation.x = -Math.PI / 2; lay.add(g);
  lay.rotation.x = 1.1; lay.position.y = -0.05;
  const out = new THREE.Group(); out.add(lay);
  lay.rotation.y = 0; out.rotation.y = 0.9; // show its side and the ears
  return out;
}

function lemonade() {
  // a glass tumbler of honey lemonade: ice, a floating lemon wheel, mint and a striped straw
  const g = new THREE.Group(), H = 0.42, R1 = 0.15, R0 = 0.125, bottom = -H / 2;
  const drink = new THREE.Mesh(new THREE.CylinderGeometry(R1 * 0.93, R0 * 0.9, H * 0.8, 24), toon('#ffe27a', { transparent: true, opacity: 0.88 }));
  drink.position.y = bottom + H * 0.4 + 0.01; g.add(liquid(drink));
  const surface = new THREE.Mesh(new THREE.CircleGeometry(R1 * 0.93, 24), toon('#fff3b5')); floats(surface); surface.rotation.x = -Math.PI / 2; surface.position.y = bottom + H * 0.8 + 0.012; g.add(surface);
  const iceM = toon('#f2fbff', { transparent: true, opacity: 0.75 });
  for (const [x, y, z, a] of [[-0.05, 0.1, 0.03, 0.4], [0.05, 0.12, -0.04, 1.1], [0.0, 0.04, 0.06, 0.8], [-0.04, 0.0, -0.05, 0.2]]) {
    const ice = inside(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.075), iceM)); ice.position.set(x, y, z); ice.rotation.set(a, a * 1.7, 0.3); g.add(ice);
  }
  const wheel = painted(128, 128, (x) => {
    x.fillStyle = '#f5d000'; x.beginPath(); x.arc(64, 64, 64, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fffbe0'; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffeb6b';
    for (let i = 0; i < 9; i++) { const a0 = (i / 9) * Math.PI * 2 + 0.06, a1 = ((i + 1) / 9) * Math.PI * 2 - 0.06; x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, 50, a0, a1); x.closePath(); x.fill(); }
  });
  const lemonM = toon('#ffffff', { map: wheel });
  const rimSlice = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.022, 24), [toon('#f5d000'), lemonM, lemonM]), 1.06);
  rimSlice.rotation.x = Math.PI / 2; rimSlice.rotation.z = 0.25; rimSlice.position.set(-R1 * 0.75, H / 2 - 0.01, 0.05); g.add(rimSlice);
  const floatSlice = floats(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.016, 20), [toon('#f5d000'), lemonM, lemonM]));
  floatSlice.rotation.x = 0.5; floatSlice.position.set(0.03, bottom + H * 0.62, 0.05); g.add(floatSlice);
  for (const [x, z, a] of [[0.05, 0.05, 0.5], [0.08, -0.01, 2.2]]) {
    const leaf = floats(new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 6), toon('#3fae5a'))); leaf.scale.set(1.3, 0.25, 0.6); leaf.rotation.y = a; leaf.position.set(x, bottom + H * 0.8 + 0.025, z); g.add(leaf);
  }
  const stripes = painted(32, 128, (x) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 32, 128); x.fillStyle = '#ffcf3a'; for (let i = 0; i < 128; i += 16) x.fillRect(0, i, 32, 8); });
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 10), toon('#ffffff', { map: stripes }));
  straw.position.set(0.05, 0.12, -0.02); straw.rotation.z = -0.15; g.add(straw);
  // the glass, with ink rims so it reads as a cartoon
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R1, R0, H, 28, 1, true), toon('#ffffff', { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  glass.renderOrder = 2; g.add(glass);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 0.03, 24), toon('#eef8ff', { transparent: true, opacity: 0.6 })); base.position.y = bottom + 0.015; g.add(base);
  for (const [y, rr] of [[H / 2, R1], [bottom, R0]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.01, 6, 32), INK); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
  }
  for (const s of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, H, 4), INK);
    edge.position.set(s * (R0 + R1) / 2, 0, 0); edge.rotation.z = -s * Math.atan2(R1 - R0, H); g.add(edge);
  }
  return g;
}

function racket() {
  // a badminton racket: a long shaft, an oval head with a string grid and a grip
  const g = new THREE.Group();
  const frame = outline(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 28), toon('#5b8def')), 1.12);
  frame.scale.y = 1.3; frame.position.y = 0.55; g.add(frame);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.165, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.7 }));
  strings.scale.y = 1.3; strings.position.y = 0.55; g.add(strings);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), toon('#c9c9d1')); shaft.position.y = 0.17; g.add(shaft);
  const grip = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.22, 10), toon('#ffffff')), 1.1); grip.position.y = -0.08; g.add(grip);
  g.rotation.z = -0.35;
  return g;
}

function paddle() {
  // a table-tennis bat: red rubber on one face, black on the other, a wooden handle
  const g = new THREE.Group();
  const blade = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 24), [toon('#c08d58'), toon('#e8473f'), toon('#2b2b30')]), 1.08);
  blade.rotation.x = Math.PI / 2; blade.scale.set(1, 1, 1.1); blade.position.y = 0.24; g.add(blade);
  const handle = outline(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.04), toon('#c08d58')), 1.08); handle.position.y = 0.02; g.add(handle);
  g.rotation.z = -0.3;
  return g;
}

/** a carton of fresh milk: a gable top, blue and white print */
function milkCarton() {
  const g = new THREE.Group();
  g.add(outline(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), toon('#ffffff')), 1.06));
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.162, 0.1, 0.162), toon('#3b6fd1')); band.position.y = -0.04; g.add(band);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.001, 0.115, 0.08, 4), toon('#ffffff')); roof.rotation.y = Math.PI / 4; roof.position.y = 0.17; roof.scale.z = 0.25; g.add(roof);
  const cow = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), INK); cow.position.set(0.03, 0.06, 0.081); g.add(cow);
  return g;
}
/** a cup of instant noodles with the foil lid peeled back and steam-ready noodles */
function cupNoodleItem() {
  const g = new THREE.Group();
  g.add(keep(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 20), toon('#e8473f')), 1.05)));
  const band = keep(new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.122, 0.06, 20), toon('#ffffff'))); band.position.y = 0.03; g.add(band);
  const noodles = new THREE.Mesh(new THREE.CircleGeometry(0.12, 18), toon('#f2d08f')); noodles.rotation.x = -Math.PI / 2; noodles.position.y = 0.105; g.add(liquid(noodles, 0.17));
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18, 0, Math.PI), toon('#d9dee4', { side: THREE.DoubleSide })); lid.rotation.x = -0.6; lid.position.set(0, 0.16, -0.06); g.add(keep(lid));
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.2, 0.01), toon('#ffffff')); fork.position.set(0.04, 0.17, 0.02); fork.rotation.z = -0.3; g.add(keep(fork));
  return g;
}
/** a tea egg in a little paper cup, its shell cracked into a marbled pattern */
function teaEgg() {
  const g = new THREE.Group();
  g.add(keep(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.08, 16), toon('#f4efe6')), 1.06)));
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), toon('#8a5a3a')); egg.scale.y = 1.25; egg.position.y = 0.09; g.add(outline(egg, 1.08));
  for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.004, 4, 16), toon('#5a3a22')); c.position.y = 0.09; c.scale.y = 1.25; c.rotation.set(k * 0.8, k * 0.6, 0); g.add(c); }
  return g;
}
function bottle(cap: string, liquidCol: string, labelCol: string) {
  // a plastic bottle: clear body showing the drink, a coloured label and a screw cap
  const g = new THREE.Group();
  const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 16), toon(liquidCol, { transparent: true, opacity: 0.85 })); drink.position.y = -0.04; g.add(liquid(drink));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.36, 18), toon('#ffffff', { transparent: true, opacity: 0.3, depthWrite: false })); g.add(body);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.095, 0.1, 18), toon('#ffffff', { transparent: true, opacity: 0.35, depthWrite: false })); shoulder.position.y = 0.23; g.add(shoulder);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.097, 0.13, 18), toon(labelCol)); label.position.y = 0.0; g.add(label);
  const capM = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 14), toon(cap)), 1.1); capM.position.y = 0.3; g.add(capM);
  for (const y of [-0.18, 0.18]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.006, 4, 24), INK); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); }
  return g;
}

function canDrink() {
  // a can of milk tea: tan body, a pink band with a heart, a silver top and a pull tab
  const g = new THREE.Group();
  const body = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 18), toon('#d6ad84')), 1.08); g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.12, 18), toon('#ff9bb8')); g.add(band);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 18), toon('#d7dde6')); top.position.y = 0.185; g.add(top);
  const tab = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), toon('#c9c9d1')); tab.rotation.x = Math.PI / 2; tab.position.set(0.03, 0.205, 0); g.add(tab);
  const heart = new THREE.Mesh(heartGeo, toon('#ffffff')); heart.scale.setScalar(0.07); heart.position.set(0, 0, 0.114); g.add(heart);
  return g;
}

function juiceBox() {
  // a little juice box with an apple on the front and a bendy straw
  const g = new THREE.Group();
  g.add(box(0.2, 0.3, 0.12, '#ffffff'));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.2), toon('#ff6b6b')); front.position.set(0, -0.02, 0.061); g.add(front);
  const apple = new THREE.Mesh(new THREE.CircleGeometry(0.05, 14), toon('#ffffff')); apple.position.set(0, -0.02, 0.063); g.add(apple);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), toon('#ffd447')); straw.position.set(0.05, 0.22, 0); straw.rotation.z = -0.3; g.add(straw);
  return g;
}

function chips() {
  // a puffy bag of crisps with a chick on it, some chips peeking out of the top
  const g = new THREE.Group();
  // (torn open along the top: the bag stays in your hand, the crisps go one by one)
  const bag = keep(outline(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0.5, Math.PI - 0.5), toon('#ffd447', { side: THREE.DoubleSide })), 1.06)); bag.scale.set(1, 1.25, 0.45); g.add(bag);
  const seal = keep(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.06), toon('#ff8a3c'))); seal.position.y = -0.24; g.add(seal);
  const face = keep(new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), toon('#ff8a3c'))); face.position.set(0, -0.02, 0.092); g.add(face);
  for (const s of [-1, 1]) { const eye = keep(new THREE.Mesh(new THREE.CircleGeometry(0.012, 8), INK)); eye.position.set(s * 0.03, -0.01, 0.094); g.add(eye); }
  const crisp = toon('#f6cf6a', { side: THREE.DoubleSide });
  for (const [x, y, rz, ry] of [[-0.06, 0.25, 0.4, 0.3], [0.05, 0.27, -0.3, -0.5], [0, 0.3, 0.1, 1.2], [-0.03, 0.22, -0.6, 2.0], [0.06, 0.23, 0.7, 0.9]] as const) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, 0.55), crisp); c.scale.set(0.75, 0.35, 0.9); c.position.set(x * 0.8, y + 0.03, (rz > 0 ? 0.012 : -0.012)); c.rotation.set(Math.PI / 2 - 0.15, ry * 0.4, rz * 0.6); c.userData.piece = true; g.add(c);
  }
  return g;
}

function cookies() {
  // a small stack of round biscuits with bear faces
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const c = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 18), toon('#e0a95a')), 1.08);
    c.rotation.x = Math.PI / 2; c.position.set(i * 0.02, i * 0.07, -i * 0.04); g.add(c);
  }
  const top = new THREE.Group(); top.position.set(0.04, 0.14, 0.0); g.add(top);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), toon('#c98e5a')); ear.position.set(s * 0.07, 0.07, 0.02); top.add(ear);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.012, 8), INK); eye.position.set(s * 0.03, 0.01, 0.02); top.add(eye);
  }
  return g;
}


/** a glass with ink rims and edges, so it reads as a cartoon (open-topped, see-through) */
function glassShell(g: THREE.Group, rTop: number, rBot: number, h: number, y0: number) {
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 28, 1, true), toon('#ffffff', { transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
  glass.position.y = y0 + h / 2; glass.renderOrder = 2; g.add(glass);
  for (const [y, rr] of [[y0 + h, rTop], [y0, rBot]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.009, 6, 32), INK); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); }
}
function beerMug() {
  // a dimpled glass pint mug of lager: golden beer with bubbles rising, a thick head of foam
  // spilling a little over the rim, a chunky handle
  const g = new THREE.Group(), H = 0.38, R = 0.13, y0 = -H / 2;
  const beer = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.9, H * 0.74, 24), toon('#f2b632', { transparent: true, opacity: 0.9 })); beer.position.y = y0 + 0.03 + H * 0.37; g.add(liquid(beer));
  for (let k = 0; k < 9; k++) { const b = inside(new THREE.Mesh(new THREE.SphereGeometry(0.008 + (k % 3) * 0.003, 6, 4), toon('#fff3c4'))); b.position.set(Math.sin(k * 2.3) * R * 0.6, y0 + 0.06 + (k / 9) * H * 0.62, Math.cos(k * 2.3) * R * 0.6); g.add(b); }
  const foam = floats(new THREE.Group()); foam.position.y = y0 + 0.03 + H * 0.74; g.add(foam);
  foam.add(new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.93, 0.07, 24).translate(0, 0.035, 0), toon('#fffaf0')));
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, d = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), toon('#fffaf0')); d.scale.y = 0.6; d.position.set(Math.cos(a) * R * 0.62, 0.075, Math.sin(a) * R * 0.62); foam.add(d); }
  const drip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), toon('#fffaf0')); drip.scale.set(0.7, 1.5, 0.5); drip.position.set(R * 0.98, 0.03, 0); foam.add(drip); // foam running over the lip
  glassShell(g, R, R * 0.96, H, y0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 0.03, 24), toon('#eef8ff', { transparent: true, opacity: 0.7 })); base.position.y = y0 + 0.015; g.add(base);
  const handle = outline(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 16, Math.PI), toon('#eef8ff', { transparent: true, opacity: 0.55 })), 1.08);
  handle.rotation.z = -Math.PI / 2; handle.position.set(-R - 0.01, 0, 0); g.add(handle);
  return g;
}
function cocktail() {
  // a fruity cocktail in a tall curved glass: a sunset of orange fading to pink, crushed ice, an
  // orange wheel on the rim, a cherry on a pick and a paper umbrella
  const g = new THREE.Group(), y0 = -0.2;
  const prof = [[0.05, 0], [0.07, 0.02], [0.06, 0.1], [0.1, 0.2], [0.12, 0.3], [0.11, 0.4]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), toon('#ffffff', { transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })); glass.position.y = y0; glass.renderOrder = 2; g.add(glass);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.009, 6, 28), INK); rim.rotation.x = Math.PI / 2; rim.position.y = y0 + 0.4; g.add(rim);
  const low = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.058, 0.16, 20), toon('#ff9a3c', { transparent: true, opacity: 0.9 })); low.position.y = y0 + 0.11; g.add(liquid(low));
  const high = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.095, 0.14, 20), toon('#ff6f91', { transparent: true, opacity: 0.88 })); high.position.y = y0 + 0.26; g.add(liquid(high));
  for (let k = 0; k < 5; k++) { const ice = floats(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.045), toon('#f2fbff', { transparent: true, opacity: 0.7 }))); ice.position.set(Math.sin(k * 1.9) * 0.05, y0 + 0.3 + (k % 2) * 0.03, Math.cos(k * 1.9) * 0.05); ice.rotation.set(k, k * 0.7, 0); g.add(ice); }
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 20), [toon('#ff9a3c'), toon('#ffc46b'), toon('#ffc46b')]); wheel.rotation.x = Math.PI / 2; wheel.rotation.z = 0.3; wheel.position.set(0.1, y0 + 0.4, 0.02); g.add(wheel);
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 6), toon('#e9d2a0')); pick.position.set(-0.03, y0 + 0.43, 0.02); pick.rotation.z = 0.35; g.add(pick);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), toon('#d8262e')); cherry.position.set(-0.07, y0 + 0.52, 0.02); g.add(cherry);
  const umb = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.05, 8, 1, true), toon('#5bb8f0', { side: THREE.DoubleSide })); umb.position.set(0.04, y0 + 0.56, -0.03); umb.rotation.z = -0.3; g.add(umb);
  const umbStick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), toon('#e9d2a0')); umbStick.position.set(0.02, y0 + 0.47, -0.03); umbStick.rotation.z = -0.3; g.add(umbStick);
  return g;
}
function plumWine() {
  // umeshu on the rocks: a short heavy glass, a big round ice ball, amber wine and a green plum
  const g = new THREE.Group(), H = 0.2, R = 0.12, y0 = -H / 2;
  const wine = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.92, H * 0.62, 24), toon('#e8a33a', { transparent: true, opacity: 0.85 })); wine.position.y = y0 + 0.04 + H * 0.31; g.add(liquid(wine));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), toon('#f4fbff', { transparent: true, opacity: 0.6 })); ball.position.y = y0 + 0.12; g.add(ball);
  const plum = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), toon('#9fbf4a')); plum.position.set(0.05, y0 + 0.07, 0.03); g.add(plum);
  glassShell(g, R, R, H, y0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.04, 24), toon('#eef8ff', { transparent: true, opacity: 0.75 })); base.position.y = y0 + 0.02; g.add(base); // a thick glass bottom
  return g;
}
function naBeer() {
  // a brown bottle of alcohol-free beer: long neck, crown cap, a label marked 0.0%
  const g = new THREE.Group();
  const brown = toon('#6b3d1e', { transparent: true, opacity: 0.92 });
  g.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 18).translate(0, -0.06, 0), brown), 1.06));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.075, 0.09, 18).translate(0, 0.105, 0), brown));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.1, 14).translate(0, 0.2, 0), brown));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14).translate(0, 0.26, 0), toon('#e2b23c')));
  const lbl = painted(128, 64, (x) => { x.fillStyle = '#fff4d6'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#3f8a4a'; x.fillRect(0, 0, 128, 12); x.fillRect(0, 52, 128, 12); x.fillStyle = '#3f8a4a'; x.font = '900 30px sans-serif'; x.textAlign = 'center'; x.fillText('0.0%', 64, 44); });
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.12, 18, 1, true), toon('#ffffff', { map: lbl })); label.position.y = -0.06; g.add(label);
  return g;
}
function edamame() {
  // a little bowl of salted edamame: green pods heaped up, salt flakes on top
  const g = new THREE.Group();
  const bowl = outline(new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#f4efe6', { side: THREE.DoubleSide })), 1.05); keep(bowl); bowl.position.y = 0.05; g.add(bowl);
  for (let k = 0; k < 12; k++) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.08, 4, 8), toon(k % 3 ? '#7fbf4a' : '#6aa83d')); pod.rotation.set(Math.PI / 2, (k * 1.7) % Math.PI, 0.3 * (k % 2));
    pod.position.set(Math.sin(k * 2.4) * 0.07 * (k % 3) / 2, 0.06 + (k > 6 ? 0.03 : 0), Math.cos(k * 2.4) * 0.07 * (k % 3) / 2); g.add(pod);
  }
  for (let k = 0; k < 8; k++) { const salt = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.008), toon('#ffffff')); salt.position.set(Math.sin(k * 3.1) * 0.05, 0.11, Math.cos(k * 3.1) * 0.05); g.add(salt); }
  return g;
}
function oolongTea() {
  // a small handleless teacup of oolong on a saucer, a little steam
  const g = new THREE.Group();
  const saucer = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.025, 24), toon('#f4efe6')), 1.05); saucer.position.y = -0.1; g.add(saucer);
  const prof = [[0.0, 0], [0.04, 0], [0.045, 0.01], [0.07, 0.05], [0.085, 0.12], [0.082, 0.125]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), toon('#e9f1ea', { side: THREE.DoubleSide })); cup.position.y = -0.088; g.add(outline(cup, 1.04));
  const tea = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), toon('#c9883a')); tea.rotation.x = -Math.PI / 2; tea.position.y = -0.088 + 0.1; g.add(liquid(tea, 0.08));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 4, 24), toon('#5bb8f0')); band.rotation.x = Math.PI / 2; band.position.y = -0.088 + 0.09; g.add(band);
  return g;
}
function seedPlate() {
  // a small plate of roasted melon seeds, with a little heap of cracked shells to one side
  const g = new THREE.Group();
  const plate = keep(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.025, 24), toon('#ffffff')), 1.05)); g.add(plate);
  const rim = keep(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 4, 28), toon('#e8473f'))); rim.rotation.x = Math.PI / 2; rim.position.y = 0.012; g.add(rim);
  for (let k = 0; k < 26; k++) { const sd = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), toon(k < 20 ? '#2b2b30' : '#e9dcc0')); sd.scale.set(1, 0.35, 0.6); const a = k * 2.39, r = 0.02 + (k % 7) * 0.014; sd.position.set(Math.cos(a) * r + (k >= 20 ? 0.07 : -0.02), 0.022 + (k % 3) * 0.006, Math.sin(a) * r); sd.rotation.y = a; if (k >= 20) keep(sd); else sd.userData.piece = true; g.add(sd); }
  return g;
}

/** The part of each item that touches the mouth (in the item's own space, before scaling). */
const STRAW_TIP = V(0.129, 0.661, -0.02);
const MOUTH: Record<string, THREE.Vector3> = {
  beer: V(0.06, 0.19, 0.08), cocktail: V(0.05, 0.2, 0.06), plumwine: V(0.06, 0.1, 0.07), nabeer: V(0, 0.27, 0), edamame: V(0, 0.12, 0.05), oolong: V(0.05, 0.04, 0.05), seeds: V(0, 0.05, 0.08),
  waffle: V(0, 0.22, 0.05), chocowaffle: V(0, 0.22, 0.05), chickcake: V(0, 0.24, 0), flan: V(0, 0.26, 0),
  qqballs: V(0, 0.36, 0.02), tanghulu: V(0, 0.6, 0), grilledcorn: V(0, 0.5, 0.05), cottoncandy: V(0, 0.6, 0.12),
  scallion: V(0, 0.24, 0.03), sandwich: V(0, 0.16, 0.07), canmilktea: V(0.03, 0.2, 0), sportsdrink: V(0, 0.33, 0), water: V(0, 0.33, 0), danbing: V(0, 0.1, 0.05), turnipcake: V(0, 0.09, 0.05), ironnoodle: V(0, 0.12, 0.04), porkburger: V(0, 0.18, 0.05), purplerice: V(0.15, 0.1, 0), greentea: V(0, 0.33, 0), milk: V(0, 0.2, 0.05), cupnoodle: V(0, 0.15, 0), teaegg: V(0, 0.17, 0), juicebox: V(0.07, 0.29, 0), chips: V(0, 0.24, 0), cookies: V(0.04, 0.2, 0.02), bunnyapple: V(0, 0.1, 0.12), lemonade: V(0.096, 0.43, -0.02), icecream: V(0, 0.43, 0), onigiri: V(0, 0.2, 0.06), toast: V(0, 0.2, 0.03), pineapplebun: V(0, 0.16, 0.12),
};
export function mouthPoint(id: string): THREE.Vector3 {
  return (MOUTH[id] ?? (ITEMS[id]?.kind === 'drink' ? STRAW_TIP : V(0, 0.2, 0))).clone(); // callers scale it
}

/** a picture book held open: red covers and cream pages */
/** an errand's parcel: a kraft-paper carton, brown tape over the top and down the sides, the
 *  shop's handwritten label on the front */
let parcelLabel: THREE.Texture | null = null;
function parcel() {
  const g = new THREE.Group();
  const carton = outline(new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.26, 0.28, 2, 0.02), toon('#c89a62')), 1.05); carton.position.y = 0.15; g.add(carton);
  // the flaps' seam along the top, and the tape over it and down both ends
  const tape = toon('#9c6b34');
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.006, 0.285), tape); t1.position.set(0, 0.281, 0); g.add(t1);
  for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.006), tape); t.position.set(0, 0.23, s * 0.142); g.add(t); }
  if (!parcelLabel) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 80; const x = c.getContext('2d')!;
    x.fillStyle = '#fbf7ee'; x.fillRect(0, 0, 128, 80); x.strokeStyle = '#c94b3c'; x.lineWidth = 4; x.strokeRect(4, 4, 120, 72);
    x.fillStyle = '#2b2d33'; x.font = '900 24px sans-serif'; x.textAlign = 'center'; x.fillText('小雞跑腿', 64, 34);
    x.font = '700 16px sans-serif'; x.fillStyle = '#c94b3c'; x.fillText('易碎・小心輕放', 64, 60);
    parcelLabel = new THREE.CanvasTexture(c); parcelLabel.colorSpace = THREE.SRGBColorSpace;
  }
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.106), new THREE.MeshBasicMaterial({ map: parcelLabel })); lab.position.set(0.06, 0.14, 0.141); g.add(lab);
  return g;
}
function book() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.015), toon('#e8473f')); cover.position.set(s * 0.1, 0.16, 0); cover.rotation.y = -s * 0.35; g.add(outline(cover, 1.08));
    const page = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.02), toon('#fffaf0')); page.position.set(s * 0.095, 0.16, 0.018); page.rotation.y = -s * 0.35; g.add(page);
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6), toon('#b8322b')); spine.position.set(0, 0.16, -0.03); g.add(spine);
  return g;
}

/** a newspaper folded in half, its front page out: the masthead, a headline, columns of print */
let paperTex: THREE.CanvasTexture | null = null;
function newspaper() {
  if (!paperTex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 340; const x = c.getContext('2d')!;
    x.fillStyle = '#f1ebdd'; x.fillRect(0, 0, 256, 340);
    x.fillStyle = '#2a2420'; x.font = '900 34px "Noto Sans TC", sans-serif'; x.textAlign = 'center'; x.fillText('小雞財經報', 128, 42);
    x.fillRect(12, 52, 232, 3); x.fillRect(12, 58, 232, 1);
    x.font = '900 26px "Noto Sans TC", sans-serif'; x.fillStyle = '#c4232c'; x.fillText('台股收盤', 128, 92);
    x.fillStyle = 'rgba(42,36,32,.55)'; for (let col = 0; col < 2; col++) for (let l = 0; l < 16; l++) x.fillRect(16 + col * 118, 112 + l * 13, l % 5 === 4 ? 60 : 104, 5);
    x.fillStyle = '#b9af9b'; x.fillRect(134, 230, 106, 70);
    paperTex = new THREE.CanvasTexture(c); paperTex.colorSpace = THREE.SRGBColorSpace;
  }
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), new THREE.MeshLambertMaterial({ map: paperTex, side: THREE.DoubleSide })); front.position.set(0, 0.17, 0.012); g.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), toon('#e8e1d0', { side: THREE.DoubleSide })); back.position.set(0, 0.17, -0.004); g.add(back);
  const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), toon('#e8e1d0')); fold.rotation.z = Math.PI / 2; fold.position.set(0, 0.37, 0.004); g.add(fold);
  g.rotation.set(-0.25, 0, 0.05);
  return g;
}

export function buildItem(id: string): THREE.Object3D {
  const kind = ITEMS[id]?.kind;
  switch (id) {
    case 'danbing': return danbing();
    case 'turnipcake': return turnipCake();
    case 'ironnoodle': return ironNoodle();
    case 'porkburger': return porkBurger();
    case 'purplerice': return purpleRice();
    case 'waffle': return waffle(false);
    case 'chocowaffle': return waffle(true);
    case 'chickcake': return chickCakes();
    case 'flan': return flan();
    case 'qqballs': return qqBag();
    case 'grilledcorn': return grilledCorn();
    case 'tanghulu': return skewer([0, 1, 2, 3].map(() => ({ r: 0.075, c: '#ff3b3b' })));
    case 'cottoncandy': return cottonCandy();
    case 'scallion': return scallionPancake();
    case 'parcel': return parcel();
    case 'balloon': return balloon();
    case 'pinwheel': return pinwheel();
    case 'plushchick': return plushChick();
    case 'plushbear': return plushBear();
    case 'goldfish': return goldfishBag();
    case 'icecream': return iceCream();
    case 'onigiri': return onigiri();
    case 'toast': return toast();
    case 'pineapplebun': return pineappleBun();
    case 'bouquet': return bouquet();
    case 'sandwich': return sandwich();
    case 'book': return book();
    case 'paper': return newspaper();
    case 'bunnyapple': return bunnyApple();
    case 'lemonade': return lemonade();
    case 'racket': return racket();
    case 'canmilktea': return canDrink();
    case 'sportsdrink': return bottle('#ffffff', '#9fdcff', '#2f7fd6');
    case 'water': return bottle('#5bb8f0', '#eef9ff', '#7ec8ff');
    case 'juicebox': return juiceBox();
    case 'greentea': return bottle('#3f8a4a', '#c9e09a', '#3f8a4a');
    case 'milk': return milkCarton();
    case 'cupnoodle': return cupNoodleItem();
    case 'teaegg': return teaEgg();
    case 'chips': return chips();
    case 'cookies': return cookies();
    case 'paddle': return paddle();
    case 'beer': return beerMug();
    case 'cocktail': return cocktail();
    case 'plumwine': return plumWine();
    case 'nabeer': return naBeer();
    case 'edamame': return edamame();
    case 'oolong': return oolongTea();
    case 'seeds': return seedPlate();
  }
  return kind === 'drink' ? buildCup(id) : new THREE.Group();
}

/** Stand an item on a surface: scale it, then lift it so its lowest point sits at `y`. */
export function placeOn(it: THREE.Object3D, x: number, y: number, z: number, scale: number) {
  it.scale.setScalar(scale);
  it.position.set(x, 0, z);
  it.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(it);
  it.position.y = y - box.min.y;
  return it;
}
