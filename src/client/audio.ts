import { sharedNow } from './clock';
import { MELODY, CHORDS, STEP, hz } from './song';
import { PARTS, bars, chart, chordNotes, songSteps, stepOf, stepTime, type Part, type Song } from '../shared/songs';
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

  /** a burst of white noise: one half-second buffer made once and reused (making a fresh one for
   *  every hi-hat and snare kept a phone busy) */
  private noiseBuf: AudioBuffer | null = null;
  private noise(dur: number) {
    const a = this.ctx!;
    if (!this.noiseBuf) { const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.5), a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b; }
    const s = a.createBufferSource(); s.buffer = this.noiseBuf; s.loop = dur > 0.5; return s;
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
  /** one note on the piano (the home's upright), at time `at` */
  pianoNote(m: number, at: number, vol = 0.22) { if (!this.out) return; this.play(this.pianoBuf(m), at, 0.55, vol, this.out, 0.35); }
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

  /** Rendered once per note and kept, like the piano: the bass, the singer and the sax used to be
   *  built from live oscillators and filters for every note (a dozen nodes each, many times a
   *  second), which made phones hot. Each is the same sound, worked out sample by sample. */
  private render(key: string, secs: number, fill: (d: Float32Array, sr: number) => void) {
    const have = this.bufs.get(key); if (have) return have;
    const a = this.drums.ctx!, sr = a.sampleRate, buf = a.createBuffer(1, Math.floor(sr * secs), sr), d = buf.getChannelData(0);
    fill(d, sr);
    let peak = 0; for (let k = 0; k < d.length; k++) peak = Math.max(peak, Math.abs(d[k]));
    if (peak > 0) for (let k = 0; k < d.length; k++) d[k] /= peak;
    this.bufs.set(key, buf); return buf;
  }
  /** one cycle of a waveform (2048 samples) with the given overtone strengths, made once and kept */
  private tables = new Map<string, Float32Array>();
  private table(key: string, amp: (h: number) => number, n = 24) {
    const have = this.tables.get(key); if (have) return have;
    const T = new Float32Array(2048);
    for (let h = 1; h <= n; h++) { const w = amp(h); if (Math.abs(w) < 1e-4) continue; for (let i = 0; i < 2048; i++) T[i] += w * Math.sin((2 * Math.PI * h * i) / 2048); }
    this.tables.set(key, T); return T;
  }
  /** read a waveform cycle at a phase (0..1), smoothly between its samples */
  private static look(T: Float32Array, ph: number) { const x = (ph - Math.floor(ph)) * 2048, i = x | 0, f = x - i; return T[i] * (1 - f) + T[(i + 1) & 2047] * f; }

  /** a plucked bass: a buzzy saw that mellows as it rings (a closing filter), with a round sine under it */
  private bassBuf(m: number) {
    return this.render(`b${m}`, 1.1, (d, sr) => {
      const f = hz(m), cutAt = (c: number) => (h: number) => Math.min(1, c / (h * f)) / h;
      const bright = this.table(`bb${m}`, cutAt(1900)), dull = this.table(`bd${m}`, cutAt(320));
      for (let k = 0; k < d.length; k++) {
        const t = k / sr, env = Math.min(1, t / 0.008) * (t < 0.18 ? 1 - 0.65 * (t / 0.18) : 0.35 * Math.exp(-(t - 0.18) * 2.2));
        const ph = f * t, mix = Math.exp(-t * 3);
        d[k] = env * ((Band.look(bright, ph) * mix + Band.look(dull, ph) * (1 - mix)) * 0.6 + Math.sin(2 * Math.PI * ph) * 0.9);
      }
    });
  }
  /** a sung "ooh": two slightly detuned voices whose overtones are shaped by the mouth (vowel
   *  formants near 500 and 900 Hz), with a gentle vibrato coming in */
  private voiceBuf(m: number) {
    return this.render(`v${m}`, 1.6, (d, sr) => {
      const f0 = hz(m), form = (x: number) => Math.exp(-(((x - 500) / 130) ** 2)) + 0.5 * Math.exp(-(((x - 900) / 150) ** 2)) + 0.04;
      const T = this.table(`v${m}`, (h) => (h * f0 < 3000 ? form(h * f0) / h : 0), 16);
      for (const det of [0.9965, 1.0035]) {
        let ph = 0;
        for (let k = 0; k < d.length; k++) {
          const t = k / sr; ph += (f0 * det * (1 + 0.012 * Math.sin(2 * Math.PI * 5 * t) * Math.min(1, t / 0.4))) / sr;
          d[k] += Band.look(T, ph) * Math.min(1, t / 0.06);
        }
      }
    });
  }
  /** a saxophone: a reedy tone (odd and even overtones, the body's resonance near 1.1 kHz, the top
   *  rolled off), a puff of breath at the start, and vibrato that grows as the note is held */
  private saxBuf(m: number) {
    return this.render(`s${m}`, 1.6, (d, sr) => {
      const f0 = hz(m), body = (x: number) => 1 + 2.2 * Math.exp(-(((x - 1100) / 400) ** 2)), roll = (x: number) => 1 / (1 + (x / 2600) ** 4);
      const T = this.table(`s${m}`, (h) => (h * f0 < 4500 ? ((h % 2 ? 1 : 0.55) / h) * body(h * f0) * roll(h * f0) : 0), 20);
      let ph = 0, lp = 0;
      for (let k = 0; k < d.length; k++) {
        const t = k / sr; ph += (f0 * (1 + 0.014 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.9))) / sr;
        lp += ((Math.random() * 2 - 1) - lp) * 0.3;
        d[k] = Band.look(T, ph) * Math.min(1, t / 0.06) + lp * 0.5 * Math.max(0, 1 - t / 0.08);
      }
    });
  }
  /** a whole strum (the strings one after another, each a little softer) as one sound */
  private strumBuf(strings: number[], gap: number) {
    const key = `st${strings.join(',')}/${gap}`, have = this.bufs.get(key); if (have) return have;
    const a = this.drums.ctx!, sr = a.sampleRate, len = Math.floor(sr * 1.6), buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0);
    strings.forEach((m, k) => { const src = this.guitarBuf(m).getChannelData(0), off = Math.floor(k * gap * sr), w = 1 - k * 0.06; for (let i = 0; i + off < len && i < src.length; i++) d[i + off] += src[i] * w; });
    let peak = 0; for (let k = 0; k < len; k++) peak = Math.max(peak, Math.abs(d[k]));
    for (let k = 0; k < len; k++) d[k] /= peak || 1;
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
  /** the song was ended early */
  stopSong() { this.session = null; this.heard.clear(); this.last = -1; }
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
      for (const w of [0, 7, 12, 9]) todo.push(() => this.bassBuf(c[0] + w));
      const strings = [c[0] + 12, ...c.slice(1).map((m) => m + 12), c[1] + 24];
      todo.push(() => this.strumBuf(strings, 0.018), () => this.strumBuf([...strings].reverse().slice(0, 4), 0.012), () => this.strumBuf(strings, 0.01));
    }
    // every note the tune sings, for the singer and for the sax around it
    const tune = new Set<number>(); for (const b of bars(song)) for (const m of b.mel) if (typeof m === 'number') tune.add(m);
    for (const m of tune) todo.push(() => this.voiceBuf(m - 12), () => this.saxBuf(m), () => this.saxBuf(m - 3), () => this.saxBuf(m - 4));
    const next = () => { const f = todo.shift(); if (!f) return; f(); setTimeout(next, 16); };
    next();
  }

  /** your own hit, sounded right now: the note your part has on step s of the song */
  strike(part: Part, s: number, lane: number) {
    const a = this.drums.ctx;
    if (!a || a.state !== 'running' || !this.out || !this.drums.enabled || !this.session) return;
    this.voice(part, this.session.song, s, a.currentTime, 1, lane);
  }
  /** one step of the backing beat, by style. Kick and snare only when nobody's drumming. */
  private groove(song: Song, s: number, t: number, v: number, cymbalsOnly: boolean) {
    const i = s % 8, bar = bars(song)[Math.floor(s / 8)], kind = bar?.kind ?? 'verse', full = kind === 'chorus';
    const H = (type: 'kick' | 'snare' | 'hat' | 'ride' | 'rim', vol: number) => { if (!cymbalsOnly || type === 'hat' || type === 'ride') this.drums.hit(type, v * vol, t, this.out!); };
    const fresh = bar && bar.inSec === 0 && i === 0 && kind !== 'intro'; // a new section: a crash
    switch (song.style) {
      case 'pop': // four-on-the-floor in a chorus, kick on 1 and 3 (and the "and" of 2) in a verse; clap on 2 and 4
        if (full ? i % 2 === 0 : i === 0 || i === 4 || i === 3) H('kick', full ? 0.85 : 0.75);
        if (i === 2 || i === 6) { H('snare', 0.7); H('rim', 0.35); }
        H('hat', i % 2 ? 0.35 : 0.6);
        if (fresh) H('ride', 0.9);
        return;
      case 'rock': // driving: kick on 1, the "and" of 3 and 3; a hard backbeat; hats on every eighth
        if (i === 0 || i === 4 || i === 5) H('kick', 0.9);
        if (i === 2 || i === 6) H('snare', 0.85);
        H('hat', i % 2 ? 0.45 : 0.75);
        if (fresh || (full && i === 0)) H('ride', 0.8);
        return;
      case 'ballad': // half time: a soft kick on 1, a rim click on 3, the hat on the beats
        if (i === 0) H('kick', 0.55);
        if (i === 4) H('rim', 0.5);
        if (i % 2 === 0) H('hat', 0.3);
        if (fresh) H('ride', 0.5);
        return;
      case 'jazz': // the ride's "ding, ding-a ding, ding-a" (the "a" swung late), the hat foot on 2 and 4,
        // a feathered kick and the odd brushed snare comping
        if (i === 0 || i === 2 || i === 3 || i === 4 || i === 6 || i === 7) H('ride', i % 2 ? 0.45 : 0.75);
        if (i === 2 || i === 6) H('hat', 0.5);
        if (i % 2 === 0) H('kick', 0.25);
        if ((i === 7 && s % 16 === 7) || (i === 3 && full)) H('snare', 0.25);
        return;
    }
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
        this.play(this.bassBuf(chord[0] + walk), t, step * 1.7, 0.34 * v * (big ? 1.3 : 1), this.out!, 0.1);
        if (big) this.play(this.bassBuf(chord[0] + 12), t, step * 2, 0.2 * v, this.out!, 0.1);
        return;
      }
      case 'guitar': {
        // strummed: down strokes low string to high, quick up strokes high to low and lighter
        const strings = [chord[0] + 12, ...chord.slice(1).map((m) => m + 12), chord[1] + 24];
        const up = roll || i % 2 === 1, order = up ? [...strings].reverse().slice(0, 4) : strings;
        this.play(this.strumBuf(order, up ? 0.012 : big ? 0.01 : 0.018), t, up ? step * 0.9 : step * 1.8, (up ? 0.1 : 0.15) * v * (big ? 1.3 : 1), this.guitarOut(), 0.08);
        return;
      }
      case 'keys': {
        // the right hand plays the chord's notes in turn; on a bar's first beat (or a big note)
        // the left hand adds the chord underneath
        const m = chord[[1, 2, 3, chord[4] ? 4 : 2][i % 4]] + 12;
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
        if (part === 'mic') this.play(this.voiceBuf(note - 12), t, Math.min(dur, 1.4), 0.25 * v * (big ? 1.2 : 1), this.out!, 0.12);
        else this.play(this.saxBuf(note), t, Math.min(dur, 1.4), 0.15 * v * (big ? 1.2 : 1), this.out!, 0.1);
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
      const at = ss.start + stepTime(ss.song, s), t = a.currentTime + Math.max(0, at - now), bar = Math.floor(s / 8), i = s % 8;
      // the groove underneath everyone, in the song's style (with a drummer on stage, only the cymbals:
      // the kick and snare are theirs to play)
      const gv = Math.max(this.vol.drum ?? 0, this.stageVol) * 0.6;
      if (gv > 0.02 && s < total - 8) this.groove(ss.song, s, t, gv, this.mine === 'drum' || (this.vol.drum ?? 0) > 0.02);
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
          this.onNote(part, Math.max(0, at - now), lane === 1 ? 1 : 0);
        } else if (this.stageVol > 0.02 && part !== 'sax' && part !== 'drum') {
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

// ---------------------------------------------------------------------------
// The car radio: three stations of original tunes, played on the same little synth as the
// music box, each with its own feel. Only in your own car; the music box steps aside meanwhile.
// ---------------------------------------------------------------------------
export const STATIONS = [
  { id: 'pop', name: 'FM 98.7 啾啾流行台', step: 0.2 },
  { id: 'chill', name: 'FM 101.3 海風輕音樂', step: 0.34 },
  { id: 'rock', name: 'FM 88.8 雞TA 搖滾台', step: 0.17 },
] as const;
// (each one: eight bars of melody over four chords, in MIDI notes, null for a rest)
const R_ = null;
const POP: (number | null)[][] = [[72, 74, 76, 79, 76, 74, 72, R_], [69, 72, 74, 76, 74, R_, 72, R_], [65, 69, 72, 74, 72, 69, 67, R_], [67, 71, 74, 76, 74, 71, 67, R_], [76, 79, 81, 79, 76, 74, 76, R_], [72, 76, 79, 76, 74, 72, 69, R_], [77, 76, 74, 72, 74, 76, 77, 79], [79, R_, 76, 74, 72, R_, R_, R_]];
const CHILL: (number | null)[][] = [[76, R_, 79, R_, 83, R_, 81, R_], [79, R_, R_, 76, R_, R_, 74, R_], [72, R_, 76, R_, 79, R_, 77, R_], [76, R_, R_, 74, R_, R_, R_, R_]];
const ROCK: (number | null)[][] = [[64, R_, 64, 67, R_, 69, R_, 67], [64, R_, 62, R_, 60, R_, 62, R_], [64, R_, 64, 67, R_, 69, 71, 72], [71, R_, 69, R_, 67, R_, R_, R_]];
const R_CHORDS = {
  pop: [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62]],
  chill: [[41, 57, 60, 64], [43, 59, 62, 65], [45, 60, 64, 67], [40, 59, 62, 67]],
  rock: [[40, 52, 59, 64], [36, 48, 55, 60], [43, 55, 62, 67], [38, 50, 57, 62]],
};
export class CarRadio {
  private out: GainNode | null = null;
  private timer = 0;
  private next = 0;
  private step = 0;
  station = -1; // (-1: off)
  constructor(private drums: Drums) {}
  /** tune to a station (or -1 to switch off): a crackle of static between them, like a real dial */
  tune(k: number) {
    const a = this.drums.ctx; this.station = k;
    if (!a) return;
    if (!this.out) { this.out = a.createGain(); this.out.gain.value = 0.0001; this.out.connect(a.destination); }
    const t = a.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0.0001, t, 0.03);
    // the static, briefly
    { const s = a.createBufferSource(), len = Math.floor(a.sampleRate * 0.25), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; const g = a.createGain(); g.gain.value = 0.06;
      s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); }
    clearInterval(this.timer);
    if (k < 0) return;
    this.out.gain.setTargetAtTime(0.13, t + 0.25, 0.15);
    this.next = t + 0.3; this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }
  off() { if (this.station >= 0) this.tune(-1); }
  private note(freq: number, t: number, dur: number, vol: number, type: OscillatorType) {
    const a = this.drums.ctx!, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out!); o.start(t); o.stop(t + dur + 0.05);
  }
  private schedule() {
    const a = this.drums.ctx;
    if (!a || a.state !== 'running' || this.station < 0) return;
    const st = STATIONS[this.station], S = st.step;
    while (this.next < a.currentTime + 0.4) {
      const t = this.next, i = this.step % 8;
      if (st.id === 'pop') {
        const bar = Math.floor(this.step / 8) % POP.length, m = POP[bar][i], ch = R_CHORDS.pop[bar % 4];
        if (m !== null) { this.note(hz(m), t, S * 1.6, 0.32, 'square'); this.note(hz(m + 12), t, S, 0.05, 'triangle'); }
        if (i % 2 === 0) this.note(hz(ch[0] - 12 + (i === 4 ? 7 : 0)), t, S * 1.8, 0.4, 'triangle');
        if (i === 0 || i === 4) for (const c of ch.slice(1)) this.note(hz(c), t, S * 3.5, 0.06, 'sawtooth');
        if (i === 0 || i === 4) this.drums.hit('kick', 0.5, t, this.out!);
        if (i === 2 || i === 6) this.drums.hit('snare', 0.35, t, this.out!);
        this.drums.hit('hat', 0.18, t, this.out!);
      } else if (st.id === 'chill') {
        const bar = Math.floor(this.step / 8) % CHILL.length, m = CHILL[bar][i], ch = R_CHORDS.chill[bar % 4];
        if (m !== null) this.note(hz(m), t, S * 3, 0.28, 'sine');
        this.note(hz(ch[1 + (i % 3)]), t, S * 2.5, 0.08, 'triangle'); // a gentle arpeggio
        if (i === 0) { this.note(hz(ch[0]), t, S * 7.8, 0.3, 'sine'); for (const c of ch.slice(1)) this.note(hz(c), t, S * 7.8, 0.04, 'sine'); }
        if (i === 4) this.drums.hit('rim', 0.12, t, this.out!);
      } else {
        const bar = Math.floor(this.step / 8) % ROCK.length, m = ROCK[bar][i], ch = R_CHORDS.rock[bar % 4];
        if (m !== null) { this.note(hz(m), t, S * 1.8, 0.2, 'sawtooth'); this.note(hz(m - 12), t, S * 1.8, 0.12, 'square'); }
        this.note(hz(ch[0]), t, S * 0.9, 0.42, 'sawtooth'); // the driving eighth-note bass
        if (i === 0) for (const c of [ch[0] + 12, ch[0] + 19]) this.note(hz(c), t, S * 7, 0.07, 'sawtooth'); // a power chord
        if (i === 0 || i === 3 || i === 4) this.drums.hit('kick', 0.6, t, this.out!);
        if (i === 2 || i === 6) this.drums.hit('snare', 0.5, t, this.out!);
        this.drums.hit(i % 2 ? 'hat' : 'ride', 0.2, t, this.out!);
      }
      this.next += S; this.step++;
    }
  }
}
/** a car horn: two notes a third apart, sounded together, a little buzzy; quieter the further off */
export function horn(drums: Drums, vol = 1) {
  const a = drums.ctx; if (!a || !drums.enabled || vol < 0.03) return;
  const t = a.currentTime, g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 2400; f.connect(g); g.connect(a.destination);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * vol, t + 0.02);
  g.gain.setValueAtTime(0.16 * vol, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  for (const fr of [415, 523]) { const o = a.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + 0.55); }
}
