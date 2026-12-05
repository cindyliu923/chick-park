// Little drawings of each catch for the fish book, drawn on a canvas: every species in its own
// real shape (a clownfish's white bands, a puffer's spines, a seahorse's curled tail...).
// `seen` false draws a dark silhouette, like an empty page waiting to be filled.

export const FISH_NOTES: Record<string, string> = {
  clown: '住在海葵裡，身上有三條白色條紋。',
  puffer: '受到驚嚇會鼓成一顆刺刺的球。',
  bream: '紅通通的，是喜慶的魚。',
  mackerel: '身體側面有一排硬硬的稜鱗。',
  star: '有五隻腳，掉了還會再長出來。',
  crab: '橫著走路，會用大鉗子打招呼。',
  octopus: '有八隻腳，還會噴墨汁。',
  seahorse: '由爸爸負責懷寶寶的魚。',
  tuna: '游得超快，一輩子都不停下來。',
  lantern: '晚上才出現，身上會發出藍綠色的光。',
  swordfish: '長長的嘴像一把劍。',
  whaleshark: '世界上最大的魚，其實很溫柔。',
  boot: '……不知道是誰掉的。',
  treasure: '傳說是沉船啾啾號的寶藏！',
};

const INK = '#4a3426';

export function drawFish(id: string, color: string, seen: boolean, w = 160, h = 100) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const x = c.getContext('2d')!; x.scale(2, 2);
  // a page of water behind it
  const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, seen ? '#e9f7ff' : '#e3ddd2'); bg.addColorStop(1, seen ? '#bfe6fb' : '#d6cfc2');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (seen) { x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 1.5; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(20 + k * 12, 70 - k * 18, 3 + k, 0, Math.PI * 2); x.stroke(); } }
  const fill = seen ? color : '#5a4f45', dark = seen ? shade(color, 0.7) : '#4a4038';
  x.save(); x.translate(w / 2, h / 2);
  x.lineWidth = 2.5; x.strokeStyle = seen ? INK : '#3a322b'; x.lineJoin = 'round';
  const body = (rx: number, ry: number, tailW: number, tailH: number) => {
    // tail
    x.fillStyle = dark; x.beginPath(); x.moveTo(-rx * 0.8, 0); x.lineTo(-rx - tailW, -tailH); x.quadraticCurveTo(-rx - tailW * 0.5, 0, -rx - tailW, tailH); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = fill; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  };
  const eye = (ex: number, ey: number, r = 3.5) => { if (!seen) return; x.fillStyle = '#ffffff'; x.beginPath(); x.arc(ex, ey, r, 0, Math.PI * 2); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(ex + 0.6, ey, r * 0.55, 0, Math.PI * 2); x.fill(); };
  const fin = (fx: number, fy: number, fw: number, fh: number) => { x.fillStyle = dark; x.beginPath(); x.moveTo(fx, fy); x.quadraticCurveTo(fx + fw * 0.3, fy - fh, fx + fw, fy); x.closePath(); x.fill(); x.stroke(); };
  switch (id) {
    case 'clown':
      fin(-12, -18, 26, 10); body(30, 19, 14, 12);
      if (seen) { x.fillStyle = '#ffffff'; for (const bx of [14, -2, -20]) { x.beginPath(); x.ellipse(bx, 0, 4.5, 17 - Math.abs(bx) * 0.15, 0, 0, Math.PI * 2); x.fill(); x.stroke(); } }
      eye(20, -4); break;
    case 'puffer':
      x.fillStyle = fill; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 26, Math.sin(a) * 24); x.lineTo(Math.cos(a + 0.12) * 34, Math.sin(a + 0.12) * 32); x.lineTo(Math.cos(a + 0.24) * 26, Math.sin(a + 0.24) * 24); x.fill(); x.stroke(); }
      body(28, 26, 8, 8);
      if (seen) { x.fillStyle = 'rgba(90,70,40,0.35)'; for (let k = 0; k < 7; k++) { x.beginPath(); x.arc(-10 + (k % 4) * 8, -10 + Math.floor(k / 4) * 10, 2.5, 0, Math.PI * 2); x.fill(); } }
      eye(14, -8, 5); break;
    case 'bream':
      fin(-22, -20, 40, 14); body(36, 21, 16, 14); eye(24, -5);
      if (seen) { x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1; for (let k = -2; k <= 2; k++) { x.beginPath(); x.arc(-4 + k * 9, 0, 10, -1, 1); x.stroke(); } }
      break;
    case 'mackerel':
      fin(-10, -11, 16, 8); body(40, 12, 14, 10); eye(30, -3, 3);
      if (seen) { x.strokeStyle = '#3a5a80'; x.lineWidth = 1.5; for (let k = 0; k < 7; k++) { x.beginPath(); x.moveTo(-28 + k * 8, -8); x.quadraticCurveTo(-24 + k * 8, -3, -28 + k * 8, -1); x.stroke(); } }
      break;
    case 'star':
      x.fillStyle = fill; x.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 13 : 36; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (k) x.lineTo(px, py); else x.moveTo(px, py); } x.closePath(); x.fill(); x.stroke();
      if (seen) { x.fillStyle = '#fff1dc'; for (let k = 0; k < 5; k++) for (let j = 1; j < 4; j++) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; x.beginPath(); x.arc(Math.cos(a) * j * 8, Math.sin(a) * j * 8, 1.8, 0, Math.PI * 2); x.fill(); } }
      break;
    case 'crab':
      x.strokeStyle = seen ? INK : '#3a322b';
      for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) { x.lineWidth = 3; x.beginPath(); x.moveTo(s * 18, 4 + k * 4); x.lineTo(s * 34, 12 + k * 6); x.stroke(); } x.fillStyle = fill; x.beginPath(); x.ellipse(s * 34, -18, 10, 8, s * 0.5, 0, Math.PI * 2); x.fill(); x.lineWidth = 2.5; x.stroke(); x.fillStyle = seen ? '#ffffff' : fill; x.beginPath(); x.moveTo(s * 36, -18); x.lineTo(s * 44, -24); x.lineTo(s * 40, -14); x.fill(); x.beginPath(); x.moveTo(s * 16, -6); x.lineTo(s * 28, -14); x.stroke(); }
      x.fillStyle = fill; x.beginPath(); x.ellipse(0, 2, 24, 16, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 6, -12); x.lineTo(s * 8, -22); x.stroke(); eye(s * 8, -24, 3); }
      break;
    case 'octopus':
      x.fillStyle = fill;
      for (let k = 0; k < 8; k++) { const sx = -28 + k * 8; x.beginPath(); x.moveTo(sx, 4); x.quadraticCurveTo(sx - 6, 26, sx + 4 + Math.sin(k) * 6, 36); x.lineTo(sx + 8, 34); x.quadraticCurveTo(sx + 4, 22, sx + 7, 4); x.fill(); x.stroke(); }
      x.beginPath(); x.ellipse(0, -8, 28, 24, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      if (seen) { x.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(-10 + k * 7, -16 + (k % 2) * 6, 2, 0, Math.PI * 2); x.fill(); } }
      eye(-8, -4, 4); eye(8, -4, 4); break;
    case 'seahorse':
      x.fillStyle = fill; x.beginPath();
      x.moveTo(6, -30); x.quadraticCurveTo(22, -30, 20, -18); x.lineTo(30, -20); x.lineTo(30, -14); x.lineTo(18, -12); x.quadraticCurveTo(16, 6, 8, 18); x.quadraticCurveTo(0, 32, 12, 34); x.quadraticCurveTo(22, 34, 18, 26); x.quadraticCurveTo(14, 22, 10, 28); x.quadraticCurveTo(-8, 22, -2, 0); x.quadraticCurveTo(-6, -24, 6, -30);
      x.fill(); x.stroke();
      if (seen) { x.strokeStyle = shade(color, 0.7); x.lineWidth = 1.5; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(-2 + k * 1.5, -14 + k * 6); x.lineTo(10 + k * 0.5, -12 + k * 6); x.stroke(); } }
      fin(-4, -8, -8, 6); eye(12, -22, 3); break;
    case 'tuna':
      fin(-6, -15, 18, 14); body(44, 16, 16, 16); eye(34, -3, 3.5);
      if (seen) { x.fillStyle = '#c9d4e6'; x.beginPath(); x.ellipse(2, 7, 38, 6, 0, 0, Math.PI); x.fill(); x.fillStyle = '#ffd447'; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(-34 + k * 5, -10); x.lineTo(-32 + k * 5, -14); x.lineTo(-30 + k * 5, -10); x.fill(); } }
      break;
    case 'lantern':
      if (seen) { const gl = x.createRadialGradient(0, 0, 4, 0, 0, 46); gl.addColorStop(0, 'rgba(126,231,214,0.7)'); gl.addColorStop(1, 'rgba(126,231,214,0)'); x.fillStyle = gl; x.fillRect(-60, -50, 120, 100); }
      body(26, 15, 12, 10);
      if (seen) { x.fillStyle = '#ffffff'; for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(-16 + k * 6, 8, 2, 0, Math.PI * 2); x.fill(); } }
      x.strokeStyle = seen ? INK : '#3a322b'; x.lineWidth = 2; x.beginPath(); x.moveTo(14, -12); x.quadraticCurveTo(26, -34, 34, -22); x.stroke();
      x.fillStyle = seen ? '#fff6a8' : '#5a4f45'; x.beginPath(); x.arc(34, -22, 5, 0, Math.PI * 2); x.fill(); x.stroke();
      eye(16, -4, 4.5); break;
    case 'swordfish':
      x.fillStyle = dark; x.beginPath(); x.moveTo(-8, -14); x.lineTo(4, -34); x.lineTo(14, -14); x.closePath(); x.fill(); x.stroke();
      body(36, 14, 18, 18);
      x.fillStyle = seen ? '#c9d4e6' : fill; x.beginPath(); x.moveTo(32, -4); x.lineTo(72, -1); x.lineTo(32, 3); x.closePath(); x.fill(); x.stroke();
      eye(24, -4, 3.5); break;
    case 'whaleshark':
      fin(-8, -14, 22, 18); body(56, 18, 18, 18);
      if (seen) { x.fillStyle = '#ffffff'; for (let k = 0; k < 18; k++) { x.beginPath(); x.arc(-44 + (k % 9) * 10, -8 + Math.floor(k / 9) * 9 + (k % 2) * 3, 1.8, 0, Math.PI * 2); x.fill(); } x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.moveTo(44, 6); x.lineTo(56, 4); x.stroke(); }
      eye(46, -4, 2.5); break;
    case 'boot':
      x.fillStyle = fill; x.beginPath(); x.moveTo(-14, -34); x.lineTo(10, -34); x.lineTo(10, 6); x.quadraticCurveTo(36, 8, 36, 22); x.lineTo(-14, 22); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = dark; x.fillRect(-16, 18, 54, 8); x.strokeRect(-16, 18, 54, 8);
      if (seen) { x.strokeStyle = '#d9c49a'; x.lineWidth = 1.5; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(-4, -26 + k * 8); x.lineTo(6, -24 + k * 8); x.stroke(); } x.fillStyle = '#6f9a5a'; x.beginPath(); x.ellipse(26, 12, 6, 3, -0.5, 0, Math.PI * 2); x.fill(); }
      break;
    case 'treasure':
      x.fillStyle = fill; x.fillRect(-32, -6, 64, 30); x.strokeRect(-32, -6, 64, 30);
      x.beginPath(); x.moveTo(-32, -6); x.quadraticCurveTo(0, -36, 32, -6); x.closePath(); x.fillStyle = dark; x.fill(); x.stroke();
      if (seen) { x.fillStyle = '#ffd447'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(-16 + k * 8, -8 - (k % 2) * 4, 5, 0, Math.PI * 2); x.fill(); x.stroke(); } }
      x.fillStyle = seen ? '#8a5a3b' : dark; for (const bx of [-24, 18]) x.fillRect(bx, -6, 6, 30);
      x.fillStyle = seen ? '#e2b23c' : dark; x.fillRect(-5, 2, 10, 10); x.strokeRect(-5, 2, 10, 10); break;
    default: body(30, 16, 12, 10); eye(18, -4);
  }
  x.restore();
  if (!seen) { x.fillStyle = '#ffffff'; x.font = '900 28px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('？', w - 20, 20); }
  return c;
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}
