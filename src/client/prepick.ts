import { ACCESSORIES, ACC_LABEL, COLORS, SPECIES, SPECIES_COLORS, SPECIES_LABEL, STYLES, STYLE_LABEL, colorFor, fromLegacyLook, isSpecies, isStyle, type Accessory, type Species, type Style } from '../shared/constants';

// The character creator's choices, shown the moment the page opens (before the game itself has
// loaded and built the island): pick an animal, a style, a colour and an accessory while the rest
// loads. What you pick is kept where the game reads it, and the game takes the creator over once it's
// ready (main.ts draws the same buttons again, with your picks still pressed).

interface Pick { name?: string; species: Species; style: Style; color: string; acc: Accessory }
const KEY = 'chick.profile';

export function prepick(redraw = false) {
  if (redraw) for (const id of ['speciesPick', 'stylePick', 'colorPick', 'accPick']) { const el = document.getElementById(id); if (el) el.innerHTML = ''; }
  let saved: Partial<Pick> & { look?: string } = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch { /* private mode */ }
  const p: Pick = {
    name: saved.name ?? '', color: saved.color ?? COLORS[0], acc: saved.acc ?? 'none',
    ...(isSpecies(saved.species) && isStyle(saved.style) ? { species: saved.species, style: saved.style } : fromLegacyLook(saved.look)),
  };
  p.color = colorFor(p.species, p.color);
  const keep = () => { try { const now = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; localStorage.setItem(KEY, JSON.stringify({ ...now, species: p.species, style: p.style, color: p.color, acc: p.acc })); } catch { /* private mode */ } };
  const pills = <T extends string>(id: string, values: readonly T[], label: (v: T, i: number) => string, get: () => T, set: (v: T) => void, swatch = false) => {
    const el = document.getElementById(id); if (!el || el.childElementCount) return; // (the game already drew them)
    values.forEach((v, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.id = `${id}-${i}`;
      if (swatch) { b.style.background = v; b.setAttribute('aria-label', label(v, i)); b.title = label(v, i); } else b.textContent = label(v, i);
      b.setAttribute('aria-pressed', String(get() === v));
      b.onclick = () => { set(v); el.querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(values[j] === v))); keep(); };
      el.appendChild(b);
    });
  };
  const colors = () => { const el = document.getElementById('colorPick'); if (el) el.innerHTML = ''; const list = SPECIES_COLORS[p.species]; pills('colorPick', list.map(([c]) => c), (_v, i) => list[i][1], () => p.color, (v) => (p.color = v), true); };
  pills('speciesPick', SPECIES, (v) => SPECIES_LABEL[v], () => p.species, (v) => { p.species = v; p.color = colorFor(v, p.color); colors(); });
  pills('stylePick', STYLES, (v) => STYLE_LABEL[v], () => p.style, (v) => (p.style = v));
  colors();
  pills('accPick', ACCESSORIES, (v) => ACC_LABEL[v], () => p.acc, (v) => (p.acc = v));
  const name = document.getElementById('name') as HTMLInputElement | null;
  if (name && !name.value && p.name) name.value = p.name;
}
