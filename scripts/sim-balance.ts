// Balance report for one mode: npx tsx scripts/sim-balance.ts <mode> <games> <seed>
import { DEFAULTS } from '../src/engine/defs';
import { MAPS } from '../src/engine/maps';
import * as G from '../src/engine/game';
import { play } from './sim';
const [mode = 'standard', N = '200', S = '1', a, b] = process.argv.slice(2); if (a) G.COOP.goal.fill(+a); if (b) { G.COOP.ruin.fill(+b); G.COOP.betrayer.fill(+b); }
const by: Record<string, any> = {}, seed = +S * 100003;
for (let i = 0; i < +N; i++) {
  const m = MAPS[(i * 11 + +S) % 144]; let k = m.min + (i % (m.max - m.min + 1)); if (mode === 'teams') k = Math.max(4, k + (k % 2)); if (mode === 'betrayer') k = Math.max(4, k);
  const g = G.newGame('b' + i, seed + i * 7919, { ...DEFAULTS, map: m.id, mode: mode as any, target: mode === 'long' ? 14 : 10 }, Array.from({ length: k }, (_, j) => ({ name: 'B' + j, color: j, bot: true, team: Math.floor(j / 2) })));
  play(g); const s = (by[k] ??= { games: 0, rounds: 0, turns: 0, ruin: 0, trades: 0, tr: 0, seats: Array(k).fill(0), spread: 0 }); s.games++; s.rounds += g.round; s.turns += g.turnNo; if (g.reason === 'ruin') s.ruin++; s.trades += g.players.reduce((x, P) => x + P.st.trades, 0) / 2; g.winner.forEach((w) => s.seats[w]++); const r = g.players.map((_, p) => G.renown(g, p)); s.spread += Math.max(...r) - Math.min(...r);
}
console.log(mode); console.table(Object.fromEntries(Object.entries(by).map(([k, s]) => [k, { games: s.games, rounds: +(s.rounds / s.games).toFixed(1), turns: Math.round(s.turns / s.games), 'lost to ruin %': Math.round((s.ruin / s.games) * 100), 'trades per game': +(s.trades / s.games).toFixed(1), 'gap first-last': +(s.spread / s.games).toFixed(1), seats: s.seats.map((x: number) => Math.round((x / s.games) * 100)).join(' ') }])));
