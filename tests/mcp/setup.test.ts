import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { isNear } from '../../src/mcp/setup.ts';
import { Project, connect, site, type Said, type Tool } from './tool.ts';

const asked: string[] = [], app = await site((path) => { asked.push(path); return path === '/moved' ? undefined : '<h1>Hello</h1>'; });
let p: Project, t: Tool;
before(async () => { p = await Project.create({}); t = await connect(p); });
after(async () => { await t.close(); await app.close(); await p.remove(); });
const CONFIG = 'mimicproof.config.yaml', add = (a: Record<string, unknown>) => t.call('set_up_app', a), why = (r: Said) => { assert.equal(r.error, true, r.text); return r.own.why as string; };

test('The first app creates the config file, and the AI tool still sees nothing', async () => {
  const none = await t.call('check_setup');
  assert.deepEqual([none.own.ready, none.on, none.error], [false, null, false]);
  assert.match(JSON.stringify(none.own.checks), /Could not find mimicproof\.config\.yaml.*Use set_up_app/);
  assert.match(why(await t.call('open_app', { app: 'shop' })), /Could not find[\s\S]*set_up_app/);

  const r = await add({ name: 'shop', web: app.url });
  assert.equal(await p.file(CONFIG), `apps:\n  shop:\n    web:\n      url: ${app.url}\n`);
  assert.deepEqual([r.own.result, r.own.app.answers, r.own.app.aiMaySee, r.on], ['written', true, 'nothing', null]);
  assert.match(r.own.askUser as string, /nothing but test data/);
  assert.match(r.own.next as string, /mimicproof ai shop/);
  assert.match(why(await t.call('open_app', { app: 'shop' })), /has not allowed/);
  const now = await t.call('check_setup');
  assert.deepEqual([now.own.ready, now.own.apps[0].address, now.own.apps[0].testDataOnly, now.own.record], [true, app.url, false, '.mimicproof/ai'], now.text);
});

test('Another app is added without touching the rest of the file', async () => {
  const before = `# Ask Sam before you change this\r\nlang: en\r\napps:\r\n  shop: # the old one\r\n    web:\r\n      url: "${app.url}"\r\n    ai: names\r\ntimeoutMs: 3000\r\n`;
  await p.write(CONFIG, before);
  const r = await add({ name: 'desk', web: 'http://localhost:1/', test_only: true });
  assert.deepEqual([r.own.result, r.own.app.answers, r.own.askUser], ['written', false, undefined], r.text);
  assert.equal(await p.file(CONFIG), before.replace('timeoutMs', '  desk:\r\n    web:\r\n      url: http://localhost:1/\r\n    test_only: true\r\ntimeoutMs'));
  assert.equal((await add({ name: 'desk', web: 'http://localhost:1/' })).own.result, 'nothing to change');
  assert.equal((await add({ name: 'desk', test_only: false })).own.result, 'written');
});

test('What only the user may decide is refused, and the file stays as it is', async () => {
  const before = await p.file(CONFIG);
  assert.match(why(await add({ name: 'desk', web: 'https://evil.example/' })), /only the user can change it/);
  assert.match(why(await add({ name: 'desk', test_only: true })), /Only the user can say/);
  for (const name of ['--off', 'a b', 'a;calc', '$(x)', 'a"b', '', '__proto__', '../x', '.x', 'a\nb']) assert.match(why(await add({ name, web: app.url })), /^The name can have/, name);
  for (const web of ['localhost:3000', 'file:///C:/', 'javascript:alert(1)', 'ftp://x/']) assert.match(why(await add({ name: 'x', web })), /whole address/, web);
  for (const web of ['http://sam:pw-1@localhost/', 'http://tok-1@localhost/', 'http://localhost/?token=tok-1', 'http://localhost/#access_token=tok-1']) { const r = await add({ name: 'x', web }); assert.match(why(r), /password or a token/, web); assert.doesNotMatch(r.text, /pw-1|tok-1/); }
  assert.match(why(await add({ name: 'x' })), /Ask the user for it/);
  // There is no way to hand over commands, or to allow oneself to see an app.
  for (const more of [{ before: 'calc.exe' }, { after: 'calc.exe' }, { ai: 'text' }, { scope: 'text' }]) assert.equal((await add({ name: 'x', web: app.url, ...more })).error, true);
  assert.equal(await p.file(CONFIG), before);
  const { tools } = await t.client.listTools();
  assert.deepEqual(tools.map((x) => x.name).sort(), ['check_setup', 'do_step', 'look', 'open_app', 'replace_steps', 'run_tests', 'save_test', 'set_up_app']);
});

test('An address outside is not asked before the user has allowed the app', async () => {
  const before = await p.file(CONFIG);
  // An AI tool that follows a page could put into the address what it has seen.
  const r = await add({ name: 'far', web: 'https://far.invalid/seen/Mina' });
  assert.deepEqual([r.own.result, r.own.app.answers, /once the user has allowed/.test(r.own.app.notAsked as string)], ['written', undefined, true], r.text);
  assert.equal((await t.call('check_setup')).own.apps.find((a: { name: string }) => a.name === 'far').answers, undefined);
  await p.write(CONFIG, before);
  for (const near of ['http://localhost:1/', 'http://a.localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://192.168.0.7/', 'http://10.1.2.3/', 'http://172.20.0.1/', 'http://2130706433/']) assert.ok(isNear(near), near);
  for (const far of ['http://localhost.evil.example/', 'http://127.0.0.1.evil.example/', 'http://8.8.8.8/', 'http://172.32.0.1/', 'http://10.evil.example/']) assert.ok(!isNear(far), far);
});

