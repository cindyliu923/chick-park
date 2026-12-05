import * as THREE from 'three';
import { markDynamic, mergeGroup } from './bake';
import { softCone } from './soft';
import { SEA_Y, BANANA, BANANA_BOARD, SLIDE, SWAN, SWAN_BOARD, WATERFUN, bananaPose, swanPose, wfAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { bananaBoat, speedboat, swanBoat } from './boats';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';

// 水上樂園: the banana boat (towed by a penguin's speedboat), swan boats, their jetties,
// and the water slide in the 5F pool. Boats follow the shared clock (see shared/constants.ts).

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.strokeRect(4, 4, c.width - 8, c.height - 8);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  // readable from both sides (a double-sided plane would read mirrored from behind)
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: t });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), back = front.clone(); back.rotation.y = Math.PI;
  g.add(front, back);
  return g;
}

/** the slide's path: a turn round the tower, then a straight chute down into the pool */
export const slideCurve = (() => {
  const pts: THREE.Vector3[] = [];
  const cx = SLIDE.x - 1.2, cz = SLIDE.z;
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI / 2 + (k / 12) * Math.PI; // half a turn round the tower, from the east side to the west
    pts.push(V(cx + Math.sin(a) * 1.8, SLIDE.top - (k / 12) * 2.2, cz + Math.cos(a) * 1.8));
  }
  const last = pts[pts.length - 1];
  pts.push(V(last.x - 2.2, 0.9, last.z - 1.0), V(last.x - 4.6, 0.2, last.z - 2.2));
  return new THREE.CatmullRomCurve3(pts);
})();

/** lights of the water park: bollard tops, arch strips (warm at night), and the slide's neon rings */
export const parkGlow = new THREE.MeshBasicMaterial({ color: '#f4f6fb' });
const parkWood = new THREE.MeshLambertMaterial({ color: '#b5875a' });
export const slideRings = ['#ff8fd1', '#7ee7ff', '#c79bff', '#9fffcf'].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6 }));

export class WaterFun {
  private banana = new THREE.Group();
  private speedboat = new THREE.Group();
  private rope: THREE.Mesh;
  private swans: THREE.Group[] = [];
  private wakeT = 0;
  private prop: THREE.Group | null = null;
  driver: Chick;
  /** the pool's slide, shown only on the pool floor */
  readonly slide = new THREE.Group();

