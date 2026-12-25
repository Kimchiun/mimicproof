import assert from 'node:assert/strict';
import { StepFailure } from '../../src/core/engine.ts';
import { say } from '../../src/i18n/index.ts';
import { adb, onPhone, phone } from './device.ts';

const p = phone(), CLOSED = [say().run.keyboardClosed], pay = { text: 'Pay' };
/** Opens a screen and waits for the keyboard. Until it is up, it covers nothing. */
const open = async (screen: string, timeoutMs = 6_000) => {
  const s = await p.lab(screen, { timeoutMs });
  for (const end = Date.now() + 10_000; !adb('shell', 'dumpsys input_method').includes('mInputShown=true');) assert.ok(Date.now() < end, 'the keyboard did not come up');
  return s;
};
/** Also waits for the button. If it came after the key, the screen would have changed. */
const complete = async (screen: string) => {
  const s = await open(screen);
  for (const end = Date.now() + 10_000; !(await p.driver.snapshot()).nodes.some((n) => n.text === 'Pay'); await new Promise((done) => setTimeout(done, 50))) assert.ok(Date.now() < end, 'the button did not come up');
  await s.app.expect({ notVisible: { text: 'Nothing like this' } });
  return s;
};
const refused = (condition: string, why?: string) => (e: unknown) => e instanceof StepFailure && e.condition === condition && (why === undefined || e.message.includes(why));

onPhone('Closes the keyboard to tap what is under it, and says so', async () => {
  const s = await open('keyboard');
  await s.app.tap(pay);
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual([s.app.closed, s.app.notes], [CLOSED, []]);
});

onPhone('Leaves the keyboard alone when scrolling brings the button up', async () => {
  const s = await open('keyboardScroll');
  await s.app.tap(pay);
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual(s.app.closed, []);
});

onPhone('Closes the keyboard to type into a field under it', async () => {
  const s = await open('keyboardField');
  await s.app.type({ field: 'Address' }, '서울');
  assert.deepEqual(s.app.closed, CLOSED);
  // Typing has brought the keyboard up again, and it may cover the field again. That is for this step to say.
  await s.app.expect({ visible: { role: 'textbox', name: 'Address' }, value: '서울' });
});

onPhone('Closes the keyboard to see what is under it', async () => {
  const { app } = await open('seenKeyboard');
  await app.expect({ visible: { text: 'Order complete' } });
  assert.deepEqual([app.closed, app.proven], [CLOSED, 1]);
});

onPhone('A text under the keyboard is not gone', async () => {
  const { app } = await open('seenKeyboard', 3_000);
  await assert.rejects(app.expect({ notVisible: { text: 'Order complete' } }), refused('matches'));
});

onPhone('Does not get a button that a keyboard covers again and again', async () => {
  const s = await open('keyboardAgain'), { closed, stays } = say().engine.keyboard;
  // It is back so soon that nobody may see it go.
  await assert.rejects(s.app.tap(pay), (e) => refused('in-view', closed)(e) || refused('in-view', stays)(e));
  assert.deepEqual(await s.hits(), []);
});

onPhone('Fails when the app went back instead of the keyboard', async () => {
  const s = await open('keyboardLeaves');
  await assert.rejects(s.app.tap(pay), refused('in-view', say().engine.keyboard.left));
  assert.ok(s.noted().some((n) => n.what === 'left'));
});

onPhone('Closes the keyboard also when a list under the field takes the first Back', async () => {
  const s = await open('keyboardList');
  await s.app.tap(pay);
  assert.deepEqual(await s.hits(), ['pay']);
  assert.deepEqual(s.app.closed, CLOSED);
});

onPhone('Back fails when the app brings the keyboard up again, since the app does not get the key', async () => {
  const s = await complete('keyboardAgain');
  await assert.rejects(s.app.press('back'), (e) => e instanceof StepFailure && e.condition === 'receives-touch' && /뒤로 키가 앱에 가지 않았습니다/.test(e.message));
  // The app is still there, on the same screen.
  assert.ok((await p.driver.snapshot()).nodes.some((n) => n.text === 'Pay'));
});

onPhone('Back is fine when the app gets the key and stays where it is', async () => {
  const s = await open('keyboardQuit');
  await s.app.press('back');
  await s.app.expect({ visible: { text: 'Press back again to quit' } });
  assert.deepEqual([await s.hits(), s.app.closed.slice(0, 1), s.app.notes], [['back'], CLOSED, []]);
  // The keyboard does not close. The app has answered with a toast, which is gone by the time limit.
  const t = await complete('keyboardKeeps');
  await t.app.press('back');
  assert.deepEqual([t.noted().filter((n) => n.what === 'took back').length, t.app.closed, t.app.notes], [1, [], [say().engine.keyboard.stays]]);
});

onPhone('Back goes back although the keyboard is up, and says that it was closed', async () => {
  const s = await open('keyboardDialog');
  await s.app.press('back');
  assert.deepEqual(await s.hits(), ['back']);
  assert.deepEqual(s.app.closed, CLOSED);
  // Without a keyboard there is nothing to close first.
  const t = await p.lab('dialog');
  await t.app.press('back');
  assert.deepEqual([await t.hits(), t.app.closed], [['dialogOutside'], []]);
});
