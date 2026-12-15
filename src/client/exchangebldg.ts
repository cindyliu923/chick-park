import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EXCH, EXCH_RY } from '../shared/constants';
import { INK, live, outline, toon } from './chick';
import { FONT } from './fx';
import { ledPanel } from './quoteboard';
import type { Colliders } from './world';

// 小雞證券交易所: its own building on the lawn by the main road. A three-storey block on a granite
// base: a glass lobby behind bronze mullions on the ground floor, a blue glass curtain wall above it
// in a silver grid, granite piers at the corners, the name on a canopy over the doors, an LED ticker
// band across the front and the index on a big screen above it. In front: a golden bull on a granite
// plinth (as stock exchanges have), two flagpoles and planters. The hall inside is its own room.

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const placed = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); return m; };
function tex(file: string, rx: number, ry: number) {
  const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** gold or dark lettering on a board, drawn on a canvas */
function sign(lines: [string, number][], w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 150); c.height = Math.round(h * 150);
  const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let y = 0; const total = lines.reduce((a, [, s]) => a + s, 0);
  for (const [t, s] of lines) { const lh = (c.height * s) / total; g.font = `900 ${Math.round(lh * 0.72)}px ${FONT}`; g.fillText(t, c.width / 2, y + lh / 2, c.width - 30); y += lh; }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx }));
}