  constructor(scene: THREE.Scene, col: Colliders) {
    const ry = WATERFUN.a; // facing out to sea
    // two little jetties
    const post = toon('#8a6a4a');
    for (const [b, len] of [[BANANA_BOARD, 7], [SWAN_BOARD, 7]] as const) {
      const j = new THREE.Group(); j.position.set(b.x, 0, b.z); j.rotation.y = ry; scene.add(j);
      // planks laid across two stringers, each a slightly different shade, with gaps between
      for (const sx of [-0.85, 0.85]) j.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, len).translate(sx, 0.1, len / 2 - 0.5), post));
      for (let k = 0, n = Math.floor(len / 0.3); k < n; k++) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.26), toon(['#c79a6a', '#b98a5a', '#d1a676'][k % 3]));
        pl.position.set(0, 0.31, -0.5 + 0.15 + k * 0.3); pl.rotation.y = ((k * 7) % 5 - 2) * 0.004; j.add(pl);
      }
      for (const s of [-1, 1]) for (const k of [1, 3.5, 6]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.6, 10), post); p.position.set(s * 1.1, -0.15, k); j.add(p);
        // old tyres hung on the posts as fenders, and a cleat on the deck
        const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.08, 8, 16), toon('#2b2b30')); tyre.rotation.y = Math.PI / 2; tyre.position.set(s * 1.26, -0.05, k); j.add(tyre);
        const cleat = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 3, 6), toon('#8f969e')); cleat.rotation.x = Math.PI / 2; cleat.position.set(s * 1.0, 0.37, k + 0.4); j.add(cleat);
      }
    }
    // the sign over the beach
    const c = WATERFUN.center;
    const arch = new THREE.Group(); arch.position.set(c.x + WATERFUN.out.x * 2.5, 0, c.z + WATERFUN.out.z * 2.5); arch.rotation.y = ry; scene.add(arch);
    const steel = toon('#c9d3de');
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.2, 12), steel); p.position.set(s * 3.2, 2.1, 0); arch.add(outline(p, 1.08));
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.6, 0.06), parkGlow); strip.position.set(s * 3.2 - s * 0.17, 2.0, 0.1); arch.add(strip);
      col.circles.push({ x: arch.position.x + WATERFUN.side.x * s * 3.2, z: arch.position.z + WATERFUN.side.z * s * 3.2, r: 0.3 });
    }
    const curve = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.1, 8, 40, Math.PI), steel); curve.position.y = 4.2; arch.add(outline(curve, 1.1));
    for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI, sp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), steel); sp.position.set(Math.cos(a) * 2.75, 4.2 + Math.sin(a) * 2.75 - 0.35, 0); sp.rotation.z = a - Math.PI / 2; arch.add(sp); }
    // a wooden board hung from the arch, with warm letters that glow after dark
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 0.14), parkWood); board.position.y = 3.85; arch.add(outline(board, 1.04));
    for (const sx of [-1.6, 1.6]) arch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4).translate(sx, 4.6, 0), steel));
    const sign = label('水上樂園 🍌🦢', 4.2, 0.75, '#f6e7c8', '#3b5bb5', 80); sign.position.set(0, 3.85, -0.08); sign.rotation.y = Math.PI; arch.add(sign);
    const sign2 = label('水上樂園 🍌🦢', 4.2, 0.75, '#f6e7c8', '#3b5bb5', 80); sign2.position.set(0, 3.85, 0.08); arch.add(sign2);
    // glowing bollards along the water's edge, leaving the two jetties clear
    for (let l = -15; l <= 15; l += 3.4) {
      if (Math.abs(l + 6) < 2 || Math.abs(l - 7) < 2) continue;
      const p = wfAt(101.2, l), bol = new THREE.Group(); bol.position.set(p.x, 0, p.z); scene.add(bol);
      bol.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 12).translate(0, 0.47, 0), toon('#3b5bb5')), 1.06));
      bol.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12).translate(0, 0.98, 0), parkGlow));
      col.circles.push({ x: p.x, z: p.z, r: 0.25 });
    }
    // a floating platform out in the water, with a tower and a see-through tube slide ringed with neon
    {
      const base = wfAt(111, 19), deck = new THREE.Group(); deck.position.set(base.x, 0, base.z); deck.rotation.y = ry; scene.add(deck);
      deck.add(outline(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 4.2).translate(0, 0.05, 0), toon('#ffffff')), 1.03));
      deck.add(new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 4.3).translate(0, 0.25, 0), toon('#e8473f')));
      for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) deck.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5, 8).translate(ox, 2.7, oz), steel));
      deck.add(outline(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 3.2).translate(0, 5.2, 0), toon('#7ec8ff')), 1.04));
      deck.updateMatrixWorld(true);
      const L = (x: number, y: number, z: number) => deck.localToWorld(new THREE.Vector3(x, y, z));
      const path = new THREE.CatmullRomCurve3([L(0, 5.3, 1.4), L(0, 5.0, 4.5), L(4.5, 4.0, 7), L(8, 3.2, 3.5), L(6, 2.4, -1.5), L(9, 1.4, -5), L(13, 0.3, -6)]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 120, 0.6, 16, false), new THREE.MeshLambertMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
      scene.add(tube);
      for (let k = 1; k < 24; k++) {
        const u = k / 24, p = path.getPointAt(u), tn = path.getTangentAt(u);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 24), slideRings[k % slideRings.length]);
        ring.position.copy(p); ring.lookAt(p.clone().add(tn)); scene.add(ring);
      }
      // the struts holding the tube up
      for (const u of [0.3, 0.55, 0.78]) { const p = path.getPointAt(u); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, p.y + 0.6, 6), steel); st.position.set(p.x, (p.y - 0.6) / 2, p.z); scene.add(st); }
    }
    const b1 = label('香蕉船 🍌', 1.8, 0.5, '#ffffff', '#3b5bb5', 56); b1.position.set(BANANA_BOARD.x - WATERFUN.out.x * 0.8, 1.7, BANANA_BOARD.z - WATERFUN.out.z * 0.8); b1.rotation.y = ry + Math.PI; scene.add(b1);
    const b2 = label('天鵝船 🦢', 1.8, 0.5, '#ffffff', '#ff7aa8', 56); b2.position.set(SWAN_BOARD.x - WATERFUN.out.x * 0.8, 1.7, SWAN_BOARD.z - WATERFUN.out.z * 0.8); b2.rotation.y = ry + Math.PI; scene.add(b2);
    for (const b of [b1, b2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), INK); p.position.set(b.position.x, 0.75, b.position.z); scene.add(p); }

    // the banana boat, and the speedboat that tows it (boats.ts)
    this.banana.add(mergeGroup(bananaBoat(BANANA.seats)));
    scene.add(this.banana); markDynamic(this.banana);
    const sbHull = speedboat(); this.speedboat.add(sbHull); const propKeep = sbHull.userData.prop as THREE.Object3D; markDynamic(propKeep); mergeGroup(sbHull); this.prop = sbHull.userData.prop as THREE.Group;
    this.driver = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'hat', name: '船長企鵝', npc: true });
    this.driver.activity = 'drive'; this.driver.root.position.set(0.28, 0.12, -0.2); this.speedboat.add(this.driver.root);
    scene.add(this.speedboat); markDynamic(this.speedboat);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5), toon('#fff6df')); scene.add(this.rope); markDynamic(this.rope);

    // swan pedal boats
    for (let k = 0; k < SWAN.boats; k++) { const g = mergeGroup(swanBoat(k === 0)); scene.add(g); this.swans.push(g); }

    // the water slide in the 5F pool: a tower with a ladder and a blue chute
    scene.add(this.slide); this.slide.visible = false;
    const tower = new THREE.Group(); tower.position.set(SLIDE.x - 1.2, 0, SLIDE.z); this.slide.add(tower);
    for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, SLIDE.top, 8), toon('#ffffff')); p.position.set(ox, SLIDE.top / 2, oz); tower.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.15, 2.0), toon('#ffd447')); top.position.y = SLIDE.top - 0.1; tower.add(outline(top, 1.04));
    const lad = new THREE.Group(); lad.position.set(0, 0, 0.95); tower.add(lad);
    for (const s of [-1, 1]) { const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, SLIDE.top + 0.6, 6), toon('#d7dde6')); rl.position.set(s * 0.35, (SLIDE.top + 0.6) / 2, 0); lad.add(rl); }
    for (let k = 1; k < 9; k++) { const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), toon('#d7dde6')); rung.rotation.z = Math.PI / 2; rung.position.y = k * (SLIDE.top / 8.5); lad.add(rung); }
    const chute = new THREE.Mesh(new THREE.TubeGeometry(slideCurve, 80, 0.45, 12, false), toon('#5b8def', { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    this.slide.add(chute);
    const slideSign = label('溜滑梯 💦', 1.6, 0.45, '#ffffff', '#3b5bb5', 54); slideSign.position.set(SLIDE.ladder.x, 2.4, SLIDE.ladder.z + 0.3); this.slide.add(slideSign);
    col.circles.push({ x: tower.position.x, z: tower.position.z, r: 1.5 });
  }

  update(t: number, dt: number, now: number, fx: FX, camDir: THREE.Vector3, near: boolean) {
    const p = bananaPose(now);
    const bob = Math.sin(now * 3) * (p.moving ? 0.08 : 0.03);
    this.banana.position.set(p.x, SEA_Y + 0.22 + bob, p.z); this.banana.rotation.set(0, p.ry, p.moving ? Math.sin(now * 2.3) * 0.05 : 0);
    const fx_ = Math.sin(p.ry), fz = Math.cos(p.ry);
    const sb = V(p.x + fx_ * 6.5, 0, p.z + fz * 6.5);
    this.speedboat.position.set(sb.x, SEA_Y + 0.1 + Math.sin(now * 3.4) * 0.05, sb.z); this.speedboat.rotation.set(p.moving ? -0.07 : 0, p.ry, p.moving ? Math.sin(now * 1.7) * 0.03 : 0);
    if (this.prop) this.prop.rotation.z += dt * (p.moving ? 40 : 0);
    // tow rope from the speedboat's stern to the banana's nose
    const a = V(p.x + fx_ * 0.86, SEA_Y + 0.84, p.z + fz * 0.86), b = V(sb.x - fx_ * 1.8, SEA_Y + 0.55, sb.z - fz * 1.8), mid = a.clone().add(b).multiplyScalar(0.5);
    this.rope.position.copy(mid); this.rope.scale.y = a.distanceTo(b); this.rope.lookAt(b); this.rope.rotateX(Math.PI / 2);
    for (const [k, g] of this.swans.entries()) {
      const s = swanPose(k, now);
      g.position.set(s.x, SEA_Y + 0.12 + Math.sin(now * 1.4 + k) * 0.04, s.z); g.rotation.y = s.ry;
    }
    if (!near) return;
    this.driver.update(dt, t, fx, camDir);
    // spray behind the boats while they're out
    this.wakeT += dt;
    if (p.moving && this.wakeT > 0.12) {
      this.wakeT = 0;
      fx.spawn('∘', '#ffffff', V(sb.x - fx_ * 2, 0.2, sb.z - fz * 2), V((Math.random() - 0.5) * 1.5, 1.2, (Math.random() - 0.5) * 1.5), 0.8, 0.6 + Math.random() * 0.4);
    }
  }
}
