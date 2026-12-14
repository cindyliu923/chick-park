// The band's songs: four original tunes written for the stage, played by our own synthesized
// instruments. Each is a few sections (intro, verse, chorus, outro) of 8-eighth-note bars: a chord
// per bar and, where it sings, a melody. Every part's chart (the notes you hit) is drawn from that
// at one of three difficulties. Everything here is pure data, so the server can check a song's id
// and length, and the tests can check the charts.

export const PARTS = ['drum', 'keys', 'bass', 'guitar', 'sax', 'mic'] as const;
export type Part = (typeof PARTS)[number];
export const DIFFS = ['easy', 'normal', 'hard'] as const;
export type Diff = (typeof DIFFS)[number];
export const DIFF_LABEL: Record<Diff, string> = { easy: '簡單', normal: '普通', hard: '困難' };

type Kind = 'intro' | 'verse' | 'chorus' | 'outro';
interface Section { kind: Kind; chords: string[]; melody?: string[] }
/** how the band plays underneath: pop (kick, clap on 2 and 4, hi-hats), rock (harder, driving),
 *  ballad (half time, gentle), jazz (a swinging ride cymbal and brushes) */
export type Style = 'pop' | 'rock' | 'ballad' | 'jazz';
export interface Song { id: string; name: string; mood: string; bpm: number; color: string; style: Style; sections: Section[]; /** swing: each off-beat eighth comes this much of a step late (1/3 is a jazz swing) */ swing?: number }

// a melody bar: eight eighth notes, a note name (C5, F#4, Bb4), '-' to hold the one before, '.' a rest
const V = (...bars: string[]) => bars;

