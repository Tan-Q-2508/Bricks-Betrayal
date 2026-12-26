// Bricks & Betrayal: the rules. Pure and deterministic: (state, player, intent) -> state changes + events.
// No clock, no network, no Math.random. Time arrives through `now` in the room layer.
import { ACTS, ACT_ODDS, AMBITIONS, BASIC, BEASTS, CALM_SIGN, CARDS, COST, FOODS, GLIM, MATS, PACE, PACTS, REALMS, RN, SHOW, showFor, TITLES, TNAME, TRES, none, pips, sum, type Cost } from './defs';
import { BEACON, FIRSTS, HONOURS, LAWS, LOTS, PERKS } from './mods';
import { NB, dist, eid, graphFor, isLand, isWater, other, vid, type Graph } from './hex';
import { cut, islands, place, slide, spin, wayRound, type Move } from './crack';
import { dealMap, mapById } from './maps';
import { pick, rand, randInt, shuffle, weighted } from './rng';
import { RuleError, type Build, type Creature, type Game, type Hand, type Harbour, type Intent, type Offer, type Player, type Settings, type Shift, type Tile } from './types';

const fail = (m: string): never => { throw new RuleError(m); };
const need: (c: any, m: string) => asserts c = (c, m) => { if (!c) fail(m); };
const LANDY = new Set(['drift', 'collide', 'spin', 'uplift', 'inlet', 'turtle', 'sink', 'rise', 'bloom', 'ice', 'swapn', 'restore']);
/** The board as everyone sees it at this very moment. Sent along with land changes so screens can show them one after the other. */
const landNow = (g: Game) => ({ layoutV: g.layoutV, tiles: g.tiles.map(shown), builds: g.builds.map((b) => ({ ...b })), roads: g.roads.map((r) => ({ ...r })), harbours: g.harbours.map((h) => ({ ...h })) });
/** A tile as players may see it: hidden land stays hidden, and nobody learns which piece of land may move. */
export const shown = (t: Tile): Tile => (t.fog ? { id: t.id, q: t.q, r: t.r, t: '?', n: 0, plate: 0, fog: true } : { ...t, plate: 0 });
export const ev = (g: Game, k: string, d: Record<string, any> = {}) => { g.ev.push(LANDY.has(k) ? { id: g.nextId++, k, ...d, snap: landNow(g) } : { id: g.nextId++, k, ...d }); g.cine += showFor({ k, ...d }) * PACE[g.set.pace]; if (g.ev.length > 160) g.ev.splice(0, g.ev.length - 160); };
export const graph = (g: Game): Graph => graphFor(g.layoutV, g.tiles);
/** Is this twist or mod part of the game? Maps bring their own twists; the host can add mods. */
export const tw = (g: Game, t: string) => g.set.mods.includes(t) || mapById(g.map)!.twists.includes(t);
export const has = (g: Game, p: number, perk: string) => g.players[p].perks.includes(perk);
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
const beasts = (g: Game, fx: string) => g.creatures.filter((c) => awake(g, c) && BEASTS[c.k].fx.split(' ').includes(fx));
const beside = (g: Game, p: number, fx: string) => beasts(g, fx).some((c) => ownersAt(g, c.tile).includes(p));
export const awake = (g: Game, c: Creature) => c.sleep < g.round && !(g.law === 'quiet' && !c.helper);
const near = (g: Game, t: Tile) => NB.map(([q, r]) => graph(g).at.get(`${t.q + q},${t.r + r}`)).filter((x) => x !== undefined).map((x) => T(g, x!));
export const isCoast = (g: Game, t: Tile) => near(g, t).some((o) => isWater(o.t)) || near(g, t).length < 6;

