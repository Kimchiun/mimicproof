import '../ko.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EnvironmentError } from '../../src/core/errors.ts';
import { App, StepFailure } from '../../src/core/engine.ts';
import type { DeviceEvent, Input, Inspection, Outcome } from '../../src/core/types.ts';
import { pickDevice } from '../../src/drivers/adb.ts';
import { AndroidDriver, entered } from '../../src/drivers/android.ts';
import { CrashLog } from '../../src/drivers/crash-log.ts';
import { worded } from '../../src/drivers/told.ts';
import { say } from '../../src/i18n/index.ts';
import { FakeDriver, node } from './fake.ts';

// What works without a device. The rest is in tests/android.

test('Text that went in as written is fine, also with dashes that the app added, and text that was cut off is not', () => {
  assert.deepEqual(entered('01012345678', { kind: 'yes', got: '010-1234-5678' }), { kind: 'yes' });
  assert.deepEqual(entered('가나다라마', { kind: 'yes', got: '가나다' }), { kind: 'yes', got: '가나다', lost: true });
  assert.deepEqual(entered('', { kind: 'yes', got: '' }), { kind: 'yes' });
  assert.deepEqual(entered('abc', { kind: 'yes', got: '' }), { kind: 'yes', got: '', lost: true });
  assert.deepEqual(entered('abc', { kind: 'blocked', by: 'x' }), { kind: 'blocked', by: 'x' });
});

test('Of a password only a wrong length is known', () => {
  assert.deepEqual(entered('12345678', { kind: 'yes' }), { kind: 'yes' });
  assert.deepEqual(entered('12345678', { kind: 'yes', got: '••••' }), { kind: 'yes', got: '••••', lost: true });
  assert.deepEqual(entered('1234', { kind: 'yes', got: '•••••' }), { kind: 'yes', got: '•••••' });
});

test('A tap that went somewhere else is told in the words of the chosen language', () => {
  assert.deepEqual(worded({ kind: 'missed', cause: 'tookIt', what: 'Button "Close"' }), { kind: 'missed', by: say().cause.tookIt('Button "Close"') });
});

test('Only crashes of the app under test are reported, also when a line arrives in two pieces', () => {
  const told: string[] = [], log = new CrashLog('com.shop', (m) => told.push(m));
  log.write('FATAL EXCEPTION: main\nProcess: com.other, PID: 1\njava.lang.Error: not ours\nFATAL EXCEPTION: main\nProcess: com.sh');
  log.write('op:sync, PID: 2\r\njava.lang.IllegalStateException: ours\r\n\tat com.shop.Main\r\n>>> com.shopping <<<\n>>> com.shop <<<\n');
  assert.deepEqual(told, [say().driver.crashed('java.lang.IllegalStateException: ours'), say().driver.crashedNative]);
});

test('Does not choose between several devices, and says so when one is not ready', () => {
  const a = { serial: 'a', state: 'device' }, b = { serial: 'b', state: 'unauthorized' }, c = { serial: 'c', state: 'device' };
  assert.equal(pickDevice([a, b]), 'a');
  assert.equal(pickDevice([a, c], 'c'), 'c');
  for (const [all, wanted] of [[[a, c]], [[]], [[b]], [[a, b], 'b'], [[a], 'x']] as const) assert.throws(() => pickDevice([...all], wanted), EnvironmentError);
});

/** A driver that has heard of these toasts after the tap. The toasts themselves are gone. */
class Toasting extends FakeDriver {
  readonly told: DeviceEvent[] = [];
  unread = false;
  override async press(id: string) { this.told.push({ at: 0, source: 'app', level: 'info', message: 'Could not pay\nTry again', toast: 'fresh', usual: true }, { at: 0, source: 'app', level: 'info', message: 'Signed in', toast: 'before', usual: true }); return super.press(id); }
  override events() { return this.told as never[]; }
  async behind() { return this.unread; }
}
const paid = async (secrets: string[] = []) => {
  const driver = new Toasting([node({ name: 'Pay', text: 'Pay' })]), app = new App(driver, {}, 60, undefined, secrets);
  await app.tap({ text: 'Pay' });
  return { driver, app };
};
const refused = (condition: string, ...parts: RegExp[]) => (e: unknown) => e instanceof StepFailure && e.condition === condition && parts.every((part) => part.test(e.message));

