import * as THREE from 'three';
import { BOX_BAGS, BOX_RING, type Room } from '../shared/constants';
import { toon } from './chick';
import { FONT } from './fx';
import type { Colliders } from './world';

// 6F 拳擊館: a raised ring with corner posts, padded turnbuckles and three ropes a side, steps up
// to it; heavy bags hanging from a steel beam on chains (they swing when someone hits them);
// a speed bag, a rack of gloves, a wall of mirrors, jump ropes on hooks, rubber mats, and a
// round timer that lights up for three minutes on, one minute off.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function text(t: string, w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.round(c.height * 0.62)}px ${FONT}`;
  x.fillText(t, c.width / 2, c.height / 2 + 2, c.width - 16);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx }));
}

/** a boxing glove: the fist, a thumb, the cuff and its white band (right hand; mirror with x) */
export function gloveModel(color = '#d8262e') {
  const g = new THREE.Group();
  const m = new THREE.MeshPhongMaterial({ color, shininess: 70, specular: '#ffd0d0' });
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m); fist.scale.set(1, 1.05, 1.25); fist.position.z = 0.03; g.add(fist);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.08, 4, 8), m); thumb.position.set(-0.1, -0.02, 0.06); thumb.rotation.z = 0.6; g.add(thumb);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 14), m); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.13; g.add(cuff);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), toon('#ffffff')); band.rotation.x = Math.PI / 2; band.position.z = -0.17; g.add(band);
  return g;
}

export interface Boxing { bags: Map<string, THREE.Group>; timer: { draw(t: number): void } }

