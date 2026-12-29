// What the island does for each event: where the camera goes, what moves, and which cards travel.
import { Board } from './board/board';
import * as L from './board/land';
import * as N from './board/nature';
import * as M from './board/moves';
import { COLORS, PACE, sum } from '../engine/defs';
import type { GEvent } from '../engine/types';
import { S, type View } from './store';
import { BIG, say } from './say';
import { play } from './sound';
import { bankAt, bond, deal, fly, flyBacks, flyHand, landAll, mid, reveal, seatAt, setRate, votes, type Pt, type Side } from './fly';

const flat = (h: number[] | undefined) => (h ?? []).flatMap((n, r) => Array<number>(n).fill(r)), backs = (n: number) => Array<number>(n).fill(-1);
const BANK: Side = { name: 'Bank', ic: 'hold', at: () => null }, CAIRN: Side = { name: 'The Cairn', ic: 'cards', at: () => mid('bank') }, NOBODY: Side = { name: 'Someone', ic: 'eye', at: () => null };
const seat = (g: View, p: number): Side => ({ name: p === S.me ? 'You' : g.players[p].name, col: COLORS[g.players[p].color], at: (r) => seatAt(p, S.me, r) });
/** Events that move the camera by themselves. */
const FAR = new Set(['drift', 'collide', 'spin', 'uplift', 'inlet', 'driftwarn', 'sink', 'rise', 'bloom', 'cavein', 'erupt', 'stir', 'stirauto', 'wake', 'drove', 'treasure', 'raid', 'beacon', 'act', 'spread', 'turtle']);
export const movesCamera = (e?: GEvent) => !!e && FAR.has(e.k);

export class Stage {
  b: Board;
  constructor(host: HTMLElement) { this.b = new Board(host); }
  /** Counts states, so a slow animation can never put an older picture back over a newer one. */
  private made = 0; private shown = 0;
  sync(g: View) { this.shown = ++this.made; this.b.sync(g as any); }
  /** Speeds up or slows down everything that is moving. */
  rate(r: number) { this.b.speed = r; setRate(r); }
  hurry() { this.rate(40); landAll(); }
  look(ids: number[], tight = 1, ms = 800) { return S.opts.follow && ids.length ? this.b.lookAt(ids, tight, ms) : Promise.resolve(); }
  back() { return this.b.unlook(); }
  private at(tile: number): Pt { return this.b.tileScreen(tile); }
  /** The comic look says it aloud: a drawn sound beside the place, clear of the banner and the panels. `blow` adds one stark frame. */
  private bang(word: string, tiles: number[], late = 0, size = 1, blow = false) {
    if (this.b.skin !== 1) return; const mine = this.made; setTimeout(() => {
      if (mine !== this.made || document.hidden) return; const b = this.b, w = innerWidth, h = innerHeight, k = size * Math.min(1, w / 760), ps = tiles.map((i) => this.at(i)), c = ps.length ? { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length } : { x: w * 0.56, y: h * 0.52 }, top = (document.querySelector('.banner')?.getBoundingClientRect().bottom ?? 90) + 118 * k, low = h - 100 * k - b.pad.b, l = b.pad.l + 165 * k, r = w - b.pad.r - 165 * k, side = c.x - 205 * k > l || c.x > (l + r) / 2 ? -1 : 1;
      shout(word, { x: Math.max(l, Math.min(r, ps.length ? c.x + side * 205 * k : c.x)), y: Math.max(top, Math.min(low, c.y - 20 * k)) }, k); if (blow && tiles.length) b.hit(b.pos(tiles[0], 1.6));
    }, late / b0(this.b.speed));
  }
  private top(): Pt { return { x: innerWidth / 2, y: Math.max(120, innerHeight * 0.3) }; }
  /** Cards for several people at once, all from the same place. */
  private gifts(got: Record<string, number[]> | undefined, from: (p: number) => Pt, gap = 60) { return Promise.all(Object.entries(got ?? {}).map(([p, h], i) => flyHand(h, () => from(+p), (r) => seatAt(+p, S.me, r), 90, i * gap))); }
  /** Lost cards. I see which of mine they are; the others' stay face down. */
  private lost(l: Record<string, number> | undefined, to: () => Pt) { return Promise.all(Object.entries(l ?? {}).map(([p, n], i) => (+p === S.me && this.gone.length ? Promise.all(this.gone.map((r, k) => fly(seatAt(+p, S.me, r), to(), r, k * 90, { ms: 1000 }))) : flyBacks(n, seatAt(+p, S.me), to(), 90, i * 60)))); }
  /** What leaves and what joins my own hand in the event being shown. */
  private gone: number[] = []; private come: number[] = [];

