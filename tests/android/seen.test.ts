import assert from 'node:assert/strict';
import { StepFailure } from '../../src/core/engine.ts';
import { say } from '../../src/i18n/index.ts';
import { onPhone, phone } from './device.ts';
import { UNTOLD, type Untold } from './untold.ts';

const p = phone();

/** What people see was decided by looking at the phone. unsure: it is allowed not to know, but not to be wrong. */
const SCREENS: Record<string, ['yes' | 'no' | 'unsure', string]> = {
  seenPlain: ['yes', 'a text with nothing on it'],
  seenShade: ['yes', 'a text under a gray veil'],
  seenShadeText: ['yes', 'a text under a white veil with words of its own'],
  seenClear: ['yes', 'a text under a frame without a color'],
  seenLowered: ['yes', 'a text that lies higher than the cover'],
  seenPartly: ['yes', 'a text that is covered in part'],
  seenSecure: ['yes', 'a text in a window that forbids pictures'],
  seenComposePlain: ['yes', 'a Compose text'],
  seenComposeShade: ['yes', 'a Compose text under a gray veil'],
  seenOpaque: ['no', 'a text under a white cover'],
  seenOpaqueText: ['no', 'a text under a white cover with words of its own'],
  seenHeavy: ['no', 'a text under a veil that lets almost nothing through'],
  seenGradient: ['no', 'a text under a cover with a gradient'],
  seenRaised: ['no', 'a text under a cover that lies higher'],
  seenDialog: ['no', 'a text behind a dialog'],
  seenPopup: ['no', 'a text under a popup'],
  seenFaint: ['no', 'a transparent text'],
  seenFaintAround: ['no', 'a text in a transparent box'],
  seenFaintScroll: ['no', 'a transparent text in a box that scrolls'],
  seenInvisible: ['no', 'a text that is switched off'],
  seenSameColor: ['no', 'a text in the color of its background'],
  seenClipped: ['no', 'a text that is cut off'],
  seenComposeOpaque: ['no', 'a Compose text under a white cover'],
  seenComposeFaint: ['no', 'a transparent Compose text'],
  seenComposePicture: ['no', 'a Compose text under something drawn by hand'],
  seenBubble: ['unsure', 'a text under a popup that lets taps through'],
  seenPicture: ['unsure', 'a text under a photo'],
  seenComposeOpaqueText: ['unsure', 'a Compose text under a white cover with words of its own'],
};
/** What is in the window that lies over the text. */
const OVER: Record<string, string> = { seenDialog: 'Notice', seenPopup: 'New: gift wrapping', seenDim: 'Notice', seenDimCompose: 'Notice', seenSheet: 'Choose a size', seenDimSecure: 'Notice' };
for (const [screen, [want, what]] of Object.entries(SCREENS)) onPhone(`${want === 'yes' ? 'Sees' : want === 'no' ? 'Does not see' : 'Does not claim to see'} ${what}`, async () => {
  const { app } = await p.lab(screen, { timeoutMs: 1_500 });
  if (OVER[screen]) await p.up(OVER[screen]);
  const seen = await app.expect({ visible: { text: 'Order complete' } }).then(() => (app.proven ? 'yes' : 'unsure'), (e) => { if (e instanceof StepFailure && ['visible', 'exists'].includes(e.condition)) return 'no'; throw e; });
  assert.ok(seen === want || (want === 'unsure' && seen === 'no'), `${seen}: ${app.notes.join()}`);
}, screen in UNTOLD ? (screen as Untold) : undefined);

/** While a dialog is open, Android does not tell of the windows behind it. People can still read the message on these screens. */
const BEHIND: Record<string, string> = { seenDim: 'a dialog', seenDimCompose: 'a Compose dialog', seenSheet: 'a sheet at the bottom of the screen', seenDimSecure: 'a dialog, in a window that forbids pictures' };
for (const [screen, what] of Object.entries(BEHIND)) onPhone(`Says that it cannot read what is behind ${what}`, async () => {
  const { app } = await p.lab(screen, { timeoutMs: 1_500 }), words = { text: 'Order complete' };
  await p.up(OVER[screen]!);
  await assert.rejects(app.expect({ visible: words }), (e) => e instanceof StepFailure && e.condition === 'exists' && /대화상자 뒤는 읽지 못했습니다/.test(e.message));
  // It is there, so nobody may be told that it is gone.
  await app.expect({ notVisible: words });
  assert.equal(app.proven, 0);
  assert.match(app.notes.join(), /대화상자 뒤는 읽지 못해서/);
});

const FULL: Record<string, string> = { fullPlain: 'a dialog that covers the whole screen', fullClear: 'one that does so without telling Android', fullBar: 'one with a bar in another color', fullCompose: 'one made with Compose' };
for (const [screen, what] of Object.entries(FULL)) onPhone(`A text is gone when nothing can be seen behind ${what}`, async () => {
  const { app } = await p.lab(screen, { timeoutMs: 1_500 });
  await app.expect({ visible: { text: 'Edit profile' } });
  await app.expect({ notVisible: { text: 'Order complete' } });
  assert.deepEqual([app.proven, app.notes], [2, []]);
});

onPhone('Fails when the app takes a check mark back right after it was there', async () => {
  const box = { text: 'Gift wrap' }, stays = await p.lab('boxStays');
  await stays.app.tap(box);
  await stays.app.expect({ visible: box, checked: true });
  assert.deepEqual([stays.app.proven, stays.app.notes], [1, []]);
  const back = await p.lab('boxBack', { timeoutMs: 1_500 });
  await back.app.tap(box);
  await assert.rejects(back.app.expect({ visible: box, checked: true }), (e) => e instanceof StepFailure && e.condition === 'matches');
});

onPhone('Passes with a note when the app goes on to the next question', async () => {
  const s = await p.lab('boxNext', { t: 250 }), box = { text: 'Yes' };
  await s.app.tap(box);
  await s.app.expect({ visible: box, checked: true });
  assert.deepEqual([s.app.proven, s.app.notes], [1, [say().engine.movedOn('text="Yes"')]]);
});
