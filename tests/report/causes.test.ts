import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import type { Condition } from '../../src/core/engine.ts';
import type { RunEvent, RunResult, StepResult } from '../../src/core/run.ts';
import type { Snapshot, UiNode } from '../../src/core/types.ts';
import { say, setLanguage } from '../../src/i18n/index.ts';
import { collect, elsewhere, hiding, type Ran } from '../../src/report/data.ts';
import { explain } from '../../src/report/explain.ts';
import { page } from '../../src/report/html.ts';
import { junit } from '../../src/report/junit.ts';
import { closes } from '../../src/report/window.ts';
import { finished, MARKS, type Words } from '../../src/report/words.ts';
import { CWD, hides, png, ran, renamed, run } from './sample.ts';

afterEach(() => { setLanguage('option', undefined); });
const SEND = 'Send this file to a developer.';
const show = (w: Words) => w.text.replace(MARKS, '');
const told = (all: Ran[], i = 0, over: Parameters<typeof run>[1] = {}) => {
  const t = explain(collect(run(all, over), hiding(all)).tests[i]!);
  return { headline: show(t.headline), ask: show(t.ask), answers: Object.fromEntries(t.answers.map(([a, ...b]) => [show(a), b.flat().map((w) => show(w!)).join(' | ')])), facts: t.facts.map(show), brief: show(t.brief), commands: t.commands.map((c) => c.map(show)), timeout: t.timeout, boxes: t.boxes };
};
const html = (all: Ran[], over: Parameters<typeof run>[1] = {}) => { const redact = hiding(all); return finished(page(collect(run(all, over), redact)), redact)!; };
const text = (code: string) => code.slice(code.indexOf('<body')).replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const forPeople = (code: string) => text(code.replace(/<details class="dev">[\s\S]*?<\/details>/g, ''));
const cards = (code: string) => code.match(/<article/g)?.length ?? 0;

/** What the engine says when a step stopped, in the words of the engine. */
const stop = (what: string, condition: Condition, ...lines: string[]): Partial<StepResult> => {
  const m = say().engine, meaning = say().condition[condition], detail = lines.join('\n  ');
  return { ms: 1_500, error: `${m.failure(what, meaning, detail)}\n  ${m.waited('1.5', m.spent(meaning, '1.5'))}`, stop: { why: 'app', condition, detail } };
};
const seen = (words: string, ...lines: string[]) => stop(say().engine.check(`text="${words}"`), 'exists', say().engine.lookingFor(`text="${words}"`), ...lines);
const check = (words: string) => say().step.check(words, '');
const error = (message: string, more: Partial<RunEvent> = {}): RunEvent => ({ at: 0, source: 'network', level: 'error', message, late: true, ...more });
const node = (id: string, more: Partial<UiNode>): UiNode => ({ id, role: 'text', bounds: { x: 0, y: 0, width: 50, height: 20 }, visible: true, enabled: true, editable: false, secure: false, ...more });
const screen = (...nodes: UiNode[]): Snapshot => ({ revision: 1, settled: true, viewport: { x: 0, y: 0, width: 1280, height: 800 }, nodes });
/** The conclusion when a window covers [Pay]. The first of the words are a text in it, the others are its buttons. One without a text is a picture with a name. The window also covers the other element called "under". */
const covered = ([title = '', ...buttons]: (string | Partial<UiNode>)[], code = false, listed: string[] = [], ...others: UiNode[]) => {
  const m = say().engine, inside = buttons.map((b, i) => node(`b${i}`, { role: 'button', parent: 'w', ...(typeof b === 'string' ? { name: b, text: b, own: b, line: b } : { ...b, ...(b.text !== undefined && { own: b.text, line: b.text }) }) }));
  const all = screen(node('p', { role: 'button', name: 'Pay', text: 'Pay', own: 'Pay', line: 'Pay' }), node('w', { float: 'fixed', role: 'other', text: [title, ...inside.map((b) => b.text ?? '')].join(' '), covers: ['p', 'under'] }), node('t', { parent: 'w', text: title as string, own: title as string, line: title as string }), ...inside, ...others);
  const t = after(stop(m.tap('text="Pay"'), 'receives-touch', 'button id="pay" name="Pay" (24,135 64x40)', m.inTheWay(`"${title as string}" <div class="bar">`), ...listed), { screen: all }, 'Tap Pay');
  return told([{ ...t, steps: t.steps.map((s) => ({ ...s, code })) }]);
};
/** A test that opens the app, taps Save and then stops. */
const after = (failed: Partial<StepResult>, more: Partial<RunResult> = {}, title = check('Saved')) => ran('save', ['Open the app', say().step.tap('Save'), title], [{ ms: 800 }, {}, failed], more);

test('A browser that hangs is a problem of the computer, so nobody is sent to look at the app', () => {
  const t = told([ran('pay', ['Open the app'], [{ error: say().driver.noStart, stop: { why: 'environment' } }], { status: 'blocked' })]);
  assert.equal(t.headline, 'The browser did not start, so nothing was checked.');
  assert.match(t.ask, /^See whether the browser opens on this computer at all\./);
  assert.match(told([ran('pay', ['Open the app'], [{ error: say().driver.unreachable('http://localhost:3000/', 'ECONNREFUSED'), stop: { why: 'environment' } }], { status: 'blocked' })]).ask, /^Check that the app is running/);
});
test('A missing password is one thing to do, with the command to type, however many tests need it', () => {
  const { flow } = say(), at = (name: string, why: string) => ({ file: join(CWD, 'tests', name), error: `${join(CWD, 'tests', 'login.yaml')}:4: ${why}` });
  const skipped = [at('a.yaml', flow.noEnv('SHOP_PASSWORD')), at('b.yaml', flow.emptyEnv('SHOP_PASSWORD')), at('c.yaml', flow.noEnv('SHOP_PASSWORD'))], t = told([], 0, { skipped });
  assert.equal(t.headline, 'This test needs a value in the environment variable SHOP_PASSWORD, and there is none.');
  assert.equal(t.ask, 'Set it in the terminal, and run the test again in the same terminal.');
  assert.ok(t.commands.length >= 2);
  for (const [, command] of t.commands) assert.match(command!, /SHOP_PASSWORD/);
  assert.equal(cards(html([], { skipped })), 1);
  assert.match(forPeople(html([], { skipped })), /The same thing stopped 3 tests/);
  assert.doesNotMatch(forPeople(html([], { skipped })), /Correct the file/);
  // Another variable is another thing to do.
  assert.equal(cards(html([], { skipped: [...skipped, at('d.yaml', flow.noEnv('ADMIN_PASSWORD'))] })), 2);
});

test('The same mistake in a file that several tests use is shown once', () => {
  const wrong = (name: string) => ({ file: join(CWD, 'tests', name), error: `${join(CWD, 'tests', 'login.yaml')}:7: There is no "click" command.` });
  assert.equal(cards(html([], { skipped: [wrong('a.yaml'), wrong('b.yaml')] })), 1);
});

test('When the login did not work, says where the values are, and how many tests passed with the same ones', () => {
  const file = join(CWD, 'tests', 'login.yaml'), typed = (t: Ran) => { for (const [i, line] of [[1, 3], [2, 4]] as const) Object.assign(t.steps[i]!, { file, line, typed: i === 1 ? { text: 'kim@example.com' } : { env: 'SHOP_PASSWORD' } }); for (const [i, s] of t.result.steps.entries()) Object.assign(s, { file: t.steps[i]!.file, line: t.steps[i]!.line }); return t; };
  const titles = ['Open the app', 'Type into Email', 'Type into Password', 'Tap Log in', check('Products')];
  const bad = typed(ran('bad', titles, [{}, {}, {}, {}, seen('Products', say().engine.appeared('"Wrong email or password"', ''))])), good = (name: string) => typed(ran(name, titles)), alone = told([bad]);
  assert.equal(alone.ask, 'Type values that you know into "Email" and "Password" in the app by hand. Does it work?');
  assert.deepEqual(alone.answers, { Yes: 'Correct the values in the test and run it again: line 3 of tests/login.yaml, line 4 (environment variable SHOP_PASSWORD).', 'No, or not sure': SEND });
  // People look for the name on the screen, not for the ID that the test was written with.
  const named = typed(ran('bad', titles, [{}, { into: 'E-mail address' }, { into: 'Your password' }, {}, bad.result.steps[4]!]));
  assert.match(told([named]).ask, /into "E-mail address" and "Your password" in the app/);
  assert.match(told([bad, good('a')]).ask, /^Another test in this run passed with the same values from tests\/login\.yaml\. Type values that you know/);
  assert.match(told([bad, good('a'), good('b'), good('c')]).ask, /^3 other tests in this run passed with the same values/);
});

/** A test that uses the steps of login.yaml and then looks for something. came: what the engine says about the screen after the login. */
const login = (name: string, came: string, wanted = 'Products', more: Partial<RunResult> = {}, line = 5) => {
  const file = join(CWD, 'tests', 'login.yaml'), t = ran(name, ['Open the app', 'Type into Email', 'Type into Password', 'Tap Log in', check(wanted)], [{}, {}, {}, {}, seen(wanted, came)], { picture: png(1280, 720), ...more });
  for (const [i, at, typed] of [[1, 3, { text: 'kim@example.com' }], [2, 4, { env: 'SHOP_PASSWORD' }], [3, line, undefined]] as const) { Object.assign(t.steps[i]!, { file, line: at, typed }); Object.assign(t.result.steps[i]!, { file, line: at }); }
  return t;
};
const wrong = say().engine.appeared('"Wrong email or password"', '');

