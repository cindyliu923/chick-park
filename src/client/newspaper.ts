import { STOCKS, type MarketDay } from '../shared/stocks';

// 小雞財經報: the morning paper on the exchange's newspaper rack. A broadsheet in three sections —
// the front page (the index's day as the headline, the biggest movers, the island's news, the
// weather), the market pages (every stock's close in a quotes table, the volume leaders, a column),
// and the life page (a four-panel strip, small ads, today's fortune). Its market news is written from
// the real trading day the exchange is playing, so each day's paper is different; the rest is
// chosen by the date, so everyone reading on the same day reads the same paper.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const px = (p: number) => (p >= 100 ? fmt(p, p % 1 ? 1 : 0) : fmt(p, 2));
/** a number from the date, so the same day picks the same things */
const pickBy = (date: string, salt: number, n: number) => { let h = salt * 2654435761; for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 2246822519); return ((h >>> 0) % n); };
const WEEK = '日一二三四五六';
const NUM = '〇一二三四五六七八九';
const cnNum = (n: number) => String(n).split('').map((d) => NUM[Number(d)]).join('');

const ISLAND_NEWS: [string, string][] = [
  ['旋轉木馬換新燈泡　夜晚更閃亮', '園區工作人員連夜更換了旋轉木馬的燈泡，入夜後整座木馬亮成一圈金色，不少小雞特地留下來拍照。'],
  ['泰拳館新手體驗大爆滿', '啾啾泰拳館本週的新手體驗場場額滿，熊熊教練提醒：看到對手舉手準備出招時，記得按「防守」。'],
  ['海灘撿到四葉幸運草？', '有小雞在草地上找到四葉幸運草，據說每天只會冒出五片，找到的小雞都說今天運氣特別好。'],
  ['夜市地瓜球大排長龍', '夜市的地瓜球攤今晚又排起長龍，老闆笑說油鍋從開市一直滾到收攤，一顆都沒剩。'],
  ['圖書館繪本角新到一批書', '啾啾圖書館的繪本角新到一批繪本，到借書櫃台就能借，找個位子坐下來慢慢看。'],
  ['天鵝船划回碼頭別忘了下船', '碼頭管理員提醒，天鵝船要划回碼頭旁邊才能下船，請大家不要在湖中央跳船。'],
  ['音樂舞台週末加場', '音樂舞台這週末有樂團加場演出，鼓手座位開放，想打鼓的小雞可以早點去排。'],
];
const COLUMNS: [string, string][] = [
  ['分散風險，別把蛋都放在同一個籃子', '老雞常說：別把所有的蛋放在同一個籃子裡。買股票也一樣，把啾幣分給幾支不同的股票，就算其中一支跌了，也不會一下子全部賠光。'],
  ['看不懂的就先別買', '每支股票背後都是一家公司。先弄懂它賣什麼、靠什麼賺錢，再決定要不要買。看不懂的公司，先放著也沒關係。'],
  ['漲跌都是一時的', '一天的漲跌常常只是心情。與其每十五秒盯著價格，不如想想自己為什麼買它，理由還在嗎？'],
  ['股利也是報酬', '有些股票不太會漲，但每年都穩穩配股利。在小雞證券，持有的股票每週一會發一週的股利，放著也有收入。'],
  ['預約單：沒開盤也能下單', '收盤以後想好了要買什麼？可以先下預約單，等下次開盤九點用開盤價成交。設限價，就不怕開得太高。'],
];
const FORTUNES = ['大吉：今天走到哪裡都有好事', '中吉：適合找朋友一起去夜市', '小吉：在海邊散步會有好心情', '吉：適合打鼓唱歌', '末吉：慢慢來，喝杯珍奶再出發', '中吉：今天投籃特別準', '大吉：撿到幸運草的機會變大'];
const WEATHER: [string, string, number][] = [['☀️', '晴', 27], ['⛅', '晴時多雲', 25], ['☁️', '多雲', 23], ['🌦️', '午後陣雨', 24], ['🌤️', '晴朗微風', 26]];
const ADS: [string, string, string][] = [
  ['🧋 珍珠奶茶第二杯半價', '飲料店・限今天', '#c99a6b'],
  ['🥊 泰拳館新手體驗', '走進紅色角就能挑戰', '#c8302c'],
  ['📮 小雞證券預約單', '沒開盤也能下單', '#1d2a6b'],
  ['🍞 菠蘿麵包剛出爐', '雞仔麵包店・早上十點', '#e8a13f'],
  ['🎠 旋轉木馬夜間場', '燈泡全新換過', '#7a4fc9'],
  ['🏀 投籃挑戰賽', '運動中心三樓', '#2f7fd3'],
];
const COMIC: string[][] = [
  ['小雞看著行情：「漲了！」', '小雞：「再等一下會更多…」', '小雞：「咦？跌回去了」', '小雞：「沒關係，我是長期投資」😌'],
  ['小雞走進交易所', '狐狸營業員：「歡迎光臨！」', '小雞：「我想買…那個…會漲的」', '狐狸：「大家都想 😅」'],
  ['小雞收盤後想下單', '「咦，收盤了？」', '「那就下預約單吧！」📮', '隔天九點：「成交了！」🎉'],
];

