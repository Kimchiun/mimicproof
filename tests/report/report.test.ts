import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import type { RunEvent } from '../../src/core/run.ts';
import { say, setLanguage } from '../../src/i18n/index.ts';
import { again, collect, hiding, type Run } from '../../src/report/data.ts';
import { explain } from '../../src/report/explain.ts';
import { page } from '../../src/report/html.ts';
import { junit } from '../../src/report/junit.ts';
import { nameOf, saveJunit, saveReport } from '../../src/report/save.ts';
import { finished, MARKS } from '../../src/report/words.ts';
import { CWD, hides, png, ran, renamed, run } from './sample.ts';

afterEach(() => { setLanguage('option', undefined); });
const make = (all: Run, write = page) => { const redact = hiding(all.ran); return finished(write(collect(all, redact)), redact); };
const html = (all: Run) => make(all)!;
/** What people can read without opening the part for developers. */
const open = (page: string) => page.slice(page.indexOf('<body')).replace(/<details class="dev">[\s\S]*?<\/details>/g, '').replace(/<code class="cmd">.*?<\/code>/g, '').replace(/<[^>]*>/g, ' ');
const told = (all: Run, i = 0) => { const t = explain(collect(all, hiding(all.ran)).tests[i]!), show = (w: { text: string }) => w.text.replace(MARKS, ''); return { headline: show(t.headline), ask: show(t.ask), answers: t.answers.map(([a, b]) => `${show(a)}: ${show(b)}`), facts: t.facts.map(show), boxes: t.boxes }; };
const event = (message: string, at = 0, source: RunEvent['source'] = 'app', more: Partial<RunEvent> = {}): RunEvent => ({ at, source, level: 'error', message, late: false, ...more });

/** Every place that text from outside can come from has a word of its own. */
const everywhere = () => run([
  ran('ZQname & <script>alert(1)</script>', ['ZQtitle-one <b>', 'ZQtitle-two', 'ZQtitle-three'], [{}, { ...renamed, error: renamed.error!.replaceAll('Pay', 'ZQpay<i>'), stop: { ...renamed.stop!, detail: renamed.stop!.detail!.replaceAll('Pay', 'ZQpay<i>') } }], {
    picture: png(1280, 800), notes: ['ZQnote "<u>" id="ZQid"'], flaws: ['ZQflaw <s>'], events: [event('ZQevent <img src=x onerror=alert(1)>')],
  }, { app: 'ZQapp', address: 'http://ZQhost/<x>' }),
  ran('ZQpassed', ['ZQstep'], undefined, { notes: ['ZQquiet'], events: [event('ZQlater')] }),
  ran('ZQblocked', ['ZQopen'], [{ error: 'ZQreason', stop: { why: 'test' } }], { status: 'blocked' }),
], { version: 'ZQversion', options: ['--device', 'ZQdevice'], skipped: [{ file: join(CWD, 'ZQfile.yaml'), error: `${join(CWD, 'ZQfile.yaml')}:3: ZQwrong` }] });

for (const [name, write] of [['The report', page], ['The JUnit file', junit]] as const) test(`${name} marks and escapes everything that comes from outside`, () => {
  const all = everywhere(), marked = write(collect(all, hiding(all.ran)));
  let depth = 0;
  for (const [c] of marked.matchAll(MARKS)) { depth += c === '\uFDD0' || c === '\uFDD2' ? 1 : -1; assert.ok(depth === 0 || depth === 1, 'marks within marks'); }
  assert.equal(depth, 0);
  assert.doesNotMatch(marked.replace(/\uFDD0[^\uFDD1]*\uFDD1|\uFDD2[^\uFDD3]*\uFDD3/g, ''), /ZQ/);
  const file = finished(marked, (s) => s)!;
  for (const word of ['name', 'title-one', 'pay', 'note', 'flaw', 'event', 'reason', 'wrong']) assert.match(file, new RegExp(`ZQ${word}`), word);
  assert.doesNotMatch(file, /<(?:script|img src=x|i>|b>ZQ|u>|s>|x>)|[\uFDD0-\uFDD3]/);
});