/* ------------------------------------------------------------------ renown */
export function publicRenown(g: Game, p: number) {
  const P = g.players[p];
  return mine(g, p).reduce((n, b) => n + b.lv + (b.beacon ?? 0), 0) + g.titles.filter((t) => t.p === p).length * 2 + P.hunts + (relicHolder(g) === p ? 2 : 0) + sum(Object.values(P.bonus)) + Object.values(g.firsts).filter((x) => x === p).length;
}
export const secretRenown = (g: Game, p: number) => g.players[p].cards.filter((c) => CARDS[c.k].secret).length + (g.players[p].ambition?.done ? 2 : 0);
export const renown = (g: Game, p: number) => publicRenown(g, p) + secretRenown(g, p);
export function relicHolder(g: Game): number {
  if (!tw(g, 'relic') || g.phase === 'setup') return -1; // nobody holds it before the first turn, and in a blind start nobody may know
  const m = g.tiles.find((t) => t.mark); if (!m) return -1;
  const s: Record<number, number> = {}; for (const b of buildsAt(g, m.id)) s[b.p] = (s[b.p] ?? 0) + b.lv;
  const o = Object.entries(s).sort((a, b) => b[1] - a[1]); return o.length && (o.length === 1 || o[0][1] > o[1][1]) ? Number(o[0][0]) : -1;
}
export const teamScore = (g: Game, team: number) => g.players.reduce((n, P, i) => n + (P.team === team ? renown(g, i) : 0), 0);
export const target = (g: Game) => (isTeams(g) ? Math.round(g.set.target * g.set.teamSize * 0.85) : g.set.target);
/** What this player must reach. The Heavy Crown asks 1 more of whoever wears it. */
export const needed = (g: Game, p: number) => target(g) + (g.crown === p ? 1 : 0);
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
  if (g.offers.length) tidyOffers(g); if (g.blind) return;
  if (g.phase !== 'setup') for (const t of g.titles) { // nobody earns a title while the first camps go down
    const sc = g.players.map((_, p) => titleScore[t.k](g, p)), hold = t.p >= 0 ? sc[t.p] : 0, top = Math.max(...sc), lead = sc.filter((x) => x === top).length === 1 ? sc.indexOf(top) : -1;
    let to = t.p; if (t.p >= 0 && hold < TITLES[t.k].min) to = -1; if (top >= TITLES[t.k].min && lead >= 0 && (to < 0 || top > sc[to])) to = lead;
    if (to !== t.p) { const was = t.p; t.p = to; if (to >= 0) ev(g, 'title', { p: to, was, t: t.k }); } t.n = to >= 0 ? sc[to] : 0;
  }
  g.players.forEach((P, p) => { if (P.ambition && !P.ambition.done && ambitionTest[P.ambition.k](g, p)) { P.ambition.done = true; ev(g, 'ambition', { p, only: [p], a: P.ambition.k }); } });
  if (g.phase === 'over' || g.phase === 'setup') return;
  if (tw(g, 'crown')) { const r = g.players.map((_, p) => publicRenown(g, p)), m = Math.max(...r), to = r.indexOf(m); if (m >= 4 && r.lastIndexOf(m) === to && to !== g.crown && (g.crown < 0 || m > r[g.crown])) { const was = g.crown; g.crown = to; ev(g, 'crown', { p: to, was }); } }
  if (isIsland(g)) { if (totalRenown(g) >= g.goal) return finish(g, g.players.map((_, i) => i).filter((i) => i !== g.traitor), 'saved'); if (g.ruin >= g.ruinMax) return finish(g, g.traitor >= 0 ? [g.traitor] : [], 'ruin'); return; }
  const hit = isTeams(g) ? teamScore(g, g.players[g.turn].team) : renown(g, g.turn);
  if (isBlitz(g)) { if (g.players.some((_, p) => renown(g, p) >= needed(g, p))) { honours(g); const w = g.players.map((_, p) => renown(g, p)), m = Math.max(...w); finish(g, w.map((x, i) => (x === m ? i : -1)).filter((i) => i >= 0), 'renown'); } } else if (g.final < 0 && g.phase === 'main' && hit >= needed(g, g.turn)) { g.final = g.turn; ev(g, 'final', { p: g.turn }); }
}
function finish(g: Game, winner: number[], reason: string) { g.phase = 'over'; g.winner = winner; g.reason = reason; g.pend = []; g.offers = []; ev(g, 'over', { winner, reason }); }
const HONOUR: Record<string, (g: Game, p: number) => number> = {
  storm: (g, p) => g.players[p].st.hits, dealer: (g, p) => g.players[p].st.trades, reach: (g, p) => g.roads.filter((r) => r.p === p).length, lean: (g, p) => -g.players[p].st.gained, robbed: (g, p) => g.players[p].st.robbed,
  pockets: (g, p) => sum(g.players[p].hand), plain: (g, p) => mine(g, p).filter((b) => b.lv === 1).length, bane: (g, p) => g.players[p].st.drove, thirst: (g, p) => g.players[p].st.well,
};
/** Hidden Honours: revealed one by one before the winner is named. A tie goes to whoever is further behind. */
function honours(g: Game) {
  for (const h of g.honours) { const s = g.players.map((_, p) => HONOUR[h](g, p)), m = Math.max(...s); if (h !== 'lean' && m <= 0) { ev(g, 'honour', { h, p: -1, n: 0 }); continue; } const p = s.map((x, i) => (x === m ? i : -1)).filter((i) => i >= 0).sort((a, b) => renown(g, a) - renown(g, b))[0]; g.players[p].bonus.honour = (g.players[p].bonus.honour ?? 0) + 2; ev(g, 'honour', { h, p, n: Math.abs(m) }); }
}
function finishByScore(g: Game) {
  honours(g);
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
  if (what === 'town') { if (P.cheapTown) c = { fix: { 1: 1 }, food: 2 }; else if (has(g, p, 'mason')) c = { fix: { 2: 1, 1: 1 }, food: 2 }; }
  if (what === 'camp' && (has(g, p, 'green') || g.law === 'settle')) c = { fix: { 0: 1, 1: 1 }, foods: 1 };
  if (what === 'hold' && has(g, p, 'architect')) c = { fix: { 2: 2, 1: 2, 0: 1 } };
  if (what === 'trail' && g.law === 'roads') c = { fix: { 0: 1 } }; if (what === 'trail' && has(g, p, 'outrider')) c = { mat: 1 }; if (what === 'lane' && has(g, p, 'shipwright')) c = { fix: { 0: 1 } };
  if (what === 'trail' || what === 'lane') { if (ts.some((id) => beasts(g, 'road').some((b) => b.tile === id)) || (what === 'lane' && tw(g, 'wind') && g.wind > 0)) c = what === 'trail' && has(g, p, 'outrider') ? { mat: 1 } : { fix: { 0: 1 } }; if (what === 'lane' && tw(g, 'wind') && g.wind < 0) c = addCost(c, { food: 1 }); if (what === 'trail' && g.sky === 'blizzard') c = addCost(c, { food: 1 }); }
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
    if (setup && g.blind) { if (x.tiles.filter((t) => isLand(T(g, t.id).t)).length < 2) continue; } else if (setup) { const ts = x.tiles.map((t) => T(g, t.id)); if (ts.filter((t) => t.n && t.t !== 'V').length < 2 || ts.filter((t) => t.fog || t.t === '?').length > 1) continue; } else {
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
  let r = tw(g, 'closed') || g.law === 'bank' || has(g, p, 'haggler') ? 3 : 4; const o = occ(g).b, shut = new Set(beasts(g, 'lanes').map((c) => c.tile)), G = graph(g);
  if (tw(g, 'market') && g.oneToTwo.includes(res)) r = 2;
  if (beside(g, p, 'fish')) r = Math.min(r, 3);
  if (g.sky !== 'storm') for (const h of g.harbours) {
    const t = T(g, h.tile); if (t.off && t.off.until >= g.round && g.sky === 'wave') continue;
    const E = G.e.get(eid(t.q, t.r, h.e)); if (!E || E.tiles.some((x) => shut.has(x.id))) continue;
    if ([h.e, (h.e + 1) % 6].some((c) => o.get(vid(t.q, t.r, c))?.p === p) && (h.res === -1 || h.res === res)) r = Math.min(r, h.res === -1 ? 3 : 2);
  }
  if (own) for (const x of g.pacts) if (x.on && x.k === 'harbour' && (x.a === p || x.b === p)) r = Math.min(r, rateFor(g, x.a === p ? x.b : x.a, res, false));
  if (own && beside(g, p, 'rate')) r++; if (own && g.crown === p) r++;
  return r;
}

/* ------------------------------------------------------------------ income */
export function shut(g: Game, t: Tile): string {
  if (t.off && t.off.until >= g.round) return t.off.why;
  if (t.tidal && tw(g, 'tide') && g.tide === 'high') return 'tide';
  if (g.sky === 'drought' && t.t === 'G') return 'drought'; if (g.sky === 'redtide' && t.t === 'F') return 'redtide'; if (g.sky === 'moors' && t.t === 'M') return 'moors'; if (g.sky === 'blizzard' && t.t === 'S') return 'blizzard';
  if (tw(g, 'seasons') && g.round > 0 && g.round % 4 === 0 && t.t === 'G') return 'winter'; if (g.sky === 'poison' && t.t === 'F') return 'poison';
  return '';
}
const braced = (g: Game, b: Build) => b.lv === 3 || (b.brace ?? 0) >= g.round || g.players[b.p].allBrace >= g.round || has(g, b.p, 'warden') || tilesAt(g, vOf(g, b)).some((t) => beasts(g, 'ward').some((c) => c.tile === t.id));
export function haunted(g: Game, t: Tile): boolean {
  return g.creatures.some((c) => { const d = BEASTS[c.k]; if (d.helper || !awake(g, c) || d.fx === 'stone') return false; return c.tile === t.id || (d.fx === 'field' && t.t === 'G' && dist(T(g, c.tile), t) === 1); });
}
export function payFor(g: Game, t: Tile, b: Build): [number, number] | null {
  let res = TRES[t.t]; if (res === undefined || t.fog || haunted(g, t)) return null;
  const plus = beasts(g, 'plus').some((c) => c.tile === t.id); if (shut(g, t) && !braced(g, b) && !plus) return null;
  if (beasts(g, 'stone').some((c) => c.tile === t.id)) res = 2;
  let n = b.lv === 3 ? 2 : b.lv; if (g.sky === 'sickness') n = 1;
  if (t.rich && t.rich.from <= g.round && t.rich.to >= g.round) n++; if (plus) n++; if (t.t === 'F' && beasts(g, 'fish').some((c) => c.tile === t.id)) n++;
  if (t.tidal && tw(g, 'tide') && g.tide === 'low') n++; if (g.sky === 'harvest' && FOODS.includes(res)) n++; if (g.sky === 'migration' && t.t === 'M') n++; if (g.law === 'feast' && FOODS.includes(res)) n++; if (g.law === 'stone' && (res === 1 || res === 2)) n++;
  if (t.t === 'U' && g.isNight) n++; if (tw(g, 'favour') && g.sign === t.t) n++;
  if (tw(g, 'seasons') && ({ 1: 'M', 2: 'G', 3: 'W' } as any)[g.round % 4] === t.t) n++;
  return [res, n];
}
function produce(g: Game, n: number): { got: Record<number, Hand>; src: [number, number, number, number][] } {
  const got: Record<number, Hand> = {}, src: [number, number, number, number][] = [];
  const long = tw(g, 'long') && (n === 2 || n === 12), twice = long || (g.law === 'upside' && [2, 3, 11, 12].includes(n)) ? 2 : 1;
  for (const t of g.tiles) if ((t.n === n || (long && (t.n === 2 || t.n === 12))) && t.t !== 'V') {
    if (tw(g, 'tired') && t.paid === g.round) continue; let any = false;
    for (const b of buildsAt(g, t.id)) { const x = payFor(g, t, b); if (!x) continue; x[1] *= twice; (got[b.p] ??= none())[x[0]] += x[1]; src.push([t.id, b.p, x[0], x[1]]); any = true; }
    if (any) t.paid = g.round;
  }
  for (const [p, h] of Object.entries(got)) { gain(g.players[+p], h); g.players[+p].st.gained += sum(h); }
  return { got, src };
}
export const income = (g: Game, p: number, skip?: Set<number>) => mine(g, p).reduce((n, b) => n + tilesAt(g, vOf(g, b)).reduce((m, t) => m + (t.t in TRES && !skip?.has(t.id) ? pips(t.n) * Math.min(2, b.lv) : 0), 0), 0);
const drawBasic = (g: Game) => randInt(g, 6);
export const stealRandom = (g: Game, from: number, to: number): number => { const h = g.players[from].hand, n = sum(h); if (!n) return -1; let x = randInt(g, n); for (let i = 0; i < 7; i++) if ((x -= h[i]) < 0) { h[i]--; g.players[to].hand[i]++; g.players[from].st.robbed++; return i; } return -1; };
const loseRandom = (g: Game, p: number, set = [...BASIC, GLIM], toCairn = true): number => { const h = g.players[p].hand, n = set.reduce((a, i) => a + h[i], 0); if (!n) return -1; let x = randInt(g, n); for (const i of set) if ((x -= h[i]) < 0) { h[i]--; if (toCairn) g.cairn[i]++; g.players[p].st.robbed++; return i; } return -1; };

/* ------------------------------------------------------------------ setup */
/** Creatures that mean trouble, by the host's choice and the number of players. */
const troubles = (creatures: string, nP: number) => (creatures === 'off' || creatures === 'helpers' ? 0 : (nP <= 4 ? 1 : nP <= 6 ? 2 : 3) + (creatures === 'many' ? 1 : 0));
/** Saving the island together, by number of players: the renown each brings on average, and how much Ruin the island can take on normal settings. */
/** The Well can calm the island only a few times a round, so a big table can't pray its way out. */
export const calmsLeft = (g: Game) => Math.ceil(g.players.length / 4) - g.calms;
export const COOP = { goal: [0, 5, 5, 6.5, 7, 7, 7, 7, 7, 8, 8], ruin: [0, 22, 22, 18, 13, 13, 12, 12, 12, 10, 10], betrayer: [0, 22, 22, 18, 19, 16, 13, 13, 13, 11, 12] };
/** Wilder settings bring more Ruin every round, so the island can take a little more of it, but not all of it: they stay harder. */
export function ruinLimit(set: Settings, nP: number) { const rate = (c: string, acts: boolean) => troubles(c, nP) * 0.85 + (acts ? 0.6 * (nP >= 7 ? 2 : 1) : 0) + nP / 6; return Math.max(4, Math.round(COOP[set.mode === 'betrayer' ? 'betrayer' : 'ruin'][nP] * (rate(set.creatures, set.acts !== 'off') / rate('few', true)) ** 0.75)); }
export interface Seat { name: string; color: number; bot: boolean; team: number }
export function newGame(id: string, seed: number, set: Settings, seats: Seat[]): Game {
  const m = mapById(set.map)!; const s = { rng: seed | 0 }; const { tiles, harbours } = dealMap(m, set.reshuffle ? 1 + randInt(s, 3) : 0);
  const mod = (k: string) => set.mods.includes(k), prey = set.creatures === 'few' || set.creatures === 'many', oaths = set.pacts && set.mode !== 'teams'; // leave out goals this game can't offer
  const ti = shuffle(s, Object.keys(TITLES).filter((k) => (oaths || (k !== 'oath' && k !== 'coat')) && (prey || k !== 'beast') && !(k === 'trade' && mod('closed')))).slice(0, 3), am = shuffle(s, Object.keys(AMBITIONS).filter((k) => !(k === 'friend' && mod('closed')) && !(k === 'hunter' && !prey) && !(k === 'survive' && set.acts === 'off')));
  const nP = seats.length, order = [...Array(nP).keys()]; shuffle(s, order);
  const g: Game = {
    id, v: 1, rng: s.rng, map: m.id, realm: m.realm, set: { ...set, mods: [...set.mods] }, tiles, layoutV: 1, harbours, builds: [], roads: [], creatures: [], witch: -1,
    players: order.map((i, k) => { const x = seats[i]; return { name: x.name, color: x.color, bot: x.bot, conn: true, team: isTeamsSet(set) ? x.team : k, hand: none(), cards: [], grit: 0, free: 0, hunts: 0, ambition: set.ambitions && set.mode !== 'wrath' && set.mode !== 'betrayer' ? { k: am[k % am.length], done: false } : null, grudges: [], muted: 0, fogged: 0, cheapTown: false, kitsune: 0, allBrace: 0, perks: [], bonus: {}, deal: 0, st: { trades: 0, partners: [], well: 0, hits: 0, kept: 0, betrayed: 0, drove: 0, gained: 0, robbed: 0 } }; }),
    round: 0, turn: 0, turnNo: 0, phase: 'setup', setup: { order: [...Array(nP).keys(), ...[...Array(nP).keys()].reverse()], i: 0, step: 'camp', last: '' }, pend: [], offers: [], pacts: [], nextId: 1,
    dice: [0, 0], deck: [], usedCard: false, doubled: -1, acted: false, oneToTwo: [], sky: '', skyTiles: [], nextSky: '', lastSky: '', sign: '', drifts: 0, warn: null, shiftAt: 0, lastShift: '', tide: m.twists.includes('tide') ? 'low' : '', isNight: false, wind: 0, turtle: {},
    titles: ti.map((k) => ({ k, p: -1, n: 0 })), cairn: none(), final: -1, winner: [], reason: '', ruin: 0, ruinMax: 0, goal: 0, traitor: -1, exposed: false, whisper: 0, calms: 0, accuse: null, accused: [],
    blind: mod('blind'), again: false, law: '', votes: {}, lot: '', bids: {}, crown: -1, firsts: {}, honours: mod('honours') ? shuffle(s, Object.keys(HONOURS).filter((k) => !(k === 'dealer' && mod('closed')) && !(k === 'bane' && !prey) && !(k === 'storm' && set.acts === 'off') && !ti.some((x) => ({ trade: 'dealer', beast: 'bane', well: 'thirst' } as any)[x] === k))).slice(0, 3) : [], raid: mod('raid') ? { at: 3, guards: {} } : null, ev: [], deadline: 0, cine: 0,
  }; g.rng = s.rng;
  if (isTeams(g)) { // seat teams alternately so allies never play back to back
    const by = new Map<number, Player[]>(); g.players.forEach((P) => by.set(P.team, [...(by.get(P.team) ?? []), P])); const out: Player[] = []; const gs = [...by.values()]; for (let i = 0; out.length < nP; i++) for (const t of gs) if (t[i]) out.push(t[i]); g.players = out;
  }
  if (mod('fog') && !m.twists.includes('fog')) shuffle(g, g.tiles.filter((t) => 'WCSGMU'.includes(t.t))).slice(0, Math.round(m.land * 0.34)).forEach((t) => (t.fog = true));
  const hid = g.tiles.filter((t) => t.fog); // deal hidden land afresh, so nobody can look it up
  for (let i = 0; i < 12 && hid.length; i++) { const x = shuffle(g, hid.map((t) => [t.t, t.n] as const)); hid.forEach((t, k) => { [t.t, t.n] = x[k]; }); if (!hid.some((t) => pips(t.n) === 5 && near(g, t).some((o) => pips(o.n) === 5 && o.n))) break; }
  if (isIsland(g)) { g.goal = Math.round(nP * COOP.goal[nP] + 2); g.ruinMax = ruinLimit(set, nP); if (mod('head')) g.goal += nP; if (set.mode === 'betrayer') g.traitor = randInt(g, nP); }
  for (const h of g.harbours) { const t = T(g, h.tile); if (!graph(g).e.get(eid(t.q, t.r, h.e))!.lane) h.inland = true; } if (tw(g, 'turtle')) wakeIslands(g); if (tw(g, 'rift')) g.shiftAt = nP >= 7 ? 1 + randInt(g, 2) : 2 + randInt(g, 3);
  ev(g, 'start', { map: m.id }); if (!g.blind) wake(g);
  if (g.traitor >= 0) ev(g, 'notice', { only: [g.traitor], text: 'You are the Betrayer. Help just enough to stay hidden. You win if Ruin fills.' });
  if (mod('callings')) g.players.forEach((_, p) => g.pend.push({ k: 'perk', p, opts: shuffle(g, perksFor(g, p, false)).slice(0, 3) }));
  return g;
}
/** Puts the creatures and the witch on the map. After a blind landing they keep away from the camps. */
function wake(g: Game) {
  const set = g.set, nP = g.players.length; if (set.creatures !== 'off') {
    const R = REALMS[g.realm], helpers = shuffle(g, [...R.helpers]), men = shuffle(g, [...R.beasts]), nm = Math.min(men.length, troubles(set.creatures, nP)), nh = Math.min(helpers.length, set.creatures === 'many' || nP > 6 || set.creatures === 'helpers' ? 2 : 1);
    for (const k of [...men.slice(0, nm), ...helpers.slice(0, nh)]) { const d = BEASTS[k], c = g.tiles.filter((t) => !t.fog && !t.mark && d.on.includes(t.t) && !g.creatures.some((x) => x.tile === t.id)); const crowd = (t: Tile) => (g.builds.length && !d.helper ? buildsAt(g, t.id).length * 9 : 0), poor = d.helper ? c : c.sort((a, b) => pips(a.n) + crowd(a) - pips(b.n) - crowd(b)).slice(0, Math.max(3, c.length >> 1)); if (poor.length) g.creatures.push({ k, tile: pick(g, poor).id, helper: !!d.helper, sleep: d.helper ? 0 : 1, paid: [] }); }
  }
  g.witch = pick(g, g.tiles.filter((t) => 'WGM'.includes(t.t) && !t.fog)).id;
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
  if (a.a === 'camp') { need(s.step === 'camp', 'Place a trail next'); need(legalCamps(g, p).includes(a.v), "You can't settle there"); const lv = tw(g, 'head') && s.i >= g.players.length ? 2 : 1; g.builds.push({ p, ...anchorV(g, a.v), lv }); s.step = 'road'; s.last = a.v; ev(g, 'build', { p, what: lv === 2 ? 'town' : 'camp', v: a.v, setup: true }); if (!g.blind) revealV(g, p, a.v, true); return; }
  need(a.a === 'trail' || a.a === 'lane', 'Place your camp and trail first'); need(s.step === 'road', 'Place your camp first'); const boat = a.a === 'lane';
  need(legalEdges(g, p, boat, s.last).includes(a.e), 'Start beside the camp you just placed'); g.roads.push({ p, ...anchorE(g, a.e), boat }); ev(g, 'build', { p, what: a.a, e: a.e, setup: true }); if (!g.blind) revealE(g, p, a.e, true);
  if (s.i >= g.players.length && !g.blind) { const h = startHand(g, s.last); gain(g.players[p], h); ev(g, 'gift', { p, got: h, why: 'start' }); }
  s.i++; s.step = 'camp'; s.last = ''; if (s.i >= s.order.length) { if (g.blind) flip(g); g.setup = null; g.phase = 'roll'; g.turn = -1; nextTurn(g); }
}

function startHand(g: Game, v: string): Hand { const h = none(); for (const t of tilesAt(g, v)) if (TRES[t.t] !== undefined && !t.fog) h[TRES[t.t]]++; if (g.set.starting === 'rich') { h[0]++; h[1]++; h[pick(g, FOODS)]++; } return h; }
/** Blind Landing: the land is dealt only now, so nobody could look it up, and dealt so that no landing is hopeless. */
function flip(g: Game) {
  const pool = g.tiles.filter((t) => !t.fog && !t.mark && 'WCSGMUDL'.includes(t.t)), nb = pool.map((t) => near(g, t)), camps = g.players.map((_, p) => mine(g, p).map((b) => tilesAt(g, vOf(g, b))));
  const deal = shuffle(g, pool.map((t) => [t.t, t.n] as [string, number])); pool.forEach((t, i) => { [t.t, t.n] = deal[i]; });
  const flaw = () => { // red numbers touching, camps with little around them, and a wide gap between the best and worst start
    let red = 0; pool.forEach((t, i) => { if (pips(t.n) === 5) for (const o of nb[i]) if (o.n && pips(o.n) === 5) red++; });
    const v = camps.map((cs) => { let s = 0; const kinds = new Set<string>(); for (const ts of cs) { let k = 0; for (const t of ts) if (t.t in TRES && t.n) { s += pips(t.n); kinds.add(t.t); k++; } if (k < 2) s -= 8 * (2 - k); } return s + kinds.size * 1.2; });
    return red * 3 + Math.max(...v) - Math.min(...v) + Math.max(0, 11 - Math.min(...v));
  };
  let best = flaw(); for (let i = 0; i < 260 && best > 2.5; i++) { const a = pool[randInt(g, pool.length)], b = pool[randInt(g, pool.length)]; if (a === b || (a.t === b.t && a.n === b.n)) continue; const sw = () => { [a.t, a.n, b.t, b.n] = [b.t, b.n, a.t, a.n]; }; sw(); const f = flaw(); if (f <= best) best = f; else sw(); }
  g.blind = false; for (const b of g.builds) for (const t of tilesAt(g, vOf(g, b))) t.fog = false; for (const r of g.roads) for (const t of graph(g).e.get(eOf(g, r))!.tiles) T(g, t.id).fog = false; touchLayout(g); wake(g);
  const got: Record<number, Hand> = {}; g.players.forEach((P, p) => { got[p] = startHand(g, vOf(g, mine(g, p)[1])); gain(P, got[p]); }); ev(g, 'flip', { got });
}
/** Quick setup places every camp at once: show one short moment instead of forty. */
export function landed(g: Game) { const got: Record<number, Hand> = {}; for (const e of g.ev) if (e.k === 'gift' && e.why === 'start') got[e.p] = e.got; g.ev = g.ev.filter((e) => !e.setup && !(e.k === 'gift' && e.why === 'start') && e.k !== 'reveal'); const cine = SHOW.start * PACE[g.set.pace]; g.cine = cine; ev(g, 'landed', { got }); }

/* ------------------------------------------------------------------ what the mods do */
/** Powers this player could be offered. */
function perksFor(g: Game, p: number, once: boolean): string[] {
  const prey = g.set.creatures === 'few' || g.set.creatures === 'many', closed = tw(g, 'closed');
  return Object.keys(PERKS).filter((k) => !!PERKS[k].once === once && !has(g, p, k) && !(k === 'tamer' && !prey) && !(k === 'warden' && g.set.acts === 'off') && !((k === 'honey' || k === 'haggler') && closed) && !(k === 'gleaner' && isBlitz(g)) && !(k === 'stone' && g.players[p].cheapTown));
}
function grant(g: Game, p: number, k: string) {
  const P = g.players[p], got = none(); if (!PERKS[k].once) { P.perks.push(k); ev(g, 'perk', { p, x: k }); return; }
  switch (k) {
    case 'cellar': for (let i = 0; i < 4; i++) got[drawBasic(g)]++; break; case 'shards': got[GLIM] = 2; break; case 'roads': P.free += 3; break; case 'stone': P.cheapTown = true; break;
    case 'scroll': got[GLIM] = 1; P.cards.push({ id: g.nextId++, k: drawCard(g, pick(g, ['hearth', 'craft', 'hex'])), turn: g.turnNo }); break;
    case 'walls': for (let i = 0; i < 2; i++) got[pick(g, MATS)]++; P.allBrace = g.round + 1; break; case 'mist': for (let i = 0; i < 2; i++) got[pick(g, FOODS)]++; P.fogged = g.round + 1; break;
  }
  gain(P, got); ev(g, 'perk', { p, x: k, got: sum(got) ? got : undefined });
}
function giveGifts(g: Game) { const r = g.players.map((_, p) => publicRenown(g, p)), lo = Math.min(...r), behind = lo < Math.max(...r); g.players.forEach((_, p) => { const n = behind && r[p] === lo ? 4 : 3, a = shuffle(g, perksFor(g, p, true)), b = shuffle(g, perksFor(g, p, false)), k = b.length ? 1 + randInt(g, 2) : 0; g.pend.push({ k: 'perk', p, opts: shuffle(g, [...b.slice(0, k), ...a].slice(0, n)) }); }); }
export const lawsFor = (g: Game) => Object.keys(LAWS).filter((k) => k !== g.law && !((k === 'silence' || k === 'bank') && tw(g, 'closed')) && !(k === 'glass' && tw(g, 'open')) && !(k === 'quiet' && !g.creatures.some((c) => !c.helper)));
function callVote(g: Game) { const opts = shuffle(g, lawsFor(g)).slice(0, 2); g.votes = {}; g.pend = g.pend.filter((x) => x.k !== 'law'); g.players.forEach((_, p) => g.pend.push({ k: 'law', p, opts })); }
function wash(g: Game) {
  g.bids = {}; if (!g.players.some((P) => sum(P.hand))) { g.lot = ''; return; } g.lot = pick(g, Object.keys(LOTS).filter((k) => k !== g.lot && !(k === 'statue' && (isIsland(g) || g.round < 3 || g.players.some((P) => P.bonus.statue))))); g.players.forEach((P, p) => { if (sum(P.hand)) g.pend.push({ k: 'bid', p }); });
}
function openBids(g: Game) {
  const n: Record<number, number> = {}; for (const [p, h] of Object.entries(g.bids)) n[+p] = h.every((x, i) => g.players[+p].hand[i] >= x) ? sum(h) : 0;
  const all = Object.values(n), top = [...new Set(all)].sort((a, b) => b - a).find((x) => x > 0 && all.filter((y) => y === x).length === 1), win = top ? Number(Object.keys(n).find((p) => n[+p] === top)) : -1, d: any = { lot: g.lot, n, win };
  if (win >= 0) { const P = g.players[win], got = none(); d.pay = g.bids[win]; payOut(P, d.pay); switch (g.lot) { case 'wreck': for (let i = 0; i < 4; i++) got[drawBasic(g)]++; break; case 'chest': got[GLIM] = 2; break; case 'bottle': P.cards.push({ id: g.nextId++, k: drawCard(g, pick(g, ['hearth', 'craft', 'hex'])), turn: g.turnNo }); break; case 'timbers': P.free += 2; break; case 'blocks': P.cheapTown = true; break; case 'statue': P.bonus.statue = 1; break; } gain(P, got); if (sum(got)) d.got = got; }
  g.bids = {}; ev(g, 'bids', d);
}
export const raidStrength = (g: Game) => Math.max(g.players.length, g.builds.filter((b) => b.lv >= 2).length);
export const GUARD: Cost = { food: 1, mat: 1 };
function raiders(g: Game) {
  const s = raidStrength(g), n = g.players.map((_, p) => g.raid!.guards[p] ?? 0), total = sum(n), held = total >= s, d: any = { s, total, n, held };
  if (held) { const top = Math.max(...n); d.top = n.map((x, p) => (x === top ? p : -1)).filter((p) => p >= 0); if (d.top.length === 1) { const P = g.players[d.top[0]]; P.bonus.shield = (P.bonus.shield ?? 0) + 1; } else { d.got = {}; d.top.forEach((p: number) => { g.players[p].hand[GLIM]++; d.got[p] = one(GLIM); }); } if (isIsland(g)) { g.ruin = Math.max(0, g.ruin - 1); d.now = g.ruin; } }
  else { const low = Math.min(...n); d.lost = {}; n.forEach((x, p) => { if (x !== low) return; const k = Math.floor(sum(g.players[p].hand) / 2); for (let i = 0; i < k; i++) loseRandom(g, p); d.lost[p] = k; }); }
  g.raid = { at: g.round + 3, guards: {} }; ev(g, 'raid', d); if (!held && isIsland(g)) ruinUp(g, 2);
}
const first = (g: Game, p: number, k: string) => { if (!tw(g, 'firsts') || k in g.firsts || Object.values(g.firsts).filter((x) => x === p).length >= 2) return; g.firsts[k] = p; ev(g, 'first', { p, f: k }); };
/** Two numbers trade places, without putting two red ones side by side if that can be helped. */
function restless(g: Game) {
  const c = g.tiles.filter((t) => t.n && !t.fog && t.t !== 'V'), red = (t: Tile) => pips(t.n) === 5 && near(g, t).some((o) => o.n && !o.fog && pips(o.n) === 5);
  for (let i = 0; i < 20; i++) { const a = pick(g, c), b = pick(g, c); if (a.n === b.n) continue; [a.n, b.n] = [b.n, a.n]; if (i < 19 && (red(a) || red(b))) { [a.n, b.n] = [b.n, a.n]; continue; } ev(g, 'swapn', { tiles: [a.id, b.id], n: [a.n, b.n] }); return; }
}
export const doomRound = (g: Game) => (g.players.length >= 7 ? 3 : 5);

/* ------------------------------------------------------------------ rounds and the sky */
const FAVOUR = 'WCSGFM';
function nextTurn(g: Game) {
  if (g.phase === 'over') return; g.offers = []; g.usedCard = false; g.doubled = -1; g.acted = false; g.again = false; g.pend = []; g.turnNo++;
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
  if (isIsland(g)) { const r = g.creatures.filter((c) => !c.helper && awake(g, c)).length + g.whisper; if (r) ruinUp(g, r); g.whisper = 0; g.calms = 0; }
}
function startRound(g: Game) {
  g.round++; g.lastSky = g.sky; const act = g.nextSky; g.sky = ''; g.skyTiles = []; g.sign = ''; ev(g, 'round', { n: g.round });
  const R = g.round, every3 = R > 1 && R % 3 === 0;
  if (tw(g, 'days')) { g.law = pick(g, lawsFor(g)); ev(g, 'law', { l: g.law, by: 'days' }); }
  { const up = g.creatures.filter((c) => !c.helper && c.sleep === R - 1).map((c) => c.k); if (up.length) ev(g, 'wake', { cs: up }); }
  if (tw(g, 'doom') && R === doomRound(g)) ev(g, 'doom', {});
  if (g.raid && R >= g.raid.at) raiders(g);
  if (tw(g, 'restless') && R > 1) restless(g);
  if (tw(g, 'tide')) { const t = Math.floor((R - 1) / 2) % 2 ? 'high' : 'low'; if (t !== g.tide) { g.tide = t; ev(g, 'tide', { t }); } }
  const night = tw(g, 'night') && every3; if (night !== g.isNight) { g.isNight = night; if (night) { ev(g, 'night', {}); for (const c of g.creatures) if (!c.helper && awake(g, c)) roam(g, c, true); } }
  if (tw(g, 'wind')) { g.wind = R % 2 ? 1 : -1; ev(g, 'wind', { w: g.wind }); }
  if (tw(g, 'favour')) { g.sign = FAVOUR[randInt(g, 6)]; ev(g, 'favour', { t: g.sign }); }
  if (tw(g, 'market')) { g.oneToTwo = [randInt(g, 6)]; ev(g, 'market', { res: g.oneToTwo[0] }); }
  if (tw(g, 'seasons')) ev(g, 'season', { s: R % 4 });
  if (tw(g, 'river') && R > 1) { const ids = [...new Set(g.tiles.map((t) => t.river).filter(Boolean))]; if (rand(g) < 0.55) { const r = pick(g, ids), ts = g.tiles.filter((t) => t.river === r); ts.forEach((t) => { t.off = { until: R, why: 'river' }; t.rich = { from: R + 1, to: R + 1 }; }); ev(g, 'river', { tiles: ts.map((t) => t.id) }); } }
  if (tw(g, 'churn') && every3) { if (rand(g) < 0.65) { const ps = g.players.map((_, p) => p).filter((p) => mine(g, p).some((b) => tilesAt(g, vOf(g, b)).some((t) => isWater(t.t)))); ps.forEach((p) => g.players[p].hand[GLIM]++); ev(g, 'churn', { good: true, ps }); } else { ev(g, 'churn', { good: false }); g.sky = 'poison'; } }
  if (tw(g, 'turtle') && every3) for (const pl of [...new Set(g.tiles.map((t) => t.plate).filter(Boolean))]) swim(g, pl);
  if ((tw(g, 'sink') && every3) || (tw(g, 'doom') && R >= doomRound(g))) sinkOne(g); if (tw(g, 'rise') && every3) riseOne(g); if (tw(g, 'bloom') && every3) bloomOne(g);
  if (tw(g, 'capital') && R > 1) { const m = g.tiles.find((t) => t.mark); if (m) { const ps = g.players.map((_, p) => p).filter((p) => touches(g, p, m.id)); if (ps.length) { const got: Record<number, Hand> = {}; ps.forEach((p) => { got[p] = one(drawBasic(g)); gain(g.players[p], got[p]); }); ev(g, 'capital', { got }); } } }
  if (R > 1) for (const c of g.creatures) { if (c.helper) roam(g, c, false); else if (awake(g, c) && BEASTS[c.k].fx === 'restless') roam(g, c, false); }
  for (const c of g.creatures) if (c.helper && ['gift', 'giftfood'].includes(BEASTS[c.k].fx)) { const got: Record<number, Hand> = {}; for (const p of ownersAt(g, c.tile)) { got[p] = one(BEASTS[c.k].fx === 'gift' ? drawBasic(g) : pick(g, FOODS)); gain(g.players[p], got[p]); } if (Object.keys(got).length) ev(g, 'helper', { c: c.k, got }); }
  g.witch = pick(g, near(g, T(g, g.witch) ?? g.tiles[0]).filter((t) => isLand(t.t) && !t.fog).concat(g.tiles.filter((t) => 'WGM'.includes(t.t) && !t.fog).slice(0, 1))).id;
  if (g.warn && R > 1) { const w = g.warn; g.warn = null; if (shift(g, w)) { g.drifts++; g.lastShift = w.kind; } }
  skyFalls(g, act);
  if (tw(g, 'gifts') && R % 2 === 0) giveGifts(g); if (tw(g, 'council') && R % 2 === 1) callVote(g); if (tw(g, 'bids') && R > 1) wash(g);
  if (!g.warn && !tw(g, 'turtle') && (g.set.drift || g.set.mods.includes('rift'))) {
    const big = g.players.length >= 7, due = tw(g, 'rift') ? R >= g.shiftAt && g.drifts < 3 : g.set.acts !== 'off' && !g.drifts && R >= (big ? 2 : 3) && rand(g) < (big ? 0.2 : 0.12);
    if (due && (g.warn = planShift(g))) { g.shiftAt = R + 2 + randInt(g, big ? 2 : 3); ev(g, 'driftwarn', { tiles: g.warn.tiles }); }
  }
}
const touches = (g: Game, p: number, tile: number) => { const t = T(g, tile), o = occ(g), G = graph(g); for (let c = 0; c < 6; c++) { const v = vid(t.q, t.r, c); if (o.b.get(v)?.p === p || G.v.get(v)!.edges.some((e) => o.r.get(e) === p)) return true; } return false; };
/** With seven or more players a round is long, so the sky turns twice in it. */
export const halfRound = (g: Game) => (g.players.length >= 7 && !isBlitz(g) ? Math.ceil(g.players.length / 2) : -1);
function skyFalls(g: Game, act: string) {
  if (g.round > 1 && act) { strike(g, act); if (isIsland(g) && !ACTS[act].good) ruinUp(g, 1); } else if (g.round > 1 && g.set.acts !== 'off' && !g.sky) ev(g, 'quiet', {});
  g.nextSky = planSky(g);
}
const ruinUp = (g: Game, n: number) => { g.ruin = Math.min(g.ruinMax, g.ruin + n); ev(g, 'ruin', { n, now: g.ruin }); };
function planSky(g: Game): string {
  if (g.set.acts === 'off') return ''; const doom = tw(g, 'doom') && g.round + 1 >= doomRound(g), odds = doom ? 1 : isIsland(g) ? 0.75 : ACT_ODDS[g.set.acts]; if (rand(g) > odds) return '';
  const R = REALMS[g.realm].acts, on = new Set(g.tiles.filter((t) => !t.fog).map((t) => t.t));
  const pool = Object.entries(ACTS).filter(([k, a]) => k !== g.sky && k !== g.lastSky && (!a.needs || (a.needs === 'coast' ? true : on.has(a.needs))) && !(k === 'badblood' && (g.players.length < 3 || tw(g, 'closed'))) && !(doom && a.good)).map(([k, a]) => [k, a.w * (R[k] ?? 1) * (a.good && g.set.acts === 'cruel' ? 0.5 : 1)] as [string, number]).filter((x) => x[1] > 0);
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
const plateOf = (g: Game, pl: number) => g.tiles.filter((t) => t.plate === pl);
/** Could this piece of land make that move? It may push water aside, but not other land, and no two settlements may end up on one corner. */
function fits(g: Game, pl: number, mv: Move): boolean {
  const at = graph(g).at, set = plateOf(g, pl); for (const t of set) { const [q, r] = mv.at(t), o = at.get(`${q},${r}`); if (o !== undefined && T(g, o).plate !== pl && !isWater(T(g, o).t)) return false; }
  const seen = new Set<string>(); for (const b of g.builds) { const t = T(g, b.tile), m = t.plate === pl, [q, r] = m ? mv.at(t) : [t.q, t.r], v = vid(q, r, m ? (b.c + mv.turn) % 6 : b.c); if (seen.has(v)) return false; seen.add(v); } return set.length > 0;
}
const plateFree = (g: Game, pl: number, d: number) => fits(g, pl, slide(d));
/** Marks a piece of land as one plate, and ties every settlement and trail to the side it should travel with. */
function mark(g: Game, set: Tile[]) { const ids = new Set(set.map((t) => t.id)), bs = g.builds.map((b) => vOf(g, b)), es = g.roads.map((r) => eOf(g, r)); g.tiles.forEach((t) => (t.plate = ids.has(t.id) ? 1 : 0)); g.builds.forEach((b, i) => Object.assign(b, anchorV(g, bs[i]))); g.roads.forEach((r, i) => Object.assign(r, anchorE(g, es[i]))); }
/** Plans the next movement: a fresh crack, a random direction, and a different kind of movement than last time. */
function planShift(g: Game): Shift | null {
  const keep = g.tiles.map((t) => t.plate), lands = islands(g.tiles), all = lands.reduce((n, c) => n + c.length, 0), found: Record<string, Shift[]> = {}, add = (s: Shift) => (found[s.kind] ??= []).push(s), r = () => rand(g);
  for (let i = 0; i < 26; i++) {
    const c = pick(g, lands.flatMap((l) => l.map(() => l))), whole = lands.length > 1 && c.length <= all * 0.45 && c.length > 1 && (c.length < 8 || rand(g) < 0.5), set = whole ? c : cut(r, c); if (!set || set.length > all * 0.5) continue; const on = new Set(set.map((t) => t.id)); g.tiles.forEach((t) => (t.plate = on.has(t.id) ? 1 : 0));
    const ids = [...on], ds = shuffle(g, [0, 1, 2, 3, 4, 5]), free = ds.find((d) => plateFree(g, 1, d)), hit = ds.find((d) => rising(g, 1, d).length > 1);
    if (free !== undefined) add({ kind: 'drift', tiles: ids, dir: free, n: set.length < all * 0.3 && rand(g) < 0.4 && fits(g, 1, slide(free, 2)) ? 2 : 1, at: [0, 0] });
    if (hit !== undefined) add({ kind: 'crash', tiles: ids, dir: hit, n: 1, at: [0, 0] });
    if (set.length > 2 && set.length <= 16) { const m = pick(g, set), k = shuffle(g, [1, 2, 3, 4, 5]).find((x) => fits(g, 1, spin(m.q, m.r, x)) && islands(g.tiles.map((t) => (t.plate ? { ...t, q: spin(m.q, m.r, x).at(t)[0], r: spin(m.q, m.r, x).at(t)[1] } : t))).length <= lands.length + 2); if (k) add({ kind: 'spin', tiles: ids, dir: 0, n: k, at: [m.q, m.r] }); }
  }
  g.tiles.forEach((t, i) => (t.plate = keep[i]));
  const grow = (from: Tile[], ok: (t: Tile) => boolean, most: number) => { const out = [pick(g, from)]; while (out.length < most) { const o = shuffle(g, out.flatMap((t) => near(g, t)).filter((t) => !out.includes(t) && ok(t))); if (!o.length) break; out.push(o[0]); } return out.map((t) => t.id); };
  const deep = g.tiles.filter((t) => canRise(g, t) && near(g, t).some((o) => isLand(o.t))); if (deep.length) { const isle = new Map(lands.flatMap((c, i) => c.map((t) => [t.id, i] as const))), joins = deep.filter((t) => new Set(near(g, t).map((o) => isle.get(o.id)).filter((x) => x !== undefined)).size > 1); add({ kind: 'rise', tiles: grow(joins.length && rand(g) < 0.7 ? joins : deep, (t) => canRise(g, t), 2 + randInt(g, all > 40 ? 3 : 2)), dir: 0, n: 1, at: [0, 0] }); }
  const low = g.tiles.filter((t) => canSink(g, t) && isCoast(g, t)); if (low.length > 3 && all > 14) add({ kind: 'sink', tiles: grow(low, (t) => canSink(g, t), all > 40 ? 3 : 2), dir: 0, n: 1, at: [0, 0] });
  let kinds = Object.keys(found).filter((k) => k !== g.lastShift || Object.keys(found).length < 2);
  while (kinds.length) {
    const k = weighted(g, kinds.map((x) => [x, ({ drift: 3, crash: 3, spin: 2.5, rise: 1.6, sink: 1.2 } as any)[x]])), s = shuffle(g, found[k]).find((x) => k !== 'spin' || canTurn(g, new Set(x.tiles), spin(x.at[0], x.at[1], x.n)));
    if (s) { if (k === 'drift' || k === 'crash' || k === 'spin') mark(g, g.tiles.filter((t) => s.tiles.includes(t.id))); return s; } kinds = kinds.filter((x) => x !== k);
  }
  return null;
}
/** A piece may only turn if it can pull clear into open water first. Land never passes over land. */
const canTurn = (g: Game, ids: Set<number>, mv: Move) => { const set = g.tiles.filter((t) => ids.has(t.id)); return !!wayRound(set.map(place), set.map((t) => { const [q, r] = mv.at(t); return place({ q, r }); }), g.tiles.filter((t) => !ids.has(t.id) && !isWater(t.t)).map(place)); };
const canSink = (g: Game, t: Tile) => 'WCSGMD'.includes(t.t) && !t.mark && t.id !== g.witch && !buildsAt(g, t.id).length && !g.creatures.some((x) => x.tile === t.id);
/** Carries out a planned movement. The board may have changed since it was planned, so it falls back to the nearest thing that still works. */
function shift(g: Game, s: Shift): boolean {
  if (s.kind === 'crash' && collide(g, 1, s.dir)) return true;
  if (s.kind === 'spin') { const mv = spin(s.at[0], s.at[1], s.n); if (fits(g, 1, mv) && canTurn(g, new Set(plateOf(g, 1).map((t) => t.id)), mv)) { const { ids, from, back, snapped, ports } = carry(g, 1, mv), land = reshape(g, ids, from); ev(g, 'spin', { tiles: [...ids], at: s.at, n: s.n, back, snapped, ports, land, hit: groundHit(g, land) }); return true; } }
  if (s.kind === 'rise') { const land: Ground[] = []; for (const i of s.tiles) { const t = T(g, i); if (t && canRise(g, t)) morph(g, t, pick(g, [...'WCSGMS']), 'rise', land); } if (land.length) { touchLayout(g); ev(g, 'uplift', { land, hit: groundHit(g, land) }); return true; } }
  if (s.kind === 'sink') { const land: Ground[] = [], back: Record<number, number> = {}; for (const i of s.tiles) { const t = T(g, i); if (!t || !canSink(g, t)) continue; land.push({ tile: t.id, was: t.t, t: 'O', n: 0, how: 'gone' }); drown(g, t, back); } if (land.length) { ev(g, 'inlet', { land, back, ports: mend(g, back), hit: [] }); return true; } }
  if (!plateOf(g, 1).length) return false; const d = [s.dir, ...shuffle(g, [0, 1, 2, 3, 4, 5])].find((x) => plateFree(g, 1, x));
  if (d === undefined) { if (collide(g, 1, s.dir)) return true; ev(g, 'notice', { text: 'The land groans, but holds.' }); return false; }
  const n = d === s.dir && s.n > 1 && s.kind === 'drift' && fits(g, 1, slide(d, 2)) ? 2 : 1, { ids, from, back, snapped, ports } = carry(g, 1, slide(d, n)), land = reshape(g, ids, from); ev(g, 'drift', { dir: d, n, tiles: [...ids], back, snapped, ports, land, hit: groundHit(g, land) }); return true;
}
/** Where a moving plate would run into other land: pairs of tiles, one from each side. */
function seam(g: Game, pl: number, d: number): [Tile, Tile][] { const at = graph(g).at, out: [Tile, Tile][] = []; for (const t of g.tiles) if (t.plate === pl && isLand(t.t)) { const i = at.get(`${t.q + NB[d][0]},${t.r + NB[d][1]}`), o = i === undefined ? null : T(g, i); if (o && o.plate !== pl && isLand(o.t)) out.push([t, o]); } return out; }
const rising = (g: Game, pl: number, d: number) => [...new Set(seam(g, pl, d).flat())].filter((t) => 'WCGMD'.includes(t.t) && canChange(g, t));
/** One change of ground: what it was, what it is now, and why. */
export interface Ground { tile: number; was: string; t: string; n: number; how: 'peak' | 'plain' | 'shoal' | 'volcano' | 'clay' | 'slide' | 'gone' | 'rise' }
const canChange = (g: Game, t: Tile) => !t.fog && !t.mark && !t.hole && !g.creatures.some((c) => c.tile === t.id) && 'WCSGMD'.includes(t.t) && (t.t === 'D' || g.tiles.filter((x) => x.t === t.t).length > 2);
function morph(g: Game, t: Tile, to: string, how: Ground['how'], out: Ground[]) { const was = t.t; t.t = to; if (to !== 'O') t.n ||= pick(g, [3, 4, 5, 9, 10, 11]); else t.n = 0; t.tidal = false; t.off = undefined; t.slide = false; t.rich = how === 'peak' || how === 'plain' ? { from: g.round, to: g.round + 1 } : undefined; out.push({ tile: t.id, was, t: to, n: t.n, how }); }
/** Two lands collide: the ground between them folds up into mountains, and what washes off them turns the land below into rich fields. Settlements ride up with it. */
function collide(g: Game, pl: number, d: number): boolean {
  const land: Ground[] = [], edge = new Set(seam(g, pl, d).flat().map((t) => t.id)), most = g.tiles.length > 60 ? 4 : 3;
  for (const t of shuffle(g, rising(g, pl, d))) { if (land.length >= most) break; if (canChange(g, t)) { morph(g, t, 'S', 'peak', land); t.peak = true; } }
  if (!land.length) return false; const below = shuffle(g, [...new Set(land.flatMap((x) => near(g, T(g, x.tile))))].filter((t) => !edge.has(t.id) && 'WCMDG'.includes(t.t))); let plains = 0;
  for (const t of below) { if (plains >= 2) break; if (t.t === 'G' ? !t.fog && !t.hole : canChange(g, t)) { morph(g, t, 'G', 'plain', land); plains++; } }
  const ids = g.tiles.filter((t) => t.plate === pl).map((t) => t.id); touchLayout(g); ev(g, 'collide', { dir: d, tiles: ids, land, hit: groundHit(g, land) }); return true;
}
const groundHit = (g: Game, land: Ground[]) => [...new Set(land.flatMap((x) => ownersAt(g, x.tile)))];
/** Open water where new land can rise without breaking a boat lane, a harbour or a creature's home. */
const canRise = (g: Game, t: Tile): boolean => t.t === 'O' && !g.creatures.some((x) => x.tile === t.id) && !g.roads.some((r) => graph(g).e.get(eOf(g, r))!.tiles.some((x) => x.id === t.id)) && !g.harbours.some((h) => graph(g).e.get(eid(T(g, h.tile).q, T(g, h.tile).r, h.e))!.tiles.some((x) => x.id === t.id));
/** What a drifting continent leaves behind: hot water full of fish or a volcano where the land tore, and slopes that slide where it scraped past its neighbour. */
function reshape(g: Game, ids: Set<number>, from: Set<string>): Ground[] {
  const land: Ground[] = [], fiery = (REALMS[g.realm].acts.eruption ?? (REALMS[g.realm].acts.quake ?? 1) / 2) >= 1;
  const gap = shuffle(g, g.tiles.filter((t) => (t.t === 'O' || t.t === 'F') && from.has(`${t.q},${t.r}`) && near(g, t).some((o) => ids.has(o.id) && isLand(o.t))));
  const v = fiery ? gap.find((t) => canRise(g, t)) : undefined; if (v) { morph(g, v, 'V', 'volcano', land); touchLayout(g); } const f = gap.filter((t) => t.t === 'O' && !g.creatures.some((c) => c.tile === t.id)).slice(0, v ? 1 : 2); f.forEach((t) => morph(g, t, 'F', 'shoal', land));
  const side = shuffle(g, g.tiles.filter((t) => isLand(t.t) && canChange(g, t) && near(g, t).some((o) => isLand(o.t) && ids.has(o.id) !== ids.has(t.id))));
  const w = side.find((t) => t.t === 'W' || t.t === 'M'); if (w) morph(g, w, 'C', 'clay', land); const s = side.find((t) => t.t === 'S' && t !== w && !guarded(g, t)); if (s) { s.off = { until: 9999, why: 'landslide' }; s.slide = true; land.push({ tile: s.id, was: 'S', t: 'S', n: s.n, how: 'slide' }); }
  if (land.length) touchLayout(g); return land;
}
/** Moves a plate and everything on it. Trails across the crack snap and go back to their owners. */
function carry(g: Game, pl: number, mv: Move) {
  const G = graph(g), set = plateOf(g, pl), ids = new Set(set.map((t) => t.id)), from = new Set(set.map((t) => `${t.q},${t.r}`)), to = new Set(set.map((t) => mv.at(t).join(','))), back: Record<number, number> = {}, snapped: string[] = [];
  const bumped = g.tiles.filter((t) => !ids.has(t.id) && to.has(`${t.q},${t.r}`)), bid = new Set(bumped.map((t) => t.id)), drop = new Set<any>();
  for (const r of g.roads) { const E = G.e.get(eOf(g, r)); if (!E) continue; const solid = E.tiles.filter((t) => !isWater(T(g, t.id).t)), sides = new Set(solid.map((t) => ids.has(t.id))); if (sides.size > 1 || bid.has(r.tile)) { drop.add(r); snapped.push(E.id); back[r.p] = (back[r.p] ?? 0) + 1; } }
  g.roads = g.roads.filter((r) => !drop.has(r)); for (const [p, n] of Object.entries(back)) g.players[+p].free += n;
  if (mv.turn) { for (const b of g.builds) if (ids.has(b.tile)) b.c = (b.c + mv.turn) % 6; for (const r of g.roads) if (ids.has(r.tile)) r.e = (r.e + mv.turn) % 6; for (const h of g.harbours) if (ids.has(h.tile)) h.e = (h.e + mv.turn) % 6; }
  const holes = [...from].filter((k) => !to.has(k)), next = set.map((t) => mv.at(t)); set.forEach((t, i) => { [t.q, t.r] = next[i]; }); let nid = Math.max(...g.tiles.map((t) => t.id)) + 1;
  holes.forEach((k, i) => { const [q, r] = k.split(',').map(Number); if (bumped[i]) { bumped[i].q = q; bumped[i].r = r; } else g.tiles.push({ id: nid++, q, r, t: 'O', n: 0, plate: 0 }); }); // the water it pushed aside flows in behind it
  const known = new Set(g.tiles.map((t) => `${t.q},${t.r}`)); for (const t of set) if (!isWater(t.t)) for (const [q, r] of NB) { const k = `${t.q + q},${t.r + r}`; if (!known.has(k)) { known.add(k); g.tiles.push({ id: nid++, q: t.q + q, r: t.r + r, t: 'O', n: 0, plate: 0 }); } } // there is always sea around land that moved
  touchLayout(g); const ports = mend(g, back); return { ids, from, back, snapped, ports };
}
/** Fish follow a swimming island: an empty shoal moves to the water beside it. */
function follow(g: Game, ids: Set<number>): Ground[] {
  const free = (t: Tile) => !g.creatures.some((c) => c.tile === t.id), byIt = (t: Tile) => near(g, t).some((o) => ids.has(o.id) && isLand(o.t)), a = g.tiles.filter((t) => t.t === 'F' && free(t) && !byIt(t) && !buildsAt(g, t.id).length), b = g.tiles.filter((t) => t.t === 'O' && free(t) && byIt(t)); if (!a.length || !b.length) return [];
  const x = pick(g, a), y = pick(g, b), n = x.n, land: Ground[] = []; morph(g, x, 'O', 'gone', land); y.n = n; morph(g, y, 'F', 'shoal', land); touchLayout(g); return land;
}
/** Which islands swim is different every game. The biggest one always stays put. */
function wakeIslands(g: Game) { const cs = islands(g.tiles), all = cs.reduce((n, c) => n + c.length, 0), pool = shuffle(g, cs.slice(1).filter((c) => c.length > 1 && c.length <= all * 0.5)); if (!pool.length) return; g.tiles.forEach((t) => (t.plate = 0)); pool.slice(0, Math.max(1, Math.round(pool.length * (0.4 + rand(g) * 0.4)))).forEach((c, i) => c.forEach((t) => (t.plate = i + 1))); }
/** One stroke in any free direction, never further than two steps from where the island began. */
function swim(g: Game, pl: number) {
  const st = (g.turtle[pl] ??= { q: 0, r: 0 }), d = shuffle(g, [0, 1, 2, 3, 4, 5]).find((x) => dist({ q: st.q + NB[x][0], r: st.r + NB[x][1] }, { q: 0, r: 0 }) <= 2 && plateFree(g, pl, x)); if (d === undefined) return; const { ids, back, ports } = carry(g, pl, slide(d)); st.q += NB[d][0]; st.r += NB[d][1]; ev(g, 'turtle', { plate: pl, dir: d, tiles: [...ids], back, ports, land: follow(g, ids) });
}
const loseRoads = (g: Game, tile: number) => { const back: Record<number, number> = {}, G = graph(g); g.roads = g.roads.filter((r) => { const E = G.e.get(eOf(g, r))!; const ok = E.tiles.some((t) => t.id !== tile && (r.boat ? isWater(T(g, t.id).t) : isLand(T(g, t.id).t) || T(g, t.id).t === 'I')); const onIt = E.tiles.some((t) => t.id === tile); if (onIt && !ok) { back[r.p] = (back[r.p] ?? 0) + 1; g.players[r.p].free++; return false; } return true; }); return back; };
const reAnchor = (g: Game, tile: number, fn: () => void) => { const G = graph(g), rs = g.roads.filter((r) => r.tile === tile).map((r) => ({ r, e: eOf(g, r) })); fn(); for (const { r, e } of rs) { const x = G.e.get(e)!.tiles.find((t) => t.id !== tile); if (x) { r.tile = x.id; r.e = x.e; } } };
function sinkOne(g: Game) { const c = g.tiles.filter((t) => canSink(g, t) && isCoast(g, t)); if (!c.length) return; const t = pick(g, c), back: Record<number, number> = {}; drown(g, t, back); ev(g, 'sink', { tile: t.id, back, ports: mend(g, back) }); }
/** One empty tile goes under. Trails that lose their footing go back to their owners. */
function drown(g: Game, t: Tile, back: Record<number, number>) { for (const [p, n] of Object.entries(loseRoads(g, t.id))) back[+p] = (back[+p] ?? 0) + n; Object.assign(t, { t: 'O', n: 0, plate: 0, fog: false, tidal: false, river: undefined, off: undefined, rich: undefined, slide: false, peak: undefined }); touchLayout(g); }
/** Puts everything right after the land has changed: no trail hangs in the air, a boat lane that ran aground becomes a trail, and every harbour looks out to sea again. Returns how many harbours moved. */
function mend(g: Game, back: Record<number, number>): number {
  const G = graph(g), seen = new Set<string>(); g.roads = g.roads.filter((r) => { const e = eOf(g, r), E = G.e.get(e); if (seen.has(e) || !E || !(E.trail || E.lane)) { g.players[r.p].free++; back[r.p] = (back[r.p] ?? 0) + 1; return false; } seen.add(e); if (r.boat && !E.lane) r.boat = false; else if (!r.boat && !E.trail) r.boat = true; return true; });
  const used = new Set<string>(), lost: Harbour[] = [], port = (t: Tile, e: number) => isLand(t.t) && G.e.get(eid(t.q, t.r, e))!.lane, mid = (t: Tile, e: number) => [2 * t.q + t.r + (2 * NB[e][0] + NB[e][1]) / 2, 1.732 * (t.r + NB[e][1] / 2)]; for (const h of g.harbours) { if (h.inland) continue; const t = T(g, h.tile), k = eid(t.q, t.r, h.e); if (port(t, h.e) && !used.has(k)) used.add(k); else lost.push(h); }
  if (!lost.length) return 0; const open = (t: Tile, e: number) => { const o = G.at.get(`${t.q + NB[e][0]},${t.r + NB[e][1]}`); return o !== undefined && T(g, o).t === 'O'; }; // open water first, as on every fresh map: a shoal has its own number and boats
  const free = g.tiles.flatMap((t) => (t.fog ? [] : [0, 1, 2, 3, 4, 5].filter((e) => port(t, e)).map((e) => ({ t, e, k: eid(t.q, t.r, e), at: mid(t, e), off: open(t, e) ? 0 : 2.5 })))); let n = 0;
  for (const h of lost) { const [x, y] = mid(T(g, h.tile), h.e), near = (k: string) => k.split('|').some((v) => [...used].some((u) => u.split('|').includes(v))), o = free.filter((f) => !used.has(f.k) && !near(f.k)).sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - y) + a.off - Math.hypot(b.at[0] - x, b.at[1] - y) - b.off)[0]; if (!o) { g.harbours.splice(g.harbours.indexOf(h), 1); continue; } h.tile = o.t.id; h.e = o.e; used.add(o.k); n++; }
  g.layoutV++; return n;
}
function riseOne(g: Game) { const c = g.tiles.filter((t) => canRise(g, t) && near(g, t).filter((o) => isLand(o.t)).length >= 2); if (!c.length) return; const t = pick(g, c); t.t = pick(g, [...'WCSGMU']); t.n = pick(g, [4, 5, 9, 10, 3, 11]); touchLayout(g); ev(g, 'rise', { tile: t.id, t: t.t, n: t.n }); }
function bloomOne(g: Game) { const c = g.tiles.filter((t) => t.t === 'D' && !t.mark && !t.fog); if (!c.length) return; const t = pick(g, c); t.t = pick(g, [...'WCSGM']); t.n = pick(g, [4, 5, 6, 8, 9, 10]); touchLayout(g); ev(g, 'bloom', { tile: t.id, t: t.t, n: t.n }); }

