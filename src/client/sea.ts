import * as THREE from 'three';
import { ISLAND_RADIUS, SEA_Y, shelfY } from '../shared/constants';

// The sea, moved on the graphics card. Long swells roll in toward the island from every side,
// with a criss-cross of smaller chop over them. As a swell reaches the shallows it steepens and
// breaks, leaving a band of white water behind it, and the water runs up the sloping sand and
// slides back (the beach under it is shelfY). Out at sea the water mirrors the sky, glitters
// along the sun's (or moon's) path, and shows a whitecap now and then.

const COMMON = /* glsl */ `
  uniform float t;
  // the long swells: rings that travel in toward the island, never perfectly round
  float swellPhase(vec2 p) {
    float r = length(p), a = atan(p.x, p.y);
    float rr = r + sin(a * 6.0 + 1.0) * 1.6 + sin(a * 15.0 + 2.0) * 0.6 + sin(a * 2.0 + t * 0.03) * 2.0;
    return rr * 0.7 + t * 1.25;
  }
  /** 1 in the surf zone, 0 in deep water; bed is the sand's height above the sea's rest level */
  float shoal(float bed) { return 1.0 - smoothstep(0.15, 1.8, -bed); }
`;

const VERT = /* glsl */ `
  ${COMMON}
  attribute float bed;
  varying vec3 vW; varying vec3 vN; varying float vBed; varying float vH;
  #include <fog_pars_vertex>
  float heightAt(vec2 p, float sh) {
    float far = 1.0 - smoothstep(165.0, 225.0, length(p));
    float s = 0.5 + 0.5 * sin(swellPhase(p));
    float sw = pow(s, mix(1.0, 3.2, sh));            // crests grow peaked as the water gets shallow
    float h = (0.1 + 0.05 * sh) * (sw * 2.0 - mix(1.0, 0.55, sh));
    float chop = sin(dot(p, vec2(0.83, 0.55)) * 0.95 + t * 1.6) * 0.05
               + sin(dot(p, vec2(-0.4, 0.92)) * 1.6 - t * 2.0) * 0.03;
    return (h + chop * (1.0 - 0.6 * sh)) * far;
  }
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    float sh = shoal(bed);
    float h = heightAt(w.xz, sh);
    float hx = heightAt(w.xz + vec2(0.25, 0.0), sh), hz = heightAt(w.xz + vec2(0.0, 0.25), sh);
    vN = normalize(vec3(-(hx - h) / 0.25, 1.0, -(hz - h) / 0.25));
    w.y += h;
    vW = w.xyz; vBed = bed; vH = h;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const FRAG = /* glsl */ `
  ${COMMON}
  uniform vec3 skyTop; uniform vec3 skyHor; uniform vec3 lightDir; uniform vec3 lightCol;
  uniform vec3 deepC; uniform vec3 shallowC; uniform vec3 sandC; uniform float lightK;
  varying vec3 vW; varying vec3 vN; varying float vBed; varying float vH;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float ripples(vec2 p) { return noise(p * 1.1 + vec2(t * 0.3, t * 0.17)) * 0.6 + noise(p * 2.7 - vec2(t * 0.45, -t * 0.25)) * 0.4; }
  void main() {
    vec2 p = vW.xz;
    float dist = length(cameraPosition - vW);
    // small ripples bend the light; they fade with distance, where they'd only shimmer
    float e = 0.1, r0 = ripples(p), rx = ripples(p + vec2(e, 0.0)), rz = ripples(p + vec2(0.0, e));
    float rs = 0.35 * (1.0 - smoothstep(25.0, 150.0, dist));
    vec3 N = normalize(vN + vec3(-(rx - r0) / e, 0.0, -(rz - r0) / e) * rs);
    vec3 V = normalize(cameraPosition - vW);
    float depth = vH - vBed;                          // how much water there is over the sand
    float sh = shoal(vBed);

    // the water itself: pale and clear over sand, deep blue further out
    vec3 body = mix(shallowC, deepC, smoothstep(0.2, 3.5, depth));
    body = mix(sandC, body, smoothstep(0.0, 0.45, depth));
    // light shining through the thin top of a swell
    body += shallowC * 0.35 * smoothstep(0.02, 0.16, vH) * (1.0 - sh * 0.5);
    body *= lightK * lightK;                          // water goes dark quickly after sunset

    // the sky mirrored in it (the dome's colours are used as they're shown)
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    vec3 sky = pow(mix(skyHor, skyTop, smoothstep(0.0, 0.5, R.y)), vec3(2.2));
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 col = mix(body, sky, min(F, 0.8));

    // the sun's (or moon's) glitter
    float sp = max(dot(R, lightDir), 0.0);
    col += lightCol * (pow(sp, 500.0) * 5.0 + pow(sp, 70.0) * 0.3);

    // white water
    float lace = noise(p * 1.7 + vec2(t * 0.2, 0.0)) * 0.55 + noise(p * 5.0 - t * 0.15) * 0.45;
    // a lacy fringe wherever the water's edge is right now
    float edge = 1.0 - smoothstep(0.0, 0.1, depth);
    // a swell breaking in the shallows, and the foam it leaves behind it
    float u = fract((swellPhase(p) - 1.5708) / 6.2832);  // 0 at a crest, rising seaward behind it
    float behind = exp(-u * 9.0) * smoothstep(0.0, 0.05, u + 0.02) + smoothstep(0.96, 1.0, u) * 0.8;
    float surf = behind * smoothstep(0.1, 0.5, sh) * (1.0 - smoothstep(0.85, 1.0, sh) * 0.3);
    // a whitecap out at sea, now and then
    float cap = smoothstep(0.08, 0.13, vH) * smoothstep(0.75, 0.9, noise(p * 0.12 + vec2(t * 0.04, 0.0))) * (1.0 - sh);
    float foam = max(edge * smoothstep(0.3, 0.6, lace), max(surf * smoothstep(0.25 + (1.0 - behind) * 0.4, 0.75, lace), cap * smoothstep(0.45, 0.7, lace)));
    col = mix(col, vec3(0.92, 0.95, 0.97) * mix(0.25, 1.0, lightK), foam * 0.92);

    col += vec3(0.004, 0.018, 0.04);                  // never quite black at night
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export class Sea {
  readonly uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    t: { value: 0 }, lightK: { value: 1 },
    skyTop: { value: new THREE.Color() }, skyHor: { value: new THREE.Color() },
    lightDir: { value: new THREE.Vector3(0, 1, 0) }, lightCol: { value: new THREE.Color() },
    deepC: { value: new THREE.Color('#1f74c0') }, shallowC: { value: new THREE.Color('#5fd8cf') }, sandC: { value: new THREE.Color('#d8d4a8') },
  }]);

  constructor(scene: THREE.Scene) {
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true });
    // near sea: rings packed close by the shore (where the surf is) and spreading out further away
    const R0 = ISLAND_RADIUS - 1, R1 = 230, rings = 120, segs = 540;
    const pos: number[] = [], bed: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rings; j++) {
      const r = R0 + (R1 - R0) * Math.pow(j / rings, 1.9);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
        pos.push(x, 0, z); bed.push(shelfY(x, z) - SEA_Y);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i, b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // wound to face up
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('bed', new THREE.Float32BufferAttribute(bed, 1));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R1 + 1);
    const near = new THREE.Mesh(geo, mat);
    near.position.y = SEA_Y; near.frustumCulled = false;
    scene.add(near);
    // the open sea out to the horizon (the swells have faded flat by here)
    const farGeo = new THREE.RingGeometry(R1, 900, 128, 6); farGeo.rotateX(-Math.PI / 2);
    farGeo.setAttribute('bed', new THREE.Float32BufferAttribute(new Array(farGeo.attributes.position.count).fill(-20), 1));
    const far = new THREE.Mesh(farGeo, mat); far.position.y = SEA_Y;
    scene.add(far);
  }

  update(t: number, top: THREE.Color, horizon: THREE.Color, lightDir: THREE.Vector3, lightCol: THREE.Color, lightK: number) {
    const u = this.uniforms;
    u.t.value = t; u.lightK.value = lightK;
    u.skyTop.value.copy(top); u.skyHor.value.copy(horizon);
    u.lightDir.value.copy(lightDir); u.lightCol.value.copy(lightCol);
  }
}

/** The sea's surface height above SEA_Y at (x, z) at time t: the same swells and chop the sea's
 *  shader draws (keep the two alike), so a swimmer rides the very waves you see. */
export function waveHeight(x: number, z: number, t: number, bedAbove: number) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  const rr = r + Math.sin(a * 6 + 1) * 1.6 + Math.sin(a * 15 + 2) * 0.6 + Math.sin(a * 2 + t * 0.03) * 2;
  const ph = rr * 0.7 + t * 1.25;
  const ss = (v: number, e0: number, e1: number) => { const k = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  const sh = 1 - ss(-bedAbove, 0.15, 1.8);
  const sv = 0.5 + 0.5 * Math.sin(ph), sw = Math.pow(sv, 1 + (3.2 - 1) * sh);
  const h = (0.1 + 0.05 * sh) * (sw * 2 - (1 + (0.55 - 1) * sh));
  const chop = Math.sin((x * 0.83 + z * 0.55) * 0.95 + t * 1.6) * 0.05 + Math.sin((-x * 0.4 + z * 0.92) * 1.6 - t * 2.0) * 0.03;
  return { h: h + chop * (1 - 0.6 * sh), crest: sv, shoal: sh };
}

