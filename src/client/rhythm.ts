import { sharedNow } from './clock';
import { COUNT_IN, DIFFS, DIFF_LABEL, LANES, SONGS, SONG_BY_ID, chart, rankOf, songSteps, stepOf, stepTime, type Diff, type Note, type Part, type Song } from '../shared/songs';

// The band rhythm game. Sit at an instrument on the stage, pick a song (or join the one playing);
// after a count-in its notes flow along a lane into a judge ring on the shared clock, so everyone on
// stage plays the same song at the same moment. Left (F) and right (J) buttons; big notes take both
// at once, rolls as many hits as you can. A combo of 30 starts Fever (double points). At the end:
// your rank, and everyone's on stage. Only you hear your own hits straight away; once a bar, which
// notes you hit goes to the others so they hear them too (two bars later, on the beat).

const WIN: Record<Diff, [number, number]> = { easy: [0.09, 0.19], normal: [0.07, 0.16], hard: [0.05, 0.12] }; // perfect, good (seconds either side)
const LEAD = 2.2; // seconds of notes you can see coming
const COLORS = ['#ff5a4f', '#3fa2e8', '#b96bff', '#ffc21a'] as const;
const LABEL: Record<Part, string> = { drum: '打鼓', keys: '鍵盤', bass: '貝斯', guitar: '吉他', sax: '薩克斯風', mic: '主唱' };
const FEVER = 30;

type Judge = 'perfect' | 'good' | 'miss';
const WORD: Record<Judge, [string, string]> = { perfect: ['完美', '#ffb400'], good: ['不錯', '#46b96a'], miss: ['失誤', '#8a7f78'] };
export interface BandResult { name: string; part: string; score: number; rank: string; combo: number }

export class Rhythm {
  part: Part | null = null;
  diff: Diff = 'normal';
  song: Song | null = null;
  start = 0; // when the song starts (shared clock, seconds)
  score = 0;
  combo = 0;
  maxCombo = 0;
  private notes: Note[] = [];
  private judged = new Map<number, Judge>(); // note index → how it went
  private counts = { perfect: 0, good: 0, miss: 0, roll: 0 };
  private bigAt = new Map<number, number>(); // a big note's first hit (performance.now)
  private bursts: { at: number; j: Judge; big: boolean }[] = [];
  private sparks: { x: number; y: number; vx: number; vy: number; at: number; c: string }[] = [];
  private shout: { text: string; at: number; color: string } | null = null;
  private lastWord: { j: Judge; at: number } | null = null;
  private sentBar = -1;
  private frames = 0;
  private from = 0; // notes before you joined don't count
  private hitsThisBar = new Map<number, number>(); // bar → mask
  private best: Record<string, number> = {};
  private done = false;
  private lastTick = 99;
  private bandResults: BandResult[] = [];
  // the roll under way: which, how many hits so far, the last one; and the rolls already warned of
  private rollIdx = -1;
  private rollHits = 0;
  private rollAt = 0;
  private warned = new Set<number>();
  private wrap = document.getElementById('rhythm')!;
  private canvas = document.getElementById('rhLane') as HTMLCanvasElement;
  private g = this.canvas.getContext('2d')!;
  private pads = document.getElementById('rhPads')!;
  private padBtns = [document.getElementById('rhA') as HTMLButtonElement, document.getElementById('rhB') as HTMLButtonElement];
  private pick = document.getElementById('rhPick')!;
  private result = document.getElementById('rhResult')!;

  /** your hit landed on a note: sound it (step s; lane 2 big, 3 a roll hit) */
  onStrike: (part: Part, s: number, lane: number) => void = () => {};
  /** a hit with no note near it */
  onGhost: (part: Part, lane: 0 | 1) => void = () => {};
  /** a bar is over: which of its notes you hit */
  onBar: (bar: number, mask: number) => void = () => {};
  /** you chose a song to start for everyone on stage */
  onPick: (song: string) => void = () => {};
  /** a count-in beat (3, 2, 1) */
  onTick: (n: number) => void = () => {};
  /** combo milestones and Fever, for a cheer on stage */
  onCheer: (combo: number) => void = () => {};
  /** you asked to end the song now */
  onStopSong: () => void = () => {};
  /** the song is over: your score, to show the others on stage */
  onResult: (r: { score: number; combo: number; rank: string }) => void = () => {};

