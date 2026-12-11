// The band's song, shared by the live band (audio.ts) and the rhythm game (rhythm.ts): an original
// tune over C – Am – F – G at 100 bpm, eight bars of eight eighth notes, looping every 19.2 s on the
// shared clock, so every player is in the same bar at the same moment.
const _ = null;
export const MELODY: (number | null)[][] = [
  [76, 79, 84, 79, 81, 79, 76, _],
  [72, 76, 81, _, 79, 76, 74, _],
  [77, 81, 84, 81, 79, 77, 76, _],
  [74, 79, 83, _, 86, 83, 79, _],
  [84, _, 83, 84, 88, 86, 84, _],
  [81, _, 79, 81, 84, 81, 76, _],
  [77, 81, 84, 86, 84, 81, 79, 77],
  [79, _, 74, 76, 72, _, _, _],
];
export const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62]];
export const STEP = 0.3; // seconds per eighth note
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const SAX: (number | null)[][] = [
  [_, 67, 69, 72, _, 69, 67, 64],
  [69, _, 72, 76, _, 74, 72, _],
  [_, 72, 69, 65, 69, _, 72, 74],
  [74, _, 71, 67, _, 71, 74, _],
  [_, 76, 74, 72, 74, _, 79, _],
  [76, 74, 72, _, 69, 72, _, _],
  [_, 69, 72, 77, _, 76, 74, 72],
  [71, _, 74, 79, 77, 74, 71, _],
];
export const PARTS = ['drum', 'keys', 'bass', 'guitar', 'sax', 'mic'] as const;
export type Part = (typeof PARTS)[number];
export const BAR = STEP * 8;

/** the drum part: d = 咚 (the drum's face: kick on the beat, snare on the backbeat), k = 咔 (the rim) */
const DRUM = ['d.d.d.d.', 'd.d.d.dk', 'd.d.dkd.', 'd.dkd.kk', 'd.d.d.d.', 'd.dkd.dk', 'dkd.dkd.', 'dkdkd.dd'];

/** which of the two buttons (0 the left/low one, 1 the right/high one) a note in a tune takes:
 *  higher than the note before it → right, lower → left, so the hands follow the melody */
function byPitch(tune: (number | null)[][], bar: number, i: number): 0 | 1 | null {
  const m = tune[bar][i];
  if (m === null) return null;
  for (let k = bar * 8 + i - 1; k > bar * 8 + i - 64; k--) {
    const q = ((k % 64) + 64) % 64, p = tune[(q / 8) | 0][q % 8];
    if (p !== null) return m > p ? 1 : m < p ? 0 : 1;
  }
  return 0;
}

/** the note a part has on absolute step s (counted on the shared clock), and its button; null for a rest */
export function noteAt(part: Part, s: number): 0 | 1 | null {
  const bar = (((Math.floor(s / 8)) % 8) + 8) % 8, i = ((s % 8) + 8) % 8;
  switch (part) {
    case 'drum': { const c = DRUM[bar][i]; return c === 'd' ? 0 : c === 'k' ? 1 : null; }
    case 'keys': // the right hand on the beat, a pickup at the end of every other bar
      if (i % 2 === 0) return i % 4 === 0 ? 0 : 1;
      return i === 7 && bar % 2 === 1 ? 1 : null;
    case 'bass': // a walking line on the beat: root, fifth (left), octave, sixth (right)
      return i % 2 === 0 ? (i < 4 ? 0 : 1) : null;
    case 'guitar': // down strokes on 2 and 4 (left), the quick up stroke after (right)
      return i === 2 || i === 6 ? 0 : i === 7 || (i === 3 && bar % 2 === 1) ? 1 : null;
    case 'sax': return byPitch(SAX, bar, i);
    case 'mic': return byPitch(MELODY, bar, i);
  }
}

/** what the two buttons are called for each part */
export const LANES: Record<Part, [string, string]> = {
  drum: ['咚', '咔'], keys: ['低', '高'], bass: ['低', '高'], guitar: ['下', '上'], sax: ['低', '高'], mic: ['低', '高'],
};
export const isPart = (p: string | null | undefined): p is Part => !!p && (PARTS as readonly string[]).includes(p);
