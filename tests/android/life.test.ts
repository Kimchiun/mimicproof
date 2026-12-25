import assert from 'node:assert/strict';
import { App, StepFailure } from '../../src/core/engine.ts';
import { EnvironmentError } from '../../src/core/errors.ts';
import { runSteps } from '../../src/core/run.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LAB, SHOP, adb, onPhone, phone } from './device.ts';

const p = phone(), outDir = join(tmpdir(), 'mimicproof-android');
const step = (title: string, run: (a: App) => Promise<void>) => ({ title, run });
const start = (screen: string) => [step('open', (a) => a.open({ params: { screen } })), step('start', (a) => a.tap({ text: 'Start' }))];

onPhone('Reports the crash of the app, and does not read or picture what is behind it', async () => {
  const r = await runSteps('crash', [...start('crash'), step('pay', (a) => a.tap({ text: 'Pay' })), step('check', (a) => a.expect({ visible: { text: 'RESULT OK' } }))], LAB, p.driver, { timeoutMs: 3_000, outDir });
  assert.equal(r.status, 'failed');
  assert.match(r.events.map((e) => e.message).join('\n'), /Payment module not found/);
  assert.deepEqual(r.screen?.nodes, []);
  assert.equal(r.screenshot, undefined);
});

for (const [screen, when] of [['busyCrash', 'after a while'], ['lateCrash', 'after it has changed a text']] as const) onPhone(`A tap that crashes the app ${when} has still been a tap, and the crash is noticed at once`, async () => {
  // From the first button, the agent learns that Android reports the clicks of such buttons. Only then does it ask the app about the second one after the tap.
  await (await p.lab('plain')).app.tap({ text: 'Pay' });
  const r = await runSteps(screen, [...start(screen), step('pay', (a) => a.tap({ text: 'Pay' })), step('check', (a) => a.expect({ visible: { text: 'Order complete' } }))], LAB, p.driver, { timeoutMs: 3_000, outDir });
  assert.equal(r.steps.at(-1)!.title, 'check', r.steps.at(-1)!.error);
  assert.match(r.events.map((e) => e.message).join('\n'), /Payment module not found/);
  assert.match(r.steps.at(-1)!.error!, /다른 앱이 앞에 있습니다|앱의 창이 화면에 없습니다/);
  assert.equal(r.screenshot, undefined);
});

/** Only so that the other app is there, as it was built last. On a new device it is not. */
const install = () => new App(p.driver, SHOP, 8_000).open();

onPhone('Another app that comes to the front is named, but not read', async () => {
  await install();
  const s = await p.lab('leave');
  await s.app.tap({ text: 'Pay' });
  await assert.rejects(s.app.expect({ visible: { text: 'Example Shop' } }), /dev\.mimicproof\.shop/);
  assert.deepEqual(s.app.screen?.nodes, []);
});

onPhone('Another app is named although it does not answer', async () => {
  await install();
  const s = await p.lab('leaveBusy');
  await s.app.tap({ text: 'Pay' });
  await assert.rejects(s.app.expect({ visible: { text: 'Example Shop' } }), /dev\.mimicproof\.shop/);
});

onPhone('Waits for an app that does not answer for a while', async () => {
  const s = await p.lab('freeze', { t: 3_000, timeoutMs: 8_000 });
  await s.app.tap({ text: 'Pay' });
  await s.app.expect({ visible: { text: 'RESULT OK' } });
  assert.deepEqual(await s.hits(), ['pay']);
});

onPhone('Scrolls to a row that Android does not tell of until it is on the screen, and says so when there is none', async () => {
  const s = await p.lab('long', { timeoutMs: 10_000 });
  await s.app.scrollTo({ text: 'Row 45' });
  await s.app.tap({ text: 'Row 45' });
  assert.deepEqual(await s.hits(), ['row 45']);
  await assert.rejects(s.app.scrollTo({ text: 'Row 99' }), (e) => e instanceof StepFailure && e.condition === 'exists');
});

onPhone('Clears the data of the app only when it is asked to', async () => {
  adb('shell', 'run-as dev.mimicproof.lab mkdir -p files');
  const kept = () => adb('shell', 'run-as dev.mimicproof.lab ls files').includes('kept');
  adb('shell', 'run-as dev.mimicproof.lab touch files/kept');
  await new App(p.driver, LAB).open();
  assert.ok(kept());
  await new App(p.driver, LAB).open({ reset: true });
  adb('shell', 'run-as dev.mimicproof.lab mkdir -p files');
  assert.ok(!kept());
});

onPhone('Losing the agent is a problem of the environment, and the next test goes on with a new one', async () => {
  const lost = await runSteps('lost', [...start('plain'), step('kill', async () => { adb('shell', 'am force-stop dev.mimicproof.agent'); }), step('pay', (a) => a.tap({ text: 'Pay' }))], LAB, p.driver, { timeoutMs: 3_000, outDir });
  assert.equal(lost.status, 'blocked');
  assert.equal(lost.steps.at(-1)!.stop?.why, 'environment');
  const s = await p.lab('plain');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
});

onPhone('An app file that is not there and an app that is not installed are problems of the environment', async () => {
  await assert.rejects(new App(p.driver, { android: { package: 'dev.mimicproof.nowhere', apk: 'nowhere.apk' } }).open(), EnvironmentError);
  await assert.rejects(new App(p.driver, { android: { package: 'dev.mimicproof.nowhere' } }).open(), EnvironmentError);
  await new App(p.driver, SHOP).open();
});
