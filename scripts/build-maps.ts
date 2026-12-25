// Turns the 144 sketches in maplist.ts into dealt, balanced boards (src/engine/maps.data.json). Run: npm run maps
import { writeFileSync } from 'node:fs';
import { MAPLIST } from '../src/engine/maplist';
import { REALMS, TWISTS, pips } from '../src/engine/defs';
import { NB, buildGraph, dist, isLand } from '../src/engine/hex';
import { rand, randInt, shuffle, pick } from '../src/engine/rng';
import type { Tile } from '../src/engine/types';

type H = { q: number; r: number };
const K = (q: number, r: number) => `${q},${r}`, un = (k: string): H => { const [q, r] = k.split(',').map(Number); return { q, r }; };
const nbs = (k: string) => { const h = un(k); return NB.map(([a, b]) => K(h.q + a, h.r + b)); };
const disc = (q: number, r: number, n: number) => { const o: string[] = []; for (let a = -n; a <= n; a++) for (let b = Math.max(-n, -a - n); b <= Math.min(n, -a + n); b++) o.push(K(q + a, r + b)); return o; };
const ring = (q: number, r: number, n: number) => disc(q, r, n).filter((k) => dist(un(k), { q, r }) === n);
function line(q1: number, r1: number, q2: number, r2: number, w: number) {
  const n = Math.max(1, dist({ q: q1, r: r1 }, { q: q2, r: r2 })), out = new Set<string>();
  for (let i = 0; i <= n; i++) {
    const q = q1 + ((q2 - q1) * i) / n + 1e-6, r = r1 + ((r2 - r1) * i) / n + 2e-6, s = -q - r;
    let a = Math.round(q), b = Math.round(r); const c = Math.round(s), da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s);
    if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
    if (w <= 0) out.add(K(a, b)); else { out.add(K(a, b)); out.add(K(a, b + 1)); if (w > 1) disc(a, b, w - 1).forEach((k) => out.add(k)); if (w >= 1) out.add(K(a + (i % 2), b)); }
  }
  return [...out];
}
const comps = (set: Set<string>) => { const seen = new Set<string>(), out: string[][] = []; for (const k of set) { if (seen.has(k)) continue; const c = [k]; seen.add(k); for (let i = 0; i < c.length; i++) for (const n of nbs(c[i])) if (set.has(n) && !seen.has(n)) { seen.add(n); c.push(n); } out.push(c); } return out; };
const TARGET = [21, 23, 25, 34, 36, 38, 54, 57, 60], SIZE = ['S', 'M', 'L'], DIFF = ['Medium', 'Hard', 'Brutal'], RANGE = [[2, 4], [5, 6], [7, 10]];
const FLAVOR: Record<string, Record<string, number>> = { salt: { W: 0.85, C: 1.15 }, frost: { S: 1.2, G: 0.85 }, whisper: { W: 1.25 }, hollow: { S: 1.25, W: 0.9 }, meru: { G: 1.1 }, roma: { G: 1.1 }, ember: { S: 1.1 } };

