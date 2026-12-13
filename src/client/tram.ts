import * as THREE from 'three';
import { markDynamic, mergeGroup } from './bake';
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

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); g.add(o); return o;
}
const iron = () => toon('#2b2d33'), brass = () => new THREE.MeshPhongMaterial({ color: '#d8a74a', shininess: 90, specular: '#fff0c0' });

/** a spoked iron wheel with a flange, standing on the rail (local x across the track) */
function wheel(g: THREE.Object3D, x: number, z: number, r: number) {
  const w = new THREE.Group(); w.position.set(x, r, z); g.add(w);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.03, 0.04, 6, 20), iron()); rim.rotation.y = Math.PI / 2; w.add(rim);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.03, 20), iron()); flange.rotation.z = Math.PI / 2; flange.position.x = -Math.sign(x) * 0.05; w.add(flange);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12), toon('#e8473f')); hub.rotation.z = Math.PI / 2; w.add(hub);
  for (let k = 0; k < 8; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, r * 2 - 0.08, 0.03), toon('#e8473f')); sp.rotation.x = (k / 8) * Math.PI; w.add(sp); }
  return w;
}
/** sprung buffers and a coupling hook on one end */
function buffers(g: THREE.Object3D, z: number, y: number) {
  const s = Math.sign(z);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.26, 0.12), toon('#e8473f')); beam.position.set(0, y, z); g.add(beam);
  for (const x of [-0.6, 0.6]) {
    rod(g, V3(x, y, z), V3(x, y, z + s * 0.22), 0.05, iron());
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14), toon('#c9ced6')); pad.rotation.x = Math.PI / 2; pad.position.set(x, y, z + s * 0.24); g.add(pad);
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 10), iron()); hook.position.set(0, y, z + s * 0.18); g.add(hook);
}

