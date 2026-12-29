// One room: who is here, what they chose, and the clock. Pure, so every drop-out and rejoin can be tested without a server.
import { COLORS, DEFAULTS, MODES, REALMS } from './defs';
import * as G from './game';
import { autoMove, botMove } from './bot';
import { blocked } from './ready';
import { mapById, mapsFor, type MapInfo } from './maps';
import { fitMods, mapSays } from './mods';
import { RuleError, type Game, type Intent, type Settings } from './types';
import { privateGame, publicEvents, publicGame } from './view';

export const MAX_PLAYERS = 10, MAX_PEOPLE = 24, GRACE = 20_000, LOBBY_TTL = 30 * 60_000, GAME_TTL = 24 * 3600_000;
export interface Member { name: string; token: string; color: number; bot: boolean; team: number; conn: boolean; at: number; left: number; watch: boolean; /** the last event they saw before they dropped out */ seen?: number; /** the number of the line they are on: every new line of a device has a higher one */ line?: number }
export interface Room {
  code: string; members: Member[]; host: string; set: Settings; phase: 'lobby' | 'game'; game: Game | null; gameNo: number; paused: boolean;
  created: number; empty: number; busy: number; turnEnd: number; pendEnd: number; botAt: number; key: string; pendKey: string; forced: number; botQ: number[]; sent: number;
}
const BOT_NAMES = ['Bramble', 'Osk', 'Tansy', 'Fennick', 'Marrow', 'Pell', 'Juniper', 'Cobb', 'Wren', 'Thistle'];
const no = (m: string): never => { throw new RuleError(m); };
export const cleanName = (s: unknown) => { const n = String(s ?? '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim(); return [...n].slice(0, 12).join('').trim(); };
const same = (a: string, b: string) => a.toLocaleLowerCase('en') === b.toLocaleLowerCase('en');
export const newRoom = (code: string, now: number): Room => ({ code, members: [], host: '', set: { ...DEFAULTS }, phase: 'lobby', game: null, gameNo: 0, paused: false, created: now, empty: now, busy: 0, turnEnd: 0, pendEnd: 0, botAt: 0, key: '', pendKey: '', forced: -1, botQ: [], sent: 0 });
export const find = (r: Room, name: string) => r.members.find((m) => same(m.name, name));
export const seated = (r: Room) => r.members.filter((m) => !m.watch);
const people = (r: Room) => r.members.filter((m) => m.conn && !m.bot);
export const seatOf = (r: Room, name: string) => (r.game ? r.game.players.findIndex((P) => same(P.name, name)) : -1);
const freeColor = (r: Room) => COLORS.findIndex((_, i) => !seated(r).some((m) => m.color === i));

/** Joining and coming back are the same thing: code + name. A name that is still connected belongs to that device. */
export function join(r: Room, rawName: unknown, token: string, now: number, line = 0): { m: Member; took: boolean; back: boolean; late?: boolean } {
  const name = cleanName(rawName); if (!name) no('Type a name first.'); if (!token || token.length > 64) no('Please reload the page.');
  const old = find(r, name);
  if (old) {
    if (old.bot) no('That name is taken by a practice player.'); if (old.conn && old.token !== token) no('That name is in use in this room. If it is you, close the other device first.');
    if (old.conn && line && line < (old.line ?? 0)) return { m: old, took: false, back: true, late: true }; // a line this device gave up on earlier, arriving after its newer one
    const took = old.conn; if (took) old.seen = lastEvent(r); old.line = line; old.token = token; old.conn = true; old.at = now; old.left = 0; arrived(r, now); return { m: old, took, back: true };
  }
  if (r.members.length >= MAX_PEOPLE) no('This room is full.'); const live = r.phase === 'game' && r.game!.phase !== 'over', watch = live || seated(r).length >= MAX_PLAYERS;
  const m: Member = { name, token, color: watch ? 0 : freeColor(r), bot: false, team: 0, conn: true, at: now, left: 0, watch, line }; r.members.push(m); if (!r.host) r.host = name; arrived(r, now); return { m, took: false, back: false };
}
function arrived(r: Room, now: number) { if (r.empty) { r.empty = 0; if (r.game) { r.busy = Math.max(r.busy, now) + 1500; restartClocks(r); } } passHost(r, now); syncConn(r); }
const adrift = (r: Room, now: number) => { const h = find(r, r.host); return !h || (!h.conn && now >= h.left + GRACE); };
/** A host whose connection only blinks stays host. After the grace time, or when they leave on purpose, the longest-connected person takes over for good. */
function passHost(r: Room, now: number, must = adrift(r, now)) { const next = must ? people(r).sort((a, b) => a.at - b.at)[0] : null; if (!next || same(next.name, r.host)) return false; r.host = next.name; return true; }
export function drop(r: Room, name: string, now: number) {
  const m = find(r, name); if (!m || !m.conn) return; m.conn = false; m.left = now; m.seen = lastEvent(r);
  if (!people(r).length) r.empty = now; syncConn(r);
}
/** Leaving on purpose. In the lobby the seat is given up; in a game it is kept in case you change your mind. */
export function leave(r: Room, name: string, now: number) { drop(r, name, now); if (r.phase === 'lobby') r.members = r.members.filter((m) => !same(m.name, name)); if (same(r.host, name)) passHost(r, now, true); }
function syncConn(r: Room) { r.game?.players.forEach((P) => { const m = find(r, P.name); P.conn = !!m && (m.conn || m.bot); }); }

const CHOICES: Record<string, readonly any[]> = { mode: Object.keys(MODES), acts: ['off', 'rare', 'normal', 'cruel'], creatures: ['off', 'helpers', 'few', 'many'], timer: [0, 45, 60, 90, 120], pace: ['relaxed', 'normal', 'quick'], target: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], handLimit: [7, 8, 9, 10, 12, 15], starting: ['normal', 'rich'], teamSize: [2, 3], diff: ['', 'Medium', 'Hard', 'Brutal'], realm: ['', ...Object.keys(REALMS)] };
const FLAGS = ['signs', 'drift', 'fairDice', 'gentle', 'grit', 'ambitions', 'pacts', 'quickSetup', 'reshuffle'];
export function mergeSettings(cur: Settings, patch: any): Settings {
  const s: any = { ...cur }; if (!patch || typeof patch !== 'object') return s;
  for (const [k, v] of Object.entries(patch)) { if (k in CHOICES) { if (CHOICES[k].includes(v)) s[k] = v; } else if (FLAGS.includes(k)) { if (typeof v === 'boolean') s[k] = v; } else if (k === 'map' && typeof v === 'string' && (v === 'random' || mapById(v))) s.map = v; }
  if (patch.mode && patch.mode !== cur.mode && patch.target === undefined) s.target = patch.mode === 'long' ? 14 : 10;
  s.mods = fitMods(s, Array.isArray(patch.mods) ? patch.mods.slice(0, 40) : cur.mods); return s; // mods that don't fit the rest never get in
}
/** Everything in the lobby, and the host's controls during a game. */
export function lobby(r: Room, who: string, m: any, now: number) {
  const me = find(r, who); if (!me) return no('Join first.'); const host = same(r.host, who), hostOnly = () => { if (!host) no('Only the host can do that.'); }, inLobby = () => { if (r.phase !== 'lobby') no('The game has already started.'); };
  switch (m.do) {
    case 'color': inLobby(); if (!Number.isInteger(m.c) || !COLORS[m.c] || seated(r).some((x) => x !== me && x.color === m.c)) no('Someone has that colour.'); me.color = m.c; return;
    case 'team': inLobby(); if (Number.isInteger(m.n) && m.n >= 0 && m.n < 5) { const x = m.name && host ? find(r, m.name) : me; if (x) x.team = m.n; } return;
    case 'sit': inLobby(); if (me.watch) { if (seated(r).length >= MAX_PLAYERS) no('All ten seats are taken.'); me.watch = false; me.color = freeColor(r); } return;
    case 'watch': inLobby(); me.watch = true; return;
    case 'set': hostOnly(); inLobby(); r.set = mergeSettings(r.set, m.set); return;
    case 'bot': { hostOnly(); inLobby(); if (seated(r).length >= MAX_PLAYERS) no('All ten seats are taken.'); const name = BOT_NAMES.find((n) => !find(r, n)); if (!name) return; r.members.push({ name, token: '', color: freeColor(r), bot: true, team: 0, conn: false, at: now, left: 0, watch: false }); return; }
    case 'kick': { hostOnly(); inLobby(); const x = find(r, String(m.name)); if (!x || x === me) return; r.members = r.members.filter((y) => y !== x); return; }
    case 'host': { hostOnly(); const x = find(r, String(m.name)); if (x?.conn && !x.bot) r.host = x.name; return; }
    case 'start': hostOnly(); inLobby(); start(r, now); return;
    case 'pause': hostOnly(); if (r.phase !== 'game' || r.game!.phase === 'over') return; r.paused = !r.paused; if (!r.paused) { r.busy = Math.max(r.busy, now); restartClocks(r); } r.botAt = 0; return;
    case 'again': hostOnly(); if (r.phase !== 'game' || r.game!.phase !== 'over') return no('Finish this game first.'); toLobby(r); return;
    case 'stop': hostOnly(); if (r.phase === 'game') toLobby(r); return;
    default: no('Unknown request.');
  }
}
function toLobby(r: Room) { r.phase = 'lobby'; r.game = null; r.paused = false; r.members = r.members.filter((m) => m.conn || m.bot); for (const m of r.members) if (m.watch && !m.bot && seated(r).length < MAX_PLAYERS) { m.watch = false; m.color = freeColor(r); } }
export function start(r: Room, now: number, seed = Math.floor(now * 7.13) ^ ((r.gameNo + 1) * 48271)) {
  r.members = r.members.filter((m) => m.conn || m.bot || r.phase !== 'lobby'); const s = seated(r), n = s.length; const why = blocked(r.set, n); if (why) no(why);
  let map = r.set.map === 'random' ? undefined : mapById(r.set.map);
  if (!map) { const last = r.game?.map, fits = (x: MapInfo[]) => { const y = x.filter((m) => !r.set.mods.some((k) => mapSays(m, k))); return y.length ? y : x; }, pool = fits([mapsFor(n, r.set.realm, r.set.diff), mapsFor(n, r.set.realm), mapsFor(n, '', r.set.diff), mapsFor(n)].find((x) => x.length)!).filter((x, _, a) => a.length < 2 || x.id !== last); map = pool[(seed >>> 3) % pool.length]; }
  let teams = s.map((m) => m.team); if (r.set.mode === 'teams') { const size = r.set.teamSize, nT = n / size, cnt = Array(nT).fill(0), out: number[] = Array(n).fill(-1); s.forEach((m, i) => { if (m.team < nT && cnt[m.team] < size) { out[i] = m.team; cnt[m.team]++; } }); s.forEach((_, i) => { if (out[i] < 0) { const t = cnt.findIndex((c) => c < size); out[i] = t; cnt[t]++; } }); teams = out; s.forEach((m, i) => (m.team = teams[i])); }
  r.gameNo++; r.game = G.newGame(`${r.code}-${r.gameNo}`, seed, { ...r.set, map: map.id }, s.map((m, i) => ({ name: m.name, color: m.color, bot: m.bot, team: teams[i] }))); r.phase = 'game'; r.paused = false; r.sent = 0; r.members.forEach((m) => { m.seen = 0; }); r.busy = now; r.key = ''; r.pendKey = ''; r.forced = -1; r.botAt = 0; r.botQ = []; r.turnEnd = 0; r.pendEnd = 0;
  quick(r); syncConn(r); after(r, now);
}
/** Quick setup: places every camp at once, as soon as nobody has a power left to choose. */
function quick(r: Room) { const g = r.game!; if (!r.set.quickSetup || g.phase !== 'setup' || g.pend.length) return; for (let i = 0; i < 200 && g.phase === 'setup'; i++) { const p = G.setupPlayer(g); G.act(g, p, autoMove(g, p)!); } G.landed(g); }
/** A move by a person. Throws RuleError with a message for them; the caller must then discard the room object. */
export function play(r: Room, who: string, a: Intent, now: number) {
  const p = seatOf(r, who); if (!r.game || p < 0) no('You are watching this game.'); if (r.paused) no('The game is paused.'); if (!a || typeof a !== 'object' || typeof a.a !== 'string') no('Unknown move'); G.act(r.game!, p, a); quick(r); after(r, now);
}
const pendKey = (g: Game) => g.pend.map((x) => x.k + x.p).join() + (g.phase === 'setup' ? `s${g.setup!.i}${g.setup!.step}` : '');
/** Moves the clocks on after anything happened. */
function after(r: Room, now: number) {
  const g = r.game!; r.busy = Math.max(r.busy, now) + g.cine; if (r.turnEnd) r.turnEnd += g.cine; if (r.pendEnd) r.pendEnd += g.cine; g.cine = 0; r.botAt = 0; clocks(r);
}
const limit = (r: Room) => r.set.timer * 1000;
function clocks(r: Room) {
  const g = r.game!; if (g.phase === 'over') { r.turnEnd = r.pendEnd = 0; return; }
  const k = `${g.turnNo}`, pk = pendKey(g);
  if (k !== r.key) { r.key = k; r.botQ = g.phase === 'setup' ? [] : G.isBlitz(g) ? g.players.map((_, i) => i).filter((i) => g.players[i].bot) : [G.partnerOf(g)].filter((i) => i >= 0 && g.players[i].bot); r.turnEnd = G.isBlitz(g) && g.phase !== 'setup' ? r.busy + ({ 0: 15, 45: 9, 60: 11, 90: 14, 120: 18 } as any)[r.set.timer] * 1000 : limit(r) && g.phase !== 'setup' ? r.busy + limit(r) : 0; }
  if (pk !== r.pendKey) { const had = r.pendKey.split(','), fresh = !r.pendEnd || pk.split(',').some((x) => !had.includes(x)); r.pendKey = pk; if (!pk || !limit(r)) r.pendEnd = 0; else if (fresh) r.pendEnd = r.busy + (g.phase === 'setup' ? 75_000 : 40_000); // someone else choosing doesn't give you more time
    if (!pk && r.turnEnd && !G.isBlitz(g)) r.turnEnd = Math.max(r.turnEnd, r.busy + 15_000); }
}
const restartClocks = (r: Room) => { r.turnEnd = 0; r.pendEnd = 0; r.key = ''; r.pendKey = ''; r.botAt = 0; clocks(r); };
const isBot = (r: Room, p: number) => r.game!.players[p]?.bot;
const botTalk = (g: Game) => g.offers.some((o) => g.players.some((P, i) => P.bot && i !== o.from && (o.to === null || o.to === i) && !o.ans[i])) || g.pacts.some((x) => !x.on && g.players[x.b].bot);
const botWaits = (g: Game) => g.offers.some((o) => g.players[o.from].bot && !g.players.some((_, i) => i !== o.from && o.ans[i] === 'yes') && g.players.some((_, i) => i !== o.from && (o.to === null || o.to === i) && !o.ans[i]));
/** When the room next needs to act on its own, or 0 for never. */
export function nextWake(r: Room, now: number): number {
  if (!people(r).length) return (r.empty || now) + (r.phase === 'game' ? GAME_TTL : LOBBY_TTL); const g = r.game, h = find(r, r.host), hw = h && !h.conn ? Math.max(now + 50, h.left + GRACE) : 0; if (r.phase !== 'game' || !g || g.phase === 'over' || r.paused) return hw;
  const w: number[] = hw ? [hw] : [], wait = G.waiting(g); if (r.turnEnd) w.push(r.turnEnd); if (r.pendEnd) w.push(r.pendEnd);
  for (const p of wait) { const P = g.players[p]; if (P.bot) continue; const m = find(r, P.name); if (!m || !m.conn) w.push(Math.max(r.busy + 600, (m?.left ?? 0) + GRACE)); else if (r.forced === g.turnNo && p === g.turn) w.push(r.busy + 600); }
  if (wait.some((p) => isBot(r, p)) || r.botQ.length || botTalk(g)) { if (!r.botAt) r.botAt = botTalk(g) ? now + 1300 : botWaits(g) ? now + 12_000 : Math.max(r.busy, now) + 900; w.push(r.botAt); }
  return w.length ? Math.max(now + 50, Math.min(...w)) : 0;
}
/** Does whatever is due. Returns true if anything changed. */
export function tick(r: Room, now: number): boolean {
  const g = r.game, moved = passHost(r, now); if (!people(r).length || r.phase !== 'game' || !g || g.phase === 'over' || r.paused) return moved; let did = false; const mv = (p: number, a: Intent) => { G.act(g, p, a); quick(r); did = true; };
  const wait = G.waiting(g);
  for (const p of wait) {
    const P = g.players[p]; if (P.bot) continue; const m = find(r, P.name), gone = (!m || !m.conn) && now >= Math.max(r.busy + 600, (m?.left ?? 0) + GRACE), late = r.pendEnd > 0 && now >= r.pendEnd, over = !G.isBlitz(g) && !g.pend.length && p === g.turn && r.turnEnd > 0 && now >= r.turnEnd, again = r.forced === g.turnNo && p === g.turn && now >= r.busy + 600;
    if (gone || late || over || again) { if (over) r.forced = g.turnNo; const a = autoMove(g, p); if (a) { mv(p, a); break; } }
  }
  if (!did && r.botAt && now >= r.botAt) {
    r.botAt = 0; const order = [...new Set([...g.players.keys()].filter((i) => isBot(r, i)))].sort((a, b) => Number(wait.includes(b)) - Number(wait.includes(a))); const talk = botTalk(g);
    for (const p of order) { if (!talk && !wait.includes(p) && !r.botQ.includes(p)) continue; const a = botMove(g, p); if (a) { mv(p, a); break; } r.botQ = r.botQ.filter((x) => x !== p); const o = g.offers.find((x) => x.from === p); if (o && !talk) { mv(p, { a: 'cancel', id: o.id }); break; } }
  }
  if (!did && G.isBlitz(g) && g.phase !== 'setup' && r.turnEnd && now >= r.turnEnd) { G.blitzTick(g); did = true; }
  if (did) after(r, now); return did || moved;
}

/* ------------------------------------------------------------------ what gets sent */
export function shared(r: Room, now: number, since: number) {
  return { t: 'room', code: r.code, host: r.host, phase: r.phase, set: r.set, paused: r.paused, gameNo: r.gameNo, now, busy: r.busy, turnEnd: r.turnEnd, pendEnd: r.pendEnd, members: r.members.map((m) => ({ name: m.name, color: m.color, bot: m.bot, team: m.team, conn: m.conn || m.bot, watch: m.watch })), game: r.game ? publicGame(r.game) : null, ev: r.game ? publicEvents(r.game, since) : [] };
}
export const personal = (r: Room, name: string, since: number) => (r.game ? { ...privateGame(r.game, seatOf(r, name), since), ...(since ? {} : { from: find(r, name)?.seen ?? 0 }) } : { i: -1, ev: [] });
export const lastEvent = (r: Room) => (r.game ? r.game.nextId - 1 : 0);
/** Drops the board pictures that only the next message needed, so they are never saved. */
export const trim = (r: Room) => { for (const e of r.game?.ev ?? []) if (e.snap) delete e.snap; };
