// Everything a player can do: sends the move, says why when it isn't allowed, and runs the "tap a spot on the map" modes.
import * as G from '../engine/game';
import { BUILD_TEXT, COLORS, RN, TRES, FOODS, MATS, sum, type Cost } from '../engine/defs';
import { BEACON } from '../engine/mods';
import type { Hand, Intent } from '../engine/types';
import { board, onIdle } from './director';
import { doing, send } from './net';
import { play } from './sound';
import { S, bump, set, setOpt, toast, type View } from './store';

export const E = (g: View) => g as unknown as import('../engine/types').Game; // the client's view has the shape the rules expect
const flying = new Set<string>(); // the same move is never sent twice at once
export async function act(i: Intent): Promise<boolean> { const k = JSON.stringify(i); if (flying.has(k)) return false; flying.add(k); const err = await send({ t: 'act', i }).finally(() => flying.delete(k)); if (err) { toast(err, true); play('no'); } return !err; }
export async function room(m: Record<string, unknown>): Promise<boolean> { const err = await send({ t: 'lobby', ...m }); if (err) { toast(err, true); play('no'); } return !err; }

/* ------------------------------------------------------------------ choosing a spot on the map */
export interface Spot { k: string; t: 'v' | 'e' | 't'; title: string; hint?: string; go?: string; spots: () => string[]; info?: (id: string) => string; piece?: 'camp' | 'town' | 'hold' | 'trail' | 'lane'; done: (id: string) => unknown; cancel?: () => void; alt?: { label: string; run: () => void }; must?: boolean; tell?: string }
let spot: Spot | null = null, shown = '';
export const spotNow = () => spot;
export function choose(x: Spot | null) {
  const b = board(); spot = x; shown = ''; b?.ghost(''); if (!x) { b?.setMarks([], null); doing(''); if (S.mode) set({ mode: null }); return; }
  doing(x.tell ?? x.k); set({ sheet: '', arg: null, mode: { k: 'spot', sel: '', title: x.title, hint: x.hint ?? '', go: x.go ?? 'Build here', pick: tap, info: x.info } }); marks();
}
export function marks() {
  const b = board(); if (!spot || !b || !S.mode) return; const ids = spot.spots(), key = ids.join(); if (key === shown) return; shown = key;
  if (!ids.length) { const m = spot; if (!m.must) { choose(null); toast('There is no spot left for that.'); } return; }
  b.setMarks(ids.map((id) => ({ k: spot!.t, id })), (m, at) => tap(m.id, at), spot.t === 't' ? '#fff3b0' : '#ffffff'); if (S.mode.sel && ids.includes(S.mode.sel)) b.select(S.mode.sel); else if (S.mode.sel) { b.ghost(''); set({ mode: { ...S.mode, sel: '' } }); }
}
let picked = 0;
function tap(id: string, at = performance.now()) {
  if (!spot || !S.mode) return; if (S.mode.sel === id) { if (at - picked > 420) void confirm(); return; } picked = performance.now(); // a hasty double tap must not build anything
  play('pick'); const b = board(), P = S.live?.players[S.me]; b?.select(id); if (spot.piece && P) b?.ghost(spot.piece, id, COLORS[P.color], S.me); set({ mode: { ...S.mode, sel: id } });
}
export async function confirm() { const m = spot, id = S.mode?.sel; if (!m || !id) return; choose(null); await m.done(id); }
export function cancelSpot() { const m = spot; if (!m || m.must) return; choose(null); m.cancel?.(); }

/* ------------------------------------------------------------------ words for places and prices */
/** What a corner would collect, in words. */
export function yields(g: View, v: string): string {
  const ts = G.tilesAt(E(g), v), l = ts.filter((t) => !t.fog && TRES[t.t] !== undefined && t.n).map((t) => `${RN[TRES[t.t]]} on ${t.n}`); if (ts.some((t) => t.fog || t.t === '?')) l.push(g.blind ? 'land nobody has seen yet' : 'hidden land');
  const h = g.harbours.find((x) => { const t = g.tiles.find((y) => y.id === x.tile); return !!t && [x.e, (x.e + 1) % 6].some((c) => G.vOf(E(g), { tile: t.id, c } as any) === v); }); if (h) l.push(h.res < 0 ? 'a 3 for 1 harbour' : `a 2 for 1 ${RN[h.res]} harbour`); return l.length ? `Collects ${l.join(', ')}.` : 'Nothing to collect here.';
}
/** What is still missing for a price, in words. Empty when it can be paid. */
export function missing(hand: Hand, c: Cost): string {
  const h = [...hand], out: string[] = [], most = (a: number[]) => a.reduce((b, i) => (h[i] > h[b] ? i : b), a[0]);
  for (const [i, n] of Object.entries(c.fix ?? {})) { const m = n! - Math.min(n!, h[+i]); h[+i] = Math.max(0, h[+i] - n!); if (m) out.push(`${m} ${RN[+i]}`); }
  let cs = 0; for (let k = 0; k < (c.cs ?? 0); k++) { const i = most([1, 2]); if (h[i]) h[i]--; else cs++; } if (cs) out.push(`${cs} Clay or Stone`);
  if (c.foods) { const f = FOODS.filter((i) => h[i] > 0).sort((a, b) => h[b] - h[a]).slice(0, c.foods); f.forEach((i) => h[i]--); if (f.length < c.foods) out.push(f.length ? '1 other kind of food' : `${c.foods} ${c.foods > 1 ? 'different foods' : 'food'}`); }
  let fd = 0; for (let k = 0; k < (c.food ?? 0); k++) { const i = most(FOODS); if (h[i]) h[i]--; else fd++; } if (fd) out.push(`${fd} food`);
  let mt = 0; for (let k = 0; k < (c.mat ?? 0); k++) { const i = most(MATS); if (h[i]) h[i]--; else mt++; } if (mt) out.push(`${mt} material${mt > 1 ? 's' : ''}`); return out.join(', ');
}
/** Can this player do things right now? */
export const myMove = (g: View | null) => !!g && S.me >= 0 && g.phase === 'main' && !S.playing && !S.room?.paused && G.canAct(E(g), S.me) && !g.pend.some((x) => x.p === S.me);

