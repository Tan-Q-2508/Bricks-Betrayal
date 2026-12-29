// Packs the built site into one block that travels inside the Worker, so publishing needs a single upload and one key.
// Layout: 4 bytes with the size of the index, the index as JSON, then every file back to back (text already gzipped).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const list = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? list(p) : [p]; });
/** public/_headers: a path pattern on its own line, then indented "Name: value" lines. */
function rules(dir: string) { const out: { test: RegExp; h: Record<string, string> }[] = []; for (const l of readFileSync(join(dir, '_headers'), 'utf8').split('\n')) { if (!l.trim()) continue; if (!/^\s/.test(l)) out.push({ test: new RegExp(`^${l.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`), h: {} }); else { const i = l.indexOf(':'); out[out.length - 1].h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); } } return out; }
export function pack(dir: string, out: string) {
  const R = rules(dir), index: Record<string, unknown> = {}, parts: Buffer[] = []; let at = 0;
  for (const f of list(dir).sort()) {
    const path = `/${relative(dir, f).split('\\').join('/')}`, type = TYPES[extname(f)]; if (path === '/_headers') continue; if (!type) throw new Error(`No type for ${path}`);
    const raw = readFileSync(f), small = gzipSync(raw, { level: 9 }), gz = small.length < raw.length * 0.9, body = gz ? small : raw;
    index[path] = { at, n: body.length, gz, h: { 'content-type': type, etag: `"${createHash('sha256').update(raw).digest('base64url').slice(0, 20)}"`, 'cache-control': 'public, max-age=0, must-revalidate', ...Object.assign({}, ...R.filter((r) => r.test.test(path)).map((r) => r.h)) } }; parts.push(body); at += body.length;
  }
  const head = Buffer.from(JSON.stringify(index)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); mkdirSync(join(out, '..'), { recursive: true }); writeFileSync(out, Buffer.concat([size, head, ...parts])); return { files: parts.length, bytes: at };
}
export const packer = (dir: string, out: string): Plugin => ({ name: 'pack-site', apply: 'build', closeBundle() { const r = pack(dir, out); console.log(`packed ${r.files} files, ${Math.round(r.bytes / 1024)} KB`); } });
