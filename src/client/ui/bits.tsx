// Small pieces every screen uses.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { COLORS, RN, type Cost } from '../../engine/defs';
import type { Hand } from '../../engine/types';
import { RCOL } from '../colors';
import { Icon } from '../icons';
import { LOOKS, type LookId } from '../look';
import { play } from '../sound';
import { S, bump, serverNow, setOpt } from '../store';

/* ------------------------------------------------------------------ info icon + one shared popover */
interface Tip { el: HTMLElement; t: string; x: ComponentChildren; pin: boolean }
let tip: Tip | null = null; const same = (el: EventTarget | null) => tip?.el === el;
const show = (el: HTMLElement, t: string, x: ComponentChildren, pin: boolean) => { tip = { el, t, x, pin }; bump(); };
export const hideTip = (all = true) => { if (tip && (all || !tip.pin)) { tip = null; bump(); } };
/** The small round i. Hover with a mouse, or tap: it explains the thing beside it in plain words. */
export function Info({ t, x, c = '' }: { t: string; x: ComponentChildren; c?: string }) {
  return <button type="button" class={`info ${c}`} aria-label={`What is ${t}?`} aria-expanded={false}
    onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(e.currentTarget, t, x, false); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideTip(false); }}
    onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget, t, x, false); }} onBlur={() => hideTip()}
    onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (same(e.currentTarget) && tip!.pin) hideTip(); else show(e.currentTarget, t, x, true); }}>
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9.2" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M11 10v5.4M11 6.5v.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" /></svg>
  </button>;
}
export function TipHost() {
  const ref = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ l: number; t: number } | null>(null), k = tip;
  useLayoutEffect(() => { const d = ref.current; if (!k || !d) { setAt(null); return; } const r = k.el.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight, l = Math.min(innerWidth - w - 10, Math.max(10, r.left + r.width / 2 - w / 2)), up = r.top - h - 8, dn = r.bottom + 8; setAt({ l, t: up > 10 ? up : Math.min(dn, innerHeight - h - 10) }); }, [k?.el, k?.t]);
  useEffect(() => { const off = (e: Event) => { if (tip && !(e.target as HTMLElement).closest?.('.info')) hideTip(); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && tip) { hideTip(); e.stopImmediatePropagation(); } }; addEventListener('pointerdown', off, true); addEventListener('scroll', off, true); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', off, true); removeEventListener('scroll', off, true); removeEventListener('keydown', esc, true); }; }, []);
  if (!k || !k.el.isConnected) return null;
  return <div ref={ref} class="tip" role="tooltip" style={{ left: `${at?.l ?? 0}px`, top: `${at?.t ?? 0}px`, visibility: at ? 'visible' : 'hidden' }}><b>{k.t}</b><div>{k.x}</div></div>;
}

/* ------------------------------------------------------------------ buttons and choices */
/** Whatever only just appeared under a finger can't have been meant. Put this on `onClickCapture`: taps in the first moment after `what` changed do nothing. */
export function useCalm(what: string, ms = 380) { const r = useRef({ what: '', at: 0 }); if (r.current.what !== what) r.current = { what, at: performance.now() }; return (e: Event) => { if (e.timeStamp - r.current.at < ms) { e.stopPropagation(); e.preventDefault(); } }; }
export function Btn({ n, k = '', ic, on, off, why, title, id, small }: { n?: ComponentChildren; k?: string; ic?: string; on: (e: Event) => unknown; off?: boolean; why?: string; title?: string; id?: string; small?: ComponentChildren }) {
  return <button type="button" id={id} class={`btn ${k}`} disabled={off} title={why || title} aria-label={title} onClick={(e) => { play('tap'); void on(e); }}>{ic && <Icon n={ic} s={20} />}{(n || small) && <span>{n}{small && <small>{small}</small>}</span>}</button>;
}
export function Seg<T>({ v, opts, set, off, label }: { v: T; opts: readonly [T, ComponentChildren][]; set: (v: T) => void; off?: boolean; label: string }) {
  return <div class="seg" role="radiogroup" aria-label={label}>{opts.map(([k, n]) => <button type="button" role="radio" aria-checked={k === v} disabled={off && k !== v} class={k === v ? 'on' : ''} onClick={() => { if (!off && k !== v) { play('tap'); set(k); } }}>{n}</button>)}</div>;
}
/** How the whole game is drawn, on this screen only. */
export const LookPick = () => <Seg<LookId> label="Look" v={S.opts.look} set={(look) => setOpt({ look })} opts={LOOKS.map((l) => [l.id, l.n] as const)} />;
export const LookInfo = () => <Info t="Look" x={<>{LOOKS.map((l) => <p><strong>{l.n}.</strong> {l.x}</p>)}<p>Only your own screen changes. Everyone picks their own, and you can switch at any time, even in the middle of a game.</p></>} />;
/** For "twice a round" and the like. */
export const TIMES = ['never', 'once', 'twice', 'three times'];
export const Switch = ({ v, set, off, label }: { v: boolean; set: (v: boolean) => void; off?: boolean; label: string }) => <button type="button" class={`switch${v ? ' on' : ''}`} role="switch" aria-checked={v} aria-label={label} disabled={off} onClick={() => { play('tap'); set(!v); }}><i /></button>;