export interface Item { k: string; name: string; gives: string; cost: Cost; miss: string; why: string; free?: number; run: () => void }
/** Everything that can be built, with the price, what is missing and why it can't be placed. */
export function items(g: View): Item[] {
  const me = S.me, e = E(g), P = g.players[me], ok = myMove(g), out: Item[] = [], spots = (k: string) => (k === 'camp' ? G.legalCamps(e, me) : k === 'trail' || k === 'lane' ? G.legalEdges(e, me, k === 'lane') : G.legalUpgrades(e, me, k === 'town' ? 1 : 2));
  for (const k of ['trail', 'lane', 'camp', 'town', 'hold'] as const) {
    const c = G.costOf(e, me, k), free = (k === 'trail' || k === 'lane') && P.free > 0, miss = free ? '' : missing(P.hand, c), n = ok ? spots(k).length : 1;
    const why = n ? '' : k === 'camp' ? 'Your trails must reach a free corner first' : k === 'town' ? 'You have no camp left to grow' : k === 'hold' ? (G.mine(e, me).filter((b) => b.lv === 3).length >= G.holdMax(e) ? `No more than ${G.holdMax(e)} strongholds each` : 'You need a town first') : k === 'lane' ? (g.sky === 'storm' ? 'The storm stops all boats this round' : 'No open water next to you') : 'No free path next to you';
    out.push({ k, name: BUILD_TEXT[k].name, gives: BUILD_TEXT[k].gives, cost: c, miss, why, free: free ? P.free : undefined, run: () => build(k) });
  }
  out.push({ k: 'brace', name: 'Brace', gives: 'Disasters pass one settlement by until the end of next round', cost: { mat: 1 }, miss: missing(P.hand, { mat: 1 }), why: G.mine(e, me).some((b) => (b.brace ?? 0) < g.round + 1 && b.lv < 3) ? '' : 'Everything is braced already', run: brace });
  if (G.tw(e, 'beacon')) { const b = G.mine(e, me).find((x) => x.beacon), n = b?.beacon ?? 0; if (n < 3) out.push({ k: 'beacon', name: BEACON[n].name, gives: `Lighthouse, stage ${n + 1} of 3. 1 renown`, cost: BEACON[n].cost, miss: missing(P.hand, BEACON[n].cost), why: b || G.mine(e, me).some((x) => x.lv >= 2) ? '' : 'You need a town first', run: () => (b ? void act({ a: 'beacon', v: G.vOf(e, b) }) : choose({ k: 'beacon', t: 'v', title: 'Where will your lighthouse stand?', go: BEACON[0].name, spots: () => G.mine(E(S.live!), me).filter((x) => x.lv >= 2).map((x) => G.vOf(E(S.live!), x)), done: (v) => act({ a: 'beacon', v }) })) }); }
  if (g.raid) { const n = g.raid.guards[me] ?? 0; out.push({ k: 'shield', name: 'Post a guard', gives: `You have ${n} of 4. The raiders land in round ${g.raid.at}`, cost: G.GUARD, miss: missing(P.hand, G.GUARD), why: n >= 4 ? 'You already posted 4' : '', run: () => void act({ a: 'guard' }) }); }
  return out;
}
export function build(k: 'trail' | 'lane' | 'camp' | 'town' | 'hold') {
  const me = S.me, L = () => E(S.live!), nm = BUILD_TEXT[k].name.toLowerCase(), t = k === 'trail' || k === 'lane' ? 'e' : 'v';
  const price = (id: string) => { const g = S.live!, c = G.costOf(E(g), me, k, id); if ((k === 'trail' || k === 'lane') && g.players[me].free > 0) return 'This one is free.'; const m = missing(g.players[me].hand, c); return m ? `It costs more here. You still need ${m}.` : ''; };
  choose({ k, t, title: k === 'camp' ? 'Where should the camp go?' : k === 'town' || k === 'hold' ? `Which ${k === 'town' ? 'camp becomes a town' : 'town becomes a stronghold'}?` : `Where should the ${nm} go?`, hint: 'Tap a spot, then tap it again to build.', go: `Build ${nm}`, piece: k, spots: () => (k === 'camp' ? G.legalCamps(L(), me) : t === 'e' ? G.legalEdges(L(), me, k === 'lane') : G.legalUpgrades(L(), me, k === 'town' ? 1 : 2)), info: (id) => [t === 'v' ? yields(S.live!, id) : '', price(id)].filter(Boolean).join(' '), done: async (id) => { if ((await act(t === 'v' ? { a: k, v: id } : { a: k, e: id })) && (k === 'trail' || k === 'lane') && (S.live?.players[me].free ?? 0) > 0) setTimeout(() => { if (!spot && myMove(S.live)) build(k); }, 700); } });
}
function brace() { choose({ k: 'brace', t: 'v', title: 'Which settlement do you want to brace?', hint: 'Disasters pass it by until the end of next round.', go: 'Brace it', spots: () => { const g = S.live!; return G.mine(E(g), S.me).filter((b) => b.lv < 3 && (b.brace ?? 0) < g.round + 1).map((b) => G.vOf(E(g), b)); }, info: (v) => yields(S.live!, v), done: (v) => act({ a: 'brace', v }) }); }

