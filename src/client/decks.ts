import * as THREE from 'three';
import { toon } from './chick';

// A plank deck as one sheet: a pier or jetty used to be laid plank by plank (each its own mesh,
// with two nail heads each), hundreds of pieces for one floor. Now the deck is a single slab whose
// top is painted with the planks: each board its own shade with grain running along it, a dark gap
// between boards, a row of nail heads over each stringer, a little wear and a knot here and there.

const cache = new Map<string, THREE.CanvasTexture>();
/** the plank pattern: `n` boards across the canvas's height, nails `nail` in from each side (0..1) */
function plankTex(shades: string[], nail: number) {
  const key = shades.join() + nail;
  let t = cache.get(key);
  if (t) return t;
  const W = 256, H = 512, n = 8, ph = H / n, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a2a1c'; x.fillRect(0, 0, W, H); // (what shows through the gaps)
  for (let k = 0; k < n; k++) {
    const y0 = k * ph + 2, h = ph - 5, shade = shades[(k * 3) % shades.length];
    // each board a touch out of line with its neighbours
    const sk = ((k * 5) % 7 - 3) * 0.6;
    x.save(); x.translate(0, y0 + sk);
    x.fillStyle = shade; x.fillRect(0, 0, W, h);
    // grain along the board, a couple of darker streaks, the odd knot
    for (let g = 0; g < 9; g++) { x.fillStyle = `rgba(70,45,25,${0.06 + ((g * 7 + k) % 4) * 0.03})`; x.fillRect(0, (g * 37 + k * 11) % h, W, 1 + ((g + k) % 2)); }
    x.fillStyle = 'rgba(255,240,220,0.10)'; x.fillRect(0, 3, W, 3);
    if (k % 3 === 1) { const kx = (k * 71) % (W - 30) + 15; x.fillStyle = 'rgba(80,50,28,0.55)'; x.beginPath(); x.ellipse(kx, h / 2, 7, 4, 0, 0, Math.PI * 2); x.fill(); }
    // worn paler in the middle where feet go
    const wear = x.createLinearGradient(0, 0, W, 0); wear.addColorStop(0.3, 'rgba(255,255,255,0)'); wear.addColorStop(0.5, 'rgba(255,250,240,0.08)'); wear.addColorStop(0.7, 'rgba(255,255,255,0)'); x.fillStyle = wear; x.fillRect(0, 0, W, h);
    // the nails over each stringer
    for (const nx of [nail * W, (1 - nail) * W]) for (const dy of [h * 0.3, h * 0.7]) {
      x.fillStyle = '#4a4e55'; x.beginPath(); x.arc(nx, dy, 2.6, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(nx - 1, dy - 1.5, 1, 1);
    }
    x.restore();
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

/** a deck `w` wide and `len` long (along local z), `th` thick: planks across it, `pitch` metres a
 *  board; its edges in the darker wood. `nailIn` is how far in from each side the stringers are. */
export function plankDeck(w: number, len: number, th: number, pitch: number, shades: string[], nailIn: number, edge = '#7a5536') {
  const base = plankTex(shades, Math.min(0.45, nailIn / w));
  const t = base.clone(); t.repeat.set(1, len / (pitch * 8)); t.needsUpdate = true;
  const side = toon(edge), top = toon('#ffffff', { map: t });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, len), [side, side, top, side, side, side]);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
