import * as THREE from 'three';
import { NIGHT_MARKET, ROADS, SCOOTERS, SHOPS, STALLS, TOWN, TOWN_CROSS_ROW, TOWN_ROW, TOWN_SHOPS } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';

// 啾啾夜市 (night market) and 啾啾老街 (a Taiwanese street with arcaded shophouses).

function add<T extends THREE.Mesh>(parent: THREE.Object3D, mesh: T, ol = 0): T {
  if (ol) outline(mesh, ol);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function label(text: string, w: number, h: number, bg: string, fg: string, vertical = false, border = '#4a3426') {
  const c = document.createElement('canvas');
  c.width = vertical ? 128 : 512; c.height = vertical ? 512 : 128;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(5, 5, c.width - 10, c.height - 10);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (vertical) {
    const chars = [...text], size = Math.min(92, 440 / chars.length);
    x.font = `900 ${size}px ${FONT}`;
    chars.forEach((ch, i) => x.fillText(ch, 64, 256 + (i - (chars.length - 1) / 2) * size * 1.05));
  } else {
    x.font = `900 ${Math.min(84, 900 / [...text].length)}px ${FONT}`;
    x.fillText(text, 256, 68, 480);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t });
  const side = toon(bg);
  return new THREE.Mesh(box(w, h, 0.1), [side, side, side, side, m, m]);
}

/** Place a child built in local space (front faces +z) into the world. */
function placed(g: THREE.Object3D, x: number, z: number, ry: number) {
  g.position.set(x, 0, z); g.rotation.y = ry;
  return g;
}

const parked = new Map<string, THREE.Object3D>();
/** hide a parked scooter while somebody is riding it */
export function setParked(id: string, there: boolean) { const g = parked.get(id); if (g) g.visible = there; }
/** move a parked scooter to where its rider left it */
export function moveParked(id: string, x: number, z: number, ry: number) { const g = parked.get(id); if (g) { g.position.set(x, 0, z); g.rotation.y = ry; } }

/** A cute round scooter; front is +z. */
export function scooterModel(color: string) {
  const g = new THREE.Group();
  const c = toon(color), steel = toon('#d7dde6');
  const body = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), c), 1.06); body.scale.set(0.6, 0.55, 1.3); body.position.y = 0.55;
  add(g, new THREE.Mesh(box(0.35, 0.12, 0.6), toon('#3b2a20'))).position.set(0, 0.85, -0.15);
  const stem = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), steel)); stem.position.set(0, 1.0, 0.5); stem.rotation.x = -0.3;
  add(g, new THREE.Mesh(box(0.6, 0.06, 0.06), steel)).position.set(0, 1.33, 0.6);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1b8 })); lamp.position.set(0, 1.0, 0.72); g.add(lamp);
  for (const z of [-0.5, 0.55]) {
    const w = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.08, 8, 16), INK)); w.rotation.y = Math.PI / 2; w.position.set(0, 0.22, z);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Shop interiors and shopkeepers
// ---------------------------------------------------------------------------
const KEEPERS: Record<string, { name: string; species: 'dog' | 'bear' | 'cat' | 'chick'; style: 'mochi' | 'fluffy'; color: string; acc: 'none' | 'bow' | 'hat'; greet: string[] }> = {
  store: { name: '狗狗店員', species: 'dog', style: 'mochi', color: '#fff6ea', acc: 'none', greet: ['歡迎光臨～叮咚！', '霜淇淋今天特別綿喔', '要不要加購一顆飯糰？'] },
  breakfast: { name: '熊熊老闆娘', species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'none', greet: ['早安！今天要吃什麼？', '吐司幫你烤酥一點喔', '豆漿要冰的還是溫的？'] },
  bakery: { name: '貓咪麵包師', species: 'cat', style: 'fluffy', color: '#f6b26b', acc: 'hat', greet: ['剛出爐的喔，香不香？', '菠蘿麵包是招牌喵', '小雞蛋糕今天也很可愛'] },
  florist: { name: '小雞花店員', species: 'chick', style: 'mochi', color: '#ffc6d9', acc: 'bow', greet: ['要送給誰的花呢？', '今天的花開得特別好', '送花給自己也很棒喔'] },
};
const shopRooms: { id: string; x: number; z: number; ry: number; W: number; A: number; D?: number }[] = [];
const doors: { l: THREE.Object3D; r: THREE.Object3D; x: number; z: number; open: number }[] = [];
/** called when you step inside a shop (for the door chime) */
export const townEvents = { onEnter: (_id: string) => {} };
/** solid building pieces the camera should not see through */
export const cameraBlockers: THREE.Object3D[] = [];
/** walls, pillars and building blocks only: small trim isn't worth a raycast */
function blocksCamera(o: THREE.Object3D) {
  const m = o as THREE.Mesh;
  if (!m.isMesh || m.geometry.type !== 'BoxGeometry') return false;
  const p = (m.geometry as THREE.BoxGeometry).parameters;
  return Math.max(p.width, p.height, p.depth) >= 1.2 && !(m.material as THREE.Material & { transparent?: boolean }).transparent;
}
let lastInside: string | null = null;
const keepers: { id: string; chick: Chick; greeted: number }[] = [];