test('A toast that has come up since the last tap counts, also when it is gone again', async () => {
  const { app } = await paid();
  await app.expect({ visible: { text: 'Try again' } });
  assert.deepEqual([app.proven, app.closed], [1, [say().run.toastGone]]);
  // The test has seen it come up, so this waits for it to go away.
  await app.expect({ notVisible: { text: 'Try again' } });
  await assert.rejects(app.expect({ notVisible: { text: 'Could not pay' } }), refused('matches', /Could not pay/));
  // One from before the tap is no answer to it.
  await assert.rejects(app.expect({ visible: { text: 'Signed in' } }), refused('exists'));
  await app.expect({ notVisible: { text: 'Signed in' } });
});

test('A toast seen after one tap does not excuse the same toast after the next', async () => {
  const { app } = await paid();
  await app.expect({ visible: { text: 'Try again' } });
  await app.tap({ text: 'Pay' });
  await assert.rejects(app.expect({ notVisible: { text: 'Try again' } }), refused('matches'));
});

test('A toast counts although the screen has a longer text with the same words', async () => {
  const driver = new Toasting([node({ name: 'Pay', text: 'Pay' }), node({ id: 'n2', role: 'text', text: 'Try again later or call us' })]), app = new App(driver, {}, 60);
  await app.tap({ text: 'Pay' });
  await app.expect({ visible: { text: 'Try again' } });
});

test('The same toast after the next tap counts, also when the first one was still there', async () => {
  class Again extends Toasting {
    taps = 0;
    override async snapshot(ms = 0) { const s = await super.snapshot(ms); return { ...s, revision: this.taps, nodes: [...s.nodes, ...(this.taps === 1 ? [node({ id: 'toast1:0', role: 'text', text: 'Could not pay', toast: true })] : [])] }; }
    override async press(id: string) { this.taps++; return super.press(id); }
  }
  const app = new App(new Again([node({ name: 'Pay', text: 'Pay' }), node({ id: 'n2', role: 'text', text: 'Cart' })]), {}, 60);
  await app.tap({ text: 'Pay' });
  await app.tap({ text: 'Pay' });
  // The first one went away by itself. The app has not removed anything.
  await assert.rejects(app.expect({ notVisible: { text: 'Could not pay' } }), refused('matches', /Could not pay/));
});

test('The same toast counts also after a visit to another page', async () => {
  // While the first one is still there, the test goes to the list, comes back and pays again.
  const cart = ['Cart', 'Pear', 'Total 3'], list = ['Orders', 'Nothing yet', 'Help', 'Profile'];
  class Again extends Toasting {
    taps = 0;
    override async snapshot() {
      const texts = this.taps === 2 ? list : cart;
      return { revision: this.taps, settled: true, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes: [node({ name: 'Pay', text: 'Pay' }), ...texts.map((text, i) => node({ id: `n${i + 2}`, role: 'text', text })), ...(this.taps === 1 ? [node({ id: 'toast1:0', role: 'text', text: 'Could not pay', toast: true })] : [])] };
    }
    override async press(id: string) { this.taps++; return this.taps === 2 ? { kind: 'yes' as const } : super.press(id); }
  }
  const app = new App(new Again([]), {}, 60);
  for (let i = 0; i < 3; i++) await app.tap({ text: 'Pay' });
  await assert.rejects(app.expect({ notVisible: { text: 'Could not pay' } }), refused('matches', /Could not pay/));
});

test('A longer toast with the words is told, also when it is gone again', async () => {
  const { app } = await paid();
  await app.expect({ notVisible: { text: 'again' } });
  app.finish(false);
  assert.ok(app.notes.some((n) => /again.*Try again/.test(n)), app.notes.join());
});

test('A toast that names what was removed does not bring it back', async () => {
  const button = node({ name: 'Pay', text: 'Pay' }), driver = new Toasting([button, node({ id: 'n2', role: 'text', text: 'Could not pay' })], [button]), app = new App(driver, {}, 60);
  await app.tap({ text: 'Pay' });
  await app.expect({ notVisible: { text: 'Could not pay' } });
});

