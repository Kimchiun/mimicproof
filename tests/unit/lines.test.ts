import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aftermath, chunksOf, judge, pastOf, saysDoing, saysTrouble, screenOf, stays, textOf, whereIn, type Screen, type Window } from '../../src/core/lines.ts';

const E = '저장하지 못했습니다';
test('Words count as shown when they stand apart, even with other text next to them', () => {
  for (const raw of [E, `${E}.`, `${E}!`, `⚠️ ${E}`, `${E} ×`, `"${E}"`, `${E} \u0001×\u0004`, `${E}\u0001×\u0004`, `오류\u0002 ${E}`, `error\u0002${E}`, `${E}\n다시 해 주세요`, `문제가 생겼습니다. ${E}`, `${E}. 다시 해 주세요.`])
    assert.equal(whereIn(raw, E), 'alone', raw);
  assert.equal(whereIn('We couldn’t save.', "we couldn't save"), 'alone');
});

test('Words inside a longer text do not stand apart', () => {
  for (const [raw, words] of [[`변경 내용을 ${E}`, E], [`오류: ${E}`, E], [`${E} (E-102)`, E], ['Removed: Apple \u0001Undo\u0004', 'Apple'], ['사과, 배', '사과'], ['홈 > 장바구니 > 주문', '장바구니'], ['사과 1개', '사과']] as const) assert.equal(whereIn(raw, words), 'word', raw);
  for (const [raw, words] of [['사과주스', '사과'], ['청사과', '사과'], ['사과를 뺐습니다', '사과'], ['1\u00022,000원', '2,000원'], ['1.5', '5'], ['12.5', '12'], ['', '사과'], ['사과', '']] as const) assert.equal(whereIn(raw, words), 'none', `${raw} / ${words}`);
});

test('A period in a date, a number or an abbreviation does not end a sentence', () => {
  for (const [raw, words] of [['2027. 1. 3.', '3'], ['2027. 1. 3.', '1'], ['1. 상품을 고르세요', '1'], ['Written by Dr. Kim', 'Kim'], ['J. Kim', 'Kim']] as const) assert.equal(whereIn(raw, words), 'word', raw);
  for (const [raw, words] of [['1. 상품을 고르세요', '상품을 고르세요'], ['코드 12. 저장하지 못했습니다', E], ['3', '3'], ['남은 수량: 3개. 3', '3'], ['Sorry. Kim', 'Kim']] as const) assert.equal(whereIn(raw, words), 'alone', raw);
});

test('A minus or currency sign before an amount is not decoration', () => {
  for (const [raw, words] of [['-5,000원', '5,000원'], ['−5,000원', '5,000원'], ['$4.50', '4.50']] as const) assert.notEqual(whereIn(raw, words), 'alone', raw);
  assert.equal(whereIn('$4.50', '$4.50'), 'alone');
});

test('Blocks split by buttons and line breaks', () => {
  assert.deepEqual(chunksOf('우산\n검정 \u0001삭제\u0004'), ['우산', '검정']);
  assert.deepEqual(chunksOf('장바구니 \u00023'), ['장바구니 3']);
  assert.equal(textOf('우산\n검정 \u0001삭제\u0004'), '우산 검정 삭제');
});

const see = (...raws: string[]): Screen => ({ raws }), row = '사과 \u0001삭제\u0004', recent = '사과 \u00023,000원';
/** On the last of the given screens, may this line stay? */
const left = (screens: Screen[], raw: string, whole = false) => judge(pastOf(screens, '사과'), { raw, whole }).left;
test('Excuses words left in another line only when a line with those words is gone', () => {
  assert.equal(left([see(row, recent), see(recent)], recent), 'rest');
  assert.equal(left([see(row, recent), see(row, recent)], row), 'here');
  assert.equal(left([see(recent)], recent), 'here');
  // A line that was gone has come back.
  assert.equal(left([see(row, recent), see(recent), see(row, recent)], row), 'here');
  // It is new on the screen we moved to after removing.
  assert.equal(left([see(row), see(), see(recent)], recent), 'here');
  // A line with only its quantity changed is not gone.
  assert.equal(left([see('사과 \u00021개'), see('사과 \u00022개')], '사과 \u00022개'), 'here');
});

