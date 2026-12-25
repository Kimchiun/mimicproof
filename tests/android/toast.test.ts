import assert from 'node:assert/strict';
import { StepFailure } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LAB, onPhone, phone } from './device.ts';

/** Android shows a short toast for about two seconds and a long one for about four. All of them are over before this time limit. */
const p = phone(), timeoutMs = 5_000;
const SAVED = 'Order saved', FAILED = 'Order not saved';
const over = async (s: { noted(): { what: string }[] }, toasts = 1) => { for (const end = Date.now() + 10_000; s.noted().filter((n) => n.what === 'toast gone').length < toasts; await new Promise((done) => setTimeout(done, 50))) assert.ok(Date.now() < end, 'the toast did not go away'); };
const fails = (step: Promise<void>, condition: string, ...parts: RegExp[]) => assert.rejects(step, (e) => e instanceof StepFailure && e.condition === condition && parts.every((part) => part.test(e.message)));

onPhone('A toast can be checked in any order, also after it is gone', async () => {
  const s = await p.lab('toastSaved', { timeoutMs });
  await s.app.expect({ notVisible: { text: FAILED } });
  await over(s);
  await s.app.expect({ visible: { text: SAVED } });
  assert.deepEqual([s.app.proven, s.app.closed.length, s.app.notes], [2, 1, []]);
});

onPhone('A toast counts while the test waits for something that takes longer', async () => {
  const s = await p.lab('toastThenMessage', { timeoutMs });
  await s.app.expect({ visible: { text: 'Order complete' } });
  await s.app.expect({ visible: { text: SAVED } });
});

onPhone('A toast that must not come up fails the test, although it is gone before the time limit', async () => {
  const s = await p.lab('toastFailed', { timeoutMs });
  await fails(s.app.expect({ notVisible: { text: FAILED } }), 'matches', /토스트로 나옴: "Order not saved"/, /- expect: \{ visible: Order not saved \}/);
});

onPhone('A test may see a toast come up and then wait for it to go away', async () => {
  const s = await p.lab('toastFailed', { timeoutMs });
  await s.app.expect({ visible: { text: FAILED } });
  await s.app.expect({ notVisible: { text: FAILED } });
  assert.deepEqual([s.app.proven, s.app.notes], [2, []]);
});

onPhone('An error that comes up again after the next tap counts, although the first one was still there', async () => {
  const s = await p.lab('toastAgain', { timeoutMs });
  await s.app.tap({ text: 'Save' });
  await s.app.expect({ visible: { text: FAILED } });
  await s.app.tap({ text: 'Save' });
  await fails(s.app.expect({ notVisible: { text: FAILED } }), 'matches', /토스트로 나옴: "Order not saved"/);
  const [first = 0, second = Infinity] = s.noted().flatMap((n) => /^toast up=(\d+)/.exec(n.what)?.[1] ?? []).map(Number);
  assert.ok(second - first < 3_000, 'the first toast was over before the second tap');
});

onPhone('A toast that says only the words counts, although they went away as a line', async () => {
  const after = async (screen: string) => {
    const s = await p.lab(screen, { timeoutMs });
    await s.app.expect({ visible: { text: FAILED } });
    await s.app.tap({ text: 'Save' });
    return s.app.expect({ notVisible: { text: FAILED } });
  };
  // A full stop or a warning sign says nothing about removing anything either.
  for (const screen of ['toastInstead', 'toastInsteadDot', 'toastInsteadSign']) await fails(after(screen), 'matches', /토스트로 나옴: "(⚠️ )?Order not saved\.?"/);
  // A trash can does.
  await after('toastInsteadBin');
});

onPhone('A toast that names what was removed is fine, also when the one from adding it was still there', async () => {
  const s = await p.lab('toastRemoved', { timeoutMs });
  await s.app.tap({ text: 'Add' });
  await s.app.expect({ visible: { text: 'Added' } });
  await s.app.tap({ text: 'Remove' });
  await s.app.expect({ notVisible: { text: 'Apple' } });
  await s.app.expect({ visible: { text: 'Removed' } });
  assert.deepEqual(s.app.notes, []);
});

onPhone('A check mark is taken back, whatever toast goes away at that moment', async () => {
  const s = await p.lab('toastGoing', { timeoutMs }), box = { text: 'Gift wrap' };
  await s.app.expect({ visible: { text: SAVED } });
  await s.app.tap(box);
  await fails(s.app.expect({ visible: box, checked: true }), 'matches');
});

