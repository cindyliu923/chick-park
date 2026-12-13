import { sharedNow } from './clock';
import { MELODY, CHORDS, STEP, hz } from './song';
import { PARTS, bars, chart, chordNotes, songSteps, stepOf, type Part, type Song } from '../shared/songs';
// Tiny synthesized drum kit. Audio only starts after the player taps something.
export class Drums {
  ctx: AudioContext | null = null;
  enabled = true;

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
    }
    // paused by the phone (another app, the screen locked, a call: 'suspended', or 'interrupted' on
    // iPhone): start it again
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  private noise(dur: number) {
    const a = this.ctx!, b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; return s;
  }

  hit(type: 'kick' | 'snare' | 'hat' | 'ride' | 'rim', vol = 1, at?: number, dest?: AudioNode) {
    if (!this.enabled || !this.ctx || vol <= 0.01) return;
    const a = this.ctx, t = at ?? a.currentTime, g = a.createGain();
    g.connect(dest ?? a.destination);
    if (type === 'rim') {
      // the stick across the rim: a dry wooden knock (two short tones) with a tick of noise
      for (const [f, v, d] of [[1750, 0.32, 0.05], [820, 0.22, 0.07]] as const) {
        const o = a.createOscillator(), og = a.createGain(); o.type = 'triangle'; o.frequency.value = f;
        og.gain.setValueAtTime(v * vol, t); og.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.01);
      }
      const n = this.noise(0.03), f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 1.5;
      const ng = a.createGain(); ng.gain.setValueAtTime(0.25 * vol, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      n.connect(f); f.connect(ng); ng.connect(g); n.start(t);
    } else if (type === 'kick') {
      const o = a.createOscillator();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
      g.gain.setValueAtTime(0.9 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); o.start(t); o.stop(t + 0.3);
    } else {
      const long = type === 'snare' ? 0.18 : type === 'ride' ? 0.25 : 0.05;
      const n = this.noise(long + 0.02), f = a.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = type === 'snare' ? 1200 : 7000;
      n.connect(f); f.connect(g);
      g.gain.setValueAtTime((type === 'snare' ? 0.45 : type === 'ride' ? 0.22 : 0.12) * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + long);
      n.start(t);
    }
  }

  /** a short noise burst for the band (exposed so the Band can reuse it) */
  noiseSource(dur: number) { return this.noise(dur); }

  /** The convenience-store door chime: ding-dong. */
  chime() {
    if (!this.enabled || !this.ctx) return;
    const a = this.ctx, t = a.currentTime;
    [[1318.5, 0], [1046.5, 0.32]].forEach(([f, d]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.9);
      o.connect(g); g.connect(a.destination); o.start(t + d); o.stop(t + d + 1);
    });
  }

  /** A shrine bell: a few bright partials that ring out. */
  bell() {
    if (!this.enabled || !this.ctx) return;
    const a = this.ctx, t = a.currentTime;
    for (const [f, v] of [[880, 0.25], [1320, 0.12], [1760, 0.08], [2640, 0.04]] as const) {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 1.9);
    }
  }

}

// ---------------------------------------------------------------------------
// Background music: an original music-box tune over soft chords, synthesized
// live (no audio files). C – Am – F – G, about 100 bpm, loops every ~19 s.
// ---------------------------------------------------------------------------

export class Music {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private timer = 0;
  private next = 0;
  private step = 0;
  enabled = true;