const WALK: Section[] = [
  { kind: 'intro', chords: ['C', 'G'] },
  { kind: 'verse', chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'], melody: V(
    '. G4 A4 C5 . A4 G4 E4', 'A4 . C5 E5 . D5 C5 .', '. C5 A4 F4 A4 . C5 D5', 'D5 . B4 G4 . B4 D5 .',
    '. E5 D5 C5 D5 . G5 .', 'E5 D5 C5 . A4 C5 . .', '. A4 C5 F5 . E5 D5 C5', 'B4 . D5 G5 F5 D5 B4 .') },
  { kind: 'chorus', chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'], melody: V(
    'E5 G5 C6 G5 A5 G5 E5 .', 'C5 E5 A5 . G5 E5 D5 .', 'F5 A5 C6 A5 G5 F5 E5 .', 'D5 G5 B5 . D6 B5 G5 .',
    'C6 . B5 C6 E6 D6 C6 .', 'A5 . G5 A5 C6 A5 E5 .', 'F5 A5 C6 D6 C6 A5 G5 F5', 'G5 . D5 E5 C5 - - .') },
  { kind: 'verse', chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'] },
  { kind: 'chorus', chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'] },
  { kind: 'outro', chords: ['F', 'G', 'C'] },
];

const BEACH: Section[] = [
  { kind: 'intro', chords: ['F', 'C'] },
  { kind: 'verse', chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb'], melody: V(
    'A4 . C5 . A4 G4 F4 .', 'G4 . E4 . G4 - C5 .', 'A4 . D5 . C5 A4 F4 .', 'G4 F4 D4 . F4 - - .',
    'A4 . C5 . A4 G4 F4 .', 'G4 . E4 . G4 A4 Bb4 .', 'A4 - F4 . D5 C5 A4 .', 'G4 . A4 G4 F4 - - .') },
  { kind: 'chorus', chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb'], melody: V(
    'C5 C5 A4 C5 F5 - C5 .', 'E5 - D5 C5 G4 - . .', 'F5 F5 E5 D5 A4 - D5 .', 'D5 - C5 Bb4 F4 - . .',
    'C5 C5 A4 C5 F5 - G5 .', 'E5 - G5 - E5 D5 C5 .', 'D5 E5 F5 . A5 - G5 F5', 'G5 - F5 - F5 - - .') },
  { kind: 'verse', chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb'] },
  { kind: 'chorus', chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb'] },
  { kind: 'outro', chords: ['Bb', 'C', 'F'] },
];

const MARKET: Section[] = [
  { kind: 'intro', chords: ['Am', 'G'] },
  { kind: 'verse', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'], melody: V(
    'A4 . A4 C5 E5 . D5 C5', 'A4 . F4 . A4 C5 . .', 'G4 . G4 C5 E5 . D5 C5', 'B4 . G4 . D5 - . .',
    'A4 . A4 C5 E5 . G5 E5', 'F5 . E5 D5 C5 . A4 .', 'G4 C5 E5 C5 G4 . E4 .', 'D5 - B4 - G4 . . .') },
  { kind: 'chorus', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'], melody: V(
    'E5 E5 . E5 D5 C5 D5 E5', 'F5 - E5 - C5 . A4 .', 'G5 G5 . G5 F5 E5 F5 G5', 'D5 - B4 - G4 . . .',
    'E5 E5 . E5 D5 C5 D5 E5', 'A5 - G5 - F5 E5 F5 .', 'E5 - D5 C5 G4 . C5 .', 'B4 . D5 . G5 - - .') },
  { kind: 'verse', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'] },
  { kind: 'chorus', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'] },
  { kind: 'outro', chords: ['F', 'G', 'Am'] },
];

const LULLABY: Section[] = [
  { kind: 'intro', chords: ['G', 'D'] },
  { kind: 'verse', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'], melody: V(
    'B4 - - D5 B4 - A4 .', 'G4 - - B4 E4 - - .', 'E4 - G4 - C5 - B4 A4', 'A4 - - - F#4 - - .',
    'B4 - - D5 B4 - A4 .', 'G4 - - B4 E5 - D5 .', 'C5 - B4 A4 G4 - E4 .', 'D4 - F#4 - A4 - - .') },
  { kind: 'chorus', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'], melody: V(
    'D5 - - B4 D5 - G5 .', 'E5 - - D5 B4 - - .', 'C5 - E5 - G5 - E5 D5', 'D5 - - - A4 - - .',
    'D5 - - B4 D5 - G5 .', 'G5 - F#5 E5 B4 - - .', 'C5 - E5 D5 C5 - A4 .', 'A4 - B4 - A4 - - .') },
  { kind: 'verse', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'] },
  { kind: 'chorus', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'] },
  { kind: 'outro', chords: ['C', 'D', 'G'] },
];

// a pop song: I–V–vi–IV with a hook you can sing back, the melody off the beat
const PARTY: Section[] = [
  { kind: 'intro', chords: ['G', 'D'] },
  { kind: 'verse', chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C'], melody: V(
    '. B4 B4 . A4 G4 A4 .', 'D5 . . A4 - . F#4 .', '. G4 B4 . E5 D5 B4 .', 'C5 - B4 A4 G4 . . .',
    '. B4 B4 . A4 G4 A4 B4', 'D5 . . F#5 - E5 D5 .', '. E5 E5 D5 B4 . G4 .', 'A4 - - . B4 . D5 .') },
  { kind: 'chorus', chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C'], melody: V(
    'G5 . G5 F#5 G5 . D5 .', 'F#5 - D5 . A4 . D5 .', 'E5 . E5 D5 E5 . G5 .', 'E5 - D5 . C5 B4 A4 .',
    'G5 . G5 F#5 G5 . B5 .', 'A5 - F#5 . D5 . D5 .', 'E5 . G5 . B5 A5 G5 .', 'A5 - B5 - G5 - - .') },
  { kind: 'verse', chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C'] },
  { kind: 'chorus', chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C'] },
  { kind: 'outro', chords: ['C', 'D', 'G'] },
];

// light swing jazz: ii–V–I turns with sevenths, the tune leaning on the off-beats
const CAFE: Section[] = [
  { kind: 'intro', chords: ['Dm7', 'G7'] },
  { kind: 'verse', chords: ['Dm7', 'G7', 'Cmaj7', 'Am7', 'Dm7', 'G7', 'Em7', 'A7'], melody: V(
    '. A4 C5 E5 . D5 C5 A4', 'B4 - G4 . F4 . D5 .', 'E5 - - . B4 C5 D5 E5', 'G5 . E5 . C5 . A4 .',
    '. F5 E5 D5 C5 . A4 .', 'B4 . D5 F5 . E5 D5 B4', 'G4 - - . B4 . D5 .', 'C#5 - E5 . G5 - - .') },
  { kind: 'chorus', chords: ['Fmaj7', 'Fm7', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7', 'Cmaj7'], melody: V(
    'A5 - G5 . E5 . C5 .', 'Ab5 - G5 . F5 . C5 .', 'G5 . E5 D5 B4 . G4 .', 'A4 . C#5 . E5 G5 - .',
    'F5 - E5 . D5 . A4 .', 'B4 . D5 . F5 - E5 D5', 'E5 - - . G5 . B5 .', 'C6 - - - G5 . E5 .') },
  { kind: 'verse', chords: ['Dm7', 'G7', 'Cmaj7', 'Am7', 'Dm7', 'G7', 'Em7', 'A7'] },
  { kind: 'chorus', chords: ['Fmaj7', 'Fm7', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7', 'Cmaj7'] },
  { kind: 'outro', chords: ['Dm7', 'G7', 'Cmaj7'] },
];

export const SONGS: Song[] = [
  { id: 'walk', name: '小雞散步', mood: '輕鬆・入門', bpm: 100, color: '#ffd447', style: 'pop', sections: WALK },
  { id: 'party', name: '週末派對', mood: '流行・跟著拍手', bpm: 116, color: '#ff7eb6', style: 'pop', sections: PARTY },
  { id: 'cafe', name: '咖啡館爵士', mood: '輕快爵士・搖擺', bpm: 132, color: '#c98a4b', style: 'jazz', swing: 1 / 3, sections: CAFE },
  { id: 'lullaby', name: '星空搖籃曲', mood: '慢慢的・溫柔', bpm: 76, color: '#8fa8ff', style: 'ballad', sections: LULLABY },
  { id: 'beach', name: '夏日海灘', mood: '明亮・輕快', bpm: 124, color: '#3fc6e8', style: 'pop', sections: BEACH },
  { id: 'market', name: '夜市狂歡', mood: '熱鬧・快', bpm: 148, color: '#ff6f5a', style: 'rock', sections: MARKET },
];
export const SONG_BY_ID: Record<string, Song> = Object.fromEntries(SONGS.map((s) => [s.id, s]));

/** a later verse or chorus with no melody of its own sings the first one again */
export interface Bar { kind: Kind; chord: string; mel: (number | '-' | null)[]; inSec: number; secLen: number; last: boolean }
const cache = new Map<string, Bar[]>();
const NOTE = /^([A-G])(#|b)?(\d)$/;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name: string) {
  const m = NOTE.exec(name); if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export function bars(song: Song): Bar[] {
  const have = cache.get(song.id); if (have) return have;
  const first: Partial<Record<Kind, string[]>> = {};
  const out: Bar[] = [];
  song.sections.forEach((sec, si) => {
    const mel = sec.melody ?? first[sec.kind];
    if (sec.melody && !first[sec.kind]) first[sec.kind] = sec.melody;
    sec.chords.forEach((chord, b) => out.push({
      kind: sec.kind, chord, inSec: b, secLen: sec.chords.length, last: si === song.sections.length - 1 && b === sec.chords.length - 1,
      mel: mel?.[b] ? mel[b].trim().split(/\s+/).map((t) => (t === '.' ? null : t === '-' ? '-' : midi(t))) : Array(8).fill(null),
    }));
  });
  cache.set(song.id, out);
  return out;
}
/** seconds per eighth note */
export const stepOf = (song: Song) => 30 / song.bpm;
export const songSteps = (song: Song) => bars(song).length * 8;
/** when step s sounds, in seconds from the song's start (a swung song plays its off-beats late) */
export const stepTime = (song: Song, s: number) => (s + (s % 2 === 1 ? song.swing ?? 0 : 0)) * stepOf(song);
/** how long a song runs, in seconds (with a breath at the end) */
export const songLength = (song: Song) => songSteps(song) * stepOf(song) + 1.5;
/** a song starts this long after someone picks it: a count-in for everyone on stage */
export const COUNT_IN = 4;

/** the chord's notes: a low root for the bass, then root, third and fifth an octave up (and the
 *  seventh, for a seventh chord: Cmaj7, Dm7, G7) */
export function chordNotes(name: string): number[] {
  const m = /^([A-G])(#|b)?(maj7|m7|7|m)?$/.exec(name);
  if (!m) throw new Error(`bad chord ${name}`);
  const root = 48 + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const r = root > 52 ? root - 12 : root, minor = m[3] === 'm' || m[3] === 'm7';
  const out = [r, r + 12, r + 12 + (minor ? 3 : 4), r + 12 + 7];
  if (m[3] === 'maj7') out.push(r + 12 + 11); else if (m[3] === '7' || m[3] === 'm7') out.push(r + 12 + 10);
  return out;
}

// ---------------------------------------------------------------------------
// Charts. A note is on step `s` of the song: lane 0 (left button), 1 (right button), 2 (big: both
// together) or 3 (a roll: hit as fast as you can until step `end`).
// ---------------------------------------------------------------------------
export interface Note { s: number; lane: 0 | 1 | 2 | 3; end?: number }

/** drum bars: d = 咚 (face), k = 咔 (rim), D = big 咚, R = roll */
const DRUM: Record<Diff, Record<Kind, string[]>> = {
  easy: { intro: ['d...d...'], verse: ['d...d...', 'd...d.k.'], chorus: ['D...d.k.', 'd...d.k.', 'd.k.d.k.', 'd...d...'], outro: ['d...d...'] },
  normal: { intro: ['d.d.d.d.'], verse: ['d.d.d.d.', 'd.d.d.dk', 'd.d.dkd.', 'd.dkd.kk'], chorus: ['D.dkd.dk', 'd.dkdkd.', 'D.dkd.kk', 'd.dkdkdk'], outro: ['d.d.d.dk'] },
  hard: { intro: ['d.dkd.dk'], verse: ['d.dkd.dk', 'dkd.dkdk', 'd.dkdkd.', 'dkdkd.kk'], chorus: ['D.dkdkdk', 'dkdkdkdd', 'D.dkdkkd', 'dkddkdkk'], outro: ['dkdkd.dk'] },
};

const cacheC = new Map<string, Note[]>();
export function chart(song: Song, part: Part, diff: Diff): Note[] {
  const key = `${song.id}/${part}/${diff}`, have = cacheC.get(key); if (have) return have;
  const B = bars(song), out: Note[] = [];
  const add = (s: number, lane: Note['lane'], end?: number) => out.push(end === undefined ? { s, lane } : { s, lane, end });
  B.forEach((bar, bi) => {
    const s0 = bi * 8, chorusEnd = bar.kind === 'chorus' && bar.inSec === bar.secLen - 1, big = bar.kind === 'chorus' && bar.inSec % 4 === 0;
    if (bar.last) { add(s0, 2); return; } // the final chord: everyone together
    switch (part) {
      case 'drum': {
        const pats = DRUM[diff][bar.kind];
        let pat = pats[bar.inSec % pats.length];
        if (chorusEnd) pat = pat.slice(0, 4) + 'RRRR'; // a roll into the next section
        for (let i = 0; i < 8; i++) {
          const c = pat[i];
          if (c === 'R') { add(s0 + i, 3, s0 + 8); break; }
          if (c === 'd' || c === 'k' || c === 'D') add(s0 + i, c === 'k' ? 1 : c === 'D' ? 2 : 0);
        }
        return;
      }
      case 'bass': { // a walking line: root and fifth on the left, octave and sixth on the right
        const steps = diff === 'easy' ? [0, 4] : diff === 'hard' && bar.kind === 'chorus' ? [0, 2, 3, 4, 6, 7] : [0, 2, 4, 6];
        for (const i of steps) add(s0 + i, big && i === 0 ? 2 : i < 4 ? 0 : 1);
        return;
      }
      case 'keys': { // the right hand on the beat, a pickup at the end of some bars
        const steps = diff === 'easy' ? [0, 4] : diff === 'hard' ? [0, 1, 2, 4, 5, 6, 7] : bar.inSec % 2 ? [0, 2, 4, 6, 7] : [0, 2, 4, 6];
        for (const i of steps) add(s0 + i, big && i === 0 ? 2 : i % 4 === 0 ? 0 : 1);
        return;
      }
      case 'guitar': { // down strokes on 2 and 4 (left), the quick up stroke after (right)
        if (chorusEnd && diff !== 'easy') { add(s0, 0); add(s0 + 2, 3, s0 + 8); return; } // a fast strum to finish the chorus
        const steps = diff === 'easy' ? [2, 6] : diff === 'hard' ? [0, 2, 3, 6, 7] : bar.kind === 'chorus' ? [2, 3, 6, 7] : [2, 6, 7];
        for (const i of steps) add(s0 + i, big && i === 2 ? 2 : i % 2 ? 1 : 0);
        return;
      }
      case 'mic':
      case 'sax': {
        // the singer sings the melody; the sax answers in its rests (and plays along in a chorus)
        const notes: number[] = [];
        for (let i = 0; i < 8; i++) {
          const m = bar.mel[i];
          if (part === 'mic' ? typeof m === 'number' : typeof m !== 'number' && i % 2 === 0) notes.push(i); // the sax answers wherever the tune rests or holds
          else if (part === 'sax' && bar.kind === 'chorus' && typeof m === 'number' && i % 4 === 0 && diff !== 'easy') notes.push(i);
        }
        if (part === 'sax' && !bar.mel.some((m) => typeof m === 'number')) { notes.length = 0; notes.push(0, 3, 4, 6); } // no tune here: its own riff
        if (part === 'sax' && !notes.includes(0)) notes.unshift(0); // and always a note on the bar's first beat
        let prev = -9;
        for (const i of notes) {
          if (part === 'sax' && chorusEnd && diff === 'hard' && i >= 6) continue; // the roll takes the end of the bar
          if (diff === 'easy' && (part === 'mic' ? i % 4 && bar.mel[i + 1] !== '-' : i % 2 || i - prev < 4)) continue; // easy: the beats and the long notes
          if (diff === 'normal' && i % 2 && i - prev < 2) continue;
          const held = bar.mel[i + 1] === '-' && bar.mel[i + 2] === '-';
          add(s0 + i, held && bar.kind === 'chorus' ? 2 : pitchLane(B, bi, i)); prev = i;
        }
        if (part === 'sax' && chorusEnd && diff === 'hard') add(s0 + 6, 3, s0 + 8);
        return;
      }
    }
  });
  out.sort((a, b) => a.s - b.s);
  cacheC.set(key, out);
  return out;
}

/** which button a melody note takes: up from the note before → right, down → left */
function pitchLane(B: Bar[], bi: number, i: number): 0 | 1 {
  const m = B[bi].mel[i];
  if (typeof m !== 'number') return (i / 2) % 2 ? 1 : 0;
  for (let k = bi * 8 + i - 1; k >= Math.max(0, bi * 8 + i - 16); k--) {
    const p = B[(k / 8) | 0].mel[k % 8];
    if (typeof p === 'number') return m >= p ? 1 : 0;
  }
  return 0;
}

/** what the two buttons are called for each part */
export const LANES: Record<Part, [string, string]> = {
  drum: ['咚', '咔'], keys: ['低', '高'], bass: ['低', '高'], guitar: ['下', '上'], sax: ['低', '高'], mic: ['低', '高'],
};
export const isPart = (p: string | null | undefined): p is Part => !!p && (PARTS as readonly string[]).includes(p);

/** a rank from how much of the song you hit */
export function rankOf(perfect: number, good: number, total: number) {
  const acc = total ? (perfect + good * 0.5) / total : 0;
  return acc >= 0.95 ? 'S' : acc >= 0.85 ? 'A' : acc >= 0.7 ? 'B' : acc >= 0.5 ? 'C' : 'D';
}
