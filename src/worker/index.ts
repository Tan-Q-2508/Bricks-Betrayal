import type { Room } from './room';
import { site } from './site';
export { Room } from './room';

export interface Env { ROOM: DurableObjectNamespace<Room> }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
// Room codes: 4 letters without I, O or L, and no unlucky words.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', BLOCKED = new Set(['FUCK', 'CUNT', 'RAPE', 'ANAX', 'NAZY', 'GAND', 'CHUT', 'RAND', 'BSDK', 'DAMN', 'SEXY', 'KKKK', 'DEAD']);
const isCode = (c: string) => /^[A-HJKMNP-Z]{4}$/.test(c);
const newCode = () => { for (;;) { const c = Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => LETTERS[x % LETTERS.length]).join(''); if (!BLOCKED.has(c)) return c; } };
// A gentle brake on room creation, kept in memory only.
const made = new Map<string, { t: number; n: number }>();
const tooMany = (who: string) => { const now = Date.now(); if (made.size > 4000) made.clear(); const c = made.get(who); if (!c || now - c.t > 60_000) { made.set(who, { t: now, n: 1 }); return false; } return ++c.n > 10; };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), [a, b, c] = url.pathname.split('/').filter(Boolean);
    if (a === 'api' && b === 'rooms' && !c && req.method === 'POST') {
      if (tooMany(req.headers.get('cf-connecting-ip') ?? 'local')) return json({ error: 'Too many new rooms. Wait a minute and try again.' }, 429);
      for (let i = 0; i < 20; i++) { const code = newCode(); if (await env.ROOM.getByName(code).create(code)) return json({ code }); }
      return json({ error: 'No free room code. Try again.' }, 503);
    }
    if (a === 'api' && b === 'rooms' && c && req.method === 'GET') { const code = c.toUpperCase(); return json({ exists: isCode(code) && (await env.ROOM.getByName(code).exists()) }); }
    if (a === 'ws' && b && req.method === 'GET') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const o = req.headers.get('Origin'); if (o && new URL(o).host !== url.host) return new Response('Wrong origin', { status: 403 });
      const code = b.toUpperCase(); return isCode(code) ? env.ROOM.getByName(code).fetch(req) : new Response('No such room', { status: 404 });
    }
    return a === 'api' || a === 'ws' ? json({ error: 'Not found' }, 404) : site(req, url.pathname);
  },
} satisfies ExportedHandler<Env>;
