import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { forPeople, unmarked } from '../people.ts';

/** What the app shows. None of it is written in a test, so an AI tool can only know it from the screen. */
const SEEN = ['4,500', 'Jiwoo Park', 'Payment 77', 'tok9Z8xQ4mLw2'];
const page = `<title>Shop</title><h1>Orders</h1><p>Total 4,500</p><p>Jiwoo Park</p><button id=pay>Pay</button><div id=out></div>
<script>pay.onclick = () => { out.textContent = 'Payment 77 was refused'; console.error('Payment 77 tok9Z8xQ4mLw2'); fetch('/fail'); }; if (location.search.includes('asks')) confirm('Delete Payment 77?');
if (location.search.includes('json')) pay.onclick = () => { try { JSON.parse('Internal Server Error'); } catch (e) { out.textContent = 'Not saved: ' + e.message; } };</script>`;
const server = createServer((q, r) => { if (q.url === '/fail') r.statusCode = 500; r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/fail' ? 'no' : page); });
let dir = '', home = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-output-'));
  home = join(dir, 'home');
  await mkdir(join(home, 'AppData', 'Local'), { recursive: true });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await writeFile(join(dir, 'mimicproof.config.yaml'), `language: en\napps:\n  shop:\n    web:\n      url: ${at}/\n  asks:\n    web:\n      url: ${at}/?asks\n  open:\n    test_only: true\n    ai: text\n    web:\n      url: ${at}/open\n  json:\n    test_only: true\n    ai: text\n    web:\n      url: ${at}/?json\n  down:\n    web:\n      url: http://127.0.0.1:1/\n`);
  const write = (file: string, app: string, steps: string) => writeFile(join(dir, file), `name: ${file}\napp: ${app}\nsteps:\n  - open\n${steps}`);
  await write('good.yaml', 'shop', '  - expect: { visible: Orders }\n');
  await write('wrong.yaml', 'shop', '  - tap: Pay\n  - expect: { visible: Paid }\n');
  await write('only.yaml', 'shop', '  - expect: { notVisible: Cherry }\n');
  // The first name is a part of what the app shows, and the second one is not. A person is told of that.
  await write('near.yaml', 'shop', '  - expect: { visible: Orders }\n  - expect: { notVisible: Jiwoo }\n');
  await write('far.yaml', 'shop', '  - expect: { visible: Orders }\n  - expect: { notVisible: Minho }\n');
  await write('asks.yaml', 'asks', '  - tap: Pay\n');
  await write('down.yaml', 'down', '  - tap: Pay\n');
  await write('json.yaml', 'json', '  - tap: Pay\n  - expect: { visible: Paid }\n');
  await write('open.yaml', 'open', '  - tap: Pay\n  - expect: { visible: Paid }\n');
  await writeFile(join(dir, 'code.ts'), `import { flow } from ${JSON.stringify(pathToFileURL(resolve('src/index.ts')).href)};\nflow('In code', 'shop', async (app) => { await app.open(); const all = (await app.driver.snapshot()).nodes.map((n) => n.text).join(' '); throw new Error('saw ' + all); });\n`);
});
after(async () => { server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true }); });

const run = (env: Record<string, string | undefined>, ...files: string[]) => new Promise<{ code: number; out: string }>((done) => {
  execFile(process.execPath, [resolve('src/cli.ts'), 'test', ...files, '--timeout', '800'], { cwd: dir, timeout: 60_000, encoding: 'utf8', env: { ...env, USERPROFILE: home, HOME: home, LOCALAPPDATA: join(home, 'AppData', 'Local') } }, (e, out, err) => done({ code: typeof e?.code === 'number' ? e.code : e ? -1 : 0, out: (out + err).replaceAll('\r\n', '\n') }));
});
/** Lets an AI tool see all text of an app, as a person does with "mimicproof ai <app>". */
async function allowText(app: string): Promise<void> {
  const { allow } = await import('../../src/ai/scope.ts'), { loadConfig } = await import('../../src/core/config.ts'), keys = ['USERPROFILE', 'HOME'] as const, was = keys.map((k) => process.env[k]);
  for (const k of keys) process.env[k] = home;
  try { const c = await loadConfig(dir); await allow(c, app, c.apps[app]!.web!.url, 'text'); } finally { for (const [i, k] of keys.entries()) if (was[i] === undefined) delete process.env[k]; else process.env[k] = was[i]; }
}
const hasNone = (out: string) => { for (const s of SEEN) assert.ok(!out.includes(s), `${s}\n${out}`); };
const reportIn = async (out: string) => readFile(join(dir, /^Report: (.+\.html)$/m.exec(out)![1]!), 'utf8');

