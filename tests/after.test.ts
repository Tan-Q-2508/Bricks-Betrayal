// Cards must never change without an event that says so, and the state shown after the last event must be the real one.
import { expect, test } from 'vitest';
import { DEFAULTS, sum } from '../src/engine/defs';
import { act, blitzTick, isBlitz, newGame } from '../src/engine/game';
import { anyMove, botMove } from '../src/engine/bot';
import { MAPS } from '../src/engine/maps';
import { MODS, fitMods } from '../src/engine/mods';
import { privateGame, publicEvents, publicGame } from '../src/engine/view';
import { after, delta } from '../src/client/after';
import { say } from '../src/client/say';

const join = (g: any, me: number): any => { const p = JSON.parse(JSON.stringify(publicGame(g))), my = JSON.parse(JSON.stringify(privateGame(g, me))); return { ...p, players: p.players.map((P: any, i: number) => (i === me ? { ...P, hand: my.hand, cards: my.cards, ambition: my.ambition } : P)), my }; };
const modes = ['standard', 'standard', 'blitz', 'long', 'teams', 'betrayer', 'wrath'];
test('every card that comes or goes is explained by an event, for every player and mod', () => {
  let steps = 0, events = 0; const seen = new Set<string>(), bad = new Map<string, number>();
  const [part, of] = (process.env.PART ?? '0/1').split('/').map(Number); for (let s = part; s < +(process.env.GAMES ?? 42); s += of) {
    const m = MAPS[(s * 11) % MAPS.length], mode = modes[s % modes.length], n = mode === 'teams' ? Math.max(4, m.min + (m.min % 2)) : Math.max(mode === 'betrayer' ? 4 : 2, m.min); const base: any = { ...DEFAULTS, mode, map: m.id, creatures: 'many', acts: 'cruel', pacts: true }; base.mods = fitMods(base, Object.keys(MODS).slice(s % 28, (s % 28) + 4));
    const g = newGame('t', s * 97 + 5, base, Array.from({ length: n }, (_, k) => ({ name: 'P' + k, color: k, bot: true, team: k >> 1 }))), me = s % n; let st = join(g, me), last = 0; const evs0 = [...publicEvents(g, 0)]; last = g.nextId - 1; void evs0;
    for (let i = 0; i < 520 && g.phase !== 'over'; i++) {
      let moved = false; for (let p = 0; p < n; p++) { const q = (p + i) % n, a = botMove(g, q); if (a) { act(g, q, a); moved = true; break; } } if (!moved) { const x = anyMove(g); if (x) act(g, ...x); else if (isBlitz(g)) blitzTick(g); else break; } if (isBlitz(g) && i % 5 === 0) blitzTick(g);
      const to = join(g, me), evs = JSON.parse(JSON.stringify([...publicEvents(g, last), ...privateGame(g, me, last).ev].sort((a, b) => a.id - b.id))); last = g.nextId - 1; steps++;
      const tot = evs.map((e: any) => delta(e, me)); for (let p = 0; p < n; p++) { const want = to.players[p].n - st.players[p].n, got = tot.reduce((x: number, d: any) => x + (d.n[p] ?? 0), 0); if (want !== got && !evs.some((e: any) => e.k === 'card' && e.c === 'flag')) { const k = evs.map((e: any) => e.k).join('+') || 'nothing'; bad.set(k, (bad.get(k) ?? 0) + 1); } }
      let x = st; evs.forEach((e: any, k: number) => { events++; seen.add(e.k); say(e, x, me); x = after(x, e, to, evs.slice(k + 1), me); expect(x.players.every((P: any) => P.n >= 0 && P.hand.every((h: number) => h >= 0))).toBe(true); }); if (evs.length) expect(x).toBe(to); st = to; expect(sum(to.players[me].hand)).toBe(to.players[me].n);
    }
  }
  console.log({ steps, events, kinds: [...seen].sort().join(' ') }, Object.fromEntries(bad)); expect(Object.fromEntries(bad)).toEqual({});
}, 110_000);

test('creatures wake with an event of their own, and stay out of sight until it is shown', () => {
  let woke = 0, again = 0;
  for (let s = 0; s < 30; s++) {
    const m = MAPS[(s * 5) % MAPS.length], n = Math.max(2, m.min), g = newGame('w', s * 31 + 7, { ...DEFAULTS, map: m.id, creatures: 'many' } as any, Array.from({ length: n }, (_, k) => ({ name: 'P' + k, color: k, bot: true, team: 0 }))); let st = join(g, 0), last = g.nextId - 1;
    for (let i = 0; i < 260 && g.phase !== 'over'; i++) {
      let moved = false; for (let p = 0; p < n && !moved; p++) { const a = botMove(g, p); if (a) { act(g, p, a); moved = true; } } if (!moved) { const x = anyMove(g); if (x) act(g, ...x); else break; }
      const to = join(g, 0), evs = JSON.parse(JSON.stringify(publicEvents(g, last))); last = g.nextId - 1; let x = st;
      evs.forEach((e: any, k: number) => {
        const nx = after(x, e, to, evs.slice(k + 1), 0), up = (v: any) => v.creatures.filter((c: any) => !c.helper && c.sleep < v.round).map((c: any) => c.k).sort().join(); // in sight
        if (e.k === 'round') { const w = evs.slice(k + 1).find((y: any) => y.k === 'wake'); if (w) expect(up(nx)).toBe(up(x)); else if (evs.length > k + 1) expect(up(nx)).toBe(up(x)); }
        if (e.k === 'wake') { woke++; if (x.round > 2) again++; for (const c of e.cs) { expect(up(x).split(',')).not.toContain(c); expect(up(nx).split(',')).toContain(c); } expect(say(e, x, 0)!.t).toMatch(/ (is|are) awake$/); }
        x = nx;
      }); st = to;
    }
  }
  expect(woke).toBeGreaterThan(25); expect(again).toBeGreaterThan(0);
}, 60_000);
