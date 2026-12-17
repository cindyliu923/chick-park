import * as THREE from 'three';
import { INK, outline, toon } from './chick';
import { fishModel, starfish } from './reefparts';

// What comes up on the line, as a thing you can hold: every catch in its own real shape, about
// a metre long (the chick hugs it to its chest). Fish lie along z, nose forward (+z), so a
// held one can be turned across the chest. `userData.tail` (when there is one) is what wags.

const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function eyes(g: THREE.Object3D, x: number, y: number, z: number, r: number) {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), toon('#ffffff')); e.position.set(s * x, y, z); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 8, 6), INK); p.position.set(s * (x + r * 0.45), y + r * 0.1, z + r * 0.35); g.add(p);
  }
}

function seahorse(color: string) {
  const g = new THREE.Group(), m = toon(color);
  // an S down the body to a tail curled in a spiral, standing upright, snout out in front
  const pts = [V3(0, 0.42, 0.02), V3(0, 0.3, -0.06), V3(0, 0.12, -0.04), V3(0, -0.02, 0.04), V3(0, -0.14, 0.02), V3(0, -0.22, -0.06), V3(0, -0.26, -0.13), V3(0, -0.21, -0.18), V3(0, -0.16, -0.14)];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 40, 1, 10);
  // thick at the belly, thin to the tail tip
  const p = tube.attributes.position as THREE.BufferAttribute, n = 40, ring = 11;
  for (let i = 0; i <= n; i++) {
    const u = i / n, r = u < 0.15 ? 0.07 + u * 0.3 : 0.115 * Math.pow(1 - (u - 0.15) / 0.85, 1.3) + 0.012, c = curve.getPointAt(u);
    for (let k = 0; k < ring; k++) { const j = i * ring + k; p.setXYZ(j, c.x + (p.getX(j) - c.x) * r, c.y + (p.getY(j) - c.y) * r, c.z + (p.getZ(j) - c.z) * r); }
  }
  tube.computeVertexNormals();
  g.add(outline(new THREE.Mesh(tube, m), 1.04));
  // rings round the body, the bony plates
  for (let i = 2; i < 8; i++) { const c = curve.getPointAt(i / 12), t = curve.getTangentAt(i / 12); const r = new THREE.Mesh(new THREE.TorusGeometry(0.085 - i * 0.006, 0.008, 4, 14), toon(new THREE.Color(color).offsetHSL(0, 0, -0.12).getStyle())); r.position.copy(c); r.quaternion.setFromUnitVectors(V3(0, 0, 1), t); g.add(r); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), m); head.position.set(0, 0.44, 0.03); g.add(head);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 0.14, 10), m); snout.rotation.x = Math.PI / 2 - 0.25; snout.position.set(0, 0.42, 0.14); g.add(snout);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), m); crown.position.set(0, 0.53, 0); g.add(crown);
  eyes(g, 0.055, 0.46, 0.06, 0.022);
  const fin = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12, 0, Math.PI), toon('#fff3b0', { side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  fin.rotation.set(0, Math.PI / 2, Math.PI / 2); fin.position.set(0, 0.12, -0.1); g.add(fin); g.userData.tail = fin;
  const w = new THREE.Group(); w.add(g); w.scale.setScalar(1.6); w.userData.hold = [0, 0.5, 0]; return w; // upright, snout to one side
}

function crab(color: string) {
  const g = new THREE.Group(), m = toon(color), dark = toon(new THREE.Color(color).offsetHSL(0, 0, -0.15).getStyle());
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 12), m); shell.scale.set(1.25, 0.5, 0.9); g.add(outline(shell, 1.04));
  for (const s of [-1, 1]) {
    // a claw on a jointed arm: the big pincer, a fixed finger and a moving one
    const arm = new THREE.Group(); arm.position.set(s * 0.3, 0.02, 0.16); arm.rotation.y = s * -0.5; g.add(arm);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 10), m); up.rotation.z = s * Math.PI / 2; up.position.x = s * 0.08; arm.add(up);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), m); palm.scale.set(0.8, 0.7, 1.2); palm.position.set(s * 0.18, 0.02, 0.08); arm.add(outline(palm, 1.05));
    for (const [dy, rot] of [[0.03, -0.35], [-0.03, 0.35]] as const) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 8), dark); f.rotation.x = Math.PI / 2 + rot; f.position.set(s * 0.18, 0.02 + dy, 0.2); arm.add(f); }
    // three walking legs each side, bent down to the ground
    for (let k = 0; k < 3; k++) {
      const leg = new THREE.Group(); leg.position.set(s * 0.3, -0.02, 0.02 - k * 0.11); leg.rotation.y = s * (0.2 + k * 0.25); g.add(leg);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.16, 8), m); a.rotation.z = s * (Math.PI / 2 - 0.4); a.position.set(s * 0.07, 0.03, 0); leg.add(a);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.16, 8), m); b.rotation.z = s * 0.4; b.position.set(s * 0.17, -0.04, 0); leg.add(b);
    }
  }
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.08, 8), m); st.position.set(s * 0.07, 0.15, 0.2); g.add(st); }
  eyes(g, 0.07, 0.2, 0.2, 0.03);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 4, 12, Math.PI), INK); mouth.rotation.z = Math.PI; mouth.position.set(0, 0.07, 0.25); g.add(mouth);
  g.userData.tail = g.children[1]; // a claw waves
  g.userData.hold = [0.7, 0, 0]; // face out, tipped up to show its face
  return g;
}

