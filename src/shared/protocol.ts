import type { Accessory, Activity, FurnitureId, Mat, Placed, Put, Species, Stroke, Style } from './constants';
import type { VbState } from './volley';

/** where a scooter was last left */
export interface JobState { id: string; st: 'pick' | 'drop'; t: number; tp?: number }
export interface Parked { x: number; z: number; ry: number; at?: number } // (at: when a town car was left there)

export interface SwimState { start: number | null; laps: number; racers: { id: string; name: string; slot: number; cp: number; done: number | null }[]; ai: number; now: number }
export interface RaceState { start: number | null; laps: number; racers: { id: string; name: string; car: string; slot: number; lap: number; done: number | null }[]; ai: number; now: number }
/** today's requests from the park's residents, which are done, and friendship with each */
export interface NpcState { asks: { id: string; item: string }[]; done: string[]; friend: Record<string, number> }

export interface PublicPlayer {
  id: string;
  /** which home they're inside, if any (a token: the same for everyone in that home) */
  hm?: string | null;
  name: string;
  species: Species;
  style: Style;
  color: string;
  acc: Accessory;
  x: number;
  z: number;
  ry: number;
  a: Activity;
  spot: string | null;
  item: string | null;
  mat?: Mat | null;
  /** what you've put down, if anything */
  put?: Put | null;
  /** who you're married to (their name), registered at the 戶政事務所 */
  sp?: string | null;
  /** swimwear, if wearing any */
  wear?: string | null;
}

export type ClientMsg =
  | { t: 'hello'; name: string; species: string; style: string; color: string; acc: string; guest: string; look?: string; x?: number; z?: number; ry?: number }
  | { t: 'move'; x: number; z: number; ry: number }
  | { t: 'act'; a: string; spot?: string | null; x?: number; z?: number; ry?: number }
  /** pay: at the store's counter for what you picked up, or for a go at a night-market game */
  | { t: 'pay'; k: string }
  /** hand what you're holding to a resident who asked for it */
  | { t: 'npcGive'; id: string }
  | { t: 'look'; species: string; style: string; color: string; acc: string }
  | { t: 'item'; item: string | null }
  /** hand what you're holding to someone standing next to you */
  | { t: 'give'; to: string }
  | { t: 'mt'; m: 'jab' | 'knee' | 'kick' | 'block' | 'unblock' }
  | { t: 'emote'; e: string; k?: string } // (k: what a catch was)
  /** the band rhythm game: which notes of one bar you hit (a bit per eighth note), sent once a bar */
  | { t: 'rh'; bar: number; m: number }
  /** start a song on the band stage (for everyone there), and your result at its end */
  | { t: 'rhs'; song: string }
  | { t: 'rhx' }
  /** block (both ways) a player you can see, unblock by the code in your list, or ask for that list */
  | { t: 'block'; id: string }
  | { t: 'unblock'; k: string }
  | { t: 'blocks' }
  | { t: 'rhr'; score: number; combo: number; rank: string }
  /** a mini-game's round is over: your score and rank, for the players near you */
  | { t: 'mgr'; game: string; score: number; rank: string }
  | { t: 'chat'; text: string }
  | { t: 'quick'; q: number }
  | { t: 'report'; id: string; reason: number }
  | { t: 'board'; b?: string }
  | { t: 'stroke'; b?: string; c: number; w: number; p: number[] }
  | { t: 'clearboard'; b?: string }
  | { t: 'mat'; on: boolean; c?: number }
  /** put what you're holding down on the surface in front of you (y: its height; b: bites taken), or pick it back up */
  | { t: 'put'; on: boolean; y?: number; b?: number }
  /** at the registration counter: ask the one beside you to register a marriage (or a divorce) together */
  | { t: 'wed'; to: string; op: 'marry' | 'divorce' }
  /** the answer to that, from the one asked */
  | { t: 'wedAns'; from: string; yes: boolean }
  // friends: asked of someone on your island, both saying yes; then private messages, friends only
  | { t: 'fr'; to: string }
  | { t: 'frAns'; from: string; yes: boolean }
  | { t: 'frDel'; k: string }
  | { t: 'frList' }
  | { t: 'dm'; k: string; text: string }
  | { t: 'dmLoad'; k: string }
  // group chats among friends
  | { t: 'gpNew'; name: string; ks: string[] }
  | { t: 'gpAdd'; g: string; k: string }
  | { t: 'gpLeave'; g: string; k?: string }
  | { t: 'gpName'; g: string; name: string }
  | { t: 'gm'; g: string; text: string }
  | { t: 'gmLoad'; g: string }
  // homes in 小雞村: go into yours (or a friend's, once let in), knock, answer the door, arrange, buy
  | { t: 'homeIn'; k?: string; n?: string }
  | { t: 'knock'; k: string }
  | { t: 'knockAns'; k: string; yes: boolean }
  | { t: 'homeSave'; f: Placed[] }
  | { t: 'homeBuy'; f: FurnitureId }
  | { t: 'homeOpen'; open: boolean }
  // 小雞賽車場: take a car to the grid, or leave the race
  | { t: 'race'; k: 'join' | 'leave'; car?: string }
  | { t: 'job'; k: 'list' | 'take' | 'pick' | 'drop' | 'quit'; id?: string }
  | { t: 'swim'; k: 'join' | 'leave' }
  | { t: 'wear'; wear: string | null }
  /** something that happens only on your own device (a dive, a slide, a book read), counted for the stats */
  | { t: 'ev'; e: string }
  | { t: 'vb'; k: 'join'; c: string; side: number } | { t: 'vb'; k: 'leave' | 'hit' | 'land'; c?: string };

