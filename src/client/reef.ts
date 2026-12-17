import * as THREE from 'three';
import { lazyRoom } from './lazy';
import { DIVE_POINT, DIVE_SHOP, DOCK, REEF, REEF_CHESTS, REEF_ROPE, REEF_SURFACE, dockAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { buildDiveShop } from './diveshop';
import { anemone, boulder, brainCoral, branchCoral, causticsTexture, fishModel, kelpPlant, seaFan, starfish, tubeSponge } from './reefparts';
import { loft } from './boats';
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
  private turtle!: THREE.Group;
  private surface!: THREE.Mesh;
  private surfaceGlints: THREE.Texture | null = null;
  private rays: THREE.Mesh[] = [];
  private lids = new Map<string, { lid: THREE.Object3D; open: number; until: number }>();
  private vents: THREE.Vector3[] = [];
  private ventT = 0;
  private caustics: THREE.Texture | null = null;
  diveKeeper!: Chick;

  private built = false;
  constructor(scene: THREE.Scene, col: Colliders) {
    const g = this.group; g.position.set(REEF.x, 0, REEF.z); scene.add(g);
    lazyRoom(REEF, () => this.buildReef(col));
    this.buildIsland(scene, col);
  }
  /** the reef itself, down under the sea: built the first time someone dives (lazy.ts) */
  private buildReef(col: Colliders) {
    const g = this.group; this.built = true;
    const W = REEF.w, D = REEF.d;
    // the water all around: no walls, just open water. A great dome seen from inside, bright toward
    // the surface and deep blue below, the same blue as the fog at eye level, so the sand and the
    // rocks fade away into it in every direction
    { const dome = new THREE.SphereGeometry(80, 32, 20), p = dome.attributes.position as THREE.BufferAttribute, cols: number[] = [], c = new THREE.Color();
      const hi = new THREE.Color('#6cc6ec'), mid = new THREE.Color('#1a6aa0'), lo = new THREE.Color('#0c3e66');
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 80; c.copy(y > 0 ? mid.clone().lerp(hi, Math.min(1, y * 1.6)) : mid.clone().lerp(lo, Math.min(1, -y * 2))); cols.push(c.r, c.g, c.b); }
      dome.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const water = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })); water.position.y = 2; g.add(water); } // (it hides whatever lies beyond it: the island far off must not show through the water)
    // the sea floor: painted sand with soft ripples, stretching far out until the water swallows it
    const SF = 170;
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sx = sc.getContext('2d')!; sx.fillStyle = '#e9d9a8'; sx.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 7; k++) { const gr = sx.createLinearGradient(0, k * 18, 0, k * 18 + 18); gr.addColorStop(0, 'rgba(255,248,220,0.5)'); gr.addColorStop(0.5, 'rgba(200,175,120,0.25)'); gr.addColorStop(1, 'rgba(255,248,220,0)'); sx.fillStyle = gr; sx.beginPath(); sx.moveTo(0, k * 18); for (let xx = 0; xx <= 128; xx += 8) sx.lineTo(xx, k * 18 + Math.sin(xx / 20.37 * Math.PI * 2 / 2 + k) * 3); sx.lineTo(128, k * 18 + 18); sx.lineTo(0, k * 18 + 18); sx.fill(); }
    for (let k = 0; k < 500; k++) { sx.fillStyle = `rgba(${k % 2 ? 120 : 255},${k % 2 ? 100 : 250},${k % 2 ? 70 : 230},0.18)`; sx.fillRect((k * 37) % 128, (k * 71) % 128, 1, 1); } // grains
    const st = new THREE.CanvasTexture(sc); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(SF / 5, SF / 5); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 8;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(SF, SF), toon('#ffffff', { map: st }));
    sand.rotation.x = -Math.PI / 2; sand.position.y = 0.01; g.add(sand);
    // the surface far overhead, seen from below: bright water crossed by the same moving net of light,
    // fading into the blue toward the distance
    const wt = causticsTexture(); wt.repeat.set(SF / 9, SF / 9);
    this.surface = new THREE.Mesh(new THREE.PlaneGeometry(SF, SF), new THREE.MeshBasicMaterial({ color: '#5cc0ea', map: null }));
    this.surface.rotation.x = Math.PI / 2; this.surface.position.y = REEF_SURFACE; g.add(this.surface);
    const glints = new THREE.Mesh(new THREE.PlaneGeometry(SF, SF), new THREE.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glints.rotation.x = Math.PI / 2; glints.position.y = REEF_SURFACE - 0.02; g.add(glints); this.surfaceGlints = wt;
    // light coming down through the water
    const rayM = new THREE.MeshBasicMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let k = 0; k < 9; k++) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.4, REEF_SURFACE, 12, 1, true), rayM);
      r.position.set((rnd() - 0.5) * (W - 10), REEF_SURFACE / 2, (rnd() - 0.5) * (D - 10)); r.rotation.z = 0.25; g.add(r); this.rays.push(r);
    }
    // rocky edges so the sea floor doesn't just stop
    for (let k = 0; k < 46; k++) {
      const side = k % 4, u = rnd() - 0.5;
      const x = side < 2 ? u * W : (side === 2 ? -1 : 1) * (W / 2 - 1);
      const z = side < 2 ? (side === 0 ? -1 : 1) * (D / 2 - 1) : u * D;
      const rk = boulder(1.4 + rnd() * 2.2, k * 3.1);
      rk.position.set(x, 0.3, z); rk.rotation.y = rnd() * 6; rk.scale.y = 0.7 + rnd() * 0.6; g.add(rk);
    }
    // a few boulders out on the sand too, with weed on top
    for (const [bx, bz, bs] of [[-3, -12, 1.2], [8, 8, 0.9], [-20, 6, 1.0], [2, 15, 0.7]]) { const rk = boulder(bs, bx * 7); rk.position.set(bx, 0.2, bz); g.add(rk); col.circles.push({ x: REEF.x + bx, z: REEF.z + bz, r: bs + 0.2 }); }
    // dappled light dancing on the sand
    this.caustics = causticsTexture(); this.caustics.repeat.set(SF / 7, SF / 7);
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(SF, SF), new THREE.MeshBasicMaterial({ map: this.caustics, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    cm.rotation.x = -Math.PI / 2; cm.position.y = 0.03; g.add(cm);
    // starfish and shells scattered on the sand
    for (let k = 0; k < 14; k++) { const sf = starfish(['#ff7a4a', '#ff9fb1', '#ffb347', '#c97bd6'][k % 4]); sf.position.set((rnd() - 0.5) * (W - 8), 0.02, (rnd() - 0.5) * (D - 8)); sf.rotation.y = rnd() * 6; sf.scale.setScalar(0.8 + rnd() * 0.6); g.add(sf); }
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
        if (kind === 0) { // staghorn coral, forking and tapering
          const bc = branchCoral(c, k * 1.7 + x); bc.scale.setScalar(1.1 + rnd() * 0.6); o.add(bc);
        } else if (kind === 1) { // brain coral with its grooves
          o.add(brainCoral(c, 0.7 + rnd() * 0.4));
          if (rnd() < 0.6) { const ts = tubeSponge(coralCols[(k + 2) % coralCols.length], k); ts.position.set(0.9, 0, 0.3); o.add(ts); }
        } else if (kind === 2) { // a sea fan, with a little anemone at its foot
          const f = seaFan(c, 1.4 + rnd() * 0.8); f.rotation.y = rnd() * 3; o.add(f);
        } else { // anemone
          const an = anemone(c, this.kelp); an.scale.setScalar(1.2 + rnd() * 0.5); o.add(an);
        }
        col.circles.push({ x: REEF.x + x, z: REEF.z + z, r: kind === 1 ? 0.8 : 0.5 });
      }
    };
    placeCoral(-16, -8, 16, 22);
    placeCoral(-6, 10, 14, 12);
    placeCoral(6, -2, 8, 6);

    // kelp forest: tall swaying strands
    for (let k = 0; k < 26; k++) {
      const x = 14 + rnd() * 12, z = 2 + rnd() * 14;
      const plant = kelpPlant(4.5 + rnd() * 3, k, this.kelp); plant.position.set(x, 0, z); g.add(plant);
      col.circles.push({ x: REEF.x + x, z: REEF.z + z, r: 0.3 });
    }

    // the old shipwreck lying on its side
    const ship = new THREE.Group(); ship.position.set(12, 0, -12); ship.rotation.set(0, -0.5, 0.35); g.add(ship);
    // an old wooden hull lying on its side: planked sides with a broken hole showing the ribs,
    // a snapped mast with a torn sail, barnacles and weed growing on it
    const dark = toon('#5c4532');
    const hw = (t: number) => 1.6 * Math.sin(Math.PI * (0.08 + t * 0.84)) + 0.1, keel = (t: number) => -0.2 + Math.pow(Math.abs(t - 0.5) * 2, 3) * 0.9;
    const hullG = loft(20, (t) => {
      const w = hw(t), k = keel(t), pts: [number, number, number][] = [];
      const half: [number, number, number][] = [[w, 2.4, 1], [w * 1.02, 1.6, 0.7], [w * 0.85, 0.7, 0.4], [w * 0.4, 0.15 + k * 0.5, 0.1], [0, k, 0]];
      for (const [px, py, bb] of half) pts.push([-px, py, bb]);
      for (let i = half.length - 2; i >= 0; i--) { const [px, py, bb] = half[i]; pts.push([px, py, bb]); }
      return { z: -5 + t * 11, pts };
    });
    hullG.rotateY(Math.PI / 2);
    const plankTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!; for (let k = 0; k < 8; k++) { x.fillStyle = ['#7a5c3e', '#6e5236', '#836446'][k % 3]; x.fillRect(0, k * 8, 64, 8); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, k * 8 + 7, 64, 1); } x.fillStyle = 'rgba(90,140,90,0.35)'; for (let k = 0; k < 30; k++) x.fillRect(Math.random() * 64, Math.random() * 64, 3, 2); const t2 = new THREE.CanvasTexture(c); t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(4, 1); t2.colorSpace = THREE.SRGBColorSpace; return t2; })();
    // the hull's uv from its position so the planks run along it
    { const pp = hullG.attributes.position as THREE.BufferAttribute, uv: number[] = []; for (let i = 0; i < pp.count; i++) uv.push(pp.getX(i) / 3, pp.getY(i) / 0.6); hullG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    const hullM = new THREE.Mesh(hullG, new THREE.MeshLambertMaterial({ map: plankTex, side: THREE.DoubleSide })); ship.add(hullM);
    // ribs showing through the broken middle, and the deck beams
    for (let k = -1; k <= 2; k++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.1, 6, 16, Math.PI), dark); rib.rotation.set(0, Math.PI / 2, Math.PI); rib.position.set(k * 0.9, 2.3, 0); ship.add(rib); }
    for (let k = -4; k <= 5; k += 1.6) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 3.0), dark); beam.position.set(k, 2.35, 0); ship.add(beam); }
    // the snapped mast and a torn sail
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 3.6, 10), dark); mast.position.set(-1, 4.0, 0); mast.rotation.z = 0.5; ship.add(mast);
    const sailG = new THREE.PlaneGeometry(2.2, 1.6, 6, 4); { const sp2 = sailG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < sp2.count; i++) sp2.setZ(i, Math.sin(sp2.getX(i) * 2) * 0.15); }
    const sailTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d')!; x.fillStyle = '#e6dcc0'; x.fillRect(0, 0, 64, 48); x.clearRect(40, 26, 18, 22); x.clearRect(10, 36, 10, 12); return new THREE.CanvasTexture(c); })();
    const sail = new THREE.Mesh(sailG, new THREE.MeshLambertMaterial({ map: sailTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })); sail.position.set(-1.7, 5.1, 0.05); sail.rotation.z = 0.5; ship.add(sail);
    // portholes with brass rims, barnacles and weed
    for (let k = 0; k < 4; k++) { const ph = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), INK); ph.position.set(-3 + k * 2, 1.5, hw(0.2 + k * 0.17) + 0.02); ship.add(ph); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 6, 16), toon('#b58a3a')); rim.position.copy(ph.position); ship.add(rim); }
    for (let k = 0; k < 30; k++) { const bn = new THREE.Mesh(new THREE.SphereGeometry(0.06 + rnd() * 0.05, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d9d4c4')); const t2 = rnd(); bn.position.set(-5 + t2 * 11, 0.3 + rnd() * 1.4, hw(t2) * 0.98); bn.rotation.x = Math.PI / 2; ship.add(bn); }
    for (let k = 0; k < 6; k++) { const kp = kelpPlant(1.5 + rnd() * 1.5, k + 50, this.kelp); kp.position.set(-4 + k * 1.8, 2.4, -0.8 + rnd() * 1.6); kp.scale.setScalar(0.6); ship.add(kp); }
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
      { col: '#ff8a3c', n: 9, cx: -14, cz: -6, r: 6, y: 2.2, speed: 0.35, size: 0.8, stripe: '#ffffff' },
      { col: '#ffd447', n: 12, cx: 4, cz: 6, r: 8, y: 3.4, speed: -0.25, size: 0.7, stripe: undefined as string | undefined },
      { col: '#5b8def', n: 8, cx: 18, cz: -4, r: 5, y: 4.2, speed: 0.3, size: 1.0, stripe: '#ffd447' },
      { col: '#ff7aa8', n: 7, cx: -8, cz: 12, r: 4, y: 1.6, speed: -0.45, size: 0.7 },
      { col: '#7ee7d6', n: 10, cx: 20, cz: 10, r: 4, y: 2.8, speed: 0.4, size: 0.6 },
    ];
    for (const s of schoolDefs) {
      const fish: THREE.Object3D[] = [];
      for (let k = 0; k < s.n; k++) {
        const f = fishModel(s.col, s.size * 1.6 * (0.8 + rnd() * 0.4), s.stripe);
        Object.assign(f.userData, { off: (k / s.n) * Math.PI * 2 + rnd() * 0.3, dy: (rnd() - 0.5) * 1.2, dr: (rnd() - 0.5) * 1.6 });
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

  }
  private buildIsland(scene: THREE.Scene, col: Colliders) {
    // ---- on the island: a diving board at the end of the pier, and the dive shop ----
    const ry = Math.atan2(DOCK.dir.x, DOCK.dir.z);
    // a springboard bolted to the end of the pier: a hinge block on the planks, the board resting
    // on a fulcrum stand and running out past the end over the water, a rail either side of its
    // root, and a swim ladder down the pier's side into the sea
    {
      const sb = new THREE.Group(); const o = dockAt(DOCK.len - 0.5, 0); sb.position.set(o.x, 0.06, o.z); sb.rotation.y = ry; scene.add(sb);
      const steel = new THREE.MeshPhongMaterial({ color: '#dfe4ea', shininess: 80 }), base = toon('#8a8f98');
      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.3), base); hinge.position.set(0, 0.09, 0); sb.add(hinge);
      const fulcrum = new THREE.Group(); fulcrum.position.z = 0.9; sb.add(fulcrum);
      for (const s2 of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.5), base); leg.position.set(s2 * 0.3, 0.09, 0); fulcrum.add(leg); }
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 12).rotateZ(Math.PI / 2), steel); roller.position.y = 0.17; // just under the board, which rises a little toward its tip fulcrum.add(roller);
      // the board: a long rounded plank, thicker at the root, blue with a sandy non-slip top
      const shape = new THREE.Shape(); const L = 2.9, Wd = 0.5;
      shape.moveTo(-Wd / 2, 0); shape.lineTo(Wd / 2, 0); shape.lineTo(Wd / 2, L - 0.25); shape.quadraticCurveTo(Wd / 2, L, 0, L); shape.quadraticCurveTo(-Wd / 2, L, -Wd / 2, L - 0.25); shape.lineTo(-Wd / 2, 0);
      const bg = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }); bg.rotateX(Math.PI / 2); // lies flat, running along +z
      const board = new THREE.Mesh(bg, toon('#3b6fd8')); board.position.set(0, 0.25, -0.1); board.rotation.x = -0.06; sb.add(outline(board, 1.03));
      const grip = new THREE.Mesh(new THREE.PlaneGeometry(Wd - 0.08, L - 0.4), toon('#e8dcc0')); grip.rotation.x = -Math.PI / 2; grip.position.set(0, 0.017, L / 2 - 0.1); board.add(grip);
      for (const s2 of [-1, 1]) {
        // a bent steel rail each side of the root: up from the planks, along, and back down
        const pts = [new THREE.Vector3(s2 * 0.42, 0, -0.35), new THREE.Vector3(s2 * 0.42, 0.85, -0.25), new THREE.Vector3(s2 * 0.42, 0.9, 0.3), new THREE.Vector3(s2 * 0.42, 0.55, 0.75), new THREE.Vector3(s2 * 0.42, 0, 0.8)];
        sb.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 8), steel));
        for (const z of [-0.35, 0.8]) { const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), steel); foot.position.set(s2 * 0.42, 0.01, z); sb.add(foot); }
      }
      // the ladder over the side, down into the water
      const lad = new THREE.Group(); const lp = dockAt(DOCK.len - 2.6, DOCK.w / 2 + 0.12); lad.position.set(lp.x, 0, lp.z); lad.rotation.y = ry + Math.PI / 2; scene.add(lad);
      for (const s2 of [-1, 1]) lad.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s2 * 0.25, -1.6, 0.12), new THREE.Vector3(s2 * 0.25, 0.1, 0.12), new THREE.Vector3(s2 * 0.25, 0.75, 0.05), new THREE.Vector3(s2 * 0.25, 0.8, -0.2), new THREE.Vector3(s2 * 0.25, 0.06, -0.3)]), 30, 0.025, 8), steel));
      for (let k = 0; k < 4; k++) { const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8).rotateZ(Math.PI / 2), steel); rung.position.set(0, -1.4 + k * 0.38, 0.12); lad.add(rung); }
    }
    // the sign: a painted board on two posts at the end of the pier
    const ds = dockAt(DOCK.len - 1.0, 1.1); // facing you as you walk out, beside the board (the life ring is on the other side)
    const signG = new THREE.Group(); signG.position.set(ds.x, 0.06, ds.z); signG.rotation.y = ry + Math.PI; scene.add(signG);
    for (const s2 of [-1, 1]) { const lp = dockAt(DOCK.len - 1.0, 1.1 + s2 * 0.62); col.circles.push({ x: lp.x, z: lp.z, r: 0.15 }); }
    const face = (() => {
      const c = document.createElement('canvas'); c.width = 400; c.height = 240; const x = c.getContext('2d')!;
      x.fillStyle = '#fff6df'; x.fillRect(0, 0, 400, 240);
      x.fillStyle = '#2a5fc8'; x.fillRect(0, 0, 400, 86);
      x.fillStyle = '#ffffff'; x.font = `900 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('潛水點', 150, 46);
      x.font = `900 24px ${FONT}`; x.fillText('DIVE POINT', 316, 46);
      // the diver-down flag: red with a white diagonal stripe
      x.fillStyle = '#d8262e'; x.fillRect(24, 106, 96, 72); x.strokeStyle = '#ffffff'; x.lineWidth = 14; x.beginPath(); x.moveTo(24, 106); x.lineTo(120, 178); x.stroke();
      x.fillStyle = '#4a3426'; x.textAlign = 'left'; x.font = `900 28px ${FONT}`; x.fillText('水深約 5 公尺', 140, 122); x.fillText('穿好泳衣再下水', 140, 160);
      x.font = `700 20px ${FONT}`; x.fillStyle = '#8a6a4e'; x.fillText('裝備請到岸邊潛水店', 140, 206);
      x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.strokeRect(4, 4, 392, 232);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.78), new THREE.MeshLambertMaterial({ map: t }));
    })();
    face.position.set(0, 1.45, 0.045); signG.add(face);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.88, 0.07), toon('#7a5536')); backing.position.set(0, 1.45, 0); signG.add(backing);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.24), toon('#5c3f28')); roof.position.set(0, 1.93, 0.02); roof.rotation.x = -0.15; signG.add(roof);
    for (const s2 of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.95, 8), toon('#7a5536')); leg.position.set(s2 * 0.62, 0.97, -0.06); signG.add(leg); }
    const shop = new THREE.Group(); shop.position.set(DIVE_SHOP.x, 0, DIVE_SHOP.z); shop.rotation.y = ry + Math.PI; scene.add(shop);
    const shopPos = V(0, 0, -2.2);
    buildDiveShop(shop, shopPos.z);
    shop.updateMatrixWorld(true);
    const hutW = shop.localToWorld(shopPos.clone());
    col.circles.push({ x: hutW.x, z: hutW.z, r: 2.0 });
    for (const lp of [V(2.3, 0, shopPos.z + 1.8), V(-2.6, 0, shopPos.z + 2.2), V(-2.1, 0, shopPos.z - 0.3)]) { const w = shop.localToWorld(lp); col.circles.push({ x: w.x, z: w.z, r: 0.6 }); }
    // the tank rack, the rinse tank, the flagpole and the surfboard (see diveshop.ts for where they stand)
    for (const [lx, lz, r] of [[1.7 + 0.6, 1.2 + 0.6, 0.55], [-1.7 - 0.9, 1.2 + 1.0, 0.6], [-1.7 - 0.4, -1.2 - 0.2, 0.15], [-0.9, 1.2 + 0.95, 0.3], [1.0, 1.2 + 2.3, 0.4]] as const) { const w = shop.localToWorld(V(lx, 0, shopPos.z + lz)); col.circles.push({ x: w.x, z: w.z, r }); }
    const kp = shop.localToWorld(V(0, 0, shopPos.z + 0.55));
    this.diveKeeper = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'none', name: '潛水教練企鵝', npc: true });
    this.diveKeeper.setWear('ring-blue');
    col.circles.push({ x: kp.x, z: kp.z, r: 0.6 });
    this.diveKeeper.root.position.set(kp.x, 0.4, kp.z); this.diveKeeper.root.rotation.y = ry + Math.PI; scene.add(this.diveKeeper.root);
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
    if (!here || !this.built) return;
    for (const k of this.kelp) k.m.rotation.z = Math.sin(t * 1.1 + k.ph) * 0.12, k.m.rotation.x = Math.cos(t * 0.8 + k.ph) * 0.08;
    for (const s of this.schools) {
      for (const f of s.fish) {
        const u = f.userData as { off: number; dy: number; dr: number };
        const a = t * s.speed + u.off, r = s.r + u.dr;
        f.position.set(s.cx + Math.cos(a) * r, s.y + u.dy + Math.sin(t * 2 + u.off) * 0.15, s.cz + Math.sin(a) * r);
        // face along the loop
        f.rotation.y = Math.atan2(-Math.sin(a) * Math.sign(s.speed), Math.cos(a) * Math.sign(s.speed));
        const tl = f.userData.tail as THREE.Object3D | undefined; if (tl) tl.rotation.y = Math.sin(t * 9 + u.off) * 0.4;
      }
    }
    const ta = t * 0.06;
    this.turtle.position.set(Math.cos(ta) * 20, 5 + Math.sin(t * 0.5) * 0.6, Math.sin(ta) * 13);
    this.turtle.rotation.y = Math.atan2(-Math.sin(ta) * 20, Math.cos(ta) * 13);
    for (const c of this.turtle.children) if (c.name.startsWith('fl')) c.rotation.z = Math.sin(t * 2 + (c.name.includes('-') ? 0 : Math.PI)) * 0.4;
    this.surfaceGlints?.offset.set(t * 0.01, t * 0.007);
    if (this.caustics) this.caustics.offset.set(Math.sin(t * 0.13) * 0.4 + t * 0.02, Math.cos(t * 0.11) * 0.4);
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
