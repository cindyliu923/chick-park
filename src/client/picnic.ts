import * as THREE from 'three';
import { MAT, type Mat } from '../shared/constants';
import { INK, outline, toon } from './chick';
import { buildItem } from './items';

// A picnic mat: a gingham blanket with a basket, a plate of snacks and a little teapot.

const ginghams = new Map<number, THREE.Texture>();
function gingham(c: number) {
  let t = ginghams.get(c);
  if (t) return t;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
  x.globalAlpha = 0.55; x.fillStyle = MAT.colors[c];
  for (let i = 0; i < 4; i++) { x.fillRect(i * 32, 0, 16, 128); x.fillRect(0, i * 32, 128, 16); }
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(MAT.w / 1.1, MAT.d / 1.1); t.anisotropy = 4;
  ginghams.set(c, t);
  return t;
}

let wickerTex: THREE.Texture | null = null;
function wicker() {
  if (wickerTex) return wickerTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d')!;
  x.fillStyle = '#c48d4c'; x.fillRect(0, 0, 64, 64);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    x.fillStyle = (r + c) % 2 ? '#e2b06c' : '#d49d58';
    x.beginPath(); x.ellipse(c * 8 + 4, r * 8 + 4, 3.6, 2.6, (r + c) % 2 ? 0.5 : -0.5, 0, Math.PI * 2); x.fill();
  }
  wickerTex = new THREE.CanvasTexture(cv); wickerTex.colorSpace = THREE.SRGBColorSpace;
  wickerTex.wrapS = wickerTex.wrapT = THREE.RepeatWrapping; wickerTex.repeat.set(3, 2);
  return wickerTex;
}

export function matModel(m: Mat) {
  const g = new THREE.Group();
  g.position.set(m.x, 0, m.z); g.rotation.y = m.ry;
  // the blanket, with soft rolled edges
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(MAT.w, 0.04, MAT.d), toon('#ffffff', { map: gingham(m.c) }));
  cloth.position.y = 0.03; cloth.receiveShadow = true; g.add(cloth);
  const edgeM = toon(MAT.colors[m.c]);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, MAT.w, 8), edgeM); e.rotation.z = Math.PI / 2; e.position.set(0, 0.05, s * MAT.d / 2); g.add(e);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, MAT.d, 8), edgeM); f.rotation.x = Math.PI / 2; f.position.set(s * MAT.w / 2, 0.05, 0); g.add(f);
  }
  // wicker basket with a lid and handle
  const basket = new THREE.Group(); basket.position.set(-0.75, 0.05, 0); g.add(basket);
  const body = outline(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.5), toon('#ffffff', { map: wicker() })), 1.05); body.position.y = 0.21; basket.add(body);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.54), toon('#a8743a')); rim.position.y = 0.42; basket.add(rim);
  // the gingham lining peeks over the edge
  for (const s of [-1, 1]) { const flap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 3), toon('#ffffff', { map: gingham(m.c) })); flap.position.set(s * 0.26, 0.4, 0.27); flap.rotation.x = 0.4; basket.add(flap); }
  const lid = outline(new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.54), toon('#c48d4c')), 1.05); lid.position.set(0, 0.48, -0.1); lid.rotation.x = -0.5; basket.add(lid);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 20, Math.PI), toon('#b9813f')); handle.position.y = 0.42; basket.add(handle);
  const bread = outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.45, 4, 10), toon('#e0a95a')), 1.06);
  bread.position.set(0.12, 0.5, 0.08); bread.rotation.z = 0.9; basket.add(bread);
  const napkin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.2, 4), toon(MAT.colors[m.c])); napkin.position.set(-0.18, 0.47, 0.1); basket.add(napkin);
  // a plate of snacks in the middle
  const plate = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.05, 28), toon('#ffffff')), 1.04);
  plate.position.set(0.45, 0.08, 0); g.add(plate);
  // sandwich and apple are modelled lying down (tilted for holding): undo the tilt; onigiri lies on its back
  const snacks: [string, number, number, number, number, number][] = [
    ['sandwich', 0.32, -0.12, 0.62, -0.55, 0.14], ['sandwich', 0.5, -0.02, 0.62, -0.55, 0.14], ['bunnyapple', 0.66, 0.14, 0.55, -1.1, 0.16],
    ['bunnyapple', 0.52, 0.24, 0.55, -1.1, 0.16], ['onigiri', 0.3, 0.17, 0.5, -Math.PI / 2 + 0.25, 0.15],
  ];
  snacks.forEach(([id, x, z, s, rx, y], i) => {
    const it = buildItem(id); it.scale.setScalar(s); it.rotation.set(rx, i * 0.9, 0, 'YXZ'); it.position.set(x, y, z); g.add(it);
  });
  // a little teapot and cups
  const pot = outline(new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), toon('#fff6e6')), 1.06); pot.scale.y = 0.85; pot.position.set(1.15, 0.2, 0.55); g.add(pot);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.18, 8), toon('#fff6e6')); spout.position.set(1.3, 0.24, 0.55); spout.rotation.z = -0.9; g.add(spout);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon(MAT.colors[m.c])); knob.position.set(1.15, 0.36, 0.55); g.add(knob);
  for (const [x, z] of [[1.25, 0.15], [0.95, 0.85]]) {
    const cup = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.1, 12), toon('#fff6e6')), 1.08); cup.position.set(x, 0.1, z); g.add(cup);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), toon('#e0a95a')); tea.rotation.x = -Math.PI / 2; tea.position.set(x, 0.151, z); g.add(tea);
  }
  void INK;
  return g;
}