function buildInterior(g: THREE.Group, id: string, W: number, D: number, A: number, H: number) {
  const floorTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : id === 'store' ? '#dff3ff' : '#fbe7d0'; x.fillRect(i * 32, j * 32, 32, 32); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W, D - A); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, D - A), new THREE.MeshToonMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.02, -(A + D) / 2); g.add(floor);
  const wallM = toon(id === 'florist' ? '#fff0f5' : id === 'bakery' ? '#fff4e0' : '#ffffff');
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.12, H, D - A), wallM)).position.set(s * (W / 2 - 0.06), H / 2, -(A + D) / 2);
  add(g, new THREE.Mesh(box(W, H, 0.12), wallM)).position.set(0, H / 2, -D + 0.06);
  const ceil = new THREE.Mesh(box(W, 0.08, D - A), toon('#ffffff')); ceil.position.set(0, H - 0.04, -(A + D) / 2); g.add(ceil);
  const light = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xfffbe8 })); light.position.set(0, H - 0.1, -(A + D) / 2); g.add(light);
  // counter
  const counterCol = { store: '#3fae5a', breakfast: '#f2a541', bakery: '#c08d58', florist: '#ff9bb8' }[id] ?? '#c08d58';
  add(g, new THREE.Mesh(box(3, 1, 0.6), toon(counterCol)), 1.03).position.set(0, 0.5, -4.4);
  add(g, new THREE.Mesh(box(3.1, 0.08, 0.7), toon('#fffaf0'))).position.set(0, 1.04, -4.4);
  // goods along the back wall
  const shelf = (y: number) => add(g, new THREE.Mesh(box(W - 0.6, 0.06, 0.4), toon('#c08d58'))).position.set(0, y, -D + 0.3);
  const goods = (cols: string[], y: number, shape: 'box' | 'ball' | 'loaf') => {
    for (let k = 0; k < 9; k++) {
      const c = toon(cols[k % cols.length]);
      const m = shape === 'box' ? new THREE.Mesh(box(0.25, 0.32, 0.2), c) : new THREE.Mesh(new THREE.SphereGeometry(shape === 'loaf' ? 0.16 : 0.13, 12, 10), c);
      if (shape === 'loaf') m.scale.set(1.5, 0.8, 1);
      m.position.set(-1.9 + k * 0.48, y + 0.18, -D + 0.3); g.add(outline(m, 1.08));
    }
  };
  if (id === 'store') {
    shelf(0.9); shelf(1.6);
    goods(['#ff7aa8', '#ffd447', '#7ec8ff', '#a8e48a'], 0.9, 'box'); goods(['#ffffff', '#ff9f1c', '#c9a7ff'], 1.6, 'box');
    const fridge = add(g, new THREE.Mesh(box(0.9, 2.2, 0.7), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.7 })), 1.02);
    fridge.position.set(-W / 2 + 0.6, 1.1, -3.2);
    for (let k = 0; k < 8; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8), toon(['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a'][k % 4])); b.position.set(-W / 2 + 0.4 + (k % 4) * 0.13, 0.6 + Math.floor(k / 4) * 0.6, -3.2); g.add(b); }
  } else if (id === 'breakfast') {
    add(g, new THREE.Mesh(box(1.4, 0.1, 0.5), toon('#5a5a62'))).position.set(-0.6, 1.1, -4.4); // griddle
    const menu = label('漢堡・吐司・蛋餅・豆漿', 3.4, 0.7, '#fff6df', '#4a3426'); menu.position.set(0, 2.1, -D + 0.14); g.add(menu);
  } else if (id === 'bakery') {
    shelf(0.9); shelf(1.6);
    goods(['#f2c14e', '#e0a95a', '#c98e5a'], 0.9, 'loaf'); goods(['#f2c14e', '#ffd166', '#fff0cc'], 1.6, 'loaf');
  } else if (id === 'florist') {
    for (let k = 0; k < 5; k++) {
      const bx = -1.8 + k * 0.9;
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.45, 12), toon('#9aa3ad')), 1.05).position.set(bx, 0.23, -D + 0.45);
      for (let f = 0; f < 4; f++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(['#ff7aa8', '#ffd447', '#ffffff', '#c9a7ff', '#ff8a80'][(k + f) % 5])); fl.position.set(bx + Math.cos(f * 1.6) * 0.1, 0.62 + (f % 2) * 0.08, -D + 0.45 + Math.sin(f * 1.6) * 0.1); g.add(fl); }
    }
  }
  // the shopkeeper behind the counter
  const kp = KEEPERS[id];
  if (kp) {
    const c = new Chick({ species: kp.species, style: kp.style, color: kp.color, acc: kp.acc, name: kp.name, npc: true });
    c.root.position.set(0, 0, -5.0);
    c.root.scale.setScalar(0.85);
    g.add(c.root);
    keepers.push({ id, chick: c, greeted: -1e9 });
  }
}

