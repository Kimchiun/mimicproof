import '../ko.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App, StepFailure, type Condition } from '../../src/core/engine.ts';
import { UsageError } from '../../src/core/errors.ts';
import type { Hearing, UiNode } from '../../src/core/types.ts';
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

test('Fails at once, without tapping again, when something else got the tap', async () => {
  const d = new FakeDriver([node({ id: 'pay', name: 'Pay' })]);
  d.reception = [{ kind: 'missed', by: 'View' }];
  await failsWith(app(d, 5_000).tap({ name: 'Pay' }), 'receives-touch', /View/);
  assert.deepEqual(d.pressed, ['pay']);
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
  await failsWith(dead.expect({ visible: { text: '상품 목록' } }), 'exists', /글자는 누르기 전과 같음/);
});

test('A text that came up after the tap and went away again is told when a later check fails', async () => {
  const button = node({ id: 'b', text: '저장' }), p = (text: string, id = text) => node({ id, role: 'text', text }), all = (...screens: UiNode[][]) => app(new FakeDriver([button], ...screens.map((s) => [button, ...s])), 200);
  const why = async (a: App, step: (a: App) => Promise<void>): Promise<string> => { await a.tap({ text: '저장' }); try { await step(a); } catch (e) { return (e as Error).message; } return ''; };
  const saved = (a: App) => a.expect({ visible: { text: '저장했습니다' } });
  const failed = p('저장하지 못했습니다');
  const gone = await why(all([failed], []), saved);
  assert.match(gone, /떴다가 사라진 글자: "저장하지 못했습니다" \(0\.1초\)$/m);
  assert.doesNotMatch(gone, /누르기 전과 같음|나타난 글자/);
  // What is left on the screen comes after it.
  assert.match(await why(all([failed], [p('다시 저장')]), saved), /사라진 글자: "저장하지 못했습니다" \(0\.1초\)\n\s*마지막으로 누른 뒤에 나타난 글자: "다시 저장"$/m);
  // One of many numbers is enough, and a text that is still there has not gone.
  assert.match(await why(all([p('3초 남음', 't')], [p('2초 남음', 't')], [p('1초 남음', 't')], []), saved), /사라진 글자: "\d초 남음" \(0\.1초\)$/m);
  assert.doesNotMatch(await why(all([failed], [], [failed]), saved), /사라진/);
});

test('A message has a part of the many texts on a new screen, and the rest is kept for developers', async () => {
  const button = node({ id: 'b', text: '담기' }), secret = 'Vq7Zx81kGwLm', rows = (...all: string[]) => all.map((text, i) => node({ id: `r${i}`, role: 'text', text }));
  const fail = async (...all: string[]): Promise<[string, string | undefined]> => {
    const a = new App(new FakeDriver([button], rows(...all)), {}, 50, undefined, [secret]);
    await a.tap({ text: '담기' });
    return [await a.expect({ visible: { text: '합계' } }).then(() => '', (e: Error) => e.message), a.allNews];
  };
  const [message, all] = await fail('장바구니', '사과', '배', '배송비 없음', '주문하기', `쿠폰 ${secret}`, '담지 못한 상품이 있습니다');
  assert.match(message, /"주문하기" 외 2개$/m);
  assert.match(all!, /^마지막으로 누른 뒤에 나타난 글자: "장바구니", "사과", "배", "배송비 없음", "주문하기", "쿠폰 [^"]+", "담지 못한 상품이 있습니다"$/);
  assert.ok(!all!.includes(secret));
  // The message has all of it.
  assert.equal((await fail('장바구니', '담지 못한 상품이 있습니다'))[1], undefined);
  // Not without an end. Apps often add a message at the very end of the page.
  assert.match((await fail(...[...Array(300).keys()].map((i) => `상품 ${String.fromCharCode(0xac00 + i)}`), '담지 못한 상품이 있습니다'))[1]!, /"상품 가", .*, …, .*, "담지 못한 상품이 있습니다" 외 201개$/);
});

