// Bricks & Betrayal: the rules. Pure and deterministic: (state, player, intent) -> state changes + events.
// No clock, no network, no Math.random. Time arrives through `now` in the room layer.
import { ACTS, ACT_ODDS, AMBITIONS, BASIC, BEASTS, CALM_SIGN, CARDS, COST, FOODS, GLIM, MATS, PACE, PACTS, REALMS, RN, SHOW, TITLES, TNAME, TRES, none, pips, sum, type Cost } from './defs';
import { NB, dist, eid, graphFor, isLand, isWater, other, vid, type Graph } from './hex';
import { dealMap, mapById } from './maps';
import { pick, rand, randInt, shuffle, weighted } from './rng';
import { RuleError, type Build, type Creature, type Game, type Hand, type Intent, type Offer, type Player, type Settings, type Tile } from './types';

const fail = (m: string): never => { throw new RuleError(m); };
const need: (c: any, m: string) => asserts c = (c, m) => { if (!c) fail(m); };
export const ev = (g: Game, k: string, d: Record<string, any> = {}) => { g.ev.push({ id: g.nextId++, k, ...d }); g.cine += (SHOW[k] ?? 0) * PACE[g.set.pace]; if (g.ev.length > 160) g.ev.splice(0, g.ev.length - 160); };
export const graph = (g: Game): Graph => graphFor(g.layoutV, g.tiles);
export const tw = (g: Game, t: string) => mapById(g.map)!.twists.includes(t);
export const T = (g: Game, id: number) => graph(g).tile.get(id)!;
const touchLayout = (g: Game) => { g.layoutV++; };
export const isBlitz = (g: Game) => g.set.mode === 'blitz';
export const isIsland = (g: Game) => g.set.mode === 'wrath' || g.set.mode === 'betrayer';
export const isTeams = (g: Game) => g.set.mode === 'teams';

/* ------------------------------------------------------------------ lookups */
export const vOf = (g: Game, b: { tile: number; c: number }) => { const t = T(g, b.tile); return vid(t.q, t.r, b.c); };
export const eOf = (g: Game, r: { tile: number; e: number }) => { const t = T(g, r.tile); return eid(t.q, t.r, r.e); };
export function occ(g: Game) {
  const b = new Map<string, Build>(), r = new Map<string, number>();
  for (const x of g.builds) b.set(vOf(g, x), x);
  for (const x of g.roads) r.set(eOf(g, x), x.p);
  return { b, r };
}
export const partnerOf = (g: Game) => (g.players.length >= 6 && !isBlitz(g) ? (g.turn + Math.floor(g.players.length / 2)) % g.players.length : -1);
export const canAct = (g: Game, p: number) => g.phase === 'main' && !g.pend.some((x) => x.p === p) && (isBlitz(g) || ((p === g.turn || p === partnerOf(g)) && !g.pend.length));
export const mine = (g: Game, p: number) => g.builds.filter((b) => b.p === p);
export const tilesAt = (g: Game, v: string) => graph(g).v.get(v)?.tiles.map((t) => T(g, t.id)) ?? [];
export const ownersAt = (g: Game, tile: number) => { const t = T(g, tile), o = occ(g).b, s = new Set<number>(); for (let c = 0; c < 6; c++) { const b = o.get(vid(t.q, t.r, c)); if (b) s.add(b.p); } return [...s]; };
export const buildsAt = (g: Game, tile: number) => { const t = T(g, tile), o = occ(g).b, s: Build[] = []; for (let c = 0; c < 6; c++) { const b = o.get(vid(t.q, t.r, c)); if (b) s.push(b); } return s; };
const beasts = (g: Game, fx: string) => g.creatures.filter((c) => c.sleep < g.round && BEASTS[c.k].fx.split(' ').includes(fx));
const beside = (g: Game, p: number, fx: string) => beasts(g, fx).some((c) => ownersAt(g, c.tile).includes(p));
export const awake = (g: Game, c: Creature) => c.sleep < g.round;
const near = (g: Game, t: Tile) => NB.map(([q, r]) => graph(g).at.get(`${t.q + q},${t.r + r}`)).filter((x) => x !== undefined).map((x) => T(g, x!));
export const isCoast = (g: Game, t: Tile) => near(g, t).some((o) => isWater(o.t)) || near(g, t).length < 6;

/* ------------------------------------------------------------------ renown */
export function publicRenown(g: Game, p: number) {
  const P = g.players[p];
  return mine(g, p).reduce((n, b) => n + b.lv, 0) + g.titles.filter((t) => t.p === p).length * 2 + P.hunts + (relicHolder(g) === p ? 2 : 0);
}
export const secretRenown = (g: Game, p: number) => g.players[p].cards.filter((c) => CARDS[c.k].secret).length + (g.players[p].ambition?.done ? 2 : 0);
export const renown = (g: Game, p: number) => publicRenown(g, p) + secretRenown(g, p);
export function relicHolder(g: Game): number {
  if (!tw(g, 'relic')) return -1;
  const m = g.tiles.find((t) => t.mark); if (!m) return -1;
  const s: Record<number, number> = {}; for (const b of buildsAt(g, m.id)) s[b.p] = (s[b.p] ?? 0) + b.lv;
  const o = Object.entries(s).sort((a, b) => b[1] - a[1]); return o.length && (o.length === 1 || o[0][1] > o[1][1]) ? Number(o[0][0]) : -1;
}
export const teamScore = (g: Game, team: number) => g.players.reduce((n, P, i) => n + (P.team === team ? renown(g, i) : 0), 0);
export const target = (g: Game) => (isTeams(g) ? Math.round(g.set.target * g.set.teamSize * 0.85) : g.set.target);
export const totalRenown = (g: Game) => g.players.reduce((n, _, i) => n + publicRenown(g, i), 0);

export function longestRoute(g: Game, p: number): number {
  const G = graph(g), o = occ(g), adj = new Map<string, { e: string; to: string }[]>();
  for (const r of g.roads) if (r.p === p) { const e = G.e.get(eOf(g, r)); if (!e) continue; for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a)!.push({ e: e.id, to: b }); } }
  let best = 0, steps = 0; const used = new Set<string>();
  const go = (v: string, n: number, start: boolean) => { if (++steps > 40000) return; if (n > best) best = n; const b = o.b.get(v); if (!start && b && !ally(g, b.p, p)) return; for (const x of adj.get(v) ?? []) if (!used.has(x.e)) { used.add(x.e); go(x.to, n + 1, false); used.delete(x.e); } };
  for (const v of adj.keys()) go(v, 0, true);
  return best;
}
const ally = (g: Game, a: number, b: number) => a === b || (isTeams(g) && g.players[a].team === g.players[b].team);
const titleScore: Record<string, (g: Game, p: number) => number> = {
  trail: longestRoute, beast: (g, p) => g.players[p].st.drove, oath: (g, p) => g.players[p].st.kept, coat: (g, p) => g.players[p].st.betrayed, well: (g, p) => g.players[p].st.well,
  trade: (g, p) => g.players[p].st.trades, harbour: (g, p) => { const o = occ(g).b, s = new Set<string>(); for (const h of g.harbours) { const t = T(g, h.tile); for (const c of [h.e, (h.e + 1) % 6]) { const v = vid(t.q, t.r, c); if (o.get(v)?.p === p) s.add(v); } } return s.size; },
  land: (g, p) => new Set(mine(g, p).flatMap((b) => tilesAt(g, vOf(g, b)).map((t) => t.t).filter((t) => t in TRES))).size,
};
const ambitionTest: Record<string, (g: Game, p: number) => boolean> = {
  fisher: (g, p) => mine(g, p).filter((b) => tilesAt(g, vOf(g, b)).some((t) => t.t === 'F')).length >= 3,
  high: (g, p) => mine(g, p).filter((b) => tilesAt(g, vOf(g, b)).some((t) => t.t === 'S')).length >= 3,
  wood: (g, p) => mine(g, p).filter((b) => tilesAt(g, vOf(g, b)).some((t) => t.t === 'W')).length >= 4,
  hoard: (g, p) => g.players[p].hand[GLIM] >= 3,
  tower: (g, p) => mine(g, p).some((b) => b.lv === 3) && mine(g, p).filter((b) => b.lv === 2).length >= 2,
  road: (g, p) => g.roads.filter((r) => r.p === p).length >= 10,
  friend: (g, p) => g.players[p].st.partners.length >= Math.min(3, g.players.length - 1),
  hunter: (g, p) => g.players[p].st.drove >= 2, survive: (g, p) => g.players[p].st.hits >= 5, wisher: (g, p) => g.players[p].st.well >= 4,
  farmer: (g, p) => FOODS.every((f) => mine(g, p).some((b) => tilesAt(g, vOf(g, b)).some((t) => TRES[t.t] === f))),
  towns: (g, p) => mine(g, p).filter((b) => b.lv >= 2).length >= 3,
};
/** Offers and promises that can no longer be honoured are withdrawn at once. */
function tidyOffers(g: Game) {
  const holds = (p: number, h: Hand) => h.every((n, i) => g.players[p].hand[i] >= n);
  g.offers = g.offers.filter((o) => holds(o.from, o.give) && !muted(g, o.from));
  for (const o of g.offers) for (const q of g.players.keys()) { if (o.ans[q] === 'yes' && (!holds(q, o.want) || muted(g, q))) o.ans[q] = 'no'; if (o.counter[q] && !holds(q, o.counter[q].give)) delete o.counter[q]; }
}
function settle(g: Game) {
  if (g.offers.length) tidyOffers(g);
  for (const t of g.titles) {
    const sc = g.players.map((_, p) => titleScore[t.k](g, p)), hold = t.p >= 0 ? sc[t.p] : 0, top = Math.max(...sc), lead = sc.filter((x) => x === top).length === 1 ? sc.indexOf(top) : -1;
    let to = t.p; if (t.p >= 0 && hold < TITLES[t.k].min) to = -1; if (top >= TITLES[t.k].min && lead >= 0 && (to < 0 || top > sc[to])) to = lead;
    if (to !== t.p) { const was = t.p; t.p = to; if (to >= 0) ev(g, 'title', { p: to, was, t: t.k }); } t.n = to >= 0 ? sc[to] : 0;
  }
  g.players.forEach((P, p) => { if (P.ambition && !P.ambition.done && ambitionTest[P.ambition.k](g, p)) { P.ambition.done = true; ev(g, 'ambition', { p, only: [p], a: P.ambition.k }); } });
  if (g.phase === 'over' || g.phase === 'setup') return;
  if (isIsland(g)) { if (totalRenown(g) >= g.goal) return finish(g, g.players.map((_, i) => i).filter((i) => i !== g.traitor), 'saved'); if (g.ruin >= g.ruinMax) return finish(g, g.traitor >= 0 ? [g.traitor] : [], 'ruin'); return; }
  const hit = isTeams(g) ? teamScore(g, g.players[g.turn].team) : renown(g, g.turn);
  if (isBlitz(g)) { const w = g.players.map((_, p) => renown(g, p)), m = Math.max(...w); if (m >= target(g)) finish(g, w.map((x, i) => (x === m ? i : -1)).filter((i) => i >= 0), 'renown'); } else if (g.final < 0 && g.phase === 'main' && hit >= target(g)) { g.final = g.turn; ev(g, 'final', { p: g.turn }); }
}
function finish(g: Game, winner: number[], reason: string) { g.phase = 'over'; g.winner = winner; g.reason = reason; g.pend = []; g.offers = []; ev(g, 'over', { winner, reason }); }
function finishByScore(g: Game) {
  if (isTeams(g)) { const ts = [...new Set(g.players.map((P) => P.team))].map((t) => [t, teamScore(g, t)] as const), m = Math.max(...ts.map((x) => x[1])), w = ts.filter((x) => x[1] === m).map((x) => x[0]); return finish(g, g.players.map((P, i) => (w.includes(P.team) ? i : -1)).filter((i) => i >= 0), 'renown'); }
  const s = g.players.map((P, p) => renown(g, p) * 100 + mine(g, p).length + sum(P.hand) / 100), m = Math.max(...s); finish(g, s.map((x, i) => (x === m ? i : -1)).filter((i) => i >= 0), 'renown');
}

