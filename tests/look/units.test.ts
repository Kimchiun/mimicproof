import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { parse } from 'yaml';
import { ai } from '../../src/ai/command.ts';
import { allow, allowed, buildServer, forbid, grantsFile, forPeople, personHere, startedByAi, within } from '../../src/ai/scope.ts';
import { loadConfig, type Config } from '../../src/core/config.ts';
import { locate } from '../../src/core/locate.ts';
import type { UiNode } from '../../src/core/types.ts';
import { firstSteps } from '../../src/look/command.ts';
import { treeOf } from '../../src/look/elements.ts';
import { finder } from '../../src/look/find.ts';
import { targetOf } from '../../src/look/line.ts';
import { inOrder } from '../../src/look/order.ts';
import { MOST, print, type View } from '../../src/look/print.ts';
import type { Item, Screen } from '../../src/look/screen.ts';
import { node } from '../unit/fake.ts';

const was = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
let dir = '';
before(async () => { dir = await mkdtemp(join(tmpdir(), 'mimicproof-units-')); process.env.USERPROFILE = process.env.HOME = dir; });
after(async () => { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; await rm(dir, { recursive: true, force: true }); });
beforeEach(() => rm(join(dir, '.mimicproof'), { recursive: true, force: true }));

const item = (over: Partial<Item>): Item => ({ kind: 'button', name: 'Pay', use: '- tap: Pay', by: 'text', place: 'here', ...over });
const view = (items: Item[], over: Partial<View> = {}): View => ({ app: 'shop', address: 'http://x/', scope: 'all', items, unreadable: [], restless: false, waiting: 0, ...over });

test('Everything between the head and the notes is one list that YAML reads, with the notes in a column', () => {
  const out = print(view([item({}), item({ name: '결제하기', use: '- tap: 결제하기', disabled: true }), item({ kind: 'text', name: 'a # b', use: '- expect: { visible: "a # b" }', by: 'text' }), item({ name: undefined, use: undefined, missing: 'unnamed' })])), rows = out.split('\n\n')[1]!;
  assert.equal((parse(rows) as unknown[]).length, 3);
  const wide = (s: string) => [...s].reduce((n, c) => n + (/[가-힣]/.test(c) ? 2 : 1), 0);
  assert.equal(new Set(rows.split('\n').filter((r) => r.startsWith('  -')).map((r) => wide(r.slice(0, r.lastIndexOf('  # '))))).size, 1);
  assert.match(rows, /비활성/);
});

test('A long list is cut, says so, and is complete with --all and with --find', () => {
  const all = Array.from({ length: 130 }, (_, i) => item({ name: `Row ${i}`, use: `- tap: Row ${i}` })), out = print(view(all)), count = (s: string) => s.split('\n').filter((l) => l.startsWith('  - ')).length;
  assert.equal(count(out), MOST);
  assert.match(out, /요소 130개[\s\S]*전체 130개 가운데 앞의 100개만[\s\S]*--find[\s\S]*--all/);
  assert.equal(count(print(view(all), { all: true })), 130);
  const rows = view(Array.from({ length: 130 }, (_, i) => item({ name: 'Edit', use: `- tap: { text: Edit, row: Row ${i} }`, row: `Row ${i}` })));
  assert.equal(count(print(rows)), 3);
  assert.match(print(rows), /버튼 "Edit" 127개 더 있음/);
  assert.equal(count(print(rows, { all: true })), 130);
  assert.match(print(view(Array.from({ length: 130 }, () => item({ name: 'Edit', use: undefined, missing: 'same' })))), /버튼 130개 "Edit"/);
  const some = print(view(all), { find: 'row 12' });
  assert.equal(count(some), 11);
  assert.match(some, /요소 130개 가운데 "row 12"이\(가\) 든 것은 11개/);
});