export type ServerMsg =
  | { t: 'welcome'; id: string; island: string; players: PublicPlayer[]; parked: Record<string, Parked>; now?: number; band?: { song: string; start: number } }
  | { t: 'park'; id: string; x: number; z: number; ry: number }
  | { t: 'join'; p: PublicPlayer }
  | { t: 'leave'; id: string }
  | { t: 'm'; id: string; x: number; z: number; ry: number }
  | { t: 'a'; id: string; a: Activity; spot: string | null; x: number; z: number; ry: number }
  | { t: 'i'; id: string; item: string | null }
  | { t: 'gift'; from: string; to: string; item: string }
  /** 泰拳 between two players: who did what to whom, and both health bars after it (attacker first) */
  | { t: 'mt'; id: string; to: string; m: string; dmg?: number; blocked?: boolean; miss?: boolean; hp?: [number, number]; ko?: boolean }
  | { t: 'e'; id: string; e: string; k?: string }
  | { t: 'rh'; id: string; bar: number; m: number }
  | { t: 'rhs'; song: string; start: number; by?: string }
  | { t: 'rhx'; by: string }
  | { t: 'blocks'; list: { k: string; n: string; at: number }[] }
  | { t: 'rhr'; id: string; part: string | null; score: number; combo: number; rank: string }
  | { t: 'mgr'; id: string; game: string; score: number; rank: string }
  | { t: 'c'; id: string; text: string }
  | { t: 'sys'; text: string }
  | { t: 'deny'; what: 'act' | 'item' | 'pay' | 'mat' | 'vb' | 'give' | 'put' | 'wed' | 'fr' | 'dm' | 'gp' | 'home' | 'race' | 'swim' | 'job'; msg: string }
  | { t: 'err'; code: 'name' | 'full' | 'bad' | 'elsewhere' | 'notyours'; msg: string }
  | { t: 'board'; b: string; strokes: Stroke[] }
  | { t: 'stroke'; b: string; st: Stroke }
  | { t: 'mat'; id: string; mat: Mat | null }
  | { t: 'put'; id: string; put: Put | null }
  | { t: 'wedAsk'; from: string; name: string; op: 'marry' | 'divorce' }
  | { t: 'wedNo'; name: string; op: 'marry' | 'divorce' }
  | { t: 'frAsk'; from: string; name: string }
  | { t: 'frNo'; name: string }
  /** you're friends now (both sides get it) */
  | { t: 'frNew'; k: string; n: string }
  /** your friends: code, name, the island they're on if they're playing now, unread messages from them */
  | { t: 'frList'; list: { k: string; n: string; on: string | null; un: number }[]; groups?: { g: string; n: string; m: number; un: number; at: number }[] }
  /** a group message: the group (id, name), who wrote it, the text, when */
  | { t: 'gm'; g: string; gn: string; k: string; n: string; me: boolean; text: string; at: number }
  /** a group opened: its members, whether you made it, its messages */
  | { t: 'gmHist'; g: string; n: string; owner: boolean; mine: string; members: { k: string; n: string }[]; list: { k: string; n: string; me: boolean; text: string; at: number }[] }
  /** a group changed (made, someone in or out, renamed, or you're out of it) */
  | { t: 'gpUp'; g: string; n: string; msg: string; gone?: boolean }
  /** into a home: whose (their code; '' for yours), their name, its furniture; for your own, what you own too */
  | { t: 'home'; k: string; n: string; mine: boolean; hm: string; f: Placed[]; own?: Partial<Record<FurnitureId, number>>; open?: boolean }
  /** someone went into a home or came out (null) */
  | { t: 'hm'; id: string; hm: string | null }
  | { t: 'look'; id: string; species: Species; style: Style; color: string; acc: Accessory }
  /** today's quests: which, which are done, your streak (days in a row all three done); `just` the one just done and what it paid */
  /** paid: for what (the store, or a game you may now play), and the 零用錢 left */
  | { t: 'paid'; k: string; life: number }
  /** your 零用錢 now (after buying something) */
  | { t: 'life'; life: number }
  /** a resident took what you brought: what it paid, how good friends you are now */
  | { t: 'npcThanks'; id: string; pay: number; life: number; friend: number; npc: NpcState }
  /** a timed event's bonus paid */
  | { t: 'evPay'; id: string; pay: number; life: number }
  | { t: 'quests'; day: string; list: string[]; done: string[]; streak: number; npc?: NpcState; just?: { q: string; pay: number; bonus: number; life: number } }
  /** at your door: a friend knocking */
  | { t: 'knock'; k: string; n: string }
  | { t: 'knockOk'; k: string; n: string }
  | { t: 'knockNo'; n: string }
  /** the furniture was moved while you're there */
  | { t: 'homeF'; f: Placed[] }
  /** bought: what you own now, and your 啾幣 left */
  | { t: 'homeOwn'; own: Partial<Record<FurnitureId, number>>; life: number }
  /** the race: when it starts (ms, shared clock; null when nobody's on the grid), who's in it and how far each has got */
  | { t: 'race'; r: RaceState }
  /** errands: the board's offers (and how many are left today), your errand as it stands, or how one ended */
  | { t: 'jobs'; offers: string[]; left: number }
  | { t: 'job'; job: JobState | null; done?: { pay: number; fast: boolean; life: number; left: number }; fail?: string }
  | { t: 'swim'; r: SwimState }
  | { t: 'swimEnd'; results: { name: string; ms: number | null }[]; best: { name: string; ms: number }[] }
  /** a race over: everyone's time (ms; null if they didn't finish), and the island's best times */
  | { t: 'raceEnd'; results: { name: string; car: string; ms: number | null }[]; best: { name: string; car: string; ms: number }[] }
  /** a private message: the conversation (the other one's code), who wrote it, the text, when */
  | { t: 'dm'; k: string; me: boolean; text: string; at: number; n?: string }
  | { t: 'dmHist'; k: string; list: { me: boolean; text: string; at: number }[] }
  /** on arriving: how many private messages are waiting */
  | { t: 'dmUnread'; n: number }
  /** registered: a and b are now married (or no longer); since: the day */
  | { t: 'wed'; a: string; b: string; an: string; bn: string; op: 'marry' | 'divorce'; since: number }
  | { t: 'w'; id: string; wear: string | null }
  | { t: 'vb'; c: string; s: VbState };