/* ------------------------------------------------------------------ paying */
/** Chooses cards for a cost, always from what the player has most of. Null = can't afford. */
export function pickPay(hand: Hand, c: Cost): Hand | null {
  const h = [...hand], pay = none(), take = (i: number) => { if (h[i] <= 0) return false; h[i]--; pay[i]++; return true; }, most = (a: number[]) => a.reduce((b, i) => (h[i] > h[b] ? i : b), a[0]);
  for (const [i, n] of Object.entries(c.fix ?? {})) for (let k = 0; k < n!; k++) if (!take(+i)) return null;
  for (let k = 0; k < (c.cs ?? 0); k++) if (!take(most([1, 2]))) return null;
  if (c.foods) { const f = FOODS.filter((i) => h[i] > 0).sort((a, b) => h[b] - h[a]).slice(0, c.foods); if (f.length < c.foods) return null; f.forEach(take); }
  for (let k = 0; k < (c.food ?? 0); k++) if (!take(most(FOODS))) return null;
  for (let k = 0; k < (c.mat ?? 0); k++) if (!take(most(MATS))) return null;
  if (c.diff) { const d = [...BASIC, GLIM].filter((i) => h[i] > 0).sort((a, b) => (a === GLIM ? 1 : b === GLIM ? -1 : h[b] - h[a])).slice(0, c.diff); if (d.length < c.diff) return null; d.forEach(take); }
  return pay;
}
const addCost = (a: Cost, b: Cost): Cost => ({ ...a, food: (a.food ?? 0) + (b.food ?? 0) });
const payOut = (P: Player, h: Hand) => { h.forEach((n, i) => { need(P.hand[i] >= n, 'Not enough cards'); }); h.forEach((n, i) => (P.hand[i] -= n)); };
const gain = (P: Player, h: Hand) => { h.forEach((n, i) => (P.hand[i] += n)); };
const one = (i: number, n = 1): Hand => { const h = none(); h[i] = n; return h; };
const okHand = (h: any, max = 40): h is Hand => Array.isArray(h) && h.length === 7 && h.every((n) => Number.isInteger(n) && n >= 0 && n <= max);

export function costOf(g: Game, p: number, what: string, at?: string): Cost {
  let c: Cost = COST[what]; const P = g.players[p], G = graph(g);
  const ts = at ? (what === 'trail' || what === 'lane' ? G.e.get(at)?.tiles.map((t) => t.id) : G.v.get(at)?.tiles.map((t) => t.id)) ?? [] : [];
  if (what === 'town' && P.cheapTown) c = { fix: { 1: 1 }, food: 2 };
  if (what === 'trail' || what === 'lane') { if (ts.some((id) => beasts(g, 'road').some((b) => b.tile === id)) || (what === 'lane' && tw(g, 'wind') && g.wind > 0)) c = { fix: { 0: 1 } }; if (what === 'lane' && tw(g, 'wind') && g.wind < 0) c = addCost(c, { food: 1 }); if (what === 'trail' && g.sky === 'blizzard') c = addCost(c, { food: 1 }); }
  if (ts.some((id) => beasts(g, 'toll').some((b) => b.tile === id))) c = addCost(c, { food: 1 });
  return c;
}