  /** Plays one event. `next` puts the state after it on the board; it is always called exactly once. */
  async play(e: GEvent, g: View, to: View, rest: GEvent[]): Promise<void> {
    const b = this.b; let done = false; const mine = ++this.made, next = () => { if (!done) { done = true; if (mine > this.shown) { this.shown = mine; b.sync(to as any); } } };
    b.cover = BIG.has(e.k) ? 122 : 70; const h = S.me >= 0 ? to.players[S.me].hand.map((n, i) => n - g.players[S.me].hand[i]) : []; this.gone = flat(h.map((n) => Math.max(0, -n))); this.come = flat(h.map((n) => Math.max(0, n))); try { await this.run(e, g, to, next, rest); } finally { next(); }
  }
  private async run(e: GEvent, g: View, to: View, next: () => void, rest: GEvent[]) {
    const b = this.b, me = S.me, c = (tile: number) => () => this.at(tile), idx = e.c === undefined ? -1 : g.creatures.findIndex((x) => x.k === e.c);
    switch (e.k) {
      case 'start': next(); play('horn'); await new Promise((r) => setTimeout(r, 60)); await b.intro(); return; // the panels are in place by then
      case 'flip': play('magic'); await L.flipLand(b, next); await this.gifts(e.got, () => this.top()); return;
      case 'landed': next(); play('build'); await b.popAll(); await this.gifts(e.got, () => this.top()); return;
      case 'turn': if (e.p === me) { play('turn'); } else play('other'); return;
      case 'roll': {
        play('dice'); await b.rollDice(e.d[0], e.d[1], 420); if (e.n === 7) { play('bad'); return; } const src = e.src as [number, number, number, number][]; if (!src.length) { next(); return; }
        void b.glowTiles([...new Set(src.map((s) => s[0]))], '#fff3b0', 1000); await b.wait(320); let i = 0; const f: Promise<unknown>[] = []; for (const [t, p, r, n] of src) for (let k = 0; k < Math.min(3, n); k++) f.push(fly(this.at(t), seatAt(p, me, r), r, i++ * (src.length > 12 ? 35 : 70))); if (e.got[me]) setTimeout(() => play('gain'), 350); await Promise.all(f); return;
      }
      case 'act': await this.act(e, g, next); await Promise.all([this.gifts(e.got, () => this.top()), this.lost(e.lost, () => this.top())]); return;
      case 'spread': play('fire'); await this.look([e.tile]); this.bang('FWOOSH!', [e.tile], 300, 0.75); await N.fire(b, [e.tile], 2200); return;
      case 'erupt': play('boom'); await this.look([e.from, ...e.tiles], 1.1); this.bang('KABOOM!', [e.from], 560, 1.05, true); await N.erupt(b, e.from, e.tiles); return;
      case 'cavein': play('quake'); await this.look([e.tile]); await L.rumble(b, [e.tile], 700); this.bang('CRUNCH!', [e.tile], 900, 0.8); await N.slide(b, [e.tile], 'cavein'); return;
      case 'ice': case 'sink': play('wave'); await this.look([e.tile]); this.bang('GLUG!', [e.tile], 700, 0.7); await b.sink(e.tile); next(); return;
      case 'rise': play('quake'); await this.look([e.tile]); next(); await b.rise(e.tile); return;
      case 'restore': next(); play('good'); await this.look([e.tile]); await N.refill(b, e.tile); return;
      case 'bloom': play('magic'); await this.look([e.tile]); await L.reshape(b, [{ tile: e.tile, was: 'D', t: e.t, n: e.n, how: 'plain' }], next); return;
      case 'reveal': { play('good'); await L.reveal(b, e.tile, next); if (e.res >= 0) await fly(this.at(e.tile), seatAt(e.p, me, e.res), e.res); return; }
      case 'karma': play('gain'); await this.gifts(e.got, () => this.top()); return;
      case 'heart': play('magic'); { const ts = g.tiles.filter((t) => t.t === 'U').map((t) => t.id); void b.glowTiles(ts, '#c6a2ff', 900); await Promise.all((e.ps as number[]).map((p, i) => fly(this.top(), seatAt(p, me, 6), 6, i * 90))); } return;
      case 'tide': play('wave'); next(); return; case 'night': play('magic'); next(); return; case 'wind': play('wind'); return;
      case 'favour': play('good'); next(); await b.glowTiles(g.tiles.filter((t) => t.t === e.t).map((t) => t.id), '#ffe27a', 900); return;
      case 'season': play(e.s ? 'good' : 'wind'); await N.weather(b, (['snow', 'gold', 'heat', 'gold'] as const)[e.s], [], 2200); return;
      case 'river': play('wave'); await this.look(e.tiles, 1.1); await N.flood(b, e.tiles, 'river'); return;
      case 'churn': if (e.good) { play('magic'); await Promise.all((e.ps as number[]).map((p, i) => fly(this.top(), seatAt(p, me, 6), 6, i * 90))); } else { play('bad'); await N.flood(b, g.tiles.filter((t) => t.t === 'F').map((t) => t.id), 'poison'); } return;
      case 'capital': { play('gain'); const m = g.tiles.find((t) => t.mark); if (m) { void b.glowTiles([m.id], '#ffe27a', 900); await this.gifts(e.got, c(m.id)); } return; }
      case 'helper': if (e.got) { play('good'); const t = g.creatures[idx]?.tile; if (t !== undefined) { void M.roar(b, idx, e.c); await this.gifts(e.got, c(t)); } } else if (idx >= 0) await M.travel(b, idx, e.c, e.tile); return;
      case 'wake': { const is = g.creatures.map((x, i) => ((e.cs as string[]).includes(x.k) ? i : -1)).filter((i) => i >= 0); await this.look(is.map((i) => g.creatures[i].tile), is.length > 1 ? 1.1 : 0.85); play('beast'); next(); await Promise.all(is.map((i, j) => M.arise(b, i, g.creatures[i].k, j * 480))); return; }
      case 'stirauto': case 'stir': {
        if (idx < 0) return; const at = g.creatures[idx].tile; await this.look([at], 0.8); if (!g.creatures[idx].helper) play('beast'); if (e.k === 'stir') { if (!g.creatures[idx].helper) this.bang('GRRAAR!', [at], 260, 0.7); await M.roar(b, idx, e.c); } void this.look([e.tile], 0.8, 1300); await M.travel(b, idx, e.c, e.tile); this.bang('THUD!', [e.tile], 0, 0.62); if (e.swap?.length === 2) await L.swapNumbers(b, e.swap[0], e.swap[1], next); next();
        const f: Promise<unknown>[] = [this.lost(e.lost, c(e.tile))];  if (e.poach !== undefined) f.push(fly(this.at(e.tile), seatAt(e.p, me, e.poach), e.poach)); if (e.lost?.[me]) play('lose'); await Promise.all(f); if (e.stolen && !rest.some((x) => x.k === 'took')) { play('trade'); await deal(seat(g, e.victim), seat(g, e.p), backs(1), [], true); } return;
      }
      case 'took': if (e.res >= 0) { play(e.p === me ? 'gain' : 'lose'); this.bang('SWIPE!', [], 500, 0.6); await deal(seat(g, e.from), seat(g, e.p), [e.res], [], e.from === me); } return;
      case 'drove': if (idx >= 0) { await this.look([e.tile]); play('good'); this.bang('SHOO!', [e.tile], 200, 0.7); await M.flee(b, idx, e.c); } next(); await this.gifts({ [e.p]: e.got }, bankAt); return;
      case 'driftwarn': play('quake'); await this.look(e.tiles, 1.05); next(); await L.rumble(b, e.tiles, 1600); return;
      case 'drift': play('quake'); await this.look(e.tiles, 1.1); await L.rumble(b, e.tiles, 700); play('wave'); this.bang('KRRRAK!', e.tiles, 0, 0.9); await b.drift(e.tiles, e.dir, 2600, true, e.n ?? 1); await L.reshape(b, e.land, next); return;
      case 'collide': { const m = e.land.filter((l: any) => l.how === 'peak').map((l: any) => l.tile); play('quake'); await this.look(m); await L.rumble(b, e.tiles, 600); await L.shove(b, e.tiles, e.dir, m); play('boom'); this.bang('CRASH!', m, 0, 1, true); await L.reshape(b, e.land, next); return; }
      case 'spin': play('quake'); await this.look(e.tiles, 1.15); await L.rumble(b, e.tiles, 700); play('wave'); this.bang('GRRRIND!', e.tiles, 0, 0.85); await L.turnLand(b, e.tiles, e.at, e.n); await L.reshape(b, e.land, next); return;
      case 'uplift': case 'inlet': { const t = e.land.map((l: any) => l.tile); play('quake'); await this.look(t, 1.1); await L.rumble(b, t, 600); play('wave'); await L.reshape(b, e.land, next); return; }
      case 'turtle': play('wave'); await b.drift(e.tiles, e.dir, 2400, false); if (e.land?.length) await L.reshape(b, e.land, next); return;
      case 'swapn': play('magic'); await L.swapNumbers(b, e.tiles[0], e.tiles[1], next); return;
      case 'build': {
        const at = e.v ?? e.e, k = e.v ? 'v' : 'e'; if (e.p === me) { next(); play('build'); if (e.pay && !e.setup) void flyHand(e.pay, (r) => seatAt(me, me, r), () => b.spotScreen(at), 45); await b.pop(k, at); return; } if (S.opts.follow && !b.seen(at)) await b.lookSpot(at); if (e.pay && !e.setup) await flyHand(e.pay, (r) => seatAt(e.p, me, r), () => b.spotScreen(at), 55); next(); play('build'); void b.ring(at, COLORS[g.players[e.p].color], g.players[e.p].name); await b.pop(k, at); return;
      }
      case 'bank': play('trade'); if (e.p !== me) { await deal(seat(g, e.p), BANK, flat(e.give), flat(e.get)); return; } await flyHand(e.give, (r) => seatAt(e.p, me, r), bankAt, 60); await flyHand(e.get, bankAt, (r) => seatAt(e.p, me, r), 60); return;
      case 'trade': play('trade'); await deal(seat(g, e.a), seat(g, e.b), flat(e.give), flat(e.want)); return;
      case 'gift': if (e.why === 'ally') { play('trade'); await deal(seat(g, e.from), seat(g, e.p), backs(e.n)); } else { play('gain'); await this.gifts({ [e.p]: e.got }, () => this.top()); } return;
      case 'perk': case 'bonus': play('good'); if (e.got) await this.gifts({ [e.p]: e.got }, () => this.top()); return;
      case 'tithe': play('lose'); if (e.p === me) await flyBacks(e.n, seatAt(me, me), bankAt()); else await deal(seat(g, e.p), CAIRN, backs(e.n)); return;
      case 'grit': play('gain'); await this.gifts({ [e.p]: e.got }, () => this.top()); return;
      case 'clear': play('build'); next(); b.puff(b.pos(e.tile), { n: 26, col: ['#a89888', '#e8d8b8'], spread: 1.2, up: 2.4, out: 1.6, s: 0.13 }); await b.wait(700); return;
      case 'brace': { if (e.p !== me && e.pay) { if (S.opts.follow && !b.seen(e.v)) await b.lookSpot(e.v); await flyHand(e.pay, (r) => seatAt(e.p, me, r), () => b.spotScreen(e.v), 55); } next(); play('good'); if (e.p !== me) void b.ring(e.v, COLORS[g.players[e.p].color], g.players[e.p].name); await b.pop('v', e.v); return; }
      case 'well': { play('magic'); const w = g.tiles.find((t) => t.t === 'L'), to = w ? this.at(w.id) : (mid('well') ?? bankAt()); await (e.pay ? flyHand(e.pay, (r) => seatAt(e.p, me, r), () => to, 110) : flyBacks(3, seatAt(e.p, me), to, 110)); if (w) b.puff(b.pos(w.id, 0.6), { n: 34, col: ['#9affc0', '#d9b8ff', '#ffffff'], spread: 0.4, up: 3.4, out: 0.8, s: 0.1 }); return; }
      case 'calm': play('good'); await flyBacks(3, seatAt(e.p, me), mid('ruin') ?? bankAt(), 110); return;
      case 'card': { play(e.to === me ? 'bad' : 'magic'); const ts = [e.tile, e.tile2, ...(e.tiles ?? [])].filter((x) => x !== undefined); if (ts.length) void this.look([...new Set(ts)] as number[], 1.1); await reveal(e.c, e.p >= 0 ? seatAt(e.p, me) : this.top()); if (ts.length) await b.glowTiles(ts, '#ffd98a', 700); next(); if (e.got) await this.gifts(e.got, () => this.top()); const [gone, come] = [[...this.gone], [...this.come]]; if (e.c === 'flag') await deal(seat(g, e.to), NOBODY, e.to === me && gone.length === 1 ? gone : backs(1), [], true); else if (e.c === 'tongue') await deal(seat(g, e.p), seat(g, e.to), e.p === me && gone.length === 1 ? gone : e.to === me && come.length === 1 ? come : backs(1), e.p === me && come.length === e.n ? come : e.to === me && gone.length === e.n ? gone : backs(e.n)); else if (e.from?.length) await Promise.all((e.from as number[]).map((p, i) => { const r = p === me ? (gone[0] ?? -1) : e.p === me ? (come[i] ?? -1) : -1; return fly(seatAt(p, me, r), seatAt(e.p, me, r), r, i * 120, { ms: 1000 }); })); return; }
      case 'betray': { const cut = bond(seat(g, e.p), seat(g, e.to), 'snap', 3000); await b.wait(640); play('betray'); this.bang('SNAP!', [], 0, 0.95); flash('#b01e1e'); b.shake = 0.12; await b.wait(420); b.shake = 0; await cut; return; }
      case 'peeked': if (e.p !== me && e.from !== me) await deal(seat(g, e.from), seat(g, e.p), backs(1), [], true); return;
      case 'grudge': play('lose'); if (e.how === 'steal' && !rest.some((x) => x.k === 'took')) await deal(seat(g, e.to), seat(g, e.p), backs(1), [], true); return;
      case 'pact': play('good'); if (sum(e.give ?? []) + sum(e.want ?? [])) await deal(seat(g, e.a), seat(g, e.b), flat(e.give), flat(e.want)); else await bond(seat(g, e.a), seat(g, e.b), 'join', 1700); return;
      case 'pactend': play('good'); if (e.back) await deal(seat(g, e.b), seat(g, e.a), flat(e.back)); return;
      case 'title': case 'first': case 'honour': case 'ambition': case 'crown': play('crown'); next(); if (e.p >= 0) burst(seatAt(e.p, me)); return;
      case 'beacon': play('crown'); { const v = g.builds.find((x) => x.p === e.p && b.vertexOf(x) === e.v); if (v) await this.look([v.tile], 0.9); } next(); await b.pop('v', e.v); burst(seatAt(e.p, me)); return;
      case 'treasure': play('crown'); await this.look([e.tile]); this.bang('KA-CHING!', [e.tile], 0, 0.8); b.puff(b.pos(e.tile, 0.8), { n: 60, col: ['#ffe27a', '#ffffff', '#ffb03a'], up: 4, out: 2.6, s: 0.14 }); await this.gifts({ [e.p]: e.got }, c(e.tile)); return;
      case 'law': play('horn'); next(); return;
      case 'bids': play(e.win === me ? 'good' : 'trade'); if (e.win >= 0) { await flyHand(e.pay ?? [], (r) => seatAt(e.win, me, r), bankAt, 60); if (e.got) await this.gifts({ [e.win]: e.got }, bankAt); } return;
      case 'raid': play('horn'); await L.raid(b, e.held); play(e.held ? 'good' : 'bad'); this.bang(e.held ? 'CLANG!' : 'CRASH!', [], 0, 0.9); await Promise.all([this.lost(e.lost, () => this.top()), this.gifts(e.got, () => this.top())]); return;
      case 'guard': play('tap'); await flyBacks(1, seatAt(e.p, me), mid('raid') ?? this.top()); return;
      case 'doom': play('boom'); this.bang('DOOM!', [], 500, 1.1); await N.weather(b, 'dark', [], 2800); return;
      case 'ruin': play('bad'); return; case 'final': play('horn'); return; case 'accuse': play('bad'); await bond(seat(g, e.by ?? e.p), seat(g, e.who), 'point', 1900); return;
      case 'verdict': { const l = say(e, g, me)!; play('tick'); setTimeout(() => play(e.right ? 'good' : 'bad'), 1500 * PACE[g.set.pace]); await votes(seat(g, e.who), e.yes, e.no, l.t, l.x ?? '', !!e.right || !e.pass, e.right ? 'eye' : e.pass ? 'x' : 'shield'); return; }
      case 'fates': case 'again': play('dice'); return; case 'round': case 'half': play('tick'); next(); return;
      case 'over': play('win'); next(); void N.weather(b, 'works', [], 6000); return;
      default: return;
    }
  }
  private async act(e: GEvent, g: View, next: () => void) {
    const b = this.b, t = e.tiles as number[], food = () => g.tiles.filter((x) => 'GFM'.includes(x.t) && !x.fog).map((x) => x.id); switch (e.act) {
      case 'quake': play('quake'); await this.look(t, 1.05); this.bang('KRRRAK!', t, 200, 0.9); await N.quake(b, t); return;
      case 'wave': play('wave'); await this.look(t, 1.45); this.bang('SPLOOSH!', t, 1900, 1); await N.wave(b, e.dir, t); return;
      case 'flood': play('rain'); await this.look(t, 1.1); this.bang('SLOSH!', t, 700, 0.75); await N.flood(b, t); return;
      case 'fire': play('fire'); await this.look(t); this.bang('FWOOSH!', t, 300, 0.85); await N.fire(b, t); return;
      case 'eruption': if (e.from === undefined) return; await this.look([e.from, ...t], 1.1); play('boom'); this.bang('KABOOM!', [e.from], 560, 1.05, true); await N.erupt(b, e.from, t); return;
      case 'landslide': play('quake'); await this.look(t); await L.rumble(b, t, 700); play('boom'); this.bang('CRUNCH!', t, 900, 0.85); await N.slide(b, t); return;
      case 'sinkhole': play('quake'); await this.look(t); this.bang('GULP!', [t[0]], 1000, 0.8); await N.sinkhole(b, t[0]); return;
      case 'drought': play('wind'); await this.look(t, 1.2); await N.weather(b, 'heat', t, 3600, 'drought'); return;
      case 'blizzard': play('wind'); await this.look(t, 1.2); this.bang('WHOOOSH!', t, 300, 0.85); await N.weather(b, 'snow', t, 3800, 'blizzard'); return;
      case 'redtide': play('bad'); await this.look(t, 1.2); await N.flood(b, t, 'redtide'); return;
      case 'moors': play('bad'); await this.look(t, 1.1); await Promise.all([N.herd(b, t, true), N.weather(b, 'dark', t, 3200, 'moors')]); return;
      case 'storm': play('rain'); this.bang('KRAKOOM!', [], 680, 1); await N.weather(b, 'rain', [], 3800); return;
      case 'locusts': play('bad'); this.bang('BZZZZZ!', [], 400, 0.85); await N.weather(b, 'swarm', [], 3600); return;
      case 'sickness': play('bad'); await N.weather(b, 'sick', [], 3400); return;
      case 'badblood': play('bad'); await N.weather(b, 'blood', [], 3000); return;
      case 'star': play('magic'); await N.weather(b, 'stars', [], 3200); return;
      case 'festival': play('good'); this.bang('POP! BANG!', [], 800, 0.85); await N.weather(b, 'works', [], 4200); return;
      case 'calmseas': play('good'); await N.weather(b, 'glitter', [], 3000); return;
      case 'migration': play('good'); await this.look(t, 1.1); await Promise.all([N.herd(b, t, false), b.glowTiles(t, '#ffe27a', 2400)]); return;
      default: play('good'); await N.weather(b, 'gold', food(), 3200); return;
    }
  }
}
/** A short tint over the whole screen. */
export function flash(color: string) { const d = document.createElement('div'); d.className = 'flash'; d.style.background = color; document.body.append(d); d.animate([{ opacity: 0 }, { opacity: 0.45 }, { opacity: 0 }], { duration: 700 }).finished.then(() => d.remove(), () => d.remove()); }
/** Gold sparks around a crest. */
export function burst(p: Pt) { const root = document.getElementById('fly') ?? document.body; for (let i = 0; i < 14; i++) { const d = document.createElement('i'); d.className = 'spark'; root.append(d); const a = (i / 14) * 6.283, r = 46 + Math.random() * 40; d.animate([{ transform: `translate(${p.x}px,${p.y}px) scale(1)`, opacity: 1 }, { transform: `translate(${p.x + Math.cos(a) * r}px,${p.y + Math.sin(a) * r + 14}px) scale(.2)`, opacity: 0 }], { duration: 800 + Math.random() * 300, easing: 'cubic-bezier(.1,.7,.3,1)' }).finished.then(() => d.remove(), () => d.remove()); } }

