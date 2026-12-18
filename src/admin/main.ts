import { ITEMS, REEF_CHESTS, ROOMS, SHOPS, SPECIES_LABEL, STYLE_LABEL, ZONES, type Species, type Style } from '../shared/constants';
import { COURTS } from '../shared/volley';

// The owner's dashboard: daily totals collected by the islands, shown as tiles,
// one-colour bar charts and rankings. The key lives only in this tab (sessionStorage).

interface Summary {
  days: Record<string, Record<string, number>>;
  reports: { t: number; island: string; reason?: string; target?: { name: string; recentChats?: string[] }; reporter?: { name: string } }[];
  islands: { island: string; players: number }[];
  now: number;
}

/** someone on an island right now (only what other players can see, plus time on and flags) */
interface LivePlayer { island: string; name: string; species: string; style: string; color: string; wear: string | null; act: string; spot: string | null; item: string | null; zone: string | null; since: number; member: boolean; acct: string | null; dev: string; cc: string; reports: number; muted: boolean; chats: number }
/** a signed-in account: its chick, visits and collections */
interface Account { acct: string; created: number | null; name: string; species: string; style: string; color: string; last: number | null; visits: number; secs: number; days: number; island: string; saved: number | null; fish: number; treasure: number; clover?: number }
interface People { players: LivePlayer[]; accounts: Account[] }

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
const ACT_NAME: Record<string, string> = { sit: '坐下', sleep: '睡覺', massage: 'SPA', lie: '躺下', play: '玩樂器', drum: '打鼓', drive: '騎機車／腳踏車', 'drive:scooter': '騎機車', 'drive:bike': '騎腳踏車', 'drive:swan': '划天鵝船', 'drive:skate': '玩滑板', fish: '釣魚', swing: '盪鞦韆' };
const EV_NAME: Record<string, string> = { dive: '潛水', treasure: '開寶箱', slide: '溜滑梯', book: '讀繪本', fishcatch: '釣到魚', photo: '拍照', fortune: '抽籤', pray: '參拜', hoop: '投籃', map: '地圖快速移動', release: '放生金魚', clover: '摘幸運草' };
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
  const rows = [...pts].reverse().map((p) => `<tr><td>${esc(p.label)}</td><td class="num">${fmt(p.v)}${unit}</td></tr>`).join('');
  wrap.innerHTML = `<div class="head"><div><h3>${esc(title)}</h3><div class="sub">${esc(sub)}</div></div><div class="seg" role="group" aria-label="圖或表"><button class="on" data-v="chart">圖</button><button data-v="table">表</button></div></div>${svg}<div class="tbl"><table><thead><tr><th>${unit.includes('人') || unit.includes('小時') ? '日期' : '時間'}</th><th class="num">數值</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  wrap.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.onclick = () => { wrap.classList.toggle('as-table', b.dataset.v === 'table'); wrap.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b)); });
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

interface Block { by: string; byName: string; k: string; n: string; at: number }
interface MarketInfo { lastRefresh?: { at: number; result: string } | null; date: string; plays: string; sample: boolean; stocks: number; today: { trades: number; players: number }; accounts: number; top: { rank: number; name: string; total: number }[] }
function render(s: Summary, people: People | null, blocks: Block[] | null = null, market: MarketInfo | null = null) {
  const dash = $('dash'); dash.innerHTML = ''; dash.hidden = false;
  const today = twDay(s.now), T = s.days[today] ?? {};
  const dayList = Array.from({ length: 30 }, (_, i) => twDay(s.now - (29 - i) * 86400_000));
  // who is really connected right now (asked of each island), falling back to the lobby's rougher count
  const online = people ? people.players.length : s.islands.reduce((a, b) => a + b.players, 0);
  const busy = people ? new Set(people.players.map((p) => p.island)).size : s.islands.filter((i) => i.players > 0).length;
  const avgMin = T.join ? (T.playsec ?? 0) / Math.max(1, T.join) / 60 : 0;
  const nav = $('nav'); nav.innerHTML = '';
  const section = (title: string, id: string, ico: string, short = title) => {
    const el = document.createElement('section'); el.id = id; el.innerHTML = `<h2><span class="ico">${ico}</span>${esc(title)}</h2>`; dash.append(el);
    const a = document.createElement('a'); a.href = `#${id}`; a.innerHTML = `<span class="ico">${ico}</span>${esc(short)}`; nav.append(a);
    return el;
  };

  // ---- right now and today ----
  const now = section('現在 & 今天', 's-now', '🟢', '現在');
  now.insertAdjacentHTML('beforeend', `<div class="tiles">
    ${tile('現在線上', fmt(online), `${busy} 座島有人`).replace('class="tile"', 'class="tile hero"')}
    ${tile('今天訪客', fmt(T.visitors ?? 0), `新朋友 ${fmt(T.new ?? 0)} 位`)}
    ${tile('今天進場次數', fmt(T.join ?? 0))}
    ${tile('今天最多同時在線', fmt(T.peak ?? 0))}
    ${tile('平均遊玩時間', `${avgMin.toFixed(1)} 分`, '每次進場')}
    ${tile('今天聊天', fmt((T.chat ?? 0) + (T.quick ?? 0)), `快速短語 ${fmt(T.quick ?? 0)}`)}
  </div>`);

  // ---- each player ----
  if (people) players(section('玩家', 's-people', '🐥'), people, s.now);

  // ---- 小雞證券 ----
  if (market) {
    const mk = section('小雞證券（股市）', 's-market', '📈', '股市');
    mk.insertAdjacentHTML('beforeend', `<div class="tiles">
      ${tile('播放的行情', market.sample ? '示範資料' : market.date.slice(5).replace('-', '/'), market.sample ? '還沒抓到證交所資料' : `真實行情，在 ${market.plays.slice(5).replace('-', '/')} 09:00–13:30 播放`)}
      ${tile('今天成交', fmt(market.today.trades), `今天第一次交易 ${fmt(market.today.players)} 人`)}
      ${tile('開過帳戶', fmt(market.accounts))}
      ${market.lastRefresh ? tile('上次抓證交所', new Date(market.lastRefresh.at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), esc(market.lastRefresh.result)) : ''}
    </div>`);
    const tops = document.createElement('div'); tops.className = 'card blocks'; tops.style.marginTop = '12px';
    tops.innerHTML = `<h3>富豪排行榜（前 10 名，登入玩家）</h3><div class="sub">總資產＝啾幣＋股票市值；每天收盤資料進來後重新計算</div>` + (market.top.length
      ? `<div class="tablewrap"><table><thead><tr><th>名次</th><th>名字</th><th class="num">總資產</th></tr></thead><tbody>${market.top.map((t) => `<tr><td>${t.rank}</td><td><b>${esc(t.name)}</b></td><td class="num">${fmt(t.total)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">還沒有人上榜</p>') + `<p><button class="refetch">重新抓證交所資料</button> <span class="muted refetch-msg"></span></p>`;
    (tops.querySelector('.refetch') as HTMLButtonElement).onclick = async () => {
      const msg = tops.querySelector('.refetch-msg') as HTMLElement; msg.textContent = '抓取中…';
      const r = await fetch('/api/admin/market/refresh', { method: 'POST', headers: { Authorization: `Bearer ${getKey()}` } }).then((x) => x.json()).catch(() => null);
      msg.textContent = r?.result ?? '失敗';
    };
    mk.append(tops);
  }

  // ---- trends ----
  const trend = section('最近 30 天', 's-trend', '📈', '趨勢');
  const g = document.createElement('div'); g.className = 'grid2'; trend.append(g);
  const tickOf = (d: string, i: number) => (i % 5 === 0 || i === 29 ? d.slice(5).replace('-', '/') : '');
  columns(g, '每日訪客', '不重複的瀏覽器數（不含個人資料）', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: s.days[d]?.visitors ?? 0 })), ' 人');
  columns(g, '每日最多同時在線', '一天裡最熱鬧的時候', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: s.days[d]?.peak ?? 0 })), ' 人');
  columns(g, '每日總遊玩時間', '所有人加起來', dayList.map((d, i) => ({ label: d, tick: tickOf(d, i), v: (s.days[d]?.playsec ?? 0) / 3600 })), ' 小時');
  columns(g, '今天每小時最多在線', '台灣時間', Array.from({ length: 24 }, (_, h) => ({ label: `${h} 點`, tick: h % 3 === 0 ? String(h) : '', v: T[`hour:${String(h).padStart(2, '0')}`] ?? 0 })), ' 人');

  // ---- what's popular ----
  const pop = section('大家都在玩什麼（30 天合計）', 's-pop', '🎡', '熱門');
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
  const safe = section('安全（30 天合計）', 's-safe', '🛡️', '安全');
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
    ${tile('封鎖', fmt(sum('block')), `解除 ${fmt(sum('unblock'))}`)}
  </div>`);
  const g3 = document.createElement('div'); g3.className = 'grid2'; g3.style.marginTop = '12px'; safe.append(g3);
  ranking(g3, '被伺服器拒絕的操作', '多數是正常玩家走太遠；突然暴增要注意', sumKeys(s.days, (k) => (k.startsWith('deny:') ? DENY_NAME[k.slice(5)] ?? k.slice(5) : null)));
  const rep = document.createElement('div'); rep.className = 'card chart';
  rep.innerHTML = `<h3>最近的檢舉</h3><div class="sub">保留 30 天；只看得到被檢舉的人最近說的話</div>` + (s.reports.length
    ? `<div class="reports">${s.reports.slice(0, 20).map((r) => `<div class="report"><b>${esc(r.target?.name ?? '?')}</b> · ${esc(r.reason ?? '')}<span class="muted"> · ${esc(r.island)} · ${new Date(r.t).toLocaleString('zh-TW', { hour12: false })} · 檢舉人 ${esc(r.reporter?.name ?? '?')}</span>${r.target?.recentChats?.length ? `<div class="chats">${esc(r.target.recentChats.join('\n'))}</div>` : ''}</div>`).join('')}</div>`
    : '<p class="muted">沒有檢舉，太好了 🎉</p>');
  g3.append(rep);
  // who has blocked whom: both of them stop seeing each other; lifting one here works the next time
  // the one who blocked comes onto an island
  if (blocks) {
    const bc = document.createElement('div'); bc.className = 'card blocks';
    bc.innerHTML = `<h3>封鎖紀錄</h3><div class="sub">雙向：兩個人互相看不到、不能送東西或對打。名字是封鎖當時的名字；解除後，對方下次進島生效</div>` + (blocks.length
      ? `<div class="tablewrap"><table><thead><tr><th>封鎖的人</th><th>被封鎖的人</th><th>時間</th><th></th></tr></thead><tbody>${blocks.slice(0, 200).map((b) => `<tr><td><b>${esc(b.byName || '?')}</b> <span class="muted">#${esc(b.by.slice(0, 6))}</span></td><td><b>${esc(b.n || '?')}</b> <span class="muted">#${esc(b.k.slice(0, 6))}</span></td><td>${new Date(b.at).toLocaleString('zh-TW', { hour12: false })}</td><td><button class="unblock" data-by="${esc(b.by)}" data-k="${esc(b.k)}">解除</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">沒有人封鎖別人 🎉</p>');
    bc.querySelectorAll<HTMLButtonElement>('.unblock').forEach((btn) => btn.onclick = async () => {
      if (!confirm('確定要解除這個封鎖嗎？')) return;
      btn.disabled = true;
      const r = await fetch('/api/admin/unblock', { method: 'POST', headers: { Authorization: `Bearer ${getKey()}`, 'content-type': 'application/json' }, body: JSON.stringify({ by: btn.dataset.by, k: btn.dataset.k }) }).catch(() => null);
      if (r?.ok) btn.closest('tr')?.remove(); else { btn.disabled = false; alert('解除失敗，請再試一次'); }
    });
    g3.append(bc);
  }

  // ---- the free plan ----
  const quota = section('免費額度（今天，估計）', 's-quota', '💡', '額度');
  const doReq = (T.conn ?? 0) + (T.msgs ?? 0) / 20;
  quota.insertAdjacentHTML('beforeend', `<div class="tiles">
    ${meter('Durable Objects 請求', doReq, 100_000, '連線 + 訊息÷20')}
    ${meter('後台統計的資料庫寫入', T['sys:rows'] ?? 0, 100_000, '列')}
    ${tile('遊戲訊息總數', fmt(T.msgs ?? 0), `連線 ${fmt(T.conn ?? 0)} 次`)}
  </div>
  <p class="muted">免費方案用完時只會暫停服務、不會收費。這裡是遊戲自己算的估計值，最準的數字在 Cloudflare 後台的 Workers &amp; Pages → chick-park → Metrics。</p>`);
  $('updated').textContent = `更新於 ${new Date(s.now).toLocaleTimeString('zh-TW', { hour12: false })}`;
  watchNav();
}

const SAFE_COLOR = /^#[0-9a-f]{6}$/i;
const dur = (sec: number) => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))} 分` : `${(sec / 3600).toFixed(1)} 小時`);
const when = (t: number | null, now: number) => {
  if (!t) return '—';
  const d = (now - t) / 1000;
  return d < 3600 ? `${Math.max(1, Math.round(d / 60))} 分鐘前` : d < 86400 ? `${Math.round(d / 3600)} 小時前` : d < 86400 * 7 ? `${Math.round(d / 86400)} 天前` : new Date(t).toLocaleDateString('zh-TW');
};
const looks = (species: string, style: string, color: string) =>
  `<span class="dot" style="background:${SAFE_COLOR.test(color) ? color : '#cccccc'}"></span>${esc(SPECIES_LABEL[species as Species] ?? species)}${style ? `<span class="muted">・${esc(STYLE_LABEL[style as Style] ?? style)}</span>` : ''}`;
const doing = (p: LivePlayer) => {
  const what = p.act === 'idle' ? (p.wear ? '游泳 / 閒逛' : '閒逛') : ACT_NAME[p.act] ?? p.act;
  return `${esc(what)}${p.zone ? `<span class="muted"> @ ${esc(ZONE_NAME[p.zone] ?? p.zone)}</span>` : ''}${p.item ? `<span class="muted">・拿著${esc(ITEMS[p.item]?.label ?? p.item)}</span>` : ''}`;
};

/** everyone online now, and every signed-in account, each a row: two tabs, one search box */
function players(host: HTMLElement, people: People, now: number) {
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `<div class="people-head"><div class="tabs" role="tablist"><button data-t="live" role="tab">現在在線<b>${people.players.length}</b></button><button data-t="acct" role="tab">註冊帳號<b>${people.accounts.length}</b></button></div>
      <input id="who" type="search" placeholder="搜尋名字…" aria-label="搜尋玩家名字"><span class="note">只看得到遊戲裡的名字和造型；看不到 email、真實姓名或 IP。訪客離開後不留個人紀錄；會員的遊玩紀錄從這個版本開始記錄。</span></div>
    <div class="tbl people-tbl"><table class="people" id="peopleT"></table></div>`;
  host.append(card);
  const draw = () => {
    const q = whoQuery.trim().toLowerCase(), hit = (name: string) => !q || name.toLowerCase().includes(q);
    card.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === whoTab));
    const T = card.querySelector('#peopleT')!;
    if (whoTab === 'live') {
      const live = people.players.filter((p) => hit(p.name)).sort((a, b) => b.reports - a.reports || a.since - b.since);
      T.innerHTML = '<thead><tr><th>名字</th><th>造型</th><th>在做什麼</th><th>島</th><th class="num">上線</th><th>身分</th><th>狀態</th></tr></thead><tbody>' + (live.length
        ? live.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td>${looks(p.species, p.style, p.color)}</td><td>${doing(p)}</td><td>${esc(p.island.replace('island-', '第 ') + ' 島')}</td><td class="num">${dur((now - p.since) / 1000)}</td><td>${p.member ? `<span class="pill member">會員</span> <span class="muted">#${esc(p.acct ?? '')}</span>` : '<span class="pill">訪客</span>'}<span class="muted">・${p.dev === 'm' ? '手機' : '電腦'}・${esc(COUNTRY[p.cc] ?? p.cc)}</span></td><td>${p.muted ? '<span class="status crit">禁言中</span>' : p.reports ? `<span class="status warn">被檢舉 ${p.reports}</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')
        : `<tr><td colspan="7" class="muted">${q ? '找不到' : '現在沒有人在線'}</td></tr>`) + '</tbody>';
    } else {
      const acc = people.accounts.filter((a) => hit(a.name));
      T.innerHTML = '<thead><tr><th>名字</th><th>造型</th><th>最近來玩</th><th class="num">來玩次數</th><th class="num">總遊玩時間</th><th class="num">來過幾天</th><th>收集（魚圖鑑・海底寶箱・幸運草）</th><th>註冊</th></tr></thead><tbody>' + (acc.length
        ? acc.slice(0, 300).map((a) => `<tr><td><b>${esc(a.name || '（還沒取名）')}</b> <span class="muted">#${esc(a.acct)}</span></td><td>${a.species ? looks(a.species, a.style, a.color) : '—'}</td><td>${when(a.last, now)}${a.island ? `<span class="muted">・${esc(a.island.replace('island-', '第 ') + ' 島')}</span>` : ''}</td><td class="num">${fmt(a.visits)}</td><td class="num">${a.secs ? dur(a.secs) : '—'}</td><td class="num">${a.days ? `${a.days} 天` : '—'}</td><td>魚 ${a.fish} 種・寶箱 ${Math.min(a.treasure, REEF_CHESTS.length)}／${REEF_CHESTS.length}・🍀 ${a.clover ?? 0}</td><td>${a.created ? new Date(a.created).toLocaleDateString('zh-TW') : '—'}</td></tr>`).join('')
        : `<tr><td colspan="8" class="muted">${q ? '找不到' : '還沒有人註冊'}</td></tr>`) + '</tbody>';
    }
  };
  draw();
  card.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.onclick = () => { whoTab = b.dataset.t as 'live' | 'acct'; draw(); });
  const box = card.querySelector('#who') as HTMLInputElement;
  box.value = whoQuery;
  box.addEventListener('input', () => { whoQuery = box.value; draw(); });
}
let whoTab: 'live' | 'acct' = 'live';
let whoQuery = '';
/** the side menu follows the section you're looking at */
let navWatch: IntersectionObserver | null = null;
function watchNav() {
  navWatch?.disconnect();
  const links = [...document.querySelectorAll<HTMLAnchorElement>('#nav a')];
  navWatch = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.hash === `#${e.target.id}`));
  }, { rootMargin: '-20% 0px -70% 0px' });
  document.querySelectorAll('#dash section').forEach((el) => navWatch!.observe(el));
}

