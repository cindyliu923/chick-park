import { rankBy, type Diff, type Minigame } from './minigame';

// 投籃挑戰 at the sports centre's hoops: a round against the clock. Hold 投籃 (or the space bar) and
// the power climbs and falls back; let go in the green. Meanwhile the aim swings side to side, and
// must be near the middle too. In for 2, clean through (a swish) for 3, more for a streak, and the
// last ten seconds count double.

const SETTINGS: Record<Diff, { secs: number; tolP: number; tolA: number; swing: number; ranks: [number, number, number, number] }> = {
  easy: { secs: 60, tolP: 0.13, tolA: 0.38, swing: 1.5, ranks: [70, 50, 32, 16] },
  normal: { secs: 60, tolP: 0.09, tolA: 0.27, swing: 2.1, ranks: [62, 44, 28, 14] },
  hard: { secs: 45, tolP: 0.065, tolA: 0.19, swing: 2.9, ranks: [52, 36, 22, 10] },
};
const FILL = 1.0; // seconds for the power to climb from empty to full

export class HoopGame {
  active = false;
  private diff: Diff = 'normal';
  private endAt = 0;
  private score = 0;
  private made = 0;
  private tries = 0;
  private swishes = 0;
  private streak = 0;
  private bestStreak = 0;
  private holding = false;
  private holdAt = 0;
  private waitUntil = 0;
  private target = 0.7; // the power this spot needs
  private ui = document.createElement('div');
  private rushed = false;
  /** a shot: in or not, clean or not */
  onShot: (made: boolean, swish: boolean, pts: number) => void = () => {};
  /** the round is over */
  onEnd: (score: number, rank: string) => void = () => {};

  constructor(private mg: Minigame) {
    this.ui.className = 'hoop-ui'; this.ui.hidden = true;
    this.ui.innerHTML = `<div class="hoop-aim"><div class="zone"></div><div class="needle"></div><span>瞄準</span></div>
      <div class="hoop-power"><div class="zone"></div><div class="fill"></div><span>力道</span></div>
      <button class="pad hoop-btn">投籃<small>按住・空白鍵</small></button>`;
    document.body.append(this.ui);
    const btn = this.ui.querySelector('.hoop-btn') as HTMLButtonElement;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, (e) => { e.preventDefault(); this.release(); });
    addEventListener('keydown', (e) => { if (this.active && e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.press(); } }, { capture: true });
    addEventListener('keyup', (e) => { if (this.active && e.code === 'Space') { e.preventDefault(); this.release(); } }, { capture: true });
  }

  /** start a round from this spot, its rim `dist` metres away */
  start(diff: Diff, dist: number) {
    this.diff = diff; this.active = true;
    const S = SETTINGS[diff];
    this.endAt = performance.now() + S.secs * 1000;
    this.score = 0; this.made = 0; this.tries = 0; this.swishes = 0; this.streak = 0; this.bestStreak = 0; this.rushed = false;
    this.target = Math.max(0.5, Math.min(0.86, 0.5 + (dist - 3) * 0.06));
    const z = this.ui.querySelector('.hoop-power .zone') as HTMLElement;
    z.style.bottom = `${(this.target - S.tolP) * 100}%`; z.style.height = `${S.tolP * 200}%`;
    const az = this.ui.querySelector('.hoop-aim .zone') as HTMLElement;
    az.style.left = `${(0.5 - S.tolA / 2) * 100}%`; az.style.width = `${S.tolA * 100}%`;
    this.ui.hidden = false; document.body.classList.add('mg-on');
  }
  stop() { this.active = false; this.holding = false; this.ui.hidden = true; document.body.classList.remove('mg-on'); }

  private power(now: number) { const u = (now - this.holdAt) / 1000 / FILL; const p = u % 2; return p < 1 ? p : 2 - p; }
  private aim(now: number) { return Math.sin((now / 1000) * SETTINGS[this.diff].swing * Math.PI); } // -1 .. 1

  private press() {
    if (!this.active || this.holding || performance.now() < this.waitUntil) return;
    this.holding = true; this.holdAt = performance.now();
  }
  private release() {
    if (!this.active || !this.holding) return;
    this.holding = false;
    const now = performance.now(), S = SETTINGS[this.diff], p = this.power(now), a = this.aim(now) / 2; // aim as a fraction of the bar either side
    const dp = Math.abs(p - this.target), da = Math.abs(a);
    const made = dp <= S.tolP && da <= S.tolA / 2, swish = made && dp <= S.tolP / 2 && da <= S.tolA / 4;
    this.tries++; this.waitUntil = now + 650; let pts = 0;
    if (made) {
      this.made++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (swish) this.swishes++;
      const rush = this.endAt - now < 10_000 ? 2 : 1;
      pts = ((swish ? 3 : 2) + Math.min(3, Math.max(0, this.streak - 2))) * rush; this.score += pts;
      if (this.streak === 3 || this.streak === 5 || this.streak % 10 === 0) this.mg.shout(`${this.streak} 連進！🔥`);
      else if (swish) this.mg.shout('空心！', '#7ee7ff');
    } else { this.streak = 0; this.mg.shout(dp > S.tolP ? (p < this.target ? '太輕了' : '太大力了') : '偏掉了', '#ffffff'); }
    this.onShot(made, swish, pts);
  }

  /** each frame: the meters, the clock, the end */
  update() {
    if (!this.active) return;
    const now = performance.now(), left = (this.endAt - now) / 1000;
    if (!this.rushed && left <= 10) { this.rushed = true; this.mg.shout('最後衝刺！分數加倍', '#ff8a3c'); }
    this.mg.bar(left, this.score, this.streak, `進 ${this.made}/${this.tries}`);
    const fill = this.ui.querySelector('.hoop-power .fill') as HTMLElement, needle = this.ui.querySelector('.hoop-aim .needle') as HTMLElement;
    fill.style.height = `${(this.holding ? this.power(now) : 0) * 100}%`;
    needle.style.left = `${(0.5 + this.aim(now) / 2 * 0.98) * 100}%`;
    if (left <= 0) {
      this.stop();
      const S = SETTINGS[this.diff], rank = rankBy(this.score, ...S.ranks);
      this.onEnd(this.score, rank);
      this.mg.result('hoop', '投籃挑戰', this.diff, this.score, rank, [['進球', `${this.made}/${this.tries}`], ['空心', this.swishes], ['最多連進', this.bestStreak]], () => this.again(), () => this.leave());
    }
  }
  /** play again / leave (set by the game: they need the spot) */
  again: () => void = () => {};
  leave: () => void = () => {};
}