/* ------------------------------------------------------------------ players, prices and cards */
export const Crest = ({ c, n, s = 34, id, k = '' }: { c: number; n?: ComponentChildren; s?: number; id?: string; k?: string }) => <span class={`crest ${k}`} id={id} style={{ '--c': COLORS[c], '--s': `${s}px` } as any}><b>{n}</b></span>;
const split = (cols: number[]) => (cols.length === 1 ? RCOL[cols[0]] : `linear-gradient(135deg,${cols.map((r, i) => `${RCOL[r]} ${(i * 100) / cols.length}% ${((i + 1) * 100) / cols.length}%`).join(',')})`);
/** A price as coloured cards. A split card means any of those colours will do. */
export function Price({ c }: { c: Cost }) {
  const l: { n: number; t: string; cols: number[] }[] = []; for (const [i, n] of Object.entries(c.fix ?? {})) l.push({ n: n!, t: RN[+i], cols: [+i] });
  if (c.cs) l.push({ n: c.cs, t: 'Clay or Stone', cols: [1, 2] }); if (c.mat) l.push({ n: c.mat, t: c.mat > 1 ? 'materials' : 'any material', cols: [0, 1, 2] }); if (c.food) l.push({ n: c.food, t: c.food > 1 ? 'food' : 'any food', cols: [3, 4, 5] }); if (c.foods) l.push({ n: c.foods, t: c.foods > 1 ? 'different foods' : 'any food', cols: [3, 4, 5] }); if (c.diff) l.push({ n: c.diff, t: 'different cards', cols: [0, 3, 6] });
  return <span class="price">{l.map((x) => <span><i style={{ background: split(x.cols) }}>{x.cols.length === 1 ? <Icon n={`r${x.cols[0]}`} s={15} /> : null}</i>{x.n} {x.t}</span>)}</span>;
}
/** Cards as small coloured pills with a count. */
export const Cards = ({ h, none = 'nothing' }: { h: Hand; none?: string }) => <span class="cards">{h.some((n) => n > 0) ? h.map((n, r) => (n > 0 ? <span class="pill" style={{ background: RCOL[r] }}><Icon n={`r${r}`} s={17} />{n} {RN[r]}</span> : null)) : none}</span>;
/** Seven piles to pick cards from: tap a pile to add one, tap the minus to take it back. */
export function Pick({ v, max, set, label, only, full }: { v: Hand; max?: Hand; set: (h: Hand) => void; label: string; only?: number[]; full?: boolean }) {
  const add = (r: number, d: number) => { play('tap'); const h = [...v]; h[r] += d; set(h); };
  return <div class="pick" role="group" aria-label={label}>{RN.map((n, r) => { if (only && !only.includes(r)) return null; const top = max ? max[r] : 9, no = v[r] >= top || !!full; return <div class={`pk${v[r] ? ' on' : ''}${max && !max[r] ? ' nil' : ''}`} style={{ '--c': RCOL[r] } as any}>
    <button type="button" class="add" disabled={no} aria-label={`Add 1 ${n}`} onClick={() => add(r, 1)}><b>{v[r] || (max ? '' : '+')}</b><Icon n={`r${r}`} s={22} /><small>{n}</small>{max && <em>{max[r] - v[r]} left</em>}</button>
    <button type="button" class="less" disabled={!v[r]} aria-label={`Take back 1 ${n}`} onClick={() => add(r, -1)}><Icon n="minus" s={16} /></button></div>; })}</div>;
}

/* ------------------------------------------------------------------ time */
export function useTick(ms: number, on = true) { const [, f] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => f((n) => n + 1), ms); return () => clearInterval(t); }, [ms, on]); }
/** Seconds left until a server time, as a small ring. */
export function Ring({ ends }: { ends: number }) {
  const live = ends > 0 && !S.room?.paused, full = useRef({ ends: 0, of: 60 }); useTick(250, live); if (!live) return null; if (full.current.ends !== ends) full.current = { ends, of: Math.max(10, (ends - serverNow()) / 1000) }; const of = full.current.of, left = Math.max(0, (ends - serverNow()) / 1000), k = Math.min(1, left / Math.max(1, of)), c = 2 * Math.PI * 13;
  return <span class={`ring${left < 10 ? ' hot' : ''}`} role="timer" aria-label={`${Math.ceil(left)} seconds left`}><svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="13" /><circle cx="17" cy="17" r="13" stroke-dasharray={`${c * k} ${c}`} transform="rotate(-90 17 17)" /></svg><b>{left > 99 ? '' : Math.ceil(left)}</b></span>;
}
/** A panel that slides in from the side, or from below on a tall screen. */
export function Panel({ title, info, close, children, k = '', foot }: { title: ComponentChildren; info?: ComponentChildren; close?: () => void; children: ComponentChildren; k?: string; foot?: ComponentChildren }) {
  return <section class={`sheet ${k}`} role="dialog" aria-label={typeof title === 'string' ? title : undefined}><header><h2>{title}</h2>{info}{close && <button type="button" class="x" aria-label="Close" onClick={() => { play('tap'); close(); }}><Icon n="x" s={22} /></button>}</header><div class="body">{children}</div>{foot && <footer>{foot}</footer>}</section>;
}
export const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
/* ------------------------------------------------------------------ full screen */
const D = document as any, R = document.documentElement as any;
export const canFull = () => !!(R.requestFullscreen || R.webkitRequestFullscreen), isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
export function goFull(on = true) { try { const p = on ? (R.requestFullscreen ? R.requestFullscreen({ navigationUI: 'hide' }) : R.webkitRequestFullscreen?.()) : (D.exitFullscreen ? D.exitFullscreen() : D.webkitExitFullscreen?.()); p?.catch?.(() => {}); } catch { /* the browser said no */ } }
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { document.documentElement.classList.toggle('fs', isFull()); bump(); });
