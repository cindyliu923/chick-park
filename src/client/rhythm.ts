import { sharedNow } from './clock';
import { BAR, LANES, STEP, noteAt, type Part } from './song';

// The band rhythm game. Sitting at a band spot, your part's notes flow along a lane into a judge
// ring on the shared clock; hit the left (F) or right (J) button as each one arrives. Everyone on
// stage plays the same song at the same moment. Only you hear your own hits straight away; once a
// bar, which notes you hit goes to the others so they hear them too (two bars later, on the beat).

const PERFECT = 0.07, GOOD = 0.16; // seconds either side of the note
const LEAD = 2.2; // seconds of notes you can see coming
const COLORS = ['#ff5a4f', '#3fa2e8'] as const;
const LABEL: Record<Part, string> = { drum: '打鼓', keys: '鍵盤', bass: '貝斯', guitar: '吉他', sax: '薩克斯風', mic: '主唱' };

type Judge = 'perfect' | 'good' | 'miss';
const WORD: Record<Judge, [string, string]> = { perfect: ['完美', '#ffb400'], good: ['不錯', '#46b96a'], miss: ['失誤', '#8a7f78'] };

export class Rhythm {
  part: Part | null = null;
  score = 0;
  combo = 0;
  maxCombo = 0;
  private judged = new Map<number, Judge>(); // step → how it went
  private bursts: { s: number; at: number; j: Judge }[] = [];
  private lastWord: { j: Judge; at: number } | null = null;
  private sentBar = 0;
  private frames = 0;
  private from = 0; // notes before you sat down don't count
  private hitsThisBar = new Map<number, number>(); // bar → mask
  private best: Record<string, number> = {};
  private wrap = document.getElementById('rhythm')!;
  private canvas = document.getElementById('rhLane') as HTMLCanvasElement;
  private g = this.canvas.getContext('2d')!;
  private pads = document.getElementById('rhPads')!;
  private padBtns = [document.getElementById('rhA') as HTMLButtonElement, document.getElementById('rhB') as HTMLButtonElement];

  /** your hit landed on a note: sound it (step s) */
  onStrike: (part: Part, s: number, lane: 0 | 1) => void = () => {};
  /** a hit with no note near it */
  onGhost: (part: Part, lane: 0 | 1) => void = () => {};
  /** a bar is over: which of its notes you hit */
  onBar: (bar: number, mask: number) => void = () => {};
  /** you left the stage after playing */
  onEnd: (score: number, maxCombo: number, best: boolean) => void = () => {};

