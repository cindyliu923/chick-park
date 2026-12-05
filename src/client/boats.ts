import * as THREE from 'three';
import { INK, toon } from './chick';

// The water-fun boats, built the way the real ones are: a speedboat with a V hull, a painted
// bottom, a windscreen and an outboard motor; an inflatable banana boat; and swan pedal boats.
// Every group's origin sits on the waterline (y = 0), bow toward +z.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** a hull surface lofted through cross-sections. `section(t)` gives the points across the hull
 *  at t (0 stern .. 1 bow) as [x, y, band], where band runs 0 at the keel to 1 at the gunwale. */
export function loft(stations: number, section: (t: number) => { z: number; pts: [number, number, number][] }) {
  const pos: number[] = [], band: number[] = [], idx: number[] = [];
  let across = 0;
  for (let i = 0; i <= stations; i++) {
    const s = section(i / stations); across = s.pts.length;
    for (const [x, y, b] of s.pts) { pos.push(x, y, s.z); band.push(b); }
  }
  for (let i = 0; i < stations; i++) for (let j = 0; j < across - 1; j++) {
    const a = i * across + j, b = a + across;
    idx.push(a, a + 1, b, a + 1, b + 1, b); // outside faces front
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('band', new THREE.Float32BufferAttribute(band, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** a tube whose radius changes along its length (an inflatable, a swan's neck) */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, radius: (t: number) => number, segs: number, radial: number, color?: (t: number) => THREE.Color) {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPointAt(t), r = radius(t), N = frames.normals[i], B = frames.binormals[i];
    const c = color?.(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a);
      pos.push(p.x + r * (cx * N.x + sy * B.x), p.y + r * (cx * N.y + sy * B.y), p.z + r * (cx * N.z + sy * B.z));
      if (c) col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** a thin rod from a to b */
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), m2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m);
  m2.position.copy(a).add(b).multiplyScalar(0.5); m2.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m2); return m2;
}

/** hull paint: anti-fouling below the waterline, white topsides, a coloured stripe under the gunwale */
function hullPaint(top: string, bottom: string, stripe: string, stripeAt: [number, number], waterline: number) {
  const m = new THREE.MeshLambertMaterial({ color: top, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.bottomC = { value: new THREE.Color(bottom) }; sh.uniforms.stripeC = { value: new THREE.Color(stripe) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float band; varying float vBand; varying float vY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBand = band; vY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 bottomC; uniform vec3 stripeC; varying float vBand; varying float vY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (gl_FrontFacing) {
          if (vY < ${waterline.toFixed(3)}) diffuseColor.rgb = bottomC;
          else if (vBand > ${stripeAt[0].toFixed(3)} && vBand < ${stripeAt[1].toFixed(3)}) diffuseColor.rgb = stripeC;
        }`);
  };
  m.customProgramCacheKey = () => `hull-${top}-${bottom}-${stripe}-${stripeAt}-${waterline}`;
  return m;
}

export function speedboat() {
  const g = new THREE.Group();
  const steel = toon('#dfe4ea'), dark = toon('#2d3440'), cream = toon('#f3e6cf'), teak = toon('#b98a5a');
  const L0 = -1.75, L1 = 2.0;
  const halfW = (t: number) => 0.82 * (t < 0.55 ? 1 - (0.55 - t) * 0.08 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.55) / 0.45, 2)))) + 0.015;
  const keelY = (t: number) => -0.24 + Math.pow(Math.max(0, (t - 0.5) / 0.5), 2) * 0.7;
  const gunY = (t: number) => 0.42 + t * 0.16;
  const hull = loft(22, (t) => {
    const w = halfW(t), k = keelY(t), gy = gunY(t), chineY = Math.min(gy - 0.05, k + 0.14 + 0.06 * t);
    const pts: [number, number, number][] = [];
    // port gunwale -> chine -> keel -> chine -> starboard gunwale; the topsides flare out a touch
    const half: [number, number, number][] = [[w, gy, 1], [w * 0.97, (gy + chineY) / 2 + 0.04, 0.6], [w * 0.88, chineY, 0.25], [w * 0.45, k + (chineY - k) * 0.42, 0.1], [0, k, 0]];
    for (const [x, y, b] of half) pts.push([-x, y, b]);
    for (let i = half.length - 2; i >= 0; i--) { const [x, y, b] = half[i]; pts.push([x, y, b]); }
    return { z: L0 + t * (L1 - L0), pts };
  });
  g.add(new THREE.Mesh(hull, hullPaint('#fbfbf8', '#24406e', '#e8473f', [0.72, 0.84], -0.02)));
  // transom: the flat stern, closed off
  {
    const w = halfW(0), k = keelY(0), gy = gunY(0), ch = k + 0.14;
    const sh = new THREE.Shape([new THREE.Vector2(-w, gy), new THREE.Vector2(-w * 0.97, (gy + ch) / 2 + 0.04), new THREE.Vector2(-w * 0.88, ch), new THREE.Vector2(-w * 0.45, k + (ch - k) * 0.42),
      new THREE.Vector2(0, k), new THREE.Vector2(w * 0.45, k + (ch - k) * 0.42), new THREE.Vector2(w * 0.88, ch), new THREE.Vector2(w * 0.97, (gy + ch) / 2 + 0.04), new THREE.Vector2(w, gy)]);
    const tr = new THREE.Mesh(new THREE.ShapeGeometry(sh), toon('#fbfbf8', { side: THREE.DoubleSide })); tr.position.z = L0; g.add(tr);
    const bot = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.7, 0.2), toon('#24406e', { side: THREE.DoubleSide })); bot.position.set(0, k + 0.12, L0 - 0.003); g.add(bot);
  }
  // cockpit floor (teak) and the foredeck over the bow
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 2.1), teak); floor.position.set(0, 0.1, -0.65); g.add(floor);
  for (let k = -3; k <= 3; k++) { const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 2.1), toon('#6e4e30')); seam.position.set(k * 0.19, 0.101, -0.65); g.add(seam); }
  {
    const deck = loft(10, (u) => {
      const t = 0.5 + u * 0.5, w = halfW(t) - 0.01, gy = gunY(t) + 0.01;
      return { z: L0 + t * (L1 - L0), pts: [[-w, gy, 1], [-w * 0.5, gy + 0.05, 1], [0, gy + 0.07, 1], [w * 0.5, gy + 0.05, 1], [w, gy, 1]] };
    });
    g.add(new THREE.Mesh(deck, toon('#fbfbf8', { side: THREE.DoubleSide })));
    // a non-slip panel and a hatch on the foredeck
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.42), toon('#e6e2d8')); hatch.position.set(0, gunY(0.7) + 0.08, L0 + 0.7 * (L1 - L0)); hatch.rotation.x = -0.05; g.add(hatch);
  }
  // rub rail round the gunwale, both sides meeting at the bow
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(V(s * (halfW(t) + 0.02), gunY(t) - 0.015, L0 + t * (L1 - L0))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 6), dark));
  }
  g.add(new THREE.Mesh(new THREE.BoxGeometry(halfW(0) * 2 + 0.06, 0.06, 0.06).translate(0, gunY(0) - 0.015, L0), dark));
  // the console with its wheel, throttle and a curved windscreen with a steel frame
  const consoleZ = 0.45;
  const con = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.45), toon('#fbfbf8')); con.position.set(0.28, 0.38, consoleZ); g.add(con);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.32), toon('#3a3f48')); dash.position.set(0.28, 0.67, consoleZ - 0.02); dash.rotation.x = -0.35; g.add(dash);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 20), dark); wheel.position.set(0.28, 0.72, consoleZ - 0.2); wheel.rotation.x = -0.5; g.add(wheel);
  rod(g, V(0.28, 0.7, consoleZ - 0.16), V(0.28, 0.72, consoleZ - 0.2), 0.02, dark);
  for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.015), dark); sp.position.copy(wheel.position); sp.rotation.set(-0.5, 0, (k / 3) * Math.PI); g.add(sp); }
  const throttle = rod(g, V(0.5, 0.68, consoleZ - 0.05), V(0.5, 0.8, consoleZ - 0.12), 0.015, steel); throttle.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.07, 0), dark));
  for (const [x, c] of [[0.15, '#7fd6ff'], [0.38, '#ffd447']] as const) { const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.04, 14), new THREE.MeshBasicMaterial({ color: c })); gauge.position.set(x, 0.69, consoleZ + 0.02); gauge.rotation.x = -0.35 - Math.PI / 2 + Math.PI / 2; g.add(gauge); }
  {
    const screen = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.36, 24, 1, true, -1.0, 2.0),
      new THREE.MeshLambertMaterial({ color: '#cdeefc', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    screen.position.set(0, 0.78, consoleZ - 0.55); screen.rotation.x = -0.28; g.add(screen);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.018, 6, 30, 2.0), steel);
    frame.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 1.0 + Math.PI); frame.position.set(0, 0.96, consoleZ - 0.6); frame.rotation.x = Math.PI / 2 - 0.28; g.add(frame);
  }
  // seats: a bolster for the captain, a bench across the stern
  const helm = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 4, 10), cream); helm.rotation.z = Math.PI / 2; helm.position.set(0.28, 0.4, -0.35); g.add(helm);
  rod(g, V(0.28, 0.12, -0.35), V(0.28, 0.3, -0.35), 0.04, steel);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.42), cream); bench.position.set(0, 0.34, -1.45); g.add(bench);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.36, 0.1), cream); back.position.set(0, 0.55, -1.66); back.rotation.x = -0.15; g.add(back);
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 0.4), toon('#fbfbf8')); benchBase.position.set(0, 0.2, -1.45); g.add(benchBase);
  // bow rail (stainless, on short posts), cleats, and red/green running lights
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const t = 0.62 + (i / 12) * 0.36, s = -1; pts.push(V(s * (halfW(t) - 0.05), gunY(t) + 0.28, L0 + t * (L1 - L0))); }
    for (let i = 12; i >= 0; i--) { const t = 0.62 + (i / 12) * 0.36; pts.push(V(halfW(t) - 0.05, gunY(t) + 0.28, L0 + t * (L1 - L0))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.018, 6), steel));
    for (const t of [0.62, 0.8, 0.94]) for (const s of [-1, 1]) {
      const x = s * (halfW(t) - 0.05), z = L0 + t * (L1 - L0);
      rod(g, V(x, gunY(t) + 0.02, z), V(x, gunY(t) + 0.28, z), 0.015, steel);
    }
    for (const [t, s] of [[0.15, -1], [0.15, 1], [0.86, 0]] as const) {
      const cl = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.1, 3, 6), steel); cl.rotation.x = Math.PI / 2;
      cl.position.set(s * (halfW(t) - 0.08), gunY(t) + (s ? 0.03 : 0.1), L0 + t * (L1 - L0)); g.add(cl);
    }
    for (const s of [-1, 1]) {
      const t = 0.82, lt = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: s < 0 ? '#ff4a3d' : '#3dff8a' }));
      lt.position.set(s * (halfW(t) + 0.01), gunY(t) + 0.02, L0 + t * (L1 - L0)); g.add(lt);
    }
  }
  // the outboard motor hung on the transom
  {
    const ob = new THREE.Group(); ob.position.set(0, 0, L0 - 0.18); ob.rotation.x = 0.08; g.add(ob);
    const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.22, 6, 12), toon('#f4f4f2')); cowl.scale.set(1, 1, 1.25); cowl.position.y = 0.72; ob.add(cowl);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#2d3440')); cap.scale.set(1, 0.55, 1.25); cap.position.y = 0.82; ob.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 16), toon('#e8473f')); band.scale.z = 1.25; band.position.y = 0.6; ob.add(band);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.2), dark); leg.position.y = 0.15; ob.add(leg);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.32), dark); plate.position.y = -0.12; ob.add(plate);
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), dark); pod.rotation.x = Math.PI / 2; pod.position.set(0, -0.2, 0.02); ob.add(pod);
    const prop = new THREE.Group(); prop.position.set(0, -0.2, -0.16); ob.add(prop);
    for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 4), toon('#9aa3ad')); bl.scale.set(0.35, 1, 0.12); bl.position.y = 0.06; const arm = new THREE.Group(); arm.rotation.z = (k / 3) * Math.PI * 2; arm.add(bl); prop.add(arm); }
    g.userData.prop = prop;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.12), dark); bracket.position.set(0, 0.44, 0.1); ob.add(bracket);
  }
  return g;
}

export function bananaBoat(seats: number) {
  const g = new THREE.Group();
  const yel = new THREE.Color('#ffd447'), brown = new THREE.Color('#6b4a22'), green = new THREE.Color('#b9d36a');
  // the main tube: thickest in the middle, a little curved like a banana, its nose curling up
  const len = 1.0 + seats * 0.85;
  const spine = new THREE.CatmullRomCurve3([V(0, 0.18, -len - 0.2), V(0, 0.02, -len * 0.6), V(0, 0, -len * 0.25), V(0, 0.08, 0.25), V(0, 0.45, 0.6), V(0, 0.95, 0.45), V(0, 1.12, 0.1)]);
  const body = taperedTube(spine, (t) => t < 0.06 ? 0.14 + t * 4.5 : t < 0.62 ? 0.42 : Math.max(0.09, 0.42 - (t - 0.62) * 0.95), 70, 18,
    (t) => t < 0.03 || t > 0.97 ? brown : t > 0.8 ? yel.clone().lerp(green, (t - 0.8) / 0.17 * 0.5) : yel);
  g.add(new THREE.Mesh(body, new THREE.MeshLambertMaterial({ vertexColors: true })));
  // round the ends off (a tube is open at both ends)
  for (const [t, r] of [[0, 0.14], [1, 0.09]] as const) { const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), toon('#6b4a22')); cap.position.copy(spine.getPointAt(t)); g.add(cap); }
  // seams down the tube, like the panels of a real inflatable
  for (const a of [-0.9, 0.9]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const u = 0.08 + (i / 10) * 0.55, p = spine.getPointAt(u); pts.push(V(p.x + Math.sin(a) * 0.425, p.y + Math.cos(a) * 0.425, p.z)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.012, 4), toon('#e3b52a')));
  }
  // side tubes to rest your feet on
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.68, -0.05, -len + 0.4), V(s * 0.72, -0.08, -len * 0.5), V(s * 0.66, -0.02, 0.0)]);
    g.add(new THREE.Mesh(taperedTube(c, (t) => 0.2 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) + 0.04, 30, 12), toon('#ffd447')));
    rod(g, V(s * 0.3, 0, -len * 0.25), V(s * 0.55, -0.04, -len * 0.25), 0.05, toon('#f0c43a'));
    rod(g, V(s * 0.3, 0, -len * 0.75), V(s * 0.55, -0.04, -len * 0.75), 0.05, toon('#f0c43a'));
  }
  // a pair of grab handles in front of each seat
  const strap = toon('#2f5fb3');
  for (let k = 0; k < seats; k++) {
    const z = -0.55 - k * 0.85;
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), strap); h.position.set(0, 0.42, z); g.add(h);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.1), strap); pad.position.set(0, 0.415, z); g.add(pad);
  }
  // a towing ring on the nose
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), toon('#c9ced6')); ring.position.set(0, 0.62, 0.86); g.add(ring);
  return g;
}

export function swanBoat(pink: boolean) {
  const g = new THREE.Group();
  const body = pink ? '#ffb3cf' : '#fbfbf6', trim = pink ? '#e8789e' : '#ffb3c7';
  // the hull: a broad rounded tub, deeper at the back where the wings rise
  const halfW = (t: number) => 0.95 * Math.sin(Math.PI * (0.18 + t * 0.72)) + 0.04;
  const top = (t: number) => 0.4 + Math.pow(1 - t, 2) * 0.55 + Math.max(0, t - 0.75) * 0.5; // the wings sweep up at the back
  const hull = loft(20, (t) => {
    const w = halfW(t), y = top(t), pts: [number, number, number][] = [];
    const half: [number, number, number][] = [[w * 0.98, y, 1], [w, y - 0.25, 0.7], [w * 0.9, -0.1, 0.4], [w * 0.55, -0.3, 0.15], [0, -0.36, 0]];
    for (const [x, yy, b] of half) pts.push([-x, yy, b]);
    for (let i = half.length - 2; i >= 0; i--) { const [x, yy, b] = half[i]; pts.push([x, yy, b]); }
    return { z: -1.5 + t * 2.9, pts };
  });
  g.add(new THREE.Mesh(hull, hullPaint(body, '#8fb7c9', trim, [0.4, 0.46], -0.12)));
  // feathers moulded into the wings: overlapping curved ridges down each side
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const t0 = 0.05 + k * 0.1, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const t = t0 + i * 0.05; pts.push(V(s * (halfW(t) + 0.02), top(t) - 0.08 - k * 0.07 - i * 0.012, -1.5 + t * 2.9)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.05, 6), toon(body)));
  }
  // a tail tuft
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), toon(body)); tail.scale.set(0.8, 0.6, 1); tail.position.set(0, 1.05, -1.55); tail.rotation.x = -0.5; g.add(tail);
  // the long neck, thick at the base and slender at the head
  const neckC = new THREE.CatmullRomCurve3([V(0, 0.25, 1.15), V(0, 0.9, 1.42), V(0, 1.6, 1.3), V(0, 2.05, 1.38), V(0, 2.22, 1.62)]);
  g.add(new THREE.Mesh(taperedTube(neckC, (t) => 0.3 - t * 0.17, 30, 12), toon(body)));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), toon(body)); head.scale.set(0.85, 0.85, 1.25); head.position.set(0, 2.22, 1.66); g.add(head);
  const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), toon('#ff8a3c')); beak.rotation.x = Math.PI / 2 + 0.35; beak.position.set(0, 2.15, 1.92); g.add(beak);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), INK); knob.position.set(0, 2.24, 1.85); g.add(knob);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), INK); e.position.set(s * 0.15, 2.28, 1.74); g.add(e); }
  // inside: a padded bench for two and the steering stick
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.5), toon(trim)); seat.position.set(0, 0.22, -0.4); g.add(seat);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.1), toon(trim)); backrest.position.set(0, 0.48, -0.68); backrest.rotation.x = -0.15; g.add(backrest);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.6), toon('#d8e4ea')); floor.position.set(0, -0.05, 0.1); g.add(floor);
  rod(g, V(0, -0.03, 0.45), V(0, 0.45, 0.35), 0.025, toon('#c9ced6'));
  const knobS = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), INK); knobS.position.set(0, 0.47, 0.34); g.add(knobS);
  return g;
}
