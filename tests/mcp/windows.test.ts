import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { say } from '../../src/i18n/index.ts';
import { Project, configFor, connect, site, stopBrowsers, type Said, type Site, type Tool } from './tool.ts';

// Questions and messages in windows of the browser, windows that only come up now and then, and elements that are told apart by their row.
const ORDERS = `<!doctype html><h1>Orders</h1><h2 id=said>Ready</h2>
<table><tr><td>Mina Kim<td><button onclick="said.textContent = confirm('Delete the order of Mina Kim?') ? 'Deleted' : 'Kept'">Delete</button><tr><td>Bo Lee<td><button>Delete</button></table>
<ul><li><h3>Apple</h3><button>Edit</button><li><h3>Pear</h3><button>Edit</button></ul>
<div><section><a href="/r?token=tick-4242">https://shop.example/r?token=tick-4242</a><button>Open</button></section><section><a href="/s">Other</a><button>Open</button></section></div>
<label>Coupon <input id=coupon value=typed-by-mina></label>
<button onclick="said.textContent = confirm('Use ' + coupon.value + '?') ? 'Used' : 'Unused'">Use</button>
<button onclick="setTimeout(() => { said.textContent = confirm('Still there, Mina?') ? 'Here' : 'Away' }, 1200)">Later</button>
<button onclick="for (;;);">Freeze</button>
<button onclick="alert('Saved for Mina Kim'); said.textContent = 'Told'">Save</button>
<button onclick="location.href = '//localhost:' + document.body.dataset.away">Leave</button>
<button onclick="location.href = '//localhost:' + document.body.dataset.away + '/back'">Check</button>`;
const OFFER = `<!doctype html><h1>Shop</h1><button onclick="this.textContent = 'Paid'">Pay</button>
<div style="position:fixed;inset:0;background:#fff"><p>Special offer</p><p>Only for Mina Kim</p><button onclick="this.parentNode.remove()">Close</button></div>`;
const PRIVATE = /Mina|Bo Lee|typed-by|tick-4242/;

let app: Site, away: Site, p: Project, t: Tool;
const all: Said[] = [], call = async (name: string, args: Record<string, unknown> = {}) => { const r = await t.call(name, args); all.push(r); return r; }, step = (s: string) => call('do_step', { step: s });
const uses = (r: Said) => ((r.app?.screen ?? r.app?.changed?.new ?? []) as { use?: string }[]).flatMap((i) => i.use ?? []);
const config = (offer = '') => configFor({ shop: { url: app.url }, trial: { url: app.url, more: '    test_only: true\n    ai: text\n' }, hello: { url: `${app.url}hello` }, offer: { url: `${app.url}offer`, more: offer } }, 'timeoutMs: 1500\n');
before(async () => {
  away = await site((path) => (path === '/back' ? `<h1>Mail</h1><script>console.error("No mail for Mina"); alert("Mina has mail"); location.href = "${app.url}"</script>` : '<h1>Mail</h1><script>confirm("Read the mail of Mina?")</script>'));
  app = await site((path) => (path === '/offer' ? OFFER : path === '/via' ? `<script>location.href = 'http://localhost:${away.port}/back'</script>` : path === '/hello' ? '<h1>Hello</h1><h2 id=mode>Light</h2><script>if (confirm("Dark, Mina?")) mode.textContent = "Dark"</script>' : ORDERS.replace('<h1>', `<body data-away=${away.port}><h1>`)));
  p = await Project.create({
    'mimicproof.config.yaml': config(),
    'silent.yaml': 'app: shop\nsteps:\n  - open\n  - tap: { text: Delete, row: Mina Kim }\n  - expect: { visible: Deleted }\n',
    'open-end.yaml': 'app: trial\nsteps:\n  - open\n  - expect: { visible: Orders }\n  - tap: { text: Delete, row: Mina Kim }\n',
  });
  t = await connect(p);
});
after(async () => { await t.close(); await Promise.all([app.close(), away.close()]); await p.remove(); });
beforeEach(async () => { all.length = 0; await p.write('mimicproof.config.yaml', config()); for (const a of ['shop', 'hello', 'offer']) await p.let(a, 'names'); await p.let('trial', 'text'); });
/** The row is known to the AI tool, since the test has it from the user. What it wrote itself comes back to it. */
const ASK = 'tap: { text: Delete, row: Mina Kim }';
const kept = (r: Said) => JSON.stringify([{ ...r.own, steps: 0, failedStep: 0, notDone: 0, draft: 0 }, r.app, r.on]);

