import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { startShop } from '../../examples/shop-web/server.ts';
import { Project, configFor, connect, site, type Said, type Tool } from './tool.ts';
import { forPeople } from '../people.ts';

const shop = await startShop(0), env = { SHOP_PASSWORD: 'shop-pass-1', DOOR_PIN: 'door-4711' };
/** How often each page was opened. */
const seen = new Map<string, number>();
const small = await site((path, _q, r) => {
  const n = (seen.get(path) ?? 0) + 1;
  seen.set(path, n);
  // An app that only works for the first visitor, and one that breaks for the third.
  if (path === '/once') return n > 1 ? '<h1>Sold out</h1>' : '<h1>Tickets</h1><p>One left</p>';
  if (path === '/twice') return `<h1>Desk</h1>${n > 2 ? '' : '<button onclick="this.after(\'Booked\')">Book</button>'}`;
  // On the third visit, the second box is off, and the server refuses the first one.
  if (path === '/third') return `<h1>Settings</h1><label><input type="checkbox" id="c" onclick="t.textContent='Saved';fetch('${n > 2 ? '/refuse' : '/list'}',{method:'POST'}).then((r)=>{if(!r.ok)c.checked=false})"> News</label><label><input type="checkbox" ${n > 2 ? '' : 'checked'}> Mail</label><p id="t"></p>`;
  // The server refuses the choice after the app has already said that it is saved. A tap waits for two seconds, and the end of the test for 1.5 more. So this leaves time for the checks, also on a busy computer.
  if (path === '/refuse') { setTimeout(() => { r.statusCode = 500; r.end(); }, 2_800); return undefined; }
  if (path === '/late') return `<h1>Settings</h1><label><input type="checkbox" id="c" onclick="t.textContent='Saved';fetch('/refuse',{method:'POST'}).then(()=>c.checked=false)"> News</label><p id="t"></p>`;
  return '<h1>List</h1><p>Apple</p><button onclick="this.after(document.createElement(\'hr\'))">Nothing</button><button onclick="document.querySelector(\'p\').remove()">Remove</button><input aria-label=Name>';
});
let p: Project, t: Tool;
before(async () => {
  const at = (path: string) => ({ url: small.url + path });
  p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: shop.url }, list: at('list'), once: at('once'), twice: at('twice'), late: at('late'), third: at('third') }, 'timeoutMs: 1500\n'), 'login.yaml': await readFile('examples/flows/login.yaml', 'utf8'), 'other.yaml': 'services:\n  web: {}\n' });
  t = await connect(p, { env });
  // There is one answer for each app.
  for (const app of ['shop', 'list', 'once', 'twice', 'late', 'third']) await p.let(app, 'names');
});
after(async () => { await t.close(); await Promise.all([shop.close(), small.close()]); await p.remove(); });
/** Without the check, a browser that does not open shows up as a refused step later on, and the reason is lost. */
const open = async (app: string) => { const r = await t.call('open_app', { app }); assert.equal(r.own.result, 'opened', r.text); };
const step = (s: string) => t.call('do_step', { step: s }), save = (file: string, more = {}) => t.call('save_test', { file, name: 'A test', ...more }), why = (r: Said) => { assert.equal(r.error, true, r.text); return r.own.why as string; };
const cli = (...args: string[]) => new Promise<{ code: number; out: string }>((done) => { execFile(process.execPath, [resolve('src/cli.ts'), ...args], { cwd: p.root, encoding: 'utf8', env: { ...forPeople(), ...p.env, ...env } }, (e, out, err) => { done({ code: typeof e?.code === 'number' ? e.code : 0, out: out + err }); }); });

