import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startShop } from '../../examples/shop-web/server.ts';
import { forPeople } from '../people.ts';

// Runs the example without setting a language, just like someone who has just downloaded it.
const cli = resolve('src/cli.ts');
let dir = '', shop: Awaited<ReturnType<typeof startShop>>;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-en-'));
  shop = await startShop(0);
  await cp('examples/flows', dir, { recursive: true });
  await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: ${shop.url}\n`);
});
after(async () => { await shop.close(); await rm(dir, { recursive: true, force: true }); });
const run = (...args: string[]) => new Promise<{ code: number; out: string }>((done) => {
  const { MIMICPROOF_LANG: _, ...env } = forPeople();
  execFile(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', env: { ...env, SHOP_PASSWORD: 'shop-pass-1' } }, (e, out, err) => done({ code: Number(e?.code ?? 0), out: out + err }));
});
const buggy = async (bug: string) => { await writeFile(join(dir, `${bug}.yaml`), (await readFile(join(dir, 'order.yaml'), 'utf8')).replace('{ reset: true }', `{ reset: true, params: { bug: ${bug} } }`)); return `${bug}.yaml`; };

test('The example passes in English', async () => {
  const { code, out } = await run('test', 'order.yaml', '--platform', 'web');
  assert.equal(code, 0, out);
  assert.match(out, /PASS {2}Type into Password ← \(hidden value\)/);
  assert.match(out, /1 test: 1 passed, 0 failed/);
  assert.doesNotMatch(out, /[가-힣]|shop-pass-1/);
});

test('The name of a TypeScript test does not end with the last value typed', async () => {
  await writeFile(join(dir, 'code.ts'), `import { flow } from ${JSON.stringify(pathToFileURL(resolve('src/index.ts')).href)};\nflow('Logging in shows the products', 'shop', async (app) => {\n  await app.open({ reset: true });\n  await app.type({ field: 'Email' }, 'test@example.com');\n  await app.type({ field: 'Password' }, process.env.SHOP_PASSWORD!, { secret: true });\n  await app.tap({ text: 'Log in' });\n  await app.expect({ visible: { text: 'Banana' } });\n});\n`);
  const { code, out } = await run('test', 'code.ts', '--platform', 'web');
  assert.equal(code, 0, out);
  assert.match(out, /PASS {2}Logging in shows the products \(\d+ms\)/);
});

for (const [bug, ...says] of [
  ['pay-later', /FAIL {2}Tap Pay/, /the element is not on the screen/, /Similar elements:\n\s+- button name="Pay later"/],
  ['price-wrong', /Expected text "\$4\.50", got "\$45\.00"/],
  ['veil-stuck', /another element is in the way/, /In the way: "Loading"/],
  ['order-disabled', /the element is disabled/],
  ['login-reject', /Text that appeared after the last tap: "Wrong email or password"/],
  ['crash', /\[app\] Uncaught exception: Payment module not found/],
] as const) test(`Tells why it failed in English: ${bug}`, async () => {
  const { code, out } = await run('test', await buggy(bug), '--platform', 'web', '--timeout', '1500');
  assert.equal(code, 1, out);
  for (const words of says) assert.match(out, words);
  assert.doesNotMatch(out, /[가-힣]/);
});

test('Also reports wrong files and options in English, and in Korean with --lang ko', async () => {
  await writeFile(join(dir, 'typo.yaml'), 'app: shop\nsteps:\n  - click: Pay\n');
  const typo = await run('test', 'typo.yaml', '--platform', 'web');
  assert.match(typo.out, /typo\.yaml:3: There is no "click" command\. Did you mean tap\?/);
  assert.equal(typo.code, 2);
  assert.match((await run('test', 'typo.yaml', '--platfrom', 'web')).out, /There is no "--platfrom" option\. Did you mean --platform\?/);
  assert.match((await run('test', 'typo.yaml', '--platform', 'web', '--lang', 'ko')).out, /"click" 명령은 없습니다/);
  assert.match((await run('--lang', 'fr')).out, /Unknown language "fr"\. Available: en, ko/);
  assert.match((await run('doctor', '--platform', 'web')).out, /Connected to shop[\s\S]*Web: ready to test/);
});
