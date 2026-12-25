// Builds the package for npm, installs it in a new folder and runs it the way a new user would. It catches what works in the repository but not once installed.
// Run: npm run test:package (it downloads playwright, so it needs the internet)
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { startShop } from '../../examples/shop-web/server.ts';
import { Project, configFor, connect } from '../mcp/tool.ts';
import { forPeople } from '../people.ts';

const root = resolve(import.meta.dirname, '../..');
let dir = '', shop: Awaited<ReturnType<typeof startShop>>, packed: { files: { path: string }[]; filename: string };

const { MIMICPROOF_LANG: _, ...plain } = forPeople(), env = { ...plain, SHOP_PASSWORD: 'shop-pass-1' };
/** Uses the Node that is running. When this test runs on another version of Node, so does the installed tool. */
const tool = (cwd: string, ...args: string[]) => new Promise<{ code: number; out: string }>((done) => {
  execFile(process.execPath, [join(dir, 'node_modules/mimicproof/dist/cli.js'), ...args], { cwd, env, encoding: 'utf8' }, (e, out, err) => done({ code: Number(e?.code ?? 0), out: out + err }));
});
const npm = (cwd: string, ...args: string[]) => new Promise<string>((done, fail) => {
  execFile('npm', args, { cwd, env, encoding: 'utf8', shell: true, maxBuffer: 1e8 }, (e, out, err) => { if (e) fail(new Error(`npm ${args.join(' ')}\n${out}${err}`)); else done(out); });
});

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-install-'));
  const at = join(dir, 'packed');
  await mkdir(at);
  // Leaves behind one module that no longer exists, to see that files from an earlier build do not get in.
  await mkdir(join(root, 'dist'), { recursive: true });
  await writeFile(join(root, 'dist/left-over.js'), '');
  packed = JSON.parse((await npm(root, 'pack', '--json', '--pack-destination', at)).replace(/^[^[]*/, ''))[0];
  await npm(dir, 'init', '-y');
  await npm(dir, 'install', '--no-audit', '--no-fund', '--prefer-offline', join(at, packed.filename));
  shop = await startShop(0);
  await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: ${shop.url}\n`);
  await cp(join(root, 'examples/flows'), dir, { recursive: true });
});
after(async () => { await shop?.close(); await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });

test('The package holds only what is needed to run', async () => {
  const names = packed.files.map((f) => f.path);
  assert.deepEqual(names.filter((n) => !n.startsWith('dist/')).sort(), ['LICENSE', 'README.md', 'package.json']);
  assert.ok(!names.includes('dist/left-over.js'), 'Files from an earlier build got mixed in');
  for (const n of names.filter((n) => /\.(js|ts)$/.test(n))) {
    // A character range in a regular expression is not a comment.
    const text = (await readFile(join(dir, 'node_modules/mimicproof', n), 'utf8')).replace(/\[[^\]\n]*\]/g, '');
    if (n !== 'dist/i18n/ko.js') assert.doesNotMatch(text, /[가-힣]/, `Korean is left in ${n}`);
  }
});

test('Runs the example with the installed tool', async () => {
  const { code, out } = await tool(dir, 'test', 'order.yaml', '--platform', 'web');
  assert.match(out, /1 test: 1 passed, 0 failed/, out);
  assert.equal(code, 0);
});

test('Prints its version', async () => {
  const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  for (const flag of ['--version', '-v']) assert.deepEqual(await tool(dir, flag), { code: 0, out: `${version}\n` });
});

const TEST = `import { flow, type App } from 'mimicproof';
import { signIn } from './sign-in.ts';
flow('Logging in shows the products', 'shop', async (app: App) => {
  await signIn(app);
  await app.expect({ visible: { text: 'Banana' } });
});
`;
const HELPER = `import type { App } from 'mimicproof';
export async function signIn(app: App): Promise<void> {
  await app.open({ reset: true });
  await app.type({ field: 'Email' }, 'test@example.com');
  await app.type({ field: 'Password' }, process.env.SHOP_PASSWORD!, { secret: true });
  await app.tap({ text: 'Log in' });
}
`;
test('Runs a TypeScript test in a folder made with "npm init -y"', async () => {
  assert.equal(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')).type, 'commonjs');
  await writeFile(join(dir, 'log-in.ts'), TEST);
  await writeFile(join(dir, 'sign-in.ts'), HELPER);
  const { code, out } = await tool(dir, 'test', 'log-in.ts', '--platform', 'web');
  assert.match(out, /1 test: 1 passed, 0 failed/, out);
  assert.doesNotMatch(out, /Warning/);
  assert.equal(code, 0);
});

test('Runs without a warning in a folder whose package.json has no type', async () => {
  const bare = join(dir, 'bare');
  await mkdir(bare);
  await cp(join(dir, 'mimicproof.config.yaml'), join(bare, 'mimicproof.config.yaml'));
  await writeFile(join(bare, 'package.json'), '{}');
  await writeFile(join(bare, 'log-in.ts'), TEST);
  await writeFile(join(bare, 'sign-in.ts'), HELPER);
  await writeFile(join(bare, 'plain.js'), "import { flow } from 'mimicproof';\nflow('Opens', 'shop', async (app) => { await app.open(); await app.expect({ visible: { field: 'Email' } }); });\n");
  const { code, out } = await tool(bare, 'test', 'log-in.ts', 'plain.js', '--platform', 'web');
  assert.match(out, /2 tests: 2 passed, 0 failed/, out);
  assert.doesNotMatch(out, /Warning/i);
  assert.equal(code, 0);
});

test('doctor checks only the web, and does not ask to fix platforms that do not work yet', async () => {
  const { code, out } = await tool(dir, 'doctor');
  assert.match(out, /Web: ready to test/, out);
  assert.doesNotMatch(out, /Android|gradlew/);
  assert.equal(code, 0);
  const asked = await tool(dir, 'test', 'order.yaml', '--platform', 'android');
  assert.match(asked.out, /This version tests the web only/);
  assert.equal(asked.code, 2);
});

test('An AI tool can connect to the installed tool, which only names platforms that work', async () => {
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: shop.url } }) });
  await p.let('shop', 'names');
  const t = await connect(p, { env: { SHOP_PASSWORD: 'shop-pass-1' }, program: [process.execPath, join(dir, 'node_modules/mimicproof/dist/cli.js')] });
  try {
    const { tools } = await t.client.listTools();
    assert.equal(tools.length, 8);
    assert.doesNotMatch(JSON.stringify(tools.map((x) => x.inputSchema)), /android/i);
    assert.equal((await t.call('check_setup')).own.ready, true);
    assert.equal((await t.call('open_app', { app: 'shop' })).own.result, 'opened');
    const r = await t.call('do_step', { step: '- type: { into: Email, text: test@example.com }\n- type: { into: Password, env: SHOP_PASSWORD }\n- tap: Log in\n- expect: { visible: Products }' });
    assert.equal(r.own.draftSteps, 5, r.text);
    assert.equal((await t.call('save_test', { file: 'login.yaml', name: 'Logging in' })).own.result, 'saved');
  } finally { await t.close(); await p.remove(); }
});

test('Installs the types along with the tool', async () => {
  await writeFile(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { module: 'NodeNext', target: 'ES2024', strict: true, noEmit: true, allowImportingTsExtensions: true, types: ['node'], typeRoots: [join(root, 'node_modules/@types')] }, files: ['log-in.ts'] }));
  const out = await new Promise<string>((done) => { execFile(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', dir], { cwd: dir, encoding: 'utf8' }, (_e, out, err) => done(out + err)); });
  assert.equal(out, '');
});