/* ------------------------------------------------------------------ legal spots (shared with the client) */
const pactWith = (g: Game, a: number, b: number, k: string) => g.pacts.find((x) => x.on && x.k === k && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
export function legalEdges(g: Game, p: number, boat: boolean, from?: string): string[] {
  const G = graph(g), o = occ(g), out = new Set<string>();
  if (boat && g.sky === 'storm') return [];
  const bad = new Set(beasts(g, 'nobuild').map((c) => c.tile)), noLane = new Set(beasts(g, 'lanes').map((c) => c.tile));
  const tryV = (v: string) => { for (const e of G.v.get(v)?.edges ?? []) { const E = G.e.get(e)!; if (o.r.has(e) || !(boat ? E.lane : E.trail)) continue; if (E.tiles.some((t) => bad.has(t.id) || (boat && noLane.has(t.id)))) continue; out.add(e); } };
  if (from) { tryV(from); return [...out]; }
  for (const [v, b] of o.b) if (ally(g, b.p, p)) tryV(v);
  for (const [e, q] of o.r) if (ally(g, q, p)) { const E = G.e.get(e); if (!E) continue; for (const v of [E.a, E.b]) { const b = o.b.get(v); if (!b || ally(g, b.p, p)) tryV(v); } }
  return [...out];
}
export function legalCamps(g: Game, p: number): string[] {
  const G = graph(g), o = occ(g), out: string[] = [], setup = g.phase === 'setup', bad = new Set(beasts(g, 'nobuild').map((c) => c.tile));
  for (const x of G.v.values()) {
    if (!x.land || o.b.has(x.id) || x.nb.some((n) => o.b.has(n))) continue;
    if (x.tiles.some((t) => bad.has(t.id))) continue;
    if (setup) { const ts = x.tiles.map((t) => T(g, t.id)); if (ts.filter((t) => t.n && t.t !== 'V').length < 2 || ts.filter((t) => t.fog || t.t === '?').length > 1) continue; } else {
      if (!x.edges.some((e) => { const q = o.r.get(e); return q !== undefined && ally(g, q, p); })) continue;
      if (x.edges.some((e) => { const q = o.r.get(e); return q !== undefined && q !== p && pactWith(g, p, q, 'clear'); })) continue;
    }
    out.push(x.id);
  }
  return out;
}
export const holdMax = (g: Game) => (g.set.mode === 'long' ? 4 : 2);
export function legalUpgrades(g: Game, p: number, lv: 1 | 2): string[] {
  if (lv === 2 && mine(g, p).filter((b) => b.lv === 3).length >= holdMax(g)) return [];
  const bad = new Set(beasts(g, 'nobuild').map((c) => c.tile));
  return mine(g, p).filter((b) => b.lv === lv).map((b) => vOf(g, b)).filter((v) => !graph(g).v.get(v)!.tiles.some((t) => bad.has(t.id)));
}
export const safeFrom = (g: Game, by: number, v: number) => by !== v && (g.players[v].fogged >= g.round || !!pactWith(g, by, v, 'safe'));
export function legalStir(g: Game, p: number, free = false): { c: number; tiles: number[] }[] {
  const taken = new Set(g.creatures.map((c) => c.tile));
  return g.creatures.map((c, i) => ({ c: i, tiles: BEASTS[c.k].helper && !free ? [] : g.tiles.filter((t) => t.id !== c.tile && !taken.has(t.id) && !t.fog && t.t !== '?' && !t.mark && BEASTS[c.k].on.includes(t.t) && ownersAt(g, t.id).every((o) => o === p || BEASTS[c.k].helper || (!safeFrom(g, p, o) && !(g.set.gentle && publicRenown(g, o) <= 3 && !isIsland(g))))).map((t) => t.id) })).filter((x) => x.tiles.length);
}

/* ------------------------------------------------------------------ bank rates */
export function rateFor(g: Game, p: number, res: number, own = true): number {
  if (g.sky === 'calmseas' || g.doubled === p) return 2;
  let r = 4; const o = occ(g).b, shut = new Set(beasts(g, 'lanes').map((c) => c.tile)), G = graph(g);
  if (tw(g, 'market') && g.oneToTwo.includes(res)) r = 2;
  if (beside(g, p, 'fish')) r = Math.min(r, 3);
  if (g.sky !== 'storm') for (const h of g.harbours) {
    const t = T(g, h.tile); if (t.off && t.off.until >= g.round && g.sky === 'wave') continue;
    const E = G.e.get(eid(t.q, t.r, h.e)); if (!E || E.tiles.some((x) => shut.has(x.id))) continue;
    if ([h.e, (h.e + 1) % 6].some((c) => o.get(vid(t.q, t.r, c))?.p === p) && (h.res === -1 || h.res === res)) r = Math.min(r, h.res === -1 ? 3 : 2);
  }
  if (own) for (const x of g.pacts) if (x.on && x.k === 'harbour' && (x.a === p || x.b === p)) r = Math.min(r, rateFor(g, x.a === p ? x.b : x.a, res, false));
  if (own && beside(g, p, 'rate')) r++;
  return r;
}

/* ------------------------------------------------------------------ income */
export function shut(g: Game, t: Tile): string {
  if (t.off && t.off.until >= g.round) return t.off.why;
  if (t.tidal && tw(g, 'tide') && g.tide === 'high') return 'tide';
  if (g.sky === 'drought' && t.t === 'G') return 'drought'; if (g.sky === 'redtide' && t.t === 'F') return 'redtide'; if (g.sky === 'moors' && t.t === 'M') return 'moors'; if (g.sky === 'blizzard' && t.t === 'S') return 'blizzard';
  if (tw(g, 'seasons') && g.round % 4 === 0 && t.t === 'G') return 'winter'; if (g.sky === 'poison' && t.t === 'F') return 'poison';
  return '';
}
const braced = (g: Game, b: Build) => b.lv === 3 || (b.brace ?? 0) >= g.round || g.players[b.p].allBrace >= g.round || tilesAt(g, vOf(g, b)).some((t) => beasts(g, 'ward').some((c) => c.tile === t.id));
export function haunted(g: Game, t: Tile): boolean {
  return g.creatures.some((c) => { const d = BEASTS[c.k]; if (d.helper || !awake(g, c) || d.fx === 'stone') return false; return c.tile === t.id || (d.fx === 'field' && t.t === 'G' && dist(T(g, c.tile), t) === 1); });
}
export function payFor(g: Game, t: Tile, b: Build): [number, number] | null {
  let res = TRES[t.t]; if (res === undefined || t.fog || haunted(g, t)) return null;
  const plus = beasts(g, 'plus').some((c) => c.tile === t.id); if (shut(g, t) && !braced(g, b) && !plus) return null;
  if (beasts(g, 'stone').some((c) => c.tile === t.id)) res = 2;
  let n = b.lv === 3 ? 2 : b.lv; if (g.sky === 'sickness') n = 1;
  if (t.rich && t.rich.from <= g.round && t.rich.to >= g.round) n++; if (plus) n++; if (t.t === 'F' && beasts(g, 'fish').some((c) => c.tile === t.id)) n++;
  if (t.tidal && tw(g, 'tide') && g.tide === 'low') n++; if (g.sky === 'harvest' && FOODS.includes(res)) n++; if (g.sky === 'migration' && t.t === 'M') n++;
  if (t.t === 'U' && g.isNight) n++; if (tw(g, 'favour') && g.sign === t.t) n++;
  if (tw(g, 'seasons') && ({ 1: 'M', 2: 'G', 3: 'W' } as any)[g.round % 4] === t.t) n++;
  return [res, n];
}
function produce(g: Game, n: number): { got: Record<number, Hand>; src: [number, number, number, number][] } {
  const got: Record<number, Hand> = {}, src: [number, number, number, number][] = [];
  for (const t of g.tiles) if (t.n === n && t.t !== 'V') {
    if (tw(g, 'tired') && t.paid === g.round) continue; let any = false;
    for (const b of buildsAt(g, t.id)) { const x = payFor(g, t, b); if (!x) continue; (got[b.p] ??= none())[x[0]] += x[1]; src.push([t.id, b.p, x[0], x[1]]); any = true; }
    if (any) t.paid = g.round;
  }
  for (const [p, h] of Object.entries(got)) { gain(g.players[+p], h); g.players[+p].st.gained += sum(h); }
  return { got, src };
}
export const income = (g: Game, p: number, skip?: Set<number>) => mine(g, p).reduce((n, b) => n + tilesAt(g, vOf(g, b)).reduce((m, t) => m + (t.t in TRES && !skip?.has(t.id) ? pips(t.n) * Math.min(2, b.lv) : 0), 0), 0);
const drawBasic = (g: Game) => randInt(g, 6);
export const stealRandom = (g: Game, from: number, to: number): number => { const h = g.players[from].hand, n = sum(h); if (!n) return -1; let x = randInt(g, n); for (let i = 0; i < 7; i++) if ((x -= h[i]) < 0) { h[i]--; g.players[to].hand[i]++; return i; } return -1; };
const loseRandom = (g: Game, p: number, set = [...BASIC, GLIM], toCairn = true): number => { const h = g.players[p].hand, n = set.reduce((a, i) => a + h[i], 0); if (!n) return -1; let x = randInt(g, n); for (const i of set) if ((x -= h[i]) < 0) { h[i]--; if (toCairn) g.cairn[i]++; return i; } return -1; };

/* ------------------------------------------------------------------ setup */
export const GOAL = [7, 13];
export interface Seat { name: string; color: number; bot: boolean; team: number }
export function newGame(id: string, seed: number, set: Settings, seats: Seat[]): Game {
  const m = mapById(set.map)!; const s = { rng: seed | 0 }; const { tiles, harbours } = dealMap(m, set.reshuffle ? 1 + randInt(s, 3) : 0);
  const ti = shuffle(s, Object.keys(TITLES).filter((k) => set.pacts || (k !== 'oath' && k !== 'coat'))).slice(0, 3), am = shuffle(s, Object.keys(AMBITIONS));
  const nP = seats.length, order = [...Array(nP).keys()]; shuffle(s, order);
  const g: Game = {
    id, v: 1, rng: s.rng, map: m.id, realm: m.realm, set: { ...set }, tiles, layoutV: 1, harbours, builds: [], roads: [], creatures: [], witch: -1,
    players: order.map((i, k) => { const x = seats[i]; return { name: x.name, color: x.color, bot: x.bot, conn: true, team: isTeamsSet(set) ? x.team : k, hand: none(), cards: [], grit: 0, free: 0, hunts: 0, ambition: set.ambitions && set.mode !== 'wrath' && set.mode !== 'betrayer' ? { k: am[k % am.length], done: false } : null, grudges: [], muted: 0, fogged: 0, cheapTown: false, kitsune: 0, allBrace: 0, st: { trades: 0, partners: [], well: 0, hits: 0, kept: 0, betrayed: 0, drove: 0, gained: 0 } }; }),
    round: 0, turn: 0, turnNo: 0, phase: 'setup', setup: { order: [...Array(nP).keys(), ...[...Array(nP).keys()].reverse()], i: 0, step: 'camp', last: '' }, pend: [], offers: [], pacts: [], nextId: 1,
    dice: [0, 0], deck: [], usedCard: false, doubled: -1, acted: false, oneToTwo: [], sky: '', skyTiles: [], nextSky: '', lastSky: '', sign: '', drifts: 0, warn: null, tide: m.twists.includes('tide') ? 'low' : '', isNight: false, wind: 0, turtle: {},
    titles: ti.map((k) => ({ k, p: -1, n: 0 })), cairn: none(), final: -1, winner: [], reason: '', ruin: 0, ruinMax: 0, goal: 0, traitor: -1, exposed: false, whisper: 0, accuse: null, accused: [], ev: [], deadline: 0, cine: 0,
  };
  if (isTeams(g)) { // seat teams alternately so allies never play back to back
    const by = new Map<number, Player[]>(); g.players.forEach((P) => by.set(P.team, [...(by.get(P.team) ?? []), P])); const out: Player[] = []; const gs = [...by.values()]; for (let i = 0; out.length < nP; i++) for (const t of gs) if (t[i]) out.push(t[i]); g.players = out;
  }
  if (set.fog && !m.twists.includes('fog')) shuffle(g, g.tiles.filter((t) => 'WCSGMU'.includes(t.t))).slice(0, Math.round(m.land * 0.38)).forEach((t) => (t.fog = true));
  const hid = g.tiles.filter((t) => t.fog); // deal hidden land afresh, so nobody can look it up
  for (let i = 0; i < 12 && hid.length; i++) { const x = shuffle(g, hid.map((t) => [t.t, t.n] as const)); hid.forEach((t, k) => { [t.t, t.n] = x[k]; }); if (!hid.some((t) => pips(t.n) === 5 && near(g, t).some((o) => pips(o.n) === 5 && o.n))) break; }
  if (isIsland(g)) { g.goal = Math.round(nP * (GOAL[0] - (nP < 3 ? 2 : nP < 4 ? 0.5 : 0)) + 2); g.ruinMax = GOAL[1] + (nP < 3 ? 6 : 0) + (set.mode === 'betrayer' ? 1 : 0); if (set.mode === 'betrayer') g.traitor = randInt(g, nP); }
  if (set.creatures !== 'off') {
    const R = REALMS[m.realm], helpers = shuffle(g, [...R.helpers]), men = shuffle(g, [...R.beasts]), nm = set.creatures === 'helpers' ? 0 : Math.min(men.length, (nP <= 4 ? 1 : nP <= 6 ? 2 : 3) + (set.creatures === 'many' ? 1 : 0)), nh = Math.min(helpers.length, set.creatures === 'many' || nP > 6 || set.creatures === 'helpers' ? 2 : 1);
    for (const k of [...men.slice(0, nm), ...helpers.slice(0, nh)]) { const d = BEASTS[k], c = g.tiles.filter((t) => !t.fog && !t.mark && d.on.includes(t.t) && !g.creatures.some((x) => x.tile === t.id)); const poor = d.helper ? c : c.sort((a, b) => pips(a.n) - pips(b.n)).slice(0, Math.max(3, c.length >> 1)); if (poor.length) g.creatures.push({ k, tile: pick(g, poor).id, helper: !!d.helper, sleep: d.helper ? 0 : 1, paid: [] }); }
  }
  g.witch = pick(g, g.tiles.filter((t) => 'WGM'.includes(t.t) && !t.fog)).id;
  ev(g, 'start', { map: m.id });
  if (g.traitor >= 0) ev(g, 'notice', { only: [g.traitor], text: 'You are the Betrayer. Help just enough to stay hidden. You win if Ruin fills.' });
  return g;
}
const isTeamsSet = (s: Settings) => s.mode === 'teams';
const setupPlayer = (g: Game) => g.setup!.order[g.setup!.i];
/** Anchors a corner to the tile it should travel with (the plate holding most of its land). */
function anchorV(g: Game, v: string) { const x = graph(g).v.get(v)!.tiles, cnt: Record<number, number> = {}; for (const t of x) if (!isWater(T(g, t.id).t)) cnt[T(g, t.id).plate] = (cnt[T(g, t.id).plate] ?? 0) + 1; const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0]; const a = x.find((t) => !isWater(T(g, t.id).t) && String(T(g, t.id).plate) === best && isLand(T(g, t.id).t)) ?? x.find((t) => isLand(T(g, t.id).t)) ?? x[0]; return { tile: a.id, c: a.c }; }
function anchorE(g: Game, e: string) { const x = graph(g).e.get(e)!.tiles, a = x.find((t) => isLand(T(g, t.id).t)) ?? x[0]; return { tile: a.id, e: a.e }; }
function reveal(g: Game, p: number, ids: number[], quiet = false) {
  const f = ids.map((i) => T(g, i)).filter((t) => t.fog); if (!f.length) return;
  for (const t of f) { t.fog = false; const res = TRES[t.t], give = !quiet && res !== undefined; if (give) g.players[p].hand[res]++; ev(g, 'reveal', { p, tile: t.id, t: t.t, res: give ? res : -1 }); } touchLayout(g);
}
const revealV = (g: Game, p: number, v: string, q = false) => reveal(g, p, graph(g).v.get(v)!.tiles.map((t) => t.id), q);
const revealE = (g: Game, p: number, e: string, q = false) => { const E = graph(g).e.get(e)!; reveal(g, p, E.tiles.map((t) => t.id), q); };

function placeSetup(g: Game, p: number, a: Intent) {
  const s = g.setup!; need(setupPlayer(g) === p, 'Not your turn to place');
  if (a.a === 'camp') { need(s.step === 'camp', 'Place a trail next'); need(legalCamps(g, p).includes(a.v), "You can't settle there"); g.builds.push({ p, ...anchorV(g, a.v), lv: 1 }); s.step = 'road'; s.last = a.v; ev(g, 'build', { p, what: 'camp', v: a.v, setup: true }); revealV(g, p, a.v, true); return; }
  need(a.a === 'trail' || a.a === 'lane', 'Place your camp and trail first'); need(s.step === 'road', 'Place your camp first'); const boat = a.a === 'lane';
  need(legalEdges(g, p, boat, s.last).includes(a.e), 'Start beside the camp you just placed'); g.roads.push({ p, ...anchorE(g, a.e), boat }); ev(g, 'build', { p, what: a.a, e: a.e, setup: true }); revealE(g, p, a.e, true);
  if (s.i >= g.players.length) { const h = none(); for (const t of tilesAt(g, s.last)) if (TRES[t.t] !== undefined && !t.fog) h[TRES[t.t]]++; if (g.set.starting === 'rich') { h[0]++; h[1]++; h[pick(g, FOODS)]++; } gain(g.players[p], h); ev(g, 'gift', { p, got: h, why: 'start' }); }
  s.i++; s.step = 'camp'; s.last = ''; if (s.i >= s.order.length) { g.setup = null; g.phase = 'roll'; g.turn = -1; nextTurn(g); }
}