export function buildBoxing(g: THREE.Group, room: Room, col: Colliders): Boxing {
  const L = (x: number, z: number) => ({ x: x - room.x, z: z - room.z }); // world -> floor
  const steel = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 80 }), dark = toon('#2b2d33');
  // rubber floor tiles over the whole floor
  const rubber = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
    x.fillStyle = '#3a3d44'; x.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 600; k++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
    x.strokeStyle = '#2b2d33'; x.lineWidth = 3; x.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(room.w, room.d); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const fl = mesh(g, new THREE.PlaneGeometry(room.w, room.d), new THREE.MeshLambertMaterial({ map: rubber }), 0, 0.01, 0); fl.rotation.x = -Math.PI / 2;

  // ---- the ring ----
  const R = L(BOX_RING.x, BOX_RING.z), S = BOX_RING.size, H = BOX_RING.h, half = S / 2;
  const ring = new THREE.Group(); ring.position.set(R.x, 0, R.z); g.add(ring);
  // the platform: a blue apron skirt round it and a canvas floor with the gym's name
  mesh(ring, new THREE.BoxGeometry(S + 0.8, H - 0.05, S + 0.8), toon('#24407a'), 0, (H - 0.05) / 2, 0);
  const canvasTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!;
    x.fillStyle = '#e9e2d0'; x.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(120,100,70,${Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
    x.fillStyle = '#d8262e'; x.beginPath(); x.arc(256, 256, 90, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.font = `900 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('啾拳', 256, 260);
    x.fillStyle = '#24407a'; x.fillRect(0, 0, 512, 22); x.fillRect(0, 490, 512, 22); x.fillRect(0, 0, 22, 512); x.fillRect(490, 0, 22, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const top = mesh(ring, new THREE.PlaneGeometry(S + 0.8, S + 0.8), new THREE.MeshLambertMaterial({ map: canvasTex }), 0, H, 0); top.rotation.x = -Math.PI / 2;
  const apronText = text('小雞拳擊館', 3.0, 0.32, '#24407a', '#ffd447'); apronText.position.set(0, H / 2, half + 0.41); ring.add(apronText);
  // corner posts with padded turnbuckle covers: red and blue corners, two neutral (white)
  const corners = [[-1, -1, '#d8262e'], [1, 1, '#2f5fb3'], [1, -1, '#f4f4f2'], [-1, 1, '#f4f4f2']] as const;
  for (const [sx, sz, c] of corners) {
    const x = sx * half, z = sz * half;
    rod(ring, V(x, H, z), V(x, H + 1.45, z), 0.06, steel);
    const pad = mesh(ring, new THREE.CapsuleGeometry(0.11, 0.9, 6, 12), toon(c), x, H + 0.85, z); pad.scale.set(1, 1, 1);
    mesh(ring, new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), dark, x, H + 1.48, z);
  }
  // three ropes on every side, in red, white and blue, sagging a little, with spacer straps
  const ropeCols = ['#d8262e', '#f4f4f2', '#2f5fb3'];
  for (let k = 0; k < 3; k++) {
    const y = H + 0.45 + k * 0.42, m = toon(ropeCols[k]);
    const sides = [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]];
    for (const [ax, az, bx, bz] of sides) {
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 10; j++) { const u = j / 10; pts.push(V((ax + (bx - ax) * u) * half, y - Math.sin(u * Math.PI) * 0.05, (az + (bz - az) * u) * half)); }
      ring.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.035, 6), m));
    }
  }
  for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (const u of [0.33, 0.66]) {
    const x = (ax + (bx - ax) * u) * half, z = (az + (bz - az) * u) * half;
    rod(ring, V(x, H + 0.43, z), V(x, H + 1.31, z), 0.018, toon('#f4f4f2'));
  }
  // steps up to the red corner, and a stool and bucket in each fighter's corner
  for (let k = 0; k < 3; k++) mesh(ring, new THREE.BoxGeometry(0.9, 0.15, 0.4), toon('#5d636c'), -half - 0.6 - k * 0.35, 0.075 + (2 - k) * 0.15, -half + 0.6);
  for (const [sx, sz] of [[-1, -1], [1, 1]] as const) {
    const st = new THREE.Group(); st.position.set(sx * (half - 0.45), H, sz * (half - 0.45)); ring.add(st);
    mesh(st, new THREE.CylinderGeometry(0.18, 0.16, 0.05, 16), toon(sx < 0 ? '#d8262e' : '#2f5fb3'), 0, 0.5, 0);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; rod(st, V(Math.sin(a) * 0.1, 0.48, Math.cos(a) * 0.1), V(Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17), 0.015, steel); }
  }
  // the ring is solid: you climb in by taking a corner (the 上擂台 spot)
  const rw = { x: room.x + R.x, z: room.z + R.z };
  col.segs.push(
    { ax: rw.x - half, az: rw.z - half, bx: rw.x + half, bz: rw.z - half, r: 0.45 },
    { ax: rw.x - half, az: rw.z + half, bx: rw.x + half, bz: rw.z + half, r: 0.45 },
    { ax: rw.x - half, az: rw.z - half, bx: rw.x - half, bz: rw.z + half, r: 0.45 },
    { ax: rw.x + half, az: rw.z - half, bx: rw.x + half, bz: rw.z + half, r: 0.45 },
  );

  // ---- heavy bags on chains from a steel beam along the right wall ----
  const bags = new Map<string, THREE.Group>();
  const bx0 = L(BOX_BAGS[0].x, 0).x;
  rod(g, V(bx0, 4.2, L(0, BOX_BAGS[0].z).z - 1.5), V(bx0, 4.2, L(0, BOX_BAGS[3].z).z + 1.5), 0.1, dark, 6);
  for (const b of BOX_BAGS) rod(g, V(bx0, 4.2, L(0, b.z).z), V(room.w / 2, 4.2, L(0, b.z).z), 0.06, dark, 6); // wall brackets
  const leather = ['#d8262e', '#1d1e22', '#2f5fb3', '#1d1e22'].map((c) => new THREE.MeshPhongMaterial({ color: c, shininess: 40 }));
  BOX_BAGS.forEach((b, i) => {
    const p = L(b.x, b.z);
    const pivot = new THREE.Group(); pivot.position.set(p.x, 4.15, p.z); g.add(pivot); bags.set(b.id, pivot);
    for (const [cx, cz] of [[-0.18, 0], [0.18, 0], [0, -0.18], [0, 0.18]]) rod(pivot, V(0, 0, 0), V(cx, -0.75, cz), 0.012, steel, 4);
    const swivel = mesh(pivot, new THREE.SphereGeometry(0.05, 8, 6), steel, 0, 0, 0); void swivel;
    const bag = mesh(pivot, new THREE.CapsuleGeometry(0.3, 1.1, 8, 18), leather[i], 0, -1.6, 0);
    mesh(pivot, new THREE.CylinderGeometry(0.24, 0.31, 0.1, 18), dark, 0, -0.82, 0);
    for (const y of [-1.25, -1.95]) { const band = mesh(pivot, new THREE.TorusGeometry(0.305, 0.015, 6, 24), toon('#f4f4f2'), 0, y, 0); band.rotation.x = Math.PI / 2; }
    const logo = text('啾', 0.22, 0.22, i % 2 ? '#1d1e22' : '#d8262e', '#ffffff'); logo.position.set(-0.305, -1.6, 0); logo.rotation.y = -Math.PI / 2; pivot.add(logo);
    void bag;
    col.circles.push({ x: b.x, z: b.z, r: 0.42 });
  });

  // ---- a speed bag under a round board on the back wall ----
  {
    const sb = new THREE.Group(); sb.position.set(7, 0, -room.d / 2 + 0.3); g.add(sb);
    mesh(sb, new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24), toon('#8a5f3c'), 0, 2.15, 0.35);
    rod(sb, V(-0.4, 2.15, 0), V(-0.4, 2.15, 0.35), 0.03, steel); rod(sb, V(0.4, 2.15, 0), V(0.4, 2.15, 0.35), 0.03, steel);
    const spd = mesh(sb, new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshPhongMaterial({ color: '#d8262e', shininess: 60 }), 0, 1.92, 0.4); spd.scale.set(1, 1.35, 1);
    sb.userData.ball = spd; bags.set('speed', sb);
  }

  // ---- mirrors on the back wall, a gloves rack, jump ropes, a bench and water ----
  {
    const mirror = new THREE.MeshPhongMaterial({ color: '#dfe9f2', shininess: 120, specular: '#ffffff' });
    for (let k = 0; k < 3; k++) {
      mesh(g, new THREE.PlaneGeometry(2.2, 2.3), mirror, -9 + k * 2.4, 1.6, -room.d / 2 + 0.03);
      mesh(g, new THREE.BoxGeometry(2.3, 0.06, 0.05), toon('#c9ced6'), -9 + k * 2.4, 0.43, -room.d / 2 + 0.05);
    }
    // gloves hung in pairs on pegs along a board
    const rack = new THREE.Group(); rack.position.set(1.8, 0, -room.d / 2 + 0.15); g.add(rack);
    mesh(rack, new THREE.BoxGeometry(3.0, 0.5, 0.05), toon('#8a5f3c'), 0, 1.7, 0);
    const gl = ['#d8262e', '#2f5fb3', '#1d1e22', '#d8262e', '#f4f4f2'];
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
      const peg = mesh(rack, new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), steel, -1.2 + k * 0.6 + s * 0.12, 1.75, 0.1); peg.rotation.x = Math.PI / 2;
      const glove = gloveModel(gl[k]); glove.scale.setScalar(0.85); glove.rotation.set(Math.PI / 2, 0, 0); glove.position.set(-1.2 + k * 0.6 + s * 0.12, 1.55, 0.16); if (s < 0) glove.scale.x *= -1; rack.add(glove);
    }
    const rl = text('拳套借用 🥊', 1.4, 0.32, '#ffffff', '#d8262e'); rl.position.set(0, 2.15, 0.03); rack.add(rl);
    // jump ropes hanging on hooks
    for (let k = 0; k < 3; k++) {
      const x = 4.0 + k * 0.4, z = -room.d / 2 + 0.12;
      const pts = [V(x - 0.08, 1.8, z), V(x - 0.12, 1.1, z + 0.04), V(x, 0.95, z + 0.05), V(x + 0.12, 1.1, z + 0.04), V(x + 0.08, 1.8, z)];
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.012, 5), toon(['#ffd447', '#5bd18b', '#ff8fb1'][k])));
      for (const s of [-1, 1]) mesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), toon('#2b2d33'), x + s * 0.08, 1.75, z);
    }
    // a bench and a crate of water bottles beside the ring
    const bn = new THREE.Group(); bn.position.set(-3.5, 0, 6.5); g.add(bn);
    mesh(bn, new THREE.BoxGeometry(2.4, 0.1, 0.45), toon('#2b2d33'), 0, 0.45, 0);
    for (const sx of [-1, 1]) mesh(bn, new THREE.BoxGeometry(0.08, 0.45, 0.4), steel, sx * 1.0, 0.22, 0);
    for (let k = 0; k < 2; k++) { const towel = mesh(bn, new THREE.BoxGeometry(0.4, 0.03, 0.32), toon(k ? '#ffffff' : '#ffd447'), -0.5 + k * 0.9, 0.52, 0); towel.rotation.y = k * 0.3; }
    col.circles.push({ x: room.x - 3.5, z: room.z + 6.5, r: 0.7 }, { x: room.x - 4.5, z: room.z + 6.5, r: 0.5 }, { x: room.x - 2.5, z: room.z + 6.5, r: 0.5 });
  }

  // ---- the round timer on the back wall: green for a 3-minute round, red for the minute's rest ----
  const tc = document.createElement('canvas'); tc.width = 256; tc.height = 128;
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
  const tm = mesh(g, new THREE.BoxGeometry(1.4, 0.7, 0.1), [dark, dark, dark, dark, new THREE.MeshBasicMaterial({ map: tt }), dark] as unknown as THREE.Material, -3.5, 4.3, -room.d / 2 + 0.08);
  void tm;
  let last = '';
  const timer = {
    draw(t: number) {
      const u = t % 240, rest = u >= 180, left = Math.ceil(rest ? 240 - u : 180 - u);
      const s = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      if (s + rest === last) return; last = s + rest;
      const x = tc.getContext('2d')!;
      x.fillStyle = '#111114'; x.fillRect(0, 0, 256, 128);
      x.fillStyle = rest ? '#ff4d4d' : '#4dff7a'; x.font = '900 72px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 150, 66);
      x.font = `900 26px ${FONT}`; x.fillText(rest ? '休息' : '開打', 40, 66);
      tt.needsUpdate = true;
    },
  };
  return { bags, timer };
}
