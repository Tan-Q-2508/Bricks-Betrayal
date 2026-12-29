// What the screens show. `live` is the newest state from the server; `g` is what has been played on screen so far.
import { useEffect, useState } from 'preact/hooks';
import type { Game, GEvent, Player, Settings } from '../engine/types';
import type { PrivateGame, PublicGame } from '../engine/view';
import type { Say } from './say';

export interface Member { name: string; color: number; bot: boolean; team: number; conn: boolean; watch: boolean }
export interface Shared { code: string; host: string; phase: 'lobby' | 'game'; set: Settings; paused: boolean; gameNo: number; now: number; busy: number; turnEnd: number; pendEnd: number; members: Member[]; game: PublicGame | null; ev: GEvent[] }
export type PlayerView = Player & { n: number; nc: number };
export type View = Omit<Game, 'players'> & { players: PlayerView[]; omen: string; secrets: number; my: PrivateGame };
export type Mode = { k: 'camp' | 'town' | 'hold' | 'road' | 'brace' | 'beacon' | 'stir' | 'hunt' | 'tile' | 'spot'; sel: string; title: string; hint: string; go: string; pick: (id: string) => void; cancel?: () => void; info?: (id: string) => string };

export const S = {
  screen: 'home' as 'home' | 'lobby' | 'game', name: '', code: '', room: null as Shared | null, live: null as View | null, g: null as View | null, me: -1, skew: 0,
  conn: 'off' as 'off' | 'on' | 'retry', gone: '', low: false, sheet: '', arg: null as any, mode: null as Mode | null, mini: false, tile: -1,
  now: null as (Say & { id: number; ms: number; big: boolean }) | null, log: [] as { id: number; r: number; s: Say }[], toasts: [] as { id: number; text: string; bad?: boolean }[], doing: {} as Record<string, { k: string; at: number }>,
  away: [] as Say[], playing: false, stage: '' as '' | 'round' | 'half' | 'sent' | 'votes' | 'paid', then: -1, num: 0, opts: { sound: true, follow: true, quality: 'auto' as 'auto' | 'high' | 'low', full: true, hints: true, moved: false, look: 'paint' as 'model' | 'comic' | 'paint' },
  /** The look whose lettering has arrived: 0 model, 1 comic, 2 painted. `picked` once this player chose a look; until then it is the painted one. */
  look: 0, picked: false,
};
export const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
try {
  const { look, ...o } = JSON.parse(localStorage.getItem('bb.opts') ?? '{}'), l = localStorage.getItem('bb.look') || (look === 'model' ? '' : look); // Model came first once and was saved with the other options, whether anyone had picked it or not
  Object.assign(S.opts, o); if (['model', 'comic', 'paint'].includes(l)) { S.opts.look = l; S.picked = true; keep('bb.look', l); } S.name = localStorage.getItem('bb.name') ?? '';
} catch { /* private mode */ }

const subs = new Set<() => void>(); let due = false;
/** Redraws the screens, at most once per frame. */
export function bump() { if (due) return; due = true; queueMicrotask(() => { due = false; subs.forEach((f) => f()); }); }
export function set(p: Partial<typeof S>) { Object.assign(S, p); bump(); }
/** Changes one of my own options. They stay on this device. The look is saved apart, and only once it is picked. */
export function setOpt(p: Partial<typeof S.opts>) { Object.assign(S.opts, p); keep('bb.opts', JSON.stringify({ ...S.opts, look: undefined })); bump(); }
export function useStore() { const [, f] = useState(0); useEffect(() => { const g = () => f((n) => n + 1); subs.add(g); return () => { subs.delete(g); }; }, []); return S; }
let tid = 1;
export function toast(text: string, bad = false, ms = 3600) { const id = tid++; if (S.toasts.some((t) => t.text === text)) return; S.toasts = [...S.toasts.slice(-2), { id, text, bad }]; bump(); setTimeout(() => { S.toasts = S.toasts.filter((t) => t.id !== id); bump(); }, ms); }
/** Panels that only show something. They open at any time, also in the middle of picking a place; the others wait until the place is picked. */
export const READ = new Set(['log', 'about', 'rules', 'options', 'player']);
export const open = (sheet: string, arg: any = null) => { if (!S.mode || READ.has(sheet)) set({ sheet, arg }); };
export const shutSheet = () => set({ sheet: '', arg: null });

/** Joins what everyone sees with what only this player sees, in the shape the rules expect. */
export function merge(p: PublicGame, my: PrivateGame): View {
  const players = p.players.map((P, i) => (i === my.i ? { ...P, hand: my.hand!, cards: (my as any).cards, ambition: (my as any).ambition } : P));
  return { ...p, players, my, nextSky: '', lastSky: '', drifts: 0, deck: [], rng: 1, votes: {}, bids: {}, honours: [], turtle: {}, v: 1, ev: [], deadline: 0, cine: 0, whisper: (my as any).whisper ?? 0 } as unknown as View;
}
export const serverNow = () => Date.now() + S.skew;
export const isHost = () => !!S.room && S.room.host.toLowerCase() === S.name.toLowerCase();