test('A toast that says only the words names nothing that was removed', async () => {
  // The error was a line of the page before. That line is gone, and the same error comes up as a toast, also after a visit to another page.
  class Moved extends Toasting {
    taps = 0; pages: string[][] = []; says = '';
    override async snapshot() { return { revision: this.taps, settled: true, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes: [node({ name: 'Pay', text: 'Pay' }), ...this.pages[this.taps]!.map((text, i) => node({ id: `n${i + 2}`, role: 'text', text }))] }; }
    override async press() { if (++this.taps === this.pages.length - 1) this.told.push({ at: 0, source: 'app', level: 'info', message: this.says, toast: 'fresh', usual: true }); return { kind: 'yes' as const }; }
  }
  const cart = ['Cart', 'Total 3', 'Help'], full = [...cart, 'Sign in first'], list = ['Orders', 'Nothing yet', 'Profile'];
  // A full stop says nothing about it either, and neither does a picture. Other words may, and so may a trash can or a tick.
  for (const [says, right] of [['Sign in first', false], ['Sign in first.', false], ['SIGN IN FIRST!', false], ['⚠️ Sign in first', false], ['❌ Sign in first', false], ['Sign in first ×', false], ['Sign in first / Removed', true], ['🗑️ Sign in first', 'gone'], ['✓ Sign in first', 'gone']] as const) for (const pages of [[full, cart], [full, list, cart, cart]]) {
    const driver = new Moved([]), app = new App(driver, {}, 60);
    Object.assign(driver, { pages, says });
    for (let i = 1; i < pages.length; i++) await app.tap({ text: 'Pay' });
    const passed = await app.expect({ notVisible: { text: 'Sign in first' } }).then(() => true, (e) => { assert.ok(refused('matches', /sign in first/i)(e), String(e)); return false; });
    // Without a line that went away in the last tap, any toast counts that has the words alone.
    assert.equal(passed, right === 'gone' ? pages.length === 2 : right, JSON.stringify([says, pages.length]));
  }
});

test('A secret in a toast is hidden', async () => {
  const { app } = await paid(['again']);
  await assert.rejects(app.expect({ notVisible: { text: 'Try again' } }), (e) => e instanceof StepFailure && e.message.includes(say().engine.inToast(`Try ${say().hidden}`)));
});

test('What is behind a dialog is not called gone, and not called missing without a word', async () => {
  const { app, driver } = await paid();
  driver.unread = true;
  await assert.rejects(app.expect({ visible: { text: 'Order complete' } }), refused('exists', new RegExp(say().engine.behind.slice(0, 12))));
  await app.expect({ notVisible: { text: 'Order complete' } });
  assert.equal(app.proven, 0);
  assert.ok(app.notes.some((n) => n.startsWith(say().engine.behindGone('"Order complete"').slice(0, 12))));
});

test('Passes on each toast once, looks often while one is up, and says once that a device does not tell of its windows', async () => {
  const driver = new AndroidDriver(), asked: number[] = [], screen = { revision: 1, settled: true, width: 100, height: 200, nodes: [], unread: [], gone: false, toast: true, blind: true };
  let toasts = [{ texts: ['Saved', 'Undo'], before: false }, { texts: ['Hello'], before: true }];
  Object.assign(driver, { agent: { call: async (method: string, p: { timeoutMs: number; spare: number }) => { if (method === 'waitForChange') { asked.push(p.timeoutMs); return { changed: false }; } const s = { ...screen, toasts }; toasts = []; return s; } } });
  await driver.snapshot();
  await driver.snapshot();
  assert.deepEqual(driver.events().map((e) => [e.message, e.toast]), [['Saved\nUndo', 'fresh'], ['Hello', 'before'], [say().driver.blind, undefined]]);
  await driver.waitForChange(1, 5_000);
  screen.toast = false;
  await driver.snapshot();
  await driver.waitForChange(1, 5_000);
  assert.ok(asked[0]! < 1_000 && asked[1] === 5_000);
});

