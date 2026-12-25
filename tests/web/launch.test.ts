import '../ko.ts';
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { chromium, errors } from 'playwright';
import { EnvironmentError } from '../../src/core/errors.ts';
import { WebDriver, launchBrowser, withoutBrowser } from '../../src/drivers/web.ts';
import { site } from '../mcp/tool.ts';

/** Runs the work with a browser that hangs while it starts, as often as given. */
async function hanging(times: number, work: (tries: () => number) => Promise<void>, why = () => new errors.TimeoutError('browserType.launch: Timeout exceeded.')): Promise<void> {
  const real = chromium.launch.bind(chromium);
  let tries = 0;
  const m = mock.method(chromium, 'launch', (o: Parameters<typeof real>[0]) => { assert.ok(o!.timeout! <= 30_000); return ++tries <= times ? Promise.reject(why()) : real(o); });
  try { await work(() => tries); } finally { m.mock.restore(); }
}

test('If a browser hangs while it starts, another one is started, and the log says so', async () => {
  const app = await site(() => '<h1>Shop</h1>'), d = new WebDriver();
  try {
    await hanging(1, async (tries) => {
      await d.open({ web: { url: app.url } }, { reset: true, params: {} });
      assert.equal(tries(), 2);
      assert.equal(d.events().filter((e) => /브라우저가 30초 안에 켜지지 않아서/.test(e.message)).length, 1);
      assert.ok((await d.snapshot()).nodes.some((n) => n.text === 'Shop'));
    });
  } finally { await d.close(); await app.close(); }
});
test('A browser that never starts is not the fault of the app, and any other error is not tried again', async () => {
  const open = () => { const d = new WebDriver(); return d.open({ web: { url: 'http://127.0.0.1:1/' } }, { reset: true, params: {} }); };
  await hanging(9, async (tries) => { await assert.rejects(open(), (e) => e instanceof EnvironmentError && /브라우저가 30초 안에 켜지지 않았고, 새로 켜 봐도/.test(e.message)); assert.equal(tries(), 2); });
  await hanging(9, async (tries) => { await assert.rejects(open(), /not found/); assert.equal(tries(), 1); }, () => new Error('Chromium distribution is not found'));
  // Installing Chrome does not help if it is there but hangs.
  await hanging(9, async () => { const why = withoutBrowser(await launchBrowser({}).catch((e: unknown) => e)); assert.match(why, /30초 안에/); assert.doesNotMatch(why, /설치/); });
  await hanging(9, async () => { assert.match(withoutBrowser(await launchBrowser({}).catch((e: unknown) => e)), /설치/); }, () => new Error('Chromium distribution is not found'));
});
