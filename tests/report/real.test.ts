import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { forPeople } from '../people.ts';

const head = '<!doctype html><meta charset="utf-8"><title>App</title><style>body{margin:20px;font:16px sans-serif}button{height:40px}</style>';
const save = (more: string) => `${head}<h1>Shop</h1><button id=b>Save</button><p id=o></p>${more}`;
const PAGES: Record<string, string> = {
  login: `${head}<h1>Log in</h1><label>Password <input id=p type=password></label><button id=b>Enter</button><p id=o></p><script>b.onclick=()=>{o.textContent='Try again'}</script>`,
  // The next page has the password in a text that is drawn with CSS.
  drawn: `${head}<style>#o::after{content:attr(data-x)}</style><h1>Log in</h1><label>Password <input id=p type=password></label><button id=b>Enter</button><p id=o></p><script>b.onclick=()=>{o.dataset.x='You typed '+p.value}</script>`,
  // Every way in which the page writes a password somewhere.
  spread: `${head}<h1>Log in</h1><label>Password <input id=p type=password></label><button id=b>Enter</button><p id=o></p><script>b.onclick=()=>{const v=p.value;console.error('form '+new URLSearchParams({v}));console.error('json '+JSON.stringify(JSON.stringify({v})));const e=document.createElement('i');e.textContent=v;console.error('html '+e.innerHTML.replaceAll('"','&quot;'));console.error('code '+[...v].map((c)=>'&#'+c.codePointAt(0)+';').join(''));o.textContent='Try again'}</script>`,
  confirm: save(`<script>confirm('Really empty it?');b.onclick=()=>{}</script>`),
  asks: save(`<script>b.onclick=()=>{if(confirm('Really save?'))o.textContent='Saved'}</script>`),
  alert: save(`<script>b.onclick=()=>{alert('Could not save')}</script>`),
  offer: save(`<div style="position:fixed;inset:0;background:#eef"><h2>Special offer</h2><button onclick="this.parentNode.remove()">Not now</button></div><script>b.onclick=()=>{o.textContent='Saved'}</script>`),
  cookies: save(`<div style="position:fixed;inset:0 0 auto;height:300px;background:#eef"><p>We use cookies. Please agree.</p><button onclick="this.parentNode.remove()">Agree</button></div>`),
  veil: save(`<div style="position:fixed;inset:0;background:#0008">Loading</div>`),
  api: save(`<script>b.onclick=()=>{fetch('/api/save',{method:'POST'})}</script>`),
  failed: save(`<button>Save draft</button><script>b.onclick=async()=>{const r=await fetch('/api/save',{method:'POST'});o.textContent=r.ok?'Saved':'Save failed'}</script>`),
  said: save(`<button>Save draft</button><script>b.onclick=()=>{o.textContent='Not possible right now'}</script>`),
  toast: save(`<script>b.onclick=()=>{o.textContent='Could not save';setTimeout(()=>{o.textContent='';b.textContent='Save again'},400)}</script>`),
  gone: save(`<script>b.onclick=()=>{fetch('/gone/save',{method:'POST'}).catch(()=>{o.textContent='Could not save'})}</script>`),
  tips: save(`<script>b.onclick=()=>{o.textContent='All done!';fetch('/api/tips')}</script>`),
  // "Saved" should come up here, and it does not. That new windows open is right. In the first one, only a clock goes on.
  ticks: save(`<p id=k>1 s</p><script>let n=1;setInterval(()=>{k.textContent=++n+' s'},300);b.onclick=()=>{window.open('/said')}</script>`),
  windows: save(`<script>b.onclick=()=>{window.open('/said');window.open('/said?b')}</script>`),
  icon: save(`<div style="position:fixed;inset:0 0 auto;height:300px;background:#eef"><p>We use cookies.</p><button>Settings</button><button aria-label="Close" onclick="this.parentNode.remove()"><svg width="20" height="20"><path d="M0 0L20 20"/></svg></button></div><script>b.onclick=()=>{o.textContent='Saved'}</script>`),
  thrown: save(`<script>b.onclick=()=>{throw new Error('total is undefined')}</script>`),
  background: `${head}<h1 id=h>Shop</h1><button id=b>Save</button><script>b.onclick=()=>{document.body.innerHTML='';document.documentElement.style.background='linear-gradient(red,blue)'}</script>`,
  refuses: `${head}<h1>Log in</h1><button id=b>Enter</button><p id=o></p><script>b.onclick=async()=>{const r=await fetch('/api/login',{method:'POST'});o.textContent='No entry '+r.status}</script>`,
  color: save(`<label>Color <select><option>Green<option>Purple</select></label><script>b.onclick=()=>{}</script>`),
  field: save(`<label>Title <input id=p></label><script>b.onclick=()=>{o.textContent='Back to the list'}</script>`),
  // The comment comes up at once, and goes away again without a word when the list comes from the server.
  posts: save(`<ul id=l><li>First</li><li>Second</li></ul><label>Comment <input id=p></label><script>b.onclick=()=>{const e=document.createElement('li');e.textContent=p.value;p.value='';l.append(e);fetch('/posts').then(()=>setTimeout(()=>e.remove(),400))}</script>`),
  todo: save(`<label>Task <input id=p></label><script>b.onclick=()=>{p.value=''}</script>`),
  behind: save(`<p>ID card</p><div id=m style="display:none;position:fixed;inset:0;background:#fff"><h2>New customer</h2><button>Close</button></div><script>b.onclick=()=>{m.style.display='block'}</script>`),
};
const FILES: Record<string, [string, ...string[]]> = {
  confirm: ['confirm', 'dialog: { text: Really empty it?, answer: dismiss }', 'tap: Save', 'expect: { visible: Saved }'], asks: ['asks', 'tap: Save', 'expect: { visible: Saved }'], last: ['asks', 'expect: { visible: Shop }', 'tap: Save'], other: ['asks', 'tap: Save', 'dialog: { text: Really delete?, answer: accept }'], silent: ['confirm', 'dialog: { text: Really empty it?, answer: dismiss }', 'tap: Save', 'dialog: { text: Really save?, answer: accept }'], answered: ['asks', 'tap: Save', 'dialog: { text: Really save?, answer: accept }', 'expect: { visible: Saved }'], alert: ['alert', 'tap: Save', 'expect: { visible: Shop }', 'expect: { notVisible: Could not save }'],
  cookies: ['cookies', 'tap: Save'], veil: ['veil', 'tap: Save'], api: ['api', 'tap: Save', 'expect: { visible: Saved }'], failed: ['failed', 'tap: Save', 'expect: { visible: Saved }'], said: ['said', 'tap: Save', 'expect: { visible: Saved }'], tips: ['tips', 'tap: Save', 'expect: { visible: Saved }'], gone: ['gone', 'tap: Save', 'expect: { visible: Saved }'], toast: ['toast', 'tap: Save', 'expect: { visible: Order saved }'], thrown: ['thrown', 'tap: Save', 'expect: { visible: Saved }'], background: ['background', 'tap: Save', 'expect: { visible: Saved }'],
  refuses: ['refuses', 'tap: Enter', 'expect: { visible: No entry 401 }'], color: ['color', 'tap: Save', 'expect: { visible: Purple }'], next: ['field', 'tap: Save', 'tap: Saved'], field: ['field', 'type: { into: Title, text: Spring }', 'tap: Save', 'expect: { visible: Spring }'],
  posts: ['posts', 'type: { into: Comment, text: Nice post }', 'tap: Save', 'expect: { visible: Nice post }', 'expect: { notVisible: Error }'],
  todo: ['todo', 'type: { into: Task, text: Milk }', 'tap: Save', 'expect: { visible: Milk }'], behind: ['behind', 'tap: Save', 'expect: { visible: New customer }', 'tap: ID cards'], broken: ['broken', 'tap: Save'],
  ticks: ['ticks', 'tap: Save', 'expect: { visible: Saved }'], windows: ['windows', 'tap: Save', 'expect: { visible: Saved }'], windowTap: ['windows', 'tap: Save', 'tap: Agree'],
};
const flow = (name: string, app: string, ...steps: string[]) => `name: ${name}\napp: ${app}\nsteps:\n  - open: { reset: true }\n${steps.map((s) => `  - ${s}\n`).join('')}`;
const enter = (app: string) => flow('entry', app, 'type: { into: Password, env: APP_PW }', 'tap: Enter', 'expect: { visible: Welcome }');

