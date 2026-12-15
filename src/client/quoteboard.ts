import * as THREE from 'three';

// The LED screens round 小雞證券 (the big quote board in the hall, the index-and-clock panel, the
// terminals' screens, the ticker over the shop door). Each is a canvas on a plane; the stock module
// (stocks.ts) paints them from the market as the prices move.
export type BoardKind = 'hall' | 'index' | 'terminal' | 'ticker' | 'promo';
export interface QuoteBoard { kind: BoardKind; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: THREE.Mesh }
export const quoteBoards: QuoteBoard[] = [];

/** a dark LED panel, w × h metres, painted later */
export function ledPanel(kind: BoardKind, w: number, h: number, px = 160) {
  const canvas = document.createElement('canvas'); canvas.width = Math.round(w * px); canvas.height = Math.round(h * px);
  const g = canvas.getContext('2d')!; g.fillStyle = '#05070a'; g.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  if (kind === 'ticker') { tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(0.5, 1); }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  mesh.userData.w = w; // its length, kept if its plane is swapped for a curved one
  quoteBoards.push({ kind, canvas, tex, mesh });
  return mesh;
}
