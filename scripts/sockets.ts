// tsx scripts/sockets.ts <url> <seconds> <room;room;...> [chance to drop out per step, 0.0025]   where room = players,mode,map,mods+mods
import { play, type Sock } from './table';
const [, , url = 'http://127.0.0.1:8787', secs = '45', spec = '10,standard,,', drops = '0.0025'] = process.argv;
const dial = (code: string) => new Promise<Sock>((ok, no) => { const s = new WebSocket(`${url.replace(/^http/, 'ws')}/ws/${code}`); s.onopen = () => ok(s as unknown as Sock); s.onerror = () => no('refused'); });
const { lines, st } = await play({ dial, open: async () => (await fetch(`${url}/api/rooms`, { method: 'POST' })).json() }, +secs, spec, false, +drops);
console.log(lines.join('\n')); console.log(JSON.stringify(st, null, 1)); process.exit(st.bad.length ? 1 : 0);
