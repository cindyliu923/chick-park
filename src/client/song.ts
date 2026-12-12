// The music box's tune (audio.ts Music): an original melody over C – Am – F – G at 100 bpm.
// (The band stage's songs are in shared/songs.ts.)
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
