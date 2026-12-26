// What the table looks like after each single event, so counts, cards and pieces change at the moment you see why.
import { eOf, vOf } from '../engine/game';
import { sum } from '../engine/defs';
import type { GEvent, Hand } from '../engine/types';
import type { View } from './store';

type Tally = { n: Record<number, number>; hand: Hand };
/** How many cards everybody gains or loses in one event, and which ones I gain or lose. */
export function delta(e: GEvent, me: number): Tally {
  const n: Record<number, number> = {}, hand: Hand = [0, 0, 0, 0, 0, 0, 0], add = (p: number, k: number) => { if (p >= 0) n[p] = (n[p] ?? 0) + k; }, cards = (p: number, h: Hand | undefined, by = 1) => { if (!h) return; add(p, by * sum(h)); if (p === me) h.forEach((x, i) => (hand[i] += by * x)); }, all = (o: Record<number, Hand> | undefined) => { for (const [p, h] of Object.entries(o ?? {})) cards(+p, h); }, lost = (o: Record<number, number> | undefined) => { for (const [p, k] of Object.entries(o ?? {})) add(+p, -k); }, one = (p: number, r: number, by = 1) => { add(p, by); if (p === me) hand[r] += by; };
  switch (e.k) {
    case 'roll': case 'flip': case 'landed': case 'karma': case 'capital': all(e.got); break;
    case 'act': case 'stirauto': case 'raid': all(e.got); lost(e.lost); break;
    case 'helper': all(e.got); break;
    case 'stir': lost(e.lost); if (e.stolen) { add(e.victim, -1); add(e.p, 1); } if (e.poach !== undefined) one(e.p, e.poach); break;
    case 'heart': for (const p of e.ps) one(p, 6); break;
    case 'churn': if (e.good) for (const p of e.ps) one(p, 6); break;
    case 'tithe': add(e.p, -e.n); break;
    case 'gift': if (e.why === 'ally') { add(e.p, e.n); add(e.from, -e.n); } else cards(e.p, e.got); break;
    case 'reveal': if (e.res >= 0) one(e.p, e.res); break;
    case 'build': case 'brace': case 'guard': case 'beacon': case 'clear': case 'well': case 'calm': cards(e.p, e.pay, -1); break;
    case 'drove': cards(e.p, e.pay, -1); cards(e.p, e.got); break;
    case 'bank': cards(e.p, e.give, -1); cards(e.p, e.get); break;
    case 'grit': case 'perk': case 'bonus': case 'treasure': cards(e.p, e.got); break;
    case 'trade': cards(e.a, e.give, -1); cards(e.a, e.want); cards(e.b, e.want, -1); cards(e.b, e.give); break;
    case 'pact': cards(e.a, e.give, -1); cards(e.b, e.give); cards(e.b, e.want, -1); cards(e.a, e.want); break;
    case 'pactend': if (e.back) { cards(e.b, e.back, -1); cards(e.a, e.back); } break;
    case 'peeked': add(e.from, -1); add(e.p, 1); break;
    case 'grudge': if (e.how === 'steal') { add(e.to, -1); add(e.p, 1); } break;
    case 'bids': if (e.win >= 0) { cards(e.win, e.pay, -1); cards(e.win, e.got); } break;
    case 'card':
      all(e.got); if (e.from) for (const p of e.from) { add(p, -1); add(e.p, 1); } if (e.c === 'tongue') { add(e.p, e.n - 1); add(e.to, 1 - e.n); } if (e.c === 'flag') add(e.to, -1); break;
    case 'took': if (e.res >= 0) { if (e.flag) add(e.p, 1); if (e.p === me) hand[e.res]++; if (e.from === me) hand[e.res]--; } break;
  }
  return { n, hand };
}
const at = <X extends { id: number }>(a: X[], ids: number[], b: X[]): X[] => { const w = new Set(ids), m = new Map(b.map((x) => [x.id, x])); return a.map((x) => (w.has(x.id) ? (m.get(x.id) ?? x) : x)); };