/** the chick engine: a little tank engine painted yellow, with the chick's face on the smokebox door */
function engine() {
  const g = new THREE.Group();
  const yellow = toon('#ffd94a'), red = toon('#e8473f'), blue = toon('#3b5bb5'), cream = toon('#fff6df');
  // frame and running boards
  add(g, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 3.9), blue)).position.set(0, 0.62, 0);
  for (const sx of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 3.5), toon('#2b2d33'))).position.set(sx * 0.88, 0.8, 0.1);
  // three pairs of driving wheels with a coupling rod down each side
  for (const z of [-1.1, 0, 1.1]) for (const sx of [-1, 1]) wheel(g, sx * 0.65, z, 0.4);
  for (const sx of [-1, 1]) {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 2.35), toon('#c9ced6'))).position.set(sx * 0.79, 0.32, 0);
    const piston = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 14), iron())); piston.rotation.x = Math.PI / 2; piston.position.set(sx * 0.78, 0.55, 1.65);
  }
  // the boiler: a long barrel with brass bands, a steam dome and a sand dome on top
  const boiler = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 2.2, 24), yellow)); boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 1.42, 0.65);
  for (const z of [-0.3, 0.35, 1.0, 1.6]) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.025, 6, 28), brass()); band.position.set(0, 1.42, z); g.add(band); }
  const dome = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.3, 16), yellow)); dome.position.set(0, 2.15, 0.45);
  const domeTop = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass())); domeTop.position.set(0, 2.3, 0.45);
  const sand = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), yellow)); sand.position.set(0, 2.05, -0.15); sand.scale.y = 0.8;
  const whistle = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.25, 8), brass())); whistle.position.set(0.25, 2.2, -0.45);
  // the smokebox at the front with its round door: that's the chick's face
  const box = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.45, 24), toon('#ffcf33'))); box.rotation.x = Math.PI / 2; box.position.set(0, 1.42, 1.95);
  const door = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), yellow)); door.rotation.x = Math.PI / 2; door.position.set(0, 1.42, 2.17); door.scale.y = 0.35;
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), INK); eye.position.set(s * 0.24, 1.6, 2.38); g.add(eye);
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshBasicMaterial({ color: 0xff8fa3 })); blush.position.set(s * 0.4, 1.35, 2.33); blush.rotation.y = s * 0.45; g.add(blush);
    // brass lamps either side of the smokebox
    const lamp = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 12), brass())); lamp.position.set(s * 0.55, 0.92, 2.1);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshBasicMaterial({ color: '#fff4cc' })); glass.position.set(s * 0.55, 0.92, 2.2); g.add(glass);
  }
  const beak = add(g, new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 12), toon('#ff8a3d'))); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.42, 2.5);
  // the chimney: a tall stack with a flared cap, and a red comb of feathers behind it
  const stack = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.6, 16), iron())); stack.position.set(0, 2.35, 1.75);
  const cap = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.16, 16), iron())); cap.position.set(0, 2.72, 1.75);
  for (const [z, h] of [[1.35, 0.32], [1.15, 0.4], [0.95, 0.28]] as const) { const c = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), red)); c.scale.y = h / 0.22; c.position.set(0, 2.1 + h * 0.3, z); }
  // a cowcatcher below the buffers
  for (let k = -3; k <= 3; k++) rod(g, V3(k * 0.12, 0.52, 2.25), V3(k * 0.08, 0.1, 2.62), 0.02, red);
  // side tanks along the boiler
  for (const sx of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 1.9), yellow)).position.set(sx * 0.68, 1.15, 0.55);
  // the cab: walls with round spectacle windows, a roof that overhangs, and the driver's controls inside
  const cabZ = -1.0;
  for (const sx of [-1, 1]) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 1.3), red)).position.set(sx * 0.82, 1.45, cabZ);
  const front = add(g, new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.3, 0.08), red)); front.position.set(0, 1.45, cabZ + 0.65);
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: '#cfeeff' })); w.position.set(sx * 0.45, 1.75, cabZ + 0.695); g.add(w); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16), brass()); rim.position.copy(w.position); g.add(rim); }
  add(g, new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.55, 0.08), red)).position.set(0, 1.08, cabZ - 0.65);
  const roof = add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.6, 24, 1, false, -0.6, 1.2), cream)); roof.rotation.set(Math.PI / 2, 0, Math.PI / 2); roof.position.set(0, 0.68, cabZ); roof.scale.set(1, 1, 0.9);
  const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), toon('#ffffff')); gauge.position.set(-0.2, 1.65, cabZ + 0.6); gauge.rotation.y = Math.PI; g.add(gauge);
  rod(g, V3(0.2, 1.0, cabZ + 0.5), V3(0.25, 1.45, cabZ + 0.35), 0.025, brass());
  buffers(g, 2.15, 0.62); buffers(g, -1.95, 0.62);
  g.userData.chimney = cap;
  return g;
}

/** an open excursion car: panelled sides, slatted benches facing each other, end platforms with
 *  railings, a roof on turned posts with a striped canopy, on two bogies */
