import * as THREE from 'three';
import type { Accessory, Species, Style } from '../shared/constants';
import { Chick } from './chick';
import type { FX } from './fx';

// Friendly animals who live in the park. Their job is to make people feel good:
// they greet you when you walk up and say something warm when you talk to them.
// They run on each player's own screen; their wandering follows the shared clock,
// so everyone sees them in roughly the same place.

interface NpcDef {
  id: string;
  name: string;
  species: Species;
  style: Style;
  color: string;
  acc: Accessory;
  home: { x: number; z: number };
  roam: number;
  greet: string;
  lines: string[];
}

const KIND_WORDS = [
  '你今天也很努力了 💛', '你的存在本身就很棒！', '累了就休息，沒關係的', '你笑起來最可愛了',
  '不管怎樣，這裡都歡迎你 🐣', '謝謝你今天來玩！', '我好喜歡你的配色！', '慢慢來，比較快',
  '有你在，今天變得更好了', '記得多喝水喔', '你值得被好好對待', '今天的你也閃閃發亮 ✨',
];

const NPCS: NpcDef[] = [
  {
    id: 'bear', name: '熊熊阿姨', species: 'bear', style: 'mochi', color: '#e8b878', acc: 'none', home: { x: 21, z: -5 }, roam: 2.5,
    greet: '歡迎來美食街～肚子餓了嗎？',
    lines: ['今天有好好吃飯嗎？吃飽才有力氣喔', '來杯奶茶，甜甜的心情就會回來', '你願意來找我聊天，我好開心！'],
  },
  {
    id: 'cat', name: '貓咪按摩師', species: 'cat', style: 'mochi', color: '#c9ccd6', acc: 'bow', home: { x: 18.5, z: 18 }, roam: 2,
    greet: '累了嗎？來 SPA 放鬆一下吧',
    lines: ['肩膀好硬喔，你一定很努力吧', '深呼吸～吸氣，吐氣，很好！', '休息不是偷懶，是在幫自己充電'],
  },
  {
    id: 'dog', name: '狗狗樂手', species: 'dog', style: 'fluffy', color: '#e9a15b', acc: 'headphones', home: { x: -22, z: 4.5 }, roam: 2.5,
    greet: '嘿！要不要一起打鼓？',
    lines: ['你的節奏感超棒的！', '不完美也沒關係，開心最重要', '我是你的頭號粉絲！汪！'],
  },
  {
    id: 'panda', name: '貓熊爺爺', species: 'panda', style: 'egg', color: '#ffffff', acc: 'glasses', home: { x: -16.5, z: 21.5 }, roam: 1.5,
    greet: '呵呵，慢慢來，不用急',
    lines: ['今天辛苦了，好好睡一覺吧', '煩惱就交給明天的自己吧', '你已經做得很好了'],
  },
  {
    id: 'chick', name: '小雞站長', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'hat', home: { x: 3.5, z: 26 }, roam: 2,
    greet: '歡迎來到小雞遊樂園！今天也要開開心心喔',
    lines: ['城堡就在正前方，去看看吧！', '有煩惱都可以來找我們聊聊', '你來了，遊樂園就更熱鬧了！'],
  },
  {
    id: 'hug', name: '抱抱貓', species: 'cat', style: 'fluffy', color: '#fff6ea', acc: 'none', home: { x: -5.5, z: -6 }, roam: 4,
    greet: '要抱抱嗎？',
    lines: ['抱一個！(つ´∀`)つ', '你很棒，真的', '我會一直在這裡等你'],
  },
];

const TALK_EMOTES = ['heart', 'wave', 'dance', 'kiss', 'jump'];
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const smooth = (x: number) => x * x * (3 - 2 * x);

export interface Npc {
  def: NpcDef;
  chick: Chick;
  greetedAt: number;
  lastLine: string;
  lookAtUntil: number;
}

export class Npcs {
  readonly list: Npc[];

  constructor(scene: THREE.Scene) {
    this.list = NPCS.map((def) => {
      const chick = new Chick({ species: def.species, style: def.style, color: def.color, acc: def.acc, name: def.name, npc: true });
      scene.add(chick.root);
      chick.hitTarget.userData.npcId = def.id;
      return { def, chick, greetedAt: -1e9, lastLine: '', lookAtUntil: 0 };
    });
  }

  /** Wander: walk for 3 s to a new point every 9 s, worked out from the shared clock. */
  private wander(n: Npc, now: number, i: number) {
    const seg = 9, k = Math.floor(now / seg), ph = (now % seg) / 3;
    const pt = (j: number) => ({
      x: n.def.home.x + (hash(j * 7 + i * 31) * 2 - 1) * n.def.roam,
      z: n.def.home.z + (hash(j * 13 + i * 17) * 2 - 1) * n.def.roam,
    });
    const a = pt(k - 1), b = pt(k), f = smooth(Math.min(1, ph));
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, moving: ph < 1, ry: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  update(dt: number, t: number, now: number, me: { x: number; z: number } | null, fx: FX, camDir: THREE.Vector3) {
    this.list.forEach((n, i) => {
      const w = this.wander(n, now, i);
      const c = n.chick;
      const near = me ? Math.hypot(me.x - c.root.position.x, me.z - c.root.position.z) : Infinity;
      const facing = me && (near < 5 || t < n.lookAtUntil);
      // stop and look at you when you come close
      if (!facing) {
        c.root.position.x += (w.x - c.root.position.x) * Math.min(1, dt * 4);
        c.root.position.z += (w.z - c.root.position.z) * Math.min(1, dt * 4);
      }
      c.moving = !facing && w.moving;
      const ry = facing ? Math.atan2(me!.x - c.root.position.x, me!.z - c.root.position.z) : w.ry;
      let d = ry - c.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      c.root.rotation.y += d * Math.min(1, dt * 6);
      if (near < 5 && t - n.greetedAt > 90) {
        n.greetedAt = t;
        c.say(n.def.greet);
        c.playEmote('wave');
      }
      c.update(dt, t, fx, camDir);
    });
  }

  nearest(me: { x: number; z: number }, reach = 3): Npc | null {
    let best: Npc | null = null, bd = reach;
    for (const n of this.list) {
      const d = Math.hypot(me.x - n.chick.root.position.x, me.z - n.chick.root.position.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  byId(id: string) { return this.list.find((n) => n.def.id === id) ?? null; }

  /** Say something warm, with a little emote and some hearts. */
  talk(n: Npc, t: number, fx: FX) {
    const pool = [...n.def.lines, ...n.def.lines, ...KIND_WORDS].filter((l) => l !== n.lastLine);
    const line = pool[Math.floor(Math.random() * pool.length)];
    n.lastLine = line;
    n.greetedAt = t;
    n.lookAtUntil = t + 8;
    n.chick.say(line);
    n.chick.playEmote(TALK_EMOTES[Math.floor(Math.random() * TALK_EMOTES.length)]);
    const p = n.chick.root.position;
    for (let i = 0; i < 3; i++) fx.spawn('♥', '#ff6f91', new THREE.Vector3(p.x + (i - 1) * 0.5, 2.6, p.z), new THREE.Vector3((i - 1) * 0.3, 0.9, 0), 1.6, 0.8);
  }

  /** NPCs block the way like everything else. */
  circles() { return this.list.map((n) => ({ x: n.chick.root.position.x, z: n.chick.root.position.z, r: 0.75 })); }
}
