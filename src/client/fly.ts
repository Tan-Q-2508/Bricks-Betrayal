// Cards and tokens that travel across the screen, so nothing ever just appears or vanishes.
import { face, famOf } from './cards';
import { RCOL } from './colors';

export interface Pt { x: number; y: number }
let layer: HTMLElement | null = null, rate = 1; const live = new Set<Animation>();
const root = () => (layer ??= document.getElementById('fly') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fly' })));
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/** The middle of something on screen, by its id, or null when it isn't there. */
export function mid(id: string): Pt | null { const r = document.getElementById(id)?.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.right > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
/** A player's crest. Mine is the row of cards at the bottom, so cards land on the right pile. */
export const seatAt = (p: number, me: number, res = -1): Pt => (p === me ? (res >= 0 ? mid('card-' + res) : mid('hand')) : null) ?? mid('crest-' + p) ?? { x: innerWidth / 2, y: 30 };
export const bankAt = (): Pt => mid('bank') ?? { x: innerWidth / 2, y: 70 };
export const setRate = (r: number) => { rate = r; for (const a of live) a.playbackRate = r; };
/** Jumps every card that is still in the air to where it was going. */
export const landAll = () => { for (const a of [...live]) a.finish(); };

/** One card travels in an arc. `res` is a resource, or -1 for a card nobody may see. */
export function fly(from: Pt, to: Pt, res: number, delay = 0, o: { ms?: number; big?: boolean; html?: string } = {}): Promise<void> {
  if (document.hidden) return Promise.resolve(); const d = document.createElement('div'); d.className = `fc${res < 0 ? ' back' : ''}${o.big ? ' big' : ''}`; d.style.setProperty('--c', res < 0 ? '#1d5661' : RCOL[res]); d.innerHTML = o.html ?? `<svg viewBox="0 0 24 24"><use href="#i-${res < 0 ? 'crown' : 'r' + res}"/></svg>`;
  root().append(d); const far = Math.hypot(to.x - from.x, to.y - from.y), lift = Math.min(150, 40 + far * 0.22), ms = o.ms ?? Math.min(900, 480 + far * 0.45), k: Keyframe[] = [], N = 10, lean = (to.x - from.x) / 60;
  for (let i = 0; i <= N; i++) { const t = i / N, s = t * t * (3 - 2 * t), x = from.x + (to.x - from.x) * s, y = from.y + (to.y - from.y) * s - Math.sin(s * Math.PI) * lift, z = t < 0.18 ? 0.4 + (t / 0.18) * 0.75 : t > 0.85 ? 1.15 - ((t - 0.85) / 0.15) * 0.5 : 1.15; k.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${z.toFixed(2)}) rotate(${(Math.sin(s * Math.PI) * lean).toFixed(1)}deg)`, opacity: t === 0 ? 0 : t < 1 ? 1 : 0.15 }); }
  if (calm()) k.splice(1, k.length - 2); const a = d.animate(k, { duration: ms, delay, easing: 'linear', fill: 'both' }); a.playbackRate = rate; live.add(a);
  return a.finished.then(() => {}, () => {}).then(() => { live.delete(a); d.remove(); });
}
/** Many cards, one after the other. More than five of a kind travel as five. */
export function flyHand(h: number[], from: (res: number) => Pt, to: (res: number) => Pt, gap = 70, delay = 0, hide = false): Promise<unknown> {
  const p: Promise<void>[] = []; let i = 0; h.forEach((n, r) => { for (let k = 0; k < Math.min(5, n); k++) p.push(fly(from(r), to(r), hide ? -1 : r, delay + i++ * gap)); }); return Promise.all(p);
}
/** Cards nobody may see. */
export const flyBacks = (n: number, from: Pt, to: Pt, gap = 80, delay = 0) => Promise.all(Array.from({ length: Math.min(6, n) }, (_, i) => fly(from, to, -1, delay + i * gap)));

/* ------------------------------------------------------------------ centre stage */
const run = (d: Element, k: Keyframe[], ms: number, delay = 0, easing = 'linear') => { const a = d.animate(k, { duration: ms, delay, easing, fill: 'both' }); a.playbackRate = rate; live.add(a); return a.finished.then(() => {}, () => {}).then(() => { live.delete(a); }); };
/** Where the open middle of the screen starts, just below the banner. */
const under = async () => { await new Promise((r) => setTimeout(r, 45)); const b = document.querySelector<HTMLElement>('.banner'); return Math.max(b ? b.offsetTop + b.offsetHeight + ((b.offsetParent as HTMLElement | null)?.getBoundingClientRect().top ?? 0) : 0, 96) + 10; };
export interface Side { name: string; col?: string; ic?: string; at: (res: number) => Pt | null }
const esc = (t: string) => t.replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`), half = (s: Side) => `<span>${s.col ? `<u class="crest" style="--c:${s.col};--s:50px"></u>` : `<u class="dic"><svg viewBox="0 0 24 24"><use href="#i-${s.ic}"/></svg></u>`}<em>${esc(s.name)}</em></span>`;
/** Two sides, and the cards that change hands between them. They stop in the middle so everyone can read them. */
export async function deal(a: Side, b: Side, give: number[], want: number[] = [], bad = false): Promise<void> {
  if (document.hidden) return; const top = await under(), box = document.createElement('div'); box.className = `deal${bad ? ' bad' : ''}`; box.innerHTML = half(a) + '<i></i>' + half(b); box.style.top = `${top}px`; root().append(box);
  const [A, B] = [...box.querySelectorAll('u')].map((x) => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), L = box.getBoundingClientRect(), two = give.length > 0 && want.length > 0, still = calm(), all: Promise<unknown>[] = [run(box, [{ opacity: 0, transform: 'translateX(-50%) scale(.86)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)' }], 200, 0, 'cubic-bezier(.2,1.4,.4,1)')];
  const row = (l: number[], from: Pt, to: Pt, y: number, end: Side) => { const n = Math.min(6, l.length), gap = Math.min(46, (L.width - 190) / Math.max(1, n)); l.slice(0, n).forEach((res, i) => { const d = document.createElement('div'), x = L.left + L.width / 2 + (i - (n - 1) / 2) * gap; d.className = `fc${res < 0 ? ' back' : ''}`; d.style.setProperty('--c', res < 0 ? '#1d5661' : RCOL[res]); d.innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-${res < 0 ? 'crown' : 'r' + res}"/></svg>${i === n - 1 && l.length > n ? `<q>+${l.length - n}</q>` : ''}`; root().append(d); const T = (p: Pt, s: number) => `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) scale(${s})`, m = { x, y }, e = 'cubic-bezier(.4,0,.2,1)';
    all.push(run(d, still ? [{ transform: T(m, 1), opacity: 1 }, { transform: T(m, 1), opacity: 1 }] : [{ transform: T(from, 0.3), opacity: 0, easing: e }, { transform: T(m, 1), opacity: 1, offset: 0.27 }, { transform: T(m, 1.04), opacity: 1, offset: 0.62, easing: e }, { transform: T(to, 0.5), opacity: 1, offset: 0.97 }, { transform: T(to, 0.4), opacity: 0 }], 1500, 130 + i * 60).then(() => { d.remove(); const go = still ? null : end.at(res); return go ? fly(to, go, res, 0, { ms: 460 }) : undefined; })); }); };
  const y = L.top + L.height / 2 - 2; row(give, A, B, two ? y - 28 : y, b); row(want, B, A, y + 28, a);
  await run(box, [{ opacity: 1 }, { opacity: 1 }], 1500 + 60 * Math.max(give.length, want.length)); void run(box, [{ opacity: 1, transform: 'translateX(-50%) scale(1)' }, { opacity: 0, transform: 'translateX(-50%) scale(.94)' }], 260, 0, 'ease-in').then(() => box.remove()); await Promise.all(all);
}
const icon = (n: string) => `<svg viewBox="0 0 24 24"><use href="#i-${n}"/></svg>`, open = async (cls: string, html: string) => { const top = await under(), box = document.createElement('div'); box.className = `deal ${cls}`; box.innerHTML = html; box.style.top = `${top}px`; root().append(box); void run(box, [{ opacity: 0, transform: 'translateX(-50%) scale(.86)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)' }], 200, 0, 'cubic-bezier(.2,1.4,.4,1)'); return box; };
const shut = (box: Element, ms: number) => run(box, [{ opacity: 1 }, { opacity: 1 }], ms).then(() => run(box, [{ opacity: 1, transform: 'translateX(-50%) scale(1)' }, { opacity: 0, transform: 'translateX(-50%) scale(.94)' }], 260, 0, 'ease-in')).then(() => box.remove());
/** Two people bound by a pact, a pact torn apart, or one pointing at the other. */
export async function bond(a: Side, b: Side, how: 'join' | 'snap' | 'point', ms = 2000): Promise<void> {
  if (document.hidden) return; const box = await open(`bond ${how}${how === 'join' ? '' : ' bad'}`, `${half(a)}<i class="l"></i><i class="r"></i>${half(b)}<b class="seal">${icon(how === 'point' ? 'eye' : 'pact')}</b>${how === 'snap' ? `<b class="seal two">${icon('pact')}</b><b class="cut">${icon('knife')}</b><b class="word">Broken</b>` : ''}`), q = (s: string) => box.querySelector(s)!, [l, r, s] = [q('.l'), q('.r'), q('.seal')], M = 'translate(-50%,-50%)', still = calm();
  if (how === 'join') { if (!still) { void run(l, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 420, 160, 'ease-out'); void run(r, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 420, 160, 'ease-out'); void run(s, [{ transform: `${M} scale(2.6) rotate(-30deg)`, opacity: 0 }, { transform: `${M} scale(.9) rotate(0deg)`, opacity: 1, offset: 0.75 }, { transform: `${M} scale(1)`, opacity: 1 }], 420, 520, 'ease-in'); } }
  else if (how === 'point') { if (!still) { void run(r, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(1)' }], 1); void run(s, [{ transform: `translate(calc(-50% - 110px),-50%) scale(.4)`, opacity: 0 }, { transform: `translate(calc(-50% + 34px),-50%) scale(1.15)`, opacity: 1, offset: 0.7 }, { transform: `translate(calc(-50% + 26px),-50%) scale(1)`, opacity: 1 }], 620, 200, 'cubic-bezier(.5,0,.2,1)'); } void run(box.querySelectorAll('.crest')[1], [0, 1, -1, 1, 0].map((k) => ({ transform: `translateX(${k * 5}px)` })), 340, 800); }
  else { const c = q('.cut'); void run(q('.word'), [{ opacity: 0, transform: `${M} scale(.7)` }, { opacity: 1, transform: `${M} scale(1)` }], 260, still ? 0 : 1250, 'ease-out'); if (still) { (s as HTMLElement).style.opacity = '0'; } else { void run(c, [{ transform: `${M} translate(46px,-74px) rotate(40deg) scale(1.5)`, opacity: 0 }, { transform: `${M} rotate(0deg) scale(1.15)`, opacity: 1, offset: 0.33 }, { transform: `${M} rotate(0deg) scale(1.15)`, opacity: 1, offset: 0.82 }, { transform: `${M} translate(-16px,26px) scale(1.05)`, opacity: 0 }], 800, 420); void run(s, [{ transform: M, opacity: 1 }, { transform: `${M} translate(-34px,44px) rotate(-50deg)`, opacity: 0 }], 620, 680, 'ease-in'); void run(q('.two'), [{ transform: M, opacity: 1 }, { transform: `${M} translate(34px,44px) rotate(50deg)`, opacity: 0 }], 620, 680, 'ease-in'); void run(l, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 420, 700, 'ease-in'); void run(r, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 420, 700, 'ease-in'); } }
  await shut(box, ms);
}
/** The votes turn over one at a time, and only then does everyone learn the truth. */
export async function votes(who: Side, yes: number, no: number, end: string, sub: string, good: boolean, mark: string, ms = 3500): Promise<void> {
  if (document.hidden) return; const n = yes + no, order = Array.from({ length: n }, (_, i) => i < yes).map((v, i) => ({ v, k: (i * 7 + 3) % 11 })).sort((a, b) => a.k - b.k).map((x) => x.v), box = await open('votes', `${half(who)}<div><p>${order.map((v) => `<u class="tok ${v ? 'yes' : 'no'}">${icon(v ? 'eye' : 'x')}</u>`).join('')}</p><strong class="${good ? 'good' : 'bad'}">${esc(end)}</strong><small>${esc(sub)}</small></div>`), still = calm(), gap = Math.min(240, 1300 / Math.max(1, n));
  box.querySelectorAll('.tok').forEach((t, i) => void run(t, still ? [{ opacity: 1 }, { opacity: 1 }] : [{ transform: 'rotateY(90deg) scale(.6)', opacity: 0 }, { transform: 'rotateY(0deg) scale(1.15)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 260, 300 + i * gap)); const at = still ? 0 : 520 + n * gap;
  for (const x of box.querySelectorAll('strong,small')) void run(x, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 300, at, 'ease-out'); const c = box.querySelector('.crest')!; c.innerHTML = icon(mark); void run(c.firstElementChild!, [{ opacity: 0, transform: 'scale(2.4)' }, { opacity: 1, transform: 'scale(1)' }], 260, at, 'ease-in'); await shut(box, ms);
}
/** A Well card comes out of a player's hand, turns over in the middle of the screen, and is gone. */
export async function reveal(k: string, from: Pt): Promise<void> {
  if (document.hidden) return; const top = await under(), d = document.createElement('div'), low = document.querySelector('.dock')?.getBoundingClientRect().top ?? innerHeight, w = Math.min(200, innerWidth * 0.44, (low - top - 12) / 1.42), m = { x: innerWidth / 2, y: (top + low) / 2 }; d.className = 'flip'; d.style.setProperty('--w', `${w}px`); d.innerHTML = `<div class="wface ${famOf(k)}">${face(k)}</div><div class="wback"><svg viewBox="0 0 24 24"><use href="#i-crown"/></svg></div>`; root().append(d);
  const T = (p: Pt, s: number, r: number) => `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) perspective(900px) scale(${s}) rotateY(${r}deg)`;
  if (calm()) await run(d, [{ transform: T(m, 1, 0), opacity: 1 }, { transform: T(m, 1, 0), opacity: 1 }], 1900);
  else { await run(d, [{ transform: T(from, 0.04, 180) }, { transform: T({ x: (from.x + m.x) / 2, y: (from.y + m.y) / 2 - 60 }, 0.66, 165), offset: 0.45 }, { transform: T(m, 1.07, 0), offset: 0.88 }, { transform: T(m, 1, 0) }], 760, 0, 'cubic-bezier(.3,.1,.3,1)'); await run(d, [{ transform: T(m, 1, 0) }, { transform: T({ x: m.x, y: m.y - 5 }, 1.015, -3) }], 1150, 0, 'ease-in-out'); await run(d, [{ transform: T({ x: m.x, y: m.y - 5 }, 1.015, -3), opacity: 1 }, { transform: T({ x: m.x, y: m.y - 46 }, 1.16, 0), opacity: 0 }], 300, 0, 'ease-in'); }
  d.remove();
}
