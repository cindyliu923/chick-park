import * as THREE from 'three';
import { TRAM, TRAM_STATIONS, tramNext, tramPoint } from '../shared/constants';
import { INK, outline, toon } from './chick';
import type { FX } from './fx';
import { FONT } from './fx';
import type { Colliders } from './world';

// 啾啾小電車: a chick-faced engine pulling two open cars round the island.

function add<T extends THREE.Mesh>(p: THREE.Object3D, m: T, ol = 0): T {
  if (ol) outline(m, ol);
  m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}

function wheels(g: THREE.Object3D) {
  for (const z of [-1.2, 1.2]) for (const x of [-0.8, 0.8]) {
    const w = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 16), INK));
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.32, z);
  }
}

function engine() {
  const g = new THREE.Group();
  const yellow = toon('#ffe066');
  wheels(g);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 3.6), toon('#5b8def')), 1.04).position.y = 0.65;
  const boiler = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.0, 20), yellow), 1.04);
  boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 1.45, 0.5);
  const face = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), yellow), 1.04);
  face.rotation.x = Math.PI / 2; face.position.set(0, 1.45, 1.5);
  // the chick face on the front
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), INK); eye.position.set(s * 0.32, 1.65, 2.25); g.add(eye);
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), new THREE.MeshBasicMaterial({ color: 0xff8fa3 }));
    blush.position.set(s * 0.55, 1.35, 2.18); blush.rotation.y = s * 0.5; g.add(blush);
  }
  const beak = add(g, new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 12), toon('#ff8a3d')), 1.1);
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.4, 2.4);
  for (const [z, h, r] of [[0.15, 0.5, 0.25], [0, 0.62, 0], [-0.15, 0.45, -0.25]]) {
    const c = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), toon('#ff5a4f')), 1.1);
    c.scale.y = h / 0.3; c.position.set(0, 2.35 + h / 4, 1.2 + z); c.rotation.x = r;
  }
  const cab = add(g, new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.2), toon('#ff9bb8')), 1.04); cab.position.set(0, 1.6, -1.0);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.15, 1.4), toon('#fffaf0')), 1.04).position.set(0, 2.45, -1.0);
  const chimney = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.6, 12), toon('#e8473f')), 1.08);
  chimney.position.set(0, 2.45, 0.6);
  g.userData.chimney = chimney;
  return g;
}

function car(color: string) {
  const g = new THREE.Group();
  wheels(g);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 3.8), toon('#5b8def')), 1.04).position.y = 0.65;
  const c = toon(color);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 3.8), c), 1.04).position.set(s * 0.95, 1.05, 0);
  for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.15), c), 1.04).position.set(0, 1.05, s * 1.85);
  for (const z of [-1.15, 0, 1.15]) add(g, new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.15, 0.6), toon('#fffaf0'))).position.set(0, 0.82, z - 0.15);
  // a striped canopy on poles
  for (const [x, z] of [[-0.9, -1.7], [0.9, -1.7], [-0.9, 1.7], [0.9, 1.7]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), toon('#ffd447')); pole.position.set(x, 1.75, z); g.add(pole);
  }
  for (let i = 0; i < 5; i++) {
    const st = add(g, new THREE.Mesh(new THREE.BoxGeometry(2.1 / 5, 0.08, 3.9), i % 2 ? toon('#ffffff') : c));
    st.position.set(-1.05 + (i + 0.5) * (2.1 / 5), 2.72, 0);
  }
  return g;
}

function stationSign(name: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3fae5a'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#ffffff'; x.lineWidth = 10; x.strokeRect(8, 8, 496, 144);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 40px ${FONT}`; x.fillText('啾啾小電車', 256, 46);
  x.font = `900 64px ${FONT}`; x.fillText(name, 256, 108);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: t }), side = toon('#3fae5a');
  return new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 0.08), [side, side, side, side, m, m]);
}

export interface Tram { update(now: number, dt: number, fx: FX): void }

const boards: { k: number; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; last: string }[] = [];
const hhmmss = (s: number) => new Date(s * 1000).toLocaleTimeString('zh-TW', { hour12: false });

function drawBoard(b: (typeof boards)[number], now: number) {
  const next = tramNext(b.k, now), wait = Math.ceil(next - now);
  const head = wait <= 0 ? '電車停靠中！快上車' : `下一班 ${wait} 秒後到`;
  const times = [0, 1, 2].map((i) => hhmmss(tramNext(b.k, now) + i * TRAM.period + (wait <= 0 && i === 0 ? 0 : 0)));
  const key = head + times[0];
  if (key === b.last) return;
  b.last = key;
  const x = b.canvas.getContext('2d')!;
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 512, 384);
  x.fillStyle = '#3fae5a'; x.fillRect(0, 0, 512, 80);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 44px ${FONT}`;
  x.fillText(`${TRAM_STATIONS[b.k].name}・時刻表`, 256, 42);
  x.fillStyle = wait <= 0 ? '#e8473f' : '#4a3426'; x.font = `900 50px ${FONT}`; x.fillText(head, 256, 135);
  x.fillStyle = '#4a3426'; x.font = `700 34px ${FONT}`;
  times.forEach((tm, i) => x.fillText(`${i === 0 ? '本班' : '下一班'}　${tm}`, 256, 210 + i * 52));
  x.fillStyle = '#8a7466'; x.font = `700 24px ${FONT}`; x.fillText(`每 ${TRAM.period / 60} 分鐘一班・停靠 ${TRAM.dwell} 秒`, 256, 360);
  b.tex.needsUpdate = true;
}

