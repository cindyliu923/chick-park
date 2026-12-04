import * as THREE from 'three';
import { ISLAND_RADIUS } from '../shared/constants';
import { toon } from './chick';

// Sky and sea that follow the player's local clock: dawn, day, sunset, dusk, night.

interface Key { h: number; top: string; horizon: string; sun: string; sunI: number; hemiI: number; ground: string }
const KEYS: Key[] = [
  { h: 0, top: '#0f1a4a', horizon: '#3b4a9a', sun: '#a8bcff', sunI: 0.6, hemiI: 1.35, ground: '#4a5ab0' },
  { h: 4.5, top: '#162258', horizon: '#45539e', sun: '#a8bcff', sunI: 0.6, hemiI: 1.4, ground: '#4a5ab0' },
  { h: 6, top: '#7d9ee6', horizon: '#ffc4a3', sun: '#ffd2a8', sunI: 1.1, hemiI: 1.7, ground: '#c9b8a8' },
  { h: 8, top: '#6cbcff', horizon: '#d8f0ff', sun: '#fff6e8', sunI: 1.7, hemiI: 2.4, ground: '#bfe3a8' },
  { h: 16, top: '#6cbcff', horizon: '#d8f0ff', sun: '#fff6e8', sunI: 1.7, hemiI: 2.4, ground: '#bfe3a8' },
  { h: 17.5, top: '#6f86d8', horizon: '#ffb488', sun: '#ffc48a', sunI: 1.3, hemiI: 2.0, ground: '#d9b89a' },
  { h: 18.7, top: '#3a3f86', horizon: '#c07aa8', sun: '#ff9f8a', sunI: 0.7, hemiI: 1.4, ground: '#9a88a8' },
  { h: 19.8, top: '#16205a', horizon: '#5a4f9e', sun: '#a8bcff', sunI: 0.6, hemiI: 1.4, ground: '#4a5ab0' },
  { h: 24, top: '#0f1a4a', horizon: '#3b4a9a', sun: '#a8bcff', sunI: 0.6, hemiI: 1.35, ground: '#4a5ab0' },
];

function sample(h: number) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], f = (h - a.h) / (b.h - a.h);
  const c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), f);
  return {
    top: c(a.top, b.top), horizon: c(a.horizon, b.horizon), sun: c(a.sun, b.sun), ground: c(a.ground, b.ground),
    sunI: a.sunI + (b.sunI - a.sunI) * f, hemiI: a.hemiI + (b.hemiI - a.hemiI) * f,
  };
}

