import type { ClientMsg, ServerMsg } from '../shared/protocol';

export type Status = 'connecting' | 'online' | 'offline';

export class Net {
  private ws: WebSocket | null = null;
  private ping = 0;
  private retry = 0;
  private closedByUs = false;
  island = '';
  onMessage: (m: ServerMsg) => void = () => {};
  onStatus: (s: Status) => void = () => {};
  onRefused: () => void = () => {};

  constructor(private hello: () => Extract<ClientMsg, { t: 'hello' }>) {}

  async connect(want = '') {
    this.closedByUs = false;
    this.onStatus('connecting');
    try {
      const r = await fetch(`/api/join?island=${encodeURIComponent(want || this.island)}`);
      const { island } = (await r.json()) as { island: string };
      this.island = island;
    } catch {
      return this.scheduleRetry();
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws/${this.island}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify(this.hello()));
      clearInterval(this.ping);
      this.ping = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 20_000);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong' || this.ws !== ws) return; // (a connection this one has replaced: ignore it)
      try {
        const m = JSON.parse(ev.data) as ServerMsg;
        if (m.t === 'welcome') this.onStatus('online');
        if (m.t === 'err' && m.code === 'full') this.island = '';
        this.onMessage(m);
      } catch { /* ignore malformed */ }
    };
    let opened = false;
    ws.addEventListener('open', () => (opened = true));
    ws.onclose = () => {
      clearInterval(this.ping);
      if (this.ws !== ws || this.closedByUs) return;
      // refused before it opened: the island is full or this network has too many players on it
      if (!opened) { this.island = ''; this.onRefused(); }
      this.scheduleRetry();
    };
  }

  private scheduleRetry() {
    this.onStatus('offline');
    const wait = Math.min(15_000, 1000 * 2 ** this.retry++);
    setTimeout(() => !this.closedByUs && this.connect(), wait);
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close() {
    this.closedByUs = true;
    this.ws?.close();
  }
}
