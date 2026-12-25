import '../ko.ts';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { startShop } from '../../examples/shop-web/server.ts';
import { App } from '../../src/core/engine.ts';
import { parseFlow } from '../../src/core/flow.ts';
import { locate } from '../../src/core/locate.ts';
import { WebDriver } from '../../src/drivers/web.ts';
import { targetOf } from '../../src/look/line.ts';
import { unmarked } from '../people.ts';

/** Makes a program believe that a person sits in front of it. */
const PERSON = ['--import', 'data:text/javascript,process.stdin.isTTY=true;process.stdout.isTTY=true'];
const shop = await startShop(0), env = { SHOP_PASSWORD: 'shop-pass-1' };
let dir = '', home = '', visits = 0;
const counter = createServer((q, r) => { visits++; r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/offer' ? `<h1>Orders</h1><button onclick="this.textContent='Paid'">Pay</button><div style="position:fixed;inset:0;background:#fff"><h2>Special offer</h2><button onclick="this.parentNode.remove()">Close</button></div>` : q.url === '/note' ? `<h1>Notes</h1><p id=o></p><label>Note <input id=n></label><button onclick="o.textContent=confirm('Delete the note '+n.value+' of Alex Kim?')?'Deleted':'Kept'">Ask</button><button onclick="o.textContent='Written'">Write</button><button onclick="for(;;);">Freeze</button>` : q.url === '/asks' ? `<h1>Orders</h1><p id=o></p><button onclick="o.textContent=confirm('Cancel the order of Alex Kim?')?'Canceled':'Kept'">Cancel order</button>` : q.url === '/twice' ? `<h1>Orders</h1><p id=o></p><button onclick="o.textContent=confirm('Cancel the order?')?'Canceled':confirm('Then keep it for a week?')?'Reserved':'Kept'">Cancel order</button>` : '<h1>Orders</h1><p>Total $4.50</p><button>Pay</button><input aria-label=Coupon value=typed-1>'); });
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-look-'));
  home = join(dir, 'home');
  // Chrome does not start without this folder on Windows.
  await mkdir(join(home, 'AppData', 'Local'), { recursive: true });
  await new Promise<void>((done) => counter.listen(0, '127.0.0.1', done));
  await writeFile(join(dir, 'mimicproof.config.yaml'), config());
  for (const f of ['login.yaml', 'order.yaml']) await writeFile(join(dir, f), await readFile(resolve('examples/flows', f), 'utf8'));
  const order = await readFile(resolve('examples/flows/order.yaml'), 'utf8');
  await writeFile(join(dir, 'stuck.yaml'), order.replace('{ reset: true }', '{ reset: true, params: { bug: veil-stuck } }'));
  await writeFile(join(dir, 'begun.yaml'), 'app: shop\nsteps:\n  - open: { reset: true }\n  - type: { into: Email, text: someone@example.com }\n  - use: login.yaml\n  - tap:\n');
  await writeFile(join(dir, 'wrong.yaml'), 'app: small\nsteps:\n  - open\n  - expect: { visible: { role: textbox, name: Coupon }, value: typed-2 }\n');
});
after(async () => { await shop.close(); counter.closeAllConnections(); counter.close(); await rm(dir, { recursive: true, force: true }); });
const config = (more = '', port = (counter.address() as AddressInfo).port) => `apps:\n  shop:\n    web:\n      url: ${shop.url}\n  small:\n    web:\n      url: http://127.0.0.1:${port}/\n${more}`;

