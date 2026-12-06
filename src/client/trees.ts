import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLAND_RADIUS } from '../shared/constants';

// Round, natural-looking 3D trees: lumpy canopies made of noisy blobs, shaded darker
// underneath and lighter on top (in the vertex colours), on gently bent trunks.
// No ink outline, so they read soft rather than cartoon-stiff. Each kind of tree is one
// merged shape drawn with an InstancedMesh, so ~200 trees cost only a handful of draw calls.

const hash = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
/** colour every vertex: darker low down, lighter on top, with a little speckle */
function paint(g: THREE.BufferGeometry, base: THREE.Color, lo: number, hi: number, seed: number, light = 0.28) {
  const p = g.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = Math.min(1, Math.max(0, (y - lo) / (hi - lo)));
    const k = 0.72 + t * light + (hash(p.getX(i) * 3 + seed, y * 3, p.getZ(i) * 3) - 0.5) * 0.08;
    c.copy(base).multiplyScalar(k);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/**
 * A trunk built like a real one: it flares at the foot into a few roots that spread over the
 * ground, its bark is ridged up and down with darker grooves between (a broadleaf), or ringed
 * with the scars old fronds leave (a palm), and it leans and bends a little as it rises.
 */
function trunk(h: number, r: number, bend: number, col: THREE.Color, kind: 'bark' | 'palm' = 'bark', seed = 0) {
  const g = new THREE.CylinderGeometry(r * (kind === 'palm' ? 0.75 : 0.6), r, h, kind === 'palm' ? 14 : 18, kind === 'palm' ? 28 : 14);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute, shadeK = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rad = Math.hypot(x, z);
    if (rad < 1e-4) { shadeK[i] = 1; p.setX(i, x + Math.sin((y / h) * 2.2) * bend); continue; } // a cap's centre
    const th = Math.atan2(z, x);
    let k = 1, sh = 1;
    if (kind === 'bark') {
      const foot = Math.exp(-y / 0.28), roots = Math.max(0, Math.cos(5 * th + seed)) ** 1.6; // five roots
      k += foot * (0.18 + 0.7 * roots);
      const ridge = Math.sin(th * 9 + Math.sin(y * 2.3 + seed) * 1.2) * 0.5 + Math.sin(th * 17 + y * 0.9) * 0.25; // ridges wander as they rise
      k += ridge * 0.085; sh = 0.84 + ridge * 0.3 - foot * 0.06;
    } else {
      const ring = Math.max(0, Math.sin((y / 0.22) * Math.PI * 2)) ** 6; // a scar every 22 cm
      k += ring * 0.07 + Math.exp(-y / 0.35) * 0.35; sh = 0.95 - ring * 0.2;
    }
    p.setX(i, x * k + Math.sin((y / h) * 2.2) * bend); p.setZ(i, z * k); shadeK[i] = sh;
  }
  g.computeVertexNormals();
  paint(g, col, 0, h, 3 + seed, 0.2);
  const c = g.attributes.color as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * shadeK[i], c.getY(i) * shadeK[i], c.getZ(i) * shadeK[i]);
  return g;
}

/** a limb: tapering, slightly crooked, from inside the trunk out into the crown */
function limb(from: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, col: THREE.Color, seed: number) {
  const pts = [0, 0.35, 0.7, 1].map((t, k) => from.clone().addScaledVector(dir, len * t).add(new THREE.Vector3(hash(k, seed, 1) - 0.5, 0, hash(k, seed, 2) - 0.5).multiplyScalar(k ? 0.12 : 0)));
  const curve = new THREE.CatmullRomCurve3(pts), segs = 6, rad = 7, g = new THREE.TubeGeometry(curve, segs, 1, rad, false);
  // taper the tube: TubeGeometry has one radius, so pull each ring in toward the curve
  const p = g.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / (rad + 1)), t = ring / segs, rr = r0 + (r1 - r0) * t;
    curve.getPointAt(t, c); p.setXYZ(i, c.x + (p.getX(i) - c.x) * rr, c.y + (p.getY(i) - c.y) * rr, c.z + (p.getZ(i) - c.z) * rr);
  }
  g.computeVertexNormals();
  return paint(g, col, 1, 2.6, seed, 0.2);
}