test('A clock or a count is not told as what the app has said', async () => {
  const button = node({ id: 'b', text: '저장' }), p = (text: string) => node({ id: 'p', role: 'text', text }), failed = node({ id: 'e', role: 'text', text: '저장하지 못했습니다' });
  const why = async (...screens: UiNode[][]): Promise<string> => { const a = app(new FakeDriver(...screens.map((s) => [button, ...s])), 200); await a.tap({ text: '저장' }); try { await a.expect({ visible: { text: '저장했습니다' } }); } catch (e) { return (e as Error).message; } return ''; };
  const both = await why([p('10초')], [p('11초'), failed], [p('12초')]);
  assert.match(both, /사라진 글자: "저장하지 못했습니다" \(0\.1초\)$/m);
  assert.match(both, /숫자만 달라진 글자: "12초"$/m);
  assert.doesNotMatch(both, /나타난 글자/);
  // The app has put the count up and taken that back.
  assert.match(await why([p('2개')], [p('3개')], [p('2개')]), /사라진 글자: "3개" \(0\.1초\)$/m);
  const clock = await why([p('10초')], [p('11초')], [p('12초')]);
  assert.match(clock, /숫자만 달라진 글자: "12초"$/m);
  assert.doesNotMatch(clock, /사라진|나타난/);
});

