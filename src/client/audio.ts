// Tiny synthesized drum kit. Audio only starts after the player taps something.
export class Drums {
  ctx: AudioContext | null = null;
  enabled = true;

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private noise(dur: number) {
    const a = this.ctx!, b = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; return s;
  }

  hit(type: 'kick' | 'snare' | 'hat' | 'ride', vol = 1) {
    if (!this.enabled || !this.ctx || vol <= 0.01) return;
    const a = this.ctx, t = a.currentTime, g = a.createGain();
    g.connect(a.destination);
    if (type === 'kick') {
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

  /** Play one eighth-note step of the jazz-ish groove. */
  step(beat: number, vol: number) {
    const b = beat % 8;
    this.hit(b % 4 === 0 ? 'kick' : b % 4 === 2 ? 'snare' : 'hat', vol);
    if (b === 0) this.hit('ride', vol);
  }
}

// ---------------------------------------------------------------------------
// Background music: an original music-box tune over soft chords, synthesized
// live (no audio files). C – Am – F – G, about 100 bpm, loops every ~19 s.
// ---------------------------------------------------------------------------
const _ = null;
const MELODY: (number | null)[][] = [
  [76, 79, 84, 79, 81, 79, 76, _],
  [72, 76, 81, _, 79, 76, 74, _],
  [77, 81, 84, 81, 79, 77, 76, _],
  [74, 79, 83, _, 86, 83, 79, _],
  [84, _, 83, 84, 88, 86, 84, _],
  [81, _, 79, 81, 84, 81, 76, _],
  [77, 81, 84, 86, 84, 81, 79, 77],
  [79, _, 74, 76, 72, _, _, _],
];
const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62]];
const STEP = 0.3; // seconds per eighth note
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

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

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(on ? 0.16 : 0.0001, t, 0.4);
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