/** merge a tree's parts into one shape (same attributes on every part) */
function join(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n.getAttribute('uv')) n.deleteAttribute('uv'); return n; }));
}

const BARK = new THREE.Color('#9a6a44');
/**
 * Leaf cards: a cloud of small painted leaf-cluster pictures arranged in the canopy's volume,
 * each facing roughly outward. Their normals point away from the canopy's centre, so the
 * whole crown is lit like one soft round mass while its edge stays leafy.
 * `cells` picks pictures from the 2x2 leaf atlas (0 bright green, 1 deep green, 2 blossom, 3 flowers).
 */
function canopy(seed: number, cells: number[], center: THREE.Vector3, radii: THREE.Vector3, count: number, size: number, tint = new THREE.Color(1, 1, 1)) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], cor: number[] = [];
  const v = new THREE.Vector3(), out = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), tw = new THREE.Quaternion();
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  for (let k = 0; k < count; k++) {
    // a point in the crown, mostly near its surface
    const u = hash(k, seed, 1) * 2 - 1, th = hash(k, seed, 2) * Math.PI * 2, rr = 0.55 + Math.sqrt(hash(k, seed, 3)) * 0.45;
    const sq = Math.sqrt(1 - u * u);
    out.set(sq * Math.cos(th), u, sq * Math.sin(th));
    v.set(out.x * radii.x * rr, out.y * radii.y * rr, out.z * radii.z * rr).add(center);
    // face outward, tipped a little at random, twisted around itself
    const n = out.clone().add(new THREE.Vector3(hash(k, seed, 4) - 0.5, hash(k, seed, 5) - 0.3, hash(k, seed, 6) - 0.5).multiplyScalar(0.7)).normalize();
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    tw.setFromAxisAngle(n, hash(k, seed, 7) * Math.PI * 2);
    q.premultiply(tw);
    const sz = size * (0.75 + hash(k, seed, 8) * 0.5), spin = hash(k, seed, 7) * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
    const cell = cells[Math.floor(hash(k, seed, 9) * cells.length)], cu = (cell % 2) * 0.5, cv = cell < 2 ? 0.5 : 0;
    const base = pos.length / 3;
    for (const [cx, cy] of corners) {
      a.set(cx * sz, cy * sz, 0).applyQuaternion(q).add(v);
      // the card's centre is its position; the shader spreads the corners out facing the camera
      pos.push(v.x, v.y, v.z);
      cor.push((cx * cs - cy * sn) * sz, (cx * sn + cy * cs) * sz);
      b.copy(a).sub(center).divide(radii).normalize(); // round-crown normal
      nor.push(b.x, b.y, b.z);
      uv.push(cu + (cx + 0.5) * 0.5, cv + (cy + 0.5) * 0.5);
      // darker inside and underneath, a touch of variety
      const h = (a.y - (center.y - radii.y)) / (2 * radii.y), shade = 0.62 + Math.min(1, Math.max(0, h)) * 0.42 + (hash(k, seed, 10) - 0.5) * 0.1;
      col.push(shade * tint.r, shade * tint.g, shade * tint.b);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(cor, 2));
  g.setIndex(idx);
  g.computeBoundingSphere(); g.boundingSphere!.radius += size;
  return g;
}

interface Kind { wood: THREE.BufferGeometry; leaves?: THREE.BufferGeometry }

