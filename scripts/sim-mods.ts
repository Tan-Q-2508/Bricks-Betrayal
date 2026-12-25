// How each mod changes a game: npx tsx scripts/sim-mods.ts <games per mod> <seed> [part/of]
import { DEFAULTS } from '../src/engine/defs';
import { MAPS } from '../src/engine/maps';
import { MODS, mapSays } from '../src/engine/mods';
import * as G from '../src/engine/game';
import { play } from './sim';
const [N = '24', S = '1', part = '0/1'] = process.argv.slice(2), [a, b] = part.split('/').map(Number), out: Record<string, any> = {};
for (const k of ['-', ...Object.keys(MODS)].filter((_, i) => i % b === a)) {
  const pool = MAPS.filter((m) => m.min <= 4 && m.max >= 4 && (k === '-' || !mapSays(m, k))); const s = { rounds: 0, gap: 0, ms: 0, state: 0, ev: 0, seats: [0, 0, 0, 0] };
  for (let i = 0; i < +N; i++) { const m = pool[(i * 7 + +S) % pool.length], g = G.newGame('x', +S * 1009 + i * 7919, { ...DEFAULTS, map: m.id, mods: k === '-' ? [] : [k] }, Array.from({ length: 4 }, (_, j) => ({ name: 'B' + j, color: j, bot: true, team: 0 }))), t = performance.now(); const n = play(g); s.ms += (performance.now() - t) / n; s.rounds += g.round; const r = g.players.map((_, p) => G.renown(g, p)); s.gap += Math.max(...r) - Math.min(...r); s.state = Math.max(s.state, JSON.stringify(g).length); g.winner.forEach((w) => s.seats[w]++); }
  out[k] = { rounds: +(s.rounds / +N).toFixed(1), 'gap first-last': +(s.gap / +N).toFixed(1), 'ms per move': +(s.ms / +N).toFixed(2), 'state KB': Math.round(s.state / 1000), 'wins by seat %': s.seats.map((x) => Math.round((x / +N) * 100)).join(' ') };
}
console.table(out);