test('A draft becomes a test that the command runs as well', async () => {
  await open('shop');
  assert.equal((await step('use: login.yaml')).own.result, 'done');
  await step('- expect: { visible: Products }\n- tap: Banana\n- expect: { visible: Order }');
  const progress: string[] = [], saved = await t.call('save_test', { file: 'tests/shop/banana.yaml', name: 'Kim: "A banana" \\ #1' }, { onprogress: (n) => { progress.push(`${n.progress}/${n.total} ${n.message}`); } });
  assert.deepEqual([saved.own.result, saved.own.file, saved.own.run], ['saved', 'tests/shop/banana.yaml', 'npx mimicproof test tests/shop/banana.yaml'], saved.text);
  assert.deepEqual(saved.own.checks, [{ number: 3, check: '- expect: { visible: Products }' }, { number: 5, check: '- expect: { visible: Order }' }]);
  assert.match(await p.file('tests/shop/banana.yaml'), /^name: "Kim: \\"A banana\\" \\\\ #1"\napp: "shop"\nsteps:\n {2}- open: \{ reset: true \}\n {2}- use: "\.\.\/\.\.\/login\.yaml"\n {2}- expect: \{ visible: Products \}\n {2}- tap: Banana\n {2}- expect: \{ visible: Order \}\n$/);
  assert.ok(existsSync(p.path(saved.own.report as string)));
  assert.match(progress.join('\n'), /running the test from the start[\s\S]*trying whether it fails with a wrong value/);
  // The run that has to fail leaves nothing behind that looks like a failure.
  assert.deepEqual((await readdir(p.path('.mimicproof'))).filter((f) => f.endsWith('.png')), []);
  assert.equal((await readdir(p.path('mimicproof-report'))).length, 1);
  const { code, out } = await cli('test', 'tests/shop/banana.yaml');
  assert.deepEqual([code, /1 test: 1 passed/.test(out)], [0, true], out);
  // The draft is still open.
  assert.equal((await step('tap: Order')).own.draftSteps, 6);
});

test('A test that ends with a check that nothing changes is proven with something that was not there before', async () => {
  await open('list');
  // Without an action there is nothing to compare with.
  assert.match((await step('expect: { still: Apple }')).own.why as string, /Since the app was opened, there has been none/);
  await step('tap: Nothing');
  assert.match((await step('expect: { still: Pear }')).own.why as string, /was not on the screen before the last action either[\s\S]*write visible/);
  const calm = await step('expect: { still: Apple }');
  assert.equal(calm.own.result, 'done', calm.text);
  assert.match(calm.own.steps[0].note, /would also pass if the button did nothing/);
  const saved = await save('still.yaml');
  assert.deepEqual([saved.own.result, saved.own.checks], ['saved', [{ number: 3, check: '- expect: { still: Apple }' }]], saved.text);
  assert.match(saved.own.warning, /also holds if the button does nothing/);
  // The same check on a button that takes the text away fails right there, so the saved test would find that.
  await p.write('still-gone.yaml', (await p.file('still.yaml')).replace('tap: Nothing', 'tap: Remove'));
  const gone = await t.call('run_tests', { files: ['still-gone.yaml'] });
  assert.deepEqual([gone.own.tests[0].result, gone.own.tests[0].at, gone.own.tests[0].step], ['failed', 'still-gone.yaml, line 6', 'Check Apple: still there'], gone.text);
});

test('Names the check that the answer of the server has shown to be wrong, although a later one was fine', async () => {
  await p.write('late.yaml', 'name: Late\napp: late\nsteps:\n  - open: { reset: true }\n  - tap: News\n  - expect: { visible: { role: checkbox, name: News }, checked: true }\n  - expect: { visible: Saved }\n');
  const r = await t.call('run_tests', { files: ['late.yaml'] }), one = r.own.tests[0];
  assert.deepEqual([one.result, one.at], ['failed', 'late.yaml, line 6'], r.text);
  assert.match(one.step, /^Check checkbox News/);
  assert.match(one.why, /changed it back/);
  assert.match(one.next, /^The app/);
  // The same when it is saved.
  await open('late');
  const done = await step('- tap: News\n- expect: { visible: { role: checkbox, name: News }, checked: true }\n- expect: { visible: Saved }');
  assert.equal(done.own.result, 'done', done.text);
  const saved = await save('late-2.yaml');
  assert.deepEqual([saved.own.saved, saved.own.failedStep, saved.own.why, saved.own.next], [false, '- expect: { visible: { role: checkbox, name: News }, checked: true }', one.why, one.next], saved.text);
});
test('A check before the last one that fails late does not prove the last one', async () => {
  await open('third');
  await step('- tap: News\n- expect: { visible: { role: checkbox, name: News }, checked: true }\n- expect: { visible: { role: checkbox, name: Mail }, checked: true }');
  const r = await save('third.yaml');
  assert.deepEqual([seen.get('/third'), r.own.saved], [3, false], r.text);
  assert.match(r.own.why, /it stopped somewhere else/);
  assert.equal(existsSync(p.path('third.yaml')), false);
});

