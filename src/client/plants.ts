import * as THREE from 'three';
import { FERRY, SWIM_RACE, swimAt, swimLocal } from '../shared/constants';
import { DOCK, ISLAND_RADIUS, OBSTACLES, inZone, onPath } from '../shared/constants';

// Grass tufts and little flower clumps scattered over the lawns: painted cut-outs
// (FLUX.2 [klein] 4B) standing upright and turning to face the camera. One instanced
// mesh per kind of plant; they don't cast shadows, to stay cheap on phones.

/** the atlas: 3 x 2 cells, each plant standing on the bottom of its cell */
const KINDS = [
  { cell: 0, h: 0.42, n: 2600 }, // grass tuft
  { cell: 1, h: 0.5, n: 520 },   // grass with daisies and pink flowers
  { cell: 2, h: 0.42, n: 380 },  // yellow primroses
  { cell: 3, h: 0.55, n: 300 },  // lavender
  { cell: 4, h: 0.45, n: 380 },  // buttercups
  { cell: 5, h: 0.4, n: 300 },   // forget-me-nots
];

function card(cell: number, h: number) {
  const c = cell % 3, r = Math.floor(cell / 3), u0 = c / 3, v0 = r === 0 ? 0.5 : 0;
  const g = new THREE.BufferGeometry();
  // every corner sits at the plant's foot; the shader spreads them out, standing upright
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute([-h / 2, 0, h / 2, 0, h / 2, h, -h / 2, h], 2));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u0 + 1 / 3, v0, u0 + 1 / 3, v0 + 0.5, u0, v0 + 0.5], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h);
  return g;
}

/** stand upright and turn to face the camera: sideways along the screen, upward along the world's up */
function standing(mat: THREE.Material) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 corner;')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        float s = 1.0;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          s = length( instanceMatrix[0].xyz );
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
        mvPosition.xyz += vec3( corner.x * s, 0.0, 0.0 ) + upV * corner.y * s;
        gl_Position = projectionMatrix * mvPosition;`);
  };
}

export function buildPlants(scene: THREE.Scene) {
  const tex = new THREE.TextureLoader().load('/scenery/plants.webp');
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });
  standing(mat);
  let seed = 4242;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // nothing grows on the pier's planks
  const onPier = (x: number, z: number) => { const t = (x * DOCK.dir.x + z * DOCK.dir.z) - DOCK.r0, l = x * DOCK.side.x + z * DOCK.side.z; return t > -2.5 && t < DOCK.len + 1 && Math.abs(l) < DOCK.w / 2 + 0.8; };
  // (and the swim race's tent and arch on the shell beach: nothing grows up through them)
  const tent = swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l);
  const swimClear = (x: number, z: number) => { const q = swimLocal(x, z); return Math.hypot(x - tent.x, z - tent.z) < 3.4 || Math.hypot(x - FERRY.main.head.x, z - FERRY.main.head.z) < 6.5 || (Math.abs(q.l) < 7.5 && q.r > 97.5); };
  const blocked = (x: number, z: number) => onPier(x, z) || swimClear(x, z) || inZone(x, z, 0.4) || onPath(x, z, 0.35) || OBSTACLES.some((o) => Math.abs(o.x - x) < o.r + 0.3 && Math.abs(o.z - z) < o.r + 0.3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), sc3 = new THREE.Vector3();
  // tall tufts of beach grass along the top of the sand
  {
    const n = 420, mesh = new THREE.InstancedMesh(card(0, 0.6), mat, n);
    let k = 0;
    for (let tries = 0; k < n && tries < n * 6; tries++) {
      const a = rnd() * Math.PI * 2, r = ISLAND_RADIUS - 9.5 + rnd() * 3.2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (blocked(x, z)) continue;
      const sc = 1.1 + rnd() * 0.9;
      mesh.setMatrixAt(k++, m4.compose(p.set(x, 0, z), q, sc3.set(sc, sc * 1.25, sc)));
    }
    mesh.count = k; mesh.computeBoundingSphere(); scene.add(mesh);
  }
  for (const k of KINDS) {
    const mesh = new THREE.InstancedMesh(card(k.cell, k.h), mat, k.n);
    let n = 0;
    // flowers grow in little patches; grass is everywhere
    let px = 0, pz = 0;
    for (let tries = 0; n < k.n && tries < k.n * 12; tries++) {
      let x: number, z: number;
      if (k.cell === 0 || n % 6 === 0) {
        const a = rnd() * Math.PI * 2, r = 3 + Math.sqrt(rnd()) * (ISLAND_RADIUS - 9);
        x = Math.sin(a) * r; z = Math.cos(a) * r; px = x; pz = z;
      } else { x = px + (rnd() - 0.5) * 2.4; z = pz + (rnd() - 0.5) * 2.4; }
      if (Math.hypot(x, z) > ISLAND_RADIUS - 6 || blocked(x, z)) continue;
      const s = 1.0 + rnd() * 0.7;
      mesh.setMatrixAt(n++, m4.compose(p.set(x, 0, z), q, sc.set(s, s, s)));
    }
    mesh.count = n;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}