test('Tests that stopped after the same login for the same reason are one thing to look at, with everything about each of them', () => {
  const all = [login('order', wrong), login('cart', wrong), login('profile', wrong)], file = html(all), people = forPeople(file);
  assert.equal(cards(file), 1);
  assert.match(people, /3 tests: 3 failed/);
  assert.match(people, /The same thing stopped 3 tests/);
  assert.match(people, /npx mimicproof test tests\/order\.yaml tests\/cart\.yaml tests\/profile\.yaml/);
  for (const t of ['order', 'cart', 'profile']) assert.match(people, new RegExp(`${t} line 8 of tests/${t}\\.yaml`));
  // Every test has its own picture and its own part for developers.
  assert.equal(file.match(/<img /g)?.length, 3);
  assert.equal(new Set(file.match(/id="screen-[\d-]+"/g)).size, 3);
  assert.equal(file.match(/<details class="dev">/g)?.length, 3);
  assert.equal(junit(collect(run(all), hiding(all))).match(/<failure /g)?.length, 3);
  // For how long a message was there is never quite the same.
  const flash = (sec: string) => say().engine.flashed(say().engine.forSeconds('Wrong password', sec), '');
  assert.equal(cards(html([login('a', flash('3.0')), login('b', flash('3.1'))])), 1);
});

test('Whatever may be another bug is not put together with the others', () => {
  const m = say().engine, tries = (n: number) => m.appeared(`"Wrong password, ${n} tries left"`, ''), two = (a: Ran, b: Ran) => cards(html([a, b]));
  assert.equal(two(login('a', tries(4)), login('b', tries(3))), 2);
  assert.equal(two(login('a', wrong), login('b', wrong, 'Products', {}, 6)), 2);
  assert.equal(two(login('a', wrong), login('b', wrong, 'Products', { events: [error('POST http://localhost:3000/api/login: HTTP 500', { status: 500 })] })), 2);
  assert.equal(two(login('a', wrong), { ...login('b', wrong), app: 'admin' }), 2);
  assert.equal(two(login('a', wrong), { ...login('b', wrong), platform: 'android' }), 2);
  // The engine does not tell all that came up, or nothing has.
  assert.equal(two(login('a', m.appeared('"A", "B", "C", "D", "E"', m.more(2))), login('b', m.appeared('"A", "B", "C", "D", "E"', m.more(2)))), 2);
  assert.equal(two(login('a', ''), login('b', '')), 2);
  // Nobody knows what a test in TypeScript did last.
  const code = (t: Ran) => ({ ...t, steps: t.steps.map((s) => ({ ...s, code: true })) });
  assert.equal(two(code(login('a', wrong)), code(login('b', wrong))), 2);
});

test('Tests that look for something else after the same login are shown apart, with links to one another', () => {
  const file = html([login('order', wrong), login('cart', wrong, 'Your cart'), login('basket', wrong, 'Your cart'), login('other', say().engine.appeared('"Welcome"', ''))]), [, order = '', cart = '', other = ''] = file.split('<article');
  assert.equal(cards(file), 3);
  assert.match(text(`<body${order}`), /In 2 other tests, tapping the same button \(line 5 of tests\/login\.yaml\) made the same text come up: cart ?, basket/);
  assert.match(order, /<a href="#test-2">cart<\/a>, <a href="#test-2">basket<\/a>/);
  assert.match(text(`<body${cart}`), /In 1 other test, tapping the same button \(line 5 of tests\/login\.yaml\) made the same text come up: order/);
  assert.doesNotMatch(other, /other test/);
});

test('When the check may have to change, the places in all of the tests are told', () => {
  const pay = (name: string) => { const t = after(seen('Paid', say().engine.appeared('"Thank you"', '')), {}, check('Paid')), file = join(CWD, 'tests', 'pay.yaml'); t.name = name; t.file = join(CWD, 'tests', `${name}.yaml`); for (const all of [t.steps, t.result.steps]) for (const [i, s] of all.entries()) s.file = i === 1 ? file : t.file; return t; };
  const people = forPeople(html([pay('a'), pay('b')]));
  assert.match(people, /Update the test: line 6 of tests\/a\.yaml, line 6 of tests\/b\.yaml\./);
  assert.match(people, /The same thing stopped 2 tests/);
});

test('Secrets are hidden before the reasons are compared', () => {
  const said = (who: string) => login(who, say().engine.appeared(`"No account for ${who}-s3cret"`, ''), 'Products', { redact: hides('kim-s3cret', 'lee-s3cret') }), file = html([said('kim'), said('lee')]);
  assert.doesNotMatch(file, /s3cret/);
  assert.equal(cards(file), 1);
});

test('Tells developers what the app was opened with and what was typed, but no secret', () => {
  const t = ran('order', ['Open the app', 'Type into Password', 'Type into Name', 'Tap Pay'], [{}, {}, {}, renamed], { params: { bug: 'crash', item: 'red apple', key: 'k-123456', note: 'hunter2' }, redact: hides('hunter2', 's3cret') }, { address: 'http://kim:s3cret@localhost:3000/shop?lang=de#top' });
  t.steps[1]!.typed = { env: 'SHOP_PASSWORD' }; t.steps[1]!.secret = 'hunter2'; t.steps[2]!.typed = { text: 'Kim Lee' };
  const file = html([t]), dev = text(`<body${file.slice(file.indexOf('<details class="dev">'))}`);
  assert.match(dev, /http:\/\/localhost:3000\/shop\?lang=\(hidden value\)&bug=crash&item=red%20apple&key=\(hidden value\)&note=\(hidden value\)/);
  assert.match(dev, /Type into Password ← environment variable SHOP_PASSWORD/);
  assert.match(dev, /Type into Name ← Kim Lee/);
  assert.doesNotMatch(file, /hunter2|s3cret|k-123456|lang=de|kim:/);
  assert.doesNotMatch(forPeople(file), /Kim Lee|bug=crash/);
});

