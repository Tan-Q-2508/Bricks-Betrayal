// Turns every event into words: what happened, and what it means for the person reading.
import { ownersAt } from '../engine/game';
import { ACTS, BEASTS, BUILD_TEXT, CARDS, PACTS, RN, TITLES, TNAME, AMBITIONS, sum } from '../engine/defs';
import { FIRSTS, HONOURS, LAWS, LOTS, PERKS } from '../engine/mods';
import { mapById } from '../engine/maps';
import type { GEvent, Hand } from '../engine/types';
import type { View } from './store';

export interface Say { t: string; x?: string; y?: string; tone?: 'bad' | 'good' | 'gold' | 'calm'; ic: string; who?: number }
export const list = (h: Hand | undefined) => (h ?? []).map((n, i) => (n ? `${n} ${RN[i]}` : '')).filter(Boolean).join(', ') || 'nothing';
export const names = (l: string[], a = l.map((x, i) => (i && x === 'You' ? 'you' : x))) => (a.length < 2 ? a.join('') : a.length > 4 ? `${a.length} players` : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const s = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const NAMED = new Set(['Lady Midday', 'Garuda', 'Airavata', 'Cacus', 'Charybdis', 'Pegasus']), MANY = new Set(['Bandits', 'Pirates', 'Dolphins', 'Lemures', 'Lares']);
/** A creature's name inside a sentence: "the Kraken", "the wolf pack", "Lady Midday". */
export function beast(k: string, first = false) { const n = BEASTS[k].name.replace(/^The /, ''), low = / [a-z]/.test(n) || ['Bandits', 'Pirates', 'Dolphins'].includes(n) ? n[0].toLowerCase() + n.slice(1) : n, x = NAMED.has(n) ? n : `the ${low}`; return first ? x[0].toUpperCase() + x.slice(1) : x; }
/** Kinds of land inside a sentence: "all Quarries", "a Quarry". */
export const PLURAL: Record<string, string> = { W: 'Wildwoods', C: 'Clay Banks', S: 'Quarries', G: 'Grain Terraces', F: 'Fishing Shoals', M: 'Hunting Moors', U: 'Old Ruins' };
const landA = (t: string) => (/s$/.test(TNAME[t]) || ['O', 'I'].includes(t) ? TNAME[t] : `${/^[AEIOU]/.test(TNAME[t]) ? 'an' : 'a'} ${TNAME[t]}`);
const HOW: Record<string, string> = { peak: 'a mountain rose', plain: 'fields turned rich', shoal: 'fish moved in', volcano: 'a volcano broke through', clay: 'a hillside slid into clay', slide: 'a Quarry was buried', gone: '', rise: '' };

/** What a hunter carries home: the creature's own hoard first, then what came from the Cairn. */
function took(e: GEvent, who: string) { const own = BEASTS[e.c].fx === 'hoard' ? 2 : 0, c = (e.got as Hand).map((n, i) => (i === 6 ? n - own : n)); const l = [own ? `${own} Glimmer from its hoard` : '', sum(c) ? `${list(c)} from the Cairn` : ''].filter(Boolean); return l.length ? `${who} took ${l.join(' and ')}.` : ''; }

export function say(e: GEvent, g: View, me: number): Say | null {
  const N = (p: number) => (p === me ? 'You' : (g.players[p]?.name ?? 'Someone')), n = (p: number) => (p === me ? 'you' : (g.players[p]?.name ?? 'someone')), of = (p: number) => (p === me ? 'your' : `${g.players[p]?.name}'s`), Of = (p: number) => (p === me ? 'Your' : `${g.players[p]?.name}'s`);
  const got = e.got as any, mine = got && !Array.isArray(got) ? (got[me] as Hand | undefined) : undefined, hit = (e.hit as number[] | undefined)?.includes(me), back = e.back?.[me], backs = [back ? `You get ${s(back, 'trail')} back to build again for free.` : '', e.ports ? `${e.ports > 1 ? `${e.ports} harbours` : 'A harbour'} moved to the new shore.` : ''].filter(Boolean).join(' ');
  const others = (o: Record<number, any>) => names(Object.keys(o).map(Number).filter((p) => p !== me).map((p) => N(p)));
  const land = (l: any[] | undefined) => { const c: Record<string, number> = {}; for (const x of l ?? []) if (HOW[x.how]) c[x.how] = (c[x.how] ?? 0) + 1; const w = Object.keys(c).map((k) => HOW[k]); return w.length ? names(w).replace(/^./, (x) => x.toUpperCase()) + '.' : ''; };
  switch (e.k) {
    case 'start': { const m = mapById(e.map)!; return { t: m.name, x: m.blurb, ic: 'map', tone: 'gold' }; }
    case 'flip': return { t: 'The land is revealed', x: 'Everyone is down. This is what you all landed on.', y: me >= 0 ? `You start with ${list(mine)}.` : '', ic: 'map', tone: 'gold' };
    case 'landed': return { t: 'Everyone has landed', y: me >= 0 ? `You start with ${list(mine)}.` : '', ic: 'camp' };
    case 'round': return { t: `Round ${e.n}`, ic: 'sun' };
    case 'half': return { t: 'The sky turns', x: 'Halfway through the round.', ic: 'sun' };
    case 'turn': return { t: e.p === me ? 'Your turn' : `${of(e.p)[0].toUpperCase()}${of(e.p).slice(1)} turn`, y: e.p === me ? 'Roll the dice when you are ready.' : '', ic: 'dice', who: e.p, tone: e.p === me ? 'gold' : undefined };
    case 'roll': { const o = Object.keys(e.got).map(Number).filter((p) => p !== me); return { t: `${e.grit ? `${Of(e.p)} Grit rolls` : e.forced ? `${N(e.p)} chose` : `${N(e.p)} rolled`} ${e.n}`, x: e.n === 7 ? 'Nobody collects. A creature is about to move.' : o.length ? `${names(o.map((p) => `${N(p)} (${sum(e.got[p])})`))} ${o.length > 1 ? 'collect' : 'collects'}.` : mine ? '' : 'Nobody collects.', y: e.n === 7 || me < 0 ? '' : mine ? `You collect ${list(mine)}.` : `Nothing for you${g.set.grit ? ', so you gain 1 Grit' : ''}.`, ic: 'dice', who: e.p, tone: mine ? 'good' : undefined }; }
    case 'act': { const a = ACTS[e.act]; const lost = e.lost?.[me]; return { t: a.name, x: a.text, y: me < 0 ? '' : lost ? `You lose ${s(lost, 'food')}.`.replace('foods', 'food') : mine ? `You take ${list(mine)}.` : a.good ? '' : ['badblood', 'storm', 'blizzard', 'sickness'].includes(e.act) ? '' : hit ? `It hits your land. Your settlements there collect nothing.` : 'Your land is untouched.', ic: a.good ? 'star' : 'bolt', tone: a.good ? 'good' : 'bad' }; }
    case 'quiet': return { t: 'The sky stays quiet', ic: 'sun', tone: 'calm' };
    case 'spread': return { t: 'The fire spreads', y: hit ? 'It has reached your land.' : '', ic: 'bolt', tone: 'bad' };
    case 'erupt': return { t: 'The volcano erupts', x: 'Ash buries the tiles beside it. The soil will be richer afterwards.', y: hit ? 'Your land is under it.' : '', ic: 'bolt', tone: 'bad' };
    case 'cavein': return { t: 'A cave-in', x: 'The tile pays nothing until someone beside it pays 1 Stone to clear it.', y: hit ? 'Your land is hit.' : '', ic: 'bolt', tone: 'bad' };
    case 'ice': return { t: 'The ice breaks', x: 'One stretch of sea ice is gone for good.', y: backs, ic: 'bolt', tone: 'bad' };
    case 'karma': return { t: 'What goes around', x: `A double: ${names(Object.keys(e.got).map((p) => n(+p)))} each take 1 card.`.replace(/^A double: (\S+) each take/, 'A double: $1 took'), y: mine ? `You take ${list(mine)}.` : '', ic: 'star', tone: 'good' };
    case 'heart': return { t: 'The heart beats', x: 'Everyone beside Old Ruins takes 1 Glimmer.', y: e.ps.includes(me) ? 'That includes you.' : '', ic: 'star', tone: 'good' };
    case 'tithe': return { t: `${N(e.p)} paid ${s(e.n, 'card')} to the Cairn`, ic: 'cards', who: e.p };
    case 'tide': return e.t === 'high' ? { t: 'High tide', x: 'Tidal tiles pay nothing for two rounds.', ic: 'wave' } : { t: 'Low tide', x: 'Tidal tiles pay one extra for two rounds.', ic: 'wave' };
    case 'night': return { t: 'Night falls', x: 'Creatures move on their own. Old Ruins pay one extra.', ic: 'moon' };
    case 'wind': return e.w > 0 ? { t: 'Tailwind', x: 'Boat lanes cost only 1 Timber this round.', ic: 'lane' } : { t: 'Headwind', x: 'Boat lanes cost 1 more food this round.', ic: 'lane' };
    case 'favour': return { t: `${PLURAL[e.t]} are favoured`, x: 'They pay one extra this round.', ic: 'star', tone: 'good' };
    case 'market': return { t: `${RN[e.res]} is in demand`, x: 'The bank takes it at 2 for 1 this round.', ic: 'trade' };
    case 'season': return { t: ['Winter', 'Spring', 'Summer', 'Autumn'][e.s], x: ['Grain pays nothing this round.', 'Venison pays one extra this round.', 'Grain pays one extra this round.', 'Timber pays one extra this round.'][e.s], ic: 'sun' };
    case 'river': return { t: 'The river bursts', x: 'Its tiles pay nothing this round and one extra the next.', ic: 'wave', tone: 'bad' };
    case 'churn': return e.good ? { t: 'The sea gives a gift', x: 'Everyone on the coast takes 1 Glimmer.', y: e.ps.includes(me) ? 'That includes you.' : '', ic: 'star', tone: 'good' } : { t: 'The sea turns to poison', x: 'No Fish this round.', ic: 'bolt', tone: 'bad' };
    case 'capital': return { t: 'All roads lead here', x: `${names(Object.keys(e.got).map((p) => N(+p)))} ${Object.keys(e.got).length > 1 ? 'each ' : ''}took 1 card from the landmark.`, y: mine ? `You take ${list(mine)}.` : '', ic: 'trail', tone: mine ? 'good' : undefined };
    case 'helper': return e.got ? { t: `${beast(e.c, true)} brought gifts`, x: `${names(Object.keys(e.got).map((p) => N(+p)))} ${Object.keys(e.got).length > 1 ? 'each ' : ''}took 1 card.`, y: mine ? `You take ${list(mine)}.` : '', ic: 'paw', tone: 'good' } : { t: `${beast(e.c, true)} moved on`, ic: 'paw', ...(ownersAt(g as any, e.tile).includes(me) ? { y: 'Helping you now.', tone: 'good' } : ownersAt(g as any, e.from).includes(me) ? { y: 'No longer helping you.' } : {}) };
    case 'wake': { const cs = e.cs as string[], many = (l: string[]) => l.length > 1 || MANY.has(BEASTS[l[0]].name), who = (l: string[]) => names(l.map((k, i) => beast(k, !i))), near = cs.filter((k) => { const c = g.creatures.find((x) => x.k === k); return !!c && ownersAt(g as any, c.tile).includes(me); }); return { t: `${who(cs)} ${many(cs) ? 'are' : 'is'} awake`, x: g.law === 'quiet' ? 'The law keeps creatures still for now.' : cs.length > 1 ? 'Each one causes trouble where it stands. Tap a creature to see what it does.' : BEASTS[cs[0]].text, y: near.length ? `${who(near)} ${many(near) ? 'are' : 'is'} on your land.` : '', ic: 'paw', tone: 'bad' }; }
    case 'stirauto': return { t: `${beast(e.c, true)} ${MANY.has(BEASTS[e.c].name) ? 'are' : 'is'} on the move`, x: BEASTS[e.c].text, y: e.lost?.[me] ? 'It cost you 1 card.' : e.sunk === me ? 'Your boat lane sank. You can build it again for free.' : '', ic: 'paw', tone: 'bad' };
    case 'stir': return { t: `${N(e.p)} sent ${beast(e.c)}`, x: BEASTS[e.c].text, y: [e.victim === me ? (e.stolen ? `${N(e.p)} takes 1 of your cards.` : `${N(e.p)} looks through your cards and takes one.`) : e.stolen && e.p !== me ? `${N(e.p)} takes 1 card from ${n(e.victim)}.` : '', e.lost?.[me] ? 'It ate 1 of your cards.' : '', e.sunk === me ? 'Your boat lane sank. You can build it again for free.' : '', e.poach !== undefined && e.p === me ? `You poached 1 ${RN[e.poach]}.` : ''].filter(Boolean).join(' '), ic: 'paw', who: e.p, tone: 'bad' };
    case 'took': return e.res === undefined || e.res < 0 ? null : e.p === me ? { t: `You took 1 ${RN[e.res]} from ${n(e.from)}`, ic: 'cards', tone: 'good' } : { t: `${N(e.p)} took 1 ${RN[e.res]} from you`, ic: 'cards', tone: 'bad' };
    case 'peeked': return e.p === me || e.from === me ? null : { t: `${N(e.p)} took 1 card from ${n(e.from)}`, ic: 'cards', who: e.p };
    case 'driftwarn': return { t: 'The ground is cracking', x: 'Something will move along the glowing line at the start of next round. Nobody knows what.', ic: 'bolt', tone: 'bad' };
    case 'drift': return { t: e.n > 1 ? 'The land breaks away and drifts far' : 'The land breaks away', x: land(e.land) || 'Everything on it moved too.', y: backs, ic: 'map', tone: 'bad' };
    case 'collide': return { t: 'Two lands collide', x: land(e.land), y: hit ? 'Your settlements rode up with the land. They are safe, and the new ground pays one extra for two rounds.' : 'The new ground pays one extra for two rounds.', ic: 'map', tone: 'bad' };
    case 'spin': return { t: 'The land turns around', x: `It swung ${e.n === 3 ? 'half way round' : 'round'}, and everything on it went along. ${land(e.land)}`.trim(), y: backs, ic: 'map', tone: 'bad' };
    case 'uplift': return { t: 'The sea floor rises', x: `${e.land.length === 1 ? 'One new tile' : `${e.land.length} new tiles`} of land came up. Trails can cross them.`, ic: 'map', tone: 'good' };
    case 'inlet': return { t: 'The sea breaks in', x: `${e.land.length === 1 ? 'One empty tile' : `${e.land.length} empty tiles`} sank for good.`, y: backs, ic: 'wave', tone: 'bad' };
    case 'turtle': return { t: 'The islands swim', x: 'Everything on them went along.', y: backs, ic: 'wave' };
    case 'sink': return { t: 'The coast slips under', x: 'One empty tile is gone.', y: backs, ic: 'wave', tone: 'bad' };
    case 'rise': return { t: 'New land rises', x: `${TNAME[e.t]}, on ${e.n}.`, ic: 'map', tone: 'good' };
    case 'bloom': return { t: 'The desert blooms', x: `Barrens turned into ${landA(e.t)}, on ${e.n}.`, ic: 'map', tone: 'good' };
    case 'restore': return { t: `The sinkhole closed`, x: `It came back as ${landA(e.t)}.`, ic: 'map' };
    case 'reveal': return { t: `${N(e.p)} found ${landA(e.t)}`, x: e.res >= 0 ? `${N(e.p)} took 1 ${RN[e.res]}.` : '', ic: 'eye', who: e.p };
    case 'build': return { t: `${N(e.p)} built a ${BUILD_TEXT[e.what].name.toLowerCase()}`, ic: e.what, who: e.p };
    case 'bank': return { t: `${N(e.p)} swapped ${list(e.give)} for ${list(e.get)}`, x: e.fox ? 'With a helper beside the settlement.' : 'With the bank.', ic: 'trade', who: e.p };
    case 'brace': return { t: `${N(e.p)} braced a settlement`, x: 'Disasters pass it by until the end of next round.', ic: 'shield', who: e.p };
    case 'drove': return { t: `${N(e.p)} drove off ${beast(e.c)}`, x: [e.renown ? '1 renown.' : 'No renown: hunts give 2 at most.', took(e, N(e.p))].filter(Boolean).join(' '), ic: 'paw', who: e.p, tone: 'good' };
    case 'grit': return { t: `${N(e.p)} spent 3 Grit on ${list(e.got)}`, ic: 'fist', who: e.p };
    case 'clear': return { t: `${N(e.p)} cleared the rocks`, x: 'The tile pays again.', ic: 'town', who: e.p, tone: 'good' };
    case 'trade': return { t: `${N(e.a)} traded with ${n(e.b)}`, x: `${N(e.a)} gave ${list(e.give)} for ${list(e.want)}.`, ic: 'trade', who: e.a, tone: e.a === me || e.b === me ? 'good' : undefined };
    case 'gift': return e.why === 'ally' ? { t: `${N(e.from)} gave ${n(e.p)} ${s(e.n, 'card')}`, ic: 'trade', who: e.from } : { t: `${N(e.p)} collected the first cards`, x: `${list(e.got)}.`, ic: 'cards', who: e.p };
    case 'well': return { t: `${N(e.p)} made an offering at the Well`, ic: 'well', who: e.p };
    case 'calm': return { t: `${N(e.p)} calmed the island`, x: `Ruin falls to ${e.now}.`, ic: 'well', who: e.p, tone: 'good' };
    case 'card': { const c = CARDS[e.c], who = e.p < 0 ? 'Someone' : N(e.p); return { t: `${who} played ${c.name}`, x: c.text, y: e.to === me ? (e.c === 'flag' ? 'You lost 1 card, and nobody saw who took it.' : 'It was aimed at you.') : e.from?.includes(me) ? 'It took 1 of your cards.' : e.hit?.includes(me) ? 'Your land is shut until the end of this round.' : mine && e.p !== me ? `You take ${list(mine)}.` : '', ic: 'cards', who: e.p, tone: e.to === me || e.from?.includes(me) || e.hit?.includes(me) ? 'bad' : undefined }; }
    case 'pact': return { t: `${N(e.a)} and ${n(e.b)} made a pact`, x: `${PACTS[e.pact].name}: ${PACTS[e.pact].text}`, ic: 'pact', who: e.a };
    case 'pactend': return { t: `${N(e.a)} and ${n(e.b)} kept their word`, x: `${PACTS[e.pact].name} has ended.`, ic: 'pact', who: e.a, tone: 'good' };
    case 'betray': return { t: `${N(e.p)} betrayed ${n(e.to)}`, x: e.forced ? 'The loan was never paid back.' : e.clean ? 'A Turncoat card: no grudge this time.' : `The ${PACTS[e.pact].name.toLowerCase()} pact is broken. ${N(e.to)} ${e.to === me ? 'hold' : 'holds'} a grudge now.`, ic: 'knife', who: e.p, tone: 'bad' };
    case 'grudge': return { t: `${N(e.p)} settled a grudge with ${n(e.to)}`, x: e.how === 'steal' ? `${N(e.p)} took 1 card.` : `${N(e.to)} can't trade until the end of next round.`, ic: 'knife', who: e.p, tone: e.to === me ? 'bad' : undefined };
    case 'title': return { t: `${N(e.p)} ${e.p === me ? 'are' : 'is'} now ${TITLES[e.t].name}`, x: `${TITLES[e.t].text}. Worth 2 renown${e.was >= 0 ? `, taken from ${n(e.was)}` : ''}.`, ic: 'crown', who: e.p, tone: 'gold' };
    case 'ambition': return { t: `Ambition reached: ${AMBITIONS[e.a].name}`, x: 'Worth 2 renown. Nobody else knows yet.', ic: 'star', tone: 'gold' };
    case 'treasure': return { t: `${N(e.p)} found the treasure`, x: `${list(e.got)}.`, ic: 'star', who: e.p, tone: 'gold' };
    case 'ruin': return { t: `Ruin rises to ${e.now} of ${g.ruinMax}`, ic: 'bolt', tone: 'bad' };
    case 'accuse': return { t: `${N(e.p)} accused ${n(e.who)}`, x: 'Everyone else votes now.', ic: 'eye', who: e.p, tone: 'bad' };
    case 'verdict': return e.right ? { t: `${N(e.who)} ${e.who === me ? 'were' : 'was'} the Betrayer`, x: `${e.yes} to ${e.no}. Ruin falls by 3.`, ic: 'eye', tone: 'good' } : e.pass ? { t: `${N(e.who)} ${e.who === me ? 'were' : 'was'} innocent`, x: `${e.yes} to ${e.no}. Ruin rises by 2.`, ic: 'eye', tone: 'bad' } : { t: 'The vote failed', x: `${e.yes} to ${e.no}.`, ic: 'eye' };
    case 'final': return { t: 'The final round', x: `${N(e.p)} reached the target. Everyone still to play gets one more turn.`, ic: 'crown', who: e.p, tone: 'gold' };
    case 'over': return { t: e.reason === 'ruin' ? 'The island is lost' : e.reason === 'saved' ? 'The island is saved' : `${names((e.winner as number[]).map(N))} won`, ic: 'crown', tone: 'gold' };
    case 'notice': return { t: e.text, ic: 'map' };
    case 'fates': return { t: `${N(e.p)} rolled two fates`, x: e.p === me ? 'Pick the pair you want.' : `${N(e.p)} picks one of them.`, ic: 'dice', who: e.p };
    case 'again': return { t: `A double: ${n(e.p)} ${e.p === me ? 'roll' : 'rolls'} again`, ic: 'dice', who: e.p, tone: 'good' };
    case 'perk': return { t: `${N(e.p)} chose ${PERKS[e.x].name}`, x: PERKS[e.x].text, ic: 'star', who: e.p };
    case 'bonus': return { t: `${N(e.p)} took ${list(e.got)}`, x: e.why === 'share' ? 'Share Alike: for whoever holds the fewest cards.' : e.why === 'gleaner' ? 'Gleaner: a card for a roll that paid nothing.' : e.why === 'honey' ? 'Honeytongue: a card for the first trade of the round.' : PERKS[e.why]?.name ?? '', ic: 'star', who: e.p };
    case 'law': return { t: `New law: ${LAWS[e.l].name}`, x: LAWS[e.l].text, y: e.by === 'vote' ? `${e.n[0]} to ${e.n[1]} ${e.tie >= 0 ? `, and the tie went ${of(e.tie)} way` : 'votes'}.`.replace(' ,', ',') : '', ic: 'scales', tone: 'gold' };
    case 'bids': { const l = LOTS[e.lot], b = Object.entries(e.n as Record<string, number>).filter((x) => x[1]).sort((a, c) => c[1] - a[1]).map(([p, k]) => `${N(+p)} ${k}`).join(', '); return { t: e.win < 0 ? 'Nobody wins the bid' : `${N(e.win)} won ${l.name.toLowerCase()}`, x: `${l.text}. ${b ? `${e.win < 0 ? 'Every bid was matched' : 'Bids'}: ${b}.` : 'Nobody bid.'}`, y: e.win === me ? `You paid ${list(e.pay)}${e.got ? ` and got ${list(e.got)}` : ''}.` : e.n[me] ? 'You keep the cards you bid.' : '', ic: 'scales', who: e.win, tone: e.win === me ? 'good' : undefined }; }
    case 'crown': return { t: `${N(e.p)} ${e.p === me ? 'wear' : 'wears'} the Heavy Crown`, x: 'The leader needs 1 more renown to win and pays the bank 1 more card.', ic: 'crown', who: e.p, tone: 'gold' };
    case 'first': return { t: `${FIRSTS[e.f]}: ${n(e.p)}`, x: 'Worth 1 renown.', ic: 'star', who: e.p, tone: 'gold' };
    case 'honour': return e.p < 0 ? { t: HONOURS[e.h].name, x: `${HONOURS[e.h].text}. Nobody earned it.`, ic: 'crown' } : { t: `${HONOURS[e.h].name}: ${n(e.p)}`, x: `${HONOURS[e.h].text}. Worth 2 renown.`, ic: 'crown', who: e.p, tone: 'gold' };
    case 'swapn': return { t: 'Two numbers traded places', x: e.n ? `The ${e.n[0]} and the ${e.n[1]} swapped tiles.` : '', ic: 'dice' };
    case 'doom': return { t: 'The Last Days have begun', x: 'A disaster every round from now on, and the coast is sinking. Finish what you started.', ic: 'bolt', tone: 'bad' };
    case 'guard': return { t: `${N(e.p)} posted a guard`, x: `${s(e.n, 'guard')} so far.`, ic: 'shield', who: e.p };
    case 'raid': return e.held ? { t: 'The raiders are beaten back', x: `${e.total} guards against ${e.s}. ${e.top.length === 1 ? `${N(e.top[0])} defended best: 1 renown.` : `${names([...e.top].sort((a: number, b: number) => +(b === me) - +(a === me)).map((p: number, i: number) => (i ? n(p) : N(p))))} defended best: 1 Glimmer each.`}`, ic: 'shield', tone: 'good' } : { t: 'The raiders break through', x: `Only ${s(e.total, 'guard')} against ${e.s}. Whoever posted the fewest lost half their cards.`, y: e.lost[me] !== undefined ? `You lost ${s(e.lost[me], 'card')}.` : me >= 0 ? 'Your cards are safe.' : '', ic: 'shield', tone: 'bad' };
    case 'beacon': return { t: e.n === 3 ? `${Of(e.p)} lighthouse is lit` : `${N(e.p)} ${e.n === 1 ? 'laid the footing of a lighthouse' : 'raised the lighthouse tower'}`, x: `1 renown${e.won ? ', and 2 more for being the first' : ''}.`, ic: 'beacon', who: e.p, tone: 'gold' };
    default: return null;
  }
  void others;
}
/** Events worth stopping for. The rest are shown as a single line. */
export const BIG = new Set(['start', 'flip', 'act', 'erupt', 'cavein', 'ice', 'river', 'drift', 'collide', 'spin', 'uplift', 'inlet', 'driftwarn', 'turtle', 'sink', 'rise', 'bloom', 'churn', 'night', 'stir', 'drove', 'raid', 'doom', 'law', 'bids', 'crown', 'honour', 'final', 'title', 'betray', 'verdict', 'accuse', 'card', 'trade', 'pact', 'grudge', 'treasure', 'first', 'beacon', 'roll', 'ambition', 'took', 'stirauto', 'wake', 'landed', 'tide']);
