import * as THREE from 'three';
import { outsideView, viewSlice } from './gym';
import { mergeRoom } from './bake';
import { lazyRoom } from './lazy';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LIB, LIB_BEANBAGS, LIB_DESK, LIB_HALL, LIB_RY, LIB_TABLES } from '../shared/constants';
import { BOOKS } from './books';
import { Chick, INK, outline, toon, lookAtVisitor } from './chick';
import { FONT, type FX } from './fx';
import { cutaway, decor } from './town';
import type { Colliders } from './world';

// 啾啾圖書館: a brick library with a big round window on the island, and inside (off the
// island) a warm reading room: tall shelves, reading tables with lamps, a picture-book corner
// with bean bags, a globe, and a squirrel librarian who lends picture books.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0): T {
  if (ol) outline(m, ol);
  m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.strokeRect(4, 4, c.width - 8, c.height - 8);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

/** rows of book spines, as one texture */
function spines(w: number, h: number, seed: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 64); c.height = Math.round(h * 64);
  const x = c.getContext('2d')!;
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cols = ['#e8473f', '#3b5bb5', '#5bd18b', '#ffd447', '#c97bd6', '#ff8a3c', '#7fc4e8', '#8a5a3b', '#ff7aa8', '#34406a'];
  x.fillStyle = '#6b4a30'; x.fillRect(0, 0, c.width, c.height);
  const rows = Math.max(1, Math.round(h / 0.55)), rh = c.height / rows;
  for (let r = 0; r < rows; r++) {
    let px = 2;
    while (px < c.width - 4) {
      const bw = 5 + rnd() * 9, bh = rh * (0.62 + rnd() * 0.3);
      x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.fillRect(px, r * rh + rh - bh - 4, bw, bh);
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(px + 1, r * rh + rh - bh + 3, bw - 2, 2);
      px += bw + 1 + (rnd() < 0.08 ? 8 : 0);
    }
    x.fillStyle = '#4a3222'; x.fillRect(0, r * rh + rh - 4, c.width, 4);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function shelf(w: number, h: number, seed: number) {
  const g = new THREE.Group();
  const frame = add(g, new THREE.Mesh(box(w, h, 0.6), toon('#8a5a3b')), 1.02); frame.position.y = h / 2;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, h - 0.25), new THREE.MeshBasicMaterial({ map: spines(w - 0.2, h - 0.25, seed) }));
  face.position.set(0, h / 2, 0.31); g.add(face);
  return g;
}

/** the library's windows: pale by day, glowing warm at night */
export const libraryGlass = new THREE.MeshBasicMaterial({ color: '#f3ead8' });

export class Library {
  private hall = new THREE.Group();
  private librarian?: Chick;
  private pages: THREE.Object3D[] = [];
  private greeted = -1e9;

