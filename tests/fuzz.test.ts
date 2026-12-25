// More seeds: FUZZ=<n> npx vitest run tests/fuzz.test.ts
import { describe, expect, it } from 'vitest';
import { CARDS, DEFAULTS, MODES, PACTS, sum } from '../src/engine/defs';
import { MAPS } from '../src/engine/maps';
import * as G from '../src/engine/game';
import { botMove } from '../src/engine/bot';
import { MODS, fitMods } from '../src/engine/mods';
import { rand, randInt, pick, shuffle } from '../src/engine/rng';
import { RuleError, type Game } from '../src/engine/types';
import { check } from '../scripts/sim';

const s = { rng: 99 + Number(process.env.FUZZ ?? 0) * 7717 };
const junk = (): any => pick(s, [undefined, null, -1, 0, 1, 3, 6, 7, 999, 1.5, NaN, Infinity, 'x', '', '__proto__', {}, [], [1, 0, 0, 0, 0, 0, 0], [-1, 2, 0, 0, 0, 0, 0], [0.5, 0, 0, 0, 0, 0, 0], [1, 1, 1, 0, 0, 0, 0], true, false]);
const KINDS = ['roll', 'end', 'trail', 'lane', 'camp', 'town', 'hold', 'bank', 'brace', 'tithe', 'stir', 'hunt', 'grit', 'clear', 'kitsune', 'offer', 'answer', 'counter', 'take', 'cancel', 'gift', 'well', 'wellpick', 'pick', 'play', 'pact', 'pactyes', 'pactno', 'betray', 'grudge', 'whisper', 'accuse', 'vote', 'perk', 'fate', 'law', 'bid', 'guard', 'beacon', 'constructor', 'toString', '__proto__'];
const KEYS = ['v', 'e', 'c', 'tile', 'tile2', 'res', 'res2', 'give', 'get', 'want', 'to', 'id', 'p', 'n', 'k', 'pay', 'cards', 'yes', 'i', 'how', 'calm', 'pact', 'counter', 'victim'];
function smart(g: Game, p: number): any { // moves that are nearly right, to reach deep into the rules
  const gr = G.graph(g), P = g.players[p], h = () => { const x = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < 1 + randInt(s, 3); i++) x[randInt(s, 7)]++; return x; };
  return { v: pick(s, [...gr.v.keys()]), e: pick(s, rand(s) < 0.6 ? [...G.legalEdges(g, p, rand(s) < 0.5), 'none'] : [...gr.e.keys()]), c: randInt(s, 5), tile: pick(s, g.tiles).id, tile2: pick(s, g.tiles).id, res: randInt(s, 7), res2: randInt(s, 7), get: randInt(s, 7), to: randInt(s, g.players.length), id: pick(s, [...P.cards.map((c) => c.id), ...g.offers.map((o) => o.id), ...g.pacts.map((x) => x.id), 1]), p: randInt(s, g.players.length), n: randInt(s, 14), k: pick(s, [...Object.keys(PACTS), 'zzz']), pay: pick(s, [h(), P.hand.map((n) => Math.min(1, n))]), cards: h(), yes: rand(s) < 0.5, i: randInt(s, 3), how: pick(s, ['steal', 'mute']), calm: rand(s) < 0.5, pact: g.pacts[0]?.id, counter: rand(s) < 0.4, give: rand(s) < 0.5 ? h() : randInt(s, 7), want: h() };
}
const strip = (g: Game) => JSON.stringify(g);
function fuzz(i: number, mode: string, rounds: number) {
  const m = MAPS[(i * 13) % 144]; let n = m.min + (i % (m.max - m.min + 1)); if (mode === 'teams') n = Math.max(4, n + (n % 2)); if (mode === 'betrayer') n = Math.max(4, n);
  const mods = fitMods({ ...DEFAULTS, map: m.id, mode: mode as any, acts: 'cruel', creatures: 'many' }, shuffle(s, Object.keys(MODS)));
  const g = G.newGame('f' + i, i * 65537 + 3, { ...DEFAULTS, map: m.id, mode: mode as any, acts: 'cruel', creatures: 'many', starting: 'rich', target: 16, mods }, Array.from({ length: n }, (_, k) => ({ name: 'F' + k, color: k, bot: true, team: Math.floor(k / 2) })));
  let ok = 0, bad = 0, idle = 0;
  while (g.phase !== 'over' && g.round < rounds && idle < 4000) {
    for (let k = 0; k < 14; k++) {
      const p = rand(s) < 0.04 ? 99 : randInt(s, g.players.length), sm = g.players[p] ? smart(g, p) : {}, a: any = { a: pick(s, KINDS) }; for (const x of KEYS) { const r = rand(s); if (r < 0.75) a[x] = sm[x]; else if (r < 0.9) a[x] = junk(); }
      if (g.players[p] && rand(s) < 0.02) { g.players[p].cards.push({ id: g.nextId++, k: pick(s, Object.keys(CARDS)), turn: 0 }); g.players[p].hand[randInt(s, 7)] += 3; }
      const before = strip(g), layout = g.layoutV; try { G.act(g, p, a); ok++; idle = 0; check(g); } catch (e) { bad++; if (!(e instanceof RuleError)) throw new Error(`${m.id} ${JSON.stringify(a)} crashed: ${(e as Error).stack}`); const now = strip(g); if (now !== before) throw new Error(`${m.id} refused ${JSON.stringify(a)} (${(e as Error).message}) but changed the game`); expect(g.layoutV).toBe(layout); }
      if ((g.phase as string) === 'over') return { ok, bad };
    }
    for (let p = 0; p < g.players.length; p++) { const a = botMove(g, p); if (a) { G.act(g, p, a); idle = 0; } if ((g.phase as string) === 'over') return { ok, bad }; } if (G.isBlitz(g) && g.phase !== 'setup') G.blitzTick(g); idle++;
    expect(g.players.every((P) => sum(P.hand) >= 0 && P.grit >= 0 && P.free >= 0)).toBe(true);
  }
  expect(idle).toBeLessThan(4000); return { ok, bad };
}
describe('random and hostile moves never crash or corrupt a game', () => {
  for (const mode of Object.keys(MODES)) it(mode, () => { let ok = 0, bad = 0; for (let i = 0; i < (process.env.FUZZ ? 12 : 5) || (ok <= 300 && i < 60); i++) { /* keeps going until enough of its moves were accepted */ const r = fuzz(i * 7 + mode.length + Number(process.env.FUZZ ?? 0) * 31, mode, 6); ok += r.ok; bad += r.bad; } expect(ok).toBeGreaterThan(300); expect(bad).toBeGreaterThan(300); }, 60000);
});
