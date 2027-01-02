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
// the opening's sound, made here (nothing to download), in time with the animation: the sea and
// a warm chord as the sun comes up, a boing for each hop and a soft pat as it lands, a pop for each
// letter, and a little bell tune to finish. `from` is how far into the opening it starts (seconds).
// About thirty short notes in four seconds, then the audio is closed: nothing left running.
function jingle(a: AudioContext, t0: number, from: number) {
  const out = a.createGain(); out.gain.value = 0.55; out.connect(a.destination);
  const at = (s: number) => t0 + (s - from);
  const tone = (s: number, f: number, dur: number, vol: number, type: OscillatorType = 'sine', f2?: number) => {
    if (s < from - 0.02) return;
    const o = a.createOscillator(), g = a.createGain(), t = at(s);
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  };
  // the sea: a soft hush of filtered noise, swelling and falling away
  if (from < 1.4) {
    const n = a.createBuffer(1, Math.floor(a.sampleRate * 1.8), a.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), lp = a.createBiquadFilter(), g = a.createGain(); src.buffer = n; lp.type = 'lowpass'; lp.frequency.value = 700;
    const t = at(Math.max(from, 0)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 1.7);
    src.connect(lp); lp.connect(g); g.connect(out); src.start(t); src.stop(t + 1.8);
  }
  // the sun: a warm C major chord, slowly in
  for (const f of [261.6, 329.6, 392]) tone(0.05, f, 1.6, 0.05, 'triangle');
  // three hops: up (a boing, a little higher each time), down (a pat)
  [[0.25, 0.746], [0.746, 1.242], [1.242, 1.8]].forEach(([up, down], i) => { tone(up, 300 + i * 70, 0.26, 0.16, 'sine', 620 + i * 110); tone(down, 150, 0.12, 0.2, 'sine', 70); });
  // the letters: a pop each, climbing
  [[1.75, 523.3], [1.91, 659.3], [2.07, 784]].forEach(([s, f]) => { tone(s, f, 0.22, 0.2, 'square'); tone(s, f * 2, 0.16, 0.07); });
  // and a bell tune to finish: sol do mi sol, do (high), with a shimmer
  [[2.3, 784], [2.45, 1046.5], [2.6, 1318.5], [2.75, 1568], [2.95, 2093]].forEach(([s, f], i) => { tone(s, f, i === 4 ? 1.4 : 0.5, 0.11, 'sine'); tone(s, f * 2.01, 0.4, 0.03, 'sine'); });
  for (const f of [523.3, 659.3, 784, 1046.5]) tone(2.95, f, 1.5, 0.045, 'triangle');
}

/** while the opening covers the whole screen, the island behind it needn't be drawn */
export let introCovering = false;

export function playIntro(renderer: THREE.WebGLRenderer, fx: FX, ready: Promise<void>): Promise<void> {
  if (sessionStorage.getItem('chick.intro') || new URLSearchParams(location.search).has('nointro')) return Promise.resolve();
  sessionStorage.setItem('chick.intro', '1');
  let pic = '';
  try { pic = chickPicture(renderer, fx); } catch { /* no picture: the name alone */ }
  const el = document.createElement('div'); el.className = 'intro'; el.setAttribute('role', 'presentation');
  el.innerHTML = `<div class="in-sun"></div><div class="in-sea"><i></i><i></i></div>
    <div class="in-stage">${pic ? `<div class="in-hop"><img class="in-chick" src="${pic}" alt=""></div><div class="in-shadow"></div>` : ''}
      <h1 class="in-title" aria-label="雞TA">${['雞', 'T', 'A'].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('')}</h1>
      <p class="in-sub">小雞們的海島生活</p></div>
    <p class="in-skip">小雞們正在布置島嶼…</p><button class="in-sound" hidden aria-label="開聲音">🔊</button>`;
  document.body.append(el);
  return new Promise((res) => {
    let done = false;
    let ctx: AudioContext | null = null, timer = 0, from = 0, isReady = false;
    // (when it ends: at least four seconds of it shown, counting from `from`, and the island ready)
    const arm = () => { clearTimeout(timer); if (!isReady || new URLSearchParams(location.search).has('introhold')) return; timer = window.setTimeout(end, Math.max(900, 4300 - (performance.now() - from))); };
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
