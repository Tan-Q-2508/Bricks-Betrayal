/** Seeded randomness (mulberry32). The seed lives in the game state, so every game can be replayed. */
export interface HasRng { rng: number }
export function rand(s: HasRng): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randInt = (s: HasRng, n: number) => Math.floor(rand(s) * n);
export const pick = <T>(s: HasRng, a: readonly T[]): T => a[randInt(s, a.length)];
export function shuffle<T>(s: HasRng, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function weighted<T>(s: HasRng, items: readonly [T, number][]): T {
  let x = rand(s) * items.reduce((n, i) => n + i[1], 0);
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1][0];
}