  constructor() {
    try {
      this.best = JSON.parse(localStorage.getItem('chick.rhythm') || '{}') || {};
      const d = localStorage.getItem('chick.rhythmDiff'); if (d && (DIFFS as readonly string[]).includes(d)) this.diff = d as Diff;
    } catch { /* private mode */ }
    addEventListener('keydown', (e) => {
      if (!this.part || e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.code === 'KeyF') { e.preventDefault(); this.press(0); }
      else if (e.code === 'KeyJ') { e.preventDefault(); this.press(1); }
    });
    addEventListener('resize', () => { if (this.part) this.place(); });
    document.getElementById('rhStop')!.addEventListener('click', () => this.onStopSong());
    this.padBtns.forEach((b, lane) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(lane as 0 | 1); }));
  }

  get active() { return !!this.part; }
  /** (for tests) the steps of the notes judged as misses */
  /** (for tests) when each roll starts and ends, in seconds into the song */
  rolls() { return this.notes.filter((n) => n.lane === 3).map((n) => [this.at(n.s) - this.start, this.at(n.end ?? n.s) - this.start]); }
  missed() { return [...this.judged].filter(([, j]) => j === 'miss').map(([i]) => this.notes[i].s); }
  /** when step s sounds (shared clock): swung songs play their off-beats late */
  private at(s: number) { return this.start + (this.song ? stepTime(this.song, s) : s * this.step); }
  private get step() { return this.song ? stepOf(this.song) : 0.3; }
  private get playing() { const now = sharedNow(); return !!this.song && now < this.start + songSteps(this.song) * this.step + 1.2; }

  /** the lane sits just under the top bar, however many rows its buttons wrap to */
  private place() {
    const bar = document.querySelector('.topbar');
    if (bar) this.wrap.style.top = `${Math.round(bar.getBoundingClientRect().bottom + 6)}px`;
    // the song picker and the results sit just under the lane
    const below = `${Math.round(this.wrap.getBoundingClientRect().bottom + 10)}px`;
    this.pick.style.top = below; this.result.style.top = below;
  }

  /** each frame: which band part you're at, if any */
  set(part: Part | null) {
    if (part === this.part) return;
    if (this.part) this.stop();
    if (!part) return;
    this.part = part;
    const [a, b] = LANES[part];
    this.padBtns[0].innerHTML = `${a}<small>F</small>`; this.padBtns[1].innerHTML = `${b}<small>J</small>`;
    document.getElementById('rhPart')!.textContent = LABEL[part];
    this.wrap.hidden = false; this.pads.hidden = false; document.body.classList.add('rhythm');
    this.place();
    if (this.song && this.playing) this.join(); else this.showPick();
  }

  private stop() {
    this.part = null; this.wrap.hidden = true; this.pads.hidden = true; this.pick.hidden = true; this.result.hidden = true;
    document.body.classList.remove('rhythm');
  }

  /** the song was ended early (by whoever picked it): back to choosing one, no result */
  endSong() {
    this.song = null; this.done = true; this.notes = [];
    if (this.part) { this.result.hidden = true; this.showPick(); }
    this.stats();
  }

  /** a song starts on stage (someone picked it): play along from wherever it is */
  startSong(song: Song, start: number) {
    this.song = song; this.start = start;
    if (this.part) this.join();
  }

  private join() {
    if (!this.song || !this.part) return;
    this.notes = chart(this.song, this.part, this.diff);
    this.score = 0; this.combo = 0; this.maxCombo = 0; this.counts = { perfect: 0, good: 0, miss: 0, roll: 0 };
    this.judged.clear(); this.bigAt.clear(); this.bursts = []; this.sparks = []; this.lastWord = null; this.shout = null;
    this.hitsThisBar.clear(); this.warned.clear(); this.rollIdx = -1; this.rollHits = 0; this.done = false; this.bandResults = []; this.lastTick = 99;
    this.from = Math.max(this.start, sharedNow() + 0.8);
    this.sentBar = Math.floor((this.from - this.start) / this.step / 8) - 1;
    this.pick.hidden = true; this.result.hidden = true;
    document.getElementById('rhSong')!.textContent = `${this.song.name}・${DIFF_LABEL[this.diff]}`;
    this.stats();
  }

  /** the song picker: four songs and a difficulty; you start one for everyone on stage */
  private showPick() {
    this.result.hidden = true;
    const p = this.pick;
    p.innerHTML = `<div class="rh-title">選一首歌</div><div class="rh-songs">${SONGS.map((s) => `<button class="rh-song" data-id="${s.id}" style="--c:${s.color}"><b>${s.name}</b><span>${s.mood}・${s.bpm} BPM</span><em>最佳 ${this.best[`${s.id}/${this.part}/${this.diff}`] ?? 0}</em></button>`).join('')}</div>
      <div class="rh-diffs">${DIFFS.map((d) => `<button class="rh-diff${d === this.diff ? ' on' : ''}" data-diff="${d}">${DIFF_LABEL[d]}</button>`).join('')}</div>
      <div class="rh-hint">按下歌名就開始，台上的人會一起演奏；大音符兩個鍵一起按，黃色連打就狂按！</div>`;
    p.querySelectorAll<HTMLButtonElement>('.rh-diff').forEach((b) => b.onclick = () => { this.diff = b.dataset.diff as Diff; try { localStorage.setItem('chick.rhythmDiff', this.diff); } catch { /* ignore */ } this.showPick(); });
    p.querySelectorAll<HTMLButtonElement>('.rh-song').forEach((b) => b.onclick = () => { this.onPick(b.dataset.id!); p.querySelectorAll('button').forEach((x) => ((x as HTMLButtonElement).disabled = true)); });
    p.hidden = false;
  }

  /** the end of a song: your rank, and everyone's on stage as their results come in */
  private showResult() {
    if (!this.song || !this.part) return;
    const total = this.notes.filter((n) => n.lane !== 3).length, rank = rankOf(this.counts.perfect, this.counts.good, total);
    const key = `${this.song.id}/${this.part}/${this.diff}`, best = this.score > (this.best[key] ?? 0);
    if (best) { this.best[key] = this.score; try { localStorage.setItem('chick.rhythm', JSON.stringify(this.best)); } catch { /* ignore */ } }
    this.onResult({ score: this.score, combo: this.maxCombo, rank });
    this.bandResults = [...this.bandResults.filter((x) => x.name !== '你'), { name: '你', part: this.part, score: this.score, rank, combo: this.maxCombo }];
    const r = this.result;
    r.innerHTML = `<div class="rh-rank r${rank}">${rank}</div><div class="rh-rtitle">${esc(this.song.name)}・${DIFF_LABEL[this.diff]}${best ? '<span class="rh-new">新紀錄！</span>' : ''}</div>
      <div class="rh-big">${this.score.toLocaleString()}</div>
      <div class="rh-row"><span>完美 <b>${this.counts.perfect}</b></span><span>不錯 <b>${this.counts.good}</b></span><span>失誤 <b>${this.counts.miss}</b></span><span>連打 <b>${this.counts.roll}</b></span><span>最高連擊 <b>${this.maxCombo}</b></span></div>
      <div class="rh-band" id="rhBand"></div>
      <button class="rh-again">再來一首</button>`;
    (r.querySelector('.rh-again') as HTMLButtonElement).onclick = () => this.showPick();
    r.hidden = false;
    this.drawBand();
  }
  /** another player on stage finished the song */
  addResult(b: BandResult) { this.bandResults = [...this.bandResults.filter((x) => x.name !== b.name), b]; this.drawBand(); }
  private drawBand() {
    const host = document.getElementById('rhBand'); if (!host) return;
    if (this.bandResults.length < 2) { host.innerHTML = ''; return; } // just you: nothing to compare
    const all = this.bandResults.sort((a, b) => b.score - a.score);
    const allGood = all.every((x) => 'SAB'.includes(x.rank));
    host.innerHTML = `<div class="rh-btitle">${allGood && all.length > 1 ? '🎉 樂團大成功！' : '台上的大家'}</div>` + all.map((x) => `<div class="rh-brow${x.name === '你' ? ' me' : ''}"><span>${esc(x.name)}<em>${esc(LABEL[x.part as Part] ?? x.part)}</em></span><b>${x.rank}</b><span>${x.score.toLocaleString()}</span></div>`).join('');
  }

  /** a button pressed: a roll in progress takes it; otherwise judge it against the nearest note */
  press(lane: 0 | 1) {
    const part = this.part; if (!part || !this.song || this.done) return;
    const btn = this.padBtns[lane]; btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
    const now = sharedNow(), st = this.step, [PERFECT, GOOD] = WIN[this.diff];
    // a roll: every hit counts
    const ri = this.notes.findIndex((n) => n.lane === 3 && this.at(n.s) - 0.12 <= now && now <= this.at(n.end ?? n.s) && this.at(n.s) >= this.from);
    if (ri >= 0) {
      const n = this.notes[ri], s = Math.min((n.end ?? n.s) - 1, Math.floor((now - this.start) / st));
      this.rollHits = this.rollIdx === ri ? this.rollHits + 1 : 1; this.rollIdx = ri; this.rollAt = performance.now();
      this.counts.roll++; this.score += 100 * (this.combo >= FEVER ? 2 : 1); this.judged.set(ri, 'perfect');
      this.onStrike(part, s, 3); this.spark(COLORS[3], 3); this.mark(s); this.stats(); this.buzz(8);
      return;
    }
    // the other half of a big note just hit
    for (const [i, at] of this.bigAt) if (performance.now() - at < 110) {
      this.bigAt.delete(i); this.score += 300 * (this.combo >= FEVER ? 2 : 1);
      this.bursts.push({ at: performance.now(), j: 'perfect', big: true }); this.spark(COLORS[2], 10); this.shoutOut('大成功！', '#b96bff');
      this.stats(); return;
    }
    let best = -1, bestD = Infinity;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i], tn = this.at(n.s);
      if (tn > now + GOOD) break;
      if (n.lane === 3 || this.judged.has(i) || tn < this.from) continue;
      const d = Math.abs(tn - now);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0 || bestD > GOOD) { this.onGhost(part, lane); return; } // nothing there: no penalty
    const n = this.notes[best];
    if (n.lane !== 2 && n.lane !== lane) { this.judge(best, 'miss'); return; } // the other button
    const j: Judge = bestD <= PERFECT ? 'perfect' : 'good';
    this.judge(best, j);
    if (n.lane === 2) this.bigAt.set(best, performance.now());
    this.onStrike(part, n.s, n.lane === 2 ? 2 : lane);
    this.mark(n.s); this.buzz(n.lane === 2 ? 25 : 12);
  }

  private mark(s: number) { const bar = Math.floor(s / 8); this.hitsThisBar.set(bar, (this.hitsThisBar.get(bar) ?? 0) | (1 << (s % 8))); }
  private buzz(ms: number) { if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms); }

  private judge(i: number, j: Judge) {
    this.judged.set(i, j);
    this.counts[j]++;
    if (j === 'miss') {
      if (this.combo >= FEVER) this.shoutOut('Fever 結束', '#8a7f78');
      this.combo = 0;
    } else {
      this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
      const fever = this.combo >= FEVER;
      this.score += ((j === 'perfect' ? 300 : 120) + Math.min(this.combo, 50) * 4) * (fever ? 2 : 1);
      this.bursts.push({ at: performance.now(), j, big: this.notes[i].lane === 2 });
      this.spark(j === 'perfect' ? '#ffd447' : '#7fe08a', j === 'perfect' ? 6 : 3);
      if (this.combo === FEVER) { this.shoutOut('🔥 FEVER！分數加倍', '#ff6a2a'); this.onCheer(this.combo); }
      else if ([10, 20, 50, 100, 150, 200].includes(this.combo)) { this.shoutOut(`${this.combo} 連擊！`, '#ffb400'); this.onCheer(this.combo); }
    }
    this.lastWord = { j, at: performance.now() };
    this.stats();
  }
  private shoutOut(text: string, color: string) { this.shout = { text, at: performance.now(), color }; }
  private spark(c: string, n: number) {
    for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 90; this.sparks.push({ x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, at: performance.now(), c }); }
  }

  private stats() {
    const p = this.part; if (!p) return;
    document.getElementById('rhScore')!.textContent = this.song ? this.score.toLocaleString() : '';
    document.getElementById('rhCombo')!.textContent = this.combo >= 2 ? `${this.combo} 連擊${this.combo >= FEVER ? ' 🔥' : ''}` : '';
    this.wrap.classList.toggle('fever', this.combo >= FEVER);
  }

  /** each frame: count-in, misses, bars sent, the end of the song, and the lane drawn */
  update() {
    const part = this.part; if (!part) return;
    if (++this.frames % 30 === 0) this.place();
    const now = sharedNow(), song = this.song;
    const stopBtn = document.getElementById('rhStop')!, showStop = !!song && !this.done && this.playing;
    if (stopBtn.hidden === showStop) stopBtn.hidden = !showStop;
    if (!song || this.done || this.pick.hidden === false && !this.playing) { this.draw(now, part); return; }
    const st = this.step, GOOD = WIN[this.diff][1], end = this.at(songSteps(song));
    // the count-in: 3, 2, 1
    const left = Math.ceil(this.start - now);
    if (left >= 1 && left <= 3 && left < this.lastTick) { this.lastTick = left; this.onTick(left); }
    // a roll on its way: say so in good time (a beat and a half ahead, not when it's already here),
    // and light the buttons up for as long as it lasts
    let rolling = false;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i]; if (n.lane !== 3) continue;
      const t0 = this.at(n.s), t1 = this.at(n.end ?? n.s);
      if (t0 < this.from || t1 < now) continue;
      if (!this.warned.has(i) && t0 - now < 1.6 && t0 > now) { this.warned.add(i); this.shoutOut('連打要來了！準備狂按', '#ffb84d'); }
      if (now >= t0 - 0.12 && now <= t1) rolling = true;
      if (t0 > now + 2) break;
    }
    this.pads.classList.toggle('rolling', rolling);
    // notes that slipped past are misses (a big note's second button is optional; rolls can't be missed)
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i], tn = this.at(n.s);
      if (tn > now - GOOD) break;
      if (n.lane !== 3 && !this.judged.has(i) && tn >= this.from) this.judge(i, 'miss');
    }
    // a bar is done once its last note can no longer be hit
    const doneBar = Math.floor((now - this.start - GOOD - 0.05) / st / 8) - 1;
    while (this.sentBar < doneBar) { this.sentBar++; if (this.sentBar >= 0) this.onBar(this.sentBar, this.hitsThisBar.get(this.sentBar) ?? 0); this.hitsThisBar.delete(this.sentBar); }
    if (now > end + 0.6) { this.done = true; this.pads.classList.remove('rolling'); this.showResult(); }
    this.draw(now, part);
  }

  private draw(now: number, part: Part) {
    const cv = this.canvas, dpr = Math.min(devicePixelRatio, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cy = H / 2, jx = 58, speed = Math.max(240, (W - jx - 10) / LEAD), R = Math.min(22, H * 0.27), st = this.step;
    const fever = this.combo >= FEVER, t = performance.now();
    // the lane: a wooden strip with a darker track down the middle (glowing gold in Fever)
    g.fillStyle = fever ? 'rgba(120,52,20,.9)' : 'rgba(74,52,38,.82)'; round(g, 2, 6, W - 4, H - 12, 16); g.fill();
    if (fever) { g.strokeStyle = `rgba(255,200,60,${0.55 + 0.35 * Math.sin(t / 120)})`; g.lineWidth = 3; round(g, 3, 7, W - 6, H - 14, 15); g.stroke(); }
    g.fillStyle = 'rgba(255,250,240,.10)'; g.fillRect(8, cy - R - 6, W - 16, (R + 6) * 2);
    const song = this.song;
    const live = !!song && this.playing && !this.done;
    // a line at each bar and a fainter one on each beat
    if (live) {
      for (let s = Math.ceil((now - this.start - 0.5) / st / 2) * 2; this.at(s) < now + LEAD; s += 2) {
        const x = jx + (this.at(s) - now) * speed; if (x < 10 || x > W - 8 || s < 0) continue;
        g.strokeStyle = s % 8 === 0 ? 'rgba(255,250,240,.45)' : 'rgba(255,250,240,.14)'; g.lineWidth = s % 8 === 0 ? 2 : 1;
        g.beginPath(); g.moveTo(x, cy - R - 6); g.lineTo(x, cy + R + 6); g.stroke();
      }
    }
    // the judge ring, pulsing on the beat
    const beat = live ? 1 - (((now - this.start) / (st * 2)) % 1 + 1) % 1 : 0;
    g.lineWidth = 3; g.strokeStyle = fever ? '#ffd447' : '#fff8e8'; g.beginPath(); g.arc(jx, cy, R + 3 + beat * beat * 3, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,248,232,.5)'; g.beginPath(); g.arc(jx, cy, R - 6, 0, Math.PI * 2); g.stroke();
    if (live && song) {
      const [la, lb] = LANES[part];
      // rolls first (under the notes), then the notes, latest first so the next sits on top
      for (let i = this.notes.length - 1; i >= 0; i--) {
        const n = this.notes[i]; if (n.lane !== 3) continue;
        const x0 = jx + (this.at(n.s) - now) * speed, x1 = jx + (this.at(n.end ?? n.s) - now) * speed;
        if (x1 < jx - 20 || x0 > W) continue;
        g.fillStyle = COLORS[3]; round(g, Math.max(jx - 4, x0) - R * 0.8, cy - R * 0.8, Math.max(0, x1 - Math.max(jx - 4, x0)) + R * 1.6, R * 1.6, R * 0.8); g.fill();
        g.lineWidth = 2.5; g.strokeStyle = '#fff8e8'; g.stroke();
        { // diagonal stripes sliding along it
          const bx = Math.max(jx - 4, x0) - R * 0.8, bw = Math.max(0, x1 - Math.max(jx - 4, x0)) + R * 1.6;
          g.save(); round(g, bx, cy - R * 0.8, bw, R * 1.6, R * 0.8); g.clip(); g.fillStyle = 'rgba(255,255,255,.28)';
          for (let x = bx - 40 + ((t / 12) % 24); x < bx + bw + 20; x += 24) { g.beginPath(); g.moveTo(x, cy + R); g.lineTo(x + 10, cy + R); g.lineTo(x + 26, cy - R); g.lineTo(x + 16, cy - R); g.fill(); }
          g.restore();
        }
        g.fillStyle = '#7a4a00'; g.font = `900 ${Math.round(R * 0.8)}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
        if (x0 > jx + 2) g.fillText('連打！', Math.max(jx + R + 6, x0 - R * 0.4), cy + 1); // (once it's under way the count takes its place)
      }
      for (let i = this.notes.length - 1; i >= 0; i--) {
        const n = this.notes[i]; if (n.lane === 3) continue;
        const tn = this.at(n.s); if (tn > now + LEAD || tn < now - 0.6 || tn < this.from) continue;
        const j = this.judged.get(i); if (j && j !== 'miss') continue;
        const x = jx + (tn - now) * speed; if (x > W - R) continue;
        const big = n.lane === 2, r = big ? R * 1.3 : R;
        g.globalAlpha = j === 'miss' ? 0.35 : x < jx - 4 ? 0.6 : 1;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x + 1.5, cy + 2.5, r, 0, Math.PI * 2); g.fill();
        if (big && !j) { // both buttons: half each colour
          g.fillStyle = COLORS[0]; g.beginPath(); g.arc(x, cy, r, Math.PI / 2, Math.PI * 1.5); g.fill();
          g.fillStyle = COLORS[1]; g.beginPath(); g.arc(x, cy, r, -Math.PI / 2, Math.PI / 2); g.fill();
        } else { g.fillStyle = j === 'miss' ? '#8a7f78' : COLORS[n.lane]; g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.fill(); }
        g.lineWidth = big ? 3.5 : 2.5; g.strokeStyle = big ? '#ffd447' : '#fff8e8'; g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x - r * 0.25, cy - r * 0.4, r * 0.45, r * 0.22, -0.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = `900 ${Math.round(r * (big ? 0.62 : 0.95))}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(big ? '一起' : n.lane ? lb : la, x, cy + 1);
      }
      g.globalAlpha = 1;
    }
    // through a roll: how many so far, big over the lane, bouncing on each hit
    if (live && this.pads.classList.contains('rolling')) {
      const k = Math.max(0, 1 - (t - this.rollAt) / 160), text = this.rollIdx >= 0 && t - this.rollAt < 900 ? `狂按！×${this.rollHits}` : '狂按！';
      // on the roll bar itself, just past the ring
      g.font = `900 ${Math.round(22 + k * 7)}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.lineWidth = 5; g.strokeStyle = '#4a3426'; g.strokeText(text, jx + R + 10, cy + 1); g.fillStyle = '#fff3d6'; g.fillText(text, jx + R + 10, cy + 1);
    }
    // the count-in, big in the lane
    if (song && !this.done && now < this.start && now > this.start - 4) {
      const left = Math.ceil(this.start - now), k = 1 - (this.start - now - (left - 1));
      g.globalAlpha = 1 - k * 0.6; g.fillStyle = '#ffd447'; g.font = `900 ${Math.round(H * 0.62)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 5; g.strokeStyle = '#4a3426'; g.strokeText(String(left), W / 2, cy + 2); g.fillText(String(left), W / 2, cy + 2); g.globalAlpha = 1;
    } else if (!live && !this.done) {
      g.fillStyle = 'rgba(255,248,232,.85)'; g.font = '700 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(song && this.playing ? '準備中…' : '選一首歌開始演奏 ♪', W / 2, cy);
    }
    // hits flash out of the ring, sparks fly off it
    this.bursts = this.bursts.filter((b) => t - b.at < 380);
    for (const b of this.bursts) {
      const k = (t - b.at) / 380; g.globalAlpha = 1 - k; g.lineWidth = (b.big ? 7 : 4) * (1 - k);
      g.strokeStyle = b.big ? '#b96bff' : WORD[b.j][1]; g.beginPath(); g.arc(jx, cy, R + 4 + k * (b.big ? 30 : 18), 0, Math.PI * 2); g.stroke();
    }
    this.sparks = this.sparks.filter((p) => t - p.at < 500);
    for (const p of this.sparks) {
      const k = (t - p.at) / 1000; g.globalAlpha = 1 - k * 2; g.fillStyle = p.c;
      g.beginPath(); g.arc(jx + p.vx * k, cy + p.vy * k + 120 * k * k, 3, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    // the last judgement over the ring; a shout (combo, Fever) across the lane
    if (this.lastWord && t - this.lastWord.at < 600) {
      const k = (t - this.lastWord.at) / 600, [w, col] = WORD[this.lastWord.j];
      g.globalAlpha = 1 - k * k; g.font = '900 17px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.lineWidth = 4; g.strokeStyle = '#4a3426'; g.strokeText(w, jx + R + 10, cy - R + 2 - k * 6); g.fillStyle = col; g.fillText(w, jx + R + 10, cy - R + 2 - k * 6);
      g.globalAlpha = 1;
    }
    if (this.shout && t - this.shout.at < 1300) {
      const k = (t - this.shout.at) / 1300, s = 1 + Math.max(0, 0.25 - k) * 2;
      g.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1; g.font = `900 ${Math.round(24 * s)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = '#4a3426'; g.strokeText(this.shout.text, W * 0.58, cy); g.fillStyle = this.shout.color; g.fillText(this.shout.text, W * 0.58, cy);
      g.globalAlpha = 1;
    }
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export { SONG_BY_ID, COUNT_IN };
