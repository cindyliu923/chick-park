import * as THREE from 'three';
import { ITEMS } from '../shared/constants';
import { INK, buildCup, heartGeo, outline, toon } from './chick';

// Hand-held food and keepsakes. Drinks reuse the clear boba cup.
// Everything is built around the hand at the origin, roughly 0.5 units tall.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sph = (r: number, c: string, ol = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), toon(c)); return ol ? outline(m, ol) : m; };
const stick = (len: number, c = '#e0b07a') => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 6), toon(c)); return m; };
const box = (w: number, h: number, d: number, c: string, ol = 1.06) => outline(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)), ol);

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
  const bag = box(0.34, 0.3, 0.18, '#fff6df'); bag.position.y = -0.05; g.add(bag);
  for (const x of [-0.09, 0.0, 0.09]) {
    const c = sph(0.075, '#ffd447', 1.08); c.position.set(x, 0.14 + (x === 0 ? 0.04 : 0), 0); g.add(c);
    const beak = sph(0.02, '#ff8a3d'); beak.position.set(x, 0.14 + (x === 0 ? 0.04 : 0), 0.075); g.add(beak);
  }
  return g;
}

function flan() {
  const g = new THREE.Group();
  const cup = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.22, 20), toon('#ffffff')), 1.06); g.add(cup);
  const p = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 20), toon('#ffd166')), 1.06); p.position.y = 0.17; g.add(p);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 20), toon('#c97b2a')); top.position.y = 0.25; g.add(top);
  const spoon = stick(0.3, '#d7dde6'); spoon.position.set(0.08, 0.3, 0); spoon.rotation.z = -0.4; g.add(spoon);
  return g;
}

function skewer(balls: { r: number; c: string }[], cup?: string) {
  const g = new THREE.Group();
  if (cup) {
    const c = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.22, 16), toon(cup)), 1.06); c.position.y = -0.1; g.add(c);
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
  const bag = box(0.3, 0.3, 0.16, '#ffffff'); bag.position.y = -0.04; g.add(bag);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.05, 0.17), toon('#e8473f')); stripe.position.y = 0.02; g.add(stripe);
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

function goldfishBag() {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.45, depthWrite: false }));
  bag.scale.y = 1.15; g.add(bag);
  const tie = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 10), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.6 }));
  tie.position.y = 0.27; g.add(tie);
  const fish = sph(0.07, '#ff9f1c', 1.1); fish.scale.set(1.5, 0.8, 0.7); fish.position.y = -0.03; g.add(fish);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 4), toon('#ff7a1c')); tail.rotation.z = Math.PI / 2; tail.position.set(-0.13, -0.03, 0); g.add(tail);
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
  const rice = outline(new THREE.Mesh(geo, toon('#ffffff')), 1.05);
  rice.position.y = 0.06; g.add(rice);
  const nori = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.17), toon('#2f3a2f'));
  nori.position.y = -0.01; g.add(nori);
  for (const s of [-1, 1]) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), toon('#2b1d14')); dot.position.set(s * 0.05, 0.12, 0.085); g.add(dot); }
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

function sandwich() {
  // two soft triangles of bread with egg salad and lettuce peeking out
  const g = new THREE.Group();
  const tri = new THREE.Shape(); tri.moveTo(-0.2, -0.15); tri.lineTo(0.2, -0.15); tri.lineTo(0, 0.2); tri.closePath();
  const geo = (d: number) => { const e = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 3 }); e.translate(0, 0, -d / 2); return e; };
  for (const z of [-0.05, 0.05]) { const b = outline(new THREE.Mesh(geo(0.03), toon('#fff3d6')), 1.05); b.position.z = z; g.add(b); }
  const egg = new THREE.Mesh(geo(0.05), toon('#ffe066')); egg.scale.setScalar(0.96); g.add(egg);
  const leaf = new THREE.Mesh(geo(0.012), toon('#7cd36b')); leaf.scale.set(1.05, 1.05, 1); leaf.position.set(0, -0.01, 0.028); g.add(leaf);
  return g;
}

function bunnyApple() {
  // an apple wedge with red "bunny ears" of peel
  const g = new THREE.Group();
  const wedge = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 20, 1, false, 0, Math.PI * 0.55), toon('#fff4c9')), 1.05);
  wedge.rotation.x = Math.PI / 2; wedge.rotation.y = -Math.PI * 0.275 - Math.PI / 2; wedge.position.y = -0.1; g.add(wedge);
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.125, 20, 1, true, 0, Math.PI * 0.55), toon('#ff4d4d', { side: THREE.DoubleSide }));
  skin.rotation.copy(wedge.rotation); skin.position.copy(wedge.position); skin.scale.set(1, 1, 1); g.add(skin);
  for (const s of [-1, 1]) {
    const ear = outline(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), toon('#ff4d4d')), 1.08);
    ear.scale.set(0.6, 1.6, 0.4); ear.position.set(s * 0.06, 0.15, 0.02); ear.rotation.z = -s * 0.25; g.add(ear);
  }
  return g;
}

/** The part of each item that touches the mouth (in the item's own space, before scaling). */
const STRAW_TIP = V(0.129, 0.661, -0.02);
const MOUTH: Record<string, THREE.Vector3> = {
  waffle: V(0, 0.22, 0.05), chocowaffle: V(0, 0.22, 0.05), chickcake: V(0, 0.24, 0), flan: V(0, 0.26, 0),
  qqballs: V(0, 0.54, 0), tanghulu: V(0, 0.6, 0), grilledcorn: V(0, 0.5, 0.05), cottoncandy: V(0, 0.6, 0.12),
  scallion: V(0, 0.24, 0.03), sandwich: V(0, 0.18, 0), bunnyapple: V(0, 0.08, 0.05), icecream: V(0, 0.43, 0), onigiri: V(0, 0.2, 0.06), toast: V(0, 0.2, 0.03), pineapplebun: V(0, 0.16, 0.12),
};
export function mouthPoint(id: string): THREE.Vector3 {
  return (MOUTH[id] ?? (ITEMS[id]?.kind === 'drink' ? STRAW_TIP : V(0, 0.2, 0))).clone(); // callers scale it
}

export function buildItem(id: string): THREE.Object3D {
  const kind = ITEMS[id]?.kind;
  switch (id) {
    case 'waffle': return waffle(false);
    case 'chocowaffle': return waffle(true);
    case 'chickcake': return chickCakes();
    case 'flan': return flan();
    case 'qqballs': return skewer([0, 1, 2, 3].map(() => ({ r: 0.06, c: '#f2a541' })), '#fff6df');
    case 'grilledcorn': return grilledCorn();
    case 'tanghulu': return skewer([0, 1, 2, 3].map(() => ({ r: 0.075, c: '#ff3b3b' })));
    case 'cottoncandy': return cottonCandy();
    case 'scallion': return scallionPancake();
    case 'balloon': return balloon();
    case 'goldfish': return goldfishBag();
    case 'icecream': return iceCream();
    case 'onigiri': return onigiri();
    case 'toast': return toast();
    case 'pineapplebun': return pineappleBun();
    case 'bouquet': return bouquet();
    case 'sandwich': return sandwich();
    case 'bunnyapple': return bunnyApple();
  }
  return kind === 'drink' ? buildCup(id) : new THREE.Group();
}
