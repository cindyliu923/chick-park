// Tiny synthesized drum kit. Audio only starts after the player taps something.
export class Drums {
  private ctx: AudioContext | null = null;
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

  /** Play one eighth-note step of the jazz-ish groove. */
  step(beat: number, vol: number) {
    const b = beat % 8;
    this.hit(b % 4 === 0 ? 'kick' : b % 4 === 2 ? 'snare' : 'hat', vol);
    if (b === 0) this.hit('ride', vol);
  }
}
