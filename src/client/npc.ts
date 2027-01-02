import * as THREE from 'three';
import { NPC_HOMES, type Accessory, type Species, type Style } from '../shared/constants';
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
  /** reactions that suit this character */
  emotes: string[];
}

// Every resident has their own voice. Lines are dealt from a shuffled deck so
// you hear all of them before any repeats.
const NPCS: NpcDef[] = [
  {
    id: 'bear', name: '熊熊阿姨', species: 'bear', style: 'mochi', color: '#e8b878', acc: 'none', home: NPC_HOMES.bear, roam: NPC_HOMES.bear.roam,
    greet: '來來來～肚子餓了嗎？阿姨在這裡！', emotes: ['heart', 'kiss', 'wave'],
    lines: [
      '今天有沒有好好吃飯啊？餓肚子阿姨會心疼喔', '吃飽飽才有力氣煩惱，先吃再說！', '你是不是瘦了？多吃一點啦',
      '累的時候就來阿姨這裡坐坐', '阿姨覺得你超棒的，真的啦', '誰欺負你就跟阿姨說！',
      '下雨天最適合喝一杯熱可可', '你笑起來跟剛出爐的鬆餅一樣香', '慢慢吃，不要噎到喔',
      '不管幾歲，都可以當阿姨的乖寶貝', '奶茶要幾分甜？日子苦的話就全糖！', '回家記得多喝水喔，阿姨會檢查的',
    ],
  },
  {
    id: 'cat', name: '貓咪按摩師', species: 'cat', style: 'mochi', color: '#c9ccd6', acc: 'bow', home: NPC_HOMES.cat, roam: NPC_HOMES.cat.roam,
    greet: '喵～累了嗎？來，躺下來', emotes: ['heart', 'wave'],
    lines: [
      '肩膀放鬆……對，就是這樣喵', '深呼吸……吸……吐……很好喵', '你今天辛苦了，讓我幫你揉一揉',
      '休息不是偷懶，是在幫自己充電喵', '身體記得你的努力，你也要對它溫柔', '慢慢來，貓咪都是睡飽才出門的',
      '把煩惱先放在門口，等一下再拿', '你值得被好好照顧喵', '閉上眼睛三秒，世界不會跑掉的',
      '你的心跳聽起來好努力呢', '今天也要對自己好一點喵', '喝杯溫水，伸個懶腰～喵嗚',
    ],
  },
  {
    id: 'dog', name: '狗狗樂手', species: 'dog', style: 'fluffy', color: '#e9a15b', acc: 'headphones', home: NPC_HOMES.dog, roam: NPC_HOMES.dog.roam,
    greet: '汪！你來了！今天超讚的！', emotes: ['dance', 'jump', 'wave'],
    lines: [
      '你的節奏感一百分！汪！', '跌倒了就當作一個重拍，再站起來！', '不完美也沒關係，爵士就是即興啊！',
      '我是你的頭號粉絲！汪汪！', '來，跟我一起擺頭～動次動次！', '你今天的心情是哪一首歌？',
      '全場都在為你鼓掌喔！', '失敗也是音樂的一部分啦！', '嘿！要不要一起組樂團？',
      '你一出現，舞台就亮了！', '搖尾巴！搖起來！', '休息一個小節，然後再大聲一點！',
    ],
  },
  {
    id: 'panda', name: '貓熊爺爺', species: 'panda', style: 'egg', color: '#ffffff', acc: 'glasses', home: NPC_HOMES.panda, roam: NPC_HOMES.panda.roam,
    greet: '呵呵，是你啊。慢慢來，不用急', emotes: ['wave', 'heart'],
    lines: [
      '竹子要長好多年，才會一下子長高喔', '今天辛苦了，好好睡一覺吧', '煩惱就交給明天的自己吧，他比較厲害',
      '你已經做得很好了，孩子', '爺爺年輕時也常常迷路，後來都走到了', '累了就躺下，草地會接住你的',
      '別跟別人比，太陽和月亮各有各的時間', '喝口茶，看看雲……嗯，不錯', '記得，休息也是在前進',
      '有時候發呆，就是最好的答案', '你在這裡，就很好了', '呵呵，爺爺先打個盹，你也一起吧',
    ],
  },
  {
    id: 'chick', name: '小雞站長', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'hat', home: NPC_HOMES.chick, roam: NPC_HOMES.chick.roam,
    greet: '歡迎光臨小雞遊樂園！今天也要開開心心喔！', emotes: ['wave', 'jump'],
    lines: [
      '摩天輪在東北邊，從上面看得到整座島喔！', '旋轉木馬在西北邊，坐上去會想唱歌！', '肚子餓了？美食街在東邊！',
      '想休息的話，西南邊的午睡草地最舒服', '累了就去 SPA 讓貓咪按摩師按一按', '鳥巢會議室的白板可以跟大家一起畫畫！',
      '右上角的小地圖點一下會放大喔', '按住 Shift，或把搖桿推到底，就能跑步！', '記得邀請朋友來同一座島一起玩！',
      '迷路的話回來找我就對了！', '西南邊有露天電影院，坐上懶骨頭一起看小雞電影吧！', '晚上的遊樂園會亮燈，超漂亮的！', '今天也謝謝你來玩！啾！',
    ],
  },
  {
    id: 'hug', name: '抱抱貓', species: 'cat', style: 'fluffy', color: '#fff6ea', acc: 'none', home: NPC_HOMES.hug, roam: NPC_HOMES.hug.roam,
    greet: '那個……要抱抱嗎？', emotes: ['heart', 'kiss'],
    lines: [
      '(つ´∀`)つ 抱一個！', '你很棒，真的', '我會一直在這裡等你', '沒事的，我在',
      '今天也想見到你', '可以靠著我一下喔', '呼嚕呼嚕……', '嗯……你今天也很可愛',
      '不開心的話，抱抱就好了', '謝謝你來找我', '我的毛很軟，可以借你', '再……再抱一下下就好',
    ],
  },
];

