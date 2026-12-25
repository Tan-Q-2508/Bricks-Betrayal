// Plays many whole games with practice players, checks the rules hold, and prints balance numbers. npm run sim -- [games] [seed]
import { DEFAULTS, sum } from '../src/engine/defs';
import { MAPS } from '../src/engine/maps';
import { MODS, fitMods } from '../src/engine/mods';
import { shuffle } from '../src/engine/rng';
import * as G from '../src/engine/game';
import { botMove, autoMove } from '../src/engine/bot';
import type { Game, Settings } from '../src/engine/types';

const N = Number(process.argv[2] ?? 288), seed0 = Number(process.argv[3] ?? 1), only = process.argv[4] || undefined, plain = process.argv[5] === 'plain';
export function check(g: Game) {
  g.players.forEach((P, i) => { if (P.hand.some((n) => n < 0 || !Number.isInteger(n))) throw new Error('bad hand ' + i + JSON.stringify(P.hand)); });
  const gr = G.graph(g), s = new Set<string>(), e = new Set<string>(); for (const b of g.builds) { const v = G.vOf(g, b); if (!gr.v.has(v) || s.has(v)) throw new Error('bad build ' + v); s.add(v); }
  for (const r of g.roads) { const k = G.eOf(g, r); const E = gr.e.get(k); if (!E || e.has(k)) throw new Error('bad road ' + k); if (!(E.trail || E.lane)) throw new Error(`road nowhere on ${g.map} round ${g.round}: ${JSON.stringify(r)} tiles ${JSON.stringify(E.tiles.map((t) => gr.tile.get(t.id)))} after ${JSON.stringify(g.ev.slice(-6)).slice(0, 1500)}`); e.add(k); }
  const at = new Set(g.tiles.map((t) => t.q + ',' + t.r)); if (at.size !== g.tiles.length) throw new Error('tiles overlap'); for (const c of g.creatures) if (!gr.tile.has(c.tile)) throw new Error('creature lost');
}
export function play(g: Game, maxRounds = 60): number {
  let steps = 0, idle = 0;
  while (g.phase !== 'over' && g.round < maxRounds && steps < 60000) {
    let moved = false; const before = g.turnNo; let inTurn = 0;
    for (let k = 0; k < g.players.length; k++) for (let j = 0; j < 50; j++) { const a = botMove(g, k); if (!a) break; try { G.act(g, k, a); } catch (x) { throw new Error(`${g.map} r${g.round} p${k} ${JSON.stringify(a)}: ${(x as Error).message}\n${(x as Error).stack}`); } steps++; moved = true; inTurn++; if (steps % 7 === 0) check(g); if ((g.phase as string) === 'over') break; if (g.turnNo !== before && !G.isBlitz(g)) break; }
    if (G.isBlitz(g) && g.phase !== 'setup' && (g.phase as string) !== 'over') { G.blitzTick(g); moved = true; }
    if (!moved) { if (++idle > 3) { const w = G.waiting(g)[0], a = autoMove(g, w); if (!a) throw new Error('stuck ' + g.map + ' ' + JSON.stringify(g.pend)); G.act(g, w, a); } } else idle = 0;
  }
  check(g); return steps;
}
if (process.argv[1]?.endsWith('sim.ts')) {
  const st: Record<string, any> = {}, seatW: number[] = [], evs: Record<string, number> = {}; let done = 0, capped = 0, bank = 0, comeback = 0, sizeMax = 0, cpu = 0, acts = 0;
  for (let i = 0; i < N; i++) {
    const m = MAPS[(i * 7 + seed0) % MAPS.length], n = m.min + ((i * 3 + seed0) % (m.max - m.min + 1)), mode = only ?? (['standard', 'standard', 'standard', 'blitz', 'long', 'teams', 'betrayer', 'wrath'] as const)[i % 8];
    const set: Settings = { ...DEFAULTS, map: m.id, mode: mode as any, acts: (['normal', 'cruel', 'rare', 'normal'] as const)[i % 4], creatures: (['few', 'many', 'helpers', 'few'] as const)[i % 4], reshuffle: i % 2 === 0, target: mode === 'long' ? 14 : mode === 'wrath' || mode === 'betrayer' ? 10 : 10, fairDice: i % 3 === 0 }; set.mods = plain ? [] : fitMods({ ...set, map: m.id }, shuffle({ rng: seed0 * 31 + i * 7 }, Object.keys(MODS)).slice(0, i % 7));
    const md = mode === 'teams' ? (n % 2 ? n + 1 : Math.max(4, n)) : mode === 'betrayer' ? Math.max(4, n) : n, seats = Array.from({ length: md }, (_, k) => ({ name: 'Bot ' + k, color: k, bot: true, team: Math.floor(k / 2) }));
    const g = G.newGame('sim' + i + '-' + seed0, seed0 * 7919 + i * 104729, set, seats); const mid: { v: number } = { v: -1 }, t0 = performance.now(); acts += play(g); cpu += performance.now() - t0; void mid;
    sizeMax = Math.max(sizeMax, JSON.stringify(g).length); const s = (st[mode + ' ' + m.size] ??= { n: 0, rounds: 0, capped: 0, win: 0, cards: 0, ruin: 0, saved: 0, tr: 0 }); s.n++; s.rounds += g.round; if (g.phase !== 'over') { s.capped++; capped++; } else done++;
    if (g.reason === 'ruin') s.ruin++; if (g.reason === 'saved') s.saved++; if (mode === 'standard') g.winner.forEach((w) => (seatW[w] = (seatW[w] ?? 0) + 1)); s.tr += g.players.reduce((a, P) => a + P.st.trades, 0) / 2 / g.players.length; for (const e of g.ev) evs[e.k] = (evs[e.k] ?? 0) + 1; bank += sum(g.cairn); void comeback;
  }
  console.table(Object.fromEntries(Object.entries(st).sort().map(([k, s]) => [k, { games: s.n, rounds: +(s.rounds / s.n).toFixed(1), unfinished: s.capped, ruin: s.ruin, saved: s.saved, tradesEach: +(s.tr / s.n).toFixed(1) }])));
  console.log({ done, capped, seatWins: seatW, biggestState: sizeMax, msPerMove: +(cpu / acts).toFixed(3) }); console.log(evs);
}
