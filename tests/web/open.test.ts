import '../ko.ts';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';
import { App } from '../../src/core/engine.ts';
import { EnvironmentError } from '../../src/core/errors.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

test('When the server runs but the app does not open, it is a failure, not an environment problem', async () => {
  const server = createServer((q, r) => { if (q.url === '/loop') { r.writeHead(302, { location: '/loop' }); r.end(); } else r.destroy(); });
  await new Promise<void>((d) => server.listen(0, '127.0.0.1', d));
  server.unref();
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [path, why] of [['/loop', /끝없이/], ['/cut', /연결을 끊/]] as const) {
    const r = await runSteps('열기', [{ title: '열기', run: (a) => a.open({ reset: true }) }], { web: { url: at + path } }, web.driver, { timeoutMs: 1_000, outDir: tmpdir() });
    assert.equal(r.status, 'failed', path);
    assert.match(r.steps[0]!.error!, why);
  }
  server.closeAllConnections(); await new Promise((d) => server.close(d));
  await assert.rejects(new App(web.driver, { web: { url: at } }, 1_000).open(), EnvironmentError);
});

test('A secret typed in an earlier test does not appear in the records of the next test either', async () => {
  const first = await web.show('<input id="card" oninput="e.textContent=this.value.replace(/-/g,\'\')"><p id="e"></p>', 200);
  await first.type({ id: 'card' }, '9410-1234-5678-9012', { secret: true });
  const next = new App(web.driver, { web: { url: web.url } }, 200);
  const said = await next.expect({ visible: { id: 'e' }, text: '없는 글자' }).then(() => '', (e: Error) => e.message);
  assert.match(said, /가려진 값/);
  assert.doesNotMatch(said, /9410|9012/);
});

test('Also masks a secret that the app shows in another form', async () => {
  const app = await web.show('<input id="s">', 200);
  await app.type({ id: 's' }, 'Kim-pass 0101234', { secret: true });
  for (const as of ['KIM-PASS 0101234', 'kimpass0101234', 'Kim.pass.010.1234', encodeURIComponent('Kim-pass 0101234'), Buffer.from('Kim-pass 0101234').toString('base64')]) assert.equal(app.redact(`값은 ${as} 입니다`), '값은 (가려진 값) 입니다', as);
  // When long text is shortened, no part of a secret value is left even if the cut falls in the middle of it.
  const long = await web.show(`<h1 id="t">${'가'.repeat(50)} Kim-pass 0101234</h1>`, 200);
  const said = await long.expect({ visible: { id: 't' }, enabled: false }).then(() => '', (e: Error) => e.message) + await long.tap({ role: 'heading' }).then(() => '', (e: Error) => e.message);
  assert.doesNotMatch(said, /Kim|pass/);
});

test('A short secret does not mask other text', async () => {
  const app = await web.show('<input id="s">', 200);
  await app.type({ id: 's' }, '1', { secret: true });
  assert.equal(app.redact('합계 14,000원, 번호 1'), '합계 14,000원, 번호 (가려진 값)');
});

test('A missing site icon does not count as an app error', async () => {
  const server = createServer((q, r) => { r.statusCode = q.url === '/' ? 200 : 404; r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/' ? '<p>본문</p>' : ''); });
  await new Promise<void>((d) => server.listen(0, '127.0.0.1', d));
  server.unref();
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const r = await runSteps('Icon', [{ title: '열기', run: (a) => a.open({ reset: true }) }, { title: '확인', run: (a) => a.expect({ visible: { text: '본문' } }) }], { web: { url } }, web.driver, { timeoutMs: 1_000, outDir: tmpdir() });
  assert.deepEqual(r.events, []);
  server.closeAllConnections(); await new Promise((d) => server.close(d));
});
