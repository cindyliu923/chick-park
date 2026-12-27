import * as THREE from 'three';
import { lazyRoom } from './lazy';
import { buildFurniture } from './furniture';
import { markDynamic, mergeGroup, mergeRoom } from './bake';
import { softCone } from './soft';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CARPARK, JOB_BOARD, TURN_CIRCLE, trafficPhase, NIGHT_MARKET, ROADS, SCOOTERS, STREET_CARS, SHOPS, SHOP_ROOMS, STALLS, TOWN, TOWN_CROSS_ROW, TOWN_ROW, TOWN_SHOPS } from '../shared/constants';
import { Chick, INK, live, lookAtVisitor, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import { buildItem, goldfishModel, placeOn } from './items';
import { vehicleModel } from './vehicles';
import { carModel } from './race';
import { sharedNow } from './clock';
import { buildTrees } from './trees';
import { furnish, pottedPlant } from './interiors';
import { postBoxModel } from './props';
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


// ---------------------------------------------------------------------------
// Shop interiors and shopkeepers
// ---------------------------------------------------------------------------
const KEEPERS: Record<string, { name: string; species: 'dog' | 'bear' | 'cat' | 'chick' | 'fox'; style: 'mochi' | 'fluffy'; color: string; acc: 'none' | 'bow' | 'hat'; greet: string[] }> = {
  store: { name: '狗狗店員', species: 'dog', style: 'mochi', color: '#fff6ea', acc: 'none', greet: ['歡迎光臨～叮咚！', '霜淇淋今天特別綿喔', '要不要加購一顆飯糰？'] },
  breakfast: { name: '熊熊老闆娘', species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'none', greet: ['早安！今天要吃什麼？', '吐司幫你烤酥一點喔', '豆漿要冰的還是溫的？'] },
  bakery: { name: '貓咪麵包師', species: 'cat', style: 'fluffy', color: '#f6b26b', acc: 'hat', greet: ['剛出爐的喔，香不香？', '菠蘿麵包是招牌喵', '小雞蛋糕今天也很可愛'] },
  furniture: { name: '熊熊木匠', species: 'bear', style: 'fluffy', color: '#d9a066', acc: 'hat', greet: ['歡迎光臨！慢慢逛喔', '走到喜歡的家具旁邊就能買', '買了會送到你在小雞村的家'] },
  household: { name: '戶政承辦員', species: 'bear', style: 'mochi', color: '#e8d6c0', acc: 'bow', greet: ['您好，請問今天要辦什麼？', '結婚登記要兩個人一起來喔', '恭喜恭喜！要記得在拍照區拍一張 📸'] },
  florist: { name: '小雞花店員', species: 'chick', style: 'mochi', color: '#ffc6d9', acc: 'bow', greet: ['要送給誰的花呢？', '今天的花開得特別好', '送花給自己也很棒喔'] },
  broker: { name: '狐狸營業員', species: 'fox', style: 'mochi', color: '#f28c3a', acc: 'none', greet: ['歡迎光臨小雞證券！', '九點開盤、一點半收盤喔', '投資要分散風險～', '漲停是紅的、跌停是綠的喔'] },
};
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
/** night-market stall owners: each stall has its own, who calls out when you walk by */
const STALL_OWNERS: Record<string, { name: string; species: 'dog' | 'bear' | 'cat' | 'chick' | 'panda' | 'fox' | 'penguin' | 'squirrel'; style: 'mochi' | 'fluffy'; color: string; acc: 'none' | 'bow' | 'hat' | 'glasses' | 'headphones'; lines: string[] }> = {
  'nm-qq': { name: '地瓜球阿伯', species: 'bear', style: 'mochi', color: '#c98e5a', acc: 'glasses', lines: ['地瓜球～QQ的喔！', '一份送你多兩顆啦', '剛炸好的，小心燙！'] },
  'nm-corn': { name: '烤玉米阿姨', species: 'dog', style: 'mochi', color: '#e9a15b', acc: 'none', lines: ['烤玉米～香噴噴！', '要辣還是不辣？', '醬汁幫你多刷一層'] },
  'nm-tang': { name: '糖葫蘆小狐', species: 'fox', style: 'mochi', color: '#f28b3c', acc: 'bow', lines: ['糖葫蘆～酸酸甜甜的喔', '草莓口味今天最搶手！', '咬下去會卡滋一聲喔'] },
  'nm-cotton': { name: '棉花糖貓咪', species: 'cat', style: 'fluffy', color: '#fff6ea', acc: 'bow', lines: ['棉花糖～像雲一樣軟！', '要粉紅色還是藍色？', '轉呀轉～好了！'] },
  'nm-scallion': { name: '蔥抓餅松鼠', species: 'squirrel', style: 'mochi', color: '#c97b4a', acc: 'none', lines: ['蔥抓餅加蛋最好吃！', '要不要加九層塔？', '抓一抓、拍一拍，酥酥的！'] },
  'nm-tea': { name: '紅茶企鵝', species: 'penguin', style: 'mochi', color: '#34406a', acc: 'none', lines: ['珍珠紅茶～古早味！', '大杯的比較划算喔', '冰塊幫你加滿滿'] },
  'nm-balloon': { name: '射氣球貓熊', species: 'panda', style: 'mochi', color: '#ffffff', acc: 'hat', lines: ['來喔～射中有獎品！', '瞄準一點，屏住呼吸～', '射中三顆送一顆氣球！'] },
  'nm-fish': { name: '撈金魚小雞', species: 'chick', style: 'fluffy', color: '#ffe066', acc: 'headphones', lines: ['撈金魚～紙網要斜斜的放', '慢慢來，金魚很害羞', '撈到了就帶回家喔'] },
};
const stallOwners: { chick: Chick; lines: string[]; greeted: number; x: number; z: number }[] = [];

/** a tiled floor texture */
function tiles(a: string, b: string, rx: number, ry: number) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * 32, j * 32, 32, 32); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** ground surfaces lie a few millimetres apart: each layer also draws a set step in front of the one
 *  below (the island's paths and area floors use steps up to ~65, see world.ts), so streets laid
 *  over a path never flicker with it */
export const groundLayer = (k: number) => ({ polygonOffset: true, polygonOffsetFactor: -0.5 - k * 0.02, polygonOffsetUnits: -1 - k * 0.5 });
const roomGroups = new Map<string, THREE.Group>();
/** ceiling fans turning in the shops */
const fans: THREE.Object3D[] = [];

/**
 * Indoor walls don't push the camera in: when one comes between you and the camera it is
 * hidden for that frame (a dollhouse cut-away), together with whatever hangs on it.
 */
export function cutaway(wall: THREE.Mesh) { wall.userData.cutaway = true; wall.userData.decor ??= []; cameraBlockers.push(wall); }
export function decor(wall: THREE.Object3D, ...things: THREE.Object3D[]) { (wall.userData.decor ??= []).push(...things); }

/** A shop's inside: a roomy room far off the island, with a counter, a keeper, goods and the way out. */
function shopRoom(scene: THREE.Scene, r: (typeof SHOP_ROOMS)[number], col: Colliders) {
  const g = new THREE.Group(); g.position.set(r.x, 0, r.z); g.visible = false; scene.add(g); roomGroups.set(r.id, g);
  const id = r.id, W = r.w, D = r.d, H = id === 'broker' ? 9 : 4.4; // (the exchange's hall is two storeys high, under a vault)
  const hall = id === 'broker';
  const theme = { store: ['#ffffff', '#eef6fb', '#3fae5a'], breakfast: ['#ffffff', '#fdebd3', '#f2a541'], bakery: ['#fff8ee', '#f4e1c6', '#c08d58'], florist: ['#ffffff', '#ffe6ef', '#ff9bb8'], broker: ['#f4f6fa', '#dfe5ee', '#c8323a'], household: ['#ecebe6', '#dfddd6', '#3b6fb5'], furniture: ['#fbf3e6', '#efe0c8', '#8a5a3a'] }[id]!;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 0.4, D + 1), [toon('#e9e2d4'), toon('#e9e2d4'), new THREE.MeshToonMaterial({ map: tiles(theme[0], theme[1], W, D) }), toon('#e9e2d4'), toon('#e9e2d4'), toon('#e9e2d4')]);
  floor.position.y = -0.2; g.add(floor);
  const wallM = toon(id === 'florist' ? '#fff3f7' : id === 'bakery' ? '#fff4e0' : '#fbfbf8'), accent = toon(theme[2]);
  const walls = [
    add(g, new THREE.Mesh(box(W + 1, H, 0.4), wallM)), add(g, new THREE.Mesh(box(W + 1, H, 0.4), wallM)),
    add(g, new THREE.Mesh(box(0.4, H, D + 1), wallM)), add(g, new THREE.Mesh(box(0.4, H, D + 1), wallM)),
  ];
  walls[0].position.set(0, H / 2, -D / 2 - 0.2); walls[1].position.set(0, H / 2, D / 2 + 0.2);
  walls[2].position.set(-W / 2 - 0.2, H / 2, 0); walls[3].position.set(W / 2 + 0.2, H / 2, 0);
  for (const w of walls) cutaway(w);
  const [backW, frontW] = walls;
  // a band of the shop colour round the walls, the ceiling and its lights
  if (!hall) for (const [px, pz, rw, ry] of [[0, -D / 2, W, 0], [0, D / 2, W, Math.PI], [-W / 2, 0, D, Math.PI / 2], [W / 2, 0, D, -Math.PI / 2]] as const) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(rw, 0.35), accent); st.rotation.y = ry;
    st.position.set(px, H - 0.5, pz).add(new THREE.Vector3(0, 0, 0.01).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)); g.add(st);
    decor(walls[[0, 1, 2, 3][[0, Math.PI, Math.PI / 2, -Math.PI / 2].indexOf(ry)]], st);
  }
  // the ceiling and its lights only show from below, so the camera can look in from above
  if (!hall) { const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil); }
  const lightM = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  if (!hall) for (let i = -1; i <= 1; i++) for (const lx of [-W / 4, W / 4]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), lightM); l.rotation.x = Math.PI / 2; l.position.set(lx, H - 0.058, i * D / 3.2); g.add(l); } // just below its fitting's frame (interiors.ts), not in the same plane
  // the way out: glass double doors full of daylight, with the street showing through the windows
  const day = new THREE.MeshBasicMaterial({ color: 0xcdeeff });
  const exitDoor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.7), day); exitDoor.position.set(0, 1.35, D / 2 - 0.01); exitDoor.rotation.y = Math.PI; g.add(exitDoor);
  const mid = new THREE.Mesh(box(0.06, 2.7, 0.06), INK); mid.position.set(0, 1.35, D / 2 - 0.03); g.add(mid);
  decor(frontW, exitDoor, mid);
  if (!hall) for (const sx of [-1, 1]) { const win = new THREE.Mesh(new THREE.PlaneGeometry(W / 2 - 2.6, 1.6), day); win.position.set(sx * (W / 4 + 0.65), 1.9, D / 2 - 0.01); win.rotation.y = Math.PI; g.add(win); decor(frontW, win); }
  const exitSign = label('出口', 0.9, 0.4, '#3fae5a', '#ffffff', false, '#3fae5a'); exitSign.position.set(0, 3.0, D / 2 - 0.02); exitSign.rotation.y = Math.PI; g.add(exitSign); decor(frontW, exitSign);
  // the shop's name above the counter
  // (at the brokerage the name sits to the left, clear of the broker standing at the counter's right end)
  // (the exchange's hall has its own name boards, interiors.ts)
  if (!hall) { const name = label(r.name, 5.2, 0.9, '#ffffff', theme[2] === '#ffffff' ? '#4a3426' : theme[2], false, theme[2]); name.position.set(0, 3.3, -D / 2 + 0.01); g.add(name); decor(backW, name); }
  // the counter at the back, the keeper behind it
  const cz = -D / 2 + 2.6;
  if (!hall) col.segs.push({ ax: r.x - 2.1, az: r.z + cz, bx: r.x + 2.1, bz: r.z + cz, r: 0.5 });
  const kp = KEEPERS[id];
  const keeper = new Chick({ species: kp.species, style: kp.style, color: kp.color, acc: kp.acc, name: kp.name, npc: true });
  // (at the brokerage the broker stands up on the staff's raised floor)
  keeper.root.position.set(0, hall ? 0.38 : 0, cz - 1.0); g.add(keeper.root);
  keepers.push({ id, chick: keeper, greeted: -1e9 });
  const solid = (lx: number, lz: number, rr: number) => col.circles.push({ x: r.x + lx, z: r.z + lz, r: rr });
  // everything else in the shop (interiors.ts)
  furnish({ g, id, W, D, H, cz, walls: { back: backW, front: frontW, left: walls[2], right: walls[3] }, decor, solid,
    seg: (ax, az, bx, bz, rr) => col.segs.push({ ax: r.x + ax, az: r.z + az, bx: r.x + bx, bz: r.z + bz, r: rr }) });
  if (g.userData.spin) fans.push(g.userData.spin as THREE.Object3D);
  // everything in the shop that never moves becomes a few meshes, one per look, instead of every
  // bottle and bag drawn by itself; the walls (and what hangs on them) stay apart, so a wall can
  // still be hidden when it comes between you and the camera, and so do the keeper and the fan
  // (the exchange too: its boards only change their pictures, which merged meshes keep)
  markDynamic(keeper.root, g.userData.spin as THREE.Object3D | undefined);
  markDynamic(exitDoor, mid, exitSign);
  mergeRoom(g); // (each wall's decor merged with its wall's, so a wall still hides in one piece)
  // the room's walls
  col.segs.push(
    { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z - D / 2, r: 0.4 },
    { ax: r.x - W / 2, az: r.z + D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
    { ax: r.x - W / 2, az: r.z - D / 2, bx: r.x - W / 2, bz: r.z + D / 2, r: 0.4 },
    { ax: r.x + W / 2, az: r.z - D / 2, bx: r.x + W / 2, bz: r.z + D / 2, r: 0.4 },
  );
}