test('An element that holds only those words is not excused, unless it was there before the item was added', () => {
  assert.equal(left([see(row, recent), see(recent)], recent, true), 'here');
  assert.equal(left([see(recent), see(row, recent), see(recent)], recent, true), 'rest');
});

test('Excuses a new message when a line written as one block is gone', () => {
  const lump = '사과 3,000원 \u0001삭제\u0004', notice = '사과\u0002 뺐습니다';
  assert.equal(left([see(lump), see(notice)], notice), 'rest');
  // Only the earlier message went away. The line is still there.
  assert.equal(left([see(row, '사과를 담았습니다'), see(row)], row), 'here');
});

/** A screen with windows floating above the lines of the page. */
const over = (base: string[], ...windows: (Omit<Window, 'lines'> & { raws: string[] })[]): Screen => {
  const all = windows.map(({ raws, ...w }) => ({ ...w, lines: raws.map((r) => textOf(r).replace(/\d+/g, '0')), raws }));
  return { raws: [...base, ...all.flatMap((w) => w.raws)], windows: all, within: [...base.map(() => []), ...all.flatMap((w) => w.raws.map(() => [w]))] };
};
test('A line in a window that closed as a whole does not count as a line that is gone', () => {
  const under = [row, '배 \u0001삭제\u0004'], ask = { id: 'w', kind: 'placed', covers: ['사과 삭제'], raws: ['사과', '정말 지울까요?'] } as const, asks = (more = {}) => over(under, { ...ask, raws: [...ask.raws], ...more });
  assert.equal(left([see(...under), asks(), see(...under)], row), 'here');
  // Dialogs and messages fixed to the screen are windows even if they cover no text.
  for (const kind of ['dialog', 'fixed'] as const) assert.equal(left([see(...under), asks({ kind, covers: [] }), see(...under)], row), 'here', kind);
  // Something that covers nothing and only has a position may be a row of a list.
  assert.equal(left([see(...under), asks({ covers: [] }), see(...under)], row), 'rest');
  // The window that asked has closed and another one has opened. Some apps use one window over and over.
  for (const id of ['other', 'w']) assert.equal(left([see(...under), asks({ kind: 'dialog' }), asks({ kind: 'dialog', id, raws: ['삭제하지 못했습니다'] })], row), 'here', id);
});

test('When the window stays and only a line inside it is gone, that line is gone', () => {
  const drawer = (id: string, ...raws: string[]) => ({ id, kind: 'dialog', covers: ['사과 0,0원'], raws }) as const, ask = { id: 'ask', kind: 'dialog', covers: [], raws: ['정말 지울까요?'] } as const;
  const open = (id: string, ...raws: string[]) => over([recent], drawer(id, ...raws) as never);
  assert.equal(left([see(recent), open('d', '장바구니', row), open('d', '장바구니')], recent), 'rest');
  // The app drew the window anew.
  assert.equal(left([see(recent), open('d', '장바구니', row), open('e', '장바구니')], recent), 'rest');
  // Only the window that asked has closed.
  assert.equal(left([see(recent), over([recent], drawer('d', '장바구니', row) as never, ask as never), open('d', '장바구니')], recent), 'rest');
});

test('A line that only contains the words counts as a message only when something went away after the last action', () => {
  const lump = '사과 3,000원 \u0001삭제\u0004', notice = 'Removed: 사과', after = (screens: Screen[], raw: string) => aftermath(pastOf(screens, '사과'), raw);
  assert.ok(after([see(row), see(notice)], notice));
  assert.ok(after([see('사과'), see(lump), see(notice)], notice));
  // We came through the product screen, and removing is broken.
  assert.ok(!after([see('사과'), see(lump), see(lump)], lump));
  // It is still there when we come back after ordering.
  assert.ok(!after([see(lump), see('사과 \u00021개'), see(lump)], lump));
  assert.ok(!after([see(lump), see(notice)], notice));
  // The menu of the app is on both screens, so most of the lines have stayed.
  const page = (...lines: string[]) => see('Shop', 'Home', 'Offers', ...lines), thanks = page('주문 완료', '사과 \u00021개');
  assert.ok(!after([page('장바구니', lump, '배'), thanks, page('장바구니', lump, '배')], lump));
  // The cart is empty now. The line is an offer that was there before, or one that only an empty cart has.
  const offer = '사과 잼 할인';
  assert.ok(after([page('장바구니', lump, offer), thanks, page('장바구니', offer)], offer));
  assert.ok(after([page('상품', offer, '배 잼 할인'), page('장바구니', '사과 \u0001빼기\u0004'), page('장바구니', offer)], offer));
  // It was removed on the page in between, before we came back.
  assert.ok(after([page('최근 본 상품', lump), page('장바구니', '사과 \u0001빼기\u0004'), page('장바구니'), page('최근 본 상품', lump)], lump));
});

