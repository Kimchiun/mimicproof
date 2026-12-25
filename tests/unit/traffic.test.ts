import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callsAfter, listening } from '../../src/core/traffic.ts';
import type { Call } from '../../src/core/types.ts';

/** Requests sent at the given times and answered after took. With null, no answer came. */
const calls = (to: string, times: number[], took: number | null = 20): Call[] => times.map((at) => ({ to, at, done: took === null ? undefined : at + took }));
const counts = (all: Call[]) => { const { sent, waiting } = callsAfter(all, 1_000); return [sent.length, waiting.length]; };

test('Counts what was sent after a tap, and how much of it is still waiting for an answer', () => {
  assert.deepEqual(counts([]), [0, 0]);
  assert.deepEqual(counts(calls('GET /a', [100, 900])), [0, 0]);
  assert.deepEqual(counts(calls('POST /pay', [1_010])), [1, 0]);
  assert.deepEqual(counts(calls('POST /pay', [1_010], null)), [1, 1]);
});

test('Leaves out what the app sends by itself at a steady pace, and counts one more request from the button to the same address', () => {
  const beat = [0, 250, 510, 760, 1_010, 1_260];
  assert.deepEqual(counts(calls('GET /state', beat)), [0, 0]);
  assert.deepEqual(counts(calls('GET /state', [...beat, 1_100].sort((a, b) => a - b))), [3, 0]);
  // Three times are not enough to tell whether they are sent automatically.
  assert.deepEqual(counts(calls('GET /state', [500, 1_000], null)), [1, 0]);
});

test('Does not wait for requests that keep asking whether it is done, but waits for those sent together', () => {
  assert.deepEqual(counts([...calls('GET /job', [1_100, 1_600]), ...calls('GET /job', [2_100], null)]), [3, 0]);
  assert.deepEqual(counts(calls('DELETE /item', [1_100, 1_110, 1_120], null)), [3, 3]);
});

test('Does not count a connection that was already open and waiting before the tap', () => {
  const poll: Call[] = [{ to: 'GET /news', at: 200, done: 1_300 }, { to: 'GET /news', at: 1_301 }];
  assert.deepEqual(counts(poll), [1, 0]);
  assert.deepEqual(counts([...poll, { to: 'GET /news', at: 1_050 }].sort((a, b) => a.at - b.at)), [2, 1]);
});

test('Tells a connection that waits for news apart from a tap that has not been answered yet', () => {
  const news: Call = { to: 'GET /news', at: 1_200 }, pay: Call = { to: 'POST /pay', at: 1_010 }, sent: Call = { to: 'POST /send', at: 1_005, done: 1_100 };
  assert.ok(listening(news, [sent, news], false));
  assert.ok(listening(news, [news], true));
  assert.ok(!listening(news, [news], false));
  assert.ok(!listening(pay, [sent, pay], true));
  assert.ok(listening({ ...pay, begun: true }, [pay], false));
});

test('Files for the screen do not count as sent, and watching starts again when they arrive', () => {
  const file = (at: number, done?: number): Call => ({ to: 'GET /words/ko.js', at, done, file: true });
  assert.partialDeepStrictEqual(callsAfter([file(1_100, 1_400)], 1_000), { sent: [], waiting: [], from: 1_400 });
  assert.equal(callsAfter([file(1_100)], 1_000).waiting.length, 1);
  assert.partialDeepStrictEqual(callsAfter([file(100, 900)], 1_000), { sent: [], waiting: [], from: 1_000 });
});

test('Tells when the app was already asking or listening before the tap, and when the last answer came', () => {
  const get = (at: number, done?: number): Call => ({ to: 'GET /state', at, done }), save = (at: number, done?: number): Call => ({ to: 'POST /save', at, done });
  assert.partialDeepStrictEqual(callsAfter([save(1_010, 1_200)], 1_000), { news: false, open: [], heard: 1_200 });
  assert.equal(callsAfter([get(500), save(1_010, 1_200)], 1_000).news, true, 'a connection that was open before the tap and still is');
  assert.equal(callsAfter([get(100, 110), get(400, 410), get(700, 710), get(1_000, 1_010), save(1_010, 1_200)], 1_000).news, true, 'a question that comes again and again');
  assert.equal(callsAfter([get(100, 200), save(1_010, 1_200)], 1_000).news, false, 'something loaded long before');
  assert.equal(callsAfter([save(1_010, 1_050), get(1_500, 1_600), get(2_000, 2_100), get(2_500)], 1_000).open.length, 1, 'a question about the work that has no answer yet');
});
