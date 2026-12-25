import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import assert from 'node:assert/strict';
import { App, StepFailure, type Condition } from '../../src/core/engine.ts';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import type { AppTarget } from '../../src/core/types.ts';
import { WebDriver } from '../../src/drivers/web.ts';

/** Images of one pixel: a transparent one, a white one, and one that turns from transparent to white. */
const CLEAR = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', WHITE = 'R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=';
const frames = () => { const a = Buffer.from(CLEAR, 'base64'), b = Buffer.from(WHITE, 'base64'); return Buffer.concat([a.subarray(0, a.length - 1), Buffer.from([0x21, 0xf9, 4, 0, 0, 0, 0, 0]), b.subarray(19, -1), Buffer.from([0x3b])]); };
const IMAGES: Record<string, Buffer> = { '/clear.gif': Buffer.from(CLEAR, 'base64'), '/white.gif': Buffer.from(WHITE, 'base64'), '/blink.gif': frames() };

/** Opens one small screen in the real Chrome. The page records what happened in window.S, and the test reads that without going through the tool. */
export async function lab() {
  let html = '';
  const own = { wait: 0, images: 0 };
  const server = createServer((q, r) => {
    if (q.url === '/slow') { setTimeout(() => r.end('ok'), 300); return; }
    if (/^\/never\d*$/.test(q.url!)) return;
    if (q.url === '/stream') { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: 1\n\n'); return; }
    if (q.url === '/lines') { r.writeHead(200, { 'content-type': 'application/x-ndjson' }); r.write('{}\n'); return; }
    if (q.url!.split('?')[0] === '/quick') { r.end('ok'); return; }
    if (q.url === '/drip') { r.writeHead(200, { 'content-type': 'text/event-stream' }); let n = 0; const t = setInterval(() => { r.write(`data: ${++n}\n\n`); if (n > 5) { clearInterval(t); r.end(); } }, 300); return; }
    // The answer begins to arrive then, and is complete much later.
    if (q.url === '/begins') { setTimeout(() => { r.setHeader('content-type', 'application/json'); r.write('{'); setTimeout(() => r.end('}'), 1_400); }, own.wait); return; }
    if (q.url!.split('?')[0] === '/wait') { setTimeout(() => r.end('ok'), own.wait); return; }
    const status = /^\/status\/(\d+)$/.exec(q.url!);
    if (status) { r.writeHead(Number(status[1])); r.end('{}'); return; }
    const image = IMAGES[q.url!.split('?')[0]!];
    if (image) { own.images++; r.writeHead(200, { 'content-type': 'image/gif', 'cache-control': 'no-store' }); r.end(image); return; }
    if (q.url === '/file') { r.writeHead(200, { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename=a.csv' }); r.end('a,b'); return; }
    if (q.url === '/frame') { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end('<button>카드 결제</button>'); return; }
    r.setHeader('content-type', 'text/html; charset=utf-8');
    r.end(/^\/(\?|$)/.test(q.url!) ? `<!doctype html><meta charset="utf-8"><script>S={}</script><body>${html}</body>` : '');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const driver = new WebDriver({ channel: 'chrome' });
  return {
    driver, url,
    /** How long /wait takes to answer. */
    set wait(ms: number) { own.wait = ms; },
    /** How many times the server sent the image. */
    get images() { return own.images; },
    async show(body: string, timeoutMs = 1_500): Promise<App> {
      html = body;
      const app = new App(driver, { web: { url } }, timeoutMs);
      await app.open({ reset: true });
      return app;
    },
    inPage: <T>(js: string) => driver['page']!.evaluate(js) as Promise<T>,
    async close() { await driver.close(); server.closeAllConnections(); await new Promise((done) => server.close(done)); },
  };
}

export const failsWith = (p: Promise<unknown>, condition: Condition, detail = /./) =>
  assert.rejects(p, (e) => { assert.ok(e instanceof StepFailure, String(e)); assert.equal(e.condition, condition, e.message); assert.match(e.message, detail); return true; });

/** Runs the steps of a test file on a screen. */
export async function runs(web: Awaited<ReturnType<typeof lab>>, html: string, steps: string, outDir: string, timeoutMs = 1_500, target: Omit<AppTarget, 'web'> = {}) {
  await web.show(html);
  const flow = parseFlow(`app: a\nsteps:\n  - open: { reset: true }\n${steps.trim().split('\n').map((l) => `  ${l.trim()}`).join('\n')}\n`, { file: '', env: {}, include: () => { throw new Error(); } });
  return runSteps('test', flow.steps, { web: { url: web.url }, ...target }, web.driver, { timeoutMs, outDir });
}
type Result = Awaited<ReturnType<typeof runs>>;
export const passes = (r: Result) => { assert.equal(r.status, 'passed', JSON.stringify(r)); assert.deepEqual(r.notes, []); };
/** status: blocked means that the test file has to be changed, not the app. */
export const stops = (r: Result, why: RegExp, status: Result['status'] = 'failed') => { assert.equal(r.status, status, JSON.stringify(r)); assert.match([r.steps.at(-1)!.error, ...r.flaws].join('\n'), why); };
