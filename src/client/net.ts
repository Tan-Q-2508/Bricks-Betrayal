// The line to the room: joins, comes back by itself after a drop, and hands every message to one listener.
import { S, bump, keep, set, type Shared } from './store';
import type { PrivateGame } from '../engine/view';

let ws: WebSocket | null = null, seq = 0, tries = 0, timer = 0, beat = 0, poke = 0, lastPong = 0, want = false, listener: (full: boolean, s: Shared, me: PrivateGame) => void = () => {};
const waits = new Map<number, (err: string) => void>();
export const onRoom = (f: typeof listener) => { listener = f; };
const token = () => { let t = ''; try { t = localStorage.getItem('bb.token') ?? ''; if (!t) { t = crypto.randomUUID(); localStorage.setItem('bb.token', t); } } catch { t = (token as any).t ??= crypto.randomUUID(); } return t; };

/** Every new line gets a higher number, so a line that was given up and still gets through later cannot push out the one after it. */
let lines = 0; const lineNo = () => { try { lines = Math.max(lines, Number(localStorage.getItem('bb.line')) || 0); } catch { /* private window */ } keep('bb.line', String((lines = Math.max(lines + 1, Date.now())))); return lines; };

export async function createRoom(): Promise<string> { const r = await fetch('/api/rooms', { method: 'POST' }); const j = (await r.json().catch(() => ({}))) as { code?: string; error?: string }; if (!j.code) throw new Error(j.error ?? 'No answer from the server. Check your connection.'); return j.code; }
export async function roomExists(code: string): Promise<boolean> { const r = await fetch(`/api/rooms/${encodeURIComponent(code)}`); return ((await r.json()) as { exists: boolean }).exists; }

/** Opens the room. Resolves with '' once inside, or with the reason why not. */
export function enter(code: string, name: string): Promise<string> { leave(false); want = true; tries = 0; S.code = code; S.name = name; return new Promise((done) => dial(done)); }
function dial(done?: (err: string) => void) {
  clearTimeout(timer); const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${S.code}`); ws = s; seq = 0; const d = lineNo(); let joined = false; const late = window.setTimeout(() => { if (!joined) hang(s); }, Math.min(20_000, 8000 + 4000 * Math.max(0, tries - 1))); // a line that opens but stays silent, or never opens
  s.onopen = () => { lastPong = performance.now(); s.send(JSON.stringify({ t: 'join', name: S.name, token: token(), d })); };
  s.onmessage = (e) => {
    if (ws !== s) return; if (e.data === 'pong') { lastPong = performance.now(); return; } const m = JSON.parse(e.data as string); lastPong = performance.now();
    if (m.t === 'you') { joined = true; clearTimeout(late); tries = 0; S.name = m.name; set({ conn: 'on', gone: '' }); done?.(''); done = undefined; }
    else if (m.t === 'room') { S.skew = m.s.now - Date.now(); listener(m.full, m.s, m.me); }
    else if (m.t === 'ok' || m.t === 'err') { if (!joined && m.t === 'err') { want = false; s.close(); done?.(m.m); done = undefined; set({ conn: 'off', gone: m.m }); return; } waits.get(m.n)?.(m.t === 'err' ? m.m : ''); waits.delete(m.n); }
    else if (m.t === 'doing') { S.doing[m.name] = { k: m.k, at: performance.now() }; bump(); }
  };
  s.onclose = (e) => {
    clearTimeout(late); if (ws !== s) return; ws = null; for (const f of waits.values()) f('The connection dropped. Try again in a moment.'); waits.clear();
    if (e.code === 4002 || e.code === 4003) keep('bb.room', ''); if (e.code === 4002) { want = false; set({ conn: 'off', gone: 'You opened this game on another device.' }); return; } if (e.code === 4003) { want = false; set({ conn: 'off', gone: 'This room has closed.' }); return; }
    if (!want) return; if (done && tries >= 2) { want = false; done('No answer from the room. Check the code and your connection.'); return; }
    if (!done) set({ conn: 'retry' }); const then = done; timer = window.setTimeout(() => dial(then), Math.min(5000, 350 * 2 ** tries++));
  };
}
/** Gives up on a line that no longer answers, without waiting for the browser to notice. */
function hang(s: WebSocket) { if (ws !== s) return; s.close(); if (ws === s) s.onclose?.(new CloseEvent('close')); }
/** Sends something and resolves with '' when it worked, or a message to show. */
export function send(m: Record<string, unknown>): Promise<string> { if (!ws || ws.readyState !== 1) return Promise.resolve('You are offline. Reconnecting…'); const n = ++seq; ws.send(JSON.stringify({ ...m, n })); return new Promise((r) => { waits.set(n, r); setTimeout(() => { if (waits.delete(n)) r('No answer yet. Check your connection.'); }, 9000); }); }
let lastDoing = '', doingAt = 0;
/** Tells the others what this player is busy with, so watching is never a mystery. */
export function doing(k: string) { const t = performance.now(); if (!ws || ws.readyState !== 1 || k === lastDoing || (t - doingAt < 400 && k)) return; lastDoing = k; doingAt = t; ws.send(JSON.stringify({ t: 'doing', k })); }
export function leave(tell = true) { want = false; clearTimeout(timer); const s = ws; ws = null; if (s) { if (tell && s.readyState === 1) s.send(JSON.stringify({ t: 'leave', n: ++seq })); s.close(); } waits.clear(); S.conn = 'off'; }
beat = window.setInterval(() => { const s = ws; if (!s || s.readyState !== 1) return; if (performance.now() - lastPong > 22_000) { hang(s); return; } s.send('ping'); }, 10_000);
poke = window.setInterval(() => { if (ws?.readyState === 1 && !document.hidden && S.screen === 'game') ws.send(JSON.stringify({ t: 'poke' })); if (ws && S.screen !== 'home') keep('bb.at', String(Date.now())); }, 30_000); void beat; void poke;
const wake = () => { if (want && !ws && !document.hidden) { tries = 0; dial(); } else if (ws?.readyState === 1 && !document.hidden) ws.send('ping'); };
document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('pageshow', wake);