test('With names only, a question is told without its words, and the answer goes on where the app was', async () => {
  await call('open_app', { app: 'shop' });
  const asked = await step(ASK);
  assert.deepEqual([asked.error, asked.own.result, asked.own.answers, asked.app], [false, 'done', ['- dialog: accept', '- dialog: dismiss'], undefined], asked.text);
  assert.match(asked.own.asks as string, /asking something in a window/);
  assert.match(asked.own.anyQuestion as string, /also answer if it asks something else/);
  // It is not said to have only test data, so the user decides.
  assert.match(asked.own.askUser as string, /Ask the user what to answer/);
  assert.match((await call('look')).own.asks as string, /asking something/);

  const other = await step('- tap: { text: Edit, row: Apple }\n- expect: { visible: Orders }');
  assert.deepEqual([other.own.result, other.own.failedStep, other.own.notDone, other.own.draftSteps, other.app], ['not done', '- tap: { text: Edit, row: Apple }', ['- expect: { visible: Orders }'], 2, undefined], other.text);
  assert.match(other.own.why as string, /has to be answered first/);
  const wrong = await step('dialog: { text: Delete it?, answer: accept }'), bare = await step('dialog: { text: Delete the order }');
  assert.deepEqual([wrong.own.result, wrong.own.why, wrong.own.why === bare.own.why], ['failed', say().condition.matches, true], wrong.text);
  assert.match((await call('save_test', { file: 'a.yaml', name: 'A' })).own.why as string, /still asking/);
  assert.doesNotMatch(all.map(kept).join(), PRIVATE);

  const done = await step('dialog: dismiss');
  assert.deepEqual([done.own.result, done.own.asks, done.app!.changed.new.map((r: { use: string }) => r.use)], ['done', undefined, ['- expect: { visible: Kept }']], done.text);
  // Several steps at once work as well, and so does starting again while the app asks.
  assert.equal((await step(`- ${ASK}\n- dialog: accept\n- expect: { visible: Deleted }`)).own.draftSteps, 6);
  await step(ASK);
  const again = await call('replace_steps', { from: 2, steps: `- ${ASK}\n- dialog: accept` });
  assert.deepEqual([again.own.result, again.own.draftSteps, again.own.asks], ['done', 3, undefined], again.text);
});

test('With all text, the question and the steps that answer it are told as text of the app', async () => {
  await call('open_app', { app: 'trial' });
  const asked = await step(ASK), lines = asked.app!.answers as string[];
  assert.deepEqual([asked.app!.question, lines, asked.own.answers, asked.own.askUser], ['Delete the order of Mina Kim?', ['- dialog: { text: "Delete the order of Mina Kim?", answer: accept }', '- dialog: { text: "Delete the order of Mina Kim?", answer: dismiss }'], undefined, undefined], asked.text);
  assert.equal(asked.own.anyQuestion, undefined);
  const other = await step('tap: Save');
  assert.match(other.app!.why as string, /The app asks "Delete the order of Mina Kim\?"/);
  assert.doesNotMatch(kept({ ...other, app: undefined }), PRIVATE);
  const done = await step(lines[0]!);
  assert.ok(uses(done).includes('- expect: { visible: Deleted }'), done.text);

  // A question with what is in a field in it, and one from a page that the user was not asked about.
  const field = await step('tap: Use');
  assert.deepEqual([field.app, field.own.answers], [undefined, ['- dialog: accept', '- dialog: dismiss']], field.text);
  await step('dialog: accept');
  const left = await step('tap: Leave');
  assert.match(left.own.asks as string, /asking something/, left.text);
  assert.doesNotMatch(left.text, /mail|Mina/);
  assert.doesNotMatch(all.map((r) => r.text).join(), /typed-by|tick-4242: /);
});

