import '../ko.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App, StepFailure, type Condition } from '../../src/core/engine.ts';
import { UsageError } from '../../src/core/errors.ts';
import type { Hearing } from '../../src/core/types.ts';
import { FakeDriver, node } from './fake.ts';

const app = (d: FakeDriver, ms = 50) => new App(d, {}, ms);
const failsWith = (p: Promise<unknown>, condition: Condition, detail = /./) =>
  assert.rejects(p, (e) => e instanceof StepFailure && e.condition === condition && detail.test(e.message));

test('Waits for a button that appears later, then taps it', async () => {
  const d = new FakeDriver([], [node({ testId: 'ok' })]);
  await app(d).tap({ id: 'ok' });
  assert.deepEqual(d.pressed, ['n1']);
});

test('Does not tap when two elements match, and shows the candidates', async () => {
  const d = new FakeDriver([node({ id: 'a', name: '삭제', testId: 'first' }), node({ id: 'b', name: '삭제', testId: 'second' })]);
  await failsWith(app(d).tap({ name: '삭제' }), 'unique', /first[\s\S]*second/);
  assert.deepEqual(d.pressed, []);
});

test('Waits until a disabled button is enabled', async () => {
  const d = new FakeDriver([node({ testId: 'ok', enabled: false })], [node({ testId: 'ok' })]);
  await app(d).tap({ id: 'ok' });
  assert.deepEqual(d.pressed, ['n1']);
  const never = new FakeDriver([node({ testId: 'ok', enabled: false })]);
  await failsWith(app(never).tap({ id: 'ok' }), 'enabled');
  assert.deepEqual(never.pressed, []);
});

test('Taps a moving element after it has stopped', async () => {
  const at = (x: number) => [node({ testId: 'ok', bounds: { x, y: 0, width: 50, height: 40 } })];
  const d = new FakeDriver(at(0));
  let x = 0;
  const read = d.snapshot.bind(d);
  d.snapshot = async (ms) => { if (x < 50) x += 10; d.screens[0] = at(x); return read(ms); };
  await app(d, 1000).tap({ id: 'ok' });
  assert.equal(x, 50);
  assert.ok(d.reads >= 6);
});

test('Taps a blocked button once when the way is clear, and names what blocks it when it is not', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })], [node({ testId: 'ok' })]);
  d.reception = [{ kind: 'blocked', by: 'veil' }];
  await app(d).tap({ id: 'ok' });
  assert.deepEqual(d.pressed, ['n1']);
  const never = new FakeDriver([node({ testId: 'ok' })]);
  never.reception = Array(20).fill({ kind: 'blocked', by: 'veil' });
  await failsWith(app(never).tap({ id: 'ok' }), 'receives-touch', /veil/);
  assert.deepEqual(never.pressed, []);
});

test('Taps and leaves a note when it cannot tell whether the element gets touches', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })]), a = app(d);
  d.reception = [{ kind: 'unknown', why: '덮인 이미지' }];
  await a.tap({ id: 'ok' });
  assert.match(a.notes.join(), /덮인 이미지/);
});

test('Brings an element that is off the screen into view', async () => {
  const d = new FakeDriver([node({ testId: 'ok', bounds: { x: 0, y: 900, width: 50, height: 40 } })], [node({ testId: 'ok' })]);
  await app(d).tap({ id: 'ok' });
  assert.deepEqual(d.revealed, ['n1']);
  assert.deepEqual(d.pressed, ['n1']);
});

test('When a value differs, a check shows what was expected and what was there, and never uses another element instead', async () => {
  const d = new FakeDriver([node({ role: 'text', testId: 'price', text: '45,000원' })]);
  await failsWith(app(d).expect({ visible: { id: 'price' }, text: '4,500원' }), 'matches', /4,500원[\s\S]*45,000원/);
  await failsWith(app(d).expect({ visible: { id: 'cost' } }), 'exists');
  await failsWith(app(d).expect({ notVisible: { id: 'price' } }), 'matches');
});

test('A password never appears in errors and is masked on the screen', async () => {
  const d = new FakeDriver([node({ role: 'textbox', testId: 'pw', secure: true, editable: true, focused: true }), node({ id: 'n2', role: 'textbox', testId: 'card', editable: true, focused: true })]), a = app(d);
  await assert.rejects(a.expect({ visible: { id: 'pw' }, value: 'x' }), (e) => e instanceof UsageError && !/"x"/.test(e.message));
  await a.type({ id: 'card' }, 'hidden', { secret: true });
  await a.screenshot();
  assert.equal(d.masked, 2);
});

test('On failure, tells which text changed after the last tap', async () => {
  const button = node({ testId: 'login', text: '로그인' }), said = node({ id: 'n2', role: 'text', text: '비밀번호가 맞지 않습니다' });
  const wrong = new FakeDriver([button], [button, said]), a = app(wrong);
  await a.tap({ id: 'login' });
  await failsWith(a.expect({ visible: { text: '상품 목록' } }), 'exists', /나타난 글자: "비밀번호가 맞지 않습니다"/);
  const dead = app(new FakeDriver([button]));
  await dead.tap({ id: 'login' });
  await failsWith(dead.expect({ visible: { text: '상품 목록' } }), 'exists', /글자가 달라지지 않음/);
});

test('A check right after an action does not read the screen again', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })]), a = app(d);
  await a.tap({ id: 'ok' });
  const reads = d.reads;
  await a.expect({ visible: { id: 'ok' } });
  assert.equal(d.reads, reads);
});

test('Leaves a note when the screen never settles', async () => {
  const d = new FakeDriver([node({ testId: 'ok' })]), a = app(d);
  d.settled = false;
  await a.press('enter');
  assert.match(a.notes.join(), /계속 바뀜/);
});

test('Waits for the app to listen to a button, but taps it anyway after half the time limit, and does not wait for it again', async () => {
  const d = Object.assign(new FakeDriver([node({ testId: 'ok' })]), { hears: async (): Promise<Hearing> => ({ by: 'no', calm: 0, page: '', visit: '' }) }), a = app(d, 600);
  const timed = async () => { const t = performance.now(); await a.tap({ id: 'ok' }); return performance.now() - t; };
  const first = await timed();
  assert.ok(first >= 290 && first < 600, `${first}`);
  assert.ok(await timed() < 150);
  assert.deepEqual(d.pressed, ['n1', 'n1']);
});

test('Taps at once when the app listens, or when nobody can tell', async () => {
  for (const by of ['yes', 'maybe'] as const) {
    const d = Object.assign(new FakeDriver([node({ testId: 'ok' })]), { hears: async (): Promise<Hearing> => ({ by, calm: 0, page: '', visit: '' }) }), t = performance.now();
    await app(d, 600).tap({ id: 'ok' });
    assert.ok(performance.now() - t < 200);
  }
});

test('Does not wait for a page that has been quiet for long', async () => {
  const d = Object.assign(new FakeDriver([node({ testId: 'ok' })]), { hears: async (): Promise<Hearing> => ({ by: 'no', calm: 5_000, page: '', visit: '' }) }), t = performance.now();
  await app(d, 600).tap({ id: 'ok' });
  assert.ok(performance.now() - t < 200);
});

test('When the app freezes, the error says where the tool has been waiting', async () => {
  const d = Object.assign(new FakeDriver([node({ testId: 'ok' })]), { press: () => new Promise<never>(() => {}) });
  await assert.rejects(app(d, 300).tap({ id: 'ok' }), (e: Error) => /press/.test(e.stack ?? '') && /engine\.ts/.test(e.stack ?? ''));
});