/** A command that does not come to an end is stopped after a minute, with -1 as its code. */
const cli = (args: string[], o: { person?: boolean; ci?: string; cwd?: string } = {}) => new Promise<{ code: number; out: string; err: string }>((done) => {
  const rest = unmarked();
  execFile(process.execPath, [...(o.person ? PERSON : []), resolve('src/cli.ts'), ...args], { timeout: 60_000, cwd: o.cwd ?? dir, encoding: 'utf8', env: { ...rest, ...env, USERPROFILE: home, HOME: home, LOCALAPPDATA: join(home, 'AppData', 'Local'), ...(o.ci !== undefined && { CI: o.ci }) } }, (e, out, err) => done({ code: e?.killed ? -1 : Number(e?.code ?? 0), out, err }));
});
/** What a person does with "mimicproof ai <app>". */
async function grant(cwd: string, app: string, scope: 'names' | 'text'): Promise<void> {
  const { allow } = await import('../../src/ai/scope.ts'), { loadConfig } = await import('../../src/core/config.ts');
  const keys = ['USERPROFILE', 'HOME'] as const, was = keys.map((k) => process.env[k]);
  for (const k of keys) process.env[k] = home;
  try { const c = await loadConfig(cwd); await allow(c, app, c.apps[app]!.web!.url, scope); } finally { for (const [i, k] of keys.entries()) if (was[i] === undefined) delete process.env[k]; else process.env[k] = was[i]; }
}
const pasted = (out: string) => out.split('\n').filter((l) => /^ {2}(- |# )/.test(l)).join('\n');
const uses = (out: string) => pasted(out).split('\n').filter((l) => l.startsWith('  - ')).map((l) => l.trim().replace(/ +# [^"]*$/, ''));

test('On every screen of the shop, each printed line finds one element, and the steps work', async () => {
  const driver = new WebDriver({ channel: 'chrome' }), include = (file: string) => ({ file, source: login }), login = await readFile(join(dir, 'login.yaml'), 'utf8'), order = await readFile(join(dir, 'order.yaml'), 'utf8');
  const screens: [string[], number, string[]][] = [
    [[], 0, ['- type: { into: Email, text: "" }', '- type: { into: Password, text: "" }', '- tap: Log in']],
    [['--flow', 'order.yaml', '--steps', '3'], 3, ['- expect: { visible: Products }', '- tap: Apple', '- tap: Banana', '- tap: Grapes']],
    [['--flow', 'order.yaml', '--steps', '4'], 4, ['- expect: { visible: Banana }', '- expect: { visible: $4.50 }', '- tap: Order']],
    [['--flow', 'order.yaml', '--steps', '8'], 8, ['- type: { into: Recipient, text: "" }', '- type: { into: Address, text: "" }', '- tap: { role: checkbox, name: Leave at the door }', '- expect: { visible: { text: $4.50, row: Total } }', '- tap: Pay']],
    [['--flow', 'order.yaml'], 99, ['- expect: { visible: Your order is complete }']],
  ];
  try {
    for (const [args, n, wanted] of screens) {
      const { code, out, err } = await cli(['look', 'shop', ...args], { person: true }), lines = uses(out);
      assert.deepEqual([code, err], [0, ''], out + err);
      for (const w of wanted) assert.ok(lines.includes(w), `${w}\n${out}`);
      // On the last screen, the shop itself shows who gets the order and where.
      assert.doesNotMatch(out, n > 90 ? /shop-pass-1|test@example\.com/ : /Alex Kim|1 Main Street|shop-pass-1|test@example\.com/);
      // Goes to the same screen without look, pastes all of it and does every step on a screen of its own.
      const read = (source: string) => parseFlow(source, { file: join(dir, 'x.yaml'), env, include }).steps;
      const before = n ? read(order).slice(0, n > 90 ? undefined : n + read(`app: shop\nsteps:\n  - use: login.yaml\n`).length - 1) : read('app: shop\nsteps:\n  - open: { reset: true }\n');
      const rows = read(`app: shop\nsteps:\n${pasted(out)}\n`);
      assert.equal(rows.length, lines.length);
      for (const [i, row] of rows.entries()) {
        const app = new App(driver, { web: { url: shop.url } }, 5_000);
        for (const s of before) await s.run(app);
        assert.equal(locate(await driver.snapshot(500), targetOf(lines[i]!)!, !lines[i]!.startsWith('- expect')).length, 1, lines[i]);
        await row.run(app);
      }
    }
  } finally { await driver.close(); }
});

test('Says where the steps stopped and shows the screen at that moment', async () => {
  const { code, out } = await cli(['look', 'shop', '--flow', 'stuck.yaml', '--timeout', '1500'], { person: true });
  assert.equal(code, 1);
  assert.match(out, /stuck\.yaml의 단계를 실행합니다\. 앱에서 정말로 실행되므로/);
  assert.match(out, /stuck\.yaml:\d+에서 멈췄습니다[\s\S]*Loading[\s\S]*- tap: Pay .*위에 "Loading"/);
});

test('Does the first steps only, also of a file that is not finished', async () => {
  const { code, out } = await cli(['look', 'shop', '--flow', 'begun.yaml', '--steps', '2'], { person: true });
  assert.equal(code, 0, out);
  assert.match(out, /앞 2단계를 실행한 다음/);
  assert.match(out, /into: Email, text: "" } .*이미 채워져 있음/);
  assert.doesNotMatch(out, /someone@/);
  const all = await cli(['look', 'shop', '--flow', 'begun.yaml'], { person: true });
  assert.deepEqual([all.code, /begun\.yaml:6/.test(all.err)], [2, true]);
});

test('What is in a field is not shown when a step stops at it', async () => {
  const { code, out, err } = await cli(['look', 'small', '--flow', 'wrong.yaml', '--timeout', '300'], { person: true });
  assert.equal(code, 1);
  assert.doesNotMatch(out + err, /typed-1/);
});

test('Finds words, and says how many there are and what is similar if there are none', async () => {
  const one = await cli(['look', 'shop', '--find', 'PASS'], { person: true });
  assert.deepEqual(uses(one.out), ['- type: { into: Password, text: "" }']);
  assert.match(one.out, /요소 5개 가운데 "PASS"이\(가\) 든 것은 1개입니다/);
  const none = await cli(['look', 'shop', '--find', 'Passwrod'], { person: true });
  assert.match(none.out, /"Passwrod"이\(가\) 든 것은 없습니다\.\n비슷한 것: "Password"/);
});

test('Gives programs the same list as JSON and nothing else', async () => {
  const { out } = await cli(['look', 'shop', '--flow', 'login.yaml', '--json'], { person: true }), view = JSON.parse(out) as { app: string; total: number; items: { kind: string; name: string; use: string }[] };
  assert.deepEqual([view.app, view.total, view.items.length], ['shop', 26, 26]);
  assert.deepEqual(view.items.filter((i) => i.kind === 'button').map((i) => i.use), ['All', 'Citrus', 'Tropical', 'Local', 'Apple', 'Banana', 'Grapes', 'Orange', 'Lemon', 'Avocado'].map((n) => `- tap: ${n}`));
});

test('Tells what is wrong with the command before it opens the app', async () => {
  for (const [args, said] of [
    [['look'], /앱 이름을 적어 주세요: npx mimicproof look shop/], [['look', 'shpo'], /"shpo" 앱이 없습니다\. shop을\(를\)/], [['look', 'shop', 'small'], /앱을 하나만/], [['look', 'shop', '--steps', '3'], /--flow로 함께/],
    [['look', 'shop', '--flow', 'order.yaml', '--steps', '0'], /1 이상의 정수/], [['look', 'shop', '--find', ' '], /찾을 글자/], [['look', 'small', '--flow', 'order.yaml'], /"small"이\(가\) 아니라 "shop" 앱의 테스트/],
    [['test', 'order.yaml', '--steps', '3'], /--steps 옵션은 mimicproof look에만/], [['look', 'shop', '--off'], /--off 옵션은 mimicproof ai에만/], [['look', 'shop', '--flow', 'nofile.yaml'], /파일이 없습니다/],
  ] as const) {
    const { code, out, err } = await cli([...args], { person: true });
    assert.equal(code, 2, args.join(' '));
    assert.match(out + err, said);
  }
});

test('When a program reads the output, nothing of the screen is shown and the app is not even opened, until the user turns it on', async () => {
  visits = 0;
  for (const args of [['look', 'small'], ['look', 'small', '--json'], ['look', 'small', '--find', 'Pay'], ['look', 'small', '--find', 'nothing'], ['look', 'small', '--flow', 'wrong.yaml']]) {
    const { code, out, err } = await cli(args), said = out + err;
    assert.equal(code, 2);
    assert.doesNotMatch(said, /Orders|Total|4\.50|Pay|Coupon|typed|요소/);
    assert.match(said, /mimicproof ai small/);
  }
  // It cannot turn it on by itself.
  const asked = await cli(['ai', 'small']);
  assert.equal(asked.code, 2);
  assert.match(asked.out + asked.err, /사용자가 자기 터미널에서 직접 답해야 합니다/);
  assert.equal(visits, 0);
  // People read what a build server prints.
  assert.match((await cli(['look', 'small'], { ci: 'true' })).out, /Total \$4\.50/);
  assert.equal((await cli(['look', 'small'], { ci: 'false' })).code, 2);
});

test('Shows names to a program once they are allowed, all text only if the config file has both settings too, and nothing after it is off or the address changed', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-scope-')), file = join(other, 'mimicproof.config.yaml');
  try {
    await writeFile(file, config());
    await writeFile(join(other, 'wrong.yaml'), await readFile(join(dir, 'wrong.yaml'), 'utf8'));
    await grant(other, 'small', 'text');
    const names = await cli(['look', 'small'], { cwd: other });
    assert.equal(names.code, 0, names.err);
    assert.match(names.out, /- tap: Pay/);
    assert.doesNotMatch(names.out + names.err, /Total|4\.50|typed-1/);
    const json = await cli(['look', 'small', '--json', '--find', '4.50'], { cwd: other });
    assert.doesNotMatch(json.out + json.err, /4\.50/);
    const stopped = await cli(['look', 'small', '--flow', 'wrong.yaml', '--timeout', '300'], { cwd: other });
    assert.equal(stopped.code, 1);
    assert.doesNotMatch(stopped.out + stopped.err, /Total|4\.50|typed-/);
    assert.match((await cli(['doctor'], { cwd: other })).out, /볼 수 있는 것: shop - 없음, small - 이름만\(\d{4}-/);

    await writeFile(file, config('    test_only: true\n    ai: text\n'));
    const text = await cli(['look', 'small'], { cwd: other });
    assert.match(text.out, /Total \$4\.50/);
    assert.doesNotMatch(text.out, /typed-1/);
    // The same app name in another project was not asked about.
    assert.equal((await cli(['look', 'small'])).code, 2);

    await writeFile(file, config('', 1));
    const moved = await cli(['look', 'small'], { cwd: other });
    assert.equal(moved.code, 2);
    assert.match(moved.err, /주소가 그 뒤에 바뀌었습니다/);
    await writeFile(file, config());
    assert.match((await cli(['ai', 'small', '--off'], { cwd: other })).out, /껐습니다/);
    assert.equal((await cli(['look', 'small'], { cwd: other })).code, 2);
  } finally { await rm(other, { recursive: true, force: true }); }
});

test('Says which window was closed on the way, as the config file wants it', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-offer-'));
  try {
    await writeFile(join(other, 'mimicproof.config.yaml'), `apps:\n  offer:\n    web:\n      url: http://127.0.0.1:${(counter.address() as AddressInfo).port}/offer\n    popups:\n      - { visible: Special offer, tap: Close }\n`);
    await writeFile(join(other, 'pay.yaml'), 'app: offer\nsteps:\n  - open\n  - tap: Pay\n');
    const seen = await cli(['look', 'offer', '--flow', 'pay.yaml'], { person: true, cwd: other });
    assert.equal(seen.code, 0, seen.out + seen.err);
    assert.match(seen.out, /"Special offer" 창을 닫았습니다/);
    assert.match(seen.out, /Paid/);
  } finally { await rm(other, { recursive: true, force: true }); }
});

test('When the app asks something in a window, a person sees the step that answers it, and a program only that there is a window', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-asks-'));
  try {
    await writeFile(join(other, 'mimicproof.config.yaml'), `apps:\n  asks:\n    web:\n      url: http://127.0.0.1:${(counter.address() as AddressInfo).port}/asks\n`);
    await writeFile(join(other, 'cancel.yaml'), 'app: asks\nsteps:\n  - open\n  - tap: Cancel order\n');
    const seen = await cli(['look', 'asks', '--flow', 'cancel.yaml'], { person: true, cwd: other });
    assert.equal(seen.code, 0, seen.out + seen.err);
    assert.match(seen.out, /- dialog: \{ text: "Cancel the order of Alex Kim\?", answer: accept \}/);
    // The page goes on after Cancel, so that there is a screen to show.
    assert.ok(uses(seen.out).includes('- expect: { visible: Kept }'), seen.out);
    await grant(other, 'asks', 'names');
    const told = await cli(['look', 'asks', '--flow', 'cancel.yaml'], { cwd: other });
    assert.equal(told.code, 0, told.out + told.err);
    assert.match(told.out, /- dialog: accept/);
    assert.doesNotMatch(told.out + told.err, /Alex|order of/);
    // Some apps ask again after Cancel.
    await writeFile(join(other, 'mimicproof.config.yaml'), `apps:\n  asks:\n    web:\n      url: http://127.0.0.1:${(counter.address() as AddressInfo).port}/twice\n`);
    const twice = await cli(['look', 'asks', '--flow', 'cancel.yaml'], { person: true, cwd: other });
    assert.equal(twice.code, 0, twice.out + twice.err);
    assert.match(twice.out, /- dialog: \{ text: "?Cancel the order\?"?, answer: accept \}/);
    assert.ok(uses(twice.out).includes('- expect: { visible: Kept }'), twice.out);
  } finally { await rm(other, { recursive: true, force: true }); }
});

test('A screen of another site is shown to a person with a remark, and to a program not at all', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-away-')), file = join(other, 'mimicproof.config.yaml');
  let back = '';
  const mail = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/back' ? `<script>alert('Alex Kim has mail'); confirm('Delete the mail of Alex?'); location.href = '${back}'</script>` : '<h1>Mail of Alex Kim</h1><button onclick="alert(\'Alex Kim has mail\')">Tell</button><button onclick="confirm(\'Delete the mail of Alex?\')">Delete</button>'); });
  await new Promise<void>((done) => mail.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(mail.address() as AddressInfo).port}`, home = createServer((_, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(`<h1>Orders</h1><a href="${at}/">Mail</a><a href="${at}/back">Check</a>`); });
  await new Promise<void>((done) => home.listen(0, '127.0.0.1', done));
  back = `http://127.0.0.1:${(home.address() as AddressInfo).port}/`;
  try {
    await writeFile(file, `apps:\n  away:\n    test_only: true\n    ai: text\n    web:\n      url: http://127.0.0.1:${(home.address() as AddressInfo).port}/\n`);
    const steps = (more = '') => writeFile(join(other, 'mail.yaml'), `app: away\nsteps:\n  - open\n  - tap: Mail\n${more}`), look = (...more: string[]) => ['look', 'away', '--flow', 'mail.yaml', '--timeout', '1000', ...more];
    await steps('  - tap: Tell\n');
    const seen = await cli(look(), { person: true, cwd: other });
    assert.equal(seen.code, 0, seen.out + seen.err);
    assert.match(seen.out, /Mail of Alex Kim/);
    assert.ok(seen.out.includes(`다른 사이트(${at})로 넘어간 화면입니다`), seen.out);
    for (const scope of ['names', 'text'] as const) {
      await grant(other, 'away', scope);
      for (const more of ['  - tap: Tell\n', '  - tap: Delete\n', '  - expect: { visible: Nothing }\n']) for (const args of [look(), look('--json')]) {
        await steps(more);
        const { code, out, err } = await cli(args, { cwd: other });
        assert.equal(code, 2, out + err);
        assert.match(out + err, /다른 주소로 넘어갔습니다/);
        assert.doesNotMatch(out + err, /Alex|mail of|has mail/i);
      }
    }
    // Its own screens are shown as before.
    const own = await cli(['look', 'away'], { cwd: other });
    assert.deepEqual([own.code, uses(own.out)], [0, ['- expect: { visible: Orders }', '- tap: Mail', '- tap: Check']], own.out + own.err);
    assert.doesNotMatch(own.out, /다른 사이트/);
    // The other site asked something and then went back. Its words stay here, but the screen of the app may be shown.
    await writeFile(join(other, 'mail.yaml'), 'app: away\nsteps:\n  - open\n  - tap: Check\n');
    const returned = await cli(look(), { cwd: other });
    assert.match(returned.out, /- expect: \{ visible: Orders \}[\s\S]*- dialog: accept/, returned.out + returned.err);
    assert.doesNotMatch(returned.out + returned.err, /Alex|has mail/);
  } finally { for (const s of [mail, home]) { s.closeAllConnections(); s.close(); } await rm(other, { recursive: true, force: true }); }
});

