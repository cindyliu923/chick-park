import * as THREE from 'three';
import { softCone } from './soft';
import { HALL, HALL_DOOR, SPOT_BY_ID } from '../shared/constants';
import { outline, toon } from './chick';
import { FONT } from './fx';
import type { Colliders } from './world';

// The castle's great hall: checkered floor, red carpet, pillars, stained glass,
// a chandelier, portraits of the residents and a throne.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0, shadow = false): T {
  if (ol) outline(m, ol);
  m.castShadow = shadow; m.receiveShadow = true; p.add(m); return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function portrait(title: string, face: string, ear: 'round' | 'cat' | 'panda' | 'comb') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff4d6'; x.fillRect(0, 0, 256, 320);
  x.fillStyle = face; x.strokeStyle = '#4a3426'; x.lineWidth = 6;
  if (ear === 'cat') { for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 40, 110); x.lineTo(128 + s * 80, 50); x.lineTo(128 + s * 90, 130); x.fill(); x.stroke(); } }
  if (ear === 'round' || ear === 'panda') { x.fillStyle = ear === 'panda' ? '#3a3a40' : face; for (const s of [-1, 1]) { x.beginPath(); x.arc(128 + s * 62, 90, 26, 0, Math.PI * 2); x.fill(); x.stroke(); } }
  if (ear === 'comb') { x.fillStyle = '#ff5a4f'; for (const dx of [-18, 0, 18]) { x.beginPath(); x.ellipse(128 + dx, 70, 12, 26, 0, 0, Math.PI * 2); x.fill(); x.stroke(); } }
  x.fillStyle = face; x.beginPath(); x.ellipse(128, 160, 96, 82, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#2b1d14';
  for (const s of [-1, 1]) { x.beginPath(); x.arc(128 + s * 38 - 8, 150, 10, 0, Math.PI * 2); x.arc(128 + s * 38 + 8, 150, 10, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(128 + s * 38 - 18, 154); x.lineTo(128 + s * 38, 176); x.lineTo(128 + s * 38 + 18, 154); x.fill(); }
  x.fillStyle = '#ff8fa3'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(128 + s * 62, 188, 16, 10, 0, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = '#4a3426'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.fillText(title, 128, 292);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  add(g, new THREE.Mesh(box(2.0, 2.5, 0.12), toon('#e2b23c')), 1.03);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.15), new THREE.MeshBasicMaterial({ map: t })); pic.position.z = 0.07; g.add(pic);
  return g;
}

