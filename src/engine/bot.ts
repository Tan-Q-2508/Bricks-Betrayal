// Practice players, and the autopilot that keeps a game moving when someone drops out.
import { BASIC, BEASTS, CARDS, FOODS, GLIM, MATS, TRES, none, pips, sum, type Cost } from './defs';
import { isLand } from './hex';
import { BEACON } from './mods';
import { pick, rand, shuffle } from './rng';
import * as G from './game';
import type { Game, Hand, Intent, Offer } from './types';

const W = [1.15, 1.12, 1.02, 0.95, 0.95, 0.95, 0.9];
/** How many cards short of a cost this hand is. */
export function short(hand: Hand, c: Cost): number {
  const h = [...hand]; let m = 0; const take = (i: number) => (h[i] > 0 ? (h[i]--, true) : false), most = (a: number[]) => a.reduce((b, i) => (h[i] > h[b] ? i : b), a[0]);
  for (const [i, n] of Object.entries(c.fix ?? {})) for (let k = 0; k < n!; k++) if (!take(+i)) m++;
  for (let k = 0; k < (c.cs ?? 0); k++) if (!take(most([1, 2]))) m++;
  if (c.foods) { const f = FOODS.filter((i) => h[i] > 0).sort((a, b) => h[b] - h[a]).slice(0, c.foods); m += c.foods - f.length; f.forEach(take); }
  for (let k = 0; k < (c.food ?? 0); k++) if (!take(most(FOODS))) m++;
  for (let k = 0; k < (c.mat ?? 0); k++) if (!take(most(MATS))) m++;
  return m;
}
export function spotValue(g: Game, p: number, v: string): number {
  if (g.blind) return G.tilesAt(g, v).filter((t) => isLand(t.t) && t.t !== 'V').length + rand(g) * 0.8; // nobody has seen the land yet, practice players included
  const have = new Set(G.mine(g, p).flatMap((b) => G.tilesAt(g, G.vOf(g, b)).map((t) => t.t))); let s = 0; const seen = new Set<string>();
  for (const t of G.tilesAt(g, v)) { if (t.fog || t.t === '?') { s += 2.6; continue; } const r = TRES[t.t]; if (r === undefined) continue; s += pips(t.n) * W[r] + (have.has(t.t) || seen.has(t.t) ? 0 : 1.6); seen.add(t.t); if (t.mark) s += 2; }
  for (const h of g.harbours) { const t = G.T(g, h.tile); if (!t) continue; const x = G.graph(g).e.get(G.eOf(g, h)); if (x && (x.a === v || x.b === v)) s += 1.4; }
  return s;
}
/** Shortest build path to a good camp spot: the first edge to build, and how good the place is. */
function reach(g: Game, p: number): { e: string; boat: boolean; score: number; len: number } | null {
  const gr = G.graph(g), o = G.occ(g), open = (v: string) => { const x = gr.v.get(v)!; return x.land && !o.b.has(v) && !x.nb.some((n) => o.b.has(n)); };
  const q: { v: string; e: string; boat: boolean; d: number }[] = [], seen = new Set<string>(); let best: any = null;
  for (const boat of [false, true]) for (const e of G.legalEdges(g, p, boat)) { const E = gr.e.get(e)!; for (const v of [E.a, E.b]) q.push({ v, e, boat, d: 1 }); }
  for (let i = 0; i < q.length && i < 900; i++) {
    const x = q[i]; if (seen.has(x.v)) continue; seen.add(x.v); if (open(x.v) && x.d > 0) { const mineAt = gr.v.get(x.v)!.edges.some((e) => o.r.get(e) === p); if (!mineAt) { const s = spotValue(g, p, x.v) / (1 + x.d * 0.55); if (!best || s > best.score) best = { e: x.e, boat: x.boat, score: s, len: x.d }; } }
    if (x.d >= 4 || (o.b.has(x.v) && o.b.get(x.v)!.p !== p)) continue; for (const e of gr.v.get(x.v)!.edges) { const E = gr.e.get(e)!; if (o.r.has(e) || !(E.trail || E.lane)) continue; q.push({ v: E.a === x.v ? E.b : E.a, e: x.e, boat: x.boat, d: x.d + 1 }); }
  }
  return best;
}
const top = (g: Game, vs: string[], p: number) => vs.map((v) => [v, spotValue(g, p, v)] as const).sort((a, b) => b[1] - a[1])[0]?.[0];
const foes = (g: Game, p: number) => g.players.map((_, i) => i).filter((i) => i !== p && !(G.isTeams(g) && g.players[i].team === g.players[p].team));
const richest = (g: Game, p: number) => foes(g, p).filter((i) => sum(g.players[i].hand) && !G.safeFrom(g, p, i)).sort((a, b) => G.publicRenown(g, b) * 3 + sum(g.players[b].hand) - G.publicRenown(g, a) * 3 - sum(g.players[a].hand))[0];