  constructor() {
    try { this.best = JSON.parse(localStorage.getItem('chick.rhythm') || '{}') || {}; } catch { /* private mode */ }
    addEventListener('keydown', (e) => {
      if (!this.part || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.code === 'KeyF') { e.preventDefault(); this.press(0); }
      else if (e.code === 'KeyJ') { e.preventDefault(); this.press(1); }
    });
    addEventListener('resize', () => { if (this.part) this.place(); });
    this.padBtns.forEach((b, lane) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(lane as 0 | 1); }));
  }

  get active() { return !!this.part; }

  /** the lane sits just under the top bar, however many rows its buttons wrap to */
  private place() {
    const bar = document.querySelector('.topbar');
    if (bar) this.wrap.style.top = `${Math.round(bar.getBoundingClientRect().bottom + 6)}px`;
  }

  /** each frame: which band part you're at, if any */
  set(part: Part | null) {
    if (part === this.part) return;
    if (this.part) this.stop();
    if (!part) return;
    this.part = part; this.score = 0; this.combo = 0; this.maxCombo = 0; this.judged.clear(); this.bursts = []; this.lastWord = null;
    this.hitsThisBar.clear(); this.sentBar = Math.floor(sharedNow() / BAR); this.from = sharedNow() + 0.8;
    const [a, b] = LANES[part];
    this.padBtns[0].innerHTML = `${a}<small>F</small>`; this.padBtns[1].innerHTML = `${b}<small>J</small>`;
    document.getElementById('rhPart')!.textContent = LABEL[part];
    this.wrap.hidden = false; this.pads.hidden = false; document.body.classList.add('rhythm');
    this.place();
    this.stats();
  }

  private stop() {
    const part = this.part!, best = this.score > (this.best[part] ?? 0);
    if (best) { this.best[part] = this.score; try { localStorage.setItem('chick.rhythm', JSON.stringify(this.best)); } catch { /* ignore */ } }
    if (this.score > 0) this.onEnd(this.score, this.maxCombo, best);
    this.part = null; this.wrap.hidden = true; this.pads.hidden = true; document.body.classList.remove('rhythm');
  }

  /** a button pressed: judge it against the nearest note still waiting */
  press(lane: 0 | 1) {
    const part = this.part; if (!part) return;
    const btn = this.padBtns[lane]; btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
    const now = sharedNow(), c = Math.round(now / STEP);
    let best = -1, bestD = Infinity;
    for (let s = c - 1; s <= c + 1; s++) {
      if (this.judged.has(s) || noteAt(part, s) === null || s * STEP < this.from) continue;
      const d = Math.abs(s * STEP - now);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best < 0 || bestD > GOOD) { this.onGhost(part, lane); return; } // nothing there: no penalty
    if (noteAt(part, best) !== lane) { this.judge(best, 'miss'); return; } // the other button
    this.judge(best, bestD <= PERFECT ? 'perfect' : 'good');
    this.onStrike(part, best, lane);
    const bar = Math.floor(best / 8);
    this.hitsThisBar.set(bar, (this.hitsThisBar.get(bar) ?? 0) | (1 << (((best % 8) + 8) % 8)));
  }

  private judge(s: number, j: Judge) {
    this.judged.set(s, j);
    if (j === 'miss') this.combo = 0;
    else {
      this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.score += (j === 'perfect' ? 300 : 120) + Math.min(this.combo, 50) * 4;
      this.bursts.push({ s, at: performance.now(), j });
    }
    this.lastWord = { j, at: performance.now() };
    this.stats();
  }

  private stats() {
    const p = this.part; if (!p) return;
    document.getElementById('rhScore')!.textContent = String(this.score);
    document.getElementById('rhCombo')!.textContent = this.combo >= 2 ? `${this.combo} 連擊` : '';
    document.getElementById('rhBest')!.textContent = `最佳 ${Math.max(this.best[p] ?? 0, this.score)}`;
  }

  /** each frame: notes that slipped past are misses, finished bars are sent, the lane is drawn */
  update() {
    const part = this.part; if (!part) return;
    const now = sharedNow();
    if (++this.frames % 30 === 0) this.place(); // the top bar can rewrap (a toast, a new button)
    for (let s = Math.floor((now - GOOD) / STEP) - 4; s * STEP < now - GOOD; s++) {
      if (!this.judged.has(s) && noteAt(part, s) !== null && s * STEP >= this.from) this.judge(s, 'miss');
    }
    for (const k of this.judged.keys()) if (k * STEP < now - 3) this.judged.delete(k);
    // a bar is done once its last note can no longer be hit
    const done = Math.floor((now - GOOD - 0.05) / BAR) - 1;
    if (done >= this.sentBar) {
      for (let b = this.sentBar + 1; b <= done; b++) this.onBar(b, this.hitsThisBar.get(b) ?? 0);
      for (const k of this.hitsThisBar.keys()) if (k <= done) this.hitsThisBar.delete(k);
      this.sentBar = done;
    }
    this.draw(now, part);
  }

  private draw(now: number, part: Part) {
    const cv = this.canvas, dpr = Math.min(devicePixelRatio, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cy = H / 2, jx = 58, speed = Math.max(240, (W - jx - 10) / LEAD), R = Math.min(22, H * 0.27); // notes 0.3 s apart never overlap
    // the lane: a wooden strip with a darker track down the middle
    g.fillStyle = 'rgba(74,52,38,.82)'; round(g, 2, 6, W - 4, H - 12, 16); g.fill();
    g.fillStyle = 'rgba(255,250,240,.10)'; g.fillRect(8, cy - R - 6, W - 16, (R + 6) * 2);
    // a line at the start of each bar, and a fainter one on each beat
    for (let s = Math.ceil((now - 0.5) / STEP / 2) * 2; s * STEP < now + LEAD; s += 2) {
      const x = jx + (s * STEP - now) * speed; if (x < 10 || x > W - 8) continue;
      g.strokeStyle = s % 8 === 0 ? 'rgba(255,250,240,.45)' : 'rgba(255,250,240,.14)'; g.lineWidth = s % 8 === 0 ? 2 : 1;
      g.beginPath(); g.moveTo(x, cy - R - 6); g.lineTo(x, cy + R + 6); g.stroke();
    }
    // the judge ring, pulsing on the beat
    const beat = 1 - ((now / (STEP * 2)) % 1);
    g.lineWidth = 3; g.strokeStyle = '#fff8e8'; g.beginPath(); g.arc(jx, cy, R + 3 + beat * beat * 3, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,248,232,.5)'; g.beginPath(); g.arc(jx, cy, R - 6, 0, Math.PI * 2); g.stroke();
    // the notes, latest first so the next one sits on top
    const [la, lb] = LANES[part];
    for (let s = Math.floor((now + LEAD) / STEP); s * STEP > now - 0.6; s--) {
      const lane = noteAt(part, s); if (lane === null || s * STEP < this.from) continue;
      const j = this.judged.get(s); if (j && j !== 'miss') continue;
      const x = jx + (s * STEP - now) * speed; if (x > W - R) continue;
      const fade = j === 'miss' ? 0.35 : x < jx - 4 ? 0.6 : 1;
      g.globalAlpha = fade;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x + 1.5, cy + 2.5, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = j === 'miss' ? '#8a7f78' : COLORS[lane]; g.beginPath(); g.arc(x, cy, R, 0, Math.PI * 2); g.fill();
      g.lineWidth = 2.5; g.strokeStyle = '#fff8e8'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x - R * 0.25, cy - R * 0.4, R * 0.45, R * 0.22, -0.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = `900 ${Math.round(R * 0.95)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(lane ? lb : la, x, cy + 1);
    }
    g.globalAlpha = 1;
    // hits flash out of the ring
    const t = performance.now();
    this.bursts = this.bursts.filter((b) => t - b.at < 350);
    for (const b of this.bursts) {
      const k = (t - b.at) / 350; g.globalAlpha = 1 - k; g.lineWidth = 4 * (1 - k);
      g.strokeStyle = WORD[b.j][1]; g.beginPath(); g.arc(jx, cy, R + 4 + k * 18, 0, Math.PI * 2); g.stroke();
    }
    g.globalAlpha = 1;
    // the last judgement, over the ring
    if (this.lastWord && t - this.lastWord.at < 600) {
      const k = (t - this.lastWord.at) / 600, [w, col] = WORD[this.lastWord.j];
      g.globalAlpha = 1 - k * k; g.font = '900 17px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.lineWidth = 4; g.strokeStyle = '#4a3426'; g.strokeText(w, jx + R + 10, cy - R + 2 - k * 6); g.fillStyle = col; g.fillText(w, jx + R + 10, cy - R + 2 - k * 6);
      g.globalAlpha = 1;
    }
  }
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
