// Chat and name filtering. Runs on the server (authoritative); the client uses it
// only to give early feedback on names.

const BAD_WORDS = [
  '幹你', '幹妳', '幹您', '靠北', '靠杯', '白癡', '白痴', '智障', '去死', '操你', '他媽', '他马', '媽的', '妈的',
  '王八蛋', '婊子', '賤人', '贱人', '傻逼', '傻b', '雞掰', '機掰', '低能', '腦殘', '脑残',
  'fuck', 'fuk', 'shit', 'bitch', 'asshole', 'dick', 'cunt', 'nigger', 'nigga', 'whore', 'slut', 'porn',
];

const MASK = '＊';
const FILTERED = '（訊息已被過濾）';
export const MAX_CHAT = 60;
export const MAX_NAME = 12;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
const BAD_RE = new RegExp(BAD_WORDS.map(escapeRe).join('|'), 'gi');

function squash(s: string) {
  return s.toLowerCase().replace(/[\s\p{P}\p{S}_]/gu, '');
}

/** Returns the cleaned text, or '' when nothing is left to send. */
export function cleanChat(input: string): string {
  let t = input.normalize('NFKC').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, '').trim();
  t = [...t].slice(0, MAX_CHAT).join('');
  if (!t) return '';
  // links, emails and phone numbers: personal info and spam
  t = t.replace(/https?:\/\/\S+|www\.\S+/gi, MASK.repeat(3));
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, MASK.repeat(3));
  t = t.replace(/\b[\w-]+\.(com|net|org|tw|io|gg|xyz|cc|me|ly|link|app)\b\S*/gi, MASK.repeat(3));
  t = t.replace(/(?:\d[\s-]?){7,}/g, MASK.repeat(3));
  t = t.replace(/(?:line|ig|tg|telegram|discord|wechat|微信)\s*(?:id)?\s*[:：]?\s*@?[\w.-]{3,}/gi, MASK.repeat(3));
  t = t.replace(BAD_RE, (m) => MASK.repeat([...m].length));
  // spaced-out or punctuated bad words ("f u c k")
  BAD_RE.lastIndex = 0;
  if (BAD_RE.test(squash(t))) return FILTERED;
  BAD_RE.lastIndex = 0;
  // long character spam ("aaaaaaaaaa")
  t = t.replace(/(.)\1{6,}/gu, (_m, c) => c.repeat(6));
  return t;
}

/** Returns a cleaned name, or null when the name is not allowed. */
export function cleanName(input: string): string | null {
  const n = input.normalize('NFKC').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, '').replace(/\s+/g, ' ').trim();
  const len = [...n].length;
  if (len < 1 || len > MAX_NAME) return null;
  if (cleanChat(n) !== n) return null;
  if (/^(admin|管理員|官方|gm|system|系統)/i.test(n)) return null;
  return n;
}
