import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fateOf } from '../../src/core/taken.ts';
import type { Snapshot, UiNode } from '../../src/core/types.ts';
import { node } from './fake.ts';

const screen = (...all: (string | Partial<UiNode>)[]): Snapshot => ({ revision: 1, settled: true, viewport: { x: 0, y: 0, width: 1, height: 1 }, nodes: all.map((n, i) => node({ id: `n${i}`, role: 'text', ...(typeof n === 'string' ? { text: n } : n) })) });

test('Text that a field took is on the screen as it was typed, or with other marks', () => {
  assert.equal(fateOf(['사과'], screen(), screen('사과'), true), 'shown');
  assert.equal(fateOf(['01012345678'], screen(), screen('010-1234-5678'), true), 'shown');
  assert.equal(fateOf(['1000'], screen(), screen('1,000'), true), 'shown');
  assert.equal(fateOf(['사과'], screen('사과'), screen('사과', '사과'), true), 'shown');
});

test('A shorter number is not found inside a longer one', () => {
  assert.equal(fateOf(['100'], screen('1,000원'), screen('1,000원'), true), 'lost');
  assert.equal(fateOf(['100', '200'], screen(), screen('100, 200'), true), 'shown');
  assert.equal(fateOf(['01012345678', '01099998888'], screen(), screen('01012345678,01099998888'), true), 'shown');
  assert.equal(fateOf(['01012345678', '01099998888'], screen(), screen('010-1234-5678'), true), 'lost');
});

test('One new word for two pieces means that one was lost', () => {
  assert.equal(fateOf(['a@x.com', 'b@x.com'], screen(), screen('하늘'), true), 'lost');
  assert.equal(fateOf(['사과', '배'], screen(), screen('사과'), true), 'lost');
});

test('New words, a new number or a picture are a sign, but not enough to be sure', () => {
  assert.equal(fateOf(['a@x.com', 'b@x.com'], screen('받는 사람'), screen('받는 사람', '하늘', '바다'), true), 'unclear');
  // It was there before, for example in a list of suggestions.
  assert.equal(fateOf(['사과'], screen('추천: 사과'), screen('추천: 사과'), true), 'unclear');
  assert.deepEqual(fateOf(['a@x.com'], screen('받는 사람 1명'), screen('받는 사람 2명'), true), { counts: [2] });
  assert.deepEqual(fateOf(['a@x.com', 'b@x.com'], screen('받는 사람 1명'), screen('받는 사람 3명'), true), { counts: [3] });
  assert.deepEqual(fateOf(['사과', '배'], screen(), screen('사과', '+1'), true), { counts: [1] });
  // It went up by one, although two were typed.
  assert.equal(fateOf(['a@x.com', 'b@x.com'], screen('받는 사람 5명'), screen('받는 사람 6명'), true), 'lost');
  assert.equal(fateOf(['a@x.com'], screen(), screen({ role: 'image' }), true), 'unclear');
  assert.equal(fateOf(['a@x.com', 'b@x.com'], screen(), screen({ role: 'image' }), true), 'lost');
  // Text is left in the field, so the number may be the count of its letters.
  assert.equal(fateOf(['김밥'], screen('0/20'), screen('2/20'), false), 'lost');
  assert.equal(fateOf(['김밥'], screen('0/20'), screen('0/20'), true), 'lost');
});

test('A number that comes back with a country code, or with some digits hidden', () => {
  assert.equal(fateOf(['01012345678'], screen(), screen('+82 10-1234-5678'), true), 'shown');
  assert.equal(fateOf(['01012345678', '01099998888'], screen(), screen('+82 10-1234-5678'), true), 'lost');
  assert.equal(fateOf(['01012345678'], screen(), screen('010-****-5678'), true), 'unclear');
  assert.equal(fateOf(['01012345678', '01099998888'], screen(), screen('010-****-5678', '010-****-8888'), true), 'unclear');
  // The first digits are the same for everyone, so they do not tell of the second number.
  assert.equal(fateOf(['01012345678', '01099998888'], screen(), screen('010-****-5678'), true), 'lost');
});

test('A number that goes down by as many as were taken', () => {
  assert.deepEqual(fateOf(['a@x.com', 'b@x.com'], screen('10개 더 넣을 수 있음'), screen('8개 더 넣을 수 있음'), true), { counts: [8] });
});

test('What is there does not speak for what is missing', () => {
  assert.equal(fateOf(['kim@x.com', 'lee@x.com'], screen(), screen('kim@x.com'), true), 'lost');
  assert.equal(fateOf(['kim@x.com', 'lee@x.com'], screen(), screen('kim@x.com', '이바다'), true), 'unclear');
});

test('Text within a sentence may say that it was not taken', () => {
  assert.equal(fateOf(['우유', '달걀'], screen(), screen('우유, 달걀은(는) 쓸 수 없는 태그입니다'), true), 'unclear');
  assert.equal(fateOf(['우유', '달걀'], screen('받는 사람'), screen('받는 사람: 우유, 달걀'), true), 'shown');
});

test('The button in a tag that is shown does not speak for a tag that is missing', () => {
  const tag = (i: number, text: string): Partial<UiNode>[] => [{ id: `t${i}`, text: `${text} 삭제`, line: `${text} \u0001삭제\u0004` }, { id: `b${i}`, parent: `t${i}`, role: 'button', text: '삭제', line: '삭제' }];
  assert.equal(fateOf(['kim@x.com', 'lee@x.com'], screen(), screen(...tag(1, 'kim@x.com')), true), 'lost');
  assert.equal(fateOf(['kim@x.com', 'lee@x.com'], screen(), screen(...tag(1, 'kim@x.com'), ...tag(2, 'lee@x.com')), true), 'shown');
});