/** 0 at day, 1 at deep night. */
export function nightness(h: number) {
  if (h >= 8 && h <= 17) return 0;
  if (h >= 20.5 || h <= 4.5) return 1;
  if (h < 8) return h < 6 ? 1 - (h - 4.5) / 1.5 * 0.6 : 0.4 * (1 - (h - 6) / 2);
  return Math.min(1, (h - 17) / 3.5);
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,240,200,0.55)'); grad.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Sky {
  private uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
  private dome: THREE.Mesh;
  private sunMesh: THREE.Mesh;
  private moon: THREE.Mesh;
  private stars: THREE.Points;
  private clouds: THREE.Group[] = [];
  private sea: THREE.Mesh;
  private seaBase: Float32Array;
  private foam: THREE.Mesh;
  private glint: THREE.Mesh;
  private sparkles: THREE.Points;
  private glows: THREE.Points | null = null;
  private lastSea = 0;
  /** hour of day, 0–24 (local time unless overridden for testing) */
  hour = 12;
  night = 0;
  private aurora!: THREE.Mesh;
  override: number | null = null;

  constructor(private scene: THREE.Scene, private hemi: THREE.HemisphereLight, private sunLight: THREE.DirectionalLight) {
    // gradient dome
    const dome = (this.dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float k = smoothstep(-0.05, 0.55, vP.y); gl_FragColor = vec4(mix(horizon, top, k), 1.0); }',
    })));
    dome.renderOrder = -10;
    scene.add(dome);
    scene.background = null;

    const sunGlow = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff1b8, transparent: true, depthWrite: false, fog: false });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff1b8, fog: false }));
    const halo = new THREE.Sprite(sunGlow); halo.scale.setScalar(60); this.sunMesh.add(halo);
    scene.add(this.sunMesh);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, transparent: true }));
    const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xc8d4ff, transparent: true, depthWrite: false, fog: false, opacity: 0.6 }));
    moonHalo.scale.setScalar(34); this.moon.add(moonHalo);
    scene.add(this.moon);

    // stars
    const sp: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.48 * Math.PI + 0.06;
      sp.push(Math.cos(a) * Math.cos(e) * 360, Math.sin(e) * 360, Math.sin(a) * Math.cos(e) * 360);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    scene.add(this.stars);
    // aurora: soft green-to-violet curtains that ripple across the northern night sky
    {
      const geo = new THREE.CylinderGeometry(420, 420, 140, 96, 1, true, -Math.PI * 0.55, Math.PI * 1.1);
      this.aurora = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, blending: THREE.AdditiveBlending,
        uniforms: { t: { value: 0 }, k: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float t; uniform float k; varying vec2 vUv;
          void main() {
            float x = vUv.x * 9.0;
            float wave = sin(x + t * 0.15) * 0.08 + sin(x * 2.7 - t * 0.22) * 0.04;
            float band = smoothstep(0.0, 0.25, vUv.y - 0.25 - wave) * smoothstep(0.9, 0.45, vUv.y - wave);
            float rays = 0.55 + 0.45 * sin(x * 7.0 + sin(x * 1.7 + t * 0.3) * 2.0);
            float ends = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
            vec3 col = mix(vec3(0.15, 0.95, 0.6), vec3(0.55, 0.35, 1.0), smoothstep(0.35, 0.95, vUv.y - wave));
            gl_FragColor = vec4(col * band * rays * ends * k * 0.55, 1.0);
          }`,
      }));
      this.aurora.position.y = 150; this.aurora.rotation.y = Math.PI; // over the north
      this.aurora.renderOrder = -1;
      scene.add(this.aurora);
    }

    // puffy clouds
    const cm = new THREE.MeshToonMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    // (the puffy clouds are painted sprites now: see scenery.ts)
    for (let i = 0; i < 0; i++) {
      const g = new THREE.Group();
      const n = 4 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), cm);
        s.scale.setScalar(4 + Math.random() * 4); s.position.set(j * 5 - n * 2.5, Math.random() * 3, Math.random() * 4);
        g.add(s);
      }
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, r = 120 + Math.random() * 120;
      g.position.set(Math.cos(a) * r, 45 + Math.random() * 35, Math.sin(a) * r);
      g.userData.speed = 0.6 + Math.random() * 0.8;
      g.scale.y = 0.6;
      scene.add(g); this.clouds.push(g);
    }

    // sea: lighter near the shore, deeper further out, with gentle waves
    const R0 = ISLAND_RADIUS - 2, R1 = 230;
    const seaGeo = new THREE.RingGeometry(R0, R1, 180, 36);
    seaGeo.rotateX(-Math.PI / 2);
    const pos = seaGeo.attributes.position, cols: number[] = [];
    const shallow = new THREE.Color('#7fe3e6'), deep = new THREE.Color('#2f8fd8');
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      // (clamped: right on the inner edge r - R0 can come out a hair below zero, and a negative
      // number to the power 0.7 is NaN, which painted black triangles along the shore)
      const c = shallow.clone().lerp(deep, Math.min(1, Math.pow(Math.max(0, r - R0) / 40, 0.7)));
      cols.push(c.r, c.g, c.b);
    }
    seaGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.seaBase = new Float32Array(pos.array as ArrayLike<number>);
    // water never takes shadows (they showed up as hard black patches by the shore at night),
    // and glows a touch on its own so it never goes fully black
    this.sea = new THREE.Mesh(seaGeo, toon('#ffffff', { vertexColors: true, emissive: '#0b2a44' }));
    this.sea.position.y = -0.45; this.sea.receiveShadow = false;
    scene.add(this.sea);
    // shore foam
    // waves breaking on the sand: lacy, broken lines of foam that wash in and out
    this.foam = new THREE.Mesh(new THREE.RingGeometry(ISLAND_RADIUS + 2.6, ISLAND_RADIUS + 7, 360, 6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, dim: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t; uniform float dim; varying vec2 vP;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          float d = (r - ${(ISLAND_RADIUS + 2.6).toFixed(1)}) / 4.4;          // 0 at the sand, 1 out at sea
          float wash = 0.32 + 0.22 * sin(t * 0.8 + a * 3.0);                  // how far the wave reaches
          float edge = smoothstep(wash + 0.06, wash, d) * smoothstep(0.0, 0.08, d);
          float lace = 0.5 + 0.5 * sin(a * 220.0 + sin(a * 37.0 + t) * 3.0) * sin(a * 90.0 - t * 0.6 + d * 9.0);
          float line = smoothstep(0.12, 0.0, abs(d - wash + 0.02)) * (0.55 + 0.45 * lace);
          float second = smoothstep(0.05, 0.0, abs(d - wash - 0.22 - 0.05 * sin(t * 0.7 + a * 5.0))) * lace * 0.6;
          float alpha = max(line, max(edge * 0.35 * lace, second));
          gl_FragColor = vec4(vec3(1.0), alpha * 0.9 * dim);
        }`,
    }));
    this.foam.rotation.x = -Math.PI / 2; this.foam.position.y = -0.3;
    this.glint = new THREE.Mesh(new THREE.PlaneGeometry(26, 260), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color('#fff4d0') } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t; uniform float k; uniform vec3 c; varying vec2 vUv;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
          float widen = mix(0.35, 1.0, vUv.y);
          float band = smoothstep(1.0 - widen, 1.0, across + 0.15) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
          vec2 cell = floor(vec2(vUv.x * 60.0, vUv.y * 260.0 + t * 1.5));
          float spark = step(0.8, h(cell + floor(t * 4.0))) * 0.9 + 0.25;
          gl_FragColor = vec4(c * band * spark * k * 0.7, 1.0);
        }`,
    }));
    scene.add(this.glint);
    scene.add(this.foam);
    // glints on the water
    const gp: number[] = [];
    for (let i = 0; i < 260; i++) { const a = Math.random() * Math.PI * 2, r = R0 + 6 + Math.random() * 90; gp.push(Math.cos(a) * r, -0.2, Math.sin(a) * r); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    this.sparkles = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, transparent: true, depthWrite: false }));
    scene.add(this.sparkles);
    // open sea all the way to the horizon, under the wavy near-shore ring
    const farSea = new THREE.Mesh(new THREE.CircleGeometry(900, 64), toon('#2f8fd8', { emissive: '#0b2a44' }));
    farSea.rotation.x = -Math.PI / 2; farSea.position.y = -0.62; scene.add(farSea);
    // far-away islands
    const isl = new THREE.MeshToonMaterial({ color: '#8fd47a' }), sand = new THREE.MeshToonMaterial({ color: '#f6e3b0' });
    // (the far islands are painted now: see scenery.ts)
    for (let i = 0; i < 0; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4, r = 150 + (i % 2) * 40;
      const g = new THREE.Group();
      const hill = new THREE.Mesh(new THREE.SphereGeometry(10 + (i % 3) * 4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), isl);
      hill.scale.y = 0.45; g.add(hill);
      const beach = new THREE.Mesh(new THREE.CylinderGeometry(14 + (i % 3) * 4, 15 + (i % 3) * 4, 0.6, 24), sand); g.add(beach);
      g.position.set(Math.cos(a) * r, -0.6, Math.sin(a) * r);
      scene.add(g);
    }
  }

  /** Little lights that glow at night (lamps, ride bulbs, lanterns). */
  setGlowPoints(points: THREE.Vector3[], color = 0xffe7a8) {
    const g = new THREE.BufferGeometry().setFromPoints(points);
    this.glows = new THREE.Points(g, new THREE.PointsMaterial({
      map: glowTexture(), color, size: 5, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, opacity: 0, fog: false,
    }));
    this.scene.add(this.glows);
  }

  update(t: number, center: THREE.Vector3) {
    const d = new Date();
    this.hour = this.override ?? d.getHours() + d.getMinutes() / 60;
    const s = sample(this.hour);
    this.night = nightness(this.hour);
    // the sky travels with the camera so its far side is never cut off
    this.dome.position.copy(center);
    this.stars.position.set(center.x, 0, center.z);
    this.uniforms.top.value.copy(s.top);
    this.uniforms.horizon.value.copy(s.horizon);
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(s.horizon);
    this.hemi.intensity = s.hemiI;
    this.hemi.groundColor.copy(s.ground);
    this.hemi.color.copy(new THREE.Color('#ffffff').lerp(new THREE.Color('#9fb4ff'), this.night * 0.75));
    this.sunLight.intensity = s.sunI;
    this.sunLight.color.copy(s.sun);

    // sun rises in the east (+x), sets in the west; the moon is opposite
    const a = ((this.hour - 6) / 12) * Math.PI;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), -0.35).normalize();
    this.sunMesh.position.copy(center).addScaledVector(dir, 330);
    this.sunMesh.visible = dir.y > -0.1;
    this.moon.position.copy(center).addScaledVector(new THREE.Vector3(-dir.x, Math.max(0.25, -dir.y), 0.3).normalize(), 320);
    (this.moon.material as THREE.MeshBasicMaterial).opacity = this.night;
    this.moon.visible = this.night > 0.02;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, this.night - 0.2) * (0.85 + Math.sin(t * 2) * 0.15);
    this.stars.visible = this.night > 0.2;
    const au = this.aurora.material as THREE.ShaderMaterial;
    au.uniforms.t.value = t; au.uniforms.k.value = Math.max(0, this.night - 0.4) / 0.6;
    this.aurora.visible = this.night > 0.4;
    this.aurora.position.x = center.x; this.aurora.position.z = center.z;
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * 0.02;
      if (c.position.x > 260) c.position.x = -260;
      for (const m of c.children) ((m as THREE.Mesh).material as THREE.MeshToonMaterial).color.set('#ffffff').lerp(new THREE.Color('#8a90c8'), this.night * 0.7);
    }
    if (this.glows) (this.glows.material as THREE.PointsMaterial).opacity = this.night * (0.9 + Math.sin(t * 3) * 0.1);

    // waves: move the sea vertices ~30 times a second
    if (t - this.lastSea > 0.033) {
      this.lastSea = t;
      const pos = this.sea.geometry.attributes.position as THREE.BufferAttribute, b = this.seaBase;
      for (let i = 0; i < pos.count; i++) {
        const x = b[i * 3], z = b[i * 3 + 2];
        pos.setY(i, Math.sin(x * 0.18 + t * 1.3) * 0.18 + Math.cos(z * 0.21 + t * 1.1) * 0.16);
      }
      pos.needsUpdate = true;
      // normals stay pointing straight up: recomputing them every frame left some triangles black
    }
    const fu = (this.foam.material as THREE.ShaderMaterial).uniforms; fu.t.value = t; fu.dim.value = 1 - this.night * 0.45;
    // the sun's (or moon's) glittering path across the water, toward wherever it is
    {
      const light = this.night > 0.5 ? this.moon.position : this.sunMesh.position;
      const dx = light.x - center.x, dz = light.z - center.z, len = Math.hypot(dx, dz) || 1;
      const up = (light.y - center.y) / 330;
      this.glint.position.set(center.x + (dx / len) * 150, -0.3, center.z + (dz / len) * 150);
      this.glint.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz) - Math.PI);
      const gu = (this.glint.material as THREE.ShaderMaterial).uniforms;
      gu.t.value = t; gu.k.value = Math.max(0, Math.min(1, 1 - Math.abs(up - 0.25) * 1.6)) * (this.night > 0.5 ? 0.6 : 1);
      gu.c.value.set(this.night > 0.5 ? '#cfe0ff' : '#fff4d0');
    }
    (this.sparkles.material as THREE.PointsMaterial).opacity = (1 - this.night * 0.6) * (0.4 + Math.abs(Math.sin(t * 2.3)) * 0.6);
  }
}
