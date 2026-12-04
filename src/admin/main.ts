import { ITEMS, ROOMS, SHOPS, ZONES } from '../shared/constants';
import { COURTS } from '../shared/volley';

// The owner's dashboard: daily totals collected by the islands, shown as tiles,
// one-colour bar charts and rankings. The key lives only in this tab (sessionStorage).

interface Summary {
  days: Record<string, Record<string, number>>;
  reports: { t: number; island: string; reason?: string; target?: { name: string; recentChats?: string[] }; reporter?: { name: string } }[];
  islands: { island: string; players: number }[];
  now: number;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'chick.adminKey';
const getKey = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
const setKey = (k: string | null) => { try { if (k) sessionStorage.setItem(KEY, k); else sessionStorage.removeItem(KEY); } catch { /* private mode */ } };
const fmt = (n: number) => Math.round(n).toLocaleString('zh-TW');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const twDay = (t = Date.now()) => new Date(t + 8 * 3600_000).toISOString().slice(0, 10);

// friendly names for what the islands count
const ZONE_NAME: Record<string, string> = Object.fromEntries([...ZONES.map((z) => [z.id, z.name]), ...ROOMS.map((r) => [r.id, r.name])]);
const RIDE_NAME: Record<string, string> = { wheel: '摩天輪', carousel: '旋轉木馬', tram: '小電車', banana: '香蕉船', swan: '天鵝船' };
const ACT_NAME: Record<string, string> = { sit: '坐下', sleep: '睡覺', massage: 'SPA', lie: '躺下', play: '玩樂器', drum: '打鼓', drive: '騎滑板車', fish: '釣魚', swing: '盪鞦韆' };
const EV_NAME: Record<string, string> = { dive: '潛水', treasure: '開寶箱', slide: '溜滑梯', book: '讀繪本', fishcatch: '釣到魚', photo: '拍照', fortune: '抽籤', pray: '參拜', hoop: '投籃', map: '地圖快速移動', release: '放生金魚' };
const DENY_NAME: Record<string, string> = { act: '動作被拒', item: '購買被拒', vb: '球場被拒', mat: '野餐墊/泳衣被拒' };
const COUNTRY: Record<string, string> = { TW: '台灣', JP: '日本', HK: '香港', US: '美國', CN: '中國', MY: '馬來西亞', SG: '新加坡', KR: '韓國', XX: '未知' };

const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
function hover(el: Element, text: string) {
  el.addEventListener('pointerenter', () => { tip.textContent = text; tip.hidden = false; });
  el.addEventListener('pointermove', (e) => { const ev = e as PointerEvent; tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, ev.clientX + 12)}px`; tip.style.top = `${ev.clientY - 34}px`; });
  el.addEventListener('pointerleave', () => { tip.hidden = true; });
}

function tile(k: string, v: string, s = '') {
  return `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}</div>`;
}

/** a single-series column chart over days (or hours), with hover values and a table view */
function columns(host: HTMLElement, title: string, sub: string, pts: { label: string; tick: string; v: number }[], unit = '') {
  const W = 640, H = 200, L = 34, B = 22, T = 8;
  const max = Math.max(1, ...pts.map((p) => p.v));
  const step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
  const ticks = [0, nice / 2, nice];
  const band = (W - L) / Math.max(1, pts.length), bw = Math.min(24, band * 0.7);
  const y = (v: number) => T + (H - T - B) * (1 - v / nice);
  const wrap = document.createElement('div'); wrap.className = 'card chart';
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
  for (const t of ticks) svg += `<line class="gridline" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`;
  pts.forEach((p, i) => {
    const x = L + band * i + (band - bw) / 2, top = y(p.v), h = Math.max(0, H - B - top);
    // 4px rounded top, square at the baseline
    const r = Math.min(4, h);
    const d = h > 0 ? `M${x},${H - B} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - B} Z` : '';
    svg += `<rect class="hit" data-i="${i}" x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}"/>`;
    if (d) svg += `<path class="bar" d="${d}"/>`;
    if (p.tick) svg += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(p.tick)}</text>`;
  });
  svg += '</svg>';
  const rows = pts.map((p) => `<tr><td>${esc(p.label)}</td><td>${fmt(p.v)}${unit}</td></tr>`).join('');
  wrap.innerHTML = `<h3>${esc(title)}</h3><div class="sub">${esc(sub)}</div>${svg}<details><summary>表格</summary><table><tr><th>日期</th><th>數值</th></tr>${rows}</table></details>`;
  wrap.querySelectorAll('.hit').forEach((el) => { const p = pts[Number((el as HTMLElement).dataset.i)]; hover(el, `${p.label}：${fmt(p.v)}${unit}`); });
  host.append(wrap);
}

/** a ranking: one bar per name, sorted, value at the tip */
function ranking(host: HTMLElement, title: string, sub: string, items: [string, number][], limit = 10) {
  const top = items.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, limit);
  const max = Math.max(1, ...top.map(([, v]) => v));
  const wrap = document.createElement('div'); wrap.className = 'card chart';
  wrap.innerHTML = `<h3>${esc(title)}</h3><div class="sub">${esc(sub)}</div>` + (top.length
    ? `<div class="rank">${top.map(([k, v]) => `<div class="row"><span class="name" title="${esc(k)}">${esc(k)}</span><span class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></span><span class="num">${fmt(v)}</span></div>`).join('')}</div>`
    : '<p class="muted">還沒有資料</p>');
  host.append(wrap);
}

function sumKeys(days: Record<string, Record<string, number>>, pick: (k: string) => string | null) {
  const out = new Map<string, number>();
  for (const d of Object.values(days)) for (const [k, v] of Object.entries(d)) { const name = pick(k); if (name) out.set(name, (out.get(name) ?? 0) + v); }
  return [...out.entries()];
}

function meter(label: string, used: number, limit: number, note: string) {
  const p = Math.min(1, used / limit), cls = p > 0.8 ? 'crit' : p > 0.5 ? 'warn' : '';
  const st = p > 0.8 ? ['crit', '⚠ 快用完了，額度用完時那類操作會暫停（不會扣錢）'] : p > 0.5 ? ['warn', '△ 用了一半以上'] : ['ok', '✓ 很安全'];
  return `<div class="tile"><div class="k">${esc(label)}</div><div class="v">${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%</div><div class="s">${fmt(used)} / ${fmt(limit)} · ${esc(note)}</div><div class="meter ${cls}"><div style="width:${p * 100}%"></div></div><div class="status ${st[0]}">${st[1]}</div></div>`;
}

function render(s: Summary) {
  const dash = $('dash'); dash.innerHTML = ''; dash.hidden = false;
  const today = twDay(s.now), T = s.days[today] ?? {};
  const dayList = Array.from({ length: 30 }, (_, i) => twDay(s.now - (29 - i) * 86400_000));
  const online = s.islands.reduce((a, b) => a + b.players, 0);
  const avgMin = T.join ? (T.playsec ?? 0) / Math.max(1, T.join) / 60 : 0;
  const section = (title: string) => { const el = document.createElement('section'); el.innerHTML = `<h2>${esc(title)}</h2>`; dash.append(el); return el; };

  // ---- right now and today ----
  const now = section('現在 & 今天');
  now.insertAdjacentHTML('beforeend', `<div class="tiles">
    ${tile('現在線上', fmt(online), `${s.islands.filter((i) => i.players > 0).length} 座島有人`)}
    ${tile('今天訪客', fmt(T.visitors ?? 0), `新朋友 ${fmt(T.new ?? 0)} 位`)}
    ${tile('今天進場次數', fmt(T.join ?? 0))}
    ${tile('今天最多同時在線', fmt(T.peak ?? 0))}
    ${tile('平均遊玩時間', `${avgMin.toFixed(1)} 分`, '每次進場')}
    ${tile('今天聊天', fmt((T.chat ?? 0) + (T.quick ?? 0)), `快速短語 ${fmt(T.quick ?? 0)}`)}
  </div>`);

  // ---- trends ----
  const trend = section('最近 30 天');
  const g = document.createElement('div'); g.className = 'grid2'; trend.append(g);
  const tickOf = (d: string, i: number) => (i % 5 === 0 || i === 29 ? d.slice(5).replace('-', '/') : '');
  columns(g, '每日訪客', '不重複的瀏覽器數（不含個人資料）', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: s.days[d]?.visitors ?? 0 })), ' 人');
  columns(g, '每日最多同時在線', '一天裡最熱鬧的時候', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: s.days[d]?.peak ?? 0 })), ' 人');
  columns(g, '每日總遊玩時間', '所有人加起來', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: (s.days[d]?.playsec ?? 0) / 3600 })), ' 小時');
  columns(g, '今天每小時最多在線', '台灣時間', Array.from({ length: 24 }, (_, h) => ({ label: `${h} 點`, tick: h % 3 === 0 ? String(h) : '', v: T[`hour:${String(h).padStart(2, '0')}`] ?? 0 })), ' 人');

  // ---- what's popular ----
  const pop = section('大家都在玩什麼（30 天合計）');
  const g2 = document.createElement('div'); g2.className = 'grid2'; pop.append(g2);
  ranking(g2, '熱門地點', '走進該區域的次數', sumKeys(s.days, (k) => (k.startsWith('zone:') ? ZONE_NAME[k.slice(5)] ?? k.slice(5) : null)));
  ranking(g2, '熱門活動', '遊樂設施、動作和裝置上的活動', sumKeys(s.days, (k) => {
    if (k.startsWith('ride:')) return RIDE_NAME[k.slice(5)] ?? k.slice(5);
    if (k.startsWith('act:')) return ACT_NAME[k.slice(4)] ?? k.slice(4);
    if (k.startsWith('ev:')) return EV_NAME[k.slice(3)] ?? k.slice(3);
    if (k.startsWith('court:')) return COURTS[k.slice(6)]?.label ?? k.slice(6);
    if (k === 'mat') return '鋪野餐墊'; if (k === 'stroke') return '畫白板（筆畫）'; if (k === 'wear') return '換泳衣'; if (k === 'emote') return '表情動作';
    return null;
  }), 12);
  ranking(g2, '熱門商品', '買 / 借的次數', sumKeys(s.days, (k) => (k.startsWith('item:') ? ITEMS[k.slice(5)]?.label ?? k.slice(5) : null)));
  ranking(g2, '裝置和國家', '進場次數', [
    ...sumKeys(s.days, (k) => (k === 'dev:m' ? '📱 手機' : k === 'dev:d' ? '💻 電腦' : null)),
    ...sumKeys(s.days, (k) => (k.startsWith('cc:') ? `🌏 ${COUNTRY[k.slice(3)] ?? k.slice(3)}` : null)),
  ], 12);
  void SHOPS;

  // ---- safety ----
  const safe = section('安全（30 天合計）');
  const sum = (k: string) => dayList.reduce((a, d) => a + (s.days[d]?.[k] ?? 0), 0);
  safe.insertAdjacentHTML('beforeend', `<div class="tiles">
    ${tile('檢舉', fmt(sum('report')), '今天 ' + fmt(T.report ?? 0))}
    ${tile('被過濾的聊天', fmt(sum('chat:filtered')), '含不雅字或個資')}
    ${tile('講太快被擋', fmt(sum('chat:fast')))}
    ${tile('被禁言後還想說話', fmt(sum('chat:muted')))}
    ${tile('移動太頻繁被擋', fmt(sum('ratelimit')), '可能是外掛')}
    ${tile('同一網路連線太多被擋', fmt(sum('conn:ip')))}
    ${tile('島嶼客滿被擋', fmt(sum('conn:busy')))}
    ${tile('不能用的名字', fmt(sum('name:bad')))}
  </div>`);
  const g3 = document.createElement('div'); g3.className = 'grid2'; g3.style.marginTop = '12px'; safe.append(g3);
  ranking(g3, '被伺服器拒絕的操作', '多數是正常玩家走太遠；突然暴增要注意', sumKeys(s.days, (k) => (k.startsWith('deny:') ? DENY_NAME[k.slice(5)] ?? k.slice(5) : null)));
  const rep = document.createElement('div'); rep.className = 'card chart';
  rep.innerHTML = `<h3>最近的檢舉</h3><div class="sub">保留 30 天；只看得到被檢舉的人最近說的話</div>` + (s.reports.length
    ? `<div class="reports">${s.reports.slice(0, 20).map((r) => `<div class="report"><b>${esc(r.target?.name ?? '?')}</b> · ${esc(r.reason ?? '')}<span class="muted"> · ${esc(r.island)} · ${new Date(r.t).toLocaleString('zh-TW', { hour12: false })} · 檢舉人 ${esc(r.reporter?.name ?? '?')}</span>${r.target?.recentChats?.length ? `<div class="chats">${esc(r.target.recentChats.join('\n'))}</div>` : ''}</div>`).join('')}</div>`
    : '<p class="muted">沒有檢舉，太好了 🎉</p>');
  g3.append(rep);

  // ---- the free plan ----
  const quota = section('免費額度（今天，估計）');
  const doReq = (T.conn ?? 0) + (T.msgs ?? 0) / 20;
  quota.insertAdjacentHTML('beforeend', `<div class="tiles">
    ${meter('Durable Objects 請求', doReq, 100_000, '連線 + 訊息÷20')}
    ${meter('後台統計的資料庫寫入', T['sys:rows'] ?? 0, 100_000, '列')}
    ${tile('遊戲訊息總數', fmt(T.msgs ?? 0), `連線 ${fmt(T.conn ?? 0)} 次`)}
  </div>
  <p class="muted">免費方案用完時只會暫停服務、不會收費。這裡是遊戲自己算的估計值，最準的數字在 Cloudflare 後台的 Workers &amp; Pages → chick-park → Metrics。</p>`);
  $('updated').textContent = `更新於 ${new Date(s.now).toLocaleTimeString('zh-TW', { hour12: false })}`;
}

async function load() {
  const key = getKey();
  if (!key) { $('login').hidden = false; $('dash').hidden = true; $('refresh').hidden = $('logout').hidden = true; return; }
  const res = await fetch('/api/admin/summary', { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' }).catch(() => null);
  if (!res || !res.ok) {
    setKey(null);
    $('login').hidden = false; $('dash').hidden = true; $('refresh').hidden = $('logout').hidden = true;
    $('loginErr').textContent = !res ? '連不上伺服器' : res.status === 429 ? '錯太多次了，請一小時後再試' : res.status === 404 ? '後台還沒開啟（請先設定 ADMIN_KEY）' : '金鑰不對';
    return;
  }
  $('login').hidden = true; $('refresh').hidden = $('logout').hidden = false; $('loginErr').textContent = '';
  render(await res.json());
}

$('login').addEventListener('submit', (e) => { e.preventDefault(); setKey($<HTMLInputElement>('key').value.trim()); $<HTMLInputElement>('key').value = ''; void load(); });
$('refresh').onclick = () => void load();
$('logout').onclick = () => { setKey(null); location.reload(); };
setInterval(() => { if (getKey() && document.visibilityState === 'visible') void load(); }, 60_000);
void load();
