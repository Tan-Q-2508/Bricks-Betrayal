import { describe, expect, it } from 'vitest';
import { DEFAULTS, MODES } from '../src/engine/defs';
import { MAPS } from '../src/engine/maps';
import * as R from '../src/engine/room';
import * as G from '../src/engine/game';
import { anyMove, botMove } from '../src/engine/bot';
import { RuleError } from '../src/engine/types';
import { rand, randInt } from '../src/engine/rng';
import { check } from '../scripts/sim';

const lobbyOf = (n: number, set: any = {}) => { const r = R.newRoom('TEST', 0); for (let i = 0; i < n; i++) R.join(r, 'P' + i, 'tok' + i, i); r.set = R.mergeSettings(r.set, set); return r; };
const run = (r: R.Room, now: number, ms: number, step?: (now: number) => void) => { const end = now + ms; let n = 0; while (now < end && n++ < 200000) { const w = R.nextWake(r, now); if (!w || w > end) return end; now = Math.max(now + 1, w); R.tick(r, now); step?.(now); if (r.game?.phase === 'over') return now; } return now; };

describe('lobby', () => {
  it('names are unique whatever the case, trimmed to 12, cleaned', () => {
    const r = lobbyOf(1); R.join(r, '  Zoë  ', 'a', 1); expect(() => R.join(r, 'zoË', 'b', 2)).toThrow(/in use/); expect(R.cleanName('a'.repeat(40))).toHaveLength(12); expect(R.cleanName('<b>hi\u200b\n</b>')).toBe('bhi/b'); expect(() => R.join(r, ' \u200b ', 'c', 3)).toThrow(/Type a name/); });
  it('a host whose connection only blinks, or who reloads the page, stays host', () => { const r = lobbyOf(3); R.drop(r, 'P0', 10); expect(r.host).toBe('P0'); expect(R.nextWake(r, 11)).toBe(10 + R.GRACE); expect(R.tick(r, 5000)).toBe(false); R.join(r, 'P0', 'tok0', 6000); expect(R.tick(r, 90_000)).toBe(false); expect(r.host).toBe('P0'); expect(R.nextWake(r, 90_000)).toBe(0); });
  it('a host who leaves on purpose hands over at once, in the lobby and in a game', () => { const r = lobbyOf(3); R.leave(r, 'P0', 10); expect(r.host).toBe('P1'); R.join(r, 'P9', 'x', 11); R.start(r, 20); R.leave(r, 'P1', 30); expect(r.host).toBe('P2'); expect(R.seatOf(r, 'P1')).toBeGreaterThanOrEqual(0); R.leave(r, 'P2', 40); R.leave(r, 'P9', 50); R.join(r, 'P9', 'x', 60 + R.GRACE); expect(r.host).toBe('P9'); });
  it('host moves to the longest-connected person after 20 seconds away and is not taken back', () => { const r = lobbyOf(3); expect(r.host).toBe('P0'); R.drop(r, 'P0', 10); R.drop(r, 'P1', 11); R.join(r, 'P1', 'tok1', 12); expect(R.tick(r, 10 + R.GRACE)).toBe(true); expect(r.host).toBe('P2'); R.join(r, 'p0', 'new-device', 20 + R.GRACE); expect(r.host).toBe('P2'); expect(r.members.filter((m) => m.name === 'P0')).toHaveLength(1); });
  it('only the host changes settings, and nonsense settings are ignored', () => { const r = lobbyOf(2); expect(() => R.lobby(r, 'P1', { do: 'set', set: { acts: 'off' } }, 1)).toThrow(/host/); R.lobby(r, 'P0', { do: 'set', set: { acts: 'lots', target: 1e9, timer: '60', fog: 'yes', map: 'nope', __proto__: { x: 1 }, evil: 1, pace: 'quick' } }, 1); expect(r.set).toEqual({ ...DEFAULTS, pace: 'quick' }); });
  it('seats ten, everyone else watches, and colours never clash', () => { const r = lobbyOf(13); expect(R.seated(r)).toHaveLength(10); expect(new Set(R.seated(r).map((m) => m.color)).size).toBe(10); expect(() => R.lobby(r, 'P0', { do: 'color', c: 3 }, 1)).toThrow(/colour/); expect(() => R.lobby(r, 'P0', { do: 'bot' }, 1)).toThrow(/ten/); });
  it('explains why a game cannot start', () => { expect(() => R.start(lobbyOf(1), 1)).toThrow(/at least 2/); expect(() => R.start(lobbyOf(3, { mode: 'betrayer' }), 1)).toThrow(/at least 4/); expect(() => R.start(lobbyOf(5, { mode: 'teams' }), 1)).toThrow(/need 4, 6, 8 or 10/); expect(() => R.start(lobbyOf(3, { map: MAPS.find((m) => m.size === 'L')!.id }), 1)).toThrow(/7 to 10/); });
  it('random maps always fit the number of players', () => { for (let n = 2; n <= 10; n++) for (let k = 0; k < 12; k++) { const r = lobbyOf(n); R.start(r, 1000 + k * 977); const m = MAPS.find((x) => x.id === r.game!.map)!; expect(n >= m.min && n <= m.max).toBe(true); } });
  it('every mode and preset group size starts', () => { for (const mode of Object.keys(MODES)) for (let n = 2; n <= 10; n++) { const r = lobbyOf(n, { mode }); try { R.start(r, 5); expect(r.game!.players).toHaveLength(n); } catch (e) { expect(e).toBeInstanceOf(RuleError); } } });
});
describe('dropping out and coming back', () => {
  it('someone who comes back is told where they left off, so they can read what they missed', () => { const r = lobbyOf(3); R.start(r, 100); let now = run(r, 100, 200_000); const name = r.game!.players[0].name, at = R.lastEvent(r); R.drop(r, name, now); now = run(r, now, 300_000); expect(R.lastEvent(r)).toBeGreaterThan(at); R.join(r, name, 'other-device', now); expect((R.personal(r, name, 0) as any).from).toBe(at); expect((R.personal(r, name, 5) as any).from).toBeUndefined(); R.join(r, name, 'other-device', now); expect((R.personal(r, name, 0) as any).from).toBe(R.lastEvent(r)); });
  it('coming back with the same name gives back the same seat, hand and cards, on any device', () => { const r = lobbyOf(3); R.start(r, 100); let now = run(r, 100, 100); r.game!.players[0].hand[2] = 5; const name = r.game!.players[0].name; R.drop(r, name, now); expect(r.game!.players[0].conn).toBe(false); expect(() => R.join(r, name, 'other', now + 1)).not.toThrow(); expect(r.game!.players[0].conn).toBe(true); expect((R.personal(r, name, 0) as any).hand[2]).toBe(5); });
  it('a connected name cannot be stolen by another device, but the same device can take over', () => { const r = lobbyOf(2); R.start(r, 1); expect(() => R.join(r, 'P1', 'thief', 2)).toThrow(/in use/); expect(R.join(r, 'P1', 'tok1', 3).took).toBe(true); });
  it('a line that was given up and gets through late does not push out the newer one of the same device', () => {
    const r = lobbyOf(1), at = (line: number, now: number) => R.join(r, 'Ann', 'ann', now, line); at(100, 1); expect(at(200, 2)).toMatchObject({ took: true }); // a newer line takes over
    const was = JSON.stringify(r); expect(at(150, 3)).toMatchObject({ took: false, late: true }); expect(JSON.stringify(r)).toBe(was); // an older one changes nothing at all
    expect(at(0, 4)).toMatchObject({ took: true }); expect(at(50, 5)).toMatchObject({ took: true }); // pages from before lines had numbers work as they did
    R.drop(r, 'Ann', 6); expect(at(10, 7)).toMatchObject({ took: false }); expect(at(10, 8).late).toBeUndefined(); expect(R.find(r, 'Ann')!.conn).toBe(true); // nobody is there: any line will do
    expect(() => R.join(r, 'Ann', 'thief', 9, 999)).toThrow(/in use/); expect(JSON.stringify(R.shared(r, 9, 0))).not.toMatch(/"line"|"token"/);
  });
  it('newcomers watch, then get a seat next game', () => { const r = lobbyOf(2); R.start(r, 1); R.join(r, 'Late', 't', 2); expect(R.seatOf(r, 'Late')).toBe(-1); expect(() => R.play(r, 'Late', { a: 'roll' }, 3)).toThrow(/watching/); r.game!.phase = 'over'; R.lobby(r, r.host, { do: 'again' }, 4); expect(R.seated(r).map((m) => m.name)).toContain('Late'); });
  it('the game waits 20 seconds, then plays on for whoever is gone', () => { const r = lobbyOf(3, { timer: 0 }); R.start(r, 0); const g = r.game!; const first = g.players[G.setupPlayer(g)].name; expect(R.nextWake(r, 5000)).toBe(0); R.drop(r, first, 5000); expect(R.nextWake(r, 5000)).toBeGreaterThanOrEqual(25000); R.tick(r, 24000); expect(g.builds).toHaveLength(0); R.tick(r, 40000); expect(g.builds).toHaveLength(1); });
  it('freezes when everyone leaves, and carries on when one returns', () => { const r = lobbyOf(3, { timer: 45 }); R.start(r, 0); ['P0', 'P1', 'P2'].forEach((n) => R.drop(r, n, 1000)); expect(R.nextWake(r, 2000)).toBe(1000 + R.GAME_TTL); expect(R.tick(r, 9e6)).toBe(false); R.join(r, 'P1', 'x', 9e6); expect(r.host).toBe('P1'); expect(R.nextWake(r, 9e6)).toBeLessThan(9e6 + 80000); });
  it('pause stops every clock', () => { const r = lobbyOf(2, { timer: 45 }); R.start(r, 0); R.lobby(r, 'P0', { do: 'pause' }, 10); expect(R.nextWake(r, 20)).toBe(0); expect(() => R.play(r, 'P1', { a: 'roll' }, 30)).toThrow(/paused/); R.lobby(r, 'P0', { do: 'pause' }, 1e6); expect(R.nextWake(r, 1e6)).toBeGreaterThan(1e6 + 30000); });
  it('a slow player only loses the turn, and the room never stalls', () => { const r = lobbyOf(4, { timer: 45, quickSetup: true }); R.start(r, 0); run(r, 0, 60 * 60_000); expect(r.game!.round).toBeGreaterThan(5); });
});
describe('whole games through the room clock, with people dropping in and out', () => {
  for (const mode of Object.keys(MODES)) it(mode, () => {
    const s = { rng: mode.length * 77 };
    for (let i = 0; i < 6; i++) {
      const n = [4, 6, 8, 10, 4, 6][i], r = lobbyOf(n - 2, { mode, timer: [0, 45, 60, 90, 120, 45][i], pace: 'quick', acts: 'cruel' }); R.lobby(r, 'P0', { do: 'bot' }, 1); R.lobby(r, 'P0', { do: 'bot' }, 1); let now = 1000 + i; R.start(r, now, i * 7001 + 13); let k = 0;
      while (r.game!.phase !== 'over' && k++ < 60000) {
        const g = r.game!; const w = R.nextWake(r, now); now += 400; if (w && w <= now) R.tick(r, now); if (g.phase as string === 'over') break;
        for (const m of r.members) { if (m.bot) continue; if (m.conn) { const p = R.seatOf(r, m.name), a = now >= r.busy ? botMove(g, p) : null; if (a) { R.play(r, m.name, a, now); break; } if (rand(s) < 0.002) R.drop(r, m.name, now); } else if (rand(s) < 0.02) R.join(r, m.name, 'd' + randInt(s, 9), now); }
        if (k % 25 === 0) { check(g); const c = JSON.parse(JSON.stringify(r)); Object.assign(r, c); } // the server may forget everything and reload at any moment
      }
      expect(r.game!.phase, `${mode} ${r.game!.map} round ${r.game!.round}`).toBe('over');
    }
  }, 60000);
});
describe('secrets', () => {
  it('nobody is ever sent another hand, card, ambition, the traitor, the next disaster or hidden land', () => {
    for (let i = 0; i < 30; i++) {
      const r = lobbyOf(4 + (i % 3), { mode: i % 3 === 0 ? 'betrayer' : 'standard', fog: true, acts: 'cruel', quickSetup: true }); R.start(r, i * 991); const g = r.game!; for (let k = 0; k < 160 && g.phase !== 'over'; k++) { const a = anyMove(g); if (a) G.act(g, ...a); }
      if (g.phase === 'over') continue; const pub: any = R.shared(r, 0, 0), t = JSON.stringify(pub); for (const w of ['"rng"', '"deck"', '"nextSky"', '"token"', 'tok0', '"only"', '"whisper"']) expect(t.includes(w), w).toBe(false);
      pub.game.players.forEach((P: any) => { expect(P.hand).toEqual([0, 0, 0, 0, 0, 0, 0]); expect(P.cards).toEqual([]); expect(P.ambition).toBeNull(); }); expect(pub.game.traitor).toBe(g.exposed ? g.traitor : -1); pub.game.tiles.forEach((x: any, j: number) => { if (g.tiles[j].fog) { expect(x.t).toBe('?'); expect(x.n).toBe(0); } });
      g.players.forEach((P, p) => { const mine: any = R.personal(r, P.name, 0); expect(mine.hand).toEqual(P.hand); expect(mine.traitor).toBe(p === g.traitor); mine.ev.forEach((e: any) => expect(e.only).toContain(p)); });
    }
  });
});