/* ------------------------------------------------------------------ creatures */
function arrive(g: Game, c: Creature, by: number) {
  const fx = g.law === 'quiet' ? [] : BEASTS[c.k].fx.split(' '), us = ownersAt(g, c.tile), d: any = {};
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
  const prey = TRES[T(g, a.tile).t]; if (tw(g, 'poach') && prey !== undefined) { g.players[p].hand[prey]++; (d as any).poach = prey; }
  ev(g, 'stir', { p, c: c.k, from, tile: a.tile, victim: v, stolen: res >= 0, ...d }); if (v >= 0 && res >= 0) ev(g, 'took', { only: [p, v], p, from: v, res });
}

/* ------------------------------------------------------------------ rolling */
function rollDice(g: Game): [number, number] {
  if (!g.set.fairDice) return [1 + randInt(g, 6), 1 + randInt(g, 6)];
  if (g.deck.length < 6) g.deck = shuffle(g, [...Array(36).keys()]); const x = g.deck.pop()!; return [1 + (x % 6), 1 + Math.floor(x / 6)];
}
function doRoll(g: Game, p: number, forced?: number, chosen?: [number, number]) {
  let [a, b] = chosen ?? rollDice(g); if (forced) { a = Math.max(1, Math.min(6, Math.floor(forced / 2) + (forced % 2))); b = forced - a; } g.dice = [a, b]; const n = a + b; g.phase = 'main';
  const { got, src } = produce(g, n); ev(g, 'roll', { p, d: [a, b], n, got, src, forced: !!forced });
  if (g.set.grit && n !== 7) g.players.forEach((P, i) => { if (!got[i] && P.grit < 5) P.grit++; });
  if (tw(g, 'volcano')) for (const v of g.tiles.filter((t) => t.t === 'V' && t.n === n)) { const ts = shuffle(g, near(g, v).filter((t) => 'WCSGMU'.includes(t.t) && !t.fog && !guarded(g, t))).slice(0, 2); ts.forEach((t) => { t.off = { until: g.round + (g.turn >= g.players.length / 2 ? 1 : 0), why: 'ash' }; t.rich = { from: t.off!.until + 1, to: t.off!.until + 2 }; }); const hit = [...new Set(ts.flatMap((t) => ownersAt(g, t.id)))]; hit.forEach((x) => g.players[x].st.hits++); ev(g, 'erupt', { from: v.id, tiles: ts.map((t) => t.id), hit }); }
  if (tw(g, 'cavein') && (n === 2 || n === 12)) { const ts = g.tiles.filter((t) => 'WCSGMU'.includes(t.t) && !t.fog && !t.off && !guarded(g, t)); if (ts.length) { const t = pick(g, ts); t.off = { until: 9999, why: 'cavein' }; t.slide = true; ev(g, 'cavein', { tile: t.id, hit: ownersAt(g, t.id) }); } }
  if (tw(g, 'ice') && a === b) { const ts = g.tiles.filter((t) => t.t === 'I'); if (ts.length) { const t = pick(g, ts), back = loseRoads(g, t.id); reAnchor(g, t.id, () => { t.t = 'O'; }); touchLayout(g); ev(g, 'ice', { tile: t.id, back }); } }
  if (tw(g, 'karma') && a === b && !isBlitz(g)) { const lo = g.players.map((P, i) => [sum(P.hand), i]).filter((x) => x[1] !== p).sort((x, y) => x[0] - y[0])[0]?.[1]; const o: Record<number, Hand> = {}; for (const i of [p, lo]) if (i !== undefined && i >= 0) { o[i] = one(drawBasic(g)); gain(g.players[i], o[i]); } ev(g, 'karma', { got: o }); }
  spreadFire(g);
  if (n === 7) {
    if (isIsland(g)) ruinUp(g, 1);
    if (tw(g, 'heart')) { const ps = g.players.map((_, i) => i).filter((i) => mine(g, i).some((x) => tilesAt(g, vOf(g, x)).some((t) => t.t === 'U' && !t.fog))); ps.forEach((i) => g.players[i].hand[GLIM]++); if (ps.length) ev(g, 'heart', { ps }); }
    for (let i = 0; i < g.players.length; i++) { const h = sum(g.players[i].hand), lim = handLimit(g, i); if (h > lim) { const m = Math.floor(h / 3); if (isBlitz(g)) { const l = none(); for (let k = 0; k < m; k++) l[loseRandom(g, i)]++; ev(g, 'tithe', { p: i, n: m }); } else g.pend.push({ k: 'tithe', p: i, n: m }); } }
    if (isBlitz(g)) { const m = g.creatures.filter((c) => !c.helper && awake(g, c)); if (m.length) roam(g, pick(g, m), false); } else if (legalStir(g, p).length) g.pend.push({ k: 'stir', p });
  }
  const bonus = (q: number, why: string) => { const r = one(drawBasic(g)); gain(g.players[q], r); ev(g, 'bonus', { p: q, why, got: r }); };
  if (!got[p] && has(g, p, 'gleaner')) bonus(p, 'gleaner');
  if (g.law === 'share') { const h = g.players.map((P) => sum(P.hand)), lo = Math.min(...h); bonus(pick(g, g.players.map((_, i) => i).filter((i) => h[i] === lo)), 'share'); }
  if (a === b && !forced && !g.again && !isBlitz(g) && tw(g, 'again')) { g.again = true; g.phase = 'roll'; ev(g, 'again', { p }); }
}
/** Cards a player can hold before a 7 makes them pay. */
export const handLimit = (g: Game, p: number) => Math.max(4, g.set.handLimit + 2 * mine(g, p).filter((x) => x.lv === 3).length + (has(g, p, 'quarter') ? 4 : 0) - (g.law === 'lean' ? 3 : 0));

