import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { LAB, calm, onPhone, phone } from './device.ts';

/** Lists on Android only have the rows that can be seen. The list changes this long after "Post", while the last check is still watching. The screens that begin with "lazy" are made with Compose, which says less about its lists. */
const p = phone(), timeoutMs = 4_000, t = '1200', WORDS = 'Milk tea is great';
type Move = (a: App) => Promise<unknown>;
const tap = (text: string): Move => (a) => a.tap({ text }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } });
/** A whole test, since some notes are only left at its end. */
const run = async (screen: string, ...moves: Move[]) => {
  const r = await runSteps(screen, [(a: App) => a.open({ params: { screen, t } }), tap('Start'), ...moves].map((m, i) => ({ title: `step ${i}`, run: async (a: App) => { await m(a); } })), LAB, p.driver, { timeoutMs, outDir: join(tmpdir(), 'mimicproof-android') });
  return { ...r, notes: calm(r.notes) };
};
const post = (screen: string, words = WORDS) => run(screen, (a) => a.type({ role: 'textbox' }, words), tap('Post'), see(words), gone('Error'));
const GONE = /지켜보는 동안 사라짐/, LOST = /앱이 저장하지 못한 것일 수 있음/;

const FINE: Record<string, string> = { listStays: 'nothing else happens', listRedraw: 'the app draws the whole list again', listServer: 'the row gets another id from the server', listPushed: 'other rows push it out of view',
  lazyRedraw: 'a Compose app draws the whole list again', lazyServer: 'the row gets another id in a Compose app', lazyPushed: 'other rows push it out of view in a Compose app' };
for (const [screen, what] of Object.entries(FINE)) onPhone(`A new row in a list is fine when ${what}`, async () => {
  const r = await post(screen);
  assert.deepEqual([r.status, r.flaws, r.notes, r.tasks], ['passed', [], [], []]);
});

// Nobody can tell whether such a row is still in the list. That is neither a failure nor nothing to talk about.
const ROLLED: Record<string, string> = { listKeyboard: 'the keyboard comes up and leaves no room for it', listLostLong: 'it goes away from a list that has more rows than can be seen',
  lazyKeyboard: 'the keyboard leaves no room for it in a Compose app', lazyLostLong: 'it goes away from a long list of a Compose app' };
for (const [screen, what] of Object.entries(ROLLED)) onPhone(`Says that a new row is gone, but does not fail, when ${what}`, async () => {
  const r = await post(screen);
  assert.deepEqual([r.status, r.flaws, r.notes.length], ['passed', [], 1], JSON.stringify(r));
  assert.match(r.notes[0]!, GONE);
});

const LOSES: Record<string, string> = { listLost: 'with a name and a text', listLostOne: 'with one text', lazyLost: 'with a name and a text in Compose', lazyOneLost: 'with one text in Compose', lazyCardLost: 'that can be tapped in Compose' };
for (const [screen, what] of Object.entries(LOSES)) onPhone(`Fails when the app loses a new row ${what}`, async () => {
  // "Comment A" is in "Comment Aa", which was there before. Letters within another word do not mean that the row is still there.
  for (const words of [WORDS, 'Comment A']) {
    const r = await post(screen, words);
    assert.equal(r.status, 'failed', JSON.stringify(r));
    assert.match(r.steps.map((s) => s.error ?? '').join(), LOST);
  }
});

onPhone('Does not take a row that was scrolled out of view for an error that has come and gone', async () => {
  // "Connection failed" is what has happened to one of the jobs in the list, long ago.
  for (const scroll of [(a: App) => a.swipe('up'), (a: App) => a.scrollTo({ text: 'Comment Bh' })]) {
    const r = await run('listTrouble', tap('History'), see('Comment Aa'), scroll, see('History'));
    assert.deepEqual([r.status, r.notes, r.tasks], ['passed', [], []]);
  }
});
