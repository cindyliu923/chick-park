import * as THREE from 'three';
import { mergeRoom } from './bake';
import { lazyRoom } from './lazy';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { softCone } from './soft';
import { GYM, GYM_LOBBY_DOOR, GYM_FLOORS, GYM_LENDERS, GYM_RY, HOOPS, HOOP_RIMS, POOL, SPOT_BY_ID, SWIMWEAR, gymFloor, liftOf, type Room } from '../shared/constants';
import { buildBouldering } from './bouldering';
import { Chick, INK, outline, toon, lookAtVisitor } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';
import { cutaway, decor } from './town';
import { vendingModel, waterCoolerModel } from './props';

// 小雞運動中心: the building on the island, and its three floors, which are rooms
// built far away from the island and shown only while you are inside one.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0, shadow = false): T {
  if (ol) outline(m, ol);
  m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

/** wall segments of a rotated rectangle */
function rectWalls(col: Colliders, cx: number, cz: number, w: number, d: number, ry: number, r = 0.35) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number, lz: number) => ({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c });
  const pts = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
  for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r }); }
}

export interface Gym { floors: Map<string, THREE.Group>; windows: THREE.MeshToonMaterial; update(t: number, dt: number, roomId: string | null, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null, busy?: Set<string>): void }

const staff: { floor: string; chick: Chick; lines: string[]; greeted: number }[] = [];
let poolWater: THREE.Mesh | null = null;

/** the painted floors behind the sports centre's glass (warmer at night) */
export const gymInside: THREE.MeshBasicMaterial[] = [];

export function buildGym(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Gym {
  // ---- the building on the island ----
  const b = new THREE.Group(); b.position.set(GYM.x, 0, GYM.z); b.rotation.y = GYM_RY; scene.add(b);
  const { w: W, d: D, h: H } = GYM;
  const teal = toon('#2f8fa0'), tealDark = toon('#24707e'), orange = toon('#f28b3c'), white = toon('#f4f6f8');
  add(b, new THREE.Mesh(box(W, H, D), teal), 1.01, true).position.y = H / 2;
  // each floor's glass front, with what's going on inside painted behind it
  const FH = H / GYM_FLOORS.length;
  const scenes = ['lobby', 'badminton', 'pingpong', 'basketball', 'pool', 'boxing'] as const;
  const paint = (kind: (typeof scenes)[number]) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!;
    const wall = kind === 'pool' ? '#e3f4fb' : '#f1ece2';
    x.fillStyle = wall; x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#fffbe8'; for (let k = 0; k < 6; k++) x.fillRect(24 + k * 84, 6, 50, 5);
    if (kind === 'pool') {
      x.fillStyle = '#3fa9e0'; x.fillRect(0, 74, 512, 54); x.strokeStyle = '#9fdcff'; x.lineWidth = 3;
      for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(k * 90, 90); x.quadraticCurveTo(k * 90 + 45, 84, k * 90 + 90, 90); x.stroke(); }
      x.strokeStyle = '#c0c8d0'; x.lineWidth = 4; x.beginPath(); x.moveTo(300, 74); x.lineTo(300, 40); x.arc(310, 40, 10, Math.PI, 0); x.stroke();
      x.fillStyle = '#ff5a4f'; for (let k = 0; k < 10; k++) x.fillRect(30 + k * 48, 100, 14, 4);
    } else if (kind === 'basketball' || kind === 'badminton') {
      x.fillStyle = '#d9a46a'; x.fillRect(0, 84, 512, 44); x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.strokeRect(40, 92, 432, 30); x.beginPath(); x.moveTo(256, 92); x.lineTo(256, 122); x.stroke();
      if (kind === 'basketball') { x.fillStyle = '#ffffff'; x.fillRect(420, 30, 46, 32); x.strokeStyle = '#e8473f'; x.strokeRect(434, 46, 18, 12); x.fillStyle = '#5a6068'; x.fillRect(440, 62, 6, 26); x.fillStyle = '#c9a46a'; for (let k = 0; k < 6; k++) x.fillRect(40 + k * 8, 30, 4, 54); }
      else { x.fillStyle = '#ffffff'; x.fillRect(250, 60, 12, 30); x.fillRect(150, 58, 212, 4); x.fillStyle = '#e8e8e8'; x.fillRect(150, 62, 212, 14); }
    } else if (kind === 'boxing') {
      x.fillStyle = '#3a3d44'; x.fillRect(0, 100, 512, 28);
      x.fillStyle = '#24407a'; x.fillRect(60, 78, 220, 24); x.fillStyle = '#e9e2d0'; x.fillRect(60, 74, 220, 6);
      for (const [px, c] of [[64, '#d8262e'], [272, '#2f5fb3']] as const) { x.fillStyle = c; x.fillRect(px, 30, 6, 46); }
      x.strokeStyle = '#d8262e'; x.lineWidth = 2; for (const y of [44, 56, 66]) { x.beginPath(); x.moveTo(67, y); x.lineTo(275, y); x.stroke(); }
      x.fillStyle = '#1d1e22'; x.fillRect(340, 8, 140, 4); for (let k = 0; k < 3; k++) { x.fillStyle = k % 2 ? '#1d1e22' : '#d8262e'; x.beginPath(); x.ellipse(360 + k * 50, 70, 13, 30, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = '#9aa3ad'; x.fillRect(359 + k * 50, 12, 2, 28); }
    } else if (kind === 'pingpong') {
      x.fillStyle = '#7fbf8a'; x.fillRect(0, 96, 512, 32);
      for (const tx of [70, 300]) { x.fillStyle = '#2f6fbf'; x.fillRect(tx, 70, 150, 12); x.fillStyle = '#ffffff'; x.fillRect(tx + 73, 58, 4, 14); x.fillStyle = '#3a3f4a'; x.fillRect(tx + 10, 82, 6, 20); x.fillRect(tx + 134, 82, 6, 20); }
    } else {
      x.fillStyle = '#c8b8a2'; x.fillRect(0, 104, 512, 24); x.fillStyle = '#e8b878'; x.fillRect(180, 70, 160, 34); x.fillStyle = '#f28b3c'; x.fillRect(180, 66, 160, 6);
      x.fillStyle = '#3a3f4a'; for (let k = 0; k < 4; k++) x.fillRect(30 + k * 26, 60, 18, 44); // racket rack
      x.fillStyle = '#5b8def'; x.fillRect(420, 34, 60, 66); x.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) x.fillRect(428, 44 + k * 18, 44, 8); // vending
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const glass = new THREE.MeshBasicMaterial({ color: '#d6eef8', transparent: true, opacity: 0.25, depthWrite: false });
  for (let f = 0; f < GYM_FLOORS.length; f++) {
    const y0 = f * FH + 0.25, gh = FH - 0.55, gw = W - 1.0;
    const m = new THREE.MeshBasicMaterial({ map: paint(scenes[f]) }); gymInside.push(m);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), m); inside.position.set(0, y0 + gh / 2, D / 2 + 0.01); b.add(inside);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), glass); gl.position.set(0, y0 + gh / 2, D / 2 + 0.03); b.add(gl);
    for (let k = 0; k <= 4; k++) { const mu = new THREE.Mesh(box(0.09, gh, 0.12), tealDark); mu.position.set(-gw / 2 + k * (gw / 4), y0 + gh / 2, D / 2 + 0.06); b.add(mu); }
    const slab = add(b, new THREE.Mesh(box(W + 0.3, 0.32, 0.5), white), 1.03); slab.position.set(0, f * FH + 0.05, D / 2 + 0.1);
  }
  // a thick teal frame round the glass and an orange zigzag trim near the top
  for (const sx of [-1, 1]) add(b, new THREE.Mesh(box(0.55, H, 0.6), teal), 1.03).position.set(sx * (W / 2 - 0.1), H / 2, D / 2 + 0.15);
  {
    const pts = [[-W / 2, H - 0.6], [-1.5, H - 0.6], [-0.5, H - 1.6], [0.6, H - 0.4], [W / 2, H - 0.4]];
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1], len = Math.hypot(bx - ax, by - ay);
      const seg = add(b, new THREE.Mesh(box(len, 0.28, 0.2), orange), 1.04); seg.position.set((ax + bx) / 2, (ay + by) / 2, D / 2 + 0.4); seg.rotation.z = Math.atan2(by - ay, bx - ax);
    }
  }
  // a shallow V roof
  for (const sx of [-1, 1]) { const r = add(b, new THREE.Mesh(box(W / 2 + 0.6, 0.3, D + 0.8), tealDark), 1.03); r.position.set(sx * (W / 4 + 0.2), H + 0.55, 0); r.rotation.z = sx * 0.12; }
  // the entrance: an orange portal, glass double doors, a navy sign with stars
  add(b, new THREE.Mesh(box(4.4, 0.45, 1.6), orange), 1.03, true).position.set(0, 3.05, D / 2 + 0.85);
  for (const sx of [-1, 1]) add(b, new THREE.Mesh(box(0.35, 3.05, 0.35), orange), 1.04).position.set(sx * 2.0, 1.52, D / 2 + 1.5);
  b.updateMatrixWorld(true); for (const sx of [-1, 1]) { const p = b.localToWorld(new THREE.Vector3(sx * 2.0, 0, D / 2 + 1.5)); col.circles.push({ x: p.x, z: p.z, r: 0.3 }); } // the portal's posts
  const doors = new THREE.Mesh(box(3.2, 2.7, 0.12), new THREE.MeshBasicMaterial({ color: '#dff2fb', transparent: true, opacity: 0.6 }));
  doors.position.set(0, 1.35, D / 2 + 0.05); b.add(doors);
  const frame = new THREE.Mesh(box(0.08, 2.7, 0.14), INK); frame.position.set(0, 1.35, D / 2 + 0.08); b.add(frame);
  // the sign hangs above the portal beam (whose top is at 3.28), so nothing in front hides its lines
  const sign = label('★ 小雞運動中心 ★', 6.4, 1.1, '#1f2d4a', '#ffd447', 100); sign.position.set(0, 4.75, D / 2 + 1.0); b.add(sign);
  add(b, new THREE.Mesh(box(6.6, 1.75, 0.12), toon('#f28b3c')), 1.02).position.set(0, 4.5, D / 2 + 0.92);
  const floorsSign = label('羽球 · 桌球 · 籃球 · 游泳 · 抱石', 6.4, 0.55, '#1f2d4a', '#ffffff', 48); floorsSign.position.set(0, 3.95, D / 2 + 1.0); b.add(floorsSign);
  // out front: a bike rack with bikes, a notice board with posters, two deck chairs
  {
    const steel = toon('#c9ced6');
    // a row of hoop stands side by side, each bike parked upright beside its stand, front wheel forward
    const rack = new THREE.Group(); rack.position.set(-4.6, 0, D / 2 + 2.7); b.add(rack);
    const tube = (g: THREE.Group, a: THREE.Vector3, c: THREE.Vector3, r: number, m: THREE.Material) => {
      const d = c.clone().sub(a), len = d.length();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m);
      t.position.copy(a).add(c).multiplyScalar(0.5);
      t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(t); return t;
    };
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (let k = 0; k < 4; k++) {
      const st = new THREE.Group(); st.position.set(-1.35 + k * 0.9, 0, 0); rack.add(st);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 20, Math.PI), steel); arc.rotation.y = Math.PI / 2; arc.position.y = 0.48; st.add(arc);
      for (const sz of [-1, 1]) { tube(st, v(0, 0, sz * 0.32), v(0, 0.48, sz * 0.32), 0.028, steel); tube(st, v(-0.05, 0.005, sz * 0.32), v(0.05, 0.005, sz * 0.32), 0.05, steel); }
    }
    // (the bikes themselves are rideable: see BIKES in constants and vehicles.ts)
    const nb = new THREE.Group(); nb.position.set(4.6, 0, D / 2 + 3.2); b.add(nb);
    for (const sx of [-1, 1]) nb.add(new THREE.Mesh(box(0.1, 1.9, 0.1).translate(sx * 1.05, 0.95, 0), toon('#8a5f3c')));
    nb.add(outline(new THREE.Mesh(box(2.2, 1.2, 0.08).translate(0, 1.3, 0), toon('#c99a6b')), 1.03));
    ['#e8473f', '#5b8def', '#ffd447', '#5bd18b', '#ffffff'].forEach((pc, k) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), toon(pc)); p.position.set(-0.75 + k * 0.38, 1.3 + (k % 2 ? 0.15 : -0.12), 0.05); p.rotation.z = (k - 2) * 0.05; nb.add(p); });
    for (const sx of [-1, 1]) {
      const ch = new THREE.Group(); ch.position.set(W / 2 + 1.8, 0, D / 2 + 1.2 + sx * 1.1); ch.rotation.y = -Math.PI / 2; b.add(ch);
      ch.add(new THREE.Mesh(box(0.6, 0.04, 1.0).translate(0, 0.35, 0).rotateX(-0.35), toon(sx > 0 ? '#5b8def' : '#ffffff')));
      ch.add(new THREE.Mesh(box(0.05, 0.6, 0.05).translate(-0.28, 0.3, 0.2), toon('#a8784a'))); ch.add(new THREE.Mesh(box(0.05, 0.6, 0.05).translate(0.28, 0.3, 0.2), toon('#a8784a')));
    }
    b.updateMatrixWorld(true);
    for (const [lx, lz, r] of [[-4.8, D / 2 + 2.8, 1.3], [4.6, D / 2 + 3.2, 1.2], [W / 2 + 1.8, D / 2 + 1.2, 1.5]] as const) { const p = b.localToWorld(new THREE.Vector3(lx, 0, lz)); col.circles.push({ x: p.x, z: p.z, r }); }
  }
  rectWalls(col, GYM.x, GYM.z, W, D, GYM_RY);
  for (let i = 0; i < 6; i++) glow.push(new THREE.Vector3(GYM.x, H - 1.1, GYM.z).add(new THREE.Vector3((i - 2.5) * 1.2, 0, D / 2 + 0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), GYM_RY)));

  // ---- the floors ----
  const floors = new Map<string, THREE.Group>();
  // people who lend you a racket: the bear at the front desk, a fox coach by the badminton
  // court and a panda coach in the table-tennis room. They hold what they lend.
  const STAFF: Record<string, { name: string; species: 'bear' | 'fox' | 'panda'; color: string; item: string; lines: string[] }> = {
    gymdesk: { name: '熊熊櫃台', species: 'bear', color: '#e8b878', item: 'racket', lines: ['歡迎光臨！要借球拍嗎？羽毛球拍和桌球拍都有喔', '運動前記得暖身！', '2F 羽毛球、3F 桌球、4F 籃球、5F 游泳、6F 抱石，搭電梯就到了'] },
    coachfox: { name: '狐狸教練', species: 'fox', color: '#f28b3c', item: 'racket', lines: ['沒有球拍？我借你一支！', '看準落點，跑進圈圈再揮拍！', '打不到沒關係，多打幾次就會了'] },
    coachpanda: { name: '貓熊教練', species: 'panda', color: '#ffffff', item: 'paddle', lines: ['要打桌球嗎？球拍借你～', '桌球要輕輕打，球會彈一下喔', '呵呵，跟我們貓熊隊打一局吧'] },
  };
  for (const l of GYM_LENDERS) {
    const d = STAFF[l.id];
    const c = new Chick({ species: d.species, style: 'mochi', color: d.color, acc: 'none', name: d.name, npc: true });
    c.root.position.set(l.keeper.x, 0, l.keeper.z); c.setItem(d.item); scene.add(c.root);
    col.circles.push({ x: l.keeper.x, z: l.keeper.z, r: 0.7 });
    staff.push({ floor: l.floor, chick: c, lines: d.lines, greeted: -1e9 });
  }
  // the pool's lifeguard and the swim shop's keeper
  const pf = GYM_FLOORS[4], shop = SPOT_BY_ID.swimshop;
  const poolStaff = [
    { name: '救生員狗狗', species: 'dog' as const, color: '#e9a15b', x: POOL.x - POOL.w / 2 - 1.6, z: POOL.z - 1, lines: ['要先換泳衣才能下水喔！', '游泳前先做暖身操～', '不要在池邊奔跑喔！'] },
    { name: '泳衣店貓咪', species: 'cat' as const, color: '#c9ccd6', x: shop.x, z: shop.z - 2.2, lines: ['泳衣有四種顏色，泳帽和蛙鏡也一起給你', '小鴨泳衣最受歡迎喔', '泳池規定要戴泳帽喔', '換好了就可以下水囉～'] },
  ];
  for (const p of poolStaff) {
    const c = new Chick({ species: p.species, style: 'mochi', color: p.color, acc: 'none', name: p.name, npc: true });
    c.root.position.set(p.x, p === poolStaff[0] ? 1.65 : 0, p.z); c.root.rotation.y = p === poolStaff[0] ? Math.PI / 2 : 0; scene.add(c.root);
    if (p === poolStaff[0]) { c.activity = 'sit'; c.root.userData.fixedFacing = true; } // up in the chair, watching the water
    col.circles.push({ x: p.x, z: p.z, r: 0.7 });
    staff.push({ floor: pf.id, chick: c, lines: p.lines, greeted: -1e9 });
  }
  GYM_FLOORS.forEach((room, i) => lazyRoom(room, () => { // (each floor built on first visit, lazy.ts)
    const g = buildFloor(room, i, col);
    if (room.id === 'gym5') buildBouldering(g, room, col);
    // all of a floor that never moves, merged by material: hundreds of draw calls down to a few dozen
    if (poolWater) poolWater.userData.dynamic = true;
    mergeRoom(g);
    g.visible = false; scene.add(g); floors.set(room.id, g);
  }));
  // the bouldering coach, by the mats
  {
    const bf = gymFloor('gym5');
    const c = new Chick({ species: 'fox', style: 'mochi', color: '#e88a3c', acc: 'none', name: '抱石教練狐狸', npc: true });
    c.root.position.set(bf.x + 10.6, 0, bf.z - 2.6); c.root.rotation.y = -Math.PI / 2 - 0.5; scene.add(c.root);
    col.circles.push({ x: bf.x + 10.6, z: bf.z - 2.6, r: 0.7 });
    staff.push({ floor: 'gym5', chick: c, lines: ['抱石不用繩子，掉下來有軟墊接住！', '同一個顏色的岩點是一條路線喔', '先抹點止滑粉，手才不會滑', '摸到 TOP 的岩點就是完攀了 🎉', '爬累了就下來休息一下'], greeted: -1e9 });
  }
  const windows = new THREE.MeshToonMaterial({ color: 0x9fd3f5, emissive: 0x000000 }); // kept for the old API
  return {
    floors, windows,
    update(t, dt, roomId, fx, camDir, me, busy) {
      for (const [id, g] of floors) g.visible = id === roomId;
      // the pool's surface ripples
      if (poolWater && roomId === 'gym4') poolWater.userData.tick(t);
      // the desk keeper and the coaches say hello when you come up to them
      for (const s of staff) {
        // staff stand on floors far out over the sea: only show them on their own floor
        s.chick.root.visible = s.floor === roomId;
        if (s.floor !== roomId) continue;
        if (me && Math.hypot(me.x - s.chick.root.position.x, me.z - s.chick.root.position.z) < 4 && t - s.greeted > 40) {
          s.greeted = t; s.chick.say(s.lines[Math.floor(Math.random() * s.lines.length)]); s.chick.playEmote('wave');
        }
        lookAtVisitor(s.chick, me, dt);
        s.chick.update(dt, t, fx, camDir);
      }
    },
  };
}