export function buildHall(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
  const g = new THREE.Group();
  const { w: W, d: D } = HALL, H = 9;
  // floor: checkered tiles
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff4d6' : '#f7d9e3'; x.fillRect(i * 64, j * 64, 64, 64); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(W / 2, D / 2); tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 0.4, D + 1), [toon('#e9d6b8'), toon('#e9d6b8'), new THREE.MeshToonMaterial({ map: tex }), toon('#e9d6b8'), toon('#e9d6b8'), toon('#e9d6b8')]);
  floor.position.y = -0.2; floor.receiveShadow = true; g.add(floor);
  // red carpet from the door to the throne
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3, D - 2), toon('#d9363e'));
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.02, 0.5); g.add(carpet);
  for (const s of [-1, 1]) { const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.18, D - 2), toon('#ffd447')); trim.rotation.x = -Math.PI / 2; trim.position.set(s * 1.4, 0.025, 0.5); g.add(trim); }
  // walls and ceiling
  const wallM = toon('#fff6e8'), trimM = toon('#ffd447');
  add(g, new THREE.Mesh(box(W + 1, H, 0.5), wallM)).position.set(0, H / 2, -D / 2 - 0.25);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.5, H, D + 1), wallM)).position.set(s * (W / 2 + 0.25), H / 2, 0);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box((W - 3.2) / 2, H, 0.5), wallM)).position.set(s * ((W - 3.2) / 4 + 1.6 + 0.5), H / 2, D / 2 + 0.25);
  add(g, new THREE.Mesh(box(3.6, H - 4, 0.5), wallM)).position.set(0, 4 + (H - 4) / 2, D / 2 + 0.25);
  const ceil = new THREE.Mesh(box(W + 1, 0.4, D + 1), toon('#ffe9f0')); ceil.position.y = H; g.add(ceil);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(box(0.3, 0.3, D), trimM)).position.set(s * (W / 2 - 0.05), H - 0.4, 0);
  // the doorway out, with a glowing arch
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4), new THREE.MeshBasicMaterial({ color: 0xbfe8ff }));
  door.position.set(0, 2, D / 2 + 0.01); door.rotation.y = Math.PI; g.add(door);
  const arch = add(g, new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.18, 8, 24, Math.PI), trimM)); arch.position.set(0, 4, D / 2 - 0.05);
  // pillars
  const pillarM = toon('#fff4d6');
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -D / 2 + 5 + i * 6;
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, H, 16), pillarM), 1.03).position.set(s * 5.5, H / 2, z);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 16), trimM)).position.set(s * 5.5, H - 0.6, z);
    col.circles.push({ x: HALL.x + s * 5.5, z: HALL.z + z, r: 0.55 });
  }
  // stained-glass windows along the side walls
  const glassCols = ['#ff9bb8', '#9fd8ff', '#ffe066', '#bfe3a8', '#d9c7ff'];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const win = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.0), new THREE.MeshBasicMaterial({ color: glassCols[(i + k) % 5] }));
      pane.position.set((k % 2) * 0.64 - 0.32, Math.floor(k / 2) * 1.04 - 1.04, 0); win.add(pane);
    }
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.64, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: glassCols[(i + 2) % 5] })); top.position.y = 1.56; win.add(top);
    win.position.set(s * (W / 2 - 0.02), 5, -D / 2 + 5 + i * 6 + 3); win.rotation.y = -s * Math.PI / 2;
    g.add(win);
  }
  // portraits of the residents on the back wall
  const pics: [string, string, 'round' | 'cat' | 'panda' | 'comb', number][] = [
    ['小雞站長', '#ffe066', 'comb', -7.5], ['熊熊阿姨', '#e8b878', 'round', -4.6], ['貓熊爺爺', '#ffffff', 'panda', 4.6], ['貓咪按摩師', '#c9ccd6', 'cat', 7.5],
  ];
  for (const [t, f, e, px] of pics) { const p = portrait(t, f, e); p.position.set(px, 4.2, -D / 2 + 0.1); g.add(p); }
  // banners with a chick emblem
  for (const s of [-1, 1]) {
    const b = add(g, new THREE.Mesh(box(1.6, 3.6, 0.06), toon('#d9363e'))); b.position.set(s * 2.4, 5.8, -D / 2 + 0.1);
    const em = add(g, new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), toon('#ffe066'))); em.position.set(s * 2.4, 6.2, -D / 2 + 0.15);
  }
  // throne on a little dais
  const sp = SPOT_BY_ID.throne;
  const lx = sp.x - HALL.x, lz = sp.z - HALL.z;
  add(g, new THREE.Mesh(box(5, 0.3, 3.2), toon('#d9363e')), 1.02).position.set(lx, 0.15, lz - 0.3);
  const gold = toon('#ffd447'), velvet = toon('#ff7aa8');
  add(g, new THREE.Mesh(box(1.8, 0.5, 1.4), gold), 1.04).position.set(lx, 0.55, lz - 0.1);
  add(g, new THREE.Mesh(box(1.5, 0.2, 1.2), velvet)).position.set(lx, 0.85, lz - 0.05);
  add(g, new THREE.Mesh(box(1.8, 2.6, 0.3), gold), 1.04).position.set(lx, 1.9, lz - 0.85);
  add(g, new THREE.Mesh(box(1.4, 2.0, 0.1), velvet)).position.set(lx, 2.0, lz - 0.68);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), gold), 1.08).position.set(lx + s * 0.8, 3.35, lz - 0.85);
  const crown = add(g, new THREE.Mesh(softCone(0.35, 0.5, 5), gold), 1.08); crown.position.set(lx, 3.45, lz - 0.85);
  // chandelier
  const ch = new THREE.Group();
  add(ch, new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.1, 8, 32), gold)).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const candle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1b8 }));
    candle.position.set(Math.cos(a) * 1.6, 0.25, Math.sin(a) * 1.6); ch.add(candle);
    glow.push(new THREE.Vector3(HALL.x + Math.cos(a) * 1.6, 6.25, HALL.z + Math.sin(a) * 1.6));
  }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 6), gold); chain.position.y = 1.5; ch.add(chain);
  ch.position.y = 6; g.add(ch);

  g.position.set(HALL.x, 0, HALL.z);
  g.visible = false; // only drawn while you are inside (it sits out over the sea)
  scene.add(g);

  // walls you bump into (with the doorway gap)
  const L = HALL.x - W / 2, R = HALL.x + W / 2, F = HALL.z + D / 2, B = HALL.z - D / 2;
  col.segs.push({ ax: L, az: B, bx: R, bz: B, r: 0.3 }, { ax: L, az: B, bx: L, bz: F, r: 0.3 }, { ax: R, az: B, bx: R, bz: F, r: 0.3 });
  col.segs.push({ ax: L, az: F, bx: HALL.x - 1.7, bz: F, r: 0.3 }, { ax: HALL.x + 1.7, az: F, bx: R, bz: F, r: 0.3 });
  col.segs.push({ ax: HALL.x - 1.6, az: F + 0.3, bx: HALL.x + 1.6, bz: F + 0.3, r: 0.3 }); // the doorway itself (leave by the door button)
  col.segs.push({ ax: sp.x - 2.4, az: sp.z - 1.6, bx: sp.x + 2.4, bz: sp.z - 1.6, r: 0.4 }); // behind the throne
  void HALL_DOOR;
  return g;
}
