import * as THREE from 'three';
import { INK, toon } from './chick';
import { FONT } from './fx';

// The dive shop on the sand by the pier, built like a real beach dive shack: a weathered plank
// hut on a raised deck under a palm-thatch roof, a serving hatch with a counter, wetsuits hanging
// on a rail, a rack of scuba tanks, masks and fins on the wall, a rinse tank, a dive-conditions
// board, the red-and-white dive flag, and a surfboard leaning by the steps. Front faces +z.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
function sign(lines: string[], w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const rh = c.height / lines.length;
  lines.forEach((l, i) => { x.font = `${i === 0 ? 900 : 700} ${Math.round(rh * (i === 0 ? 0.6 : 0.5))}px ${FONT}`; x.fillText(l, c.width / 2, rh * (i + 0.5), c.width - 16); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
function planks(color: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  const base = new THREE.Color(color);
  for (let k = 0; k < 8; k++) { x.fillStyle = '#' + base.clone().multiplyScalar(0.92 + (k % 3) * 0.05).getHexString(); x.fillRect(0, k * 8, 64, 8); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, k * 8 + 7, 64, 1); }
  x.fillStyle = 'rgba(255,255,255,0.18)'; for (let k = 0; k < 40; k++) x.fillRect(Math.random() * 64, Math.random() * 64, 4, 1); // sun-faded paint
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: t });
}

