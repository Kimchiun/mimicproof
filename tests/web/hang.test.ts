import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { tmpdir } from 'node:os';
import { runSteps } from '../../src/core/run.ts';
import { failsWith, lab } from './pages.ts';

let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

test('When the app freezes, fails instead of waiting forever, and the next test still runs', { timeout: 40_000 }, async () => {
  const app = await web.show('<button onclick="for(;;);">결제</button>');
  const t = performance.now();
  await failsWith(app.tap({ text: '결제' }), 'responding');
  assert.ok(performance.now() - t < 12_000, `${Math.round(performance.now() - t)}ms`);
  const next = await web.show('<button onclick="S.hit=1">결제</button>');
  await next.tap({ text: '결제' });
  assert.equal(await web.inPage('S.hit'), 1);
});

test('After the app freezes, does not wait another time limit for the failure screenshot', { timeout: 40_000 }, async () => {
  await web.show('<button onclick="for(;;);">결제</button>');
  const t = performance.now();
  const r = await runSteps('Frozen', [{ title: '열기', run: (a) => a.open() }, { title: '탭', run: (a) => a.tap({ text: '결제' }) }], { web: { url: web.url } }, web.driver, { timeoutMs: 6_000, outDir: tmpdir() });
  const spent = performance.now() - t;
  assert.equal(r.status, 'failed');
  assert.match(r.steps.at(-1)!.error!, /응답하지 않음/);
  assert.ok(spent < 11_000, `${Math.round(spent)}ms`);
});

test('The next test after a frozen screen starts right away, and says that it was opened anew', { timeout: 40_000 }, async () => {
  const app = await web.show('<button onclick="for(;;);">결제</button><script>document.cookie="login=1"</script>', 1_000);
  await failsWith(app.tap({ text: '결제' }), 'responding');
  const t = performance.now(), r = await runSteps('Next', [{ title: '열기', run: (a) => a.open() }, { title: '확인', run: (a) => a.expect({ visible: { text: '결제' } }) }], { web: { url: web.url } }, web.driver, { timeoutMs: 1_000, outDir: tmpdir() });
  assert.equal(r.status, 'passed');
  assert.ok(performance.now() - t < 8_000, `${Math.round(performance.now() - t)}ms`);
  assert.match(r.notes.join(), /새로 열었습니다/);
  assert.equal(await web.inPage('document.cookie'), 'login=1');
});