test('When the text that a step looks for has already gone away, says whether the step comes too late or the text was too quick', async () => {
  const button = node({ id: 'b', text: '저장' }), done = node({ id: 'd', role: 'text', text: '저장했습니다' }), other = node({ id: 'o', role: 'text', text: '목록' }), undo = node({ id: 'u', text: '실행 취소' });
  const late = app(new FakeDriver([button], [button, done], [button], [button, other]), 200);
  await late.tap({ text: '저장' });
  await late.expect({ visible: { text: '목록' } });
  await failsWith(late.expect({ visible: { text: '저장했습니다' } }), 'exists', /"저장했습니다"이\(가\) 0\.1초 동안 떴다가, 이 단계를 하기 전에 사라졌음$/m);
  // What came after it can tell that the app has taken it back. What came together with it cannot.
  const back = app(new FakeDriver([button], [button, done, undo], [button, node({ id: 'e', role: 'text', text: '저장하지 못했습니다' })], [button, other, node({ id: 'e', role: 'text', text: '저장하지 못했습니다' })]), 200);
  await back.tap({ text: '저장' });
  await back.expect({ visible: { text: '목록' } });
  const why = await back.expect({ visible: { text: '저장했습니다' } }).then(() => '', (e: Error) => e.message);
  assert.match(why, /이 단계를 하기 전에 사라졌음\n\s*마지막으로 누른 뒤에 나타난 글자: "목록", "저장하지 못했습니다"$/m);
  assert.doesNotMatch(why, /실행 취소/);
  // A button has to stand still for a moment before it is tapped.
  const quick = app(new FakeDriver([button], [button, { ...undo, enabled: false }], [button]), 200);
  await quick.tap({ text: '저장' });
  await failsWith(quick.tap({ text: '실행 취소' }), 'exists', /"실행 취소"이\(가\) 떴지만, 0\.1초 만에 사라져/);
  // The next tap starts all over.
  await late.tap({ text: '저장' });
  await failsWith(late.expect({ visible: { text: '저장했습니다' } }), 'exists', /^((?!사라졌음)[\s\S])*$/);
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

test('For an AI tool, no message tells a right beginning of a secret from a wrong one', async () => {
  const secret = 'Vq7Zx81kGwLm2xYz', p = (id: string, text: string, more: Partial<UiNode> = {}) => node({ id, role: 'text', text, line: text, ...more });
  const said = async (forAi: boolean, screens: UiNode[][], word: string, step: (a: App, word: string) => Promise<void>) => {
    const a = new App(new FakeDriver(...screens), {}, 40, undefined, [secret], forAi);
    const why = await step(a, word).then(() => 'ok', (e: Error) => e.message);
    return [why, ...a.notes].join('\n').replaceAll(word, 'WORD').replace(/\d+\.\d+초/g, 'time');
  };
  const see = (a: App, text: string) => a.expect({ visible: { text } }), tap = (a: App, text: string) => a.tap({ text });
  const ways: [UiNode, (a: App, word: string) => Promise<void>][] = [
    [p('a', secret), see], [p('a', `열쇠: ${secret} 복사됨`), see], [p('a', `열쇠: ${secret} 복사됨`), tap], [node({ name: secret }), tap], [node({ name: '이름', testId: secret }), (a, id) => a.tap({ id })],
    [node({ role: 'textbox', editable: true, name: '칸', drawn: secret, hint: true }), see], [node({ role: 'textbox', editable: true, name: secret }), (a, field) => a.type({ field }, 'x')], [p('a', `열쇠: ${secret} 복사됨`), (a, row) => a.tap({ text: '삭제', row })],
  ];
  for (const [i, [one, step]] of ways.entries()) for (const n of [2, 5, 9, 15]) {
    const right = secret.slice(0, n), wrong = `${secret.slice(0, n - 1)}Q`, [a, b] = [await said(true, [[one]], right, step), await said(true, [[one]], wrong, step)];
    assert.equal(a, b, `${i}, ${n}`);
    assert.ok(!a.includes(secret.slice(0, 4)), a);
  }
  // People still get all of it, with the secret hidden.
  assert.match(await said(false, [[ways[1]![0]]], secret.slice(0, 5), see), /더 긴 글자의 일부|비슷한|"열쇠: \(가려진 값\) 복사됨"/);
  // What else is in that line is not a secret, so it helps an AI tool as well.
  assert.match(await said(true, [[ways[1]![0]]], '복사됨', see), /"열쇠: \(가려진 값\) WORD"/);
  // An app may draw a secret in two pieces. None of them gets out.
  const torn = [node({ id: 'p', role: 'text', text: `열쇠 ${secret}`, line: `열쇠 \u0002${secret.slice(0, 8)}\u0002${secret.slice(8)}` }), node({ id: 'b', parent: 'p', role: 'text', text: secret.slice(0, 8) }), node({ id: 'i', parent: 'p', role: 'text', text: secret.slice(8) })];
  const pieces = await said(true, [torn], secret.slice(0, 5), see);
  assert.equal(pieces, await said(true, [torn], 'Vq7ZQ', see));
  assert.ok(!pieces.includes('x81k') && !pieces.includes(secret.slice(8)), pieces);
  // Only one of the pieces is an element of its own, so the line has the secret without a mark in it.
  for (const [first, second] of [[secret.slice(0, 8), secret.slice(8)], [secret.slice(8), secret.slice(0, 8)]] as const) {
    const half = [node({ id: 'p', role: 'text', text: `열쇠 ${secret}`, line: `열쇠 ${secret}`, own: `열쇠 ${second}` }), node({ id: 'b', parent: 'p', role: 'text', text: first })];
    for (const piece of [first, second]) assert.equal(await said(true, [half], piece.slice(0, 5), see), await said(true, [half], `${piece.slice(0, 4)}Q`, see));
  }
});

test('For an AI tool, a word of a secret with several words is not said to be left in a longer text', async () => {
  const secret = 'correct horse battery', line = `열쇠 ${secret} 켜짐`, screen = [node({ id: 'a', role: 'text', text: line, line }), node({ id: 'b', name: '누름', text: '누름' })];
  const notes = async (forAi: boolean, text: string) => { const a = new App(new FakeDriver(screen), {}, 40, undefined, [secret], forAi); await a.tap({ text: '누름' }); await a.expect({ notVisible: { text } }); a.finish(); return [...a.notes, ...a.flaws].join('\n').replaceAll(text, 'WORD'); };
  assert.equal(await notes(true, 'horse'), await notes(true, 'mouse'));
  assert.notEqual(await notes(false, 'horse'), await notes(false, 'mouse'));
  // Next to the secret, there is still something to say.
  assert.match(await notes(true, '켜짐'), /열쇠 \(가려진 값\) WORD/);
});

test('Says that the app has changed a box or a field back, but only if it was seen the way it should be', async () => {
  const box = (checked: boolean) => [node({ testId: 'c', role: 'checkbox', name: '알림', checked })], field = (value: string) => [node({ testId: 'c', role: 'textbox', name: '금액', value, editable: true })];
  for (const [then, now, e] of [[box(false), box(true), { checked: true }], [field(''), field('5000'), { value: '5000' }]] as const) {
    for (const seen of [true, false]) {
      const d = new FakeDriver([...then]), a = app(d, 700);
      await a.tap({ id: 'c' });
      // The screens that come after the tap: as it should be, if anybody gets to see it, and then as before.
      if (seen) d.screens.push([...now]);
      d.screens.push([...then]);
      await assert.rejects(a.expect({ visible: { id: 'c' }, ...e }), (f: unknown) => f instanceof StepFailure && f.condition === 'matches' && /그 뒤에 앱이 되돌림/.test(f.message) === seen);
    }
  }
  // It has become something else than before, or is not there any more.
  for (const later of [field('5,000'), []]) {
    const d = new FakeDriver(field('')), a = app(d, 700);
    await a.tap({ id: 'c' });
    d.screens.push(field('5000'), later);
    await a.expect({ visible: { id: 'c' }, value: '5000' });
    assert.equal(d.screens.indexOf(later), (await d.snapshot()).revision);
  }
});

