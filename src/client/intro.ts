// 雞TA's opening: a flight over the real island (see flyover.ts), with only the name laid over the
// picture near the end, and a sound made here to go with it. Once per device (again with ?intro or
// from 怎麼玩); a tap skips it.

// the flight's sound (nothing to download): the sea and a dawn chord, wind as it flies, a whoosh on
// each sweep, a little tune, a boom as the name slams down with a bright stab, a shimmer and a
// fanfare as it lands at the chick. `from`: how far into it to start (s). Some fifty short notes
// over eight seconds, then the audio is closed: nothing left running.
export const FLY_SLAM = 6.2;
function jingle(a: AudioContext, t0: number, from: number) {
  // (loud enough on a phone's little speaker: everything through a compressor, so it never clips)
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.connect(a.destination);
  const out = a.createGain(); out.gain.value = 1.6; out.connect(comp);
  const at = (s: number) => t0 + (s - from);
  const tone = (s: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', f2?: number) => {
    if (s < from - 0.02) return;
    const o = a.createOscillator(), g = a.createGain(), t = at(s);
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.3, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  };
  const noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 2), a.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const noise = (s: number, dur: number, vol: number, type: BiquadFilterType, f: number, f2: number, q = 1) => {
    if (s + dur < from) return;
    const src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(), t = at(Math.max(s, from));
    src.buffer = noiseBuf; src.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(fl); fl.connect(g); g.connect(out); src.start(t); src.stop(t + dur + 0.05);
  };
  noise(0, 2.2, 0.2, 'lowpass', 600, 1400);                                         // the sea
  for (const f of [392, 523.3, 659.3]) tone(0.05, f, 2.6, 0.07, 'triangle');        // dawn
  noise(0.8, 5.2, 0.08, 'bandpass', 800, 2000, 0.7);                                // the wind, all the way
  for (const s of [1.5, 2.9, 4.3, 5.5]) noise(s - 0.15, 0.6, 0.35, 'bandpass', 700, 4000, 1.3); // a whoosh on each sweep
  // a bright little tune under the flight, a note a beat
  [659.3, 784, 880, 784, 659.3, 587.3, 523.3, 587.3, 659.3, 784, 987.8, 880].forEach((f, i) => { tone(1.9 + i * 0.35, f, 0.32, 0.13, 'triangle'); tone(1.9 + i * 0.35, f * 2, 0.22, 0.03, 'sine'); });
  noise(FLY_SLAM, 0.7, 0.5, 'lowpass', 2600, 200); tone(FLY_SLAM, 220, 0.6, 0.5, 'sine', 90); tone(FLY_SLAM, 330, 0.35, 0.2, 'triangle', 140); // (a phone's speaker can't play much below 200 Hz) // the slam: boom
  for (const f of [523.3, 659.3, 784, 1046.5]) tone(FLY_SLAM, f, 0.5, 0.09, 'square');
  [0.4, 0.46, 0.52, 0.58, 0.64].forEach((d, i) => tone(FLY_SLAM + d, 2093 * 2 ** (i / 6), 0.35, 0.07)); // shimmer
  [[FLY_SLAM + 0.75, 784, 0.16], [FLY_SLAM + 0.91, 784, 0.16], [FLY_SLAM + 1.07, 1046.5, 1.3]].forEach(([s, f, d]) => { tone(s, f, d, 0.2, 'triangle'); tone(s, f, d * 0.8, 0.06, 'square'); });
  for (const f of [523.3, 659.3, 784]) tone(FLY_SLAM + 1.07, f, 1.4, 0.1, 'triangle');
}

/** The flight's overlay: nothing over the picture but letterbox bars, then the name slammed down
 *  near the end (a flash, a shockwave, sparks, a shine); 點一下跳過 and 🔊. `run(from)` (re)starts
 *  the flight `from` seconds in; `skip()` ends it at once. Resolves when it's over. */
export function playFlight(length: number, run: (from: number) => void, skip: () => void): Promise<void> {
  const el = document.createElement('div'); el.className = 'flyover'; el.setAttribute('role', 'presentation');
  const sparks = Array.from({ length: 10 }, (_, i) => `<i class="in-spark" style="--a:${i * 36 + (i % 2) * 14}deg"></i>`).join('');
  el.innerHTML = `<div class="fl-bar top"></div><div class="fl-bar bot"></div>
    <div class="fl-stage"><div class="in-name"><h1 class="in-title" aria-label="雞TA"><span>雞</span><span>T</span><span>A</span></h1><div class="in-shine" aria-hidden="true">雞TA</div><i class="in-wave"></i>${sparks}</div>
      <p class="in-sub">小雞們的海島生活</p></div>
    <div class="in-flash"></div>
    <p class="in-skip">點一下跳過</p><button class="in-sound" hidden aria-label="開聲音">🔊</button>`;
  document.body.append(el);
  return new Promise((res) => {
    let done = false, ctx: AudioContext | null = null, timer = 0;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 700); setTimeout(() => void ctx?.close(), 3200); };
    const hold = new URLSearchParams(location.search).has('introhold'); // (testing: kept up to look at)
    const go = (from: number) => { clearTimeout(timer); if (!hold) timer = window.setTimeout(finish, (length - from) * 1000 + 200); run(from); };
    el.addEventListener('pointerdown', () => { skip(); finish(); });
    try { ctx = new AudioContext(); } catch { ctx = null; }
    const snd = el.querySelector<HTMLButtonElement>('.in-sound')!;
    if (ctx?.state === 'running') jingle(ctx, ctx.currentTime + 0.02, 0);
    else if (ctx) {
      snd.hidden = false;
      // 🔊: the flight again from the start, with its sound
      snd.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault(); snd.hidden = true;
        void ctx!.resume().then(() => { for (const an of el.getAnimations({ subtree: true })) { an.currentTime = 0; an.play(); } go(0); jingle(ctx!, ctx!.currentTime + 0.02, 0); });
      });
    }
    go(0);
  });
}