function buildFloor(room: Room, i: number, col: Colliders) {
  const g = new THREE.Group(); g.position.set(room.x, 0, room.z);
  const { w: W, d: D } = room, H = 7;
  // floor: wooden boards
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d')!;
  const woods = i === 4 ? ['#e8f6fb', '#d6eef7'] : i === 2 ? ['#c9d6e6', '#bfcde0'] : i === 0 ? ['#f2ede4', '#e9e2d6'] : ['#e6b77e', '#dcae74', '#e9bf88'];
  if (i === 0) {
    // the lobby: big polished stone tiles, each a slightly different shade, with fine grout and a soft sheen
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const sh = 236 + ((a * 7 + b * 13) % 5) * 3; x.fillStyle = `rgb(${sh},${sh - 4},${sh - 12})`; x.fillRect(a * 64, b * 64, 64, 64);
      const gr = x.createLinearGradient(a * 64, b * 64, a * 64 + 64, b * 64 + 64); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(a * 64, b * 64, 64, 64);
      x.fillStyle = 'rgba(120,110,95,0.08)'; for (let k = 0; k < 6; k++) x.fillRect(a * 64 + ((k * 23 + b * 11) % 58), b * 64 + ((k * 37 + a * 5) % 58), 6, 1);
    }
    x.fillStyle = '#cfc6b8'; for (let k = 0; k <= 256; k += 64) { x.fillRect(k - 1, 0, 2, 256); x.fillRect(0, k - 1, 256, 2); }
  } else for (let k = 0; k < 16; k++) { x.fillStyle = woods[k % woods.length]; x.fillRect(0, k * 16, 256, 16); x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(((k * 97) % 200), k * 16, 2, 16); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(W / 6, D / 6); tex.colorSpace = THREE.SRGBColorSpace;
  const floorMats = (rx: number, rz: number) => { const t = tex.clone(); t.repeat.set(rx / 6, rz / 6); t.needsUpdate = true; const side = toon(i === 4 ? '#e8f6fb' : '#d9c3a0'); return [side, side, new THREE.MeshToonMaterial({ map: t }), side, side, side]; };
  if (i === 4) {
    // the pool floor: the deck goes round a hole the pool is sunk into
    const hx = POOL.x - room.x, hz = POOL.z - room.z, x0 = -W / 2 - 0.5, x1 = W / 2 + 0.5, z0 = -D / 2 - 0.5, z1 = D / 2 + 0.5;
    const ax = hx - POOL.w / 2, bx = hx + POOL.w / 2, az = hz - POOL.d / 2, bz = hz + POOL.d / 2;
    for (const [u0, u1, v0, v1] of [[x0, x1, z0, az], [x0, x1, bz, z1], [x0, ax, az, bz], [bx, x1, az, bz]]) {
      if (u1 - u0 < 0.01 || v1 - v0 < 0.01) continue;
      const f = new THREE.Mesh(box(u1 - u0, 0.4, v1 - v0), floorMats(u1 - u0, v1 - v0)); f.position.set((u0 + u1) / 2, -0.2, (v0 + v1) / 2); f.receiveShadow = true; g.add(f);
    }
  } else {
    const floor = new THREE.Mesh(box(W + 1, 0.4, D + 1), floorMats(W, D)); floor.position.y = -0.2; floor.receiveShadow = true; g.add(floor);
  }
  // walls: painted block-work (white tiles round the pool), a coloured band, windows looking out
  // over the sea, and a ceiling with lights. The look is all in the walls' paint, not extra pieces.
  const bandCol = ['#ffd447', '#5b8def', '#5bd18b', '#ff8a3c', '#7ec8ff', '#d8262e'][i], band = toon(bandCol);
  const wallTex = i === 4 ? tileWall() : blockWall();
  const wallMat = (len: number) => { const t = wallTex.clone(); t.repeat.set(len / (i === 4 ? 1.2 : 1.6), H / (i === 4 ? 1.2 : 0.8)); t.needsUpdate = true; const m = toon('#ffffff', { map: t }); return m; };
  const wallMW = wallMat(W + 1), wallMD = wallMat(D + 1);
  // (each box's long faces carry the paint; its ends and top stay plain)
  const plainW = toon('#eef1f5'), mats = (m: THREE.Material, along: 'x' | 'z') => along === 'x' ? [plainW, plainW, plainW, plainW, m, m] : [m, m, plainW, plainW, plainW, plainW];
  // walls (the camera bumps into them rather than slipping outside)
  const back = add(g, new THREE.Mesh(box(W + 1, H, 0.5), mats(wallMW, 'x'))); back.position.set(0, H / 2, -D / 2 - 0.25);
  const front = add(g, new THREE.Mesh(box(W + 1, H, 0.5), mats(wallMW, 'x'))); front.position.set(0, H / 2, D / 2 + 0.25);
  const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, H, D + 1), mats(wallMD, 'z'))); w.position.set(s * (W / 2 + 0.25), H / 2, 0); return w; });
  const walls = [back, front, ...sides];
  for (const w of walls) cutaway(w);
  ([[0, -D / 2, W, 0], [0, D / 2, W, Math.PI], [-W / 2, 0, D, Math.PI / 2], [W / 2, 0, D, -Math.PI / 2]] as const).forEach(([px, pz, rw, ry], k) => {
    // on the courts: tall padded panels in the floor's colour up to 1.8 m (for whoever runs into the
    // wall); in the lobby and round the pool a painted band
    const padded = i === 1 || i === 2 || i === 3 || i === 5;
    const st = new THREE.Mesh(new THREE.PlaneGeometry(rw, padded ? 1.8 : 0.6), padded ? padMat(bandCol, rw) : band); st.position.set(px, padded ? 0.9 : 1.2, pz); st.rotation.y = ry;
    st.position.add(new THREE.Vector3(0, 0, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)); g.add(st); decor(walls[k], st);
  });
  const skyM = windowView();
  const frameM = toon('#aeb5bf');
  for (let k = -2; k <= 2; k++) {
    const win = new THREE.Mesh(viewSlice(new THREE.PlaneGeometry(3, 1.6), k + 2, 5), skyM); win.position.set(k * 4.6, 4.6, -D / 2 + 0.02); g.add(win); decor(back, win);
    // an aluminium frame round it, a mullion down the middle and a sill under it
    for (const [w, h, fx, fy] of [[3.16, 0.08, 0, 0.84], [3.16, 0.08, 0, -0.84], [0.08, 1.6, -1.54, 0], [0.08, 1.6, 1.54, 0], [0.06, 1.6, 0, 0]]) { const f = new THREE.Mesh(box(w, h, 0.08), frameM); f.position.set(k * 4.6 + fx, 4.6 + fy, -D / 2 + 0.04); g.add(f); decor(back, f); }
    const sill = new THREE.Mesh(new RoundedBoxGeometry(3.3, 0.06, 0.2, 2, 0.02), toon('#f4f1ea')); sill.position.set(k * 4.6, 4.6 - 0.9, -D / 2 + 0.1); g.add(sill); decor(back, sill);
  }
  // the ceiling and lamps only show from below, so the camera can look in from above
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), i === 0 ? ceilingTiles(W, D) : toon('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
  const lampM = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  const lampFrame = new THREE.MeshBasicMaterial({ color: '#c3c7ce' });
  for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2 += 2) {
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), lampFrame); fr.rotation.x = Math.PI / 2; fr.position.set(a * 7, H - 0.02, b2 * 4); g.add(fr); // the fitting, a little proud of the ceiling
    const l = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.6), lampM); l.rotation.x = Math.PI / 2; l.position.set(a * 7, H - 0.05, b2 * 4); g.add(l);
  }
  // floor name on the back wall
  const name = label(room.name, 6, 1.1, '#ffffff', '#3b5bb5', 96); name.position.set(0, 6.0, -D / 2 + 0.03); g.add(name); decor(back, name);
  // the lift: steel doors with buttons and a floor display
  const lift = liftOf(room);
  const lx = lift.x - room.x, lz = D / 2;
  const liftG = new THREE.Group(); liftG.position.set(lx, 0, lz - 0.02); liftG.rotation.y = Math.PI; g.add(liftG); decor(front, liftG);
  add(liftG, new THREE.Mesh(box(2.6, 3.0, 0.08), toon('#9aa3ad')), 1.02).position.y = 1.5;
  const seam = new THREE.Mesh(box(0.04, 2.9, 0.1), INK); seam.position.y = 1.5; liftG.add(seam);
  const disp = label(`${i + 1}F`, 0.8, 0.4, '#1d2433', '#ff8a3c', 40); disp.position.set(0, 3.3, 0.06); liftG.add(disp);
  const btn = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: 0xffd447 })); btn.position.set(1.6, 1.3, 0.05); liftG.add(btn);
  const liftSign = label('電梯', 1.0, 0.45, '#ffffff', '#4a3426', 44); liftSign.position.set(0, 3.8, 0.06); liftG.add(liftSign);
  // a glass shaft round the lift (open at the front where the doors are), with the floor number on it
  {
    const steel = toon('#b8c0ca'), glassM = new THREE.MeshBasicMaterial({ color: '#cfe9f5', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.2), glassM); pane.rotation.y = Math.PI / 2; pane.position.set(sx * 1.55, 2.1, 0.55); liftG.add(pane);
      for (const pz of [0.02, 1.1]) liftG.add(new THREE.Mesh(box(0.08, 4.3, 0.08).translate(sx * 1.55, 2.15, pz), steel));
    }
    liftG.add(new THREE.Mesh(box(3.2, 0.14, 1.2).translate(0, 4.25, 0.55), steel));
    const big = label(`${i + 1}F`, 0.9, 0.7, '#2b2f3a', '#ffffff', 70); big.position.set(1.05, 3.4, 0.07); liftG.add(big);
    const arrow = label(i < GYM_FLOORS.length - 1 ? '▲' : '▼', 0.32, 0.4, '#2b2f3a', '#ff5a4f', 34); arrow.position.set(1.6, 1.85, 0.06); liftG.add(arrow);
  }
  // every floor: a water dispenser, a clock and a first-aid box (its name is already high on the back wall)
  {
    const wx = W / 2 - 0.6, wz = D / 2 - 3.2;
    const disp = new THREE.Group(); disp.position.set(wx, 0, wz); disp.rotation.y = -Math.PI / 2; g.add(disp);
    disp.add(waterCoolerModel()); disp.scale.setScalar(1.2); // the island's things are a touch bigger than life, like the chicks
    col.circles.push({ x: room.x + wx, z: room.z + wz, r: 0.4 });
    const clock = new THREE.Group(); clock.position.set(-W / 2 + 4, 4.2, -D / 2 + 0.06); g.add(clock);
    clock.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 24).rotateX(Math.PI / 2), toon('#ffffff')), 1.08));
    clock.add(new THREE.Mesh(box(0.03, 0.26, 0.02).translate(0, 0.11, 0.05), INK)); clock.add(new THREE.Mesh(box(0.2, 0.03, 0.02).translate(0.08, 0, 0.05), INK));
    const aid = new THREE.Group(); aid.position.set(W / 2 - 0.06, 1.6, -D / 2 + 2.5); aid.rotation.y = -Math.PI / 2; g.add(aid);
    aid.add(new THREE.Mesh(box(0.6, 0.45, 0.14), toon('#ffffff'))); aid.add(new THREE.Mesh(box(0.08, 0.26, 0.02).translate(0, 0, 0.08), toon('#3fae5a'))); aid.add(new THREE.Mesh(box(0.26, 0.08, 0.02).translate(0, 0, 0.08), toon('#3fae5a')));
  }
  // benches along the back wall for watching on the ping-pong floor (badminton has bleachers)
  if (i === 2) for (const s of [-1, 1]) {
    const bench = benchModel(5, '#5b8def', s + 2); bench.position.set(s * 8, 0, -D / 2 + 1); g.add(bench);
    col.circles.push({ x: room.x + s * 8 - 1.6, z: room.z - D / 2 + 1, r: 0.5 }, { x: room.x + s * 8 + 1.6, z: room.z - D / 2 + 1, r: 0.5 }, { x: room.x + s * 8, z: room.z - D / 2 + 1, r: 0.5 });
  }
  if (i === 0) {
    // the lobby: a front desk, a wall of rackets to borrow, benches and a drinks machine
    const deskZ = -D / 2 + 3.5;
    // the reception desk: a front of vertical wooden slats over a recessed kick plate, a stone top
    // with a raised ledge for signing at, the centre's logo; behind it a monitor, card reader, bell and pen pot
    { const slatWood = toon('#c99a6b'), slatDark = toon('#b8875a');
      // a front panel and two end panels (open behind, where the staff stand)
      add(g, new THREE.Mesh(new RoundedBoxGeometry(5, 1.0, 0.3, 2, 0.04), toon('#f1ede6')), 1.03).position.set(0, 0.56, deskZ + 0.28);
      for (const ex of [-2.46, 2.46]) add(g, new THREE.Mesh(new RoundedBoxGeometry(0.08, 1.0, 0.86, 2, 0.02), toon('#f1ede6')), 1.03).position.set(ex, 0.56, deskZ);
      const kick = new THREE.Mesh(box(4.9, 0.1, 0.02), toon('#3a3d44')); kick.position.set(0, 0.05, deskZ + 0.442); g.add(kick);
      for (let k = 0; k < 24; k++) { const sl = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.92, 0.05, 2, 0.02), k % 2 ? slatWood : slatDark); sl.position.set(-2.3 + k * 0.2, 0.58, deskZ + 0.455); g.add(sl); }
      add(g, new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.07, 1.02, 2, 0.025), toon('#fbf8f2')), 1.03).position.set(0, 1.1, deskZ);
      add(g, new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.05, 0.3, 2, 0.02), toon('#fbf8f2')), 1.03).position.set(0, 1.33, deskZ + 0.32); // the raised ledge
      for (const sx of [-2.2, -0.8, 0.8, 2.2]) { const pst = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), toon('#c9ced6')); pst.position.set(sx, 1.23, deskZ + 0.32); g.add(pst); }
      const logoC = document.createElement('canvas'); logoC.width = 512; logoC.height = 96; const lc = logoC.getContext('2d')!;
      lc.fillStyle = '#3b5bb5'; lc.beginPath(); lc.roundRect(0, 0, 512, 96, 30); lc.fill(); lc.fillStyle = '#ffffff'; lc.font = `900 58px ${FONT}`; lc.textAlign = 'center'; lc.textBaseline = 'middle'; lc.fillText('🐣 小雞運動中心', 256, 52);
      const lt = new THREE.CanvasTexture(logoC); lt.colorSpace = THREE.SRGBColorSpace;
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.375), new THREE.MeshBasicMaterial({ map: lt, transparent: true })); logo.position.set(0, 0.62, deskZ + 0.49); g.add(logo);
      // behind the counter, facing the staff (toward the back wall)
      const mon = new THREE.Group(); mon.position.set(1.6, 1.135, deskZ - 0.15); mon.rotation.y = Math.PI + 0.3; g.add(mon);
      mon.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.02, 16).translate(0, 0.01, 0), toon('#2b2d33')));
      mon.add(new THREE.Mesh(box(0.05, 0.3, 0.04).translate(0, 0.16, -0.03), toon('#2b2d33')));
      mon.add(new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.38, 0.04, 2, 0.015).translate(0, 0.46, 0), toon('#2b2d33')));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), new THREE.MeshBasicMaterial({ color: '#3b6fd8' })); scr.position.set(0, 0.46, 0.021); mon.add(scr);
      const kb = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.02, 0.14, 2, 0.008), toon('#e9ecef')); kb.position.set(1.4, 1.145, deskZ + 0.1); kb.rotation.y = 0.3; g.add(kb);
      const reader = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.04, 0.16, 2, 0.015), toon('#2b2d33')); reader.position.set(0.5, 1.375, deskZ + 0.32); reader.rotation.x = -0.25; g.add(reader); // card reader on the ledge
      const bell = new THREE.Group(); bell.position.set(-0.2, 1.355, deskZ + 0.32); g.add(bell);
      bell.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.015, 16), toon('#2b2d33')));
      bell.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.008, 0), new THREE.MeshPhongMaterial({ color: '#e9d27a', shininess: 90 })));
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.1, 12), toon('#5b8def')); pot.position.set(-0.6, 1.185, deskZ - 0.1); g.add(pot);
      for (let k = 0; k < 3; k++) { const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), toon(['#e8473f', '#3b5bb5', '#2b2d33'][k])); pen.position.set(-0.6 + (k - 1) * 0.015, 1.25, deskZ - 0.1); pen.rotation.z = (k - 1) * 0.15; g.add(pen); } }
    col.segs.push({ ax: room.x - 2.5, az: room.z + deskZ, bx: room.x + 2.5, bz: room.z + deskZ, r: 0.55 });
    const deskSign = label('櫃台・借球拍', 3.6, 0.7, '#ffffff', '#3b5bb5', 60); deskSign.position.set(0, 3.2, -D / 2 + 0.03); g.add(deskSign);
    // on the counter: a 'loan' desk sign and a wooden display of the rackets and balls you can borrow
    const tent = label('羽球／桌球借用', 1.3, 0.32, '#ffffff', '#3b5bb5', 34); tent.position.set(0.9, 1.35, deskZ + 0.46); g.add(tent);
    {
      const disp = new THREE.Group(); disp.position.set(-1.3, 1.18, deskZ + 0.1); g.add(disp);
      disp.add(outline(new THREE.Mesh(box(1.3, 0.9, 0.06).translate(0, 0.45, -0.1), toon('#c99a6b')), 1.04));
      disp.add(new THREE.Mesh(box(1.3, 0.06, 0.25).translate(0, 0.03, 0), toon('#a8784a')));
      const t = label('Racket Loan', 1.1, 0.22, '#c99a6b', '#4a3426', 30); t.position.set(0, 0.78, -0.06); disp.add(t);
      for (const rx of [-0.42, -0.14]) { const head = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 18), toon('#5b8def')); head.scale.y = 1.3; head.position.set(rx, 0.5, -0.05); disp.add(head); disp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6).translate(rx, 0.18, -0.05), INK)); }
      for (const rx of [0.18, 0.44]) { const pad = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), toon('#e8473f')); pad.position.set(rx, 0.38, -0.06); disp.add(pad); disp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6).translate(rx, 0.2, -0.05), toon('#a8784a'))); }
      for (let k = 0; k < 3; k++) disp.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6).translate(0.1 + k * 0.09, 0.09, 0.05), toon('#ffffff')));
    }
    // the staff side of the desk: an open shelf under the top with ring binders and a box of shuttles
    { const sh = new THREE.Mesh(box(4.84, 0.04, 0.45), toon('#e2dcd2')); sh.position.set(0, 0.55, deskZ - 0.1); g.add(sh);
      for (let k = 0; k < 9; k++) { const bd = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.32, 0.3, 2, 0.01), toon(['#3b5bb5', '#e8473f', '#5bd18b', '#ffd447'][k % 4])); bd.position.set(-2.0 + k * 0.1, 0.73, deskZ - 0.05); bd.rotation.z = k === 8 ? 0.25 : 0; g.add(bd); }
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12).rotateZ(Math.PI / 2), toon('#ffffff')); tube.position.set(1.2, 0.62, deskZ - 0.05); g.add(tube);
      for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 12).rotateZ(Math.PI / 2), toon('#3b5bb5')); cap.position.set(1.2 + e * 0.2, 0.62, deskZ - 0.05); g.add(cap); } }
    // a waiting corner in the middle of the lobby: two sofas facing over a low table on a rug
    { const lx2 = 6, lz2 = 3.4, fab = toon('#4aa3a1'), fabDark = toon('#3c8a88'), oak = toon('#c99a6b');
      const rugC = document.createElement('canvas'); rugC.width = rugC.height = 128; const rc = rugC.getContext('2d')!;
      rc.fillStyle = '#e7dccb'; rc.fillRect(0, 0, 128, 128); rc.strokeStyle = '#c9b597'; rc.lineWidth = 6; rc.strokeRect(8, 8, 112, 112); rc.strokeStyle = '#4aa3a1'; rc.lineWidth = 3; rc.strokeRect(18, 18, 92, 92);
      for (let k = 0; k < 400; k++) { rc.fillStyle = `rgba(120,100,70,${0.04 + (k % 3) * 0.02})`; rc.fillRect((k * 37) % 128, (k * 59) % 128, 2, 2); }
      const rt = new THREE.CanvasTexture(rugC); rt.colorSpace = THREE.SRGBColorSpace;
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.4), new THREE.MeshBasicMaterial({ map: rt })); rug.rotation.x = -Math.PI / 2; rug.position.set(lx2, 0.006, lz2); g.add(rug);
      for (const sd of [-1, 1]) {
        const so = new THREE.Group(); so.position.set(lx2, 0, lz2 + sd * 1.2); so.rotation.y = sd > 0 ? Math.PI : 0; g.add(so); // each faces the table
        add(so, new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.3, 0.9, 3, 0.06).translate(0, 0.25, 0), fabDark), 1.03);
        for (const cx of [-0.55, 0.55]) add(so, new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.16, 0.78, 3, 0.07).translate(cx, 0.47, 0.03), fab), 1.03); // seat cushions
        for (const cx of [-0.55, 0.55]) { const bc = add(so, new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.55, 0.2, 3, 0.08), fab), 1.03); bc.position.set(cx, 0.78, -0.36); bc.rotation.x = -0.12; } // back cushions
        for (const ax of [-1.2, 1.2]) add(so, new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.55, 0.9, 3, 0.08).translate(ax, 0.5, 0), fabDark), 1.03); // arms
        for (const [fx, fz] of [[-1.1, -0.38], [1.1, -0.38], [-1.1, 0.38], [1.1, 0.38]]) so.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.1, 8).translate(fx, 0.05, fz), toon('#3a2a20')));
        col.segs.push({ ax: room.x + lx2 - 1.2, az: room.z + lz2 + sd * 1.25, bx: room.x + lx2 + 1.2, bz: room.z + lz2 + sd * 1.25, r: 0.45 });
      }
      add(g, new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.06, 0.7, 2, 0.02), oak), 1.04).position.set(lx2, 0.42, lz2);
      for (const [fx, fz] of [[-0.65, -0.28], [0.65, -0.28], [-0.65, 0.28], [0.65, 0.28]]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.39, 8), oak); lg.position.set(lx2 + fx, 0.195, lz2 + fz); g.add(lg); }
      const shelf = new THREE.Mesh(box(1.3, 0.025, 0.55), oak); shelf.position.set(lx2, 0.14, lz2); g.add(shelf);
      for (let k = 0; k < 3; k++) { const mg = new THREE.Mesh(box(0.3, 0.012, 0.4), toon(['#ff8a3c', '#5b8def', '#ffffff'][k])); mg.position.set(lx2 - 0.35 + k * 0.08, 0.457 + k * 0.012, lz2 - 0.05 + k * 0.03); mg.rotation.y = (k - 1) * 0.25; g.add(mg); } // sport magazines
      const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 14), toon('#ffffff')); vase.position.set(lx2 + 0.45, 0.55, lz2); g.add(vase);
      for (let k = 0; k < 5; k++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), toon(['#ff7aa8', '#ffd447', '#ff7aa8', '#ffffff', '#ff8a3c'][k])); fl.position.set(lx2 + 0.45 + Math.cos(k * 1.3) * 0.06, 0.72 + (k % 2) * 0.05, lz2 + Math.sin(k * 1.3) * 0.06); g.add(fl); }
      col.circles.push({ x: room.x + lx2, z: room.z + lz2, r: 0.75 }); }
    // a cork notice board with posters, and direction signs to the courts
    {
      const nb = new THREE.Group(); nb.position.set(-W / 2 + 6.4, 2.3, -D / 2 + 0.06); g.add(nb);
      nb.add(outline(new THREE.Mesh(box(2.2, 1.4, 0.06), toon('#c99a6b')), 1.04));
      ['#3b5bb5', '#ff8a3c', '#5bd18b'].forEach((pc, k) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), toon(pc)); p.position.set(-0.6 + k * 0.6, 0, 0.04); nb.add(p); const w = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.12), toon('#ffffff')); w.position.set(-0.6 + k * 0.6, 0.18, 0.045); nb.add(w); });
      // (on the right wall, facing in: the lift and the doors are both to your right, toward the front)
      for (const [t, y] of [['搭電梯上樓：羽球・桌球・籃球・泳池・抱石 →', 3.0], ['出口 →', 2.45]] as const) { const sg = label(t, t.length > 6 ? 4.8 : 1.4, 0.42, '#3a3f4a', '#ffffff', 36); sg.rotation.y = -Math.PI / 2; sg.position.set(W / 2 - 0.05, y, D / 2 - 5); g.add(sg); }
    }
    // rackets hanging on the back wall either side of the sign
    for (let k = 0; k < 10; k++) {
      const x = (k < 5 ? -1 : 1) * (2.8 + (k % 5) * 0.7), badminton = k < 5;
      const r = new THREE.Group(); r.position.set(x, 2.1, -D / 2 + 0.12); g.add(r);
      const head = new THREE.Mesh(badminton ? new THREE.TorusGeometry(0.22, 0.03, 6, 20) : new THREE.CircleGeometry(0.2, 18), toon(badminton ? '#5b8def' : '#e8473f'));
      head.scale.y = badminton ? 1.3 : 1; head.position.y = 0.3; r.add(head);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, badminton ? 0.6 : 0.3, 8), toon('#3b2a20')); handle.position.y = badminton ? -0.15 : 0; r.add(handle);
    }
    for (const s of [-1, 1]) {
      const bench = benchModel(4, s < 0 ? '#5b8def' : '#ffd447', s + 3); bench.rotation.y = Math.PI / 2; bench.position.set(s * (W / 2 - 1.2), 0, 1); g.add(bench);
      col.segs.push({ ax: room.x + s * (W / 2 - 1.2), az: room.z - 1, bx: room.x + s * (W / 2 - 1.2), bz: room.z + 3, r: 0.5 });
    }
    // round the lobby: a bank of lockers, a trophy cabinet, potted plants and a mat at the door
    {
      const lk = new THREE.Group(); lk.position.set(-W / 2 + 0.3, 0, -1.5); lk.rotation.y = Math.PI / 2; g.add(lk);
      // a steel locker bank: one carcass on a plinth, a thin door per locker set into it with a
      // number plate, vent slots, a handle and a key (a red tag where it's taken)
      lk.add(outline(new THREE.Mesh(new RoundedBoxGeometry(3.7, 2.0, 0.5, 2, 0.02).translate(0, 1.04, -0.01), toon('#d5dae1')), 1.02));
      lk.add(new THREE.Mesh(box(3.6, 0.06, 0.02).translate(0, 0.03, 0.235), toon('#3a3d44'))); // the plinth's kick
      const numC = document.createElement('canvas'); numC.width = 384; numC.height = 64; const nc = numC.getContext('2d')!;
      nc.fillStyle = '#ffffff'; nc.fillRect(0, 0, 384, 64); nc.fillStyle = '#2b2d33'; nc.font = `900 36px ${FONT}`; nc.textAlign = 'center'; nc.textBaseline = 'middle';
      for (let k = 0; k < 6; k++) nc.fillText(String(k + 1), 32 + k * 64, 34);
      const numT = new THREE.CanvasTexture(numC); numT.colorSpace = THREE.SRGBColorSpace;
      for (let c = 0; c < 6; c++) for (let r = 0; r < 3; r++) {
        const dx = -1.5 + c * 0.6, dy = 0.42 + r * 0.6, col2 = ['#5b8def', '#7fc4e8', '#ffd447'][(c + r) % 3];
        lk.add(new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.56, 0.03, 2, 0.01).translate(dx, dy, 0.25), toon(col2)));
        for (let v = 0; v < 3; v++) lk.add(new THREE.Mesh(box(0.26, 0.015, 0.005).translate(dx, dy + 0.15 + v * 0.03, 0.267), toon('#2b2d33'))); // vents
        const n = (2 - r) * 6 + c, plate = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07), new THREE.MeshBasicMaterial({ map: (() => { const t = numT.clone(); t.repeat.set(1 / 6, 1); t.offset.set((n % 6) / 6, 0); t.needsUpdate = true; return t; })() }));
        plate.position.set(dx - 0.17, dy + 0.17, 0.268); lk.add(plate);
        const handle = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.16, 0.03, 2, 0.012), toon('#9aa1ab')); handle.position.set(dx + 0.21, dy - 0.02, 0.28); lk.add(handle);
        const key = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10).rotateX(Math.PI / 2), toon('#dfe4ea')); key.position.set(dx + 0.21, dy - 0.15, 0.275); lk.add(key);
        if (r === 1 && c % 2) { const tag = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.08, 0.01, 2, 0.008), toon('#e8473f')); tag.position.set(dx + 0.21, dy - 0.22, 0.28); lk.add(tag); }
      }
      lk.add(new THREE.Mesh(box(3.7, 0.06, 0.52), toon('#c4cad2')).translateY(2.07));
      col.segs.push({ ax: room.x - W / 2 + 0.3, az: room.z - 1.5 - 1.8, bx: room.x - W / 2 + 0.3, bz: room.z - 1.5 + 1.8, r: 0.45 });
      // the trophy cabinet: glass doors over shelves of cups and medals
      const tc = new THREE.Group(); tc.position.set(-W / 2 + 0.4, 0, 3.6); tc.rotation.y = Math.PI / 2; g.add(tc);
      // a real cabinet: back, sides, top and a plinth round an open front (the cups stand inside it, behind glass)
      { const cw = toon('#8a5a3b');
        for (const [w, h, d, x, y, z] of [[1.6, 2.0, 0.04, 0, 1.0, -0.23], [0.06, 2.0, 0.5, -0.77, 1.0, 0], [0.06, 2.0, 0.5, 0.77, 1.0, 0], [1.6, 0.08, 0.5, 0, 1.96, 0], [1.6, 0.3, 0.5, 0, 0.15, 0]] as const) tc.add(outline(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.015).translate(x, y, z), cw), 1.03));
        const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.58), toon('#5a2f3c')); backPanel.position.set(0, 1.1, -0.205); tc.add(backPanel); // velvet behind the cups
        for (const sx of [-0.36, 0.36]) { const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), toon('#d7dde6')); hd.position.set(sx * 0.15, 1.05, 0.29); tc.add(hd); } }
      for (let r = 0; r < 3; r++) {
        tc.add(new THREE.Mesh(box(1.45, 0.03, 0.4), toon('#c08d58')).translateY(0.55 + r * 0.5).translateZ(0.02));
        for (let k = 0; k < 3; k++) {
          const cup = new THREE.Group(); cup.position.set(-0.45 + k * 0.45, 0.57 + r * 0.5, 0.05); tc.add(cup);
          cup.add(new THREE.Mesh(box(0.14, 0.06, 0.1).translate(0, 0.03, 0), toon('#2b2d33')));
          cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6).translate(0, 0.11, 0), toon('#ffd447')));
          const metal = new THREE.MeshPhongMaterial({ color: k === 1 ? '#c9ced6' : '#e2b23c', shininess: 90, specular: '#ffffff' });
          cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.14, 14).translate(0, 0.23, 0), metal));
          for (const s2 of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI), metal); hd.position.set(s2 * 0.08, 0.24, 0); hd.rotation.z = s2 > 0 ? -Math.PI / 2 : Math.PI / 2; cup.add(hd); } // handles
        }
      }
      const tg = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.6), new THREE.MeshPhongMaterial({ color: '#e6f6ff', transparent: true, opacity: 0.2, shininess: 100, depthWrite: false })); tg.position.set(0, 1.1, 0.24); tc.add(tg);
      col.circles.push({ x: room.x - W / 2 + 0.6, z: room.z + 3.6, r: 0.8 });
      for (const [px, pz] of [[-W / 2 + 1.0, D / 2 - 1.0], [W / 2 - 1.0, -D / 2 + 3.2], [-W / 2 + 1.0, -D / 2 + 1.0]]) {
        const pot = new THREE.Group(); pot.position.set(px, 0, pz); g.add(pot);
        pot.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 14).translate(0, 0.25, 0), toon('#e9e2d4')), 1.05));
        pot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 14).translate(0, 0.49, 0), toon('#6b4a30')));
        for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const lf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), toon(k % 2 ? '#4f9a50' : '#5fae5e')); lf.scale.set(0.45, 1.3, 0.25); lf.position.set(Math.sin(a) * 0.18, 0.95 + (k % 3) * 0.12, Math.cos(a) * 0.18); lf.rotation.set(Math.cos(a) * 0.5, a, -Math.sin(a) * 0.5); pot.add(lf); }
        col.circles.push({ x: room.x + px, z: room.z + pz, r: 0.4 });
      }
    }
    // the way in and out: glass double doors in the front wall in an aluminium frame, push bars, an
    // automatic-door sensor, a lit EXIT sign above, daylight and the park beyond, a mat inside
    { const dx = GYM_LOBBY_DOOR.x - room.x, fz = D / 2, al = toon('#aeb5bf');
      const outside = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), new THREE.MeshBasicMaterial({ color: 0xcdeeff })); outside.position.set(dx, 1.4, fz - 0.01); outside.rotation.y = Math.PI; g.add(outside); decor(front, outside);
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshBasicMaterial({ color: 0x9fd18a })); grass.position.set(dx, 0.25, fz - 0.015); grass.rotation.y = Math.PI; g.add(grass); decor(front, grass); // the lawn outside
      for (const [w, h, x, y] of [[2.84, 0.12, 0, 2.86], [0.12, 2.92, -1.36, 1.46], [0.12, 2.92, 1.36, 1.46], [0.06, 2.8, 0, 1.4]] as const) { const f = new THREE.Mesh(box(w, h, 0.12), al); f.position.set(dx + x, y, fz - 0.06); g.add(f); decor(front, f); }
      const gl = new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.3, depthWrite: false });
      for (const s2 of [-1, 1]) {
        const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 2.76), gl); p2.position.set(dx + s2 * 0.68, 1.4, fz - 0.07); p2.rotation.y = Math.PI; g.add(p2); decor(front, p2);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8).rotateZ(Math.PI / 2), toon('#d7dde6')); bar.position.set(dx + s2 * 0.6, 1.05, fz - 0.18); g.add(bar); decor(front, bar);
        for (const e of [-0.4, 0.4]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 6).rotateX(Math.PI / 2), toon('#d7dde6')); st.position.set(dx + s2 * 0.6 + e, 1.05, fz - 0.13); g.add(st); decor(front, st); }
      }
      const sensor = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.1, 0.08, 2, 0.02), toon('#3a3d44')); sensor.position.set(dx, 3.0, fz - 0.06); g.add(sensor); decor(front, sensor);
      const ex = label('出口 EXIT', 1.2, 0.34, '#1f9d55', '#ffffff', 40); ex.position.set(dx, 3.4, fz - 0.07); ex.rotation.y = Math.PI; g.add(ex); decor(front, ex);
      const exBox = new THREE.Mesh(box(1.26, 0.4, 0.06), toon('#f4f6fb')); exBox.position.set(dx, 3.4, fz - 0.03); g.add(exBox); decor(front, exBox);
      const mat = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.02, 1.2, 2, 0.008), toon('#4a4f58')); mat.position.set(dx, 0.01, fz - 0.9); g.add(mat);
      const matIn = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.95), toon('#6b7280')); matIn.rotation.x = -Math.PI / 2; matIn.position.set(dx, 0.023, fz - 0.9); g.add(matIn); }
    // two drinks machines side by side against the back wall (the right-hand one with its recycling bin)
    for (const [k, c] of [[0, '#e8473f'], [1, '#3b6fd8']] as const) { const vm = vendingModel(c, k + 3); vm.scale.setScalar(1.1); vm.position.set(W / 2 - 3.4 + k * 1.5, 0, -D / 2 + 0.55); g.add(vm); }
    col.segs.push({ ax: room.x + W / 2 - 4.1, az: room.z - D / 2 + 0.6, bx: room.x + W / 2 - 1.0, bz: room.z - D / 2 + 0.6, r: 0.55 });
    // a floor guide by the lift
    // the floor directory, well clear of the lift shaft: two lines, every floor
    const guide = label('1F 櫃台 · 2F 羽毛球 · 3F 桌球', 3.4, 0.42, '#fff6df', '#4a3426', 40); guide.position.set(-W / 2 + 6.4, 2.65, D / 2 - 0.03); guide.rotation.y = Math.PI; g.add(guide);
    const guide2 = label('4F 籃球 · 5F 泳池 · 6F 抱石', 3.4, 0.42, '#fff6df', '#4a3426', 40); guide2.position.set(-W / 2 + 6.4, 2.2, D / 2 - 0.03); guide2.rotation.y = Math.PI; g.add(guide2);
  }
  if (i === 1) {
    // a green court under the badminton lines
    const court = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.4), toon('#3fae7a')); court.rotation.x = -Math.PI / 2; court.position.set(0, 0.01, -1); g.add(court);
  }
  if (i === 3) {
    // a full basketball court: lines, keys, circles and a hoop on a stand at each end
    const lineM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const L = 28, Wc = 15;
    const ln = (x: number, z: number, lx: number, lz: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(lx, lz), lineM); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); g.add(m); };
    const arc = (x: number, z: number, r: number, start: number, len: number) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 48, 1, start, len), lineM); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.013, z); g.add(m); };
    ln(0, -Wc / 2, L, 0.12); ln(0, Wc / 2, L, 0.12); ln(-L / 2, 0, 0.12, Wc); ln(L / 2, 0, 0.12, Wc); ln(0, 0, 0.12, Wc);
    arc(0, 0, 1.8, 0, Math.PI * 2);
    const mid = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), toon('#ff8a3c')); mid.rotation.x = -Math.PI / 2; mid.position.y = 0.011; g.add(mid);
    for (const s of [-1, 1]) {
      // the key, the free-throw circle and the three-point line at this end
      const keyM = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 4.9), toon('#ff8a3c')); keyM.rotation.x = -Math.PI / 2; keyM.position.set(s * (L / 2 - 2.9), 0.01, 0); g.add(keyM);
      arc(s * (L / 2 - 5.8), 0, 1.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI);
      arc(s * (L / 2 - 1.6), 0, 6.75, s > 0 ? Math.PI / 2 + 0.25 : -Math.PI / 2 + 0.25, Math.PI - 0.5);
    }
    for (const r of HOOP_RIMS) {
      const hx = r.x - room.x, hz = r.z - room.z, f = r.face; // f points from the hoop to the middle
      // a padded stand behind the baseline, an arm reaching out, the board, the rim and the net
      const base = add(g, new THREE.Mesh(box(1.4, 1.0, 1.6), toon('#3b5bb5')), 1.04); base.position.set(hx - f * 2.6, 0.5, hz);
      const pole = add(g, new THREE.Mesh(box(0.25, 3.6, 0.25), toon('#3a3a40')), 1.05); pole.position.set(hx - f * 2.6, 2.3, hz);
      const arm = add(g, new THREE.Mesh(box(1.8, 0.2, 0.2), toon('#3a3a40')), 1.05); arm.position.set(hx - f * 1.65, 3.9, hz);
      const board = add(g, new THREE.Mesh(box(0.08, 1.2, 1.9), toon('#ffffff')), 1.03); board.position.set(hx - f * 0.7, 3.6, hz);
      const sq = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ color: 0xff5a4f, side: THREE.DoubleSide })); sq.rotation.y = Math.PI / 2; sq.position.set(hx - f * 0.65, 3.45, hz); g.add(sq);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 24), toon('#ff5a4f')); rim.rotation.x = Math.PI / 2; rim.position.set(hx, 3.1, hz); g.add(rim);
      const net = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.45, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true })); net.position.set(hx, 2.85, hz); g.add(net);
      col.circles.push({ x: r.x - f * 2.6, z: r.z, r: 1.0 });
    }
    for (const h of HOOPS) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), new THREE.MeshBasicMaterial({ color: 0xffd447 })); ring.rotation.x = -Math.PI / 2; ring.position.set(h.x - room.x, 0.02, h.z - room.z); g.add(ring);
    }
    // benches along the side for the team (and anyone watching)
    for (const s of [-1, 1]) {
      const bench = benchModel(5, '#ff8a3c', s + 4); bench.position.set(s * 5, 0, -D / 2 + 1); g.add(bench);
      col.segs.push({ ax: room.x + s * 5 - 2.5, az: room.z - D / 2 + 1, bx: room.x + s * 5 + 2.5, bz: room.z - D / 2 + 1, r: 0.5 });
    }
  }
  if (i === 4) {
    // the pool (sunk into the floor, see buildPool), a lifeguard's tall chair, loungers, and the swim shop by the wall
    const px = POOL.x - room.x, pz = POOL.z - room.z;
    poolWater = buildPool(g, px, pz);
    // the lifeguard's tall chair on the near side: white legs splayed and braced, a ladder up the
    // back, a red seat with a backrest and armrests, a footrest, and a parasol on a pole behind the
    // seat (not through whoever sits there), facing the water (+x)
    {
      const cx = px - POOL.w / 2 - 1.6, cz = pz - 1, SY = 1.6, white = toon('#ffffff'), red = toon('#e8473f');
      const rod2 = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(o); };
      const P = (x: number, y: number, z: number) => new THREE.Vector3(cx + x, y, cz + z);
      for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) rod2(P(ox * 1.25, 0, oz * 1.25), P(ox, SY, oz), 0.05, white);
      for (const oz of [-0.45, 0.45]) for (let k = 1; k <= 4; k++) rod2(P(-0.45 * (1.25 - k * 0.05), k * 0.32, oz * (1.25 - k * 0.05)), P(-0.45 * (1.25 - k * 0.05), k * 0.32, -oz * (1.25 - k * 0.05)), 0.03, white); // ladder rungs at the back
      add(g, new THREE.Mesh(box(1.0, 0.1, 1.0), red), 1.04).position.set(cx, SY, cz);
      add(g, new THREE.Mesh(box(0.1, 0.9, 1.0), red), 1.04).position.set(cx - 0.5, SY + 0.5, cz); // backrest
      for (const oz of [-0.5, 0.5]) { rod2(P(-0.5, SY + 0.45, oz), P(0.35, SY + 0.45, oz), 0.035, white); rod2(P(0.35, SY, oz), P(0.35, SY + 0.45, oz), 0.03, white); } // armrests
      add(g, new THREE.Mesh(box(0.4, 0.06, 0.9), white), 1.04).position.set(cx + 0.75, SY - 0.75, cz); // footrest
      for (const oz of [-0.42, 0.42]) rod2(P(0.45, SY - 0.1, oz), P(0.75, SY - 0.75, oz), 0.03, white);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), INK); pole.position.set(cx - 0.62, SY + 1.15, cz); g.add(pole);
      const umb = add(g, new THREE.Mesh(softCone(1.0, 0.4, 12, 1, true), toon('#ffd447', { side: THREE.DoubleSide })), 1.03); umb.position.set(cx - 0.62, SY + 2.3, cz);
    }
    // loungers along the far side
    for (let k = 0; k < 4; k++) {
      const lx = px - 10 + k * 4, lz = pz + POOL.d / 2 + 2.2; // clear of the slide's stairs at the deep end
      add(g, new THREE.Mesh(box(0.9, 0.18, 2.0), toon(k % 2 ? '#7ec8ff' : '#ffffff')), 1.04).position.set(lx, 0.32, lz);
      const back = add(g, new THREE.Mesh(box(0.9, 0.16, 0.8), toon(k % 2 ? '#7ec8ff' : '#ffffff')), 1.04); back.position.set(lx, 0.62, lz + 1.1); back.rotation.x = 0.9;
      col.circles.push({ x: room.x + lx, z: room.z + lz, r: 0.6 });
    }
    // the swim shop: a counter and a rack of swim rings
    const sx = SPOT_BY_ID.swimshop.x - room.x, sz = SPOT_BY_ID.swimshop.z - room.z - 1.3;
    add(g, new THREE.Mesh(box(3.2, 1.0, 0.8), toon('#7ec8ff')), 1.03).position.set(sx, 0.5, sz);
    const sign = label('泳衣店 🩱', 2.4, 0.55, '#ffffff', '#3b5bb5', 56); sign.position.set(sx, 3.0, -D / 2 + 0.03); g.add(sign);
    // on the wall behind the counter: swimsuits on hangers along a rail, caps on a shelf, goggles on hooks
    {
      const wz = -D / 2 + 0.12, steel = toon('#c9ced6');
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.2, 10).rotateZ(Math.PI / 2), steel); rail.position.set(sx, 2.35, wz + 0.12); g.add(rail);
      for (const e of [-1.6, 1.6]) { const br = new THREE.Mesh(box(0.04, 0.04, 0.16), steel); br.position.set(sx + e, 2.35, wz + 0.05); g.add(br); }
      // a one-piece swimsuit, flat as it hangs: straps, a scooped neck, a narrow waist, leg openings
      const suitShape = new THREE.Shape();
      suitShape.moveTo(-0.13, 0); suitShape.lineTo(-0.11, -0.1); suitShape.quadraticCurveTo(-0.2, -0.16, -0.19, -0.3); suitShape.quadraticCurveTo(-0.13, -0.42, -0.17, -0.58);
      suitShape.quadraticCurveTo(-0.08, -0.6, 0, -0.7); suitShape.quadraticCurveTo(0.08, -0.6, 0.17, -0.58); suitShape.quadraticCurveTo(0.13, -0.42, 0.19, -0.3);
      suitShape.quadraticCurveTo(0.2, -0.16, 0.11, -0.1); suitShape.lineTo(0.13, 0); suitShape.lineTo(0.09, 0); suitShape.quadraticCurveTo(0, -0.14, -0.09, 0); suitShape.lineTo(-0.13, 0);
      const suitGeo = new THREE.ExtrudeGeometry(suitShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
      SWIMWEAR.forEach((w, k) => {
        for (let j = 0; j < 2; j++) {
          const hx = sx - 1.25 + k * 0.82 + j * 0.3;
          const hanger = new THREE.Group(); hanger.position.set(hx, 2.35, wz + 0.12 + j * 0.03); g.add(hanger);
          const hook = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 5, 12, Math.PI * 1.3), steel); hook.position.y = 0.03; hanger.add(hook);
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6).rotateZ(Math.PI / 2), toon('#ffffff')); bar.position.y = -0.08; hanger.add(bar);
          for (const s2 of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 6), toon('#ffffff')); arm.position.set(s2 * 0.08, -0.04, 0); arm.rotation.z = s2 * 1.1; hanger.add(arm); }
          const suit = new THREE.Mesh(suitGeo, toon(j ? w.stripe === '#ffffff' ? w.color : w.stripe : w.color)); suit.position.set(0, -0.06, -0.02); hanger.add(suit);
          const band = new THREE.Mesh(box(0.34, 0.03, 0.035), toon(w.stripe)); band.position.set(0, -0.36, 0); hanger.add(band);
        }
      });
      // a shelf of swim caps (rounded domes) and a row of goggles on hooks under it
      const shelf = add(g, new THREE.Mesh(box(3.2, 0.05, 0.32), toon('#ffffff')), 1.03); shelf.position.set(sx, 1.55, wz + 0.16);
      for (let k = 0; k < 8; k++) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(SWIMWEAR[k % 4].color)); cap.scale.y = 0.85; cap.position.set(sx - 1.4 + k * 0.4, 1.575, wz + 0.16); g.add(outline(cap, 1.05));
      }
      for (let k = 0; k < 6; k++) {
        const gx = sx - 1.25 + k * 0.5, gy = 1.25;
        const hk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 5).rotateX(Math.PI / 2), steel); hk.position.set(gx, gy + 0.1, wz + 0.05); g.add(hk);
        for (const s2 of [-1, 1]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12).rotateX(Math.PI / 2), toon(['#7ec8ff', '#ff8fb1', '#ffd447'][k % 3])); lens.position.set(gx + s2 * 0.055, gy, wz + 0.09); g.add(outline(lens, 1.1)); }
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 4, 16, Math.PI), toon('#2b2d33')); strap.position.set(gx, gy + 0.005, wz + 0.08); g.add(strap);
      }
    }
    col.segs.push({ ax: room.x + sx - 1.6, az: room.z + sz, bx: room.x + sx + 1.6, bz: room.z + sz, r: 0.5 });
  }
  hallDetail(g, room, i, col);
  // the room's walls
  col.segs.push(
    { ax: room.x - W / 2, az: room.z - D / 2, bx: room.x + W / 2, bz: room.z - D / 2, r: 0.4 },
    { ax: room.x - W / 2, az: room.z + D / 2, bx: room.x + W / 2, bz: room.z + D / 2, r: 0.4 },
    { ax: room.x - W / 2, az: room.z - D / 2, bx: room.x - W / 2, bz: room.z + D / 2, r: 0.4 },
    { ax: room.x + W / 2, az: room.z - D / 2, bx: room.x + W / 2, bz: room.z + D / 2, r: 0.4 },
  );
  return g;
}

