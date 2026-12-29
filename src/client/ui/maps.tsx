// The map picker: small painted previews, filters, and what makes each map different.
import { useEffect, useRef, useState } from 'preact/hooks';
import { REALMS } from '../../engine/defs';
import { MAPS, dealMap, mapById, type MapInfo } from '../../engine/maps';
import { INKS, LOOKS, tinted } from '../board/looks';
import { DIFF_SAYS, mapSaysPlain, realmSays } from '../explain';
import { Icon } from '../icons';
import { play } from '../sound';
import { S, isHost, shutSheet } from '../store';
import { room } from '../act';
import { Info, Seg, plural } from './bits';

/** A realm's land, sea and glow in the look this screen wears. */
const dress = (realm: string) => { const L = tinted(LOOKS[realm], S.look), k = S.look ? INKS[realm][S.look - 1] : null; return { top: L.top, glow: L.glow, sea: k ? [k.sea[0], k.sea[1], k.sea[2]] : L.sea, spark: k ? (S.look === 2 ? [k.rimA!, k.rimB!, k.lite!] : ['#ffffff']) : [] }; };
const mix = (a: string, b: string, t: number) => { const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16); return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t)).join(',')})`; };
/** Paints a map as little raised hexagons in the colours of its realm. */
export function paint(cv: HTMLCanvasElement, m: MapInfo, w: number, h: number) {
  const d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; const c = cv.getContext('2d'); if (!c) return; c.scale(d, d); const L = dress(m.realm), n = S.look, { tiles } = dealMap(m, 0), at = tiles.map((t) => [Math.sqrt(3) * (t.q + t.r / 2), 1.5 * t.r]), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  const x0 = Math.min(...xs) - 0.9, x1 = Math.max(...xs) + 0.9, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1.2, s = Math.min((w - 10) / (x1 - x0), (h - 10) / (y1 - y0)), ox = (w - s * (x1 + x0)) / 2, oy = (h - s * (y1 + y0)) / 2;
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, L.sea[1]); g.addColorStop(1, L.sea[0]); c.fillStyle = g; c.fillRect(0, 0, w, h); if (n === 2) for (let i = 0; i < 46; i++) { const f = (k: number) => Math.abs(Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1, l = 5 + f(3) * 15; c.globalAlpha = 0.25 + f(4) * 0.4; c.fillStyle = i % 3 ? mix(L.sea[1], L.sea[2], f(5) * 0.7) : L.spark[i % 9 / 3]; c.fillRect(f(1) * w - l / 2, f(2) * h, l, 1.2 + f(5)); } c.globalAlpha = 1;
  const hex = (x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 180) * (60 * i - 90); c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } c.closePath(); };
  tiles.map((t, i) => ({ t, x: ox + at[i][0] * s, y: oy + at[i][1] * s })).sort((a, b) => a.y - b.y).forEach(({ t, x, y }) => {
    if (t.t === 'O') { hex(x, y, s * 0.94); c.fillStyle = mix(L.sea[1], L.sea[2], n ? 0.22 : 0.1); if (n === 2) c.globalAlpha = 0.6; c.fill(); c.globalAlpha = 1; return; } if (t.t === 'F') { hex(x, y, s * 0.94); c.fillStyle = mix(L.sea[1], L.sea[2], 0.55); c.fill(); return; }
    const k = t.fog ? '?' : t.t, col = L.top[k] ?? '#8a8a7a', lift = s * (k === 'S' || k === 'V' ? 0.34 : k === 'B' ? 0.3 : 0.2); hex(x, y + lift * 0.4, s * 0.97); c.fillStyle = mix(col, n ? '#160838' : '#0a1a1c', n ? 0.62 : 0.5); c.fill(); if (n === 1) { c.lineWidth = Math.max(1.4, s * 0.2); c.lineJoin = 'round'; c.strokeStyle = '#0d0620'; c.stroke(); } hex(x, y - lift * 0.6, s * 0.95); c.fillStyle = col; c.fill(); if (n === 1) { c.lineWidth = Math.max(0.8, s * 0.09); c.stroke(); } if (n === 2) { c.save(); c.clip(); c.lineWidth = s * 0.42; for (const [dy, to, a] of [[-0.62, '#fff0d0', 0.34], [0.05, '#ff7ab0', 0.16], [0.6, '#2a1480', 0.3]] as [number, string, number][]) { c.globalAlpha = a; c.strokeStyle = to; c.beginPath(); c.moveTo(x - s, y - lift * 0.6 + (dy + 0.14) * s); c.lineTo(x + s, y - lift * 0.6 + (dy - 0.14) * s); c.stroke(); } c.restore(); }
    if (k === 'V') { c.beginPath(); c.arc(x, y - lift * 0.6, s * 0.34, 0, 7); c.fillStyle = L.glow ?? '#ff6a2a'; c.fill(); } if (t.mark) { c.beginPath(); c.arc(x, y - lift * 0.6, s * 0.36, 0, 7); c.fillStyle = '#ffe27a'; c.fill(); }
  });
}
export function Mini({ id, w, h }: { id: string; w: number; h: number }) { const r = useRef<HTMLCanvasElement>(null); useEffect(() => { const m = mapById(id); if (m && r.current) paint(r.current, m, w, h); }, [id, w, h, S.look]); return <canvas ref={r} class="mini" style={{ width: `${w}px`, height: `${h}px` }} aria-hidden="true" />; }

export const Pips = ({ d }: { d: string }) => <span class="pips" title={d}>{[0, 1, 2].map((i) => <i class={i <= ['Medium', 'Hard', 'Brutal'].indexOf(d) ? 'on' : ''} />)}{d}</span>;
/** Everything a map brings, in plain words, for the info icon. */
export const MapTip = ({ m }: { m: MapInfo }) => { const r = realmSays(m.realm); return <><p>{m.blurb}</p>{mapSaysPlain(m).map((t) => <p><strong>{t.name}.</strong> {t.text}</p>)}<p><strong>{REALMS[m.realm].name}.</strong> {r.lines.join(' ')}</p><p>{m.land} land tiles, for {m.min} to {m.max} players.</p></>; };
export const RealmTip = ({ k }: { k: string }) => { const r = realmSays(k); return <><p>{r.t}</p>{r.lines.map((l) => <p>{l}</p>)}</>; };

/** Full-size chooser. The host picks; everyone else can browse. */
export function MapPicker() {
  const s = S.room!.set, host = isHost(), n = Math.max(2, S.room!.members.filter((m) => !m.watch).length), [realm, setRealm] = useState(s.realm), [diff, setDiff] = useState(s.diff), fit = MAPS.filter((m) => n >= m.min && n <= m.max), l = fit.filter((m) => (!realm || m.realm === realm) && (!diff || m.diff === diff)), pick = (set: Record<string, unknown>) => { if (!host) return; play('pick'); void room({ do: 'set', set }); shutSheet(); };
  return <section class="picker" role="dialog" aria-label="Choose a map"><header><h2>{host ? 'Choose a map' : 'All maps'}</h2><p>{plural(l.length, 'map')} for {n} players</p><button type="button" class="x" aria-label="Close" onClick={shutSheet}><Icon n="x" s={24} /></button></header>
    <div class="filters"><Seg label="Difficulty" v={diff} set={setDiff} opts={[['', 'Any'], ['Medium', 'Medium'], ['Hard', 'Hard'], ['Brutal', 'Brutal']]} /><Info t="Difficulty" x={Object.entries(DIFF_SAYS).map(([k, t]) => <p><strong>{k}.</strong> {t}</p>)} />
      <div class="realms" role="group" aria-label="Realm"><button type="button" class={`chip${realm ? '' : ' on'}`} aria-pressed={!realm} onClick={() => setRealm('')}>All realms</button>{Object.entries(REALMS).map(([k, r]) => <span class={`chip${realm === k ? ' on' : ''}`}><button type="button" aria-pressed={realm === k} onClick={() => { play('tap'); setRealm(realm === k ? '' : k); }}><i style={{ background: `linear-gradient(135deg,${dress(k).top.W} 50%,${dress(k).sea[1]} 50%)` }} />{r.name}</button><Info t={r.name} x={<RealmTip k={k} />} /></span>)}</div></div>
    <div class="grid"><div class={`mapc rnd${s.map === 'random' && s.realm === realm && s.diff === diff ? ' on' : ''}`}><button type="button" disabled={!host || !l.length} onClick={() => pick({ map: 'random', realm, diff })}><span class="dice"><Icon n="dice" s={46} /></span><b>Random</b><small>{realm || diff ? `One of the ${l.length} below` : 'A surprise when you start'}</small></button></div>
      {l.map((m) => <div class={`mapc${s.map === m.id ? ' on' : ''}`} key={m.id}><button type="button" disabled={!host} onClick={() => pick({ map: m.id })}><Mini id={m.id} w={176} h={112} /><b>{m.name}</b><small>{REALMS[m.realm].name}</small><Pips d={m.diff} /></button><Info t={m.name} x={<MapTip m={m} />} /></div>)}
      {!l.length && <p class="empty">No map in this realm has that difficulty for {n} players. Try another filter.</p>}</div></section>;
}
