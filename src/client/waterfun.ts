import * as THREE from 'three';
import { softCone } from './soft';
import { BANANA, BANANA_BOARD, SLIDE, SWAN, SWAN_BOARD, WATERFUN, bananaPose, swanPose, wfAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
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
  driver: Chick;
  /** the pool's slide, shown only on the pool floor */
  readonly slide = new THREE.Group();

  constructor(scene: THREE.Scene, col: Colliders) {
    const ry = WATERFUN.a; // facing out to sea
    // two little jetties
    const plank = toon('#c49a6c'), post = toon('#8a6a4a');
    for (const [b, len] of [[BANANA_BOARD, 7], [SWAN_BOARD, 7]] as const) {
      const j = new THREE.Group(); j.position.set(b.x, 0, b.z); j.rotation.y = ry; scene.add(j);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, len), plank); deck.position.set(0, 0.25, len / 2 - 0.5); j.add(outline(deck, 1.03));
      for (const s of [-1, 1]) for (const k of [1, 3.5, 6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 8), post); p.position.set(s * 1.1, -0.3, k); j.add(p); }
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

    // the banana boat: a long yellow float with handles, a curled nose and two side floats
    const yel = toon('#ffd447');
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 4.2, 6, 14), yel); body.rotation.x = Math.PI / 2; body.position.z = -2.4; this.banana.add(outline(body, 1.04));
    const nose = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.3, 10, 16, Math.PI), yel); nose.rotation.y = Math.PI / 2; nose.position.set(0, 0.5, 0.1); this.banana.add(outline(nose, 1.05));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), toon('#7a5a2a')); tip.position.set(0, 1.0, -0.4); this.banana.add(tip);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 3.0, 4, 10), yel); f.rotation.x = Math.PI / 2; f.position.set(s * 0.75, -0.1, -2.6); this.banana.add(outline(f, 1.05)); }
    for (let k = 0; k < BANANA.seats; k++) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 6, 12, Math.PI), toon('#e8473f')); h.position.set(0, 0.45, -0.7 - k * 0.85); this.banana.add(h); }
    scene.add(this.banana);
    // the speedboat with its penguin driver
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 3.4), toon('#ffffff')); hull.position.y = 0.2; this.speedboat.add(outline(hull, 1.04));
    const bow = new THREE.Mesh(softCone(0.8, 1.4, 4), toon('#ffffff')); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.55); bow.position.set(0, 0.2, 2.35); this.speedboat.add(outline(bow, 1.04));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 3.44), toon('#e8473f')); stripe.position.y = 0.32; this.speedboat.add(stripe);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.06), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.6 })); glass.position.set(0, 0.75, 0.6); glass.rotation.x = -0.4; this.speedboat.add(glass);
    this.driver = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'hat', name: '船長企鵝', npc: true });
    this.driver.activity = 'drive'; this.driver.root.position.set(0, 0.1, -0.2); this.speedboat.add(this.driver.root);
    scene.add(this.speedboat);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5), toon('#fff6df')); scene.add(this.rope);

    // swan boats: white swans with a long neck, two seats inside
    for (let k = 0; k < SWAN.boats; k++) {
      const g = new THREE.Group();
      const white = toon(k === 0 ? '#ff9fc4' : '#ffffff');
      const hullS = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), white); hullS.scale.set(1, 0.7, 1.5); hullS.rotation.x = Math.PI; hullS.position.y = 0.35; g.add(outline(hullS, 1.03));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.12, 8, 24), toon('#ffb3c7')); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.5, 1); rim.position.y = 0.38; g.add(rim);
      const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.3, 1.3), V(0, 1.2, 1.7), V(0, 2.0, 1.5), V(0, 2.2, 1.85)]), 12, 0.16, 8), white); g.add(outline(neck, 1.06));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), white); head.position.set(0, 2.25, 1.85); g.add(outline(head, 1.06));
      const beak = new THREE.Mesh(softCone(0.1, 0.32, 8), toon('#ff8a3c')); beak.rotation.x = Math.PI / 2; beak.position.set(0, 2.2, 2.2); g.add(beak);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), INK); e.position.set(s * 0.17, 2.32, 1.98); g.add(e); }
      const wingS = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), white); wingS.scale.set(0.25, 0.6, 1.2); wingS.position.set(0, 0.85, -1.2); g.add(outline(wingS, 1.05));
      scene.add(g); this.swans.push(g);
    }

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
    this.banana.position.set(p.x, 0.05 + bob, p.z); this.banana.rotation.set(0, p.ry, p.moving ? Math.sin(now * 2.3) * 0.05 : 0);
    const fx_ = Math.sin(p.ry), fz = Math.cos(p.ry);
    const sb = V(p.x + fx_ * 6.5, 0, p.z + fz * 6.5);
    this.speedboat.position.set(sb.x, -0.05 + Math.sin(now * 3.4) * 0.06, sb.z); this.speedboat.rotation.set(p.moving ? -0.06 : 0, p.ry, 0);
    // tow rope from the speedboat's stern to the banana's nose
    const a = V(p.x, 0.75, p.z), b = V(sb.x - fx_ * 1.7, 0.5, sb.z - fz * 1.7), mid = a.clone().add(b).multiplyScalar(0.5);
    this.rope.position.copy(mid); this.rope.scale.y = a.distanceTo(b); this.rope.lookAt(b); this.rope.rotateX(Math.PI / 2);
    for (const [k, g] of this.swans.entries()) {
      const s = swanPose(k, now);
      g.position.set(s.x, -0.15 + Math.sin(now * 1.4 + k) * 0.05, s.z); g.rotation.y = s.ry;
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