  start(ctx: AudioContext | null) {
    if (!ctx || this.ctx) return;
    this.ctx = ctx;
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    // a little echo makes it feel like a music box in a big room
    const delay = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = STEP * 1.5; fb.gain.value = 0.28; wet.gain.value = 0.35;
    out.connect(ctx.destination); out.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(ctx.destination);
    this.out = out;
    this.setEnabled(this.enabled);
    this.next = ctx.currentTime + 0.2;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  private ducked = false;
  setEnabled(on: boolean) {
    this.enabled = on;
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(on ? (this.ducked ? 0.03 : 0.16) : 0.0001, t, 0.4);
  }

  /** Turn the music box down while a live band is playing nearby. */
  duck(on: boolean) {
    if (on === this.ducked) return;
    this.ducked = on;
    this.setEnabled(this.enabled);
  }

  private note(freq: number, t: number, dur: number, vol: number, type: OscillatorType) {
    const a = this.ctx!, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private schedule() {
    const a = this.ctx;
    if (!a || a.state !== 'running') return;
    while (this.next < a.currentTime + 0.4) {
      const bar = Math.floor(this.step / 8) % MELODY.length, i = this.step % 8, t = this.next;
      const m = MELODY[bar][i];
      if (m !== null) {
        this.note(hz(m), t, 1.1, 0.5, 'sine');
        this.note(hz(m + 12), t, 0.5, 0.12, 'triangle'); // bell-like shimmer
      }
      const chord = CHORDS[bar % 4];
      if (i === 0) {
        this.note(hz(chord[0]), t, STEP * 7.5, 0.35, 'sine');
        for (const c of chord.slice(1)) this.note(hz(c), t, STEP * 7.8, 0.07, 'triangle');
      }
      if (i === 4) this.note(hz(chord[0] + 7), t, STEP * 3.5, 0.18, 'sine');
      this.next += STEP;
      this.step++;
    }
  }

  stop() { clearInterval(this.timer); }
}

// ---------------------------------------------------------------------------
// The live band. Every part follows the shared wall clock (Date.now), so all
// players hear the same bar at the same moment. Each part only sounds while
// someone is playing it, and gets louder the closer you stand.
// Same tune and chords as the music box: C - Am - F - G at 100 bpm.
// ---------------------------------------------------------------------------
export type BandVolumes = Partial<Record<'drum' | 'keys' | 'bass' | 'guitar' | 'sax' | 'mic', number>>;

export class Band {
  private out: GainNode | null = null;
  private timer = 0;
  private last = -1; // last scheduled step
  vol: BandVolumes = {};

  constructor(private drums: Drums) {}

  start() {
    const a = this.drums.ctx;
    if (!a || this.out) return;
    this.out = a.createGain(); this.out.gain.value = 0.8;
    // a short slap-back echo like an outdoor stage
    const d = a.createDelay(1), fb = a.createGain(), wet = a.createGain();
    d.delayTime.value = 0.18; fb.gain.value = 0.2; wet.gain.value = 0.22;
    this.out.connect(a.destination); this.out.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(a.destination);
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  get playing() { return !!this.session && (Object.values(this.vol).some((v) => (v ?? 0) > 0.03) || this.stageVol > 0.03); }

  // Notes for the piano and guitar are rendered once into buffers (and kept), so each can be built
  // the way the real instrument sounds without costing anything per note.
  private bufs = new Map<string, AudioBuffer>();
  private guitarBus: AudioNode | null = null;

  /** a piano note: a hammer's thump, then two slightly detuned strings whose partials sit a hair
   *  sharp of whole multiples (stiff steel), the high ones dying away first, with a long soft tail */
  private pianoBuf(m: number) {
    const key = `p${m}`, have = this.bufs.get(key); if (have) return have;
    const a = this.drums.ctx!, sr = a.sampleRate, len = Math.floor(sr * 2.4), buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const f = hz(m), B = 0.00035;
    for (let n = 1; n <= 9; n++) {
      const fn = f * n * Math.sqrt(1 + B * n * n);
      if (fn > sr / 2.2) break;
      const amp = (1 / Math.pow(n, 1.1)) * (0.35 + Math.abs(Math.sin(Math.PI * n * 0.13))); // struck about 1/8 along the string
      const tau = 1.9 / (1 + 0.45 * (n - 1));
      for (const det of [-0.0006, 0.0006]) {
        const w = 2 * Math.PI * fn * (1 + det), ph = Math.random() * 6;
        for (let k = 0; k < len; k++) { const t = k / sr; d[k] += amp * 0.5 * Math.sin(w * t + ph) * (0.65 * Math.exp(-t / (tau * 0.22)) + 0.35 * Math.exp(-t / tau)); }
      }
    }
    // the hammer: a tiny burst of soft noise
    let lp = 0; for (let k = 0; k < sr * 0.012; k++) { lp += ((Math.random() * 2 - 1) - lp) * 0.25; d[k] += lp * 0.5 * (1 - k / (sr * 0.012)); }
    for (let k = 0; k < Math.floor(sr * 0.003); k++) d[k] *= k / (sr * 0.003); // no click
    let peak = 0; for (let k = 0; k < len; k++) peak = Math.max(peak, Math.abs(d[k]));
    for (let k = 0; k < len; k++) d[k] /= peak;
    this.bufs.set(key, buf); return buf;
  }

  /** a guitar string: a plucked burst of noise travelling up and down the string (Karplus-Strong),
   *  softened at each reflection, so it rings bright and mellows as it fades */
  private guitarBuf(m: number) {
    const key = `g${m}`, have = this.bufs.get(key); if (have) return have;
    const a = this.drums.ctx!, sr = a.sampleRate, len = Math.floor(sr * 1.6), buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const N = Math.max(2, Math.round(sr / hz(m)));
    // the pluck: noise, a little softened, with the pick near the bridge (a comb)
    let lp = 0;
    for (let k = 0; k < N; k++) { lp += ((Math.random() * 2 - 1) - lp) * 0.6; d[k] = lp; }
    for (let k = N - 1; k >= Math.floor(N * 0.15); k--) d[k] -= d[k - Math.floor(N * 0.15)] * 0.5;
    for (let k = N; k < len; k++) d[k] = 0.4985 * (d[k - N] + (k - N - 1 >= 0 ? d[k - N - 1] : 0)); // each pass averaged: highs fade first
    for (let k = 0; k < Math.floor(sr * 0.002); k++) d[k] *= k / (sr * 0.002);
    let peak = 0; for (let k = 0; k < len; k++) peak = Math.max(peak, Math.abs(d[k]));
    for (let k = 0; k < len; k++) d[k] /= peak || 1;
    this.bufs.set(key, buf); return buf;
  }

  /** play a rendered note: from t, held for `hold` seconds, then let go (dampers / fingers) */
  private play(buf: AudioBuffer, t: number, hold: number, vol: number, dest: AudioNode, release = 0.12) {
    const a = this.drums.ctx!, src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + hold + release);
    src.connect(g); g.connect(dest); src.start(t); src.stop(t + hold + release + 0.05);
  }

  /** the guitar's wooden body: a warm low resonance, a little air, the harsh top rolled off */
  private guitarOut() {
    if (this.guitarBus) return this.guitarBus;
    const a = this.drums.ctx!, low = a.createBiquadFilter(), mid = a.createBiquadFilter(), top = a.createBiquadFilter();
    low.type = 'peaking'; low.frequency.value = 110; low.Q.value = 1.4; low.gain.value = 6;
    mid.type = 'peaking'; mid.frequency.value = 230; mid.Q.value = 1.2; mid.gain.value = 3;
    top.type = 'highshelf'; top.frequency.value = 3500; top.gain.value = -7;
    low.connect(mid); mid.connect(top); top.connect(this.out!);
    this.guitarBus = low; return low;
  }

  private tone(f: number, t: number, dur: number, vol: number, type: OscillatorType, filter?: number, vib = 0) {
    const a = this.drums.ctx!, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f;
    let node: AudioNode = o;
    if (filter) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; o.connect(fl); node = fl; }
    if (vib) {
      const lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = 5.5; lg.gain.value = f * vib; lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.1);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (type === 'sawtooth' && vib ? 0.05 : 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g); g.connect(this.out!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** a plucked bass string: a sawtooth whose filter closes as the note dies, over a round sine */
  private pluck(f: number, t: number, dur: number, vol: number) {
    const a = this.drums.ctx!, g = a.createGain(), fl = a.createBiquadFilter();
    fl.type = 'lowpass'; fl.Q.value = 4;
    fl.frequency.setValueAtTime(1600, t); fl.frequency.exponentialRampToValueAtTime(300, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.connect(g); g.connect(this.out!);
    const saw = a.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = f; saw.connect(fl);
    const sub = a.createOscillator(), sg = a.createGain(); sub.type = 'sine'; sub.frequency.value = f; sg.gain.value = 0.9; sub.connect(sg); sg.connect(g);
    for (const o of [saw, sub]) { o.start(t); o.stop(t + dur + 0.05); }
  }

  /** a saxophone: a reedy square-and-saw tone through a body resonance, a breathy start,
   *  and vibrato that comes in as the note is held */
  private blow(f: number, t: number, dur: number, vol: number) {
    const a = this.drums.ctx!, g = a.createGain(), body = a.createBiquadFilter(), bright = a.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 1100; body.Q.value = 1.2; body.gain.value = 8;
    bright.type = 'lowpass'; bright.frequency.setValueAtTime(1400, t); bright.frequency.linearRampToValueAtTime(3200, t + 0.08); bright.frequency.linearRampToValueAtTime(2400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.setValueAtTime(vol * 0.9, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    body.connect(bright); bright.connect(g); g.connect(this.out!);
    const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.014, t + dur * 0.6); lfo.connect(lg);
    for (const [type, k, det] of [['sawtooth', 0.6, -4], ['square', 0.4, 4]] as const) {
      const o = a.createOscillator(), og = a.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; og.gain.value = k;
      lg.connect(o.frequency); o.connect(og); og.connect(body); o.start(t); o.stop(t + dur + 0.05);
    }
    // a puff of breath at the start of the note
    const n = a.createBufferSource(), buf = a.createBuffer(1, Math.floor(a.sampleRate * 0.08), a.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length);
    n.buffer = buf; const ng = a.createGain(), nf = a.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2500; ng.gain.value = vol * 0.6;
    n.connect(nf); nf.connect(ng); ng.connect(this.out!); n.start(t);
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }

  /** a sung "ooh": two buzzy voices through vowel formants */
  private sing(f: number, t: number, dur: number, vol: number) {
    const a = this.drums.ctx!, g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out!);
    for (const [fc, q, v] of [[500, 6, 1], [900, 8, 0.5]] as const) {
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = q;
      const gv = a.createGain(); gv.gain.value = v; bp.connect(gv); gv.connect(g);
      for (const det of [-6, 6]) {
        const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 5; lg.gain.value = f * 0.012;
        lfo.connect(lg); lg.connect(o.frequency); o.connect(bp);
        o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
      }
    }
  }

  /** the part whose notes this player plays live (their own hits, not the clock) */
  mine: Part | null = null;
  /** the song on stage now: which, and when it starts (shared clock, seconds) */
  session: { song: Song; start: number } | null = null;
  /** how loud the backing band is where you are (0 far off, 1 on stage) */
  stageVol = 0;
  /** which notes each other player actually hit, bar by bar of the song (a bit per eighth note) */
  private heard = new Map<Part, Map<number, number>>();
  /** a remote player's note is about to sound: in how many seconds, and on which button */
  onNote: (part: Part, inSec: number, lane: 0 | 1) => void = () => {};

  /** another player's hits for one bar; played back two bars later, on the beat */
  feed(part: Part, bar: number, mask: number) {
    let m = this.heard.get(part); if (!m) this.heard.set(part, (m = new Map()));
    m.set(bar, mask & 255);
    for (const k of m.keys()) if (k < bar - 4) m.delete(k);
  }
  forget(part: Part) { this.heard.delete(part); }
  /** a new song: nobody has hit anything in it yet */
  startSong(song: Song, start: number) { this.session = { song, start }; this.heard.clear(); this.last = -1; this.prewarm(song); }

  /** Render the song's piano and guitar notes during the count-in, a few at a time, so making them
   *  the first time they're played doesn't stall the game just as the song starts. */
  private prewarm(song: Song) {
    if (!this.drums.ctx) return;
    const todo: (() => void)[] = [];
    for (const name of new Set(bars(song).map((b) => b.chord))) {
      const c = chordNotes(name);
      for (const m of [...c.slice(1), ...c.slice(1).map((x) => x + 12)]) todo.push(() => this.pianoBuf(m));
      for (const m of [c[0] + 12, ...c.slice(1).map((x) => x + 12), c[1] + 24]) todo.push(() => this.guitarBuf(m));
    }
    const next = () => { const f = todo.shift(); if (!f) return; f(); setTimeout(next, 16); };
    next();
  }

  /** your own hit, sounded right now: the note your part has on step s of the song */
  strike(part: Part, s: number, lane: number) {
    const a = this.drums.ctx;
    if (!a || a.state !== 'running' || !this.out || !this.drums.enabled || !this.session) return;
    this.voice(part, this.session.song, s, a.currentTime, 1, lane);
  }
  /** a hit that matched no note: a soft knock so the button still answers */
  ghost(part: Part, lane: 0 | 1) {
    const a = this.drums.ctx;
    if (!a || a.state !== 'running' || !this.out) return;
    if (part === 'drum') this.drums.hit(lane ? 'rim' : 'snare', 0.3, a.currentTime, this.out);
  }

  /** the sound of a part on step s of a song, at audio time t (lane 2 a big note, 3 one hit of a roll) */
  private voice(part: Part, song: Song, s: number, t: number, v: number, lane: number) {
    const B = bars(song), bar = B[Math.floor(s / 8)];
    if (!bar) return;
    const i = s % 8, chord = chordNotes(bar.chord), step = stepOf(song), big = lane === 2, roll = lane === 3;
    switch (part) {
      case 'drum':
        if (roll) { this.drums.hit('snare', v * 0.7, t, this.out!); return; }
        if (lane === 1) { this.drums.hit('rim', v, t, this.out!); return; }
        this.drums.hit(i % 4 === 0 || big ? 'kick' : 'snare', v, t, this.out!);
        if (big || i === 0) this.drums.hit('ride', v * (big ? 1 : 0.6), t, this.out!);
        if (big) this.drums.hit('snare', v * 0.8, t, this.out!);
        return;
      case 'bass': {
        const walk = i % 2 ? 12 : [0, 7, 12, 9][(i / 2) | 0];
        this.pluck(hz(chord[0] + walk), t, step * 1.7, 0.34 * v * (big ? 1.3 : 1));
        if (big) this.pluck(hz(chord[0] + 12), t, step * 2, 0.2 * v);
        return;
      }
      case 'guitar': {
        // strummed: down strokes low string to high, quick up strokes high to low and lighter
        const strings = [chord[0] + 12, ...chord.slice(1).map((m) => m + 12), chord[1] + 24];
        const up = roll || i % 2 === 1, order = up ? [...strings].reverse().slice(0, 4) : strings;
        order.forEach((m, k) => this.play(this.guitarBuf(m), t + k * (up ? 0.012 : big ? 0.01 : 0.018), up ? step * 0.9 : step * 1.8, (up ? 0.1 : 0.15) * v * (big ? 1.3 : 1) * (1 - k * 0.06), this.guitarOut(), 0.08));
        return;
      }
      case 'keys': {
        // the right hand plays the chord's notes in turn; on a bar's first beat (or a big note)
        // the left hand adds the chord underneath
        const m = chord[[1, 2, 3, 2][i % 4]] + 12;
        this.play(this.pianoBuf(m), t, step * 1.5, 0.2 * v, this.out!, 0.25);
        if (i === 0 || big) chord.slice(1).forEach((c, k) => this.play(this.pianoBuf(c), t + k * 0.006, step * 3.6, (big ? 0.14 : 0.09) * v, this.out!, 0.3));
        return;
      }
      case 'sax': case 'mic': {
        // the singer sings the tune (or holds the last note of it); the sax harmonises a chord tone
        // below it, or plays its own riff where the tune rests
        let tune = bar.mel[i];
        if (typeof tune !== 'number') { for (let k = s - 1; k >= Math.max(0, s - 8); k--) { const p = B[(k / 8) | 0].mel[k % 8]; if (typeof p === 'number') { tune = p; break; } } }
        const top = typeof tune === 'number' ? tune : chord[3] + 12;
        const note = part === 'mic' ? top : (() => { const tones = chord.slice(1).map((c) => c + 12); return [...tones, ...tones.map((c) => c - 12)].filter((c) => c < top - 2).sort((a, b) => b - a)[0] ?? tones[0]; })();
        const held = bar.mel[i + 1] === '-' ? (bar.mel[i + 2] === '-' ? 3 : 2) : 1;
        const dur = step * (roll ? 0.6 : held * 1.3);
        if (part === 'mic') this.sing(hz(note - 12), t, dur, 0.25 * v * (big ? 1.2 : 1));
        else this.blow(hz(note), t, dur, 0.15 * v * (big ? 1.2 : 1));
        return;
      }
    }
  }

  private schedule() {
    const a = this.drums.ctx, ss = this.session;
    if (!a || a.state !== 'running' || !this.drums.enabled || !ss) { this.last = -1; return; }
    const step = stepOf(ss.song), total = songSteps(ss.song), now = sharedNow();
    const until = Math.min(total - 1, Math.floor((now + 0.25 - ss.start) / step));
    if (until < 0) return; // still counting in
    if (this.last < 0 || until - this.last > 8) this.last = Math.max(-1, Math.floor((now - ss.start) / step) - 1);
    if (!this.playing && this.stageVol < 0.02) { this.last = until; return; }
    for (let s = this.last + 1; s <= until; s++) {
      const t = a.currentTime + Math.max(0, ss.start + s * step - now), bar = Math.floor(s / 8), i = s % 8;
      // with someone on stage the hi-hat keeps time underneath everyone
      const hv = Math.max(this.vol.drum ?? 0, this.stageVol * 0.6);
      if (hv > 0.02 && s < total - 8) this.drums.hit('hat', hv * (i % 2 ? 0.4 : 0.7), t, this.out!);
      for (const part of PARTS) {
        if (part === this.mine) continue;
        const pv = this.vol[part] ?? 0;
        if (pv > 0.02) {
          // someone plays this part: only the notes they really hit, two bars on
          const mask = this.heard.get(part)?.get(bar - 2) ?? 0;
          if (!(mask & (1 << i))) continue;
          const n = chart(ss.song, part, 'normal').find((x) => x.s === s || (x.lane === 3 && x.s <= s && s < (x.end ?? 0)));
          const lane = n ? (n.lane === 3 ? 3 : n.lane) : 0;
          this.voice(part, ss.song, s, t, pv, lane);
          this.onNote(part, Math.max(0, ss.start + s * step - now), lane === 1 ? 1 : 0);
        } else if (this.stageVol > 0.02 && part !== 'sax') {
          // nobody on it: the band plays it softly underneath, so the song is always there
          const n = chart(ss.song, part, 'normal').find((x) => x.s === s);
          if (n) this.voice(part, ss.song, s, t, this.stageVol * (part === 'mic' ? 0.22 : 0.3), n.lane === 3 ? 0 : n.lane);
        }
      }
    }
    this.last = until;
  }
}

/**
 * The sea, heard from the shore: pink-ish noise through a low-pass filter whose opening and
 * level rise and fall with each wave (a rush up the sand, a hiss back), with a second, slower
 * swell under it. Louder the nearer you are to the water; silent inland and indoors.
 */
export class SeaSound {
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private level = 0;
  constructor(private drums: Drums) {}

  private start() {
    const a = this.drums.ctx; if (!a || this.gain) return;
    // two seconds of soft (pinkened) noise, looped
    const len = a.sampleRate * 2, buf = a.createBuffer(2, len, a.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 0.9; }
    }
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
    this.filter = a.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 500; this.filter.Q.value = 0.3;
    this.gain = a.createGain(); this.gain.gain.value = 0;
    src.connect(this.filter); this.filter.connect(this.gain); this.gain.connect(a.destination); src.start();
  }

  /** each frame: how near the water you are (0 far, 1 on the shore), and the shared clock */
  update(near: number, t: number) {
    const a = this.drums.ctx;
    if (!a || a.state !== 'running') return;
    if (!this.gain) this.start();
    const want = this.drums.enabled ? near : 0;
    this.level += (want - this.level) * 0.05;
    // a wave every ~7 s: it builds, breaks (loud and bright), then drags back out (soft hiss)
    const ph = (t % 7) / 7, swell = 0.6 + 0.4 * Math.sin(t * 0.37);
    const wave = ph < 0.35 ? Math.pow(ph / 0.35, 2) : Math.exp(-(ph - 0.35) * 4.5);
    const now = a.currentTime;
    this.gain!.gain.setTargetAtTime(this.level * (0.05 + 0.2 * wave * swell), now, 0.15);
    this.filter!.frequency.setTargetAtTime(380 + 1500 * wave * swell, now, 0.2);
  }
}
