import * as THREE from 'three';
import { Chick } from './chick';
import type { FX } from './fx';

// 雞TA's opening: morning over the sea, the chick (the real one, rendered once from the game's own
// model) hops in and lands, and the name pops up letter by letter. About four seconds, once a
// visit, and a tap skips it. It plays over the loading screen, so it costs no waiting.

/** the chick as a picture: drawn once, with the game's renderer, into an image */
function chickPicture(renderer: THREE.WebGLRenderer, fx: FX) {
  const S = 512, scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2b0, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 8); scene.add(sun);
  const c = new Chick({ species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', name: '' });
  (c as unknown as { tag: THREE.Sprite }).tag.visible = false;
  scene.add(c.root);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0.5, 1.5, 6.4); cam.lookAt(0, 1.05, 0);
  c.update(0.016, 0, fx, new THREE.Vector3(0, 0, 1));
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const was = renderer.getRenderTarget(), clear = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(S * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
  renderer.setRenderTarget(was); renderer.setClearAlpha(clear);
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d')!, img = x.createImageData(S, S);
  for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); // (the GPU's rows are upside down)
  x.putImageData(img, 0, 0);
  rt.dispose(); c.dispose();
  return cv.toDataURL('image/png');
}

/** `ready`: the island has been built (until then the opening stays up: it's the loading screen too) */
// the opening's sound, made here (nothing to download), in time with the animation: the sea and a
// chord as the sun comes up, a whoosh as the chick dashes in, a skid and a squeak as it stops, a
// boing for the jump and a pat on landing, a boom as the name slams down, a shimmer for the shine
// and a little fanfare. `from` is how far into the opening it starts (seconds). Some forty short
// notes in four and a half seconds, then the audio is closed: nothing left running.
function jingle(a: AudioContext, t0: number, from: number) {
  const out = a.createGain(); out.gain.value = 0.55; out.connect(a.destination);
  const at = (s: number) => t0 + (s - from);
  const tone = (s: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', f2?: number) => {
    if (s < from - 0.02) return;
    const o = a.createOscillator(), g = a.createGain(), t = at(s);
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  };
  // noise through a filter, its pitch swept: the sea, the whoosh, the skid, the boom's rumble
  const noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 1.6), a.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const noise = (s: number, dur: number, vol: number, type: BiquadFilterType, f: number, f2: number, q = 1) => {
    if (s < from - 0.02) return;
    const src = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(), t = at(s);
    src.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(fl); fl.connect(g); g.connect(out); src.start(t); src.stop(t + dur + 0.05);
  };
  noise(0, 1.5, 0.12, 'lowpass', 500, 900);                                        // the sea
  for (const f of [196, 261.6, 329.6]) tone(0.1, f, 1.4, 0.045, 'triangle');        // dawn
  noise(0.6, 0.45, 0.32, 'bandpass', 500, 3800, 1.4);                              // the dash: whoosh
  noise(1.08, 0.3, 0.2, 'bandpass', 3000, 1800, 3); tone(1.1, 1400, 0.2, 0.05, 'sine', 900); // the skid, a squeak
  tone(1.34, 260, 0.3, 0.16, 'sine', 780);                                          // the jump: boing
  tone(1.77, 140, 0.12, 0.2, 'sine', 70);                                           // landing
  noise(1.98, 0.7, 0.35, 'lowpass', 1800, 80); tone(1.98, 120, 0.6, 0.4, 'sine', 38); // the slam: boom
  for (const f of [523.3, 659.3, 784, 1046.5]) tone(1.98, f, 0.5, 0.06, 'square');  // and a bright stab on it
  [2.38, 2.44, 2.5, 2.56, 2.62].forEach((s, i) => tone(s, 2093 * 2 ** (i / 6), 0.35, 0.035)); // the shine: shimmer
  // a little fanfare: sol sol do-o (and the chord under the last)
  [[2.7, 784, 0.16], [2.86, 784, 0.16], [3.02, 1046.5, 1.2]].forEach(([s, f, d]) => { tone(s, f, d, 0.1, 'triangle'); tone(s, f, d * 0.8, 0.03, 'square'); });
  for (const f of [523.3, 659.3, 784]) tone(3.02, f, 1.3, 0.05, 'triangle');
}

