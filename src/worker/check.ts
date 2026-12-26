// A check that runs on Cloudflare itself: every minute one table of ten plays a whole game through the real front door,
// and the result goes to the Worker's log. Published only for the check (wrangler.check.jsonc), never left running.
import app, { Room as Base, type Env } from './index';
import { play, type Sock } from '../../scripts/table';

const TABLES = ['10,standard,rift-8,', '10,wrath,olympus-8,', '10,teams,ember-7,', '10,betrayer,salt-7,', '10,long,,council+bids', '10,blitz,,'];
export class Room extends Base {
  private busy = false;
  async check(no: number, secs: number): Promise<string> {
    if (this.busy) return 'busy'; this.busy = true; const env = this.env as Env, spec = TABLES[no % TABLES.length], t = Date.now();
    try {
      const front = await app.fetch(new Request('https://check.local/'), env), page = await front.text(), js = page.match(/\/assets\/index[^"]+\.js/)?.[0] ?? '', code = await app.fetch(new Request(`https://check.local${js}`), env);
      const r = await play({ open: async () => (await app.fetch(new Request('https://check.local/api/rooms', { method: 'POST', headers: { 'cf-connecting-ip': String(Math.random()) } }), env)).json(), dial: async (c) => { const x = await app.fetch(new Request(`https://check.local/ws/${c}`, { headers: { Upgrade: 'websocket' } }), env), w = x.webSocket; if (!w) throw new Error(`status ${x.status}`); w.accept(); return w as unknown as Sock; } }, secs, spec, true);
      const said = JSON.stringify({ check: spec, secs: Math.round((Date.now() - t) / 1000), page: front.status, js: code.status, lines: r.lines, ...r.st }); console.log(`CHECK ${said}`); return said;
    } catch (e) { const m = `CHECK FAILED ${spec} ${e instanceof Error ? e.stack : e}`; console.error(m); return m; } finally { this.busy = false; }
  }
}
export default { fetch: app.fetch, async scheduled(c: ScheduledController, env: Env) { const no = Math.floor(c.scheduledTime / 60_000); await (env.ROOM.getByName(`check-${no % 2}`) as unknown as { check(n: number, s: number): Promise<string> }).check(no, 110); } } satisfies ExportedHandler<Env>;
