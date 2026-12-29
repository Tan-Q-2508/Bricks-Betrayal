// Full games over real connections: every seat is its own socket, some drop out and come back (also from "another device"),
// some send nonsense, and everything each seat is told gets checked for leaks and lost events.
// A room is written as players,mode,map,mods+mods and several are joined with ";".
import { autoMove, botMove } from '../src/engine/bot';

export interface Sock { readyState: number; send(d: string): void; close(): void; addEventListener(k: string, f: (e: any) => void): void }
export interface Door { dial(code: string): Promise<Sock>; open(): Promise<any> }
export async function play(door: Door, secs: number, all: string, once = false, dropRate = 0.0025) {
  const end = Date.now() + secs * 1000, st = { rooms: 0, games: 0, over: 0, moves: 0, drops: 0, moved: 0, junk: 0, msgs: 0, bytes: 0, biggest: 0, lag: [] as number[], refused: {} as Record<string, number>, bad: [] as string[] };
  const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), rnd = Math.random, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)], bad = (m: string) => { if (st.bad.length < 25) st.bad.push(m); };
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  let line = Date.now();
  class Seat {
    /** the number of its newest line */ cur = 0; s: Sock | null = null; st: any = null; me: any = null; n = 0; on = false; asked = 0; lastEv = 0; idle = 0; dead = '';
    constructor(public code: string, public name: string, public token: string) {}
    /** Opens a line. Sometimes a second one is dialled before the first is through: then only the newest counts, in whatever order they arrive. */
    join(): Promise<string> {
      const mine = (this.cur = ++line);
      return new Promise((ready) => {
        const done = (w: string) => ready(mine === this.cur ? w : ''), t = setTimeout(() => done('no answer'), 9000); let first = true; void door.dial(this.code).then((s) => { if (mine === this.cur) { this.s = s; this.n = 0; this.asked = 0; } s.addEventListener('close', (e: any) => { if (this.s !== s) return; this.on = false; this.dead = String(e.code); if (mine === this.cur && +e.code === 4002) bad(`${this.name}: an older line pushed out the newer one`); });
        s.addEventListener('message', (e: any) => {
          const d = String(e.data); st.msgs++; st.bytes += d.length; st.biggest = Math.max(st.biggest, d.length); if (d === 'pong' || this.s !== s) return; const m = JSON.parse(d);
          if (m.t === 'err') { this.asked = 0; if (first) { clearTimeout(t); done(m.m); } else st.refused[m.m] = (st.refused[m.m] ?? 0) + 1; }
          else if (m.t === 'ok') { if (this.asked) st.lag.push(Date.now() - this.asked); this.asked = 0; }
          else if (m.t === 'room') { this.take(m, first); if (first) { first = false; clearTimeout(t); this.on = true; this.dead = ''; done(''); } }
        }); s.send(JSON.stringify({ t: 'join', name: this.name, token: this.token, d: mine })); }, (e) => { clearTimeout(t); done(`no connection: ${e}`); });
      });
    }
    /** A line that was given up but still gets through must not push out the one that took its place. */
    async late() { const s = await door.dial(this.code), c = await new Promise<string>((ok) => { setTimeout(() => ok('left open'), 5000); s.addEventListener('close', (e: any) => ok(String(e.code))); s.send(JSON.stringify({ t: 'join', name: this.name, token: this.token, d: this.cur - 1 })); }); if (c !== '4001' || !this.on) bad(`late line: ${c}, seat ${this.on ? 'still' : 'no longer'} there`); }
    take(m: any, first: boolean) {
      const o = this.st, g = m.s.game; this.st = m.s; this.me = m.me; if (!g) { this.lastEv = 0; return; } if (o?.gameNo !== m.s.gameNo) this.lastEv = 0;
      const ids = m.s.ev.map((e: any) => e.id); if (!first && ids.length && this.lastEv && ids[0] <= this.lastEv) bad(`${this.name}: event ${ids[0]} came twice`); if (ids.length) this.lastEv = ids[ids.length - 1]; if (m.s.ev.some((e: any) => e.only)) bad('a private event was sent to everyone'); if (m.me.ev.some((e: any) => !e.only?.includes(m.me.i))) bad('got somebody else\'s private event');
      const open = g.phase === 'over' || g.set.mods.includes('open') || g.law === 'glass'; g.players.forEach((P: any, i: number) => { if (!open && sum(P.hand)) bad(`${P.name}'s hand was shown to everyone`); if (g.phase !== 'over' && (P.cards.length || P.ambition)) bad(`${P.name}'s secrets were shown`); if (i === m.me.i && P.n !== sum(m.me.hand)) bad('card count is wrong'); if (P.n < 0 || m.me.hand?.some((x: number) => x < 0)) bad('negative cards'); }); if (g.traitor >= 0 && !g.exposed && g.phase !== 'over') bad('the Betrayer was shown to everyone'); if (/"(rng|deck|honours|votes)":\[?[^,\]}]*\d/.test(JSON.stringify({ rng: g.rng, deck: g.deck, honours: g.honours }))) bad('hidden state was sent');
    }
    say(m: any) { if (this.s?.readyState === 1) { this.asked = Date.now(); this.s.send(JSON.stringify({ ...m, n: ++this.n })); } }
    view() { const g = JSON.parse(JSON.stringify(this.st.game)), me = this.me, i = me.i; Object.assign(g, { nextSky: '', lastSky: '', drifts: 0, deck: [], rng: Math.floor(rnd() * 1e9), votes: {}, bids: {}, honours: [], turtle: {}, v: 1, ev: [], deadline: 0, cine: 0, whisper: me.whisper ?? 0, nextId: 1, traitor: me.traitor ? i : g.traitor }); Object.assign(g.players[i], { hand: me.hand, cards: me.cards, ambition: me.ambition }); g.pend = g.pend.map((x: any) => (x.p !== i ? x : x.k === 'wellpick' ? { ...x, opts: me.opts } : x.k === 'perk' ? { ...x, opts: me.perk } : x)); const k = g.pend.find((x: any) => x.k === 'peek' && x.p === i); if (k) g.players[k.from].hand = me.peek; g.pacts = [...g.pacts, ...(me.asked ?? [])]; return g; }
    /** One move, like a person at the table would send it. */
    step() {
      if (!this.on || this.asked || this.st?.phase !== 'game' || this.st.paused) return; const g = this.st.game, i = this.me.i; if (!g || i < 0 || g.phase === 'over') return;
      if (rnd() < 0.01) { st.junk++; const J: any[] = [{ t: 'act', i: { a: 'camp', v: '0,0' } }, { t: 'act', i: { a: 'bank', give: -1, get: 99 } }, { t: 'act', i: null }, { t: 'act', i: { a: '__proto__' } }, { t: 'act', i: { a: 'offer', give: [9, 9, 9, 9, 9, 9, 9], want: [1, 0, 0, 0, 0, 0, 0] } }, { t: 'lobby', do: 'set', set: { target: 1 } }, { t: 'act', i: { a: 'tithe', cards: [-5, 0, 0, 0, 0, 0, 0] } }, { t: 'lobby', do: 'kick', name: 'Bot0' }, { t: 'zzz' }, { t: 'act', i: { a: 'gift', to: i, give: [1, 0, 0, 0, 0, 0, 0] } }]; this.say(pick(J)); try { if (rnd() < 0.3) this.s!.send('{"t":'); if (rnd() < 0.2) this.s!.send('x'.repeat(5000)); } catch { /* it had just closed */ } if (this.asked) setTimeout(() => (this.asked = 0), 400); return; }
      let a: any = null; try { a = botMove(this.view(), i); if (!a && ++this.idle > 40) { a = autoMove(this.view(), i); this.idle = 0; } } catch (e) { bad(`bot: ${String(e).slice(0, 120)}`); } if (a) { this.idle = 0; st.moves++; this.say({ t: 'act', i: a }); }
    }
  }
  async function room(spec: string, no: number) {
    const [n, mode, map, mods] = spec.split(','), r = await door.open(); if (!r.code) { bad(`no room: ${JSON.stringify(r)}`); return; } st.rooms++; const seats = Array.from({ length: +n }, (_, i) => new Seat(r.code, `Bot${i}`, `tok-${no}-${i}`));
    for (const s of seats) { const w = await s.join(); if (w) bad(`join: ${w}`); } await pick(seats).late(); const host = seats[0], set: any = { timer: 60, mode: mode || 'standard' }; if (map) set.map = map; host.say({ t: 'lobby', do: 'set', set }); await nap(120); if (mods) host.say({ t: 'lobby', do: 'set', set: { mods: mods.split('+') } }); await nap(150); if (mods && host.st.set.mods.length !== mods.split('+').length) bad(`mods not taken: ${host.st.set.mods}`); host.say({ t: 'lobby', do: 'start' }); await nap(300); if (host.st.phase !== 'game') { bad(`did not start: ${spec} ${JSON.stringify(st.refused)}`); return; } st.games++;
    while (Date.now() < end) {
      await nap(6); const s = (rnd() < 0.6 && seats.find((x) => x.me?.i === host.st.game?.turn)) || pick(seats); s.step(); if (s.on && rnd() < dropRate && s.st.game?.phase !== 'over') { st.drops++; const old = s.s!; if (rnd() < 0.4) { st.moved++; void s.join().then((w) => { if (w && !/in use/.test(w)) bad(`rejoin: ${w}`); if (w) setTimeout(() => void s.join(), 200); }); if (rnd() < 0.5) old.close(); } else { old.close(); s.on = false; setTimeout(() => void s.join().then((w) => { if (w) bad(`back: ${w}`); }), 100 + rnd() * 2500); } }
      if (host.st.game?.phase === 'over' && seats.every((x) => x.on)) { st.over++; await nap(60); const h = seats.find((x) => x.st.host === x.name) ?? host; if (once || Date.now() > end - 4000) break; h.say({ t: 'lobby', do: 'again' }); await nap(250); if (h.st.phase !== 'lobby') { bad('Play again did not work'); break; } h.say({ t: 'lobby', do: 'start' }); await nap(300); if (h.st.phase !== 'game') { bad('second game did not start'); break; } st.games++; }
    }
    const rounds = host.st.game?.round, moves = host.st.game?.players.length, turn = host.st.game?.turnNo; for (const s of seats) { const o = s.s; s.s = null; o?.close(); } return `${spec}: ${moves} players, round ${rounds}, turn ${turn}, ${host.st.game?.phase}`;
  }
  const lines = await Promise.all(all.split(';').map(room)), l = st.lag.sort((a, b) => a - b); return { lines, st: { ...st, lag: l.length ? { half: l[l.length >> 1], p99: l[Math.floor(l.length * 0.99)], worst: l[l.length - 1] } : 0 } };
}
