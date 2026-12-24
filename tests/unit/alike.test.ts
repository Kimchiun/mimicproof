import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reads } from '../../src/core/alike.ts';

test('Characters that people read as the same but cannot easily type are equal', () => {
  for (const [typed, shown] of [
    ["You're", 'You\u2019re'], ["'a'", '\u2018a\u2019'], ['"사과"', '\u201C사과\u201D'], ['불러오는 중...', '불러오는 중\u2026'],
    ['10-12시', '10\u201312시'], ['A - B', 'A \u2014 B'], ['-5,000원', '\u22125,000원'], ['4,500 원', '4,500\u00A0원'], ['주문 완료', '주문\u3000완료'], ['주문 완료', ' 주문\n완료 '],
    ['장바구니', '장\u200B바구니'], ['checkout', 'check\u00ADout'], ['삭제', '삭제'.normalize('NFD')], ['café', 'cafe\u0301'], ['👨‍👩‍👧', '👨‍👩‍👧'],
  ] as const) assert.ok(reads(typed, shown), `${typed} = ${shown}`);
});

test('Characters that read differently are different', () => {
  for (const [a, b] of [['Save', 'SAVE'], ['Welcome', 'Welcome to Acme'], ['-5,000원', '5,000원'], ['1', '①'], ['cafe', 'café'], ['10-12시', '1012시'], ['저장', '저장…'], ['2x2', '2×2']] as const) assert.ok(!reads(a, b), `${a} ≠ ${b}`);
  assert.ok(!reads(undefined, undefined));
});