test('The report has no scripts, no links to other places and no styles outside its one sheet', () => {
  const file = html(everywhere()), shell = file.replace(/data:image\/[^"]*/g, '').replace(/&lt;[\s\S]*?&gt;/g, '');
  assert.doesNotMatch(shell, /<script|\son\w+=|\sstyle=|<link(?! rel="icon")|@import|url\(/);
  for (const [, to] of shell.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(to!, /^(?:#.*)?$/);
  assert.match(file, /default-src 'none'; img-src data:; style-src 'sha256-/);
});

test('A secret that was only used in a later test is also hidden in the earlier ones', () => {
  const first = ran('first', ['Check hunter2 & co: visible'], undefined, { notes: ['saw hunter2 & co'], redact: (s) => s }), last = ran('last', ['Open the app'], undefined, { redact: hides('hunter2 & co') });
  for (const write of [page, junit]) { const file = make(run([first, last]), write)!; assert.ok(file); assert.doesNotMatch(file, /hunter2/); }
});

test('A secret of one platform is hidden in the tests of the other', () => {
  const web = ran('web', ['Tap s3cret'], undefined, { redact: (s) => s }), phone = ran('phone', ['Tap b4nana'], undefined, { redact: hides('s3cret') }, { platform: 'android' });
  assert.doesNotMatch(html(run([web, phone])), /s3cret/);
});

test('Our own words are not taken for a secret, and hidden values are not hidden twice', () => {
  for (const secret of ['test', 'value', 'passed', 'hidden', 'div', '1']) {
    const file = html(run([ran('Log in', ['Open the app', `Check ${secret}: visible`], undefined, { redact: hides(secret) })]));
    assert.match(file, /Check \(hidden value\): visible/, secret);
    assert.match(file, /1 passed/);
  }
});

test('Hides a secret that is still in the text when the file is put together, also behind the codes of HTML', () => {
  const report = collect(run([ran('Log in', ['Open the app', 'Check a<b&"c": visible'], undefined, { notes: ['saw a<b&"c"'] })]), (s) => s);
  for (const write of [page, junit]) {
    const file = finished(write(report), hides('a<b&"c"'))!;
    assert.doesNotMatch(file, /a&lt;b/);
    assert.match(file, /\(hidden value\)/);
    assert.match(finished(write(report), hides('something else'))!, /a&lt;b/);
  }
});

test('Writes the report whatever the password is, also when it is a word of the tool, of a file name or of a version', () => {
  for (const secret of ['test', 'node', 'login', 'web', '1904', '0.1.0', 'button', 'line', 'yaml', 'platform', 'localhost']) {
    const result = { redact: hides(secret), notes: [`saw ${secret}`] }, all = run([ran('login', ['Open the app', 'Tap Pay'], [{}, renamed], result), ran('b', ['Open the app'], undefined, result)]);
    const file = make(all), xml = make(all, junit);
    assert.ok(file && xml, secret);
    assert.match(file, /npx mimicproof test tests\/login\.yaml --platform web/, secret);
    assert.match(file, /line 5 of tests\/login\.yaml/, secret);
    assert.match(xml, /file="tests\/login\.yaml"/, secret);
    assert.match(xml, /<testsuite name="web"/, secret);
    for (const text of [file, xml]) { assert.match(text, /saw \(hidden value\)/, secret); assert.doesNotMatch(text, new RegExp(`saw ${secret}`)); }
  }
});

test('Does not write a file with a secret that cannot be hidden', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mimicproof-report-'));
  try {
    const late = run([ran('Log in', ['Open the app', 'Check open sesame: visible'], undefined, { redact: (s) => s.replace(/sesame/g, 'sesame.') })], { root });
    await assert.rejects(saveReport(late), /secret/i);
    await assert.rejects(saveJunit(late, join(root, 'junit.xml')), /secret/i);
    assert.deepEqual(await readdir(root), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Every run gets a file of its own, also when several end in the same minute', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mimicproof-report-'));
  try {
    const all = run([ran('Log in', ['Open the app'])], { root }), paths = await Promise.all([saveReport(all), saveReport(all), saveReport(all)]);
    assert.equal(new Set(paths).size, 3);
    assert.deepEqual((await readdir(join(root, 'mimicproof-report'))).sort(), ['1224-0705-2.html', '1224-0705-3.html', '1224-0705.html']);
    assert.equal(nameOf(new Date(2026, 0, 2, 3, 4)), '0102-0304');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('The JUnit file goes where it was asked for and replaces the one from the last run', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mimicproof-report-')), path = join(root, 'out', 'junit.xml');
  try {
    await saveJunit(run([ran('one', ['Open the app'])]), path);
    await saveJunit(run([ran('two', ['Open the app'])]), path);
    const file = await readFile(path, 'utf8');
    assert.match(file, /name="two"/);
    assert.doesNotMatch(file, /name="one"/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('Shows the failed tests first and the ones with something to read before the other passed ones', () => {
  const all = run([ran('fine', ['a']), ran('noted', ['a'], undefined, { notes: ['look'] }), ran('stuck', ['a'], [{ error: 'x', stop: { why: 'environment' } }], { status: 'blocked' }), ran('broken', ['a'], [renamed])], { skipped: [{ file: join(CWD, 'typo.yaml'), error: 'wrong' }] });
  assert.deepEqual(collect(all, (s) => s).tests.map((t) => t.name), ['broken', 'stuck', 'typo.yaml', 'noted', 'fine']);
  const file = html(all);
  assert.match(file, /5 tests: <span class="no">1 failed<\/span>, <span class="">1 could not be checked<\/span>, <span class="">1 not run<\/span>, <span class="ok">2 passed<\/span>/);
});

test('Counts what there is to look at in the app apart from the tests that need a change, and shows the app first', () => {
  const said = { for: 'app', note: 'It said no' } as const, stale = { for: 'test', note: 'It was there before' } as const, note = (...tasks: (typeof said | typeof stale)[]) => ({ notes: tasks.map((t) => t.note), tasks });
  // The third one has something of both. The last task is only for an AI tool, so the report has nothing about it.
  const all = run([ran('plain', ['Open the app']), ran('stale', ['Open the app'], undefined, note(stale)), ran('both', ['Open the app'], undefined, note(stale, said)), ran('quiet', ['Open the app'], undefined, { tasks: [{ for: 'test', own: 'Told to an AI tool' }] })]);
  const text = open(html(all)).replace(/\s+/g, ' ');
  assert.match(text, /4 tests: 4 passed \(1 to look at in the app ?, 1 where the test needs a change ?\)/);
  assert.doesNotMatch(text, /Told to an AI tool/);
  assert.deepEqual(collect(all, hiding(all.ran)).tests.map((t) => t.name.replace(MARKS, '')), ['both', 'stale', 'plain', 'quiet']);
});

test('Says what was done, where it stopped and how long each step took', () => {
  const file = html(run([ran('Pay', ['Open the app', 'Tap Pay', 'Check Done: visible'], [{ ms: 1_240 }, { ...renamed, ms: 10_020 }])]));
  assert.match(file, /aria-label="3 steps\. It stopped at step 2"/);
  assert.match(file, /Open the app <span class="w">line 4<\/span><\/span><span class="t">1\.2s/);
  assert.match(file, /<li class="stop">.*?Stopped here: <\/span>Tap Pay <span class="w">line 5<\/span><\/span><span class="t">10\.0s/);
  assert.match(file, /<li class="off">.*?Check Done: visible <span class="w">line 6<\/span><\/span><span class="t"><\/span>/);
  assert.match(file, /npx mimicproof test tests\/Pay\.yaml --platform web/);
});

test('Tells in two sentences what happened and asks one question', () => {
  const t = told(run([ran('Pay', ['Open the app', 'Tap Pay'], [{}, renamed])]));
  assert.equal(t.headline, 'Could not tap "Pay". It was not on the screen, but something similar was: "Pay later" (button).');
  assert.equal(t.ask, 'Does "Pay later" (button) do the same thing as "Pay", with only its name changed?');
  assert.deepEqual(t.answers, ['Yes: Update the test: line 5 of tests/Pay.yaml.', 'No, or not sure: Send this file to a developer.']);
  assert.deepEqual(t.boxes, [{ x: 438, y: 500, width: 404, height: 44 }]);
});

test('IDs, places and the code of a test file are only in the part for developers', () => {
  const stop = (condition: 'exists' | 'receives-touch', what: string, detail: string) => ({ error: `${what}: ${condition === 'exists' ? 'the element is not on the screen' : 'another element is in the way'}. ${detail}`, stop: { why: 'app' as const, condition, detail } });
  const file = html(run([
    ran('a', ['Tap Pay'], [renamed]),
    ran('b', ['Tap Pay'], [stop('receives-touch', 'Tap text="Pay"', 'button id="pay-7" name="Pay" (438,500 404x44)\n  In the way: <div id="veil-3" class="veil">')]),
    ran('c', ['Tap Delete'], [stop('exists', 'Tap text="Delete"', 'Nothing on the screen reads "Delete", but there is a button with that name, shown as a picture. To use it, write tap: { role: button, name: Delete }')]),
  ]));
  assert.doesNotMatch(open(file), /pay-7|438,500|404x44|veil|&lt;div|role:|text=/);
  for (const word of ['pay-7', '438,500', 'veil-3', 'role: button, name: Delete']) assert.ok(file.includes(word), word);
  assert.match(open(file), /What to write is under &quot;For developers&quot;/);
});

test('Asks about the typed values when a message came up in place of the next screen', () => {
  const detail = 'Looking for: text="Products"\n  Text that appeared after the last tap: "Wrong email or password"', failed = { error: `Check text="Products": the element is not on the screen. ${detail}`, stop: { why: 'app' as const, condition: 'exists' as const, detail } };
  const all = ran('login', ['Type into Password', 'Tap Log in', 'Check Products: visible'], [{}, {}, failed]);
  all.steps[0]!.typed = { env: 'SHOP_PASSWORD' };
  const t = told(run([all]));
  assert.equal(t.headline, '"Products" was not on the screen. After the last tap, this came up: "Wrong email or password".');
  assert.equal(t.ask, 'Type values that you know into "Password" in the app by hand. Does it work?');
  assert.deepEqual(told(run([ran('menu', ['Tap Log in', 'Check Products: visible'], [{}, failed])])).ask, 'Should "Wrong email or password" come up at this point?');
});

test('A window that came up after the last action may be why the test stopped, but not one that the test has a step for', () => {
  const detail = 'Looking for: text="Deleted"\n  Last tapped: button name="Delete" (8,10 55x21). The text on the screen is now the same as before', failed = { error: `Check text="Deleted": the element is not on the screen. ${detail}`, stop: { why: 'app' as const, condition: 'exists' as const, detail } };
  const came = (dialog: string, more: object) => event(`A dialog appeared: "${dialog}"`, 0, 'app', { level: 'info', dialog, ...more }), steps = ['Tap Delete', 'Check Deleted: visible'];
  const line = (dialogs: ReturnType<typeof came>[]) => told(run([ran('x', steps, [{}, failed], { dialogs })])).headline;
  assert.equal(line([came('Empty it?', {}), came('Try again later', { late: true })]), '"Deleted" was not on the screen. The app showed a message in a dialog: "Try again later".');
  for (const dialogs of [[], [came('Empty it?', {})], [came('Delete it?', { late: true, usual: true })]]) assert.equal(line(dialogs), '"Deleted" was not on the screen. After "Delete" (button) was tapped, the text on the screen is now the same as before.');
});

test('Says for a list what is in it, and does not call its lines elements on the screen', () => {
  const m = say().engine, box = 'combobox id="s" name="Shipping" (8,86 90x21)';
  const list = (condition: 'offered' | 'enabled' | 'unique' | 'visible', ...lines: string[]) => told(run([ran('list', ['Open the app', 'Choose Drone from Shipping'], [{}, { error: `${m.failure(m.choose(m.field('Shipping')), say().condition[condition], [box, ...lines].join('\n  '))}\n  ${m.waited('10.0', '')}`, stop: { why: 'app', condition, detail: [box, ...lines].join('\n  ') } }])]));
  const missing = list('offered', m.noOption('Drone', '"Standard", "Express"', 3)), off = list('enabled', m.optionOff('Drone')), group = list('offered', m.noGroup('Air', '"Land", "Sea"', 0)), twice = list('unique', m.sameOption('Drone', '"Land", "Sea"'), m.sayUnder('Shipping', 'under: Land, option: Drone')), hidden = list('visible', m.hiddenBox), other = list('visible', m.chooseInstead('Shipping', 'Drone'));
  assert.equal(missing.headline, 'Could not choose from "Shipping". "Drone" is not in the list. It has: "Standard", "Express" and 3 more.');
  assert.match(missing.ask, /another name/);
  assert.equal(off.headline, 'Could not choose from "Shipping". "Drone" is in the list, but it cannot be chosen now.');
  assert.equal(group.headline, 'Could not choose from "Shipping". The list has no heading "Air". It has: "Land", "Sea".');
  assert.match(group.ask, /heading/);
  assert.equal(twice.headline, 'Could not choose from "Shipping". "Drone" is in the list more than once, under "Land", "Sea".');
  assert.match(twice.ask, /For developers/);
  assert.match(hidden.headline, /Tap the box that people see, then tap the option\.$/);
  assert.equal(other.headline, 'Could not choose from "Shipping". This is a list to choose from.');
  for (const t of [missing, off, group, twice, hidden, other]) assert.doesNotMatch(JSON.stringify(t), /\{ from|elements on/);
});

test('A full stop within a name does not cut the sentence', () => {
  const t = told(run([ran('x', ['Open the app'], undefined, { status: 'failed', flaws: ['After "Tap Save. And go", this test only checks that something is gone. An empty screen would pass too. Add a check'] })]));
  assert.equal(t.headline, 'After "Tap Save. And go", this test only checks that something is gone. An empty screen would pass too.');
});

test('A file with a mistake says where it is, also when it is in another file', () => {
  const all = run([], { skipped: [{ file: join(CWD, 'tests', 'order.yaml'), error: `${join(CWD, 'tests', 'login.yaml')}:7: There is no "click" command. Did you mean tap? Commands: open, tap` }] }), t = told(all);
  assert.equal(t.headline, 'There is no "click" command. Did you mean tap?');
  assert.equal(t.ask, 'Correct the file and run it again: line 7 of tests/login.yaml.');
  assert.deepEqual(t.facts, ['Commands: open, tap']);
});

test('One cause that stops every test is shown once', () => {
  const down = { error: 'Could not connect to http://localhost:3000/. Is it running?', stop: { why: 'environment' as const } }, all = ['a', 'b', 'c'].map((n) => ran(n, ['Open the app'], [down], { status: 'blocked' }));
  const file = html(run([...all, ran('d', ['Tap Pay'], [renamed])]));
  assert.equal(file.match(/<article/g)?.length, 2);
  assert.match(file, /tests\/a\.yaml tests\/b\.yaml tests\/c\.yaml --platform web/);
});

test('The same error of the app is shown once with a count, and a flood of errors is cut', () => {
  const events = [...Array.from({ length: 300 }, () => event('Same thing', 1_500)), ...Array.from({ length: 50 }, (_, i) => event(`Number ${i}`, 2_500))];
  const [t] = collect(run([ran('noisy', ['a', 'b', 'c'], undefined, { events })]), (s) => s).tests;
  assert.deepEqual(t!.events[0], { source: 'app', message: 'Same thing', times: 300, step: 2 });
  assert.equal(t!.events.length, 20);
  assert.equal(t!.moreEvents, 31);
  assert.ok(collect(run([ran('long', ['a'], undefined, { events: [event('x'.repeat(1e6))] })]), (s) => s).tests[0]!.events[0]!.message.length < 5_000);
});

test('Folders of this computer, the login in an address and its query are not in the file', () => {
  const inHome = join(homedir(), 'secret-project'), t = ran('x', ['a'], undefined, { notes: [`${join(CWD, 'a.png')} ${join(inHome, 'b.png')}`] }, { address: 'https://kim:pw@example.com/shop?token=abc#top' });
  const file = html(run([t]));
  assert.ok(!file.includes(homedir()) && !file.includes(CWD));
  assert.doesNotMatch(file, /kim:|token=abc|#top/);
  assert.match(file, /https:\/\/example\.com\/shop/);
});

test('Quotes only what a terminal would split', () => {
  const report = collect(run([ran('x', ['a'], undefined, {}, { file: join(CWD, 'my tests', 'log in.yaml') })], { options: [] }), (s) => s);
  assert.equal(again(report, report.tests).text.replace(MARKS, ''), 'npx mimicproof test "my tests/log in.yaml"');
});

test('A long test folds the steps long before the stop', () => {
  const titles = Array.from({ length: 60 }, (_, i) => `Tap ${i + 1}`), file = html(run([ran('long', titles, [...Array.from({ length: 39 }, () => ({})), renamed])]));
  assert.match(file, /class="path long"/);
  assert.match(file, /<details><summary class="small">.*?34.*?<\/summary>/);
});

test('Shows a place on the picture only where the picture is', () => {
  const shows = (width: number, height: number) => /<rect/.test(html(run([ran('x', ['Tap Pay'], [renamed], { picture: png(width, height) })])));
  assert.equal(shows(1280, 800), true);
  assert.equal(shows(300, 300), false);
  assert.match(html(run([ran('x', ['Tap Pay'], [renamed], { picture: new Uint8Array([1, 2, 3]) })])), /class="body alone"/);
});

test('Tells apart in the JUnit file what failed, what could not be checked and what did not run', () => {
  const xml = make(run([
    ran('ok', ['Open the app']), ran('Pay "now"', ['Open the app', 'Tap Pay'], [{}, renamed], { notes: ['look\nhere'] }), ran('down', ['Open the app'], [{ error: 'Could not connect', stop: { why: 'environment' } }], { status: 'blocked' }),
    ran('phone', ['Open the app'], undefined, {}, { platform: 'android' }),
  ], { skipped: [{ file: join(CWD, 'v1.2', 'typo.yaml'), error: 'wrong' }] }), junit)!;
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<testsuites name="MimicProof" tests="5" failures="1" errors="2" skipped="0" time="12\.300">/);
  assert.match(xml, /<testsuite name="web" tests="3" failures="1" errors="1" skipped="0" time="\d\.\d{3}" timestamp="[\dT:-]{19}">/);
  assert.match(xml, /<testsuite name="android" tests="1" failures="0" errors="0"/);
  assert.match(xml, /<testcase name="ok" classname="tests\/ok" file="tests\/ok\.yaml" time="0\.500"\/>/);
  assert.match(xml, /<testcase name="Pay &quot;now&quot;"[^>]*>\n\s+<failure message="Could not tap &quot;Pay&quot;\.[^"]*" type="exists">/);
  assert.match(xml, /<error message="[^"]*" type="environment">/);
  assert.match(xml, /classname="v1_2\/typo" file="v1\.2\/typo\.yaml"[^>]*>\n\s+<error message="wrong\." type="not-run">/);
  assert.doesNotMatch(xml, /="[^"]*\n[^"]*"/);
});

test('Speaks Korean when asked to', () => {
  setLanguage('option', 'ko');
  const error = renamed.error!.replace('Tap text="Pay": the element is not on the screen.', '탭 text="Pay": 화면에 없음.'), file = html(run([ran('x', ['a'], [{ ...renamed, error }]), ran('y', ['a'])]));
  assert.match(file, /<html lang="ko">/);
  assert.match(open(file), /2개 가운데|테스트 2개/);
  assert.match(open(file), /[가-힣]/);
  assert.doesNotMatch(open(file), /What to do next|Failed|Passed|Send this file/);
});

test('Keeps a control character out of the files', () => {
  const all = run([ran('bell\x07 \x1b[31mred\x1b[0m \uFFFF \uD800', ['a'])]);
  for (const write of [page, junit]) assert.doesNotMatch(make(all, write)!, /[\0-\x08\x0b\x0c\x0e-\x1f\uffff\ud800-\udfff]/);
});