test('What another site has said on the way stays here, also if the app is back before anybody looks', async () => {
  await call('open_app', { app: 'trial' });
  const back = await step('tap: Check');
  assert.deepEqual([back.own.result, back.own.dialogs?.length, back.own.appErrors?.count, back.app?.reported], ['done', 1, 1, undefined], back.text);
  assert.doesNotMatch(back.text, /has mail|No mail/);
  // The app itself is shown, and so is what it says from here on.
  assert.ok(uses(await call('look')).includes('- expect: { visible: Mina Kim }'));
  assert.match((await step('tap: Save')).app!.reported.dialogs[0] as string, /Saved for Mina Kim/);
  await step('expect: { visible: Orders }');
  const saved = await call('save_test', { file: 'd.yaml', name: 'D' });
  assert.equal(saved.own.result, 'saved', saved.text);
  assert.doesNotMatch(saved.text, /has mail|No mail/);
});

test('A question that comes up while the app opens, or by itself, is found as well', async () => {
  const opened = await call('open_app', { app: 'hello' });
  assert.deepEqual([opened.error, opened.own.result, opened.own.answers.length], [false, 'opened', 2], opened.text);
  assert.ok(uses(await step('dialog: accept')).includes('- expect: { visible: Dark }'));
  await call('open_app', { app: 'shop' });
  assert.equal((await step('tap: Later')).own.asks, undefined);
  await new Promise((done) => { setTimeout(done, 1_500); });
  assert.equal((await step('expect: { visible: Orders }')).own.result, 'not done');
  assert.ok(uses(await step('dialog: accept')).includes('- expect: { visible: Here }'));
  assert.doesNotMatch(all.map(kept).join(), PRIVATE);
});

test('If the browser is gone while the app asks, no answer counts as given', async () => {
  await call('open_app', { app: 'shop' });
  await step(ASK);
  await stopBrowsers(t.pid);
  const r = await step('dialog: accept');
  assert.deepEqual([r.error, r.own.result, r.own.draft], [true, 'not done', ['- open: { reset: true }', `- ${ASK}`]], r.text);
});

test('A saved test that does not answer is told as that, and not as a mistake in the app', async () => {
  const silent = (await call('run_tests', { files: ['silent.yaml'] })), one = silent.own.tests[0];
  assert.match(one.why as string, /no step that answers it/);
  assert.match(one.next as string, /dialog: accept/);
  assert.deepEqual([one.result, silent.app], ['failed', undefined]);
  assert.doesNotMatch(silent.text.replaceAll('(Mina Kim)', ''), PRIVATE);
  const open = await call('run_tests', { files: ['open-end.yaml'] });
  assert.match(open.own.tests[0].why as string, /ends without an answer/);
  assert.match(open.own.tests[0].next as string, /at the end of the test/);
  assert.match(open.app!.tests[0].why as string, /still asks "Delete the order of Mina Kim\?"/);
});