const out: any[] = []; let warnings = 0;
let mapNo = 0;
for (const [realm, lines] of Object.entries(MAPLIST)) lines.forEach((ln, idx) => {
  const [name, tw, shape, blurb] = ln.split('|'), s = { rng: 1000 + mapNo * 977 }; mapNo++;
  const twists = tw.split(' '), size = Math.floor(idx / 3), diff = idx % 3, big = size, has = (t: string) => twists.includes(t);
  for (const t of twists) if (!TWISTS[t]) throw new Error(`${name}: unknown twist ${t}`);
  const land = new Set<string>(), walls = new Set<string>(), vol = new Set<string>(), ice = new Set<string>(), cut = new Set<string>(), pl: { n: number; h: H; k: number }[] = [];
  for (const op of shape.split(';')) {
    const [c, ...a] = op.trim().split(/\s+/), v = a.map(Number); if (v.some(Number.isNaN)) throw new Error(`${name}: bad op ${op}`);
    if (c === 'D') disc(v[0], v[1], v[2]).forEach((k) => { land.add(k); cut.delete(k); });
    else if (c === 'X') disc(v[0], v[1], v[2]).forEach((k) => { land.delete(k); cut.add(k); });
    else if (c === 'R') ring(v[0], v[1], v[2]).forEach((k) => land.add(k));
    else if (c === 'L') line(v[0], v[1], v[2], v[3], v[4]).forEach((k) => land.add(k));
    else if (c === 'B') { walls.add(K(v[0], v[1])); land.add(K(v[0], v[1])); }
    else if (c === 'V') { vol.add(K(v[0], v[1])); land.add(K(v[0], v[1])); }
    else if (c === 'I') disc(v[0], v[1], v[2]).forEach((k) => ice.add(k));
    else if (c === 'P') pl.push({ n: v[0], h: { q: v[1], r: v[2] }, k: v[3] });
    else throw new Error(`${name}: op ${c}`);
  }
  for (const w of walls) vol.delete(w);
  // ---- fit to target size: organic growth/erosion that never joins separate islands
  const target = TARGET[idx] + walls.size + (has('sink') ? 2 + size * 2 : 0);
  for (let guard = 0; land.size !== target && guard < 400; guard++) {
    const cs = comps(land), of = new Map<string, number>(); cs.forEach((c, i) => c.forEach((k) => of.set(k, i)));
    if (land.size < target) {
      const cand = new Map<string, number>();
      for (const k of land) for (const n of nbs(k)) if (!land.has(n) && !ice.has(n)) {
        const near = new Set(nbs(n).filter((x) => land.has(x)).map((x) => of.get(x))); if (near.size > 1) continue;
        const touch = nbs(n).filter((x) => land.has(x)).length, hole = cut.has(n) || touch >= 5 ? 4 : 0; // keep bays and lagoons open
        const small = cs[of.get(k)!].length; cand.set(n, (touch < 2 ? -1 : 0) + touch * 0.25 - hole - small * 0.05 + rand(s) * 2.2);
      }
      const b = [...cand].sort((x, y) => y[1] - x[1])[0]; if (!b) break; land.add(b[0]);
    } else {
      const cand = [...land].filter((k) => !walls.has(k) && !vol.has(k) && cs[of.get(k)!].length > 4).map((k) => ({ k, w: nbs(k).filter((x) => land.has(x)).length + rand(s) * 1.6 })).filter((x) => nbs(x.k).some((n) => !land.has(n))).sort((a, b) => a.w - b.w);
      let done = false;
      for (const c of cand) { const comp = new Set(cs[of.get(c.k)!]); comp.delete(c.k); if (comps(comp).length === 1) { land.delete(c.k); done = true; break; } }
      if (!done) break;
    }
  }
  for (const k of [...ice]) if (land.has(k)) ice.delete(k);
  // ---- water: a ring round all land, bridged between islands, lagoons filled
  const water = new Set<string>(); const solid = () => new Set([...land, ...ice]);
  const all0 = solid(); for (const k of all0) for (const n of nbs(k)) if (!all0.has(n)) water.add(n);
  for (let i = 0; i < 3; i++) { const u = new Set([...all0, ...water]); for (const k of [...u]) for (const n of nbs(k)) if (!u.has(n) && nbs(n).filter((x) => u.has(x)).length >= 4) water.add(n); }
  for (let g = 0; g < 30; g++) {
    const u = new Set([...all0, ...water]), cs = comps(u); if (cs.length < 2) break;
    let best: [string, string, number] = ['', '', 99]; for (const a of cs[0]) for (const c of cs.slice(1)) for (const b of c) { const d = dist(un(a), un(b)); if (d < best[2]) best = [a, b, d]; }
    const A = un(best[0]), B = un(best[1]); line(A.q, A.r, B.q, B.r, 0).forEach((k) => { if (!u.has(k)) water.add(k); nbs(k).slice(0, 2).forEach((n) => { if (!u.has(n) && !all0.has(n)) water.add(n); }); });
  }
  // recentre
  const L = [...land].map(un), cq = Math.round(L.reduce((a, h) => a + h.q, 0) / L.length), cr = Math.round(L.reduce((a, h) => a + h.r, 0) / L.length);
  const order = [...land, ...ice, ...water], pos = order.map((k) => { const h = un(k); return { q: h.q - cq, r: h.r - cr }; });
  const tiles: Tile[] = order.map((k, id) => ({ id, q: pos[id].q, r: pos[id].r, t: walls.has(k) ? 'B' : vol.has(k) ? 'V' : ice.has(k) ? 'I' : water.has(k) ? 'O' : 'x', n: 0, plate: 0 }));
  const at = new Map(tiles.map((t) => [K(t.q, t.r), t])), near = (t: Tile) => NB.map(([a, b]) => at.get(K(t.q + a, t.r + b))).filter(Boolean) as Tile[];
  const solidT = (t?: Tile) => !!t && t.t !== 'O' && t.t !== 'F', coastal = (t: Tile) => NB.some(([a, b]) => !solidT(at.get(K(t.q + a, t.r + b))));
  // ---- plates
  const free = (set: Set<number>, d: number) => tiles.filter((t) => set.has(t.id)).every((t) => { const o = at.get(K(t.q + NB[d][0], t.r + NB[d][1])); return !o || set.has(o.id) || o.t === 'O'; });
  const plates: Record<number, number[]> = {}; const landT = tiles.filter((t) => t.t === 'x' || t.t === 'V' || t.t === 'B');
  for (const p of pl) {
    const h = { q: p.h.q - cq, r: p.h.r - cr };
    if (has('turtle')) { const cs = comps(new Set(landT.map((t) => K(t.q, t.r)))); const c = cs.sort((a, b) => Math.min(...a.map((k) => dist(un(k), h))) - Math.min(...b.map((k) => dist(un(k), h))))[0]; c.forEach((k) => (at.get(k)!.plate = p.n)); }
    else landT.filter((t) => dist(t, h) <= p.k).forEach((t) => (t.plate = p.n));
  }
  if (!pl.length) { // every other map still has a hidden fault, for the rare drift
    let best: { set: Set<number>; w: number } | null = null;
    for (const f of [(t: Tile) => t.q, (t: Tile) => t.r, (t: Tile) => -t.q - t.r]) for (let c = -7; c <= 7; c++) for (const sg of [1, -1]) {
      const set = new Set(landT.filter((t) => f(t) * sg > c).map((t) => t.id)), fr = set.size / landT.length; if (fr < 0.18 || fr > 0.45) continue;
      const fault = landT.filter((t) => set.has(t.id)).reduce((n, t) => n + near(t).filter((o) => solidT(o) && o.t !== 'I' && !set.has(o.id)).length, 0), dirs = [0, 1, 2, 3, 4, 5].filter((d) => free(set, d)).length;
      if (!dirs || !fault) continue; const w = fault + Math.abs(fr - 0.3) * 20 - dirs; if (!best || w < best.w) best = { set, w };
    }
    if (best) for (const t of tiles) if (best.set.has(t.id)) t.plate = 1;
  }
  for (const n of new Set(tiles.map((t) => t.plate).filter(Boolean))) { const set = new Set(tiles.filter((t) => t.plate === n).map((t) => t.id)); plates[n] = [0, 1, 2, 3, 4, 5].filter((d) => free(set, d)); if (!plates[n].length && pl.length) { console.log('no drift dir', name, n); warnings++; } }
  // ---- fixed places
  const x = () => tiles.filter((t) => t.t === 'x'), ctr = (t: Tile) => dist(t, { q: 0, r: 0 }), inner = (t: Tile) => near(t).filter((o) => o.t === 'x').length;
  if (twists.some((t) => ['treasure', 'relic', 'capital'].includes(t))) { const m = x().sort((a, b) => ctr(a) - ctr(b) - (inner(a) - inner(b)) * 0.7)[0]; m.t = 'D'; m.mark = true; }
  for (let i = 0; i < (size === 2 ? 2 : 1); i++) { const ws = tiles.filter((t) => t.t === 'L' || t.mark), w = x().filter((t) => ws.every((o) => dist(o, t) > (i ? 4 : 1))).sort((a, b) => (i ? 0 : ctr(a) - ctr(b)) - (inner(a) - inner(b)) * 0.8 + (rand(s) - 0.5))[0] ?? x()[0]; w.t = 'L'; }
  const barren = [0, 1, 2][diff] * (size === 2 ? 2 : 1) + (realm === 'salt' ? 1 + size : 0) + (has('bloom') ? 2 + size : 0);
  for (let i = 0; i < barren; i++) pick(s, x()).t = 'D';
  // ---- flags
  if (has('tide')) shuffle(s, x().filter(coastal)).slice(0, [5, 8, 13][big]).forEach((t) => (t.tidal = true));
  if (has('river')) for (let i = 1; i <= [2, 2, 4][big]; i++) { let t = pick(s, x().filter((o) => !o.river)); for (let k = 0; k < 3 && t; k++) { t.river = i; t = pick(s, near(t).filter((o) => o.t === 'x' && !o.river).concat([]) as Tile[]); } }
  if (has('fog')) { const c = x().sort((a, b) => ctr(b) + rand(s) * 2 - ctr(a) - rand(s) * 2); c.slice(0, [8, 13, 22][big]).forEach((t) => (t.fog = true)); }
  // ---- shoals
  const g0 = buildGraph(tiles.map((t) => ({ ...t, t: t.t === 'x' ? 'W' : t.t }))); const shoals: Tile[] = [];
  const cs = shuffle(s, tiles.filter((t) => t.t === 'O' && near(t).filter((o) => 'xVDL'.includes(o.t)).length >= 2));
  cs.sort((a, b) => near(b).filter((o) => o.t === 'x').length - near(a).filter((o) => o.t === 'x').length + (rand(s) - 0.5) * 3);
  for (const t of cs) if (shoals.length < [4, 6, 9][big] && shoals.every((o) => dist(o, t) > 1)) { t.t = 'F'; shoals.push(t); }
  // ---- harbours and caravan stops
  const harb: { tile: number; e: number; res: number }[] = [], xy = (h: { tile: number; e: number }) => { const t = tiles[h.tile], a = ((60 * h.e - 60) * Math.PI) / 180; return [1.732 * (t.q + t.r / 2) + Math.cos(a) * 0.87, 1.5 * t.r + Math.sin(a) * 0.87]; };
  const place = (c: { tile: number; e: number }[], n: number, kinds: number[]) => { for (let i = 0; i < n && c.length; i++) { const w = c.map((h) => { const [px, py] = xy(h); const d = harb.length ? Math.min(...harb.map((o) => { const [a, b] = xy(o); return Math.hypot(a - px, b - py); })) : 3; return { h, d: d + rand(s) * 0.8 }; }).sort((a, b) => b.d - a.d)[0]; if (w.d < 1.9) break; harb.push({ ...w.h, res: kinds[i % kinds.length] }); } };
  const coastE: { tile: number; e: number }[] = [], inE: { tile: number; e: number }[] = [];
  for (const t of tiles) if ('xDLV'.includes(t.t)) for (let e = 0; e < 6; e++) { const o = at.get(K(t.q + NB[e][0], t.r + NB[e][1])); if (o?.t === 'O') coastE.push({ tile: t.id, e }); else if (o && o.id > t.id && 'xD'.includes(o.t) && 'xD'.includes(t.t)) inE.push({ tile: t.id, e }); }
  const kinds = shuffle(s, [0, 1, 2, 3, 4, 5]); place(coastE, [[5, 4, 4], [7, 6, 6], [11, 10, 9]][big][diff], [kinds[0], -1, kinds[1], kinds[2], -1, kinds[3], kinds[4], -1, kinds[5]]);
  if (has('caravan')) place(inE, [2, 3, 5][big], [kinds[5], kinds[4], -1, kinds[3], kinds[0]]);
  // ---- terrain + numbers: four different deals, each annealed for fairness
  const dealt = tiles.filter((t) => t.t === 'x' || t.t === 'F' || t.t === 'V'), lands = dealt.filter((t) => t.t === 'x'), deals: string[] = [];
  const nU = [2, 3, 5][big] + (realm === 'bones' || realm === 'barrow' || has('night') || has('heart') ? 1 : 0);
  const w: Record<string, number> = { W: 1.2, C: 1.08, S: 1.05, G: 0.85, M: 0.82 }; for (const [k, v] of Object.entries(FLAVOR[realm] ?? {})) w[k] *= v;
  const sc = shuffle(s, ['W', 'C', 'S', 'G', 'M']); if (diff >= 1) w[sc[0]] *= diff === 1 ? 0.72 : 0.58; if (diff === 2) w[sc[1]] *= 0.8;
  const W = Object.values(w).reduce((a, b) => a + b, 0), n = lands.length - nU; const bag: string[] = Array(nU).fill('U');
  const cnt = Object.entries(w).map(([k, v]) => [k, Math.max(2, Math.round((v / W) * n))] as [string, number]); let tot = cnt.reduce((a, c) => a + c[1], 0);
  while (tot > n) { cnt.sort((a, b) => b[1] - a[1])[0][1]--; tot--; } while (tot < n) { cnt.sort((a, b) => w[b[0]] / b[1] - w[a[0]] / a[1])[0][1]++; tot++; }
  cnt.forEach(([k, c]) => { for (let i = 0; i < c; i++) bag.push(k); });
  const SEQ = [5, 9, 4, 10, 6, 8, 3, 11, 5, 9, 4, 10, 6, 8, 3, 11, 2, 12], adj = dealt.map((t) => near(t).map((o) => dealt.indexOf(o)).filter((i) => i >= 0));
  const verts = [...g0.v.values()].filter((v) => v.land).map((v) => v.tiles.map((t) => dealt.findIndex((d) => d.id === t.id)).filter((i) => i >= 0)).filter((v) => v.length);
  for (let d = 0; d < 4; d++) {
    const tb = shuffle(s, [...bag]), nums = shuffle(s, dealt.map((_, i) => SEQ[i % 18])), T: string[] = [], N: number[] = nums; let li = 0;
    dealt.forEach((t, i) => (T[i] = t.t === 'x' ? tb[li++] : t.t)); const li2 = dealt.map((t, i) => (t.t === 'x' ? i : -1)).filter((i) => i >= 0);
    const cost = () => {
      let c = 0; for (let i = 0; i < dealt.length; i++) { const hot = N[i] === 6 || N[i] === 8; if (T[i] === 'U' && pips(N[i]) > 3) c += 5; if (T[i] === 'V' && pips(N[i]) > 4) c += 4; if (T[i] === 'V' && pips(N[i]) < 3) c += 3; for (const j of adj[i]) if (j > i) { if (hot && (N[j] === 6 || N[j] === 8)) c += 9; if (N[i] === N[j]) c += 5; if (T[i] === T[j] && T[i] !== 'F') c += 1.1; } }
      const pp: Record<string, [number, number]> = {}; for (let i = 0; i < dealt.length; i++) { const e = (pp[T[i]] ??= [0, 0]); e[0] += pips(N[i]); e[1]++; } for (const k of 'WCSGMF') if (pp[k]) c += Math.abs(pp[k][0] / pp[k][1] - 3.5) * 5;
      for (const v of verts) { let p = 0; for (const i of v) if (T[i] !== 'V') p += pips(N[i]); if (p > 12) c += (p - 12) * 2; } return c;
    };
    let cur = cost(); const it = [3500, 3000, 2600][big];
    for (let i = 0; i < it; i++) {
      const arr: any[] = rand(s) < 0.45 ? T : N, a = arr === T ? pick(s, li2) : randInt(s, dealt.length), b = arr === T ? pick(s, li2) : randInt(s, dealt.length); if (arr[a] === arr[b]) continue;
      [arr[a], arr[b]] = [arr[b], arr[a]]; const nx = cost(); if (nx <= cur || rand(s) < Math.exp((cur - nx) / (3 * (1 - i / it) + 0.01))) cur = nx; else [arr[a], arr[b]] = [arr[b], arr[a]];
    }
    const reds = dealt.reduce((c, _, i) => c + adj[i].filter((j) => j > i && [6, 8].includes(N[i]) && [6, 8].includes(N[j])).length, 0); if (reds) warnings++, console.log(name, 'deal', d, 'adjacent hot numbers', reds);
    deals.push(dealt.map((_, i) => T[i] + N[i].toString(36)).join(''));
  }
  const good = verts.length, need = RANGE[size][1] * 5; if (good < need) { warnings++; console.log(name, 'few corners', good, '<', need); }
  const F = (t: Tile) => (t.tidal ? 1 : 0) | (t.fog ? 2 : 0) | (t.mark ? 4 : 0) | ((t.river ?? 0) << 3);
  out.push({ id: `${realm}-${idx + 1}`, name, realm, size: SIZE[size], min: RANGE[size][0], max: RANGE[size][1], diff: DIFF[diff], twists, blurb, land: lands.length, geo: tiles.map((t) => [t.q, t.r, t.t, t.plate || '', F(t) || ''].join(',').replace(/,+$/, '')).join(';'), deals, harb: harb.map((h) => [h.tile, h.e, h.res].join(',')).join(';'), plates });
});
writeFileSync(new URL('../src/engine/maps.data.json', import.meta.url), JSON.stringify(out));
console.log(out.length, 'maps', Math.round(JSON.stringify(out).length / 1024) + ' KB', 'warnings', warnings, 'realms', Object.keys(REALMS).length);
void isLand;