/** The state right after `e`. `rest` is what still has to be shown, and `to` is where it all ends. */
export function after(st: View, e: GEvent, to: View, rest: GEvent[], me: number): View {
  if (!rest.length) return to;
  const later = rest.map((x) => delta(x, me)), g: View = { ...st }, who = new Set([e.p, e.to, e.a, e.b].filter((x) => typeof x === 'number'));
  g.players = to.players.map((P, p) => { const was = st.players[p] ?? P, base = who.has(p) ? { ...P, bonus: was.bonus, hunts: was.hunts } : { ...was, conn: P.conn }, n = Math.max(0, P.n - later.reduce((a, d) => a + (d.n[p] ?? 0), 0)); return { ...base, n, hand: p === me ? P.hand.map((x, i) => Math.max(0, x - later.reduce((a, d) => a + d.hand[i], 0))) : P.hand }; });
  const P = g.players[e.p]; const tiles = (...ids: (number | undefined)[]) => { g.tiles = at(g.tiles, ids.filter((x): x is number => typeof x === 'number'), to.tiles); }, beast = () => { g.creatures = st.creatures.map((c) => (c.k === e.c ? (to.creatures.find((x) => x.k === c.k) ?? c) : c)); };
  g.pend = st.pend.filter((x) => (x.p !== e.p && e.k !== 'law' && e.k !== 'bids' && e.k !== 'verdict') || to.pend.some((y) => y.k === x.k && y.p === x.p)); // a choice that was made is no longer waited for
  if (e.snap) Object.assign(g, { tiles: e.snap.tiles, builds: e.snap.builds, roads: e.snap.roads, harbours: e.snap.harbours, layoutV: e.snap.layoutV });
  switch (e.k) {
    case 'round': g.round = e.n; g.sky = ''; g.skyTiles = []; g.omen = ''; g.offers = []; if (rest.some((x) => x.k === 'wake')) g.creatures = st.creatures.map((c) => (!c.helper && c.sleep === e.n - 1 ? { ...c, sleep: e.n } : c)); break; // they stay down until everyone is watching
    case 'wake': g.creatures = st.creatures.map((c) => (e.cs.includes(c.k) ? { ...c, sleep: g.round - 1 } : c)); break;
    case 'half': g.sky = ''; g.skyTiles = []; break;
    case 'turn': g.turn = e.p; g.phase = 'roll'; g.pend = []; g.offers = []; g.usedCard = false; break;
    case 'roll': g.phase = 'main'; g.dice = e.d; break;
    case 'again': g.phase = 'roll'; break;
    case 'flip': g.tiles = to.tiles; g.harbours = to.harbours; g.creatures = to.creatures; g.witch = to.witch; g.blind = false; g.layoutV = to.layoutV; break;
    case 'landed': g.builds = to.builds; g.roads = to.roads; g.tiles = to.tiles; break;
    case 'act': g.sky = e.act; g.skyTiles = e.tiles; tiles(...e.tiles, e.from); g.layoutV = to.layoutV; break;
    case 'spread': case 'cavein': case 'clear': case 'reveal': tiles(e.tile); if (e.k === 'reveal') g.layoutV = st.layoutV + 0.5; break;
    case 'erupt': tiles(e.from, ...e.tiles); break; case 'river': tiles(...e.tiles); break;
    case 'driftwarn': g.warn = to.warn; break;
    case 'drift': case 'collide': case 'spin': case 'uplift': case 'inlet': g.warn = null; break;
    case 'tide': g.tide = e.t; break; case 'night': g.isNight = true; break; case 'wind': g.wind = e.w; break; case 'favour': g.sign = e.t; break; case 'market': g.oneToTwo = to.oneToTwo; break;
    case 'law': g.law = e.l; break; case 'crown': g.crown = e.p; break; case 'title': g.titles = st.titles.map((t) => (t.k === e.t ? (to.titles.find((x) => x.k === t.k) ?? t) : t)); break;
    case 'first': g.firsts = { ...st.firsts, [e.f]: e.p }; break; case 'honour': if (P) P.bonus = { ...P.bonus, honour: (P.bonus.honour ?? 0) + 2 }; break;
    case 'ruin': case 'calm': g.ruin = e.now; break; case 'accuse': g.accuse = to.accuse; break; case 'verdict': g.accuse = null; g.exposed = to.exposed; g.traitor = to.traitor; break; case 'final': g.final = e.p; break;
    case 'build': if (e.v) g.builds = [...st.builds.filter((b) => vOf(st as any, b) !== e.v), ...to.builds.filter((b) => vOf(to as any, b) === e.v)]; else g.roads = [...st.roads, ...to.roads.filter((r) => eOf(to as any, r) === e.e)]; break;
    case 'brace': g.builds = st.builds.map((b) => to.builds.find((x) => x.p === b.p && x.tile === b.tile && x.c === b.c && x.lv === b.lv) ?? b); break;
    case 'beacon': g.builds = st.builds.map((b) => (b.p === e.p && vOf(st as any, b) === e.v ? { ...b, beacon: e.n } : b)); if (P) P.bonus = to.players[e.p].bonus; break;
    case 'stir': case 'stirauto': case 'helper': beast(); if (e.sunk !== undefined) g.roads = to.roads; if (e.swap) tiles(...e.swap); break;
    case 'drove': beast(); if (P) { P.hunts = to.players[e.p].hunts; P.bonus = to.players[e.p].bonus; } break;
    case 'guard': case 'raid': g.raid = to.raid; if (e.now !== undefined) g.ruin = e.now; g.players.forEach((X, p) => { X.bonus = to.players[p].bonus; }); break;
    case 'bids': case 'perk': if (P) P.bonus = to.players[e.p]?.bonus ?? P.bonus; if (e.k === 'bids' && e.win >= 0) g.players[e.win] = { ...g.players[e.win], bonus: to.players[e.win].bonus, free: to.players[e.win].free, nc: to.players[e.win].nc }; break;
    case 'card': tiles(e.tile, ...(e.tiles ?? [])); g.usedCard = to.usedCard; break;
    case 'pact': case 'pactend': case 'betray': g.pacts = to.pacts; break;
  }
  return g;
}
