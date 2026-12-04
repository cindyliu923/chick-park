import * as THREE from 'three';
import { DIVE_POINT, DIVE_SHOP, DOCK, REEF, REEF_CHESTS, REEF_ROPE, REEF_SURFACE, dockAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';

// 珊瑚礁海底: an underwater area off the island, reached by diving from the end of the pier.
// Everything here is decoration drawn on your own device: coral, kelp, schools of fish, a
// shipwreck and treasure chests. What you find in a chest is kept on this device only.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(); // the same reef for everyone

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.strokeRect(4, 4, c.width - 8, c.height - 8);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
}

export interface Treasure { id: string; name: string; emoji: string; weight: number }
export const TREASURES: Treasure[] = [
  { id: 'shell', name: '粉紅海螺', emoji: '🐚', weight: 22 },
  { id: 'glass', name: '海玻璃', emoji: '💎', weight: 20 },
  { id: 'star', name: '小海星', emoji: '⭐', weight: 18 },
  { id: 'coin', name: '古金幣', emoji: '🪙', weight: 14 },
  { id: 'bottle', name: '瓶中信', emoji: '📜', weight: 12 },
  { id: 'pearl', name: '珍珠', emoji: '⚪', weight: 8 },
  { id: 'compass', name: '老船長的羅盤', emoji: '🧭', weight: 4 },
  { id: 'comb', name: '人魚的梳子', emoji: '🧜', weight: 2 },
];
const LETTERS = ['「今天也要開開心心的喔！」', '「找到這封信的你，是幸運的小雞。」', '「海底的珊瑚會在晚上發光喔。」', '「寶藏不在箱子裡，在一起冒險的朋友身上。」', '「記得多喝水！」'];

type Book = Record<string, number>;
const BOOK_KEY = 'chick.treasures';
function loadBook(): Book { try { return JSON.parse(localStorage.getItem(BOOK_KEY) ?? '{}') ?? {}; } catch { return {}; } }
function saveBook(b: Book) { try { localStorage.setItem(BOOK_KEY, JSON.stringify(b)); } catch { /* private mode */ } }

function fishMesh(color: string, size: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22 * size, 10, 8), toon(color)); body.scale.set(0.55, 0.8, 1.5); g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16 * size, 0.28 * size, 4), toon(color)); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.38 * size; tail.scale.x = 0.3; g.add(tail);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035 * size, 6, 4), INK); eye.position.set(s * 0.1 * size, 0.05 * size, 0.2 * size); g.add(eye); }
  return g;
}

export class Reef {
  readonly group = new THREE.Group();
  private kelp: { m: THREE.Object3D; ph: number }[] = [];
  private schools: { fish: THREE.Object3D[]; cx: number; cz: number; r: number; y: number; speed: number; ph: number }[] = [];
  private turtle: THREE.Group;
  private surface: THREE.Mesh;
  private rays: THREE.Mesh[] = [];
  private lids = new Map<string, { lid: THREE.Object3D; open: number; until: number }>();
  private vents: THREE.Vector3[] = [];
  private ventT = 0;
  diveKeeper: Chick;