function leafy(seed: number, cells: number[], tall = 1, tint?: THREE.Color): Kind {
  const parts: THREE.BufferGeometry[] = [trunk(1.55 * tall, 0.17, 0.07, BARK, 'bark', seed)];
  // the trunk splits into three main limbs that run up into the crown, each with a side branch
  const top = new THREE.Vector3(0.05, 1.32 * tall, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + seed * 0.7, lean = 0.55 + hash(k, seed, 3) * 0.3;
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
    const len = (0.9 + hash(k, seed, 4) * 0.25) * Math.sqrt(tall);
    parts.push(limb(top, dir, len, 0.085, 0.035, BARK, seed * 10 + k));
    const mid = top.clone().addScaledVector(dir, len * 0.55), a2 = a + (hash(k, seed, 5) > 0.5 ? 0.9 : -0.9);
    parts.push(limb(mid, new THREE.Vector3(Math.cos(a2) * 0.8, 0.6, Math.sin(a2) * 0.8).normalize(), 0.5, 0.035, 0.015, BARK, seed * 10 + k + 5));
  }
  const center = new THREE.Vector3(0, 1.55 * tall + 0.55, 0), radii = new THREE.Vector3(1.25, 1.05 * tall, 1.25);
  return { wood: join(parts), leaves: canopy(seed, cells, center, radii, 120, 0.68, tint) };
}

/** the same surface facing the other way (for thin things seen from both sides) */
function flipped(g: THREE.BufferGeometry) {
  const f = (g.index ? g.toNonIndexed() : g.clone());
  for (const name of Object.keys(f.attributes)) {
    const a = f.attributes[name] as THREE.BufferAttribute, n = a.itemSize, arr = a.array as Float32Array;
    for (let t = 0; t < a.count; t += 3) for (let c = 0; c < n; c++) { const x = arr[(t + 1) * n + c]; arr[(t + 1) * n + c] = arr[(t + 2) * n + c]; arr[(t + 2) * n + c] = x; }
  }
  const nn = f.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
  return f;
}

function palm(seed: number): Kind {
  const parts: THREE.BufferGeometry[] = [trunk(2.8, 0.15, 0.35, new THREE.Color('#b08a5a'), 'palm', seed)];
  const leaf = new THREE.Color('#5fae55');
  for (let k = 0; k < 10; k++) {
    // a drooping frond: a strip bent down along its length and folded up along its midrib
    const len = 1.6 + hash(k, seed, 2) * 0.4;
    const g = new THREE.PlaneGeometry(0.6, len, 2, 8);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + len / 2) / len, side = p.getX(i) / 0.3; // t: 0 at the trunk, 1 at the tip; side: -1..1
      const w = Math.sin(Math.PI * Math.min(1, t * 1.08)) * 0.3;
      p.setXYZ(i, side * w, -t * t * (0.8 + hash(k, seed, 3) * 0.4) - Math.abs(side) * w * 0.35, t * len);
    }
    g.rotateY((k / 10) * Math.PI * 2 + seed + hash(k, seed, 4) * 0.3);
    g.translate(Math.sin(2.2) * 0.35, 2.8 - (k % 2) * 0.08, 0);
    g.computeVertexNormals();
    const top = paint(g, leaf, 1.6, 2.9, k, 0.35);
    parts.push(top, flipped(top)); // seen from above or below
  }
  for (let k = 0; k < 3; k++) { const c = new THREE.IcosahedronGeometry(0.12, 1); c.translate(0.3 + Math.cos(k * 2) * 0.12, 2.7, Math.sin(k * 2) * 0.12); parts.push(paint(c, new THREE.Color('#7a5a3a'), 2.5, 2.9, k, 0.1)); }
  return { wood: join(parts) };
}

