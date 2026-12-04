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

export function buildGym(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]): Gym {
  // ---- the building on the island ----
  const b = new THREE.Group(); b.position.set(GYM.x, 0, GYM.z); b.rotation.y = GYM_RY; scene.add(b);
  const { w: W, d: D, h: H } = GYM;
  add(b, new THREE.Mesh(box(W, H, D), toon('#eef3f8')), 1.01, true).position.y = H / 2;
  // a stripe per floor and a band of windows on each
  const windows = new THREE.MeshToonMaterial({ color: 0x9fd3f5, emissive: 0x000000 });
  const stripes = ['#ffd447', '#5b8def', '#5bd18b', '#ff8a3c', '#7ec8ff'];
  for (let f = 0; f < 5; f++) {
    const y = 0.4 + f * (H / 5);
    add(b, new THREE.Mesh(box(W + 0.1, 0.3, D + 0.1), toon(stripes[f])), 0).position.y = y + H / 5 - 0.55;
    for (let k = -2; k <= 2; k++) {
      if (f === 0 && k === 0) continue; // the entrance
      const win = new THREE.Mesh(box(2.1, 1.5, 0.1), windows); win.position.set(k * 2.8, y + 1.5, D / 2 + 0.03); b.add(win);
      const back = new THREE.Mesh(box(2.1, 1.5, 0.1), windows); back.position.set(k * 2.8, y + 1.5, -D / 2 - 0.03); b.add(back);
    }
  }
  // glass doors and a canopy
  const doors = new THREE.Mesh(box(3.2, 2.7, 0.12), new THREE.MeshToonMaterial({ color: 0xbfe8ff, emissive: 0x223344 }));
  doors.position.set(0, 1.35, D / 2 + 0.05); b.add(doors);
  const frame = new THREE.Mesh(box(0.08, 2.7, 0.14), INK); frame.position.set(0, 1.35, D / 2 + 0.08); b.add(frame);
  add(b, new THREE.Mesh(box(4.6, 0.25, 1.8), toon('#ff8a3c')), 1.03, true).position.set(0, 3.1, D / 2 + 0.9);
  const sign = label('小雞運動中心', 7.5, 1.3, '#ffffff', '#3b5bb5', 120); sign.position.set(0, H - 1.1, D / 2 + 0.06); b.add(sign);
  const floorsSign = label('1F 櫃台 · 2F 羽毛球 · 3F 桌球 · 4F 籃球 · 5F 泳池', 5.2, 0.55, '#fff6df', '#4a3426', 44); floorsSign.position.set(0, 3.55, D / 2 + 1.81); b.add(floorsSign);
  // a giant shuttlecock on the roof
  const sc = new THREE.Group(); sc.position.set(-W / 2 + 3, H, 0); b.add(sc);
  add(sc, new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#ffffff')), 1.05).rotation.x = Math.PI;
  const skirt = add(sc, new THREE.Mesh(new THREE.CylinderGeometry(2.0, 0.8, 2.6, 20, 1, true), toon('#ffffff', { side: THREE.DoubleSide })), 1.03);
  skirt.position.y = 1.3;
  add(sc, new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.3, 18), toon('#ff5a4f')), 0).position.y = 0.05;
  // a basketball on the other corner
  const ball = add(b, new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 14), toon('#ff8a3c')), 1.04); ball.position.set(W / 2 - 2.5, H + 1.1, 0);
  for (const r of [0, Math.PI / 2]) { const seam = new THREE.Mesh(new THREE.TorusGeometry(1.11, 0.04, 6, 32), INK); seam.rotation.y = r; seam.position.copy(ball.position); b.add(seam); }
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
    // rackets hanging on the back wall either side of the sign
    for (let k = 0; k < 10; k++) {
      const x = (k < 5 ? -1 : 1) * (2.8 + (k % 5) * 0.7), badminton = k < 5;
      const r = new THREE.Group(); r.position.set(x, 2.1, -D / 2 + 0.12); g.add(r);
      const head = new THREE.Mesh(badminton ? new THREE.TorusGeometry(0.22, 0.03, 6, 20) : new THREE.CircleGeometry(0.2, 18), toon(badminton ? '#5b8def' : '#e8473f'));
      head.scale.y = badminton ? 1.3 : 1; head.position.y = 0.3; r.add(head);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, badminton ? 0.6 : 0.3, 8), toon('#3b2a20')); handle.position.y = badminton ? -0.15 : 0; r.add(handle);
    }
    for (const s of [-1, 1]) {
      const bench = add(g, new THREE.Mesh(box(0.8, 0.45, 4), toon('#5b8def')), 1.03); bench.position.set(s * (W / 2 - 1.2), 0.45, 1);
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
