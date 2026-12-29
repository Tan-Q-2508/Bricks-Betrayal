// The game screen: who is doing what, what just happened, your cards and your moves.
import { useEffect, useState } from 'preact/hooks';
import * as G from '../../engine/game';
import { BEASTS, PACTS, REALMS, RN, TNAME, TRES, pips, sum } from '../../engine/defs';
import type { Offer } from '../../engine/types';
import { E, act, act as send1, cancelSpot, confirm, items, myMove, spotNow } from '../act';
import { RCOL } from '../colors';
import { board, skip } from '../director';
import { Icon } from '../icons';
import { play } from '../sound';
import { conditions, shutBy, status } from '../status';
import { S, open, serverNow, set, shutSheet, type View } from '../store';
import { Btn, Cards, Crest, Info, Ring, TIMES, useCalm, useTick } from './bits';
import { Choice, choiceFor } from './dialogs';
import { End } from './end';
import { Sheets } from './sheets';

export function Game() {
  const g = S.g, r = S.room; if (!g || !r) return <main class="wait"><p>Setting the table…</p></main>; const st = status(g), over = g.phase === 'over' && !S.playing;
  return <main class={`game${S.me < 0 ? ' watch' : ''}${S.sheet ? ' has-sheet' : ''}${S.mode ? ' spot' : ''}`}><Top g={g} />
    <div class="head" data-pad="t"><StatusLine g={g} />{G.isIsland(E(g)) && <Ruin g={g} />}</div><Banner /><Zoom /><Players g={g} wait={st.wait} /><Conds g={g} />
    {!over && <Offers g={g} />}<TileCard g={g} /><Sheets g={g} />{!over && <Dock g={g} />}{!over && <Choice />}{S.away.length > 0 && !S.playing && <Away />}{over && <End g={g} />}</main>;
}
function Top({ g }: { g: View }) {
  return <><div class="round"><Icon n={g.isNight ? 'moon' : 'sun'} s={24} /><span><b>{g.phase === 'setup' ? 'First camps' : `Round ${Math.max(1, g.round)}`}</b>{g.phase !== 'setup' && g.omen && <small>{g.omen}</small>}</span>{g.phase !== 'setup' && g.omen && <Info t="The sign" x="A hint about the next round. When something is coming, you still have time to brace a settlement for 1 material." />}</div>
    <nav class="corner tr"><Btn k="glass" ic="map" title="This map and its rules" on={() => tog('about')} /><Btn k="glass" ic="clock" title="What happened so far" on={() => tog('log')} /><Btn k="glass" ic="book" title="How to play" on={() => tog('rules')} /><Btn k="glass" ic="gear" title="Options" on={() => tog('options')} /></nav></>;
}
/** Closer, further away, and back to the whole map. */
function Zoom() {
  const b = board(), [v, setV] = useState({ free: false, closer: true, further: false }); useEffect(() => { b?.watch(setV); return () => { if (b) b.onView = null; }; }, [b]);
  return <div class="zoom" role="group" aria-label="Map view">{v.free && <Btn k="glass" ic="center" title="Show the whole map" on={() => board()?.home()} />}<Btn k="glass z" ic="plus" title="Closer" off={!v.closer} on={() => board()?.nearer(0.68)} /><Btn k="glass z" ic="minus" title="Further away" off={!v.further} on={() => board()?.nearer(1.47)} /></div>;
}
const tog = (k: string, arg: unknown = null) => (S.sheet === k ? shutSheet() : open(k, arg));
/** Always there: whose turn it is, what stage they are at, and who everyone is waiting for. */
function StatusLine({ g }: { g: View }) {
  const s = status(g), P = s.who >= 0 ? g.players[s.who] : null;
  return <div class={`status${s.mine ? ' mine' : ''}`} role="status" aria-live="polite">{P && <Crest c={P.color} s={24} n="" />}<span><b>{s.t}</b>{s.sub && <small>{s.sub}</small>}</span>{!S.playing && <Ring ends={s.ends} />}</div>;
}
/** What just happened. Big moments get a card, small ones a line. */
function Banner() {
  const n = S.now, g = S.g; if (!n) return null; const P = n.who !== undefined && n.who >= 0 ? g?.players[n.who] : null;
  return <div class={`banner${n.big ? ' big' : ''} ${n.tone ?? ''}`} key={n.id} role="status" aria-live="polite" onClick={skip}><div class="bin"><i class="bic">{P && !n.big ? <Crest c={P.color} s={30} n="" /> : <Icon n={n.ic} s={n.big ? 30 : 22} />}</i><div><h2>{n.t}</h2>{n.x && <p>{n.x}</p>}{n.y && <p class="you">{n.y}</p>}</div></div><s style={{ animationDuration: `${Math.max(300, n.ms)}ms` }} /></div>;
}
function Ruin({ g }: { g: View }) {
  const n = G.totalRenown(E(g)); return <div class="ruin" id="ruin"><div class="r1"><span>Ruin <b>{g.ruin}</b> of {g.ruinMax}</span><i><u style={{ width: `${(100 * g.ruin) / Math.max(1, g.ruinMax)}%` }} /></i></div><div class="r2"><span>Renown <b>{n}</b> of {g.goal}</span><i><u style={{ width: `${Math.min(100, (100 * n) / Math.max(1, g.goal))}%` }} /></i></div>
    <Info t="Saving the island" x={<><p>Together you need {g.goal} renown before Ruin reaches {g.ruinMax}.</p><p>Every disaster and every 7 adds 1 Ruin. When a new round begins, every creature that is still awake adds 1 more.</p><p>Drive creatures off to slow it down. An offering at the Well can calm the island and take 1 Ruin away. That works {TIMES[Math.ceil(g.players.length / 4)]} a round.</p>{g.my.traitor && <p><strong>You are the Betrayer.</strong> You win if Ruin fills up. Nobody knows.</p>}</>} /></div>;
}
const TEAM = ['A', 'B', 'C', 'D', 'E'];
function Players({ g, wait }: { g: View; wait: number[] }) {
  const e = E(g), partner = G.partnerOf(e), order = g.players.map((_, i) => i); if (G.isTeams(e)) order.sort((a, b) => g.players[a].team - g.players[b].team || a - b);
  return <div class={`players n${g.players.length}`} data-pad="l" role="group" aria-label="Players">{order.map((p) => { const P = g.players[p], me = p === S.me, on = g.phase !== 'setup' ? !G.isBlitz(e) && g.turn === p : wait.includes(p), R = G.publicRenown(e, p), mine = me ? G.secretRenown(e, p) : 0, w = wait.includes(p) && g.phase !== 'over', gone = !P.conn && !P.bot;
    return <button type="button" class={`pl${on ? ' on' : ''}${w ? ' w8' : ''}${me ? ' me' : ''}${gone ? ' gone' : ''}${partner === p ? ' pair' : ''}`} aria-label={`${P.name}, ${R} renown, ${P.n} cards${on ? ', playing now' : ''}`} onClick={() => { play('tap'); tog('player', p); }}><Crest id={`crest-${p}`} c={P.color} n={g.phase === 'over' ? G.renown(e, p) : R + mine} s={34} />
      <span class="who"><b>{P.name}{G.isTeams(e) && <em>{TEAM[P.team]}</em>}{g.crown === p && <Icon n="crown" s={15} />}</b><small><span><Icon n="cards" s={15} />{P.n}</span><span><Icon n="well" s={15} />{P.nc}</span>{gone && <span>away</span>}{P.bot && <span><Icon n="bot" s={15} /></span>}</small></span>{w && <i class="dots" aria-hidden="true"><u /><u /><u /></i>}</button>; })}</div>;
}
function Conds({ g }: { g: View }) { const l = conditions(g); return l.length ? <div class={`conds${S.low ? ' low' : ''}`}>{l.map((c) => <span class={`cond ${c.tone ?? ''}`} id={c.id} key={c.k}><Icon n={c.ic} s={18} /><span>{c.t}{c.s && <small>{c.s}</small>}</span><Info t={c.h} x={c.x} /></span>)}</div> : null; }