test('An error of the server or of the app after the last action is the reason, and goes to a developer', () => {
  const idle = seen('Saved', say().engine.lastTapped('button name="Save" (24,135 64x40)')), post = error('POST http://localhost:3000/api/save?x=1: HTTP 500'.replace('?x=1', ''), { status: 500 });
  const server = told([after(idle, { events: [post] })]);
  assert.equal(server.headline, '"Saved" was not on the screen. After "Save" (button) was tapped, the text on the screen is now the same as before. The server answered with an error (500): POST /api/save.');
  assert.deepEqual([server.ask, server.answers, server.brief], [SEND, {}, 'Server error 500']);
  const thrown = told([after(idle, { events: [error(say().driver.exception('total is undefined'), { source: 'app', thrown: true })] })]);
  assert.match(thrown.headline, /The app reported an error: "total is undefined"\.$/);
  assert.deepEqual([thrown.ask, thrown.brief], [SEND, 'Error in the app']);
  const whole = told([after(seen('Saved'), { events: [error('GET http://localhost:3000/: HTTP 500', { status: 500, page: true })] })]);
  assert.match(whole.headline, /The app's server answered with an error \(500\) instead of the page\.$/);
});

test('If the last tap opened a new window, asks about that, and not to tap the link by hand', () => {
  const m = say().engine, opened = m.newWindow('link name="Terms" (8,87 70x21)'), own = 'Tapping "Terms" (link) opened a new window. What is in a new window cannot be handled yet.', skip = 'Take this step out of the test: ';
  const t = told([after(seen('Saved', opened))]);
  // The window may well be right although the app has a bug: "Saved" should have come up on the first screen.
  const where = 'Is "Saved" in the new window, or does it only come up once something is done in there?';
  assert.deepEqual([t.headline, t.ask], [`"Saved" was not on the screen. ${own}`, where]);
  assert.ok(t.answers.Yes!.startsWith(skip), t.answers.Yes);
  assert.equal(t.answers['No, or not sure'], SEND);
  // A clock on the first screen is not what the app has to say.
  assert.equal(told([after(seen('Saved', m.counted('"12:01"', ''), opened))]).ask, where);
  // What came up on the first screen is asked about as always, and the window is only told.
  const news = told([after(seen('Saved', m.appeared('"Please allow pop-ups"', ''), opened))]);
  assert.equal(news.headline, `"Saved" was not on the screen. After the last tap, this came up: "Please allow pop-ups". ${own}`);
  assert.equal(news.ask, 'Should "Please allow pop-ups" come up at this point?');
  const went = told([after(seen('Saved', m.flashed('"Could not open it" (1.2s)', ''), opened))]);
  assert.ok(went.headline.endsWith(own) && went.headline.includes('Could not open it') && !went.ask.includes('window'), went.headline);
  const value = told([after(stop(m.check('id="n"'), 'matches', m.differs(m.text, '"3"', '"1"'), opened), {}, check('n'))]);
  assert.ok(value.headline.endsWith(own) && !value.ask.includes('window'), value.headline);
  // Nothing at all has happened.
  const nothing = told([after(seen('Saved', m.lastTapped('link name="Terms" (8,87 70x21)')))]);
  assert.ok(!/new window/.test(JSON.stringify(nothing)) && nothing.ask.startsWith('Tap "Terms" (link) by hand.'), nothing.ask);
  // An error of the server is still the reason.
  assert.equal(told([after(seen('Saved', opened), { events: [error('POST http://localhost:3000/api/save: HTTP 500', { status: 500 })] })]).ask, SEND);
});

test('What came up after the last tap and went away again is in the headline, with what is there now', () => {
  const gone = 'Text that came up after the last tap and went away again: "Could not save" (3.0s)', now = 'Text that appeared after the last tap: "Save again"', post = error('POST http://localhost:3000/api/save: HTTP 500', { status: 500 });
  const t = told([after(seen('Saved', gone))]);
  assert.equal(t.headline, '"Saved" was not on the screen. After the last tap, "Could not save" (3.0s) came up and went away again.');
  assert.equal(t.ask, 'Is it right that "Could not save" came up at this point, and not "Saved"?');
  assert.deepEqual(t.answers, { Yes: 'Update the test: line 6 of tests/save.yaml. A message that goes away has to be checked right after the tap.', 'No, or not sure': SEND });
  assert.doesNotMatch(t.facts.join('\n'), /went away/);
  const both = told([after(seen('Saved', gone, now))]);
  assert.equal(both.headline, '"Saved" was not on the screen. After the last tap, "Could not save" (3.0s) came up and went away again, and now there is "Save again".');
  assert.equal(both.ask, 'Is it right that "Could not save", "Save again" came up at this point, and not "Saved"?');
  // An error of the server still goes to a developer.
  const server = told([after(seen('Saved', gone), { events: [post] })]);
  assert.match(server.headline, /went away again\. The server answered with an error \(500\): POST \/api\/save\.$/);
  assert.deepEqual([server.ask, server.answers], [SEND, {}]);
  // Another page may have opened. That is too much to name, and the message may have come before it.
  const page = told([after(seen('Saved', gone, 'Text that appeared after the last tap: "Orders", "Today", "Apple", "Pear"'))]);
  assert.match(page.headline, /"Could not save" \(3\.0s\) came up and went away again\.$/);
  assert.match(page.ask, /under another name/);
  assert.match(page.facts.join('\n'), /"Orders", "Today", "Apple", "Pear"/);
  // A number that did not go up, and a value that is not the right one.
  const m = say().engine, value = told([after(stop(m.check('id="total"'), 'matches', m.differs(m.text, '"3"', '"2"'), gone.replace('Could not save', 'Out of stock')))]);
  assert.equal(value.headline, 'Expected "3", but the screen shows "2". After the last tap, "Out of stock" (3.0s) came up and went away again.');
});

test('When the text that a test looks for has gone away already, asks whether that is right before it says where to put the step', () => {
  const late = told([after(seen('Saved', '"Saved" came up after the tap, but went away after 1.5s, before this step'))]);
  assert.equal(late.headline, '"Saved" was not on the screen. It came up after the tap, but went away after 1.5s, before this step.');
  // The app may also have taken it back, as with a new row that could not be saved. Then the test would pass if it looked earlier.
  const asks = 'Is it right that "Saved" comes up for a moment and goes away again?', readable = 'Try it by hand. If it goes away too soon for a person as well, send this file to a developer. If not, run the test again, and send the file if it fails again.', move = 'Move this step to right after the tap: line 7 of tests/save.yaml.';
  // It stands right after the tap already.
  assert.deepEqual([late.ask, late.answers], [asks, { Yes: readable, 'No, or not sure': SEND }]);
  const apart = (...lines: string[]) => told([ran('save', ['Open the app', say().step.tap('Save'), say().step.checkGone('Sold out'), check('Saved')], [{}, {}, {}, seen('Saved', '"Saved" came up after the tap, but went away after 1.5s, before this step', ...lines)])]);
  assert.deepEqual([apart().headline, apart().ask, apart().answers], [late.headline, asks, { Yes: move, 'No, or not sure': SEND }]);
  const between = ran('add', ['Open the app', say().step.tap('Add'), 'Type into Task', check('Added')], [{}, {}, {}, seen('Added', '"Added" came up after the tap, but went away after 1.5s, before this step')]);
  between.steps[2]!.typed = { text: 'Milk' };
  assert.match(told([between]).answers.Yes!, /^Move this step to right after the tap/);
  // What came up after it is what to ask about.
  const m = say().engine, stays = apart(m.appeared('"Could not save"', '')), went = apart(m.flashed(m.forSeconds('Could not save', '3.0'), ''), m.appeared('"Save again"', '')), clock = apart(m.counted('"12s"', ''));
  assert.equal(stays.headline, `${late.headline} Now there is "Could not save".`);
  assert.deepEqual([stays.ask, stays.answers], ['Should "Could not save" come up at this point?', { Yes: move, 'No, or not sure': SEND }]);
  assert.equal(went.headline, `${late.headline} Then "Could not save" (3.0s) came up and went away again. Now there is "Save again".`);
  assert.equal(went.ask, 'Should "Could not save", "Save again" come up at this point?');
  assert.deepEqual([clock.headline, clock.ask], [late.headline, asks]);
  assert.match(clock.facts.join(), /"12s"/);
  const soon = told([after(seen('Saved', '"Saved" came up after the tap, but went away after 0.1s, too soon for this step'))]);
  assert.equal(soon.headline, '"Saved" was not on the screen. It came up after the tap, but went away after 0.1s.');
  assert.deepEqual([soon.ask, soon.answers], [asks, { Yes: readable, 'No, or not sure': SEND }]);
  // The test has typed it, so it should have stayed.
  const typed = ran('add', ['Open the app', 'Type into Task', 'Tap Add', check('Milk')], [{}, {}, {}, seen('Milk', '"Milk" came up after the tap, but went away after 1.5s, before this step')]);
  typed.steps[1]!.typed = { text: 'Milk' };
  const lost = told([typed]);
  assert.equal(lost.headline, '"Milk" was not on the screen. The test typed it in step 2. It came up after the tap, but went away after 1.5s, before this step.');
  assert.match(lost.ask, /save what you type/);
});

test('After a login, a message that has gone away asks for the values that the test typed as well', () => {
  const t = ran('login', ['Open the app', 'Type into Password', 'Tap Log in', check('Products')], [{}, {}, {}, seen('Products', 'Text that came up after the last tap and went away again: "Wrong password" (3.0s)')]);
  t.steps[1]!.typed = { env: 'SHOP_PASSWORD' };
  const { headline, answers } = told([t]);
  assert.match(headline, /"Wrong password" \(3\.0s\) came up and went away again\.$/);
  assert.match(Object.values(answers).join(' '), /environment variable SHOP_PASSWORD/);
});

test('An error before the last action is told with its step, and the question stays', () => {
  const idle = seen('Saved', say().engine.lastTapped('button name="Save" (24,135 64x40)')), t = told([after(idle, { events: [error('GET http://localhost:3000/api/me: HTTP 404', { status: 404, late: false })] })]);
  assert.match(t.headline, /In step 1, the server answered with an error \(404\): GET \/api\/me\.$/);
  assert.match(t.ask, /by hand/);
  assert.equal(t.brief, 'Not on the screen');
});

test('An error that tests have although they pass, or one of a picture, is not called the reason', () => {
  const usual = error('GET http://localhost:3000/api/ads: HTTP 500', { status: 500 }), idle = seen('Saved', say().engine.lastTapped('button name="Save" (24,135 64x40)'));
  const t = told([after(idle, { events: [usual, error('GET http://localhost:3000/logo.png: HTTP 404')] }), ran('fine', ['Open the app'], undefined, { events: [usual] })]);
  assert.doesNotMatch(t.headline, /500|404|error/);
  assert.match(t.ask, /by hand/);
});

test('A save that failed after the last action is told, also if a test that passed had the same error', () => {
  const m = say().engine, post = error('POST http://localhost:3000/api/orders: HTTP 500', { status: 500, at: 1_000 }), fine = ran('fine', ['Open the app', say().step.tap('Save')], undefined, { events: [post] });
  const t = told([after(seen('Order 17', m.appeared('"Sending"', '')), { events: [post] }, check('Order 17')), fine]);
  assert.equal(t.headline, '"Order 17" was not on the screen. After the last tap, this came up: "Sending". The server answered with an error (500): POST /api/orders.');
  assert.deepEqual([t.ask, t.answers], [SEND, {}]);
  assert.ok(t.facts.includes('A test that passed had the same error. It may not have checked what this request was meant to do.'), t.facts.join('\n'));
  // One that comes whenever the app opens is not about what the test did, and neither is one that only reads.
  for (const usual of [error('POST http://localhost:3000/log: HTTP 500', { status: 500, late: false }), error('GET http://localhost:3000/api/ads: HTTP 500', { status: 500, at: 1_000 }), error('POST http://localhost:3000/log: HTTP 404', { status: 404, at: 1_000 })]) {
    const { headline, facts } = told([after(seen('Order 17', m.appeared('"Sending"', '')), { events: [usual] }, check('Order 17')), ran('fine', ['Open the app'], undefined, { events: [usual] })]);
    assert.doesNotMatch([headline, ...facts].join(), /error/, usual.message);
  }
  // In a test in TypeScript nobody knows what a step did, only that something was tapped.
  const code = (tapped?: string) => { const t = after(seen('Order 17', m.appeared('"Sending"', '')), { events: [post], tapped }, check('Order 17')); return told([{ ...t, steps: t.steps.map((s) => ({ ...s, code: true })) }, fine]).headline; };
  assert.match(code('button name="Save" (24,135 64x40)'), /POST \/api\/orders\.$/);
  assert.doesNotMatch(code(), /error/);
  // A save of an earlier step is told with its step, and the question stays.
  const earlier = { ...post, late: false }, before = told([after(seen('Order 17', m.appeared('"Sending"', '')), { events: [earlier] }, check('Order 17')), { ...fine, result: { ...fine.result, events: [earlier] } }]);
  assert.match(before.headline, /In step 2, the server answered with an error \(500\): POST \/api\/orders\.$/);
  assert.equal(before.ask, 'Should "Sending" come up at this point?');
});

test('An error that may have nothing to do with the last action is told, and the question stays', () => {
  const m = say().engine, changed = (...events: RunEvent[]) => told([after(seen('Saved', m.appeared('"All done!"', '')), { events })]);
  for (const [message, status, shown] of [['GET http://localhost:3000/avatar', 404, 'GET /avatar'], ['POST https://chat.example.com/hello', 500, 'POST chat.example.com/hello']] as const) {
    const t = changed(error(`${message}: HTTP ${status}`, { status }));
    assert.equal(t.headline, `"Saved" was not on the screen. After the last tap, this came up: "All done!". The server answered with an error (${status}): ${shown}.`);
    assert.equal(t.ask, 'Should "All done!" come up at this point?');
    assert.deepEqual(t.answers, { Yes: 'Update the test: line 6 of tests/save.yaml. Tell a developer about the error, too.', 'No, or not sure': SEND });
  }
  // The app's own server could not give the data. A developer has to know that, whatever the screen should say.
  for (const [more, head] of [[{ status: 500 }, 'The server answered with an error (500): GET /api/tips.'], [{ unanswered: true }, 'No answer came from the server: GET /api/tips.']] as const) {
    const t = changed(error(`GET http://localhost:3000/api/tips: ${'status' in more ? 'HTTP 500' : 'net::ERR_CONNECTION_REFUSED'}`, more));
    assert.equal(t.headline, `"Saved" was not on the screen. After the last tap, this came up: "All done!". ${head}`);
    assert.deepEqual([t.ask, t.answers], [`${SEND} If they say that the screen was changed on purpose, update the test: line 6 of tests/save.yaml.`, {}]);
  }
  const cut = changed(error('POST http://localhost:3000/api/save: net::ERR_CONNECTION_REFUSED', { unanswered: true }));
  assert.match(cut.headline, /No answer came from the server: POST \/api\/save\.$/);
  assert.deepEqual([cut.ask, cut.answers, cut.brief], [SEND, {}, 'No answer from the server']);
  assert.equal(changed(error('GET https://chat.example.com/hello: net::ERR_CONNECTION_REFUSED', { unanswered: true })).ask, 'Should "All done!" come up at this point?');
  // A save of the app itself is what the tap was for. It is told even if others have failed too.
  for (const how of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const t = changed(error('GET http://localhost:3000/api/tips: HTTP 500', { status: 500 }), error(`${how} http://localhost:3000/api/items/1: HTTP 500`, { status: 500 }), error('POST https://chat.example.com/hello: HTTP 500', { status: 500 }));
    assert.match(t.headline, new RegExp(`this came up: "All done!"\\. The server answered with an error \\(500\\): ${how} /api/items/1\\.$`));
    assert.deepEqual([t.ask, t.answers], [SEND, {}]);
  }
  // Nothing has changed, and every answer to the question would lead to a developer.
  const idle = told([after(seen('Saved', m.lastTapped('button name="Save" (24,135 64x40)')), { events: [error('GET http://localhost:3000/api/tips: HTTP 500', { status: 500 })] })]);
  assert.deepEqual([idle.ask, idle.answers], [SEND, {}]);
});

test('Knows the servers of the app from those of others by their names', () => {
  const own = (app: string, to: string) => !elsewhere(app, `POST ${to}: HTTP 500`);
  for (const [app, to] of [['http://localhost:3000/', 'http://localhost:4000/save'], ['http://localhost:3000/', 'http://127.0.0.1:4000/save'], ['https://www.shop.com/', 'https://api.shop.com/save'], ['https://shop.com/', 'https://api.eu.shop.com/save'], ['https://www.shop.co.kr/', 'https://api.shop.co.kr/save'], ['http://10.0.0.7/', 'http://10.0.0.7:81/save'], ['http://shop/', 'http://shop/save']] as const) assert.ok(own(app, to), `${app} ${to}`);
  for (const [app, to] of [['http://localhost:3000/', 'https://chat.example.com/save'], ['https://www.shop.com/', 'https://chat.com/save'], ['https://www.shop.co.kr/', 'https://api.chat.co.kr/save'], ['http://10.0.0.7/', 'http://10.0.0.8/save'], ['http://10.0.0.7/', 'http://1.0.0.7/save']] as const) assert.ok(!own(app, to), `${app} ${to}`);
  // What is no request, or cannot be read, is not called somebody else's.
  assert.equal(elsewhere('http://localhost:3000/', 'total is undefined'), false);
  assert.equal(elsewhere('shop://home', 'POST https://chat.example.com/save: HTTP 500'), false);
});

test('A server that is not there stops all tests for one reason, and is not called a bug of the app', () => {
  const down = (name: string) => ran(name, ['Open the app', 'Tap Pay'], [{}, { error: `${say().run.down('GET http://localhost:3000/: HTTP 503')}\nTap text="Pay"`, stop: { why: 'server', status: 503 } }], { status: 'blocked' }), all = [down('a'), down('b')], t = told(all);
  assert.equal(t.headline, 'The server answered with 503, so the app did not open. Whether the app has a bug was not checked.');
  assert.match(t.ask, /repairing or restarting the server/);
  assert.equal(cards(html(all)), 1);
  assert.match(text(html(all)), /2 tests: 2 could not be checked/);
});

test('When the keyboard keeps the Back key from the app, the report says so', () => {
  const t = told([after(stop(say().step.press('back'), 'receives-touch', say().engine.keyboard.keeps), {}, 'Press back')]);
  assert.equal(t.headline, 'The keyboard stayed up, so the app did not get the Back key. Tap the back button on the screen instead.');
  assert.equal(t.ask, 'Does the picture show a button that goes back?');
  assert.deepEqual(t.answers, { Yes: 'Tap that button instead of pressing Back: line 6 of tests/save.yaml.', 'No, or not sure': SEND });
  assert.ok(!t.facts.some((f) => /keyboard/i.test(f)), t.facts.join('\n'));
});

test('When it says to wait longer, the command to copy waits longer, and the answers can be given', () => {
  const m = say().engine, tap = m.tap('text="Pay"'), covered = after(stop(tap, 'receives-touch', 'button id="pay" name="Pay" (24,135 64x40)', m.inTheWay('<div class="veil">')), {}, 'Tap Pay'), t = told([covered]);
  assert.equal(t.ask, 'Run it again with the command below, which waits up to 30 seconds. Does it pass?');
  assert.deepEqual(t.answers, { Yes: 'The app is slow. Tell a developer.', No: SEND });
  assert.equal(t.timeout, 30_000);
  assert.ok(t.facts.includes('Of the 2 steps before this one, the slowest took 0.8s.'), t.facts.join('\n'));
  // The limit that was given before is replaced, and only in this command.
  const file = html([covered], { options: ['--timeout', '1500', '--platform', 'web'] });
  assert.match(forPeople(file), /npx mimicproof test tests\/save\.yaml --platform web --timeout 30000/);
  assert.match(text(file), /Run it again npx mimicproof test tests\/save\.yaml --timeout 1500 --platform web/);
});

test('What is in the way and has buttons is closed by a step, not by waiting', () => {
  const m = say().engine, one = covered(['We use cookies', 'Close']);
  assert.equal(one.headline, 'Could not tap "Pay". "We use cookies" was in the way.');
  assert.equal(one.ask, 'Does the test have to close it first, as with a cookie notice?');
  assert.deepEqual(one.answers, {
    Yes: 'If this button closes it, add this step to the test, right before line 6 of tests/save.yaml: | - tap: Close',
    'It only comes up sometimes': 'Add the line that closes it to mimicproof.config.yaml, in a list named popups under "shop". It is then closed whenever it is in the way: | - { visible: We use cookies, tap: Close }',
    'No, or not sure': SEND,
  });
  assert.equal(one.timeout, undefined);
  // The engine cuts long texts, so say that there is more.
  assert.match(told([after(stop(m.tap('text="Pay"'), 'receives-touch', 'button id="pay" name="Pay" (24,135 64x40)', m.inTheWay(`"${'We use cookies. '.repeat(3).slice(0, 40)}" <div>`)), {}, 'Tap Pay')]).headline, /We use c…" was in the way\.$/);
  assert.match(covered(['We use cookies', 'Later', 'Close: x', 'Close']).answers.Yes!, /^Add the step that closes it to the test, .*: \| - tap: Later \| - tap: Close$/);
  // The button behind it is not one of its buttons.
  assert.equal(covered(['We use cookies']).timeout, 30_000);
});

test('What else a button may do is said before it is offered', () => {
  const WARNING = 'A button like this may change data in the app, so find out first what it does.', really = covered(['Really delete your account?', 'Delete', 'Cancel']);
  assert.deepEqual(really.answers, {
    Yes: 'If this button closes it, add this step to the test, right before line 6 of tests/save.yaml: | - tap: Cancel',
    'It takes another button': `${WARNING} Add the step that you need to the test, right before line 6 of tests/save.yaml: | - tap: Delete`,
    'It only comes up sometimes': 'Add the line that closes it to mimicproof.config.yaml, in a list named popups under "shop". It is then closed whenever it is in the way: | - { visible: "Really delete your account?", tap: Cancel }',
    'No, or not sure': SEND,
  });
  // None of the names says that it only closes the window. Here "Cancel" does what the window asks about.
  for (const words of [['We use cookies', 'Agree', 'Settings'], ['Cancel the order?', 'Cancel', 'Keep it']]) {
    const { answers } = covered(words);
    assert.deepEqual(Object.keys(answers), ['Yes', 'It only comes up sometimes', 'No, or not sure']);
    for (const when of ['Yes', 'It only comes up sometimes']) assert.ok(answers[when]!.startsWith(WARNING), answers[when]);
  }
});

test('Says how many buttons of the window it does not list', () => {
  const four = covered(['Cookies', 'Details', 'Settings', 'Reject', 'Allow all']);
  assert.match(four.answers.Yes!, / 1 more button in it is not listed here\. .*: \| - tap: Details \| - tap: Settings \| - tap: Reject$/);
  assert.ok(four.facts.some((f) => /"Details", "Settings", "Reject", "Allow all"/.test(f)), four.facts.join('\n'));
  assert.match(four.answers['It only comes up sometimes']!, / 1 more button in it is not listed here\. .*tap: Reject \}$/);
  assert.match(covered(['Cookies', 'A1', 'A2', 'A3', 'A4', 'A5']).answers.Yes!, / 2 more buttons in it are not listed here\. /);
  // The ones that close it come first, wherever they are, and the rest is counted where it is listed.
  const last = covered(['Cookies', 'Details', 'Settings', 'Reject', 'Allow all', 'Close']);
  assert.match(last.answers.Yes!, /^If this button closes it, .*: \| - tap: Close$/);
  assert.match(last.answers['It takes another button']!, / 2 more buttons in it are not listed here\. .*: \| - tap: Details \| - tap: Settings$/);
  assert.doesNotMatch(covered(['Cookies', 'Details', 'Settings', 'Reject']).answers.Yes!, /listed/);
});

test('The lines that it offers for a window find that button and nothing else', () => {
  const icon = covered(['We use cookies', { name: 'Close' }]);
  assert.match(icon.answers.Yes!, /: \| - tap: \{ role: button, name: Close \}$/);
  assert.match(icon.answers['It only comes up sometimes']!, /: \| - \{ visible: We use cookies, tap: \{ role: button, name: Close \} \}$/);
  assert.match(covered(['We use cookies', { name: 'Close' }], true).answers.Yes!, /: \| await app\.tap\(\{ role: "button", name: "Close" \}\)$/);
  // There is another one next to the window. No step can tell them apart, but the config file only looks inside the window.
  const twice = covered(['We use cookies', { name: 'Close' }], false, [], node('c', { role: 'button', name: 'Close' }));
  assert.match(twice.answers.Yes!, /^Add the line that closes it to mimicproof\.config\.yaml, .*: \| - \{ visible: We use cookies, tap: \{ role: button, name: Close \} \}$/);
  assert.deepEqual(Object.keys(twice.answers), ['Yes', 'No, or not sure']);
  const under = covered(['We use cookies', 'Close'], false, [], node('under', { role: 'button', name: 'Close', text: 'Close', own: 'Close', line: 'Close' }));
  assert.match(under.answers.Yes!, /: \| - tap: Close$/);
  // A value that is hidden cannot be written into a test.
  assert.doesNotMatch(JSON.stringify(covered(['We use cookies', `Not ${say().hidden}?`]).answers), /tap:/);
  // Two in the same window.
  const same = covered(['We use cookies', { name: 'Close' }, { name: 'Close' }]);
  assert.doesNotMatch(JSON.stringify(same.answers), /tap:/);
  // The name of the picture says more than the picture.
  assert.match(covered(['Orders', { name: 'Delete the order', text: '\u00D7' }]).answers.Yes!, /^A button like this may change data/);
});

test('Knows the names that only close a window, in English and Korean', () => {
  for (const name of ['Close', 'close', 'Cancel', 'No', 'No, thanks', 'Not now', 'Maybe later', 'Dismiss', "Don't show again", '\u00D7', 'X', 'Close \u00D7', '닫기', '창 닫기', '취소', '아니요', '아니오', '나중에', '나중에 하기', '다음에', '오늘 그만 보기', '오늘 하루 보지 않기', '7일간 보지 않기', '다시 보지 않기', '닫기 \u00D7']) assert.ok(closes(name, ['Really delete it?', '정말 삭제할까요?']), name);
  for (const name of ['Delete', 'OK', 'Yes', 'Agree', 'Close account', 'Cancel order', 'Reject', '', '삭제', '확인', '예', '동의', '주문 취소', '취소 요청', '계좌 닫기', '회원 탈퇴', '나가기']) assert.ok(!closes(name, ['Really?']), name);
  for (const [name, words] of [['Cancel', 'Cancel the order?'], ['취소', '주문을 취소할까요?'], ['Close', 'Close your account?'], ['닫기', '가게를 닫을까요?']] as const) assert.ok(!closes(name, [words]), name);
});

test('What the test has just tapped is not offered in the place of what is missing', () => {
  const m = say().engine, tapped = 'button name="Save" (24,135 64x40)', save = '  - button name="Save" (24,175 64x40)', draft = '  - button name="Save draft" (99,175 64x40)', failed = m.appeared('"Not possible right now"', '');
  const t = told([after(seen('Saved', failed, m.similar, save), { tapped })]);
  assert.equal(t.headline, '"Saved" was not on the screen. After the last tap, this came up: "Not possible right now".');
  assert.equal(t.ask, 'Should "Not possible right now" come up at this point?');
  assert.deepEqual(t.boxes, []);
  // What was there before the tap is only told below.
  const old = told([after(seen('Saved', failed, m.similar, save, draft), { tapped })]);
  assert.equal(old.headline, t.headline);
  assert.deepEqual(old.boxes, []);
  // What has come up is what a test may have to change to, and so is another button if the test wants to tap one.
  const now = told([after(seen('Saved', m.appeared('"Save done"', ''), m.similar, save, '  - text name="Save done" (24,215 64x20)'), { tapped })]);
  assert.match(now.headline, /something similar was: "Save done"\.$/);
  assert.equal(now.boxes.length, 1);
  const next = told([after(stop(m.tap('text="Save drafts"'), 'exists', m.lookingFor('text="Save drafts"'), failed, m.similar, save, draft), { tapped }, 'Tap Save drafts')]);
  assert.match(next.headline, /something similar was: "Save draft" \(button\)\.$/);
  // The server did not save it, so nothing on the screen can stand for it.
  const lost = told([after(seen('Saved', m.appeared('"Save failed"', ''), m.similar, '  - text name="Save failed" (24,215 64x20)'), { tapped, events: [error('POST http://localhost:3000/api/save: HTTP 500', { status: 500 })] })]);
  assert.equal(lost.headline, '"Saved" was not on the screen. After the last tap, this came up: "Save failed". The server answered with an error (500): POST /api/save.');
  assert.deepEqual([lost.ask, lost.answers, lost.boxes], [SEND, {}, []]);
});

test('Tells a few new texts, but does not ask whether they belong there', () => {
  const m = say().engine, few = told([after(seen('Saved', m.appeared('"Not possible right now", "Try again"', '')))]), many = told([after(seen('Saved', m.appeared('"A1", "A2", "A3"', m.more(4))))]);
  assert.equal(few.headline, '"Saved" was not on the screen. After the last tap, this came up: "Not possible right now", "Try again".');
  assert.match(few.ask, /under another name/);
  assert.equal(many.headline, '"Saved" was not on the screen.');
});

test('Does not call a screen empty that shows a picture', () => {
  const t = told([after(seen('Saved', say().engine.blank))]);
  assert.equal(t.headline, '"Saved" was not on the screen. There was nothing to read on the screen: no text and no button.');
  assert.match(t.ask, /^Look at the picture\. Is the screen empty/);
  assert.deepEqual(Object.keys(t.answers), ['Yes, or not sure', 'No']);
});

test('A message in a dialog is told, and that it is not in the picture', () => {
  const m = say().engine, inDialog = told([after(stop(m.check('text="Not saved"'), 'matches', m.inDialog('Not saved')))]);
  assert.equal(inDialog.headline, '"Not saved" should not come up, but the app showed it in a dialog.');
  assert.ok(inDialog.facts.includes('Dialogs like this one are not in the picture.'));
  const inToast = told([after(stop(m.check('text="Could not pay"'), 'matches', m.inToast('Could not pay'), m.toastEither('- expect: { visible: Could not pay }')))]);
  assert.equal(inToast.headline, '"Could not pay" should not come up, but the app showed it in a toast.');
  assert.deepEqual([inToast.ask, inToast.answers], ['Should the app say "Could not pay" at this point?', { Yes: 'If it should come up and go away again, add this step right before this check: | - expect: { visible: Could not pay }', 'No, or not sure': SEND }]);
  const failed = after(stop(m.check('text="Could not pay"'), 'matches', m.inToast('Could not pay'), m.toastEither('- expect: { visible: Could not pay }')));
  assert.match(told([{ ...failed, steps: failed.steps.map((s) => ({ ...s, code: true })) }]).answers.Yes!, /\| await app\.expect\(\{ visible: \{ text: "Could not pay" \} \}\)$/);
  assert.ok(inToast.facts.includes('A toast goes away by itself after a few seconds, so it may not be in the picture.'));
  const dialogs = [error('x', { source: 'app', level: 'info', dialog: 'Not saved' })], t = told([after(seen('Saved'), { dialogs })]);
  assert.equal(t.headline, '"Saved" was not on the screen. The app showed a message in a dialog: "Not saved".');
  assert.equal(t.ask, 'Should the app say "Not saved" at this point?');
});

test('A new row that the app has lost is named, not the text that the test looks for', () => {
  const m = say().engine, lost = after(stop(m.check('text="Error"'), 'matches', m.notKept('text="Nice post"'), m.rowEither('- expect: { notVisible: Nice post }'))), t = told([lost]);
  assert.equal(t.headline, 'The new row with "Nice post" came up in the list and went away again. What was typed has not come up anywhere else.');
  assert.deepEqual([t.ask, t.answers], ['Should the row with "Nice post" stay in the list?', { 'Yes, or not sure': SEND, No: 'If it should come up and go away again, add this step right before this check: | - expect: { notVisible: Nice post }' }]);
  assert.match(told([{ ...lost, steps: lost.steps.map((s) => ({ ...s, code: true })) }]).answers.No!, /\| await app\.expect\(\{ notVisible: \{"text":"Nice post"\} \}\)$/);
});

test('A text that is only part of a longer one, or only in a field, is not a reason to change the test to what the screen shows', () => {
  const m = say().engine, within = told([after(stop(m.check('text="Saved"'), 'visible', ...m.within('Saved', '"Kim, Saved. Again"').split('\n  ')))]), field = told([after(stop(m.check('text="Saved"'), 'matches', ...m.onlyField('Saved', 'textbox id="d" name="Title" (56,100 189x30)').split('\n  ')))]);
  assert.equal(within.headline, '"Saved" is on the screen, but only as part of a longer text: "Kim, Saved. Again".');
  assert.equal(field.headline, '"Saved" is only in a field, not on the screen as a text of its own: "Title" (field).');
  for (const t of [within, field]) assert.equal(t.answers['Yes, or not sure'], SEND);
  assert.match(within.ask, /^First check whether the earlier steps did what they should/);
  assert.match(within.answers.No!, /^If the earlier steps worked/);
  assert.equal(field.ask, 'Should the app have saved or sent "Saved" by now?');
  for (const t of [within, field]) assert.doesNotMatch(JSON.stringify(t), /the way the screen shows it/);
});

test('Puts two numbers side by side only when there is one text that they can be about', () => {
  const failed = seen('8 events', say().engine.appeared('"39 events"', '')), title = check('8 events'), one = told([after(failed, { screen: screen(node('a', { text: '39 events' }), node('b', { text: 'Menu' })) }, title)]);
  assert.equal(one.headline, '"8 events" was not on the screen. The screen shows "39 events".');
  assert.deepEqual(one.answers, { '"8 events"': SEND, '"39 events"': 'Update the test: line 6 of tests/save.yaml.', 'Not sure': SEND });
  // It is worth more than what came up after the tap, also if there is only one left.
  const left = told([after(seen('0 items left!', say().engine.appeared('"Clear completed"', '')), { screen: screen(node('a', { text: '1 item left!' }), node('b', { text: 'Clear completed' })) }, check('0 items left!'))]);
  assert.equal(left.headline, '"0 items left!" was not on the screen. The screen shows "1 item left!". After the last tap, this came up: "Clear completed".');
  // A list that lies in the same place as the text, with nothing drawn there, does not hide it. A window does.
  const over = (float: UiNode['float'], ...more: UiNode[]) => told([after(failed, { screen: screen(node('a', { text: '39 events' }), node('b', { role: 'list', float, covers: ['a'] }), node('c', { text: 'Menu', parent: 'b' }), ...more) }, title)]).headline;
  assert.match(over('placed'), /The screen shows "39 events"\.$/);
  assert.match(over('placed', node('d', { text: '4 events' })), /The screen shows "4 events"\.$/);
  for (const float of ['fixed', 'dialog'] as const) assert.doesNotMatch(over(float), /The screen shows/);
  const two = told([after(failed, { screen: screen(node('a', { text: '39 events' }), node('b', { text: '4 events' })) }, title)]);
  assert.doesNotMatch(two.headline, /The screen shows/);
});

test('When a value is wrong and the app has said something as well, asks about both', () => {
  const m = say().engine, update = 'Update the test: line 6 of tests/save.yaml.', yes = { Yes: update, 'No, or not sure': SEND }, title = check('Cart');
  const cart = (got: string, ...lines: string[]) => told([after(stop(m.check('id="n"'), 'matches', m.differs(m.text, '"Cart 2"', got), ...lines), {}, title)]), failed = m.appeared('"Could not add it"', '');
  const stays = cart('"Cart 1"', failed);
  assert.equal(stays.headline, 'Expected "Cart 2", but the screen shows "Cart 1". After the last tap, this came up: "Could not add it".');
  assert.deepEqual([stays.ask, stays.answers], ['Is it right that "Could not add it" came up at this point, and that the screen shows "Cart 1"?', yes]);
  assert.doesNotMatch(stays.facts.join(), /Could not add it/);
  const went = cart('"Cart 1"', m.flashed(m.forSeconds('Could not add it', '1.5'), ''), m.appeared('"Try again"', ''));
  assert.match(went.headline, /After the last tap, "Could not add it" \(1\.5s\) came up and went away again, and now there is "Try again"\.$/);
  assert.equal(went.ask, 'Is it right that "Could not add it", "Try again" came up at this point, and that the screen shows "Cart 1"?');
  // Two numbers are easier to choose from if there is nothing else to tell: only the value itself or other numbers are new, or a whole other page.
  for (const lines of [[], [m.appeared('"Cart 1"', '')], [m.flashed(m.forSeconds('Cart 2', '0.5'), '')], [m.counted('"Total 2,000"', '')]]) {
    const t = cart('"Cart 1"', ...lines);
    assert.deepEqual([t.ask, t.answers], ['Which one is right today?', { '"Cart 2"': SEND, '"Cart 1"': update, 'Not sure': SEND }], lines.join());
  }
  // Another page may have an error on it that is not in the headline. Whoever takes the value from it has to look first.
  const look = (where: string) => ({ Yes: `If there is no error message ${where}, update the test: line 6 of tests/save.yaml. If there is one, send this file to a developer.`, 'No, or not sure': SEND }), onApp = look('on the screen of the app');
  for (const page of [m.appeared('"Orders", "Today", "Apple", "Pear"', ''), m.appeared('"Orders", "Today"', m.more(4))]) {
    const t = cart('"Cart 1"', page);
    assert.deepEqual([t.headline, t.ask, t.answers], ['Expected "Cart 2", but the screen shows "Cart 1".', 'Which one is right today?', { '"Cart 2"': SEND, '"Cart 1"': onApp.Yes, 'Not sure': SEND }]);
  }
  const pictured = told([after({ ...stop(m.check('id="n"'), 'matches', m.differs(m.checked, 'true', 'false'), m.appeared('"Orders", "Today", "Apple", "Pear"', '')) }, { picture: png(100, 50) }, title)]);
  assert.deepEqual(pictured.answers, look('in "The screen when it stopped"'));
  // With a whole other page, only what went away again is asked about. The new texts are among the facts.
  for (const page of [m.appeared('"Orders", "Today", "Apple", "Pear"', ''), m.appeared('"Orders", "Today"', m.more(4))]) {
    const t = cart('"Cart 1"', m.flashed(m.forSeconds('Could not add it', '1.5'), ''), page);
    assert.match(t.headline, /"Could not add it" \(1\.5s\) came up and went away again\.$/);
    assert.deepEqual([t.ask, t.answers], [stays.ask, onApp]);
    assert.match(t.facts.join(), /"Orders", "Today"/);
  }
  // What the app says may name the values.
  const named = told([after(stop(m.check('id="n"'), 'matches', m.differs(m.value, '"12"', '"10"'), m.appeared('"Only 10 are left, so 12 is too many"', '')), {}, title)]);
  assert.equal(named.ask, 'Is it right that "Only 10 are left, so 12 is too many" came up at this point, and that the screen shows "10"?');
  // A new line that is counted is no news either.
  const lines = told([after(stop(m.check('text="Apple"'), 'matches', m.count(2 as never, 1 as never), m.flashed(m.forSeconds('Could not add Apple', '1.5'), ''), m.appeared('"Apple"', '')), {}, title)]);
  assert.match(lines.headline, /"Could not add Apple" \(1\.5s\) came up and went away again\.$/);
  assert.equal(lines.ask, 'Is it right that "Could not add Apple" came up at this point, and that the screen is like this now?');
  // The same for a text that differs only in its number, for a count, a checkbox and an empty place.
  const same = 'Is it right that "Could not add it" came up at this point, and that the screen is like this now?';
  const text = told([after(seen('Cart 2', failed), { screen: screen(node('a', { text: 'Cart 1' }), node('b', { text: 'Could not add it' })) }, check('Cart 2'))]);
  assert.deepEqual([text.headline, text.ask], ['"Cart 2" was not on the screen. The screen shows "Cart 1". After the last tap, this came up: "Could not add it".', stays.ask]);
  for (const line of [m.count(2 as never, 1 as never), m.differs(m.checked, 'true', 'false'), m.differs(m.value, '"2"', '""')]) {
    const t = told([after(stop(m.check('id="n"'), 'matches', line, failed), {}, title)]);
    assert.match(t.headline, /After the last tap, this came up: "Could not add it"\.$/);
    assert.deepEqual([t.ask, t.answers], [same, yes], line);
  }
});

test('The part for developers has all that came up after the last tap, if the message only has a part of it', () => {
  const m = say().engine, few = stop(m.check('id="n"'), 'matches', m.differs(m.text, '"Total 9"', '"Total 3"'), m.appeared('"Cart", "Apple", "Pear", "Free delivery", "Pay"', m.more(200)));
  // The error is the last one.
  const all = m.appeared([...Array(200).keys()].map((i) => `"Item ${i} that is in the cart"`).join(', ') + ', "Some items sesame could not be added"', ''), code = html([after({ ...few, allNews: all }, {}, check('Total 9'))]);
  assert.match(text(code), /All text that came up after the last tap Text that appeared after the last tap: "Item 0 that is in the cart", .*could not be added"/);
  assert.doesNotMatch(forPeople(code), /could not be added/);
  assert.doesNotMatch(text(html([after(few, {}, check('Total 9'))])), /All text that came up/);
  // What was left out only there, because an AI tool has run the test, is told as well.
  const torn = html([after({ ...few, allNews: m.appeared('"Unexpected token \u2026 is not valid JSON"', '') }, { forAi: true }, check('Total 9'))]);
  assert.match(forPeople(torn), /is left out here/);
});

test('Names the field that is empty, not the screen', () => {
  const m = say().engine, field = (want: string, got: string) => told([after(stop(m.check('id="bio"'), 'matches', m.differs(m.value, want, got)))]);
  assert.equal(field('"Hello"', say().nothing).headline, 'The field "bio" is empty, but it should hold "Hello".');
  assert.deepEqual(Object.keys(field('"Hello"', '""').answers), ['"Hello"', 'It should be empty', 'Not sure']);
  assert.equal(field('""', '"Hello"').headline, 'The field "bio" should be empty, but it holds "Hello".');
  assert.equal(field('"A"', '"B"').headline, 'The field "bio" should hold "A", but it holds "B".');
  assert.equal(told([after(stop(m.type(m.field('Name')), 'typed', m.dropped('""')), {}, 'Type into Name')]).headline, 'Could not type into "Name". None of the text went in. The field is empty.');
});

test('Does not offer what people cannot see as something similar', () => {
  const m = say().engine, like = [m.similar, '  - text name="ID" (22,93 82x26)'], open = after(seen('ID number', ...like), {}, check('ID number'));
  assert.match(told([open]).headline, /something similar was: "ID"/);
  const behind = after(seen('ID number', ...like), { screen: screen(node('id', { name: 'ID', text: 'ID', bounds: { x: 22, y: 93, width: 82, height: 26 } }), node('w', { float: 'dialog', text: 'New customer', covers: ['id'] })) }, check('ID number'));
  assert.doesNotMatch(told([behind]).headline, /similar/);
  assert.deepEqual(told([behind]).boxes, []);
  const closed = after(stop(m.check('text="Purple"'), 'visible', 'text name="Purple" (0,0 0x0)'), { screen: screen(node('box', { role: 'combobox', name: 'Color' }), node('o', { name: 'Purple', text: 'Purple', parent: 'box', visible: false })) }, check('Purple')), t = told([closed]);
  assert.equal(t.headline, '"Purple" was not on the screen. It is only in a list to choose from that is closed: "Color" (select box).');
  assert.equal(t.answers['Yes, or not sure'], SEND);
});

test('Asks whether something was saved when the text that the test typed is missing', () => {
  const typed = (given: Partial<Ran['steps'][number]>) => { const t = ran('todo', ['Open the app', 'Type into Task', 'Tap Add', check('Milk')], [{}, {}, {}, seen('Milk', say().engine.similar, '  - text name="Milkshake" (22,93 82x26)')]); Object.assign(t.steps[1]!, given); return told([t]); };
  const plain = typed({ typed: { text: 'Milk' } }), env = typed({ typed: { env: 'TASK' }, secret: 'Milk' });
  assert.equal(plain.headline, '"Milk" was not on the screen. The test typed it in step 2.');
  assert.match(plain.ask, /Does the app save what you type/);
  assert.equal(plain.answers['No, or not sure'], SEND);
  assert.match(env.headline, /It is the value of the environment variable TASK, which the test typed in step 2\.$/);
  assert.match(typed({ typed: { text: 'Bread' } }).headline, /something similar was: "Milkshake"/);
});

test('A request that the server turned down is told where it happened, and does not count as an error of the app', () => {
  const refused = [error('POST http://localhost:3000/api/login: HTTP 401', { status: 401, at: 1_000 })], all = [after(seen('Saved'), { refused })], file = html(all);
  assert.equal(told(all).facts[0], 'The server turned down a request (401): POST /api/login');
  assert.match(forPeople(file), /Tap Save line 5 The server turned down a request \(401\): POST \/api\/login/);
  const passed = ran('refuses', ['Open the app', 'Tap Log in'], undefined, { refused });
  assert.doesNotMatch(forPeople(html([passed])), /error/i);
  assert.match(finished(junit(collect(run([passed]), (s) => s)), (s) => s)!, /Requests that the server turned down: POST/);
});

test('Says once to look through the pictures and the text, and does not promise that passwords are hidden in them', () => {
  const picture = png(1280, 800), file = forPeople(html([ran('a', ['Tap Pay'], [renamed], { picture }), ran('b', ['Tap Pay'], [renamed], { picture })]));
  assert.equal(file.match(/Before you send this file/g)?.length, 1);
  assert.doesNotMatch(file, /[Pp]asswords? (?:is|are) hidden/);
  assert.doesNotMatch(forPeople(html([ran('a', ['Tap Pay'], [renamed])])), /Before you send this file/);
});

test('Counts the tests without a check apart, and gives the reason in the list', () => {
  const none = (name: string) => ran(name, ['Open the app'], undefined, { status: 'failed', flaws: [say().run.noChecks] }), file = html([ran('a', ['Tap Pay'], [renamed]), none('b'), none('c')]);
  assert.match(text(file), /3 tests: 3 failed \(1 stopped in the app, 2 to correct in the test\)/);
  assert.doesNotMatch(text(html([ran('a', ['Tap Pay'], [renamed])])), /stopped in the app/);
  const list = text(`<body${file.slice(file.indexOf('<nav'), file.indexOf('</nav>'))}`);
  assert.match(list, /Not on the screen · Step 1 of 1/);
  assert.match(list, /Nothing was checked/);
});

test('Folds the steps that did not run when there are many, and shows no time for quick steps', () => {
  const steps = (off: number) => html([ran('x', ['Open the app', 'Tap Menu', 'Tap Pay', ...Array.from({ length: off }, (_, i) => `Tap ${i}`)], [{ ms: 800 }, { ms: 40 }, renamed])]);
  assert.match(steps(5), /<details><summary class="small">.*?5.*? more steps, not run<\/summary>/);
  assert.doesNotMatch(steps(2), /more steps, not run/);
  assert.match(steps(2), /Tap Menu <span class="w">line 5<\/span><\/span><span class="t"><\/span>/);
  assert.doesNotMatch(text(steps(2)), /under 0\.1s/);
});

test('Hides the folder of the user in every way that a path is written', () => {
  const path = join(homedir(), 'secret-project', 'a.ts'), slashes = path.replaceAll('\\', '/'), git = slashes.replace(/^([A-Z]):/i, (_, d: string) => `/${d.toLowerCase()}`);
  const forms = [path, slashes, path.replaceAll('\\', '\\\\'), pathToFileURL(path).href, encodeURIComponent(path), git], file = html([ran('x', ['Open the app'], undefined, { notes: forms.map((f, i) => `n${i} ${f} end`) })]);
  for (const [i, form] of forms.entries()) assert.match(text(file), new RegExp(`n${i} ~\\S+a\\.ts end`), form);
  const user = homedir().split(/[\\/]/).at(-1)!;
  assert.ok(!file.includes(user) && !file.includes(encodeURIComponent(user)));
});

test('Reads the messages of the engine the same way in Korean', () => {
  const all = () => {
    const m = say().engine, typed = after(seen('Milk'), {}, check('Milk'));
    typed.steps[1]!.typed = { text: 'Milk' };
    return [
      after(stop(m.tap('text="Pay"'), 'receives-touch', 'button id="pay" name="Pay" (24,135 64x40)', m.inTheWay('<div class="veil">')), {}, 'Tap Pay'), after(seen('Saved', m.blank)), after(stop(m.check('text="Saved"'), 'matches', m.inDialog('Not saved'))),
      after(stop(m.check('text="Saved"'), 'visible', ...m.within('Saved', '"Kim, Saved."').split('\n  '))), after(stop(m.check('text="Saved"'), 'matches', ...m.onlyField('Saved', 'textbox id="d" name="Title" (56,100 189x30)').split('\n  '))),
      after(stop(m.check('id="bio"'), 'matches', m.differs(m.value, '"Hello"', say().nothing))), after(seen('Saved', m.lastTapped('button name="Save" (24,135 64x40)'))), typed,
    ];
  };
  const shape = (t: Ran) => { const e = explain(collect(run([t]), (s) => s).tests[0]!); return [e.answers.length, e.answers.map(([, what]) => what.text === say().report.send), e.boxes.length, e.timeout]; };
  const en = all().map(shape);
  setLanguage('option', 'ko');
  assert.deepEqual(all().map(shape), en);
  for (const t of all()) { const e = explain(collect(run([t]), (s) => s).tests[0]!); for (const w of [e.headline, e.ask, e.brief]) assert.match(show(w), /[가-힣]/); }
});

test('When it is not in the row that the test names, says so and asks whether it should be', () => {
  const at = (what: string, condition: Condition, ...lines: string[]) => stop(say().engine.tap(what), condition, say().engine.lookingFor(what), ...lines), tap = say().step.tap('Delete (Apple)'), sel = 'text="Delete" row="Apple"';
  const { rowHas, rowLost, rowLonger, sayRow, candidates } = say().engine;
  const gone = told([after(at(sel, 'exists', rowHas('Apple', '"Apple", "$3"')), {}, tap)]);
  assert.equal(gone.headline, 'Could not tap "Delete". It was not in the row with "Apple".');
  assert.equal(gone.ask, 'Should "Delete" be in that row?');
  assert.deepEqual(gone.answers, { 'Yes, or not sure': SEND, No: 'Update the test: line 6 of tests/save.yaml.' });
  assert.ok(gone.facts.some((f) => /has only: "Apple", "\$3"/.test(f)), JSON.stringify(gone.facts));
  const none = told([after(at(sel, 'exists', rowLost.missing('Apple')), {}, tap)]);
  assert.equal(none.headline, 'Could not tap "Delete". No row with "Apple" was on the screen.');
  const bare = told([after(at(sel, 'exists', rowLost.bare('Apple')), {}, tap)]);
  assert.equal(bare.headline, 'Could not tap "Delete". "Apple" was on the screen, but there was nothing else in its row, as in a menu.');
  assert.equal(bare.ask, 'Should there be a row with "Apple" and "Delete" on this screen?');
  assert.deepEqual(bare.answers, gone.answers);
  for (const why of [rowLost.several('Apple'), rowLost.unclear('Apple'), rowLonger('Apple', '"Apple x 2"')]) { const t = told([after(at(sel, 'unique', why), {}, tap)]); assert.match(t.headline, /"Apple"/); assert.match(t.ask, /Update the test/); assert.deepEqual(t.answers, {}); }
  // With several of them, the step to write can be copied.
  const seven = 'button name="Delete" (10,20 30x40)', many = told([after(at('text="Delete"', 'unique', candidates(2), `  - ${seven}`, `  - ${seven}`, sayRow('{ text: Delete, row: Apple }')), {}, tap)]);
  assert.match(many.answers.Yes!, /- tap: \{ text: Delete, row: Apple \}/);
});

test('A question of the app that the test does not answer is one step to add', () => {
  const { engine: m, run: r } = say(), add = '- dialog: { text: "Delete\\nthis?", answer: accept }';
  const t = told([after({ error: m.asking('Delete\nthis?', add), stop: { why: 'test' } })]);
  assert.equal(t.headline, 'The app asked "Delete\nthis?", and the test does not answer.');
  assert.match(t.answers.Yes!, /line 6 of tests\/save\.yaml.*\| - dialog: \{ text: "Delete\\nthis\?", answer: accept \}$/);
  assert.equal(t.answers['No, or not sure'], SEND);
  // The test may also have no check. The question comes first, because the test cannot be right without an answer.
  for (const flaws of [[r.leftAsking('Delete it?', add)], [r.noChecks, r.leftAsking('Delete it?', add)]]) {
    const end = told([after({}, { status: 'failed', flaws })]);
    assert.equal(end.headline, 'The app asked "Delete it?", and the test does not answer.');
    assert.match(end.answers.Yes!, /^Add this step at the end of the test: tests\/save\.yaml\./);
  }
});

test('A step for a window says what is wrong with it', () => {
  const m = say().engine, at = (condition: Condition, line: string, words = 'Delete it?') => told([after(stop(m.dialog(words), condition, line), {}, say().step.dialog('accept', words))]);
  assert.equal(at('matches', m.otherDialog('"Delete 2 orders?"')).headline, 'The window of the app says "Delete 2 orders?", not "Delete it?".');
  assert.equal(at('asked', m.otherDialog('"Not saved"')).headline, 'The window of the app says "Not saved", not "Delete it?".');
  assert.equal(at('asked', m.noDialog).headline, 'The app did not open a window that says "Delete it?".');
  assert.equal(at('asked', m.noDialog, '').headline, 'The app did not open a window to answer.');
  const own = at('asked', m.ownDialog('"Delete it?"'));
  assert.match(own.headline, /^"Delete it\?" is on the page itself, not in a window of the browser\./);
  assert.match(own.ask, /^Update the test/);
  const which = told([after({ error: `${m.dialog('Delete it?')}: ${m.sayAnswer('- dialog: { text: "Delete it?", answer: accept }')}`, stop: { why: 'test' } })]);
  assert.match(which.headline, /^The window has more than one button\./);
});

test('For text that must stay the way it is, says what happened to it, or that it never was there', () => {
  const m = say().engine, titles = ['Open the app', 'Tap Add', say().step.checkStill('1 item left')], t = (last: Partial<StepResult>) => told([ran('blank', titles, [{}, {}, last])]);
  assert.equal(t(seen('1 item left', m.appeared('"2 items left"', ''))).headline, '"1 item left" was not on the screen. After the last tap, this came up: "2 items left".');
  const never = t(stop(m.check('text="1 item left"'), 'matches', m.notBefore('text="1 item left"', 'Tap Add')));
  assert.equal(never.headline, '"1 item left" was not on the screen before "Tap Add" either, so it cannot have stayed.');
  assert.equal(never.ask, 'still is for what was there before and must stay. If this text should come up, write visible instead: line 6 of tests/blank.yaml.');
  const people = forPeople(html([ran('blank', titles, [{}, { closed: [say().run.left] }, { remark: m.onlyStill }])]));
  assert.match(people, /Tap Add .{0,20}The browser asked whether to leave the page/);
  assert.match(people, /1 item left: still there .{0,20}This only checked that nothing changed\. It would also pass if the button did nothing at all/);
});

test('If the config file has the window in other words, says so, and that the line has to be corrected', () => {
  const m = say().engine, near = covered(['We use cookies here', 'Close'], false, [m.popupNear('We use cookies', 'We use cookies here')]);
  assert.match(near.answers['It only comes up sometimes']!, /^Correct the line in mimicproof\.config\.yaml, in the list named popups under "shop"\. .* \| - \{ visible: We use cookies here, tap: Close \}$/);
  assert.ok(near.facts.some((f) => f.includes('a window is written as "We use cookies", but the one in the way says "We use cookies here"')), near.facts.join('\n'));
  const other = covered(['We use cookies here', 'Close'], false, [m.popupNone('"Special offer"', '"We use cookies here", "Close"')]);
  assert.match(other.answers['It only comes up sometimes']!, /^Add the line that closes it/);
  assert.ok(other.facts.some((f) => f.includes('Written there: "Special offer"')), other.facts.join('\n'));
});

test('For a list behind an ordinary button, says that there is one and what to write', () => {
  const m = say().engine, box = (button: string, option: string, code = false) => { const t = ran('ship', ['Open the app', say().step.choose('Shipping', 'Express')], [{}, stop(m.choose(m.field('Shipping')), 'exists', m.buttonList('Shipping', button, option))]); return told([{ ...t, steps: t.steps.map((s) => ({ ...s, code })) }]); };
  const t = box('{ role: button, name: Pick one }', 'Express');
  assert.equal(t.headline, 'There was no list to choose from called "Shipping" on the screen, but there was a button.');
  assert.equal(t.ask, 'Tap the button "Pick one" in the app. Does a list open?');
  assert.deepEqual(t.answers, { Yes: 'The app draws this list itself. In the test, write these two steps in place of line 5 of tests/ship.yaml: | - tap: { role: button, name: Pick one } | - tap: Express', 'No, or not sure': SEND });
  const odd = box('{ role: button, name: "Pick: one, or \\"two\\"" }', '"Express: 2"');
  assert.equal(odd.ask, 'Tap the button "Pick: one, or \\"two\\"" in the app. Does a list open?');
  assert.match(box('{ role: button, name: "Pick: one, or two" }', 'Express', true).answers.Yes!, /\| await app\.tap\(\{ role: "button", name: "Pick: one, or two" \}\) \| await app\.tap\(\{ text: "Express" \}\)$/);
  // A button without a name is only known by its ID, which means nothing to people.
  assert.equal(box('{ id: ship-box }', 'Express').ask, 'Tap the button "Shipping" in the app. Does a list open?');
});

test('A request that got no answer is told, unless a test that passed has it as well and nothing was to be saved', () => {
  const m = say().engine, waits = (to: string) => error(say().run.silent(to), { unanswered: true, at: 1_000 }), idle = (e: RunEvent) => after(seen('Saved', m.lastTapped('button name="Save" (24,135 64x40)')), { events: [e] });
  const passed = (to: string): Ran => { const r = ran('fine', ['Open the app'], [{}]); return { ...r, result: { ...r.result, status: 'passed', silent: [say().run.silent(to)] } }; };
  const list = 'GET http://localhost:3000/api/items', save = 'POST http://localhost:3000/api/items';
  for (const [to, shown] of [[list, 'GET /api/items'], [save, 'POST /api/items']] as const) {
    const t = told([idle(waits(to))]);
    assert.match(t.headline, new RegExp(`No answer came from the server: ${shown}\\.$`));
    assert.ok(t.ask.startsWith(SEND), t.ask);
    assert.deepEqual([t.answers, t.brief], [{}, 'No answer from the server']);
  }
  assert.doesNotMatch(told([idle(waits(list)), passed(list)]).headline, /No answer/);
  assert.match(told([idle(waits(save)), passed(save)]).headline, /No answer/);
});

test('For a button that may only come up under the mouse, asks just that, and says which step to add', () => {
  const m = say().engine, hidden = (row: string, code = false) => { const t = ran('todo', ['Open the app', say().step.tap(`Delete (${row})`)], [{}, stop(m.tap(`name="Delete" row="${row}"`), 'visible', 'button name="Delete" (0,0 0x0)', m.overRow(/^[\w ]+$/.test(row) ? row : JSON.stringify(row)))]); return told([{ ...t, steps: t.steps.map((s) => ({ ...s, code })) }]); };
  const t = hidden('Bread');
  assert.equal(t.headline, 'Could not tap "Delete". It was there, but people could not see it.');
  assert.equal(t.ask, 'Move the mouse over "Bread" in the app. Does "Delete" come up?');
  assert.deepEqual(t.answers, { Yes: 'Add this step to the test, right before line 5 of tests/todo.yaml. Then the mouse is there: | - tap: Bread', 'No, or not sure': SEND });
  // A button that is hidden together with its name cannot be found by it.
  const nameless = told([ran('todo', ['Open the app', say().step.tap('Delete (Bread)')], [{}, stop(m.tap('name="Delete" row="Bread"'), 'exists', `${m.lookingFor('name="Delete" row="Bread"')}\n  ${m.rowHas('Bread', '"Bread"')}`, m.overRow('Bread'))])]);
  assert.match(nameless.headline, /^Could not tap "Delete"/);
  assert.deepEqual([nameless.ask, nameless.answers], [t.ask, t.answers]);
  assert.match(hidden('Bread: 2').answers.Yes!, /\| - tap: "Bread: 2"$/);
  assert.match(hidden('Bread', true).answers.Yes!, /\| await app\.tap\(\{ text: "Bread" \}\)$/);
});

test('A box that the app has unchecked again is told, and what to do if it should', () => {
  const m = say().engine, t = told([after(stop(m.check('text="Get news"'), 'matches', m.differs(m.checked, 'true', 'false'), m.turnedBack))]);
  assert.equal(t.headline, '"Get news" was as expected right after the last action, but then the app changed it back.');
  assert.equal(t.ask, 'Should the app change this back by itself?');
  assert.match(t.answers.Yes!, /^Leave out this check and check something that stays: /);
  assert.equal(t.answers['No, or not sure'], SEND);
});