/** while the opening covers the whole screen, the island behind it needn't be drawn */
export let introCovering = false;

export function playIntro(renderer: THREE.WebGLRenderer, fx: FX, ready: Promise<void>): Promise<void> {
  if (sessionStorage.getItem('chick.intro') || new URLSearchParams(location.search).has('nointro')) return Promise.resolve();
  sessionStorage.setItem('chick.intro', '1');
  let pic = '';
  try { pic = chickPicture(renderer, fx); } catch { /* no picture: the name alone */ }
  const el = document.createElement('div'); el.className = 'intro'; el.setAttribute('role', 'presentation');
  const sparks = Array.from({ length: 10 }, (_, i) => `<i class="in-spark" style="--a:${i * 36 + (i % 2) * 14}deg"></i>`).join('');
  el.innerHTML = `<div class="in-rays"></div><div class="in-sun"></div><div class="in-dawn"></div>
    <div class="in-cloud c1"></div><div class="in-cloud c2"></div><div class="in-cloud c3"></div><div class="in-isle"></div>
    <div class="in-sea"><i></i><i></i><i></i></div>
    <div class="in-stage shake">
      ${pic ? `<div class="in-run"><div class="in-lines"><i></i><i></i><i></i><i></i></div><div class="in-jump"><img class="in-chick" src="${pic}" alt=""></div><i class="in-dust"></i><i class="in-dust"></i><i class="in-dust"></i></div><div class="in-shadow"></div>` : ''}
      <div class="in-name"><h1 class="in-title" aria-label="雞TA"><span>雞</span><span>T</span><span>A</span></h1><div class="in-shine" aria-hidden="true">雞TA</div><i class="in-wave"></i>${sparks}</div>
      <p class="in-sub">小雞們的海島生活</p></div>
    <div class="in-flash"></div>
    <p class="in-skip">小雞們正在布置島嶼…</p><button class="in-sound" hidden aria-label="開聲音">🔊</button>`;
  document.body.append(el);
  return new Promise((res) => {
    let done = false;
    let ctx: AudioContext | null = null, timer = 0, from = 0, isReady = false;
    // (when it ends: at least four seconds of it shown, counting from `from`, and the island ready)
    const arm = () => { clearTimeout(timer); if (!isReady || new URLSearchParams(location.search).has('introhold')) return; timer = window.setTimeout(end, Math.max(900, 4600 - (performance.now() - from))); };
    // (as it fades, the island is drawn again behind it)
    const end = () => { if (done) return; done = true; introCovering = false; el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 600); setTimeout(() => void ctx?.close(), 3200); };
    // (its clock starts once it's on the screen: the first seconds of loading can hold everything up)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const shown = performance.now(); from = shown;
      introCovering = true;
      // the sound: at once if the browser lets a page play it, otherwise on a tap of 🔊 (from where it's got to)
      try { ctx = new AudioContext(); } catch { ctx = null; }
      const snd = el.querySelector<HTMLButtonElement>('.in-sound')!;
      if (ctx?.state === 'running') jingle(ctx, ctx.currentTime + 0.02, 0);
      else if (ctx) {
        snd.hidden = false;
        // 🔊: the whole opening again from the start, with its sound (not skipped, not cut short)
        snd.addEventListener('pointerdown', (e) => {
          e.stopPropagation(); e.preventDefault(); snd.hidden = true;
          void ctx!.resume().then(() => {
            for (const an of el.getAnimations({ subtree: true })) { an.currentTime = 0; an.play(); }
            from = performance.now(); arm();
            jingle(ctx!, ctx!.currentTime + 0.02, 0);
          });
        });
      }
      el.addEventListener('pointerdown', end);
      void ready.then(() => {
        const skip = el.querySelector('.in-skip'); if (skip) skip.textContent = '點一下開始';
        isReady = true; arm(); // (?introhold keeps it up, for testing)
      });
    }));
  });
}
