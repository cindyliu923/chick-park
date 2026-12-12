import * as THREE from 'three';
import { markDynamic, mergeGroup } from './bake';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { softCone } from './soft';
import { SEA_SLIDE, SEA_Y, BANANA, BANANA_BOARD, SLIDE, SWAN, SWAN_BOARD, SWAN_BERTHS, SWAN_JETTY, BANANA_JETTY, SWAN_LAKE, SWAN_SCALE, WATERFUN, bananaPose, shelfY, wfAt } from '../shared/constants';
import type { SwanView } from './swans';
import { Chick, INK, lookAtVisitor, outline, toon } from './chick';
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
  // it starts at the deck's edge with the trough's bottom level with the deck (so you sit straight in)
  const cx = SLIDE.x - 1.2, cz = SLIDE.z, R = 0.62, start = SLIDE.top + 0.08 + R;
  const pts: THREE.Vector3[] = [V(SLIDE.x1 - 0.1, start, cz)];
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI / 2 + (k / 12) * Math.PI; // half a turn round the tower, from the east side to the west
    pts.push(V(cx + Math.sin(a) * (1.8 + 0.25 * (1 - k / 12)), start - 0.15 - (k / 12) * 2.75, cz + Math.cos(a) * (1.8 + 0.25 * (1 - k / 12))));
  }
  const last = pts[pts.length - 1];
  pts.push(V(last.x - 2.2, 0.75, last.z - 1.0), V(last.x - 4.6, -0.05, last.z - 2.2)); // into the water, a hand below the pool's edge
  return new THREE.CatmullRomCurve3(pts);
})();

export { SEA_SLIDE };

/** the beach slide's path: off the deck's sea side, a swoop along the shore and back, into the sea */
export const seaSlideCurve = new THREE.CatmullRomCurve3([
  [SEA_SLIDE.r + SEA_SLIDE.deck + 0.05, SEA_SLIDE.l, SEA_SLIDE.top + 0.6], [SEA_SLIDE.r + 3.1, SEA_SLIDE.l - 0.8, SEA_SLIDE.top], [SEA_SLIDE.r + 4.7, SEA_SLIDE.l - 2.6, SEA_SLIDE.top - 0.7],
  [SEA_SLIDE.r + 6.5, SEA_SLIDE.l - 3.0, SEA_SLIDE.top - 1.4], [SEA_SLIDE.r + 8.1, SEA_SLIDE.l - 1.4, SEA_SLIDE.top - 2.2], [SEA_SLIDE.r + 9.6, SEA_SLIDE.l + 0.6, 0.15],
].map(([r, l, y]) => { const p = wfAt(r, l); return V(p.x, y, p.z); }));

/** the frame at u along a curve: tangent, sideways (level), and "up" across the chute */
function frameAt(c: THREE.Curve<THREE.Vector3>, u: number) {
  const t = c.getTangentAt(u), side = new THREE.Vector3().crossVectors(t, V(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, t).normalize();
  return { p: c.getPointAt(u), side, up };
}
/** a U-shaped trough along a curve: the bottom of a pipe of radius r, `half` radians either side of straight down */
function troughGeo(c: THREE.Curve<THREE.Vector3>, segs: number, r: number, half: number) {
  const across = 12, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const { p, side, up } = frameAt(c, i / segs);
    for (let j = 0; j <= across; j++) {
      const a = -half + (2 * half * j) / across; // 0 is straight down
      const q = p.clone().addScaledVector(side, Math.sin(a) * r).addScaledVector(up, -Math.cos(a) * r);
      pos.push(q.x, q.y, q.z);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + across + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** the line along one edge of that trough, for its rolled lip */
function edgeCurve(c: THREE.Curve<THREE.Vector3>, r: number, a: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) { const { p, side, up } = frameAt(c, i / 60); pts.push(p.clone().addScaledVector(side, Math.sin(a) * r).addScaledVector(up, -Math.cos(a) * r)); }
  return new THREE.CatmullRomCurve3(pts);
}

/** lights of the water park: bollard tops, arch strips (warm at night), and the slide's neon rings */
export const parkGlow = new THREE.MeshBasicMaterial({ color: '#f4f6fb' });
const parkWood = new THREE.MeshLambertMaterial({ color: '#b5875a' });
export const slideRings = ['#ff8fd1', '#7ee7ff', '#c79bff', '#9fffcf'].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6 }));

export class WaterFun {
  private banana = new THREE.Group();
  private speedboat = new THREE.Group();
  private rope: THREE.Mesh;
  private swans: THREE.Group[] = [];
  private moor: THREE.Mesh[] = [];
  private floats = new THREE.Group();
  private swanViews: SwanView[] = [];
  private wakeT = 0;
  private prop: THREE.Group | null = null;
  driver: Chick;
  /** the pool's slide, shown only on the pool floor */
  readonly slide = new THREE.Group();
  private swimKeeper: Chick;