  constructor(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    // ---- the building on the island ----
    const b = new THREE.Group(); b.position.set(LIB.x, 0, LIB.z); b.rotation.y = LIB_RY; scene.add(b);
    const { w: W, d: D, h: H } = LIB;
    // red brick on every side (the painted brick, laid to scale), on a stone plinth
    const tex = (file: string, rx: number, ry: number) => {
      const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const brickFB = new THREE.MeshLambertMaterial({ map: tex('tex-brick', W / 2.2, H / 0.9), color: '#f2cdb8' });
    const brickLR = new THREE.MeshLambertMaterial({ map: tex('tex-brick', D / 2.2, H / 0.9), color: '#f2cdb8' });
    const walls = new THREE.Mesh(box(W, H, D), [brickLR, brickLR, toon('#8a5a46'), toon('#8a5a46'), brickFB, brickFB]);
    walls.position.y = H / 2; walls.castShadow = true; walls.receiveShadow = true; b.add(walls);
    const slateTex = new THREE.TextureLoader().load('/scenery/tex-tile.webp'); slateTex.wrapS = slateTex.wrapT = THREE.RepeatWrapping; slateTex.repeat.set(5, 2); slateTex.colorSpace = THREE.SRGBColorSpace;
    const slate = new THREE.MeshLambertMaterial({ map: slateTex, color: '#c9cdd4', side: THREE.DoubleSide });
    const stone = new THREE.MeshLambertMaterial({ map: tex('tex-stone', 2, 2), color: '#f1e9da' });
    const stoneM = (w: number, h: number, d: number) => new THREE.Mesh(box(w, h, d), stone);
    const put = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); b.add(m); return m; };
    put(stoneM(W + 0.3, 0.6, D + 0.3), 0, 0.3, 0);                       // plinth
    put(stoneM(W + 0.14, 0.2, D + 0.14), 0, 3.85, 0);                    // band course between the floors
    // stone quoins up every corner, long and short in turn
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 13; k++) {
      const long = k % 2 === 0, y = 0.6 + k * 0.52 + 0.24;
      if (y > H - 0.2) break;
      put(stoneM(long ? 0.7 : 0.42, 0.46, 0.08), sx * (W / 2 - (long ? 0.35 : 0.21)), y, sz * (D / 2 + 0.03));
      put(stoneM(0.08, 0.46, long ? 0.42 : 0.7), sx * (W / 2 + 0.03), y, sz * (D / 2 - (long ? 0.21 : 0.35)));
    }
    // the cornice under the eaves, with a row of dentils
    put(stoneM(W + 0.6, 0.32, D + 0.6), 0, H - 0.02, 0);
    put(stoneM(W + 0.36, 0.14, D + 0.36), 0, H - 0.24, 0);
    for (let x = -W / 2 + 0.2; x <= W / 2 - 0.2; x += 0.34) for (const sz of [-1, 1]) put(stoneM(0.16, 0.16, 0.12), x, H - 0.4, sz * (D / 2 + 0.06));
    for (let z = -D / 2 + 0.2; z <= D / 2 - 0.2; z += 0.34) for (const sx of [-1, 1]) put(stoneM(0.12, 0.16, 0.16), sx * (W / 2 + 0.06), H - 0.4, z);

    // windows: white sashes divided into panes, a stone sill below and a lintel with a keystone above
    const glassM = libraryGlass, sash = toon('#fbf8f1'), reveal = toon('#5a3a2c');
    const windowAt = (x: number, y: number, face: 'f' | 'b' | 'l' | 'r', w: number, h: number, arched: boolean) => {
      const g = new THREE.Group();
      const off = face === 'f' || face === 'b' ? D / 2 : W / 2;
      g.rotation.y = { f: 0, b: Math.PI, r: Math.PI / 2, l: -Math.PI / 2 }[face];
      g.position.y = y;
      const holder = new THREE.Group(); holder.position.set(x, 0, off); g.add(holder);
      holder.add(new THREE.Mesh(box(w + 0.16, h + 0.16, 0.04), reveal));
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassM); gl.position.z = 0.03; holder.add(gl);
      const cols = w > 1.1 ? 3 : 2, rows = Math.round(h / 0.55);
      for (let i = 0; i <= cols; i++) { const bar = new THREE.Mesh(box(i % cols ? 0.04 : 0.09, h, 0.05), sash); bar.position.set(-w / 2 + (i / cols) * w, 0, 0.05); holder.add(bar); }
      for (let j = 0; j <= rows; j++) { const bar = new THREE.Mesh(box(w, j % rows ? 0.04 : 0.09, 0.05), sash); bar.position.set(0, -h / 2 + (j / rows) * h, 0.05); holder.add(bar); }
      const meet = new THREE.Mesh(box(w, 0.08, 0.07), sash); meet.position.set(0, 0, 0.06); holder.add(meet); // where the two sashes meet
      const sill = new THREE.Mesh(box(w + 0.4, 0.12, 0.26), stone); sill.position.set(0, -h / 2 - 0.1, 0.1); holder.add(sill);
      if (arched) {
        const ar = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), glassM); ar.position.set(0, h / 2, 0.03); holder.add(ar);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.12, 0.12, 6, 20, Math.PI), stone); rim.position.set(0, h / 2, 0.06); holder.add(rim);
        for (let k = 1; k < 4; k++) { const a = (k / 4) * Math.PI, sp = new THREE.Mesh(box(0.04, w / 2, 0.05), sash); sp.position.set(Math.cos(a) * w / 4, h / 2 + Math.sin(a) * w / 4, 0.05); sp.rotation.z = a - Math.PI / 2; holder.add(sp); }
        const key = new THREE.Mesh(box(0.26, 0.34, 0.14), stone); key.position.set(0, h / 2 + w / 2 + 0.12, 0.08); holder.add(key);
      } else {
        const lin = new THREE.Mesh(box(w + 0.5, 0.26, 0.14), stone); lin.position.set(0, h / 2 + 0.16, 0.07); holder.add(lin);
        const key = new THREE.Mesh(box(0.24, 0.36, 0.18), stone); key.position.set(0, h / 2 + 0.18, 0.1); holder.add(key);
      }
      b.add(g);
    };
    for (const sx of [-1, 1]) {
      windowAt(sx * 4.4, 2.2, 'f', 1.3, 2.1, true);   // tall arched windows either side of the porch
      windowAt(sx * 4.4, 5.4, 'f', 1.2, 1.6, false);  // upstairs
      windowAt(sx * 2.0, 5.4, 'f', 0.9, 1.6, false);
    }
    for (const x of [-4.4, 0, 4.4]) { windowAt(x, 2.2, 'b', 1.3, 2.1, true); windowAt(x, 5.4, 'b', 1.2, 1.6, false); }
    for (const face of ['l', 'r'] as const) for (const z of [-2.4, 2.4]) { windowAt(z, 2.2, face, 1.3, 2.1, true); windowAt(z, 5.4, face, 1.2, 1.6, false); }
    // a round window high in the middle of the front
    {
      const cy = H - 1.35;
      const round = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), glassM); round.position.set(0, cy, D / 2 + 0.04); b.add(round);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.13, 8, 28), stone); ring.position.set(0, cy, D / 2 + 0.06); b.add(ring);
      for (let k = 0; k < 4; k++) { const bar = new THREE.Mesh(box(0.05, 1.5, 0.05), sash); bar.position.set(0, cy, D / 2 + 0.07); bar.rotation.z = (k * Math.PI) / 4; b.add(bar); }
      const hub = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), sash); hub.position.set(0, cy, D / 2 + 0.09); b.add(hub);
    }
    // the porch: two columns holding up a pediment, on a low stone step
    const PZ = D / 2 + 1.6;
    put(stoneM(5.6, 0.12, 2.3), 0, 0.06, D / 2 + 1.0);
    for (const sx of [-1, 1]) {
      const cx = sx * 2.2;
      put(stoneM(0.62, 0.22, 0.62), cx, 0.23, PZ);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.9, 16), stone); put(shaft, cx, 1.79, PZ);
      for (let k = 0; k < 8; k++) { const fl = new THREE.Mesh(box(0.03, 2.8, 0.03), toon('#d9cfbf')); const a = (k / 8) * Math.PI * 2; fl.position.set(cx + Math.sin(a) * 0.215, 1.79, PZ + Math.cos(a) * 0.215); b.add(fl); }
      put(stoneM(0.56, 0.18, 0.56), cx, 3.33, PZ);
      put(stoneM(0.3, 0.2, 0.3), cx, 3.17, D / 2 + 0.12);              // pilaster cap where the beam meets the wall
    }
    put(stoneM(5.4, 0.42, 1.95), 0, 3.63, D / 2 + 0.85);                // the beam across the columns
    const plaque = label('啾啾圖書館  LIBRARY', 4.4, 0.34, '#f1e9da', '#5a4632', 34); plaque.position.set(0, 3.63, D / 2 + 1.83); b.add(plaque);
    {
      const sh = new THREE.Shape([new THREE.Vector2(-2.9, 0), new THREE.Vector2(2.9, 0), new THREE.Vector2(0, 1.15)]);
      const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 2.0, bevelEnabled: false }), stone); ped.position.set(0, 3.84, D / 2 - 0.15); b.add(ped);
      const tym = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-2.3, 0.12), new THREE.Vector2(2.3, 0.12), new THREE.Vector2(0, 0.95)])), toon('#e6dccb')); tym.position.set(0, 3.84, D / 2 + 1.86); b.add(tym);
      // an open book carved in the middle of the pediment
      const bk = new THREE.Group(); bk.position.set(0, 4.25, D / 2 + 1.88); b.add(bk);
      for (const s of [-1, 1]) { const pg = new THREE.Mesh(box(0.42, 0.3, 0.04), toon('#f7f1e4')); pg.position.x = s * 0.22; pg.rotation.y = s * -0.25; bk.add(pg); }
      for (const s of [-1, 1]) { const rf = new THREE.Mesh(box(3.3, 0.14, 2.2), slate); rf.position.set(s * 1.48, 3.84 + 0.57, D / 2 + 0.85); rf.rotation.z = -s * Math.atan2(1.15, 2.9); b.add(rf); }
    }
    // a panelled double door under a fanlight, with brass handles
    {
      put(stoneM(2.5, 3.6, 0.1), 0, 1.8, D / 2 + 0.03);                // stone surround
      const wood = toon('#5a3624'), panel = toon('#6e4430');
      for (const s of [-1, 1]) {
        const leaf = new THREE.Mesh(box(0.98, 2.6, 0.08), wood); leaf.position.set(s * 0.5, 1.42, D / 2 + 0.1); b.add(leaf);
        for (const py of [0.8, 1.9]) { const pn = new THREE.Mesh(box(0.66, py > 1 ? 0.9 : 0.8, 0.04), panel); pn.position.set(s * 0.5, py, D / 2 + 0.15); b.add(pn); }
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), toon('#e2b23c')); h.position.set(s * 0.1, 1.4, D / 2 + 0.2); b.add(h);
      }
      const fan = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20, 0, Math.PI), glassM); fan.position.set(0, 2.78, D / 2 + 0.1); b.add(fan);
      for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI, sp = new THREE.Mesh(box(0.035, 0.95, 0.04), sash); sp.position.set(Math.cos(a) * 0.5, 2.78 + Math.sin(a) * 0.5, D / 2 + 0.12); sp.rotation.z = a - Math.PI / 2; b.add(sp); }
      const tr = new THREE.Mesh(box(2.1, 0.1, 0.06), sash); tr.position.set(0, 2.76, D / 2 + 0.13); b.add(tr);
      // wall lanterns either side, glowing at night
      for (const s of [-1, 1]) {
        const lx = s * 1.55;
        const arm = new THREE.Mesh(box(0.06, 0.06, 0.32), INK); arm.position.set(lx, 2.55, D / 2 + 0.2); b.add(arm);
        const lan = new THREE.Mesh(box(0.24, 0.36, 0.24), glassM); lan.position.set(lx, 2.36, D / 2 + 0.36); b.add(lan);
        const capL = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), INK); capL.rotation.y = Math.PI / 4; capL.position.set(lx, 2.62, D / 2 + 0.36); b.add(capL);
        for (const [ex, ez] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) { const e = new THREE.Mesh(box(0.025, 0.38, 0.025), INK); e.position.set(lx + ex, 2.36, D / 2 + 0.36 + ez); b.add(e); }
      }
    }
    // roof: slate, hipped, with two dormers, a chimney, and gutters with downpipes
    const ew = W / 2 + 0.7, ed = D / 2 + 0.7, rh = 2.6, rl = W / 2 - D / 2 + 0.4, R0 = H + 0.14;
    {
      const v = [[-ew, 0, -ed], [ew, 0, -ed], [ew, 0, ed], [-ew, 0, ed], [-rl, rh, 0], [rl, rh, 0]];
      const tri = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [2, 1, 5], [0, 3, 4]];
      const pos: number[] = [], uv: number[] = [];
      for (const t of tri) for (const k of t) { pos.push(...v[k]); uv.push(v[k][0] / 3, (v[k][1] + Math.abs(v[k][2])) / 3); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g2.computeVertexNormals();
      const roof = new THREE.Mesh(g2, slate); roof.position.y = R0; roof.castShadow = true; b.add(roof);
      const ridge = new THREE.Mesh(box(rl * 2 + 0.3, 0.14, 0.26), toon('#8e959f')); ridge.position.y = R0 + rh + 0.02; b.add(ridge);
      // hips: the four sloping ridges down to the corners
      for (const [cx, cz, ex] of [[-1, -1, -rl], [1, -1, rl], [1, 1, rl], [-1, 1, -rl]] as const) {
        const a = V3(ex, R0 + rh, 0), c = V3(cx * ew, R0, cz * ed), d = c.clone().sub(a);
        const hip = new THREE.Mesh(box(0.2, d.length(), 0.14), toon('#8e959f')); hip.position.copy(a).add(c).multiplyScalar(0.5);
        hip.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); b.add(hip);
      }
      // dormers on the front slope
      const roofY = (z: number) => R0 + rh * (1 - z / ed);
      for (const sx of [-1, 1]) {
        const dx = sx * 3.4, fz = D / 2 - 0.1, base = roofY(fz) - 0.05, dh = 1.1;
        const front = new THREE.Mesh(box(1.4, dh, 1.9), toon('#f4efe6')); front.position.set(dx, base + dh / 2, fz - 0.95); b.add(front);
        const dg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.7), glassM); dg.position.set(dx, base + 0.5, fz + 0.01); b.add(dg);
        for (const [w, hh, ox, oy] of [[0.05, 0.7, 0, 0], [0.8, 0.05, 0, 0], [0.92, 0.07, 0, -0.38]] as const) { const m = new THREE.Mesh(box(w, hh, 0.04), sash); m.position.set(dx + ox, base + 0.5 + oy, fz + 0.03); b.add(m); }
        for (const s of [-1, 1]) { const rf = new THREE.Mesh(box(0.95, 0.06, 2.1), slate); rf.position.set(dx + s * 0.38, base + dh + 0.25, fz - 0.95); rf.rotation.z = -s * 0.62; b.add(rf); }
        const gable = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.7, 0), new THREE.Vector2(0.7, 0), new THREE.Vector2(0, 0.5)])), toon('#f4efe6')); gable.position.set(dx, base + dh, fz + 0.001); b.add(gable);
      }
      // a brick chimney with a stone cap and two pots
      const ch = new THREE.Mesh(box(0.9, 2.4, 0.7), brickLR); ch.position.set(-rl + 0.6, R0 + rh + 0.2, -0.9); b.add(ch);
      const cc = new THREE.Mesh(box(1.05, 0.14, 0.85), stone); cc.position.set(-rl + 0.6, R0 + rh + 1.45, -0.9); b.add(cc);
      for (const ox of [-0.2, 0.2]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.32, 10), toon('#b76a4a')); pot.position.set(-rl + 0.6 + ox, R0 + rh + 1.68, -0.9); b.add(pot); }
      // gutters along the eaves and downpipes down the front corners
      const metal = toon('#5d6670');
      for (const sz of [-1, 1]) { const gt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, ew * 2, 8, 1, true, 0, Math.PI), metal); gt.rotation.z = Math.PI / 2; gt.rotation.x = Math.PI; gt.position.set(0, R0 + 0.02, sz * (ed + 0.05)); b.add(gt); }
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 0.25);
        const bend = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), metal); bend.position.set(x, R0 - 0.3, D / 2 + 0.45); bend.rotation.x = 0.85; b.add(bend);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, R0 - 0.6, 8), metal); pipe.position.set(x, (R0 - 0.6) / 2, D / 2 + 0.12); b.add(pipe);
        const shoe = new THREE.Mesh(box(0.14, 0.12, 0.24), metal); shoe.position.set(x, 0.12, D / 2 + 0.2); b.add(shoe);
        for (let yy = 1; yy < R0 - 1; yy += 1.8) { const clip = new THREE.Mesh(box(0.16, 0.05, 0.1), metal); clip.position.set(x, yy, D / 2 + 0.08); b.add(clip); }
      }
    }
    // a book-return box and clipped bay trees in pots by the door
    {
      const ret = new THREE.Group(); ret.position.set(5.7, 0, D / 2 + 0.75); b.add(ret);
      const bodyR = add(ret, new THREE.Mesh(box(0.8, 0.9, 0.6), toon('#2f5fa8')), 1.03); bodyR.position.y = 0.6;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 16, 1, false, 0, Math.PI), toon('#2f5fa8')); top.rotation.z = Math.PI / 2; top.position.y = 1.05; ret.add(top);
      const slot = new THREE.Mesh(box(0.5, 0.05, 0.02), INK); slot.position.set(0, 0.95, 0.31); ret.add(slot);
      for (const sx of [-0.3, 0.3]) { const leg = new THREE.Mesh(box(0.08, 0.15, 0.5), INK); leg.position.set(sx, 0.08, 0); ret.add(leg); }
      const rl2 = label('還書箱', 0.6, 0.22, '#ffffff', '#2f5fa8', 30); rl2.position.set(0, 0.7, 0.31); ret.add(rl2);
      for (const s of [-1, 1]) {
        const px = s * 3.0, pz = D / 2 + 0.55;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.55, 14), toon('#b76a4a')); pot.position.set(px, 0.28, pz); b.add(pot);
        const rimP = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 16), toon('#a55c3e')); rimP.rotation.x = Math.PI / 2; rimP.position.set(px, 0.55, pz); b.add(rimP);
        const soil = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), toon('#4a3426')); soil.rotation.x = -Math.PI / 2; soil.position.set(px, 0.52, pz); b.add(soil);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.8, 6), toon('#6b4a30')); stem.position.set(px, 0.9, pz); b.add(stem);
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshLambertMaterial({ color: '#4f8f45' })); ball.position.set(px, 1.5, pz); b.add(ball);
      }
    }
    b.updateMatrixWorld(true);
    const corner = (lx: number, lz: number) => b.localToWorld(new THREE.Vector3(lx, 0, lz));
    const c1 = corner(-W / 2, -D / 2), c2 = corner(W / 2, -D / 2), c3 = corner(W / 2, D / 2), c4 = corner(-W / 2, D / 2);
    for (const [p, q] of [[c1, c2], [c2, c3], [c3, c4], [c4, c1]]) col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.35 });
    const rp = corner(5.7, D / 2 + 0.75); col.circles.push({ x: rp.x, z: rp.z, r: 0.55 });
    for (const s of [-1, 1]) { const pp = corner(s * 3.0, D / 2 + 0.55); col.circles.push({ x: pp.x, z: pp.z, r: 0.4 }); const cp = corner(s * 2.2, D / 2 + 1.6); col.circles.push({ x: cp.x, z: cp.z, r: 0.35 }); }
    glow.push(corner(0, D / 2 + 0.3).setY(H - 1.35), corner(-4.4, D / 2 + 0.3).setY(2.4), corner(4.4, D / 2 + 0.3).setY(2.4), corner(-1.55, D / 2 + 0.4).setY(2.36), corner(1.55, D / 2 + 0.4).setY(2.36));

    // the reading room is far off the island: it's built the first time someone goes in (lazy.ts)
    this.hall.position.set(LIB_HALL.x, 0, LIB_HALL.z); this.hall.visible = false; scene.add(this.hall);
    lazyRoom(LIB_HALL, () => { this.buildRoom(col); for (const p of this.pages) p.userData.dynamic = true; mergeRoom(this.hall); });
  }

  private buildRoom(col: Colliders) {
    // ---- the reading room (off the island, shown only while you're inside) ----
    const r = LIB_HALL, HH = 6.4, RW = r.w, RD = r.d;
    const g = this.hall;
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d')!;
    fx.fillStyle = '#c99a6b'; fx.fillRect(0, 0, 64, 64); fx.strokeStyle = '#b58457'; fx.lineWidth = 2;
    for (let k = 0; k < 64; k += 16) { fx.beginPath(); fx.moveTo(0, k); fx.lineTo(64, k); fx.stroke(); fx.beginPath(); fx.moveTo((k * 3) % 64, k); fx.lineTo((k * 3) % 64, k + 16); fx.stroke(); }
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(RW / 3, RD / 3); ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(box(RW + 1, 0.4, RD + 1), [toon('#8a6a4a'), toon('#8a6a4a'), new THREE.MeshToonMaterial({ map: ft }), toon('#8a6a4a'), toon('#8a6a4a'), toon('#8a6a4a')]);
    floor.position.y = -0.2; g.add(floor);
    // the walls: oak wainscot panelling to 1.2 m under a moulded rail, warm limewashed plaster above
    // (all paint on the walls themselves, nothing extra to draw)
    const wallMat = (len: number) => { const t = libWallTex().clone(); t.repeat.set(len / 1.6, 1); t.needsUpdate = true; return toon('#ffffff', { map: t }); };
    const plainM = toon('#efe3cc'), wMW = wallMat(RW + 1), wMD = wallMat(RD + 1);
    const back = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), [plainM, plainM, plainM, plainM, wMW, wMW])); back.position.set(0, HH / 2, -RD / 2 - 0.25);
    const frontW = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), [plainM, plainM, plainM, plainM, wMW, wMW])); frontW.position.set(0, HH / 2, RD / 2 + 0.25);
    const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, HH, RD + 1), [wMD, wMD, plainM, plainM, plainM, plainM])); w.position.set(s * (RW / 2 + 0.25), HH / 2, 0); return w; });
    for (const w of [back, frontW, ...sides]) cutaway(w);
    // the ceiling: a timber-boarded ceiling crossed by deep beams, a pendant lamp hanging over each
    // reading table (the beams and lamps merge into a few pieces once the room is built)
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), libCeilMat(RW, RD)); ceil.rotation.x = Math.PI / 2; ceil.position.y = HH; g.add(ceil);
    { const beamM = toon('#7a5236'), brass = new THREE.MeshPhongMaterial({ color: '#c9a24a', shininess: 70 }), shadeM = toon('#2f6b4a', { side: THREE.DoubleSide }), glowM = libraryGlass;
      for (let x = -RW / 2 + 3.5; x < RW / 2 - 1; x += 3.5) { const bm = new THREE.Mesh(box(0.35, 0.45, RD), beamM); bm.position.set(x, HH - 0.22, 0); g.add(bm); }
      for (const [lx, lz] of [[-8.5, -1], [-7.5, -1], [-0.5, -1], [0.5, -1], [7.5, -1], [8.5, -1]] as const) { // (a pair over each reading table)
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6), toon('#2b2d33')); cord.position.set(lx, HH - 1.1, lz); g.add(cord);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 0.32, 18, 1, true), shadeM); shade.position.set(lx, HH - 2.35, lz); g.add(shade);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.06, 12), brass); cap.position.set(lx, HH - 2.18, lz); g.add(cap);
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.38, 18), glowM); bulb.rotation.x = Math.PI / 2; bulb.position.set(lx, HH - 2.5, lz); g.add(bulb);
      } }
    // tall windows high in the left and front walls (above the picture-book corner and the door),
    // round-headed, in white glazing bars, looking out at the sky over the sea
    { const view = outsideView(), sashM = toon('#f7f2e6'), sillM = toon('#d9c7a6');
      const tall = (wall: THREE.Mesh, x: number, z: number, ry: number, k: number, n: number) => {
        const w = new THREE.Group(); w.position.set(x, 4.5, z); w.rotation.y = ry; g.add(w); decor(wall, w);
        const glass = new THREE.Mesh(viewSlice(new THREE.PlaneGeometry(1.4, 1.8), k, n), view); w.add(glass);
        const arch = new THREE.Mesh(viewSlice(new THREE.CircleGeometry(0.7, 20, 0, Math.PI), k, n), view); arch.position.y = 0.9; w.add(arch);
        for (const [bw, bh, bx, by] of [[0.08, 1.9, -0.7, 0], [0.08, 1.9, 0.7, 0], [0.05, 1.8, 0, 0], [1.4, 0.05, 0, 0.1]] as const) { const b = new THREE.Mesh(box(bw, bh, 0.06), sashM); b.position.set(bx, by, 0.02); w.add(b); }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 6, 20, Math.PI), sashM); ring.position.set(0, 0.9, 0.02); w.add(ring);
        const sill = new THREE.Mesh(box(1.6, 0.08, 0.18), sillM); sill.position.set(0, -0.95, 0.06); w.add(sill);
      };
      // (the left wall's three share one view along it, the front wall's two another part of the sea)
      [-5, 0, 5].forEach((z, k) => tall(sides[0], -RW / 2 + 0.02, z, Math.PI / 2, k, 5));
      [-8, 8].forEach((x, k) => tall(frontW, x, RD / 2 - 0.02, Math.PI, k + 3, 5));
    }

    // tall shelves all along the back wall, and down the right side
    for (let k = 0; k < 6; k++) { const s = shelf(4.2, 4.4, 11 + k); s.position.set(-RW / 2 + 2.4 + k * 4.4, 0, -RD / 2 + 0.35); g.add(s); decor(back, s); }
    for (let k = 0; k < 3; k++) { const s = shelf(4.2, 3.6, 31 + k); s.rotation.y = -Math.PI / 2; s.position.set(RW / 2 - 0.35, 0, -RD / 2 + 3 + k * 4.4); g.add(s); decor(sides[1], s); }
    // two low island shelves in the middle-back
    for (const sx of [-5, 5]) { const s = shelf(5, 1.6, 50 + sx); s.position.set(sx, 0, -RD / 2 + 4.2); g.add(s); const s2 = shelf(5, 1.6, 60 + sx); s2.rotation.y = Math.PI; s2.position.set(sx, 0, -RD / 2 + 3.6); g.add(s2); col.segs.push({ ax: r.x + sx - 2.5, az: r.z - RD / 2 + 3.9, bx: r.x + sx + 2.5, bz: r.z - RD / 2 + 3.9, r: 0.5 }); }
    // the six picture books standing on the low shelves, faces out
    BOOKS.forEach((bk, i) => {
      const c = document.createElement('canvas'); c.width = 96; c.height = 128; const x = c.getContext('2d')!;
      x.fillStyle = bk.cover; x.fillRect(0, 0, 96, 128); x.fillStyle = bk.ink; x.font = `64px ${FONT}`; x.textAlign = 'center'; x.fillText(bk.emoji, 48, 70);
      x.font = `900 13px ${FONT}`; x.fillText(bk.title, 48, 112, 90);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshBasicMaterial({ map: t }));
      const sx = i < 3 ? -5 : 5;
      m.position.set(sx - 1.4 + (i % 3) * 1.4, 2.0, -RD / 2 + 4.25); m.rotation.x = -0.15; g.add(m);
    });
    // the globe and a rolling ladder
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), toon('#7fc4e8')); globe.position.set(RW / 2 - 3, 1.5, RD / 2 - 3); g.add(outline(globe, 1.05));
    const land = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8, 0.5, 1.6, 0.6, 1.2), toon('#5bd18b')); land.position.copy(globe.position); g.add(land);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.35, 0.95, 10), toon('#8a5a3b')); stand.position.set(RW / 2 - 3, 0.48, RD / 2 - 3); g.add(stand);
    col.circles.push({ x: r.x + RW / 2 - 3, z: r.z + RD / 2 - 3, r: 0.7 });
    const lad = new THREE.Group(); lad.position.set(-3, 0, -RD / 2 + 1.0); lad.rotation.x = -0.18; g.add(lad);
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(box(0.08, 4.6, 0.08), toon('#6b4a30')); rail.position.set(s * 0.35, 2.3, 0); lad.add(rail); }
    for (let k = 1; k < 9; k++) { const rung = new THREE.Mesh(box(0.7, 0.06, 0.06), toon('#6b4a30')); rung.position.y = k * 0.5; lad.add(rung); }
    // reading tables with green lamps
    const oakTop = toon('#b8845a'), oakDark = toon('#7a5236');
    const turnedLeg = new THREE.LatheGeometry([[0.0, 0], [0.05, 0], [0.05, 0.05], [0.035, 0.1], [0.045, 0.2], [0.03, 0.45], [0.04, 0.58], [0.05, 0.62], [0.05, 0.78], [0.0, 0.78]].map(([a, b2]) => new THREE.Vector2(a, b2)), 12);
    for (const t of LIB_TABLES) {
      const tg = new THREE.Group(); tg.position.set(t.x - r.x, 0, t.z - r.z); g.add(tg);
      // an oak table: a rounded top on an apron, turned legs joined by a stretcher near the floor
      add(tg, new THREE.Mesh(new RoundedBoxGeometry(3.0, 0.1, 1.4, 2, 0.035), oakTop), 1.03).position.y = 0.83;
      for (const [w, d, z2] of [[2.7, 0.04, -0.58], [2.7, 0.04, 0.58]] as const) { const ap = new THREE.Mesh(box(w, 0.14, d), oakDark); ap.position.set(0, 0.71, z2); tg.add(ap); }
      for (const xx of [-1.33, 1.33]) { const ap = new THREE.Mesh(box(0.04, 0.14, 1.1), oakDark); ap.position.set(xx, 0.71, 0); tg.add(ap); }
      for (const [lx, lz] of [[-1.35, -0.58], [1.35, -0.58], [-1.35, 0.58], [1.35, 0.58]]) { const leg = new THREE.Mesh(turnedLeg, oakDark); leg.position.set(lx, 0, lz); tg.add(leg); }
      for (const xx of [-1.35, 1.35]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.16, 8).rotateX(Math.PI / 2), oakDark); st.position.set(xx, 0.16, 0); tg.add(st); }
      { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.7, 8).rotateZ(Math.PI / 2), oakDark); st.position.set(0, 0.16, 0); tg.add(st); }
      // the reading lamp's brass foot and stem (its green shade below), with a pull chain
      { const brass = new THREE.MeshPhongMaterial({ color: '#d9b44a', shininess: 80 });
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.04, 20), brass); foot.position.set(0, 0.9, 0); tg.add(foot);
        for (let k = 0; k < 6; k++) { const bead = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), brass); bead.position.set(0.12, 1.2 - k * 0.025, 0.02); tg.add(bead); } }
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 0.25, 12, 1, true), toon('#3f9b5f', { side: THREE.DoubleSide })); lamp.position.set(0, 1.35, 0); tg.add(outline(lamp, 1.08));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2b0 })); bulb.position.set(0, 1.24, 0); tg.add(bulb);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), toon('#e2b23c')); stem.position.set(0, 1.1, 0); tg.add(stem);
      // an open book on the table, pages gently turning
      // (the cover lies on the table top at 0.88; two blocks of pages sit on it, sloping down into
      // the gutter; a loose page turns over the gutter from the right-hand block to the left)
      const cover = new THREE.Mesh(box(0.68, 0.02, 0.46), toon('#3b5bb5')); cover.position.set(0.6, 0.89, 0); tg.add(cover);
      for (const s of [-1, 1]) {
        const block = new THREE.Mesh(box(0.31, 0.025, 0.42), toon('#f6efdc')); block.position.set(0.6 + s * 0.165, 0.9125, 0); block.rotation.z = -s * 0.05; tg.add(block);
        const edge = new THREE.Mesh(box(0.004, 0.026, 0.42), toon('#d9cfb5')); edge.position.set(0.6 + s * 0.32, 0.912, 0); tg.add(edge);
      }
      const pivot = new THREE.Group(); pivot.position.set(0.6, 0.927, 0); tg.add(pivot);
      const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.41).rotateX(-Math.PI / 2).translate(0.15, 0.012, 0), toon('#fffaf0', { side: THREE.DoubleSide })); pivot.add(pg);
      for (let k = 0; k < 5; k++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.012).rotateX(-Math.PI / 2).translate(0.16, 0.013, -0.12 + k * 0.06), toon('#b9b0a0')); pivot.add(ln); } // lines of print
      this.pages.push(pivot);
      for (const s of [-1, 1]) for (const cx of [-0.9, 0.9]) {
        const chair = new THREE.Group(); chair.position.set(cx, 0, s * 1.1); tg.add(chair);
        // a wooden chair: a shaped seat on four splayed legs with stretchers, two back posts, a
        // curved top rail and spindles between
        add(chair, new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.07, 0.55, 2, 0.025), oakTop), 1.05).position.y = 0.48;
        for (const [fx, fz] of [[-0.25, -0.22], [0.25, -0.22], [-0.25, 0.22], [0.25, 0.22]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.47, 8), oakDark); lg.position.set(fx * 1.08, 0.225, fz * 1.08); lg.rotation.set(fz * 0.25, 0, -fx * 0.25); chair.add(lg); }
        for (const fz of [-0.23, 0.23]) { const sr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.54, 6).rotateZ(Math.PI / 2), oakDark); sr.position.set(0, 0.14, fz); chair.add(sr); }
        for (const fx of [-0.25, 0.25]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.62, 8), oakDark); post.position.set(fx, 0.82, s * 0.25); post.rotation.x = s * 0.1; chair.add(post); }
        chair.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.28, 1.12, s * 0.28), new THREE.Vector3(0, 1.15, s * 0.33), new THREE.Vector3(0.28, 1.12, s * 0.28)]), 10, 0.03, 6), oakTop)); // the curved top rail
        for (let k = 0; k < 3; k++) { const sp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.56, 6), oakDark); sp2.position.set(-0.12 + k * 0.12, 0.8, s * 0.26); sp2.rotation.x = s * 0.1; chair.add(sp2); }
      }
      col.segs.push({ ax: t.x - 1.4, az: t.z, bx: t.x + 1.4, bz: t.z, r: 0.75 });
    }
    // the picture-book corner (against the left wall, by the front): a thick round rug, slouchy
    // bean bags, low shelves with picture books facing out, a reading tent, a little table with
    // crayons, a teddy and letter blocks, a painted tree on the wall with bunting, and a cloud sign
    {
      const cx = LIB_BEANBAGS[0].x - r.x + 1.3, cz = LIB_BEANBAGS[0].z - r.z + 1.3, WX = -RW / 2; // rug centre; the wall
      const paint = (w: number, h: number, draw: (x: CanvasRenderingContext2D, W: number, H: number) => void) => {
        const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128); draw(c.getContext('2d')!, c.width, c.height);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
      };
      // the rug: rings of colour with little stars, its edge bound in a darker band
      const rugT = paint(6.8, 6.8, (x, W) => {
        const cols = ['#ff7aa8', '#ffd447', '#7fc4e8', '#5bd18b', '#c79bff', '#ff9e5a'];
        for (let k = 0; k < 6; k++) { x.fillStyle = cols[k]; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - k * (W / 13), 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#fff6df'; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 6 * (W / 13), 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.8)'; x.font = `900 ${W / 20}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; x.fillText('★', W / 2 + Math.cos(a) * W * 0.42, W / 2 + Math.sin(a) * W * 0.42); }
      });
      const rug = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.03, 48), [toon('#b5384a'), new THREE.MeshToonMaterial({ map: rugT }), toon('#b5384a')]); rug.position.set(cx, 0.015, cz); g.add(rug);
      // bean bags: soft pears slumped on the floor, a dent where you sit, a seam and a carry loop
      const beanProf = [[0, 0], [0.5, 0], [0.62, 0.08], [0.64, 0.22], [0.58, 0.42], [0.44, 0.6], [0.3, 0.72], [0.12, 0.78], [0, 0.78]].map(([a, b2]) => new THREE.Vector2(a, b2));
      LIB_BEANBAGS.forEach((p, i) => {
        const col2 = ['#ff7aa8', '#ffd447', '#7fc4e8', '#5bd18b'][i];
        const bg = new THREE.Group(); bg.position.set(p.x - r.x, 0.03, p.z - r.z); bg.rotation.y = p.ry; g.add(bg);
        const geo = new THREE.LatheGeometry(beanProf, 24), P = geo.attributes.position;
        for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k); const dent = Math.exp(-((x * x + (z - 0.1) ** 2) / 0.09)) * 0.22 * (y > 0.5 ? 1 : 0); P.setY(k, y - dent); P.setZ(k, z - y * 0.25); } // slumped back, dented on top
        geo.computeVertexNormals();
        const body = new THREE.Mesh(geo, toon(col2)); bg.add(outline(body, 1.04));
        const seam = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.012, 4, 32), toon(new THREE.Color(col2).multiplyScalar(0.8).getStyle())); seam.rotation.x = Math.PI / 2; seam.position.y = 0.2; seam.scale.set(1, 1.02, 1); bg.add(seam);
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 4, 12, Math.PI), toon('#4a3426')); loop.position.set(0, 0.6, -0.42); loop.rotation.x = 0.6; bg.add(loop);
      });
      // low shelves on the wall, picture books leaning face out on sloped ledges
      const covers = ['小雞去郊遊', '月亮晚安', '好餓的毛毛蟲', '大象洗澡', '下雨了', '我的好朋友', '彩虹魚', '星星是什麼', '小熊找蜂蜜', '企鵝搭火車'];
      const coverT = (k: number) => paint(0.32, 0.4, (x, W, H) => {
        const bgc = ['#ffd447', '#3b5bb5', '#5bd18b', '#ff9e5a', '#7fc4e8', '#ff7aa8', '#c79bff'][k % 7]; x.fillStyle = bgc; x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(W / 2, H * 0.58, W * 0.26, 0, Math.PI * 2); x.fill();
        x.fillStyle = ['#e8473f', '#ffd447', '#4a3426', '#5bd18b'][k % 4]; x.beginPath(); x.arc(W / 2, H * 0.58, W * 0.16, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#ffffff'; x.font = `900 ${W / 7}px ${FONT}`; x.textAlign = 'center'; x.fillText(covers[k % covers.length], W / 2, H * 0.2, W - 6);
      });
      for (let u = 0; u < 2; u++) {
        const sh = new THREE.Group(); sh.position.set(WX + 0.3, 0, cz - 3.6 + u * 3.3); sh.rotation.y = Math.PI / 2; g.add(sh); decor(sides[0], sh);
        const wood = toon('#c99a6b');
        for (const sx of [-1.5, 1.5]) add(sh, new THREE.Mesh(box(0.06, 1.15, 0.5), wood), 1.04).position.set(sx, 0.575, 0);
        add(sh, new THREE.Mesh(box(3.06, 0.06, 0.5), wood), 1.04).position.set(0, 1.15, 0);
        add(sh, new THREE.Mesh(box(3.0, 1.1, 0.03), toon('#e9d3b0'))).position.set(0, 0.6, -0.24);
        for (const [k2, y] of [0.08, 0.5, 0.88].entries()) {
          const ledge = add(sh, new THREE.Mesh(box(3.0, 0.04, 0.4), wood)); ledge.position.set(0, y, 0);
          const lip = add(sh, new THREE.Mesh(box(3.0, 0.08, 0.03), wood)); lip.position.set(0, y + 0.05, 0.19);
          if (k2 === 0) continue;
          for (let b2 = 0; b2 < 7; b2++) {
            const bk = new THREE.Group(); bk.position.set(-1.25 + b2 * 0.42, y + 0.02, 0.1); bk.rotation.x = -0.28; sh.add(bk);
            bk.add(new THREE.Mesh(box(0.33, 0.41, 0.03).translate(0, 0.205, 0), toon('#ffffff')));
            const face = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.4), new THREE.MeshBasicMaterial({ map: coverT(u * 14 + k2 * 7 + b2) })); face.position.set(0, 0.205, 0.016); bk.add(face);
          }
        }
        // the bottom shelf: a row of spines and a basket of board books
        const sp = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.32), new THREE.MeshBasicMaterial({ map: spines(1.4, 0.32, 70 + u) })); sp.position.set(-0.7, 0.27, 0.05); sh.add(sp);
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.28, 16, 1, true), toon('#c9a25e', { side: THREE.DoubleSide })); basket.position.set(0.8, 0.24, 0); sh.add(basket);
        for (let b2 = 0; b2 < 4; b2++) { const bb = new THREE.Mesh(box(0.2, 0.22, 0.05), toon(['#e8473f', '#5bd18b', '#3b5bb5', '#ffd447'][b2])); bb.position.set(0.68 + b2 * 0.08, 0.33, -0.05 + (b2 % 2) * 0.08); bb.rotation.z = (b2 - 1.5) * 0.15; sh.add(bb); }
        col.segs.push({ ax: r.x + WX + 0.3, az: r.z + cz - 3.6 + u * 3.3 - 1.5, bx: r.x + WX + 0.3, bz: r.z + cz - 3.6 + u * 3.3 + 1.5, r: 0.35 });
      }
      // a reading tent in the corner: five poles tied at the top, striped canvas, the door tied open
      {
        const tx = WX + 1.8, tz = RD / 2 - 1.9, tent = new THREE.Group(); tent.position.set(tx, 0, tz); tent.rotation.y = 0.8; g.add(tent);
        const stripes = paint(2, 1, (x, W, H) => { for (let k = 0; k < 10; k++) { x.fillStyle = k % 2 ? '#fff6df' : '#7fc4e8'; x.fillRect((k * W) / 10, 0, W / 10 + 1, H); } });
        const canvasM = new THREE.MeshToonMaterial({ map: stripes, side: THREE.DoubleSide });
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.2, 5, 1, true, 0.75, Math.PI * 2 - 1.5), canvasM); cone.position.y = 1.1; tent.add(cone);
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.1; const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.75, 6), toon('#c99a6b')); pole.position.set(Math.sin(a) * 0.55, 1.3, Math.cos(a) * 0.55); pole.rotation.set(Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45); tent.add(pole); }
        const flagT = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 3), toon('#ff7aa8')); flagT.position.y = 2.75; flagT.rotation.z = Math.PI / 2; tent.add(flagT);
        const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), toon('#ffd447')); pillow.scale.set(1.2, 0.45, 0.9); pillow.position.set(0, 0.16, -0.2); tent.add(outline(pillow, 1.05));
        const floorMat = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.02, 5), toon('#5bd18b')); floorMat.position.y = 0.01; tent.add(floorMat);
        col.circles.push({ x: r.x + tx, z: r.z + tz, r: 1.0 });
      }
      // a little round table with crayons and drawing paper, two tiny stools
      {
        const kx = cx + 3.4, kz = cz + 3.6, t2 = new THREE.Group(); t2.position.set(kx, 0, kz); g.add(t2);
        add(t2, new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 24), toon('#ffffff')), 1.04).position.y = 0.5;
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.48, 8), toon('#ffd447')); leg.position.set(Math.sin(a) * 0.38, 0.24, Math.cos(a) * 0.38); t2.add(leg); }
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), new THREE.MeshBasicMaterial({ map: paint(0.3, 0.42, (x, W, H) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H); x.strokeStyle = '#ff7aa8'; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H / 2, W / 4, 0, Math.PI * 2); x.stroke(); x.strokeStyle = '#ffd447'; x.beginPath(); x.moveTo(6, H - 8); x.lineTo(W - 6, H - 12); x.stroke(); }) }));
        paper.rotation.x = -Math.PI / 2; paper.rotation.z = 0.3; paper.position.set(-0.12, 0.528, 0.05); t2.add(paper);
        for (let k = 0; k < 5; k++) { const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6).rotateZ(Math.PI / 2), toon(['#e8473f', '#3b5bb5', '#5bd18b', '#ffd447', '#c79bff'][k])); cr.position.set(0.2, 0.537, -0.15 + k * 0.035); cr.rotation.y = k * 0.3; t2.add(cr); }
        for (const a of [0.5, 2.6]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.3, 16), toon(a < 1 ? '#7fc4e8' : '#ff7aa8')); st.position.set(Math.sin(a) * 0.85, 0.15, Math.cos(a) * 0.85); t2.add(outline(st, 1.05)); }
        col.circles.push({ x: r.x + kx, z: r.z + kz, r: 0.65 });
      }
      // a teddy sitting against the shelf, and letter blocks stacked on the rug
      {
        const ted = new THREE.Group(); ted.position.set(WX + 0.95, 0, cz + 2.4); ted.rotation.y = Math.PI / 2; g.add(ted);
        const fur = toon('#b07a4a'), muzzle = toon('#e8c9a0');
        const tb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), fur); tb.scale.set(1, 1.1, 0.9); tb.position.y = 0.24; ted.add(outline(tb, 1.05));
        const th = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), fur); th.position.y = 0.55; ted.add(outline(th, 1.05));
        const mz = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), muzzle); mz.position.set(0, 0.52, 0.14); ted.add(mz);
        for (const sx of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fur); ear.position.set(sx * 0.12, 0.69, 0); ted.add(ear);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), INK); eye.position.set(sx * 0.06, 0.58, 0.15); ted.add(eye);
          const leg = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), fur); leg.scale.set(1, 0.8, 1.4); leg.position.set(sx * 0.12, 0.07, 0.16); ted.add(leg);
          const arm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fur); arm.scale.set(1, 1.6, 1); arm.position.set(sx * 0.2, 0.28, 0.06); ted.add(arm);
        }
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.015, 4, 8), toon('#e8473f')); bow.position.set(0, 0.42, 0.14); ted.add(bow);
        const letters = 'ABCあいう';
        [[0, 0, 0], [0.2, 0, 0.05], [0.1, 0.18, 0.02], [-0.05, 0, 0.25], [0.35, 0, 0.3]].forEach(([bx, by, bz], k) => {
          const bl = new THREE.Mesh(box(0.17, 0.17, 0.17), new THREE.MeshToonMaterial({ map: paint(0.17, 0.17, (x, W) => { x.fillStyle = ['#e8473f', '#3b5bb5', '#5bd18b', '#ffd447', '#c79bff'][k]; x.fillRect(0, 0, W, W); x.fillStyle = '#ffffff'; x.font = `900 ${W * 0.7}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letters[k], W / 2, W / 2 + 1); }) }));
          bl.position.set(cx + 1.6 + bx, 0.115 + by, cz - 2.2 + bz); bl.rotation.y = k * 0.4; g.add(bl);
        });
      }
      // the wall: a painted tree with apples and birds, a garland of flags above, a cloud sign
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.0), new THREE.MeshBasicMaterial({ transparent: true, map: paint(7.6, 3.0, (x, W, H) => {
        x.fillStyle = '#8a5a3b'; x.fillRect(W * 0.47, H * 0.45, W * 0.06, H * 0.55);
        for (const [bx, by, br] of [[0.5, 0.35, 0.2], [0.36, 0.42, 0.14], [0.64, 0.42, 0.14], [0.42, 0.2, 0.12], [0.58, 0.2, 0.12], [0.27, 0.5, 0.09], [0.73, 0.5, 0.09]]) { x.fillStyle = '#7ccf6a'; x.beginPath(); x.ellipse(W * bx, H * by, W * br, H * br * 1.6, 0, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#e8473f'; for (let k = 0; k < 12; k++) { x.beginPath(); x.arc(W * (0.3 + ((k * 37) % 40) / 100), H * (0.15 + ((k * 23) % 40) / 100), H * 0.03, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#3b5bb5'; x.font = `${H * 0.12}px sans-serif`; x.fillText('🐦', W * 0.15, H * 0.3); x.fillText('🐦', W * 0.8, H * 0.22); x.fillText('🦋', W * 0.88, H * 0.6);
        x.fillStyle = '#ffd447'; x.beginPath(); x.arc(W * 0.1, H * 0.15, H * 0.09, 0, Math.PI * 2); x.fill();
      }) }));
      mural.rotation.y = Math.PI / 2; mural.position.set(WX + 0.02, 2.75, cz - 1.95); g.add(mural); decor(sides[0], mural);
      const flags = new THREE.Group(); g.add(flags); decor(sides[0], flags);
      for (let k = 0; k < 16; k++) {
        const u2 = k / 15, z2 = cz - 5.5 + u2 * 7.2, y2 = 4.55 - Math.sin(((k % 8) / 7) * Math.PI) * 0.35;
        const fl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.14, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0, -0.3)])), toon(['#ff7aa8', '#ffd447', '#7fc4e8', '#5bd18b'][k % 4], { side: THREE.DoubleSide }));
        fl.rotation.y = Math.PI / 2; fl.position.set(WX + 0.1, y2, z2); flags.add(fl);
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), new THREE.MeshBasicMaterial({ transparent: true, map: paint(3.4, 1.1, (x, W, H) => {
        x.fillStyle = '#4a3426'; for (const [bx, by, br] of [[0.2, 0.55, 0.32], [0.38, 0.4, 0.42], [0.6, 0.42, 0.4], [0.8, 0.55, 0.32], [0.5, 0.62, 0.38]]) { x.beginPath(); x.arc(W * bx, H * by, H * br + 6, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#fff6df'; for (const [bx, by, br] of [[0.2, 0.55, 0.32], [0.38, 0.4, 0.42], [0.6, 0.42, 0.4], [0.8, 0.55, 0.32], [0.5, 0.62, 0.38]]) { x.beginPath(); x.arc(W * bx, H * by, H * br, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = '#e8473f'; x.font = `900 ${H * 0.36}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('繪本角 🧸', W / 2, H * 0.44);
        x.fillStyle = '#3b5bb5'; x.font = `900 ${H * 0.17}px ${FONT}`; x.fillText('看完的書請放回書架 ・ 小小聲喔', W / 2, H * 0.78);
      }) }));
      sign.rotation.y = Math.PI / 2; sign.position.set(WX + 0.03, 5.25, cz - 1.95); g.add(sign); decor(sides[0], sign);
    }
    const quiet = label('🤫 圖書館裡說話小小聲', 4.2, 0.6, '#fff3d6', '#3b5bb5', 56); quiet.position.set(0, 5.2, -RD / 2 + 0.05); g.add(quiet); decor(back, quiet);
    // the librarian's desk by the door
    const dx = LIB_DESK.x - r.x, dz = LIB_DESK.z - r.z;
    add(g, new THREE.Mesh(box(3.4, 1.0, 0.9), toon('#8a5a3b')), 1.03).position.set(dx, 0.5, dz + 0.5);
    for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(box(0.5, 0.12, 0.7), toon(['#e8473f', '#3b5bb5', '#ffd447'][k])); st.position.set(dx - 1.2, 1.06 + k * 0.12, dz + 0.5); st.rotation.y = k * 0.2; g.add(st); }
    const dl = label('借書・還書', 1.8, 0.45, '#3b5bb5', '#ffffff', 50); dl.position.set(dx, 0.62, dz + 0.97); g.add(dl);
    col.segs.push({ ax: LIB_DESK.x - 1.7, az: LIB_DESK.z + 0.5, bx: LIB_DESK.x + 1.7, bz: LIB_DESK.z + 0.5, r: 0.5 });
    this.librarian = new Chick({ species: 'squirrel', style: 'mochi', color: '#c98a5a', acc: 'glasses', name: '松鼠館長', npc: true });
    // standing behind the desk (not in it), with a chair pushed back behind them
    this.librarian.root.position.set(LIB_DESK.x, 0, LIB_DESK.z - 0.75); this.librarian.root.rotation.y = 0; g.parent!.add(this.librarian.root);
    col.circles.push({ x: LIB_DESK.x, z: LIB_DESK.z - 0.75, r: 0.6 });
    {
      const ch = new THREE.Group(); ch.position.set(dx + 0.9, 0, dz - 1.4); ch.rotation.y = 0.4; g.add(ch);
      const wood = toon('#6b4a30');
      add(ch, new THREE.Mesh(box(0.55, 0.07, 0.5), toon('#3b5bb5'))).position.y = 0.48;
      add(ch, new THREE.Mesh(box(0.55, 0.5, 0.06), wood)).position.set(0, 0.78, -0.25);
      for (const [lx, lz] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.22], [0.24, 0.22]]) add(ch, new THREE.Mesh(box(0.05, 0.46, 0.05), wood)).position.set(lx, 0.23, lz);
      col.circles.push({ x: LIB_DESK.x + 0.9, z: LIB_DESK.z - 1.4, r: 0.35 });
    }
    // the way out
    const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.8), toon('#6b4a30')); exitDoor.position.set(0, 1.4, RD / 2 - 0.01); exitDoor.rotation.y = Math.PI; g.add(exitDoor); decor(frontW, exitDoor);
    const exitSign = label('出口 EXIT', 1.6, 0.4, '#5bd18b', '#ffffff', 46); exitSign.position.set(0, 3.1, RD / 2 - 0.02); exitSign.rotation.y = Math.PI; g.add(exitSign); decor(frontW, exitSign);
    // warm lights
    const lightM = new THREE.MeshBasicMaterial({ color: 0xfff1cc });
    for (const lx of [-8, 0, 8]) for (const lz of [-4, 4]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), lightM); l.rotation.x = Math.PI / 2; l.position.set(lx, HH - 0.05, lz); g.add(l); }
    col.segs.push(
      { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z - RD / 2, r: 0.4 },
      { ax: r.x - RW / 2, az: r.z + RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
      { ax: r.x - RW / 2, az: r.z - RD / 2, bx: r.x - RW / 2, bz: r.z + RD / 2, r: 0.4 },
      { ax: r.x + RW / 2, az: r.z - RD / 2, bx: r.x + RW / 2, bz: r.z + RD / 2, r: 0.4 },
      { ax: r.x - RW / 2, az: r.z - RD / 2 + 0.7, bx: r.x + RW / 2, bz: r.z - RD / 2 + 0.7, r: 0.4 }, // the back shelves
      { ax: r.x + RW / 2 - 0.7, az: r.z - RD / 2, bx: r.x + RW / 2 - 0.7, bz: r.z + 3, r: 0.4 },
    );
    }

  /** near the shelves of picture books (to pick one to read without borrowing) */
  nearShelf(x: number, z: number) {
    const r = LIB_HALL;
    return [-5, 5].some((sx) => Math.abs(x - (r.x + sx)) < 3 && Math.abs(z - (r.z - r.d / 2 + 5.2)) < 1.4);
  }

  update(t: number, dt: number, roomId: string | null, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
    const inside = roomId === LIB_HALL.id;
    this.hall.visible = inside; if (this.librarian) this.librarian.root.visible = inside;
    if (!inside || !this.librarian) return;
    lookAtVisitor(this.librarian, me, dt);
    this.librarian.update(dt, t, fx, camDir);
    // now and then a page turns: lifted at the gutter, over, and laid down on the left
    for (const [i, p] of this.pages.entries()) {
      const ph = (t * 0.12 + i * 0.37) % 1, u = Math.min(1, ph / 0.14);
      p.rotation.z = ph < 0.14 ? (1 - Math.cos(u * Math.PI)) / 2 * (Math.PI - 0.1) : 0;
    }
    if (me && Math.hypot(me.x - LIB_DESK.x, me.z - LIB_DESK.z) < 3.2 && t - this.greeted > 20) {
      this.greeted = t;
      this.librarian.say(['歡迎來到啾啾圖書館～', '想借哪一本繪本呢？', '看完記得放回書架喔', '說話小小聲，大家都在看書喔 🤫'][Math.floor(Math.random() * 4)]);
    }
  }
}

