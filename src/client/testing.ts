// Handles for automatic play-through tests. Left out of the real build.
import { anyMove, autoMove, botMove } from '../engine/bot';
import { CARDS } from '../engine/defs';
import * as G from '../engine/game';
import * as R from '../engine/room';
import type { Game, GEvent, Intent } from '../engine/types';
import { E, act, choose, confirm, room as lobby, spotNow } from './act';
import { face } from './cards';
import * as M from './board/moves';
import { board, showing } from './director';
import { enter } from './net';
import { S, set } from './store';

/** Makes one sensible move for the player on this screen, through the same path a tap would take. */
async function auto() { const g = S.live; if (!g || S.me < 0 || S.playing || g.phase === 'over') return ''; const a = (() => { try { const c = JSON.parse(JSON.stringify(E(g))); c.pend = c.pend.map((x: any) => (x.p !== S.me ? x : x.k === 'wellpick' ? { ...x, opts: g.my.opts } : x.k === 'perk' ? { ...x, opts: g.my.perk } : x)); const k = c.pend.find((x: any) => x.k === 'peek' && x.p === S.me); if (k) c.players[k.from].hand = g.my.peek; return botMove(c, S.me) ?? autoMove(c, S.me); } catch { return null; } })(); if (!a) return ''; if (spotNow()) choose(null); set({ sheet: '', arg: null }); await act(a); return a.a; }

/* A room inside this page, so any moment of any game can be opened at once. */
let r: R.Room | null = null, sock: Fake | null = null, hold = false; const copy = (x: any) => JSON.parse(JSON.stringify(x));
class Fake {
  static OPEN = 1; readyState = 0; onopen: any; onmessage: any; onclose: any; name = '';
  constructor(_u: string) { sock = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 5); }
  say(m: unknown) { const d = typeof m === 'string' ? m : JSON.stringify(m); setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: d }), 5); }
  room(full: boolean, since: number) { const now = Date.now(); this.say({ t: 'room', full, s: R.shared(r!, now, since), me: R.personal(r!, this.name, since) }); }
  send(raw: string) {
    if (raw === 'ping') return this.say('pong'); const m = JSON.parse(raw), now = Date.now(), was = JSON.stringify(r);
    if (m.t === 'join') { this.name = R.join(r!, m.name, m.token, now).m.name; this.say({ t: 'you', name: this.name }); this.room(true, 0); return; }
    if (m.t !== 'act' && m.t !== 'lobby') return; try { if (m.t === 'act') R.play(r!, this.name, m.i, now); else R.lobby(r!, this.name, m, now); push(); this.say({ t: 'ok', n: m.n }); } catch (e) { r = JSON.parse(was); this.say({ t: 'err', n: m.n, m: (e as Error).message }); }
  }
  close(code = 1000) { this.readyState = 3; this.onclose?.({ code }); }
}
function push() { const since = r!.sent; sock?.room(false, since); r!.sent = R.lastEvent(r!); R.trim(r!); }
setInterval(() => { if (!r || hold) return; const now = Date.now(); R.nextWake(r, now); if (R.tick(r, now)) push(); }, 120);
interface O { map?: string; set?: object; n?: number; seed?: number; steps?: number; me?: number; also?: (g: Game) => [number, any] | null | undefined | false }
let games = 0;
function fresh(o: O, seed: number) { const now = Date.now(); r = R.newRoom('TEST', now); r.gameNo = games++; R.join(r, 'Asha', 'x', now); for (let i = 1; i < (o.n ?? 4); i++) R.lobby(r, 'Asha', { do: 'bot' }, now); R.lobby(r, 'Asha', { do: 'set', set: { timer: 0, ...(o.map ? { map: o.map } : {}), ...o.set } }, now); R.start(r, now, seed); return r.game!; }
/** `also` may slip in a move the practice players would never make. */
const step = (g: Game, o: O): [number, Intent] | null => { const x = o.also?.(g); if (x) try { G.act(copy(g), x[0], x[1]); return x; } catch { /* not allowed now */ } return anyMove(g); };
async function join() { const now = Date.now(); R.find(r!, 'Asha')!.conn = false; r!.busy = now; r!.game!.cine = 0; r!.sent = R.lastEvent(r!); (r as any).key = ''; (r as any).pendKey = ''; R.trim(r!); (window as any).WebSocket = Fake; await enter('TEST', 'Asha'); }
/** Opens a game at the first moment `ok` likes. */
async function moment(o: O, ok: (g: Game, me: number) => boolean = () => false) { hold = true; for (let s = 0; s < 60; s++) { const g = fresh(o, (o.seed ?? 5) + s * 997), me = R.seatOf(r!, 'Asha'); for (let i = 0; i < (o.steps ?? 900) && g.phase !== 'over'; i++) { if (ok(g, me)) { await join(); hold = false; return true; } const a = step(g, o); if (!a) break; G.act(g, a[0], a[1]); } if (ok(g, me) || o.steps) { await join(); hold = false; return true; } } return false; }
/** Starts a whole game from the first camp, with practice players in the other seats. */
async function begin(o: O) { hold = true; fresh(o, o.seed ?? 5); await join(); hold = false; }
let next: [number, Intent] | null = null;
/** Finds the first time an event of this kind happens and opens the game just before it. `go()` then lets it happen. */
async function before(k: string, o: O = {}, ok: (e: GEvent, g: Game, me: number) => boolean = () => true) {
  hold = true; for (let s = 0; s < 80; s++) { let g = fresh(o, (o.seed ?? 5) + s * 997); const me = R.seatOf(r!, 'Asha'); for (let i = 0; i < 1100 && g.phase !== 'over'; i++) { const a = step(g, o); if (!a) break; const was = JSON.stringify(g), id = g.nextId; G.act(g, a[0], a[1]); if (g.ev.some((e) => e.id >= id && e.k === k && ok(e, g, me))) { r!.game = g = JSON.parse(was); next = a; await join(); return true; } } } return false;
}
function go(only = '') { const [p, a] = next!; R.play(r!, r!.game!.players[p].name, a, Date.now()); if (only) r!.game!.ev = r!.game!.ev.filter((e) => e.id <= r!.sent || only.split(',').includes(e.k)); push(); hold = true; }
export function expose() { Object.assign(window, { __S: S, __room: lobby, __act: act, __auto: auto, __board: board, __showing: showing, __confirm: confirm, __begin: begin, __moment: moment, __before: before, __go: go, __as: (p: number, a: any) => { R.play(r!, r!.game!.players[p].name, a, Date.now()); push(); }, __free: () => { hold = false; }, __hold: () => { hold = true; }, __set: set, __copy: copy, __r: () => r, __G: G, __face: face, __cards: CARDS, __M: M }); }