async function load() {
  const key = getKey();
  if (!key) { $('login').hidden = false; $('dash').hidden = true; $('side').hidden = true; $('refresh').hidden = $('logout').hidden = true; return; }
  const res = await fetch('/api/admin/summary', { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' }).catch(() => null);
  if (!res || !res.ok) {
    setKey(null);
    $('login').hidden = false; $('dash').hidden = true; $('side').hidden = true; $('refresh').hidden = $('logout').hidden = true;
    $('loginErr').textContent = !res ? '連不上伺服器' : res.status === 429 ? '錯太多次了，請一小時後再試' : res.status === 404 ? '後台還沒開啟（請先設定 ADMIN_KEY）' : '金鑰不對';
    return;
  }
  $('login').hidden = true; $('side').hidden = false; $('refresh').hidden = $('logout').hidden = false; $('loginErr').textContent = '';
  // the per-player lists (if the server is older and has no such page yet, the rest still shows)
  const get = (path: string) => fetch(path, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [pl, ac, bl, mk] = await Promise.all([get('/api/admin/players'), get('/api/admin/accounts'), get('/api/admin/blocks'), get('/api/admin/market')]);
  render(await res.json(), pl || ac ? { players: pl?.players ?? [], accounts: ac?.accounts ?? [] } : null, bl?.blocks ?? null, mk);
}

$('login').addEventListener('submit', (e) => { e.preventDefault(); setKey($<HTMLInputElement>('key').value.trim()); $<HTMLInputElement>('key').value = ''; void load(); });
$('refresh').onclick = () => void load();
$('logout').onclick = () => { setKey(null); location.reload(); };
setInterval(() => { if (getKey() && document.visibilityState === 'visible' && document.activeElement?.id !== 'who') void load(); }, 60_000);
void load();
