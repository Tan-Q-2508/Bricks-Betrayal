// Loads the 3D island after the first screen is up, and keeps it showing the right map.
import { DEFAULTS } from '../engine/defs';
import { autoMove, botMove } from '../engine/bot';
import { act, newGame } from '../engine/game';
import { publicGame } from '../engine/view';
import { mapById } from '../engine/maps';
import { attach, showing } from './director';
import { tooHeavy } from './look';
import { showcase } from './show';
import { S, keep, set, toast } from './store';
import { Stage, movesCamera } from './stage';

let stage: Stage | null = null, shown = '', quality = '';
/** A small village on a map, so the first island you see already lives. */
function village(id: string, lived: boolean) { const m = mapById(id)!, n = lived ? Math.min(4, m.max) : 2, g = newGame('show', 7, { ...DEFAULTS, map: id, creatures: 'few', acts: 'off' }, Array.from({ length: n }, (_, k) => ({ name: '', color: [0, 1, 2, 5][k], bot: true, team: 0 }))); if (lived) for (let i = 0; i < 260 && g.phase !== 'over'; i++) for (let p = 0; p < n; p++) { const a = botMove(g, p) ?? autoMove(g, p); if (a) { act(g, p, a); break; } } return JSON.parse(JSON.stringify(publicGame(g))); }
export async function mount() {
  await Promise.all([document.fonts.load('800 80px Grenze'), document.fonts.load('700 20px "Alegreya Sans"')]).catch(() => 0);
  try { stage = new Stage(document.getElementById('stage')!); } catch (e) { console.error(e); set({ gone: 'This browser can\'t show 3D graphics. Update it, or try Safari or Chrome.' }); return; }
  stage.b.onTile = (id) => { if (S.screen === 'game' && !S.mode && (id >= 0 || S.tile >= 0)) set({ tile: S.tile === id ? -1 : id }); }; stage.b.onMove = () => { if (S.tile >= 0) set({ tile: -1 }); }; stage.b.onMiss = () => toast('Tap one of the marked places.'); stage.b.onNear = () => toast('Closer now. Tap the exact place.'); stage.b.onLow = (low) => { if (S.low !== low) set({ low }); }; stage.b.onHeavy = tooHeavy; attach(stage, movesCamera); refresh(); document.documentElement.classList.add('ready');
}
/** An iPad sometimes throws the 3D memory away while the page sleeps. It normally comes back by itself. If it doesn't, the page starts afresh, and the player is back in the seat at once. */
let lost = 0;
setInterval(() => {
  if (!stage || document.hidden || !stage.b.ren.getContext().isContextLost()) { lost = 0; return; } lost ||= Date.now(); if (Date.now() - lost < 5000) return;
  try { if (Date.now() - Number(sessionStorage.getItem('bb.fresh') ?? 0) < 90_000) return; sessionStorage.setItem('bb.fresh', String(Date.now())); } catch { return; } keep('bb.at', String(Date.now())); location.reload();
}, 1000);
/** Called after every redraw: new map, new look, new quality, room for the panels. */
export function refresh() {
  const b = stage?.b; if (!b) return; if (quality !== S.opts.quality) { quality = S.opts.quality; b.setQuality(S.opts.quality); } b.setLook(S.look); if (S.screen !== 'game' || !showing()) b.redress(); const game = S.screen === 'game'; b.turning = !game; pads(); if (game) { shown = ''; return; }
  const id = showcase(), key = `${S.screen}${id}`; if (key === shown) return; shown = key; b.setMarks([], null); b.sync(village(id, S.screen === 'home')); b.orbit();
}
let last = '';
function pads() {
  const b = stage!.b, w = innerWidth, h = innerHeight, p = { l: 0, t: 0, r: 0, b: 0 }, wide = w > h; document.querySelectorAll<HTMLElement>('[data-pad]').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width) return; const k = e.dataset.pad!; if (k === 'l') { if (wide && r.width < w * 0.6) p.l = Math.max(p.l, r.right); else if (S.screen === 'game') p.t = Math.max(p.t, r.bottom); else p.b = Math.max(p.b, h - r.top); } else if (k === 'r') { if (wide && r.width < w * 0.6) p.r = Math.max(p.r, w - r.left); else p.b = Math.max(p.b, h - r.top); } else if (k === 't') p.t = Math.max(p.t, r.bottom); else p.b = Math.max(p.b, h - r.top); });
  const c = S.screen === 'game' ? document.querySelector<HTMLElement>('.choice') : null; if (c && c.offsetTop - p.t > h * 0.3) p.b = Math.max(p.b, h - c.offsetTop); // the island moves up while there is something to choose, if enough room is left
  if (S.screen === 'game' && S.sheet && wide) { const r = document.querySelector('.sheet')?.getBoundingClientRect(); if (r) p.r = Math.max(p.r, w - r.left + 14); } for (const k of ['l', 't', 'r', 'b'] as const) p[k] = Math.round(p[k]); if (p.l + p.r > w * 0.8) p.l = p.r = 0; if (p.t + p.b > h * 0.8) { p.t = Math.min(p.t, h * 0.3); p.b = Math.min(p.b, h * 0.4); }
  if (S.screen === 'game' && !wide) p.t += 46; // the status chips have a row of their own there
  const a = S.screen === 'game' && wide ? document.querySelector('.corner')?.getBoundingClientRect() : null, d = document.querySelector('.dock')?.getBoundingClientRect(), R = a ? Math.round(a.right) : 0, T = a ? Math.round(a.bottom + 12) : 0, D = d ? Math.round(d.top - 12) : 0;
  b.chips = a && d ? { t: [R - 190, T, R, T + 126], b: [R - 190, D - 126, R, D] } : null; const key = JSON.stringify([p, w, h, b.chips]); if (key !== last) { last = key; b.setPad(p); }
}
