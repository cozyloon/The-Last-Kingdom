/** Thin WebSocket client for the co-op relay server (server/server.mjs). */
export type Msg = { t: string; from?: number; to?: number; [k: string]: any };

export interface PartyInfo { code: string; name: string; host: string; ch: number; players: number; max: number }

/** Asks the server which parties are open to join. */
export function listParties(url: string): Promise<PartyInfo[]> {
  return new Promise((resolve, reject) => {
    let ws: WebSocket;
    try { ws = new WebSocket(url); } catch { return reject(new Error('That server address is not valid')); }
    const timer = setTimeout(() => { ws.close(); reject(new Error('Could not reach the co-op server')); }, 5000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'list' }));
    ws.onerror = () => { clearTimeout(timer); reject(new Error('Could not reach the co-op server')); };
    ws.onmessage = (ev) => {
      try { const m = JSON.parse(ev.data); if (m.t === 'list') { clearTimeout(timer); resolve(m.rooms as PartyInfo[]); ws.close(); } } catch { /* ignore */ }
    };
  });
}

export class Net {
  private ws: WebSocket | null = null;
  id = 0;
  isHost = false;
  code = '';
  peers = new Set<number>();
  onMsg: (m: Msg) => void = () => {};
  onClose: (reason: string) => void = () => {};

  get active() { return !!this.ws && this.ws.readyState === WebSocket.OPEN && this.id > 0; }

  /** Opens a party (no code) or joins one. Resolves once the server has seated us. */
  connect(url: string, code: string | null, party: { name: string; hero: string; ch: number; open: boolean } | null = null): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (m: string) => { if (!settled) { settled = true; reject(new Error(m)); } };
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch { return fail('That server address is not valid'); }
      this.ws = ws;
      const timer = setTimeout(() => { fail('Could not reach the co-op server'); ws.close(); }, 6000);
      ws.onopen = () => ws.send(JSON.stringify(code ? { t: 'join', code } : { t: 'create', ...party }));
      ws.onerror = () => fail('Could not reach the co-op server');
      ws.onclose = () => { clearTimeout(timer); fail('Could not reach the co-op server'); if (this.id) this.onClose('Connection to the party was lost'); this.id = 0; this.ws = null; };
      ws.onmessage = (ev) => {
        let m: Msg; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'joined') {
          clearTimeout(timer); settled = true;
          this.id = m.id; this.isHost = m.host; this.code = m.code; this.peers = new Set(m.peers as number[]);
          resolve(); return;
        }
        if (m.t === 'error') { clearTimeout(timer); fail(m.m); ws.close(); return; }
        if (m.t === 'peer') this.peers.add(m.id);
        if (m.t === 'left') this.peers.delete(m.id);
        if (m.t === 'closed') { this.id = 0; this.onClose('The host has left. The party is over'); ws.close(); return; }
        this.onMsg(m);
      };
    });
  }

  send(m: Msg) { if (this.active) this.ws!.send(JSON.stringify(m)); }
}
