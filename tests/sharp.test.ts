import { describe, expect, it } from 'vitest';
import { Sharp } from '../src/client/board/sharp';
/** Plays `n` pictures on a pretend device: `cost` is what one picture takes at sharpness 1, `cap` the fastest the screen allows; pictures wait for the next tick of a 60 Hz screen. */
const play = (s: Sharp, n: number, cost: number, cap = 1 / 60, own = 0) => { const seen = new Set<number>(); for (let i = 0; i < n; i++) { const t = own + cost * s.dpr ** 2; s.took(Math.max(cap, Math.ceil(t * 60 - 1e-6) / 60)); seen.add(+s.dpr.toFixed(2)); } return [...seen]; };
describe('automatic sharpness', () => {
  it('never touches a fast device', () => { const s = new Sharp(2); expect(play(s, 5000, 0.003)).toEqual([2]); });
  it('lowers it on a slow device until moving is smooth, and no further', () => { const s = new Sharp(2); play(s, 3000, 0.008); expect(0.008 * s.dpr ** 2).toBeLessThan(1 / 60); expect(0.008 * (s.dpr / 0.82) ** 2).toBeGreaterThan(1 / 60); });
  it('stays sharp when a battery saver allows only 30 pictures a second', () => { const s = new Sharp(2); play(s, 400, 0.003, 1 / 30); expect(s.dpr).toBe(2); expect(play(s, 5000, 0.003, 1 / 30)).toEqual([2]); const one = new Sharp(1); play(one, 400, 0.003, 1 / 30); expect(one.dpr).toBe(1); });
  it('stays sharp when something else makes it slow', () => { const s = new Sharp(2); play(s, 600, 0.001, 1 / 60, 0.045); expect(s.dpr).toBe(2); });
  it('with a battery saver and a slow device, takes the sharpest that still gives 30', () => { const s = new Sharp(2); play(s, 3000, 0.014, 1 / 30); expect(0.014 * s.dpr ** 2).toBeLessThanOrEqual(1 / 30); expect(s.dpr).toBeGreaterThan(1.2); });
  it('tries again after a slow start, but not for ever', () => { const s = new Sharp(2); play(s, 60, 0.02); expect(s.dpr).toBeLessThan(2); play(s, 2000, 0.003); expect(s.dpr).toBe(2); const t = new Sharp(2); play(t, 3000, 0.008); const end = t.dpr; expect(play(t, 5000, 0.008)).toEqual([+end.toFixed(2)]); });
  it('starts looking again when a device gets much slower later', () => { const s = new Sharp(2); play(s, 400, 0.003, 1 / 30); expect(s.dpr).toBe(2); play(s, 1000, 0.02, 1 / 30); expect(s.dpr).toBeLessThan(1.4); });
  it('never goes under its lowest', () => { const s = new Sharp(2); const seen = play(s, 5000, 0.5); expect(Math.min(...seen)).toBeGreaterThanOrEqual(0.75); });
});
