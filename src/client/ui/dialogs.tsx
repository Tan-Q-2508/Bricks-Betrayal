// Choices the whole table is waiting for. Each can be folded away to look at the map first.
import { useState } from 'preact/hooks';
import * as G from '../../engine/game';
import { BEASTS, CARDS, RN, TNAME, none, sum } from '../../engine/defs';
import { LAWS, LOTS, PERKS } from '../../engine/mods';
import type { Hand, Pending } from '../../engine/types';
import { E, act, choose } from '../act';
import { face, famOf } from '../cards';
import { RCOL } from '../colors';
import { Icon } from '../icons';
import { play } from '../sound';
import { S, set, type View } from '../store';
import { beast } from '../say';
import { Btn, Crest, Pick, plural, useCalm } from './bits';

/** The choice this player still owes, if any. */
export function choiceFor(g: View): Pending | null { const me = S.me, l = g.pend.filter((x) => x.p === me); return l.find((x) => x.k !== 'stir' || (x as any).free || !g.pend.some((y) => y.k === 'tithe')) ?? null; }
let aim: { c: number; tile: number } | null = null;
export function Choice() {
  const g = S.live; if (!g || S.playing || S.mode || S.mini || S.room?.paused || g.phase === 'over') return null; const x = choiceFor(g); if (!x) { aim = null; return null; } const key = `${x.k}${g.round}.${g.turn}.${(x as any).from ?? ''}`;
  switch (x.k) { case 'tithe': return <Tithe key={key} g={g} n={x.n} />; case 'stir': return <Stir key={key} g={g} free={!!x.free} />; case 'wellpick': return <WellPick key={key} g={g} />; case 'vote': return <Vote key={key} g={g} />; case 'peek': return <Peek key={key} g={g} from={x.from} />; case 'perk': return <Perk key={key} g={g} />; case 'fate': return <Fate key={key} opts={x.opts} />; case 'law': return <Law key={key} g={g} opts={x.opts} />; case 'bid': return <Bid key={key} g={g} />; }
}
function Box({ t, x, children, foot, wide }: { t: string; x?: any; children?: any; foot?: any; wide?: boolean }) { return <section class={`choice box${wide ? ' wide' : ''}`} role="dialog" aria-label={t} onClickCapture={useCalm('box')}><header><div><h2>{t}</h2>{x && <p>{x}</p>}</div><Btn k="quiet" ic="eye" n="Look at the map" on={() => set({ mini: true })} /></header>{children}{foot && <footer class="rowb">{foot}</footer>}</section>; }
const Opt = ({ t, x, tag, on, ic }: { t: string; x: any; tag?: string; on: () => void; ic?: string }) => <button type="button" class="bigopt" onClick={() => { play('pick'); on(); }}>{tag && <em>{tag}</em>}{ic && <Icon n={ic} s={26} />}<b>{t}</b><span>{x}</span></button>;