/** a basketball for the 3F shooting game */
export function basketball() {
  const g = new THREE.Group();
  g.add(outline(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), toon('#ff8a3c')), 1.06));
  for (const r of [0, Math.PI / 2]) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 6, 24), INK); s.rotation.y = r; g.add(s); }
  const eq = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 6, 24), INK); eq.rotation.x = Math.PI / 2; g.add(eq);
  return g;
}

/** a sports-hall bench along its length (x): slatted plastic seat in the team colour on a steel
 *  frame with three pairs of legs, feet capped in rubber, a towel or a bottle left on some */
function benchModel(len: number, color: string, seed = 0) {
  const g = new THREE.Group(), steel = toon('#9aa3ad'), seat = toon(color);
  for (let k = 0; k < 3; k++) { const sl = new THREE.Mesh(box(len, 0.05, 0.12), seat); sl.position.set(0, 0.46, -0.14 + k * 0.14); g.add(outline(sl, 1.04)); }
  for (const z of [-0.18, 0.18]) g.add(new THREE.Mesh(box(len - 0.1, 0.04, 0.04), steel).translateY(0.42).translateZ(z));
  for (let k = 0; k < 3; k++) for (const z of [-0.18, 0.18]) {
    const x = -len / 2 + 0.25 + k * ((len - 0.5) / 2);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), steel).translateX(x).translateY(0.21).translateZ(z));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8), toon('#2b2d33')).translateX(x).translateY(0.015).translateZ(z));
  }
  if (seed % 2 === 0) { const towel = new THREE.Mesh(box(0.4, 0.04, 0.3), toon(['#ffffff', '#ffd447', '#7fc4e8'][seed % 3])); towel.position.set(len * 0.25, 0.51, 0); towel.rotation.y = 0.3; g.add(towel); }
  if (seed % 3 !== 1) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.22, 10), toon('#5bb8f0')); b.position.set(-len * 0.3, 0.6, 0.05); g.add(b); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), toon('#ffffff')).translateX(-len * 0.3).translateY(0.73).translateZ(0.05)); }
  return g;
}

