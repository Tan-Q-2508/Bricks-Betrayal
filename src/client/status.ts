// One line that always says whose turn it is, what stage they are at, and who everyone is waiting for.
import * as G from '../engine/game';
import { ACTS, BEASTS, RN, TNAME, sum } from '../engine/defs';
import { FIRSTS, LAWS } from '../engine/mods';
import { E } from './act';
import { names } from './say';
import { S, type View } from './store';

export interface Status { t: string; sub?: string; who: number; mine: boolean; wait: number[]; ends: number }
const DOING: Record<string, string> = { camp: 'choosing where to put a camp', town: 'choosing a camp to grow', hold: 'choosing a town to grow', trail: 'choosing where to put a trail', lane: 'choosing where to put a boat lane', brace: 'bracing a settlement', beacon: 'planning a lighthouse', trade: 'thinking about a trade', bank: 'swapping with the bank', well: 'at the Well', cards: 'looking at Well cards', card: 'playing a Well card', pacts: 'thinking about a pact', build: 'choosing what to build', hunt: 'eyeing a creature', stir: 'choosing where the creature goes' };
export function status(g: View): Status {
  const me = S.me, r = S.room!, e = E(g), N = (p: number) => (p === me ? 'you' : (g.players[p]?.name ?? '')), wait = G.waiting(e), mine = wait.includes(me), st = (t: string, sub = '', who = -1, ends = 0): Status => ({ t, sub, who, mine, wait, ends }); const many = (ps: number[], did: string) => `Waiting for ${names([...ps].sort((a, b) => Number(b === me) - Number(a === me)).map(N))} ${did}`;
  if (S.conn === 'retry') return st('Reconnecting…', 'Your seat is kept.'); if (r.paused) return st('Paused', r.host === S.name ? 'Press play in the menu to go on.' : `${r.host} can start the clock again.`);
  if (g.phase === 'over') return st('The game is over'); if (S.stage === 'round' || S.stage === 'half') return st(S.stage === 'half' ? `Halfway through round ${g.round}` : `Round ${g.round} begins`, S.then < 0 ? '' : S.then === me ? 'Then it is your turn.' : `Then it is ${N(S.then)}'s turn.`); if (S.stage === 'votes') return st('The votes are in'); if (S.stage === 'paid') return st(S.then === me ? 'You pay the tithe' : `${N(S.then)} pays the tithe`, 'A 7 costs a third of a hand that is too full.', S.then); const pend = g.pend, by = (k: string) => pend.filter((x) => x.k === k).map((x) => x.p), hint = (p: number) => { const d = S.doing[g.players[p]?.name]; return d && performance.now() - d.at < 30_000 ? (DOING[d.k] ?? '') : ''; };
  const pe = r.pendEnd, te = r.turnEnd;
  if (pend.length) {
    const p = by('perk'), l = by('law'), b = by('bid'), v = by('vote'), t = by('tithe'), s = pend.find((x) => x.k === 'stir'), w = by('wellpick'), k = pend.find((x) => x.k === 'peek') as any, f = by('fate');
    if (p.length) return p.includes(me) ? st('Choose a power', p.length > 1 ? 'Everyone is choosing at the same time.' : '', me, pe) : st(many(p, 'to choose a power'), '', -1, pe);
    if (l.length) return l.includes(me) ? st('Vote on a new law', '', me, pe) : st(many(l, 'to vote'), 'Two laws are up. The one with more votes holds.', -1, pe);
    if (b.length) return b.includes(me) ? st('Something washed ashore. Place your bid', '', me, pe) : st(many(b, 'to bid'), 'Bids stay secret until everyone is done.', -1, pe);
    if (v.length) return v.includes(me) ? st('Cast your vote', '', me, pe) : st(many(v, 'to vote'), '', -1, pe);
    if (t.length) return t.includes(me) ? st('You hold too many cards. Pay the tithe', '', me, pe) : st(many(t, 'to pay the tithe'), 'A 7 costs a third of a hand that is too full.', -1, pe);
    if (s) return S.stage === 'sent' ? st(s.p === me ? 'Your turn' : `${N(s.p)}'s turn`, '', s.p) : s.p === me ? st('Send a creature somewhere', '', me, pe) : st(`${N(s.p)} is choosing which creature to move`, hint(s.p) && 'They are looking at the map.', s.p, pe);
    if (w.length) return w.includes(me) ? st('Pick your Well card', '', me, pe) : st(`${N(w[0])} is picking a card from the Well`, '', w[0], pe);
    if (k) return k.p === me ? st(`Take a card from ${N(k.from)}`, '', me, pe) : st(`${N(k.p)} is looking through ${k.from === me ? 'your' : `${N(k.from)}'s`} cards`, '', k.p, pe);
    if (f.length) return f.includes(me) ? st('Choose one of your two rolls', '', me, pe) : st(`${N(f[0])} is choosing between two rolls`, '', f[0], pe);
  }
  if (g.phase === 'setup') { const p = G.setupPlayer(e), n = g.setup?.step === 'camp' ? 'a camp' : 'a trail'; return p === me ? st(`Your turn: place ${n}`, '', me, pe) : st(`${N(p)} is placing ${n}`, `Then ${next(g, me)}.`, p, pe); }
  if (G.isBlitz(e)) return st('Everyone builds at once', 'The dice roll again when the clock runs out.', -1, te);
  const p = g.turn, o = g.offers.find((x) => x.from === p); if (g.phase === 'roll') return p === me ? st('Your turn: roll the dice', '', me, te) : st(`${N(p)} is about to roll`, '', p, te);
  if (p === me) { const ans = o ? g.players.map((_, i) => i).filter((i) => i !== me && (o.to === null || o.to === i) && !o.ans[i]) : []; return st(o ? 'Your offer is out' : 'Your turn: build, trade or visit the Well', o ? (ans.length ? many(ans, 'to answer') : 'Everyone has answered.') : 'End your turn when you are done.', me, te); }
  if (G.partnerOf(e) === me) return st(`${N(p)}'s turn, and you may build too`, hint(p) && `${N(p)} is ${hint(p)}.`, p, te); const h = hint(p); return st(o ? `${N(p)} is offering a trade` : h ? `${N(p)} is ${h}` : `${N(p)} is planning a move`, '', p, te);
}
function next(g: View, me: number) { const s = g.setup!, l = s.order.slice(s.i + 1), i = l.indexOf(me); return i < 0 ? 'the game begins' : i === 0 ? 'it is your turn' : `${i} more before you`; }
export const beastName = (k: string) => BEASTS[k]?.name ?? k;

export interface Cond { k: string; ic: string; t: string; s?: string; h: string; x: string; tone?: 'bad' | 'good' | 'gold'; id?: string }
/** Everything special that is true right now, as small chips at the side. */
export function conditions(g: View): Cond[] {
  const e = E(g), o: Cond[] = [], R = g.round, tw = (k: string) => G.tw(e, k); if (g.phase === 'setup' || g.phase === 'over') return o;
  if (g.final >= 0) o.push({ k: 'final', ic: 'crown', t: 'Final round', h: 'Final round', x: `${g.players[g.final]?.name ?? 'Someone'} reached the target. The game ends when everyone has had their last turn.`, tone: 'gold' });
  if (g.warn) o.push({ k: 'warn', ic: 'bolt', t: 'The land is cracking', h: 'The land is cracking', x: 'When the next round begins, the land moves along the glowing crack. Nobody knows how. Settlements stay on their land, and trails that tear are given back for free.', tone: 'bad' });
  if (g.sky && ACTS[g.sky]) o.push({ k: 'sky', ic: ACTS[g.sky].good ? 'sun' : 'bolt', t: ACTS[g.sky].name, h: ACTS[g.sky].name, x: ACTS[g.sky].text, tone: ACTS[g.sky].good ? 'good' : 'bad' });
  if (g.sky === 'poison') o.push({ k: 'sky', ic: 'wave', t: 'Poisoned sea', h: 'Poisoned sea', x: 'No Fish this round.', tone: 'bad' });
  if (g.raid) { const n = sum(g.players.map((_, p) => g.raid!.guards[p] ?? 0)), s = G.raidStrength(e); o.push({ k: 'raid', id: 'raid', ic: 'shield', t: `Raiders in round ${g.raid.at}`, s: `${n} of ${s} guards`, h: 'Raiders', x: `They land when round ${g.raid.at} begins. Together you need ${s} guards. Too few, and whoever posted the fewest loses half their cards. Post guards from the Build menu.`, tone: n >= s ? 'good' : 'bad' }); }
  if (g.law && LAWS[g.law]) o.push({ k: 'law', ic: 'scales', t: LAWS[g.law].name, h: `${tw('council') ? 'The law' : 'Today\'s rule'}: ${LAWS[g.law].name}`, x: LAWS[g.law].text });
  if (g.tide) o.push({ k: 'tide', ic: 'wave', t: g.tide === 'low' ? 'Low tide' : 'High tide', h: g.tide === 'low' ? 'Low tide' : 'High tide', x: g.tide === 'low' ? 'Tiles at the shore pay 1 extra. The tide turns every two rounds.' : 'Tiles at the shore pay nothing. The tide turns every two rounds.', tone: g.tide === 'low' ? 'good' : 'bad' });
  if (g.isNight) o.push({ k: 'night', ic: 'moon', t: 'Night', h: 'Night', x: 'Creatures move by themselves, and Old Ruins pay double until morning.' });
  if (tw('wind') && g.wind) o.push({ k: 'wind', ic: 'lane', t: g.wind > 0 ? 'Tailwind' : 'Headwind', h: g.wind > 0 ? 'Tailwind' : 'Headwind', x: g.wind > 0 ? 'Boat lanes cost only 1 Timber this round.' : 'Boat lanes cost 1 more food this round.', tone: g.wind > 0 ? 'good' : 'bad' });
  if (tw('seasons')) { const s = R % 4; o.push({ k: 'season', ic: 'sun', t: ['Winter', 'Spring', 'Summer', 'Autumn'][s], h: ['Winter', 'Spring', 'Summer', 'Autumn'][s], x: ['Grain Terraces pay nothing this round.', 'Hunting Moors pay 1 extra Venison this round.', 'Grain Terraces pay 1 extra this round.', 'Wildwoods pay 1 extra Timber this round.'][s], tone: s ? 'good' : 'bad' }); }
  if (tw('favour') && TNAME[g.sign]) o.push({ k: 'favour', ic: 'star', t: `${TNAME[g.sign]} pays extra`, h: 'Lucky land', x: `Every ${TNAME[g.sign]} pays 1 extra card this round.`, tone: 'good' });
  if (tw('market') && g.oneToTwo.length) o.push({ k: 'market', ic: 'trade', t: `${RN[g.oneToTwo[0]]} 2 for 1`, h: 'Market day', x: `The bank gives you 1 card for just 2 ${RN[g.oneToTwo[0]]} this round.`, tone: 'good' });
  if (tw('firsts')) { const l = Object.keys(FIRSTS).filter((k) => !(k in g.firsts)); if (l.length) o.push({ k: 'firsts', ic: 'crown', t: `${l.length} firsts left`, h: 'Race for Firsts', x: `Still worth 1 renown each: ${l.map((k) => FIRSTS[k].toLowerCase()).join(', ')}.` }); }
  if (sum(g.cairn)) o.push({ k: 'cairn', id: 'bank', ic: 'cards', t: `Cairn: ${sum(g.cairn)}`, h: 'The Cairn', x: 'Cards that were paid as a tithe lie here. Whoever drives off a creature takes up to 2 of them.' });
  if (g.secrets) o.push({ k: 'secret', ic: 'eye', t: `${g.secrets} secret honours`, h: 'Hidden Honours', x: 'Awards worth 2 renown each. They are revealed at the very end, so nobody is out of the game yet.' });
  return o;
}
/** Why a tile pays nothing, in words. */
export const shutBy = (why: string) => ({ ash: 'volcanic ash', cavein: 'a cave-in', dirt: 'Grave Dirt', river: 'the flooded river', landslide: 'a landslide', sinkhole: 'a sinkhole' })[why] ?? (ACTS[why] ? `the ${ACTS[why].name.toLowerCase()}` : 'what happened here');