/** Which shop (if any) is this point inside? */
export function shopRoomAt(x: number, z: number) {
  return SHOP_ROOMS.find((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2)?.id ?? null;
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
  // behind the glass: the shop lights, and the rest of the ground floor (a full block, so the
  // floor above doesn't look like it floats)
  add(g, new THREE.Mesh(box(W - 0.4, H, 0.12), toon('#f3fbff'))).position.set(0, H / 2, -A - 0.6);
  add(g, new THREE.Mesh(box(W, H, D - A - 0.7), toon('#e8f4ee')), 1.01).position.set(0, H / 2, -A - 0.7 - (D - A - 0.7) / 2);
  for (const [y, m] of [[0.12, toon('#9aa3ad')], [H - 0.35, green], [H - 0.6, orange]] as const) for (const sx of [-1, 1]) {
    add(g, new THREE.Mesh(box(0.05, y === 0.12 ? 0.24 : 0.2, D - A - 0.7), m)).position.set(sx * (W / 2 + 0.03), y, -A - 0.7 - (D - A - 0.7) / 2);
  }
  for (const x of [-2.5, 2.5]) { const l = new THREE.Mesh(box(1.8, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, H - 0.1, -A - 0.3); g.add(l); }
  g.traverse((o) => { o.castShadow = false; });
  for (const o of g.children) if (blocksCamera(o)) cameraBlockers.push(o);
  g.position.set(cx, 0, line);
  scene.add(g);
  // the front of the store is a wall; the door takes you inside
  col.segs.push({ ax: cx - W / 2, az: line - A, bx: cx + W / 2, bz: line - A, r: 0.2 });
  // its back wall and sides (faces +z, so the building runs back toward -z)
  col.segs.push({ ax: cx - W / 2, az: line - D, bx: cx + W / 2, bz: line - D, r: 0.15 }, { ax: cx - W / 2, az: line - A, bx: cx - W / 2, bz: line - D, r: 0.15 }, { ax: cx + W / 2, az: line - A, bx: cx + W / 2, bz: line - D, r: 0.15 });
  for (const x of [-W / 2 + 0.2, W / 2 - 0.2, -1.6, 1.6]) col.circles.push({ x: cx + x, z: line - 0.2, r: 0.28 });
  doors.push({ l: dl, r: dr, x: cx, z: line - A, open: 0 }); markDynamic(dl, dr);
}

export interface Town { update(t: number, night: number, dt: number, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null): void }

/** let a frame be drawn and taps be handled before going on */
const pause = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
export async function buildTown(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Promise<Town> {
  const wall = (cx: number, cz: number, ry: number, half: number, r: number, lz = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const at = (lx: number) => ({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c });
    const a = at(-half), b = at(half);
    col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r });
  };
  const solid = (x: number, z: number, r: number) => col.circles.push({ x, z, r });
  const spin: THREE.Object3D[] = [];
  const lights: { mesh: THREE.Mesh; phase: number }[] = [];
  // every lantern colour glows after dark
  const gateLanterns = [live(toon('#ff5a4f')), live(toon('#ffb347'))];
  /** glowing coals under the corn */
  const charcoal = new THREE.MeshBasicMaterial({ color: '#5a2a1a' });
  /** the bulbs strung under the stall roofs */
  const stallBulb = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
  const lanternMats = new Set<THREE.MeshToonMaterial>(gateLanterns);

  // =========================== night market ===========================
  const red = toon('#e8473f'), gold = toon('#ffd447'), white = toon('#ffffff'), wood = toon('#c08d58');
  {
    // entrance gate, temple-style: red pillars on stone bases, a slate-blue tiled roof with
    // upturned eaves, a row of round lanterns under it and a framed red sign with gold letters
    const arch = new THREE.Group();
    const darkRed = toon('#b8322b'), stoneBase = toon('#cfc6b8');
    for (const s of [-1, 1]) {
      add(arch, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 16), darkRed), 1.05).position.set(0, 2.6, s * 4.4);
      add(arch, new THREE.Mesh(box(0.95, 0.5, 0.95), stoneBase), 1.04).position.set(0, 0.25, s * 4.4);
    }
    add(arch, new THREE.Mesh(box(0.6, 0.45, 9.6), darkRed), 1.04).position.set(0, 5.05, 0);
    add(arch, new THREE.Mesh(box(0.5, 0.3, 9.2), gold), 1.04).position.set(0, 4.7, 0);
    // the roof: a low tiled hip with curling ends
    const tileTex = new THREE.TextureLoader().load('/scenery/tex-tile.webp');
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(6, 1.2); tileTex.colorSpace = THREE.SRGBColorSpace;
    const tileM = new THREE.MeshLambertMaterial({ map: tileTex, color: '#b9c6e8' });
    const roofGeo = new THREE.CylinderGeometry(0.9, 2.1, 1.3, 4, 1).rotateY(Math.PI / 4);
    const roofM = new THREE.Mesh(roofGeo, tileM); roofM.scale.set(0.95, 1, 4.1); roofM.position.set(0, 5.95, 0); arch.add(outline(roofM, 1.02));
    const ridge = add(arch, new THREE.Mesh(box(0.35, 0.3, 7.6), darkRed), 1.05); ridge.position.set(0, 6.65, 0);
    for (const s of [-1, 1]) {
      const curl = add(arch, new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 8, 16, Math.PI * 1.2), darkRed), 1.06);
      curl.rotation.y = Math.PI / 2; curl.position.set(0, 6.85, s * 3.9); curl.rotation.z = s > 0 ? 0 : Math.PI;
      // the eaves sweep up at the corners
      for (const fx of [-1, 1]) { const tip = add(arch, new THREE.Mesh(softCone(0.12, 0.6, 8), darkRed), 1.08); tip.position.set(fx * 1.55, 5.55, s * 4.45); tip.rotation.set(fx * -0.9, 0, s * 0.5); }
    }
    // lanterns along the beam (both faces)
    for (const fx of [-0.42, 0.42]) for (let k = 0; k < 11; k++) {
      const l = add(arch, new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), gateLanterns[k % 2]), 1.08);
      l.scale.y = 1.2; l.position.set(fx, 4.3, -4 + k * 0.8);
      lights.push({ mesh: l, phase: k });
    }
    // the framed sign
    const frame = add(arch, new THREE.Mesh(box(0.25, 1.75, 6.0), toon('#7a1f1a')), 1.04); frame.position.set(0, 3.35, 0);
    const sign = label('啾啾夜市', 5.6, 1.4, '#b8322b', '#ffd447');
    sign.rotation.y = -Math.PI / 2; sign.position.set(-0.14, 3.35, 0); arch.add(sign);
    const sign2 = sign.clone(); sign2.rotation.y = Math.PI / 2; sign2.position.x = 0.14; arch.add(sign2);
    for (const fx of [-0.14, 0.14]) for (const sz of [-1, 1]) for (const sy of [-1, 1]) {
      const cor = new THREE.Mesh(box(0.04, 0.2, 0.2), gold); cor.position.set(fx * 1.05, 3.35 + sy * 0.58, sz * 2.7); arch.add(cor);
    }
    arch.position.set(NIGHT_MARKET.x0 + 0.5, 0, 0);
    scene.add(arch);
    glow.push(new THREE.Vector3(NIGHT_MARKET.x0 + 0.5, 4.3, 0), new THREE.Vector3(NIGHT_MARKET.x0 + 0.5, 3.35, 0));
    for (const s of [-1, 1]) solid(NIGHT_MARKET.x0 + 0.5, s * 4.4, 0.45);
    // red-brick street
    const brickTex = new THREE.TextureLoader().load('/scenery/tex-brick.webp'); brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
    brickTex.repeat.set((NIGHT_MARKET.x1 - NIGHT_MARKET.x0) / 2.2, (NIGHT_MARKET.w + 4) / 2.2); brickTex.colorSpace = THREE.SRGBColorSpace; brickTex.anisotropy = 8;
    const street = new THREE.Mesh(new THREE.PlaneGeometry(NIGHT_MARKET.x1 - NIGHT_MARKET.x0, NIGHT_MARKET.w + 4), new THREE.MeshLambertMaterial({ map: brickTex, color: '#e6c2b0', ...groundLayer(80) }));
    street.rotation.x = -Math.PI / 2; street.position.set((NIGHT_MARKET.x0 + NIGHT_MARKET.x1) / 2, 0.012, 0); street.receiveShadow = true;
    scene.add(street);
    // lantern strings across the street
    const lanternM = live(toon('#ff4d3d')), capM = toon('#ffd447'); lanternMats.add(lanternM);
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
      solid(x, s * 5.2, 0.15);
    }
  }
  await pause(); // (a breath between parts, so the page stays alive while the town is built)
  // little red plastic stools out front of the stalls (decoration you can walk past)
  {
    const stool = mergeGeometries([
      new THREE.CylinderGeometry(0.2, 0.2, 0.06, 14).translate(0, 0.42, 0),
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.CylinderGeometry(0.025, 0.035, 0.42, 6).translate(a * 0.13, 0.21, b * 0.13)),
    ].map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); }));
    const spots: [number, number][] = [];
    // stools only where people really sit: all along the goldfish pool, and a couple by the stalls
    // whose food you eat on the spot (take-away snacks and the shooting game have none)
    const SEATS: Record<string, number[]> = { 'nm-fish': [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5], 'nm-scallion': [-1.0, 1.0], 'nm-corn': [-1.0, 1.0] };
    const tables: [number, number][] = [];
    for (const st of STALLS) {
      const out = st.z < 0 ? 1 : -1, xs = SEATS[st.id] ?? [];
      const d = st.id === 'nm-fish' ? 1.75 : 2.7; // right at the pool's rim, or out in front of the counter
      for (const dx of xs) spots.push([st.x + dx, st.z + out * d]);
      if (st.id === 'nm-scallion' || st.id === 'nm-corn') tables.push([st.x, st.z + out * 2.7]);
    }
    // little folding tables between the pairs of stools
    for (const [x, z] of tables) {
      const tb = new THREE.Group(); tb.position.set(x, 0, z); scene.add(tb);
      tb.add(outline(new THREE.Mesh(box(0.8, 0.05, 0.6).translate(0, 0.62, 0), toon('#f3efe6')), 1.04));
      for (const [lx, lz] of [[-0.35, -0.25], [0.35, -0.25], [-0.35, 0.25], [0.35, 0.25]]) tb.add(new THREE.Mesh(box(0.04, 0.6, 0.04).translate(lx, 0.3, lz), toon('#9aa3ad')));
      solid(x, z, 0.45);
    }
    const inst = new THREE.InstancedMesh(stool, toon('#e8473f'), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, z], i) => inst.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    for (const [x, z] of spots) solid(x, z, 0.22);
    inst.castShadow = true; scene.add(inst);
  }
  // stall materials: painted wood, a striped cloth texture per colour, bulbs that light up at night
  const woodTex = new THREE.TextureLoader().load('/scenery/tex-wood.webp'); woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(1.5, 0.6); woodTex.colorSpace = THREE.SRGBColorSpace;
  const stallWood = new THREE.MeshLambertMaterial({ map: woodTex, color: '#f0dcc0' }), stallWoodDark = new THREE.MeshLambertMaterial({ map: woodTex, color: '#a8784a' });
  const lanternRed = toon('#ff5a4f');
  const stallStripe = (col: string) => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16; const x = cv.getContext('2d')!;
    for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#ffffff' : col; x.fillRect(k * 16, 0, 16, 16); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  };
  for (const st of STALLS) {
    const g = new THREE.Group();
    const c = toon(st.color);
    // a wooden cart-style stall: plank counter with the stall's colour on its front panel
    const pool = st.id === 'nm-fish'; // goldfish scooping is a pool on the ground, not a counter
    if (!pool) {
      add(g, new THREE.Mesh(box(3.4, 1.0, 1.2), stallWood), 1.03).position.set(0, 0.5, 0.2);
      add(g, new THREE.Mesh(box(3.0, 0.62, 0.04), c), 1.02).position.set(0, 0.52, 0.82);
      for (const sx of [-1.25, 0, 1.25]) { const stud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), gold); stud.position.set(sx, 0.52, 0.85); g.add(stud); }
      add(g, new THREE.Mesh(box(3.7, 0.1, 1.55), stallWoodDark), 1.03).position.set(0, 1.05, 0.25);
    }
    add(g, new THREE.Mesh(box(3.4, 2.4, 0.15), stallWood)).position.set(0, 1.2, -2.3); // back panel, with room for the owner
    for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.12, 1.0, 1.75), stallWood)).position.set(s * 1.7, 0.5, -1.42);
    // a low wooden step behind the counter, so the owner stands tall enough to see over it
    add(g, new THREE.Mesh(box(3.2, 0.3, 1.2), wood), 1.03).position.set(0, 0.15, -1.6);
    // four posts and a cloth roof that sags a little, with a scalloped valance in the stall's colour
    for (const s of [-1, 1]) for (const pz of [0.9, -2.2]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 8), stallWoodDark), 1.1).position.set(s * 1.7, 1.35, pz);
    const roofGeo = new THREE.PlaneGeometry(3.9, 3.6, 12, 8);
    { const p = roofGeo.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) { const x = p.getX(k) / 1.95, y = p.getY(k) / 1.8; p.setZ(k, -(1 - x * x) * (1 - y * y) * 0.18); } roofGeo.computeVertexNormals(); }
    const cloth = new THREE.Mesh(roofGeo, stallStripe(st.color)); cloth.rotation.x = -Math.PI / 2 + 0.16; cloth.position.set(0, 2.72, -0.65); g.add(cloth);
    for (let k = 0; k < 12; k++) {
      const sc = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10, Math.PI, Math.PI), k % 2 ? toon('#ffffff', { side: THREE.DoubleSide }) : toon(st.color, { side: THREE.DoubleSide }));
      sc.position.set(-1.95 + (k + 0.5) * (3.9 / 12), 2.43, 1.12); g.add(sc);
    }
    // a string of little bulbs under the front edge and a paper lantern at each front corner
    for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stallBulb); b.position.set(-1.6 + k * 0.4, 2.28 - Math.sin((k / 8) * Math.PI) * 0.12, 1.05); g.add(b); }
    for (const s of [-1, 1]) {
      const lan = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), lanternRed), 1.08); lan.scale.y = 1.25; lan.position.set(s * 1.7, 2.0, 1.0);
      lanternMats.add(lanternRed);
    }
    const sign = label(st.name, 2.6, 0.62, '#fff6df', '#4a3426');
    sign.position.set(0, 3.15, 1.05); g.add(sign);
    // what the stall shows on its counter
    if (st.id === 'nm-balloon') {
      const cols = ['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a', '#c9a7ff'];
      for (let i = 0; i < 15; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), toon(cols[i % 5]));
        b.position.set(-1.2 + (i % 5) * 0.6, 1.45 + Math.floor(i / 5) * 0.4, -2.17); g.add(b);
      }
      // the prize shelf above the board: the big bear in the middle, chick plushes and pinwheels
      add(g, new THREE.Mesh(box(3.2, 0.06, 0.4), toon('#c08d58')), 1.03).position.set(0, 2.62, -2.0);
      for (const sx of [-1.5, 1.5]) { const br = new THREE.Mesh(box(0.05, 0.25, 0.3), toon('#8a5a3b')); br.position.set(sx, 2.5, -2.05); g.add(br); }
      const prizes: [string, number, number][] = [['plushbear', 0, 1.25], ['plushchick', -0.75, 1.2], ['plushchick', 0.75, 1.2], ['pinwheel', -1.3, 1.1], ['pinwheel', 1.3, 1.1]];
      for (const [id, px, sc] of prizes) { const it = buildItem(id); it.scale.setScalar(sc); it.position.set(px, 2.65, -2.0); g.add(it); }
    } else if (st.id === 'nm-fish') {
      // a wide, shallow blue pool on the ground with a rim to sit at, fish darting about,
      // paper scoops and little bowls waiting on the rim
      const rim = add(g, new THREE.Mesh(box(3.3, 0.4, 1.7), toon('#5b8def')), 1.03); rim.position.set(0, 0.2, 0.25);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8fd3ff', transparent: true, opacity: 0.85 }));
      water.position.set(0, 0.405, 0.25); g.add(water);
      const bottom = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.4).rotateX(-Math.PI / 2), toon('#cfeeff')); bottom.position.set(0, 0.25, 0.25); g.add(bottom);
      for (let i = 0; i < 9; i++) {
        const f = goldfishModel(0.24, ['#ff7a1c', '#ff5a3c', '#ffb347', '#ffffff'][i % 4], i % 4 === 3 ? '#ff7a1c' : '#ffd08a');
        f.position.set(Math.cos(i * 1.1) * 1.1, 0.36, 0.25 + Math.sin(i * 1.7) * 0.45); f.userData.i = i; g.add(f); spin.push(f);
      }
      for (let k = 0; k < 4; k++) {
        const x = -1.2 + k * 0.8;
        const scoop = new THREE.Group(); scoop.position.set(x, 0.42, 1.0); scoop.rotation.y = 0.4 * (k % 2 ? 1 : -1); g.add(scoop);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16), toon('#ffd447')); ring.rotation.x = Math.PI / 2; scoop.add(ring);
        const paper = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 })); scoop.add(paper);
        scoop.add(new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.012, 0.18).translate(0, 0, 0.17), toon('#ffd447')));
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#ffffff', { side: THREE.DoubleSide })); bowl.position.set(x + 0.3, 0.49, 0.98); g.add(bowl);
      }
      // a few prize bags of goldfish hanging at the back
      for (let k = 0; k < 4; k++) {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: '#d6f0ff', transparent: true, opacity: 0.5 })); bag.scale.y = 1.2; bag.position.set(-0.9 + k * 0.6, 1.75, -2.15); g.add(bag);
        const fish = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon('#ff9f1c')); fish.scale.set(1.6, 0.7, 0.8); fish.position.set(-0.9 + k * 0.6, 1.72, -2.1); g.add(fish);
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 4).translate(-0.9 + k * 0.6, 2.0, -2.15), INK));
      }
    } else {
      // the stall's own food, as sold (the same models players get), and its cooking gear
      const item = SHOPS[st.id]?.items[0];
      const show = (x: number, z: number, ry = 0, sc = 1.6) => { if (!item) return; const it = buildItem(item); it.rotation.y = ry; g.add(placeOn(it, x, 1.11, z, sc)); };
      const steel = toon('#c9ced6'), black = toon('#2b2b30');
      if (st.id === 'nm-qq') { // a fryer of bubbling oil, paper bags ready to fill
        add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.3, 20), steel), 1.05).position.set(-0.8, 1.26, 0.25);
        const oil = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20).rotateX(-Math.PI / 2), toon('#e2b23c')); oil.position.set(-0.8, 1.4, 0.25); g.add(oil);
        for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), toon('#f2a541')); b.position.set(-0.8 + Math.cos(k) * 0.2, 1.43, 0.25 + Math.sin(k) * 0.2); g.add(b); }
        for (let k = 0; k < 3; k++) { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.12), toon('#f3e6c8')); bag.position.set(0.5 + k * 0.28, 1.25, 0.55); g.add(bag); }
        show(1.1, 0.2);
      } else if (st.id === 'nm-corn') { // a charcoal grill with corn turning on it
        add(g, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.6), black), 1.05).position.set(-0.3, 1.22, 0.3);
        const coals = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5).rotateX(-Math.PI / 2), charcoal); coals.position.set(-0.3, 1.34, 0.3); g.add(coals);
        for (let k = 0; k < 7; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.58), steel); bar.position.set(-0.95 + k * 0.22, 1.36, 0.3); g.add(bar); }
        for (let k = 0; k < 4; k++) { if (!item) break; const it = buildItem(item); it.scale.setScalar(1.3); it.rotation.set(0, 0, Math.PI / 2); it.position.set(-0.8 + k * 0.33, 1.42, 0.3); g.add(it); }
        add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 12), toon('#b5652b')), 1.08).position.set(1.0, 1.26, 0.4); // a pot of sauce and its brush
      } else if (st.id === 'nm-tang') { // skewers stuck in a block, ready to pick
        add(g, new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.4), toon('#fff6ea')), 1.05).position.set(0, 1.24, 0.25);
        for (let k = 0; k < 7; k++) { if (!item) break; const it = buildItem(item); it.rotation.z = (k - 3) * 0.08; g.add(placeOn(it, -0.5 + k * 0.17, 1.24, 0.25 + (k % 2) * 0.08, 1.3)); }
      } else if (st.id === 'nm-cotton') { // the spinning machine's wide bowl, and finished clouds
        add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 0.35, 24, 1, true), toon('#ffffff', { side: THREE.DoubleSide })), 1.05).position.set(-0.6, 1.3, 0.3);
        const fluff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), toon('#ffd1e3')); fluff.scale.y = 0.4; fluff.position.set(-0.6, 1.3, 0.3); g.add(fluff);
        show(0.4, 0.2, 0, 1.4); show(0.9, 0.35, 0.5, 1.4);
      } else if (st.id === 'nm-scallion') { // a flat griddle with pancakes on it, and a spatula
        add(g, new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.7), black), 1.05).position.set(-0.3, 1.18, 0.3);
        for (let k = 0; k < 3; k++) { const pc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18), toon('#e9c07a')); pc.position.set(-0.75 + k * 0.45, 1.26, 0.3); g.add(pc); }
        const spat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.01, 0.22), steel); spat.position.set(0.6, 1.25, 0.45); g.add(spat);
        show(1.0, 0.25, 0, 1.4);
      } else if (st.id === 'nm-tea') { // two big tea urns with taps and a row of cups
        for (const x of [-0.9, -0.3]) {
          add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 18), steel), 1.05).position.set(x, 1.38, 0.15);
          const tap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.12), black); tap.position.set(x, 1.2, 0.4); g.add(tap);
        }
        for (let k = 0; k < 4; k++) show(0.3 + k * 0.28, 0.45, 0, 1.2);
      } else {
        for (let i = 0; i < 4; i++) { const p = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), c), 1.1); p.position.set(-0.9 + i * 0.6, 1.25, 0.5); }
      }
    }
    // the owner behind the counter
    const ow = STALL_OWNERS[st.id];
    const owner = new Chick({ species: ow.species, style: ow.style, color: ow.color, acc: ow.acc, name: ow.name, npc: true });
    owner.root.position.set(0, 0.3, -1.55); owner.root.scale.setScalar(0.85); g.add(owner.root);
    stallOwners.push({ chick: owner, lines: ow.lines, greeted: -1e9, x: st.x, z: st.z });
    scene.add(placed(g, st.x, st.z, st.ry));
    wall(st.x, st.z, st.ry, 1.7, 0.75, 0);
    wall(st.x, st.z, st.ry, 1.7, 0.3, -2.3);
  }

  // =========================== 啾啾老街 ===========================
  const paint = (file: string, rx: number, ry: number, color = '#ffffff') => {
    const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshLambertMaterial({ map: t, color, ...groundLayer(80) }); // streets and pavements over any path
  };
  const lineM = new THREE.MeshBasicMaterial({ color: 0xffffff, ...groundLayer(90) }), tile = paint('tex-sidewalk', (TOWN.x0 - TOWN.x1) / 2.4, 2.2);
  for (const [ax, az, bx, bz, w] of ROADS) {
    const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, len), paint('tex-asphalt', w / 5, len / 5, '#d8dce4'));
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
  await pause(); // (a breath between parts, so the page stays alive while the town is built)
  // arcade floor strips along the main road
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(TOWN.x0 - TOWN.x1, TOWN.front + TOWN.arcade - TOWN.road / 2), tile);
    strip.rotation.x = -Math.PI / 2; strip.position.set((TOWN.x0 + TOWN.x1) / 2, 0.013, s * (TOWN.road / 2 + (TOWN.front + TOWN.arcade - TOWN.road / 2) / 2));
    strip.receiveShadow = true; scene.add(strip);
  }
  // concrete utility poles with crossarms down both sides of the main road, wires sagging between them
  {
    const poleM = toon('#c9c4bc'), armM = toon('#6b6b70');
    const wires: number[] = [];
    for (const sd of [-1, 1]) {
      let prev: THREE.Vector3[] | null = null;
      for (let x = TOWN.x0 - 2.5; x >= TOWN.x1 + 1; x -= 7) {
        if (Math.abs(x - TOWN.crossX) < 4.5) continue;
        const z = sd * (TOWN.road / 2 + 0.45);
        add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 8), poleM)).position.set(x, 3.6, z);
        add(scene, new THREE.Mesh(box(0.12, 0.12, 1.6), armM)).position.set(x, 6.6, z);
        const tops = [-0.65, 0, 0.65].map((dz) => new THREE.Vector3(x, 6.72, z + dz));
        for (const p of tops) { const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6), toon('#ffffff')); ins.position.copy(p); scene.add(ins); }
        solid(x, z, 0.22);
        if (prev) for (let k = 0; k < 3; k++) {
          const a = prev[k], b = tops[k];
          for (let t = 0; t < 8; t++) {
            const u0 = t / 8, u1 = (t + 1) / 8, sag = (u: number) => Math.sin(Math.PI * u) * 0.55;
            wires.push(a.x + (b.x - a.x) * u0, a.y - sag(u0), a.z, a.x + (b.x - a.x) * u1, a.y - sag(u1), a.z);
          }
        }
        prev = tops;
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2f2f35 })));
  }
  // zebra crossings on each side of the intersection
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const z1 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.6), lineM);
    z1.rotation.x = -Math.PI / 2; z1.position.set(TOWN.crossX + s * 4.6, 0.021, i * 0.95); scene.add(z1);
  }

  await pause(); // (a breath between parts, so the page stays alive while the town is built)
  // shophouses: local +z is the street side, the arcade runs behind the front pillars
  const facades = ['#bfe3d0', '#fff0d6', '#ffd6dc', '#cfe3ff', '#ffe0c2', '#e6d8ff', '#fff6b8'];
  const vSigns = ['啾啾冰果室', '小雞理髮', '蛋黃補習班', '啾啾茶行', '黃金眼鏡行', '羽毛旅社', '啾啾牙醫', '玉米當鋪', '雞仔書局'];
  const shopAt = new Map(TOWN_SHOPS.map((t) => [`${t.side}:${t.street}`, t]));
  let n = 0;
  const glass = toon('#9fd8ff'), winM = live(toon('#5b7fb8')), frameM = toon('#ffffff'), pillarM = toon('#efe6da'), steel = toon('#d7dde6');
  const tex = (file: string, rx: number, ry: number) => {
    const t = new THREE.TextureLoader().load(`/scenery/${file}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const plasterTex = tex('tex-plaster', 1.6, 1.4), brickM = new THREE.MeshLambertMaterial({ map: tex('tex-brick', 2.2, 0.9) });
  const shutterM = new THREE.MeshLambertMaterial({ map: tex('tex-shutter', 1, 1) });
  const pipeM = toon('#b9bcc2'), railM = toon('#4a4f58');
  const awnings = ['#e8473f', '#3f7fd8', '#3fae5a', '#e8a13f'];
  /** facades: a painted plaster wall tinted with the house colour */
  const plaster = new Map<string, THREE.MeshLambertMaterial>();
  const facadeM = (c: string) => { let m = plaster.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ map: plasterTex, color: c }); plaster.set(c, m); } return m; };
  // 馬賽克磚: the little square tiles so many old Taiwanese fronts are faced in, each tile a shade off
  // its neighbours, grey grout between (one sheet, tinted per house)
  const mosaic = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
    x.fillStyle = '#bdb7ad'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 228 + ((i * 7 + j * 13) % 5) * 6; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 16 + 1.5, j * 16 + 1.5, 13, 13); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const tileMs = new Map<string, THREE.MeshLambertMaterial>();
  const tileM = (col: string, w: number, h: number) => { const k = `${col}|${w}|${h}`; let m = tileMs.get(k); if (!m) { const t = mosaic.clone(); t.repeat.set(w / 0.5, h / 0.5); t.needsUpdate = true; m = new THREE.MeshLambertMaterial({ map: t, color: col, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); tileMs.set(k, m); } return m; };
  // 門牌: the blue house-number plates, every number on one sheet
  const NUMS = 24, plateTex = (() => {
    const c = document.createElement('canvas'); c.width = 6 * 128; c.height = 4 * 64; const x = c.getContext('2d')!;
    for (let k = 0; k < NUMS; k++) { const ox = (k % 6) * 128, oy = Math.floor(k / 6) * 64; x.fillStyle = '#1f4f9c'; x.fillRect(ox + 2, oy + 2, 124, 60); x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.strokeRect(ox + 7, oy + 7, 114, 50); x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 16px ${FONT}`; x.fillText('啾啾老街', ox + 64, oy + 21); x.font = `900 22px ${FONT}`; x.fillText(`${k * 2 + 1} 號`, ox + 64, oy + 44); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const plateM = new THREE.MeshLambertMaterial({ map: plateTex });
  const numberPlate = (k: number) => { const geo = new THREE.PlaneGeometry(0.34, 0.17), uv = geo.attributes.uv as THREE.BufferAttribute, u0 = (k % 6) / 6, v1 = 1 - Math.floor(k / 6) / 4; for (let q = 0; q < uv.count; q++) uv.setXY(q, u0 + uv.getX(q) / 6, v1 - 0.25 + uv.getY(q) / 4); return new THREE.Mesh(geo, plateM); };
  const stoolM = [toon('#e8473f'), toon('#3b6fd8'), toon('#f2c200')], potM = toon('#b86b48'), sheetM = toon('#8fa3b5'), sheetDark = toon('#6f8396');
  const clothes = ['#ffffff', '#5b8def', '#ff8fab', '#ffd447', '#3fae5a'];
  const house = (shopId: string | null) => {
    const g = new THREE.Group();
    const i = n++;
    const floors = 2 + (i % 3 === 0 ? 1 : 0);
    const W = 5, D = 5.5, A = TOWN.arcade, H1 = 2.9, HF = 2.5;
    const face = facadeM(facades[i % facades.length]);
    // the body: one block from the ground to the roof behind the arcade (no seam across the back
    // or sides to flicker), and the upper floors overhanging the arcade in front of it
    const BD = D - A - 0.2, top = H1 + HF * floors;
    add(g, new THREE.Mesh(box(W, top, BD), face), 1.01).position.set(0, top / 2, -A - 0.2 - BD / 2);
    add(g, new THREE.Mesh(box(W, HF * floors, A + 0.2), face), 1.01).position.set(0, H1 + (HF * floors) / 2, -(A + 0.2) / 2);
    // the back, as backs of shophouses really are: a window per floor behind an iron grille, an
    // air-conditioner hung on brackets under it, a drainpipe, and a back door with a step
    {
      const bz = -D - 0.005, glassM = toon('#3b4a5c'), frameM = toon('#d9dee4');
      for (let f = 0; f < floors; f++) {
        const wy = H1 + f * HF + 1.25, wx = (i + f) % 2 ? -0.9 : 0.9;
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), glassM); gl.rotation.y = Math.PI; gl.position.set(wx, wy, bz); g.add(gl);
        add(g, new THREE.Mesh(box(1.5, 0.08, 0.1), frameM)).position.set(wx, wy - 0.54, bz - 0.04);
        add(g, new THREE.Mesh(box(1.5, 0.06, 0.06), frameM)).position.set(wx, wy + 0.53, bz - 0.02);
        // 鐵窗: a cage of bars standing out from the wall
        const cage = new THREE.Group(); cage.position.set(wx, wy, bz - 0.22); g.add(cage);
        for (let k = 0; k <= 6; k++) cage.add(new THREE.Mesh(box(0.025, 1.1, 0.025), railM).translateX(-0.72 + k * 0.24));
        for (const y of [-0.55, 0, 0.55]) cage.add(new THREE.Mesh(box(1.5, 0.03, 0.03), railM).translateY(y));
        for (const sx of [-0.74, 0.74]) for (const y of [-0.55, 0.55]) cage.add(new THREE.Mesh(box(0.025, 0.025, 0.44), railM).translateX(sx).translateY(y).translateZ(0.2));
        cage.add(new THREE.Mesh(box(1.5, 0.03, 0.44), railM).translateY(0.56).translateZ(0.2));
        // the air-conditioner under it, on two brackets, a drip line down the wall
        if ((i + f) % 3 !== 2) {
          const ac = new THREE.Group(); ac.position.set(-wx * 0.9, wy - 0.95, bz - 0.25); g.add(ac);
          ac.add(new THREE.Mesh(box(0.85, 0.55, 0.32), toon('#eef0f2')));
          const fan = new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), toon('#5a5f68')); fan.rotation.y = Math.PI; fan.position.set(-0.12, 0, -0.165); ac.add(fan);
          for (let k = 0; k < 4; k++) ac.add(new THREE.Mesh(box(0.42, 0.015, 0.01), toon('#9aa3ad')).translateX(-0.12).translateY(-0.15 + k * 0.1).translateZ(-0.17));
          for (const sx of [-0.32, 0.32]) ac.add(new THREE.Mesh(box(0.04, 0.04, 0.4), railM).translateX(sx).translateY(-0.3).translateZ(0.04));
        }
      }
      // a drainpipe down the back
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, top, 8), pipeM)).position.set((i % 2 ? 1 : -1) * (W / 2 - 0.25), top / 2, bz - 0.08);
      // the back door: a steel door in a frame, a little step, a light over it
      const dx2 = (i % 2 ? -1 : 1) * 1.2;
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.0), toon('#7a8a99')); door.rotation.y = Math.PI; door.position.set(dx2, 1.0, bz); g.add(door);
      add(g, new THREE.Mesh(box(1.05, 0.08, 0.08), frameM)).position.set(dx2, 2.04, bz - 0.03);
      add(g, new THREE.Mesh(box(1.1, 0.12, 0.4), toon('#b9b2a5'))).position.set(dx2, 0.06, bz - 0.2);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), pipeM); knob.position.set(dx2 + 0.32, 1.0, bz - 0.03); g.add(knob);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), toon('#fff1cf')); lamp.scale.y = 0.6; lamp.position.set(dx2, 2.3, bz - 0.12); g.add(lamp);
    }
    // a brick plinth round the ground floor's sides and back
    for (const sx of [-1, 1]) add(g, new THREE.Mesh(box(0.04, 0.9, D - A - 0.2), brickM)).position.set(sx * (W / 2 + 0.02), 0.45, -A - 0.2 - (D - A - 0.2) / 2);
    // a parapet with a ledge round the flat roof
    const roofTop = H1 + HF * floors;
    add(g, new THREE.Mesh(box(W + 0.12, 0.45, 0.16), face), 1.03).position.set(0, roofTop + 0.22, 0.02);
    add(g, new THREE.Mesh(box(W + 0.2, 0.08, 0.26), pillarM)).position.set(0, roofTop + 0.47, 0.03);
    // a drainpipe down one side of the front, with a bend at the top
    const px = (i % 2 ? -1 : 1) * (W / 2 - 0.12);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, roofTop - H1 + 0.2, 8), pipeM), 1.1).position.set(px, H1 + (roofTop - H1) / 2, 0.16);
    const bend = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.07, 6, 10, Math.PI / 2), pipeM)); bend.position.set(px, roofTop + 0.08, 0.0); bend.rotation.y = Math.PI / 2;
    for (let k = 0; k < floors; k++) { const clip = new THREE.Mesh(box(0.2, 0.05, 0.1), railM); clip.position.set(px, H1 + 0.7 + k * HF, 0.14); g.add(clip); }
    // a little balcony with an iron railing on some houses
    if (i % 3 === 1) {
      const by = H1 + HF + 0.05;
      add(g, new THREE.Mesh(box(2.0, 0.1, 0.7), pillarM), 1.05).position.set(-1.25, by, 0.35);
      add(g, new THREE.Mesh(box(2.0, 0.06, 0.06), railM)).position.set(-1.25, by + 0.75, 0.68);
      for (let k = 0; k <= 8; k++) add(g, new THREE.Mesh(box(0.03, 0.75, 0.03), railM)).position.set(-2.2 + k * 0.237, by + 0.38, 0.68);
    }
    // the floor-slab edge between the shop and the floors above: a ledge standing a little proud of
    // every wall (flush with them, its faces fought the walls' and flickered)
    add(g, new THREE.Mesh(box(W + 0.08, 0.25, D + 0.18), pillarM)).position.set(0, H1 + 0.12, -D / 2 + 0.05);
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
      // a glass door with a warm shop glow behind it (the inside is its own room)
      const glow = new THREE.Mesh(box(1.7, 2.3, 0.05), new THREE.MeshBasicMaterial({ color: 0xfff1cf })); glow.position.set(0, 1.15, -A - 0.16); g.add(glow);
      const frameD = new THREE.Mesh(box(0.06, 2.3, 0.08), INK); frameD.position.set(0, 1.15, -A - 0.1); g.add(frameD);
      const handle = new THREE.Mesh(box(0.05, 0.4, 0.06), toon('#c9c9d1')); handle.position.set(0.25, 1.1, -A - 0.08); g.add(handle);
    } else {
      // a brick base and a pulled-down rolling shutter (half open on some)
      add(g, new THREE.Mesh(box(W - 0.2, H1, 0.2), brickM)).position.set(0, H1 / 2, -A - 0.1);
      const open = i % 4 === 2;
      const door = add(g, new THREE.Mesh(box(W * 0.66, H1 * (open ? 0.4 : 0.82), 0.05), shutterM));
      door.position.set(0, H1 * (open ? 0.62 : 0.41), -A + 0.02);
      add(g, new THREE.Mesh(box(W * 0.7, 0.18, 0.18), pipeM)).position.set(0, H1 * 0.84, -A + 0.05);
      if (open) { const glowIn = new THREE.Mesh(box(W * 0.64, H1 * 0.42, 0.03), new THREE.MeshBasicMaterial({ color: 0xffe6b0 })); glowIn.position.set(0, H1 * 0.21, -A - 0.02); g.add(glowIn); }
      // a striped tin awning over the arcade on some houses
      if (i % 2 === 0) {
        const aw = toon(awnings[i % awnings.length]);
        for (let k = 0; k < 6; k++) {
          const st = add(g, new THREE.Mesh(box(W / 6, 0.05, 1.2), k % 2 ? toon('#ffffff') : aw)); st.position.set(-W / 2 + (k + 0.5) * (W / 6), H1 + 0.05, 0.55); st.rotation.x = 0.28;
        }
      }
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
      if ((i + f) % 3 === 0) { // an air-con box with a fan grille
        add(g, new THREE.Mesh(box(0.75, 0.5, 0.42), white), 1.06).position.set(x + 0.4, y - 0.85, 0.25);
        const fan = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), railM); fan.position.set(x + 0.5, y - 0.85, 0.465); g.add(fan);
        const hub = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 4, 16), white); hub.position.set(x + 0.5, y - 0.85, 0.47); g.add(hub);
      }
    }
    // the front of the upper floors faced in mosaic tiles on some houses (plaster on the others)
    if (i % 3 !== 1) {
      const tc = ['#e9f2ec', '#f6efe2', '#f4e3e3', '#e4ecf6', '#f3e8dc', '#ece6f4', '#f6f2dc'][i % 7];
      const tiles = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, HF * floors - 0.3), tileM(tc, W, HF * floors));
      tiles.position.set(0, H1 + 0.25 + (HF * floors - 0.3) / 2, 0.006); g.add(tiles);
    }
    // a sill under every front window and a lintel over it, standing proud of the wall
    for (let f = 0; f < floors; f++) for (const x of [-1.25, 1.25]) {
      const y = H1 + HF * f + HF * 0.55;
      add(g, new THREE.Mesh(box(1.62, 0.06, 0.2), pillarM)).position.set(x, y - 0.63, 0.1);
      add(g, new THREE.Mesh(box(1.58, 0.08, 0.12), pillarM)).position.set(x, y + 0.65, 0.06);
    }
    // the balcony, lived on: potted plants along its edge and the washing out on a pole
    if (i % 3 === 1) {
      const by = H1 + HF + 0.1;
      for (let k = 0; k < 3; k++) { const pl = pottedPlant(0.55 + (k % 2) * 0.15, ['#4f8f45', '#6aa36a', '#3f7f3a'][k]); pl.position.set(-2.0 + k * 0.6, by, 0.5); g.add(pl); }
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6).rotateZ(Math.PI / 2), pipeM)).position.set(-1.25, by + 1.45, 0.3);
      for (const sx of [-2.15, -0.35]) add(g, new THREE.Mesh(box(0.03, 0.7, 0.03), railM)).position.set(sx, by + 1.1, 0.3);
      for (let k = 0; k < 4; k++) {
        const cx = -1.95 + k * 0.45, shirt = new THREE.Group(); shirt.position.set(cx, by + 1.43, 0.3); g.add(shirt);
        const cm = toon(clothes[(i + k) % clothes.length]);
        shirt.add(new THREE.Mesh(box(0.3, 0.36, 0.02), cm).translateY(-0.2));
        for (const s2 of [-1, 1]) shirt.add(new THREE.Mesh(box(0.1, 0.14, 0.02), cm).translateX(s2 * 0.18).translateY(-0.08));
        shirt.add(new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 4, 10, Math.PI), railM).translateY(0.02));
      }
    }
    // 鐵皮加蓋: a corrugated sheet-metal room added on the roof of some houses, its door and a vent
    if (i % 4 === 3) {
      const rt = H1 + HF * floors, sw = 2.6, sh = 2.1, sd = 2.4, sz = -D + 1.6;
      const shed = new THREE.Group(); shed.position.set(-0.9, rt, sz); g.add(shed);
      shed.add(new THREE.Mesh(box(sw, sh, sd), sheetM).translateY(sh / 2));
      for (let k = 0; k <= 12; k++) shed.add(new THREE.Mesh(box(0.04, sh, 0.02), sheetDark).translateX(-sw / 2 + k * (sw / 12)).translateY(sh / 2).translateZ(sd / 2 + 0.01));
      const roof = new THREE.Mesh(box(sw + 0.3, 0.06, sd + 0.3), sheetDark); roof.position.set(0, sh + 0.05, 0); roof.rotation.x = -0.06; shed.add(roof);
      shed.add(new THREE.Mesh(box(0.75, 1.75, 0.03), toon('#7a8a99')).translateX(0.6).translateY(0.875).translateZ(sd / 2 + 0.02));
      shed.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), steel).translateX(-0.8).translateY(sh + 0.25));
    }
    // under the arcade: the house number on a pillar, potted plants, and a plastic stool or two
    { const np = numberPlate(i % NUMS); np.position.set(-W / 2 + 0.2, 2.1, -0.005); g.add(np); }
    if (!shopId) {
      const pz = -A + 0.35;
      const solids: [number, number, number][] = (g.userData.solids = []);
      if (i % 2 === 0) for (const px of [-W / 2 + 0.7, W / 2 - 0.7]) { const pl = pottedPlant(0.8, '#4f8f45'); pl.position.set(px, 0, pz); g.add(pl); solids.push([px, pz, 0.3]); }
      if (i % 3 === 0) {
        for (let k = 0; k < 2; k++) {
          const st = new THREE.Group(); st.position.set(0.9 + k * 0.55, 0, pz + 0.2); st.rotation.y = k * 0.5; g.add(st); solids.push([0.9 + k * 0.55, pz + 0.2, 0.22]);
          const m = stoolM[(i + k) % stoolM.length];
          st.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 14), m).translateY(0.44));
          for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + 0.78; const leg = new THREE.Mesh(box(0.05, 0.44, 0.05), m); leg.position.set(Math.cos(a) * 0.13, 0.22, Math.sin(a) * 0.13); leg.rotation.set(Math.sin(a) * -0.12, 0, Math.cos(a) * 0.12); st.add(leg); }
        }
      }
      void potM;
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
      // a furniture shop shows its goods out front under the arcade: an armchair and a lamp by the door
      if (shopId === 'furniture') {
        const ch = buildFurniture('armchair'); ch.position.set(-1.55, 0, -A + 0.62); g.add(ch);
        const lp = buildFurniture('floorlamp'); lp.position.set(1.7, 0, -A + 0.45); g.add(lp);
        const pl = buildFurniture('fig'); pl.position.set(-2.15, 0, -A + 0.5); pl.scale.setScalar(0.8); g.add(pl);
      }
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
      { const cs = Math.cos(ry), sn = Math.sin(ry); for (const [lx, lz, rr] of (g.userData.solids ?? []) as [number, number, number][]) col.circles.push({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs, r: rr }); }
      if (shop) {
        const cs = Math.cos(ry), sn = Math.sin(ry);
        const seg = (l1x: number, l1z: number, l2x: number, l2z: number, r: number) => col.segs.push({
          ax: x + l1x * cs + l1z * sn, az: z - l1x * sn + l1z * cs, bx: x + l2x * cs + l2z * sn, bz: z - l2x * sn + l2z * cs, r,
        });
        seg(-W / 2, -A - 0.1, W / 2, -A - 0.1, 0.2); // the shop front (its door takes you inside)
        if (shop === 'furniture') for (const [lx, lz, r] of [[-1.55, -A + 0.62, 0.5], [1.7, -A + 0.45, 0.25], [-2.15, -A + 0.5, 0.3]] as const) col.circles.push({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs, r });
      } else wall(x, z, ry, W / 2, 0.3, -A - 0.1); // shop front
      {
        // and the rest of the house is solid too: its back wall and both sides (it used to be only
        // the front, so you could walk into a house from behind)
        const { D } = { D: 5.5 }, cs = Math.cos(ry), sn = Math.sin(ry);
        const seg = (l1x: number, l1z: number, l2x: number, l2z: number) => col.segs.push({ ax: x + l1x * cs + l1z * sn, az: z - l1x * sn + l1z * cs, bx: x + l2x * cs + l2z * sn, bz: z - l2x * sn + l2z * cs, r: 0.15 });
        seg(-W / 2, -D, W / 2, -D); seg(-W / 2, -A - 0.1, -W / 2, -D); seg(W / 2, -A - 0.1, W / 2, -D);
      }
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
    const g = vehicleModel(sc);
    g.position.set(sc.x, 0, sc.z); g.rotation.y = sc.ry;
    scene.add(g); parked.set(sc.id, g); markDynamic(g);
  }
  // ---- 小雞停車場: the car park at the south end of the cross street, where the town's cars wait
  {
    const P = CARPARK, z0 = TOWN.crossZ, z1 = P.z + P.d / 2 + 0.5, cz = (z0 + z1) / 2, len = z1 - z0;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(P.w, len), paint('tex-asphalt', P.w / 5, len / 5, '#d8dce4'));
    pad.rotation.x = -Math.PI / 2; pad.position.set(P.x, 0.014, cz); pad.receiveShadow = true; scene.add(pad);
    // the paint, all on one sheet: the bay lines, each bay's number at its head, a big P by the way in
    const PX = 40, lines = document.createElement('canvas'); lines.width = P.w * PX; lines.height = len * PX;
    { const c = lines.getContext('2d')!, X = (lx: number) => (lx + P.w / 2) * PX, Y = (z: number) => (z - z0) * PX;
      c.strokeStyle = 'rgba(250,250,244,0.92)'; c.lineWidth = 0.12 * PX;
      const b0 = P.bayZ - 2.9, b1 = P.bayZ + 2.8;
      for (const lx of [-6, -3, 0, 3, 6]) { c.beginPath(); c.moveTo(X(lx), Y(b0)); c.lineTo(X(lx), Y(b1)); c.stroke(); }
      c.beginPath(); c.moveTo(X(-6), Y(b1)); c.lineTo(X(6), Y(b1)); c.stroke();
      c.fillStyle = 'rgba(250,250,244,0.92)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${0.8 * PX}px ${FONT}`;
      P.bays.forEach((lx, k) => { c.save(); c.translate(X(lx), Y(b1 - 0.75)); c.rotate(Math.PI); c.fillText(String(k + 1), 0, 0); c.restore(); }); // (read driving in: their tops towards the bays' heads)
      // the P, and an arrow into the bays, read by someone driving in from the street
      c.font = `900 ${2.2 * PX}px ${FONT}`; c.save(); c.translate(X(-4.2), Y(z0 + 3)); c.rotate(Math.PI); c.fillText('P', 0, 0); c.restore();
      c.save(); c.translate(X(3.6), Y(z0 + 3.2)); c.rotate(Math.PI); c.beginPath(); // (pointing in, towards the bays) c.moveTo(0, 1.2 * PX); c.lineTo(0, -0.4 * PX); c.lineTo(-0.5 * PX, -0.4 * PX); c.lineTo(0, -1.3 * PX); c.lineTo(0.5 * PX, -0.4 * PX); c.lineTo(0, -0.4 * PX); c.stroke(); c.restore();
    }
    const lt = new THREE.CanvasTexture(lines); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8;
    const paintM = new THREE.MeshLambertMaterial({ map: lt, transparent: true, depthWrite: false, ...groundLayer(95) });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(P.w, len), paintM); pl.rotation.x = -Math.PI / 2; pl.position.set(P.x, 0.02, cz); pl.receiveShadow = true; scene.add(pl);
    // a low concrete kerb round the three sides away from the street, rounded on top
    const kerbM = toon('#c9c6bd');
    for (const [kx, kz, w, d] of [[P.x - P.w / 2 - 0.12, cz, 0.24, len], [P.x + P.w / 2 + 0.12, cz, 0.24, len], [P.x, z1 + 0.12, P.w + 0.48, 0.24]] as const) {
      const k = add(scene, new THREE.Mesh(new RoundedBoxGeometry(w, 0.14, d, 1, 0.05), kerbM)); k.position.set(kx, 0.07, kz); k.receiveShadow = true;
    }
    // the sign by the way in: a blue P on a galvanised pole, its name under it (a grey metal back)
    const sx = P.x + P.w / 2 - 0.6, sz = z0 + 1.0;
    const pole = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 10), toon('#b8bdc4'))); pole.position.set(sx, 1.6, sz); solid(sx, sz, 0.15);
    const signT = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 360; const x = c.getContext('2d')!;
      x.fillStyle = '#f4f4ee'; x.fillRect(0, 0, 256, 360); x.fillStyle = '#1f5fbf'; x.beginPath(); x.roundRect(10, 10, 236, 236, 22); x.fill();
      x.fillStyle = '#ffffff'; x.font = `900 210px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', 128, 138);
      x.fillStyle = '#1f2a3a'; x.font = `900 46px ${FONT}`; x.fillText('小雞停車場', 128, 286); x.font = `700 24px ${FONT}`; x.fillText('自助取車・開完停回來', 128, 332, 230);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const sign = new THREE.Group(); sign.position.set(sx, 2.55, sz - 0.1); sign.rotation.y = Math.PI; scene.add(sign); // (bolted to the street side of its pole, facing whoever drives in)
    add(sign, new THREE.Mesh(new RoundedBoxGeometry(0.86, 1.2, 0.04, 1, 0.02), toon('#9aa1a9')));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.16), new THREE.MeshBasicMaterial({ map: signT })); face.position.z = 0.022; sign.add(face);
    for (const dy of [-0.4, 0.4]) add(sign, new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.1), toon('#b8bdc4'))).position.set(0, dy, -0.07); // (the clamps, from its back to the pole)
    // a lamp post on the far corner, its lamp lit after dark
    const lx = P.x - P.w / 2 + 0.5, lz = z1 - 0.5;
    const lp = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 10), toon('#5b6470'))); lp.position.set(lx, 2.6, lz); solid(lx, lz, 0.18);
    const arm = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 8), toon('#5b6470'))); arm.rotation.z = Math.PI / 2; arm.position.set(lx + 0.7, 5.15, lz);
    const head = add(scene, new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.16, 0.34, 2, 0.05), toon('#5b6470'))); head.position.set(lx + 1.35, 5.1, lz);
    const bulb = add(scene, new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.24), live(toon('#fff3c4')))); bulb.rotation.x = Math.PI / 2; bulb.position.set(lx + 1.35, 5.015, lz);
    glow.push(new THREE.Vector3(lx + 1.35, 4.95, lz));
    // ---- 小雞跑腿站: the errand board by the way in: cork in a timber frame on two posts, the shops'
    // slips pinned to it, a little roof to keep the rain off, a lamp over it for the evening
    const B = JOB_BOARD, bd = new THREE.Group(); bd.position.set(B.x, 0, B.z); bd.rotation.y = B.ry; scene.add(bd);
    const wood = toon('#8a5a36'), dark = toon('#5c3a22');
    for (const sx of [-0.9, 0.9]) { add(bd, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.6, 8), wood)).position.set(sx, 1.3, 0); }
    add(bd, new THREE.Mesh(new RoundedBoxGeometry(1.86, 1.2, 0.08, 1, 0.02), dark)).position.set(0, 1.55, 0);
    const corkT = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 330; const x = c.getContext('2d')!;
      x.fillStyle = '#c99d6a'; x.fillRect(0, 0, 512, 330);
      for (let k = 0; k < 2600; k++) { x.fillStyle = k % 3 ? 'rgba(120,80,40,0.18)' : 'rgba(255,240,210,0.16)'; x.fillRect((k * 97) % 512, (k * 61) % 330, 2, 2); } // the cork's grain
      // the header strip across the top
      x.fillStyle = '#f4d35e'; x.fillRect(0, 0, 512, 62); x.fillStyle = '#3a2a1c'; x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('📦 小雞跑腿站', 256, 33);
      // the slips: each shop's errand, a pin through the top
      const slips = [['🥞', '啾早餐', '#fffaf0'], ['💐', '小花花店', '#ffe9f0'], ['🧋', '啾啾茶飲', '#eaf6ff'], ['🍞', '雞仔麵包店', '#fff6dc'], ['☕', '便利商店', '#f0fbe8'], ['🧇', '鬆餅', '#fffaf0']];
      slips.forEach(([ic, nm, bg], k) => { const sx = 22 + (k % 3) * 164, sy = 80 + Math.floor(k / 3) * 124, r = ((k * 37) % 7 - 3) * 0.02;
        x.save(); x.translate(sx + 70, sy + 52); x.rotate(r); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(-66, -46, 140, 104); x.fillStyle = bg; x.fillRect(-70, -50, 140, 104);
        x.fillStyle = '#3a2a1c'; x.font = `36px ${FONT}`; x.fillText(ic, 0, -14); x.font = `800 20px ${FONT}`; x.fillText(nm, 0, 24); x.font = `700 15px ${FONT}`; x.fillStyle = '#c94b3c'; x.fillText('徵跑腿・有酬勞', 0, 44);
        x.fillStyle = '#e84040'; x.beginPath(); x.arc(0, -42, 6, 0, Math.PI * 2); x.fill(); x.restore(); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const cork = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.1), new THREE.MeshLambertMaterial({ map: corkT })); cork.position.set(0, 1.55, 0.042); bd.add(cork);
    // the roof: two boards meeting over the top, the ridge along it
    for (const s2 of [-1, 1]) { const r = add(bd, new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.42), toon('#b5473a'))); r.position.set(0, 2.33, s2 * 0.17); r.rotation.x = s2 * 0.45; }
    add(bd, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6), dark)).rotation.z = Math.PI / 2; bd.children[bd.children.length - 1].position.set(0, 2.42, 0);
    // the lamp: a little hood on a bracket off the roof's front edge, its bulb lit after dark
    add(bd, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.3), dark)).position.set(0, 2.2, 0.38);
    add(bd, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 0.1, 12, 1, true), toon('#3f4a55'))).position.set(0, 2.13, 0.52);
    add(bd, new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), live(toon('#fff3c4')))).position.set(0, 2.08, 0.52);
    bd.updateMatrixWorld(true); glow.push(bd.localToWorld(new THREE.Vector3(0, 2.05, 0.52)));
    { const a = bd.localToWorld(new THREE.Vector3(-0.95, 0, 0)), b = bd.localToWorld(new THREE.Vector3(0.95, 0, 0)); col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.12 }); }
  }
  // ---- the turning circle at the north end of the cross street: the road carried on into a round
  // of asphalt with a low kerb, a planted island in the middle with a small tree
  {
    const T = TURN_CIRCLE, X = TOWN.crossX, z0 = -TOWN.crossZ, z1 = T.z;
    const link = new THREE.Mesh(new THREE.PlaneGeometry(6, z0 - z1), paint('tex-asphalt', 6 / 5, (z0 - z1) / 5, '#d8dce4'));
    link.rotation.x = -Math.PI / 2; link.position.set(X, 0.014, (z0 + z1) / 2); link.receiveShadow = true; scene.add(link);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(T.r, 48), paint('tex-asphalt', (T.r * 2) / 5, (T.r * 2) / 5, '#d8dce4'));
    disc.rotation.x = -Math.PI / 2; disc.position.set(T.x, 0.014, T.z); disc.receiveShadow = true; scene.add(disc);
    // the kerb round the outside (open where the street comes in) and round the island
    const kerbM = toon('#c9c6bd');
    const gap = Math.asin(Math.min(1, 3.2 / T.r)), mid = Math.atan2(z0 - T.z, X - T.x); // (the opening, facing the street)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(T.r + 0.1, 0.12, 6, 64, Math.PI * 2 - gap * 2), kerbM);
    ring.rotation.x = Math.PI / 2; ring.rotation.z = mid + gap; // (its arc starts just past the opening and goes round to the other side of it) ring.position.set(T.x, 0.06, T.z); ring.scale.z = 0.6; scene.add(ring);
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(T.island, T.island + 0.05, 0.16, 32), kerbM); isl.position.set(T.x, 0.08, T.z); isl.receiveShadow = true; scene.add(isl);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(T.island - 0.12, 32), toon('#6a8f3e')); soil.rotation.x = -Math.PI / 2; soil.position.set(T.x, 0.165, T.z); scene.add(soil);
    buildTrees(scene, [{ x: T.x, z: T.z, s: 0.55 }]);
    solid(T.x, T.z, T.island);
  }
  for (const c of STREET_CARS) {
    const g = carModel(c.id, true);
    g.position.set(c.x, 0, c.z); g.rotation.y = c.ry;
    scene.add(g); parked.set(c.id, g); markDynamic(g);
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
  await pause(); // (a breath between parts, so the page stays alive while the town is built)
  // traffic lights at the crossing
  const lamps: THREE.Mesh[][] = [], crossLamps: THREE.Mesh[][] = [];
  // (and two more for the cross street, on the far right corner for whoever comes up or down it)
  for (const [x, z, ry] of [[TOWN.crossX + 4, -(TOWN.road / 2 + 0.6), 0], [TOWN.crossX - 4, TOWN.road / 2 + 0.6, Math.PI]] as const) {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), toon('#5b6f8a'))).position.y = 1.7;
    add(g, new THREE.Mesh(box(0.4, 1.2, 0.35), toon('#3b3b40')), 1.06).position.y = 3.6;
    crossLamps.push(['#ff4d3d', '#ffd447', '#3fdc6a'].map((c, k) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), new THREE.MeshBasicMaterial({ color: c })); m.position.set(0, 3.95 - k * 0.36, 0.18); g.add(m); return m; }));
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); solid(x, z, 0.2);
  }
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
      const mb = postBoxModel(c === '#3fae5a' ? 'green' : 'red');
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
    scene.add(pole); spin.push(pole); solid(pole.position.x, pole.position.z, 0.2);
  }

  for (const r of SHOP_ROOMS) lazyRoom(r, () => shopRoom(scene, r, col)); // (built on first entry, lazy.ts)

  return {
    update(t: number, night: number, dt: number, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
      const inside = me ? shopRoomAt(me.x, me.z) : null;
      for (const [id, g] of roomGroups) g.visible = id === inside;
      if (inside) for (const f of fans) f.rotation.y += dt * 2.2;
      if (inside && inside !== lastInside) townEvents.onEnter(inside);
      lastInside = inside;
      // automatic sliding doors open when you come near
      for (const d of doors) {
        const near = me ? Math.hypot(me.x - d.x, me.z - d.z) < 3.2 : false;
        d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 6);
        d.l.position.x = -0.55 - d.open * 1.05; d.r.position.x = 0.55 + d.open * 1.05;
      }
      // stall owners call out to you as you pass (and only move when you're near the market)
      for (const o of stallOwners) {
        const d = me ? Math.hypot(me.x - o.x, me.z - o.z) : Infinity;
        if (d > 40) continue;
        if (d < 4.5 && t - o.greeted > 30) { o.greeted = t; o.chick.say(o.lines[Math.floor(Math.random() * o.lines.length)]); o.chick.playEmote('wave'); }
        o.chick.update(dt, t, fx, camDir);
      }
      for (const k of keepers) {
        if (inside === k.id && t - k.greeted > 40) {
          k.greeted = t;
          const lines = KEEPERS[k.id].greet;
          k.chick.say(lines[Math.floor(Math.random() * lines.length)]);
          k.chick.playEmote('wave');
        }
        if (inside === k.id) { lookAtVisitor(k.chick, me, dt, 9); k.chick.update(dt, t, fx, camDir); }
      }
      for (const o of spin) {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.map) o.material.map.offset.y = (t * 0.4) % 1;
        else if (o.userData.i !== undefined) {
          const k = o.userData.i, a = t * 0.8 + k * 1.3;
          // swim lazy loops round the long pool
          const rr = 0.7 + (k % 3) * 0.2, nx = Math.cos(a) * rr, nz = 0.25 + Math.sin(a * 1.3) * 0.45;
          o.rotation.y = Math.atan2(-(nz - o.position.z), nx - o.position.x) + Math.sin(t * 6 + k) * 0.15; // face where it's going, wiggling
          o.position.x = nx; o.position.z = nz;
        }
      }
      // traffic lights cycle green → yellow → red
      // (on the shared clock, so everyone, and the town's cars, see the same light)
      const ph = trafficPhase(sharedNow()), lit = (ls: THREE.Mesh[], p: number) => ls.forEach((m, k) => ((m.material as THREE.MeshBasicMaterial).color.set(k === 2 - p ? ['#3fdc6a', '#ffd447', '#ff4d3d'][p] : '#555560')));
      for (const ls of lamps) lit(ls, ph.main);
      for (const ls of crossLamps) lit(ls, ph.cross);
      for (const m of lanternMats) { m.userData.plain = false; m.emissive.set('#ff5a2a').multiplyScalar(night * (0.55 + Math.sin(t * 2) * 0.05)); }
      stallBulb.color.set('#fff1cf').lerp(new THREE.Color('#ffc45e'), night);
      charcoal.color.set('#5a2a1a').lerp(new THREE.Color('#ff6a2a'), 0.45 + Math.sin(t * 3) * 0.15);
      // upstairs windows light up after dark
      winM.color.set('#5b7fb8').lerp(new THREE.Color('#ffd98a'), night * 0.85); winM.userData.plain = false; winM.emissive.set('#ffb547').multiplyScalar(night * 0.55);
    },
  };
}