test('An AI tool that runs a test in a terminal gets the result and the place, but no text of the screen', async () => {
  const files = ['good.yaml', 'wrong.yaml', 'asks.yaml', 'down.yaml', 'code.ts'], [ai, unknown, person] = await Promise.all([run({ ...forPeople(), CLAUDECODE: '1' }, ...files), run(unmarked(), ...files), run(forPeople(), ...files)]);
  assert.deepEqual([ai.code, unknown.code, person.code], [1, 1, 1]);
  for (const s of ['4,500', 'Payment 77']) assert.ok(person.out.includes(s), person.out);
  for (const { out } of [ai, unknown]) {
    hasNone(out);
    assert.match(out, /\[web\] wrong\.yaml\n {2}PASS {2}Open the app \(\d+ms\)\n {2}PASS {2}Tap Pay \(\d+ms\)\n {2}FAIL {2}Check Paid: visible \(\d+ms\)\n\n {4}It is not on the screen as expected\.[^\n]*\n {4}The report tells why it failed\.\n {4}This step is in wrong\.yaml:6\n/);
    assert.match(out, /The app reported 2 errors, and its server answered 500\./);
    assert.match(out, /The app asked something in a window of the browser/);
    assert.match(out, /\n {2}STOP {2}Open the app \(\d+ms\)\n\n {4}The app could not be reached\.[^\n]*\n {4}The report tells why it stopped\.\n {4}This step is in down\.yaml:4/);
    assert.match(out, /The code of the test stopped with an error\.\n {4}The report tells why it failed\.\n {4}This step is in code\.ts\n/);
    assert.match(out, /^5 tests: 1 passed, 3 failed, 1 could not be checked$/m);
    assert.equal(out.match(/text of the screen is left out/g)?.length, 1);
    assert.match(out, /\nReport: [^\n]+\nAn AI tool can read what is printed here[^\n]+The report has it\.\n$/);
    // Nothing is missing for the people who open it.
    assert.match(await reportIn(out), /Payment 77 was refused/);
  }
  assert.doesNotMatch(person.out, /An AI tool/);
});

test('Whether a word is somewhere on the screen cannot be told from the output', async () => {
  const [near, far, person] = await Promise.all([run(unmarked(), 'near.yaml'), run(unmarked(), 'far.yaml'), run(forPeople(), 'near.yaml')]), same = (out: string) => out.replace(/near|far/g, '_').replace(/Jiwoo|Minho/g, '_').replace(/\d+ms|\d\.\ds|\d{4}-\d{4}(-\d+)?/g, '_');
  assert.match(person.out, /1 passed \(1 with notes\)/);
  assert.equal(same(near.out), same(far.out));
});

test('If the user has allowed all text of an app, the output has the reason, but not the text of other apps', async () => {
  await allowText('open');
  const { code, out } = await run({ ...unmarked(), AI_AGENT: 'x' }, 'open.yaml'), both = await run(unmarked(), 'open.yaml', 'wrong.yaml'), [first, second] = both.out.split('[web] wrong.yaml');
  assert.equal(code, 1);
  assert.match(out, /Payment 77 was refused/);
  assert.doesNotMatch(out, /The report tells|text of the screen is left out/);
  assert.match(first!, /Payment 77 was refused/);
  hasNone(second!);
  assert.match(second!, /text of the screen is left out/);
});

test('If there is no report either, the output says how to see the reason', async () => {
  await rm(join(dir, 'mimicproof-report'), { recursive: true, force: true });
  await writeFile(join(dir, 'mimicproof-report'), '');
  try {
    const { code, out } = await run(unmarked(), 'wrong.yaml');
    assert.equal(code, 1);
    hasNone(out);
    assert.match(out, /run this again in a new window of PowerShell or Terminal that you have opened yourself\.\n/);
    assert.doesNotMatch(out, /The report has it/);
  } finally { await rm(join(dir, 'mimicproof-report'), { force: true }); }
});

test('Of a JSON error on the screen, an AI tool gets no piece of the text, and its report says how to see it', async () => {
  const full = /Not saved: Unexpected token 'I', "Internal S"\.\.\. is not valid JSON/, short = /Not saved: Unexpected token 'I', \u2026 is not valid JSON/, line = /An AI tool may read what this test has found\.[^:]*: npx mimicproof test json\.yaml/;
  const wordsIn = async (out: string) => (await reportIn(out)).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
  // Someone who sends the output to a file still finds everything in the report, since nothing of it was printed.
  const [person, unknown] = await Promise.all([run(forPeople(), 'json.yaml'), run(unmarked(), 'json.yaml')]);
  assert.match(person.out, full);
  assert.doesNotMatch(unknown.out, /Not saved/);
  for (const { out } of [person, unknown]) { const words = await wordsIn(out); assert.match(words, full); assert.doesNotMatch(words, line); }
  await allowText('json');
  const ai = await run({ ...forPeople(), CLAUDECODE: '1' }, 'json.yaml'), words = await wordsIn(ai.out);
  for (const s of [ai.out, words]) { assert.match(s, short); assert.doesNotMatch(s, /Internal S/); }
  assert.match(words, line);
});

