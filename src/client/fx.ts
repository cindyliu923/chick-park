import * as THREE from 'three';

export const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
const INK = '#4a3426';

function canvasSprite(draw: (ctx: CanvasRenderingContext2D) => { w: number; h: number }, height: number) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const { w, h } = draw(ctx); // first pass measures
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sp.scale.set((c.width / c.height) * height, height, 1);
  sp.renderOrder = 10;
  return sp;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function textSprite(txt: string, color = INK, size = 110, height = 0.45) {
  return canvasSprite((ctx) => {
    ctx.font = `900 ${size}px ${FONT}`;
    const w = ctx.measureText(txt).width + size * 0.6, h = size * 1.4;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.12; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round';
    ctx.strokeText(txt, w / 2, h / 2 + 4);
    ctx.fillStyle = color; ctx.fillText(txt, w / 2, h / 2 + 4);
    return { w, h };
  }, height);
}

export function nameTag(name: string, isMe: boolean, npc = false) {
  const size = 64;
  return canvasSprite((ctx) => {
    ctx.font = `900 ${size}px ${FONT}`;
    const w = ctx.measureText(name).width + size * 1.1, h = size * 1.55;
    ctx.fillStyle = isMe ? '#ffe066' : npc ? '#ffd1dc' : '#fffaf0';
    ctx.strokeStyle = INK; ctx.lineWidth = 7;
    roundRect(ctx, 5, 5, w - 10, h - 10, (h - 10) / 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, w / 2, h / 2 + 3);
    return { w, h };
  }, 0.34);
}

export function chatBubble(text: string) {
  const size = 56, maxChars = 13;
  const chars = [...text];
  const lines: string[] = [];
  for (let i = 0; i < chars.length && lines.length < 4; i += maxChars) lines.push(chars.slice(i, i + maxChars).join(''));
  return canvasSprite((ctx) => {
    ctx.font = `700 ${size}px ${FONT}`;
    const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const pad = size * 0.55, lh = size * 1.25;
    const w = tw + pad * 2 + 10, bodyH = lines.length * lh + pad * 1.2, h = bodyH + size * 0.6;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    roundRect(ctx, 5, 5, w - 10, bodyH - 10, Math.min(36, (bodyH - 10) / 2));
    ctx.fill(); ctx.stroke();
    // tail
    ctx.beginPath(); ctx.moveTo(w / 2 - 18, bodyH - 8); ctx.lineTo(w / 2, h - 4); ctx.lineTo(w / 2 + 18, bodyH - 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(w / 2 - 15, bodyH - 14, 30, 8);
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, w / 2, pad * 0.6 + 5 + lh * (i + 0.5)));
    return { w, h };
  }, 0.24 * lines.length + 0.32);
}

interface Particle { sp: THREE.Sprite; vel: THREE.Vector3; life: number; max: number }

export class FX {
  private parts: Particle[] = [];
  private cache = new Map<string, THREE.Sprite>();
  constructor(private scene: THREE.Scene) {}

  spawn(txt: string, color: string, pos: THREE.Vector3, vel: THREE.Vector3, life = 1.8, scale = 1) {
    if (this.parts.length > 160) return;
    const key = txt + color;
    let base = this.cache.get(key);
    if (!base) { base = textSprite(txt, color); this.cache.set(key, base); }
    const sp = base.clone();
    sp.material = base.material.clone();
    sp.scale.multiplyScalar(scale);
    sp.position.copy(pos);
    this.scene.add(sp);
    this.parts.push({ sp, vel: vel.clone(), life, max: life });
  }

  update(dt: number) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      p.sp.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 0.4);
      p.sp.material.opacity = Math.min(1, (p.life / p.max) * 2.5);
      if (p.life <= 0) {
        this.scene.remove(p.sp);
        p.sp.material.dispose();
        this.parts.splice(i, 1);
      }
    }
  }
}
