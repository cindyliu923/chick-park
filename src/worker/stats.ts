import { DurableObject } from 'cloudflare:workers';

// Stats: one Durable Object that keeps daily totals for the owner's dashboard.
// Islands count things in memory and send them here every few minutes, so this
// costs a handful of database writes per island per flush, not one per action.
// Nothing here identifies a person: visitors are counted by a one-way hash of the
// random id each browser makes for itself, and chat is never stored (except what
// players report, which is kept for 30 days so it can be looked at).

export interface StatsAdd {
  day: string;
  counts?: Record<string, number>;
  max?: Record<string, number>;
  visitors?: string[];
}

/** today in Taiwan time, e.g. 2026-12-04 */
export const twDay = (t = Date.now()) => new Date(t + 8 * 3600_000).toISOString().slice(0, 10);
/** if the dashboard's own writes pass this in a day, only the core numbers are kept */
const ROW_BUDGET = 40_000;
const CORE = /^(join|playsec|chat|conn|msgs|visitors|new|peak|hour:|report|dev:|ratelimit|deny:|conn:|sys:)/;
const KEEP_DAYS = 90;
const KEEP_REPORT_DAYS = 30;
const MAX_REPORTS = 500;
/** wrong admin keys allowed per address per hour */
const MAX_FAILS = 5;

export class Stats extends DurableObject {
  private sql: SqlStorage;
  private fails = new Map<string, { n: number; t: number }>();
  private cleaned = '';

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS daily (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k));
      CREATE TABLE IF NOT EXISTS visitors (day TEXT NOT NULL, h TEXT NOT NULL, PRIMARY KEY (day, h));
      CREATE TABLE IF NOT EXISTS seen (h TEXT PRIMARY KEY, day TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (t INTEGER NOT NULL, island TEXT NOT NULL, data TEXT NOT NULL);`);
  }

  private bump(day: string, k: string, n: number, max = false) {
    const c = this.sql.exec(max
      ? 'INSERT INTO daily (day, k, n) VALUES (?, ?, ?) ON CONFLICT (day, k) DO UPDATE SET n = max(n, excluded.n)'
      : 'INSERT INTO daily (day, k, n) VALUES (?, ?, ?) ON CONFLICT (day, k) DO UPDATE SET n = n + excluded.n', day, k, n);
    return c.rowsWritten;
  }

  private rowsToday(day: string) {
    return (this.sql.exec('SELECT n FROM daily WHERE day = ? AND k = ?', day, 'sys:rows').toArray()[0]?.n as number) ?? 0;
  }

  /** drop anything older than we keep, once a day */
  private cleanup(day: string) {
    if (this.cleaned === day) return;
    this.cleaned = day;
    const old = twDay(Date.now() - KEEP_DAYS * 86400_000);
    this.sql.exec('DELETE FROM daily WHERE day < ?', old);
    this.sql.exec('DELETE FROM visitors WHERE day < ?', old);
    this.sql.exec('DELETE FROM seen WHERE day < ?', old);
    this.sql.exec('DELETE FROM reports WHERE t < ?', Date.now() - KEEP_REPORT_DAYS * 86400_000);
  }

  add(body: StatsAdd) {
    const day = typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : twDay();
    this.cleanup(day);
    const lean = this.rowsToday(day) > ROW_BUDGET;
    let rows = 0;
    for (const [k, n] of Object.entries(body.counts ?? {}).slice(0, 200)) {
      if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || k.length > 40 || (lean && !CORE.test(k))) continue;
      rows += this.bump(day, k, Math.round(n));
    }
    for (const [k, n] of Object.entries(body.max ?? {}).slice(0, 50)) {
      if (typeof n !== 'number' || !Number.isFinite(n) || k.length > 40) continue;
      rows += this.bump(day, k, Math.round(n), true);
    }
    let fresh = 0, firstTime = 0;
    for (const h of (body.visitors ?? []).slice(0, 500)) {
      if (typeof h !== 'string' || !/^[0-9a-f]{16}$/.test(h)) continue;
      const v = this.sql.exec('INSERT OR IGNORE INTO visitors (day, h) VALUES (?, ?)', day, h).rowsWritten;
      if (!v) continue;
      fresh++; rows += v;
      const s = this.sql.exec('INSERT OR IGNORE INTO seen (h, day) VALUES (?, ?)', h, day).rowsWritten;
      if (s) { firstTime++; rows += s; }
    }
    if (fresh) rows += this.bump(day, 'visitors', fresh);
    if (firstTime) rows += this.bump(day, 'new', firstTime);
    this.bump(day, 'sys:rows', rows + 1);
  }

  report(island: string, data: unknown) {
    this.sql.exec('INSERT INTO reports (t, island, data) VALUES (?, ?, ?)', Date.now(), island.slice(0, 24), JSON.stringify(data).slice(0, 4000));
    const n = this.sql.exec('SELECT count(*) AS n FROM reports').toArray()[0].n as number;
    if (n > MAX_REPORTS) this.sql.exec('DELETE FROM reports WHERE rowid IN (SELECT rowid FROM reports ORDER BY t LIMIT ?)', n - MAX_REPORTS);
    this.bump(twDay(), 'sys:rows', 1);
  }

  /** is this address locked out after too many wrong admin keys? */
  locked(ip: string) {
    const f = this.fails.get(ip);
    if (!f || Date.now() - f.t > 3600_000) return false;
    return f.n >= MAX_FAILS;
  }
  failed(ip: string) {
    const f = this.fails.get(ip);
    if (!f || Date.now() - f.t > 3600_000) this.fails.set(ip, { n: 1, t: Date.now() });
    else f.n++;
    if (this.fails.size > 1000) this.fails.clear();
  }

  summary(days = 30) {
    const from = twDay(Date.now() - (days - 1) * 86400_000);
    const out: Record<string, Record<string, number>> = {};
    for (const r of this.sql.exec('SELECT day, k, n FROM daily WHERE day >= ? ORDER BY day', from)) {
      (out[r.day as string] ??= {})[r.k as string] = r.n as number;
    }
    const reports = this.sql.exec('SELECT t, island, data FROM reports ORDER BY t DESC LIMIT 60').toArray()
      .map((r) => ({ t: r.t as number, island: r.island as string, ...JSON.parse(r.data as string) }));
    return { days: out, reports };
  }
}
