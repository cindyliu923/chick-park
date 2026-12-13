// The mini-games' shared frame, the same shape as the band's rhythm game: pick a difficulty (with
// your best at each), a 3-2-1 count-in, a round against the clock with score and combo across the
// top, and at the end your rank, your numbers, a new best, and the scores of whoever played the same
// game near you. Each game (basketball, fishing, ...) only supplies its own play.

export type Diff = 'easy' | 'normal' | 'hard';
export const DIFF_NAME: Record<Diff, string> = { easy: '簡單', normal: '普通', hard: '困難' };
export interface Nearby { name: string; score: number; rank: string }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export class Minigame {
  readonly card = document.createElement('div');
  readonly hud = document.createElement('div');
  private big = document.createElement('div');
  private best: Record<string, number> = {};
  private nearby: Nearby[] = [];
  private shownFor = '';
  /** a count-in beat (3, 2, 1) and the go */
  onTick: (n: number) => void = () => {};

  constructor() {
    this.card.className = 'card mg-card'; this.card.hidden = true;
    this.hud.className = 'mg-hud'; this.hud.hidden = true;
    this.big.className = 'mg-big'; this.big.hidden = true;
    document.body.append(this.card, this.hud, this.big);
    try { this.best = JSON.parse(localStorage.getItem('chick.mgBest') || '{}') || {}; } catch { /* private mode */ }
  }

  bestOf(game: string, d: Diff) { return this.best[`${game}/${d}`] ?? 0; }

  /** the start card: what the game is, how to play, the difficulties with your best at each */
  pick(game: string, title: string, how: string, start: (d: Diff) => void, leave: () => void) {
    let diff: Diff = 'normal';
    try { const d = localStorage.getItem(`chick.mgDiff.${game}`); if (d === 'easy' || d === 'normal' || d === 'hard') diff = d; } catch { /* ignore */ }
    const draw = () => {
      this.card.innerHTML = `<h3>${esc(title)}</h3><p class="mg-how">${how}</p>
        <div class="mg-diffs">${(['easy', 'normal', 'hard'] as Diff[]).map((d) => `<button class="mg-diff${d === diff ? ' on' : ''}" data-d="${d}">${DIFF_NAME[d]}<small>最佳 ${this.bestOf(game, d)}</small></button>`).join('')}</div>
        <div class="mg-btns"><button class="chip mg-leave">先不要</button><button class="act main mg-go">開始！</button></div>`;
      this.card.querySelectorAll<HTMLButtonElement>('.mg-diff').forEach((b) => b.onclick = () => { diff = b.dataset.d as Diff; try { localStorage.setItem(`chick.mgDiff.${game}`, diff); } catch { /* ignore */ } draw(); });
      (this.card.querySelector('.mg-go') as HTMLButtonElement).onclick = () => { this.card.hidden = true; start(diff); };
      (this.card.querySelector('.mg-leave') as HTMLButtonElement).onclick = () => { this.close(); leave(); };
    };
    draw(); this.card.hidden = false;
  }

  /** 3, 2, 1, 開始！ then go */
  countdown(go: () => void) {
    let n = 3;
    const step = () => {
      this.big.hidden = false; this.big.textContent = n > 0 ? String(n) : '開始！';
      this.big.classList.remove('pop'); void this.big.offsetWidth; this.big.classList.add('pop');
      this.onTick(n);
      if (n-- > 0) setTimeout(step, 750); else setTimeout(() => { this.big.hidden = true; go(); }, 500);
    };
    step();
  }

  /** a word flashed big in the middle (a streak, the final rush) */
  shout(text: string, color = '#ffd447') {
    this.big.hidden = false; this.big.textContent = text; this.big.style.color = color;
    this.big.classList.remove('pop'); void this.big.offsetWidth; this.big.classList.add('pop', 'small');
    clearTimeout((this.big as unknown as { _t: number })._t);
    (this.big as unknown as { _t: number })._t = window.setTimeout(() => { this.big.hidden = true; this.big.classList.remove('small'); this.big.style.color = ''; }, 900);
  }

  /** the top bar during a round */
  bar(left: number, score: number, combo: number, extra = '') {
    this.hud.hidden = false;
    this.hud.innerHTML = `<span class="mg-time${left <= 10 ? ' hot' : ''}">⏱ ${Math.max(0, Math.ceil(left))}</span><b>${score.toLocaleString()}</b>${combo >= 2 ? `<span class="mg-combo">${combo} 連續</span>` : ''}${extra ? `<span class="mg-extra">${extra}</span>` : ''}`;
  }

  /** the end of a round: rank, score, the numbers, a new best, and those nearby */
  result(game: string, title: string, d: Diff, score: number, rank: string, stats: [string, string | number][], again: () => void, leave: () => void) {
    this.hud.hidden = true;
    const key = `${game}/${d}`, isBest = score > (this.best[key] ?? 0);
    if (isBest) { this.best[key] = score; try { localStorage.setItem('chick.mgBest', JSON.stringify(this.best)); } catch { /* ignore */ } }
    this.shownFor = game; this.nearby = [{ name: '你', score, rank }];
    this.card.innerHTML = `<div class="mg-rank r${rank}">${rank}</div><div class="mg-rtitle">${esc(title)}・${DIFF_NAME[d]}${isBest ? '<span class="mg-new">新紀錄！</span>' : ''}</div>
      <div class="mg-score">${score.toLocaleString()}</div>
      <div class="mg-stats">${stats.map(([k, v]) => `<span>${esc(k)} <b>${esc(String(v))}</b></span>`).join('')}</div>
      <div class="mg-near" id="mgNear"></div>
      <div class="mg-btns"><button class="chip mg-leave">離開</button><button class="act main mg-go">再玩一次</button></div>`;
    (this.card.querySelector('.mg-go') as HTMLButtonElement).onclick = () => { this.card.hidden = true; again(); };
    (this.card.querySelector('.mg-leave') as HTMLButtonElement).onclick = () => { this.close(); leave(); };
    this.card.hidden = false;
    this.drawNear();
  }

  /** someone near you finished the same game */
  addNearby(game: string, n: Nearby) {
    if (this.card.hidden || this.shownFor !== game) return;
    this.nearby = [...this.nearby.filter((x) => x.name !== n.name), n];
    this.drawNear();
  }
  private drawNear() {
    const host = this.card.querySelector('#mgNear'); if (!host) return;
    if (this.nearby.length < 2) { host.innerHTML = ''; return; }
    host.innerHTML = `<div class="mg-ntitle">旁邊的大家</div>` + [...this.nearby].sort((a, b) => b.score - a.score).map((x) => `<div class="mg-nrow${x.name === '你' ? ' me' : ''}"><span>${esc(x.name)}</span><b>${esc(x.rank)}</b><span>${x.score.toLocaleString()}</span></div>`).join('');
  }

  close() { this.card.hidden = true; this.hud.hidden = true; this.big.hidden = true; this.shownFor = ''; }
  get open() { return !this.card.hidden; }
}

/** a rank from a score against what each grade takes */
export const rankBy = (score: number, s: number, a: number, b: number, c: number) => (score >= s ? 'S' : score >= a ? 'A' : score >= b ? 'B' : score >= c ? 'C' : 'D');