/* ------------------------------------------------------------------ what starts by itself */
/** Said once on each device, when there is time to try it: the first time somebody chooses a place. */
function mapHint() { if (S.opts.moved) return; setOpt({ moved: true }); setTimeout(() => toast(`${matchMedia('(pointer: coarse)').matches ? 'Pinch' : 'Scroll'} to look closer. Drag to move the map.`, false, 7000), 900); }
/** Placing the first camps, and leaving a spot mode when it no longer applies. */
export function auto() {
  if (spot && !S.mode) { spot = null; shown = ''; board()?.setMarks([], null); } // closed from elsewhere, so it can open again
  const g = S.live, me = S.me; if (!g || S.screen !== 'game') { if (spot) choose(null); return; } if (S.playing || S.room?.paused) return; const e = E(g);
  if (g.phase === 'setup' && !g.pend.length && g.setup && G.setupPlayer(e) === me) { const first = g.setup.i < g.players.length; if (g.setup.step === 'camp') { if (spot?.k !== 'camp0') { play('turn'); choose({ k: 'camp0', tell: 'camp', t: 'v', must: true, title: `Place your ${first ? 'first' : 'second'} camp`, hint: g.blind ? 'Nobody knows what lies where. Pick a corner you like.' : first ? 'Pick a corner where different numbers meet. Red numbers come up most.' : 'You start with 1 card from each tile around this one.', go: 'Settle here', piece: G.tw(e, 'head') && !first ? 'town' : 'camp', spots: () => G.legalCamps(E(S.live!), me), info: (v) => yields(S.live!, v), done: (v) => act({ a: 'camp', v }) }); mapHint(); } else marks(); } else if (spot?.k !== 'trail0' && spot?.k !== 'lane0') first0('trail'); else marks(); return; }
  if (spot?.must) { choose(null); return; } if (spot) { if (spot.k === 'stir' ? !g.pend.some((x) => x.k === 'stir' && x.p === me) : !(G.canAct(e, me) && g.phase !== 'over') || g.pend.some((x) => x.p === me && x.k !== 'stir')) { if (!(spot.k === 'card' && g.phase === 'roll')) choose(null); } else marks(); }
}
function first0(k: 'trail' | 'lane') {
  const me = S.me, get = (b: boolean) => (S.live?.setup ? G.legalEdges(E(S.live), me, b, S.live.setup.last) : []); if (!get(k === 'lane').length) k = k === 'trail' ? 'lane' : 'trail'; const o = k === 'trail' ? 'lane' : 'trail';
  choose({ k: `${k}0`, tell: 'trail', t: 'e', must: true, title: k === 'trail' ? 'Now a trail beside it' : 'Now a boat lane beside it', hint: 'It points to where you want to grow next.', go: k === 'trail' ? 'Build trail' : 'Build boat lane', piece: k, spots: () => get(k === 'lane'), done: (e) => act({ a: k, e }), alt: get(o === 'lane').length ? { label: o === 'lane' ? 'Use a boat lane instead' : 'Use a trail instead', run: () => first0(o) } : undefined });
}
onIdle(auto);
export const total = sum; void bump;
