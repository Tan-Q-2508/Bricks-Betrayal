// The game's first address, bricks-and-betrayal.funplays.workers.dev. It sends visitors to the new one.
// The browser keeps the room code in the link (#ABCD), and rooms live in the new Worker, so old invites still work.
// A page that was already open here keeps its files and its room.
import app, { type Env } from './index';
export { Room } from './room';

const NEW = 'https://bnb.funplays.workers.dev';
export default {
  fetch(req: Request, env: Env) {
    const { pathname, search } = new URL(req.url), page = !/^\/(api|ws)(\/|$)|\.[a-z0-9]+$/i.test(pathname);
    return page ? new Response(null, { status: 302, headers: { location: NEW + pathname + search, 'cache-control': 'no-store' } }) : app.fetch(req, env);
  },
} satisfies ExportedHandler<Env>;
