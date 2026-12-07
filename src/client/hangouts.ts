import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BEER, BEER_TABLES, GOSSIP, GOSSIP_BENCH, GOSSIP_PLAT, GOSSIP_R, GOSSIP_SIDES, GOSSIP_STEP, GOSSIP_STOOL, beerAt, gossipAt } from '../shared/constants';
import { Chick, INK, lookAtVisitor, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import { softCone } from './soft';
import type { Colliders } from './world';

// Two places to hang out outdoors:
// 海景啤酒花園 — a seaside beer garden: a deck with a little bar hut (taps on the counter, kegs,
//   bottles on the shelves, a chalkboard menu), picnic tables with benches, festoon lights
//   strung between posts that glow after dusk, a parasol, planters, a bear behind the bar.
// 八卦涼亭 — a six-sided pavilion on a round stone platform: red columns, painted beams with
//   fretwork, a green glazed-tile roof with upturned eaves, benches along the rails, a round stone
//   table with drum stools and a tea set; two aunties sit chatting about everyone on the island,
//   and a board outside has today's gossip pinned to it.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const texCache = new Map<string, THREE.Texture>();
function paintTex(file: string, rx: number, ry: number) {
  let base = texCache.get(file);
  if (!base) { base = new THREE.TextureLoader().load(`/scenery/${file}.webp`); base.colorSpace = THREE.SRGBColorSpace; texCache.set(file, base); }
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
}
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function add(p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], ol = 0) {
  const o = new THREE.Mesh(geo, m); if (ol) outline(o, ol); p.add(o); return o;
}
function rod(p: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); p.add(o); return o;
}

const GOSSIP_LINES: [number, string][] = [
  [0, '欸欸，你有沒有聽說？'], [1, '什麼什麼？快說！'],
  [0, '貓熊爺爺年輕的時候是搖滾樂團的鼓手耶！'], [1, '難怪他打鼓那麼大聲 🥁'],
  [1, '我跟你說，麵包店的貓咪師傅偷偷在練芭蕾'], [0, '真的假的？她明明說是在揉麵糰！'],
  [0, '昨天有人看到鯨魚在海上噴水喔 🐋'], [1, '我也有看到！噴好高！'],
  [1, '泰拳館的熊熊教練其實很怕蟑螂'], [0, '噓——小聲一點啦 🤫'],
  [0, '企鵝船長說他今天又釣到一隻靴子'], [1, '那已經是第三隻了吧 😂'],
  [1, '聽說海景啤酒花園的熊熊老闆會調秘密調酒'], [0, '要對他眨眼睛才會做喔 😉'],
  [0, '你有沒有覺得最近島上的小雞變多了？'], [1, '對啊，大家都好可愛 💛'],
];
const GREETS = ['來來來，坐下來聽八卦 🍵', '要不要嗑點瓜子？', '你有什麼新消息嗎？', '我們什麼都知道喔 😏'];
const BAR_LINES = ['歡迎光臨！今天要喝點什麼？🍺', '未成年的小雞，點無酒精的喔 🍋', '一起來乾杯吧！', '夕陽配啤酒，最棒了 🌅'];

export class Hangouts {
  private bulbs = new THREE.MeshBasicMaterial({ color: '#f6efd8' });
  private lanternM = new THREE.MeshBasicMaterial({ color: '#d8473f' });
  private aunties: Chick[] = [];
  private barkeep: Chick;
  private line = -1;
  private greeted = -1e9;
  private barGreeted = -1e9;

  constructor(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    this.barkeep = this.beerGarden(scene, col, glow);
    this.pavilion(scene, col, glow);
  }