/* ------------------------------------------------------------------ rounds and the sky */
const FAVOUR = 'WCSGFM';
function nextTurn(g: Game) {
  if (g.phase === 'over') return; g.offers = []; g.usedCard = false; g.doubled = -1; g.acted = false; g.pend = []; g.turnNo++;
  if (g.turn + 1 >= g.players.length || g.turn < 0) { if (g.final >= 0) return finishByScore(g); if (g.round > 0) endRound(g); if ((g.phase as string) === 'over') return; g.turn = 0; startRound(g); if ((g.phase as string) === 'over') return; } else { g.turn++; if (g.turn === halfRound(g) && g.round > 1) { const a = g.nextSky; g.lastSky = g.sky; g.sky = ''; g.skyTiles = []; ev(g, 'half', {}); skyFalls(g, a); } }
  g.phase = 'roll'; ev(g, 'turn', { p: g.turn });
}
function endRound(g: Game) {
  for (const x of g.pacts) if (x.on && x.until <= g.round) {
    if (x.k === 'loan') { const owe = sum(x.give) + 1, B = g.players[x.b]; const have = sum(B.hand); if (have >= owe) { const back = none(); for (let i = 0; i < owe; i++) { const j = B.hand.indexOf(Math.max(...B.hand)); B.hand[j]--; back[j]++; } gain(g.players[x.a], back); ev(g, 'pactend', { a: x.a, b: x.b, pact: x.k, back, only: undefined }); } else { x.on = false; g.players[x.a].grudges.push(x.b); g.players[x.b].st.betrayed++; ev(g, 'betray', { p: x.b, to: x.a, pact: 'loan', forced: true }); continue; } } else ev(g, 'pactend', { a: x.a, b: x.b, pact: x.k });
    x.on = false; g.players[x.a].st.kept++; g.players[x.b].st.kept++;
  }
  g.pacts = g.pacts.filter((x) => x.on);
  for (const t of g.tiles) if (t.hole && t.hole <= g.round) { t.hole = 0; const old = t.t; t.t = pick(g, [...'WCSGM'].filter((c) => c !== old)); t.off = undefined; touchLayout(g); ev(g, 'restore', { tile: t.id, t: t.t }); }
  if (isIsland(g)) { const r = (g.creatures.some((c) => !c.helper && awake(g, c)) ? ruinStep(g) : 0) + g.whisper; if (r) ruinUp(g, r); g.whisper = 0; }
}
function startRound(g: Game) {
  g.round++; g.lastSky = g.sky; const act = g.nextSky; g.sky = ''; g.skyTiles = []; g.sign = ''; ev(g, 'round', { n: g.round });
  const R = g.round, every3 = R > 1 && R % 3 === 0;
  if (tw(g, 'tide')) { const t = Math.floor((R - 1) / 2) % 2 ? 'high' : 'low'; if (t !== g.tide) { g.tide = t; ev(g, 'tide', { t }); } }
  const night = (tw(g, 'night') || g.set.night) && every3; if (night !== g.isNight) { g.isNight = night; if (night) { ev(g, 'night', {}); for (const c of g.creatures) if (!c.helper && awake(g, c)) roam(g, c, true); } }
  if (tw(g, 'wind')) { g.wind = R % 2 ? 1 : -1; ev(g, 'wind', { w: g.wind }); }
  if (tw(g, 'favour')) { g.sign = FAVOUR[randInt(g, 6)]; ev(g, 'favour', { t: g.sign }); }
  if (tw(g, 'market')) { g.oneToTwo = [randInt(g, 6)]; ev(g, 'market', { res: g.oneToTwo[0] }); }
  if (tw(g, 'seasons')) ev(g, 'season', { s: R % 4 });
  if (tw(g, 'river') && R > 1) { const ids = [...new Set(g.tiles.map((t) => t.river).filter(Boolean))]; if (rand(g) < 0.55) { const r = pick(g, ids), ts = g.tiles.filter((t) => t.river === r); ts.forEach((t) => { t.off = { until: R, why: 'river' }; t.rich = { from: R + 1, to: R + 1 }; }); ev(g, 'river', { tiles: ts.map((t) => t.id) }); } }
  if (tw(g, 'churn') && every3) { if (rand(g) < 0.65) { const ps = g.players.map((_, p) => p).filter((p) => mine(g, p).some((b) => tilesAt(g, vOf(g, b)).some((t) => isWater(t.t)))); ps.forEach((p) => g.players[p].hand[GLIM]++); ev(g, 'churn', { good: true, ps }); } else { ev(g, 'churn', { good: false }); g.sky = 'poison'; } }
  if (tw(g, 'turtle') && every3) for (const pl of [...new Set(g.tiles.map((t) => t.plate).filter(Boolean))]) swim(g, pl);
  if (tw(g, 'sink') && every3) sinkOne(g); if (tw(g, 'rise') && every3) riseOne(g); if (tw(g, 'bloom') && every3) bloomOne(g);
  if (tw(g, 'capital') && R > 1) { const m = g.tiles.find((t) => t.mark); if (m) { const ps = g.players.map((_, p) => p).filter((p) => touches(g, p, m.id)); if (ps.length) { const got: Record<number, Hand> = {}; ps.forEach((p) => { got[p] = one(drawBasic(g)); gain(g.players[p], got[p]); }); ev(g, 'capital', { got }); } } }
  if (R > 1) for (const c of g.creatures) { if (c.helper) roam(g, c, false); else if (awake(g, c) && BEASTS[c.k].fx === 'restless') roam(g, c, false); }
  for (const c of g.creatures) if (c.helper && ['gift', 'giftfood'].includes(BEASTS[c.k].fx)) { const got: Record<number, Hand> = {}; for (const p of ownersAt(g, c.tile)) { got[p] = one(BEASTS[c.k].fx === 'gift' ? drawBasic(g) : pick(g, FOODS)); gain(g.players[p], got[p]); } if (Object.keys(got).length) ev(g, 'helper', { c: c.k, got }); }
  g.witch = pick(g, near(g, T(g, g.witch) ?? g.tiles[0]).filter((t) => isLand(t.t) && !t.fog).concat(g.tiles.filter((t) => 'WGM'.includes(t.t) && !t.fog).slice(0, 1))).id;
  if (g.warn && R > 1) { const w = g.warn; g.warn = null; if (movePlate(g, w.plate, w.dir)) { g.drifts++; } }
  skyFalls(g, act);
  if (!g.warn && g.set.drift) { const pls = [...new Set(g.tiles.map((t) => t.plate).filter(Boolean))]; if (pls.length && !tw(g, 'turtle')) { const due = tw(g, 'rift') ? R === 3 || R === 7 : g.set.acts !== 'off' && !g.drifts && R >= 4 && rand(g) < 0.05; if (due) { const pl = pls[g.drifts % pls.length], d = shuffle(g, [0, 1, 2, 3, 4, 5]).find((x) => plateFree(g, pl, x)); if (d !== undefined) { g.warn = { plate: pl, dir: d }; ev(g, 'driftwarn', { plate: pl, dir: d, tiles: g.tiles.filter((t) => t.plate === pl).map((t) => t.id) }); } } } }
}
const touches = (g: Game, p: number, tile: number) => { const t = T(g, tile), o = occ(g), G = graph(g); for (let c = 0; c < 6; c++) { const v = vid(t.q, t.r, c); if (o.b.get(v)?.p === p || G.v.get(v)!.edges.some((e) => o.r.get(e) === p)) return true; } return false; };
/** With seven or more players a round is long, so the sky turns twice in it. */
export const halfRound = (g: Game) => (g.players.length >= 7 && !isBlitz(g) ? Math.ceil(g.players.length / 2) : -1);
function skyFalls(g: Game, act: string) {
  if (g.round > 1 && act) { strike(g, act); if (isIsland(g) && !ACTS[act].good) ruinUp(g, ruinStep(g)); } else if (g.round > 1 && g.set.acts !== 'off' && !g.sky) ev(g, 'quiet', {});
  g.nextSky = planSky(g);
}
const ruinStep = (g: Game) => (g.players.length < 5 ? 1 : g.players.length < 8 ? 2 : 3);
const ruinUp = (g: Game, n: number) => { g.ruin = Math.min(g.ruinMax, g.ruin + n); ev(g, 'ruin', { n, now: g.ruin }); };
function planSky(g: Game): string {
  if (g.set.acts === 'off') return ''; const odds = isIsland(g) ? 0.75 : ACT_ODDS[g.set.acts]; if (rand(g) > odds) return '';
  const R = REALMS[g.realm].acts, on = new Set(g.tiles.filter((t) => !t.fog).map((t) => t.t));
  const pool = Object.entries(ACTS).filter(([k, a]) => k !== g.sky && k !== g.lastSky && (!a.needs || (a.needs === 'coast' ? true : on.has(a.needs))) && !(k === 'badblood' && g.players.length < 3)).map(([k, a]) => [k, a.w * (R[k] ?? 1) * (a.good && g.set.acts === 'cruel' ? 0.5 : 1)] as [string, number]).filter((x) => x[1] > 0);
  return weighted(g, pool);
}
/** What players may know about the coming round. */
export const signText = (g: Game) => (g.set.acts === 'off' ? '' : tw(g, 'oracle') ? (g.nextSky ? `The oracle says: ${ACTS[g.nextSky].name}.` : 'The oracle says: nothing at all.') : g.set.signs ? (g.nextSky ? ACTS[g.nextSky].sign : CALM_SIGN) : '');
const guarded = (g: Game, t: Tile) => t.mark || t.t === 'L' || beasts(g, 'shield').some((c) => dist(T(g, c.tile), t) <= 2);
/** Picks tiles for a disaster, trying again if one player would lose more than half of their income. */
function choose(g: Game, pool: Tile[], make: (p: Tile[]) => Tile[]): Tile[] {
  let best: Tile[] = [], bw = 9; for (let i = 0; i < 10; i++) { const c = make(pool), ids = new Set(c.map((t) => t.id)); let worst = 0; g.players.forEach((_, p) => { const a = income(g, p); if (a) worst = Math.max(worst, 1 - income(g, p, ids) / a); }); if (worst < bw) { bw = worst; best = c; } if (worst <= 0.5) break; } return best;
}
function strike(g: Game, k: string) {
  const R = g.round, lands = g.tiles.filter((t) => 'WCSGMU'.includes(t.t) && !t.fog && !guarded(g, t)), n = Math.max(2, Math.round(lands.length * (g.set.acts === 'cruel' ? 0.14 : 0.1))), off = (ts: Tile[], why = k) => ts.forEach((t) => (t.off = { until: R, why })), d: any = { act: k }; let ts: Tile[] = [];
  g.sky = k; const some = (pool: Tile[], m: number) => choose(g, pool, (p) => shuffle(g, [...p]).slice(0, m));
  switch (k) {
    case 'quake': { ts = choose(g, lands, (p) => { const c = pick(g, p); return [c, ...shuffle(g, p.filter((t) => t !== c && dist(t, c) <= 2)).slice(0, n)]; }); off(ts); break; }
    case 'wave': { const dir = pick(g, NB); d.dir = NB.indexOf(dir); const f = (t: Tile) => (2 * t.q + t.r) * (2 * dir[0] + dir[1]) + 3 * t.r * dir[1], c = lands.concat(g.tiles.filter((t) => t.t === 'D')).filter((t) => isCoast(g, t)).sort((a, b) => f(b) - f(a)); ts = c.slice(0, Math.min(n + 2, 9)); off(ts); break; }
    case 'flood': ts = some(lands.filter((t) => t.t !== 'S'), n + 1); off(ts); ts.forEach((t) => (t.rich = { from: R + 1, to: R + 1 })); break;
    case 'fire': { const w = lands.filter((t) => t.t === 'W'); if (w.length) ts = [pick(g, w)]; ts.forEach((t) => burn(g, t)); break; }
    case 'eruption': { const v = g.tiles.filter((t) => t.t === 'V'); if (v.length) { const c = pick(g, v); d.from = c.id; ts = some(near(g, c).filter((t) => lands.includes(t)), 3); off(ts, 'ash'); ts.forEach((t) => (t.rich = { from: R + 1, to: R + 2 })); } break; }
    case 'landslide': { const s = lands.filter((t) => t.t === 'S'); if (s.length) { ts = [pick(g, s)]; ts[0].off = { until: 9999, why: 'landslide' }; ts[0].slide = true; } break; }
    case 'sinkhole': ts = some(lands, 1); ts.forEach((t) => { t.off = { until: R + 1, why: 'sinkhole' }; t.hole = R + 1; }); break;
    case 'drought': ts = g.tiles.filter((t) => t.t === 'G'); break; case 'redtide': ts = g.tiles.filter((t) => t.t === 'F'); break; case 'moors': case 'migration': ts = g.tiles.filter((t) => t.t === 'M'); break; case 'blizzard': ts = g.tiles.filter((t) => t.t === 'S'); break;
    case 'locusts': { d.lost = {}; g.players.forEach((P, p) => { const m = Math.floor(FOODS.reduce((a, i) => a + P.hand[i], 0) / 4); for (let i = 0; i < m; i++) loseRandom(g, p, FOODS); if (m) d.lost[p] = m; }); break; }
    case 'festival': d.got = {}; g.players.forEach((P, p) => { d.got[p] = one(drawBasic(g)); gain(P, d.got[p]); }); break;
    case 'star': d.got = {}; g.players.forEach((P, p) => { d.got[p] = one(GLIM); gain(P, d.got[p]); }); break;
  }
  ts = ts.filter((t) => !t.fog); g.skyTiles = ts.map((t) => t.id); d.tiles = g.skyTiles; d.hit = [...new Set(ts.flatMap((t) => ownersAt(g, t.id)))]; if (!ACTS[k].good) d.hit.forEach((p: number) => g.players[p].st.hits++); ev(g, 'act', d);
}
const burn = (g: Game, t: Tile) => { t.off = { until: g.round, why: 'fire' }; t.rich = { from: g.round + 1, to: g.round + 1 }; };
function spreadFire(g: Game) { if (g.sky !== 'fire' || g.skyTiles.length >= 5) return; const c = g.skyTiles.flatMap((i) => near(g, T(g, i))).filter((t) => t.t === 'W' && !t.fog && !guarded(g, t) && !g.skyTiles.includes(t.id)); if (c.length && rand(g) < 0.4) { const t = pick(g, c); burn(g, t); g.skyTiles.push(t.id); const hit = ownersAt(g, t.id); hit.forEach((p) => g.players[p].st.hits++); ev(g, 'spread', { tile: t.id, hit }); } }