// ---- the reading room's paint ----
let libWall: THREE.CanvasTexture | null = null;
/** oak wainscot to 1.2 m (raised panels, a moulded rail, a skirting) under limewashed plaster */
function libWallTex() {
  if (libWall) return libWall;
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')!;
  const H = 512, rail = H * (1 - 1.2 / 6.4);
  const pl = x.createLinearGradient(0, 0, 0, rail); pl.addColorStop(0, '#f7eedb'); pl.addColorStop(1, '#efe1c4'); x.fillStyle = pl; x.fillRect(0, 0, 256, rail);
  x.fillStyle = 'rgba(160,130,90,0.05)'; for (let k = 0; k < 120; k++) x.fillRect((k * 53) % 256, (k * 97) % rail, 6 + (k % 5), 2); // the limewash's cloudiness
  x.fillStyle = '#9a6b43'; x.fillRect(0, rail, 256, H - rail);
  for (const px of [12, 140]) { x.fillStyle = '#a97a50'; x.fillRect(px, rail + 18, 104, H - rail - 44); x.strokeStyle = 'rgba(60,35,18,0.5)'; x.lineWidth = 3; x.strokeRect(px, rail + 18, 104, H - rail - 44); x.strokeStyle = 'rgba(255,230,190,0.25)'; x.lineWidth = 2; x.strokeRect(px + 6, rail + 24, 92, H - rail - 56); }
  x.fillStyle = '#6e4a2c'; x.fillRect(0, rail - 6, 256, 12); x.fillStyle = 'rgba(255,230,190,0.35)'; x.fillRect(0, rail - 6, 256, 2); // the dado rail
  x.fillStyle = '#5a3c24'; x.fillRect(0, H - 16, 256, 16); // the skirting
  libWall = new THREE.CanvasTexture(c); libWall.colorSpace = THREE.SRGBColorSpace; libWall.wrapS = THREE.RepeatWrapping; libWall.anisotropy = 4;
  return libWall;
}
/** a ceiling of narrow timber boards */
function libCeilMat(w: number, d: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  for (let k = 0; k < 4; k++) { x.fillStyle = ['#e9d3ab', '#e3cb9f', '#ecd8b3', '#e0c698'][k]; x.fillRect(0, k * 16, 64, 16); x.fillStyle = 'rgba(90,60,30,0.25)'; x.fillRect(0, k * 16, 64, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 2, d / 0.6);
  return toon('#ffffff', { map: t, side: THREE.DoubleSide });
}