test('A test without a check of its own is not saved', async () => {
  await open('shop');
  assert.match(why(await save('a.yaml')), /no check of its own/);
  await step('use: login.yaml');
  assert.match(why(await save('a.yaml')), /no check of its own/);
  assert.ok(!existsSync(p.path('a.yaml')));
});

test('A test is only written into the project, as a new file or over another test', async () => {
  await open('list');
  await step('expect: { visible: Apple }');
  const outside = join(p.dir, 'outside');
  await mkdir(outside);
  await mkdir(p.path('.github'));
  // On Windows, this kind of link works without extra rights.
  await symlink(outside, p.path('linked'), 'junction');
  if (process.platform !== 'win32') await symlink(join(outside, 'x.yaml'), p.path('link.yaml'));
  for (const file of ['../a.yaml', '../outside/a.yaml', join(outside, 'a.yaml'), 'linked/a.yaml', 'linked/new/a.yaml', 'x/../../a.yaml', '.github/a.yaml', 'node_modules/a.yaml', 'other.yaml:a.yaml', 'a /b.yaml', 'con.yaml', '..\\a.yaml', ...(process.platform === 'win32' ? ['C:a.yaml', '\\\\?\\C:\\a.yaml'] : ['link.yaml'])]) assert.match(why(await save(file)), /only be saved inside the project/, file);
  for (const file of ['a.yml', 'a', 'a.yaml.txt', 'a.ts', '']) assert.match(why(await save(file)), /end in \.yaml/, file);
  assert.match(why(await save('MimicProof.config.yaml')), /config file/);
  assert.match(why(await save('other.yaml')), /there already/);
  assert.match(why(await save('other.yaml', { overwrite: true })), /not a test/);
  assert.match(why(await save('a.yaml', { name: 'two\nlines' })), /one line/);
  assert.deepEqual([await readdir(outside), existsSync(join(p.dir, 'a.yaml')), await p.file('other.yaml')], [[], false, 'services:\n  web: {}\n']);

  assert.equal((await save('list.yaml')).own.result, 'saved');
  assert.match(why(await save('list.yaml')), /there already\. Ask the user/);
  await step('tap: Remove');
  await step('expect: { notVisible: Apple }');
  await step('expect: { visible: List }');
  const again = await save(p.path('list.yaml'), { overwrite: true });
  assert.deepEqual([again.own.result, again.own.file], ['saved', 'list.yaml'], again.text);
  assert.match(await p.file('list.yaml'), /tap: Remove/);
  assert.deepEqual((await readdir(p.root)).filter((f) => f.startsWith('list')), ['list.yaml']);
});

test('It says so if a check held before the action, or if nobody checks the last action', async () => {
  await open('list');
  await step('- tap: Nothing\n- expect: { visible: Apple }\n- tap: Remove');
  const r = await save('weak.yaml');
  assert.equal(r.own.result, 'saved', r.text);
  assert.match(r.own.notes.join(), /Everything checked after "Tap Nothing" was already true before it/);
  assert.match(r.own.warning as string, /The last step comes after the last check/);
});