test('The doctor connects to an address with a password in it, and does not show what is secret in an address', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-doctor-')), file = join(other, 'mimicproof.config.yaml'), { port } = counter.address() as AddressInfo;
  const doctor = async (...urls: string[]) => { await writeFile(file, `apps:\n${urls.map((u, i) => `  a${i}:\n    web:\n      url: "${u}"\n`).join('')}`); return cli(['doctor'], { cwd: other }); };
  try {
    await writeFile(join(other, 'page.html'), '<h1>Hi</h1>');
    const page = pathToFileURL(join(other, 'page.html')).href, good = await doctor(`http://me:pw-77@127.0.0.1:${port}/a?key=tok-88#tok-99`, page);
    assert.match(good.out, new RegExp(`앱 a0에 연결됨: http://127\\.0\\.0\\.1:${port}/a\\n`));
    assert.match(good.out, /앱 a1에 연결됨: file:/);
    const bad = await doctor('http://me:pw-77@127.0.0.1:9/?key=tok-88', `${page}x`);
    assert.match(bad.out, /앱 a0에 연결할 수 없습니다: http:\/\/127\.0\.0\.1:9\/\n/);
    assert.match(bad.out, /앱 a1에 연결할 수 없습니다/);
    // An address that is not whole is quoted, so that the user finds it.
    const odd = await doctor('me:pw-77@shop.example'), slash = await doctor('ftp://me:p@w/pw-77@shop.example/a');
    assert.match(odd.out, /"\.\.\.@shop\.example"/);
    assert.match(slash.out, /"ftp:\/\/\.\.\.@shop\.example\/a"/);
    assert.doesNotMatch([good, bad, odd, slash].map((r) => r.out + r.err).join(), /pw-77|tok-88|tok-99/);
  } finally { await rm(other, { recursive: true, force: true }); }
});