/* ------------------------------------------------------------------ land that moves */
function plateFree(g: Game, pl: number, d: number): boolean {
  const G = graph(g), set = g.tiles.filter((t) => t.plate === pl); for (const t of set) { const o = G.at.get(`${t.q + NB[d][0]},${t.r + NB[d][1]}`); if (o !== undefined && T(g, o).plate !== pl && T(g, o).t !== 'O') return false; }
  const seen = new Set<string>(); for (const b of g.builds) { const t = T(g, b.tile), m = t.plate === pl, v = vid(t.q + (m ? NB[d][0] : 0), t.r + (m ? NB[d][1] : 0), b.c); if (seen.has(v)) return false; seen.add(v); } return set.length > 0;
}
function movePlate(g: Game, pl: number, d: number, quiet = false): boolean {
  if (!plateFree(g, pl, d)) { if (!quiet) ev(g, 'notice', { text: 'The land groans, but holds.' }); return false; }
  const G = graph(g), set = g.tiles.filter((t) => t.plate === pl), ids = new Set(set.map((t) => t.id)), from = new Set(set.map((t) => `${t.q},${t.r}`)), to = new Set(set.map((t) => `${t.q + NB[d][0]},${t.r + NB[d][1]}`)), back: Record<number, number> = {}, snapped: string[] = [];
  const bumped = g.tiles.filter((t) => !ids.has(t.id) && to.has(`${t.q},${t.r}`)), bid = new Set(bumped.map((t) => t.id)), drop = new Set<any>();
  for (const r of g.roads) { const E = G.e.get(eOf(g, r)); if (!E) continue; const solid = E.tiles.filter((t) => !isWater(T(g, t.id).t)), sides = new Set(solid.map((t) => ids.has(t.id))); if (sides.size > 1 || bid.has(r.tile)) { drop.add(r); snapped.push(E.id); back[r.p] = (back[r.p] ?? 0) + 1; } }
  g.roads = g.roads.filter((r) => !drop.has(r)); for (const [p, n] of Object.entries(back)) g.players[+p].free += n;
  const holes = [...from].filter((k) => !to.has(k)); for (const t of set) { t.q += NB[d][0]; t.r += NB[d][1]; } let nid = Math.max(...g.tiles.map((t) => t.id)) + 1;
  holes.forEach((k, i) => { const [q, r] = k.split(',').map(Number); if (bumped[i]) { bumped[i].q = q; bumped[i].r = r; } else g.tiles.push({ id: nid++, q, r, t: 'O', n: 0, plate: 0 }); }); if (bumped.length > holes.length) { const gone = new Set(bumped.slice(holes.length).map((t) => t.id)); g.tiles = g.tiles.filter((t) => !gone.has(t.id)); g.creatures.forEach((c) => { if (gone.has(c.tile)) c.tile = (g.tiles.find((t) => BEASTS[c.k].on.includes(t.t) && !g.creatures.some((x) => x.tile === t.id)) ?? g.tiles[0]).id; }); }
  touchLayout(g); const seen = new Set<string>(); g.roads = g.roads.filter((r) => { const e = eOf(g, r); if (seen.has(e)) { g.players[r.p].free++; back[r.p] = (back[r.p] ?? 0) + 1; return false; } seen.add(e); return true; });
  g.harbours = g.harbours.filter((h) => !!T(g, h.tile)); if (!quiet) ev(g, 'drift', { plate: pl, dir: d, tiles: [...ids], back, snapped }); return true;
}
function swim(g: Game, pl: number) {
  const st = (g.turtle[pl] ??= { dir: -1, out: false }); if (st.dir < 0) { const d = shuffle(g, [0, 1, 2, 3, 4, 5]).find((x) => plateFree(g, pl, x)); if (d === undefined) return; st.dir = d; }
  const d = st.out ? (st.dir + 3) % 6 : st.dir, before = Object.fromEntries(g.players.map((P, i) => [i, P.free])); const ids = g.tiles.filter((t) => t.plate === pl).map((t) => t.id); if (!movePlate(g, pl, d, true)) return; st.out = !st.out; const back: Record<number, number> = {}; g.players.forEach((P, i) => { if (P.free > before[i]) back[i] = P.free - before[i]; }); ev(g, 'turtle', { plate: pl, dir: d, tiles: ids, back });
}
const loseRoads = (g: Game, tile: number) => { const back: Record<number, number> = {}, G = graph(g); g.roads = g.roads.filter((r) => { const E = G.e.get(eOf(g, r))!; const ok = E.tiles.some((t) => t.id !== tile && (r.boat ? isWater(T(g, t.id).t) : isLand(T(g, t.id).t) || T(g, t.id).t === 'I')); const onIt = E.tiles.some((t) => t.id === tile); if (onIt && !ok) { back[r.p] = (back[r.p] ?? 0) + 1; g.players[r.p].free++; return false; } return true; }); return back; };
const reAnchor = (g: Game, tile: number, fn: () => void) => { const G = graph(g), rs = g.roads.filter((r) => r.tile === tile).map((r) => ({ r, e: eOf(g, r) })); fn(); for (const { r, e } of rs) { const x = G.e.get(e)!.tiles.find((t) => t.id !== tile); if (x) { r.tile = x.id; r.e = x.e; } } };
function sinkOne(g: Game) { const c = g.tiles.filter((t) => 'WCSGMD'.includes(t.t) && !t.mark && isCoast(g, t) && !buildsAt(g, t.id).length && !g.creatures.some((x) => x.tile === t.id)); if (!c.length) return; const t = pick(g, c), back = loseRoads(g, t.id); t.t = 'O'; t.n = 0; t.plate = 0; t.fog = false; t.tidal = false; t.river = undefined; t.off = undefined; g.harbours = g.harbours.filter((h) => h.tile !== t.id); touchLayout(g); ev(g, 'sink', { tile: t.id, back }); }
function riseOne(g: Game) { const c = g.tiles.filter((t) => t.t === 'O' && !g.creatures.some((x) => x.tile === t.id) && near(g, t).filter((o) => isLand(o.t)).length >= 2 && !g.roads.some((r) => graph(g).e.get(eOf(g, r))!.tiles.some((x) => x.id === t.id)) && !g.harbours.some((h) => graph(g).e.get(eid(T(g, h.tile).q, T(g, h.tile).r, h.e))!.tiles.some((x) => x.id === t.id))); if (!c.length) return; const t = pick(g, c); t.t = pick(g, [...'WCSGMU']); t.n = pick(g, [4, 5, 9, 10, 3, 11]); touchLayout(g); ev(g, 'rise', { tile: t.id, t: t.t, n: t.n }); }
function bloomOne(g: Game) { const c = g.tiles.filter((t) => t.t === 'D' && !t.mark && !t.fog); if (!c.length) return; const t = pick(g, c); t.t = pick(g, [...'WCSGM']); t.n = pick(g, [4, 5, 6, 8, 9, 10]); touchLayout(g); ev(g, 'bloom', { tile: t.id, t: t.t, n: t.n }); }