/* ------------------------------------------------------------------ trade offers from others */
const upNow = new Set<number>(); // offers already on the screen stay there while something else is shown, so a tap never misses
function Offers({ g }: { g: View }) {
  const me = S.me, e = E(g), all = me < 0 ? [] : g.offers.filter((o) => o.from !== me && (o.to === null || o.to === me)), l = S.playing ? all.filter((o) => upNow.has(o.id)) : all, open1 = l.filter((o) => !o.ans[me]), asked = me < 0 ? [] : (g.my.asked?.filter((x) => x.b === me) ?? []).filter((x) => !S.playing || upNow.has(x.id)), key = [...open1.map((o) => o.id), ...asked.map((x) => x.id)].join(); useEffect(() => { if (key) play('offer'); }, [key]);
  const still = useCalm([...l, ...asked].map((x) => x.id).join()); if (!S.playing) { upNow.clear(); for (const x of [...l, ...asked]) upNow.add(x.id); } if (S.mode || (!l.length && !asked.length)) return null; const can = (o: Offer) => o.want.every((n, r) => g.players[me].hand[r] >= n) && !G.muted(e, me);
  return <div class="offers" onClickCapture={still}>{l.map((o) => { const P = g.players[o.from], a = o.ans[me]; if ((a === 'no' && !o.counter[me]) || (S.sheet === 'trade' && S.arg?.counter === o.id)) return null; return <div class="offer" key={o.id}><Crest c={P.color} n="" s={28} /><div class="ot"><b>{P.name} offers a trade</b><p>You get <Cards h={o.give} /></p><p>You give <Cards h={o.want} /></p></div>
      {a === 'yes' ? <p class="said">You said yes. {P.name} picks who to trade with.</p> : o.counter[me] ? <p class="said">You suggested something else. {P.name} decides.</p> : <div class="rowb"><Btn k="main" ic="ok" n={o.to === me ? 'Trade' : 'Yes'} off={!can(o)} why="You don't have those cards" on={() => act({ a: 'answer', id: o.id, yes: true })} /><Btn n="No" on={() => act({ a: 'answer', id: o.id, yes: false })} /><Btn k="quiet" n="Suggest a change" on={() => open('trade', { counter: o.id, to: o.from, give: [...o.want], want: [...o.give] })} /></div>}</div>; })}
    {asked.map((x) => <div class="offer" key={x.id}><Crest c={g.players[x.a].color} n="" s={28} /><div class="ot"><b>{g.players[x.a].name} offers a pact</b><PactLine k={x.k} give={x.give} want={x.want} /></div><div class="rowb"><Btn k="main" ic="pact" n="Agree" on={() => act({ a: 'pactyes', id: x.id })} /><Btn n="No" on={() => act({ a: 'pactno', id: x.id })} /></div></div>)}</div>;
}
export const PactLine = ({ k, give, want }: { k: string; give: number[]; want: number[] }) => <><p><strong>{PACTS[k].name}.</strong> {PACTS[k].text}</p>{sum(give) > 0 && <p>{k === 'loan' ? 'You get now' : 'You also get'} <Cards h={give} />{k === 'loan' && ` and give back ${sum(give) + 1} cards`}</p>}{sum(want) > 0 && <p>You also give <Cards h={want} /></p>}</>;

