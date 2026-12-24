// The example shop (web). Usage: node examples/shop-web/server.ts [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';

export async function startShop(port = 4600): Promise<{ url: string; close(): Promise<void> }> {
  const html = await readFile(new URL('./index.html', import.meta.url));
  const server = http.createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path === '/') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
    if (path === '/api/broken') return void res.writeHead(500).end('broken');
    res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
  });
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  const { port: actual } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${actual}/`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); }) };
}

if (import.meta.main) console.log(`Example shop: ${(await startShop(Number(process.argv[2] ?? 4600))).url}`);