  constructor(scene: THREE.Scene, col: Colliders) {
    const ry = WATERFUN.a; // facing out to sea
    // two little jetties
    const post = toon('#8a6a4a');
    for (const [b, len] of [[BANANA_BOARD, BANANA_JETTY.r1 - BANANA_JETTY.r0], [SWAN_BOARD, SWAN_JETTY.r1 - SWAN_JETTY.r0]] as const) {
      const j = new THREE.Group(); j.position.set(b.x, 0, b.z); j.rotation.y = ry; scene.add(j);
      // planks laid across two stringers, each a slightly different shade, with gaps between
      for (const sx of [-0.85, 0.85]) j.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, len).translate(sx, 0.1, len / 2 - 0.5), post));
      for (let k = 0, n = Math.floor(len / 0.3); k < n; k++) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.26), toon(['#c79a6a', '#b98a5a', '#d1a676'][k % 3]));
        pl.position.set(0, 0.31, -0.5 + 0.15 + k * 0.3); pl.rotation.y = ((k * 7) % 5 - 2) * 0.004; j.add(pl);
      }
      for (const s of [-1, 1]) for (let k = 1; k < len - 0.6; k += 2.5) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 1.6, 10), post); p.position.set(s * 1.1, -0.15, k); j.add(p);
        j.updateMatrixWorld(true); const pw = j.localToWorld(new THREE.Vector3(s * 1.1, 0, k)); col.circles.push({ x: pw.x, z: pw.z, r: 0.2 });
        // old tyres hung on the posts as fenders, and a cleat on the deck
        const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.08, 8, 16), toon('#2b2b30')); tyre.rotation.y = Math.PI / 2; tyre.position.set(s * 1.26, -0.05, k); j.add(tyre);
        const cleat = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.14, 3, 6), toon('#8f969e')); cleat.rotation.x = Math.PI / 2; cleat.position.set(s * 1.0, 0.37, k + 0.4); j.add(cleat);
      }
    }
    // the sign over the beach
    const c = WATERFUN.center;
    const arch = new THREE.Group(); arch.position.set(c.x + WATERFUN.out.x * 2.5, 0, c.z + WATERFUN.out.z * 2.5); arch.rotation.y = ry; scene.add(arch);
    const steel = toon('#c9d3de');
    // two pillars of surfboards standing on end, fins out, each with a lit strip
    const boardCols = [['#ff8a3c', '#ffffff'], ['#3fb6c9', '#ffd447']];
    for (const s of [-1, 1]) {
      const pil = new THREE.Group(); pil.position.set(s * 3.2, 0, 0); arch.add(pil);
      boardCols.forEach(([c1, c2], k) => {
        const bd = new THREE.Group(); bd.rotation.y = k * Math.PI / 2 + 0.3; bd.rotation.z = (k ? 1 : -1) * 0.06; pil.add(bd);
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 3.4, 8, 18), toon(c1)); body.scale.z = 0.16; body.position.y = 2.05; bd.add(outline(body, 1.04));
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.5, 0.11), toon(c2)); stripe.position.y = 2.05; bd.add(stripe);
        const fin = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.05, 0.3)])), toon('#1d2a4a', { side: THREE.DoubleSide }));
        fin.rotation.y = Math.PI / 2; fin.position.set(0, 0.6, 0.06); bd.add(fin);
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.4, 16), toon('#f4efe6')); base.position.y = 0.2; pil.add(base);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.2, 0.05), parkGlow); strip.position.set(-s * 0.36, 2.0, 0.12); pil.add(strip);
      col.circles.push({ x: arch.position.x + WATERFUN.side.x * s * 3.2, z: arch.position.z + WATERFUN.side.z * s * 3.2, r: 0.6 });
    }
    // the board: a cut-out wave shape, painted sea-blue to foam-white, with hand-lettered
    // 水上樂園 and AQUA FUN, a swan and a banana boat painted at the ends; both faces
    {
      const W2 = 6.6, H2 = 1.5;
      const sh = new THREE.Shape(); sh.moveTo(-W2 / 2, 0); sh.lineTo(W2 / 2, 0); sh.lineTo(W2 / 2, H2 * 0.7);
      for (let k = 0; k <= 24; k++) { const u = k / 24, x2 = W2 / 2 - u * W2; sh.lineTo(x2, H2 * 0.78 + Math.sin(u * Math.PI * 4) * 0.16 + Math.sin(u * Math.PI) * 0.25); }
      sh.lineTo(-W2 / 2, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 6 });
      geo.translate(0, 0, -0.08);
      // map the painted face onto the front and back by position
      { const p2 = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p2.count; i++) { const u0 = (p2.getX(i) + W2 / 2) / W2; uv.setXY(i, p2.getZ(i) < 0 ? 1 - u0 : u0, p2.getY(i) / (H2 * 1.25)); } } // the back face reads the right way round too
      const c2 = document.createElement('canvas'); c2.width = 1024; c2.height = 300; const x2 = c2.getContext('2d')!;
      const gr = x2.createLinearGradient(0, 300, 0, 0); gr.addColorStop(0, '#1f74c0'); gr.addColorStop(0.6, '#3fb6c9'); gr.addColorStop(0.85, '#bff0f5'); gr.addColorStop(1, '#ffffff');
      x2.fillStyle = gr; x2.fillRect(0, 0, 1024, 300);
      x2.strokeStyle = 'rgba(255,255,255,0.5)'; x2.lineWidth = 5; for (let k = 0; k < 4; k++) { x2.beginPath(); for (let xx = 0; xx <= 1024; xx += 16) x2.lineTo(xx, 250 - k * 14 + Math.sin(xx / 40 + k) * 6); x2.stroke(); }
      x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineJoin = 'round';
      x2.font = `900 120px ${FONT}`; x2.lineWidth = 18; x2.strokeStyle = '#1d2a4a'; x2.strokeText('水上樂園', 512, 140); x2.fillStyle = '#ffd447'; x2.fillText('水上樂園', 512, 140);
      x2.font = `900 40px ${FONT}`; x2.lineWidth = 8; x2.strokeText('AQUA FUN PARK', 512, 225); x2.fillStyle = '#ffffff'; x2.fillText('AQUA FUN PARK', 512, 225);
      x2.font = '80px sans-serif'; x2.fillText('🦢', 110, 150); x2.fillText('🍌', 914, 150);
      const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 4;
      const board = new THREE.Mesh(geo, [new THREE.MeshBasicMaterial({ map: t2 }), toon('#1d2a4a')]); board.position.y = 3.35; arch.add(board);
      // a lifebuoy on the crest, and a curling 3D wave over the left end
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 12, 24), toon('#ff5a4f')); buoy.position.set(0, 3.35 + H2 * 0.95, 0.12); arch.add(outline(buoy, 1.05));
      for (let q = 0; q < 4; q++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.03, 6, 10), toon('#ffffff')); const aa = (q / 4) * Math.PI * 2 + Math.PI / 4; band.position.set(Math.cos(aa) * 0.42, 3.35 + H2 * 0.95 + Math.sin(aa) * 0.42, 0.12); band.rotation.z = aa; band.rotation.y = Math.PI / 2; arch.add(band); }
      const wc = new THREE.CatmullRomCurve3([V(-3.4, 3.4, 0), V(-3.6, 4.6, 0), V(-3.0, 5.4, 0), V(-2.3, 5.2, 0), V(-2.5, 4.7, 0)]);
      const wave = new THREE.Mesh(new THREE.TubeGeometry(wc, 30, 0.22, 10), toon('#3fb6c9')); arch.add(outline(wave, 1.05));
      for (let k = 0; k < 6; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.13 - k * 0.012, 10, 8), toon('#ffffff')); const pp = wc.getPointAt(0.55 + k * 0.08); f.position.set(pp.x, pp.y + 0.15, pp.z + 0.05); arch.add(f); }
      // hanger chains from the pillars, a row of bunting and string lights along the top
      for (const sx of [-2.9, 2.9]) arch.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6).translate(sx, 3.2, 0), steel));
      const flagCols = ['#ff5a4f', '#ffd447', '#3fb6c9', '#ffffff', '#ff8fb1'];
      for (let k = 0; k < 14; k++) {
        const u = k / 13, x3 = -3.1 + u * 6.2, y3 = 3.2 - Math.sin(u * Math.PI) * 0.35;
        const fl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.14, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0, -0.3)])), toon(flagCols[k % 5], { side: THREE.DoubleSide }));
        fl.position.set(x3, y3, 0.18); arch.add(fl);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), parkGlow); bulb.position.set(x3 + 0.22, y3 + 0.02, 0.18); arch.add(bulb);
      }
      const ln = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(9)].map((_, k) => V(-3.1 + (k / 8) * 6.2, 3.2 - Math.sin((k / 8) * Math.PI) * 0.35, 0.18))), 24, 0.012, 4), INK); arch.add(ln);
    }
    // glowing bollards along the water's edge, leaving the two jetties clear
    for (let l = -15; l <= 15; l += 3.4) {
      if (Math.abs(l + 6) < 2 || Math.abs(l - 7) < 2) continue;
      const p = wfAt(101.2, l), bol = new THREE.Group(); bol.position.set(p.x, 0, p.z); scene.add(bol);
      bol.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 12).translate(0, 0.47, 0), toon('#3b5bb5')), 1.06));
      bol.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12).translate(0, 0.98, 0), parkGlow));
      col.circles.push({ x: p.x, z: p.z, r: 0.25 });
    }
    // the beach slide: a tower on the sand with stairs up the side, and an open chute that curls
    // out over the surf and drops you into deep water off the water-fun jetties
    {
      const T = SEA_SLIDE.tower, tower = new THREE.Group(); tower.position.set(T.x, 0, T.z); tower.rotation.y = ry; scene.add(tower);
      // (tower frame: +z is out to sea, +x is along the shore toward the stairs)
      const post = toon('#ffffff'), deckM = toon('#3fb6c9'), rail = toon('#ffd447'), H = SEA_SLIDE.top;
      const D = SEA_SLIDE.deck, SW = SEA_SLIDE.stairW, P = D - 0.15;
      for (const [ox, oz] of [[-P, -P], [P, -P], [-P, P], [P, P]]) {
        tower.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, H + 1.6, 10).translate(ox, (H + 1.6) / 2, oz), post), 1.04));
        tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.12, 12).translate(ox, 0.06, oz), toon('#c9ced6'))); // footing
      }
      for (const [a2, b2] of [[[-P, -P], [P, P]], [[P, -P], [-P, P]]]) { // cross braces on the back and the far side
        tower.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(a2[0], 0.3, -P), V(b2[0], H - 0.3, -P)), 1, 0.04, 6), toon('#c9ced6')));
        tower.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(-P, 0.3, a2[1]), V(-P, H - 0.3, b2[1])), 1, 0.04, 6), toon('#c9ced6')));
      }
      tower.add(outline(new THREE.Mesh(new THREE.BoxGeometry(D * 2, 0.16, D * 2).translate(0, H, 0), deckM), 1.03));
      // railings round the deck: open where the stairs arrive (+x) and where the chute starts (+z)
      const railRun = (ax: number, az: number, bx: number, bz: number) => {
        for (const y of [H + 0.55, H + 1.0]) tower.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(ax, y, az), V(bx, y, bz)), 1, 0.035, 6), rail));
        for (const [x, z] of [[ax, az], [bx, bz]]) tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6).translate(x, H + 0.5, z), rail));
      };
      railRun(-D, -D, D, -D); railRun(-D, -D, -D, D); railRun(-D, D, -0.7, D); railRun(0.7, D, D, D); railRun(D, -D, D, -SW); railRun(D, SW, D, D);
      // a sun canopy on top, scalloped
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(D + 0.6, 0.7, 8, 1, true), toon('#ff7aa8', { side: THREE.DoubleSide })); canopy.position.y = H + 2.0; tower.add(outline(canopy, 1.03));
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; const sc = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(k % 2 ? '#ffffff' : '#ff7aa8')); sc.scale.y = 0.6; sc.position.set(Math.sin(a) * (D + 0.35), H + 1.66, Math.cos(a) * (D + 0.35)); tower.add(sc); }
      // the stairs: wide enough to walk up, two stringers, a tread per step, a handrail each side
      const run = SEA_SLIDE.run, steps = 14;
      for (const sz of [-SW, SW]) {
        tower.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(D + run, 0, sz), V(D, H, sz)), 1, 0.06, 6), toon('#c9ced6')));
        tower.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(V(D + run, 0.95, sz * 1.08), V(D, H + 0.95, sz * 1.08)), 1, 0.03, 6), rail));
        for (const f of [0.1, 0.4, 0.7, 0.98]) { const px = D + run * (1 - f), py = H * f; tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6).translate(px, py + 0.47, sz * 1.08), rail)); }
      }
      for (let k = 0; k < steps; k++) { const f = (k + 0.5) / steps; tower.add(new THREE.Mesh(new THREE.BoxGeometry(run / steps, 0.06, SW * 2).translate(D + run * (1 - f), H * f, 0), toon('#3fb6c9'))); }
      // the chute itself: open trough, rolled lips, a film of water, posts down to the sand / sea bed
      const chute = new THREE.Mesh(troughGeo(seaSlideCurve, 140, 0.62, 1.25), toon('#ff9e3a', { side: THREE.DoubleSide })); scene.add(chute);
      for (const sd of [-1, 1]) scene.add(new THREE.Mesh(new THREE.TubeGeometry(edgeCurve(seaSlideCurve, 0.62, 1.25 * sd), 140, 0.06, 8, false), toon('#ffd447')));
      scene.add(new THREE.Mesh(troughGeo(seaSlideCurve, 140, 0.6, 0.5), new THREE.MeshBasicMaterial({ color: '#bfeaff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })));
      for (const u of [0.22, 0.42, 0.62, 0.8]) {
        const p = seaSlideCurve.getPointAt(u), bed = shelfY(p.x, p.z), h = p.y - 0.62 - bed;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 8), post); leg.position.set(p.x, bed + h / 2, p.z); scene.add(leg);
        col.circles.push({ x: p.x, z: p.z, r: 0.2 }); // even in the shallows, where you wade
      }
      // the deck's edges and the stairs' sides are walls (you can't walk under the deck or step off
      // its edge); the gaps are the stairs' foot and top
      {
        const L2 = (lx: number, lz: number) => wfAt(SEA_SLIDE.r + lz, SEA_SLIDE.l + lx);
        const seg = (a: [number, number], b: [number, number]) => { const p = L2(...a), q = L2(...b); col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.05 }); };
        seg([-D, -D], [D, -D]); seg([-D, -D], [-D, D]); seg([-D, D], [D, D]); seg([D, -D], [D, -SW]); seg([D, SW], [D, D]);
        for (const sz of [-SW, SW]) seg([D, sz], [D + run, sz]);
      }
      const sg = label('海灘溜滑梯 💦 請穿泳衣', 2.4, 0.5, '#ffffff', '#ff7aa8', 52); const sp = wfAt(SEA_SLIDE.r - 1.4, SEA_SLIDE.l + D + run + 0.4);
      sg.position.set(sp.x, 1.7, sp.z); sg.rotation.y = ry + Math.PI; scene.add(sg);
      for (const sd of [-1, 1]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.95, 6), toon('#c9ced6')); lg.position.set(sp.x + WATERFUN.side.x * sd * 1.1, 0.97, sp.z + WATERFUN.side.z * sd * 1.1); scene.add(lg); }
    }
    // the beach swimwear cabana: a timber hut on a low deck under a striped scalloped awning, a
    // counter with folded towels, swimsuits on hangers along a rail, swim caps on a shelf, goggles on
    // hooks, a sign, and a changing booth with a curtain beside it. Its counter faces the park.
    {
      const at = wfAt(92.8, -14), hut = new THREE.Group(); hut.position.set(at.x, 0, at.z); hut.rotation.y = ry + Math.PI; scene.add(hut);
      // (hut frame: +z is toward the park, where the counter is)
      const plank = toon('#d9b48a'), dark = toon('#8a5f3c'), white = toon('#ffffff');
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 3.4), dark); deck.position.y = 0.08; hut.add(deck);
      for (let k = 0; k < 9; k++) hut.add(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.012, 0.02), toon('#6b4a30')).translateY(0.165).translateZ(-1.6 + k * 0.4));
      // walls: back and two sides in vertical boards, open at the front above the counter
      const wall = (w: number, h: number, x: number, z: number, ryy: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), plank); m.position.set(x, 0.16 + h / 2, z); m.rotation.y = ryy; hut.add(m); for (let k = 0; k < Math.floor(w / 0.3); k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.015, h, 0.11), toon('#b8925e')); b.position.set(-w / 2 + 0.3 * (k + 1), 0, 0); m.add(b); } };
      wall(4.0, 2.5, 0, -1.4, 0); wall(2.8, 2.5, -1.95, 0, Math.PI / 2); wall(2.8, 2.5, 1.95, 0, Math.PI / 2);
      // the counter across the front, with towels folded on it
      hut.add(outline(new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.0, 0.5).translate(0, 0.66, 1.2), toon('#5bb8f0')), 1.03));
      hut.add(new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.06, 0.62).translate(0, 1.19, 1.2), white));
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) hut.add(new THREE.Mesh(new THREE.BoxGeometry(0.45 - j * 0.02, 0.07, 0.32).translate(0.62 + k * 0.56 + (j % 2) * 0.015, 1.255 + j * 0.07, 1.15), toon(['#ff7aa8', '#ffd447', '#5bb8f0'][(k + j) % 3])));
      // the roof: a flat top with a striped awning sloping out over the counter, scalloped edge
      hut.add(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 3.2).translate(0, 2.72, -0.1), dark));
      const stripes = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 8; const x = c.getContext('2d')!; for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#ff7aa8'; x.fillRect(k * 16, 0, 16, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const aw = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.2), new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide })); aw.rotation.x = -Math.PI / 2 + 0.45; aw.position.set(0, 2.45, 1.95); hut.add(aw);
      for (let k = 0; k < 11; k++) { const sc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10, Math.PI, Math.PI), toon(k % 2 ? '#ffffff' : '#ff7aa8', { side: THREE.DoubleSide })); sc.position.set(-2.2 + (k + 0.5) * 0.4, 2.2, 2.48); hut.add(sc); }
      for (const sx of [-2.05, 2.05]) hut.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8).translate(sx, 0.16 + 1.05, 2.45), dark)); // awning posts, from the deck up to the awning's edge
      // the rail of swimsuits along the back wall, caps on a shelf, goggles on hooks
      hut.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.4, 8).rotateZ(Math.PI / 2).translate(0, 2.0, -1.15), toon('#c9ced6')));
      const suit = new THREE.Shape(); suit.moveTo(-0.13, 0); suit.lineTo(-0.11, -0.1); suit.quadraticCurveTo(-0.2, -0.16, -0.19, -0.3); suit.quadraticCurveTo(-0.13, -0.42, -0.17, -0.58); suit.quadraticCurveTo(-0.08, -0.6, 0, -0.7); suit.quadraticCurveTo(0.08, -0.6, 0.17, -0.58); suit.quadraticCurveTo(0.13, -0.42, 0.19, -0.3); suit.quadraticCurveTo(0.2, -0.16, 0.11, -0.1); suit.lineTo(0.13, 0); suit.lineTo(0.09, 0); suit.quadraticCurveTo(0, -0.14, -0.09, 0); suit.lineTo(-0.13, 0);
      const suitGeo = new THREE.ExtrudeGeometry(suit, { depth: 0.02, bevelEnabled: false });
      ['#ff8fb1', '#3b6fd8', '#ffd447', '#5bd18b', '#ff8fb1', '#3b6fd8', '#ffd447', '#5bd18b'].forEach((col2, k) => {
        const hg = new THREE.Group(); hg.position.set(-1.5 + k * 0.42, 2.0, -1.12); hut.add(hg);
        hg.add(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 4, 10, Math.PI * 1.3), toon('#c9ced6')).translateY(0.03));
        hg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.32, 5).rotateZ(Math.PI / 2), white).translateY(-0.07));
        hg.add(new THREE.Mesh(suitGeo, toon(col2)).translateY(-0.06).translateZ(-0.01));
      });
      hut.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 0.28).translate(0, 0.95, -1.2), toon('#c08d58')));
      for (let k = 0; k < 7; k++) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(['#ff8fb1', '#3b6fd8', '#ffd447', '#5bd18b'][k % 4])); cap.position.set(-1.35 + k * 0.45, 0.975, -1.2); hut.add(outline(cap, 1.05)); }
      // the sign on the front of the roof
      const sign = label('海灘泳衣店 🩱', 2.6, 0.5, '#ffffff', '#ff7aa8', 52); sign.position.set(0, 2.98, 1.42); hut.add(sign);
      // a changing booth to one side: a frame with a striped curtain drawn across
      const booth = new THREE.Group(); booth.position.set(2.85, 0, 0.2); hut.add(booth);
      for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) booth.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8).translate(x, 1.1, z), white));
      booth.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 1.2).translate(0, 2.2, 0), white));
      for (const [w2, x, z, r2] of [[1.1, 0, -0.55, 0], [1.1, -0.55, 0, Math.PI / 2], [1.1, 0.55, 0, Math.PI / 2]] as const) {
        const cg = new THREE.PlaneGeometry(w2, 1.75, 10, 1), cp = cg.attributes.position; for (let k = 0; k < cp.count; k++) cp.setZ(k, Math.sin(cp.getX(k) * 18) * 0.03); cg.computeVertexNormals();
        const cur = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide })); cur.position.set(x, 1.25, z); cur.rotation.y = r2; booth.add(cur);
      }
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.75, 10, 1), new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide })); { const cp = front.geometry.attributes.position; for (let k = 0; k < cp.count; k++) cp.setZ(k, Math.sin(cp.getX(k) * 18) * 0.03); } front.position.set(0, 1.25, 0.55); booth.add(front);
      const bl = label('更衣室', 0.8, 0.24, '#ffffff', '#3b6fd8', 30); bl.position.set(0, 2.35, 0.62); booth.add(bl);
      hut.updateMatrixWorld(true);
      const W2 = (x: number, z: number) => hut.localToWorld(new THREE.Vector3(x, 0, z));
      const a1 = W2(-2.1, 1.45), a2 = W2(2.1, 1.45), b1w = W2(-2.1, -1.5), b2w = W2(2.1, -1.5);
      col.segs.push({ ax: a1.x, az: a1.z, bx: a2.x, bz: a2.z, r: 0.35 }, { ax: b1w.x, az: b1w.z, bx: b2w.x, bz: b2w.z, r: 0.3 }, { ax: a1.x, az: a1.z, bx: b1w.x, bz: b1w.z, r: 0.3 }, { ax: a2.x, az: a2.z, bx: b2w.x, bz: b2w.z, r: 0.3 });
      const bw = W2(2.85, 0.2); col.circles.push({ x: bw.x, z: bw.z, r: 0.85 });
      // the keeper, a penguin in swimwear, behind the counter
      const kp = W2(0, 0.35);
      this.swimKeeper = new Chick({ species: 'penguin', style: 'mochi', color: '#8fa3b8', acc: 'none', name: '企鵝店長', npc: true });
      this.swimKeeper.setWear('ring-blue');
      this.swimKeeper.root.position.set(kp.x, 0.16, kp.z); this.swimKeeper.root.rotation.y = ry + Math.PI; scene.add(this.swimKeeper.root);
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
    for (let k = 0; k < SWAN.boats; k++) {
      const g = mergeGroup(swanBoat(k === 0)); g.scale.setScalar(SWAN_SCALE); scene.add(g); this.swans.push(g);
      g.position.set(SWAN_BERTHS[k].x, SEA_Y + 0.12, SWAN_BERTHS[k].z); g.rotation.y = SWAN_BERTHS[k].ry;
      // the mooring line from the boat's rail to a cleat on the jetty, slack, hidden once it's out
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0.5, -0.12, 0), V(1, 0, 0)), 8, 0.018, 5), toon('#e9dcc0'));
      scene.add(line); this.moor.push(line);
    }
    this.buildRopes(scene);
    this.swanSign(scene, col);

    // the water slide in the 5F pool: a tower you walk up the stairs to, and a blue chute
    scene.add(this.slide); this.slide.visible = false;
    {
      // the tower: a deck on white legs with braces, stairs up along the back of the pool to it
      // (tread per step, stringers, handrails), railings round the deck open only at the stairs'
      // top and at the chute's mouth
      const S = SLIDE, H = S.top, sl = this.slide, white = toon('#ffffff'), steel = toon('#c9ced6'), rail = toon('#ffd447'), deckM = toon('#3fb6c9');
      const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => sl.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 6), m));
      const cxD = (S.x0 + S.x1) / 2, czD = (S.z0 + S.z1) / 2, P = 0.12;
      sl.add(outline(new THREE.Mesh(new THREE.BoxGeometry(S.x1 - S.x0, 0.16, S.z1 - S.z0).translate(cxD, H, czD), deckM), 1.03));
      const legs: [number, number][] = [];
      for (const x of [S.x0 + P, S.x1 - P]) for (const z of [S.z0 + P, (S.z0 + S.z1) / 2, S.z1 - P]) legs.push([x, z]);
      for (const [x, z] of legs) {
        sl.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, H, 10).translate(x, H / 2, z), white), 1.04));
        sl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.06, 12).translate(x, 0.03, z), steel)); // base plate
      }
      for (const x of [S.x0 + P, S.x1 - P]) { tube(V(x, 0.3, S.z0 + P), V(x, H - 0.3, czD), 0.035, steel); tube(V(x, 0.3, S.z1 - P), V(x, H - 0.3, czD), 0.035, steel); } // cross braces
      // railings: [from, to] along each edge, leaving the gaps
      const railRun = (ax: number, az: number, bx: number, bz: number) => {
        for (const y of [H + 0.55, H + 1.0]) tube(V(ax, y, az), V(bx, y, bz), 0.035, rail);
        for (const [x, z] of [[ax, az], [bx, bz]]) sl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6).translate(x, H + 0.5, z), rail));
      };
      const mouth0 = S.launch.z - 0.78, mouth1 = S.launch.z + 0.78; // wide enough for the chute's lips
      railRun(S.x0, S.z0, S.x1, S.z0); railRun(S.x0, S.z1, S.x1, S.z1); railRun(S.x0, S.z0, S.x0, S.stairZ0);
      railRun(S.x1, S.z0, S.x1, mouth0); railRun(S.x1, mouth1, S.x1, S.z1);
      // the stairs: from the foot on the pool deck up eastward to the deck's west edge
      const steps = 16, SW = (S.stairZ1 - S.stairZ0) / 2, zc = (S.stairZ0 + S.stairZ1) / 2;
      for (const sz of [S.stairZ0 + 0.05, S.stairZ1 - 0.05]) {
        tube(V(S.footX, 0, sz), V(S.x0, H, sz), 0.06, steel);
        tube(V(S.footX, 0.95, sz), V(S.x0, H + 0.95, sz), 0.03, rail);
        for (const f of [0.08, 0.36, 0.64, 0.95]) sl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6).translate(S.footX + S.run * f, H * f + 0.47, sz), rail));
      }
      for (let k = 0; k < steps; k++) { const f = (k + 0.5) / steps; sl.add(new THREE.Mesh(new THREE.BoxGeometry(S.run / steps + 0.02, 0.06, SW * 2 - 0.1).translate(S.footX + S.run * f, H * f, zc), deckM)); }
      for (const f of [0.5]) for (const sz of [S.stairZ0 + 0.05, S.stairZ1 - 0.05]) { const y = H * f; sl.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, y, 8).translate(S.footX + S.run * f, y / 2, sz), white)); } // a leg under the middle of the flight
      // walls you can't walk through: the deck's edges (gaps at the stairs' top and the chute's mouth,
      // though the mouth has the slide in it) and the stairs' sides; under the stairs is solid too
      const seg = (ax: number, az: number, bx: number, bz: number) => col.segs.push({ ax, az, bx, bz, r: 0.05 });
      seg(S.x0, S.z0, S.x1, S.z0); seg(S.x0, S.z1, S.x1, S.z1); seg(S.x0, S.z0, S.x0, S.stairZ0); seg(S.x1, S.z0, S.x1, S.z1);
      seg(S.footX, S.stairZ0, S.x0, S.stairZ0); seg(S.footX, S.stairZ1, S.x0, S.stairZ1);
    }
    // an open chute: a U-shaped trough (so you see who's coming down), its edges rolled into a
    // thick round lip, water running along the bottom, on posts down to the floor
    const chute = new THREE.Mesh(troughGeo(slideCurve, 120, 0.62, 1.25), toon('#5b8def', { side: THREE.DoubleSide }));
    this.slide.add(chute);
    for (const s of [-1, 1]) this.slide.add(new THREE.Mesh(new THREE.TubeGeometry(edgeCurve(slideCurve, 0.62, 1.25 * s), 120, 0.06, 8, false), toon('#7fa8f5')));
    const film = new THREE.Mesh(troughGeo(slideCurve, 120, 0.6, 0.5), new THREE.MeshBasicMaterial({ color: '#bfeaff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    this.slide.add(film);
    for (const u of [0.62, 0.78, 0.9]) {
      const p = slideCurve.getPointAt(u), h = p.y - 0.62;
      if (h < 0.3) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h, 8), toon('#ffffff')); post.position.set(p.x, h / 2, p.z); this.slide.add(post);
    }
    const slideSign = label('溜滑梯 💦 請穿泳衣', 2.2, 0.45, '#ffffff', '#3b5bb5', 54); slideSign.position.set(SLIDE.footX - 0.6, 1.6, SLIDE.stairZ0 - 0.25); slideSign.rotation.y = Math.PI; this.slide.add(slideSign); col.circles.push({ x: SLIDE.footX - 0.6, z: SLIDE.stairZ0 - 0.25, r: 0.15 });
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), toon('#c9ced6')); p.position.set(SLIDE.footX - 0.6, 0.7, SLIDE.stairZ0 - 0.25 + 0.03); this.slide.add(p); }
  }

  /** where each swan is this frame (from swans.ts) */
  setSwans(v: SwanView[]) { this.swanViews = v; }

  /** the float line round the swans' stretch of sea: a rope strung through floats, red and white
   *  in turn, a yellow marker buoy at each corner, and the two ends tied to stakes in the sand */
  private buildRopes(scene: THREE.Scene) {
    const L = SWAN_LAKE, y = SEA_Y + 0.04;
    const pts = [[L.r0 - 0.9, L.l0], [L.r1, L.l0], [L.r1, L.l1], [L.r0 - 0.9, L.l1]].map(([r, l]) => wfAt(r, l));
    const reds: THREE.BufferGeometry[] = [], whites: THREE.BufferGeometry[] = [], ropes: THREE.BufferGeometry[] = [];
    const ball = new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.72, 1);
    let n = 0;
    for (let i = 0; i < 3; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      const from = i === 0 ? 1.2 : 0, to = i === 2 ? len - 1.2 : len; // the shore ends rise out of the water to their stakes
      ropes.push(new THREE.TubeGeometry(new THREE.LineCurve3(V(a.x, y, a.z), V(b.x, y, b.z)), 1, 0.022, 5));
      for (let d = from + 0.6; d < to - 0.3; d += 1.25) {
        const f = d / len; (n++ % 2 ? whites : reds).push(ball.clone().translate(a.x + (b.x - a.x) * f, y, a.z + (b.z - a.z) * f));
      }
    }
    const m = (gs: THREE.BufferGeometry[], c: string) => { const g = mergeGeometries(gs); const mesh = new THREE.Mesh(g, toon(c)); this.floats.add(mesh); };
    m(reds, '#e8473d'); m(whites, '#fbfbf6'); m(ropes, '#e9dcc0');
    // corner buoys: a yellow can with a little mast
    for (const c of [pts[1], pts[2]]) {
      const b = new THREE.Group(); b.position.set(c.x, y, c.z); this.floats.add(b);
      b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 16), toon('#ffd447')));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.345, 0.1, 16), toon('#4a3426')); band.position.y = 0.12; b.add(band);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), toon('#c9ced6')); mast.position.y = 0.55; b.add(mast);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 10), toon('#ffd447')); top.position.y = 0.92; b.add(top);
    }
    scene.add(this.floats); markDynamic(this.floats);
    // the shore ends: a stake driven into the sand, the rope tied round it and running down to the water
    for (const c of [pts[0], pts[3]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 8), toon('#8a6a4a')); st.position.set(c.x, 0.3 + shelfY(c.x, c.z), c.z); scene.add(st);
      const toward = c === pts[0] ? pts[1] : pts[2], dx = toward.x - c.x, dz = toward.z - c.z, dl = Math.hypot(dx, dz);
      const w = V(c.x + (dx / dl) * 1.2, y, c.z + (dz / dl) * 1.2);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(c.x, 0.55 + shelfY(c.x, c.z), c.z), V((c.x + w.x) / 2, 0.05, (c.z + w.z) / 2), w), 8, 0.022, 5), toon('#e9dcc0')));
    }
  }

  /** a board at the foot of the swan jetty saying how it works */
  private swanSign(scene: THREE.Scene, col: Colliders) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff8ec'; x.fillRect(0, 0, 384, 256); x.strokeStyle = '#4a3426'; x.lineWidth = 10; x.strokeRect(5, 5, 374, 246);
    x.fillStyle = '#e8789e'; x.fillRect(10, 10, 364, 62);
    x.fillStyle = '#ffffff'; x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('自己划天鵝船', 192, 43);
    x.fillStyle = '#4a3426'; x.font = `700 26px ${FONT}`;
    ['一船兩人，朋友坐旁邊', '只能在浮球繩裡面划', '划回碼頭旁邊才能下船'].forEach((t, i) => x.fillText(t, 192, 112 + i * 46));
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const at = wfAt(SWAN_JETTY.r0 + 0.3, SWAN_JETTY.l - SWAN_JETTY.hw - 0.55);
    const g = new THREE.Group(); g.position.set(at.x, 0, at.z); g.rotation.y = WATERFUN.a + Math.PI; scene.add(g);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(0, 1.35, 0.035); g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.06), parkWood); back.position.set(0, 1.35, 0); g.add(back);
    for (const sx of [-0.55, 0.55]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.8, 8), parkWood); leg.position.set(sx, 0.9, -0.08); g.add(leg); }
    g.updateMatrixWorld(true); const lw = g.localToWorld(V(0, 0, -0.08)); col.circles.push({ x: lw.x, z: lw.z, r: 0.7 });
  }

  update(t: number, dt: number, now: number, fx: FX, camDir: THREE.Vector3, near: boolean, me: { x: number; z: number } | null = null) {
    if (near) { lookAtVisitor(this.swimKeeper, me, dt); this.swimKeeper.update(dt, t, fx, camDir); }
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
      const s = this.swanViews[k]; if (!s) continue;
      g.position.set(s.x, s.y, s.z); g.rotation.set(s.pitch, s.ry, s.roll, 'YXZ');
      // tied up at its berth: the line runs from the rail to the jetty's cleat
      const b = SWAN_BERTHS[k], line = this.moor[k], home = Math.hypot(s.x - b.x, s.z - b.z) < 0.35;
      line.visible = home;
      if (home) {
        g.updateMatrixWorld();
        const side = WATERFUN.side, out = WATERFUN.out, bl = b.x * side.x + b.z * side.z, sg = Math.sign(bl - SWAN_JETTY.l);
        const rail = g.localToWorld(V(-0.92 * sg, 0.42, 0.75)), l = SWAN_JETTY.l + 1.0 * sg;
        const r = (b.x * out.x + b.z * out.z) + 0.75 * SWAN_SCALE, cleat = V(out.x * r + side.x * l, 0.38, out.z * r + side.z * l);
        line.position.copy(rail); const d = cleat.clone().sub(rail);
        line.scale.set(d.length(), 1, 1); line.rotation.set(0, Math.atan2(-d.z, d.x), Math.atan2(d.y, Math.hypot(d.x, d.z)), 'YZX');
      }
      // a ripple off the bow and a little wake while it's pedalled along
      if (near && s.speed > 0.35 && Math.random() < dt * 6) {
        const f = V(Math.sin(s.ry), 0, Math.cos(s.ry));
        fx.spawn('∘', '#ffffff', V(s.x - f.x * 1.6 + (Math.random() - 0.5) * 0.8, SEA_Y + 0.1, s.z - f.z * 1.6 + (Math.random() - 0.5) * 0.8), V(-f.x * 0.3, 0.25, -f.z * 0.3), 0.7, 0.5);
      }
    }
    this.floats.position.y = Math.sin(now * 1.3) * 0.03;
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