test('A test with an answer in it can be saved, and a message of the browser can be its last check', async () => {
  await call('open_app', { app: 'shop' });
  await step(`- ${ASK}\n- dialog: accept`);
  assert.match((await call('save_test', { file: 'b.yaml', name: 'B' })).own.why as string, /no check of its own/);
  await step('expect: { visible: Deleted }');
  assert.equal((await call('save_test', { file: 'b.yaml', name: 'B' })).own.result, 'saved', all.at(-1)!.text);
  assert.match(await p.file('b.yaml'), /- dialog: accept\n/);

  await call('open_app', { app: 'shop' });
  const told = await step('tap: Save');
  assert.match(told.own.dialogs[0] as string, /showed a message/);
  assert.equal((await step('dialog: { text: Saved for Mina }')).own.result, 'failed');
  await call('replace_steps', { from: 2, steps: '- tap: Save\n- dialog: { text: Saved for Mina Kim }' });
  const saved = await call('save_test', { file: 'c.yaml', name: 'C' });
  assert.deepEqual([saved.own.result, saved.own.checks], ['saved', [{ number: 3, check: '- dialog: { text: Saved for Mina Kim }' }]], saved.text);
  assert.ok(existsSync(p.path('c.yaml')));
});

const popups = (tap = 'Close') => config(`    popups:\n      - { visible: Special offer, tap: ${tap} }\n`);
test('A window that was closed as the config file says is told in the words of that file, and nothing else of it', async () => {
  await p.write('mimicproof.config.yaml', popups());
  await call('open_app', { app: 'offer' });
  const paid = await step('tap: Pay');
  assert.deepEqual([paid.own.result, paid.own.closedWindows], ['done', ['Closed the window "Special offer"']], paid.text);
  assert.equal((await step('- expect: { visible: { role: button, name: Paid } }')).own.closedWindows, undefined);
  const saved = await call('save_test', { file: 'pay.yaml', name: 'Pay' });
  assert.deepEqual([saved.own.result, saved.own.closedWindows], ['saved', ['Closed the window "Special offer"']], saved.text);
  assert.deepEqual((await call('run_tests', { files: ['pay.yaml'] })).own.tests[0].closedWindows, ['Closed the window "Special offer"']);
  assert.doesNotMatch(all.map((r) => r.text).join(), PRIVATE);
});

test('A window that could not be closed is told, too, and the user can add one while the app is open', async () => {
  await call('open_app', { app: 'offer' });
  const covered = await step('tap: Pay');
  assert.deepEqual([covered.own.result, covered.own.closedWindows], ['failed', undefined]);
  await p.write('mimicproof.config.yaml', popups('Go away'));
  assert.match((await step('tap: Pay')).own.why as string, /"Special offer" is under popups in mimicproof\.config\.yaml, but there is no "Go away" in that window/);
  await p.write('mimicproof.config.yaml', popups());
  assert.deepEqual((await step('tap: Pay')).own.closedWindows, ['Closed the window "Special offer"']);
  assert.doesNotMatch(all.map((r) => r.text).join(), PRIVATE);
});

test('With names only, the text of a row stays here, unless it is a name itself', async () => {
  const first = await call('open_app', { app: 'shop' }), buttons = first.app!.screen as { use?: string; name?: string; missing?: string; row?: string }[];
  assert.deepEqual(buttons.filter((b) => b.name === 'Delete').map((b) => b.missing), ['withheld', 'withheld'], first.text);
  assert.ok(uses(first).includes('- tap: { text: Edit, row: Apple }') && uses(first).includes('- tap: { text: Edit, row: Pear }'), first.text);
  // The name of a link may have a token in it, also when it tells the row of something else.
  assert.deepEqual(buttons.filter((b) => b.name === 'Open').map((b) => b.missing), ['withheld'], first.text);
  assert.ok(buttons.every((b) => b.row === undefined));

  const several = await step('tap: Delete');
  assert.match(several.own.why as string, /^more than one element matches\n.*add a text from its row: \{ text: \.\.\., row: \.\.\. \}$/, several.text);
  // Whether a row has a part of these words or none of them stays here.
  const part = await step('expect: { visible: { text: Delete, row: Mina } }'), none = await step('expect: { visible: { text: Delete, row: Nobody } }');
  assert.deepEqual([part.own.why, part.app], [none.own.why, undefined]);
  assert.equal((await step('tap: { text: Delete, row: Mina }')).own.why, (await step('tap: { text: Delete, row: Nobody }')).own.why);
  await step('tap: { text: Cancel, row: Apple }');
  await call('look', { find: 'Kim' });
  assert.equal(all.at(-1)!.own.found, '0 elements with "Kim"');
  assert.doesNotMatch(all.map((r) => JSON.stringify([{ ...r.own, failedStep: 0, found: 0 }, r.app])).join(), PRIVATE);
});

