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

/* ---- how a piece travels without ever crossing other land ---- */
export type XZ = [number, number];
const W = Math.sqrt(3) * 2, TOUCH = 3.35; // two tiles side by side are 3.46 apart
export const place = (t: { q: number; r: number }): XZ => [W * (t.q + t.r / 2), 3 * t.r];
const mid = (ps: XZ[]): XZ => [ps.reduce((n, p) => n + p[0], 0) / ps.length, ps.reduce((n, p) => n + p[1], 0) / ps.length];
/** Closest that point p comes to m while it moves from p+a to p+b. */
const closest = (p: XZ, a: XZ, b: XZ, m: XZ) => { const x = p[0] + a[0] - m[0], z = p[1] + a[1] - m[1], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, -(x * dx + z * dz) / l)) : 0; return Math.hypot(x + dx * t, z + dz * t); };
/** Is the way free when a piece slides from offset a to offset b? */
export const clearWay = (piece: XZ[], others: XZ[], a: XZ, b: XZ, gap = TOUCH) => piece.every((p) => others.every((m) => closest(p, a, b, m) >= gap));
const DIRS: XZ[] = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)]);
export interface Way { out: XZ; into: XZ; from: XZ; to: XZ; size: number }
/** For turning land: straight out to open water, once round there, and straight into the new place. Null when there is no free way. */
export function wayRound(piece: XZ[], after: XZ[], others: XZ[]): Way | null {
  const g = mid(piece), h = mid(after), size = Math.max(...piece.map((p) => Math.hypot(p[0] - g[0], p[1] - g[1]))), need = size + 3.8;
  const exits = (ps: XZ[], c: XZ) => DIRS.map((u): XZ | null => { let d = 0; for (const m of others) { const b = (m[0] - c[0]) * u[0] + (m[1] - c[1]) * u[1], q = b * b - ((m[0] - c[0]) ** 2 + (m[1] - c[1]) ** 2 - need * need); if (q > 0) d = Math.max(d, b + Math.sqrt(q)); } const v: XZ = [u[0] * d, u[1] * d]; return d <= 34 && clearWay(ps, others, [0, 0], v) ? v : null; }).filter((v): v is XZ => !!v);
  const pairs: { o: XZ; i: XZ; n: number }[] = [], outs = exits(piece, g), ins = exits(after, h); for (const o of outs) for (const i of ins) pairs.push({ o, i, n: Math.hypot(...o) + Math.hypot(...i) + 0.7 * Math.hypot(g[0] + o[0] - h[0] - i[0], g[1] + o[1] - h[1] - i[1]) }); pairs.sort((x, y) => x.n - y.n);
  const w = pairs.find(({ o, i }) => clearWay([[0, 0]], others, [g[0] + o[0], g[1] + o[1]], [h[0] + i[0], h[1] + i[1]], need - 0.15)); return w ? { out: w.o, into: w.i, from: g, to: h, size } : null;
}
/** For drifting land: straight there if that is free, otherwise a small step aside first. */
export function wayAlong(piece: XZ[], others: XZ[], to: XZ): XZ[] {
  if (clearWay(piece, others, [0, 0], to)) return [to]; for (const s of [0.6, 0.9, 1.3, 2, 3.5]) for (const u of DIRS) { const a: XZ = [u[0] * s, u[1] * s], b: XZ = [to[0] + a[0], to[1] + a[1]]; if (clearWay(piece, others, [0, 0], a) && clearWay(piece, others, a, b) && clearWay(piece, others, b, to)) return [a, b, to]; } return [to];
}
/** How far a piece can pull back before it runs into something else. */
export const backRoom = (piece: XZ[], others: XZ[], u: XZ, most = 1.1) => { for (const s of [most, most * 0.7, most * 0.4]) if (clearWay(piece, others, [0, 0], [u[0] * s, u[1] * s])) return s; return 0; };
