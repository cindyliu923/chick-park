import * as THREE from 'three';
import { ISLAND_RADIUS, inZone } from '../shared/constants';

// Fireflies: soft little lights drifting over the lawns after dark (like the concept art),
// in warm yellow and a few pastel colours. One Points object; it does nothing by day.

export class Fireflies {
  private pts: THREE.Points;
  private base: Float32Array;
  private phase: Float32Array;
  private mat: THREE.PointsMaterial;

  constructor(scene: THREE.Scene, n = 260) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3); this.phase = new Float32Array(n);
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const palette = ['#fff2a0', '#fff2a0', '#fff2a0', '#a8ffd8', '#ffb3d9', '#b3d4ff'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 20; k++) { const a = rnd() * Math.PI * 2, r = 6 + Math.sqrt(rnd()) * (ISLAND_RADIUS - 10); x = Math.sin(a) * r; z = Math.cos(a) * r; if (!inZone(x, z, 1)) break; }
      this.base.set([x, 0.4 + rnd() * 1.8, z], i * 3);
      this.phase[i] = rnd() * 100;
      const c = palette[Math.floor(rnd() * palette.length)];
      col.set([c.r, c.g, c.b], i * 3);
    }
    pos.set(this.base);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.mat = new THREE.PointsMaterial({ size: 0.45, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }

  update(t: number, night: number, indoors: boolean) {
    const k = Math.max(0, (night - 0.35) / 0.65);
    this.pts.visible = k > 0.01 && !indoors;
    if (!this.pts.visible) return;
    this.mat.opacity = k * (0.75 + Math.sin(t * 1.7) * 0.1);
    const p = this.pts.geometry.attributes.position as THREE.BufferAttribute, b = this.base;
    for (let i = 0; i < p.count; i++) {
      const ph = this.phase[i];
      p.setXYZ(i, b[i * 3] + Math.sin(t * 0.3 + ph) * 0.9, b[i * 3 + 1] + Math.sin(t * 0.8 + ph * 1.3) * 0.35, b[i * 3 + 2] + Math.cos(t * 0.25 + ph * 0.7) * 0.9);
    }
    p.needsUpdate = true;
  }
}