export class Newspaper {
  private el = document.createElement('div');
  private page = 0;
  private day: MarketDay | null = null;
  onClose: () => void = () => {};

  constructor() {
    this.el.className = 'paper-wrap'; this.el.hidden = true;
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.dataset.pg) { this.page = Number(t.dataset.pg); this.draw(); }
      if (t.classList.contains('paper-close') || t === this.el) this.close();
    });
    document.body.append(this.el);
  }
  get open() { return !this.el.hidden; }
  show(day: MarketDay | null) { this.day = day; this.page = 0; this.draw(); this.el.hidden = false; }
  close() { if (this.el.hidden) return; this.el.hidden = true; this.onClose(); }

  private draw() {
    // dated today in Taiwan, as the morning paper is
    const d = this.day, date = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    const [y, m, dd] = date.split('-').map(Number), wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    const issue = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) - 20_000;
    const head = `<header class="np-mast"><div class="np-ear l">館內閱覽<br>請放回報架</div><h1>小雞財經報</h1><div class="np-ear r">每份 10 啾幣<br>交易所免費看</div></header>
      <div class="np-date"><span>中華民國${cnNum(y - 1911)}年${m}月${dd}日　星期${WEEK[wd]}</span><span>CHICK FINANCIAL DAILY</span><span>第 ${fmt(issue)} 號</span></div>`;
    const tabs = `<nav class="np-tabs">${['頭版', '股市', '生活'].map((t, k) => `<button data-pg="${k}" class="${k === this.page ? 'on' : ''}">${t}</button>`).join('')}<button class="paper-close">看完了，摺起來</button></nav>`;
    const body = !d ? '<p class="np-lede">今天的報紙還沒送來…晚點再看看吧。</p>' : this.page === 0 ? this.front(d, date) : this.page === 1 ? this.market(d) : this.life(date);
    this.el.innerHTML = `<article class="np">${head}${body}<footer class="np-foot"><span>小雞財經報・${['A1 頭版', 'B1 股市', 'C1 生活'][this.page]}</span><span>行情資料來源：臺灣證券交易所（${d ? d.date.replace(/-/g, '/') : ''} 收盤）・遊戲幣，不是投資建議</span></footer></article>${tabs}`;
  }

  private movers(d: MarketDay) {
    return STOCKS.filter((s) => d.q[s.code]).map((s) => { const q = d.q[s.code]; return { s, q, ch: q.c - q.p, pct: ((q.c - q.p) / q.p) * 100 }; });
  }

  private front(d: MarketDay, date: string) {
    const ix = d.idx, pts = ix ? ix.c - ix.p : 0, pct = ix ? (pts / ix.p) * 100 : 0;
    const verb = !ix ? '台股今日' : Math.abs(pct) < 0.1 ? '台股平盤作收' : pct > 1.5 ? '台股大漲' : pct > 0 ? '台股小漲' : pct < -1.5 ? '台股重挫' : '台股小跌';
    const mv = this.movers(d).sort((a, b) => b.pct - a.pct), up = mv[0], dn = mv[mv.length - 1];
    const ups = mv.filter((x) => x.ch > 0).length, dns = mv.filter((x) => x.ch < 0).length;
    const [nh, nb] = ISLAND_NEWS[pickBy(date, 1, ISLAND_NEWS.length)], [nh2, nb2] = ISLAND_NEWS[(pickBy(date, 1, ISLAND_NEWS.length) + 3) % ISLAND_NEWS.length];
    const [wi, wt, wc] = WEATHER[pickBy(date, 2, WEATHER.length)];
    const cls = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
    return `<div class="np-front">
      <h2 class="np-head ${cls(pts)}">${verb}${ix && Math.abs(pct) >= 0.1 ? ` ${fmt(Math.abs(pts), 0)} 點` : ''}<small>加權指數收 ${ix ? fmt(ix.c, 2) : '—'}</small></h2>
      <p class="np-sub">${esc(up.s.name)}${up.pct > 0 ? ` 漲 ${up.pct.toFixed(2)}% 領漲` : ' 表現最好'}・${esc(dn.s.name)}${dn.pct < 0 ? ` 跌 ${Math.abs(dn.pct).toFixed(2)}%` : ' 持平'}</p>
      <div class="np-cols">
        <p class="np-lede"><b>【本報訊】</b>${d.date.slice(5).replace('-', '月')}日台股${ix ? `加權指數${pts >= 0 ? '上漲' : '下跌'} ${fmt(Math.abs(pts), 2)} 點（${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%），收在 ${fmt(ix.c, 2)} 點` : '交易如常'}。本報追蹤的 ${mv.length} 檔個股中，上漲 ${ups} 檔、下跌 ${dns} 檔。漲幅最大的是${esc(up.s.name)}（${up.s.code}），收 ${px(up.q.c)} 元；${esc(dn.s.name)}（${dn.s.code}）表現較弱，收 ${px(dn.q.c)} 元。小雞證券提醒，今天交易所播放的就是這一天的行情，九點開盤、一點半收盤。</p>
        <div class="np-box"><h4>漲幅前三</h4>${mv.slice(0, 3).map((x) => `<div><span>${esc(x.s.name)}</span><b class="${cls(x.ch)}">${x.pct >= 0 ? '+' : ''}${x.pct.toFixed(2)}%</b></div>`).join('')}<h4>跌幅前三</h4>${mv.slice(-3).reverse().map((x) => `<div><span>${esc(x.s.name)}</span><b class="${cls(x.ch)}">${x.pct >= 0 ? '+' : ''}${x.pct.toFixed(2)}%</b></div>`).join('')}</div>
        <h3>${esc(nh)}</h3><p>${esc(nb)}</p>
        <figure class="np-photo"><div class="np-pic">🐥🎠🌳</div><figcaption>小雞們在遊樂園裡度過愉快的一天（本報記者攝）</figcaption></figure>
        <h3>${esc(nh2)}</h3><p>${esc(nb2)}</p>
        <div class="np-box np-weather"><h4>小雞島天氣</h4><div class="w">${wi}<b>${wt}</b><span>${wc - 3}～${wc}°C</span></div><small>降雨機率 ${pickBy(date, 3, 6) * 10}%・海浪平穩，適合游泳</small></div>
      </div></div>`;
  }

  private market(d: MarketDay) {
    const mv = this.movers(d), cls = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
    const vol = [...mv].sort((a, b) => b.q.v - a.q.v).slice(0, 3);
    const [ch, cb] = COLUMNS[pickBy(d.plays, 4, COLUMNS.length)];
    return `<div class="np-market">
      <h2 class="np-head small">今日股市行情<small>單位：元・張（1 張 = 1,000 股）</small></h2>
      <table class="np-table"><thead><tr><th>代號</th><th>股票</th><th>開盤</th><th>最高</th><th>最低</th><th>收盤</th><th>漲跌</th></tr></thead><tbody>
      ${mv.map((x) => `<tr><td>${x.s.code}</td><td>${esc(x.s.name)}</td><td>${px(x.q.o)}</td><td>${px(x.q.h)}</td><td>${px(x.q.l)}</td><td><b>${px(x.q.c)}</b></td><td class="${cls(x.ch)}">${x.ch > 0 ? '▲' : x.ch < 0 ? '▼' : ''}${x.ch ? px(Math.abs(x.ch)) : '—'}</td></tr>`).join('')}
      </tbody></table>
      <div class="np-cols">
        <div class="np-box"><h4>成交量排行</h4>${vol.map((x, k) => `<div><span>${k + 1}. ${esc(x.s.name)}</span><b>${fmt(Math.round(x.q.v / 1000))} 張</b></div>`).join('')}</div>
        <h3>專欄｜${esc(ch)}</h3><p>${esc(cb)}<br><span class="np-by">文／分析師老雞</span></p>
        <p class="np-note">※ 本版行情為臺灣證券交易所 ${d.date.replace(/-/g, '/')} 收盤資料。小雞證券的價格在交易時間內每 15 秒模擬跳動一次，開盤、最高、最低、收盤都和真的一樣。</p>
      </div></div>`;
  }

  private life(date: string) {
    const comic = COMIC[pickBy(date, 5, COMIC.length)];
    const ads = [0, 1, 2, 3].map((k) => ADS[(pickBy(date, 6, ADS.length) + k) % ADS.length]);
    return `<div class="np-life">
      <h2 class="np-head small">生活・娛樂</h2>
      <div class="np-comic">${comic.map((t, k) => `<div class="cell"><span class="n">${k + 1}</span><div class="pic">${['🐥📈', '🐥🤔', '🐥😮', '🐥😌'][k]}</div><p>${esc(t)}</p></div>`).join('')}</div>
      <div class="np-cols">
        <h3>今日運勢</h3><p>${esc(FORTUNES[pickBy(date, 7, FORTUNES.length)])}。幸運顏色：${['黃色', '粉紅色', '天藍色', '奶油色', '薄荷綠'][pickBy(date, 8, 5)]}。</p>
        <div class="np-ads">${ads.map(([t, s, c]) => `<div class="ad" style="border-color:${c}"><b style="color:${c}">${esc(t)}</b><small>${esc(s)}</small></div>`).join('')}</div>
        <h3>讀者投書</h3><p>「第一次在交易所下單，手心都是汗。狐狸營業員很有耐心，教我看漲跌顏色：紅漲綠跌，跟我想的相反！」——讀者 小黃</p>
      </div></div>`;
  }
}