/** the pool's water line and floor: the deck is y 0, the water stands a little below the coping,
 *  and the bottom slopes from the shallow end (-x, 1.2 m sign) to the deep end (+x, 1.6 m) */
const POOL_Y = -0.07, POOL_SLOPE = Math.atan2(0.5, POOL.w);
const poolBottom = (lx: number) => -1.15 - 0.5 * (lx / POOL.w + 0.5);

/** the light patterns that ripple over a pool's floor: a tiling net of bright wavy lines (where
 *  the nearest two of a scatter of points are about equally near), white on black, to add on */
function causticTexture() {
  const N = 128, G = 6, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, img = x.createImageData(N, N);
  const pts: number[][] = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) pts.push([(gx + 0.15 + rnd() * 0.7) / G, (gy + 0.15 + rnd() * 0.7) / G]);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u0 = px / N, v0 = py / N, u = u0 + 0.035 * Math.sin(2 * Math.PI * (2 * v0 + 0.3)), v = v0 + 0.035 * Math.sin(2 * Math.PI * (2 * u0)); let f1 = 9, f2 = 9; // bent, as light through a moving surface is
    for (const [qx, qy] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const d = Math.hypot(qx + ox - u, qy + oy - v); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const k = Math.max(0, 1 - (f2 - f1) / 0.04) ** 2.6 * 255, o = (py * N + px) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = k; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** a real sunken pool in the hole left in the floor: tiled walls going down, a sloping tiled
 *  floor that gets darker toward the deep end with light rippling over it, clear blue water a
 *  hand below the edge with glints moving on it, white rounded coping, an overflow grate round
 *  the deck, lane ropes floating on the water and steel ladders curving over the edge down the
 *  wall. Returns the water surface, whose `userData.tick(t)` makes it move. */
function buildPool(g: THREE.Group, px: number, pz: number) {
  const W = POOL.w, D = POOL.d;
  const tileTex = (rx: number, ry: number) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
    x.fillStyle = '#41aee3'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#5cbdeb'; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if ((a * 3 + b * 5) % 7 === 0) x.fillRect(a * 16 + 1, b * 16 + 1, 14, 14);
    x.strokeStyle = '#a9defa'; x.lineWidth = 1.5; for (let k = 0; k <= 64; k += 16) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 64); x.moveTo(0, k); x.lineTo(64, k); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  // shade by depth: a pool looks darker and bluer the deeper you look
  const shade = (geo: THREE.BufferGeometry, f: (p: THREE.Vector3) => number) => {
    const pos = geo.attributes.position, col: number[] = [], v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); const s = f(v); col.push(s * 0.92, s * 0.97, s); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo;
  };
  const depth = poolBottom(W / 2) - 0.05, hD = -depth; // walls run down past the deepest point
  const walls: [number, number, number, number, number][] = [[W, px, pz - D / 2, 0, 1], [W, px, pz + D / 2, Math.PI, 1], [D, px - W / 2, pz, Math.PI / 2, 0], [D, px + W / 2, pz, -Math.PI / 2, 0]];
  for (const [len, x, z, ry] of walls) {
    const geo = shade(new THREE.PlaneGeometry(len, hD, 1, 4).translate(0, -hD / 2, 0), (p) => 1 + Math.max(-0.4, p.y * 0.3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tileTex(len / 2, hD / 2), vertexColors: true }));
    m.position.set(x, 0, z); m.rotation.y = ry; g.add(m);
  }
  // the floor, sloping down to the deep end
  const bottomGeo = shade(new THREE.PlaneGeometry(W, D, 8, 1), (p) => 0.95 - 0.22 * (p.x / W + 0.5));
  const bottom = new THREE.Mesh(bottomGeo, new THREE.MeshBasicMaterial({ map: tileTex(W / 2, D / 2), vertexColors: true }));
  bottom.rotation.x = -Math.PI / 2; bottom.rotation.y = POOL_SLOPE; bottom.position.set(px, poolBottom(0), pz); g.add(bottom);
  // light rippling over the floor and the lower walls
  const ct = causticTexture(); ct.repeat.set(W / 3.2, D / 3.2);
  const caustM = new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  const caust = new THREE.Mesh(new THREE.PlaneGeometry(W, D), caustM); caust.rotation.copy(bottom.rotation); caust.position.set(px, poolBottom(0) + 0.006, pz); g.add(caust);
  const ct2 = ct.clone(); ct2.repeat.set(W / 4.5, D / 4.5); ct2.needsUpdate = true;
  const caust2 = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: ct2, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })); caust2.rotation.copy(bottom.rotation); caust2.position.set(px, poolBottom(0) + 0.009, pz); g.add(caust2);
  // the water: tinted, see-through, with glints sliding on the surface
  const waterGeo = new THREE.PlaneGeometry(W, D, 32, 16);
  const water = new THREE.Mesh(waterGeo, new THREE.MeshBasicMaterial({ color: 0x5cc9f0, transparent: true, opacity: 0.42, depthWrite: false }));
  water.rotation.x = -Math.PI / 2; water.position.set(px, POOL_Y, pz); water.renderOrder = 2; g.add(water);
  const gt = ct.clone(); gt.repeat.set(W / 6, D / 6); gt.needsUpdate = true;
  const glint = new THREE.Mesh(waterGeo, new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  glint.position.z = 0.004; glint.renderOrder = 3; water.add(glint);
  // white coping with a rounded nose overhanging the water, and the overflow grate behind it
  const white = toon('#ffffff'), cope = 0.34, grate = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d')!;
    x.fillStyle = '#f4f7fa'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#8aa0b2'; for (let k = 0; k < 16; k++) x.fillRect(k * 4 + 1, 3, 2, 10);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  for (const [len, x, z, ry] of walls) {
    const side = new THREE.Group(); side.position.set(x, 0, z); side.rotation.y = ry; g.add(side); // local: +z is into the pool, -z out over the deck
    const L = len + 2 * cope;
    side.add(new THREE.Mesh(box(L, 0.1, cope), white).translateY(-0.01).translateZ(-cope / 2 + 0.03));
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 10).rotateZ(Math.PI / 2), white); nose.position.set(0, -0.01, 0.03); side.add(nose);
    const gtex = grate.clone(); gtex.repeat.set(L / 0.5, 1); gtex.needsUpdate = true;
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.44, 0.22), new THREE.MeshBasicMaterial({ map: gtex })); gr.rotation.x = -Math.PI / 2; gr.position.set(0, 0.003, -cope - 0.11 + 0.03); side.add(gr);
  }
  // lane ropes: red and white floats bobbing on the water, hooked to the end walls
  const floatGeo = new THREE.SphereGeometry(0.09, 10, 8), red = toon('#e8473f'), blue = toon('#2f6fd6');
  for (const lz of [-D / 6, D / 6]) {
    for (let k = 0; k < 24; k++) { const f = new THREE.Mesh(floatGeo, k < 3 || k > 20 ? red : k % 2 ? white : blue); f.scale.set(1.5, 0.8, 0.8); f.position.set(px - W / 2 + 0.35 + k * (W - 0.7) / 23, POOL_Y + 0.03, pz + lz); g.add(f); }
    for (const s of [-1, 1]) { const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 10), toon('#c9ced6')); hook.position.set(px + s * (W / 2 - 0.02), POOL_Y + 0.08, pz + lz); hook.rotation.y = Math.PI / 2; g.add(hook); }
  }
  // two steel ladders on the near side: grab rails from the deck, over the coping, down the wall, rungs under the water
  const steel = new THREE.MeshToonMaterial({ color: '#d7dde6' });
  for (const s of [-1, 1]) {
    const lad = new THREE.Group(); lad.position.set(px + s * (W / 2 - 1.5), 0, pz - D / 2); g.add(lad);
    for (const o of [-0.28, 0.28]) {
      const path = new THREE.CatmullRomCurve3([[-0.5, 0.0], [-0.5, 0.55], [-0.42, 0.78], [-0.18, 0.86], [0.04, 0.74], [0.11, 0.45], [0.12, 0.0], [0.12, -1.0]].map(([z, y]) => new THREE.Vector3(o, y, z)));
      lad.add(new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.03, 8), steel));
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), steel); foot.position.set(o, 0.01, -0.5); lad.add(foot); // its flange on the deck
    }
    for (const y of [-0.3, -0.6, -0.9]) { const r = new THREE.Mesh(box(0.56, 0.04, 0.1), steel); r.position.set(0, y, 0.1); lad.add(r); }
  }
  let last = -1;
  water.userData.tick = (t: number) => {
    if (t - last < 1 / 30) return; last = t; // ripples at most 30 times a second
    const p = waterGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, Math.sin(x * 0.9 + t * 1.8) * 0.012 + Math.cos(y * 1.3 - t * 1.4) * 0.01 + Math.sin((x + y) * 2.1 + t * 2.6) * 0.005); }
    p.needsUpdate = true;
    ct.offset.set(t * 0.012 + Math.sin(t * 0.5) * 0.03, t * 0.008); ct2.offset.set(-t * 0.009, t * 0.011 + Math.cos(t * 0.4) * 0.03);
    gt.offset.set(t * 0.02, -t * 0.012);
  };
  return water;
}