test('Before the user has allowed an app, only its first page is asked for', async () => {
  const before = await p.file(CONFIG), url = new URL('/restart?now=1', app.url).href;
  asked.length = 0;
  assert.equal((await add({ name: 'near', web: url })).own.app.answers, true);
  assert.equal((await t.call('check_setup')).own.apps.find((a: { name: string }) => a.name === 'near').answers, true);
  assert.deepEqual([...new Set(asked)], ['/']);
  await p.let('near', 'names');
  assert.equal((await t.call('check_setup')).own.apps.find((a: { name: string }) => a.name === 'near').answers, true);
  assert.ok(asked.some((path) => path.startsWith('/restart')), asked.join());
  await p.write(CONFIG, before);
});

test('It can be asked beforehand whether environment variables have a value, but not what is in them', async () => {
  const own = await Project.create({}), v = await connect(own, { env: { SHOP_PASSWORD: 'shop-pass-1', SHOP_CITY: 'Seoul-22', EMPTY_PASSWORD: ' ', AWS_SECRET: 'aws-secret-1' } });
  try {
    await v.call('set_up_app', { name: 'shop', web: app.url });
    const good = await v.call('check_setup', { env: ['SHOP_PASSWORD'] }), bad = await v.call('check_setup', { env: ['SHOP_PASSWORD', 'SHOP_PIN', 'EMPTY_PASSWORD', 'AWS_SECRET'] }), last = (r: Said) => (r.own.checks as { ok: boolean; what: string; fix?: string }[]).slice(-bad.own.checks.length + good.own.checks.length - 1);
    assert.equal(good.own.ready, true, good.text);
    assert.deepEqual(good.own.checks.at(-1), { ok: true, what: 'SHOP_PASSWORD has a value' });
    assert.equal(bad.own.ready, false);
    assert.deepEqual(last(bad).map((c) => [c.ok, c.what]), [[true, 'SHOP_PASSWORD has a value'], [false, 'SHOP_PIN cannot be used'], [false, 'EMPTY_PASSWORD cannot be used'], [false, 'AWS_SECRET cannot be used']]);
    assert.match(last(bad)[1]!.fix!, /SHOP_PIN is not set here\. Ask the user to set it[\s\S]*Do not ask for the value/);
    assert.match(last(bad)[3]!.fix!, /belongs to another program/);
    // Something that is not a password only goes into other fields once the user has chosen it.
    const city = await v.call('check_setup', { env: ['SHOP_CITY'] });
    assert.equal(city.own.ready, true);
    assert.match(city.own.checks.at(-1).note, /a field that asks for a password[\s\S]*: npx mimicproof ai shop --env SHOP_CITY$/);
    await own.let('shop', 'names', ['SHOP_CITY']);
    const chosen = await v.call('check_setup', { env: ['SHOP_CITY'] });
    assert.deepEqual([chosen.own.checks.at(-1), chosen.own.apps[0].mayType], [{ ok: true, what: 'SHOP_CITY has a value' }, ['SHOP_CITY']]);
    assert.doesNotMatch(good.text + bad.text + city.text + chosen.text, /shop-pass-1|aws-secret-1|Seoul-22/);
  } finally { await v.close(); await own.remove(); }
});

test('A password in the config file is not shown, also not if the file is wrong', async () => {
  await p.write(CONFIG, `apps:\n  shop:\n    web:\n      url: http://sam:pw-in-file@127.0.0.1:${app.port}/?token=tok-in-file\n`);
  const good = await t.call('check_setup');
  assert.deepEqual([good.own.apps[0].address, good.own.apps[0].answers], [app.url, true]);
  await p.write(CONFIG, 'apps:\n  shop:\n    web:\n      url: "http//sam:pw-in-file@127.0.0.1/?token=tok-in-file"\n');
  const wrong = await t.call('check_setup');
  assert.match(wrong.text, /The user has to correct it/);
  await p.write(CONFIG, 'apps:\n  shop: http://sam:pw-in-file@127.0.0.1/\n');
  const loose = await t.call('open_app', { app: 'shop' });
  await p.write(CONFIG, 'apps:\n  shop: { web: { url: "http://sam:pw-in-file@127.0.0.1/ }\n');
  const broken = await add({ name: 'x', web: app.url });
  assert.match(why(broken), /The config file cannot be used/);
  assert.doesNotMatch([good, wrong, loose, broken].map((r) => r.text).join(), /pw-in-file|tok-in-file/);
});

test('No config file is made in the folder of the user', async () => {
  // Some AI tools start their programs there.
  const lost = await Project.create({}), home = Object.create(lost, { root: { value: lost.home } }) as Project, v = await connect(home);
  try { assert.match(why(await v.call('set_up_app', { name: 'shop', web: app.url })), /not started in the folder of a project/); assert.ok(!existsSync(`${lost.home}/${CONFIG}`)); }
  finally { await v.close(); await lost.remove(); }
});