onPhone('Words that were in no toast are missing', async () => {
  const s = await p.lab('toastSaved', { timeoutMs });
  await fails(s.app.expect({ visible: { text: 'Order lost' } }), 'exists');
});

onPhone('A toast with two texts, and one that was pushed away by the next', async () => {
  const own = await p.lab('toastOwn', { timeoutMs });
  await over(own);
  for (const text of ['Could not save.', 'Try again']) await own.app.expect({ visible: { text } });
  const twice = await p.lab('toastTwice', { timeoutMs });
  await over(twice, 2);
  for (const text of ['First note', 'Second note']) await twice.app.expect({ visible: { text } });
});

onPhone('A toast from before the last tap is no answer to it', async () => {
  const gone = await p.lab('toastBefore', { timeoutMs });
  await gone.app.expect({ visible: { text: FAILED } });
  await gone.app.tap({ text: 'Next' });
  await gone.app.expect({ notVisible: { text: FAILED } });
  await fails(gone.app.expect({ visible: { text: FAILED } }), 'exists');
  // As long as it is there, it is a text like any other.
  const there = await p.lab('toastBefore', { timeoutMs });
  await there.app.tap({ text: 'Next' });
  await there.app.expect({ visible: { text: FAILED } });
});

onPhone('Whether a toast came before or after a tap goes by the clock of the phone', async () => {
  // The news of the toast and of the tap may come in the other order.
  for (const t of [350, 450, 550, 650]) {
    const s = await p.lab('toastLater', { t, timeoutMs });
    await s.app.tap({ text: 'Next' });
    const failed = await s.app.expect({ notVisible: { text: FAILED } }).then(() => false, () => true);
    await s.hits();
    const at = (what: string) => Number(s.noted().find((n) => n.what.startsWith(what))?.what.split('up=')[1]), late = at('toast up=') - at('next up=');
    assert.ok(!Number.isNaN(late));
    // The finger goes down a moment before the app hears of the tap. In between, nobody can tell.
    if (late > 0 || late < -150) assert.equal(failed, late > 0, `the toast came ${late} ms after the tap`);
  }
});

onPhone('A message that the app draws in its own window is no toast', async () => {
  const s = await p.lab('toastLike', { timeoutMs });
  await s.app.expect({ notVisible: { text: FAILED } });
  await fails(s.app.expect({ visible: { text: FAILED } }), 'exists');
});

onPhone('A text under a toast can be read once the toast is gone', async () => {
  const s = await p.lab('toastOver', { timeoutMs: 8_000 });
  await s.app.expect({ visible: { text: 'Order saved, and we will send you a message soon' } });
  await s.app.expect({ visible: { text: 'Order complete' } });
  assert.deepEqual([s.app.proven, s.app.notes], [2, []]);
});

onPhone('A toast that nobody checks leaves no note in a test that passes', async () => {
  const r = await runSteps('saved', [
    { title: 'open', run: (a) => a.open({ params: { screen: 'toastThenMessage' } }) }, { title: 'start', run: (a) => a.tap({ text: 'Start' }) },
    { title: 'check', run: (a) => a.expect({ visible: { text: 'Order complete' } }) },
  ], LAB, p.driver, { timeoutMs, outDir: join(tmpdir(), 'mimicproof-android') });
  assert.deepEqual([r.status, r.notes, r.flaws, r.events], ['passed', [], [], []]);
});

onPhone('A toast that says that something did not work leaves a note, although every check holds', async () => {
  const told = async (screen: string, seen: string) => {
    const r = await runSteps(screen, [
      { title: 'open', run: (a) => a.open({ params: { screen } }) }, { title: 'start', run: (a) => a.tap({ text: 'Start' }) },
      { title: 'check', run: (a) => a.expect({ visible: { text: seen } }) }, { title: 'watch', run: (a) => a.expect({ notVisible: { text: 'Page two' } }) },
    ], LAB, p.driver, { timeoutMs, outDir: join(tmpdir(), 'mimicproof-android') });
    assert.deepEqual([r.status, r.flaws], ['passed', []]);
    return r.tasks.map((t) => [t.for, /"([^"]*)"라고 알림/.exec(t.note ?? '')?.[1]]);
  };
  assert.deepEqual(await told('toastOwn', 'Try again'), [['app', 'Could not save.']]);
  assert.deepEqual(await told('toastOver', 'Order complete'), []);
});
