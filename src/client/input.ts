// Keyboard (WASD / arrows) and an on-screen joystick for touch screens.
export class Input {
  private keys = new Set<string>();
  private joy = { x: 0, y: 0 };
  enabled = true;
  onAction: () => void = () => {};
  /** the space bar first: return true if it was used (a jump on a skateboard) */
  onSpace: () => boolean = () => false;

  constructor(base: HTMLElement, knob: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (this.typing(e)) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); if (!e.repeat && !(e.code === 'Space' && this.onSpace())) this.onAction(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    let pid = -1;
    const R = 46;
    const set = (e: PointerEvent) => {
      const r = base.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy = { x: dx / R, y: -dy / R };
    };
    base.addEventListener('pointerdown', (e) => { pid = e.pointerId; base.setPointerCapture(pid); set(e); e.preventDefault(); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === pid) set(e); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1; this.joy = { x: 0, y: 0 }; knob.style.transform = '';
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  private typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !this.enabled || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'));
  }

  /** x: right, y: forward (length ≤ 1); run: Shift held or joystick pushed to the edge */
  move(): { x: number; y: number; run: boolean } {
    if (!this.enabled) return { x: 0, y: 0, run: false };
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    x += this.joy.x; y += this.joy.y;
    const run = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.joy.x, this.joy.y) > 0.92;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    return { x, y, run };
  }
}