/** What a player who isn't there would do: the least harmful thing. */
export function autoMove(g: Game, p: number): Intent | null {
  if (g.phase === 'over') return null; const x = g.pend.find((y) => y.p === p); if (x) return pendMove(g, p, x);
  if (g.phase === 'setup') return G.setupPlayer(g) === p && !g.pend.length ? setupMove(g, p) : null;
  if (G.isBlitz(g) || p !== g.turn) return null; if (g.pend.length) return null; return { a: g.phase === 'roll' ? 'roll' : 'end' };
}
function setupMove(g: Game, p: number): Intent {
  if (g.setup!.step === 'camp') return { a: 'camp', v: top(g, G.legalCamps(g, p), p) };
  const gr = G.graph(g), from = g.setup!.last, o = [false, true].flatMap((boat) => G.legalEdges(g, p, boat, from).map((e) => ({ e, boat }))), ob = G.occ(g).b;
  const val = (x: { e: string; boat: boolean }) => { const E = gr.e.get(x.e)!, v = E.a === from ? E.b : E.a; return Math.max(0, ...gr.v.get(v)!.nb.filter((n) => n !== from && gr.v.get(n)!.land && !ob.has(n) && !gr.v.get(n)!.nb.some((m) => ob.has(m))).map((n) => spotValue(g, p, n))) - (x.boat ? 0.5 : 0); };
  const b = o.sort((a, c) => val(c) - val(a))[0]; return { a: b.boat ? 'lane' : 'trail', e: b.e };
}
function pendMove(g: Game, p: number, x: any): Intent | null {
  if (x.k === 'stir' && !x.free && g.pend.some((y) => y.k === 'tithe')) return null;
  if (x.k === 'tithe') { const h = [...g.players[p].hand], c = none(); for (let i = 0; i < x.n; i++) { const j = h.slice(0, 6).indexOf(Math.max(...h.slice(0, 6))); const k = h[j] > 0 ? j : GLIM; h[k]--; c[k]++; } return { a: 'tithe', cards: c }; }
  if (x.k === 'wellpick') return { a: 'wellpick', i: CARDS[x.opts[1]].secret ? 1 : 0 };
  if (x.k === 'peek') { const h = g.players[p].hand, t = g.players[x.from].hand, r = [...BASIC, GLIM].filter((i) => t[i] > 0).sort((a, b) => h[a] - h[b])[0]; return { a: 'pick', res: r ?? 0 }; }
  if (x.k === 'vote') return { a: 'vote', yes: g.accuse!.who !== p && rand(g) < 0.5 };
  if (x.k === 'perk') return { a: 'perk', i: best(x.opts, (k: string) => (PERK_W[k] ?? 3) + (k === 'stone' && !G.legalUpgrades(g, p, 1).length ? -3 : 0) + rand(g) * 2.5) };
  if (x.k === 'fate') return { a: 'fate', i: best(x.opts, (d: [number, number]) => { const n = d[0] + d[1]; if (n === 7) return sum(g.players[p].hand) > G.handLimit(g, p) ? -4 : 0.5; let s = 0; for (const t of g.tiles) if (t.n === n && !t.fog) for (const b of G.buildsAt(g, t.id)) { const y = G.payFor(g, t, b); if (y) s += b.p === p ? y[1] : -0.35 * y[1]; } return s; }) };
  if (x.k === 'law') { const n = g.players.map((P) => sum(P.hand)), mineOf = (r: number[]) => G.mine(g, p).reduce((s, b) => s + G.tilesAt(g, G.vOf(g, b)).filter((t) => r.includes(TRES[t.t])).length, 0); return { a: 'law', i: best(x.opts, (k: string) => (({ feast: mineOf(FOODS) - 2, stone: mineOf([1, 2]) - 1.5, share: n[p] <= Math.min(...n) ? 3 : -1, lean: n[p] > 6 ? -3 : 1, glass: -1, bank: 1.5, roads: 1, settle: 1, well: 0.5 } as Record<string, number>)[k] ?? 0) + rand(g) * 2) }; }
  if (x.k === 'bid') { const P = g.players[p], h = [...P.hand], c = none(), goal = goalOf(g, p, reach(g, p)), max = Math.min(Math.floor(sum(h) * 0.6), Math.round((({ statue: 5, chest: 3.2, wreck: 3, bottle: 2.4, blocks: 2, timbers: 1.6 } as Record<string, number>)[g.lot] ?? 2) * (0.35 + rand(g) * 0.9))); for (let i = 0; i < max; i++) { const o = [...BASIC, GLIM].filter((j) => h[j] > 0).sort((a, b) => waste(h, goal?.cost, a) - waste(h, goal?.cost, b) || h[b] - h[a])[0]; h[o]--; c[o]++; } return { a: 'bid', cards: c }; }
  let to: Intent = { a: 'stir' }, bw = -1e9;
  for (const o of G.legalStir(g, p, !!x.free)) for (const id of o.tiles) { const t = G.T(g, id); let s = rand(g) * 0.5; for (const b of G.buildsAt(g, id)) { const w = pips(t.n) * Math.min(2, b.lv) * (BEASTS[g.creatures[o.c].k].helper ? -1 : 1); s += b.p === p || (G.isTeams(g) && g.players[b.p].team === g.players[p].team) ? -w * 1.6 : w * (0.5 + G.publicRenown(g, b.p) / 8) + (sum(g.players[b.p].hand) ? 1 : 0); } if (G.isIsland(g)) s = -s; if (s > bw) { bw = s; to = { a: 'stir', c: o.c, tile: id }; } }
  return to;
}
/** Position of the option with the highest score. */
const best = <X>(o: X[], f: (x: X) => number) => o.map((x, i) => [f(x), i]).sort((a, b) => b[0] - a[0])[0][1];
const PERK_W: Record<string, number> = { mason: 5, haggler: 5, green: 4.5, gleaner: 4.5, quarter: 4, architect: 3.5, warden: 3.5, outrider: 3.5, honey: 3, seer: 3, shipwright: 2.5, tamer: 2.5, cellar: 5, shards: 4.5, scroll: 4, stone: 4, roads: 3.5, walls: 3, mist: 3 };
/** How much giving up one card of this kind hurts the current plan. */
const waste = (h: Hand, c: Cost | undefined, i: number) => (c ? short(h.map((n, j) => n - (j === i ? 1 : 0)), c) : 0);
/** Where this player's next beacon stage would go. */
const beaconAt = (g: Game, p: number) => { if (!G.tw(g, 'beacon')) return null; const m = G.mine(g, p), b = m.find((x) => x.beacon) ?? m.find((x) => x.lv >= 2); return b && (b.beacon ?? 0) < 3 ? { v: G.vOf(g, b), n: b.beacon ?? 0 } : null; };
const goalOf = (g: Game, p: number, r: ReturnType<typeof reach>) => {
  const P = g.players[p], c: { k: string; cost: Cost; w: number }[] = [];
  const camps = G.legalCamps(g, p); if (camps.length) c.push({ k: 'camp', cost: G.costOf(g, p, 'camp', top(g, camps, p)), w: 0 });
  if (G.legalUpgrades(g, p, 1).length) c.push({ k: 'town', cost: G.costOf(g, p, 'town'), w: 0.4 }); if (G.legalUpgrades(g, p, 2).length) c.push({ k: 'hold', cost: G.costOf(g, p, 'hold', G.legalUpgrades(g, p, 2)[0]), w: 0.6 });
  const bn = beaconAt(g, p); if (bn) c.push({ k: 'beacon', cost: BEACON[bn.n].cost, w: 0.5 });
  if (r && !camps.length && !P.free) c.push({ k: r.boat ? 'lane' : 'trail', cost: G.costOf(g, p, r.boat ? 'lane' : 'trail', r.e), w: 0.2 });
  return c.sort((a, b) => short(P.hand, a.cost) + a.w - short(P.hand, b.cost) - b.w)[0] ?? null;
};
/** Would this swap help? Used for offers from people too. */
export function likes(g: Game, p: number, get: Hand, give: Hand): boolean {
  const P = g.players[p], h = P.hand.map((n, i) => n + get[i] - give[i]); if (h.some((n) => n < 0)) return false; const goal = goalOf(g, p, reach(g, p)); if (!goal) return sum(get) > sum(give);
  const a = short(P.hand, goal.cost), b = short(h, goal.cost); return b < a || (b === a && sum(get) > sum(give)) || (b === a && sum(get) === sum(give) && spread(h) > spread(P.hand));
}
const spread = (h: Hand) => h.filter((n) => n > 0).length;
export function botAnswer(g: Game, p: number, o: Offer): Intent { const lead = G.publicRenown(g, o.from) >= G.target(g) - 2 && !G.isIsland(g) && !G.isTeams(g); return { a: 'answer', id: o.id, yes: !lead && !G.muted(g, p) && g.players[p].hand.every((n, i) => n >= o.want[i]) && likes(g, p, o.give, o.want) }; }