/* ------------------------------------------------------------------ the Well */
export const byWitch = (g: Game, p: number) => ownersAt(g, g.witch).includes(p);
export const wellCost = (g: Game, p: number) => Math.max(1, (byWitch(g, p) ? 2 : 3) - (has(g, p, 'seer') ? 1 : 0) - (g.law === 'well' ? 1 : 0));
function drawCard(g: Game, fam: string, not = ''): string { return weighted(g, Object.entries(CARDS).filter(([k, c]) => c.fam === fam && k !== not && !(k === 'turncoat' && !g.set.pacts) && !(c.secret && isIsland(g)) && !(k === 'whistle' && !g.creatures.length)).map(([k, c]) => [k, c.w])); }

/* ------------------------------------------------------------------ intents */
const NUMS = ['c', 'tile', 'tile2', 'victim', 'res', 'res2', 'get', 'to', 'id', 'p', 'n', 'i', 'pact'], STRS = ['a', 'v', 'e', 'k', 'how'], FLAGS = ['yes', 'calm', 'counter', 'whisper'], HANDS = ['want', 'pay', 'cards'];
/** Intents come from the network: keep only known fields of the right type. */
function clean(x: Intent): Intent {
  const o: Intent = { a: '' };
  for (const k of NUMS) if (Number.isInteger(x[k]) && x[k] >= 0) o[k] = x[k]; for (const k of STRS) if (typeof x[k] === 'string' && x[k].length < 40) o[k] = x[k]; for (const k of FLAGS) o[k] = x[k] === true; for (const k of HANDS) if (okHand(x[k])) o[k] = x[k];
  if (okHand(x.give) || (Number.isInteger(x.give) && (x.give as number) >= 0)) o.give = x.give; return o;
}
export function act(g: Game, p: number, raw: Intent) {
  const a = clean(raw);
  need(g.phase !== 'over', 'The game is over'); const P = g.players[p]; need(P, 'You are watching');
  if (g.phase === 'setup' && a.a !== 'perk') { need(!g.pend.length, 'Waiting for everyone to choose a power'); placeSetup(g, p, a); settle(g); return; }
  const h = Object.hasOwn(HANDLERS, a.a) ? HANDLERS[a.a] : fail('Unknown move'); h(g, p, a, P); settle(g);
}
const turnOnly = (g: Game, p: number) => need(isBlitz(g) || p === g.turn, "It's not your turn");
const active = (g: Game, p: number) => { need(g.phase === 'main', 'Roll first'); need(!g.pend.some((x) => x.p === p), 'Finish your choice first'); need(canAct(g, p), g.pend.length ? 'Waiting for others to choose' : "It's not your turn"); };
const build = (g: Game, p: number, what: string, at: string) => { const c = pickPay(g.players[p].hand, costOf(g, p, what, at)); need(c, "You can't afford that yet"); payOut(g.players[p], c!); return c!; };
const roadIntent = (boat: boolean) => (g: Game, p: number, a: Intent, P: Player) => {
  active(g, p); need(legalEdges(g, p, boat).includes(a.e), "You can't build there"); const what = boat ? 'lane' : 'trail'; let pay: Hand = none(); if (P.free > 0) P.free--; else pay = build(g, p, what, a.e);
  g.roads.push({ p, ...anchorE(g, a.e), boat }); ev(g, 'build', { p, what, e: a.e, pay }); revealE(g, p, a.e); if (boat) first(g, p, 'lane');
};
/** Takes this player's open choice of one kind off the list. */
const choice = (g: Game, p: number, k: string): any => { const x = g.pend.find((y) => y.k === k && y.p === p); need(x, 'Nothing to choose right now'); return x; };
const done = (g: Game, x: any) => { g.pend.splice(g.pend.indexOf(x), 1); };
type H = (g: Game, p: number, a: Intent, P: Player) => void;
const HANDLERS: Record<string, H> = {
  roll(g, p) { need(!isBlitz(g), 'The dice roll themselves'); turnOnly(g, p); need(g.phase === 'roll', 'You already rolled'); need(!g.pend.length, 'Someone still has a choice to make'); if (tw(g, 'fates') && !isBlitz(g)) { const opts = [rollDice(g), rollDice(g)]; g.pend.push({ k: 'fate', p, opts }); ev(g, 'fates', { p, opts }); return; } doRoll(g, p); },
  // ---- choices the mods bring
  fate(g, p, a) { const x = choice(g, p, 'fate'); need(x.opts[a.i], 'Pick a pair'); done(g, x); doRoll(g, p, undefined, x.opts[a.i]); },
  perk(g, p, a) { const x = choice(g, p, 'perk'); need(x.opts[a.i], 'Pick one'); done(g, x); grant(g, p, x.opts[a.i]); },
  law(g, p, a) { const x = choice(g, p, 'law'); need(x.opts[a.i], 'Pick a law'); g.votes[p] = a.i; done(g, x); if (g.pend.some((y) => y.k === 'law')) return; const n = [0, 1].map((i) => Object.values(g.votes).filter((v) => v === i).length), low = g.players.map((_, i) => i).sort((i, j) => publicRenown(g, i) - publicRenown(g, j))[0], win = n[0] === n[1] ? g.votes[low] : n[0] > n[1] ? 0 : 1; g.law = x.opts[win]; ev(g, 'law', { l: g.law, by: 'vote', opts: x.opts, n, tie: n[0] === n[1] ? low : -1 }); },
  bid(g, p, a, P) { const x = choice(g, p, 'bid'), h = okHand(a.cards) ? a.cards : none(); need(h.every((n: number, i: number) => P.hand[i] >= n), "You don't have those cards"); g.bids[p] = h; done(g, x); if (!g.pend.some((y) => y.k === 'bid')) openBids(g); },
  guard(g, p, _a, P) { active(g, p); need(g.raid, 'No raiders in this game'); need((g.raid!.guards[p] ?? 0) < 4, 'You already have 4 guards posted'); const c = pickPay(P.hand, GUARD); need(c, 'A guard costs 1 food and 1 material'); payOut(P, c!); g.raid!.guards[p] = (g.raid!.guards[p] ?? 0) + 1; ev(g, 'guard', { p, n: g.raid!.guards[p], pay: c }); },
  beacon(g, p, a, P) { active(g, p); need(tw(g, 'beacon'), 'No beacons in this game'); const old = mine(g, p).find((x) => x.beacon), b = old ?? mine(g, p).find((x) => x.lv >= 2 && vOf(g, x) === a.v); need(b, 'Pick one of your towns or strongholds'); const n = b!.beacon ?? 0; need(n < 3, 'Your beacon is already lit'); const c = pickPay(P.hand, BEACON[n].cost); need(c, `You need ${BEACON[n].text}`); payOut(P, c!); b!.beacon = n + 1; const won = n === 2 && !g.players.some((Q) => Q.bonus.flame); if (won) P.bonus.flame = 2; ev(g, 'beacon', { p, v: vOf(g, b!), n: n + 1, won, pay: c }); },
  end(g, p) { need(!isBlitz(g), 'There are no turns in Blitz'); turnOnly(g, p); need(g.phase === 'main', 'Roll first'); need(!g.pend.length, 'Someone still has a choice to make'); nextTurn(g); },
  trail: roadIntent(false), lane: roadIntent(true),
  camp(g, p, a) { active(g, p); need(legalCamps(g, p).includes(a.v), "You can't settle there"); const pay = build(g, p, 'camp', a.v); g.builds.push({ p, ...anchorV(g, a.v), lv: 1 }); ev(g, 'build', { p, what: 'camp', v: a.v, pay }); revealV(g, p, a.v); const m = tilesAt(g, a.v).find((t) => t.mark); if (m && tw(g, 'treasure') && !m.paid) { m.paid = 1; const got = one(GLIM, 2); for (let i = 0; i < 2; i++) got[drawBasic(g)]++; gain(g.players[p], got); ev(g, 'treasure', { p, tile: m.id, got }); } },
  town(g, p, a, P) { active(g, p); need(legalUpgrades(g, p, 1).includes(a.v), 'Pick one of your camps'); const pay = build(g, p, 'town', a.v); P.cheapTown = false; g.builds.find((b) => vOf(g, b) === a.v)!.lv = 2; ev(g, 'build', { p, what: 'town', v: a.v, pay }); first(g, p, 'town'); },
  hold(g, p, a) { active(g, p); need(legalUpgrades(g, p, 2).includes(a.v), 'Pick one of your towns'); const pay = build(g, p, 'hold', a.v); g.builds.find((b) => vOf(g, b) === a.v)!.lv = 3; ev(g, 'build', { p, what: 'hold', v: a.v, pay }); first(g, p, 'hold'); },
  bank(g, p, a, P) { active(g, p); need(Number.isInteger(a.give) && a.give >= 0 && a.give < 7 && Number.isInteger(a.get) && a.get >= 0 && a.get < 7 && a.give !== a.get, 'Pick two different cards'); let r = rateFor(g, p, a.give); if (a.get === GLIM) r += 1; need(P.hand[a.give] >= r, `You need ${r} ${RN[a.give]}`); P.hand[a.give] -= r; P.hand[a.get]++; ev(g, 'bank', { p, give: one(a.give, r), get: one(a.get) }); },
  brace(g, p, a, P) { active(g, p); const b = g.builds.find((x) => x.p === p && vOf(g, x) === a.v); need(b, 'Pick one of your settlements'); need((b!.brace ?? 0) < g.round + 1, 'Already braced'); const c = pickPay(P.hand, { mat: 1 }); need(c, 'Bracing costs 1 material'); payOut(P, c!); b!.brace = g.round + 1; ev(g, 'brace', { p, v: a.v, pay: c }); },
  tithe(g, p, a, P) { const x = g.pend.find((y) => y.k === 'tithe' && y.p === p) as any; need(x, 'Nothing to pay'); need(okHand(a.cards) && sum(a.cards) === x.n, `Pick ${x.n} cards`); payOut(P, a.cards); gain({ hand: g.cairn } as Player, a.cards); g.pend.splice(g.pend.indexOf(x), 1); ev(g, 'tithe', { p, n: x.n }); },
  stir(g, p, a) { const x = g.pend.find((y) => y.k === 'stir' && y.p === p) as any; need(x, 'Not now'); need(x.free || !g.pend.some((y) => y.k === 'tithe'), 'Waiting for others to pay'); stir(g, p, a, !!x.free); g.pend.splice(g.pend.indexOf(x), 1); },
  pick(g, p, a, P) { const x = g.pend.find((y) => y.k === 'peek' && y.p === p) as any; need(x, 'Nothing to take'); const h = g.players[x.from].hand; need(sum(h) === 0 || h[a.res] > 0, "They don't have that"); g.pend.splice(g.pend.indexOf(x), 1); if (!sum(h)) return; h[a.res]--; P.hand[a.res]++; ev(g, 'peeked', { p, from: x.from }); ev(g, 'took', { only: [p, x.from], p, from: x.from, res: a.res }); },
  hunt(g, p, a, P) {
    active(g, p); const c = g.creatures[a.c]; need(c && !c.helper, 'Pick a creature'); need(awake(g, c), 'It has already gone quiet'); const d = BEASTS[c.k], pay = pickPay(P.hand, huntCost(g, p, c)); need(pay, `You need ${huntText(g, p, c)}`); payOut(P, pay!); c.sleep = g.round + 1; P.st.drove++; let got = none();
    for (let i = 0; i < 2 && sum(g.cairn); i++) { let x = randInt(g, sum(g.cairn)); for (let k = 0; k < 7; k++) if ((x -= g.cairn[k]) < 0) { g.cairn[k]--; got[k]++; break; } } if (d.fx === 'hoard') got[GLIM] += 2; gain(P, got); const re = P.hunts < 2; if (re) P.hunts++; if (d.fx === 'heads') c.paid.push({ p, n: 1 }); ev(g, 'drove', { p, c: c.k, tile: c.tile, got, renown: re, pay }); first(g, p, 'hunt');
  },
  grit(g, p, a, P) { active(g, p); if (a.res === undefined) { need(P.grit >= 5, 'You need 5 Grit'); P.grit -= 5; const [x, y] = rollDice(g), { got, src } = produce(g, x + y); ev(g, 'roll', { p, d: [x, y], n: x + y, got, src, grit: true }); return; } need(BASIC.includes(a.res), 'Pick a basic card'); need(P.grit >= 3, 'You need 3 Grit'); P.grit -= 3; P.hand[a.res]++; ev(g, 'grit', { p, got: one(a.res) }); },
  clear(g, p, a, P) { active(g, p); const t = T(g, a.tile); need(t?.slide, 'Nothing to clear there'); need(ownersAt(g, t.id).includes(p), 'You need a settlement beside it'); need(P.hand[2] > 0, 'It costs 1 Stone'); P.hand[2]--; t.slide = false; t.off = undefined; ev(g, 'clear', { p, tile: t.id, pay: one(2) }); },
  kitsune(g, p, a, P) { active(g, p); need(beside(g, p, 'swapcard'), 'You need a settlement beside it'); need(P.kitsune !== g.round, 'Once a round only'); need(P.hand[a.give] > 0 && BASIC.includes(a.get) && a.give !== a.get, 'Pick two cards'); P.kitsune = g.round; P.hand[a.give]--; P.hand[a.get]++; ev(g, 'bank', { p, give: one(a.give), get: one(a.get), fox: true }); },
  // ---- trading with players
  offer(g, p, a) { active(g, p); need(isBlitz(g) || p === g.turn, 'Only the active player can offer trades'); canTrade(g, p); need(okHand(a.give) && okHand(a.want) && sum(a.give) && sum(a.want), 'Pick cards on both sides'); need(a.give.every((n: number, i: number) => !n || !a.want[i]), "You can't swap a card for itself"); need(a.give.every((n: number, i: number) => g.players[p].hand[i] >= n), "You don't have those cards"); g.offers = g.offers.filter((o) => o.from !== p); g.acted = true; const o: Offer = { id: g.nextId++, from: p, to: Number.isInteger(a.to) ? a.to : null, give: a.give, want: a.want, ans: {}, counter: {} }; g.players.forEach((Q, i) => { if (i !== p && (o.to === null || o.to === i) && (muted(g, i) || !Q.hand.every((n, k) => n >= a.want[k]))) o.ans[i] = 'no'; }); g.offers.push(o); },
  answer(g, p, a) { const o = g.offers.find((x) => x.id === a.id); need(o, 'That offer is gone'); need(o!.from !== p && (o!.to === null || o!.to === p), 'Not for you'); if (a.yes) { canTrade(g, p); need(g.players[p].hand.every((n, k) => n >= o!.want[k]), "You don't have those cards"); } o!.ans[p] = a.yes ? 'yes' : 'no'; delete o!.counter[p]; if (a.yes && o!.to === p) swap(g, o!, p); },
  counter(g, p, a) { const o = g.offers.find((x) => x.id === a.id); need(o && o.from !== p, 'That offer is gone'); canTrade(g, p); need(okHand(a.give) && okHand(a.want) && sum(a.give) && sum(a.want), 'Pick cards on both sides'); need(a.give.every((n: number, i: number) => g.players[p].hand[i] >= n), "You don't have those cards"); o!.counter[p] = { give: a.give, want: a.want }; o!.ans[p] = 'no'; },
  take(g, p, a) { const o = g.offers.find((x) => x.id === a.id && x.from === p); need(o, 'That offer is gone'); canTrade(g, p); need(!g.pend.length, 'Finish the choice first'); if (a.counter) { const c = o!.counter[a.p]; need(c, 'That counter-offer is gone'); o!.give = c!.want; o!.want = c!.give; } else need(o!.ans[a.p] === 'yes', "They haven't agreed"); swap(g, o!, a.p); },
  cancel(g, p, a) { g.offers = g.offers.filter((o) => !(o.id === a.id && o.from === p)); },
  gift(g, p, a, P) { active(g, p); need(isTeams(g) && g.players[a.to] && ally(g, p, a.to) && a.to !== p, 'Only to allies'); need(okHand(a.give) && sum(a.give), 'Pick cards'); payOut(P, a.give); gain(g.players[a.to], a.give); ev(g, 'gift', { p: a.to, from: p, n: sum(a.give), why: 'ally' }); },
  // ---- the Well
  well(g, p, a, P) { active(g, p); need(okHand(a.pay, 1) && sum(a.pay) === wellCost(g, p), `Choose ${wellCost(g, p)} different cards`); if (a.whisper) { need(p === g.traitor && !g.exposed, 'Nobody hears you'); need(!g.whisper, 'You already whispered this round'); } if (a.calm && isIsland(g)) need(calmsLeft(g) > 0, 'The island has listened enough this round'); payOut(P, a.pay); P.st.well++; first(g, p, 'well'); if (a.whisper) g.whisper = 1; if (a.calm && isIsland(g)) { g.calms++; g.ruin = Math.max(0, g.ruin - 1); ev(g, 'calm', { p, now: g.ruin, pay: a.pay }); return; } const f = a.pay[GLIM] ? 'hex' : FOODS.reduce((n, i) => n + a.pay[i], 0) * 2 >= sum(a.pay) ? 'hearth' : 'craft', x = drawCard(g, f), y = drawCard(g, f, x); g.pend.push({ k: 'wellpick', p, opts: [x, y] }); ev(g, 'well', { p, fam: f, pay: a.pay }); },
  wellpick(g, p, a, P) { const x = g.pend.find((y) => y.k === 'wellpick' && y.p === p) as any; need(x && x.opts[a.i], 'Pick a card'); P.cards.push({ id: g.nextId++, k: x.opts[a.i], turn: g.turnNo }); g.pend.splice(g.pend.indexOf(x), 1); },
  play(g, p, a, P) { playCard(g, p, a, P); },
  // ---- pacts
  pact(g, p, a, P) { need(g.set.pacts && !isTeams(g), 'Pacts are switched off'); need(Object.hasOwn(PACTS, String(a.k)) && Number.isInteger(a.to) && g.players[a.to] && a.to !== p, 'Pick a player'); need(!g.pacts.some((x) => x.k === a.k && ((x.a === p && x.b === a.to) || (x.a === a.to && x.b === p))), 'You already have that pact'); need(g.pacts.filter((x) => !x.on && x.a === p).length < 3, 'You have too many open pact offers'); const z = none(), give = okHand(a.give) ? a.give : z, want = okHand(a.want) ? a.want : z; if (a.k === 'loan') need(sum(give) >= 1 && sum(give) <= 5, 'Lend between 1 and 5 cards'); need(give.every((n: number, i: number) => P.hand[i] >= n), "You don't have those cards"); g.pacts.push({ id: g.nextId++, k: a.k, a: p, b: a.to, give, want: a.k === 'loan' ? z : want, until: 0, on: false }); },
  pactyes(g, p, a) { const x = g.pacts.find((y) => y.id === a.id && !y.on); need(x && x.b === p, 'That offer is gone'); const A = g.players[x!.a], B = g.players[p]; need(x!.give.every((n, i) => A.hand[i] >= n) && x!.want.every((n, i) => B.hand[i] >= n), 'Someone is missing the cards'); payOut(A, x!.give); payOut(B, x!.want); gain(B, x!.give); gain(A, x!.want); x!.on = true; x!.until = g.round + PACTS[x!.k].rounds; ev(g, 'pact', { a: x!.a, b: p, pact: x!.k, give: x!.give, want: x!.want }); },
  pactno(g, p, a) { g.pacts = g.pacts.filter((x) => !(x.id === a.id && !x.on && (x.b === p || x.a === p))); },
  betray(g, p, a) { const x = g.pacts.find((y) => y.id === a.id && y.on); need(x && (x.a === p || x.b === p), 'No such pact'); need(!(x!.k === 'loan' && x!.a === p), 'You are the one who is owed'); breakPact(g, p, x!, false); },
  grudge(g, p, a, P) { active(g, p); const i = P.grudges.indexOf(a.p); need(i >= 0, 'You hold no grudge against them'); if (a.how === 'steal') { need(sum(g.players[a.p].hand), 'They have no cards'); P.grudges.splice(i, 1); const r = stealRandom(g, a.p, p); ev(g, 'grudge', { p, to: a.p, how: 'steal' }); ev(g, 'took', { only: [p, a.p], p, from: a.p, res: r }); } else { P.grudges.splice(i, 1); g.players[a.p].muted = g.round + 1; ev(g, 'grudge', { p, to: a.p, how: 'mute' }); } },
  // ---- the Betrayer (the secret whisper is part of the Well offering, so nobody can see it in the card counts)
  accuse(g, p, a) { active(g, p); need(g.set.mode === 'betrayer' && !g.exposed && !g.accuse && !g.accused.includes(p) && g.players[a.p] && a.p !== p, "You can't accuse now"); g.accused.push(p); g.accuse = { by: p, who: a.p, votes: { [p]: true } }; g.players.forEach((_, i) => { if (i !== p && i !== a.p) g.pend.push({ k: 'vote', p: i }); }); ev(g, 'accuse', { p, who: a.p }); },
  vote(g, p, a) { const x = g.pend.find((y) => y.k === 'vote' && y.p === p); need(x && g.accuse, 'No vote now'); g.accuse!.votes[p] = !!a.yes; g.pend.splice(g.pend.indexOf(x!), 1); if (g.pend.some((y) => y.k === 'vote')) return; const v = Object.values(g.accuse!.votes), yes = v.filter(Boolean).length, who = g.accuse!.who, by = g.accuse!.by; g.accuse = null; const pass = yes * 2 > v.length, right = pass && who === g.traitor; if (right) { g.exposed = true; g.ruin = Math.max(0, g.ruin - 3); } else if (pass) g.ruin = Math.min(g.ruinMax, g.ruin + 2); ev(g, 'verdict', { by, who, yes, no: v.length - yes, pass, right }); },
};
export function huntCost(g: Game, p: number, c: Creature): Cost { const n = { ...BEASTS[c.k].need! }; if (BEASTS[c.k].fx === 'heads') n.food = (n.food ?? 0) + Math.min(3, c.paid.length); if (has(g, p, 'tamer')) { if (n.food) n.food--; else if (n.mat) n.mat--; } return n; }
export const huntText = (g: Game, p: number, c: Creature) => { const x = huntCost(g, p, c); return [x.mat && `${x.mat} material`, x.food && `${x.food} food`].filter(Boolean).join(' and '); };
export const closed = (g: Game) => tw(g, 'closed') || g.law === 'silence';
export const muted = (g: Game, p: number) => closed(g) || g.sky === 'badblood' || g.players[p].muted >= g.round || beside(g, p, 'mute');
const canTrade = (g: Game, p: number) => { need(!closed(g), g.law === 'silence' ? 'Vow of Silence: no trading between players' : 'Closed borders: no trading between players'); need(g.sky !== 'badblood', 'Bad blood: no trading this round'); need(g.players[p].muted < g.round, 'A grudge keeps you from trading'); need(!beside(g, p, 'mute'), 'The wailing is too loud to trade'); };
function swap(g: Game, o: Offer, q: number) { const A = g.players[o.from], B = g.players[q]; canTrade(g, q); need(o.give.every((n, i) => A.hand[i] >= n), 'You no longer have those cards'); need(o.want.every((n, i) => B.hand[i] >= n), 'They no longer have those cards'); payOut(A, o.give); payOut(B, o.want); gain(A, o.want); gain(B, o.give); for (const [x, y] of [[o.from, q], [q, o.from]]) { const s = g.players[x].st; s.trades++; if (!s.partners.includes(y)) s.partners.push(y); } g.offers = g.offers.filter((x) => x !== o); ev(g, 'trade', { a: o.from, b: q, give: o.give, want: o.want }); for (const x of [o.from, q]) if (has(g, x, 'honey') && g.players[x].deal !== g.round) { g.players[x].deal = g.round; const r = one(drawBasic(g)); gain(g.players[x], r); ev(g, 'bonus', { p: x, why: 'honey', got: r }); } }
function breakPact(g: Game, p: number, x: any, clean: boolean) { const to = x.a === p ? x.b : x.a; g.pacts = g.pacts.filter((y) => y !== x); if (!clean) { g.players[to].grudges.push(p); g.players[p].st.betrayed++; if (isIsland(g)) g.ruin = Math.min(g.ruinMax, g.ruin + 1); } ev(g, 'betray', { p, to, pact: x.k, clean }); }