/** What the page "known" shows. */
let known = '';
let dir = '', server: Server, at = '', html = '', out = '', code = 0, runs = 0;
type Card = { what: string; next: string; all: string; dev: string; img: string };
const words = (s: string) => s.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const cardsOf = (file: string): Record<string, Card> => Object.fromEntries([...file.matchAll(/<article[\s\S]*?<\/article>/g)].map(([a]) => {
  const part = (from: string, to: string) => words(a.slice(a.indexOf(from), a.indexOf(to, a.indexOf(from))));
  return [part('<p class="about">', '</p>').split(' · ')[0]!, { what: part('<h2', '</h2>'), next: part('<section class="next">', '</section>'), all: words(a), dev: words(a.slice(a.indexOf('<details class="dev">'))), img: /base64,([^"]*)/.exec(a)?.[1] ?? '' }];
}));
/** Runs the command in a folder of its own. */
async function run(files: Record<string, string>, { env = {}, args = [], order = Object.keys(files), url = (app: string) => `${at}/${app}`, popups }: { /** The windows that the app "icon" closes. */ popups?: string; env?: Record<string, string>; args?: string[]; order?: string[]; url?: (app: string) => string } = {}) {
  const cwd = join(dir, String(++runs)), apps = [...Object.keys(PAGES), 'known', 'broken', 'down', 'later'];
  await mkdir(join(cwd, 'tests'), { recursive: true });
  await writeFile(join(cwd, 'mimicproof.config.yaml'), `apps:\n${apps.map((a) => `  ${a}:\n    web:\n      url: ${url(a)}\n${a === 'offer' ? '    popups: [{ visible: Special offer, tap: Not now }]\n' : a === 'icon' && popups ? `    popups: [${popups}]\n` : ''}`).join('')}`);
  for (const [name, source] of Object.entries(files)) await writeFile(join(cwd, 'tests', name), source);
  const { MIMICPROOF_LANG: _, ...rest } = forPeople();
  const done = await new Promise<{ code: number; out: string }>((ok) => execFile(process.execPath, [resolve('src/cli.ts'), 'test', ...order.map((f) => `tests/${f}`), '--timeout', '1000', '--junit', 'junit.xml', ...args], { cwd, encoding: 'utf8', env: { ...rest, ...env } }, (e, o, err) => ok({ code: Number(e?.code ?? 0), out: o + err })));
  const file = done.out.match(/^(?:Report|보고서): (.+\.html)$/m)?.[1];
  assert.ok(file, done.out);
  const page = await readFile(join(cwd, file), 'utf8');
  return { ...done, html: page, junit: await readFile(join(cwd, 'junit.xml'), 'utf8'), cards: cardsOf(page) };
}
let cards: Record<string, Card> = {};

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-real-'));
  let asked = 0;
  server = createServer((q, r) => {
    if (q.url!.startsWith('/gone/')) { q.socket.destroy(); return; }
    const name = new URL(q.url!, 'http://a').pathname.slice(1), answer = (status: number, body = head) => r.writeHead(status, { 'content-type': 'text/html' }).end(body);
    if (name === 'api/login') answer(401); else if (name.startsWith('api/')) answer(500); else if (name === 'down') answer(503, 'Service Unavailable'); else if (name === 'broken') answer(500, 'Oops'); else if (name === 'known') answer(200, `${head}<h1>Hello</h1><p>${known}</p>`);
    // It opens once, and is gone after that.
    else if (name === 'later') answer(asked++ ? 503 : 200, asked > 1 ? 'Service Unavailable' : `${head}<h1>Shop</h1><a href="/later">Orders</a>`);
    else answer(PAGES[name] ? 200 : 404, PAGES[name]);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const all = await run(Object.fromEntries(Object.entries(FILES).map(([name, [app, ...steps]]) => [`${name}.yaml`, flow(name, app, ...steps)])));
  ({ html, out, code, cards } = all);
});
after(async () => { server?.closeAllConnections(); server?.close(); await rm(dir, { recursive: true, force: true }); });

for (const [name, what, next] of [
  ['confirm', /^"Saved" was not on the screen\. After "Save" \(button\) was tapped, the text on the screen is now the same as before\.$/, /^What to do next Tap "Save" \(button\) by hand/],
  ['asks', /^The app asked "Really save\?", and the test does not answer\.$/, /Should the app ask this here\?.*right before line 6 of tests\/asks\.yaml\. To press Cancel, write "dismiss" instead of "accept": - dialog: \{ text: "Really save\?", answer: accept \}/],
  ['last', /^The app asked "Really save\?", and the test does not answer\.$/, /Add this step at the end of the test: tests\/last\.yaml\. .*: - dialog: \{ text: "Really save\?", answer: accept \}/],
  ['other', /^The window of the app says "Really save\?", not "Really delete\?"\.$/, /Should the app say "Really save\?" at this point\?.*Update the test: line 6 of tests\/other\.yaml/],
  ['silent', /^The app did not open a window that says "Really save\?"\.$/, /Should such a window come up at this point\? Yes, or not sure Send this file to a developer/],
  // With "Should a new window open?" the answer would be Yes, and the test would lose the check that has found the bug.
  ...['ticks', 'windows'].map((name) => [name, /^"Saved" was not on the screen\. Tapping "Save" \(button\) opened a new window\. What is in a new window cannot be handled yet\.$/, new RegExp(`Is "Saved" in the new window, or does it only come up once something is done in there\\? Yes Take this step out of the test: line 6 of tests/${name}\\.yaml\\. No, or not sure Send this file to a developer`)] as [string, RegExp, RegExp]),
  ['windowTap', /^Could not tap "Agree"\. .*Tapping "Save" \(button\) opened a new window\./, /^What to do next Is "Agree" in the new window, .* Yes Take this step out of the test: line 6 of tests\/windowTap\.yaml\./],
  ['alert', /^"Could not save" should not come up, but the app showed it in a dialog\.$/, /Should the app say "Could not save" at this point\?/],
  ['posts', /^The new row with "Nice post" came up in the list and went away again\. What was typed has not come up anywhere else\.$/, /Should the row with "Nice post" stay in the list\? Yes, or not sure Send this file to a developer.* No If it should come up and go away again, add this step right before this check: - expect: \{ notVisible: Nice post \}/],
  ['cookies', /^Could not tap "Save"\. "We use cookies\. Please agree\. Agree" was in the way\.$/, /Does the test have to close it first.*right before line 5 of tests\/cookies\.yaml: - tap: Agree It only comes up sometimes .* mimicproof\.config\.yaml, in a list named popups under "cookies"\. .*: - \{ visible: "We use cookies\. Please agree\.", tap: Agree \}/],
  ['veil', /^Could not tap "Save"\. "Loading" was in the way\.$/, /waits up to 30 seconds\. Does it pass\?.*npx mimicproof test tests\/veil\.yaml --timeout 30000$/],
  ['api', /The server answered with an error \(500\): POST \/api\/save\.$/, /^What to do next Send this file to a developer\. npx/],
  ['thrown', /The app reported an error: "total is undefined"\.$/, /^What to do next Send this file to a developer\. npx/],
  ['failed', /^"Saved" was not on the screen\. After the last tap, this came up: "Save failed"\. The server answered with an error \(500\): POST \/api\/save\.$/, /^What to do next Send this file to a developer\. npx/],
  ['said', /^"Saved" was not on the screen\. After the last tap, this came up: "Not possible right now"\.$/, /^What to do next Should "Not possible right now" come up at this point\?/],
  ['toast', /^"Order saved" was not on the screen\. After the last tap, "Could not save" \(0\.\ds\) came up and went away again, and now there is "Save again"\.$/, /^What to do next Is it right that "Could not save", "Save again" came up at this point, and not "Order saved"\?/],
  ['next', /^Could not tap "Saved"\. It was not on the screen\. After the last tap, this came up: "Back to the list"\.$/, /^What to do next Should "Back to the list" come up/],
  ['tips', /this came up: "All done!"\. The server answered with an error \(500\): GET \/api\/tips\.$/, /^What to do next Send this file to a developer\. If they say that the screen was changed on purpose, update the test: line 6 of tests\/tips\.yaml\./],
  ['gone', /this came up: "Could not save"\. No answer came from the server: POST \/gone\/save\.$/, /^What to do next Send this file to a developer\./],
  ['background', /There was nothing to read on the screen: no text and no button\.$/, /Look at the picture\. Is the screen empty/],
  ['color', /^"Purple" was not on the screen\. It is only in a list to choose from that is closed: "Color" \(select box\)\.$/, /Should "Purple" be here as a text of its own\?/],
  ['field', /^"Spring" is only in a field, not on the screen as a text of its own: "Title" \(field\)\.$/, /Should the app have saved or sent "Spring" by now\?/],
  ['todo', /^"Milk" was not on the screen\. The test typed it in step 2\.$/, /Does the app save what you type/],
  ['behind', /^Could not tap "ID cards"\. It was not on the screen\. After the last tap, this came up: "New customer", "Close"\.$/, /under another name/],
  ['broken', /^Could not tap "Save"\. It was not on the screen\. The app's server answered with an error \(500\) instead of the page\.$/, /^What to do next Send this file to a developer\. npx/],
] as const) test(`The conclusion fits what really happened: ${name}`, () => {
  assert.ok(cards[name], Object.keys(cards).join());
  assert.match(cards[name].what, what);
  assert.match(cards[name].next, next);
});

test('A test that checks that the server refuses something passes without a note', () => {
  assert.equal(code, 1);
  assert.equal(cards.refuses, undefined);
  assert.equal(cards.answered, undefined);
  assert.match(out, /28 tests: 2 passed, 26 failed\s*$/m);
  assert.doesNotMatch(words(html.slice(html.indexOf('class="passes'))), /error|unconfirmed/i);
});

test('The lines that it offers for a window in the way work as they are', async () => {
  const again = (more: string[], popups?: string) => run({ 'a.yaml': flow('a', 'icon', ...more, 'tap: Save', 'expect: { visible: Saved }') }, { popups }), { next } = (await again([])).cards.a!;
  const step = /: - (tap: \{.*?\}) It takes another button /.exec(next)?.[1], line = /: - (\{ visible: .*? \} \}) No, or not sure /.exec(next)?.[1];
  assert.ok(step && line, next);
  assert.match(next, / It takes another button A button like this may change data in the app, .*: - tap: Settings It only /);
  for (const done of [await again([step]), await again([], line)]) assert.equal(done.code, 0, done.out);
});

test('A server that is not there is one thing to look at, and the command says that nothing was checked', async () => {
  const down = (name: string) => flow(name, 'down', 'expect: { visible: Shop }'), all = await run({ 'a.yaml': down('a'), 'b.yaml': down('b') });
  assert.equal(all.code, 2, all.out);
  assert.equal(Object.keys(all.cards).length, 1);
  assert.match(all.html, /The server answered with 503, so the app did not open\./);
  assert.match(all.junit, /<testsuites name="MimicProof" tests="2" failures="0" errors="2"/);
  // Once the app has opened, a page that the server does not give is a failure.
  const later = await run({ 'a.yaml': flow('later', 'later', 'expect: { visible: Shop }', 'tap: Orders', 'expect: { visible: Order 1 }') });
  assert.equal(later.code, 1, later.out);
  assert.match(later.cards.later!.what, /The app's server answered with an error \(503\) instead of the page\.$/);
});

test('The report is saved whatever the password is, and the command in it can be typed', async () => {
  for (const APP_PW of ['test', 'login', '1000']) {
    const { cards, out, junit } = await run({ 'login.yaml': enter('login') }, { env: { APP_PW }, args: ['--platform', 'web'] });
    assert.match(cards.entry!.next, /npx mimicproof test tests\/login\.yaml --platform web --timeout 1000$/, APP_PW);
    assert.match(junit, /file="tests\/login\.yaml"/);
    assert.doesNotMatch(out, /was not saved/);
  }
});

test('A password is in none of the files, whatever the app does with it', async () => {
  const APP_PW = 'a b&c<d"9+é', codes = [...APP_PW].map((c) => `&#${c.codePointAt(0)};`).join('');
  const { cards, junit, html, out } = await run({ 'login.yaml': enter('spread') }, { env: { APP_PW }, url: (app) => `${at.replace('//', '//kim:s3cretPw9@')}/${app}` });
  for (const [where, all] of Object.entries({ page: words(html), junit: words(junit), terminal: out })) {
    for (const form of ['c<d', 'c%3Cd', 'c&lt;d', codes, 's3cretPw9', 'kim:']) assert.ok(!all.includes(form), `${form} in ${where}`);
  }
  for (const kind of ['form', 'json', 'html', 'code']) assert.match(cards.entry!.all, new RegExp(`${kind} \\S*\\(hidden value\\)`), kind);
});

test('A password is not in the pictures, also when it is drawn with CSS, or when only a later test types it', async () => {
  // Nobody can tell from two pictures that are the same which of two passwords it was.
  const pictures = async (APP_PW: string) => {
    known = APP_PW;
    const { cards } = await run({ 'a.yaml': flow('known', 'known', 'expect: { visible: Welcome }'), 'b.yaml': enter('drawn') }, { env: { APP_PW } });
    return [cards.known!.img, cards.entry!.img];
  };
  const one = await pictures('hunter2xyz'), two = await pictures('mmWWiill77');
  assert.ok(one[0]!.length > 1_000 && one[1]!.length > 1_000);
  assert.ok(one[0] === two[0], 'typed by a later test');
  assert.ok(one[1] === two[1], 'drawn with CSS');
});

test('A test in TypeScript does not give away the secret variables that it names', async () => {
  known = 'hunter2xyz';
  const source = `import { flow } from ${JSON.stringify(pathToFileURL(resolve('src/index.ts')).href)};\nflow('code', 'known', async (app) => { await app.open(); await app.expect({ visible: { text: 'Bye ' + process.env.APP_PASSWORD } }); });\n`;
  const { html, out, junit, cards } = await run({ 'a.ts': source }, { env: { APP_PASSWORD: known } });
  assert.ok(cards.code, out);
  assert.match(cards.code.what, /^"Bye \(hidden value\)" was not on the screen/);
  for (const all of [html, out, junit]) assert.doesNotMatch(all, /hunter2xyz/);
});

test('A window that the config file closes is told in the terminal and in the report, at the step that it held up', async () => {
  const { html, out, cards } = await run({ 'offer.yaml': flow('offer', 'offer', 'tap: Save', 'expect: { visible: Sent }') });
  assert.match(cards.offer!.what, /"Sent" was not on the screen/);
  assert.match(cards.offer!.all, /Tap Save line 5 Closed the window "Special offer"(?: [\d.]+s)? 3 Stopped here/);
  assert.match(out, /Tap Save \(\d+ms\)\n +Closed the window "Special offer"/);
  assert.equal(html.match(/Closed the window/g)!.length, 1);
});

test('The conclusions are the same in Korean', async () => {
  const names = ['cookies', 'thrown', 'color', 'field', 'todo', 'veil'], { cards } = await run(Object.fromEntries(names.map((name) => { const [app, ...steps] = FILES[name]!; return [`${name}.yaml`, flow(name, app, ...steps)]; })), { args: ['--lang', 'ko'] });
  for (const [name, next] of Object.entries({ cookies: /tests\/cookies\.yaml 5.*- tap: Agree/, thrown: /^\S+ \S+ \S+ [^?]+\. npx/, color: /Purple.*\?/, field: /Spring.*\?/, todo: /\?/, veil: /30.*--timeout 30000/ })) {
    assert.match(cards[name]!.what, /[가-힣]/);
    assert.match(cards[name]!.next, next, name);
  }
  assert.match(cards.thrown!.what, /total is undefined/);
});
