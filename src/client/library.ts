import * as THREE from 'three';
import { LIB, LIB_BEANBAGS, LIB_DESK, LIB_HALL, LIB_RY, LIB_TABLES } from '../shared/constants';
import { BOOKS } from './books';
import { Chick, INK, outline, toon } from './chick';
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
  private librarian: Chick;
  private pages: THREE.Mesh[] = [];
  private greeted = -1e9;

  constructor(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    // ---- the building on the island ----
    const b = new THREE.Group(); b.position.set(LIB.x, 0, LIB.z); b.rotation.y = LIB_RY; scene.add(b);
    const { w: W, d: D, h: H } = LIB;
    add(b, new THREE.Mesh(box(W, H, D), toon('#c8775a')), 1.01).position.y = H / 2;
    // brick lines
    const bc = document.createElement('canvas'); bc.width = 128; bc.height = 64; const bx = bc.getContext('2d')!;
    bx.fillStyle = '#c8775a'; bx.fillRect(0, 0, 128, 64); bx.strokeStyle = '#a95f45'; bx.lineWidth = 2;
    for (let r = 0; r < 4; r++) { bx.beginPath(); bx.moveTo(0, r * 16); bx.lineTo(128, r * 16); bx.stroke(); for (let k = 0; k < 4; k++) { const xx = k * 32 + (r % 2) * 16; bx.beginPath(); bx.moveTo(xx, r * 16); bx.lineTo(xx, r * 16 + 16); bx.stroke(); } }
    const bt = new THREE.CanvasTexture(bc); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(W / 2, H / 2); bt.colorSpace = THREE.SRGBColorSpace;
    const bricks = new THREE.Mesh(new THREE.PlaneGeometry(W, H), toon('#ffffff', { map: bt })); bricks.position.set(0, H / 2, D / 2 + 0.02); b.add(bricks);
    // a pointed roof with a cream trim
    // a low hipped roof of grey slate with deep eaves (a ridge, not a point)
    const slateTex = new THREE.TextureLoader().load('/scenery/tex-tile.webp'); slateTex.wrapS = slateTex.wrapT = THREE.RepeatWrapping; slateTex.repeat.set(5, 2); slateTex.colorSpace = THREE.SRGBColorSpace;
    const slate = new THREE.MeshLambertMaterial({ map: slateTex, color: '#c9cdd4', side: THREE.DoubleSide });
    {
      const ew = W / 2 + 1.0, ed = D / 2 + 1.0, rh = 2.4, rl = W / 2 - D / 2 + 0.6; // eaves half-sizes, rise, half ridge length
      const v = [[-ew, 0, -ed], [ew, 0, -ed], [ew, 0, ed], [-ew, 0, ed], [-rl, rh, 0], [rl, rh, 0]];
      const tri = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [2, 1, 5], [0, 3, 4]];
      const pos: number[] = [], uv: number[] = [];
      for (const t of tri) for (const k of t) { pos.push(...v[k]); uv.push(v[k][0] / 3, (v[k][1] + Math.abs(v[k][2])) / 3); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g2.computeVertexNormals();
      const roof = new THREE.Mesh(g2, slate); roof.position.y = H + 0.15; roof.castShadow = true; b.add(roof);
      const fascia = add(b, new THREE.Mesh(box(W + 2.0, 0.22, D + 2.0), toon('#f4efe6')), 1.02); fascia.position.y = H + 0.08;
      const ridge = add(b, new THREE.Mesh(box(rl * 2 + 0.3, 0.16, 0.3), toon('#9aa0aa')), 1.03); ridge.position.y = H + 0.15 + rh;
    }
    // a white stone plinth round the foot of the walls
    add(b, new THREE.Mesh(box(W + 0.3, 0.55, D + 0.3), toon('#f4efe6')), 1.02).position.y = 0.27;
    add(b, new THREE.Mesh(box(W + 0.5, 0.35, D + 0.5), toon('#fff3d6')), 1.02).position.y = H;
    // round window over the door and two tall windows
    const glassM = libraryGlass;
    const round = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), glassM); round.position.set(0, H - 2.0, D / 2 + 0.05); b.add(round);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 8, 28), toon('#fff3d6')); ring.position.copy(round.position); b.add(ring);
    for (let k = 0; k < 4; k++) { const bar = new THREE.Mesh(box(0.06, 2.2, 0.06), INK); bar.position.copy(round.position); bar.rotation.z = (k * Math.PI) / 4; b.add(bar); }
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(box(1.4, 2.6, 0.1), glassM); win.position.set(s * 4.2, 2.6, D / 2 + 0.04); b.add(win);
      const arch = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16, 0, Math.PI), glassM); arch.position.set(s * 4.2, 3.9, D / 2 + 0.05); b.add(arch);
    }
    const door = new THREE.Mesh(box(2.2, 2.8, 0.14), toon('#6b4a30')); door.position.set(0, 1.4, D / 2 + 0.08); b.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), toon('#e2b23c')); knob.position.set(0.7, 1.4, D / 2 + 0.18); b.add(knob);
    const sign = label('啾啾圖書館 📚', 5, 0.8, '#fff3d6', '#3b5bb5', 78); sign.position.set(0, H - 0.55, D / 2 + 0.08); b.add(sign);
    const steps = add(b, new THREE.Mesh(box(3.6, 0.2, 1.2), toon('#e8d8b8')), 1.03); steps.position.set(0, 0.1, D / 2 + 0.6);
    // a little book-return box and potted plants by the door
    const ret = add(b, new THREE.Mesh(box(0.9, 1.1, 0.7), toon('#3b5bb5')), 1.04); ret.position.set(2.6, 0.55, D / 2 + 1.1);
    const rl = label('還書箱', 0.8, 0.3, '#ffffff', '#3b5bb5', 34); rl.position.set(2.6, 0.85, D / 2 + 1.46); b.add(rl);
    for (const s of [-1, 1]) { const pot = add(b, new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.6, 12), toon('#c8775a')), 1.05); pot.position.set(s * 1.9, 0.3, D / 2 + 0.8); const bush = add(b, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), toon('#5bd18b')), 1.05); bush.position.set(s * 1.9, 0.95, D / 2 + 0.8); }
    b.updateMatrixWorld(true);
    const corner = (lx: number, lz: number) => b.localToWorld(new THREE.Vector3(lx, 0, lz));
    const c1 = corner(-W / 2, -D / 2), c2 = corner(W / 2, -D / 2), c3 = corner(W / 2, D / 2), c4 = corner(-W / 2, D / 2);
    for (const [p, q] of [[c1, c2], [c2, c3], [c3, c4], [c4, c1]]) col.segs.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, r: 0.35 });
    const rp = corner(2.6, D / 2 + 1.1); col.circles.push({ x: rp.x, z: rp.z, r: 0.6 });
    for (const s of [-1, 1]) { const pp = corner(s * 1.9, D / 2 + 0.8); col.circles.push({ x: pp.x, z: pp.z, r: 0.45 }); }
    glow.push(corner(0, D / 2 + 0.3).setY(H - 2), corner(-4.2, D / 2 + 0.3).setY(2.6), corner(4.2, D / 2 + 0.3).setY(2.6));

    // ---- the reading room (off the island, shown only while you're inside) ----
    const r = LIB_HALL, HH = 6.4, RW = r.w, RD = r.d;
    const g = this.hall; g.position.set(r.x, 0, r.z); g.visible = false; scene.add(g);
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d')!;
    fx.fillStyle = '#c99a6b'; fx.fillRect(0, 0, 64, 64); fx.strokeStyle = '#b58457'; fx.lineWidth = 2;
    for (let k = 0; k < 64; k += 16) { fx.beginPath(); fx.moveTo(0, k); fx.lineTo(64, k); fx.stroke(); fx.beginPath(); fx.moveTo((k * 3) % 64, k); fx.lineTo((k * 3) % 64, k + 16); fx.stroke(); }
    const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(RW / 3, RD / 3); ft.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(box(RW + 1, 0.4, RD + 1), [toon('#8a6a4a'), toon('#8a6a4a'), new THREE.MeshToonMaterial({ map: ft }), toon('#8a6a4a'), toon('#8a6a4a'), toon('#8a6a4a')]);
    floor.position.y = -0.2; g.add(floor);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), toon('#e8473f')); rug.rotation.x = -Math.PI / 2; rug.position.set(LIB_BEANBAGS[0].x - r.x + 1.3, 0.02, LIB_BEANBAGS[0].z - r.z + 1.3); g.add(rug);
    const rug2 = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.9, 32), toon('#ffd447')); rug2.rotation.x = -Math.PI / 2; rug2.position.copy(rug.position).setY(0.03); g.add(rug2);
    const wallM = toon('#f4ead6');
    const back = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); back.position.set(0, HH / 2, -RD / 2 - 0.25);
    const frontW = add(g, new THREE.Mesh(box(RW + 1, HH, 0.5), wallM)); frontW.position.set(0, HH / 2, RD / 2 + 0.25);
    const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, HH, RD + 1), wallM)); w.position.set(s * (RW / 2 + 0.25), HH / 2, 0); return w; });
    for (const w of [back, frontW, ...sides]) cutaway(w);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), toon('#fff8ea')); ceil.rotation.x = Math.PI / 2; ceil.position.y = HH; g.add(ceil);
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
    for (const t of LIB_TABLES) {
      const tg = new THREE.Group(); tg.position.set(t.x - r.x, 0, t.z - r.z); g.add(tg);
      add(tg, new THREE.Mesh(box(3.0, 0.12, 1.4), toon('#a8784a')), 1.03).position.y = 0.82;
      for (const [lx, lz] of [[-1.35, -0.55], [1.35, -0.55], [-1.35, 0.55], [1.35, 0.55]]) { const leg = new THREE.Mesh(box(0.1, 0.8, 0.1), toon('#6b4a30')); leg.position.set(lx, 0.4, lz); tg.add(leg); }
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 0.25, 12, 1, true), toon('#3f9b5f', { side: THREE.DoubleSide })); lamp.position.set(0, 1.35, 0); tg.add(outline(lamp, 1.08));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2b0 })); bulb.position.set(0, 1.24, 0); tg.add(bulb);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), toon('#e2b23c')); stem.position.set(0, 1.1, 0); tg.add(stem);
      // an open book on the table, pages gently turning
      const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), toon('#fffaf0', { side: THREE.DoubleSide })); pg.position.set(0.6, 0.9, 0); pg.rotation.x = -Math.PI / 2; tg.add(pg); this.pages.push(pg);
      const cover = new THREE.Mesh(box(0.66, 0.03, 0.44), toon('#3b5bb5')); cover.position.set(0.6, 0.885, 0); tg.add(cover);
      for (const s of [-1, 1]) for (const cx of [-0.9, 0.9]) {
        const chair = new THREE.Group(); chair.position.set(cx, 0, s * 1.1); tg.add(chair);
        add(chair, new THREE.Mesh(box(0.6, 0.08, 0.55), toon('#c99a6b')), 1.05).position.y = 0.48;
        const bk = add(chair, new THREE.Mesh(box(0.6, 0.6, 0.08), toon('#c99a6b')), 1.05); bk.position.set(0, 0.8, s * 0.3);
      }
      col.segs.push({ ax: t.x - 1.4, az: t.z, bx: t.x + 1.4, bz: t.z, r: 0.75 });
    }
    // the picture-book corner: bean bags in four colours
    LIB_BEANBAGS.forEach((p, i) => {
      const bean = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), toon(['#ff7aa8', '#ffd447', '#7fc4e8', '#5bd18b'][i])); bean.scale.set(1.1, 0.55, 1.1); bean.position.set(p.x - r.x, 0.3, p.z - r.z); g.add(outline(bean, 1.05));
    });
    const kids = label('繪本角 🧸 小小聲喔', 3.2, 0.6, '#ffd447', '#4a3426', 56); kids.rotation.y = Math.PI / 2; kids.position.set(-RW / 2 + 0.05, 2.6, LIB_BEANBAGS[0].z - r.z + 1.3); g.add(kids); decor(sides[0], kids);
    const quiet = label('🤫 圖書館裡說話小小聲', 4.2, 0.6, '#fff3d6', '#3b5bb5', 56); quiet.position.set(0, 5.2, -RD / 2 + 0.05); g.add(quiet); decor(back, quiet);
    // the librarian's desk by the door
    const dx = LIB_DESK.x - r.x, dz = LIB_DESK.z - r.z;
    add(g, new THREE.Mesh(box(3.4, 1.0, 0.9), toon('#8a5a3b')), 1.03).position.set(dx, 0.5, dz + 0.5);
    for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(box(0.5, 0.12, 0.7), toon(['#e8473f', '#3b5bb5', '#ffd447'][k])); st.position.set(dx - 1.2, 1.06 + k * 0.12, dz + 0.5); st.rotation.y = k * 0.2; g.add(st); }
    const dl = label('借書・還書', 1.8, 0.45, '#3b5bb5', '#ffffff', 50); dl.position.set(dx, 0.62, dz + 0.97); g.add(dl);
    col.segs.push({ ax: LIB_DESK.x - 1.7, az: LIB_DESK.z + 0.5, bx: LIB_DESK.x + 1.7, bz: LIB_DESK.z + 0.5, r: 0.5 });
    this.librarian = new Chick({ species: 'squirrel', style: 'mochi', color: '#c98a5a', acc: 'glasses', name: '松鼠館長', npc: true });
    this.librarian.root.position.set(LIB_DESK.x, 0, LIB_DESK.z - 0.3); this.librarian.root.rotation.y = 0; g.parent!.add(this.librarian.root);
    col.circles.push({ x: LIB_DESK.x, z: LIB_DESK.z - 0.3, r: 0.6 });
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
    this.hall.visible = inside; this.librarian.root.visible = inside;
    if (!inside) return;
    this.librarian.update(dt, t, fx, camDir);
    for (const [i, p] of this.pages.entries()) p.rotation.z = Math.max(0, Math.sin(t * 0.6 + i * 2)) * 0.6;
    if (me && Math.hypot(me.x - LIB_DESK.x, me.z - LIB_DESK.z) < 3.2 && t - this.greeted > 20) {
      this.greeted = t;
      this.librarian.say(['歡迎來到啾啾圖書館～', '想借哪一本繪本呢？', '看完記得放回書架喔', '說話小小聲，大家都在看書喔 🤫'][Math.floor(Math.random() * 4)]);
    }
  }
}
