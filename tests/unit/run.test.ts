import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { App } from '../../src/core/engine.ts';
import { EnvironmentError } from '../../src/core/errors.ts';
import { runSteps } from '../../src/core/run.ts';
import type { DeviceEvent } from '../../src/core/types.ts';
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