function octopus(color: string) {
  const g = new THREE.Group(), m = toon(color), light = toon(new THREE.Color(color).offsetHSL(0, 0, 0.15).getStyle());
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), m); head.scale.set(1, 1.15, 1); head.position.y = 0.2; g.add(outline(head, 1.04));
  eyes(g, 0.09, 0.14, 0.18, 0.04);
  const arms = new THREE.Group(); g.add(arms); g.userData.tail = arms;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, d = V3(Math.sin(a), 0, Math.cos(a));
    const c = new THREE.CatmullRomCurve3([V3(d.x * 0.1, 0.02, d.z * 0.1), V3(d.x * 0.24, -0.06, d.z * 0.24), V3(d.x * 0.38, -0.04, d.z * 0.38), V3(d.x * 0.44, 0.04, d.z * 0.44).add(V3(-d.z, 0, d.x).multiplyScalar(0.06))]);
    const tg = new THREE.TubeGeometry(c, 16, 1, 8), p = tg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= 16; i++) { const r = 0.055 * (1 - i / 16) + 0.008, cp = c.getPointAt(i / 16); for (let j = 0; j < 9; j++) { const q = i * 9 + j; p.setXYZ(q, cp.x + (p.getX(q) - cp.x) * r, cp.y + (p.getY(q) - cp.y) * r, cp.z + (p.getZ(q) - cp.z) * r); } }
    tg.computeVertexNormals(); arms.add(new THREE.Mesh(tg, m));
    for (let i = 1; i < 4; i++) { const sp = c.getPointAt(i / 5); const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), light); s.position.set(sp.x, sp.y - 0.03, sp.z); arms.add(s); }
  }
  const w = new THREE.Group(); w.add(g); w.scale.setScalar(1.3); w.userData.hold = [0.15, 0, 0]; return w; // head up, arms dangling
}

function boot() {
  const g = new THREE.Group(), leather = toon('#6b4a30'), sole = toon('#3a2a20'), wet = toon('#4d7a5a');
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.42, 16, 1, true), toon('#6b4a30', { side: THREE.DoubleSide })); shaft.position.set(0, 0.25, -0.1); g.add(outline(shaft, 1.03));
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 18), leather); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0.46, -0.1); g.add(cuff);
  const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 14), leather); foot.rotation.x = Math.PI / 2; foot.scale.set(1.1, 1, 0.8); foot.position.set(0, 0.04, 0.06); g.add(outline(foot, 1.03));
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.5), sole); s.position.set(0, -0.05, 0.04); g.add(s);
  const heel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.12), sole); heel.position.set(0, -0.08, -0.14); g.add(heel);
  // laces up the front, and a bit of seaweed caught on it
  for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.012), toon('#e8dcc0')); l.position.set(0, 0.12 + k * 0.08, 0.035 - k * 0.012); l.rotation.z = k % 2 ? 0.35 : -0.35; g.add(l); }
  const weed = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0.1, 0.44, -0.02), V3(0.16, 0.34, 0.04), V3(0.14, 0.2, 0.0), V3(0.18, 0.1, 0.05)]), 12, 0.012, 5), wet); g.add(weed);
  g.userData.tail = weed;
  const w = new THREE.Group(); w.add(g); w.scale.setScalar(1.5); w.userData.hold = [0.1, 0.9, 0]; return w; // standing up, toe to the side
}