/** seconds until the tram stands at this station (0 if it is there now) */
export function tramWait(stationId: string, now: number) {
  const k = TRAM_STATIONS.findIndex((s) => s.id === stationId);
  return k < 0 ? Infinity : Math.max(0, Math.ceil(tramNext(k, now) - now));
}

export function buildTram(scene: THREE.Scene, col: Colliders): Tram {
  // rails and sleepers
  const railM = toon('#6f7784');
  // a bed of gravel under the track
  const gravel = new THREE.TextureLoader().load('/scenery/tex-gravel.webp');
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping; gravel.colorSpace = THREE.SRGBColorSpace;
  const bedGeo = new THREE.RingGeometry(TRAM.r - 1.35, TRAM.r + 1.35, 400, 1);
  { // map u along the ring and v across it, so the gravel isn't stretched
    const p = bedGeo.attributes.position as THREE.BufferAttribute, uv = bedGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, (Math.atan2(y, x) / (Math.PI * 2)) * (Math.PI * 2 * TRAM.r / 2.7), (Math.hypot(x, y) - TRAM.r + 1.35) / 2.7); }
  }
  const bed = new THREE.Mesh(bedGeo, new THREE.MeshLambertMaterial({ map: gravel }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = 0.018; bed.receiveShadow = true; scene.add(bed);
  for (const off of [-0.65, 0.65]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(TRAM.r + off, 0.06, 4, 400), railM);
    rail.rotation.x = Math.PI / 2; rail.position.y = 0.1; scene.add(rail);
  }
  const n = Math.round((Math.PI * 2 * TRAM.r) / 0.7);
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.1, 0.3), toon('#8a5f3c'), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    q.setFromAxisAngle(up, a);
    sleepers.setMatrixAt(i, m4.compose(new THREE.Vector3(Math.sin(a) * TRAM.r, 0.05, Math.cos(a) * TRAM.r), q, one));
  }
  sleepers.receiveShadow = true; scene.add(sleepers);

  // stations: a platform on the island side, a sign and a bench
  for (const st of TRAM_STATIONS) {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.BoxGeometry(7, 0.22, 2.2), toon('#e6dccd')), 1.02).position.set(0, 0.11, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(7, 0.06, 0.25), toon('#ffd447'))).position.set(0, 0.25, 0.95);
    const sign = stationSign(st.name); sign.position.set(-2.2, 2.2, -0.6); g.add(sign);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 8), toon('#5b6f8a'))).position.set(-2.2 + s * 1.05, 1.0, -0.6);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.5), toon('#c08d58')), 1.06).position.set(2.0, 0.55, -0.6);
    // timetable board, redrawn every second
    const tc = document.createElement('canvas'); tc.width = 512; tc.height = 384;
    const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: tt }));
    board.position.set(0.3, 1.5, -0.62); board.rotation.y = Math.PI; g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 0.05), toon('#3fae5a')); back.position.set(0.3, 1.5, -0.58); g.add(back);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), toon('#5b6f8a'))).position.set(0.3, 0.45, -0.58);
    boards.push({ k: TRAM_STATIONS.indexOf(st), canvas: tc, tex: tt, last: '' });
    // platform runs along the track: local x is the direction of travel, +z faces the rails
    g.position.set(st.x, 0, st.z); g.rotation.y = st.a;
    scene.add(g);
    const c = Math.cos(st.a), s = Math.sin(st.a);
    const at = (lx: number, lz: number) => ({ x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c });
    for (const lx of [-3.25, -1.15]) { const p = at(lx, -0.6); col.circles.push({ x: p.x, z: p.z, r: 0.2 }); }
    const b = at(2.0, -0.6); col.circles.push({ x: b.x, z: b.z, r: 0.5 });
  }

  // the train
  const cars = [engine(), car('#ff9bb8'), car('#7ec8ff')];
  for (const c of cars) scene.add(c);
  let puff = 0;
  return {
    update(now: number, dt: number, fx: FX) {
      for (const b of boards) drawBoard(b, now);
      cars.forEach((c, k) => {
        const p = tramPoint(now, k);
        c.position.set(p.x, 0, p.z); c.rotation.y = p.ry;
      });
      // smoke puffs while moving
      const moving = Math.abs(tramPoint(now + 0.2, 0).x - tramPoint(now, 0).x) + Math.abs(tramPoint(now + 0.2, 0).z - tramPoint(now, 0).z) > 0.05;
      puff += dt;
      if (moving && puff > 0.45) {
        puff = 0;
        const ch = cars[0].userData.chimney as THREE.Object3D;
        fx.spawn('●', '#ffffff', ch.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, 1.2, 0), 1.4, 0.7);
      }
    },
  };
}
