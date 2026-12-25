// Cards and tokens that travel across the screen, so nothing ever just appears or vanishes.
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