function treasure() {
  const g = new THREE.Group(), wood = toon('#8a5a3b'), gold = toon('#e2b23c'), dark = toon('#5a3a26');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.38), wood); body.position.y = 0.15; g.add(outline(body, 1.03));
  // the lid, open a little, with coins and a pearl string spilling over the rim
  const lid = new THREE.Group(); lid.position.set(0, 0.3, -0.19); lid.rotation.x = -0.5; g.add(lid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.56, 18, 1, false, 0, Math.PI), wood); top.rotation.z = Math.PI / 2; top.position.z = 0.19; lid.add(outline(top, 1.03));
  for (const x of [-0.2, 0.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.31, 0.39), gold); band.position.set(x, 0.15, 0); g.add(band);
    const lb = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 18, Math.PI), gold); lb.rotation.y = Math.PI / 2; lb.position.set(x, 0, 0.19); lid.add(lb);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.03), gold); lock.position.set(0, 0.26, 0.2); g.add(lock);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.012, 8), dark); hole.position.set(0, 0.26, 0.216); g.add(hole);
  for (let k = 0; k < 14; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 12), gold); c.position.set(-0.22 + (k % 7) * 0.075, 0.31 + Math.floor(k / 7) * 0.02, -0.05 + ((k * 37) % 5) * 0.04); c.rotation.set((k % 3) * 0.4, 0, (k % 4) * 0.3); g.add(c); }
  for (let k = 0; k < 9; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), toon('#fffaf0')); p.position.set(0.12 + k * 0.012, 0.3 - Math.sin(k / 8 * Math.PI) * 0.06 - k * 0.012, 0.2 + Math.sin(k) * 0.01); g.add(p); }
  const w = new THREE.Group(); w.add(g); w.scale.setScalar(1.4); w.userData.hold = [0.35, 0, 0]; return w; // lid open towards you
}

/** the catch, about a metre long, nose along +z */
export function catchModel(id: string, color: string): THREE.Object3D {
  // centred on where the wings hold it, and turned the way it's held
  const m = buildCatch(id, color), box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
  m.position.sub(c);
  const w = new THREE.Group(); w.add(m); w.userData.hold = m.userData.hold ?? [0.1, Math.PI / 2, 0.18]; w.userData.tail = m.userData.tail; // (a fish: across the chest)
  return w;
}
function buildCatch(id: string, color: string): THREE.Object3D {
  switch (id) {
    case 'seahorse': return seahorse(color);
    case 'crab': return crab(color);
    case 'octopus': return octopus(color);
    case 'boot': return boot();
    case 'treasure': return treasure();
    case 'star': { const s = starfish(color); const w = new THREE.Group(); s.rotation.x = Math.PI / 2; s.scale.multiplyScalar(2.2); w.add(s); w.userData.hold = [0.1, 0, 0.3]; return w; } // flat side out
  }
  const stripe = id === 'clown' ? '#ffffff' : undefined;
  const f = fishModel(color, 1.6, stripe);
  const body = f.children[0] as THREE.Mesh;
  // (the body's turned on its side: its x is across, y nose to tail, z up)
  if (id === 'puffer') {
    // puffed up: a ball as tall as it is long, covered in dark spines and freckles
    body.scale.set(1.9, 0.9, 1.85);
    const R = [0.4, 0.39, 0.44], spineM = toon('#9a7432'), dotM = toon('#b08a40');
    for (let k = 0; k < 46; k++) {
      const th = Math.acos(1 - (2 * (k + 0.5)) / 46), ph = k * 2.4, d = V3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
      if (d.z > 0.75) continue; // (not over its face)
      const at = V3(d.x * R[0], d.y * R[1], d.z * R[2]);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 6), spineM); sp.position.copy(at); sp.quaternion.setFromUnitVectors(V3(0, 1, 0), d); f.add(sp);
      if (k % 3 === 0 && d.y > -0.2) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), dotM); dot.position.copy(at).multiplyScalar(0.985); dot.scale.set(1, 1, 0.4); dot.lookAt(at.clone().multiplyScalar(2)); f.add(dot); }
    }
    for (const c of f.children) if (c.userData && (c as THREE.Mesh).isMesh && c !== body && c.position.z > 0.25 && (c as THREE.Mesh).geometry.type === 'SphereGeometry') c.position.z += 0.12; // eyes out on the round face
  }
  if (id === 'tuna' || id === 'mackerel') { body.scale.set(0.45, 1.2, 0.75); const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), toon('#e6eef5')); belly.scale.set(0.42, 0.45, 1.3); belly.position.set(0, -0.06, 0); f.add(belly); }
  if (id === 'swordfish') { body.scale.set(0.42, 1.2, 0.7); const bill = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.42, 8), toon('#8fa9c6')); bill.rotation.x = Math.PI / 2; bill.position.z = 0.66; f.add(bill); }
  if (id === 'whaleshark') { body.scale.set(0.7, 1.25, 0.75); for (let k = 0; k < 16; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), toon('#ffffff')); const a = (k % 2 ? 1 : -1) * (0.9 + (k % 3) * 0.25); s.position.set(Math.sin(a) * 0.12, 0.04 + Math.cos(a) * 0.06 + (k % 4) * 0.015, -0.25 + (k / 16) * 0.5); f.add(s); } }
  if (id === 'lantern') { (body.material as THREE.MeshToonMaterial).emissive = new THREE.Color('#2fb8a6'); (body.material as THREE.MeshToonMaterial).emissiveIntensity = 0.6; const lure = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: '#e8fff8' })); lure.position.set(0, 0.32, 0.38); f.add(lure); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), toon(color)); st.position.set(0, 0.25, 0.3); st.rotation.x = 0.6; f.add(st); }
  return f;
}
