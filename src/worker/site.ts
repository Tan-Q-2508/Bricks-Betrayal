// The game's own files, packed into one block by the build (scripts/pack.ts) and handed out from memory.
import block from '../../pack/site.bin';

interface File { at: number; n: number; gz: boolean; h: Record<string, string> }
const size = new DataView(block).getUint32(0), files: Record<string, File> = JSON.parse(new TextDecoder().decode(new Uint8Array(block, 4, size)));
export function site(req: Request, path: string): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const key = Object.hasOwn(files, path) ? path : /\.[a-z0-9]+$/i.test(path) ? '' : '/index.html', f = files[key]; if (!f) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
  if ((req.headers.get('if-none-match') ?? '').replace(/W\//g, '').split(/\s*,\s*/).includes(f.h.etag)) return new Response(null, { status: 304, headers: f.h });
  const h = new Headers(f.h); if (f.gz) h.set('vary', 'accept-encoding');
  // Every browser takes gzip. The odd link-preview robot doesn't, so it gets the plain text.
  if (f.gz && req.method === 'GET' && !/gzip|\*/.test(String((req.cf as { clientAcceptEncoding?: string } | undefined)?.clientAcceptEncoding ?? req.headers.get('accept-encoding') ?? ''))) return new Response(new Response(new Uint8Array(block, 4 + size + f.at, f.n)).body!.pipeThrough(new DecompressionStream('gzip')), { headers: h });
  if (f.gz) h.set('content-encoding', 'gzip');
  return new Response(req.method === 'HEAD' ? null : new Uint8Array(block, 4 + size + f.at, f.n), { headers: h, encodeBody: f.gz ? 'manual' : 'automatic' });
}