/* ------------------------------------------------------------------ tap a tile */
function TileCard({ g }: { g: View }) {
  const id = S.tile, t = id >= 0 ? g.tiles.find((x) => x.id === id) : undefined, [at, setAt] = useState<{ x: number; y: number } | null>(null); useEffect(() => { const b = board(); setAt(t && b ? b.tileScreen(id) : null); }, [id]); if (!t || !at || S.mode) return null;
  const e = E(g), me = S.me, ci = g.creatures.findIndex((c) => c.tile === t.id), c = g.creatures[ci], B = c && BEASTS[c.k], own = G.ownersAt(e, t.id), can = myMove(S.live), res = TRES[t.t], shut = t.off && t.off.until >= g.round, rich = t.rich && t.rich.from <= g.round && t.rich.to >= g.round, up = at.y > innerHeight * 0.45, harb = g.harbours.filter((h) => h.tile === t.id), hidden = t.fog || t.t === '?', p = pips(t.n);
  const low = innerHeight < 520; // a phone held sideways has no room above or below, so the card goes beside the tile
  return <div class={`tcard ${low ? '' : up ? 'up' : 'dn'}`} style={low ? { left: `${at.x > innerWidth / 2 ? Math.max(8, at.x - 354) : Math.min(innerWidth - 318, at.x + 44)}px`, top: '8px', maxHeight: `${innerHeight - 16}px` } : { left: `${Math.min(innerWidth - 170, Math.max(170, at.x))}px`, top: `${at.y + (up ? -34 : 34)}px`, maxHeight: `${(up ? at.y : innerHeight - at.y) - 42}px` }} role="dialog" aria-label="Tile"><button type="button" class="x" aria-label="Close" onClick={() => set({ tile: -1 })}><Icon n="x" s={18} /></button>
    <h3>{hidden ? 'Unknown land' : TNAME[t.t]}{t.n > 0 && !hidden && <span class={`num${p > 4 ? ' hot' : ''}`}>{t.n}</span>}</h3>
    {hidden ? <p>Nobody has seen it yet. Build beside it to find out what it is.</p> : <>{res !== undefined && t.n > 0 ? <p>Makes {RN[res]}. {an(t.n, 'A')} {t.n} is rolled about {p} times in 36.</p> : <p>{t.t === 'V' ? `Erupts when ${an(t.n)} ${t.n || 'certain number'} is rolled.` : t.t === 'L' ? 'The Wishing Well makes nothing, but no disaster ever touches it.' : t.t === 'B' ? 'Nothing can be built across it.' : t.t === 'I' ? 'Trails can cross the ice, until it melts.' : 'It makes nothing.'}</p>}
      {t.mark && <p>{REALMS[g.realm]?.landmark}, the landmark of this realm. No disaster touches it.</p>}{g.witch === t.id && <p>The wandering witch is here. Settlements beside her pay the Well 1 card less. She walks on every round.</p>}{t.tidal && <p>A tidal tile: 1 extra at low tide, nothing at high tide.</p>}{shut && <p class="bad">{t.slide ? 'Buried until someone beside it pays 1 Stone.' : `Shut by ${shutBy(t.off!.why)} until the end of round ${t.off!.until}.`}</p>}{rich && <p class="good">Pays 1 extra until the end of round {t.rich!.to}.</p>}{harb.map((h) => <p>{h.inland ? 'Caravan stop' : 'Harbour'}: {h.res < 0 ? '3 of any one card for 1' : `2 ${RN[h.res]} for 1`}.</p>)}</>}
    {c && <div class="cr"><b>{B.name}</b> <small>{B.from}</small><p>{G.awake(e, c) || c.helper ? B.text : `It has gone quiet and does nothing until round ${c.sleep + 1}.`}</p>{c.helper && <><p class={own.includes(me) ? 'good' : ''}>{own.includes(me) ? (B.fx === 'swapcard' ? 'Helping you now. Use it once a round under Trade, The bank.' : 'Helping you now, for free.') : me < 0 ? 'Helps everyone who lives beside this tile.' : 'Build beside this tile to get this help for free.'}</p><p>Wanders on when a new round begins.</p></>}{!c.helper && G.awake(e, c) && me >= 0 && <Btn k="main" ic="paw" n="Drive it off" small={G.huntText(e, me, c)} off={!can || !G.pickPay(g.players[me].hand, G.huntCost(e, me, c))} why={can ? `You need ${G.huntText(e, me, c)}` : 'Only on your turn'} on={async () => { set({ tile: -1 }); await act({ a: 'hunt', c: ci }); }} />}</div>}
    {t.slide && own.includes(me) && <Btn k="main" n="Clear it" small="1 Stone" off={!can || g.players[me].hand[2] < 1} on={async () => { set({ tile: -1 }); await act({ a: 'clear', tile: t.id }); }} />}{own.length > 0 && <p class="own">{own.map((q) => <Crest c={g.players[q].color} s={18} n="" />)} {own.length === 1 ? (own[0] === me ? 'You live here' : `${g.players[own[0]].name} lives here`) : `${own.length} players live here`}</p>}</div>;
}