  constructor(scene: THREE.Scene, col: Colliders) {
    const g = this.group; g.position.set(REEF.x, 0, REEF.z); scene.add(g);
    const W = REEF.w, D = REEF.d;
    // the water all around: a big box seen from inside, deep blue, lost in the fog
    const box = new THREE.Mesh(new THREE.BoxGeometry(W + 2, REEF_SURFACE + 6, D + 2), new THREE.MeshBasicMaterial({ color: 0x1c6c9e, side: THREE.BackSide }));
    box.position.y = (REEF_SURFACE + 6) / 2 - 3; g.add(box);
    // sand with soft ripples
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sx = sc.getContext('2d')!; sx.fillStyle = '#ecdcab'; sx.fillRect(0, 0, 128, 128);
    sx.strokeStyle = '#dcc68e'; sx.lineWidth = 3;
    for (let k = 0; k < 6; k++) { sx.beginPath(); for (let x = 0; x <= 128; x += 8) sx.lineTo(x, k * 22 + 8 + Math.sin(x / 14 + k) * 4); sx.stroke(); }
    const st = new THREE.CanvasTexture(sc); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(W / 6, D / 6); st.colorSpace = THREE.SRGBColorSpace;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, D + 2), toon('#ffffff', { map: st }));
    sand.rotation.x = -Math.PI / 2; sand.position.y = 0.01; g.add(sand);
    // the shimmering surface far overhead (seen only from below)
    const wc = document.createElement('canvas'); wc.width = wc.height = 128;
    const wx = wc.getContext('2d')!; wx.fillStyle = '#5fc3ee'; wx.fillRect(0, 0, 128, 128);
    wx.strokeStyle = 'rgba(255,255,255,0.7)'; wx.lineWidth = 3;
    for (let k = 0; k < 14; k++) { wx.beginPath(); const x0 = (k * 37) % 128, y0 = (k * 53) % 128; wx.ellipse(x0, y0, 14 + (k % 3) * 6, 8, k, 0, Math.PI * 2); wx.stroke(); }
    const wt = new THREE.CanvasTexture(wc); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(W / 8, D / 8); wt.colorSpace = THREE.SRGBColorSpace;
    this.surface = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, D + 2), new THREE.MeshBasicMaterial({ map: wt, fog: false }));
    this.surface.rotation.x = Math.PI / 2; this.surface.position.y = REEF_SURFACE; g.add(this.surface);
    // light coming down through the water
    const rayM = new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let k = 0; k < 9; k++) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.4, REEF_SURFACE, 12, 1, true), rayM);
      r.position.set((rnd() - 0.5) * (W - 10), REEF_SURFACE / 2, (rnd() - 0.5) * (D - 10)); r.rotation.z = 0.25; g.add(r); this.rays.push(r);
    }
    // rocky edges so the sea floor doesn't just stop
    const rockM = toon('#5d7f99');
    for (let k = 0; k < 46; k++) {
      const side = k % 4, u = rnd() - 0.5;
      const x = side < 2 ? u * W : (side === 2 ? -1 : 1) * (W / 2 - 1);
      const z = side < 2 ? (side === 0 ? -1 : 1) * (D / 2 - 1) : u * D;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + rnd() * 2.2, 0), rockM);
      rk.position.set(x, 0.4, z); rk.rotation.set(rnd() * 3, rnd() * 3, 0); rk.scale.y = 0.6 + rnd() * 0.8; g.add(outline(rk, 1.03));
    }
    col.segs.push(
      { ax: REEF.x - W / 2, az: REEF.z - D / 2, bx: REEF.x + W / 2, bz: REEF.z - D / 2, r: 1.6 },
      { ax: REEF.x - W / 2, az: REEF.z + D / 2, bx: REEF.x + W / 2, bz: REEF.z + D / 2, r: 1.6 },
      { ax: REEF.x - W / 2, az: REEF.z - D / 2, bx: REEF.x - W / 2, bz: REEF.z + D / 2, r: 1.6 },
      { ax: REEF.x + W / 2, az: REEF.z - D / 2, bx: REEF.x + W / 2, bz: REEF.z + D / 2, r: 1.6 },
    );

    // the coral garden (west), the shipwreck (north-east), the kelp forest (south-east)
    const coralCols = ['#ff7aa8', '#ff8a3c', '#c97bd6', '#ffd447', '#ff5a4f', '#7ee7d6'];
    const placeCoral = (cx: number, cz: number, spread: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const x = cx + (rnd() - 0.5) * spread, z = cz + (rnd() - 0.5) * spread * 0.7;
        if (Math.hypot(x - (REEF_ROPE.x - REEF.x), z - (REEF_ROPE.z - REEF.z)) < 5) continue;
        const c = coralCols[Math.floor(rnd() * coralCols.length)], kind = k % 4;
        const o = new THREE.Group(); o.position.set(x, 0, z); g.add(o);
        if (kind === 0) { // branching coral
          for (let b = 0; b < 5; b++) {
            const h = 0.8 + rnd() * 1.2, a = (b / 5) * Math.PI * 2;
            const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, h, 6), toon(c)); br.position.set(Math.cos(a) * 0.25, h / 2, Math.sin(a) * 0.25); br.rotation.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); o.add(br);
            const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), toon(c)); tip.position.set(Math.cos(a) * (0.25 + h * 0.38), h * 0.95, Math.sin(a) * (0.25 + h * 0.38)); o.add(tip);
          }
        } else if (kind === 1) { // brain coral
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.7 + rnd() * 0.4, 14, 10), toon(c)); b.scale.y = 0.6; b.position.y = 0.3; o.add(outline(b, 1.05));
        } else if (kind === 2) { // sea fan
          const f = new THREE.Mesh(new THREE.CircleGeometry(0.9 + rnd() * 0.5, 14, 0, Math.PI), toon(c, { side: THREE.DoubleSide })); f.position.y = 0.1; f.rotation.y = rnd() * 3; o.add(f);
        } else { // anemone with swaying fingers
          for (let b = 0; b < 9; b++) {
            const a = (b / 9) * Math.PI * 2;
            const fi = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.6, 5), toon(c)); fi.position.set(Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.22); fi.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); o.add(fi);
            this.kelp.push({ m: fi, ph: a });
          }
        }
        col.circles.push({ x: REEF.x + x, z: REEF.z + z, r: kind === 1 ? 0.8 : 0.5 });
      }
    };
    placeCoral(-16, -8, 16, 22);
    placeCoral(-6, 10, 14, 12);
    placeCoral(6, -2, 8, 6);

    // kelp forest: tall swaying strands
    const kelpM = toon('#3f9b5f');
    for (let k = 0; k < 26; k++) {
      const x = 14 + rnd() * 12, z = 2 + rnd() * 14;
      const strand = new THREE.Group(); strand.position.set(x, 0, z); g.add(strand);
      let parent: THREE.Object3D = strand;
      const segs = 5 + Math.floor(rnd() * 4);
      for (let s = 0; s < segs; s++) {
        const seg = new THREE.Group(); seg.position.y = s === 0 ? 0 : 0.9; parent.add(seg);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.95, 0.04), kelpM); leaf.position.y = 0.45; seg.add(leaf);
        this.kelp.push({ m: seg, ph: k * 0.7 + s * 0.5 });
        parent = seg;
      }
      col.circles.push({ x: REEF.x + x, z: REEF.z + z, r: 0.3 });
    }

    // the old shipwreck lying on its side
    const ship = new THREE.Group(); ship.position.set(12, 0, -12); ship.rotation.set(0, -0.5, 0.35); g.add(ship);
    const wood = toon('#8a6a4a'), dark = toon('#5c4532');
    const hull = new THREE.Mesh(new THREE.BoxGeometry(10, 2.4, 3.4), wood); hull.position.y = 1.2; ship.add(outline(hull, 1.02));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3, 4), wood); bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4; bow.scale.set(1, 1, 0.98); bow.position.set(6.4, 1.2, 0); ship.add(outline(bow, 1.02));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.15, 3.2), dark); deck.position.y = 2.45; ship.add(deck);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 4, 8), dark); mast.position.set(-1, 4.3, 0); mast.rotation.z = 0.5; ship.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), toon('#efe3c6', { side: THREE.DoubleSide })); sail.position.set(-1.7, 5.2, 0.05); sail.rotation.z = 0.5; ship.add(sail);
    for (let k = 0; k < 4; k++) { const ph = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), INK); ph.position.set(-3 + k * 2, 1.3, 1.71); ship.add(ph); }
    const wreckSign = label('沉船「啾啾號」', 2.6, 0.6, '#efe3c6', '#5c4532', 60); wreckSign.position.set(9, 1.4, -8.5); wreckSign.rotation.y = -0.3; g.add(wreckSign);
    g.updateMatrixWorld(true);
    for (let k = -4; k <= 6; k += 1.5) { const q = ship.localToWorld(V(k, 1.2, 0)); col.circles.push({ x: q.x, z: q.z, r: 1.7 }); }

    // treasure chests
    for (const c of REEF_CHESTS) {
      const o = new THREE.Group(); o.position.set(c.x - REEF.x, 0, c.z - REEF.z); o.rotation.y = rnd() * 6; g.add(o);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.7), toon('#a8693a')); base.position.y = 0.3; o.add(outline(base, 1.05));
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.1, 0.74), toon('#e2b23c')); band.position.y = 0.45; o.add(band);
      const hinge = new THREE.Group(); hinge.position.set(0, 0.6, -0.35); o.add(hinge);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.0, 12, 1, false, 0, Math.PI), toon('#b87a45')); lid.rotation.z = Math.PI / 2; lid.position.z = 0.35; hinge.add(outline(lid, 1.05));
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), toon('#e2b23c')); lock.position.set(0, 0.5, 0.37); o.add(lock);
      const gold = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon('#ffd447', { emissive: '#6b4c00' })); gold.position.y = 0.5; gold.scale.y = 0.4; o.add(gold);
      this.lids.set(c.id, { lid: hinge, open: 0, until: 0 });
      col.circles.push({ x: c.x, z: c.z, r: 0.8 });
    }

    // the anchor rope back up to the pier, with a buoy-yellow sign
    const rx = REEF_ROPE.x - REEF.x, rz = REEF_ROPE.z - REEF.z;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, REEF_SURFACE, 6), toon('#e2c48a')); rope.position.set(rx, REEF_SURFACE / 2, rz); g.add(rope);
    const anchor = new THREE.Group(); anchor.position.set(rx, 0, rz); g.add(anchor);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8), toon('#6d7782')); shank.position.y = 0.7; anchor.add(outline(shank, 1.1));
    const arms = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 16, Math.PI), toon('#6d7782')); arms.rotation.z = Math.PI; arms.position.y = 0.55; anchor.add(outline(arms, 1.1));
    const upSign = label('↑ 浮上水面', 2.0, 0.5, '#ffd447', '#4a3426', 56); upSign.position.set(rx - 0.5, 2.4, rz + 0.6); upSign.rotation.y = -0.7; g.add(upSign);
    col.circles.push({ x: REEF_ROPE.x, z: REEF_ROPE.z, r: 0.4 });

    // schools of fish swimming in loops, and a sea turtle gliding around the whole reef
    const schoolDefs = [
      { col: '#ff8a3c', n: 9, cx: -14, cz: -6, r: 6, y: 2.2, speed: 0.35, size: 0.8 },
      { col: '#ffd447', n: 12, cx: 4, cz: 6, r: 8, y: 3.4, speed: -0.25, size: 0.7 },
      { col: '#5b8def', n: 8, cx: 18, cz: -4, r: 5, y: 4.2, speed: 0.3, size: 1.0 },
      { col: '#ff7aa8', n: 7, cx: -8, cz: 12, r: 4, y: 1.6, speed: -0.45, size: 0.7 },
      { col: '#7ee7d6', n: 10, cx: 20, cz: 10, r: 4, y: 2.8, speed: 0.4, size: 0.6 },
    ];
    for (const s of schoolDefs) {
      const fish: THREE.Object3D[] = [];
      for (let k = 0; k < s.n; k++) {
        const f = fishMesh(s.col, s.size * (0.8 + rnd() * 0.4));
        f.userData = { off: (k / s.n) * Math.PI * 2 + rnd() * 0.3, dy: (rnd() - 0.5) * 1.2, dr: (rnd() - 0.5) * 1.6 };
        g.add(f); fish.push(f);
      }
      this.schools.push({ fish, cx: s.cx, cz: s.cz, r: s.r, y: s.y, speed: s.speed, ph: 0 });
    }
    this.turtle = new THREE.Group(); g.add(this.turtle);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), toon('#6f9a4a')); shell.scale.set(1, 0.4, 1.2); this.turtle.add(outline(shell, 1.04));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), toon('#a9c98a')); head.position.set(0, 0.05, 1.2); this.turtle.add(head);
    for (const s of [-1, 1]) for (const fz of [0.6, -0.6]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), toon('#a9c98a')); fl.scale.set(1.4, 0.2, 0.6); fl.position.set(s * 0.9, 0, fz); fl.name = `fl${s}${fz > 0 ? 'f' : 'b'}`; this.turtle.add(fl);
    }
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), INK); e.position.set(s * 0.15, 0.15, 1.42); this.turtle.add(e); }

    // bubble vents in the sand
    for (let k = 0; k < 5; k++) this.vents.push(V(REEF.x + (rnd() - 0.5) * (W - 12), 0.1, REEF.z + (rnd() - 0.5) * (D - 12)));

    // ---- on the island: a diving board at the end of the pier, and the dive shop ----
    const ry = Math.atan2(DOCK.dir.x, DOCK.dir.z);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 2.4), toon('#5b8def')); board.position.set(DIVE_POINT.x + DOCK.dir.x * 1.6, 0.75, DIVE_POINT.z + DOCK.dir.z * 1.6); board.rotation.y = ry; scene.add(outline(board, 1.05));
    const diveSign = label('潛水點 🤿', 1.6, 0.45, '#ffffff', '#3b5bb5', 54); const ds = dockAt(DOCK.len - 1.6, DOCK.w / 2 - 0.2);
    diveSign.position.set(ds.x, 1.7, ds.z); diveSign.rotation.y = ry + Math.PI; scene.add(diveSign);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), INK); pole.position.set(ds.x, 0.75, ds.z); scene.add(pole);
    const shop = new THREE.Group(); shop.position.set(DIVE_SHOP.x, 0, DIVE_SHOP.z); shop.rotation.y = ry + Math.PI; scene.add(shop);
    const shopPos = V(0, 0, -2.2);
    const hut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.4), toon('#ffd447')); hut.position.set(shopPos.x, 1.2, shopPos.z); shop.add(outline(hut, 1.03));
    const awn = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.2), toon('#5b8def')); awn.position.set(0, 2.3, shopPos.z + 1.6); awn.rotation.x = 0.25; shop.add(outline(awn, 1.04));
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.6), toon('#ffffff')); counter.position.set(0, 0.45, shopPos.z + 1.5); shop.add(outline(counter, 1.04));
    const sname = label('潛水店 🤿 泳衣・蛙鏡', 3.0, 0.55, '#3b5bb5', '#ffffff', 52); sname.position.set(0, 2.75, shopPos.z + 1.25); shop.add(sname);
    for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16), toon(['#ff8fb1', '#5bd18b', '#5b8def'][k])); r.position.set(-0.9 + k * 0.9, 1.75, shopPos.z + 1.22); shop.add(outline(r, 1.08)); }
    shop.updateMatrixWorld(true);
    const hutW = shop.localToWorld(shopPos.clone());
    col.circles.push({ x: hutW.x, z: hutW.z, r: 1.9 });
    const kp = shop.localToWorld(V(0, 0, shopPos.z + 1.0));
    this.diveKeeper = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'none', name: '潛水教練企鵝', npc: true });
    this.diveKeeper.setWear('ring-blue');
    col.circles.push({ x: kp.x, z: kp.z, r: 0.6 });
    this.diveKeeper.root.position.set(kp.x, 0, kp.z); this.diveKeeper.root.rotation.y = ry + Math.PI; scene.add(this.diveKeeper.root);
  }

  /** the chest you're standing next to, if any */
  chestNear(x: number, z: number) { return REEF_CHESTS.find((c) => Math.hypot(c.x - x, c.z - z) < 2.0) ?? null; }

  /** open a chest: a random find, kept in your treasure book on this device */
  open(id: string, fx: FX): { t: Treasure; first: boolean; letter?: string; found: number } | { wait: number } {
    const l = this.lids.get(id)!, now = performance.now() / 1000;
    if (now < l.until) return { wait: Math.ceil(l.until - now) };
    l.until = now + 45; l.open = 1;
    let r = Math.random() * TREASURES.reduce((a, b) => a + b.weight, 0);
    const t = TREASURES.find((x) => (r -= x.weight) < 0) ?? TREASURES[0];
    const book = loadBook(); const first = !book[t.id]; book[t.id] = (book[t.id] ?? 0) + 1; saveBook(book);
    const c = REEF_CHESTS.find((x) => x.id === id)!;
    for (let k = 0; k < 10; k++) fx.spawn(['✨', '★', '∘'][k % 3], ['#ffd447', '#ffffff', '#bff0ff'][k % 3], V(c.x, 1.0, c.z), V(Math.cos(k) * 0.8, 1.2 + (k % 3) * 0.3, Math.sin(k) * 0.8), 1.6, 0.8);
    return { t, first, letter: t.id === 'bottle' ? LETTERS[Math.floor(Math.random() * LETTERS.length)] : undefined, found: Object.keys(book).length };
  }
  book() { return loadBook(); }

  update(t: number, dt: number, here: boolean, fx: FX, camDir: THREE.Vector3) {
    this.diveKeeper.update(dt, t, fx, camDir);
    this.group.visible = here;
    if (!here) return;
    for (const k of this.kelp) k.m.rotation.z = Math.sin(t * 1.1 + k.ph) * 0.12, k.m.rotation.x = Math.cos(t * 0.8 + k.ph) * 0.08;
    for (const s of this.schools) {
      for (const f of s.fish) {
        const u = f.userData as { off: number; dy: number; dr: number };
        const a = t * s.speed + u.off, r = s.r + u.dr;
        f.position.set(s.cx + Math.cos(a) * r, s.y + u.dy + Math.sin(t * 2 + u.off) * 0.15, s.cz + Math.sin(a) * r);
        // face along the loop
        f.rotation.y = Math.atan2(-Math.sin(a) * Math.sign(s.speed), Math.cos(a) * Math.sign(s.speed));
      }
    }
    const ta = t * 0.06;
    this.turtle.position.set(Math.cos(ta) * 20, 5 + Math.sin(t * 0.5) * 0.6, Math.sin(ta) * 13);
    this.turtle.rotation.y = Math.atan2(-Math.sin(ta) * 20, Math.cos(ta) * 13);
    for (const c of this.turtle.children) if (c.name.startsWith('fl')) c.rotation.z = Math.sin(t * 2 + (c.name.includes('-') ? 0 : Math.PI)) * 0.4;
    (this.surface.material as THREE.MeshBasicMaterial).map!.offset.set(t * 0.01, t * 0.007);
    for (const [i, r] of this.rays.entries()) (r.material as THREE.MeshBasicMaterial).opacity = 0.09 + Math.sin(t * 0.7 + i) * 0.03;
    for (const l of this.lids.values()) {
      const want = performance.now() / 1000 < l.until - 40 ? 1 : 0; // shut again after a few seconds
      l.open += (want - l.open) * Math.min(1, dt * 4);
      l.lid.rotation.x = -l.open * 1.6;
    }
    this.ventT += dt;
    if (this.ventT > 0.35) {
      this.ventT = 0;
      const v = this.vents[Math.floor(Math.random() * this.vents.length)];
      fx.spawn('∘', '#e6f7ff', v.clone().add(V((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)), V(0, 1.1, 0), 3.5, 0.5 + Math.random() * 0.5);
    }
  }
}
