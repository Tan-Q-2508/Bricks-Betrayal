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
  it('says when a look is too much for a device: softer helps, but never enough', () => {
    const heavy = (cost: number, top = 2, cap = 1 / 60, own = 0) => { const s = new Sharp(top); for (let i = 0; i < 3000; i++) { s.took(Math.max(cap, Math.ceil((own + cost * s.dpr ** 2) * 60 - 1e-6) / 60)); if (s.heavy) return i; } return -1; };
    expect(heavy(0.003)).toBe(-1); expect(heavy(0.02)).toBe(-1); expect(heavy(0.05)).toBe(-1); // fast, middling, and slow but fine once softer
    expect(heavy(0.003, 2, 1 / 30)).toBe(-1); expect(heavy(0.003, 1, 1 / 30)).toBe(-1); expect(heavy(0.003, 1, 1 / 20)).toBe(-1); // a battery saver is not the look's fault
    expect(heavy(0.001, 2, 1 / 60, 0.06)).toBe(-1); // nor is something else that keeps the device busy
    expect(heavy(0.1)).toBeGreaterThan(0); expect(heavy(0.1)).toBeLessThan(400); expect(heavy(0.09, 1)).toBeLessThan(200); // too slow even at its softest
    expect(heavy(0.4)).toBeLessThan(24); expect(heavy(0.34, 1)).toBeLessThan(24); // no graphics chip at all: clear within seconds
  });
  it('gets a slow device moving smoothly within seconds', () => {
    for (const [cost, most] of [[0.008, 4], [0.015, 6], [0.025, 7]]) { const s = new Sharp(2), t = () => Math.ceil(cost * s.dpr ** 2 * 60 - 1e-6) / 60; let sum = 0; while (t() > 0.02 && sum < 60) { sum += t(); s.took(t()); } expect(sum, `${cost * 4000} ms a picture at first`).toBeLessThan(most); expect(s.dpr).toBeGreaterThanOrEqual(0.75); }
  });
  it('goes straight back to the last smooth picture when sharper does not work', () => { const s = new Sharp(2); play(s, 400, 0.008); const ok = s.dpr, seen = play(s, 3000, 0.008); expect(s.dpr).toBe(ok); expect(Math.min(...seen)).toBe(+ok.toFixed(2)); expect(seen.length).toBeLessThanOrEqual(3); });
  it('never goes under its lowest', () => { const s = new Sharp(2); const seen = play(s, 5000, 0.5); expect(Math.min(...seen)).toBeGreaterThanOrEqual(0.75); });
});
