// Every realm must be able to wear every look, and the start page must stay light.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INKS, LOOKS, tinted } from '../src/client/board/looks';
import { MAPS } from '../src/engine/maps';

const HEX = /^#[0-9a-f]{6}$/, root = resolve(__dirname, '../src');
describe('looks', () => {
  it('has comic and painted colours for every realm in use', () => {
    for (const r of new Set(Object.values(MAPS as any).map((m: any) => m.realm))) {
      expect(LOOKS[r as string], `${r} land`).toBeTruthy(); expect(INKS[r as string], `${r} inks`).toHaveLength(2);
      for (const k of INKS[r as string]) { expect(k.sea).toHaveLength(5); for (const c of [...k.sea, k.dark]) expect(c, `${r}`).toMatch(HEX); }
      const [comic, paint] = INKS[r as string]; expect(comic.dotc).toMatch(HEX); for (const c of [paint.key, paint.lite, paint.rimA, paint.rimB]) expect(c, `${r}`).toMatch(HEX);
    }
  });
  it('keeps the model look as it is and gives the others real colours', () => {
    for (const [r, L] of Object.entries(LOOKS)) {
      expect(tinted(L, 0)).toBe(L);
      for (const s of [1, 2]) { const t = tinted(L, s); expect(Object.keys(t.top)).toEqual(Object.keys(L.top)); for (const c of [...Object.values(t.top), t.sand, ...t.leaf, t.rock, t.peak, t.snow]) expect(c, `${r} ${s}`).toMatch(HEX); expect(t.sea).toEqual(L.sea); }
    }
  });
  it('never loads the 3D library with the first page', () => {
    const seen = new Set<string>(), files = new Set(readdirSync(root, { recursive: true }).map((f) => join(root, String(f))));
    const walk = (f: string) => {
      if (seen.has(f)) return; seen.add(f);
      for (const m of readFileSync(f, 'utf8').matchAll(/^import (?!type)[^;]*?from '([^']+)'/gm)) {
        expect(m[1], `${relative(root, f)} is part of the first page`).not.toBe('three');
        if (m[1].startsWith('.')) { const p = resolve(dirname(f), m[1]), hit = [p, `${p}.ts`, `${p}.tsx`].find((x) => files.has(x) && /\.tsx?$/.test(x)); if (hit) walk(hit); }
      }
    };
    walk(join(root, 'client/main.tsx')); expect(seen.size).toBeGreaterThan(20);
  });
});