/** Which shop room (if any) is this point inside? */
export function shopRoomAt(x: number, z: number) {
  for (const r of shopRooms) {
    const dx = x - r.x, dz = z - r.z, c = Math.cos(r.ry), s = Math.sin(r.ry);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < r.W / 2 && lz < -r.A && lz > -(r.D ?? 5.6)) return r.id;
  }
  return null;
}

/** 啾啾便利商店: a wide, bright store with sliding doors, aisles, a drinks wall and a counter. */
function bigStore(scene: THREE.Scene, cx: number, line: number, col: Colliders) {
  const g = new THREE.Group();
  const W = 10, A = TOWN.arcade, D = 10, H = 3.6;
  const white = toon('#ffffff'), green = toon('#3fae5a'), orange = toon('#ff9f1c'), steel = toon('#d7dde6');
  // the floor above and the roof
  add(g, new THREE.Mesh(box(W, 2.6, D), toon('#e8f4ee')), 1.01).position.set(0, H + 1.3, -D / 2);
  add(g, new THREE.Mesh(box(W, 0.25, D + 0.1), white)).position.set(0, H + 0.12, -D / 2 + 0.05);
  for (const x of [-W / 2 + 0.2, W / 2 - 0.2, -1.6, 1.6]) add(g, new THREE.Mesh(box(0.38, H, 0.38), white), 1.04).position.set(x, H / 2, -0.2);
  // stripe band and sign over the glass front
  for (const [y, m] of [[H - 0.25, green], [H - 0.5, orange], [H - 0.75, green]] as const) add(g, new THREE.Mesh(box(W, 0.22, 0.12), m)).position.set(0, y, -A + 0.08);
  const sign = label('啾啾便利商店', 6, 0.9, '#ffffff', '#3fae5a', false, '#3fae5a'); sign.position.set(0, H + 0.6, 0.25); g.add(sign);
  // glass front either side of the sliding doors
  const glassM = new THREE.MeshToonMaterial({ color: '#cdeeff', transparent: true, opacity: 0.35, depthWrite: false });
  for (const s of [-1, 1]) {
    const pane = new THREE.Mesh(box((W - 2.4) / 2, H - 0.9, 0.06), glassM);
    pane.position.set(s * (1.2 + (W - 2.4) / 4), (H - 0.9) / 2, -A); g.add(pane);
    add(g, new THREE.Mesh(box(0.1, H - 0.9, 0.12), white)).position.set(s * 1.2, (H - 0.9) / 2, -A);
  }
  const door = () => { const d = new THREE.Mesh(box(1.1, H - 1.0, 0.05), glassM); d.position.y = (H - 1.0) / 2; return d; };
  const dl = door(), dr = door(); dl.position.set(-0.55, dl.position.y, -A + 0.05); dr.position.set(0.55, dr.position.y, -A + 0.05);
  g.add(dl, dr);
  // inside: floor, walls, ceiling lights
  const tiles = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#eef6fb'; x.fillRect(i * 32, j * 32, 32, 32); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W, D - A); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, D - A), new THREE.MeshToonMaterial({ map: tiles }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.02, -(A + D) / 2); g.add(floor);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.12, H, D - A), white)).position.set(s * (W / 2 - 0.06), H / 2, -(A + D) / 2);
  add(g, new THREE.Mesh(box(W, H, 0.12), white)).position.set(0, H / 2, -D + 0.06);
  const ceil = new THREE.Mesh(box(W, 0.08, D - A), white); ceil.position.set(0, H - 0.04, -(A + D) / 2); g.add(ceil);
  for (let i = 0; i < 3; i++) for (const x of [-2.5, 2.5]) {
    const l = new THREE.Mesh(box(1.8, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, H - 0.1, -A - 1.6 - i * 2.4); g.add(l);
  }
  // drinks wall along the back
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 0.95 + i * 1.62;
    add(g, new THREE.Mesh(box(1.5, 2.4, 0.7), steel), 1.02).position.set(x, 1.2, -D + 0.5);
    const glass = new THREE.Mesh(box(1.4, 2.1, 0.04), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.45 }));
    glass.position.set(x, 1.25, -D + 0.87); g.add(glass);
    for (let k = 0; k < 12; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 8), toon(['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a', '#ffffff', '#ff9f1c'][(k + i) % 6]));
      b.position.set(x - 0.5 + (k % 4) * 0.33, 0.55 + Math.floor(k / 4) * 0.65, -D + 0.7); g.add(b);
    }
  }
  // two aisles of shelves running front to back
  const goodsCols = ['#ff7aa8', '#ffd447', '#7ec8ff', '#a8e48a', '#ffffff', '#c9a7ff', '#ff9f1c'];
  for (const x of [0.4, 3.2]) {
    add(g, new THREE.Mesh(box(0.8, 1.5, 4.0), toon('#f0ede6')), 1.02).position.set(x, 0.75, -6.0);
    for (const s of [-1, 1]) for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 8; k++) {
      const item = new THREE.Mesh(box(0.12, 0.22, 0.32), toon(goodsCols[(k + lv + (s > 0 ? 3 : 0)) % goodsCols.length]));
      item.position.set(x + s * 0.47, 0.35 + lv * 0.45, -7.7 + k * 0.48); g.add(item);
    }
  }
  // counter along the left wall, with a register and a soft-serve machine
  add(g, new THREE.Mesh(box(0.9, 1.05, 3.2), green), 1.03).position.set(-3.5, 0.53, -4.6);
  add(g, new THREE.Mesh(box(1.0, 0.08, 3.3), white)).position.set(-3.5, 1.08, -4.6);
  add(g, new THREE.Mesh(box(0.45, 0.35, 0.4), toon('#5a5a62')), 1.06).position.set(-3.5, 1.3, -5.6);
  const ice = new THREE.Group();
  add(ice, new THREE.Mesh(box(0.55, 0.8, 0.5), white), 1.05).position.y = 0.4;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 12), toon('#e0a95a')); cone.rotation.x = Math.PI; cone.position.set(0, 0.95, 0.2); ice.add(cone);
  const swirl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.25, 12), toon('#fff6e6')); swirl.position.set(0, 1.18, 0.2); ice.add(swirl);
  ice.position.set(-3.5, 1.1, -3.4); g.add(ice);
  // the clerk behind the counter, facing the shop
  const kp = KEEPERS.store;
  const clerk = new Chick({ species: kp.species, style: kp.style, color: kp.color, acc: kp.acc, name: kp.name, npc: true });
  clerk.root.position.set(-4.4, 0, -4.6); clerk.root.rotation.y = Math.PI / 2; clerk.root.scale.setScalar(0.85); g.add(clerk.root);
  keepers.push({ id: 'store', chick: clerk, greeted: -1e9 });
  g.traverse((o) => { o.castShadow = false; });
  for (const o of g.children) if (blocksCamera(o)) cameraBlockers.push(o);
  g.position.set(cx, 0, line);
  scene.add(g);
  // walls you bump into (local = world offsets here, the store faces +z)
  const seg = (ax: number, az: number, bx: number, bz: number, r: number) => col.segs.push({ ax: cx + ax, az: line + az, bx: cx + bx, bz: line + bz, r });
  seg(-W / 2, -A, -1.15, -A, 0.2); seg(1.15, -A, W / 2, -A, 0.2);
  seg(-W / 2 + 0.1, -A, -W / 2 + 0.1, -D, 0.2); seg(W / 2 - 0.1, -A, W / 2 - 0.1, -D, 0.2);
  seg(-W / 2, -D + 0.9, W / 2, -D + 0.9, 0.2);
  seg(-3.5, -3.0, -3.5, -6.2, 0.5); // counter
  for (const x of [0.4, 3.2]) seg(x, -4.0, x, -8.0, 0.45); // aisles
  for (const x of [-W / 2 + 0.2, W / 2 - 0.2, -1.6, 1.6]) col.circles.push({ x: cx + x, z: line - 0.2, r: 0.28 });
  shopRooms.push({ id: 'store', x: cx, z: line, ry: 0, W, A, D });
  doors.push({ l: dl, r: dr, x: cx, z: line - A, open: 0 });
}

