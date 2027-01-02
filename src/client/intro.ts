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
    <p class="in-skip">小雞們正在布置島嶼…</p>`;
  document.body.append(el);
  return new Promise((res) => {
    let done = false;
    const end = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 600); };
    // (its clock starts once it's on the screen: the first seconds of loading can hold everything up)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const shown = performance.now();
      el.addEventListener('pointerdown', end);
      void ready.then(() => {
        const skip = el.querySelector('.in-skip'); if (skip) skip.textContent = '點一下開始';
        if (new URLSearchParams(location.search).has('introhold')) return; // (testing: held on screen to look at)
        setTimeout(end, Math.max(900, 4300 - (performance.now() - shown)));
      });
    }));
  });
}