test('Names with characters that change the terminal are shown without them', () => {
  const out = print(view([item({ name: 'A\u001b[31mB', use: undefined, missing: 'same' }), item({ name: 'x\ny', use: undefined, missing: 'same' })]));
  assert.doesNotMatch(out, /\u001b/);
  assert.match(out, /"xy"/);
});

test('A long text is shortened and says how to get its line', () => {
  const name = 'word '.repeat(80).trim(), use = `- expect: { visible: ${name} }`, one = view([item({ kind: 'text', name, use })]);
  assert.doesNotMatch(print(one), /- expect/);
  assert.match(print(one), /--find "word word word word word word"/);
  assert.ok(print(one, { find: 'word word word word' }).includes(use));
});

test('Reads from top to bottom and from left to right, one box after another', () => {
  const at = (id: string, x: number, y: number, parent?: string, width = 100, height = 20): UiNode => node({ id, parent, bounds: { x, y, width, height } });
  const nodes = [at('page', 0, 0, undefined, 900, 600), at('main', 200, 0, 'page', 700, 600), at('title', 210, 0, 'main'), at('new', 210, 40, 'main'), at('menu', 0, 0, 'page', 190, 600), at('home', 0, 5, 'menu'), at('orders', 0, 45, 'menu'), at('foot', 210, 80, 'main'), at('left', 210, 120, 'main'), at('right', 400, 118, 'main')];
  const order = inOrder({ revision: 1, settled: true, viewport: { x: 0, y: 0, width: 900, height: 600 }, nodes }, ['title', 'new', 'home', 'orders', 'foot', 'right', 'left'].map((id) => ({ node: id, item: id })));
  assert.deepEqual(order, ['home', 'orders', 'title', 'new', 'foot', 'left', 'right']);
});

test('A line is read by the code that reads tests', () => {
  assert.deepEqual(targetOf('- tap: Pay'), { text: 'Pay' });
  assert.deepEqual(targetOf('- type: { into: Email, text: "" }'), { field: 'Email' });
  assert.deepEqual(targetOf('- expect: { visible: { role: heading, name: Home } }'), { role: 'heading', name: 'Home' });
  for (const wrong of ['- tap:', '- tap: "x', '- tpa: Pay', '- tap: a: b']) assert.equal(targetOf(wrong), undefined, wrong);
});

test('Looking only at the elements with the same words finds the same ones as the engine does on the whole screen', async () => {
  const words = ['Pay', 'pay', 'Pay *', 'Email:', '* Email', 'It\u2019s', "It's", 'a  b', 'a b', '*', 'Cart 3', 'Cart', '\u200bPay', 'del-1'];
  let seed = 7;
  const pick = <T>(all: readonly T[]): T => all[(seed = (seed * 48271) % 2147483647) % all.length]!, maybe = () => (pick([0, 1, 2]) ? undefined : pick(words));
  const nodes = Array.from({ length: 400 }, (_, i) => node({ id: `n${i}`, ...(i && { parent: `n${Math.floor(i / 3)}` }), role: pick(['button', 'textbox', 'text', 'heading'] as const), text: maybe(), own: maybe(), name: maybe(), testId: maybe(), silent: pick([true, undefined, undefined]), visible: pick([true, true, false]), line: pick([undefined, `${pick(words)}\n${pick(words)}`, `\u0002${pick(words)}\u0002\u0001${pick(words)}\u0004`]) }));
  const snap = { revision: 1, settled: true, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes }, find = finder(snap, treeOf(snap), () => Promise.resolve(snap));
  let found = 0;
  for (const w of words) for (const sel of [{ field: w }, { id: w }, { role: 'button' as const, name: w }, { text: w }]) for (const toPress of [true, false]) {
    let hits = locate(snap, sel, toPress);
    if (!toPress && sel.text !== undefined && hits.some((n) => n.silent)) hits = locate({ ...snap, nodes: nodes.filter((n) => !n.silent) }, sel).filter((n) => n.visible);
    const got = (await find(sel, toPress)).hits;
    // With several, all of the whole screen are looked at again. With one or none, the answer comes from the smaller part.
    assert.deepEqual(got.map((n) => n.id), hits.map((n) => n.id), JSON.stringify([sel, toPress]));
    found += got.length;
  }
  assert.ok(found > 100);

  // The same for the elements of one row.
  const list = Array.from({ length: 60 }, (_, i) => [node({ id: `r${i}`, parent: 'list', role: 'listitem' }), node({ id: `r${i}t`, parent: `r${i}`, role: 'text', text: i % 20 ? `Order ${i}` : pick(words) }), node({ id: `r${i}b`, parent: `r${i}`, text: pick(words), visible: pick([true, true, false]) }), node({ id: `r${i}s`, parent: `r${i}`, role: 'text', text: pick(words), silent: pick([true, undefined]) })]).flat();
  const table = { ...snap, nodes: [node({ id: 'list', role: 'list' }), ...list] }, search = finder(table, treeOf(table), () => Promise.resolve(table));
  let rows = 0;
  for (const row of ['Order 7', 'Order 41', 'Order 99', ...words]) for (const w of words) for (const sel of [{ role: 'button' as const, name: w, row }, { text: w, row }]) for (const toPress of [true, false]) {
    const near = (await search(sel, toPress)).hits, all = locate(table, sel, toPress);
    assert.deepEqual(near.map((n) => n.id), (toPress || sel.text === undefined ? all : all.filter((n) => !n.silent)).map((n) => n.id), JSON.stringify([sel, toPress]));
    rows += near.length;
  }
  assert.ok(rows > 10, String(rows));
});

