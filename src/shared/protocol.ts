import type { Accessory, Activity, Look } from './constants';

export interface PublicPlayer {
  id: string;
  name: string;
  look: Look;
  color: string;
  acc: Accessory;
  x: number;
  z: number;
  ry: number;
  a: Activity;
  spot: string | null;
  item: string | null;
}

export type ClientMsg =
  | { t: 'hello'; name: string; look: string; color: string; acc: string; guest: string }
  | { t: 'move'; x: number; z: number; ry: number }
  | { t: 'act'; a: string; spot?: string | null }
  | { t: 'item'; item: string | null }
  | { t: 'emote'; e: string }
  | { t: 'chat'; text: string }
  | { t: 'quick'; q: number }
  | { t: 'report'; id: string; reason: number };

export type ServerMsg =
  | { t: 'welcome'; id: string; island: string; players: PublicPlayer[] }
  | { t: 'join'; p: PublicPlayer }
  | { t: 'leave'; id: string }
  | { t: 'm'; id: string; x: number; z: number; ry: number }
  | { t: 'a'; id: string; a: Activity; spot: string | null; x: number; z: number; ry: number }
  | { t: 'i'; id: string; item: string | null }
  | { t: 'e'; id: string; e: string }
  | { t: 'c'; id: string; text: string }
  | { t: 'sys'; text: string }
  | { t: 'deny'; what: 'act' | 'item'; msg: string }
  | { t: 'err'; code: 'name' | 'full' | 'bad'; msg: string };