  // ------------------------------------------------------------------ the beer garden
  private beerGarden(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    const g = new THREE.Group(); g.position.set(BEER.x, 0, BEER.z); g.rotation.y = BEER.ry; scene.add(g);
    const W = (lx: number, lz: number) => beerAt(lx, lz);
    const circle = (lx: number, lz: number, r: number) => { const p = W(lx, lz); col.circles.push({ x: p.x, z: p.z, r }); };
    const seg = (ax: number, az: number, bx: number, bz: number, r: number) => { const a = W(ax, az), b = W(bx, bz); col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r }); };
    const plank = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 1, 1), color: '#c49568' });
    const darkWood = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 1, 1), color: '#8a5f3c' });
    const steel = new THREE.MeshPhongMaterial({ color: '#d7dde6', shininess: 90, specular: '#ffffff' });

    // the bar hut on the land side: corner posts, a back wall with bottle shelves, a sloping roof
    // with a sign on its fascia, and the counter in front with a stone-capped top
    const BZ = -5.2;
    for (const [x, z] of [[-2.6, BZ - 0.9], [2.6, BZ - 0.9], [-2.6, BZ + 0.75], [2.6, BZ + 0.75]]) { add(g, new RoundedBoxGeometry(0.16, 2.9, 0.16, 2, 0.03).translate(x, 1.45, z), darkWood, 1.04); circle(x, z, 0.2); }
    add(g, box(5.2, 2.6, 0.1).translate(0, 1.3, BZ - 0.95), plank);
    for (const y of [1.35, 1.85]) {
      add(g, new RoundedBoxGeometry(4.6, 0.05, 0.28, 2, 0.02).translate(0, y, BZ - 0.78), darkWood);
      for (let k = 0; k < 14; k++) { // bottles: green, brown, clear, some with labels
        const c = ['#3f7a3a', '#6b3d1e', '#dfeef5', '#8a3a3a'][(k + Math.round(y * 3)) % 4], bt = new THREE.Group(); bt.position.set(-2.1 + k * 0.32, y + 0.025, BZ - 0.78); g.add(bt);
        bt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10).translate(0, 0.1, 0), toon(c, { transparent: true, opacity: 0.9 })));
        bt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.04, 0.1, 8).translate(0, 0.25, 0), toon(c, { transparent: true, opacity: 0.9 })));
        if (k % 3) bt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.07, 10, 1, true).translate(0, 0.09, 0), toon(k % 2 ? '#fff4d6' : '#ffd447')));
      }
    }
    const roof = new THREE.Group(); roof.position.set(0, 2.95, BZ - 0.1); roof.rotation.x = 0.16; g.add(roof); // sloping down toward the deck
    add(roof, new RoundedBoxGeometry(6.0, 0.12, 2.9, 2, 0.04), darkWood, 1.02);
    for (let k = 0; k < 10; k++) add(roof, box(6.02, 0.03, 0.06).translate(0, 0.075, -1.3 + k * 0.29), toon('#6b4a30')); // board joints
    const signT = canvasTex(512, 96, (x) => { x.fillStyle = '#2f3a33'; x.fillRect(0, 0, 512, 96); x.strokeStyle = '#e2b23c'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 84); x.fillStyle = '#fff6df'; x.font = `900 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🍺 海景啤酒花園 🌅', 256, 52); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.79), new THREE.MeshBasicMaterial({ map: signT })); sign.position.set(0, 2.55, BZ + 0.86); g.add(sign);
    add(g, box(4.4, 0.9, 0.06).translate(0, 2.55, BZ + 0.82), darkWood); // the board it's painted on
    // the counter: vertical planks, a dark top, a foot rail, a beer tower with three taps
    add(g, new RoundedBoxGeometry(4.6, 1.02, 0.7, 2, 0.03).translate(0, 0.51, BZ + 1.15), plank, 1.03);
    for (let k = 0; k < 15; k++) add(g, box(0.02, 0.96, 0.02).translate(-2.25 + k * 0.32, 0.5, BZ + 1.505), toon('#8a5f3c')); // plank joints
    add(g, new RoundedBoxGeometry(4.9, 0.07, 0.9, 2, 0.025).translate(0, 1.06, BZ + 1.15), darkWood, 1.03);
    rod(g, V(-2.2, 0.22, BZ + 1.62), V(2.2, 0.22, BZ + 1.62), 0.025, steel); // foot rail
    for (const x of [-2.2, 0, 2.2]) rod(g, V(x, 0.0, BZ + 1.52), V(x, 0.22, BZ + 1.62), 0.02, steel);
    seg(-2.4, BZ + 1.15, 2.4, BZ + 1.15, 0.55);
    const tower = new THREE.Group(); tower.position.set(-0.6, 1.095, BZ + 1.05); g.add(tower);
    tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 14).translate(0, 0.225, 0), steel));
    tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 12).rotateZ(Math.PI / 2).translate(0, 0.47, 0), steel));
    for (const [x, c] of [[-0.3, '#e2b23c'], [0, '#3b5bb5'], [0.3, '#3fae5a']] as const) {
      tower.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8).rotateX(Math.PI / 2).translate(x, 0.43, 0.08), steel)); // spout
      const h = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.05, 2, 0.02), toon(c)); h.position.set(x, 0.6, 0.02); tower.add(h); // tap handle
    }
    tower.add(new THREE.Mesh(box(0.95, 0.025, 0.2).translate(0, 0.012, 0.1), toon('#3a3d44'))); // drip tray
    for (let k = 0; k < 4; k++) { const m = new THREE.Group(); m.position.set(0.8 + k * 0.26, 1.095, BZ + 1.2); g.add(m); m.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.18, 14, 1, true).translate(0, 0.09, 0), toon('#eef8ff', { transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }))); m.add(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 4, 16).rotateX(Math.PI / 2).translate(0, 0.18, 0), INK)); } // clean glasses, upside down on a mat
    // kegs stacked by the hut, a crate of bottles
    const keg = (x: number, y: number, z: number, lie: boolean) => { const k = new THREE.Group(); k.position.set(x, y, z); if (lie) k.rotation.z = Math.PI / 2; g.add(k); add(k, new THREE.CylinderGeometry(0.26, 0.26, 0.6, 20), steel, 1.04); for (const yy of [-0.2, 0.2]) k.add(new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.02, 6, 24).rotateX(Math.PI / 2).translate(0, yy, 0), steel)); k.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10).translate(0, 0.31, 0), toon('#3a3d44'))); };
    keg(3.25, 0.3, BZ, false); keg(3.25, 0.3, BZ + 0.6, false); keg(3.25, 0.87, BZ + 0.3, false); circle(3.25, BZ + 0.3, 0.6);
    // the chalkboard menu on an easel beside the bar
    const ez = BZ + 2.3, ex = -3.2, easel = new THREE.Group(); easel.position.set(ex, 0, ez); easel.rotation.y = 0.35; g.add(easel);
    for (const s of [-1, 1]) rod(easel, V(s * 0.38, 0, 0.12), V(s * 0.3, 1.5, 0), 0.025, darkWood);
    rod(easel, V(0, 0, -0.45), V(0, 1.45, -0.02), 0.022, darkWood);
    const menuT = canvasTex(256, 320, (x) => {
      x.fillStyle = '#2f3a33'; x.fillRect(0, 0, 256, 320); x.fillStyle = 'rgba(255,255,255,0.05)'; for (let k = 0; k < 50; k++) x.fillRect((k * 71) % 256, (k * 43) % 320, 26, 2);
      x.fillStyle = '#fff6df'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.fillText('今日酒單', 128, 40);
      x.font = `700 21px ${FONT}`; x.textAlign = 'left';
      [['🍺 生啤酒', '#ffd447'], ['🍹 水果調酒', '#ff8a5c'], ['🥃 梅酒', '#e8b04a'], ['🍾 無酒精啤酒', '#bfe3a8'], ['🍋 蜂蜜檸檬水', '#fff27a'], ['🫛 鹽烤毛豆', '#a8e48a']].forEach(([t, c], k) => { x.fillStyle = c; x.fillText(t, 22, 84 + k * 34); });
      x.fillStyle = '#ffb3c7'; x.font = `700 17px ${FONT}`; x.textAlign = 'center'; x.fillText('未成年的小雞請點無酒精喔', 128, 302);
    });
    const board = add(easel, new RoundedBoxGeometry(0.75, 0.95, 0.04, 2, 0.015).translate(0, 1.05, 0.07), darkWood, 1.04);
    void board; const face = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.84), new THREE.MeshBasicMaterial({ map: menuT })); face.position.set(0, 1.05, 0.093); easel.add(face);
    easel.add(new THREE.Mesh(box(0.7, 0.03, 0.08).translate(0, 0.56, 0.1), darkWood)); // the ledge
    circle(ex, ez, 0.4);
    // picnic tables: a planked top on A-frame legs, a bench either side, a jar lantern on each
    const lanterns: THREE.Vector3[] = [];
    for (const t of BEER_TABLES) {
      const tg = new THREE.Group(); tg.position.set(t.x, 0, t.z); g.add(tg);
      for (let k = 0; k < 4; k++) add(tg, new RoundedBoxGeometry(2.2, 0.05, 0.19, 2, 0.015).translate(0, 0.775, -0.3 + k * 0.2), plank, 1.03);
      for (const sz of [-1, 1]) for (let k = 0; k < 2; k++) add(tg, new RoundedBoxGeometry(2.2, 0.05, 0.14, 2, 0.015).translate(0, 0.455, sz * 1.05 + (k ? 0.08 : -0.08)), plank, 1.03); // benches far enough out for a round chick
      for (const sx of [-0.85, 0.85]) {
        for (const sz of [-1, 1]) rod(tg, V(sx, 0, sz * 1.2), V(sx, 0.75, 0), 0.04, darkWood); // the A-frame
        add(tg, box(0.08, 0.08, 2.5).translate(sx, 0.43, 0), darkWood); // the cross piece under the benches
        add(tg, box(0.08, 0.06, 0.8).translate(sx, 0.745, 0), darkWood);
      }
      const jar = new THREE.Group(); jar.position.set(0.35, 0.8, 0); tg.add(jar);
      jar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 14, 1, true).translate(0, 0.08, 0), toon('#eef8ff', { transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })));
      jar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10).translate(0, 0.03, 0), this.bulbs));
      jar.add(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 4, 16).rotateX(Math.PI / 2).translate(0, 0.16, 0), toon('#8a8f98')));
      const nap = new THREE.Group(); nap.position.set(-0.5, 0.8, 0.05); tg.add(nap); nap.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 12).translate(0, 0.06, 0), toon('#3b5bb5'))); for (let k = 0; k < 3; k++) nap.add(new THREE.Mesh(box(0.04, 0.06, 0.008).translate(-0.015 + k * 0.015, 0.14, 0), toon('#ffffff'))); // a cup of napkins
      seg(t.x - 1.1, t.z, t.x + 1.1, t.z, 0.4);
      lanterns.push(new THREE.Vector3(t.x + 0.35, 0.88, t.z));
    }
    // a big parasol over the table by the sea: pole through the table, a striped canvas top
    { const t = BEER_TABLES[2], pg = new THREE.Group(); pg.position.set(t.x, 0, t.z); g.add(pg);
      rod(pg, V(0, 0, 0), V(0, 2.6, 0), 0.035, toon('#f4f1ea'));
      const stripes = canvasTex(256, 32, (x) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#3fae5a'; x.fillRect(k * 32, 0, 32, 32); } });
      const can = new THREE.Mesh(softCone(1.8, 0.55, 16), toon('#ffffff', { map: stripes, side: THREE.DoubleSide })); can.position.y = 2.6; pg.add(outline(can, 1.02));
      for (let k = 0; k < 16; k++) { const a = ((k + 0.5) / 16) * Math.PI * 2, v = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10, Math.PI, Math.PI), toon(k % 2 ? '#ffffff' : '#3fae5a', { side: THREE.DoubleSide })); v.position.set(Math.sin(a) * 1.78, 2.33, Math.cos(a) * 1.78); v.rotation.y = a; pg.add(v); }
      pg.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8).translate(0, 3.17, 0), toon('#f4f1ea'))); }
    // festoon lights: posts round the deck, bulbs on sagging wires between them, criss-crossing over the tables
    const posts: [number, number][] = [[-6.2, -2.6], [6.2, -2.6], [-6.2, 5.6], [6.2, 5.6], [0, 6.6]];
    for (const [x, z] of posts) { add(g, new RoundedBoxGeometry(0.14, 3.3, 0.14, 2, 0.03).translate(x, 1.65, z), darkWood, 1.04); add(g, box(0.4, 0.06, 0.4).translate(x, 0.03, z), toon('#8a8f98')); circle(x, z, 0.2); }
    const tops: THREE.Vector3[] = [...posts.map(([x, z]) => V(x, 3.2, z)), V(-2.6, 2.95, BZ + 0.85), V(2.6, 2.95, BZ + 0.85)];
    const strings: [number, number][] = [[5, 0], [6, 1], [5, 3], [6, 2], [0, 3], [1, 2], [2, 4], [4, 3], [0, 1]];
    const wire: number[] = [], bulbGeo = new THREE.SphereGeometry(0.06, 10, 8), bulbAt: THREE.Vector3[] = [];
    for (const [i, j] of strings) {
      const a = tops[i], b = tops[j], len = a.distanceTo(b), n = Math.max(4, Math.round(len / 0.7)), sag = Math.min(0.6, len * 0.06);
      let prev = a.clone();
      for (let k = 1; k <= n; k++) {
        const u = k / n, p = a.clone().lerp(b, u); p.y -= Math.sin(u * Math.PI) * sag; wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z); prev = p;
        if (k < n) { const bl = new THREE.Mesh(bulbGeo, this.bulbs); bl.position.copy(p).add(V(0, -0.1, 0)); g.add(bl); bulbAt.push(bl.position.clone()); const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.06, 8), toon('#2b2d33')); sock.position.copy(p).add(V(0, -0.03, 0)); g.add(sock); }
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); g.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x3a2a20 })));
    g.updateMatrixWorld(true);
    for (let k = 0; k < bulbAt.length; k += 8) glow.push(bulbAt[k].clone().applyMatrix4(g.matrixWorld));
    for (const l of lanterns) glow.push(l.applyMatrix4(g.matrixWorld));
    // planters of flowers at the sea-side corners, and a sign at the way in from the path
    for (const [x, z] of [[-5.6, 6.0], [5.6, 6.0], [-6.4, 2.0], [6.4, 2.0]]) {
      const pl = new THREE.Group(); pl.position.set(x, 0, z); g.add(pl);
      add(pl, new RoundedBoxGeometry(1.0, 0.5, 0.5, 2, 0.03).translate(0, 0.25, 0), darkWood, 1.04);
      add(pl, box(0.92, 0.03, 0.42).translate(0, 0.49, 0), toon('#5a3d28'));
      for (let k = 0; k < 9; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon(['#ff7aa8', '#ffd447', '#ffffff', '#ff8a3c'][k % 4])); f.position.set(-0.38 + (k % 5) * 0.19, 0.62 + (k % 2) * 0.06, (k % 3 - 1) * 0.12); pl.add(f); const lf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon('#4f9a50')); lf.scale.set(0.6, 1.4, 0.4); lf.position.set(-0.4 + (k % 5) * 0.2, 0.56, (k % 3 - 1) * 0.12 + 0.05); pl.add(lf); }
      circle(x, z, 0.55);
    }
    // a wooden archway where the path comes in, its sign up high where you see it over everyone's heads
    { const sx = -5.4, sz = -4.6, sg = new THREE.Group(); sg.position.set(sx, 0, sz); sg.rotation.y = -Math.PI * 0.75; g.add(sg); // facing those coming up the path
      for (const s of [-1, 1]) {
        add(sg, new RoundedBoxGeometry(0.16, 2.9, 0.16, 2, 0.03).translate(s * 1.25, 1.45, 0), darkWood, 1.04);
        add(sg, box(0.36, 0.06, 0.36).translate(s * 1.25, 0.03, 0), toon('#8a8f98'));
        rod(sg, V(s * 1.25, 2.2, 0), V(s * 0.85, 2.62, 0), 0.035, darkWood); // knee braces
      }
      add(sg, new RoundedBoxGeometry(2.9, 0.14, 0.18, 2, 0.04).translate(0, 2.95, 0), darkWood, 1.03); // the lintel
      const t = canvasTex(384, 96, (x) => { x.fillStyle = '#c49568'; x.fillRect(0, 0, 384, 96); x.strokeStyle = '#6b4a30'; x.lineWidth = 6; x.strokeRect(4, 4, 376, 88); x.fillStyle = '#4a3426'; x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🍺 海景啤酒花園', 192, 40); x.font = `700 22px ${FONT}`; x.fillText('看海・乾杯・吹海風', 192, 76); });
      add(sg, new RoundedBoxGeometry(2.3, 0.62, 0.07, 2, 0.02).translate(0, 2.5, 0), darkWood, 1.03);
      for (const face of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 0.55), new THREE.MeshBasicMaterial({ map: t })); f.position.set(0, 2.5, face * 0.037); if (face < 0) f.rotation.y = Math.PI; sg.add(f); } // painted on both sides
      for (const s of [-1, 1]) { rod(sg, V(s * 0.9, 2.88, 0), V(s * 0.9, 2.81, 0), 0.01, INK); }
      const cs = Math.cos(-Math.PI * 0.75), sn = Math.sin(-Math.PI * 0.75);
      for (const s of [-1, 1]) circle(sx + s * 1.25 * cs, sz - s * 1.25 * sn, 0.2); }
    // the bear behind the bar
    const bk = new Chick({ species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'none', name: '熊熊老闆', npc: true });
    const bp = W(0.9, BZ + 0.25); bk.root.position.set(bp.x, 0, bp.z); bk.root.rotation.y = BEER.ry; scene.add(bk.root);
    return bk;
  }

  // ------------------------------------------------------------------ the gossip pavilion
  private pavilion(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    const g = new THREE.Group(); g.position.set(GOSSIP.x, 0, GOSSIP.z); g.rotation.y = GOSSIP.ry; scene.add(g);
    const W = (lx: number, lz: number) => gossipAt(lx, lz);
    const circle = (lx: number, lz: number, r: number) => { const p = W(lx, lz); col.circles.push({ x: p.x, z: p.z, r }); };
    const seg = (ax: number, az: number, bx: number, bz: number, r: number) => { const a = W(ax, az), b = W(bx, bz); col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r }); };
    const stone = new THREE.MeshLambertMaterial({ map: paintTex('tex-stone', 3, 1), color: '#e4ddd2' });
    const red = toon('#b8322b'), darkRed = toon('#8f2620'), wood = new THREE.MeshLambertMaterial({ map: paintTex('tex-wood', 1, 1), color: '#a8784a' });
    const P = 0.18, R = GOSSIP_R, H = 2.75;
    // the round stone platform, a step ring round it
    add(g, new THREE.CylinderGeometry(GOSSIP_STEP, GOSSIP_STEP + 0.05, 0.09, 48).translate(0, 0.045, 0), stone);
    add(g, new THREE.CylinderGeometry(GOSSIP_PLAT, GOSSIP_PLAT + 0.02, P, 48).translate(0, P / 2, 0), stone, 1.01);
    // six columns at the corners (one edge left open toward -z for the way in)
    const corner = (k: number) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return V(Math.sin(a) * R, 0, Math.cos(a) * R); };
    for (let k = 0; k < 6; k++) {
      const c = corner(k);
      add(g, new THREE.CylinderGeometry(0.24, 0.27, 0.2, 16).translate(c.x, P + 0.1, c.z), stone); // the plinth
      add(g, new THREE.CylinderGeometry(0.13, 0.14, H - 0.2, 16).translate(c.x, P + 0.2 + (H - 0.2) / 2, c.z), red, 1.04);
      circle(c.x, c.z, 0.25);
    }
    // painted beams round the top, fretwork hanging beneath them
    const beamT = canvasTex(256, 32, (x) => { x.fillStyle = '#2f6f5a'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#3b5bb5'; x.fillRect(0, 4, 256, 6); x.fillRect(0, 22, 256, 6); x.fillStyle = '#e2b23c'; for (let k = 0; k < 8; k++) { x.beginPath(); x.arc(16 + k * 32, 16, 7, 0, Math.PI * 2); x.fill(); } });
    for (let k = 0; k < 6; k++) {
      const a = corner(k), b = corner((k + 1) % 6), mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b), ang = Math.atan2(b.x - a.x, b.z - a.z);
      const beam = new THREE.Mesh(new RoundedBoxGeometry(len + 0.3, 0.26, 0.2, 2, 0.04), [darkRed, darkRed, darkRed, darkRed, new THREE.MeshLambertMaterial({ map: beamT }), new THREE.MeshLambertMaterial({ map: beamT })]);
      beam.position.set(mid.x, P + H + 0.05, mid.z); beam.rotation.y = ang + Math.PI / 2; g.add(beam);
      const fret = new THREE.Group(); fret.position.set(mid.x, P + H - 0.25, mid.z); fret.rotation.y = ang + Math.PI / 2; g.add(fret);
      fret.add(new THREE.Mesh(box(len - 0.3, 0.03, 0.04).translate(0, -0.1, 0), red));
      for (let j = 0; j < 7; j++) { const x0 = -(len - 0.3) / 2 + (j + 0.5) * ((len - 0.3) / 7); fret.add(new THREE.Mesh(box(0.025, 0.22, 0.03).translate(x0, 0.01, 0), red)); fret.add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 10).translate(x0 + (len - 0.3) / 14, 0.02, 0), red)); }
    }
    // the roof: six glazed-tile faces rising to a gourd finial, the corners curling up at the eaves
    { const RR = R * 1.33, roof = softCone(RR, 1.95, 6); const p = roof.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue; const a = Math.atan2(x, z) - Math.PI / 6, edge = Math.abs(Math.cos(3 * a)); const out = Math.max(0, (r / RR - 0.55) / 0.45); p.setY(i, y + out * out * edge ** 6 * 0.45 - out * 0.12); } // eaves curl up at the corners, sag a little between
      roof.rotateY(Math.PI / 6); roof.translate(0, 1.95 / 2, 0); roof.computeVertexNormals(); // (the cone is built round its middle: sit its rim on the beams)
      const tileT = canvasTex(64, 64, (x) => { x.fillStyle = '#4f9a6a'; x.fillRect(0, 0, 64, 64); for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#5fae7a' : '#3f8a5a'; x.fillRect(k * 8, 0, 4, 64); } x.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 4; k++) x.fillRect(0, k * 16, 64, 2); }); tileT.wrapS = tileT.wrapT = THREE.RepeatWrapping; tileT.repeat.set(10, 4);
      const rf = add(g, roof, new THREE.MeshLambertMaterial({ map: tileT, side: THREE.DoubleSide }), 1.02); rf.position.y = P + H + 0.18;
      const under = new THREE.Mesh(new THREE.CircleGeometry(R * 1.25, 6, Math.PI / 6 + Math.PI / 2), toon('#8a5a3b', { side: THREE.DoubleSide })); under.rotation.x = Math.PI / 2; under.position.y = P + H + 0.17; g.add(under); // the boarded ceiling
      for (const [y, r] of [[2.05, 0.22], [2.34, 0.15], [2.56, 0.05]] as const) add(g, new THREE.SphereGeometry(r, 14, 10).translate(0, P + H + y, 0), toon('#e2b23c'), 1.05); }
    // benches between the columns (not across the way in), their backs leaning out over the rail
    for (const k of GOSSIP_SIDES) { // (no bench across the way in at -z)
      const a = corner(k), b = corner((k + 1) % 6), mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b) - 0.35;
      const th = Math.atan2(mid.x, mid.z), bg = new THREE.Group(); bg.position.copy(mid).setLength(GOSSIP_BENCH); bg.rotation.y = th; g.add(bg); // its +z points out of the pavilion
      add(bg, new RoundedBoxGeometry(len, 0.06, 0.5, 2, 0.02).translate(0, P + 0.45, 0.02), wood, 1.04); // deep enough for a round chick
      for (const s of [-1, 1]) add(bg, box(0.06, 0.45, 0.46).translate(s * (len / 2 - 0.1), P + 0.225, 0.02), darkRed);
      for (let j = 0; j < 9; j++) { const x0 = -len / 2 + 0.1 + j * ((len - 0.2) / 8); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), red); sp.position.set(x0, P + 0.75, 0.36); sp.rotation.x = 0.5; bg.add(sp); }
      add(bg, new RoundedBoxGeometry(len, 0.07, 0.1, 2, 0.03).translate(0, P + 1.02, 0.52), red);
      const tx = Math.cos(th), tz = -Math.sin(th), c0 = bg.position; // along the bench, in the pavilion's frame
      seg(c0.x - tx * len / 2, c0.z - tz * len / 2, c0.x + tx * len / 2, c0.z + tz * len / 2, 0.3);
    }
    // the round stone table, drum stools, a tea set and seeds on the table
    add(g, new THREE.CylinderGeometry(0.92, 0.88, 0.09, 32).translate(0, P + 0.72, 0), stone, 1.03);
    add(g, new THREE.CylinderGeometry(0.22, 0.32, 0.66, 20).translate(0, P + 0.34, 0), stone);
    circle(0, 0, 0.95);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.sin(a) * GOSSIP_STOOL, z = Math.cos(a) * GOSSIP_STOOL, st = new THREE.Group(); st.position.set(x, P, z); g.add(st);
      const drum = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.25, 0.12], [0.26, 0.26], [0.24, 0.42], [0.2, 0.48], [0, 0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
      add(st, drum, stone, 1.04);
      st.add(new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.012, 4, 24).rotateX(Math.PI / 2).translate(0, 0.26, 0), toon('#b9ae9c'))); // a carved band
    }
    const tea = new THREE.Group(); tea.position.set(0, P + 0.765, 0); g.add(tea);
    add(tea, new THREE.SphereGeometry(0.12, 16, 12).scale(1, 0.8, 1).translate(0, 0.1, 0), toon('#7a4a2a'), 1.05); // the teapot
    tea.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.14, 8).rotateZ(-1.0).translate(0.15, 0.13, 0), toon('#7a4a2a')));
    tea.add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI).rotateZ(Math.PI / 2).translate(-0.13, 0.12, 0), toon('#7a4a2a')));
    tea.add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6).translate(0, 0.2, 0), toon('#7a4a2a')));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.05, 12).translate(Math.sin(a) * 0.4, 0.025, Math.cos(a) * 0.4), toon('#e9f1ea')); tea.add(outline(c, 1.08)); }
    tea.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.02, 20).translate(-0.3, 0.01, -0.25), toon('#ffffff')));
    for (let k = 0; k < 16; k++) { const sd = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), toon('#2b2b30')); sd.scale.set(1, 0.35, 0.6); sd.position.set(-0.3 + Math.cos(k * 2.4) * (0.02 + (k % 5) * 0.02), 0.026, -0.25 + Math.sin(k * 2.4) * (0.02 + (k % 5) * 0.02)); tea.add(sd); }
    // the aunties' things on their bench: a thermos, a tray of cups, a paper fan and an old radio
    { const bz = GOSSIP_BENCH;
      const th = new THREE.Group(); th.position.set(0.05, P + 0.48, bz); g.add(th);
      add(th, new THREE.CylinderGeometry(0.08, 0.08, 0.36, 16).translate(0, 0.18, 0), toon('#e8473f'), 1.05);
      th.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 16).translate(0, 0.39, 0), toon('#f4f1ea')));
      th.add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 4, 10, Math.PI).translate(0, 0.42, 0), toon('#3a3d44')));
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16, 0, Math.PI), toon('#ffd1dc', { side: THREE.DoubleSide })); fan.rotation.x = -Math.PI / 2 + 0.05; fan.position.set(-1.55, P + 0.49, bz); g.add(fan);
      const radio = new THREE.Group(); radio.position.set(1.55, P + 0.48, bz); g.add(radio);
      add(radio, new RoundedBoxGeometry(0.34, 0.2, 0.12, 2, 0.03).translate(0, 0.1, 0), toon('#c49568'), 1.05);
      const grille = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), toon('#5a4030')); grille.position.set(-0.07, 0.1, 0.061); radio.add(grille);
      radio.add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 6).rotateZ(-0.5).translate(0.14, 0.33, 0), toon('#c9ced6'))); }
    // two red lanterns hung under the eaves at the way in
    for (const k of [2, 3]) {
      const c = corner(k), lt = new THREE.Group(); lt.position.set(c.x * 0.92, P + H - 0.45, c.z * 0.92); g.add(lt);
      lt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4).translate(0, 0.35, 0), INK));
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), this.lanternM); body.scale.y = 1.2; lt.add(outline(body, 1.05));
      for (const y of [-0.22, 0.22]) lt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12).translate(0, y, 0), toon('#e2b23c')));
      lt.add(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.03, 0.2, 6).translate(0, -0.35, 0), toon('#e2b23c')));
      g.updateMatrixWorld(true); glow.push(lt.getWorldPosition(new THREE.Vector3()));
    }
    // today's gossip, pinned on a board outside by the way in
    { const bx = 3.6, bz = -6.0, bd = new THREE.Group(); bd.position.set(bx, 0, bz); bd.rotation.y = Math.PI + 0.35; g.add(bd); // facing those coming up the path
      for (const s of [-1, 1]) add(bd, new RoundedBoxGeometry(0.1, 2.0, 0.1, 2, 0.02).translate(s * 0.85, 1.0, 0), toon('#6b4a30'), 1.04);
      add(bd, softCone(1.25, 0.35, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3).translate(0, 2.2, 0), toon('#b8322b'), 1.03); // a little roof
      const t = canvasTex(320, 256, (x) => {
        x.fillStyle = '#c99a6b'; x.fillRect(0, 0, 320, 256); for (let k = 0; k < 300; k++) { x.fillStyle = `rgba(90,60,30,${0.08 + (k % 3) * 0.04})`; x.fillRect((k * 37) % 320, (k * 53) % 256, 2, 2); } // cork
        x.fillStyle = '#b8322b'; x.fillRect(80, 8, 160, 40); x.fillStyle = '#fff6df'; x.font = `900 28px ${FONT}`; x.textAlign = 'center'; x.fillText('今日八卦 📰', 160, 38);
        const notes = ['貓熊爺爺以前是搖滾鼓手？！', '麵包店貓咪偷練芭蕾 🩰', '海上有鯨魚噴水 🐋', '熊熊教練怕蟑螂', '企鵝船長釣到第三隻靴子', '啤酒花園有秘密調酒 🍹'];
        notes.forEach((n, k) => { const nx = 14 + (k % 2) * 152, ny = 60 + Math.floor(k / 2) * 64, col = ['#fff8c4', '#ffd1dc', '#d4f0ff'][k % 3]; x.save(); x.translate(nx + 70, ny + 26); x.rotate(((k * 37) % 9 - 4) * 0.02); x.fillStyle = col; x.fillRect(-70, -26, 140, 52); x.fillStyle = '#4a3426'; x.font = `700 15px ${FONT}`; x.textAlign = 'center'; x.fillText(n, 0, 5, 132); x.fillStyle = '#e8473f'; x.beginPath(); x.arc(0, -20, 4, 0, Math.PI * 2); x.fill(); x.restore(); });
      });
      add(bd, new RoundedBoxGeometry(1.8, 1.3, 0.08, 2, 0.02).translate(0, 1.35, 0), toon('#6b4a30'), 1.03);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.18), new THREE.MeshBasicMaterial({ map: t })); f.position.set(0, 1.35, 0.042); bd.add(f);
      seg(bx - 0.9, bz, bx + 0.9, bz, 0.2); }
    // potted plants either side of the way in
    for (const s of [-1, 1]) {
      const pot = new THREE.Group(); pot.position.set(s * 2.5, 0, -5.0); g.add(pot);
      add(pot, new THREE.CylinderGeometry(0.3, 0.22, 0.5, 16).translate(0, 0.25, 0), toon('#b86b3f'), 1.05);
      pot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 16).translate(0, 0.49, 0), toon('#5a3d28')));
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, lf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), toon(k % 2 ? '#4f9a50' : '#5fae5e')); lf.scale.set(0.45, 1.3, 0.25); lf.position.set(Math.sin(a) * 0.15, 0.85 + (k % 3) * 0.1, Math.cos(a) * 0.15); lf.rotation.set(Math.cos(a) * 0.5, a, -Math.sin(a) * 0.5); pot.add(lf); }
      circle(s * 2.5, -5.0, 0.35);
    }
    // the aunties, side by side on the back bench, chatting
    for (const [k, sp, colr, acc, name] of [[0, 'cat', '#e9b98a', 'glasses', '貓咪阿姨'], [1, 'rabbit', '#f4f0ea', 'bow', '兔兔阿姨']] as const) {
      const c = new Chick({ species: sp, style: 'mochi', color: colr, acc, name, npc: true });
      const p = W(k ? 0.95 : -0.95, GOSSIP_BENCH - 0.12); c.root.position.set(p.x, P, p.z); c.root.rotation.y = GOSSIP.ry + Math.PI + (k ? -0.35 : 0.35); // facing the table, turned a little toward each other
      c.activity = 'sit'; c.root.userData.fixedFacing = true; scene.add(c.root); this.aunties.push(c);
    }
  }

  update(t: number, dt: number, night: number, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
    // lights warm up after dusk
    this.bulbs.color.set('#f6efd8').lerp(new THREE.Color('#ffd27a'), night).multiplyScalar(1 + night * 0.2);
    this.lanternM.color.set('#d8473f').lerp(new THREE.Color('#ff7a4a'), night);
    const nearBeer = !!me && Math.hypot(me.x - BEER.x, me.z - BEER.z) < 30, nearGossip = !!me && Math.hypot(me.x - GOSSIP.x, me.z - GOSSIP.z) < 30;
    if (nearBeer) {
      lookAtVisitor(this.barkeep, me, dt, 6);
      if (me && Math.hypot(me.x - BEER.x, me.z - BEER.z) < 7 && t - this.barGreeted > 40) { this.barGreeted = t; this.barkeep.say(BAR_LINES[Math.floor(Math.random() * BAR_LINES.length)]); this.barkeep.playEmote('wave'); }
      this.barkeep.update(dt, t, fx, camDir);
    }
    if (nearGossip) {
      // the aunties take turns, one line every few seconds, with a laugh now and then
      const k = Math.floor(t / 5.5) % GOSSIP_LINES.length;
      if (k !== this.line) {
        this.line = k; const [who, text] = GOSSIP_LINES[k]; this.aunties[who].say(text);
        if (/😂|！$/.test(text)) this.aunties[who].playEmote(who ? 'jump' : 'heart');
      }
      if (me && Math.hypot(me.x - GOSSIP.x, me.z - GOSSIP.z) < 4.5 && t - this.greeted > 50) { this.greeted = t; const a = this.aunties[Math.floor(Math.random() * 2)]; a.say(GREETS[Math.floor(Math.random() * GREETS.length)]); a.playEmote('wave'); }
      for (const a of this.aunties) a.update(dt, t, fx, camDir);
    }
  }
}