/* ------------------------------------------------------------------ creatures */
function arrive(g: Game, c: Creature, by: number) {
  const fx = BEASTS[c.k].fx.split(' '), us = ownersAt(g, c.tile), d: any = {};
  if (fx.includes('eat')) { d.lost = {}; us.forEach((p) => { if (p !== by && loseRandom(g, p, FOODS) >= 0) d.lost[p] = 1; }); }
  if (fx.includes('bite')) { d.lost = {}; us.forEach((p) => { if (p !== by && loseRandom(g, p) >= 0) d.lost[p] = 1; }); }
  if (fx.includes('swap')) { const n = shuffle(g, near(g, T(g, c.tile)).filter((t) => t.n && t.t !== 'V' && !t.fog)).slice(0, 2); if (n.length === 2) { [n[0].n, n[1].n] = [n[1].n, n[0].n]; d.swap = n.map((t) => t.id); } }
  if (fx.includes('sinklane')) { const t = T(g, c.tile), es = new Set([0, 1, 2, 3, 4, 5].map((i) => eid(t.q, t.r, i))), r = g.roads.find((x) => x.boat && x.p !== by && es.has(eOf(g, x))); if (r) { g.roads.splice(g.roads.indexOf(r), 1); g.players[r.p].free++; d.sunk = r.p; } }
  return d;
}
function roam(g: Game, c: Creature, night: boolean) { const taken = new Set(g.creatures.map((x) => x.tile)), o = g.tiles.filter((t) => !taken.has(t.id) && !t.fog && !t.mark && BEASTS[c.k].on.includes(t.t)); const close = o.filter((t) => dist(t, T(g, c.tile)) <= 3); const to = pick(g, close.length ? close : o.length ? o : [T(g, c.tile)]); const from = c.tile; if (to.id === from) return; c.tile = to.id; const d = c.helper ? {} : arrive(g, c, -1); ev(g, c.helper ? 'helper' : 'stirauto', { c: c.k, from, tile: c.tile, night, ...d }); }
function stir(g: Game, p: number, a: Intent, free: boolean) {
  const o = legalStir(g, p, free).find((x) => x.c === a.c); need(o && o.tiles.includes(a.tile), "It can't go there"); const c = g.creatures[a.c], from = c.tile; c.tile = a.tile; if (!c.helper) c.sleep = Math.min(c.sleep, g.round - 1);
  const vs = ownersAt(g, a.tile).filter((x) => x !== p && !ally(g, x, p) && sum(g.players[x].hand) && !safeFrom(g, p, x)); let v = -1, res = -1, d = {}; if (!c.helper || free) { d = c.helper ? {} : arrive(g, c, p); if (vs.length) { v = vs.includes(a.victim) ? a.victim : vs.sort((x, y) => sum(g.players[y].hand) - sum(g.players[x].hand))[0]; if (BEASTS[c.k].fx === 'peek') g.pend.push({ k: 'peek', p, from: v }); else res = stealRandom(g, v, p); } }
  ev(g, 'stir', { p, c: c.k, from, tile: a.tile, victim: v, ...d }); if (v >= 0 && res >= 0) ev(g, 'took', { only: [p, v], p, from: v, res });
}

/* ------------------------------------------------------------------ rolling */
function rollDice(g: Game): [number, number] {
  if (!g.set.fairDice) return [1 + randInt(g, 6), 1 + randInt(g, 6)];
  if (g.deck.length < 6) g.deck = shuffle(g, [...Array(36).keys()]); const x = g.deck.pop()!; return [1 + (x % 6), 1 + Math.floor(x / 6)];
}
function doRoll(g: Game, p: number, forced?: number) {
  let [a, b] = rollDice(g); if (forced) { a = Math.max(1, Math.min(6, Math.floor(forced / 2) + (forced % 2))); b = forced - a; } g.dice = [a, b]; const n = a + b; g.phase = 'main';
  const { got, src } = produce(g, n); ev(g, 'roll', { p, d: [a, b], n, got, src, forced: !!forced });
  if (g.set.grit && n !== 7) g.players.forEach((P, i) => { if (!got[i] && P.grit < 5) P.grit++; });
  if (tw(g, 'volcano')) for (const v of g.tiles.filter((t) => t.t === 'V' && t.n === n)) { const ts = shuffle(g, near(g, v).filter((t) => 'WCSGMU'.includes(t.t) && !t.fog && !guarded(g, t))).slice(0, 2); ts.forEach((t) => { t.off = { until: g.round + (g.turn >= g.players.length / 2 ? 1 : 0), why: 'ash' }; t.rich = { from: t.off!.until + 1, to: t.off!.until + 2 }; }); const hit = [...new Set(ts.flatMap((t) => ownersAt(g, t.id)))]; hit.forEach((x) => g.players[x].st.hits++); ev(g, 'erupt', { from: v.id, tiles: ts.map((t) => t.id), hit }); }
  if (tw(g, 'cavein') && (n === 2 || n === 12)) { const ts = g.tiles.filter((t) => 'WCSGMU'.includes(t.t) && !t.fog && !t.off && !guarded(g, t)); if (ts.length) { const t = pick(g, ts); t.off = { until: 9999, why: 'cavein' }; t.slide = true; ev(g, 'cavein', { tile: t.id, hit: ownersAt(g, t.id) }); } }
  if (tw(g, 'ice') && a === b) { const ts = g.tiles.filter((t) => t.t === 'I'); if (ts.length) { const t = pick(g, ts), back = loseRoads(g, t.id); reAnchor(g, t.id, () => { t.t = 'O'; }); touchLayout(g); ev(g, 'ice', { tile: t.id, back }); } }
  if (tw(g, 'karma') && a === b && !isBlitz(g)) { const lo = g.players.map((P, i) => [sum(P.hand), i]).filter((x) => x[1] !== p).sort((x, y) => x[0] - y[0])[0]?.[1]; const o: Record<number, Hand> = {}; for (const i of [p, lo]) if (i !== undefined && i >= 0) { o[i] = one(drawBasic(g)); gain(g.players[i], o[i]); } ev(g, 'karma', { got: o }); }
  spreadFire(g);
  if (n === 7) {
    if (isIsland(g)) ruinUp(g, g.players.length > 5 ? 2 : 1);
    if (tw(g, 'heart')) { const ps = g.players.map((_, i) => i).filter((i) => mine(g, i).some((x) => tilesAt(g, vOf(g, x)).some((t) => t.t === 'U' && !t.fog))); ps.forEach((i) => g.players[i].hand[GLIM]++); if (ps.length) ev(g, 'heart', { ps }); }
    for (let i = 0; i < g.players.length; i++) { const h = sum(g.players[i].hand), lim = g.set.handLimit + 2 * mine(g, i).filter((x) => x.lv === 3).length; if (h > lim) { const m = Math.floor(h / 3); if (isBlitz(g)) { const l = none(); for (let k = 0; k < m; k++) l[loseRandom(g, i)]++; ev(g, 'tithe', { p: i, n: m }); } else g.pend.push({ k: 'tithe', p: i, n: m }); } }
    if (isBlitz(g)) { const m = g.creatures.filter((c) => !c.helper && awake(g, c)); if (m.length) roam(g, pick(g, m), false); } else if (legalStir(g, p).length) g.pend.push({ k: 'stir', p });
  }
}

/* ------------------------------------------------------------------ the Well */
export const byWitch = (g: Game, p: number) => ownersAt(g, g.witch).includes(p);
export const wellCost = (g: Game, p: number) => (byWitch(g, p) ? 2 : 3);
function drawCard(g: Game, fam: string, not = ''): string { return weighted(g, Object.entries(CARDS).filter(([k, c]) => c.fam === fam && k !== not && !(k === 'turncoat' && !g.set.pacts) && !(c.secret && isIsland(g)) && !(k === 'whistle' && !g.creatures.length)).map(([k, c]) => [k, c.w])); }

