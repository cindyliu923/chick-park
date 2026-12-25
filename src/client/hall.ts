import * as THREE from 'three';
import { mergeRoom } from './bake';
import { lazyRoom } from './lazy';
import { softCone } from './soft';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HALL, HALL_DOOR, SPOT_BY_ID, THRONE_DAIS, THRONE_SEAT } from '../shared/constants';
import { outline, toon } from './chick';
import { FONT } from './fx';
import type { Colliders } from './world';

// The castle's great hall: checkered floor, red carpet, pillars, stained glass,
// a chandelier, portraits of the residents and a throne.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0, shadow = false): T {
  if (ol) outline(m, ol);
  m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const texCache = new Map<string, THREE.Texture>();
/** a painted texture from public/scenery, repeated */
function paintTex(file: string, rx: number, ry: number) {
  let base = texCache.get(file);
  if (!base) { base = new THREE.TextureLoader().load(`/scenery/${file}.webp`); base.colorSpace = THREE.SRGBColorSpace; texCache.set(file, base); }
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
}

function portrait(title: string, face: string, ear: 'round' | 'cat' | 'panda' | 'comb') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff4d6'; x.fillRect(0, 0, 256, 320);
  x.fillStyle = face; x.strokeStyle = '#4a3426'; x.lineWidth = 6;
  if (ear === 'cat') { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 40, 110); x.lineTo(128 + s * 80, 50); x.lineTo(128 + s * 90, 130); x.fill(); x.stroke(); } }
  if (ear === 'round' || ear === 'panda') { x.fillStyle = ear === 'panda' ? '#3a3a40' : face; for (const s of [-1, 1]) { x.beginPath(); x.arc(128 + s * 62, 90, 26, 0, Math.PI * 2); x.fill(); x.stroke(); } }
  if (ear === 'comb') { x.fillStyle = '#ff5a4f'; for (const dx of [-18, 0, 18]) { x.beginPath(); x.ellipse(128 + dx, 70, 12, 26, 0, 0, Math.PI * 2); x.fill(); x.stroke(); } }
  x.fillStyle = face; x.beginPath(); x.ellipse(128, 160, 96, 82, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#2b1d14';
  for (const s of [-1, 1]) { x.beginPath(); x.arc(128 + s * 38 - 8, 150, 10, 0, Math.PI * 2); x.arc(128 + s * 38 + 8, 150, 10, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(128 + s * 38 - 18, 154); x.lineTo(128 + s * 38, 176); x.lineTo(128 + s * 38 + 18, 154); x.fill(); }
  x.fillStyle = '#ff8fa3'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(128 + s * 62, 188, 16, 10, 0, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = '#4a3426'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.fillText(title, 128, 292);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  // a carved gilt frame: four rounded rails, an inner lip, a little crest on top
  const gilt = new THREE.MeshPhongMaterial({ color: '#e2b23c', shininess: 70, specular: '#fff3c4' });
  add(g, new THREE.Mesh(box(1.8, 2.25, 0.04), toon('#8a5a3b')));
  for (const [w, h, px, py] of [[2.1, 0.2, 0, 1.17], [2.1, 0.2, 0, -1.17], [0.2, 2.54, -0.95, 0], [0.2, 2.54, 0.95, 0]] as const) add(g, new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.16, 2, 0.06), gilt), 1.03).position.set(px, py, 0.04);
  for (const [w, h, px, py] of [[1.74, 0.04, 0, 1.06], [1.74, 0.04, 0, -1.06], [0.04, 2.1, -0.85, 0], [0.04, 2.1, 0.85, 0]] as const) add(g, new THREE.Mesh(box(w, h, 0.05), gilt)).position.set(px, py, 0.07);
  const crest = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), gilt)); crest.position.set(0, 1.27, 0.04);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.12), new THREE.MeshBasicMaterial({ map: t })); pic.position.z = 0.05; g.add(pic);
  return g;
}

/** the castle's great hall, out over the sea: an empty group to show and hide now, its insides built
 *  the first time someone walks in (lazy.ts) */