test('Takes the first steps of a file as they are counted in it', () => {
  const file = 'app: shop\nsteps:\n  - open: { reset: true }\n  # sign in first\n  - use: login.yaml\n  -\n    tap: Banana\n  - tap: [unfinished\n';
  assert.equal(firstSteps(file, 1).trimEnd().split('\n').at(-1), '  # sign in first');
  assert.equal(firstSteps(file, 2).trimEnd().split('\n').at(-1), '  - use: login.yaml');
  assert.equal(firstSteps(file, 3).trimEnd().split('\n').at(-1), '    tap: Banana');
  assert.equal(firstSteps('steps:\n  - open\n', 5), 'steps:\n  - open\n');
});

const screen = (items: Item[]): Screen => ({ items, unreadable: ['iframe src=https://pay.example/kim'], restless: false, waiting: 0 });
test('Only what is listed for the names scope goes out', () => {
  const extra = { ...item({ shows: 'Pay 4500', coveredBy: '"Hello Kim"', options: ['Kim'], place: 'covered' }), later: 'added one day' } as Item, out = within(screen([extra, item({ kind: 'text', name: 'Total 4500', use: '- expect: { visible: Total 4500 }' }), item({ name: 'Pear', use: '- tap: Pear 4500', wide: true }), item({ name: 'Edit', use: '- tap: { text: Edit, row: Kim }', row: 'Kim' }), item({ name: 'Edit', use: '- tap: { text: Edit, row: Fruit }', row: 'Fruit' }), item({ kind: 'heading', name: 'Fruit', use: '- expect: { visible: Fruit }' })]), 'names');
  assert.doesNotMatch(JSON.stringify(out), /4500|Kim|kim|later/);
  assert.deepEqual([out.texts, out.items.map((i) => i.name), out.items[1]!.missing, out.unreadable], [1, ['Pay', 'Pear', 'Edit', 'Edit', 'Fruit'], 'withheld', ['iframe']]);
  // The text of a row may only go out if it is one of the names anyway.
  assert.deepEqual(out.items.slice(2, 4).map((i) => i.use ?? i.missing), ['withheld', '- tap: { text: Edit, row: Fruit }']);
});

