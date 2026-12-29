// The Room Durable Object: sockets, saving and one alarm. All rules live in src/engine.
// Free-plan care: sockets hibernate, heartbeats never wake the room, and there is no setTimeout or setInterval.
import { DurableObject } from 'cloudflare:workers';
import * as R from '../engine/room';
import { RuleError } from '../engine/types';
import type { Env } from './index';

interface Att { name: string; at: number }
const MAX_BYTES = 2048, PER_SECOND = 20, STALE = 35_000; // clients ping every 10 s
export const CLOSE = { gone: 4001, replaced: 4002, closed: 4003 };

export class Room extends DurableObject<Env> {
  private r: R.Room | null = null;
  private saved = '';
  private alarmAt = 0;
  private rate = new Map<WebSocket, { s: number; n: number; seq: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS snap (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
      const row = ctx.storage.sql.exec("SELECT v FROM snap WHERE k = 'room'").toArray()[0]; if (!row) return;
      this.saved = row.v as string; this.r = JSON.parse(this.saved); this.alarmAt = (await ctx.storage.getAlarm()) ?? 0;
      // After a real restart the sockets are gone but the snapshot still says "connected".
      const live = new Set(ctx.getWebSockets().map((w) => (w.deserializeAttachment() as Att | null)?.name.toLowerCase())); let ch = false;
      for (const m of this.r!.members) if (m.conn && !m.bot && !live.has(m.name.toLowerCase())) { R.drop(this.r!, m.name, Date.now()); ch = true; } if (ch) this.commit();
    });
  }
  async create(code: string): Promise<boolean> { if (this.r) return false; this.r = R.newRoom(code, Date.now()); this.commit(); return true; }
  async exists(): Promise<boolean> { return !!this.r; }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 }); if (!this.r) return new Response('No such room', { status: 404 });
    if (this.ctx.getWebSockets().length > 40) return new Response('Room is full', { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server); return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const r = this.r; if (!r || typeof raw !== 'string' || raw.length > MAX_BYTES) return; const now = Date.now(), s = Math.floor(now / 1000);
    let c = this.rate.get(ws); if (!c) this.rate.set(ws, (c = { s, n: 0, seq: 0 })); if (c.s !== s) { c.s = s; c.n = 0; } if (++c.n > PER_SECOND) return;
    let m: any; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return; const att = ws.deserializeAttachment() as Att | null, seq = Number.isInteger(m.n) ? (m.n as number) : 0;
    if (m.t !== 'join') { if (!att) return; if (seq && seq <= c.seq) return; if (seq) c.seq = seq; }
    try {
      if (m.t === 'join') { if (att) return; this.join(ws, m, now); return; }
      if (m.t === 'doing') { const k = String(m.k ?? ''); if (/^[a-z]{0,10}$/.test(k)) for (const w of this.ctx.getWebSockets()) if (w !== ws && w.deserializeAttachment()) this.say(w, { t: 'doing', name: att!.name, k }); return; } // nothing to save, just a hint for the others
      const swept = this.sweep(now, ws);
      if (m.t === 'act') R.play(r, att!.name, m.i, now); else if (m.t === 'lobby') { const kicked = m.do === 'kick' ? String(m.name) : ''; R.lobby(r, att!.name, m, now); if (kicked && !R.find(r, kicked)) this.shut(kicked, CLOSE.closed); } else if (m.t === 'leave') { this.shut(att!.name, CLOSE.gone); R.leave(r, att!.name, now); } else if (!swept) return;
      this.push(); this.say(ws, { t: 'ok', n: seq });
    } catch (e) { this.undo(e); this.say(ws, { t: 'err', n: seq, m: e instanceof RuleError ? e.message : 'That did not work. Please try again.' }); }
  }
  private join(ws: WebSocket, m: any, now: number) {
    const { m: me, took, late } = R.join(this.r!, m.name, String(m.token ?? ''), now, Number.isSafeInteger(m.d) ? m.d : 0); if (late) { this.bye(ws, CLOSE.gone, 'late'); return; } if (took) this.shut(me.name, CLOSE.replaced);
    ws.serializeAttachment({ name: me.name, at: now } satisfies Att); this.push(ws); this.say(ws, { t: 'you', name: me.name }); this.sendTo(ws, this.pack(0), 0, true);
  }
  async webSocketClose(ws: WebSocket) { this.gone(ws); this.bye(ws, 1000, 'bye'); } // answering the goodbye lets the browser close at once
  async webSocketError(ws: WebSocket) { this.gone(ws); }
  private gone(ws: WebSocket) {
    this.rate.delete(ws); const a = ws.deserializeAttachment() as Att | null; if (!a || !this.r) return;
    if (this.ctx.getWebSockets().some((w) => w !== ws && w.readyState === 1 && (w.deserializeAttachment() as Att | null)?.name === a.name)) return; // replaced by a newer tab
    R.drop(this.r, a.name, Date.now()); this.push(ws);
  }
  /** Phones that went to sleep or lost signal never say goodbye: no heartbeat for a while counts as leaving. */
  private sweep(now: number, me?: WebSocket) {
    let ch = false; for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment() as Att | null; if (w === me) continue; const last = Math.max(a?.at ?? now, this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0); if (!a || now - last < STALE) continue; w.serializeAttachment(null); this.bye(w, CLOSE.gone, 'stale'); R.drop(this.r!, a.name, now); ch = true; } return ch;
  }
  async alarm() {
    this.alarmAt = 0; const r = this.r; if (!r) return; const now = Date.now();
    if (r.empty && now >= r.empty + (r.phase === 'game' ? R.GAME_TTL : R.LOBBY_TTL) - 1000) { for (const w of this.ctx.getWebSockets()) w.close(CLOSE.closed, 'closed'); this.r = null; this.saved = ''; await this.ctx.storage.deleteAll(); return; }
    try { const s = this.sweep(now), t = R.tick(r, now); if (s || t) this.push(); else this.arm(); } catch (e) { this.undo(e); this.alarmAt = Date.now() + 4000; await this.ctx.storage.setAlarm(this.alarmAt); }
  }

  /* ---- saving, clocks, sending */
  private commit() { this.arm(); this.saved = JSON.stringify(this.r); this.ctx.storage.sql.exec("INSERT OR REPLACE INTO snap (k, v) VALUES ('room', ?)", this.saved); }
  private undo(e: unknown) { if (!(e instanceof RuleError)) console.error('room error', e); if (this.saved) this.r = JSON.parse(this.saved); }
  private arm() { const w = R.nextWake(this.r!, Date.now()); if (!w) return; if (this.alarmAt && this.alarmAt <= w && this.alarmAt > Date.now()) return; this.alarmAt = w; void this.ctx.storage.setAlarm(w); }
  private pack(since: number) { return JSON.stringify(R.shared(this.r!, Date.now(), since)); }
  private sendTo(ws: WebSocket, pack: string, since: number, full = false) { const a = ws.deserializeAttachment() as Att | null; if (!a) return; try { ws.send(`{"t":"room","full":${full},"s":${pack},"me":${JSON.stringify(R.personal(this.r!, a.name, since))}}`); } catch { /* closing */ } }
  /** Saves the room and tells everyone. The message is written first, because the board pictures in it are not kept. */
  private push(skip?: WebSocket) { const r = this.r!, since = r.sent, pack = this.pack(since); r.sent = R.lastEvent(r); R.trim(r); this.commit(); for (const w of this.ctx.getWebSockets()) if (w !== skip) this.sendTo(w, pack, since); }
  private bye(ws: WebSocket, code: number, why: string) { try { ws.close(code, why); } catch { /* closed already */ } }
  private say(ws: WebSocket, m: unknown) { try { ws.send(JSON.stringify(m)); } catch { /* closing */ } }
  private shut(name: string, code: number) { for (const w of this.ctx.getWebSockets()) if ((w.deserializeAttachment() as Att | null)?.name.toLowerCase() === name.toLowerCase()) { w.serializeAttachment(null); this.bye(w, code, 'bye'); } }
}