export interface Town { update(t: number, night: number, dt: number, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null): void }

export function buildTown(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Town {
  const wall = (cx: number, cz: number, ry: number, half: number, r: number, lz = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const at = (lx: number) => ({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c });
    const a = at(-half), b = at(half);
    col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r });
  };
  const solid = (x: number, z: number, r: number) => col.circles.push({ x, z, r });
  const spin: THREE.Object3D[] = [];
  const lights: { mesh: THREE.Mesh; phase: number }[] = [];

  // =========================== night market ===========================
  const red = toon('#e8473f'), gold = toon('#ffd447'), white = toon('#ffffff'), wood = toon('#c08d58');
  {
    // entrance arch
    const arch = new THREE.Group();
    for (const s of [-1, 1]) add(arch, new THREE.Mesh(box(0.6, 5.2, 0.6), red), 1.06).position.set(0, 2.6, s * 4.4);
    add(arch, new THREE.Mesh(box(0.7, 0.5, 10), red), 1.04).position.set(0, 5.3, 0);
    const sign = label('啾啾夜市', 6.4, 1.6, '#e8473f', '#ffd447');
    sign.rotation.y = -Math.PI / 2; sign.position.set(-0.4, 4.3, 0); arch.add(sign);
    const sign2 = sign.clone(); sign2.rotation.y = Math.PI / 2; sign2.position.x = 0.4; arch.add(sign2);
    arch.position.set(NIGHT_MARKET.x0 + 0.5, 0, 0);
    scene.add(arch);
    for (const s of [-1, 1]) solid(NIGHT_MARKET.x0 + 0.5, s * 4.4, 0.45);
    // red-brick street
    const street = new THREE.Mesh(new THREE.PlaneGeometry(NIGHT_MARKET.x1 - NIGHT_MARKET.x0, NIGHT_MARKET.w + 4), toon('#e9b49a'));
    street.rotation.x = -Math.PI / 2; street.position.set((NIGHT_MARKET.x0 + NIGHT_MARKET.x1) / 2, 0.012, 0); street.receiveShadow = true;
    scene.add(street);
    // lantern strings across the street
    const lanternM = toon('#ff4d3d'), capM = toon('#ffd447');
    const wire: number[] = [];
    for (let x = NIGHT_MARKET.x0 + 3; x < NIGHT_MARKET.x1; x += 3.5) {
      wire.push(x, 4.8, -5, x, 4.4, 0, x, 4.4, 0, x, 4.8, 5);
      for (const z of [-2.8, 0, 2.8]) {
        const l = add(scene, new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), lanternM), 1.08);
        l.scale.y = 1.25; l.position.set(x, 3.95, z);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), capM); cap.position.set(x, 4.38, z); scene.add(cap);
        glow.push(new THREE.Vector3(x, 3.95, z));
        lights.push({ mesh: l, phase: x + z });
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x4a3426 })));
    for (let x = NIGHT_MARKET.x0 + 3; x < NIGHT_MARKET.x1; x += 7) for (const s of [-1, 1]) {
      add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.9, 8), wood)).position.set(x, 2.45, s * 5.2);
    }
  }
  for (const st of STALLS) {
    const g = new THREE.Group();
    const c = toon(st.color);
    add(g, new THREE.Mesh(box(3.4, 1.0, 1.2), white), 1.03).position.set(0, 0.5, 0.2);
    add(g, new THREE.Mesh(box(3.6, 0.12, 1.5), c), 1.03).position.set(0, 1.06, 0.25);
    add(g, new THREE.Mesh(box(3.4, 2.4, 0.15), toon('#fff4d6'))).position.set(0, 1.2, -0.65);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), wood)).position.set(s * 1.65, 1.3, 0.9);
    for (let i = 0; i < 6; i++) { // striped canopy
      const sp = add(g, new THREE.Mesh(box(3.8 / 6, 0.07, 2.0), i % 2 ? white : c));
      sp.position.set(-1.9 + (i + 0.5) * (3.8 / 6), 2.7, 0.15); sp.rotation.x = 0.18;
    }
    const sign = label(st.name, 2.6, 0.62, '#fff6df', '#4a3426');
    sign.position.set(0, 3.15, 1.05); g.add(sign);
    // what the stall shows on its counter
    if (st.id === 'nm-balloon') {
      const cols = ['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a', '#c9a7ff'];
      for (let i = 0; i < 15; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), toon(cols[i % 5]));
        b.position.set(-1.2 + (i % 5) * 0.6, 1.45 + Math.floor(i / 5) * 0.4, -0.55); g.add(b);
      }
    } else if (st.id === 'nm-fish') {
      const tub = add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.0, 0.35, 24), toon('#5b8def')), 1.04);
      tub.position.set(0, 1.25, 0.2);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.02, 24), toon('#9fd8ff')); water.position.set(0, 1.42, 0.2); g.add(water);
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon('#ff9f1c')); f.scale.set(1.6, 0.7, 0.8);
        f.position.set(Math.cos(i * 1.3) * 0.6, 1.45, 0.2 + Math.sin(i * 1.3) * 0.5); f.userData.i = i; g.add(f); spin.push(f);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const p = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), c), 1.1);
        p.position.set(-0.9 + i * 0.6, 1.25, 0.5);
      }
    }
    scene.add(placed(g, st.x, st.z, st.ry));
    wall(st.x, st.z, st.ry, 1.7, 0.75, 0);
  }

  // =========================== 啾啾老街 ===========================
  const asphalt = toon('#868d99'), lineM = new THREE.MeshBasicMaterial({ color: 0xffffff }), tile = toon('#e6dccd');
  for (const [ax, az, bx, bz, w] of ROADS) {
    const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, len), asphalt);
    road.rotation.x = -Math.PI / 2; road.rotation.z = ang; road.position.set((ax + bx) / 2, 0.014, (az + bz) / 2); road.receiveShadow = true;
    scene.add(road);
    for (let d = 1.5; d < len - 1; d += 3) { // dashed centre line
      const k = d / len;
      if (Math.abs(ax + (bx - ax) * k - TOWN.crossX) < 4 && Math.abs(az + (bz - az) * k) < 4.5) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 1.4), lineM);
      dash.rotation.x = -Math.PI / 2; dash.rotation.z = ang; dash.position.set(ax + (bx - ax) * k, 0.02, az + (bz - az) * k);
      scene.add(dash);
    }
  }
  // arcade floor strips along the main road
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(TOWN.x0 - TOWN.x1, TOWN.front + TOWN.arcade - TOWN.road / 2), tile);
    strip.rotation.x = -Math.PI / 2; strip.position.set((TOWN.x0 + TOWN.x1) / 2, 0.013, s * (TOWN.road / 2 + (TOWN.front + TOWN.arcade - TOWN.road / 2) / 2));
    strip.receiveShadow = true; scene.add(strip);
  }
  // zebra crossings on each side of the intersection
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const z1 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.6), lineM);
    z1.rotation.x = -Math.PI / 2; z1.position.set(TOWN.crossX + s * 4.6, 0.021, i * 0.95); scene.add(z1);
  }

  // shophouses: local +z is the street side, the arcade runs behind the front pillars
  const facades = ['#bfe3d0', '#fff0d6', '#ffd6dc', '#cfe3ff', '#ffe0c2', '#e6d8ff', '#fff6b8'];
  const vSigns = ['啾啾冰果室', '小雞理髮', '蛋黃補習班', '啾啾茶行', '黃金眼鏡行', '羽毛旅社', '啾啾牙醫', '玉米當鋪', '雞仔書局'];
  const shopAt = new Map(TOWN_SHOPS.map((t) => [`${t.side}:${t.x}`, t]));
  let n = 0;
  const glass = toon('#9fd8ff'), winM = toon('#5b7fb8'), frameM = toon('#ffffff'), pillarM = toon('#efe6da'), steel = toon('#d7dde6');
  const house = (shopId: string | null) => {
    const g = new THREE.Group();
    const i = n++;
    const floors = 2 + (i % 3 === 0 ? 1 : 0);
    const W = 5, D = 5.5, A = TOWN.arcade, H1 = 2.9, HF = 2.5;
    const face = toon(facades[i % facades.length]);
    // upper floors overhang the arcade
    add(g, new THREE.Mesh(box(W, HF * floors, D), face), 1.01).position.set(0, H1 + (HF * floors) / 2, -D / 2);
    add(g, new THREE.Mesh(box(W, 0.25, D + 0.1), pillarM)).position.set(0, H1 + 0.12, -D / 2 + 0.05);
    // shop front at the back of the arcade
    if (shopId) {
      // glass windows either side of an open doorway, and a room behind it
      const pane = (W - 1.8) / 2;
      for (const s of [-1, 1]) {
        add(g, new THREE.Mesh(box(pane, H1, 0.12), toon('#ffffff'))).position.set(s * (0.9 + pane / 2), H1 / 2, -A - 0.1);
        const gl = new THREE.Mesh(box(pane - 0.3, H1 * 0.6, 0.04), new THREE.MeshToonMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.45 }));
        gl.position.set(s * (0.9 + pane / 2), H1 * 0.5, -A - 0.02); g.add(gl);
      }
      add(g, new THREE.Mesh(box(1.8, H1 - 2.3, 0.12), toon('#ffffff'))).position.set(0, 2.3 + (H1 - 2.3) / 2, -A - 0.1);
      buildInterior(g, shopId, W, D, A, H1);
    } else {
      const front = toon(['#e8473f', '#5b8def', '#3fae5a', '#f2a541'][i % 4]);
      add(g, new THREE.Mesh(box(W - 0.2, H1, 0.2), face)).position.set(0, H1 / 2, -A - 0.1);
      const door = add(g, new THREE.Mesh(box(W * 0.62, H1 * 0.78, 0.05), front));
      door.position.set(0, H1 * 0.39, -A + 0.02);
    }
    // pillars of the arcade (騎樓)
    for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) add(g, new THREE.Mesh(box(0.38, H1, 0.38), pillarM), 1.04).position.set(x, H1 / 2, -0.2);
    // windows with white frames and an iron grille
    for (let f = 0; f < floors; f++) for (const x of [-1.25, 1.25]) {
      const y = H1 + HF * f + HF * 0.55;
      add(g, new THREE.Mesh(box(1.5, 1.2, 0.08), frameM)).position.set(x, y, 0.02);
      add(g, new THREE.Mesh(box(1.3, 1.0, 0.06), winM)).position.set(x, y, 0.05);
      for (let k = -2; k <= 2; k++) {
        const bar = new THREE.Mesh(box(0.035, 1.05, 0.04), INK); bar.position.set(x + k * 0.26, y, 0.12); g.add(bar);
      }
      if ((i + f) % 3 === 0) add(g, new THREE.Mesh(box(0.7, 0.45, 0.45), white)).position.set(x + 0.4, y - 0.85, 0.25); // AC unit
    }
    // rooftop water tower — a very Taiwanese skyline
    const roofY = H1 + HF * floors;
    if (i % 2 === 0) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 16), steel), 1.05).position.set(1.2, roofY + 1.2, -D + 1.3);
      for (const [x, z] of [[0.7, -D + 0.8], [1.7, -D + 0.8], [0.7, -D + 1.8], [1.7, -D + 1.8]]) {
        const leg = new THREE.Mesh(box(0.08, 0.6, 0.08), INK); leg.position.set(x, roofY + 0.3, z); g.add(leg);
      }
    }
    // vertical sign sticking out over the arcade
    if (!shopId && i % 2 === 1) {
      const vs = label(vSigns[i % vSigns.length], 0.8, 3.0, ['#e8473f', '#5b8def', '#3fae5a', '#ffd447'][i % 4], i % 4 === 3 ? '#4a3426' : '#ffffff', true);
      vs.rotation.y = Math.PI / 2; vs.position.set(W / 2 - 0.35, H1 + 1.8, 0.45); g.add(vs);
    }
    if (shopId) {
      const sign = label(SHOPS[shopId].name, W - 0.4, 0.75, '#fff6df', '#4a3426');
      sign.position.set(0, H1 - 0.35, 0.21); g.add(sign);
      if (shopId === 'store') add(g, new THREE.Mesh(box(W, 0.25, 0.1), toon('#3fae5a'))).position.set(0, H1 - 0.85, -A + 0.06);
      g.traverse((o) => { o.castShadow = false; }); // keep the shop bright inside
    }
    return { g, W, D, A };
  };
  const row = (centres: number[], along: 'x' | 'z', side: number, line: number) => {
    for (const c of centres) {
      // the convenience store takes the first two lots of the north row
      if (along === 'x' && side < 0 && c === TOWN_ROW[1]) continue;
      if (along === 'x' && side < 0 && c === TOWN_ROW[0]) { bigStore(scene, (TOWN_ROW[0] + TOWN_ROW[1]) / 2, line, col); continue; }
      const shop = along === 'x' ? shopAt.get(`${side}:${c}`)?.id ?? null : null;
      const { g, W, A } = house(shop);
      // face the street: north row (side -1) faces +z, south row faces -z; cross street rows face ±x
      const ry = along === 'x' ? (side < 0 ? 0 : Math.PI) : side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const x = along === 'x' ? c : line + side * 0;
      const z = along === 'x' ? line : c;
      scene.add(placed(g, x, z, ry));
      for (const o of g.children) if (blocksCamera(o)) cameraBlockers.push(o);
      if (shop) {
        const cs = Math.cos(ry), sn = Math.sin(ry);
        const seg = (l1x: number, l1z: number, l2x: number, l2z: number, r: number) => col.segs.push({
          ax: x + l1x * cs + l1z * sn, az: z - l1x * sn + l1z * cs, bx: x + l2x * cs + l2z * sn, bz: z - l2x * sn + l2z * cs, r,
        });
        seg(-W / 2, -A - 0.1, -0.95, -A - 0.1, 0.2); seg(0.95, -A - 0.1, W / 2, -A - 0.1, 0.2); // front, with the doorway
        seg(-W / 2 + 0.1, -A, -W / 2 + 0.1, -5.4, 0.2); seg(W / 2 - 0.1, -A, W / 2 - 0.1, -5.4, 0.2); // sides
        seg(-W / 2, -5.35, W / 2, -5.35, 0.2); // back
        seg(-1.5, -4.4, 1.5, -4.4, 0.35); // counter
        shopRooms.push({ id: shop, x, z, ry, W, A });
      } else wall(x, z, ry, W / 2, 0.3, -A - 0.1); // shop front
      for (const px of [-W / 2 + 0.2, W / 2 - 0.2]) {
        const cs = Math.cos(ry), sn = Math.sin(ry);
        solid(x + px * cs - 0.2 * sn, z - px * sn - 0.2 * cs, 0.28);
      }
    }
  };
  row(TOWN_ROW, 'x', -1, -TOWN.front);
  row(TOWN_ROW, 'x', 1, TOWN.front);
  for (const zs of [1, -1]) {
    const cz = TOWN_CROSS_ROW.map((z) => z * zs);
    row(cz, 'z', -1, TOWN.crossX - 4); // west of the cross street, facing east
    row(cz, 'z', 1, TOWN.crossX + 4);
  }

  // street furniture
  for (const sc of SCOOTERS) {
    const g = scooterModel(sc.color);
    g.position.set(sc.x, 0, sc.z); g.rotation.y = sc.ry;
    scene.add(g); parked.set(sc.id, g);
  }
  // utility poles and drooping wires
  const wires: number[] = [];
  let prev: [number, number][] | null = null;
  for (let x = TOWN.x0 - 2; x > TOWN.x1; x -= 9) {
    const tops: [number, number][] = [];
    for (const s of [-1, 1]) {
      const z = s * (TOWN.road / 2 + 0.35);
      add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6.5, 8), toon('#b9b4aa'))).position.set(x, 3.25, z);
      add(scene, new THREE.Mesh(box(0.08, 0.08, 1.2), INK)).position.set(x, 6.0, z);
      solid(x, z, 0.22);
      tops.push([x, z]);
    }
    if (prev) for (let k = 0; k < 2; k++) for (const off of [-0.45, 0.45]) {
      const [x0, z0] = prev[k], [x1] = tops[k];
      for (let j = 0; j < 6; j++) { // a slight sag
        const a = j / 6, b = (j + 1) / 6, sag = (u: number) => 6.0 - Math.sin(u * Math.PI) * 0.45;
        wires.push(x0 + (x1 - x0) * a, sag(a), z0 + off, x0 + (x1 - x0) * b, sag(b), z0 + off);
      }
    }
    prev = tops;
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x3b2a20 })));
  // traffic lights at the crossing
  const lamps: THREE.Mesh[][] = [];
  for (const [sx, sz] of [[1, 1], [-1, -1]]) {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), toon('#5b6f8a'))).position.y = 1.7;
    add(g, new THREE.Mesh(box(0.4, 1.2, 0.35), toon('#3b3b40')), 1.06).position.y = 3.6;
    const ls = ['#ff4d3d', '#ffd447', '#3fdc6a'].map((c, k) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), new THREE.MeshBasicMaterial({ color: c }));
      m.position.set(0, 3.95 - k * 0.36, 0.18); g.add(m); return m;
    });
    lamps.push(ls);
    g.position.set(TOWN.crossX + sx * 4, 0, sz * (TOWN.road / 2 + 0.6)); g.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(g); solid(g.position.x, g.position.z, 0.2);
  }
  // bus stop and mailboxes
  {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8), steel)).position.y = 1.4;
    const s = label('啾啾老街站', 1.6, 0.5, '#3fae5a', '#ffffff'); s.position.y = 2.7; g.add(s);
    add(g, new THREE.Mesh(box(2.2, 0.12, 0.6), wood), 1.06).position.set(1.6, 0.5, -0.3);
    g.position.set(TOWN.x0 - 2, 0, TOWN.road / 2 + 1.3);
    scene.add(g); solid(g.position.x, g.position.z, 0.2); solid(g.position.x + 1.6, g.position.z - 0.3, 0.5);
    for (const [c, dx] of [['#3fae5a', 0], ['#e8473f', 0.8]] as const) {
      const mb = new THREE.Group();
      add(mb, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 16), toon(c)), 1.06).position.y = 0.55;
      add(mb, new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(c)), 1.06).position.y = 1.1;
      add(mb, new THREE.Mesh(box(0.35, 0.06, 0.02), INK)).position.set(0, 0.85, 0.31);
      mb.position.set(TOWN.crossX + 5 + dx, 0, -(TOWN.road / 2 + 1.0));
      scene.add(mb); solid(mb.position.x, mb.position.z, 0.35);
    }
  }
  // barber pole outside 小雞理髮
  {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const x = c.getContext('2d')!;
    for (let i = -8; i < 16; i++) { x.fillStyle = ['#e8473f', '#ffffff', '#5b8def', '#ffffff'][((i % 4) + 4) % 4]; x.beginPath(); x.moveTo(0, i * 24); x.lineTo(64, i * 24 + 40); x.lineTo(64, i * 24 + 64); x.lineTo(0, i * 24 + 24); x.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 20), new THREE.MeshBasicMaterial({ map: tex }));
    pole.position.set(TOWN_ROW[2] + 2.1, 1.5, TOWN.front - 0.55);
    scene.add(pole); spin.push(pole);
  }

  return {
    update(t: number, night: number, dt: number, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
      const inside = me ? shopRoomAt(me.x, me.z) : null;
      if (inside && inside !== lastInside) townEvents.onEnter(inside);
      lastInside = inside;
      // automatic sliding doors open when you come near
      for (const d of doors) {
        const near = me ? Math.hypot(me.x - d.x, me.z - d.z) < 3.2 : false;
        d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 6);
        d.l.position.x = -0.55 - d.open * 1.05; d.r.position.x = 0.55 + d.open * 1.05;
      }
      for (const k of keepers) {
        if (inside === k.id && t - k.greeted > 40) {
          k.greeted = t;
          const lines = KEEPERS[k.id].greet;
          k.chick.say(lines[Math.floor(Math.random() * lines.length)]);
          k.chick.playEmote('wave');
        }
        k.chick.update(dt, t, fx, camDir);
      }
      for (const o of spin) {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.map) o.material.map.offset.y = (t * 0.4) % 1;
        else if (o.userData.i !== undefined) {
          const k = o.userData.i, a = t * 0.8 + k * 1.3;
          o.position.x = Math.cos(a) * 0.6; o.position.z = 0.2 + Math.sin(a) * 0.5; o.rotation.y = -a;
        }
      }
      // traffic lights cycle green → yellow → red
      const phase = Math.floor(t / 4) % 3;
      for (const ls of lamps) ls.forEach((m, k) => ((m.material as THREE.MeshBasicMaterial).color.set(k === 2 - phase ? ['#3fdc6a', '#ffd447', '#ff4d3d'][phase] : '#555560')));
      if (lights.length) (lights[0].mesh.material as THREE.MeshToonMaterial).emissive.set('#ff5a2a').multiplyScalar(night * (0.55 + Math.sin(t * 2) * 0.05));
    },
  };
}