/** builds the shack around (0, 0, hz): the hut is 3.4 wide and 2.4 deep, the deck in front of it */
export function buildDiveShop(g: THREE.Group, hz: number) {
  const wood = toon('#8a6a4a'), dark = toon('#5c4532'), white = toon('#f4f4f2'), steel = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 80 });
  const W = 3.4, D = 2.4, H = 2.3, y0 = 0.35; // floor raised on short stilts
  // stilts and the deck (hut floor plus a front deck with steps down to the sand)
  for (const x of [-W / 2, 0, W / 2]) for (const z of [hz - D / 2, hz + D / 2, hz + D / 2 + 1.1]) mesh(g, new THREE.CylinderGeometry(0.08, 0.09, y0, 8), dark, x, y0 / 2, z);
  mesh(g, new THREE.BoxGeometry(W + 0.2, 0.08, D + 1.3), planks('#b98a5c', 6, 1), 0, y0, hz + 0.6);
  for (let k = 0; k < 2; k++) mesh(g, new THREE.BoxGeometry(1.1, 0.08, 0.32), planks('#b98a5c', 2, 1), 0, y0 - 0.12 - k * 0.12, hz + D / 2 + 1.45 + k * 0.32);
  // walls of weathered turquoise planks, white corner boards
  const wall = planks('#4fb3bf', 3, 4);
  mesh(g, new THREE.BoxGeometry(W, H, 0.1), wall, 0, y0 + H / 2, hz - D / 2);
  for (const s of [-1, 1]) mesh(g, new THREE.BoxGeometry(0.1, H, D), wall, s * W / 2, y0 + H / 2, hz);
  // the front: wall below and above a wide serving hatch, its propped-up shutter as an awning
  mesh(g, new THREE.BoxGeometry(W, 0.95, 0.1), wall, 0, y0 + 0.475, hz + D / 2);
  mesh(g, new THREE.BoxGeometry(W, 0.45, 0.1), wall, 0, y0 + H - 0.225, hz + D / 2);
  for (const s of [-1, 1]) mesh(g, new THREE.BoxGeometry(0.4, 0.9, 0.1), wall, s * (W / 2 - 0.2), y0 + 1.4, hz + D / 2);
  for (const [x, z] of [[-W / 2, hz - D / 2], [W / 2, hz - D / 2], [-W / 2, hz + D / 2], [W / 2, hz + D / 2]]) mesh(g, new THREE.BoxGeometry(0.14, H, 0.14), white, x, y0 + H / 2, z);
  const shutter = mesh(g, new THREE.BoxGeometry(W - 0.6, 0.06, 1.0), planks('#4fb3bf', 3, 1), 0, y0 + 1.95, hz + D / 2 + 0.42); shutter.rotation.x = 0.35;
  for (const s of [-1, 1]) rod(g, V(s * 1.2, y0 + 0.95, hz + D / 2 + 0.05), V(s * 1.2, y0 + 1.8, hz + D / 2 + 0.85), 0.025, dark);
  // the counter on the hatch, with a logbook, a bell and a jar of sweets
  mesh(g, new THREE.BoxGeometry(W - 0.7, 0.06, 0.45), toon('#c9a06a'), 0, y0 + 0.97, hz + D / 2 + 0.12);
  mesh(g, new THREE.BoxGeometry(0.32, 0.04, 0.22), toon('#3b5bb5'), -0.6, y0 + 1.02, hz + D / 2 + 0.12);
  mesh(g, new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d8a74a'), 0.7, y0 + 1.0, hz + D / 2 + 0.1);
  // inside, seen through the hatch: shelves of masks and snorkels
  for (const y of [1.35, 1.75]) mesh(g, new THREE.BoxGeometry(W - 0.4, 0.04, 0.3), toon('#c9a06a'), 0, y0 + y, hz - D / 2 + 0.22);
  for (let k = 0; k < 6; k++) {
    const mx = -1.2 + k * 0.48, my = y0 + 1.35 + (k % 2) * 0.4;
    const mask = mesh(g, new THREE.TorusGeometry(0.09, 0.03, 6, 14), toon(['#3b5bb5', '#ff8fb1', '#5bd18b'][k % 3]), mx, my + 0.12, hz - D / 2 + 0.25); mask.scale.x = 1.6;
    mesh(g, new THREE.PlaneGeometry(0.26, 0.14), new THREE.MeshLambertMaterial({ color: '#cfeeff', transparent: true, opacity: 0.6 }), mx, my + 0.12, hz - D / 2 + 0.26);
    rod(g, V(mx + 0.14, my + 0.05, hz - D / 2 + 0.22), V(mx + 0.16, my + 0.35, hz - D / 2 + 0.22), 0.015, toon('#ffd447'));
  }
  // the roof: palm thatch, layered and ragged at the eaves, on rafters with an overhang
  const thatch = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#c9a85e'; x.fillRect(0, 0, 64, 64); for (let k = 0; k < 140; k++) { x.strokeStyle = ['#a88a48', '#d9bd78', '#b8994f'][k % 3]; x.lineWidth = 1.5; const px = Math.random() * 64, py = Math.random() * 64; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 4, py + 10); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); })();
  for (const s of [-1, 1]) {
    for (let l = 0; l < 3; l++) { const r = mesh(g, new THREE.BoxGeometry(W + 1.2, 0.07, 1.9), thatch, 0, y0 + H + 0.35 + l * 0.04, hz + s * (0.75 - l * 0.05)); r.rotation.x = -s * 0.55; }
    // a ragged fringe along the eaves
    for (let k = 0; k < 20; k++) { const f = mesh(g, new THREE.BoxGeometry(0.2, 0.25 + (k % 3) * 0.06, 0.04), thatch, -W / 2 - 0.5 + k * 0.22, y0 + H - 0.08, hz + s * 1.63); f.rotation.x = -s * 0.55; }
  }
  rod(g, V(-W / 2 - 0.6, y0 + H + 0.92, hz), V(W / 2 + 0.6, y0 + H + 0.92, hz), 0.07, dark);
  // a wetsuit rail on the left side: black and blue suits hanging on hangers
  rod(g, V(-W / 2 - 0.15, y0 + 2.0, hz - 0.9), V(-W / 2 - 0.15, y0 + 2.0, hz + 0.9), 0.025, steel);
  for (let k = 0; k < 4; k++) {
    const z = hz - 0.7 + k * 0.45, suit = new THREE.Group(); suit.position.set(-W / 2 - 0.2, y0 + 1.95, z); suit.rotation.y = Math.PI / 2; g.add(suit);
    const sm = toon(k % 2 ? '#1d1e22' : '#24407a');
    mesh(suit, new THREE.TorusGeometry(0.12, 0.012, 4, 10, Math.PI), steel, 0, 0.03, 0);
    mesh(suit, new THREE.BoxGeometry(0.36, 0.55, 0.06), sm, 0, -0.3, 0);
    for (const sx of [-1, 1]) { const arm = mesh(suit, new THREE.BoxGeometry(0.09, 0.45, 0.06), sm, sx * 0.22, -0.3, 0); arm.rotation.z = sx * 0.12; const leg = mesh(suit, new THREE.BoxGeometry(0.14, 0.55, 0.06), sm, sx * 0.09, -0.85, 0); void leg; }
    mesh(suit, new THREE.BoxGeometry(0.37, 0.04, 0.065), toon('#4fb3bf'), 0, -0.15, 0);
  }
  // a rack of scuba tanks on the right of the deck, chained in
  const rx = W / 2 + 0.6, rz = hz + D / 2 + 0.6;
  mesh(g, new THREE.BoxGeometry(0.5, 0.06, 1.5), dark, rx, 0.03, rz);
  for (const z of [-0.6, 0.6]) rod(g, V(rx, 0, rz + z), V(rx, 1.0, rz + z), 0.03, dark);
  rod(g, V(rx, 0.9, rz - 0.6), V(rx, 0.9, rz + 0.6), 0.025, dark);
  for (let k = 0; k < 4; k++) {
    const z = rz - 0.45 + k * 0.3, col = ['#ffd447', '#e8473f', '#ffd447', '#f4f4f2'][k];
    mesh(g, new THREE.CapsuleGeometry(0.11, 0.7, 6, 14), toon(col), rx, 0.48, z);
    mesh(g, new THREE.CylinderGeometry(0.04, 0.05, 0.08, 10), steel, rx, 0.95, z);
    mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), toon('#1d1e22'), rx + 0.05, 1.0, z).rotation.z = Math.PI / 2;
  }
  // fins and a pair of masks hanging on the front post by the steps
  for (let k = 0; k < 2; k++) { const fin = mesh(g, new THREE.BoxGeometry(0.2, 0.55, 0.03), toon(['#3b5bb5', '#ffd447'][k]), -W / 2 + 0.3 + k * 0.24, y0 + 1.3, hz + D / 2 + 0.07); fin.rotation.z = (k - 0.5) * 0.2; mesh(g, new THREE.BoxGeometry(0.16, 0.14, 0.05), toon('#1d1e22'), -W / 2 + 0.3 + k * 0.24, y0 + 1.6, hz + D / 2 + 0.08); }
  // a rinse tank of fresh water for the gear
  const tank = new THREE.Group(); tank.position.set(-W / 2 - 0.9, 0, hz + D / 2 + 1.0); g.add(tank);
  mesh(tank, new THREE.BoxGeometry(1.0, 0.55, 0.6), toon('#3b6fd1'), 0, 0.28, 0);
  const water = mesh(tank, new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ color: '#9fdcff' }), 0, 0.5, 0); water.rotation.x = -Math.PI / 2;
  const rl = sign(['清水沖洗'], 0.6, 0.16, '#ffffff', '#3b6fd1'); rl.position.set(0, 0.3, 0.31); tank.add(rl);
  // a dive-conditions board on an easel by the steps
  const cb = sign(['今日潛水狀況', '水溫 26°C', '能見度 15m', '浪況：平穩 ☀️'], 0.8, 0.9, '#2f3a2f', '#fff6df');
  const easel = new THREE.Group(); easel.position.set(1.0, 0, hz + D / 2 + 2.3); easel.rotation.y = -0.25; g.add(easel);
  cb.position.set(0, 0.85, 0.05); cb.rotation.x = -0.1; easel.add(cb);
  for (const sx of [-0.35, 0.35]) rod(easel, V(sx, 0, 0.15), V(sx, 1.35, 0), 0.02, dark);
  rod(easel, V(0, 0, -0.3), V(0, 1.3, -0.02), 0.02, dark);
  // the dive flag (red with a white diagonal) on a pole, and a surfboard leaning by the steps
  rod(g, V(-W / 2 - 0.4, 0, hz - D / 2 - 0.2), V(-W / 2 - 0.4, 4.2, hz - D / 2 - 0.2), 0.04, white);
  const fc = document.createElement('canvas'); fc.width = 96; fc.height = 64; const fx2 = fc.getContext('2d')!; fx2.fillStyle = '#d8262e'; fx2.fillRect(0, 0, 96, 64); fx2.strokeStyle = '#ffffff'; fx2.lineWidth = 14; fx2.beginPath(); fx2.moveTo(0, 0); fx2.lineTo(96, 64); fx2.stroke();
  const flagT = new THREE.CanvasTexture(fc); flagT.colorSpace = THREE.SRGBColorSpace;
  const flagG = new THREE.PlaneGeometry(0.9, 0.6, 6, 1); { const p = flagG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.45) * 5) * 0.06); }
  const flag = new THREE.Mesh(flagG, new THREE.MeshLambertMaterial({ map: flagT, side: THREE.DoubleSide })); flag.position.set(-W / 2 - 0.4 + 0.45, 3.9, hz - D / 2 - 0.2); g.add(flag);
  const sb = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.6, 6, 16), toon('#ff8a3c')); sb.scale.z = 0.18; sb.position.set(-0.9, 1.05, hz + D / 2 + 0.95); sb.rotation.set(-0.2, 0.3, 0.12); g.add(sb);
  mesh(g, new THREE.BoxGeometry(0.03, 1.7, 0.05), white, -0.9, 1.05, hz + D / 2 + 0.99).rotation.set(-0.2, 0.3, 0.12);
  // the shop's name on a carved board over the hatch
  const nm = sign(['潛水店 🤿', '泳衣・蛙鏡・潛水體驗'], 2.6, 0.62, '#24407a', '#ffffff'); nm.position.set(0, y0 + 2.05, hz + D / 2 + 0.06); g.add(nm);
  mesh(g, new THREE.BoxGeometry(2.7, 0.7, 0.04), dark, 0, y0 + 2.05, hz + D / 2 + 0.04);
  void INK;
  return { w: W + 1.6, d: D + 2.4 };
}