test('With all text, the line to write has the row in it', async () => {
  const first = await call('open_app', { app: 'trial' });
  assert.ok(uses(first).includes('- tap: { text: Delete, row: Mina Kim }'), first.text);
  assert.ok((first.app!.screen as object[]).every((r) => !('row' in r)));
  assert.match((await step('tap: Delete')).app!.why as string, /row: Mina Kim/);
});

test('A password in a step that was not reached is not written down', async () => {
  await call('open_app', { app: 'shop' });
  const r = await step('- tap: Nowhere\n- type: { into: Password, text: "told-by-user-9" }\n- type:\n    into: Coupon\n    text: told-by-user-9 # his\n- press: enter');
  assert.deepEqual(r.own.notDone, ['- type: { into: Password, text: ... }', '- type:\n  into: Coupon\n  text: ... # his', '- press: enter'], r.text);
  const wrong = await step('type: { into: Passwort, text: told-by-user-9 }');
  assert.equal(wrong.own.failedStep, '- type: { into: Passwort, text: ... }');
  assert.doesNotMatch(JSON.stringify(await p.records()), /told-by-user-9/);
});

test('Saved tests keep to that, too, and so does an app that visits another site while it opens', async () => {
  await p.write('check.yaml', 'app: trial\nsteps:\n  - open\n  - tap: Check\n  - expect: { visible: Orders }\n  - expect: { visible: Nothing here }\n');
  const ran = await call('run_tests', { files: ['check.yaml'] });
  assert.deepEqual([ran.own.tests[0].result, ran.own.tests[0].dialogs.length], ['failed', 1], ran.text);
  assert.doesNotMatch(ran.text, /has mail|No mail/);
  await p.write('mimicproof.config.yaml', config().replace(/( {2}trial:\n {4}web:\n {6}url: )\S+/, `$1${app.url}via`));
  await p.let('trial', 'text');
  const opened = await call('open_app', { app: 'trial' });
  assert.deepEqual([opened.own.result, opened.own.dialogs?.length], ['opened', 1], opened.text);
  assert.doesNotMatch(opened.text, /has mail|No mail/);
});

test('An app that has frozen, or that asks when a step fails, does not keep anybody waiting', async () => {
  const timed = async (what: Promise<Said>) => { const start = performance.now(), r = await what; assert.ok(performance.now() - start < 30_000, r.text); return r; };
  await call('open_app', { app: 'shop' });
  await step(ASK);
  for (const next of ['dialog: { text: Something else, answer: accept }', 'tap: Save']) assert.equal((await timed(step(next))).own.asks !== undefined, true);
  await step('dialog: dismiss');
  const frozen = await timed(step('tap: Freeze')), after = frozen.own.result === 'unknown' ? frozen : await timed(step('tap: Save'));
  assert.deepEqual([after.error, after.own.result], [true, 'unknown'], after.text);
  assert.equal((await timed(call('open_app', { app: 'shop' }))).own.result, 'opened');
  for (const [name, steps] of [['other', `  - ${ASK}\n  - dialog: { text: Something else, answer: accept }\n`], ['frozen', '  - tap: Freeze\n  - tap: Save\n']] as const) {
    await p.write(`${name}.yaml`, `app: shop\nsteps:\n  - open\n  - expect: { visible: Orders }\n${steps}`);
    assert.equal((await timed(call('run_tests', { files: [`${name}.yaml`] }))).own.tests[0].result, 'failed');
  }
});