/** what makes a floor look like a real sports hall: a steel truss and high-bay lamps under the
 *  ceiling, sound-absorbing panels and padded crash mats on the walls, a fire extinguisher and
 *  exit signs, and per sport: tiered bleachers, a scoreboard, a shuttle tube and towels, barriers
 *  and ball baskets for ping-pong, a shot clock and ball rack for basketball, lane lines, a
 *  depth marking and a starting block for the pool. */
function hallDetail(g: THREE.Group, room: Room, i: number, col: Colliders) {
  const { w: W, d: D } = room, H = 7;
  const steel = toon('#9aa3ad'), dark = toon('#3a3f4a');
  const rodT = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(o); return o; };
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (i !== 0) {
    // roof trusses across the hall, with high-bay lamps hanging under them
    for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 5) {
      rodT(V3(x, H - 0.15, -D / 2), V3(x, H - 0.15, D / 2), 0.07, steel);
      rodT(V3(x, H - 0.9, -D / 2), V3(x, H - 0.9, D / 2), 0.05, steel);
      for (let z = -D / 2; z < D / 2 - 0.1; z += 1.5) rodT(V3(x, H - 0.15, z), V3(x, H - 0.9, z + 1.5), 0.025, steel);
      for (const z of [-D / 4, D / 4]) {
        rodT(V3(x, H - 0.9, z), V3(x, H - 1.6, z), 0.015, dark);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 0.35, 16, 1, true), toon('#d9dee4', { side: THREE.DoubleSide })); shade.position.set(x, H - 1.75, z); g.add(shade);
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), new THREE.MeshBasicMaterial({ color: '#fffbe8' })); lamp.rotation.x = Math.PI / 2; lamp.position.set(x, H - 1.92, z); g.add(lamp);
      }
    }
    // sound-absorbing panels high on the front wall (the back wall has the windows and the floor's
    // name): fabric over a padded core, in an aluminium frame, held off the wall on little stand-offs
    { const fab = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!; x.fillStyle = i === 4 ? '#cfe3ee' : '#e4dccb'; x.fillRect(0, 0, 32, 32); for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(0,0,0,${0.03 + (k % 4) * 0.01})`; x.fillRect((k * 7) % 32, (k * 13) % 32, 1, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const fm = new THREE.MeshLambertMaterial({ map: fab }), frameM2 = toon('#b8c0ca');
      for (let x = -W / 2 + 5; x < W / 2 - 1.5; x += 2.6) {
        const pnl = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.2, 0.08, 2, 0.03), fm); pnl.position.set(x, 5.6, D / 2 - 0.09); g.add(pnl);
        for (const [w, h, yy] of [[2.26, 0.04, 0.62], [2.26, 0.04, -0.62]] as const) { const f = new THREE.Mesh(box(w, h, 0.1), frameM2); f.position.set(x, 5.6 + yy, D / 2 - 0.09); g.add(f); }
      } }
  }
  // a fire extinguisher in its bracket and a green exit sign over the lift side
  {
    const fe = new THREE.Group(); fe.position.set(-W / 2 + 0.25, 0, D / 2 - 4.5); g.add(fe);
    fe.add(Object.assign(new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.38, 6, 12), toon('#d8262e')), {}).translateY(0.75));
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 8), dark); valve.position.y = 1.05; fe.add(valve);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 6, 12, Math.PI * 1.2), dark); hose.position.set(0.08, 0.95, 0); hose.rotation.y = Math.PI / 2; fe.add(hose);
    const ex = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.06), new THREE.MeshBasicMaterial({ color: '#2fae5a' })); ex.position.set(-W / 2 + 6.4, 3.3, D / 2 - 0.05); g.add(ex);
    const man = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.22), new THREE.MeshBasicMaterial({ color: '#ffffff' })); man.position.set(-W / 2 + 6.7, 3.3, D / 2 - 0.09); man.rotation.y = Math.PI; g.add(man);
  }
  const bleachers = (cx: number, z: number, len: number, colA: string) => {
    // three tiers against the wall (+z side): the front row lowest and nearest the court, each row
    // higher and further back, seats facing the court with their backs toward the wall
    for (let r = 0; r < 3; r++) {
      const rz = z - 0.7 + r * 0.7, top = 0.45 * (r + 1);
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, top, 0.7), toon('#9aa3ad')); step.position.set(cx, top / 2, rz); g.add(step);
      for (let k = 0; k < Math.floor(len / 0.6); k++) {
        const sx = cx - len / 2 + 0.3 + k * 0.6, c = toon(k % 2 ? colA : '#ffffff');
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.4), c); seat.position.set(sx, top + 0.04, rz - 0.05); g.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.05), c); back.position.set(sx, top + 0.22, rz + 0.17); back.rotation.x = 0.12; g.add(back);
      }
    }
    rodT(V3(cx - len / 2, 0.45 * 3 + 0.9, z + 0.75), V3(cx + len / 2, 0.45 * 3 + 0.9, z + 0.75), 0.03, steel);
    col.segs.push({ ax: room.x + cx - len / 2, az: room.z + z, bx: room.x + cx + len / 2, bz: room.z + z, r: 1.1 });
  };
  const scoreboard = (x: number, z: number, ry: number, label: string) => {
    const sb = new THREE.Group(); sb.position.set(x, 4.6, z); sb.rotation.y = ry; g.add(sb);
    sb.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 0.15), dark));
    const c = document.createElement('canvas'); c.width = 256; c.height = 112; const x2 = c.getContext('2d')!;
    x2.fillStyle = '#111114'; x2.fillRect(0, 0, 256, 112);
    x2.font = '900 18px sans-serif'; x2.fillStyle = '#ffd447'; x2.textAlign = 'center'; x2.fillText(label, 128, 22);
    x2.font = '900 50px monospace'; x2.fillStyle = '#ff5a4f'; x2.fillText('00', 64, 84); x2.fillStyle = '#4dc3ff'; x2.fillText('00', 192, 84);
    x2.fillStyle = '#ffffff'; x2.font = '900 26px monospace'; x2.fillText(':', 128, 78);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.05), new THREE.MeshBasicMaterial({ map: t })); face.position.z = 0.08; sb.add(face);
  };
  if (i === 1) {
    // badminton: posts with a winder, bleachers for spectators, a scoreboard, shuttle tubes and towels
    // either side of the middle, leaving the lift corner (left of x = -8) clear
    bleachers(-4.9, D / 2 - 1.6, 5.4, '#5b8def'); bleachers(4.9, D / 2 - 1.6, 5.4, '#5b8def');
    scoreboard(0, -D / 2 + 0.1, 0, 'BADMINTON');
    for (const [x, z] of [[-9, -6], [-8.6, -6]] as const) { const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), toon('#f4f4f2')); tb.rotation.z = Math.PI / 2; tb.position.set(x, 0.05, z); g.add(tb); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 10), toon('#5b8def')); cap.rotation.z = Math.PI / 2; cap.position.set(x + 0.37, 0.05, z); g.add(cap); }
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), toon('#ffd447')); towel.position.set(-9, 0.02, -5); g.add(towel);
  }
  if (i === 2) {
    // ping-pong: low blue barriers boxing in each table, ball baskets, a scoreboard and a rack of paddles
    for (const tz of [-4, 3.5]) {
      for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.04), toon('#24407a')); b.position.set(k * 1.05, 0.35, tz + s * 2.6); g.add(b);
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ color: '#ffffff' })); t.position.set(k * 1.05, 0.5, tz + s * 2.62 * 1.0 + s * 0.001); t.rotation.y = s > 0 ? 0 : Math.PI; g.add(t);
      }
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.3, 14, 1, true), new THREE.MeshLambertMaterial({ color: '#d9dee4', side: THREE.DoubleSide })); basket.position.set(4.2, 0.4, tz); g.add(basket);
      for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), toon(k % 2 ? '#ffffff' : '#ff8a3c')); b.position.set(4.2 + Math.cos(k) * 0.1, 0.5, tz + Math.sin(k) * 0.1); g.add(b); }
      rodT(V3(4.2, 0, tz), V3(4.2, 0.25, tz), 0.02, steel);
    }
    scoreboard(-W / 2 + 0.1, 0, Math.PI / 2, 'TABLE TENNIS');
  }
  if (i === 3) {
    // basketball: bleachers along one side, shot clocks over each backboard, a ball rack
    bleachers(0, D / 2 - 1.3, 12, '#ff8a3c');
    for (const s of [-1, 1]) { const sc = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.6), dark); sc.position.set(s * (W / 2 - 1.6), 4.6, 0); g.add(sc); const d = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.25), new THREE.MeshBasicMaterial({ color: '#ff5a4f' })); d.rotation.y = -s * Math.PI / 2; d.position.set(s * (W / 2 - 1.66), 4.6, 0); g.add(d); }
    scoreboard(0, -D / 2 + 0.1, 0, 'HOME  ·  GUEST');
    // a two-tier ball cart in the back corner, away from the lift: each tier is two rails close
    // enough together that the balls sit in the gap between them (all in the cart's own frame)
    const rx = -W / 2 + 1.4, rz = -D / 2 + 2.5, R = 0.17, gap = 0.12, sit = Math.sqrt(R * R - gap * gap) + 0.02;
    const RV = (x: number, y: number, z: number) => V3(rx + x, y, rz + z);
    for (const y of [0.35, 0.8]) {
      for (const z of [-gap, gap]) rodT(RV(-0.72, y, z), RV(0.72, y, z), 0.02, steel);
      for (const z of [-gap, gap]) for (const x of [-0.72, 0.72]) rodT(RV(x, y, z), RV(x, y, z * 2.2), 0.015, steel);
      for (let k = 0; k < 4; k++) { const ball = basketball(); ball.scale.setScalar(R / 0.245); ball.position.copy(RV(-0.54 + k * 0.36, y + sit, 0)); ball.rotation.set(k, k * 2, 0); g.add(ball); }
    }
    for (const [x, z] of [[-0.72, -0.26], [0.72, -0.26], [-0.72, 0.26], [0.72, 0.26]]) rodT(RV(x, 0.06, z), RV(x, 1.0, z), 0.02, steel);
    for (const [x, z] of [[-0.72, -0.26], [0.72, -0.26], [-0.72, 0.26], [0.72, 0.26]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateZ(Math.PI / 2), dark); w.position.copy(RV(x, 0.05, z)); g.add(w); } // castors
    for (const z of [-0.26, 0.26]) for (const y of [0.35, 0.8]) rodT(RV(-0.72, y, z), RV(0.72, y, z), 0.012, steel);
    col.circles.push({ x: room.x - W / 2 + 1.4, z: room.z - D / 2 + 2.5, r: 0.8 });
  }
  if (i === 4) {
    // the pool: dark lane lines on the bottom with T ends, depth markings, a starting block per lane
    const lineM = new THREE.MeshBasicMaterial({ color: '#1d3f8a' });
    const px = POOL.x - room.x, pz = POOL.z - room.z;
    for (const lz of [-POOL.d / 3, 0, POOL.d / 3]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(POOL.w - 3, 0.22), lineM); l.rotation.x = -Math.PI / 2; l.rotation.y = POOL_SLOPE; l.position.set(px, poolBottom(0) + 0.012, pz + lz); g.add(l);
      for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.9), lineM); t.rotation.x = -Math.PI / 2; t.rotation.y = POOL_SLOPE; t.position.set(px + s * (POOL.w / 2 - 1.5), poolBottom(s * (POOL.w / 2 - 1.5)) + 0.014, pz + lz); g.add(t); }
    }
    for (const [dx, txt] of [[-POOL.w / 2 + 1, '1.2m'], [POOL.w / 2 - 1, '1.6m']] as const) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 48; const x2 = c.getContext('2d')!; x2.fillStyle = '#ffffff'; x2.fillRect(0, 0, 128, 48); x2.fillStyle = '#1d3f8a'; x2.font = '900 30px sans-serif'; x2.textAlign = 'center'; x2.fillText(txt, 64, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: t })); m.rotation.x = -Math.PI / 2; m.position.set(px + dx, 0.046, pz + POOL.d / 2 + 0.22); g.add(m);
    }
    for (const lz of [-POOL.d / 2.4, -POOL.d / 6, POOL.d / 6]) { // (the fourth lane has the slide coming down into it)
      const blk = new THREE.Group(); blk.position.set(px + POOL.w / 2 + 0.5, 0, pz + lz); g.add(blk);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.55), toon('#ffffff')); top.position.y = 0.72; top.rotation.z = 0.15; blk.add(top);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.4), toon('#5b8def')); ped.position.y = 0.35; blk.add(ped);
      col.circles.push({ x: room.x + px + POOL.w / 2 + 0.5, z: room.z + pz + lz, r: 0.35 });
    }
  }
}

// ---- the sports centre's paint: shared textures, so the walls look built without extra pieces ----
const gymTex = new Map<string, THREE.Texture>();
function canvasT(key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  let t = gymTex.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; gymTex.set(key, t);
  return t;
}
/** painted concrete block-work: courses of blocks in running bond, each a hair off in shade, fine mortar */
function blockWall() {
  return canvasT('block', 256, 128, (x) => {
    x.fillStyle = '#d9dde3'; x.fillRect(0, 0, 256, 128);
    for (let r = 0; r < 2; r++) for (let k = -1; k < 3; k++) {
      const bx = k * 128 + (r % 2) * 64, sh = 244 - ((k + 3 + r * 5) % 4) * 2;
      x.fillStyle = `rgb(${sh},${sh + 1},${sh + 3})`; x.fillRect(bx + 2, r * 64 + 2, 124, 60);
      x.fillStyle = 'rgba(0,0,0,0.025)'; for (let d = 0; d < 14; d++) x.fillRect(bx + 4 + ((d * 37 + k * 11) % 118), r * 64 + 6 + ((d * 23 + r * 7) % 52), 2, 2);
    }
  });
}
/** white ceramic wall tiles round the pool, with grey grout and a sheen */
function tileWall() {
  return canvasT('tile', 128, 128, (x) => {
    x.fillStyle = '#c9d3dc'; x.fillRect(0, 0, 128, 128);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      x.fillStyle = (a + b) % 5 === 0 ? '#eef6fb' : '#f8fbfd'; x.fillRect(a * 32 + 1, b * 32 + 1, 30, 30);
      x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(a * 32 + 3, b * 32 + 3, 10, 2);
    }
  });
}
/** a padded wall panel: vinyl over foam in the floor's colour, a seam every 1.2 m, a cap along the top */
function padMat(col: string, len: number) {
  const t = canvasT('pad' + col, 128, 128, (x) => {
    x.fillStyle = col; x.fillRect(0, 0, 128, 128);
    const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(0,0,0,0.12)'); g.addColorStop(0.08, 'rgba(255,255,255,0.10)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(0.92, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.16)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(0, 0, 2, 128); // the seam
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, 128, 8); x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(0, 8, 128, 2); // the cap
  }).clone();
  t.repeat.set(len / 1.2, 1); t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return toon('#ffffff', { map: t });
}
/** what you see out of the windows: sky with clouds over the sea, a far island, the glass's glare */
function windowView() {
  const t = canvasT('view', 1024, 160, (x) => {
    // one wide view across the whole row of windows (each window shows its own part of it, see
    // viewSlice): a few clouds here and there, one far island on the horizon
    const W2 = 1024;
    const sky = x.createLinearGradient(0, 0, 0, 110); sky.addColorStop(0, '#8fc9f2'); sky.addColorStop(1, '#d4ecfb'); x.fillStyle = sky; x.fillRect(0, 0, W2, 110);
    x.fillStyle = 'rgba(255,255,255,0.9)'; for (const [cx, cy, r] of [[90, 34, 14], [108, 30, 18], [128, 36, 12], [470, 50, 12], [488, 46, 16], [504, 52, 10], [820, 28, 13], [838, 25, 16]]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
    const sea = x.createLinearGradient(0, 110, 0, 160); sea.addColorStop(0, '#5fb3d9'); sea.addColorStop(1, '#3d8fc0'); x.fillStyle = sea; x.fillRect(0, 110, W2, 50);
    x.fillStyle = '#6aa06a'; x.beginPath(); x.ellipse(640, 112, 40, 7, 0, Math.PI, 0); x.fill(); // a far island on the horizon
    x.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 30; k++) x.fillRect((k * 137) % W2, 122 + (k % 4) * 8, 14, 1);
  });
  viewMat ??= new THREE.MeshBasicMaterial({ map: t });
  viewDay = t;
  return viewMat;
}
let viewMat: THREE.MeshBasicMaterial | undefined, viewDay: THREE.Texture | undefined;
/** the same view at night: a deep sky with stars and the moon over a dark sea, its path of light
 *  on the water, the far island a silhouette with a light or two, and the room's own glare */
function nightView() {
  return canvasT('viewN', 1024, 160, (x) => {
    // the same panorama at night: one moon (in one window), its path on the water under it, stars
    const W2 = 1024;
    const sky = x.createLinearGradient(0, 0, 0, 110); sky.addColorStop(0, '#0f1838'); sky.addColorStop(1, '#2a3a6a'); x.fillStyle = sky; x.fillRect(0, 0, W2, 110);
    x.fillStyle = '#ffffff'; for (let k = 0; k < 140; k++) x.fillRect((k * 61) % W2, (k * 37) % 95, k % 7 ? 1 : 2, k % 7 ? 1 : 2);
    x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(330, 30, 11, 0, Math.PI * 2); x.fill();
    const sea = x.createLinearGradient(0, 110, 0, 160); sea.addColorStop(0, '#1d2f55'); sea.addColorStop(1, '#101c38'); x.fillStyle = sea; x.fillRect(0, 110, W2, 50);
    x.fillStyle = 'rgba(255,240,200,0.55)'; for (let k = 0; k < 9; k++) x.fillRect(322 + ((k * 5) % 13) - 6, 113 + k * 5, 16 - (k % 3) * 3, 1.5); // the moon's path on the water
    x.fillStyle = '#16231c'; x.beginPath(); x.ellipse(640, 112, 40, 7, 0, Math.PI, 0); x.fill();
    x.fillStyle = '#ffd27a'; x.fillRect(628, 108, 2, 2); x.fillRect(650, 109, 2, 2);
  });
}
/** a window's own part of the view: window k of n along a wall (so the row of them shows one
 *  panorama, not the same picture in every pane) */
export function viewSlice<T extends THREE.BufferGeometry>(geo: T, k: number, n: number): T {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i) * 0.8 + 0.1) / n);
  return geo;
}
/** the view out of a window, shared by every room that has one (day or night, see gymWindowNight) */
export function outsideView() { return windowView(); }
/** day or night out of every floor's windows */
export function gymWindowNight(n: number) {
  if (!viewMat || !viewDay) return;
  const want = n > 0.5 ? nightView() : viewDay;
  if (viewMat.map !== want) { viewMat.map = want; viewMat.needsUpdate = true; }
}
/** the lobby's ceiling: lay-in acoustic tiles in a grid */
function ceilingTiles(w: number, d: number) {
  const t = canvasT('ceil', 64, 64, (x) => {
    x.fillStyle = '#f6f6f3'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(0,0,0,0.05)'; for (let k = 0; k < 90; k++) x.fillRect((k * 37) % 64, (k * 53) % 64, 1, 1);
    x.strokeStyle = '#c9ccd2'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64);
  }).clone();
  t.repeat.set(w / 1.2, d / 1.2); t.needsUpdate = true;
  return toon('#ffffff', { map: t });
}