function Tithe({ g, n }: { g: View; n: number }) {
  const h = g.players[S.me].hand, [v, setV] = useState<Hand>(none()), k = sum(v), auto = () => { const o = none(); for (let i = 0; i < n; i++) { let b = -1; h.forEach((c, r) => { const w = c - o[r] - (r === 6 ? 2.5 : 0); if (c > o[r] && (b < 0 || w > h[b] - o[b] - (b === 6 ? 2.5 : 0))) b = r; }); o[b]++; } setV(o); };
  return <Box t={`Pay the tithe: ${plural(n, 'card')}`} x={`A 7 was rolled and you hold ${sum(h)} cards. Your limit is ${G.handLimit(E(g), S.me)}. What you give goes to the Cairn.`} foot={<><Btn n="Choose for me" on={auto} />{k > 0 && <Btn k="quiet" n="Clear" on={() => setV(none())} />}<Btn k="main big" n={k === n ? `Give ${plural(n, 'card')}` : `${k} of ${n} chosen`} off={k !== n} on={() => act({ a: 'tithe', cards: v })} /></>}><Pick label="Cards to give" v={v} max={h} set={setV} full={k >= n} /></Box>;
}
const victims = (g: View, tile: number) => { const e = E(g), me = S.me, P = g.players[me]; return G.ownersAt(e, tile).filter((x) => x !== me && !(G.isTeams(e) && g.players[x].team === P.team) && !G.isIsland(e) && g.players[x].n > 0 && !G.safeFrom(e, me, x)); };
function Stir({ g, free }: { g: View; free: boolean }) {
  const e = E(g), l = G.legalStir(e, S.me, free), [vic, setVic] = useState(aim), send = (c: number, tile: number, victim?: number) => { aim = null; void act({ a: 'stir', c, tile, ...(victim === undefined ? {} : { victim }) }); };
  if (vic) { const vs = victims(g, vic.tile); return <Box t="Take a card from whom?" x="You take 1 card without seeing it." foot={<Btn n="Back" on={() => { aim = null; setVic(null); }} />}><div class="opts">{vs.map((q) => <button type="button" class="bigopt who" onClick={() => { play('pick'); send(vic.c, vic.tile, q); }}><Crest c={g.players[q].color} n={G.publicRenown(e, q)} s={40} /><b>{g.players[q].name}</b><span>{plural(g.players[q].n, 'card')}</span></button>)}</div></Box>; }
  const pick = (c: number) => { const b = BEASTS[g.creatures[c].k], tiles = l.find((x) => x.c === c)!.tiles; choose({ k: 'stir', t: 't', title: `Where should ${beast(g.creatures[c].k)} go?`, hint: b.text, go: 'Send it here', spots: () => tiles.map(String), info: (id) => { const t = g.tiles.find((y) => y.id === +id)!, vs = victims(g, +id), own = G.ownersAt(e, +id).filter((q) => q !== S.me); return `${TNAME[t.t]}${t.n ? `, ${t.n}` : ''}. ${vs.length ? `You take 1 card from ${vs.map((q) => g.players[q].name).join(' or ')}.` : own.length ? 'You can\'t take a card here.' : 'Nobody lives there.'}`; }, done: (id) => { const vs = victims(g, +id); if (vs.length > 1) { aim = { c, tile: +id }; set({ mini: false }); } else send(c, +id); }, cancel: () => set({ mini: false }) }); };
  return <Box t={free ? 'The whistle blows' : 'Send a creature somewhere'} x={free ? 'Any creature goes where you like, and you take 1 card from someone living there.' : 'A 7 wakes the creatures. Pick one, then pick where it goes. You take 1 card from someone living there.'}><div class="opts">{l.map(({ c }) => { const k = g.creatures[c], b = BEASTS[k.k], t = g.tiles.find((y) => y.id === k.tile); return <Opt t={b.name} tag={b.helper ? 'Helper' : undefined} ic="paw" x={<>{b.text}<small>Now at: {t ? TNAME[t.t] : 'sea'}{t?.n ? `, ${t.n}` : ''}</small></>} on={() => pick(c)} />; })}</div></Box>;
}
function WellPick({ g }: { g: View }) { return <Box t="The Well offers you two cards" x="Keep one. You can play it from your next turn on."><div class="twocards">{(g.my.opts ?? []).map((k: string, i: number) => <button type="button" class={`wface ${famOf(k)}`} aria-label={`${CARDS[k].name}. ${CARDS[k].text}`} style={{ '--i': i } as any} onClick={() => { play('pick'); void act({ a: 'wellpick', i }); }} dangerouslySetInnerHTML={{ __html: face(k) }} />)}</div></Box>; }
function Vote({ g }: { g: View }) { const a = g.accuse; if (!a) return null; return <Box t={`Is ${g.players[a.who].name} the Betrayer?`} x={`${g.players[a.by].name} thinks so. If most of you say yes and you are right, Ruin drops by 3. If you are wrong, it rises by 2.`} foot={<><Btn k="big" n="No, I trust them" on={() => act({ a: 'vote', yes: false })} /><Btn k="main big" n="Yes" on={() => act({ a: 'vote', yes: true })} /></>} />; }
function Peek({ g, from }: { g: View; from: number }) {
  const h: Hand = g.my.peek ?? none(); return <Box t={`${g.players[from].name}'s cards`} x="You see everything they hold. Take the one you want." foot={!sum(h) && <Btn k="main big" n="They have nothing" on={() => act({ a: 'pick', res: 0 })} />}><div class="peek">{h.map((n, r) => (n ? <button type="button" class="rc" style={{ '--c': RCOL[r] } as any} aria-label={`Take 1 ${RN[r]}`} onClick={() => { play('card'); void act({ a: 'pick', res: r }); }}><b>{n}</b><Icon n={`r${r}`} s={24} /><small>{RN[r]}</small></button> : null))}</div></Box>;
}
function Perk({ g }: { g: View }) { const l: string[] = g.my.perk ?? [], start = g.phase === 'setup'; return <Box wide t={start ? 'Choose your calling' : 'The island offers you a gift'} x={start ? 'A small power you keep all game. The others see it when everyone has chosen.' : 'Pick one. Whoever is last gets to choose from four.'}><div class="opts">{l.map((k, i) => <Opt t={PERKS[k].name} tag={PERKS[k].once ? 'Right away' : 'All game'} x={PERKS[k].text} on={() => act({ a: 'perk', i })} />)}</div></Box>; }
const Die = ({ n }: { n: number }) => <i class="die" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <u class={({ 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] } as any)[n].includes(i) ? 'on' : ''} />)}</i>;
function Fate({ opts }: { opts: [number, number][] }) { return <Box t="Two Fates" x="You rolled twice. Which result counts?"><div class="opts">{opts.map(([a, b], i) => <button type="button" class="bigopt fate" onClick={() => { play('dice'); void act({ a: 'fate', i }); }}><span class="pair"><Die n={a} /><Die n={b} /></span><b>{a + b}</b><span>{a + b === 7 ? 'Nobody collects, a creature moves' : ''}</span></button>)}</div></Box>; }
function Law({ g, opts }: { g: View; opts: string[] }) { return <Box t="Vote on a new law" x={`The law with more votes holds for two rounds.${g.players.length % 2 ? '' : ' If it is a tie, whoever has the least renown decides.'}`}><div class="opts">{opts.map((k, i) => <Opt t={LAWS[k].name} ic="scales" x={LAWS[k].text} on={() => act({ a: 'law', i })} />)}</div></Box>; }
function Bid({ g }: { g: View }) {
  const h = g.players[S.me].hand, [v, setV] = useState<Hand>(none()), n = sum(v), l = LOTS[g.lot]; return <Box t={`${l?.name ?? 'Something'} washed ashore`} x={`It holds ${l?.text.replace(/^\w/, (c) => c.toLowerCase()) ?? 'something good'}. Everyone bids in secret. The highest bid that nobody else matched wins it, and only the winner pays.`} foot={<><Btn k="big" n="Don't bid" on={() => act({ a: 'bid', cards: none() })} /><Btn k="main big" n={n ? `Bid ${plural(n, 'card')}` : 'Choose cards'} off={!n} on={() => act({ a: 'bid', cards: v })} /></>}><Pick label="Your bid" v={v} max={h} set={setV} /></Box>;
}