const b0 = (speed: number) => Math.max(0.5, Math.min(4, speed));
/** A drawn sound over a jagged burst. */
function shout(word: string, p: Pt, size: number) {
  const n = 17, R = (k: number, g: number) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * 6.283, r = (i % 2 ? 0.66 : 1 + ((i * 7) % 5) * 0.05) * k; return `${(Math.cos(a) * r * 150 + g).toFixed(1)},${(Math.sin(a) * r * 92 + g).toFixed(1)}`; }).join(' ');
  const d = document.createElement('div'); d.className = 'pow'; d.style.left = `${p.x}px`; d.style.top = `${p.y}px`; d.style.setProperty('--z', String(size)); d.innerHTML = `<svg viewBox="-190 -130 380 260"><defs><pattern id="pd" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="6.5" cy="6.5" r="4" fill="#ff8a1f"/></pattern></defs><polygon points="${R(1.06, 9)}" fill="#ff2f8e"/><polygon points="${R(1.06, -7)}" fill="#1fe0ff"/><polygon points="${R(1.06, 0)}" fill="#0d0620"/><polygon points="${R(0.98, 0)}" fill="#ffe23f"/><polygon points="${R(0.98, 0)}" fill="url(#pd)" opacity=".55"/><text y="24" text-anchor="middle"${word.length > 7 ? ` textLength="${word.length > 8 ? 330 : 300}" lengthAdjust="spacingAndGlyphs"` : ''}>${word}</text></svg>`; document.body.append(d); setTimeout(() => d.remove(), 1500);
}
