// The end: who won, where the renown came from, and every secret laid open.
import { useEffect, useState } from 'preact/hooks';
import * as G from '../../engine/game';
import { AMBITIONS, CARDS, TITLES } from '../../engine/defs';
import { E, room } from '../act';
import { names } from '../say';
import { S, isHost, set, type View } from '../store';
import { Btn, Crest, plural, useCalm } from './bits';

export function End({ g }: { g: View }) {
  const [hide, setHide] = useState(false), e = E(g), me = S.me, host = isHost(), island = G.isIsland(e), total = (p: number) => G.renown(e, p), order = g.players.map((_, i) => i).sort((a, b) => Number(g.winner.includes(b)) - Number(g.winner.includes(a)) || total(b) - total(a)), won = g.winner.includes(me), N = (p: number) => (p === me ? 'You' : g.players[p].name);
  const title = g.reason === 'ruin' ? (g.traitor >= 0 ? `${N(g.traitor)} sank the island` : 'The island is lost') : g.reason === 'saved' ? 'The island is saved' : `${names(g.winner.map(N))} ${g.winner.length === 1 && !won ? 'wins' : 'win'}`, sub = g.traitor >= 0 ? `${N(g.traitor)} ${g.traitor === me ? 'were' : 'was'} the Betrayer.` : island ? `Together you reached ${G.totalRenown(e)} of ${g.goal} renown.` : `After ${plural(g.round, 'round')}.`;
  useEffect(() => { if (!hide && S.tile >= 0) set({ tile: -1 }); }, [hide]); const calm = useCalm(hide ? 'hide' : 'end', hide ? 300 : 900); if (hide) return <div class="dock endbar"><Btn k="main big" n="Back to the result" on={() => setHide(false)} /></div>;
  const parts = (p: number) => { const P = g.players[p], b = G.mine(e, p), l: string[] = [], s = b.reduce((n, x) => n + x.lv, 0); l.push(`${s} from ${plural(b.length, 'settlement')}`); const t = g.titles.filter((x) => x.p === p); if (t.length) l.push(`${t.length * 2} from ${names(t.map((x) => TITLES[x.k].name))}`); if (P.hunts) l.push(`${P.hunts} from hunts`); const sec = P.cards.filter((c) => CARDS[c.k]?.secret).length; if (sec) l.push(`${sec} from secret cards`); if (P.ambition?.done) l.push(`2 from the secret goal ${AMBITIONS[P.ambition.k].name}`); const rest = total(p) - s - t.length * 2 - P.hunts - sec - (P.ambition?.done ? 2 : 0); if (rest) l.push(`${rest} from other honours`); return l.join(', '); };
  return <section class="end box" role="dialog" aria-label="Result" onClickCapture={calm}><header><h2>{title}</h2><p>{sub}</p></header>
    <ol class="podium">{order.slice(0, 3).map((p, i) => <li class={`p${i}${g.winner.includes(p) ? ' win' : ''}`} key={p}><Crest c={g.players[p].color} n={total(p)} s={i ? 52 : 68} /><b>{g.players[p].name}</b><i /></li>)}</ol>
    <ul class="scores">{order.map((p) => <li key={p} class={p === me ? 'me' : ''}><Crest c={g.players[p].color} n={total(p)} s={34} /><span><b>{g.players[p].name}{g.traitor === p && <em>the Betrayer</em>}</b><small>{parts(p)}</small></span></li>)}</ul>
    <footer class="rowb"><Btn k="quiet" ic="eye" n="Look at the island" on={() => setHide(true)} />{host ? <Btn k="main big" ic="play" n="Play again" on={() => room({ do: 'again' })} /> : <p class="note">{S.room?.host} can start the next game.</p>}</footer></section>;
}