export function buildHall(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const holder = new THREE.Group(); holder.visible = false; scene.add(holder);
  lazyRoom({ id: 'hall', ...HALL }, () => buildHallInside(holder, col, glow));
  return holder;
}
function buildHallInside(scene: THREE.Object3D, col: Colliders, glow: THREE.Vector3[]) {
  const g = new THREE.Group();
  const { w: W, d: D } = HALL, H = 9;
  // floor: polished marble in two colours, each slab veined, with a darker border round the room
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    x.fillStyle = (i + j) % 2 ? '#fff4e2' : '#f6d6e0'; x.fillRect(i * 128, j * 128, 128, 128);
    x.strokeStyle = (i + j) % 2 ? 'rgba(190,160,120,0.35)' : 'rgba(200,120,150,0.35)'; x.lineWidth = 1.5;
    for (let v = 0; v < 3; v++) { x.beginPath(); let px = i * 128 + ((v * 53 + j * 31) % 128), py = j * 128; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (Math.sin(k * 2.1 + v + i) * 14); py += 16; x.lineTo(px, py); } x.stroke(); }
    const gr = x.createLinearGradient(i * 128, j * 128, i * 128 + 128, j * 128 + 128); gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(i * 128, j * 128, 128, 128);
  }
  x.fillStyle = 'rgba(150,120,90,0.35)'; for (const k of [0, 128, 256]) { x.fillRect(k - 1, 0, 2, 256); x.fillRect(0, k - 1, 256, 2); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(W / 4, D / 4); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 0.4, D + 1), [toon('#e9d6b8'), toon('#e9d6b8'), new THREE.MeshToonMaterial({ map: tex }), toon('#e9d6b8'), toon('#e9d6b8'), toon('#e9d6b8')]);
  floor.position.y = -0.2; floor.receiveShadow = true; g.add(floor);
  for (const [w, d, px, pz] of [[W, 0.5, 0, -D / 2 + 0.25], [W, 0.5, 0, D / 2 - 0.25], [0.5, D - 1, -W / 2 + 0.25, 0], [0.5, D - 1, W / 2 - 0.25, 0]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon('#b98a7a')); b.rotation.x = -Math.PI / 2; b.position.set(px, 0.004, pz); g.add(b); }
  // a woven red runner from the door to the throne: a gold border, a pattern of little crowns, fringed ends
  const runC = document.createElement('canvas'); runC.width = 128; runC.height = 256; const rx = runC.getContext('2d')!;
  rx.fillStyle = '#c92c36'; rx.fillRect(0, 0, 128, 256); rx.fillStyle = '#e2b23c'; rx.fillRect(0, 0, 12, 256); rx.fillRect(116, 0, 12, 256); rx.fillStyle = '#8f1d26'; rx.fillRect(14, 0, 4, 256); rx.fillRect(110, 0, 4, 256);
  rx.fillStyle = 'rgba(226,178,60,0.7)'; for (let k = 0; k < 4; k++) { const cy = 32 + k * 64; rx.beginPath(); rx.moveTo(48, cy + 10); rx.lineTo(52, cy - 8); rx.lineTo(58, cy + 2); rx.lineTo(64, cy - 12); rx.lineTo(70, cy + 2); rx.lineTo(76, cy - 8); rx.lineTo(80, cy + 10); rx.closePath(); rx.fill(); }
  for (let k = 0; k < 600; k++) { rx.fillStyle = 'rgba(0,0,0,0.05)'; rx.fillRect((k * 37) % 128, (k * 71) % 256, 1, 2); }
  const runT = new THREE.CanvasTexture(runC); runT.wrapT = THREE.RepeatWrapping; runT.repeat.set(1, (D - 6) / 6); runT.colorSpace = THREE.SRGBColorSpace;
  const RL = D - 6.6, runZ = -D / 2 + 4.6 + RL / 2;
  const carpet = new THREE.Mesh(new RoundedBoxGeometry(3, 0.02, RL, 2, 0.008), [toon('#c92c36'), toon('#c92c36'), new THREE.MeshToonMaterial({ map: runT }), toon('#c92c36'), toon('#c92c36'), toon('#c92c36')]);
  carpet.position.set(0, 0.01, runZ); g.add(carpet);
  for (let k = 0; k < 28; k++) { const fr = new THREE.Mesh(box(0.04, 0.006, 0.14), toon('#e2b23c')); fr.position.set(-1.45 + k * (2.9 / 27), 0.004, runZ + RL / 2 + 0.07); g.add(fr); } // fringe at the door end
  // walls of dressed stone above a panelled dado with a rail, a cornice under the ceiling
  const stone = new THREE.MeshLambertMaterial({ map: paintTex('tex-plaster', W / 4, H / 4), color: '#fff3e6' }); // warm plaster: a cheerful castle, not a dungeon
  const trimM = toon('#ffd447'), dado = toon('#f3e3c8'), rail = new THREE.MeshPhongMaterial({ color: '#e2b23c', shininess: 70 });
  add(g, new THREE.Mesh(box(W + 1, H, 0.5), stone)).position.set(0, H / 2, -D / 2 - 0.25);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.5, H, D + 1), stone)).position.set(s * (W / 2 + 0.25), H / 2, 0);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box((W - 3.2) / 2, H, 0.5), stone)).position.set(s * ((W - 3.2) / 4 + 1.6 + 0.5), H / 2, D / 2 + 0.25);
  add(g, new THREE.Mesh(box(3.6, H - 4, 0.5), stone)).position.set(0, 4 + (H - 4) / 2, D / 2 + 0.25);
  { const runs: [number, number, number, number][] = [[0, -D / 2, W, 0], [-W / 2, 0, D, Math.PI / 2], [W / 2, 0, D, -Math.PI / 2]];
    for (const [px, pz, len, ry] of runs) {
      const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
      const panel = new THREE.Mesh(box(len, 1.1, 0.06), dado); panel.rotation.y = ry; panel.position.set(px + n.x * 0.03, 0.6, pz + n.z * 0.03); g.add(panel);
      const rl = new THREE.Mesh(new RoundedBoxGeometry(len, 0.08, 0.1, 2, 0.03), rail); rl.rotation.y = ry; rl.position.set(px + n.x * 0.05, 1.18, pz + n.z * 0.05); g.add(rl);
      const sk = new THREE.Mesh(box(len, 0.16, 0.08), toon('#d9b98f')); sk.rotation.y = ry; sk.position.set(px + n.x * 0.04, 0.08, pz + n.z * 0.04); g.add(sk);
      const cor = new THREE.Mesh(new RoundedBoxGeometry(len, 0.3, 0.24, 2, 0.08), toon('#fff4d6')); cor.rotation.y = ry; cor.position.set(px + n.x * 0.12, H - 0.2, pz + n.z * 0.12); g.add(cor);
      for (let k = 0; k < Math.floor(len / 1.6); k++) { const pn = new THREE.Mesh(box(1.2, 0.7, 0.02), toon('#ead6b4')); pn.rotation.y = ry; const u = -len / 2 + 0.8 + k * 1.6; pn.position.set(px + Math.cos(ry) * u + n.x * 0.065, 0.6, pz - Math.sin(ry) * u + n.z * 0.065); g.add(pn); } // the dado's raised panels
    }
    for (const s of [-1, 1]) { const cor = new THREE.Mesh(new RoundedBoxGeometry((W - 3.2) / 2, 0.3, 0.24, 2, 0.08), toon('#fff4d6')); cor.position.set(s * ((W - 3.2) / 4 + 1.6), H - 0.2, D / 2 - 0.12); g.add(cor); } }
  // a ceiling crossed by gilded beams
  const ceil = new THREE.Mesh(box(W + 1, 0.4, D + 1), toon('#ffe9f0')); ceil.position.y = H + 0.2; g.add(ceil);
  for (let k = 0; k < 6; k++) add(g, new THREE.Mesh(new RoundedBoxGeometry(W, 0.35, 0.3, 2, 0.06), trimM), 1.02).position.set(0, H - 0.17, -D / 2 + 2 + k * (D - 4) / 5);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.35, D, 2, 0.06), trimM)).position.set(s * 5.5, H - 0.17, 0);
  // the doorway: a stone surround and arch, the two oak doors standing open, daylight beyond
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshBasicMaterial({ color: 0xbfe8ff }));
  door.position.set(0, 2, D / 2 + 0.01); door.rotation.y = Math.PI; g.add(door);
  const arch = add(g, new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.18, 8, 24, Math.PI), trimM)); arch.position.set(0, 4, D / 2 - 0.05);
  for (const s of [-1, 1]) {
    add(g, new THREE.Mesh(new RoundedBoxGeometry(0.36, 4.0, 0.5, 2, 0.05), toon('#fff4d6')), 1.02).position.set(s * 1.78, 2.0, D / 2 - 0.05);
    const leaf = new THREE.Group(); leaf.position.set(s * 1.55, 0, D / 2 - 0.25); leaf.rotation.y = s * 1.35; g.add(leaf); // swung open into the hall
    const oak = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 0.6, 1.5), color: '#9a6a44' });
    add(leaf, new THREE.Mesh(new RoundedBoxGeometry(1.55, 3.9, 0.12, 2, 0.03).translate(-s * 0.78, 1.95, 0), oak), 1.02);
    for (const py of [1.0, 2.9]) for (const fz of [-0.07, 0.07]) { const pn = new THREE.Mesh(box(1.1, 1.3, 0.02), toon('#7a5236')); pn.position.set(-s * 0.78, py, fz); leaf.add(pn); }
    for (const py of [0.5, 3.4]) { const band = new THREE.Mesh(box(1.5, 0.08, 0.15), toon('#3a3a40')); band.position.set(-s * 0.78, py, 0); leaf.add(band); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 14), rail); ring.position.set(-s * 1.3, 1.9, 0.09); leaf.add(ring);
    col.circles.push({ x: HALL.x + s * 2.2, z: HALL.z + D / 2 - 0.9, r: 0.35 });
  }
  // columns: a square plinth and moulded base, a fluted shaft, a capital with a gold band and abacus
  const pillarM = toon('#fff4d6');
  const flutedGeo = (() => { const gg = new THREE.CylinderGeometry(0.42, 0.46, H - 1.7, 32, 1); const p = gg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)); if (r < 1e-3) continue; const k = 1 - 0.05 * Math.max(0, Math.cos(a * 16)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } gg.computeVertexNormals(); return gg; })();
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -D / 2 + 5 + i * 6, col2 = new THREE.Group(); col2.position.set(s * 5.5, 0, z); g.add(col2);
    add(col2, new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.3, 1.2, 2, 0.04).translate(0, 0.15, 0), pillarM), 1.02);
    add(col2, new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 10, 28).rotateX(Math.PI / 2).translate(0, 0.42, 0), pillarM));
    add(col2, new THREE.Mesh(flutedGeo.clone().translate(0, 0.5 + (H - 1.7) / 2, 0), pillarM), 1.03);
    add(col2, new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.07, 8, 28).rotateX(Math.PI / 2).translate(0, H - 1.15, 0), rail));
    add(col2, new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.46, 0.5, 28).translate(0, H - 0.85, 0), pillarM), 1.02);
    add(col2, new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.2, 1.4, 2, 0.04).translate(0, H - 0.5, 0), trimM), 1.02);
    col.circles.push({ x: HALL.x + s * 5.5, z: HALL.z + z, r: 0.6 });
  }
  // stained-glass windows along the side walls: leaded panes in an arched stone surround with a sill
  const glassCols = ['#ff9bb8', '#9fd8ff', '#ffe066', '#bfe3a8', '#d9c7ff'];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const wc = document.createElement('canvas'); wc.width = 128; wc.height = 256; const w2 = wc.getContext('2d')!;
    w2.fillStyle = '#3a3a40'; w2.fillRect(0, 0, 128, 256);
    w2.save(); w2.beginPath(); w2.moveTo(6, 250); w2.lineTo(6, 64); w2.arc(64, 64, 58, Math.PI, 0); w2.lineTo(122, 250); w2.closePath(); w2.clip();
    for (let a = 0; a < 4; a++) for (let b = 0; b < 9; b++) { w2.fillStyle = glassCols[(a + b + i) % 5]; w2.fillRect(6 + a * 29 + 2, b * 29 + 2, 25, 25); }
    w2.fillStyle = '#ffe066'; w2.beginPath(); w2.arc(64, 70, 20, 0, Math.PI * 2); w2.fill(); w2.strokeStyle = '#3a3a40'; w2.lineWidth = 3; w2.stroke(); // a sun in the middle
    w2.restore();
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace;
    const win = new THREE.Group(); win.position.set(s * (W / 2 - 0.02), 5.2, -D / 2 + 5 + i * 6 + 3); win.rotation.y = -s * Math.PI / 2; g.add(win);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), new THREE.MeshBasicMaterial({ map: wt })); win.add(pane);
    for (const sx of [-1, 1]) win.add(new THREE.Mesh(new RoundedBoxGeometry(0.2, 2.2, 0.2, 2, 0.05).translate(sx * 0.8, -0.3, 0.06), pillarM));
    win.add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.1, 8, 20, Math.PI).translate(0, 0.8, 0.06), pillarM));
    win.add(new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.12, 0.3, 2, 0.04).translate(0, -1.46, 0.12), pillarM)); // the sill
  }
  // portraits of the residents on the back wall, in carved gilt frames, each with a picture light
  const pics: [string, string, 'round' | 'cat' | 'panda' | 'comb', number][] = [
    ['小雞站長', '#ffe066', 'comb', -7.5], ['熊熊阿姨', '#e8b878', 'round', -4.6], ['貓熊爺爺', '#ffffff', 'panda', 4.6], ['貓咪按摩師', '#c9ccd6', 'cat', 7.5],
  ];
  for (const [t, f, e, px] of pics) {
    const p = portrait(t, f, e); p.position.set(px, 4.2, -D / 2 + 0.1); g.add(p);
    const lamp = new THREE.Group(); lamp.position.set(px, 5.75, -D / 2 + 0.05); g.add(lamp);
    lamp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0, 0.15), rail));
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), rail); hood.position.set(0, -0.02, 0.33); hood.rotation.x = Math.PI * 0.75; lamp.add(hood);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 0.06), new THREE.MeshBasicMaterial({ color: 0xfff1b8 })); bulb.position.set(0, -0.06, 0.32); lamp.add(bulb);
  }
  // banners hung from gilded rods: swallow-tailed, the chick crest embroidered on, gold fringe and tassels
  for (const s of [-1, 1]) {
    const bc = document.createElement('canvas'); bc.width = 128; bc.height = 288; const b2 = bc.getContext('2d')!;
    b2.fillStyle = '#c92c36'; b2.fillRect(0, 0, 128, 288); b2.fillStyle = '#e2b23c'; b2.fillRect(0, 0, 128, 10); b2.fillRect(6, 10, 4, 278); b2.fillRect(118, 10, 4, 278);
    b2.fillStyle = '#ffe066'; b2.beginPath(); b2.arc(64, 112, 36, 0, Math.PI * 2); b2.fill(); b2.strokeStyle = '#e2b23c'; b2.lineWidth = 5; b2.stroke();
    b2.fillStyle = '#ff5a4f'; for (const dx of [-10, 0, 10]) { b2.beginPath(); b2.ellipse(64 + dx, 72, 6, 12, 0, 0, Math.PI * 2); b2.fill(); }
    b2.fillStyle = '#2b1d14'; for (const dx of [-12, 12]) { b2.beginPath(); b2.arc(64 + dx, 108, 4, 0, Math.PI * 2); b2.fill(); } b2.fillStyle = '#ff8a3c'; b2.beginPath(); b2.moveTo(58, 118); b2.lineTo(70, 118); b2.lineTo(64, 126); b2.fill();
    const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
    const sh = new THREE.Shape(); sh.moveTo(-0.8, 0); sh.lineTo(0.8, 0); sh.lineTo(0.8, -3.6); sh.lineTo(0, -3.0); sh.lineTo(-0.8, -3.6); sh.closePath();
    const bg = new THREE.ShapeGeometry(sh); const uv = bg.attributes.uv as THREE.BufferAttribute, pp = bg.attributes.position as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setXY(k, (pp.getX(k) + 0.8) / 1.6, 1 + pp.getY(k) / 3.6);
    const ban = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: bt })); ban.position.set(s * 2.4, 7.6, -D / 2 + 0.14); g.add(ban);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 10).rotateZ(Math.PI / 2), rail)).position.set(s * 2.4, 7.62, -D / 2 + 0.16);
    for (const e of [-1, 1]) { const fin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), rail); fin.position.set(s * 2.4 + e * 1.0, 7.62, -D / 2 + 0.16); g.add(fin); }
    for (const e of [-1, 1]) { const ts = new THREE.Group(); ts.position.set(s * 2.4 + e * 0.8, 4.0, -D / 2 + 0.17); g.add(ts); ts.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), rail)); ts.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.22, 8).translate(0, -0.14, 0), rail)); }
  }
  // the throne on a two-step dais: carved gilt frame with ball feet and scrolled arms, a tufted
  // velvet back under an arched top with a crown, a plump velvet seat cushion
  const sp = SPOT_BY_ID.throne;
  const lx = sp.x - HALL.x, lz = sp.z - HALL.z, DH = THRONE_DAIS.h;
  const red = toon('#c92c36'), gold = new THREE.MeshPhongMaterial({ color: '#e9c04a', shininess: 80, specular: '#fff3c4' }), velvet = toon('#ff7aa8'), velvetDark = toon('#e5608f');
  add(g, new THREE.Mesh(new RoundedBoxGeometry(5, DH, 3.2, 2, 0.04), red), 1.02).position.set(lx, DH / 2, lz - 0.3);
  add(g, new THREE.Mesh(new RoundedBoxGeometry(5.4, DH / 2, 0.5, 2, 0.03), red), 1.02).position.set(lx, DH / 4, lz - 0.3 + 1.6 + 0.25); // the lower step
  for (const [w, zz] of [[5.02, lz - 0.3 + 1.6], [5.42, lz - 0.3 + 1.85]] as const) { const ed = new THREE.Mesh(box(w, 0.03, 0.03), rail); ed.position.set(lx, zz === lz - 0.3 + 1.6 ? DH + 0.005 : DH / 2 + 0.005, zz); g.add(ed); }
  const th = new THREE.Group(); th.position.set(lx, DH, lz); g.add(th);
  const ST = THRONE_SEAT - DH; // the seat's top above the dais
  for (const [fx, fz] of [[-0.75, 0.45], [0.75, 0.45], [-0.75, -0.6], [0.75, -0.6]]) {
    add(th, new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10).translate(fx, 0.1, fz), gold), 1.06);
    add(th, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, ST - 0.3, 10).translate(fx, 0.2 + (ST - 0.3) / 2, fz), gold), 1.05);
  }
  add(th, new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.16, 1.3, 2, 0.05).translate(0, ST - 0.2, -0.07), gold), 1.04); // the seat rail
  add(th, new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.14, 1.1, 3, 0.06).translate(0, ST - 0.07, -0.02), velvet), 1.03); // the cushion
  // the back: a gilt frame with an arched top, a tufted velvet panel inside, buttons
  const backShape = new THREE.Shape(); backShape.moveTo(-0.9, 0); backShape.lineTo(-0.9, 2.0); backShape.quadraticCurveTo(-0.9, 2.65, 0, 2.75); backShape.quadraticCurveTo(0.9, 2.65, 0.9, 2.0); backShape.lineTo(0.9, 0); backShape.closePath();
  const inner = new THREE.Path(); inner.moveTo(-0.7, 0.1); inner.lineTo(-0.7, 1.95); inner.quadraticCurveTo(-0.7, 2.45, 0, 2.53); inner.quadraticCurveTo(0.7, 2.45, 0.7, 1.95); inner.lineTo(0.7, 0.1); inner.closePath(); backShape.holes.push(inner);
  const frame = add(th, new THREE.Mesh(new THREE.ExtrudeGeometry(backShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), gold), 1.03); frame.position.set(0, ST - 0.1, -0.85);
  const panelShape = new THREE.Shape(); panelShape.moveTo(-0.7, 0.1); panelShape.lineTo(-0.7, 1.95); panelShape.quadraticCurveTo(-0.7, 2.45, 0, 2.53); panelShape.quadraticCurveTo(0.7, 2.45, 0.7, 1.95); panelShape.lineTo(0.7, 0.1); panelShape.closePath();
  const pnl = add(th, new THREE.Mesh(new THREE.ExtrudeGeometry(panelShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), velvet)); pnl.position.set(0, ST - 0.1, -0.8);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const bt2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), velvetDark); bt2.position.set(-0.4 + k * 0.4 + (r % 2) * 0.2 - (r % 2 && k === 2 ? 0.8 : 0), ST + 0.3 + r * 0.5, -0.62); th.add(bt2); }
  for (const sx of [-1, 1]) {
    add(th, new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 1.1, 2, 0.05).translate(sx * 0.85, ST + 0.42, -0.15), gold), 1.04); // armrest
    const scroll = add(th, new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.045, 8, 16, Math.PI * 1.5).rotateY(Math.PI / 2), gold)); scroll.position.set(sx * 0.85, ST + 0.36, 0.42);
    add(th, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 10).translate(sx * 0.85, ST + 0.15, 0.3), gold), 1.05);
    const fin = add(th, new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), gold), 1.06); fin.position.set(sx * 0.9, ST + 2.05, -0.74);
  }
  const crown = add(th, new THREE.Mesh(softCone(0.32, 0.45, 5), gold), 1.06); crown.position.set(0, ST + 2.85, -0.74);
  for (let k = 0; k < 3; k++) { const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), toon(['#e8473f', '#5b8def', '#5bd18b'][k])); gem.position.set(-0.12 + k * 0.12, ST + 2.72, -0.58); th.add(gem); }
  // the chandelier: a chain from a ceiling rose, two tiers of curved arms with candles in drip pans
  // and little flames, crystal drops hanging from each tier
  const ch = new THREE.Group();
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.12, 20), rail); rose.position.y = H - 6 - 0.06; ch.add(rose);
  for (let k = 0; k < 14; k++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 10), rail); link.position.y = 0.6 + k * 0.17; link.rotation.y = k % 2 ? Math.PI / 2 : 0; ch.add(link); }
  add(ch, new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), rail)).position.y = 0.3;
  const flame = new THREE.MeshBasicMaterial({ color: 0xfff1b8 }), wax = toon('#fffaf0');
  for (const [tier, R2, n, y0] of [[0, 1.6, 8, 0.0], [1, 0.9, 6, 0.55]] as const) {
    add(ch, new THREE.Mesh(new THREE.TorusGeometry(R2, 0.06, 8, 40), rail)).rotation.x = Math.PI / 2; ch.children[ch.children.length - 1].position.y = y0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + tier * 0.3, cx2 = Math.cos(a) * R2, cz2 = Math.sin(a) * R2;
      const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(cx2 * 0.4, y0 - 0.1, cz2 * 0.4), new THREE.Vector3(cx2, y0 + 0.05, cz2)]), 10, 0.025, 6), rail); ch.add(arm);
      add(ch, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.05, 12).translate(cx2, y0 + 0.08, cz2), rail));
      add(ch, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10).translate(cx2, y0 + 0.21, cz2), wax));
      const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), flame); f2.scale.y = 1.7; f2.position.set(cx2, y0 + 0.37, cz2); ch.add(f2);
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshPhongMaterial({ color: '#eaf6ff', shininess: 120, specular: '#ffffff', transparent: true, opacity: 0.8 })); drop.scale.y = 1.8; drop.position.set(cx2, y0 - 0.12, cz2); ch.add(drop);
      if (tier === 0) glow.push(new THREE.Vector3(HALL.x + cx2, 6.37, HALL.z + cz2));
    }
  }
  ch.position.y = 6; g.add(ch);
  // a pair of tall vases of flowers on plinths by the door, and candle sconces along the walls
  for (const s of [-1, 1]) {
    const v = new THREE.Group(); v.position.set(s * 3.2, 0, D / 2 - 1.2); g.add(v);
    add(v, new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.9, 0.7, 2, 0.04).translate(0, 0.45, 0), pillarM), 1.03);
    add(v, new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.18, 0.02), new THREE.Vector2(0.26, 0.25), new THREE.Vector2(0.2, 0.55), new THREE.Vector2(0.14, 0.62), new THREE.Vector2(0.18, 0.7)], 20).translate(0, 0.9, 0), toon('#5b8def')), 1.04);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), toon(['#ff7aa8', '#ffffff', '#ffd447'][k % 3])); fl.position.set(Math.cos(a) * 0.17, 1.75 + (k % 3) * 0.08, Math.sin(a) * 0.17); v.add(fl); const lf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), toon('#5fae5e')); lf.scale.set(0.5, 1.4, 0.3); lf.position.set(Math.cos(a + 0.3) * 0.22, 1.62, Math.sin(a + 0.3) * 0.22); lf.rotation.z = Math.cos(a) * 0.6; v.add(lf); }
    col.circles.push({ x: HALL.x + s * 3.2, z: HALL.z + D / 2 - 1.2, r: 0.5 });
    for (let i = 0; i < 4; i++) {
      const sc = new THREE.Group(); sc.position.set(s * (W / 2 - 0.05), 3.0, -D / 2 + 5 + i * 6 + 1.4); sc.rotation.y = -s * Math.PI / 2; g.add(sc);
      sc.add(new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.3, 0.04, 2, 0.015), rail));
      sc.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.05, 0.02), new THREE.Vector3(0, -0.12, 0.2), new THREE.Vector3(0, 0.02, 0.3)]), 8, 0.02, 6), rail));
      sc.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.04, 0.04, 12).translate(0, 0.04, 0.3), rail));
      sc.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 10).translate(0, 0.15, 0.3), wax));
      const f3 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), flame); f3.scale.y = 1.7; f3.position.set(0, 0.29, 0.3); sc.add(f3);
    }
  }

  g.position.set(HALL.x, 0, HALL.z);
  mergeRoom(g); // (all of it still, merged by material)
  scene.add(g); // (into the holder, which is only shown while you are inside)

  // walls you bump into (with the doorway gap)
  const L = HALL.x - W / 2, R = HALL.x + W / 2, F = HALL.z + D / 2, B = HALL.z - D / 2;
  col.segs.push({ ax: L, az: B, bx: R, bz: B, r: 0.3 }, { ax: L, az: B, bx: L, bz: F, r: 0.3 }, { ax: R, az: B, bx: R, bz: F, r: 0.3 });
  col.segs.push({ ax: L, az: F, bx: HALL.x - 1.7, bz: F, r: 0.3 }, { ax: HALL.x + 1.7, az: F, bx: R, bz: F, r: 0.3 });
  col.segs.push({ ax: HALL.x - 1.6, az: F + 0.3, bx: HALL.x + 1.6, bz: F + 0.3, r: 0.3 }); // the doorway itself (leave by the door button)
  col.segs.push({ ax: sp.x - 2.4, az: sp.z - 1.6, bx: sp.x + 2.4, bz: sp.z - 1.6, r: 0.4 }); // behind the throne
  void HALL_DOOR;
  return g;
}
