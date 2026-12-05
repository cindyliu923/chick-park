import * as THREE from 'three';
import { softCone } from './soft';
import { GYM, GYM_FLOORS, GYM_LENDERS, GYM_RY, HOOPS, HOOP_RIMS, POOL, SPOT_BY_ID, liftOf, type Room } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';
import { cutaway, decor } from './town';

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

export interface Gym { floors: Map<string, THREE.Group>; windows: THREE.MeshToonMaterial; update(t: number, dt: number, roomId: string | null, fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null): void }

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
  const FH = H / 5;
  const scenes = ['lobby', 'badminton', 'pingpong', 'basketball', 'pool'] as const;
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
  for (let f = 0; f < 5; f++) {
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
  const doors = new THREE.Mesh(box(3.2, 2.7, 0.12), new THREE.MeshBasicMaterial({ color: '#dff2fb', transparent: true, opacity: 0.6 }));
  doors.position.set(0, 1.35, D / 2 + 0.05); b.add(doors);
  const frame = new THREE.Mesh(box(0.08, 2.7, 0.14), INK); frame.position.set(0, 1.35, D / 2 + 0.08); b.add(frame);
  const sign = label('★ 小雞運動中心 ★', 6.4, 1.1, '#1f2d4a', '#ffd447', 100); sign.position.set(0, 4.15, D / 2 + 1.0); b.add(sign);
  add(b, new THREE.Mesh(box(6.6, 1.7, 0.12), toon('#f28b3c')), 1.02).position.set(0, 3.95, D / 2 + 0.92);
  const floorsSign = label('泳池 · 羽球 · 桌球 · 籃球', 6.4, 0.55, '#1f2d4a', '#ffffff', 52); floorsSign.position.set(0, 3.38, D / 2 + 1.0); b.add(floorsSign);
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
    const rubber = toon('#2b2b30'), saddle = toon('#3a2a24');
    [[0, '#e8478a', true], [1, '#5b8def', false], [3, '#7fbf62', true]].forEach(([k, col, basket]) => {
      const bike = new THREE.Group(); bike.position.set(-1.35 + (k as number) * 0.9 + 0.2, 0, 0.05); rack.add(bike);
      const fr = toon(col as string);
      const R = v(0, 0.33, -0.52), F = v(0, 0.33, 0.52), B = v(0, 0.3, -0.04), S = v(0, 0.76, -0.2), H = v(0, 0.8, 0.36), Hb = v(0, 0.64, 0.4);
      for (const w of [R, F]) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 8, 28), rubber); tire.rotation.y = Math.PI / 2; tire.position.copy(w); bike.add(tire);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.01, 6, 28), steel); rim.rotation.y = Math.PI / 2; rim.position.copy(w); bike.add(rim);
        for (let sp = 0; sp < 8; sp++) { const an = (sp / 8) * Math.PI; tube(bike, w.clone().add(v(0, Math.sin(an) * 0.28, Math.cos(an) * 0.28)), w.clone().add(v(0, -Math.sin(an) * 0.28, -Math.cos(an) * 0.28)), 0.004, steel); }
        tube(bike, w.clone().add(v(-0.05, 0, 0)), w.clone().add(v(0.05, 0, 0)), 0.025, steel);
      }
      tube(bike, S, B, 0.02, fr); tube(bike, B, Hb, 0.024, fr); tube(bike, S.clone().add(v(0, -0.04, 0)), H.clone().add(v(0, -0.06, 0)), 0.018, fr);
      for (const sx of [-0.05, 0.05]) { tube(bike, B, R.clone().add(v(sx, 0, 0)), 0.012, fr); tube(bike, S, R.clone().add(v(sx, 0, 0)), 0.012, fr); tube(bike, Hb, F.clone().add(v(sx, 0, 0)), 0.014, steel); }
      tube(bike, Hb, H, 0.022, fr);
      tube(bike, H, v(0, 0.92, 0.32), 0.016, steel);                        // stem
      const bar = tube(bike, v(-0.26, 0.92, 0.3), v(0.26, 0.92, 0.3), 0.014, steel); bar.rotation.x += 0;
      for (const sx of [-1, 1]) tube(bike, v(sx * 0.2, 0.92, 0.3), v(sx * 0.27, 0.92, 0.3), 0.02, rubber); // grips
      tube(bike, S, v(0, 0.86, -0.23), 0.014, steel);                        // seat post
      const seat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), saddle); seat.scale.set(0.8, 0.35, 1.5); seat.position.set(0, 0.88, -0.22); bike.add(seat);
      // crank and pedals
      tube(bike, v(-0.06, 0.3, -0.04), v(0.06, 0.3, -0.04), 0.035, steel);
      tube(bike, v(0.07, 0.3, -0.04), v(0.07, 0.17, 0.03), 0.01, steel); tube(bike, v(-0.07, 0.3, -0.04), v(-0.07, 0.43, -0.11), 0.01, steel);
      for (const [px, py, pz] of [[0.11, 0.17, 0.03], [-0.11, 0.43, -0.11]]) { const pd = new THREE.Mesh(box(0.08, 0.02, 0.05), rubber); pd.position.set(px, py, pz); bike.add(pd); }
      // a mudguard over each wheel
      for (const w of [R, F]) { const mg = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 4, 16, Math.PI * 0.55), fr); mg.rotation.y = Math.PI / 2; mg.rotation.x = w === R ? 0.15 : 1.25; mg.scale.x = 1; mg.position.copy(w); bike.add(mg); }
      if (basket) {
        const bk = new THREE.Group(); bk.position.set(0, 0.86, 0.5); bike.add(bk);
        const wire = toon('#d9dde3');
        const base = new THREE.Mesh(box(0.34, 0.015, 0.24), wire); bk.add(base);
        for (const [w, d, x, z] of [[0.34, 0.012, 0, 0.12], [0.34, 0.012, 0, -0.12], [0.012, 0.24, 0.17, 0], [0.012, 0.24, -0.17, 0]] as const) {
          const side = new THREE.Mesh(box(w, 0.2, d), new THREE.MeshLambertMaterial({ color: '#d9dde3', transparent: true, opacity: 0.55 })); side.position.set(x, 0.1, z); bk.add(side);
          const rimB = new THREE.Mesh(box(w + 0.01, 0.015, d + 0.01), wire); rimB.position.set(x, 0.2, z); bk.add(rimB);
        }
        tube(bike, v(0, 0.86, 0.38), v(0, 0.6, 0.44), 0.008, steel);
      }
    });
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
    gymdesk: { name: '熊熊櫃台', species: 'bear', color: '#e8b878', item: 'racket', lines: ['歡迎光臨！要借球拍嗎？羽毛球拍和桌球拍都有喔', '運動前記得暖身！', '2F 羽毛球、3F 桌球、4F 籃球，搭電梯就到了'] },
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
    { name: '泳衣店貓咪', species: 'cat' as const, color: '#c9ccd6', x: shop.x, z: shop.z - 2.2, lines: ['泳圈有四種顏色，要哪一個？', '小鴨泳圈最受歡迎喔', '換好了就可以下水囉～'] },
  ];
  for (const p of poolStaff) {
    const c = new Chick({ species: p.species, style: 'mochi', color: p.color, acc: 'none', name: p.name, npc: true });
    c.root.position.set(p.x, p === poolStaff[0] ? 1.6 : 0, p.z); c.root.rotation.y = p === poolStaff[0] ? Math.PI / 2 : 0; scene.add(c.root);
    col.circles.push({ x: p.x, z: p.z, r: 0.7 });
    staff.push({ floor: pf.id, chick: c, lines: p.lines, greeted: -1e9 });
  }
  GYM_FLOORS.forEach((room, i) => {
    const g = buildFloor(room, i, col);
    g.visible = false; scene.add(g); floors.set(room.id, g);
  });
  const windows = new THREE.MeshToonMaterial({ color: 0x9fd3f5, emissive: 0x000000 }); // kept for the old API
  return {
    floors, windows,
    update(t, dt, roomId, fx, camDir, me) {
      for (const [id, g] of floors) g.visible = id === roomId;
      // the pool's surface ripples
      if (poolWater && roomId === 'gym4') { const p = poolWater.geometry.attributes.position as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 0.9 + t * 2) * 0.03 + Math.cos(p.getY(k) * 1.1 + t * 1.6) * 0.03); p.needsUpdate = true; }
      // the desk keeper and the coaches say hello when you come up to them
      for (const s of staff) {
        // staff stand on floors far out over the sea: only show them on their own floor
        s.chick.root.visible = s.floor === roomId;
        if (s.floor !== roomId) continue;
        if (me && Math.hypot(me.x - s.chick.root.position.x, me.z - s.chick.root.position.z) < 4 && t - s.greeted > 40) {
          s.greeted = t; s.chick.say(s.lines[Math.floor(Math.random() * s.lines.length)]); s.chick.playEmote('wave');
        }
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
  for (let k = 0; k < 16; k++) { x.fillStyle = woods[k % woods.length]; x.fillRect(0, k * 16, 256, 16); x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(((k * 97) % 200), k * 16, 2, 16); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(W / 6, D / 6); tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(box(W + 1, 0.4, D + 1), [toon('#d9c3a0'), toon('#d9c3a0'), new THREE.MeshToonMaterial({ map: tex }), toon('#d9c3a0'), toon('#d9c3a0'), toon('#d9c3a0')]);
  floor.position.y = -0.2; floor.receiveShadow = true; g.add(floor);
  // walls with a coloured band, windows of sky and a ceiling with lights
  const wallM = toon('#f6f8fb'), band = toon(['#ffd447', '#5b8def', '#5bd18b', '#ff8a3c', '#7ec8ff'][i]);
  // walls (the camera bumps into them rather than slipping outside)
  const back = add(g, new THREE.Mesh(box(W + 1, H, 0.5), wallM)); back.position.set(0, H / 2, -D / 2 - 0.25);
  const front = add(g, new THREE.Mesh(box(W + 1, H, 0.5), wallM)); front.position.set(0, H / 2, D / 2 + 0.25);
  const sides = [-1, 1].map((s) => { const w = add(g, new THREE.Mesh(box(0.5, H, D + 1), wallM)); w.position.set(s * (W / 2 + 0.25), H / 2, 0); return w; });
  const walls = [back, front, ...sides];
  for (const w of walls) cutaway(w);
  ([[0, -D / 2, W, 0], [0, D / 2, W, Math.PI], [-W / 2, 0, D, Math.PI / 2], [W / 2, 0, D, -Math.PI / 2]] as const).forEach(([px, pz, rw, ry], k) => {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(rw, 0.6), band); st.position.set(px, 1.2, pz); st.rotation.y = ry;
    st.position.add(new THREE.Vector3(0, 0, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)); g.add(st); decor(walls[k], st);
  });
  const skyM = new THREE.MeshBasicMaterial({ color: 0xbfe6ff });
  for (let k = -2; k <= 2; k++) { const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), skyM); win.position.set(k * 4.6, 4.6, -D / 2 + 0.02); g.add(win); decor(back, win); }
  // the ceiling and lamps only show from below, so the camera can look in from above
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
  const lampM = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
  for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2 += 2) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.6), lampM); l.rotation.x = Math.PI / 2; l.position.set(a * 7, H - 0.05, b2 * 4); g.add(l); }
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
    const arrow = label(i < 4 ? '▲' : '▼', 0.32, 0.4, '#2b2f3a', '#ff5a4f', 34); arrow.position.set(1.6, 1.85, 0.06); liftG.add(arrow);
  }
  // every floor: its name high on the back wall, a water dispenser, a clock and a first-aid box
  {
    const names = ['1F 櫃台大廳', '2F 羽毛球館', '3F 桌球室', '4F 籃球場', '5F 游泳池'];
    const nm = label(names[i], 4.2, 0.9, '#ffffff', '#3b5bb5', 80); nm.position.set(0, 4.6, -D / 2 + 0.03); g.add(nm);
    const wx = W / 2 - 0.6, wz = D / 2 - 3.2;
    const disp = new THREE.Group(); disp.position.set(wx, 0, wz); disp.rotation.y = -Math.PI / 2; g.add(disp);
    disp.add(outline(new THREE.Mesh(box(0.5, 1.0, 0.45).translate(0, 0.5, 0), toon('#f4f6f8')), 1.04));
    disp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.45, 14).translate(0, 1.25, 0), new THREE.MeshBasicMaterial({ color: '#9fd8f5', transparent: true, opacity: 0.7 })));
    for (const [tx, c] of [[-0.1, '#5b8def'], [0.1, '#e8473f']] as const) disp.add(new THREE.Mesh(box(0.06, 0.08, 0.06).translate(tx, 0.78, 0.25), toon(c)));
    col.circles.push({ x: room.x + wx, z: room.z + wz, r: 0.4 });
    const clock = new THREE.Group(); clock.position.set(-W / 2 + 4, 4.2, -D / 2 + 0.06); g.add(clock);
    clock.add(outline(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 24).rotateX(Math.PI / 2), toon('#ffffff')), 1.08));
    clock.add(new THREE.Mesh(box(0.03, 0.26, 0.02).translate(0, 0.11, 0.05), INK)); clock.add(new THREE.Mesh(box(0.2, 0.03, 0.02).translate(0.08, 0, 0.05), INK));
    const aid = new THREE.Group(); aid.position.set(W / 2 - 0.06, 1.6, -D / 2 + 2.5); aid.rotation.y = -Math.PI / 2; g.add(aid);
    aid.add(new THREE.Mesh(box(0.6, 0.45, 0.14), toon('#ffffff'))); aid.add(new THREE.Mesh(box(0.08, 0.26, 0.02).translate(0, 0, 0.08), toon('#3fae5a'))); aid.add(new THREE.Mesh(box(0.26, 0.08, 0.02).translate(0, 0, 0.08), toon('#3fae5a')));
  }
  // benches along the back wall for watching (decoration on the ball floors)
  if (i === 1 || i === 2) for (const s of [-1, 1]) {
    const bench = add(g, new THREE.Mesh(box(5, 0.45, 0.8), toon('#5b8def')), 1.03); bench.position.set(s * 8, 0.45, -D / 2 + 1);
    col.circles.push({ x: room.x + s * 8 - 1.6, z: room.z - D / 2 + 1, r: 0.5 }, { x: room.x + s * 8 + 1.6, z: room.z - D / 2 + 1, r: 0.5 }, { x: room.x + s * 8, z: room.z - D / 2 + 1, r: 0.5 });
  }
  if (i === 0) {
    // the lobby: a front desk, a wall of rackets to borrow, benches and a drinks machine
    const deskZ = -D / 2 + 3.5;
    add(g, new THREE.Mesh(box(5, 1.1, 0.9), toon('#ffd447')), 1.03).position.set(0, 0.55, deskZ);
    add(g, new THREE.Mesh(box(5.2, 0.08, 1.05), toon('#fffaf0'))).position.set(0, 1.14, deskZ);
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
    // a cork notice board with posters, and direction signs to the courts
    {
      const nb = new THREE.Group(); nb.position.set(-W / 2 + 6.4, 2.3, -D / 2 + 0.06); g.add(nb);
      nb.add(outline(new THREE.Mesh(box(2.2, 1.4, 0.06), toon('#c99a6b')), 1.04));
      ['#3b5bb5', '#ff8a3c', '#5bd18b'].forEach((pc, k) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), toon(pc)); p.position.set(-0.6 + k * 0.6, 0, 0.04); nb.add(p); const w = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.12), toon('#ffffff')); w.position.set(-0.6 + k * 0.6, 0.18, 0.045); nb.add(w); });
      for (const [t, y] of [['↑ 搭電梯上樓：羽球・桌球・籃球・泳池', 3.0], ['← 出口', 2.45]] as const) { const sg = label(t, t.length > 6 ? 4.2 : 1.4, 0.42, '#3a3f4a', '#ffffff', 36); sg.rotation.y = -Math.PI / 2; sg.position.set(W / 2 - 0.05, y, D / 2 - 5); g.add(sg); }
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
      const bench = add(g, new THREE.Mesh(box(0.8, 0.45, 4), toon('#5b8def')), 1.03); bench.position.set(s * (W / 2 - 1.2), 0.23, 1);
      add(g, new THREE.Mesh(box(0.84, 0.12, 4.04), toon('#ffd447')), 1.03).position.set(s * (W / 2 - 1.2), 0.5, 1);
      col.segs.push({ ax: room.x + s * (W / 2 - 1.2), az: room.z - 1, bx: room.x + s * (W / 2 - 1.2), bz: room.z + 3, r: 0.5 });
    }
    const vm = add(g, new THREE.Mesh(box(1.4, 2.4, 0.9), toon('#ff5a4f')), 1.03); vm.position.set(W / 2 - 1.2, 1.2, -D / 2 + 1);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.3), new THREE.MeshBasicMaterial({ color: 0xdff3ff })); glass.position.set(W / 2 - 1.2, 1.5, -D / 2 + 1.46); g.add(glass);
    col.circles.push({ x: room.x + W / 2 - 1.2, z: room.z - D / 2 + 1, r: 0.9 });
    // a floor guide by the lift
    const guide = label('1F 櫃台 · 2F 羽毛球 · 3F 桌球 · 4F 籃球 · 5F 泳池', 4.2, 0.5, '#fff6df', '#4a3426', 40); guide.position.set(-W / 2 + 5.4, 2.4, D / 2 - 0.03); guide.rotation.y = Math.PI; g.add(guide);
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
      const bench = add(g, new THREE.Mesh(box(5, 0.45, 0.8), toon('#ff8a3c')), 1.03); bench.position.set(s * 5, 0.45, -D / 2 + 1);
      col.segs.push({ ax: room.x + s * 5 - 2.5, az: room.z - D / 2 + 1, bx: room.x + s * 5 + 2.5, bz: room.z - D / 2 + 1, r: 0.5 });
    }
  }
  if (i === 4) {
    // the pool: blue tiles under rippling water (you sink into it in your swim ring), lane ropes,
    // ladders, a lifeguard's tall chair, loungers, and the swim shop by the wall
    const px = POOL.x - room.x, pz = POOL.z - room.z;
    const rim = new THREE.Mesh(box(POOL.w + 1.2, 0.12, POOL.d + 1.2), toon('#ffffff')); rim.position.set(px, 0.02, pz); g.add(rim);
    const tiles = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#3fa9e0'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#7ec8ff'; x.lineWidth = 2; for (let k = 0; k <= 64; k += 16) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 64); x.moveTo(0, k); x.lineTo(64, k); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(POOL.w / 2, POOL.d / 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const basin = new THREE.Mesh(new THREE.PlaneGeometry(POOL.w, POOL.d), new THREE.MeshBasicMaterial({ map: tiles })); basin.rotation.x = -Math.PI / 2; basin.position.set(px, 0.09, pz); g.add(basin);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL.w, POOL.d, 24, 12), new THREE.MeshBasicMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.45, depthWrite: false }));
    water.rotation.x = -Math.PI / 2; water.position.set(px, 0.16, pz); g.add(water); poolWater = water;
    for (const lz of [-POOL.d / 6, POOL.d / 6]) for (let k = 0; k < 22; k++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(k % 2 ? '#ffffff' : '#e8473f')); f.scale.set(1.6, 0.8, 0.8); f.position.set(px - POOL.w / 2 + 0.5 + k * (POOL.w - 1) / 21, 0.2, pz + lz); g.add(f);
    }
    for (const s of [-1, 1]) {
      const lx = px + s * (POOL.w / 2 - 1.5), lz = pz - POOL.d / 2 - 0.1;
      for (const o of [-0.25, 0.25]) { const rail = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 12, Math.PI), toon('#d7dde6')); rail.position.set(lx + o, 0.3, lz); g.add(rail); }
    }
    // the lifeguard's chair on the near side
    const cx = px - POOL.w / 2 - 1.6, cz = pz - 1;
    for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), toon('#ffffff')); leg.position.set(cx + ox, 0.8, cz + oz); g.add(leg); }
    add(g, new THREE.Mesh(box(1.1, 0.1, 1.1), toon('#e8473f')), 1.04).position.set(cx, 1.6, cz);
    const umb = add(g, new THREE.Mesh(softCone(1.0, 0.4, 12, 1, true), toon('#ffd447', { side: THREE.DoubleSide })), 1.03); umb.position.set(cx, 3.6, cz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), INK); pole.position.set(cx, 2.7, cz); g.add(pole);
    // loungers along the far side
    for (let k = 0; k < 4; k++) {
      const lx = px - 6 + k * 4, lz = pz + POOL.d / 2 + 2.2;
      add(g, new THREE.Mesh(box(0.9, 0.18, 2.0), toon(k % 2 ? '#7ec8ff' : '#ffffff')), 1.04).position.set(lx, 0.32, lz);
      const back = add(g, new THREE.Mesh(box(0.9, 0.16, 0.8), toon(k % 2 ? '#7ec8ff' : '#ffffff')), 1.04); back.position.set(lx, 0.62, lz + 1.1); back.rotation.x = 0.9;
      col.circles.push({ x: room.x + lx, z: room.z + lz, r: 0.6 });
    }
    // the swim shop: a counter and a rack of swim rings
    const sx = SPOT_BY_ID.swimshop.x - room.x, sz = SPOT_BY_ID.swimshop.z - room.z - 1.3;
    add(g, new THREE.Mesh(box(3.2, 1.0, 0.8), toon('#7ec8ff')), 1.03).position.set(sx, 0.5, sz);
    const sign = label('泳衣店 🛟', 2.4, 0.55, '#ffffff', '#3b5bb5', 56); sign.position.set(sx, 3.0, -D / 2 + 0.03); g.add(sign);
    for (let k = 0; k < 4; k++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 10, 20), toon(['#ff8fb1', '#5b8def', '#ffd447', '#5bd18b'][k])); r.position.set(sx - 1.2 + k * 0.8, 2.0, -D / 2 + 0.2); g.add(outline(r, 1.06));
    }
    col.segs.push({ ax: room.x + sx - 1.6, az: room.z + sz, bx: room.x + sx + 1.6, bz: room.z + sz, r: 0.5 });
  }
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
