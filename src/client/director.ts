// Plays what happened, one thing at a time. The server says what changed; this decides when you see it.
import { PACE, SHOW, showFor } from '../engine/defs';
import { isBlitz } from '../engine/game';
import type { GEvent } from '../engine/types';
import type { PrivateGame } from '../engine/view';
import { after } from './after';
import { BIG, say, type Say } from './say';
import { S, bump, merge, serverNow, set, type Shared, type View } from './store';
import type { Stage } from './stage';
import { landAll } from './fly';

interface Batch { evs: GEvent[]; to: View }
let stage: Stage | null = null, queue: Batch[] = [], running = false, last = 0, run = 0, left: GEvent[] = [], movesCamera: (e?: GEvent) => boolean = () => false;
const SMALL = new Set(['build', 'bank', 'brace', 'clear', 'grit', 'guard', 'well', 'tithe', 'perk', 'gift', 'reveal', 'calm']), QUIET = new Set(['half']);
export const board = () => stage?.b ?? null;
export function attach(s: Stage, far: typeof movesCamera) { stage = s; movesCamera = far; s.b.instant = document.hidden; if (S.g) { s.sync(S.g); void s.b.home(true); } if (queue.length) void go(); }
const pace = () => PACE[S.g?.set.pace ?? 'normal'];
/** Whoever is robbed sees the card itself a moment after the creature lands; everyone else sees only its back. */
const time = (e: GEvent, rest: GEvent[] = []) => (e.k === 'took' ? 1900 : e.k === 'peeked' && (e.p === S.me || e.from === S.me) ? 0 : e.k === 'stir' && rest[0]?.k === 'took' ? SHOW.stir : showFor(e)) * pace();
/** Things that should not make anyone wait: my own small moves, my turn starting, and other people's small moves in Blitz. */
const light = (e: GEvent, g: View) => (SMALL.has(e.k) && (e.p === S.me || isBlitz(g as any))) || (e.k === 'turn' && e.p === S.me) || QUIET.has(e.k);
const nap = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const wait = (ms: number) => (stage ? stage.b.wait(ms) : document.hidden ? Promise.resolve() : nap(ms));

/** Every message from the room ends up here. */
export function onState(full: boolean, s: Shared, me: PrivateGame) {
  const was = S.room; S.room = s; S.me = me.i;
  if (s.phase === 'lobby' || !s.game) { halt(); last = 0; S.live = S.g = null; S.log = []; S.away = []; set({ screen: 'lobby', mode: null, now: null, playing: false, ...(was?.phase === 'game' ? { sheet: '', arg: null } : {}) }); return; }
  const to = merge(s.game, me), fresh = !S.live || S.live.id !== to.id, seen = fresh ? 0 : last, evs = [...s.ev, ...me.ev].filter((e) => e.id > seen).sort((a, b) => a.id - b.id); if (evs.length) last = evs[evs.length - 1].id; S.live = to;
  if (fresh) {
    halt(); S.log = []; S.away = []; S.mode = null; S.sheet = ''; const begin = !full || (evs[0]?.k === 'start' && evs.length <= 3); S.screen = 'game';
    if (begin) { S.g = evs.some((e) => e.k === 'landed') ? { ...to, builds: [], roads: [], players: to.players.map((P) => ({ ...P, n: 0, hand: P.hand.map(() => 0) })) } : to; stage?.sync(S.g); push(evs, to); bump(); return; }
    note(evs, to); if (me.from) { const l = recap(evs.filter((e) => e.id > me.from!), to); if (l.length > 2) S.away = l; } S.g = to; stage?.sync(to); void stage?.b.home(true); bump(); return; // a new device, or the page was reloaded
  }
  const ms = evs.reduce((a, e) => a + time(e), 0); if (full && ms > 11_000) { halt(); S.away = recap(evs, to); note(evs, to); S.g = to; stage?.sync(to); bump(); return; } // back after a longer break: one summary instead of a long replay
  push(evs, to);
}
/** The most telling lines of what somebody missed. */
function recap(evs: GEvent[], g: View): Say[] { const l = evs.map((e) => ({ e, s: say(e, g, S.me) })).filter((x) => x.s && !['turn', 'round', 'half', 'quiet', 'guard', 'bank'].includes(x.e.k) && !(x.e.k === 'helper' && !x.e.got)), mine = l.filter((x) => x.s!.y || x.e.p === S.me), rest = l.filter((x) => !mine.includes(x) && BIG.has(x.e.k) && x.e.k !== 'roll'); return [...mine.slice(-8), ...rest.slice(-6)].sort((a, b) => a.e.id - b.e.id).map((x) => x.s!); }
function note(evs: GEvent[], g: View) { for (const e of evs) { if (e.k === 'round') S.log.push({ id: e.id, r: e.n, s: { t: `Round ${e.n}`, ic: 'sun', tone: 'calm' } }); else { const l = QUIET.has(e.k) ? null : say(e, g, S.me); if (l && e.k !== 'turn') S.log.push({ id: e.id, r: g.round, s: l }); } } if (S.log.length > 400) S.log = S.log.slice(-400); }
/** Drops everything still waiting. Animations under way jump to their end first. */
let calmDown: Promise<unknown> | null = null;
function halt() { run++; queue = []; left = []; running = false; S.now = null; S.playing = false; S.stage = ''; const b = stage?.b; if (!b || !(b.tweens.size || b.kept)) return; b.instant = true; b.flush(); landAll(); stage!.rate(1); b.kept = null; calmDown = nap(90).then(() => { b.instant = document.hidden; calmDown = null; }); }
let shoutOff = 0;
/** A short banner that waits for nobody. */
function shout(l: Say, id: number, ms: number) { S.now = { ...l, id, ms, big: false }; clearTimeout(shoutOff); shoutOff = window.setTimeout(() => { if (S.now?.id === id) { S.now = null; bump(); } }, ms); }

