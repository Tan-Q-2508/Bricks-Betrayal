// Hex geometry. Tiles use axial (q, r), pointy top. Buildings and roads are anchored to a tile + corner/edge,
// so when land moves (drift, turtles) everything on it moves too. The graph below is derived from tile positions.
import type { Tile } from './types';

export const NB: readonly [number, number][] = [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]]; // neighbour across edge i
const CX = [0, 1, 1, 0, -1, -1], CY = [-2, -1, 1, 2, 1, -1];
export const vid = (q: number, r: number, c: number) => `${2 * q + r + CX[c]},${3 * r + CY[c]}`;
export const eid = (q: number, r: number, e: number) => {
  const a = vid(q, r, e), b = vid(q, r, (e + 1) % 6);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
};
export const dist = (a: { q: number; r: number }, b: { q: number; r: number }) => {
  const q = a.q - b.q, r = a.r - b.r;
  return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
};

export const WATER = 'OF', WALK = 'WCSGMUVLD'; // I = sea ice (trails only), B = wall (nothing)
export const isWater = (t: string) => WATER.includes(t);
export const isLand = (t: string) => WALK.includes(t) || t === '?';

export interface Vert { id: string; tiles: { id: number; c: number }[]; edges: string[]; nb: string[]; land: boolean }
export interface Edge { id: string; a: string; b: string; tiles: { id: number; e: number }[]; trail: boolean; lane: boolean }
export interface Graph { v: Map<string, Vert>; e: Map<string, Edge>; at: Map<string, number>; tile: Map<number, Tile> }

export function buildGraph(tiles: Tile[]): Graph {
  const v = new Map<string, Vert>(), e = new Map<string, Edge>(), at = new Map<string, number>(), tile = new Map<number, Tile>();
  for (const t of tiles) {
    at.set(`${t.q},${t.r}`, t.id);
    tile.set(t.id, t);
    for (let i = 0; i < 6; i++) {
      const id = vid(t.q, t.r, i);
      let x = v.get(id);
      if (!x) v.set(id, (x = { id, tiles: [], edges: [], nb: [], land: false }));
      x.tiles.push({ id: t.id, c: i });
      if (isLand(t.t)) x.land = true;
      const k = eid(t.q, t.r, i);
      let y = e.get(k);
      if (!y) e.set(k, (y = { id: k, a: vid(t.q, t.r, i), b: vid(t.q, t.r, (i + 1) % 6), tiles: [], trail: false, lane: false }));
      y.tiles.push({ id: t.id, e: i });
      if (isLand(t.t) || t.t === 'I') y.trail = true;
      if (isWater(t.t)) y.lane = true;
    }
  }
  for (const y of e.values()) {
    v.get(y.a)!.edges.push(y.id); v.get(y.b)!.edges.push(y.id);
    v.get(y.a)!.nb.push(y.b); v.get(y.b)!.nb.push(y.a);
  }
  return { v, e, at, tile };
}

const cache = new Map<string, Graph>();
/** Graph for a layout. `key` must change whenever tile positions or terrain change. */
export function graphFor(key: string, tiles: Tile[]): Graph {
  let g = cache.get(key);
  if (!g) {
    g = buildGraph(tiles);
    if (cache.size > 24) cache.delete(cache.keys().next().value!);
    cache.set(key, g);
  }
  return g;
}
export const other = (e: Edge, v: string) => (e.a === v ? e.b : e.a);
