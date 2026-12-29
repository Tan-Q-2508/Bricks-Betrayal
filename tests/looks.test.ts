// Every realm must be able to wear every look, and the start page must stay light.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('the first look', () => {
  /** Opens the game on a device that has this in its memory. */
  const open = async (kept: Record<string, string>) => {
    const box = new Map(Object.entries(kept)); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) }); vi.resetModules();
    const { S, setOpt } = await import('../src/client/store'), look = await import('../src/client/look'); return { S, setOpt, look, box };
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is Painted for everyone who never picked one', async () => {
    for (const kept of [{}, { 'bb.opts': '{"sound":false,"look":"model"}' }, { 'bb.opts': '{"sound":false}' }, { 'bb.opts': 'broken' }, { 'bb.look': 'sepia' }] as Record<string, string>[]) {
      const { S, look } = await open(kept); expect([S.opts.look, S.picked], JSON.stringify(kept)).toEqual(['paint', false]); expect(look.SHOWN[0].id).toBe('paint');
    }
  });
  it('is the picked one for everyone who did', async () => {
    for (const l of ['model', 'comic', 'paint']) { const { S } = await open({ 'bb.look': l, 'bb.opts': '{"sound":false}' }); expect([S.opts.look, S.picked, S.opts.sound]).toEqual([l, true, false]); }
    for (const l of ['comic', 'paint']) { const { S, box } = await open({ 'bb.opts': `{"look":"${l}"}` }); expect([S.opts.look, S.picked, box.get('bb.look')]).toEqual([l, true, l]); }
  });
  it('is not picked by changing something else', async () => {
    const a = await open({}); a.setOpt({ sound: false }); expect(a.box.has('bb.look')).toBe(false); const b = await open(Object.fromEntries(a.box)); expect([b.S.opts.look, b.S.picked, b.S.opts.sound]).toEqual(['paint', false, false]);
  });
  it('gives way to Model on a slow device, but never when it was picked', async () => {
    const a = await open({}); a.look.tooHeavy(); expect([a.S.opts.look, a.S.toasts.length]).toEqual(['model', 1]); expect((await open(Object.fromEntries(a.box))).S.opts.look).toBe('model');
    const b = await open({}); b.look.pickLook('paint'); b.look.tooHeavy(); expect([b.S.opts.look, b.S.toasts.length]).toEqual(['paint', 0]);
  });
  it('goes round all three with the V key', async () => {
    const { S, look } = await open({}), seen = [0, 1, 2].map(() => { look.nextLook(); return S.opts.look; }); expect(seen).toEqual(['comic', 'model', 'paint']);
  });
});