/** Called whenever the table is quiet and the newest state is on screen. */
const idle = new Set<() => void>(); export const onIdle = (f: () => void) => { idle.add(f); };
function push(evs: GEvent[], to: View) { if (!evs.length && !running) { S.g = to; stage?.sync(to); bump(); idle.forEach((f) => f()); return; } queue.push({ evs, to }); void go(); }
/** Runs a little faster when this screen has fallen behind the table. */
function tempo(e: GEvent, rest: GEvent[]) { const l = [e, ...rest, ...queue.flatMap((b) => b.evs)], todo = l.reduce((a, x, i) => a + time(x, l.slice(i + 1, i + 3)), 0), late = todo - Math.max(0, (S.room?.busy ?? 0) - serverNow()); return late > 2500 ? Math.min(2.6, 1 + (late - 1500) / 5000) : 1; }
const busy = () => { const g = S.g!; return [...left, ...queue.flatMap((b) => b.evs)].some((e) => !light(e, g)); };
/* A roll's banner waits a second, so the result is told once the dice have landed. */
async function go() {
  if (running) return; running = true; const mine = ++run; if (calmDown) await calmDown; if (mine !== run) return;
  while (queue.length && mine === run) {
    const { evs, to } = queue.shift()!;
    for (let i = 0; i < evs.length && mine === run; i++) {
      stage?.b.redress(); // a look picked in the meantime
      const e = evs[i], rest = evs.slice(i + 1), st = S.g!, nx = after(st, e, to, rest, S.me), l = light(e, st); if (e.k === 'round' || e.k === 'half') { S.stage = e.k; S.num = e.k === 'round' ? e.n : st.round; S.then = to.pend.length || to.phase !== 'roll' ? -1 : to.turn; } else if (e.k === 'turn' || e.k === 'roll') S.stage = ''; else if (S.stage !== 'round' && S.stage !== 'half') { S.stage = e.k === 'stir' ? 'sent' : e.k === 'verdict' ? 'votes' : e.k === 'tithe' ? 'paid' : ''; if (e.k === 'tithe') S.then = e.p; }
      const hid = document.hidden, line = say(e, st, S.me), ms = time(e, rest), r = tempo(e, rest); left = evs.slice(i); S.playing = busy(); note([e], { ...st, round: e.k === 'round' ? e.n : st.round });
      if (hid && line && (line.y || BIG.has(e.k)) && !['roll', 'turn'].includes(e.k)) S.away.push(line);
      if (line && !l && ms >= 300) { const now = { ...line, ...(e.k === 'card' ? { x: '' } : e.k === 'verdict' ? { t: 'The votes are in', x: '', tone: undefined, ic: 'eye' } : {}), id: e.id, ms: ms / r, big: BIG.has(e.k) }; if (e.k === 'roll' && stage && !hid) { S.now = null; setTimeout(() => { if (mine === run && left[0] === e) { S.now = { ...now, ms: now.ms - 1000 / r }; bump(); } }, 1000 / r); } else S.now = now; } else if (line && e.k === 'turn') shout(line, e.id, 2200); else if (l && e.p === S.me) S.now = null; bump();
      if (stage) { stage.rate(r); try { const show = stage.play(e, st, nx, rest); await Promise.race([Promise.all([show, wait(l ? 0 : ms)]), l ? Promise.race([show, wait(520)]) : wait(ms * 2 + 9000)]); } catch (x) { console.error('event', e.k, x); } } else await wait(l ? 0 : Math.min(ms, 1500));
      if (mine !== run) return; S.g = nx; const nextE = rest[0] ?? queue[0]?.evs[0]; if (stage && stage.b.kept && !movesCamera(nextE) && nextE?.k !== 'took' && !(e.k === 'build' && nextE?.k === 'build')) void stage.back(); bump();
    }
    if (mine !== run) return; S.g = to; stage?.sync(to); left = []; S.playing = busy(); S.stage = ''; bump();
  }
  if (mine !== run) return; running = false; S.playing = false; stage?.rate(1); if (S.now && !(S.now.who === S.me && S.now.ic === 'dice' && !S.now.big)) S.now = null; bump(); idle.forEach((f) => f());
}
/** Tap to hurry the current moment along. */
export function skip() { if (running) stage?.hurry(); }
document.addEventListener('visibilitychange', () => { const b = stage?.b; if (!b) return; b.instant = document.hidden; if (document.hidden) { b.flush(); S.away = []; } else { if (S.g) stage!.sync(S.g); if (S.away.length < 3) S.away = []; else S.away = S.away.slice(-12); bump(); } });
export const showing = () => running;