/** A phone whose keyboard covers what is below 500. */
class Covered extends FakeDriver {
  keyboard = true;
  asked = 0;
  answer: 'closed' | 'stays' | 'left' = 'closed';
  /** It comes up again at once. */
  again = false;
  /** How far a scroll moves the button. */
  slack = 0;
  override async snapshot(settleMs = 0) { const s = await super.snapshot(settleMs); return { ...s, viewport: { ...s.viewport, height: this.keyboard ? 500 : 800 } }; }
  override async inspect(nodes: string[]): Promise<Inspection[]> { return nodes.map((id) => (this.keyboard && this.screens[0]!.find((n) => n.id === id)!.bounds.y >= 500 ? { covered: 'yes', by: say().cause.keyboard(''), keyboard: true } : { covered: 'no' })); }
  override async reveal(id: string) { await super.reveal(id); this.screens[0] = this.screens[0]!.map((n) => ({ ...n, bounds: { ...n.bounds, y: n.bounds.y - this.slack } })); this.slack = 0; }
  override async perform(i: Input): Promise<Outcome> { return this.keyboard && i.kind === 'key' && i.key === 'back' ? { kind: 'blocked', by: say().cause.keyboard('') } : super.perform(i); }
  async closeKeyboard(id?: string) {
    if (!this.keyboard || (id !== undefined && this.screens[0]!.find((n) => n.id === id)!.bounds.y < 500)) return 'none' as const;
    this.asked++;
    if (this.answer === 'closed') this.keyboard = this.again;
    return this.answer;
  }
}
const low = () => node({ name: 'Pay', text: 'Pay', bounds: { x: 0, y: 600, width: 100, height: 40 } });
const covered = (over: Partial<Covered> = {}) => { const driver = Object.assign(new Covered([low()]), over); return { driver, app: new App(driver, {}, 200) }; };

test('Closes the keyboard only when scrolling does not bring up what is under it', async () => {
  const { driver, app } = covered(), words = { text: 'Pay' };
  await app.tap(words);
  assert.deepEqual([driver.pressed, driver.asked, app.closed], [['n1'], 1, [say().run.keyboardClosed]]);
  const scrolls = covered({ slack: 300 });
  await scrolls.app.tap(words);
  assert.deepEqual([scrolls.driver.pressed, scrolls.driver.asked, scrolls.app.closed], [['n1'], 0, []]);
  const looks = covered();
  await looks.app.expect({ visible: words });
  assert.deepEqual([looks.driver.asked, looks.app.proven], [1, 1]);
});

test('What only the keyboard hides is not gone', async () => {
  for (const again of [false, true]) await assert.rejects(covered({ again }).app.expect({ notVisible: { text: 'Pay' } }), refused('matches'));
});

test('Closes the keyboard once, and says why the element is still under it', async () => {
  for (const [over, why, asked] of [[{ again: true }, 'closed', 1], [{ answer: 'stays' }, 'stays', 1], [{ answer: 'left' }, 'left', 1]] as const) {
    const { driver, app } = covered(over);
    await assert.rejects(app.tap({ text: 'Pay' }), (e) => refused('in-view')(e) && (e as Error).message.includes(say().engine.keyboard[why]));
    assert.deepEqual([driver.pressed, driver.asked], [[], asked]);
  }
});

test('Back closes the keyboard first, and is not sent again if the app has taken it', async () => {
  const keys = (d: Covered) => d.inputs.map((i) => i.kind === 'key' && i.key);
  for (const [over, sent, told, notes] of [[{}, ['back'], 1, []], [{ keyboard: false }, ['back'], 0, []], [{ answer: 'left' }, [], 0, []]] as const) {
    const { driver, app } = covered(over);
    await app.press('back');
    assert.deepEqual([keys(driver), app.closed.length, app.notes], [sent, told, notes]);
  }
  const { driver, app } = covered();
  await app.press('enter');
  assert.equal(driver.asked, 0);
});

