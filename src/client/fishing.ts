import * as THREE from 'three';
import { markDynamic } from './bake';
import { DOCK, FISH_SPOTS, dockAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';

// 啾啾釣魚碼頭: a wooden pier out over the sea. Sit on the edge, wait for the float to
// dip, and reel in at the right moment. What you catch goes in your own fish book.
// Fishing is all on your screen; others only see you cast, wait and celebrate.

export interface FishKind { id: string; name: string; stars: number; min: number; max: number; weight: number; night?: boolean; color: string; junk?: boolean }
export const FISH: FishKind[] = [
  { id: 'clown', name: '小丑魚', stars: 1, min: 8, max: 12, weight: 22, color: '#ff8a3c' },
  { id: 'puffer', name: '河豚', stars: 1, min: 15, max: 30, weight: 18, color: '#f2d38b' },
  { id: 'bream', name: '鯛魚', stars: 1, min: 20, max: 45, weight: 16, color: '#ff8fa3' },
  { id: 'mackerel', name: '竹筴魚', stars: 1, min: 15, max: 30, weight: 14, color: '#9fb8d6' },
  { id: 'star', name: '海星', stars: 2, min: 10, max: 25, weight: 8, color: '#ffb347' },
  { id: 'crab', name: '螃蟹', stars: 2, min: 8, max: 20, weight: 8, color: '#e8473f' },
  { id: 'octopus', name: '章魚', stars: 2, min: 30, max: 80, weight: 6, color: '#c97bd6' },
  { id: 'seahorse', name: '海馬', stars: 3, min: 5, max: 15, weight: 4, color: '#ffd447' },
  { id: 'tuna', name: '鮪魚', stars: 3, min: 80, max: 200, weight: 3, color: '#3b5bb5' },
  { id: 'lantern', name: '燈籠魚', stars: 3, min: 10, max: 25, weight: 6, night: true, color: '#7ee7d6' },
  { id: 'swordfish', name: '劍魚', stars: 4, min: 150, max: 300, weight: 1.5, color: '#5b8def' },
  { id: 'whaleshark', name: '鯨鯊', stars: 4, min: 400, max: 900, weight: 0.6, color: '#7f9fb8' },
  { id: 'boot', name: '舊靴子', stars: 0, min: 25, max: 30, weight: 6, color: '#8a5a3b', junk: true },
  { id: 'treasure', name: '寶箱', stars: 4, min: 40, max: 60, weight: 0.8, color: '#e2b23c' },
];

/** your fish book: how many of each and the biggest, kept on this device */
type Dex = Record<string, { n: number; best: number }>;
function loadDex(): Dex { try { return JSON.parse(localStorage.getItem('chick.fishdex') || '{}') as Dex; } catch { return {}; } }
function saveDex(d: Dex) { try { localStorage.setItem('chick.fishdex', JSON.stringify(d)); } catch { /* private mode */ } }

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

type Phase = 'off' | 'casting' | 'waiting' | 'bite' | 'done';

export class Fishing {
  /** a float and a line for everyone sitting on the pier, keyed by player id */
  private lines = new Map<string, { line: THREE.Line; bob: THREE.Mesh }>();
  private phase: Phase = 'off';
  private timer = 0;
  private mySpot: (typeof FISH_SPOTS)[number] | null = null;
  private fisherman: Chick;
  private greeted = -1e9;
  dex = loadDex();
  onCatch: (f: FishKind, size: number, isNew: boolean, record: boolean) => void = () => {};
  onMiss: (why: 'early' | 'late') => void = () => {};
  onBite: () => void = () => {};

  constructor(private scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    // the pier: planks on posts, a railing along the shore end, lamps, and a sign
    const g = new THREE.Group(); scene.add(g);
    const ry = Math.atan2(DOCK.dir.x, DOCK.dir.z);
    const at = (t: number, l: number, y: number, o: THREE.Object3D, rot = 0) => { const p = dockAt(t, l); o.position.set(p.x, y, p.z); o.rotation.y = ry + rot; g.add(o); return o; };
    const box = (w: number, h: number, d: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
    const cyl = (r0: number, r1: number, h: number, m: THREE.Material, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.castShadow = true; return o; };
    // weathered planks laid across two stringers, each a slightly different shade, with gaps between
    const shades = ['#b98a5c', '#a87a4e', '#c49a6a', '#9e7148', '#b5875a'].map((c) => toon(c));
    const postM = toon('#7a5536'), dark = toon('#5c3f28'), rope = toon('#d9c49a'), iron = toon('#3a3d44');
    for (const l of [-DOCK.w / 2 + 0.35, DOCK.w / 2 - 0.35]) at(DOCK.len / 2 - 0.5, l, -0.12, box(0.2, 0.22, DOCK.len + 1, dark));
    let k = 0;
    for (let t = -1; t < DOCK.len; t += 0.34, k++) {
      const plank = at(t + 0.17, ((k * 7) % 5 - 2) * 0.02, 0.02, box(DOCK.w, 0.08, 0.3, shades[(k * 3) % shades.length]), Math.PI / 2 + ((k * 5) % 7 - 3) * 0.004);
      plank.rotation.y = ry;
      for (const l of [-DOCK.w / 2 + 0.35, DOCK.w / 2 - 0.35]) at(t + 0.17, l, 0.065, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 6), iron)); // nail heads
    }
    // posts down into the water: rope-wrapped near the top, a little cap, a rope rail between
    const postTs: number[] = []; for (let t = 1; t <= DOCK.len; t += 3.5) postTs.push(t);
    for (const t of postTs) for (const s of [-1, 1]) {
      const l = s * (DOCK.w / 2 + 0.08);
      at(t, l, -0.55, cyl(0.14, 0.17, 2.0, postM));
      at(t, l, 0.62, cyl(0.15, 0.14, 0.12, dark));
      for (let r = 0; r < 4; r++) at(t, l, 0.3 + r * 0.05, new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 14), rope)).rotation.x = Math.PI / 2;
    }
    for (const s of [-1, 1]) for (let i = 0; i + 1 < postTs.length; i++) {
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 8; j++) { const u = j / 8, p = dockAt(postTs[i] + u * (postTs[i + 1] - postTs[i]), s * (DOCK.w / 2 + 0.08)); pts.push(new THREE.Vector3(p.x, 0.5 - Math.sin(u * Math.PI) * 0.18, p.z)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.025, 5), rope));
    }
    // a mooring bollard and a coil of rope near the end
    const bol = new THREE.Group(); bol.add(cyl(0.12, 0.14, 0.3, iron, 14)); const bh = cyl(0.16, 0.12, 0.08, iron, 14); bh.position.y = 0.17; bol.add(bh);
    at(8.6, DOCK.w / 2 - 0.35, 0.21, bol);
    for (let r = 0; r < 3; r++) at(7.8, DOCK.w / 2 - 0.45, 0.08 + r * 0.035, new THREE.Mesh(new THREE.TorusGeometry(0.2 - r * 0.03, 0.025, 6, 16), rope)).rotation.x = Math.PI / 2;
    // lamp posts at the far end: an iron post with a bracket and a glass lantern
    for (const s of [-1, 1]) {
      const p = dockAt(DOCK.len - 0.5, s * (DOCK.w / 2 - 0.2));
      const lp = new THREE.Group(); lp.position.set(p.x, 0, p.z); lp.rotation.y = ry; g.add(lp);
      const pole = cyl(0.045, 0.06, 2.4, iron); pole.position.y = 1.2; lp.add(pole);
      const base = cyl(0.12, 0.14, 0.2, iron); base.position.y = 0.16; lp.add(base);
      const lan = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); lan.position.y = 2.55; lp.add(lan);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), iron); cap.rotation.y = Math.PI / 4; cap.position.y = 2.78; lp.add(cap);
      for (const [ex, ez] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.02), iron); e.position.set(ex, 2.55, ez); lp.add(e); }
      glow.push(new THREE.Vector3(p.x, 2.55, p.z));
    }
    // a life ring hung on a little stand, with its rope
    const lr = new THREE.Group();
    const stand = box(0.08, 1.1, 0.08, postM); stand.position.y = 0.6; lr.add(stand);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 10, 24), toon('#ff5a4f')); ring.position.set(0, 0.85, 0.07); lr.add(outline(ring, 1.06));
    for (let q = 0; q < 4; q++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 6, 10), toon('#ffffff')); const a2 = (q / 4) * Math.PI * 2 + Math.PI / 4; band.position.set(Math.cos(a2) * 0.3, 0.85 + Math.sin(a2) * 0.3, 0.07); band.rotation.z = a2; band.rotation.y = Math.PI / 2; lr.add(band); }
    at(DOCK.len - 1.5, -(DOCK.w / 2 - 0.15), 0, lr, Math.PI / 2);
    // the sign at the start: a carved board on two posts
    const sp = dockAt(-2.2, DOCK.w / 2 + 1.2);
    const sign = label('啾啾釣魚碼頭 🎣', 2.8, 0.7, '#fff6df', '#3b5bb5', 70); sign.position.set(sp.x, 1.8, sp.z); sign.rotation.y = ry; g.add(sign);
    const sb = box(3.0, 0.85, 0.08, dark); sb.position.set(sp.x - DOCK.dir.x * 0.05, 1.8, sp.z - DOCK.dir.z * 0.05); sb.rotation.y = ry; g.add(sb);
    for (const s of [-1, 1]) { const leg = cyl(0.06, 0.07, 2.3, postM); leg.position.set(sp.x + DOCK.side.x * s * 1.35, 1.15, sp.z + DOCK.side.z * s * 1.35); g.add(leg); }
    // keep you on the planks: low edges down both sides and across the far end
    const a = dockAt(-0.5, -DOCK.w / 2 - 0.25), b = dockAt(DOCK.len, -DOCK.w / 2 - 0.25), c = dockAt(-0.5, DOCK.w / 2 + 0.25), d = dockAt(DOCK.len, DOCK.w / 2 + 0.25);
    col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.1 }, { ax: c.x, az: c.z, bx: d.x, bz: d.z, r: 0.1 }, { ax: b.x, az: b.z, bx: d.x, bz: d.z, r: 0.1 });
    // the fisherman's hut on the sand, and the old penguin who runs it
    const hp = dockAt(-3, -(DOCK.w / 2 + 3.4));
    const hut = new THREE.Group(); hut.position.set(hp.x, 0, hp.z); hut.rotation.y = ry + Math.PI / 2; g.add(hut);
    {
      // a clapboard fisherman's hut on short stilts: painted boards, a window with a box of fish,
      // a door, a pitched tin roof, nets hung to dry, crates and a bucket
      const boards = ['#7fb3d6', '#76aacd'].map((c) => toon(c)), white = toon('#fbf8f1');
      const hb = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = box(w, h, d, m); o.position.set(x, y, z); hut.add(o); return o; };
      for (const [x, z] of [[-1.4, -1.1], [1.4, -1.1], [-1.4, 1.1], [1.4, 1.1]]) hb(0.16, 0.4, 0.16, postM, x, 0.2, z);
      hb(3.1, 0.12, 2.5, dark, 0, 0.42, 0);
      for (let r = 0; r < 9; r++) { const y = 0.6 + r * 0.2; hb(3.0, 0.2, 2.4, boards[r % 2], 0, y, 0).scale.set(1 + (r % 2) * 0.005, 1, 1 + (r % 2) * 0.005); }
      for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.2], [1.5, 1.2]]) hb(0.1, 1.9, 0.1, white, x, 1.42, z);
      // door and window on the front
      hb(0.75, 1.45, 0.05, toon('#3b5bb5'), 0.8, 1.2, 1.22);
      hb(0.04, 0.1, 0.06, toon('#d8a74a'), 0.55, 1.2, 1.26);
      hb(0.85, 0.65, 0.04, toon('#2b2d33'), -0.6, 1.5, 1.22);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.55), new THREE.MeshBasicMaterial({ color: '#cfeeff' })); win.position.set(-0.6, 1.5, 1.245); hut.add(win);
      hb(0.04, 0.6, 0.05, white, -0.6, 1.5, 1.26); hb(0.8, 0.04, 0.05, white, -0.6, 1.5, 1.26);
      hb(1.0, 0.08, 0.2, white, -0.6, 1.14, 1.3);
      for (let q = 0; q < 3; q++) { const fsh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(['#ff8a3c', '#5b8def', '#ffd447'][q])); fsh.scale.set(1.8, 0.6, 0.6); fsh.position.set(-0.85 + q * 0.25, 1.22, 1.32); hut.add(fsh); }
      // a pitched corrugated roof with deep eaves
      const tin = new THREE.MeshLambertMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d')!; for (let i = 0; i < 64; i++) { const v = 150 + Math.sin(i / 64 * Math.PI * 8) * 40; x.fillStyle = `rgb(${v + 60},${v - 30},${v - 40})`; x.fillRect(i, 0, 1, 16); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); t.colorSpace = THREE.SRGBColorSpace; return t; })(), side: THREE.DoubleSide });
      for (const s of [-1, 1]) { const r = hb(3.6, 0.05, 1.7, tin, 0, 2.62, s * 0.7); r.rotation.x = s * 0.5; }
      hb(3.62, 0.08, 0.1, toon('#c8302c'), 0, 3.0, 0);
      const gable = new THREE.Shape([new THREE.Vector2(-1.2, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(0, 0.62)]);
      for (const sx of [-1, 1]) { const gm = new THREE.Mesh(new THREE.ShapeGeometry(gable), boards[0]); gm.position.set(sx * 1.501, 2.4, 0); gm.rotation.y = sx * Math.PI / 2; gm.material = toon('#7fb3d6', { side: THREE.DoubleSide }); hut.add(gm); }
      // a fishing net hung to dry on the side wall, and floats
      const net = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; x.strokeStyle = '#e9e0c8'; x.lineWidth = 2; for (let i = 0; i <= 128; i += 12) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 30, 128); x.moveTo(i + 30, 0); x.lineTo(i, 128); x.stroke(); } return new THREE.CanvasTexture(c); })(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      net.position.set(1.53, 1.5, 0); net.rotation.y = Math.PI / 2; hut.add(net);
      for (let q = 0; q < 4; q++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), toon(q % 2 ? '#ff8a3c' : '#ffffff')); fl.position.set(1.56, 2.0, -0.6 + q * 0.4); hut.add(fl); }
      // crates of fish and a bucket by the door
      for (const [x, z, h] of [[1.9, 1.5, 0], [1.9, 1.5, 0.42], [2.4, 1.2, 0]] as const) {
        const cr = new THREE.Group(); cr.position.set(x, h, z); hut.add(cr);
        for (let r = 0; r < 3; r++) { const sl = box(0.6, 0.11, 0.45, toon('#c9a06a')); sl.position.y = 0.07 + r * 0.14; cr.add(sl); }
        const ice = box(0.54, 0.02, 0.4, toon('#e6f4ff')); ice.position.y = 0.38; cr.add(ice);
      }
      const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.36, 16, 1, true), toon('#5b8def', { side: THREE.DoubleSide })); bk.position.set(0.0, 0.18, 1.6); hut.add(bk);
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), toon('#7fc4e8')); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.3, 1.6); hut.add(water);
      const sign2 = label('漁具・魚圖鑑', 1.8, 0.45, '#ffffff', '#3b5bb5', 50); sign2.position.set(0, 2.25, 1.24); hut.add(sign2);
    }
    col.circles.push({ x: hp.x, z: hp.z, r: 1.8 });
    const fp = dockAt(-1.5, -(DOCK.w / 2 + 1.6));
    this.fisherman = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'hat', name: '企鵝漁夫', npc: true });
    this.fisherman.root.position.set(fp.x, 0, fp.z); this.fisherman.root.rotation.y = ry + Math.PI / 2;
    this.fisherman.setInstrument('rod'); scene.add(this.fisherman.root);
    col.circles.push({ x: fp.x, z: fp.z, r: 0.7 });
  }

  /** start fishing from a spot (after the server lets you sit there) */
  start(spotId: string) {
    this.mySpot = FISH_SPOTS.find((f) => f.id === spotId) ?? null;
    this.phase = 'casting'; this.timer = 1.0;
  }
  stop() { this.phase = 'off'; this.mySpot = null; }
  get active() { return this.phase !== 'off'; }

  /** the big button's text */
  label() {
    if (this.phase === 'bite') return '收竿！';
    if (this.phase === 'casting' || this.phase === 'done') return '拋竿中…';
    return '等魚上鉤…';
  }

  /** the big button: reel in */
  press(night: boolean) {
    if (this.phase === 'bite') {
      const f = this.pick(night), size = Math.round(f.min + Math.random() ** 2 * (f.max - f.min));
      const had = this.dex[f.id];
      this.dex[f.id] = { n: (had?.n ?? 0) + 1, best: Math.max(had?.best ?? 0, size) };
      saveDex(this.dex);
      this.onCatch(f, size, !had, !!had && size > had.best);
      this.phase = 'done'; this.timer = 4.2; // (time to hold it up and show it off)
    } else if (this.phase === 'waiting') {
      this.onMiss('early');
      this.timer += 2; // you scared them off a little
    }
  }

  private pick(night: boolean) {
    const pool = FISH.filter((f) => !f.night || night);
    let r = Math.random() * pool.reduce((a, f) => a + f.weight, 0);
    for (const f of pool) { r -= f.weight; if (r <= 0) return f; }
    return pool[0];
  }

  /** where a float sits for someone at a spot */
  floatAt(spotId: string | null) { return this.bobberAt(spotId); }
  /** my catch is up out of the water and in my wings: my line and float are reeled in */
  reeling = false;
  private bobberAt(spotId: string | null) {
    const s = FISH_SPOTS.find((f) => f.id === spotId);
    if (!s) return null;
    return new THREE.Vector3(s.x + Math.sin(s.ry) * 3.4, -0.32, s.z + Math.cos(s.ry) * 3.4);
  }

  update(dt: number, t: number, fishers: { id: string; chick: Chick; spot: string | null; me: boolean }[], fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
    // my own fishing: cast, wait, bite, and back again
    if (this.phase !== 'off') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.phase === 'casting' || this.phase === 'done') { this.phase = 'waiting'; this.timer = 4 + Math.random() * 8; }
        else if (this.phase === 'waiting') { this.phase = 'bite'; this.timer = 1.3; this.onBite(); }
        else if (this.phase === 'bite') { this.onMiss('late'); this.phase = 'waiting'; this.timer = 3 + Math.random() * 6; }
      }
    }
    // lines and floats for everyone fishing
    const seen = new Set<string>();
    const tip = new THREE.Vector3();
    for (const f of fishers) {
      const bob = this.bobberAt(f.spot);
      if (!bob || !f.chick.rodTip(tip)) continue;
      seen.add(f.id);
      let l = this.lines.get(f.id);
      if (!l) {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff }));
        line.frustumCulled = false;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), toon('#ff5a4f')); b.add(outline(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon('#ffffff')), 1.0)).position.y = 0.09;
        this.scene.add(line, b); markDynamic(line, b);
        l = { line, bob: b }; this.lines.set(f.id, l);
      }
      // the float bobs; it dips hard when a fish bites (and ripples)
      const biting = f.me && this.phase === 'bite';
      const cast = f.me && this.phase === 'casting' ? 1 - Math.max(0, this.timer) : 1;
      bob.lerpVectors(tip.clone().setY(tip.y - 0.5), bob, Math.min(1, cast));
      bob.y += biting ? -0.18 + Math.sin(t * 30) * 0.06 : Math.sin(t * 2 + f.id.length) * 0.04;
      l.bob.position.copy(bob);
      l.line.visible = l.bob.visible = !(f.me && this.reeling) && !f.chick.hug.visible;
      const pos = l.line.geometry.attributes.position as THREE.BufferAttribute;
      const mid = tip.clone().lerp(bob, 0.5); mid.y -= 0.35;
      pos.setXYZ(0, tip.x, tip.y, tip.z); pos.setXYZ(1, mid.x, mid.y, mid.z); pos.setXYZ(2, bob.x, bob.y, bob.z); pos.needsUpdate = true;
      if (biting && Math.random() < dt * 6) fx.spawn('!', '#ffffff', bob.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(0, 0.6, 0), 0.5, 0.5);
    }
    for (const [id, l] of this.lines) if (!seen.has(id)) { this.scene.remove(l.line, l.bob); this.lines.delete(id); }
    // the fisherman greets you
    const fp = this.fisherman.root.position;
    if (me && Math.hypot(me.x - fp.x, me.z - fp.z) < 4 && t - this.greeted > 40) {
      this.greeted = t;
      const lines = ['坐在碼頭邊就能釣魚喔！', '浮標往下沉的時候，趕快收竿！', '晚上會有發光的燈籠魚喔', '聽說有人釣到過寶箱……'];
      this.fisherman.say(lines[Math.floor(Math.random() * lines.length)]); this.fisherman.playEmote('wave');
    }
    if (me && Math.hypot(me.x - fp.x, me.z - fp.z) < 40) this.fisherman.update(dt, t, fx, camDir);
  }
}