function car(color: string) {
  const g = new THREE.Group();
  const c = toon(color), wood = toon('#b07a4a'), cream = toon('#fff6df'), white = toon('#ffffff');
  // bogies: a frame with two axles at each end
  for (const z of [-1.3, 1.3]) {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 1.0), iron())).position.set(0, 0.42, z);
    for (const dz of [-0.33, 0.33]) for (const sx of [-1, 1]) wheel(g, sx * 0.65, z + dz, 0.3);
    for (const sx of [-1, 1]) { const spring = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.7), toon('#5d636c'))); spring.position.set(sx * 0.76, 0.5, z); }
  }
  // underframe and floor
  add(g, new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 4.0), toon('#3b5bb5'))).position.set(0, 0.62, 0);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.05, 4.04), wood)).position.set(0, 0.75, 0);
  // waist-high panelled sides (you board from the end platforms)
  for (const sx of [-1, 1]) for (const [z0, z1] of [[-1.6, 1.6]]) {
    const len = z1 - z0, zc = (z0 + z1) / 2;
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.55, len), c)).position.set(sx * 0.9, 1.05, zc);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, len + 0.02), cream)).position.set(sx * 0.9, 1.34, zc);
    for (let k = 0; k < 2; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.32, len / 2 - 0.12), toon('#' + new THREE.Color(color).multiplyScalar(0.85).getHexString()))).position.set(sx * 0.94, 1.03, z0 + len * (k + 0.5) / 2);
  }
  // three benches facing forward, where the passengers sit: slatted seats and backs on iron legs
  for (const z of [-1.15, 0, 1.15]) {
    for (let k = 0; k < 3; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.03, 0.1), wood)).position.set(0, 0.96, z + 0.12 - k * 0.12);
    for (let k = 0; k < 3; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.025), wood)).position.set(0, 1.08 + k * 0.13, z - 0.27 - k * 0.02);
    for (const sx of [-0.75, 0.75]) { add(g, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.34), iron())).position.set(sx, 0.85, z); add(g, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.04), iron())).position.set(sx, 1.15, z - 0.28); }
  }
  // end platforms with railings
  for (const s of [-1, 1]) {
    const z = s * 1.85;
    rod(g, V3(-0.85, 1.3, z), V3(0.85, 1.3, z), 0.025, iron());
    for (let k = -4; k <= 4; k++) rod(g, V3(k * 0.2, 0.78, z), V3(k * 0.2, 1.3, z), 0.012, iron());
  }
  // corner posts, a curved roof and a striped valance round it
  for (const [x, z] of [[-0.88, -1.9], [0.88, -1.9], [-0.88, 1.9], [0.88, 1.9], [-0.88, 0], [0.88, 0]]) {
    const pole = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.95, 10), toon('#ffd447'))); pole.position.set(x, 1.75, z);
    for (const y of [1.0, 2.6]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), toon('#ffd447')); k.position.set(x, y, z); g.add(k); }
  }
  const roof = add(g, new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 4.2, 28, 1, true, -0.47, 0.94), cream)); roof.rotation.set(Math.PI / 2, 0, Math.PI / 2); roof.position.set(0, 0.62, 0); roof.material = toon('#fff6df', { side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) for (const sx of [-1, 1]) {
    const v = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 4.2 / 14), i % 2 ? white : c)); v.position.set(sx * 0.98, 2.62, -2.1 + (i + 0.5) * (4.2 / 14));
  }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const v = add(g, new THREE.Mesh(new THREE.BoxGeometry(2.0 / 7, 0.16, 0.05), i % 2 ? white : c)); v.position.set(-1.0 + (i + 0.5) * (2.0 / 7), 2.62, s * 2.1);
  }
  buffers(g, 2.05, 0.62); buffers(g, -2.05, 0.62);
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

  // stations: a raised platform with a stone edge and a yellow tactile strip, a canopy on posts
  // with the station name hanging under it, benches, a clock, a lamp and a bin
  for (const st of TRAM_STATIONS) {
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ map: (() => { const t = new THREE.TextureLoader().load('/scenery/tex-sidewalk.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1.2); t.colorSpace = THREE.SRGBColorSpace; return t; })(), color: '#efe8dc' });
    add(g, new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 2.4), stone)).position.set(0, 0.06, -0.1);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.14, 0.3), toon('#cfc8bc'))).position.set(0, 0.07, 1.05);      // edge stones
    const tactile = add(g, new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.015, 0.3), toon('#ffd447'))); tactile.position.set(0, 0.13, 0.72);
    for (let k = 0; k < 36; k++) add(g, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.26), toon('#e6b82e'))).position.set(-3.5 + k * 0.2, 0.14, 0.72);
    // the canopy: four posts, beams, and a gently sloping roof with a fascia
    const post = toon('#3f6f5a');
    for (const x of [-3.2, 3.2]) for (const z of [-0.9, 0.35]) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.7, 12), post)).position.set(x, 1.4, z);
      add(g, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.24), post)).position.set(x, 0.17, z);
    }
    for (const z of [-0.9, 0.35]) add(g, new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 0.12), post)).position.set(0, 2.72, z);
    const roof = add(g, new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 2.6), toon('#e9e2d2'))); roof.position.set(0, 2.88, -0.25); roof.rotation.x = -0.08;
    add(g, new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.22, 0.06), toon('#3f6f5a'))).position.set(0, 2.86, 1.06);
    const sign = stationSign(st.name); sign.position.set(-1.6, 2.4, 0.35); g.add(sign);
    for (const s2 of [-1, 1]) rod(g, V3(-1.6 + s2 * 0.9, 2.78, 0.35), V3(-1.6 + s2 * 0.9, 2.66, 0.35), 0.015, iron());
    // a clock hanging from the beam
    const clk = new THREE.Group(); clk.position.set(1.9, 2.4, 0.35); g.add(clk);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 20), toon('#ffffff')); face.rotation.x = Math.PI / 2; clk.add(face);
    const rimC = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 20), iron()); clk.add(rimC);
    for (const sz of [-1, 1]) { const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.005), INK); h1.position.set(0.03, 0.04, sz * 0.045); h1.rotation.z = -0.6; clk.add(h1); const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.18, 0.005), INK); h2.position.set(-0.04, 0.06, sz * 0.045); h2.rotation.z = 0.5; clk.add(h2); }
    rod(g, V3(1.9, 2.66, 0.35), V3(1.9, 2.64 - 0.0, 0.35), 0.02, iron());
    rod(g, V3(1.9, 2.66, 0.35), V3(1.9, 2.5, 0.35), 0.015, iron());
    // a bench with a slatted seat and back on iron legs
    const bench = new THREE.Group(); bench.position.set(2.0, 0.12, -0.6); g.add(bench);
    for (let k = 0; k < 3; k++) add(bench, new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 0.12), toon('#b07a4a'))).position.set(0, 0.43, -0.15 + k * 0.14);
    for (let k = 0; k < 2; k++) add(bench, new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.03), toon('#b07a4a'))).position.set(0, 0.62 + k * 0.16, -0.26);
    for (const x of [-0.8, 0.8]) { add(bench, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.43, 0.42), iron())).position.set(x, 0.21, -0.02); add(bench, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.05), iron())).position.set(x, 0.65, -0.27); }
    // a lamp post and a bin at the ends
    const lp = new THREE.Group(); lp.position.set(3.4, 0.12, -1.05); g.add(lp);
    rod(lp, V3(0, 0, 0), V3(0, 2.3, 0), 0.05, post);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), new THREE.MeshBasicMaterial({ color: '#fff1cf' })); lantern.position.y = 2.45; lp.add(lantern);
    const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), post); lcap.rotation.y = Math.PI / 4; lcap.position.y = 2.67; lp.add(lcap);
    const bin = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.7, 14), post)); bin.position.set(-3.4, 0.47, -0.95);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 14), iron())).position.set(-3.4, 0.83, -0.95);
    // timetable board, redrawn every second
    const tc = document.createElement('canvas'); tc.width = 512; tc.height = 384;
    const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: tt }));
    board.position.set(0.3, 1.5, -0.62); board.rotation.y = Math.PI; g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 0.05), toon('#3f6f5a')); back.position.set(0.3, 1.5, -0.58); g.add(back);
    for (const sx of [-0.7, 0.7]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), toon('#3f6f5a'))).position.set(0.3 + sx, 0.5, -0.58);
    boards.push({ k: TRAM_STATIONS.indexOf(st), canvas: tc, tex: tt, last: '' });
    // platform runs along the track: local x is the direction of travel, +z faces the rails
    g.position.set(st.x, 0, st.z); g.rotation.y = st.a;
    scene.add(g);
    const c = Math.cos(st.a), s = Math.sin(st.a);
    const at = (lx: number, lz: number) => ({ x: st.x + lx * c + lz * s, z: st.z - lx * s + lz * c });
    for (const lx of [-3.2, 3.2]) for (const lz of [-0.9, 0.35]) { const p = at(lx, lz); col.circles.push({ x: p.x, z: p.z, r: 0.15 }); }
    for (const bx of [1.5, 2.5]) { const b = at(bx, -0.6); col.circles.push({ x: b.x, z: b.z, r: 0.4 }); }
    { const a = at(-0.55, -0.58), b = at(1.15, -0.58); col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.12 }); } // the timetable board
    for (const [lx, lz] of [[3.4, -1.05], [-3.4, -0.95]]) { const p = at(lx, lz); col.circles.push({ x: p.x, z: p.z, r: 0.25 }); }
  }

  // the train
  const cars = [engine(), car('#ff9bb8'), car('#7ec8ff')];
  for (const c of cars) { scene.add(mergeGroup(c)); markDynamic(c); }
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