test('Reads a window that covers other lines', () => {
  const node = (id: string, parent?: string, line?: string, more = {}) => ({ id, parent, line, role: 'other', visible: true, enabled: true, editable: false, secure: false, bounds: { x: 0, y: 0, width: 1, height: 1 }, ...more }) as const;
  const nodes = [node('b'), node('r', 'b', row), node('w', 'b', undefined, { covers: ['r'], float: 'dialog' }), node('t', 'w', '사과')];
  const s = screenOf({ revision: 1, settled: true, viewport: { x: 0, y: 0, width: 1, height: 1 }, nodes });
  const w = { id: 'w', kind: 'dialog', lines: ['사과'], covers: ['사과 삭제'] };
  assert.deepEqual(s, { raws: [row, '사과'], windows: [w], within: [[], [w]] });
});

test('Tells a message that came or went apart from a change to another screen', () => {
  const list = ['상품 목록', '사과 1개', '바나나 2개', '배', '포도'];
  assert.ok(stays(['담았습니다', ...list], list, '담았습니다'));
  // The quantity and one more line changed together.
  assert.ok(stays(['담았습니다', ...list], ['상품 목록', '사과 2개', '바나나 2개', '배'], '담았습니다'));
  for (const now of [[], ['로그인해 주세요', '이메일'], ['상품 목록', '담긴 상품이 없습니다']]) assert.ok(!stays(['담았습니다', ...list], now, '담았습니다'), now.join());
  assert.ok(!stays(['담았습니다'], [], '담았습니다'));
});

test('A count of no errors is not an error', () => {
  for (const s of ['10 sent, 0 failed', 'Failed: 0', '3 imported, no errors', '0 errors, 0 warnings', '\uc804\uc1a1 \uc131\uacf5 10\uac74, \uc804\uc1a1 \uc2e4\ud328 0\uac74', '0\uac74 \uc2e4\ud328', '\uc624\ub958 \uc5c6\uc74c']) assert.equal(saysTrouble(s), false, s);
  for (const s of ['0 sent, 3 failed', 'Failed: 10', '20 failed', 'Error 0x8007', 'Payment failed 0 minutes ago', '\uc804\uc1a1 \uc2e4\ud328 10\uac74', '\uc131\uacf5 0\uac74, \uc2e4\ud328 3\uac74', '\uc624\ub958 0x80070005']) assert.equal(saysTrouble(s), true, s);
  // A link to the help is not an error, either.
  for (const [t, bad] of [['문제가 발생했습니다', true], ['문제가 생겼어요. 다시 시도해 주세요', true], ['문제가 생겼나요?', false], ['문제가 발생했다면 문의해 주세요', false]] as const) assert.equal(saysTrouble(t), bad, t);
  // A long text of an app must not hold up the test.
  const start = performance.now();
  for (const w of ['\uc2e4\ud328', 'failed', '0', 'no']) saysTrouble(`${w}${' '.repeat(50_000)}x`);
  assert.ok(performance.now() - start < 500, String(performance.now() - start));
});
test('"Not saved" does not count as "Saved"', () => {
  for (const [t, done] of [['Saved', true], ['All changes saved', true], ['Saving', true], ['모두 저장했습니다', true], ['Not saved', false], ['Order not saved', false], ['Not connected', false], ["Wasn't sent", false], ['저장되지 않았습니다', false]] as const) assert.equal(saysDoing(t), done, t);
});