const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const smooth = (x: number) => x * x * (3 - 2 * x);

export interface Npc {
  def: NpcDef;
  chick: Chick;
  greetedAt: number;
  deck: string[];
  lastLine: string;
  lookAtUntil: number;
}

export class Npcs {
  readonly list: Npc[];
  /** seasonal greeting and extra lines everyone says during a festival */
  festive: { greet: string; lines: string[] } | null = null;

  constructor(scene: THREE.Scene) {
    this.list = NPCS.map((def) => {
      const chick = new Chick({ species: def.species, style: def.style, color: def.color, acc: def.acc, name: def.name, npc: true });
      scene.add(chick.root);
      chick.hitTarget.userData.npcId = def.id;
      return { def, chick, greetedAt: -1e9, deck: [], lastLine: '', lookAtUntil: 0 };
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

  update(dt: number, t: number, now: number, me: { x: number; z: number } | null, fx: FX, camDir: THREE.Vector3, others: { x: number; z: number }[] = [], solid?: (x: number, z: number) => { x: number; z: number } | null) {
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
      // walking on, it goes round you rather than through you
      // (round everyone else walking about too, not only you)
      for (const o of me ? [me, ...others] : others) { const dx = c.root.position.x - o.x, dz = c.root.position.z - o.z, dd = Math.hypot(dx, dz); if (dd < 1.6 && dd > 1e-3) { c.root.position.x = o.x + (dx / dd) * 1.6; c.root.position.z = o.z + (dz / dd) * 1.6; } }
      // and round the cars, parked or driving (their whole length, not just a point)
      if (solid) { const q = solid(c.root.position.x, c.root.position.z); if (q) { c.root.position.x = q.x; c.root.position.z = q.z; } }
      c.moving = !facing && w.moving;
      const ry = facing ? Math.atan2(me!.x - c.root.position.x, me!.z - c.root.position.z) : w.ry;
      let d = ry - c.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      c.root.rotation.y += d * Math.min(1, dt * 6);
      if (near < 5 && t - n.greetedAt > 90) {
        n.greetedAt = t;
        c.say(this.festive ? `${this.festive.greet} ${n.def.greet}` : n.def.greet);
        c.playEmote('wave');
      }
      // far away a chick is a speck, but still ~60 draws: skip it until you're closer
      c.root.visible = near < 55;
      if (c.root.visible) c.update(dt, t, fx, camDir);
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
    if (!n.deck.length) {
      // shuffle a fresh deck, making sure it doesn't start with the line just said
      n.deck = [...n.def.lines, ...(this.festive?.lines ?? [])].sort(() => Math.random() - 0.5);
      if (n.deck[n.deck.length - 1] === n.lastLine) n.deck.reverse();
    }
    const line = n.deck.pop()!;
    n.lastLine = line;
    n.greetedAt = t;
    n.lookAtUntil = t + 8;
    n.chick.say(line);
    n.chick.playEmote(n.def.emotes[Math.floor(Math.random() * n.def.emotes.length)]);
    const p = n.chick.root.position;
    for (let i = 0; i < 3; i++) fx.spawn('♥', '#ff6f91', new THREE.Vector3(p.x + (i - 1) * 0.5, 2.6, p.z), new THREE.Vector3((i - 1) * 0.3, 0.9, 0), 1.6, 0.8);
  }

  /** NPCs block the way like everything else. */
  circles() { return this.list.map((n) => ({ x: n.chick.root.position.x, z: n.chick.root.position.z, r: 1.0 })); } // with your 0.55: two round bodies side by side, as between players
}
