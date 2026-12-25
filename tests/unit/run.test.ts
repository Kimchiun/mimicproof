import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { App } from '../../src/core/engine.ts';
import { EnvironmentError, OpenFailure } from '../../src/core/errors.ts';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import type { DeviceEvent, Driver } from '../../src/core/types.ts';
import { FakeDriver, node } from './fake.ts';

let outDir = '';
before(async () => { outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(() => rm(outDir, { recursive: true, force: true }));
const run = (d: FakeDriver, ...steps: ((a: App) => Promise<void>)[]) => runSteps('시험', steps.map((run, i) => ({ title: `단계 ${i + 1}`, run })), {}, d, { timeoutMs: 50, outDir });

test('Secrets stay out of titles, errors, app logs and notes', async () => {
  const secret = 'p@ss (1)', box = node({ role: 'textbox', testId: 'pw', secure: true, editable: true, focused: true });
  const d = new FakeDriver([box, node({ id: 'n2', testId: 'echo', text: `입력: ${secret}` })]);
  const log: DeviceEvent[] = [];
  d.events = () => log as never[];
  const r = await run(d, async (a) => {
    await a.type({ id: 'pw' }, secret); // A password field is hidden even if it is not marked as secret.
    log.push({ at: 0, source: 'app', level: 'error', message: `로그인 실패 ${JSON.stringify({ pw: secret })}` }, { at: 0, source: 'app', level: 'info', message: `alert "${secret}"` });
  }, (a) => a.expect({ visible: { id: 'echo' }, text: '없음' }));
  assert.equal(r.status, 'failed');
  assert.ok(!JSON.stringify(r).includes('p@ss'), JSON.stringify(r));
  assert.match(r.steps[0]!.title, /가려진 값/);
  assert.equal(d.masked, 2);
});

test('A run without a check does not pass, and environment problems are kept apart from failures', async () => {
  const idle = await run(new FakeDriver([node({ testId: 'ok' })]), (a) => a.tap({ id: 'ok' }));
  assert.equal(idle.status, 'failed');
  assert.match(idle.flaws.join(), /확인\(expect\) 단계가 없습니다/);
  assert.equal((await run(new FakeDriver([]), async () => { throw new EnvironmentError('꺼져 있음'); })).status, 'blocked');
});

test('A step that stopped because of something other than the app is not told as failed', async () => {
  const told: boolean[] = [], stopped = (step: (a: App) => Promise<void>) => runSteps('시험', [{ title: '단계', run: step }], {}, new FakeDriver([]), { timeoutMs: 50, outDir, onStep: (_, blocked) => told.push(blocked) });
  await stopped(async () => { throw new EnvironmentError('꺼져 있음'); });
  await stopped((a) => a.tap({ id: 'ok' }));
  assert.deepEqual(told, [true, false]);
});

test('Remembers what the field is called on the screen', async () => {
  const field = node({ role: 'textbox', testId: 'pw', name: '비밀번호', editable: true, focused: true, value: '가' }), d = new FakeDriver([field]);
  const r = await run(d, (a) => a.type({ id: 'pw' }, '가'), (a) => a.expect({ visible: { id: 'pw' } }));
  assert.deepEqual(r.steps.map((s) => s.into), ['비밀번호', undefined]);
});

test('Removes the failure screenshot of the last run when it runs again', async () => {
  await writeFile(join(outDir, '시험-web.png'), 'old');
  await run(new FakeDriver([node({ testId: 'ok' })]), (a) => a.expect({ visible: { id: 'ok' } }));
  assert.deepEqual(await readdir(outDir), []);
});

test('Fails at the time limit when the app does not answer', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })]);
  d.press = () => new Promise(() => {});
  await assert.rejects(new App(d, {}, 50, 80).tap({ id: 'ok' }), /앱이 응답하지 않음/);
});

test('When only part of the text went in, the typing step is marked as failed, not the next action', async () => {
  const type = (a: App) => a.type({ id: 't' }, '가나다라'), value = (v: string) => (a: App) => a.expect({ visible: { id: 't' }, value: v }), seen = (a: App) => a.expect({ visible: { id: 'ok' } }), tap = (a: App) => a.tap({ id: 'ok' });
  const go = async (...steps: ((a: App) => Promise<void>)[]) => {
    const d = new FakeDriver([node({ role: 'textbox', testId: 't', editable: true, focused: true, value: '가나다' }), node({ id: 'n2', testId: 'ok', text: '저장' })]), told: string[] = [];
    d.reply = { kind: 'yes', got: '가나다', lost: true };
    const r = await runSteps('시험', steps.map((run, i) => ({ title: `단계 ${i + 1}`, run })), {}, d, { timeoutMs: 50, outDir, onStep: (s) => told.push(`${s.title.split(' ←')[0]} ${s.error ? '실패' : '통과'}`) });
    return [r.status, ...told];
  };
  assert.deepEqual(await go(type, seen, tap), ['failed', '단계 1 실패', '단계 2 통과']);
  assert.deepEqual(await go(seen, type), ['failed', '단계 1 통과', '단계 2 실패']);
  assert.deepEqual(await go(type, seen, value('가나다'), tap), ['passed', '단계 1 통과', '단계 2 통과', '단계 3 통과', '단계 4 통과']);
});

