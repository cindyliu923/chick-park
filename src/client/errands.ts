import * as THREE from 'three';
import { groundHeight, jobDef, type JobDef } from '../shared/constants';
import type { JobState } from '../shared/protocol';
import { FONT } from './fx';

// 小雞跑腿, as this player sees it: where to go next, marked by a soft column of light standing on
// the spot (seen from across the island, and glowing after dark), a ring on the ground showing how
// close counts, and the goods' icon bobbing over it. Three draws, and only while you're on an errand.

export class Errands {
  job: JobState | null = null;
  def: JobDef | null = null;
  /** when the parcel was handed over, on this screen (for the clock) */
  private pickedAt = 0;
  private g = new THREE.Group();
  private icon: THREE.Sprite;
  private iconFor = '';
  constructor(scene: THREE.Scene) {
    // the column: brightest at the foot, fading out upwards
    const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,210,63,0)'); gr.addColorStop(0.7, 'rgba(255,210,63,0.35)'); gr.addColorStop(1, 'rgba(255,230,140,0.75)');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 16, 24, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    col.position.y = 8; col.name = 'col'; this.g.add(col);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    ring.position.y = 0.05; ring.name = 'ring'; this.g.add(ring);
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); this.icon.scale.set(1.5, 1.5, 1); this.g.add(this.icon);
    this.g.visible = false; this.g.renderOrder = 5; scene.add(this.g);
  }
  /** a place to show when there's no errand (the new-player guide's next stop) */
  private guide: { x: number; z: number; r: number; icon: string } | null = null;
  setGuide(p: { x: number; z: number; r: number; icon: string } | null) { this.guide = p; this.g.visible = !!this.def || !!p; }
  set(job: JobState | null) {
    if (job?.st === 'drop' && this.job?.st !== 'drop') this.pickedAt = performance.now();
    this.job = job; this.def = job ? jobDef(job.id) : null;
    this.g.visible = !!this.def || !!this.guide;
  }
  /** the next stop: the shop to collect from, then whoever it's for */
  target() { return !this.def || !this.job ? null : this.job.st === 'pick' ? this.def.from : this.def.to; }
  /** where the column stands: the errand's next stop, else the guide's */
  private spot() { return this.target() ?? this.guide; }
  /** seconds left to deliver (once it's in your hands), and the time within which it pays extra */
  clock() { if (!this.def || this.job?.st !== 'drop') return null; const s = (performance.now() - this.pickedAt) / 1000; return { left: this.def.limit - s, fast: this.def.fast - s }; }
  update(t: number) {
    const p = this.spot(); if (!p) return;
    const y = groundHeight(p.x, p.z);
    this.g.position.set(p.x, y, p.z); this.g.scale.set(p.r, 1, p.r);
    this.icon.scale.set(1.5 / p.r, 1.5, 1); this.icon.position.y = 3.2 + Math.sin(t * 2.4) * 0.25;
    const want = this.def && this.job ? (this.job.st === 'pick' ? this.def.from.icon : '🏁') : this.guide!.icon;
    if (want !== this.iconFor) {
      this.iconFor = want;
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
      x.fillStyle = 'rgba(255,250,240,0.95)'; x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill(); x.stroke();
      x.font = `72px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(want, 64, 70);
      const old = this.icon.material.map; this.icon.material.map = new THREE.CanvasTexture(c); this.icon.material.map.colorSpace = THREE.SRGBColorSpace; this.icon.material.needsUpdate = true; old?.dispose();
    }
    (this.g.getObjectByName('ring') as THREE.Mesh).scale.setScalar(1 + Math.sin(t * 3) * 0.03);
  }
}
