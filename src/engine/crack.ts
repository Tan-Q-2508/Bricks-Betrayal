// Where the land gives way. Every game cracks along its own lines, so nobody can learn what a map will do next.
import { NB, isWater } from './hex';
import type { Tile } from './types';

/** Groups of tiles that hang together above the water, biggest first. */
export function islands(tiles: Tile[]): Tile[][] {
  const at = new Map(tiles.filter((t) => !isWater(t.t)).map((t) => [`${t.q},${t.r}`, t])), seen = new Set<Tile>(), out: Tile[][] = [];
  for (const t of at.values()) { if (seen.has(t)) continue; const c = [t]; seen.add(t); for (let i = 0; i < c.length; i++) for (const [q, r] of NB) { const o = at.get(`${c[i].q + q},${c[i].r + r}`); if (o && !seen.has(o)) { seen.add(o); c.push(o); } } out.push(c); }
  return out.sort((a, b) => b.length - a.length);
}
/** Splits one landmass along a random wavy line. Returns the smaller side, or null when the piece would be too small, too big or in bits. */
export function cut(rand: () => number, land: Tile[]): Tile[] | null {
  if (land.length < 8) return null; const m = land[Math.floor(rand() * land.length)], a = rand() * 6.2832, bend = rand() * 1.3, wave = 0.4 + rand() * 0.7, slip = rand() * 6.2832, x = (t: Tile) => (t.q - m.q + (t.r - m.r) / 2) * 1.732, y = (t: Tile) => (t.r - m.r) * 1.5;
  const over = land.filter((t) => { const u = x(t) * Math.cos(a) + y(t) * Math.sin(a), w = y(t) * Math.cos(a) - x(t) * Math.sin(a); return u + Math.sin(w * wave + slip) * bend > 0; }), rest = land.filter((t) => !over.includes(t)), set = over.length <= rest.length ? over : rest;
  return set.length >= 3 && islands(set).length === 1 ? set : null;
}
/** How a move changes places: `at` says where a tile ends up, `turn` how many corners it turns. */
export interface Move { at: (t: { q: number; r: number }) => [number, number]; turn: number }
export const slide = (d: number, n = 1): Move => ({ at: (t) => [t.q + NB[d][0] * n, t.r + NB[d][1] * n], turn: 0 });
export const spin = (q0: number, r0: number, k: number): Move => ({ at: (t) => { let a = t.q - q0, b = t.r - r0; for (let i = 0; i < k; i++) [a, b] = [-b, a + b]; return [q0 + a, r0 + b]; }, turn: k });