test('An AI tool may read what it has started, also on a build server or in a terminal, and of anything unknown it may be the reader', () => {
  const at = (stdin: boolean, stdout = stdin) => ({ stdin: { isTTY: stdin }, stdout: { isTTY: stdout } });
  for (const name of ['AI_AGENT', 'CLAUDECODE', 'CURSOR_AGENT', 'GEMINI_CLI', 'CODEX_SANDBOX']) {
    assert.deepEqual([startedByAi({ [name]: '1' }), startedByAi({ [name]: ' ' })], [true, false], name);
    assert.equal(forPeople({ [name]: '1', CI: 'true' }, at(true)), false, name);
  }
  for (const name of ['CI', 'TF_BUILD', 'TEAMCITY_VERSION', 'CODEBUILD_BUILD_ID', 'JENKINS_URL']) assert.equal(forPeople({ [name]: 'True' }, at(false)), true, name);
  // Other programs set these as well.
  assert.equal(forPeople({ BUILD_ID: '7', BUILD_NUMBER: '7' }, at(false)), false);
  assert.deepEqual([forPeople({}, at(true)), forPeople({}, at(true, false)), forPeople({}, at(false))], [true, false, false]);
});

test('An ID goes to an AI tool only if nothing else tells the element apart', () => {
  const all = [item({ name: 'Pay', id: 'pay-kim', use: '- tap: Pay', by: 'text' }), item({ id: 'icon-1', use: '- tap: { id: icon-1 }', by: 'id' }), item({ id: 'icon-2', use: undefined, missing: 'unnamed' }), item({ kind: 'text', name: '$4.50', id: 'total', use: '- expect: { visible: $4.50 }', by: 'text' })];
  assert.deepEqual(within(screen(all), 'names').items.map((i) => i.id), [undefined, 'icon-1', 'icon-2']);
  assert.deepEqual(within(screen(all), 'text').items.map((i) => i.id), [undefined, 'icon-1', 'icon-2', 'total']);
});

test('A person is only there if both ends are a terminal, and CI counts unless it is off', () => {
  const io = (stdin?: boolean, stdout?: boolean) => personHere({ stdin: { isTTY: stdin }, stdout: { isTTY: stdout } });
  assert.deepEqual([io(true, true), io(true), io(undefined, true), io()], [true, false, false, false]);
  assert.deepEqual([undefined, '', '0', 'false', 'FALSE', 'true', '1', 'yes'].map((CI) => buildServer({ CI })), [false, false, false, false, false, true, true, true]);
});