test('A secret is hidden even if the test stops before it is typed', async () => {
  const { steps } = parseFlow(`name: 시험\napp: shop\nsteps:\n  - tap: 없는 버튼\n  - type: { into: 비밀번호, env: PW }\n  - type: { into: 확인, text: 파란 우산, secret: true }\n  - expect: { notVisible: hunter22 }`, { file: 'a.yaml', env: { PW: 'hunter22' }, include: () => { throw new Error(); } });
  const r = await runSteps('시험', steps, {}, new FakeDriver([node({ name: '저장' })]), { timeoutMs: 30, outDir });
  assert.equal(r.status, 'failed');
  assert.doesNotMatch(r.redact(`${steps.at(-1)!.title} 파란 우산`), /hunter22|파란 우산/);
});

/** A driver whose app reports the given events while the second step runs. */
const reporting = (opened: boolean | undefined, ...events: Partial<DeviceEvent>[]) => {
  const d = new FakeDriver([node({ testId: 'ok' })]), log: DeviceEvent[] = [];
  d.events = () => log as never[];
  if (opened !== undefined) (d as Driver).opened = () => opened;
  return { d, tell: async () => { log.push(...events.map((e): DeviceEvent => ({ at: Date.now(), source: 'network', level: 'error', message: 'x', ...e }))); } };
};
const missing = (a: App) => a.expect({ visible: { id: 'none' } });

test('A server that says that it is not there is not a failure of the app, as long as the app has never opened', async () => {
  for (const status of [502, 503, 504]) {
    const { d, tell } = reporting(false, { status, page: true, message: `GET http://a/: HTTP ${status}` }), r = await run(d, tell, missing);
    assert.equal(r.status, 'blocked', String(status));
    assert.deepEqual(r.steps[1]!.stop, { why: 'server', status });
    assert.match(r.steps[1]!.error!, new RegExp(`HTTP ${status}`));
  }
});

test('It is the same if the browser has nothing to show, because the answer was empty', async () => {
  const empty = async (status: number) => { const { d, tell } = reporting(false, { status, page: true, message: `GET http://a/: HTTP ${status}` }); return run(d, async () => { await tell(); throw new OpenFailure('빈 답'); }); };
  const r = await empty(503);
  assert.deepEqual([r.status, r.steps[0]!.stop], ['blocked', { why: 'server', status: 503 }]);
  assert.equal((await empty(500)).status, 'failed');
});

test('It stays a failure if the app had opened, if the page itself has an error, or if only a request for data was answered that way', async () => {
  for (const [opened, event] of [[true, { status: 503, page: true }], [undefined, { status: 503, page: true }], [false, { status: 500, page: true }], [false, { status: 404, page: true }], [false, { status: 503 }]] as const) {
    const { d, tell } = reporting(opened, event), r = await run(d, tell, missing);
    assert.equal(r.status, 'failed', JSON.stringify([opened, event]));
    assert.equal(r.steps[1]!.stop!.why, 'app');
  }
});

test('A request that the server turned down is told apart from an error of the app', async () => {
  const { d, tell } = reporting(true, ...[400, 401, 403, 409, 422, 404, 500].map((status) => ({ status, message: String(status) }))), r = await run(d, tell, (a) => a.expect({ visible: { id: 'ok' } }));
  assert.equal(r.status, 'passed');
  assert.deepEqual(r.refused.map((e) => e.message), ['400', '401', '403', '409', '422']);
  assert.deepEqual(r.events.map((e) => e.message), ['404', '500']);
});

test('Knows which events and dialogs came after the last action', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })]), log: DeviceEvent[] = [], say = (dialog: string) => log.push({ at: 0, source: 'app', level: 'info', message: `dialog ${dialog}`, dialog });
  d.events = () => log as never[];
  const r = await run(d, async () => { say('first'); }, (a) => a.tap({ id: 'ok' }), async () => { say('second'); }, missing);
  assert.deepEqual(r.dialogs.map((e) => [e.dialog, e.late]), [['first', false], ['second', true]]);
});

test('Hides the secrets that only a later test types, and tells what the app was opened with', async () => {
  const d = new FakeDriver([node({ testId: 'ok', text: 'hunter2 again' })]);
  const r = await runSteps('one', [{ title: 'Open', run: (a) => a.open({ params: { item: '42', key: 'hunter2' } }) }, { title: 'Check hunter2', run: (a) => a.expect({ visible: { id: 'ok' }, text: 'other' }) }], { web: { url: 'http://localhost/' } }, d, { timeoutMs: 50, outDir, secrets: ['hunter2'] });
  assert.equal(r.status, 'failed');
  assert.ok(!JSON.stringify(r).includes('hunter2'), JSON.stringify(r));
  assert.equal(r.params!.item, '42');
  assert.match(r.screen!.nodes[0]!.text!, /again/);
});
