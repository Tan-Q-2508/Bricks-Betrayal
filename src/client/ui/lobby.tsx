// The room before the game: who is here, and what you are about to play.
import { useState } from 'preact/hooks';
import { COLORS, COLOR_NAMES, DEFAULTS, MODES, PRESETS, REALMS } from '../../engine/defs';
import { MAX_MODS, MODS, MOD_GROUPS, fitMods, modClash } from '../../engine/mods';
import { mapById } from '../../engine/maps';
import { blocked } from '../../engine/ready';
import type { Settings } from '../../engine/types';
import { room } from '../act';
import { DIFF_SAYS, MODE_SAYS, PRESET_SAYS, SETTINGS, mapSaysPlain, modSays } from '../explain';
import { Icon } from '../icons';
import { leave } from '../net';
import { play } from '../sound';
import { S, isHost, keep, open, set, toast, type Member } from '../store';
import { Btn, Crest, Info, LookInfo, LookPick, Seg, Switch } from './bits';
import { MapTip, Mini, Pips, RealmTip } from './maps';

const change = (s: Partial<Settings>) => {
  const was = S.room!.set.mods, next = { ...S.room!.set, ...s } as Settings, stay = fitMods(next, next.mods), gone = was.filter((k) => !stay.includes(k) && (s.mods === undefined || s.mods.includes(k)));
  if (gone.length) { const why = modClash({ ...next, mods: [] }, gone[0]); toast(`${gone.map((k) => MODS[k].name).join(' and ')} switched off. ${why}`); } void room({ do: 'set', set: s });
};
const TEAM = ['A', 'B', 'C', 'D', 'E'];
export async function share() { const url = `${location.origin}/#${S.code}`, n = navigator as any; if (n.share && matchMedia('(pointer:coarse)').matches) { try { await n.share({ title: 'Bricks & Betrayal', text: `Join my island. Room ${S.code}`, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } } try { await navigator.clipboard.writeText(url); toast('Link copied. Send it to your friends.'); } catch { toast(`Room code: ${S.code}`); } }
export function goHome() { leave(); keep('bb.room', ''); history.replaceState(null, '', location.pathname); set({ screen: 'home', room: null, live: null, g: null, sheet: '', arg: null, code: '', gone: '' }); }

export function Lobby() {
  const r = S.room!, host = isHost(), s = r.set, seated = r.members.filter((m) => !m.watch), watch = r.members.filter((m) => m.watch), n = seated.length, why = blocked(s, n), [tab, setTab] = useState<'game' | 'map' | 'mods' | 'more'>('game'), me = r.members.find((m) => m.name === S.name);
  return <main class="lobby"><section class="room box" data-pad="l"><header><button type="button" class="x" aria-label="Leave the room" onClick={goHome}><Icon n="back" s={22} /></button><div class="codes"><small>Room code</small><b class="code">{r.code}</b></div><Btn k="main" ic="share" n="Invite" on={share} /></header>
    <ul class="people">{seated.map((m) => <Person m={m} key={m.name} host={host} />)}{watch.map((m) => <Person m={m} key={m.name} host={host} />)}</ul>
    <div class="rowb">{host && n < 10 && <Btn ic="bot" n="Add a practice player" on={() => room({ do: 'bot' })} />}{me && (me.watch ? <Btn n="Take a seat" off={n >= 10} on={() => room({ do: 'sit' })} /> : !host && <Btn k="quiet" n="Just watch" on={() => room({ do: 'watch' })} />)}</div>
    <footer>{host ? <><p class="why" role="status">{why}</p>{why && s.map !== 'random' && why.includes('is for') ? <Btn k="main big" n="Pick another map" on={() => { setTab('map'); open('maps'); }} /> : <Btn k="main big" ic="play" n="Start the game" off={!!why} on={async () => { play('horn'); await room({ do: 'start' }); }} />}</> : <p class="why" role="status">{r.members.some((m) => m.name === r.host && !m.conn) ? `${r.host} dropped out. If they aren't back in a few seconds, someone else becomes host.` : `${r.host} is choosing the game and will start it.`}</p>}</footer></section>
    <section class="setup box" data-pad="r"><nav class="tabs" role="tablist">{([['game', 'Game', ''], ['map', 'Map', ''], ['mods', 'Mods', s.mods.length ? String(s.mods.length) : ''], ['more', 'Options', '']] as const).map(([k, t, c]) => <button type="button" role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { play('tap'); setTab(k); }}>{t}{c && <i>{c}</i>}</button>)}</nav>
      <div class="scroll">{tab === 'game' ? <GameTab s={s} host={host} /> : tab === 'map' ? <MapTab s={s} host={host} /> : tab === 'mods' ? <ModsTab s={s} host={host} /> : <MoreTab s={s} host={host} />}</div></section></main>;
}
function Person({ m, host }: { m: Member; host: boolean }) {
  const r = S.room!, me = m.name === S.name, [pal, setPal] = useState(false), used = r.members.filter((x) => !x.watch && x !== m).map((x) => x.color), away = !m.conn && !m.bot, teams = Math.ceil(r.members.filter((x) => !x.watch).length / r.set.teamSize);
  return <li class={`${away ? 'away' : ''}${me ? ' me' : ''}`}><div class="line">{m.watch ? <Icon n="eye" s={26} /> : me ? <button type="button" class="mycol" aria-label="Change your colour" aria-expanded={pal} onClick={() => { play('tap'); setPal(!pal); }}><Crest c={m.color} n="" /></button> : <Crest c={m.color} n="" />}
    <span class="nm"><b>{m.name}</b><small>{[me && 'you', m.name === r.host && 'host', m.bot && 'practice player', m.watch && 'watching', away && 'away'].filter(Boolean).join(', ')}</small></span>
    {r.set.mode === 'teams' && !m.watch && (me || host) && teams > 1 && <Seg label={`Team of ${m.name}`} v={Math.min(m.team, teams - 1)} opts={Array.from({ length: teams }, (_, i) => [i, TEAM[i]] as [number, string])} set={(t) => room({ do: 'team', n: t, name: m.name })} />}
    {host && !me && <>{!m.bot && m.conn && <button type="button" class="x" title={`Make ${m.name} the host`} aria-label={`Make ${m.name} the host`} onClick={() => room({ do: 'host', name: m.name })}><Icon n="crown" s={19} /></button>}<button type="button" class="x" title={`Remove ${m.name}`} aria-label={`Remove ${m.name}`} onClick={() => room({ do: 'kick', name: m.name })}><Icon n="x" s={19} /></button></>}</div>
    {pal && <div class="palette" role="group" aria-label="Colours">{COLORS.map((c, i) => <button type="button" style={{ '--c': c } as any} class={i === m.color ? 'on' : ''} disabled={used.includes(i)} aria-label={`${COLOR_NAMES[i]}${used.includes(i) ? ', taken' : ''}`} title={COLOR_NAMES[i]} onClick={() => { play('pick'); void room({ do: 'color', c: i }); setPal(false); }} />)}</div>}</li>;
}
interface P { s: Settings; host: boolean }
const isPreset = (s: Settings, k: string) => { const want: any = { ...DEFAULTS, ...PRESETS[k].set }; return Object.keys(DEFAULTS).every((x) => ['map', 'realm', 'teamSize', 'reshuffle'].includes(x) || JSON.stringify((s as any)[x]) === JSON.stringify(want[x])); };
function GameTab({ s, host }: P) {
  return <><h3>Quick picks</h3><div class="cards2">{Object.entries(PRESETS).map(([k, p]) => <div class={`opt${isPreset(s, k) ? ' on' : ''}`}><button type="button" disabled={!host} aria-pressed={isPreset(s, k)} onClick={() => { play('pick'); change({ ...DEFAULTS, map: s.map, realm: s.realm, teamSize: s.teamSize, ...p.set }); }}><b>{p.name}</b><small>{p.text}</small></button><Info t={p.name} x={PRESET_SAYS[k]} /></div>)}</div>
    <h3>Mode</h3><div class="cards2">{Object.entries(MODES).map(([k, m]) => <div class={`opt${s.mode === k ? ' on' : ''}`}><button type="button" disabled={!host} aria-pressed={s.mode === k} onClick={() => { play('pick'); change({ mode: k as Settings['mode'] }); }}><b>{m.name}</b><small>{m.text}</small></button><Info t={m.name} x={MODE_SAYS[k]} /></div>)}</div></>;
}
function MapTab({ s, host }: P) {
  const m = mapById(s.map);
  return <>{m ? <><Mini id={m.id} w={360} h={200} /><div class="mt"><div><h2>{m.name}</h2><p>{REALMS[m.realm].name} <Info t={REALMS[m.realm].name} x={<RealmTip k={m.realm} />} /></p></div><span><Pips d={m.diff} /><Info t={m.diff} x={DIFF_SAYS[m.diff]} /></span></div><p>{m.blurb} For {m.min} to {m.max} players.</p><ul class="tw">{mapSaysPlain(m).map((t) => <li><b>{t.name}</b> {t.text}</li>)}</ul></>
    : <div class="rnd"><span class="dice"><Icon n="dice" s={54} /></span><h2>Random map</h2><p>{s.realm || s.diff ? `Somewhere in ${[s.realm && REALMS[s.realm].name, s.diff && `difficulty ${s.diff}`].filter(Boolean).join(', ')}.` : 'Any of the maps that fit your number of players. You find out when the game starts.'}</p></div>}
    <div class="rowb"><Btn k={host ? 'main' : ''} ic="map" n={host ? 'Choose a map' : 'Browse the maps'} on={() => open('maps')} />{host && m && <Btn ic="dice" n="Random" on={() => change({ map: 'random', realm: '', diff: '' })} />}{m && <Info t={m.name} x={<MapTip m={m} />} />}</div></>;
}
function ModsTab({ s, host }: P) {
  const flip = (k: string) => { if (!host) return; const on = s.mods.includes(k), why = on ? '' : modClash(s, k); if (why) { toast(`${MODS[k].name}: ${why}.`, true); play('no'); return; } play('pick'); change({ mods: on ? s.mods.filter((x) => x !== k) : [...s.mods, k] }); };
  const luck = () => { const n = 2 + Math.floor(Math.random() * 2), all = Object.keys(MODS).sort(() => Math.random() - 0.5), out: string[] = []; for (const k of all) if (out.length < n && !modClash({ ...s, mods: out }, k)) out.push(k); play('dice'); change({ mods: out }); };
  return <><div class="mhead"><p><b>{s.mods.length} of {MAX_MODS}</b> switched on. Mods add a rule to any map. The ones that don't fit together switch each other off.</p>{host && <div class="rowb"><Btn ic="dice" n="Surprise me" on={luck} />{s.mods.length > 0 && <Btn k="quiet" n="None" on={() => change({ mods: [] })} />}</div>}</div>
    {Object.entries(MOD_GROUPS).map(([g, t]) => <><h3>{t}</h3><div class="mods">{Object.entries(MODS).filter(([, m]) => m.group === g).map(([k, m]) => { const on = s.mods.includes(k), why = on ? '' : modClash(s, k); return <span class={`mod${on ? ' on' : ''}${why ? ' no' : ''}`}><button type="button" aria-pressed={on} aria-disabled={!!why || !host} onClick={() => flip(k)}>{on && <Icon n="ok" s={17} />}{m.name}</button><Info t={m.name} x={<><p>{modSays(k)}</p>{why && <p class="no"><strong>Not now.</strong> {why}.</p>}</>} /></span>; })}</div></>)}</>;
}
function MoreTab({ s, host }: P) {
  const groups = [...new Set(SETTINGS.map((x) => x.group))]; return <>{groups.map((g) => <><h3>{g}</h3>{SETTINGS.filter((x) => x.group === g && (!x.when || x.when(s))).map((x) => { const v = (s as any)[x.k], opts = x.opts && !x.opts.some(([k]) => k === v) ? [...x.opts, [v, String(v)] as [any, string]] : x.opts; return <div class={`set${x.opts ? ' wide' : ''}`}><span>{x.name}<Info t={x.name} x={x.text} /></span>{opts ? <Seg label={x.name} v={v} opts={opts} off={!host} set={(y) => change({ [x.k]: y } as any)} /> : <Switch label={x.name} v={v} off={!host} set={(y) => change({ [x.k]: y } as any)} />}</div>; })}</>)}<h3>Your screen</h3><div class="set wide"><span>Look<LookInfo /></span><LookPick /></div></>;
}