/* ------------------------------------------------------------------ my cards and moves */
interface Go { t: string; s?: string; ic?: string; run?: () => unknown; hot?: boolean }
/** The one big button: always the next thing to do. */
let goWas = '', goAt = 0;
/** An 8, an 11, but a 6. */
const an = (n: number, a = 'a') => (n === 8 || n === 11 ? `${a}n` : a);
/** The last question while the first camps are placed. It stays up until the next one is ready, so the bar never flips away in between. */
let kept: typeof S.mode = null;
/** The big button's click, unless the button only just turned into this one: a double tap on "Build here" must never end the turn. */
export function press(e: Event) { const go = primary(); if (go?.run && e.timeStamp - goAt > 420) go.run(); }
export function primary(): Go | null {
  const g = S.live, me = S.me, shown = S.g; if (!g || !shown || me < 0 || S.room?.paused || g.phase === 'over') return null; if (S.mode) return S.mode.sel ? { t: S.mode.go, ic: 'ok', run: confirm, hot: true } : null; const e = E(g), act = (i: { a: string }) => (S.playing ? undefined : () => send1(i));
  if (!S.playing && choiceFor(g)) return S.mini ? { t: 'Back to your choice', ic: 'back', hot: true, run: () => set({ mini: false }) } : null; if (G.isBlitz(e)) return null; if (g.pend.length || g.phase === 'setup') return null;
  if (g.turn === me) return g.phase === 'roll' ? { t: 'Roll the dice', ic: 'dice', hot: !S.playing, run: act({ a: 'roll' }) } : { t: 'End turn', ic: 'next', run: act({ a: 'end' }), hot: !S.playing && !anything(g) }; return null;
}
const anything = (g: View) => items(g).some((x) => !x.miss && !x.why && x.k !== 'brace' && x.k !== 'shield');
function Dock({ g }: { g: View }) {
  const me = S.me, live = S.live!, P = g.players[me], e = E(live), go = primary(), can = myMove(live), blitz = G.isBlitz(e), mode = S.mode, sp = spotNow(), bar = (kept = mode ?? (me >= 0 && live.phase === 'setup' && live.setup && !live.pend.length && G.setupPlayer(e) === me ? kept : null)), limit = me >= 0 ? G.handLimit(E(g), me) : 0; useTick(500, blitz); const is = `${S.mode ? 1 : 0}${go?.t ?? ''}`; if (is !== goWas) { goWas = is; goAt = performance.now(); }
  if (me < 0) return <div class="dock" data-pad="b"><p class="watching"><Icon n="eye" s={24} /><span><b>You are watching</b><small>You get a seat when the next game starts.</small></span></p></div>;
  const left = Math.max(0, Math.ceil(((S.room?.turnEnd ?? 0) - serverNow()) / 1000)), n = sum(P.hand);
  return <div class={`dock${bar ? ' spot' : ''}`} data-pad="b"><div class="hand" id="hand" role="group" aria-label={`Your cards, ${n} in all`}>{RN.map((nm, r) => <button type="button" id={`card-${r}`} class={`rc${P.hand[r] ? '' : ' nil'}`} style={{ '--c': RCOL[r] } as any} aria-label={`${P.hand[r]} ${nm}`} onClick={() => { if (S.mode) return; play('tap'); open('trade', { tab: 'bank', give1: r }); }}><b key={P.hand[r]}>{P.hand[r]}</b><Icon n={`r${r}`} s={22} /><small>{nm}</small></button>)}
      {g.set.grit && <button type="button" class={`grit${P.grit >= 3 ? ' ok' : ''}`} aria-label={`${P.grit} of 5 Grit`} onClick={() => { if (S.mode) return; play('tap'); tog('grit'); }}><Icon n="fist" s={22} /><span class="gp">{[0, 1, 2, 3, 4].map((i) => <i class={i < P.grit ? 'on' : ''} />)}</span><small>Grit</small></button>}</div>
    {bar ? <div class="spotbar"><div><b>{bar.title}</b><p>{mode?.sel ? (mode.info?.(mode.sel) || mode.hint) : bar.hint}</p></div><div class="rowb">{sp?.alt && <Btn k="quiet" n={sp.alt.label} on={sp.alt.run} />}{mode && !sp?.must && <Btn n="Cancel" on={cancelSpot} />}<Btn k="main big" ic="ok" n={bar.go} off={!mode?.sel} on={confirm} /></div></div>
      : <div class="acts"><Btn k={`tool${S.sheet === 'build' ? ' on' : ''}`} ic="camp" n="Build" off={g.phase === 'setup'} on={() => tog('build')} /><Btn k={`tool${S.sheet === 'trade' ? ' on' : ''}`} ic="trade" n="Trade" off={g.phase === 'setup'} on={() => tog('trade')} /><Btn id="well" k={`tool${S.sheet === 'well' ? ' on' : ''}${P.cards.length ? ' has' : ''}`} ic="well" n="Well" small={P.cards.length || undefined} off={g.phase === 'setup'} on={() => tog('well')} />{g.set.pacts && !G.isTeams(e) && <Btn k={`tool${S.sheet === 'pacts' ? ' on' : ''}`} ic="pact" n="Pacts" off={g.phase === 'setup'} on={() => tog('pacts')} />}
        {go ? <Btn id="go" k={`go${go.hot ? ' main' : ''}`} ic={go.ic} n={go.t} small={go.s} off={!go.run} on={press} /> : blitz ? <div class="go calm"><b>{left ? `Next roll in ${left}` : 'Rolling…'}</b><small>{can ? 'Build and trade now' : ''}</small></div> : <div class="go calm"><b>{g.phase === 'setup' ? 'Placing camps' : !S.playing && choiceFor(live) ? 'Your choice' : g.turn === me ? 'Your turn' : `${g.players[g.turn]?.name}'s turn`}</b><small>{g.phase === 'setup' ? '' : !S.playing && choiceFor(live) ? 'Everyone is waiting' : n > limit ? `${n} cards: over your limit of ${limit}` : `Card limit ${limit}`}</small></div>}</div>}</div>;
}
/** After a dropped connection or a hidden tab: the things that matter, in one list. */
function Away() { return <section class="away box" role="dialog" aria-label="While you were away"><h2>While you were away</h2><ul>{S.away.map((s) => <li class={s.tone ?? ''}><Icon n={s.ic} s={20} /><span><b>{s.t}</b>{s.y && <small>{s.y}</small>}</span></li>)}</ul><Btn k="main big" n="Back to the game" on={() => set({ away: [] })} /></section>; }