export function buildExchange(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const b = new THREE.Group(); b.position.set(EXCH.x, 0, EXCH.z); b.rotation.y = EXCH_RY; scene.add(b);
  const { w: W, d: D, h: H } = EXCH, H1 = 4.2; // the lobby's height; two office floors above it
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); b.add(o); return o; };
  const granite = new THREE.MeshLambertMaterial({ map: tex('tex-stone', 3, 1), color: '#c9c6c0' });
  const graniteDark = new THREE.MeshLambertMaterial({ map: tex('tex-stone', 2, 2), color: '#8e8b86' });
  const concrete = new THREE.MeshLambertMaterial({ map: tex('tex-plaster', 3, 3), color: '#e7e5e1' });
  const silver = new THREE.MeshPhongMaterial({ color: '#d6dbe2', shininess: 70 });
  const bronze = new THREE.MeshPhongMaterial({ color: '#6b5640', shininess: 40 });
  const curtain = live(new THREE.MeshPhongMaterial({ color: '#5f8fc4', shininess: 110, specular: '#ffffff', emissive: '#000000' }));
  const lobbyGlass = live(new THREE.MeshPhongMaterial({ color: '#cfe6f4', shininess: 90, transparent: true, opacity: 0.55, emissive: '#000000' }));
  const lobbyLight = new THREE.MeshBasicMaterial({ color: '#fff1d6' });

  // the body (sides and back in concrete with strip windows), on a granite base course
  put(new THREE.Mesh(box(W + 0.5, 0.18, D + 0.5), granite), 0, 0.09, 0);
  const body = put(new THREE.Mesh(box(W - 0.2, H, D - 0.4), concrete), 0, H / 2, -0.2); body.castShadow = true; body.receiveShadow = true;
  put(new THREE.Mesh(box(W + 0.02, 1.1, D - 0.3), graniteDark), 0, 0.55 + 0.18, -0.2); // a dark granite plinth band
  // the sides and back: a strip window per office floor, set in the wall between a granite sill and a
  // head, with mullions every 1.1 m; tall frosted windows in the lobby's sides; granite fins up the
  // walls and a granite band at each floor
  const stripGlass = live(new THREE.MeshPhongMaterial({ color: '#4f78a8', shininess: 100, emissive: '#000000' }));
  const frosted = live(new THREE.MeshPhongMaterial({ color: '#d7e3ec', shininess: 30, emissive: '#000000' }));
  /** a run of windows along one wall: `len` long, centred at (cx, cz) on it, facing outward along `n` */
  const strip = (len: number, y: number, h: number, side: 'l' | 'r' | 'b', m: THREE.Material) => {
    const out = side === 'b' ? -D / 2 - 0.02 : (side === 'r' ? 1 : -1) * (W / 2 - 0.1 + 0.02);
    const along = side === 'b';
    const P = (a: number, o: number) => (along ? [a, out - o] : [out + (side === 'r' ? o : -o), a - 0.2]) as [number, number];
    const g = put(new THREE.Mesh(along ? box(len, h, 0.04) : box(0.04, h, len), m), ...(P(0, 0) as [number, number]).flatMap((v, i) => (i ? [y, v] : [v])) as [number, number, number]);
    void g;
    const n = Math.max(1, Math.round(len / 1.1));
    for (let k = 0; k <= n; k++) { const a = -len / 2 + (k * len) / n, [x, z] = P(a, 0.04); put(new THREE.Mesh(along ? box(0.06, h, 0.08) : box(0.08, h, 0.06), silver), x, y, z); }
    for (const [dy, hh, oo] of [[-h / 2 - 0.07, 0.14, 0.12], [h / 2 + 0.05, 0.1, 0.06]] as const) { const [x, z] = P(0, oo / 2); put(new THREE.Mesh(along ? box(len + 0.2, hh, oo + 0.04) : box(oo + 0.04, hh, len + 0.2), granite), x, y + dy, z); }
  };
  for (const y of [H1 + 1.6, H1 + 4.7]) { strip(D - 2.2, y, 1.25, 'l', stripGlass); strip(D - 2.2, y, 1.25, 'r', stripGlass); strip(W - 2.4, y, 1.25, 'b', stripGlass); }
  for (const z of [-2.2, 0.6]) for (const sd of ['l', 'r'] as const) {
    const out = (sd === 'r' ? 1 : -1) * (W / 2 - 0.08);
    put(new THREE.Mesh(box(0.04, 2.1, 1.0), frosted), out, 2.35, z);
    put(new THREE.Mesh(box(0.1, 2.3, 0.08), silver), out, 2.35, z - 0.54); put(new THREE.Mesh(box(0.1, 2.3, 0.08), silver), out, 2.35, z + 0.54);
    put(new THREE.Mesh(box(0.16, 0.12, 1.2), granite), out, 1.26, z);
  }
  for (const y of [H1, H1 + 3.1]) {
    for (const sx of [-1, 1]) put(new THREE.Mesh(box(0.14, 0.22, D - 0.4), granite), sx * (W / 2 - 0.05), y, -0.2);
    put(new THREE.Mesh(box(W - 0.2, 0.22, 0.14), granite), 0, y, -D / 2 - 0.05);
  }
  for (const sx of [-1, 1]) for (const z of [-D / 2 + 2.6, D / 2 - 2.9]) put(new THREE.Mesh(box(0.2, H - 1.3, 0.34), granite), sx * (W / 2 - 0.02), 1.3 + (H - 1.3) / 2, z); // fins
  // a fire exit on the left side: a steel door, a small canopy, the green running-man sign
  { const sx = -1, z = -D / 2 + 1.3, x = sx * (W / 2 - 0.06);
    put(new THREE.Mesh(box(0.06, 2.2, 1.0), toon('#7a8a99')), x, 1.28, z);
    put(new THREE.Mesh(box(0.1, 2.3, 1.12), silver), x + sx * 0.0, 1.3, z).scale.set(1, 1, 1);
    put(new THREE.Mesh(box(0.7, 0.08, 1.4), silver), x + sx * 0.35, 2.6, z);
    const ex = sign([['安全門 EXIT', 1]], 0.7, 0.22, '#1f9a55', '#ffffff'); ex.rotation.y = sx * Math.PI / 2; put(ex, x + sx * 0.06, 2.78, z);
    put(new THREE.Mesh(box(0.9, 0.12, 1.2), granite), x + sx * 0.45, 0.24, z); }
  // the back: a service door and air-conditioners on brackets
  put(new THREE.Mesh(box(1.0, 2.1, 0.06), toon('#7a8a99')), 3.6, 1.23, -D / 2 - 0.03);
  put(new THREE.Mesh(box(1.12, 2.2, 0.04), silver), 3.6, 1.28, -D / 2 - 0.01);
  for (const x of [-3.8, -1.6]) { put(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.6, 0.38, 2, 0.04), toon('#eef0f2')), x, 2.0, -D / 2 - 0.21); const fn = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), toon('#5a5f68')); fn.rotation.y = Math.PI; put(fn, x - 0.12, 2.0, -D / 2 - 0.405); for (const bx of [-0.3, 0.3]) put(new THREE.Mesh(box(0.04, 0.04, 0.42), toon('#4a4f58')), x + bx, 1.68, -D / 2 - 0.2); }
  // granite piers up the four corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = put(new THREE.Mesh(box(0.7, H + 0.2, 0.7), granite), sx * (W / 2 - 0.25), (H + 0.2) / 2, sz > 0 ? D / 2 - 0.35 : -D / 2 + 0.15); p.castShadow = true;
  }
  // the front: a lobby of glass behind bronze mullions...
  const FZ = D / 2 - 0.35, inner = W - 1.4;
  put(new THREE.Mesh(box(inner, H1 - 0.3, 0.05), lobbyGlass), 0, 0.18 + (H1 - 0.3) / 2, FZ);
  put(new THREE.Mesh(box(inner - 0.1, H1 - 0.5, 0.02), lobbyLight), 0, 0.18 + (H1 - 0.3) / 2, FZ - 0.55); // the lit lobby behind
  for (let k = 0; k <= 7; k++) { const x = -inner / 2 + (k * inner) / 7; put(new THREE.Mesh(box(0.1, H1 - 0.3, 0.16), bronze), x, 0.18 + (H1 - 0.3) / 2, FZ + 0.04); }
  put(new THREE.Mesh(box(inner, 0.12, 0.2), bronze), 0, H1 - 0.12, FZ + 0.04);
  // ...and glass double doors in the middle bay, push bars, a mat
  const dw = inner / 7, door = live(new THREE.MeshPhongMaterial({ color: '#e8f4fb', transparent: true, opacity: 0.45, shininess: 90, emissive: '#000000' }));
  for (const s of [-1, 1]) {
    put(new THREE.Mesh(box(dw / 2 - 0.04, 2.6, 0.04), door), s * dw / 4, 0.18 + 1.3, FZ + 0.09);
    put(new THREE.Mesh(box(0.04, 2.6, 0.05), bronze), s * (dw / 2 - 0.02), 0.18 + 1.3, FZ + 0.1);
    const bar = put(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), silver), s * 0.09, 1.2, FZ + 0.16); void bar;
  }
  put(new THREE.Mesh(box(dw, 0.05, 2.7), bronze), 0, 2.8 + 0.18, FZ + 0.1).scale.set(1, 1, 0.02);
  put(new THREE.Mesh(box(2.2, 0.02, 1.3), toon('#5a3b2b')), 0, 0.19, FZ + 0.9); // the door mat
  // the canopy over the doors, hung on two steel ties, with the name along its edge
  put(new THREE.Mesh(new RoundedBoxGeometry(6.4, 0.22, 2.2, 2, 0.06), silver), 0, 3.55, FZ + 1.05);
  for (const s of [-1, 1]) {
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 8), silver);
    tie.position.set(s * 2.8, 4.4, FZ + 1.05); tie.rotation.x = -0.95; b.add(tie);
  }
  const name = sign([['小雞證券交易所', 1]], 6.2, 0.42, '#1f2430', '#f2c75c'); put(name, 0, 3.55, FZ + 2.17);
  // a band across the front above the lobby: the LED ticker running along it
  put(new THREE.Mesh(box(W - 0.6, 0.6, 0.16), toon('#1f2430')), 0, H1 + 0.25, FZ + 0.05);
  const tk = ledPanel('ticker', W - 1.0, 0.42, 200); put(tk, 0, H1 + 0.25, FZ + 0.14);
  // the office floors: blue glass in a silver grid, the floor lines picked out
  const CW = W - 1.4, CH = H - H1 - 0.75, cy = H1 + 0.55 + CH / 2;
  put(new THREE.Mesh(box(CW, CH, 0.06), curtain), 0, cy, FZ - 0.05);
  for (let k = 0; k <= 9; k++) put(new THREE.Mesh(box(0.06, CH, 0.12), silver), -CW / 2 + (k * CW) / 9, cy, FZ);
  for (const y of [H1 + 0.6, H1 + 3.4, H - 0.2]) put(new THREE.Mesh(box(CW, 0.14, 0.16), silver), 0, y, FZ + 0.01);
  // the index on a big screen in the middle of the glass, in a dark frame
  put(new THREE.Mesh(box(4.9, 1.55, 0.14), toon('#1f2430')), 0, H1 + 3.2, FZ + 0.1);
  const ix = ledPanel('index', 4.6, 1.25, 150); put(ix, 0, H1 + 3.2, FZ + 0.18);
  // the parapet, a plant room on the roof, air-conditioners and a mast with a red light
  put(new THREE.Mesh(box(W + 0.1, 0.5, D + 0.1), granite), 0, H + 0.25, -0.15).scale.set(1, 1, 1);
  put(new THREE.Mesh(box(W - 0.6, 0.06, D - 0.9), toon('#9aa0a6')), 0, H + 0.04, -0.2);
  put(new THREE.Mesh(box(3.4, 1.6, 2.6), concrete), 2.6, H + 0.8, -1.6);
  for (const x of [-3.2, -1.6]) { const ac = put(new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.8, 0.8, 2, 0.05), toon('#eef0f2')), x, H + 0.4, -2.4); const fan = new THREE.Mesh(new THREE.CircleGeometry(0.28, 18), toon('#5a5f68')); fan.rotation.x = -Math.PI / 2; fan.position.set(0, 0.41, 0); ac.add(fan); }
  const mast = put(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 3.2, 8), silver), 2.6, H + 3.2, -1.6); void mast;
  put(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3b30' })), 2.6, H + 4.85, -1.6);

  // the forecourt: a golden bull on a granite plinth, two flagpoles, planters by the doors
  const gold = new THREE.MeshPhongMaterial({ color: '#d7a83a', shininess: 95, specular: '#fff3c4' });
  const bull = new THREE.Group(); bull.position.set(-4.0, 0, FZ + 4.2); bull.rotation.y = 0.5; b.add(bull);
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.9, 1.4, 2, 0.06), granite); plinth.position.y = 0.45; bull.add(plinth);
  const plaque = sign([['小雞牛', 0.6], ['CHICK BULL', 0.4]], 0.9, 0.36, '#2b2d33', '#f2c75c'); plaque.position.set(0, 0.5, 0.71); bull.add(plaque);
  const bg = new THREE.Group(); bg.position.y = 0.9; bull.add(bg);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), gold); torso.scale.set(1.65, 0.85, 0.75); torso.position.set(0, 0.95, 0); bg.add(outline(torso, 1.03));
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 12), gold); hump.scale.set(1, 0.8, 0.85); hump.position.set(0.45, 1.25, 0); bg.add(hump);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), gold); head.scale.set(1.15, 0.9, 0.85); head.position.set(1.05, 1.05, 0); head.rotation.z = -0.5; bg.add(outline(head, 1.04));
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), gold); muzzle.scale.set(0.9, 0.75, 0.9); muzzle.position.set(1.33, 0.86, 0); bg.add(muzzle);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 16, Math.PI * 0.7), gold); horn.position.set(1.0, 1.32, s * 0.16); horn.rotation.set(0, s * 0.4, Math.PI * 0.15); bg.add(horn);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), gold); ear.scale.set(0.6, 0.4, 1.2); ear.position.set(0.92, 1.2, s * 0.3); bg.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), INK); eye.position.set(1.22, 1.12, s * 0.17); bg.add(eye);
    for (const fx of [0.55, -0.55]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.62, 12), gold); leg.position.set(fx + (fx > 0 ? 0.05 : 0), 0.32, s * 0.24); leg.rotation.z = fx > 0 ? -0.15 : 0.12; bg.add(leg);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 12), toon('#8a6a2a')); hoof.position.set(leg.position.x + (fx > 0 ? 0.05 : -0.04), 0.04, s * 0.24); bg.add(hoof);
    }
  }
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 14, Math.PI * 0.6), gold); tail.position.set(-0.95, 1.0, 0); tail.rotation.z = Math.PI * 0.55; bg.add(tail);
  bull.updateMatrixWorld(true);
  // the flagpoles, with the exchange's flag and a chick flag
  const flag = (x: number, c1: string, c2: string, text: string) => {
    const fp = new THREE.Group(); fp.position.set(x, 0, FZ + 5.0); b.add(fp);
    fp.add(placed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.3, 14), granite), 0, 0.15, 0));
    fp.add(placed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 7, 10), silver), 0, 3.5, 0));
    fp.add(placed(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), gold), 0, 7.05, 0));
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 160; const g = cv.getContext('2d')!;
    g.fillStyle = c1; g.fillRect(0, 0, 240, 160); g.fillStyle = c2; g.fillRect(0, 110, 240, 50); g.fillStyle = '#ffffff'; g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 120, 60);
    const ft = new THREE.CanvasTexture(cv); ft.colorSpace = THREE.SRGBColorSpace;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0, 8, 1), new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide }));
    const pos = cloth.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) + 0.75) / 1.5; pos.setZ(i, Math.sin(u * 3.2) * 0.08 * u); }
    cloth.geometry.computeVertexNormals(); cloth.position.set(0.77, 6.35, 0); fp.add(cloth);
    return fp;
  };
  const f1 = flag(-2.7, '#c8323a', '#8a1f2a', '證券'), f2 = flag(2.7, '#ffcf3a', '#e8a13f', '小雞');
  const planter = (x: number) => {
    const p = new THREE.Group(); p.position.set(x, 0, FZ + 1.6); b.add(p);
    p.add(placed(new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.6, 1.1, 2, 0.05), granite), 0, 0.3, 0));
    p.add(placed(new THREE.Mesh(box(0.95, 0.04, 0.95), toon('#5a3b2b')), 0, 0.6, 0));
    for (let k = 0; k < 6; k++) { const a = k * 1.05, s = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), toon(k % 2 ? '#4f8f45' : '#5fa552')); s.scale.set(1, 0.85, 1); s.position.set(Math.cos(a) * 0.22, 0.85 + (k % 3) * 0.08, Math.sin(a) * 0.22); p.add(s); }
    return p;
  };
  const p1 = planter(-3.2), p2 = planter(3.2);
  b.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o !== tk && o !== ix; o.receiveShadow = true; } });
  b.updateMatrixWorld(true);

  // solid: the building's four walls, the bull, the flagpoles, the planters
  const at = (lx: number, lz: number) => new THREE.Vector3(lx, 0, lz).applyMatrix4(b.matrixWorld);
  const c1 = at(-W / 2, D / 2), c2 = at(W / 2, D / 2), c3 = at(W / 2, -D / 2), c4 = at(-W / 2, -D / 2);
  for (const [p, q] of [[c1, c2], [c2, c3], [c3, c4], [c4, c1]]) col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.35 });
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  { const w = wp(plinth); col.circles.push({ x: w.x, z: w.z, r: 1.35 }); }
  for (const o of [f1, f2]) { const w = wp(o); col.circles.push({ x: w.x, z: w.z, r: 0.3 }); }
  for (const o of [p1, p2]) { const w = wp(o); col.circles.push({ x: w.x, z: w.z, r: 0.65 }); }
  // the lobby's warm light and the canopy, glowing at night
  const g1 = at(0, FZ + 1.0); glow.push(new THREE.Vector3(g1.x, 3.2, g1.z));
  return b;
}
