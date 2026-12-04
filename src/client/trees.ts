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

function trunk(h: number, r: number, bend: number, col: THREE.Color) {
  const g = new THREE.CylinderGeometry(r * 0.6, r, h, 9, 6);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y / h) * 2.2) * bend); }
  g.computeVertexNormals();
  return paint(g, col, 0, h, 3, 0.2);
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
function canopy(seed: number, cells: number[], center: THREE.Vector3, radii: THREE.Vector3, count: number, size: number) {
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
      col.push(shade, shade, shade);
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

function leafy(seed: number, cells: number[], tall = 1): Kind {
  const parts: THREE.BufferGeometry[] = [trunk(1.55 * tall, 0.17, 0.07, BARK)];
  // a few branches reaching up into the crown
  for (let k = 0; k < 4; k++) {
    const br = new THREE.CylinderGeometry(0.035, 0.07, 0.9, 6); br.translate(0, 0.45, 0);
    br.rotateZ(0.75 + hash(k, seed, 1) * 0.3); br.rotateY((k / 4) * Math.PI * 2 + seed);
    br.translate(0, 1.15 * tall, 0);
    parts.push(paint(br, BARK, 1, 2, k, 0.2));
  }
  const center = new THREE.Vector3(0, 1.55 * tall + 0.55, 0), radii = new THREE.Vector3(1.25, 1.05 * tall, 1.25);
  return { wood: join(parts), leaves: canopy(seed, cells, center, radii, 120, 0.68) };
}

function pine(seed: number): Kind {
  const parts: THREE.BufferGeometry[] = [trunk(1.0, 0.14, 0.02, BARK)];
  const green = new THREE.Color('#3f8f5a');
  [[1.15, 1.3, 0.7], [0.92, 1.2, 1.4], [0.7, 1.1, 2.05], [0.45, 0.95, 2.65]].forEach(([r, h, y], k) => {
    const g = new THREE.ConeGeometry(r, h, 11, 3);
    const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const rad = Math.hypot(v.x, v.z);
      if (rad > 0.01) { const j = 1 + (hash(v.x * 9 + k, v.y, v.z * 9 + seed) - 0.5) * 0.35; v.x *= j; v.z *= j; }
      if (v.y < -h / 2 + 0.01) v.y -= 0.12 * hash(v.x, k, v.z); // ragged, drooping hem
      p.setXYZ(i, v.x, v.y + y + h / 2, v.z);
    }
    g.computeVertexNormals();
    parts.push(paint(g, green, 0.6, 3.4, seed + k));
  });
  return { wood: join(parts) };
}

function palm(seed: number): Kind {
  const parts: THREE.BufferGeometry[] = [trunk(2.8, 0.15, 0.35, new THREE.Color('#b08a5a'))];
  const leaf = new THREE.Color('#5fae55');
  for (let k = 0; k < 8; k++) {
    // a drooping frond: a narrow strip bent down along its length
    const g = new THREE.PlaneGeometry(0.42, 1.7, 1, 6);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 0.85) / 1.7; // 0 at the trunk, 1 at the tip
      const w = Math.sin(Math.PI * Math.min(1, t * 1.1)) * (p.getX(i) > 0 ? 1 : -1) * 0.22;
      p.setXYZ(i, w, -t * t * 0.9, t * 1.7);
    }
    g.rotateY((k / 8) * Math.PI * 2 + seed);
    g.translate(Math.sin(2.2) * 0.35, 2.8, 0);
    g.computeVertexNormals();
    parts.push(paint(g, leaf, 1.6, 2.9, k, 0.35));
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

export function buildTrees(scene: THREE.Scene, trees: { x: number; z: number; s: number }[]) {
  const kinds: Kind[] = [
    leafy(1, [0, 0, 0, 1]),
    leafy(7, [0, 0, 1], 1.15),
    leafy(13, [3, 3, 0]),
    leafy(19, [2, 2, 2, 0]), // cherry blossom
    pine(3),
    palm(0.4),
  ];
  const pick = (t: { x: number; z: number }, i: number) => {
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