test('Back fails when the keyboard has kept the key from the app', async () => {
  const sent = (d: Covered) => d.inputs.length, kept = refused('receives-touch', new RegExp(say().engine.keyboard.keeps));
  // The app brings it up again at once, or it does not close at all.
  for (const over of [{ again: true }, { answer: 'stays' }] as const) {
    const { driver, app } = covered(over);
    await assert.rejects(app.press('back'), kept);
    assert.deepEqual([sent(driver), driver.asked], [0, 1]);
  }
  // It goes down a little later, as on a slow phone.
  const slow = covered({ answer: 'stays' });
  setTimeout(() => { slow.driver.keyboard = false; }, 80);
  await slow.app.press('back');
  assert.deepEqual([sent(slow.driver), slow.driver.asked, slow.app.notes], [1, 1, []]);
  // Another screen is there, so the app may have taken the first key itself.
  const gone = covered({ answer: 'stays' }), close = gone.driver.closeKeyboard.bind(gone.driver);
  gone.driver.closeKeyboard = async () => { gone.driver.screens[0] = [node({ name: 'Orders', text: 'Orders' })]; return close(); };
  await gone.app.press('back');
  assert.deepEqual([sent(gone.driver), gone.app.notes], [0, [say().engine.keyboard.stays]]);
  // So it may have if there was a toast, such as "Press back again to quit".
  const told = covered({ answer: 'stays' });
  told.driver.events = () => (told.driver.asked ? [{ at: 0, source: 'app', level: 'info', message: 'Press back again to quit', toast: 'fresh', usual: true }] : []) as never[];
  await told.app.press('back');
  assert.deepEqual([sent(told.driver), told.app.notes], [0, [say().engine.keyboard.stays]]);
});

/** A phone on which a tap and a look at what covers a text take a while. The app takes a check mark back a moment after the tap. */
class Slow extends FakeDriver {
  tapped = Infinity;
  readonly takes: { press: number; look: number }; readonly back: number;
  constructor(takes: { press: number; look: number }, back: number) { super([]); this.takes = takes; this.back = back; }
  override async snapshot() { const since = Date.now() - this.tapped; return { revision: since >= this.back ? 2 : since >= 0 ? 1 : 0, settled: false, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes: [node({ role: 'checkbox', name: 'Gift wrap', text: 'Gift wrap', checked: since >= 0 && since < this.back })] }; }
  override async waitForChange(_since: number, ms: number) { await wait(ms); return 'timeout' as const; }
  override async press(id: string) { this.tapped = Date.now() + this.takes.press; await wait(this.takes.press); return super.press(id); }
  override async inspect(ids: string[]) { await wait(this.takes.look); return super.inspect(ids); }
}
const wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });

test('Notices that the app takes a check mark back also when the phone is slow', async () => {
  const box = { text: 'Gift wrap' };
  for (const [takes, back, right] of [[{ press: 0, look: 600 }, 300, false], [{ press: 400, look: 0 }, 300, false], [{ press: 400, look: 600 }, Infinity, true]] as const) {
    const app = new App(new Slow(takes, back), {}, 1_500);
    await app.tap(box);
    const passed = await app.expect({ visible: box, checked: true }).then(() => true, (e) => { assert.ok(e instanceof StepFailure && e.condition === 'matches', String(e)); return false; });
    assert.equal(passed, right, JSON.stringify([takes, back]));
  }
});

/** A quiz that goes on by itself. It takes the answer away first and brings up the next question a moment later. */
class Quiz extends Slow {
  readonly next: number;
  constructor(look: number, back: number, next: number) { super({ press: 0, look }, back); this.next = next; }
  override async snapshot() {
    const s = await super.snapshot(), on = Date.now() - this.tapped >= this.next;
    return { ...s, revision: s.revision + (on ? 1 : 0), nodes: [...s.nodes, node({ id: 'q', role: 'text', name: undefined, text: on ? 'Do you like dogs?' : 'Do you like cats?' })] };
  }
}

