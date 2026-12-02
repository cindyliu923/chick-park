import * as THREE from 'three';
import { BOARD_COLORS, BOARD_H, BOARD_SIZES, BOARD_W, type Stroke } from '../shared/constants';

// The meeting-room whiteboard. One <canvas> is both the drawing surface shown in
// the sheet and the texture on the 3D board, so everyone nearby sees drawings live.
export class Whiteboard {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  private strokes: Stroke[] = [];
  color = 0;
  size = 1;
  onStroke: (s: Stroke) => void = () => {};

  constructor() {
    this.canvas.width = BOARD_W;
    this.canvas.height = BOARD_H;
    this.canvas.id = 'boardCanvas';
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.redraw();
    this.bindPointer();
  }

  /** Put the drawing on the front face of the 3D board. */
  attach(mesh: THREE.Mesh) {
    const frame = mesh.material as THREE.Material;
    const face = new THREE.MeshBasicMaterial({ map: this.texture });
    mesh.material = [frame, frame, frame, frame, face, frame];
  }

  private paint(s: Stroke) {
    const x = this.ctx, p = s.p;
    x.strokeStyle = BOARD_COLORS[s.c] ?? BOARD_COLORS[0];
    x.lineWidth = (BOARD_SIZES[s.w] ?? 10) * (s.c === BOARD_COLORS.length - 1 ? 3 : 1);
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath();
    x.moveTo((p[0] / 1000) * BOARD_W, (p[1] / 1000) * BOARD_H);
    if (p.length === 2) x.lineTo((p[0] / 1000) * BOARD_W + 0.1, (p[1] / 1000) * BOARD_H);
    for (let i = 2; i < p.length; i += 2) x.lineTo((p[i] / 1000) * BOARD_W, (p[i + 1] / 1000) * BOARD_H);
    x.stroke();
    this.texture.needsUpdate = true;
  }

  redraw() {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    for (const s of this.strokes) this.paint(s);
    this.texture.needsUpdate = true;
  }

  setStrokes(list: Stroke[]) { this.strokes = list; this.redraw(); }
  add(s: Stroke) { this.strokes.push(s); if (this.strokes.length > 400) this.strokes.shift(); this.paint(s); }

  private bindPointer() {
    let pts: number[] | null = null;
    const pos = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const x = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000);
      const y = Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 1000);
      return [x, y];
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      pts = pos(e);
      this.paint({ c: this.color, w: this.size, p: pts });
      e.preventDefault();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!pts) return;
      const [x, y] = pos(e);
      const lx = pts[pts.length - 2], ly = pts[pts.length - 1];
      if (Math.hypot(x - lx, y - ly) < 4) return;
      this.paint({ c: this.color, w: this.size, p: [lx, ly, x, y] });
      pts.push(x, y);
      if (pts.length >= 398) this.finish(pts), (pts = [x, y]); // long lines go out in pieces
    });
    const end = () => { if (pts) this.finish(pts); pts = null; };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  private finish(p: number[]) {
    const s: Stroke = { c: this.color, w: this.size, p: [...p] };
    this.strokes.push(s);
    this.onStroke(s);
  }
}
