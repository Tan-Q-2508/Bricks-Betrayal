import raw from './maps.data.json';
import type { Harbour, Tile } from './types';

export interface MapInfo { id: string; name: string; realm: string; size: 'S' | 'M' | 'L'; min: number; max: number; diff: string; twists: string[]; blurb: string; land: number; geo: string; deals: string[]; harb: string; plates: Record<string, number[]> }
export const MAPS = raw as unknown as MapInfo[];
const BY = new Map(MAPS.map((m) => [m.id, m]));
export const mapById = (id: string) => BY.get(id);
export const mapsFor = (n: number, realm = '', diff = '') => MAPS.filter((m) => n <= m.max && n >= m.min && (!realm || m.realm === realm) && (!diff || m.diff === diff));

export function dealMap(m: MapInfo, deal: number): { tiles: Tile[]; harbours: Harbour[] } {
  const d = m.deals[deal % m.deals.length]; let j = 0;
  const tiles = m.geo.split(';').map((s, id) => {
    const [q, r, k, pl, f] = s.split(','), fl = Number(f || 0), t: Tile = { id, q: +q, r: +r, t: k, n: 0, plate: Number(pl || 0) };
    if (k === 'x' || k === 'F' || k === 'V') { t.t = d[j]; t.n = parseInt(d[j + 1], 36); j += 2; }
    if (fl & 1) t.tidal = true; if (fl & 2) t.fog = true; if (fl & 4) t.mark = true; if (fl >> 3) t.river = fl >> 3;
    return t;
  });
  return { tiles, harbours: m.harb.split(';').filter(Boolean).map((s) => { const [tile, e, res] = s.split(',').map(Number); return { tile, e, res }; }) };
}