/** Build the island's trees. `trees` are the shared, seeded positions (same for everyone). */
/** spread each leaf card's corners out in view space, so every card faces the camera (no edge-on slivers) */
function facingCamera(mat: THREE.Material) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 corner;')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        float cardScale = 1.0;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          cardScale = length( instanceMatrix[0].xyz );
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        mvPosition.xy += corner * cardScale;
        gl_Position = projectionMatrix * mvPosition;`);
  };
}

export function buildTrees(scene: THREE.Scene, trees: { x: number; z: number; s: number }[], only?: 'sakura') {
  const kinds: Kind[] = [
    leafy(1, [0, 0, 0, 1]),
    leafy(7, [0, 0, 1], 1.15),
    leafy(13, [3, 3, 0]),
    leafy(19, [2, 2, 2, 0]), // cherry blossom
    leafy(23, [2, 2, 2, 1], 1.05, new THREE.Color(0.82, 0.72, 1.0)), // lilac
    palm(0.4),
  ];
  const pick = (t: { x: number; z: number }, i: number) => {
    if (only === 'sakura') return 3;
    if (i % 7 === 0) return 3;
    if (Math.hypot(t.x, t.z) > ISLAND_RADIUS - 16 && i % 3 !== 0) return 5;
    return [0, 1, 0, 4, 2][i % 5];
  };
  const groups = kinds.map(() => [] as { x: number; z: number; s: number; r: number }[]);
  trees.forEach((t, i) => groups[pick(t, i)].push({ x: t.x, z: t.z, s: t.s * 1.2 * (0.9 + hash(i, 5, 1) * 0.25), r: hash(i, 3, 7) * Math.PI * 2 }));
  // soft, smooth light (no stepped cartoon shading, no ink outline)
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#1d2a14') });
  const atlas = new THREE.TextureLoader().load('/scenery/leaves.webp');
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  const leaves = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, vertexColors: true, emissive: new THREE.Color('#14200e') });
  const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.45 });
  facingCamera(leaves); facingCamera(leafDepth);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  kinds.forEach((kind, k) => {
    const list = groups[k];
    if (!list.length) return;
    for (const [geo, mat] of [[kind.wood, wood], [kind.leaves, leaves]] as const) {
      if (!geo) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((t, i) => { q.setFromAxisAngle(up, t.r); m4.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); mesh.setMatrixAt(i, m4); });
      mesh.castShadow = true; mesh.receiveShadow = true;
      if (mat === leaves) mesh.customDepthMaterial = leafDepth; // leaf-shaped shadows, not squares
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  });
}

/**
 * Low clipped hedges along both sides of the paths (like the concept art): each hedge is a
 * 2.6 m box of leaf cards, instanced, with gaps wherever something else needs the space.
 */
export function buildHedges(scene: THREE.Scene, paths: [number, number, number, number, number][], clear: (x: number, z: number) => boolean) {
  const leaves = canopy(77, [0, 0, 1, 1], new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(1.42, 0.42, 0.46), 170, 0.36);
  const spots: THREE.Matrix4[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const [ax, az, bx, bz, w] of paths) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 8 || w > 4) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len, ang = Math.atan2(ux, uz) + Math.PI / 2;
    for (const side of [-1, 1]) {
      const off = w / 2 + 0.75;
      for (let d = 2.5; d < len - 2.5; d += 2.6) {
        if (Math.floor(d / 2.6) % 5 === 4) continue; // a gap every so often, to step through
        const x = ax + ux * d - uz * side * off, z = az + uz * d + ux * side * off;
        if (!clear(x, z)) continue;
        spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(up, ang), new THREE.Vector3(1, 1, 1)));
      }
    }
  }
  const atlas = new THREE.TextureLoader().load('/scenery/leaves.webp'); atlas.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.45, vertexColors: true, emissive: new THREE.Color('#14200e') });
  facingCamera(mat);
  // a solid core so the hedge never looks see-through
  const core = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 1.9, 4, 8).rotateZ(Math.PI / 2).scale(1, 1.2, 1).translate(0, 0.4, 0), new THREE.MeshLambertMaterial({ color: '#2f5f30' }), spots.length);
  spots.forEach((m, i) => core.setMatrixAt(i, m));
  core.receiveShadow = true; core.computeBoundingSphere(); scene.add(core);
  const mesh = new THREE.InstancedMesh(leaves, mat, spots.length);
  spots.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.computeBoundingSphere();
  scene.add(mesh);
  return spots.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
}