function playCard(g: Game, p: number, a: Intent, P: Player) {
  const i = P.cards.findIndex((c) => c.id === a.id); need(i >= 0, "You don't have that card"); const c = P.cards[i], k = c.k; need(!CARDS[k].secret, 'Keep this one secret. It already counts.'); need(c.turn < g.turnNo || isBlitz(g), 'Drawn this turn: play it from your next turn'); need(isBlitz(g) || !g.usedCard || p !== g.turn, 'One card per turn');
  if (k === 'bones') { turnOnly(g, p); need(!isBlitz(g) && g.phase === 'roll' && !g.pend.length, 'Play this before you roll'); need(Number.isInteger(a.n) && a.n >= 2 && a.n <= 12 && a.n !== 7, 'Pick a number, not 7'); } else active(g, p);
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
    case 'flag': { const q = pl(), r = stealRandom(g, q, p); show = false; ev(g, 'card', { p: -1, c: k, to: q }); ev(g, 'took', { only: [p], p, from: q, res: r, flag: true }); break; }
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
export function waiting(g: Game): number[] { if (g.phase === 'over') return []; if (g.phase === 'setup' && !g.pend.length) return [setupPlayer(g)]; if (isBlitz(g)) return [...new Set(g.pend.map((x) => x.p))]; if (g.pend.length) { const t = g.pend.filter((x) => x.k !== 'stir' || x.free); return [...new Set((t.length ? t : g.pend).map((x) => x.p))]; } return [g.turn]; }

/* ------------------------------------------------------------------ clocks */
/** Blitz: the dice roll themselves. Six rolls make a round. */
export function blitzTick(g: Game) { if (g.phase === 'over' || g.phase === 'setup') return; if (g.phase === 'roll') g.phase = 'main'; g.turnNo++; g.acted = false; g.doubled = -1; g.offers = g.offers.filter((o) => g.players.some((_, i) => i !== o.from && (o.to === null || o.to === i) && (o.ans[i] !== 'no' || o.counter[i]))); if (g.turnNo % 7 === 0) { if (g.round > 0) endRound(g); if ((g.phase as string) === 'over') return; startRound(g); } g.turn = g.turnNo % g.players.length; doRoll(g, g.turn); settle(g); }
export { setupPlayer, near, beasts, beside };