test('look comes to an end when a step fails while the app asks something, or when the app has frozen', async () => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-stuck-'));
  try {
    await writeFile(join(other, 'mimicproof.config.yaml'), `apps:\n  note:\n    test_only: true\n    ai: text\n    web:\n      url: http://127.0.0.1:${(counter.address() as AddressInfo).port}/note\n`);
    const run = async (steps: string, person: boolean) => { await writeFile(join(other, 'note.yaml'), `app: note\nsteps:\n  - open\n${steps}`); const start = performance.now(), r = await cli(['look', 'note', '--flow', 'note.yaml', '--timeout', '1000'], { person, cwd: other }); return { ...r, ms: performance.now() - start }; };
    for (const next of ['dialog: { text: Something else, answer: accept }', 'tap: Write']) for (const scope of ['person', 'names', 'text'] as const) {
      if (scope !== 'person') await grant(other, 'note', scope);
      const r = await run(`  - tap: Ask\n  - ${next}\n`, scope === 'person'), all = r.out + r.err;
      assert.ok(r.code === 1 && r.ms < 30_000, `${next} ${scope} ${r.code} ${r.ms}\n${all}`);
      assert.match(all, /note\.yaml:5/);
      // Nothing was answered but with Cancel, and the screen after that is shown.
      assert.match(r.out, scope === 'names' ? /tap: Write/ : /visible: Kept/);
      if (scope === 'names') assert.doesNotMatch(all, /Alex|Delete the note/);
      // A step without the words would answer any question, so it is only told if the words have to stay here, and then with a warning.
      const full = all.includes('- dialog: { text: Delete the note  of Alex Kim?, answer: accept }') || all.includes('- dialog: { text: "Delete the note  of Alex Kim?", answer: accept }');
      assert.deepEqual([full, all.includes('- dialog: accept'), all.includes('다른 것을 물어도 답합니다')], scope === 'names' ? [false, true, true] : [true, false, false], all);
    }
    // What was typed into a field stays here, also when the app asks with it.
    const typed = await run('  - type: { into: Note, text: typed-7 }\n  - tap: Ask\n  - tap: Write\n', false);
    assert.equal(typed.code, 1);
    assert.match(typed.out, /- dialog: accept/);
    assert.doesNotMatch(typed.out + typed.err, /typed-7|Alex/);
    for (const person of [true, false]) {
      const r = await run('  - tap: Freeze\n  - tap: Write\n', person);
      assert.ok(r.code > 0 && r.ms < 45_000, `${r.code} ${r.ms}\n${r.out}${r.err}`);
      assert.match(r.err, /화면을 읽지 못했습니다/);
    }
  } finally { await rm(other, { recursive: true, force: true }); }
});
