// Serves the homepage for the tests. Usage: node site/tools/serve.ts [port]
// People do not need this: index.html opens on its own. MimicProof opens http addresses, so the tests do.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { rules } from './policy.ts';

const ROOT = join(import.meta.dirname, '..');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

export async function serve(port = 4610): Promise<{ url: string; close(): void }> {
  const policy = await rules();
  const server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname), file = normalize(join(ROOT, path === '/' ? 'index.html' : path)), type = TYPES[extname(file)];
    const body = type && file.startsWith(ROOT + sep) ? await readFile(file).catch(() => undefined) : undefined;
    if (body) res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': policy }).end(body); else res.writeHead(404).end();
  });
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

if (import.meta.main) console.log(`Homepage: ${(await serve(Number(process.argv[2] ?? 4610))).url}`);