const configFile = async (more = '', url = 'http://u:pw@localhost:3000/?key=k') => { await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: ${url}\n${more}`); return loadConfig(dir); };
const URL_ = (c: Config) => c.apps.shop!.web!.url;

test('An answer only counts for the same app, address and config file, and the record holds no password', async () => {
  const config = await configFile();
  assert.equal((await allowed(config, 'shop', URL_(config))).scope, 'off');
  await allow(config, 'shop', URL_(config), 'names');
  assert.equal((await allowed(config, 'shop', URL_(config))).scope, 'names');
  const record = JSON.parse(await readFile(grantsFile(), 'utf8')) as { allowed: Record<string, string>[] };
  assert.deepEqual(Object.keys(record.allowed[0]!), ['app', 'address', 'config', 'scope', 'since']);
  assert.doesNotMatch(JSON.stringify(record), /pw/);
  assert.deepEqual([(await allowed(config, 'shop', 'http://localhost:3001/')).scope, (await allowed(config, 'shop', 'http://localhost:3001/')).moved], ['off', 'http://localhost:3000/?key=k']);
  assert.equal((await allowed({ ...config, path: join(dir, 'other.yaml') }, 'shop', URL_(config))).scope, 'off');
  assert.deepEqual([await forbid(config, 'shop'), await forbid(config, 'shop'), (await allowed(config, 'shop', URL_(config))).scope], [true, false, 'off']);
});

test('A record that cannot be read allows nothing', async () => {
  const config = await configFile();
  await allow(config, 'shop', URL_(config), 'text');
  for (const broken of ['', '{', '[]', 'null', '{"allowed":{}}', '{"allowed":[null,{"app":"shop","scope":"all"}]}']) { await writeFile(grantsFile(), broken); assert.equal((await allowed(config, 'shop', URL_(config))).scope, 'off', broken); }
});

/** Runs "mimicproof ai shop" and answers with this. */
const ask = async (config: Config, answer: string, o: { off?: boolean; person?: boolean; byAi?: boolean; env?: string[] } = {}) => {
  const said: string[] = [], asked: string[] = [];
  const code = await ai(config, 'shop', { platforms: ['web'], off: o.off, env: o.env }, { person: o.person ?? true, byAi: o.byAi ?? false, print: (t) => { said.push(t); }, ask: (q) => { asked.push(q); return Promise.resolve(answer); } });
  return { code, said: said.join('\n'), asked: asked.length, scope: (await allowed(config, 'shop', URL_(config))).scope };
};

test('Only a clear yes from a person turns it on', async () => {
  const config = await configFile();
  for (const no of ['', 'n', 'no', '아니요', 'yess', 'y']) assert.equal((await ask(config, no)).scope, 'off', no);
  const program = await ask(config, 'yes', { person: false });
  assert.deepEqual([program.code, program.asked, program.scope], [2, 0, 'off']);
  // An AI tool that has opened the terminal could type the answer.
  const opened = await ask(config, 'yes', { byAi: true });
  assert.deepEqual([opened.code, opened.asked, opened.scope], [2, 0, 'off']);
  assert.match(opened.said, /AI 도구가 연 터미널에서는 켤 수 없습니다[\s\S]*여세요\.[\s\S]*\n {2}cd ".+"\n {2}npx mimicproof ai shop$/);
  assert.ok(opened.said.includes(`cd "${dirname(config.path)}"`));
  assert.doesNotMatch(opened.said, /AI_AGENT|CLAUDECODE|CURSOR_AGENT|GEMINI_CLI|CODEX_SANDBOX/);
  const on = await ask(config, ' 켜기 ');
  assert.deepEqual([on.code, on.scope], [0, 'names']);
  assert.match(on.said, /보여 주지 않는 것: 테스트에 쓰는 비밀번호[\s\S]*시험용 자료[\s\S]*회사에서[\s\S]*보고서 파일[\s\S]*끄는 방법: npx mimicproof ai shop --off/);
  assert.doesNotMatch(on.said, /u:pw|key=k/);
  const again = await ask(config, 'yes');
  assert.deepEqual([again.asked, again.scope], [0, 'names']);
  // Turning it off is fine from anywhere.
  assert.equal((await ask(config, '', { off: true, byAi: true })).scope, 'off');
});

test('The user chooses which environment variables an AI tool may type into any field', async () => {
  const config = await configFile(), tests = join(dirname(config.path), 'tests'), kept = async () => (JSON.parse(await readFile(grantsFile(), 'utf8')) as { allowed: { env?: string[] }[] }).allowed[0]?.env, was = process.env.SHOP_EMAIL;
  process.env.SHOP_EMAIL = 'kim-in-env@example.com';
  await mkdir(join(tests, 'node_modules'), { recursive: true });
  const typing = (app: string, ...names: string[]) => `app: ${app}\nsteps:\n  - open\n${names.map((n) => `  - type: { into: Field, env: ${n} }\n`).join('')}`;
  try {
    await writeFile(join(tests, 'login.yaml'), typing('shop', 'SHOP_EMAIL', 'SHOP_PASSWORD', 'GITHUB_USER'));
    await writeFile(join(tests, 'other.yaml'), typing('desk', 'DESK_EMAIL'));
    await writeFile(join(tests, 'broken.yaml'), 'app: shop\nsteps: [ {');
    await writeFile(join(tests, 'node_modules', 'a.yaml'), typing('shop', 'FROM_A_PACKAGE'));
    // The names in the tests are part of the same question. Secret ones need no permission, and those of other programs get none.
    const on = await ask(config, '켜기');
    assert.match(on.said, /아무 칸에나 입력할 수 있는 것: 이 앱의 테스트에 적힌 환경 변수 SHOP_EMAIL의 값/);
    assert.doesNotMatch(on.said, /SHOP_PASSWORD|GITHUB_USER|DESK_EMAIL|FROM_A_PACKAGE|kim-in-env/);
    assert.deepEqual([on.asked, await kept()], [1, ['SHOP_EMAIL']]);
    // Another one is a question of its own, and only a clear yes counts.
    const no = await ask(config, '', { env: ['SHOP_CITY'] });
    assert.match(no.said, /SHOP_CITY의 값을 "shop"\(.+\)의 아무 칸에나[\s\S]*바뀐 것이 없습니다/);
    assert.deepEqual(await kept(), ['SHOP_EMAIL']);
    await ask(config, 'yes', { env: ['SHOP_CITY', 'SHOP_EMAIL'] });
    assert.deepEqual(await kept(), ['SHOP_EMAIL', 'SHOP_CITY']);
    // One that a test has got since then is named, but not added.
    await writeFile(join(tests, 'pay.yaml'), typing('shop', 'SHOP_NAME'));
    const later = await ask(config, 'yes');
    assert.equal(later.asked, 0);
    assert.match(later.said, /아무 칸에나 입력할 수 있는 환경 변수: SHOP_EMAIL, SHOP_CITY[\s\S]*npx mimicproof ai shop --env SHOP_NAME/);
    assert.deepEqual(await kept(), ['SHOP_EMAIL', 'SHOP_CITY']);
    // Nobody but the user can add one, and no secret can be added at all.
    const program = await ask(config, 'yes', { env: ['SHOP_NAME'], person: false });
    assert.deepEqual([program.code, program.asked], [2, 0]);
    assert.match(program.said, /npx mimicproof ai shop --env SHOP_NAME$/);
    for (const name of ['SHOP_PASSWORD', 'AWS_REGION', 'not a name']) await assert.rejects(ask(config, 'yes', { env: [name] }), (e: Error) => e.message.includes(name) && e.name === 'UsageError', name);
    // Somebody may have changed the record by hand.
    await writeFile(grantsFile(), (await readFile(grantsFile(), 'utf8')).replace('"SHOP_CITY"', '"SHOP_CITY", "AWS_REGION", "JWT_TOKEN", 7'));
    assert.deepEqual((await allowed(config, 'shop', URL_(config))).grant?.env, ['SHOP_EMAIL', 'SHOP_CITY']);
    await ask(config, '', { off: true });
    assert.equal((await allowed(config, 'shop', URL_(config))).grant, undefined);
  } finally { await rm(tests, { recursive: true, force: true }); if (was === undefined) delete process.env.SHOP_EMAIL; else process.env.SHOP_EMAIL = was; }
});

test('All text needs both settings and a second answer, and goes back to names without them', async () => {
  const plain = await configFile();
  await ask(plain, 'yes');
  const half = await ask(await configFile('    ai: text\n'), 'yes');
  assert.deepEqual([half.asked, half.scope], [0, 'names']);
  assert.match(half.said, /test_only: true가 없습니다/);
  const both = await configFile('    ai: text\n    test_only: true\n');
  assert.equal((await allowed(both, 'shop', URL_(both))).scope, 'names');
  const no = await ask(both, '');
  assert.deepEqual([no.asked, no.scope], [1, 'names']);
  assert.match(no.said, /모든 글자를 AI 도구에 보여 줄까요\?/);
  assert.equal((await ask(both, 'yes')).scope, 'text');
  const less = await configFile();
  assert.equal((await allowed(less, 'shop', URL_(less))).scope, 'names');
});

test('Wrong values for the two settings are refused', async () => {
  await assert.rejects(configFile('    test_only: maybe\n'), /test_only에는 true나 false/);
  await assert.rejects(configFile('    ai: image\n'), /"image"은\(는\) 쓸 수 없습니다/);
});