/** The next move for a practice player, or null when there is nothing to do right now. */
export function botMove(g: Game, p: number): Intent | null {
  if (g.phase === 'over') return null; if (g.phase === 'setup') return autoMove(g, p);
  const P = g.players[p], pe = g.pend.find((y) => y.p === p); if (pe) return pendMove(g, p, pe);
  const of = g.offers.find((o) => o.from !== p && (o.to === null || o.to === p) && !o.ans[p]); if (of) return botAnswer(g, p, of);
  const pc = g.pacts.find((x) => !x.on && x.b === p); if (pc) { const ok = pc.k !== 'loan' || sum(pc.give) >= 2, can = pc.want.every((n, i) => P.hand[i] >= n) && pc.give.every((n, i) => g.players[pc.a].hand[i] >= n); return { a: ok && can && G.publicRenown(g, pc.a) < G.target(g) - 2 ? 'pactyes' : 'pactno', id: pc.id }; }
  if (p === g.turn && g.phase === 'roll' && !G.isBlitz(g)) { if (g.pend.length) return null; const c = P.cards.find((x) => x.k === 'bones' && x.turn < g.turnNo); if (c && !g.usedCard) { let b = 8, w = -1; for (const n of [4, 5, 6, 8, 9, 10]) { const s = G.mine(g, p).reduce((a, x) => a + G.tilesAt(g, G.vOf(g, x)).filter((t) => t.n === n).length * Math.min(2, x.lv), 0); if (s > w) { w = s; b = n; } } return { a: 'play', id: c.id, n: b }; } return { a: 'roll' }; }
  if (!G.canAct(g, p)) return null;
  const mine = G.offerDone(g, p); if (mine) return mine; if (g.offers.some((o) => o.from === p)) return null; // wait for answers
  const m = mainMove(g, p); if (m) return m; return p === g.turn && !G.isBlitz(g) && !g.pend.length ? { a: 'end' } : null;
}
/** The next move anybody would make. Offers get their answers before a turn is ended for someone. */
export function anyMove(g: Game): [number, Intent] | null {
  const n = g.players.length; for (let i = 0; i < n; i++) { const p = (i + Math.max(0, g.turn)) % n, a = botMove(g, p); if (a) return [p, a]; }
  const p = G.waiting(g)[0]; if (p === undefined) return null; const a = autoMove(g, p); return a ? [p, a] : null;
}
function mainMove(g: Game, p: number): Intent | null {
  const P = g.players[p], h = P.hand, n = sum(h), can = (k: string, at?: string) => !!G.pickPay(h, G.costOf(g, p, k, at)), r = reach(g, p);
  if (P.free > 0 && r) return { a: r.boat ? 'lane' : 'trail', e: r.e };
  if (g.raid) { const left = g.raid.at - g.round, mineG = g.raid.guards[p] ?? 0, all = sum(g.players.map((_, i) => g.raid!.guards[i] ?? 0)), s = G.raidStrength(g); if (left <= 2 && all < s + 1 && mineG < Math.min(4, Math.ceil(s / g.players.length) + (left <= 1 ? 1 : 0)) && G.pickPay(h, G.GUARD) && (left <= 1 ? n >= 4 : n >= 8)) return { a: 'guard' }; }
  const hold = G.legalUpgrades(g, p, 2).filter((v) => can('hold', v)); if (hold.length) return { a: 'hold', v: top(g, hold, p) };
  const town = G.legalUpgrades(g, p, 1).filter((v) => can('town', v)); if (town.length) return { a: 'town', v: town.map((v) => [v, G.tilesAt(g, v).reduce((s, t) => s + (t.t in TRES ? pips(t.n) : 0), 0)] as const).sort((a, b) => b[1] - a[1])[0][0] };
  const bn = beaconAt(g, p); if (bn && G.pickPay(h, BEACON[bn.n].cost)) return { a: 'beacon', v: bn.v };
  const camps = G.legalCamps(g, p), camp = camps.filter((v) => can('camp', v)); if (camp.length) return { a: 'camp', v: top(g, camp, p) };
  if (r && (!camps.length || (n >= 9 && r.score > 3)) && can(r.boat ? 'lane' : 'trail', r.e) && G.mine(g, p).length < 9) return { a: r.boat ? 'lane' : 'trail', e: r.e };
  const sl = g.tiles.find((t) => t.slide && h[2] > 0 && G.ownersAt(g, t.id).includes(p)); if (sl) return { a: 'clear', tile: sl.id };
  const cd = !g.usedCard || G.isBlitz(g) ? P.cards.filter((c) => !CARDS[c.k].secret && (c.turn < g.turnNo || G.isBlitz(g))) : []; for (const c of cd) { const x = cardMove(g, p, c.k); if (x) return { a: 'play', id: c.id, ...x }; }
  if (P.grudges.length && p === g.turn) { const q = P.grudges.find((x) => sum(g.players[x].hand)); if (q !== undefined) return { a: 'grudge', p: q, how: 'steal' }; }
  const goal = goalOf(g, p, r), miss = goal ? short(h, goal.cost) : 99;
  if (goal && miss > 0 && P.grit >= 3) { const x = BASIC.find((i) => short(h.map((c, j) => c + (j === i ? 1 : 0)), goal.cost) < miss); if (x !== undefined && miss === 1) return { a: 'grit', res: x }; }
  if (G.isIsland(g) && p !== g.traitor && G.calmsLeft(g) > 0 && g.ruin > g.ruinMax * 0.4 && spread(h) >= G.wellCost(g, p) && n >= 5) return { a: 'well', pay: diffPay(g, p), calm: true };
  if (p === g.traitor && !g.whisper && !g.exposed && n >= 5 && spread(h) >= G.wellCost(g, p) && rand(g) < 0.5) return { a: 'well', pay: diffPay(g, p), whisper: true, calm: G.calmsLeft(g) > 0 && rand(g) < 0.3 && P.cards.length > 3 };
  for (let i = 0; i < g.creatures.length; i++) { const c = g.creatures[i]; if (c.helper || !G.awake(g, c) || !G.pickPay(h, G.huntCost(g, p, c))) continue; const on = G.ownersAt(g, c.tile).includes(p); if (on ? miss > 0 : (P.hunts < 2 || G.isIsland(g)) && (n >= 6 || miss > 2)) return { a: 'hunt', c: i }; }
  if (goal && miss > 0) for (let i = 0; i < 7; i++) { const rt = G.rateFor(g, p, i); if (h[i] < rt) continue; for (let j = 0; j < 7; j++) { if (i === j) continue; const k = rt + (j === GLIM ? 1 : 0); if (h[i] < k) continue; const x = h.map((c, t) => c + (t === j ? 1 : 0) - (t === i ? k : 0)); const s = short(x, goal.cost); if (s < miss && (s === 0 || n > 6)) return { a: 'bank', give: i, get: j }; } }
  if (p === g.turn && !g.acted && goal && miss > 0 && miss <= 2 && !G.muted(g, p)) { const want = shuffle(g, [...BASIC]).find((j) => short(h.map((c, t) => c + (t === j ? 1 : 0)), goal.cost) < miss), sp = [0, 1, 2, 3, 4, 5].filter((i) => i !== want && h[i] > 0 && short(h.map((c, t) => c - (t === i ? 1 : 0)), goal.cost) === miss).sort((a, b) => h[b] - h[a]); if (want !== undefined && sp.length) { const a = none(), b = none(); a[sp[0]] = h[sp[0]] >= 3 ? 2 : 1; b[want] = 1; return { a: 'offer', give: a, want: b }; } }
  if (g.set.pacts && !G.isTeams(g) && p === g.turn && !g.pacts.some((x) => x.a === p || x.b === p) && rand(g) < 0.03) { const q = pick(g, foes(g, p)); return { a: 'pact', k: 'safe', to: q }; }
  if (spread(h) >= G.wellCost(g, p) && (n >= 8 || (miss >= 3 && n >= 5)) && P.cards.length < 5) return { a: 'well', pay: diffPay(g, p) };
  return null;
}
const diffPay = (g: Game, p: number) => { const h = g.players[p].hand, o = none(); [...BASIC, GLIM].filter((i) => h[i] > 0).sort((a, b) => (a === GLIM ? 1 : b === GLIM ? -1 : h[b] - h[a])).slice(0, G.wellCost(g, p)).forEach((i) => (o[i] = 1)); return o; };
function cardMove(g: Game, p: number, k: string): Record<string, any> | null {
  const h = g.players[p].hand, lo = (s: number[]) => [...s].sort((a, b) => h[a] - h[b]), q = richest(g, p);
  switch (k) {
    case 'harvest2': { const f = lo(FOODS); return { res: f[0], res2: f[1] }; } case 'salvage2': { const f = lo(MATS); return { res: f[0], res2: f[1] }; }
    case 'feast': return { res: lo(FOODS)[0] }; case 'fallstar': return {}; case 'shelter': return g.nextSky ? {} : null; case 'fogbank': return {};
    case 'stores': { const v = G.mine(g, p).map((b) => G.vOf(g, b)).sort((a, b) => G.tilesAt(g, b).filter((t) => t.t in TRES).length - G.tilesAt(g, a).filter((t) => t.t in TRES).length)[0]; return { v }; }
    case 'trails2': return reach(g, p) ? {} : null; case 'ironbark': return G.legalUpgrades(g, p, 1).length && !g.players[p].cheapTown ? {} : null;
    case 'rain': { const t = g.tiles.find((x) => x.off && x.off.until >= g.round && !x.hole && G.ownersAt(g, x.id).includes(p)); return t ? { tile: t.id } : null; }
    case 'toll': return g.players.some((x, i) => i !== p && sum(x.hand) > sum(h) && !G.safeFrom(g, p, i) && !(G.isTeams(g) && x.team === g.players[p].team)) ? {} : null;
    case 'whistle': return G.legalStir(g, p, true).length && !G.isIsland(g) ? {} : null; case 'flag': return q === undefined ? null : { p: q };
    case 'sight': return q === undefined ? null : { p: q };
    case 'tongue': { const f = BASIC.filter((i) => h[i] > 0).sort((a, b) => h[b] - h[a])[0]; return q === undefined || f === undefined ? null : { p: q, give: f }; }
    case 'dirt': { if (G.isIsland(g)) return null; const t = g.tiles.filter((x) => 'WCSGMUF'.includes(x.t) && !x.fog && !G.ownersAt(g, x.id).includes(p)).map((x) => [x, G.buildsAt(g, x.id).reduce((s, b) => s + b.lv, 0) * pips(x.n)] as const).sort((a, b) => b[1] - a[1])[0]; return t && t[1] > 4 ? { tile: t[0].id } : null; }
    case 'twist': { const val = (t: any) => G.buildsAt(g, t.id).reduce((s, b) => s + (b.p === p ? 1 : -0.7) * Math.min(2, b.lv), 0), ts = g.tiles.filter((t) => t.n && !t.fog && t.t !== 'V'); const a = ts.filter((t) => pips(t.n) <= 2).sort((x, y) => val(y) - val(x))[0], b = ts.filter((t) => pips(t.n) >= 4).sort((x, y) => val(x) - val(y))[0]; return a && b && val(a) > 0 && val(b) < 0 ? { tile: a.id, tile2: b.id } : null; }
    default: return null;
  }
}