test('The next question is no answer taken back, also when the phone is slow', async () => {
  const box = { text: 'Gift wrap' }, never = Infinity;
  // look: how long a look at the box takes. If that is longer than the time the app gets for its text, there is only one look in it.
  for (const [look, back, next, right] of [[0, 300, 360, true], [600, 500, 700, true], [600, 500, never, false], [0, 300, 1_300, false]] as const) {
    const app = new App(new Quiz(look, back, next), {}, 3_000);
    await app.tap(box);
    const passed = await app.expect({ visible: box, checked: true }).then(() => true, (e) => { assert.ok(e instanceof StepFailure && e.message.includes(say().engine.turnedBack), String(e)); return false; });
    assert.equal(passed, right, JSON.stringify([look, back, next]));
    assert.equal(app.notes.includes(say().engine.movedOn(`text="Gift wrap"`)), right, app.notes.join());
  }
});

test('A toast that goes away by itself is no sign that the app has moved on', async () => {
  // It is there from the tap before, and is over soon after the app has taken the check mark back.
  class Over extends Slow { override async snapshot() { const s = await super.snapshot(); return { ...s, nodes: [...s.nodes, ...(Date.now() - this.tapped < 500 || this.tapped === Infinity ? [node({ id: 'toast1:0', role: 'text', name: undefined, text: 'Order saved', toast: true })] : [])] }; } }
  const box = { text: 'Gift wrap' }, app = new App(new Over({ press: 0, look: 0 }, 300), {}, 1_500);
  await app.tap(box);
  await assert.rejects(app.expect({ visible: box, checked: true }), (e) => e instanceof StepFailure && e.message.includes(say().engine.turnedBack));
});

/** A list that gets one more row after a tap. A moment later, that row is not on the screen any more. more: the list can be scrolled then. */
class Rows extends FakeDriver {
  tapped = Infinity; typed = '';
  readonly row: string; readonly more: boolean;
  constructor(row: string, more: boolean) { super([]); this.row = row; this.more = more; }
  override async snapshot() {
    const since = Date.now() - this.tapped, there = since >= 0 && since < 400, text = (id: string, parent: string, words: string) => [node({ id, parent, role: 'other' }), node({ id: `${id}t`, parent: id, role: 'text', text: words })];
    return { revision: since < 0 ? (this.typed ? 1 : 0) : there ? 2 : 3, settled: true, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes: [
      node({ id: 'f', role: 'textbox', name: 'Comment', editable: true, value: this.typed }), node({ id: 'b', text: 'Post', name: 'Post' }), node({ id: 'l', role: 'list', ...(this.more && !there && { more: true }) }),
      ...text('r1', 'l', 'First'), ...text('r2', 'l', 'Second'), ...(there ? text('r3', 'l', this.row) : [])] };
  }
  override async waitForChange(_since: number, ms: number) { await wait(Math.min(ms, 50)); return 'timeout' as const; }
  override async press(id: string) { if (id === 'b') this.tapped = Date.now(); return super.press(id); }
  override async perform(i: Input) { if (i.kind === 'text') this.typed = i.text; return super.perform(i); }
}

test('A row that may only be out of view in a list is not called lost', async () => {
  for (const more of [false, true]) {
    const app = new App(new Rows('Milk tea', more), {}, 1_000);
    await app.open();
    await app.type({ role: 'textbox' }, 'Milk tea');
    await app.tap({ text: 'Post' });
    await app.expect({ visible: { text: 'Milk tea' } });
    const check = app.expect({ notVisible: { text: 'Error' } }), lost = say().engine.notKept(`text="Milk tea"`);
    if (more) await check; else await assert.rejects(check, (e) => e instanceof StepFailure && e.message.includes(lost));
    app.finish(!more);
    assert.equal(app.notes.some((n) => n.includes('지켜보는 동안 사라짐')), more, app.notes.join());
  }
});

test('An error in a list is only told when it has gone away and not when it may be out of view', async () => {
  for (const more of [false, true]) {
    const app = new App(new Rows('Connection failed', more), {}, 1_000);
    await app.open();
    await app.tap({ text: 'Post' });
    await app.expect({ visible: { text: 'First' } });
    await app.expect({ notVisible: { text: 'Error' } });
    app.finish();
    assert.deepEqual(app.tasks.filter((t) => t.for === 'app').length, more ? 0 : 1, app.notes.join());
  }
});