/* ------------------------------------------------------------------ intents */
const NUMS = ['c', 'tile', 'tile2', 'victim', 'res', 'res2', 'get', 'to', 'id', 'p', 'n', 'i', 'pact'], STRS = ['a', 'v', 'e', 'k', 'how'], FLAGS = ['yes', 'calm', 'counter'], HANDS = ['want', 'pay', 'cards'];
/** Intents come from the network: keep only known fields of the right type. */
function clean(x: Intent): Intent {
  const o: Intent = { a: '' };
  for (const k of NUMS) if (Number.isInteger(x[k]) && x[k] >= 0) o[k] = x[k]; for (const k of STRS) if (typeof x[k] === 'string' && x[k].length < 40) o[k] = x[k]; for (const k of FLAGS) o[k] = x[k] === true; for (const k of HANDS) if (okHand(x[k])) o[k] = x[k];
  if (okHand(x.give) || (Number.isInteger(x.give) && (x.give as number) >= 0)) o.give = x.give; return o;
}
export function act(g: Game, p: number, raw: Intent) {
  const a = clean(raw);
  need(g.phase !== 'over', 'The game is over'); const P = g.players[p]; need(P, 'You are watching');
  if (g.phase === 'setup') { placeSetup(g, p, a); settle(g); return; }
  const h = Object.hasOwn(HANDLERS, a.a) ? HANDLERS[a.a] : fail('Unknown move'); h(g, p, a, P); settle(g);
}
const turnOnly = (g: Game, p: number) => need(isBlitz(g) || p === g.turn, "It's not your turn");
const active = (g: Game, p: number) => { need(g.phase === 'main', 'Roll first'); need(!g.pend.some((x) => x.p === p), 'Finish your choice first'); need(canAct(g, p), g.pend.length ? 'Waiting for others to choose' : "It's not your turn"); };
const build = (g: Game, p: number, what: string, at: string) => { const c = pickPay(g.players[p].hand, costOf(g, p, what, at)); need(c, "You can't afford that yet"); payOut(g.players[p], c!); return c!; };
const roadIntent = (boat: boolean) => (g: Game, p: number, a: Intent, P: Player) => {
  active(g, p); need(legalEdges(g, p, boat).includes(a.e), "You can't build there"); const what = boat ? 'lane' : 'trail'; let pay: Hand = none(); if (P.free > 0) P.free--; else pay = build(g, p, what, a.e);
  g.roads.push({ p, ...anchorE(g, a.e), boat }); ev(g, 'build', { p, what, e: a.e, pay }); revealE(g, p, a.e); const E = graph(g).e.get(a.e)!; for (const v of [E.a, E.b]) void v;
};
type H = (g: Game, p: number, a: Intent, P: Player) => void;
const HANDLERS: Record<string, H> = {
  roll(g, p) { need(!isBlitz(g), 'The dice roll themselves'); turnOnly(g, p); need(g.phase === 'roll', 'You already rolled'); doRoll(g, p); },
  end(g, p) { need(!isBlitz(g), 'There are no turns in Blitz'); turnOnly(g, p); need(g.phase === 'main', 'Roll first'); need(!g.pend.length, 'Someone still has a choice to make'); nextTurn(g); },
  trail: roadIntent(false), lane: roadIntent(true),
  camp(g, p, a) { active(g, p); need(legalCamps(g, p).includes(a.v), "You can't settle there"); const pay = build(g, p, 'camp', a.v); g.builds.push({ p, ...anchorV(g, a.v), lv: 1 }); ev(g, 'build', { p, what: 'camp', v: a.v, pay }); revealV(g, p, a.v); const m = tilesAt(g, a.v).find((t) => t.mark); if (m && tw(g, 'treasure') && !m.paid) { m.paid = 1; const got = one(GLIM, 2); for (let i = 0; i < 2; i++) got[drawBasic(g)]++; gain(g.players[p], got); ev(g, 'treasure', { p, tile: m.id, got }); } },
  town(g, p, a, P) { active(g, p); need(legalUpgrades(g, p, 1).includes(a.v), 'Pick one of your camps'); const pay = build(g, p, 'town', a.v); P.cheapTown = false; g.builds.find((b) => vOf(g, b) === a.v)!.lv = 2; ev(g, 'build', { p, what: 'town', v: a.v, pay }); },
  hold(g, p, a) { active(g, p); need(legalUpgrades(g, p, 2).includes(a.v), 'Pick one of your towns'); const pay = build(g, p, 'hold', a.v); g.builds.find((b) => vOf(g, b) === a.v)!.lv = 3; ev(g, 'build', { p, what: 'hold', v: a.v, pay }); },
  bank(g, p, a, P) { active(g, p); need(Number.isInteger(a.give) && a.give >= 0 && a.give < 7 && Number.isInteger(a.get) && a.get >= 0 && a.get < 7 && a.give !== a.get, 'Pick two different cards'); let r = rateFor(g, p, a.give); if (a.get === GLIM) r += 1; need(P.hand[a.give] >= r, `You need ${r} ${RN[a.give]}`); P.hand[a.give] -= r; P.hand[a.get]++; ev(g, 'bank', { p, give: one(a.give, r), get: one(a.get) }); },
  brace(g, p, a, P) { active(g, p); const b = g.builds.find((x) => x.p === p && vOf(g, x) === a.v); need(b, 'Pick one of your settlements'); need((b!.brace ?? 0) < g.round + 1, 'Already braced'); const c = pickPay(P.hand, { mat: 1 }); need(c, 'Bracing costs 1 material'); payOut(P, c!); b!.brace = g.round + 1; ev(g, 'brace', { p, v: a.v }); },
  tithe(g, p, a, P) { const x = g.pend.find((y) => y.k === 'tithe' && y.p === p) as any; need(x, 'Nothing to pay'); need(okHand(a.cards) && sum(a.cards) === x.n, `Pick ${x.n} cards`); payOut(P, a.cards); gain({ hand: g.cairn } as Player, a.cards); g.pend.splice(g.pend.indexOf(x), 1); ev(g, 'tithe', { p, n: x.n }); },
  stir(g, p, a) { const x = g.pend.find((y) => y.k === 'stir' && y.p === p) as any; need(x, 'Not now'); need(x.free || !g.pend.some((y) => y.k === 'tithe'), 'Waiting for others to pay'); stir(g, p, a, !!x.free); g.pend.splice(g.pend.indexOf(x), 1); },
  pick(g, p, a, P) { const x = g.pend.find((y) => y.k === 'peek' && y.p === p) as any; need(x, 'Nothing to take'); const h = g.players[x.from].hand; need(sum(h) === 0 || h[a.res] > 0, "They don't have that"); g.pend.splice(g.pend.indexOf(x), 1); if (!sum(h)) return; h[a.res]--; P.hand[a.res]++; ev(g, 'took', { only: [p, x.from], p, from: x.from, res: a.res }); },
  hunt(g, p, a, P) {
    active(g, p); const c = g.creatures[a.c]; need(c && !c.helper, 'Pick a creature'); need(awake(g, c), 'It has already gone quiet'); const d = BEASTS[c.k], cost = huntCost(c); const pay = pickPay(P.hand, cost); need(pay, `You need ${huntText(c)}`); payOut(P, pay!); c.sleep = g.round + 1; P.st.drove++; let got = none();
    for (let i = 0; i < 2 && sum(g.cairn); i++) { let x = randInt(g, sum(g.cairn)); for (let k = 0; k < 7; k++) if ((x -= g.cairn[k]) < 0) { g.cairn[k]--; got[k]++; break; } } if (d.fx === 'hoard') got[GLIM] += 2; gain(P, got); const re = P.hunts < 2; if (re) P.hunts++; if (d.fx === 'heads') c.paid.push({ p, n: 1 }); if (isIsland(g) && g.ruin > 0) g.ruin--; ev(g, 'drove', { p, c: c.k, tile: c.tile, got, renown: re });
  },
  grit(g, p, a, P) { active(g, p); if (a.res === undefined) { need(P.grit >= 5, 'You need 5 Grit'); P.grit -= 5; const [x, y] = rollDice(g), { got, src } = produce(g, x + y); ev(g, 'roll', { p, d: [x, y], n: x + y, got, src, grit: true }); return; } need(BASIC.includes(a.res), 'Pick a basic card'); need(P.grit >= 3, 'You need 3 Grit'); P.grit -= 3; P.hand[a.res]++; ev(g, 'grit', { p, got: one(a.res) }); },
  clear(g, p, a, P) { active(g, p); const t = T(g, a.tile); need(t?.slide, 'Nothing to clear there'); need(ownersAt(g, t.id).includes(p), 'You need a settlement beside it'); need(P.hand[2] > 0, 'It costs 1 Stone'); P.hand[2]--; t.slide = false; t.off = undefined; ev(g, 'clear', { p, tile: t.id }); },
  kitsune(g, p, a, P) { active(g, p); need(beside(g, p, 'swapcard'), 'You need a settlement beside it'); need(P.kitsune !== g.round, 'Once a round only'); need(P.hand[a.give] > 0 && BASIC.includes(a.get) && a.give !== a.get, 'Pick two cards'); P.kitsune = g.round; P.hand[a.give]--; P.hand[a.get]++; ev(g, 'bank', { p, give: one(a.give), get: one(a.get), fox: true }); },
  // ---- trading with players
  offer(g, p, a) { active(g, p); need(isBlitz(g) || p === g.turn, 'Only the active player can offer trades'); canTrade(g, p); need(okHand(a.give) && okHand(a.want) && sum(a.give) && sum(a.want), 'Pick cards on both sides'); need(a.give.every((n: number, i: number) => !n || !a.want[i]), "You can't swap a card for itself"); need(a.give.every((n: number, i: number) => g.players[p].hand[i] >= n), "You don't have those cards"); g.offers = g.offers.filter((o) => o.from !== p); g.acted = true; const o: Offer = { id: g.nextId++, from: p, to: Number.isInteger(a.to) ? a.to : null, give: a.give, want: a.want, ans: {}, counter: {} }; g.players.forEach((Q, i) => { if (i !== p && (o.to === null || o.to === i) && (muted(g, i) || !Q.hand.every((n, k) => n >= a.want[k]))) o.ans[i] = 'no'; }); g.offers.push(o); },
  answer(g, p, a) { const o = g.offers.find((x) => x.id === a.id); need(o, 'That offer is gone'); need(o!.from !== p && (o!.to === null || o!.to === p), 'Not for you'); if (a.yes) { canTrade(g, p); need(g.players[p].hand.every((n, k) => n >= o!.want[k]), "You don't have those cards"); } o!.ans[p] = a.yes ? 'yes' : 'no'; delete o!.counter[p]; if (a.yes && o!.to === p) swap(g, o!, p); },
  counter(g, p, a) { const o = g.offers.find((x) => x.id === a.id); need(o && o.from !== p, 'That offer is gone'); canTrade(g, p); need(okHand(a.give) && okHand(a.want) && sum(a.give) && sum(a.want), 'Pick cards on both sides'); need(a.give.every((n: number, i: number) => g.players[p].hand[i] >= n), "You don't have those cards"); o!.counter[p] = { give: a.give, want: a.want }; o!.ans[p] = 'no'; },
  take(g, p, a) { const o = g.offers.find((x) => x.id === a.id && x.from === p); need(o, 'That offer is gone'); canTrade(g, p); need(!g.pend.length, 'Finish the choice first'); if (a.counter) { const c = o!.counter[a.p]; need(c, 'That counter-offer is gone'); o!.give = c!.want; o!.want = c!.give; } else need(o!.ans[a.p] === 'yes', "They haven't agreed"); swap(g, o!, a.p); },
  cancel(g, p, a) { g.offers = g.offers.filter((o) => !(o.id === a.id && o.from === p)); },
  gift(g, p, a, P) { active(g, p); need(isTeams(g) && g.players[a.to] && ally(g, p, a.to) && a.to !== p, 'Only to allies'); need(okHand(a.give) && sum(a.give), 'Pick cards'); payOut(P, a.give); gain(g.players[a.to], a.give); ev(g, 'gift', { p: a.to, from: p, n: sum(a.give), why: 'ally' }); },
  // ---- the Well
  well(g, p, a, P) { active(g, p); need(okHand(a.pay, 1) && sum(a.pay) === wellCost(g, p), `Choose ${wellCost(g, p)} different cards`); payOut(P, a.pay); P.st.well++; if (a.calm && isIsland(g)) { g.ruin = Math.max(0, g.ruin - 1); ev(g, 'calm', { p, now: g.ruin }); return; } const f = a.pay[GLIM] ? 'hex' : FOODS.reduce((n, i) => n + a.pay[i], 0) * 2 >= sum(a.pay) ? 'hearth' : 'craft', x = drawCard(g, f), y = drawCard(g, f, x); g.pend.push({ k: 'wellpick', p, opts: [x, y] }); ev(g, 'well', { p, fam: f }); },
  wellpick(g, p, a, P) { const x = g.pend.find((y) => y.k === 'wellpick' && y.p === p) as any; need(x && x.opts[a.i], 'Pick a card'); P.cards.push({ id: g.nextId++, k: x.opts[a.i], turn: g.turnNo }); g.pend.splice(g.pend.indexOf(x), 1); },
  play(g, p, a, P) { playCard(g, p, a, P); },
  // ---- pacts
  pact(g, p, a, P) { need(g.set.pacts && !isTeams(g), 'Pacts are switched off'); need(Object.hasOwn(PACTS, String(a.k)) && Number.isInteger(a.to) && g.players[a.to] && a.to !== p, 'Pick a player'); need(!g.pacts.some((x) => x.k === a.k && ((x.a === p && x.b === a.to) || (x.a === a.to && x.b === p))), 'You already have that pact'); need(g.pacts.filter((x) => !x.on && x.a === p).length < 3, 'You have too many open pact offers'); const z = none(), give = okHand(a.give) ? a.give : z, want = okHand(a.want) ? a.want : z; if (a.k === 'loan') need(sum(give) >= 1 && sum(give) <= 5, 'Lend between 1 and 5 cards'); need(give.every((n: number, i: number) => P.hand[i] >= n), "You don't have those cards"); g.pacts.push({ id: g.nextId++, k: a.k, a: p, b: a.to, give, want: a.k === 'loan' ? z : want, until: 0, on: false }); },
  pactyes(g, p, a) { const x = g.pacts.find((y) => y.id === a.id && !y.on); need(x && x.b === p, 'That offer is gone'); const A = g.players[x!.a], B = g.players[p]; need(x!.give.every((n, i) => A.hand[i] >= n) && x!.want.every((n, i) => B.hand[i] >= n), 'Someone is missing the cards'); payOut(A, x!.give); payOut(B, x!.want); gain(B, x!.give); gain(A, x!.want); x!.on = true; x!.until = g.round + PACTS[x!.k].rounds; ev(g, 'pact', { a: x!.a, b: p, pact: x!.k, give: x!.give, want: x!.want }); },
  pactno(g, p, a) { g.pacts = g.pacts.filter((x) => !(x.id === a.id && !x.on && (x.b === p || x.a === p))); },
  betray(g, p, a) { const x = g.pacts.find((y) => y.id === a.id && y.on); need(x && (x.a === p || x.b === p), 'No such pact'); need(!(x!.k === 'loan' && x!.a === p), 'You are the one who is owed'); breakPact(g, p, x!, false); },
  grudge(g, p, a, P) { active(g, p); const i = P.grudges.indexOf(a.p); need(i >= 0, 'You hold no grudge against them'); if (a.how === 'steal') { need(sum(g.players[a.p].hand), 'They have no cards'); P.grudges.splice(i, 1); const r = stealRandom(g, a.p, p); ev(g, 'grudge', { p, to: a.p, how: 'steal' }); ev(g, 'took', { only: [p, a.p], p, from: a.p, res: r }); } else { P.grudges.splice(i, 1); g.players[a.p].muted = g.round + 1; ev(g, 'grudge', { p, to: a.p, how: 'mute' }); } },
  // ---- the Betrayer
  whisper(g, p, a, P) { need(p === g.traitor && !g.exposed, 'Nobody hears you'); need(!g.whisper, 'Once a round'); const c = pickPay(P.hand, { diff: 2 }); need(c, 'It costs 2 different cards'); payOut(P, c!); g.whisper = 1; ev(g, 'whisper', { only: [p] }); },
  accuse(g, p, a) { active(g, p); need(g.set.mode === 'betrayer' && !g.exposed && !g.accuse && !g.accused.includes(p) && g.players[a.p] && a.p !== p, "You can't accuse now"); g.accused.push(p); g.accuse = { by: p, who: a.p, votes: { [p]: true } }; g.players.forEach((_, i) => { if (i !== p && i !== a.p) g.pend.push({ k: 'vote', p: i }); }); ev(g, 'accuse', { p, who: a.p }); },
  vote(g, p, a) { const x = g.pend.find((y) => y.k === 'vote' && y.p === p); need(x && g.accuse, 'No vote now'); g.accuse!.votes[p] = !!a.yes; g.pend.splice(g.pend.indexOf(x!), 1); if (g.pend.some((y) => y.k === 'vote')) return; const v = Object.values(g.accuse!.votes), yes = v.filter(Boolean).length, who = g.accuse!.who, by = g.accuse!.by; g.accuse = null; const pass = yes * 2 > v.length, right = pass && who === g.traitor; if (right) { g.exposed = true; g.ruin = Math.max(0, g.ruin - 3); } else if (pass) g.ruin = Math.min(g.ruinMax, g.ruin + 2); ev(g, 'verdict', { by, who, yes, no: v.length - yes, pass, right }); },
};
export const huntCost = (c: Creature): Cost => { const n = BEASTS[c.k].need!; return BEASTS[c.k].fx === 'heads' ? { ...n, food: (n.food ?? 0) + Math.min(3, c.paid.length) } : n; };
export const huntText = (c: Creature) => { const x = huntCost(c); return [x.mat && `${x.mat} material`, x.food && `${x.food} food`].filter(Boolean).join(' and '); };
export const muted = (g: Game, p: number) => g.sky === 'badblood' || g.players[p].muted >= g.round || beside(g, p, 'mute');
const canTrade = (g: Game, p: number) => { need(g.sky !== 'badblood', 'Bad blood: no trading this round'); need(g.players[p].muted < g.round, 'A grudge keeps you from trading'); need(!beside(g, p, 'mute'), 'The wailing is too loud to trade'); };
function swap(g: Game, o: Offer, q: number) { const A = g.players[o.from], B = g.players[q]; canTrade(g, q); need(o.give.every((n, i) => A.hand[i] >= n), 'You no longer have those cards'); need(o.want.every((n, i) => B.hand[i] >= n), 'They no longer have those cards'); payOut(A, o.give); payOut(B, o.want); gain(A, o.want); gain(B, o.give); for (const [x, y] of [[o.from, q], [q, o.from]]) { const s = g.players[x].st; s.trades++; if (!s.partners.includes(y)) s.partners.push(y); } g.offers = g.offers.filter((x) => x !== o); ev(g, 'trade', { a: o.from, b: q, give: o.give, want: o.want }); }
function breakPact(g: Game, p: number, x: any, clean: boolean) { const to = x.a === p ? x.b : x.a; g.pacts = g.pacts.filter((y) => y !== x); if (!clean) { g.players[to].grudges.push(p); g.players[p].st.betrayed++; if (isIsland(g)) g.ruin = Math.min(g.ruinMax, g.ruin + 1); } ev(g, 'betray', { p, to, pact: x.k, clean }); }