test('A test that does not pass from the start is not saved', async () => {
  await open('once');
  await step('expect: { visible: One left }');
  const r = await save('once.yaml');
  assert.deepEqual([r.error, r.own.result, r.own.saved, r.own.failedStep, r.app], [true, 'failed', false, '- expect: { visible: One left }', undefined]);
  assert.match(r.own.note as string, /was not saved\. The draft is still there/);
  assert.ok(existsSync(p.path(r.own.report as string)) && !existsSync(p.path('once.yaml')));
});

test('A test is not saved if the run with a wrong value stops somewhere else', async () => {
  await open('twice');
  await step('- tap: Book\n- expect: { visible: Booked }');
  const r = await save('twice.yaml');
  assert.deepEqual([r.error, r.own.result], [true, 'not saved'], r.text);
  assert.match(r.own.why as string, /stopped somewhere else/);
  assert.ok(!existsSync(p.path('twice.yaml')));
});

test('A secret value does not end up in the file', async () => {
  await open('list');
  await step(`type: { into: Name, text: ${env.DOOR_PIN} }`);
  await step('expect: { visible: Apple }');
  const r = await save('pin.yaml');
  assert.match(why(r), /secret value would end up in the file/);
  assert.ok(!existsSync(p.path('pin.yaml')));
});

test('The draft can be changed in the middle, and all of it is done again', async () => {
  await open('list');
  await step('- expect: { visible: Apple }\n- tap: Remove\n- expect: { notVisible: Apple }');
  assert.match(why(await t.call('replace_steps', { from: 6, steps: '' })), /The draft has 4 steps/);
  assert.match(why(await t.call('replace_steps', { from: 1, steps: '- tap: Remove' })), /first step has to be/);
  assert.match(why(await t.call('replace_steps', { from: 1, steps: '- open' })), /first step has to be/);
  assert.match(why(await t.call('replace_steps', { from: 2, steps: '- clik: Remove' })), /tap[\s\S]*expect/);
  const visits = seen.get('/list')!, r = await t.call('replace_steps', { from: 3, steps: '- expect: { visible: List }' });
  assert.deepEqual([r.own.result, r.own.steps.map((s: { step: string }) => s.step), seen.get('/list')! - visits], ['done', ['- open: { reset: true }', '- expect: { visible: Apple }', '- expect: { visible: List }'], 1]);
  const failed = await t.call('replace_steps', { from: 3, steps: '- expect: { visible: Pear }\n- expect: { visible: List }' });
  assert.deepEqual([failed.own.result, failed.own.failedStep, failed.own.notDone, failed.own.draftSteps], ['failed', '- expect: { visible: Pear }', ['- expect: { visible: List }'], 2]);
});

test('Tests that are no plain YAML in the project are not run', async () => {
  await writeFile(join(p.dir, 'out.yaml'), 'app: list\nsteps:\n  - open\n');
  await p.write('code.ts', 'throw new Error()');
  await p.write('reads.yaml', 'app: list\nsteps:\n  - use: ../out.yaml\n');
  await p.write('token.yaml', 'app: list\nsteps:\n  - open\n  - type: { into: Name, env: GITHUB_TOKEN }\n');
  const run = async (...files: string[]) => why(await t.call('run_tests', { files }));
  assert.match(await run('code.ts'), /Only YAML/);
  assert.match(await run('../out.yaml'), /inside the project/);
  assert.match(await run('linked/a.yaml'), /inside the project/);
  assert.match(await run('reads.yaml'), /inside the project: \.\.\/out\.yaml/);
  assert.match(await run('token.yaml'), /belongs to another program/);
  assert.match(await run('gone.yaml'), /gone\.yaml/);
  await p.write('settings.yaml', 'db_password: hunter-3\n');
  await p.write('odd.yaml', 'steps:\n  - "hunter-3\n');
  for (const f of ['settings.yaml', 'odd.yaml']) { const said = await run(f); assert.match(said, /cannot be read as a test file/); assert.doesNotMatch(said, /hunter-3|db_password/); }
  assert.match(why(await step('use: ../out.yaml')), /inside the project|No app is open/);
});
