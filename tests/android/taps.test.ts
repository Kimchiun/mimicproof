import assert from 'node:assert/strict';
import { StepFailure, type Condition } from '../../src/core/engine.ts';
import { say } from '../../src/i18n/index.ts';
import { onPhone, phone } from './device.ts';
import type { Untold } from './untold.ts';

/** The app under test writes down what it received. A tool that only says that it has tapped proves nothing. */
const p = phone();

const WORKS: Record<string, string> = {
  plain: 'a button that is ready',
  late: 'a button that comes later',
  disabledThenOn: 'a button that is enabled later',
  veilThenGone: 'a button under a cover that goes away',
  clearFrame: 'a button under a frame that lets taps through',
  bubble: 'a button under a popup that lets taps through',
  moving: 'a button that moves',
  below: 'a button below the edge of the screen',
  bar: 'a button behind a bar at the bottom',
  group: 'a text in a group that can be tapped',
  composePlain: 'a Compose button',
  composeDisabledThenOn: 'a Compose button that is enabled later',
};
for (const [screen, what] of Object.entries(WORKS)) onPhone(`Taps ${what}`, async () => {
  const s = await p.lab(screen, { timeoutMs: 8_000 });
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual(s.app.notes, []);
});

const STAYS: Record<string, [string, Condition]> = {
  disabled: ['a button that stays disabled', 'enabled'],
  veil: ['a button under a cover', 'receives-touch'],
  clearVeil: ['a button under a cover that nobody can see', 'receives-touch'],
  dialog: ['a button behind a dialog', 'exists'],
  dialogBeside: ['a button beside a dialog', 'exists'],
  popup: ['a button under a popup', 'receives-touch'],
  twins: ['one of two buttons with the same name', 'unique'],
  renamed: ['a button with another name', 'exists'],
  groupDisabled: ['a text in a group that is disabled', 'enabled'],
  unseen: ['a button that is fully transparent', 'visible'],
  composeDisabled: ['a Compose button that stays disabled', 'enabled'],
  composeVeil: ['a Compose button under a cover', 'exists'],
  composeGroupDisabled: ['a text in a Compose group that is disabled', 'enabled'],
};
/** What is in the window that lies over the button. */
const OVER: Record<string, string> = { dialog: 'Notice', dialogBeside: 'Notice', popup: 'New: gift wrapping' };
for (const [screen, [what, condition]] of Object.entries(STAYS)) onPhone(`Does not tap ${what}, and says why`, async () => {
  const s = await p.lab(screen);
  if (OVER[screen]) await p.up(OVER[screen]);
  await assert.rejects(s.app.tap({ text: 'Pay' }), (e) => e instanceof StepFailure && e.condition === condition);
  assert.deepEqual(await s.hits(), []);
});

onPhone('Leaves no part of a secret where it cuts the text of what is in the way', async () => {
  const s = await p.lab('wordyVeil', { timeoutMs: 1_500, secrets: ['practice-S3cret-word'] });
  await assert.rejects(s.app.tap({ text: 'Pay' }), (e) => e instanceof StepFailure && e.condition === 'receives-touch' && e.message.includes(`"Please wait, we sign you in with ${say().hidden}"`));
});

/** Android Views say when they have been clicked. Once a button of this kind has said so, silence means something. */
const learn = async () => { const s = await p.lab('plain'); await s.app.tap({ text: 'Pay' }); assert.deepEqual(await s.hits(), ['pay']); };

onPhone('Fails when a cover that says nothing about itself has taken the tap', async () => {
  await learn();
  const s = await p.lab('glass');
  await assert.rejects(s.app.tap({ text: 'Pay' }), (e) => e instanceof StepFailure && e.condition === 'receives-touch');
  // It cannot be known before the tap. What counts is that nobody is told that the button was tapped, and that it is not tapped again.
  assert.deepEqual(await s.hits(), ['glass']);
});

for (const [screen, what] of Object.entries({ frameGone: 'takes itself away', frameHides: 'hides itself', frameBusy: 'keeps the app busy' })) onPhone(`Does not say that a tap went elsewhere when the button ${what}`, async () => {
  await learn();
  const s = await p.lab(screen);
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
});

const QUIET: Record<Exclude<Untold, `seen${string}`>, string> = { composeGlass: 'a Compose button under a cover that says nothing about itself', deafThenOn: 'a button that does not listen yet' };
for (const [screen, what] of Object.entries(QUIET)) onPhone(`Does not say that it has tapped ${what}`, async () => {
  const s = await p.lab(screen), tapped = await s.app.tap({ text: 'Pay' }).then(() => true, () => false);
  assert.deepEqual(await s.hits(), tapped ? ['pay'] : []);
}, screen as Untold);

onPhone('Taps a button that gets smaller while it is held down', async () => {
  const s = await p.lab('shrinks');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
});

onPhone('A button that handles touches by itself works, with a note that Android did not hear of a click', async () => {
  await learn();
  const s = await p.lab('ownTouch');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
  assert.equal(s.app.notes.length, 1);
});

onPhone('Takes the finger back from a row that is about to move, although it still looks as before', async () => {
  await learn();
  const s = await p.lab('rowsTold');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual(s.app.notes, []);
});

onPhone('Knows that a button was clicked although its click made the app draw it anew', async () => {
  await learn();
  const s = await p.lab('redraws');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual(s.app.notes, []);
});

/** If a row is drawn anew at the very moment at which the finger is lifted, Android drops the click. That cannot be ruled out, but it has to be told. */
onPhone('Never taps another row while a list is being pushed down, and says so if the tap may have been lost', async () => {
  let tapped = 0;
  // The moment at which the rows move is a little different each time.
  for (let t = 1_200; t <= 1_800; t += 60) {
    const s = await p.lab('rows', { t, timeoutMs: 8_000 });
    await s.app.tap({ text: 'Pay' });
    const hits = await s.hits();
    assert.deepEqual(hits.filter((h) => h !== 'pay'), [], `t = ${t}`);
    if (hits.length) tapped++;
    else assert.equal(s.app.notes.length, 1, `t = ${t}: the tap was lost without a note`);
  }
  assert.ok(tapped > 5, `only ${tapped} of 11 taps arrived`);
});