function playCard(g: Game, p: number, a: Intent, P: Player) {
  const i = P.cards.findIndex((c) => c.id === a.id); need(i >= 0, "You don't have that card"); const c = P.cards[i], k = c.k; need(!CARDS[k].secret, 'Keep this one secret. It already counts.'); need(c.turn < g.turnNo || isBlitz(g), 'Drawn this turn: play it from your next turn'); need(isBlitz(g) || !g.usedCard || p !== g.turn, 'One card per turn');
  if (k === 'bones') { turnOnly(g, p); need(!isBlitz(g) && g.phase === 'roll', 'Play this before you roll'); need(Number.isInteger(a.n) && a.n >= 2 && a.n <= 12 && a.n !== 7, 'Pick a number, not 7'); } else active(g, p);
  const d: any = { p, c: k }, pl = () => { need(Number.isInteger(a.p) && g.players[a.p] && a.p !== p, 'Pick a player'); need(!safeFrom(g, p, a.p), 'They are protected from you'); need(sum(g.players[a.p].hand), 'They have no cards'); return a.p as number; }, res = (set: number[]) => { need(set.includes(a.res), 'Pick a card'); return a.res as number; }, tile = (id: number) => { const t = T(g, id); need(t && !t.fog, 'Pick a tile'); return t; }; let after: (() => void) | null = null, show = true;
  switch (k) {
    case 'harvest2': case 'salvage2': { const set = k === 'harvest2' ? FOODS : MATS, got = none(); need([a.res, a.res2].every((x: any) => set.includes(x)), 'Pick 2 cards'); got[a.res]++; got[a.res2]++; gain(P, got); d.got = { [p]: got }; break; }
    case 'shelter': P.allBrace = g.round + 1; break;
    case 'feast': { const r = res(FOODS); d.got = {}; g.players.forEach((Q, q) => { d.got[q] = one(r, q === p ? 3 : 1); gain(Q, d.got[q]); }); break; }
    case 'rain': { const t = tile(a.tile); need(t.off && t.off.until >= g.round && !t.hole, 'Pick a shut tile'); t.off = undefined; t.slide = false; t.rich = { from: g.round, to: g.round }; d.tile = t.id; break; }
    case 'stores': { const b = g.builds.find((x) => x.p === p && vOf(g, x) === a.v); need(b, 'Pick one of your settlements'); const got = none(); for (const t of tilesAt(g, a.v)) if (TRES[t.t] !== undefined && !t.fog) got[TRES[t.t]]++; gain(P, got); d.got = { [p]: got }; break; }
    case 'trails2': P.free += 2; break; case 'ironbark': P.cheapTown = true; break; case 'moon': need(isBlitz(g) || p === g.turn, 'Play this on your own turn'); g.doubled = p; break;
    case 'toll': { d.from = []; g.players.forEach((_, q) => { if (q !== p && !ally(g, q, p) && !safeFrom(g, p, q) && sum(g.players[q].hand) > sum(P.hand)) d.from.push(q); }); need(d.from.length, 'Nobody holds more cards than you'); d.from.forEach((q: number) => stealRandom(g, q, p)); break; }
    case 'whistle': need(legalStir(g, p, true).length, 'No creature can move'); after = () => g.pend.push({ k: 'stir', p, free: true }); break;
    case 'bones': d.n = a.n; after = () => doRoll(g, p, a.n); break;
    case 'twist': { const x = tile(a.tile), y = tile(a.tile2); need(x.n && y.n && x.id !== y.id, 'Pick two numbered tiles'); [x.n, y.n] = [y.n, x.n]; d.tiles = [x.id, y.id]; break; }
    case 'sight': { const q = pl(); d.to = q; after = () => g.pend.push({ k: 'peek', p, from: q }); break; }
    case 'fogbank': P.fogged = g.round + 1; break;
    case 'dirt': { const t = tile(a.tile); need('WCSGMUF'.includes(t.t), 'Pick a tile that pays'); t.off = { until: g.round, why: 'dirt' }; d.tile = t.id; d.hit = ownersAt(g, t.id); break; }
    case 'fallstar': P.hand[GLIM] += 2; d.got = { [p]: one(GLIM, 2) }; break;
    case 'flag': { const q = pl(), r = stealRandom(g, q, p); show = false; ev(g, 'card', { p: -1, c: k, to: q }); ev(g, 'took', { only: [p], p, from: q, res: r }); break; }
    case 'tongue': { const q = pl(); need(a.give >= 0 && a.give < 7 && P.hand[a.give] > 0, 'Pick a card to give'); P.hand[a.give]--; const r = [stealRandom(g, q, p), stealRandom(g, q, p)].filter((x) => x >= 0); g.players[q].hand[a.give]++; d.to = q; d.n = r.length; break; }
    case 'turncoat': { const x = g.pacts.find((y) => y.id === a.pact && y.on && (y.a === p || y.b === p)); need(x, 'Pick one of your pacts'); after = () => breakPact(g, p, x, true); break; }
  }
  P.cards.splice(i, 1); if (p === g.turn) g.usedCard = true; if (show) ev(g, 'card', d); after?.();
}

/** For practice players: what to do with their own open offer (take the first yes, drop it once everyone has answered). */
export function offerDone(g: Game, p: number): Intent | null {
  const o = g.offers.find((x) => x.from === p); if (!o) return null; const who = g.players.map((_, i) => i).filter((i) => i !== p && (o.to === null || o.to === i)), y = who.find((i) => o.ans[i] === 'yes');
  if (y !== undefined && !g.pend.length) return { a: 'take', id: o.id, p: y }; return who.every((i) => o.ans[i]) ? { a: 'cancel', id: o.id } : null;
}
/** Everyone the game is waiting for. */
export function waiting(g: Game): number[] { if (g.phase === 'over') return []; if (g.phase === 'setup') return [setupPlayer(g)]; if (isBlitz(g)) return g.pend.map((x) => x.p); if (g.pend.length) { const t = g.pend.filter((x) => x.k !== 'stir' || x.free); return [...new Set((t.length ? t : g.pend).map((x) => x.p))]; } return [g.turn]; }

/* ------------------------------------------------------------------ clocks */
/** Blitz: the dice roll themselves. Six rolls make a round. */
export function blitzTick(g: Game) { if (g.phase === 'over' || g.phase === 'setup') return; if (g.phase === 'roll') g.phase = 'main'; g.turnNo++; g.acted = false; g.doubled = -1; g.offers = g.offers.filter((o) => g.players.some((_, i) => i !== o.from && (o.to === null || o.to === i) && (o.ans[i] !== 'no' || o.counter[i]))); if (g.turnNo % 7 === 0) { if (g.round > 0) endRound(g); if ((g.phase as string) === 'over') return; startRound(g); } g.turn = g.turnNo % g.players.length; doRoll(g, g.turn); settle(g); }
export { setupPlayer, near, beasts, beside };
