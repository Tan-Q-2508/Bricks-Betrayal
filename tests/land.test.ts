import { describe, expect, it } from 'vitest';
import { DEFAULTS } from '../src/engine/defs';
import { eid, isLand, isWater } from '../src/engine/hex';
import { MAPS } from '../src/engine/maps';
import * as G from '../src/engine/game';
import { autoMove, botMove } from '../src/engine/bot';
import { modClash } from '../src/engine/mods';
import type { Game } from '../src/engine/types';
import { check } from '../scripts/sim';

const MOVES = ['drift', 'collide', 'spin', 'uplift', 'inlet', 'turtle', 'sink', 'rise'];
const landAt = (g: Game, v: string) => { const gr = G.graph(g); return (gr.v.get(v)?.tiles ?? []).map((t) => gr.tile.get(t.id)!).filter((t) => isLand(t.t)).map((t) => t.id); };
const snap = (g: Game) => ({ b: g.builds.map((b) => ({ p: b.p, lv: b.lv, v: G.vOf(g, b), on: landAt(g, G.vOf(g, b)) })), n: g.players.map((P, p) => P.free + g.roads.filter((r) => r.p === p).length), free: g.players.map((P) => P.free), h: g.harbours.length, wet: new Set(g.tiles.filter((t) => isWater(t.t)).map((t) => t.id)), last: g.nextId });
/** What must hold for every player's things whenever the land changes. */
function safe(g: Game, was: ReturnType<typeof snap>, at: string) {
  const gr = G.graph(g), moved = g.ev.some((e) => e.id >= was.last && ['drift', 'spin', 'turtle'].includes(e.k));
  expect(g.builds.length, at).toBe(was.b.length);
  g.builds.forEach((b, i) => { const o = was.b[i], v = G.vOf(g, b), on = landAt(g, v); expect([b.p, b.lv], at).toEqual([o.p, o.lv]); if (!moved) expect(v, `${at} stayed where it was`).toBe(o.v); expect(on.length, `${at} stands on land`).toBeGreaterThan(0); expect(on.some((t) => o.on.includes(t)), `${at} travelled with its own land`).toBe(true); });
  g.players.forEach((P, p) => expect(P.free + g.roads.filter((r) => r.p === p).length, `${at} trails of ${p}`).toBe(was.n[p]));
  const told = g.players.map((_, p) => g.ev.filter((e) => e.id >= was.last && e.back).reduce((n, e) => n + (e.back[p] ?? 0), 0)); g.players.forEach((P, p) => expect(P.free - was.free[p], `${at} told ${p}`).toBe(told[p]));
  for (const r of g.roads) { const E = gr.e.get(G.eOf(g, r))!; expect(r.boat ? E.lane : E.trail, `${at} ${r.boat ? 'lane' : 'trail'}`).toBe(true); }
  const used = new Set<string>(); for (const h of g.harbours) if (!h.inland) { const t = gr.tile.get(h.tile)!, k = eid(t.q, t.r, h.e); expect(t && isLand(t.t) && gr.e.get(k)!.lane, `${at} harbour by the sea`).toBe(true); expect(used.has(k), `${at} two harbours`).toBe(false); used.add(k); }
  expect(g.harbours.length, `${at} harbours`).toBeGreaterThanOrEqual(was.h - 1); check(g);
}
function run(ids: typeof MAPS, seed: number) {
  const seen: Record<string, number> = {}; let returned = 0, ports = 0, grounded = 0;
  for (const m of ids) {
    const set = { ...DEFAULTS, map: m.id, creatures: 'many' as const, acts: 'rare' as const, drift: true, mods: [] as string[] }; if (!modClash(set, 'rift')) set.mods = ['rift'];
    const g = G.newGame('land', seed * 101 + m.id.length, set, Array.from({ length: m.min + (seed % 2 ? 0 : Math.min(2, m.max - m.min)) }, (_, k) => ({ name: 'P' + k, color: k, bot: true, team: k })));
    for (let i = 0; i < 2600 && g.phase !== 'over' && g.round < 11; i++) {
      let a = null, p = 0; for (; p < g.players.length; p++) if ((a = botMove(g, p))) break; if (!a) { p = G.waiting(g)[0]; a = autoMove(g, p); } if (!a) break; const was = snap(g), boats = g.roads.filter((r) => r.boat).length; G.act(g, p, a);
      const es = g.ev.filter((e) => e.id >= was.last && MOVES.includes(e.k)); if (!es.length) continue; for (const e of es) { seen[e.k] = (seen[e.k] ?? 0) + 1; returned += Object.values(e.back ?? {}).reduce((n: number, x) => n + (x as number), 0); ports += e.ports ?? 0; } grounded += boats - g.roads.filter((r) => r.boat).length; safe(g, was, `${m.id} seed ${seed} round ${g.round} ${es.map((e) => e.k)}`);
    }
  }
  return { seen, returned, ports, grounded };
}
describe('when the land moves, nobody loses what they built', () => {
  for (const seed of [1, 2]) for (const [half, ids] of [['first', MAPS.slice(0, 72)], ['second', MAPS.slice(72)]] as const) it(`settlements, trails, boat lanes and harbours after every movement: ${half} half of the maps, seed ${seed}`, () => {
    const r = run(ids as any, seed); console.log(r); expect(Object.values(r.seen).reduce((a, b) => a + b, 0)).toBeGreaterThan(80); expect(r.returned).toBeGreaterThan(20);
  }, 90000);
});
