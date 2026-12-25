import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { unmarked } from '../people.ts';
import { Project, configFor, connect, site, type Said } from './tool.ts';

const PAGE = `<!doctype html><title>Shop</title><h1>Shop</h1><label>Password <input type=password></label><label>Search <input></label>
<ul><li>Apple <button>Delete</button><li>Pear <button>Delete</button></ul><button onclick="console.error(document.querySelectorAll('input')[0].value)">Report</button>`;
/** All of them in one text. One is the password, and one is the value of an environment variable that has nothing to do with the app. */
const TRIED = '4820 4821 5936 5937 739163 739164 284604 284605';
const YAML = (...steps: string[]) => `name: Look\napp: shop\nsteps:\n${['open: { reset: true }', ...steps].map((s) => `  - ${s}\n`).join('')}`;
type Call = [tool: string, args: Record<string, unknown>];
const step = (s: string): Call => ['do_step', { step: s }], line = (s: string) => s.replaceAll('*', `"${TRIED}"`);

/** What an AI tool gets if it calls all of these, with this password. */
async function answers(url: string, password: string, token: string, scope: 'off' | 'names' | 'text', calls: Call[]): Promise<{ said: Said[]; kept: string }> {
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url, more: `    test_only: true\n${scope === 'off' ? '' : `    ai: ${scope}\n`}` } }, 'timeoutMs: 400\n'), 'tests/look.yaml': YAML('expect: { visible: Shop }') });
  if (scope !== 'off') await p.let('shop', scope);
  const tool = await connect(p, { env: { SHOP_PASSWORD: password, OTHER_TOKEN: token } }), said: Said[] = [];
  try {
    for (const [name, args] of calls) said.push(await tool.call(name, args));
    return { said, kept: JSON.stringify(await p.records()) };
  } finally { await tool.close(); await p.remove(); }
}
/** The same calls get the same answers, whatever the secret values are. */
async function same(url: string, scope: 'off' | 'names' | 'text', calls: Call[]): Promise<void> {
  // The name of a report has the time in it.
  const plain = (r: Said) => r.text.replace(/<(\/?)app-data \w+>/g, '<$1app-data>').replace(/mimicproof-report\/[^"]+/g, 'report').replace(/\d+(?:\.\d+)?s\b/g, 'time').replace(/"failure": "\w+"/g, '"failure"');
  const [one, two] = [await answers(url, '4821', '739164', scope, calls), await answers(url, '5937', '284605', scope, calls)];
  for (const [i, [tool, args]] of calls.entries()) assert.equal(plain(one.said[i]!), plain(two.said[i]!), `${scope}: ${tool} ${JSON.stringify(args)}`);
  for (const [i, [, args]] of calls.entries()) if (JSON.stringify(args).includes('4821')) assert.doesNotMatch(one.said[i]!.text, /hidden value/);
  // On the computer of the user, they stay hidden, but not in the name of a file.
  for (const [{ kept }, secret] of [[one, scope === 'off' ? '739164' : '4821'], [two, scope === 'off' ? '284605' : '5937']] as const) assert.ok(!kept.replaceAll(`tests/new ${TRIED}.yaml`, '').includes(secret), kept);
}

test('Before an app is allowed, no call tells whether a value is a secret one', async () => {
  const app = await site(() => PAGE);
  try {
    await same(app.url, 'off', [
      ['open_app', { app: TRIED }], ['set_up_app', { name: 'other', web: `http://127.0.0.1:9/${TRIED.replaceAll(' ', '/')}` }], ['check_setup', {}], ['set_up_app', { name: '739164', web: 'http://127.0.0.1:9/' }], ['check_setup', {}],
      ['run_tests', { files: [`tests/no ${TRIED}.yaml`] }], ['run_tests', { files: [`${TRIED}.txt`] }], step(line('tap: *')),
    ]);
  } finally { await app.close(); }
});

test('With names only and with all text, no call tells whether a value is a secret one', async () => {
  const app = await site(() => PAGE), open: Call[] = [['open_app', { app: 'shop' }], step('type: { into: Password, env: SHOP_PASSWORD }')], long = Array.from({ length: 10_000 }, (_, i) => String(i).padStart(4, '0')).join(' ');
  const calls = [...open, ...['tap: *', 'tap: { role: button, name: * }', 'tap: { text: Delete, row: * }', 'expect: { visible: * }', 'expect: { notVisible: * }', 'expect: { visible: { text: Delete, row: Apple }, text: * }', 'press: *', '*: 1', 'type: { into: Search, env: * }', 'type: { into: *, text: a }', 'use: *', 'type: { into: Password, text: * }'].map((s) => step(line(s))),
    ...[`tap: "${long}"`, `expect: { visible: { text: Delete, row: Apple }, text: "${long}" }`, `tap: { text: Delete, row: "${long}" }`, `expect: { visible: "http://a.example/?${TRIED}" }`].map(step), ['look', { find: TRIED }], ['replace_steps', { from: 3, steps: line('- expect: { notVisible: * }\n- tap: *\n- tap: Shop') }], step('type: { into: Password, env: SHOP_PASSWORD }'), step('expect: { visible: Shop }'), ['save_test', { file: `tests/new ${TRIED}.yaml`, name: 'New' }], ['save_test', { file: `../${TRIED}.yaml`, name: 'New' }]] as Call[];
  try { for (const scope of ['names', 'text'] as const) await same(app.url, scope, calls); } finally { await app.close(); }
});

test('A secret value that is in a file or in the app still stays inside, also if the AI tool has tried it', async () => {
  const app = await site(() => PAGE), secret = 'hunter2-Blue', away = [
    ['tests/title.yaml', YAML(`tap: ${secret}`)], ['tests/key.yaml', YAML(`press: ${secret}`)], ['tests/env.yaml', YAML(`type: { into: Password, env: ${secret} }`)], ['tests/app.yaml', YAML().replace('app: shop', `app: ${secret}`)], ['tests/gone.yaml', YAML(`expect: { notVisible: ${secret} }`)], ['tests/part.yaml', `steps:\n  - type: { into: Password, env: ${secret} }\n`],
  ] as const;
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: `${app.url}${secret}/`, more: '    test_only: true\n    ai: text\n' } }, 'timeoutMs: 400\n'), ...Object.fromEntries(away) });
  const tool = await connect(p, { env: { SHOP_PASSWORD: secret } });
  try {
    const before = await tool.call('check_setup');
    await p.let('shop', 'text');
    const all: Said[] = [], call = async (name: string, args: Record<string, unknown>) => { const r = await tool.call(name, args); all.push(r); return r; };
    await call('open_app', { app: 'shop' });
    await call('do_step', { step: 'type: { into: Password, env: SHOP_PASSWORD }' });
    // It has tried the right one, together with others.
    await call('do_step', { step: `expect: { notVisible: "hunter1 ${secret} hunter3" }` });
    assert.match(JSON.stringify((await call('do_step', { step: 'tap: Report' })).app), /hidden value/);
    for (const [file] of away) await call('run_tests', { files: [file] });
    await call('do_step', { step: 'use: tests/part.yaml' });
    await p.write('mimicproof.config.yaml', `apps:\n  shop:\n    ${secret}: 1\n`);
    await call('check_setup', {});
    const text = all.map((r) => JSON.stringify([{ ...r.own, on: undefined, tests: r.own.tests?.map((t: object) => ({ ...t, on: undefined })) }, r.app])).join('\n').replaceAll(`hunter1 ${secret} hunter3`, '');
    assert.deepEqual([before.text, ...text.split('\n')].filter((t) => t.includes(secret)), []);
    assert.ok(text.split('hidden value').length > 6, text);
  } finally { await tool.close(); await p.remove(); await app.close(); }
});

test('An error that the browser has cut does not tell whether the beginning of a secret value is right', async () => {
  // The app writes what it gets into an error, next to the place where the browser cuts. Such a password is in no answer.
  const app = await site(() => `<!doctype html><h1>Shop</h1><label>Word <input></label><script>const word=()=>document.querySelector('input').value</script>
    <button onclick="JSON.parse(word()+' is not')">Read</button><button onclick="JSON.parse('['+' '.repeat(20)+'x'+word()+' '.repeat(20)+']')">Read more</button><button onclick="console.error('Not saved',{q:'x'.repeat(50-word().length)+word()+'y'.repeat(80)})">Send</button><button onclick="console.error('Looking for '+word()+'...')">Find</button>`);
  const secret = 'Vq7Zx81kGwLm2xYz', yaml = (word: string, button: string) => YAML(`type: { into: Word, text: "${word}" }`, `tap: { role: button, name: ${button} }`, 'expect: { visible: Shop }', 'expect: { visible: Nothing like this }');
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: app.url, more: '    test_only: true\n    ai: text\n' } }, 'timeoutMs: 300\n'), 'tests/guess.yaml': YAML('expect: { visible: Shop }') });
  await p.let('shop', 'text');
  const tool = await connect(p, { env: { API_TOKEN: secret } });
  const plain = (r: Said, word: string) => r.text.replaceAll(word, 'WORD').replace(/<(\/?)app-data \w+>/g, '<$1app-data>').replace(/mimicproof-report\/[^"]+/g, 'report').replace(/\d+(?:\.\d+)?s\b/g, 'time').replace(/"failure": "\w+"/g, '"failure"');
  try {
    for (const button of ['Read', 'Read more', 'Send', 'Find']) {
      const told: string[][] = [];
      for (const word of [secret.slice(0, 6), `${secret.slice(0, 5)}Q`]) {
        await p.write('tests/guess.yaml', yaml(word, button));
        const run = await tool.call('run_tests', { files: ['tests/guess.yaml'] });
        await tool.call('open_app', { app: 'shop' });
        await tool.call('do_step', { step: `type: { into: Word, text: "${word}" }` });
        told.push([run, await tool.call('do_step', { step: `tap: { role: button, name: ${button} }` })].map((r) => plain(r, word)));
      }
      assert.deepEqual(told[0], told[1], button);
      for (const answer of told[0]!) assert.match(answer, /appErrors/, button);
    }
  } finally { await tool.close(); await p.remove(); await app.close(); }
});

test('No call tells a right beginning of a secret on the screen from a wrong one', async () => {
  const secret = 'Vq7Zx81kGwLm2xYz', other = 'correct horse battery';
  const app = await site(() => `<!doctype html><title>Shop</title><h1>Shop</h1><p>Key: ${secret} (copied)</p><p>Phrase ${other} is on</p><button data-testid="${secret}">Open</button><input placeholder="${secret}"><ul><li><span>Key ${secret}</span> <button>Delete</button><li><span>Pear</span> <button>Delete</button></ul>
<button onclick="try{JSON.parse('${secret} is not')}catch(e){document.querySelector('#e').textContent='Error: '+e.message}">Read</button><p id=e></p>`);
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: app.url, more: '    test_only: true\n    ai: text\n' } }, 'timeoutMs: 300\n') });
  await p.let('shop', 'text');
  const tool = await connect(p, { env: { SHOP_PASSWORD: secret, OTHER_TOKEN: other } });
  const plain = (r: Said, word: string) => r.text.replaceAll(word, 'WORD').replace(/app-data \w+/g, 'app-data').replace(/mimicproof-report\/[^"]+/g, 'report').replace(/\d+(?:\.\d+)?s\b/g, 'time').replace(/"failure": "\w+"/g, '"failure"');
  try {
    const answers = async (word: string, line: string) => {
      const step = line.replace('*', `"${word}"`), said = [await tool.call('open_app', { app: 'shop' }), await tool.call('do_step', { step: 'tap: Read' }), await tool.call('do_step', { step })];
      await p.write('tests/try.yaml', YAML('tap: Read', step));
      return [...said, await tool.call('run_tests', { files: ['tests/try.yaml'] })].map((r) => plain(r, word));
    };
    for (const [line, right, wrong] of [
      ['expect: { visible: * }', 'Vq7Zx', 'Vq7ZQ'], ['tap: *', 'Vq7Zx81kG', 'Vq7Zx81kQ'], ['tap: { id: * }', 'Vq7Zx', 'Vq7ZQ'], ['tap: { text: Delete, row: * }', 'Vq7Zx', 'Vq7ZQ'], ['expect: { notVisible: * }', 'horse', 'mouse'],
    ] as const) {
      const [a, b] = [await answers(right, line), await answers(wrong, line)];
      assert.deepEqual(a, b, line);
      assert.ok(!a.join('').includes('Vq7Z'), a.join('\n'));
    }
  } finally { await tool.close(); await p.remove(); await app.close(); }
});

test('No call tells whether the AI tool has guessed what is in a field, or the beginning of what people have written', async () => {
  const app = await site(() => '<!doctype html><title>Desk</title><h1>Desk</h1><label>City <input value="Lisbon office"></label><label>Mine <input></label><div contenteditable><p>Meeting with Dooly at noon</p></div><p>Ready for today</p><button>Save</button>');
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ desk: { url: app.url, more: '    test_only: true\n    ai: text\n' } }, 'timeoutMs: 300\n') });
  await p.let('desk', 'text');
  const tool = await connect(p), plain = (r: Said, word: string) => r.text.replaceAll(word, 'WORD').replace(/app-data \w+/g, 'app-data').replace(/\d+(?:\.\d+)?s\b/g, 'time').replace(/"failure": "\w+"/g, '"failure"');
  try {
    const answer = async (word: string, line: string) => { await tool.call('open_app', { app: 'desk' }); return plain(await tool.call('do_step', { step: line.replace('*', `"${word}"`) }), word); };
    for (const [line, right, wrong] of [
      ['expect: { visible: * }', 'Lisbon office', 'London office'], ['tap: *', 'Lisbon office', 'London office'], ['expect: { visible: * }', 'Lisbon', 'London'],
      ['expect: { visible: * }', 'Meeting with', 'Meating with'], ['tap: *', 'Meeting', 'Meating'], ['expect: { notVisible: * }', 'Dooly', 'Dolly'], ['tap: { text: Save, row: * }', 'Meeting with', 'Meating with'],
    ] as const) assert.equal(await answer(right, line), await answer(wrong, line), `${line} ${right}`);
    // The reason is told all the same, with what else is on the screen.
    assert.match(await answer('Lisbon office', 'expect: { visible: * }'), /<app-data[^]*not on the screen[^]*Save/i);
    assert.match(await answer('Ready for', 'expect: { visible: * }'), /WORD today/);
    // It has typed this itself, so it may know where it is.
    await tool.call('open_app', { app: 'desk' });
    await tool.call('do_step', { step: 'type: { into: Mine, text: Harbor }' });
    assert.match((await tool.call('do_step', { step: 'expect: { visible: Harbor }' })).text, /Mine/);
  } finally { await tool.close(); await p.remove(); await app.close(); }
});

/** A list that keeps what is added only while the page is open, unless "Add for good" is tapped. "Add and lose" takes the new row back, and so does "Add and tell", which then shows a new text. */
const LIST = (secret: string) => `<!doctype html><title>Shop</title><h1>Shop</h1><p>Balance of Hwangbo Minsu</p><p>Key for Jordan ${secret}</p><label>Item <input id=n></label><label>Note <input id=m></label><label>Password <input type=password id=k></label><ul id=L><li>Apple</li><li>Pear</li></ul>
<script>const row=(t)=>{const l=document.createElement('li');l.textContent=t;L.append(l);n.value='';return l},post=(b)=>fetch('/save',{method:'POST',body:JSON.stringify(b)});for(const t of JSON.parse(localStorage.all||'[]'))row(t)</script>
<button onclick="row(n.value)">Add</button><button onclick="localStorage.all=JSON.stringify([n.value]);row(n.value)">Add for good</button><button onclick="const l=row(n.value);setTimeout(()=>l.remove(),400)">Add and lose</button><button onclick="const l=row(n.value);setTimeout(()=>{l.remove();o.textContent='Meeting with Dooly at noon'},400)">Add and tell</button>
<button onclick="post({password:k.value});o.textContent='Signed in'">Sign in</button><button onclick="post({key:'${secret}',session:'quartz88lamp'});o.textContent='Sent'">Send</button><p id=o></p>
<label>Nick <input oninput="o.textContent='Meeting with Dooly at noon';setTimeout(()=>fetch('/later',{method:'POST'}).then(()=>{document.body.innerHTML='<h1>Orders</h1><p>Address</p>'}),300)"></label>`;
/** What an AI tool gets that runs the command itself. */
const byAi = (p: Project, env: Record<string, string>) => new Promise<string>((done) => { execFile(process.execPath, [resolve('src/cli.ts'), 'test', 'tests/guess.yaml'], { cwd: p.root, env: { ...unmarked(), ...p.env, ...env, AI_AGENT: 'x', MIMICPROOF_LANG: 'en' } as NodeJS.ProcessEnv }, (_e, out, err) => done(out + err)); });
const LONG = 'mango47tree-Blue', PIN = '482177';
/** What is typed: a right guess, and a wrong one of the same length. */
const GUESSES: { name: string; secret?: string; right: string; wrong: string; steps: string[] }[] = [
  { name: 'the beginning of a password that is sent', right: 'mango47tr', wrong: 'mango47tx', steps: ['type: { into: Item, text: * }', 'tap: Add', 'type: { into: Note, text: * }', 'type: { into: Password, env: SHOP_PASSWORD }', 'tap: Sign in', 'expect: { visible: Signed in }', 'expect: { visible: * }'] },
  { name: 'all of a key that is sent', right: LONG, wrong: LONG.replace('4', '5'), steps: ['type: { into: Item, text: * }', 'tap: Add', 'type: { into: Note, text: * }', 'tap: Send', 'expect: { visible: Sent }', 'expect: { visible: * }'] },
  { name: 'the beginning of a key that is sent, and that MimicProof does not know', right: 'quartz88la', wrong: 'quartz88lx', steps: ['type: { into: Item, text: * }', 'tap: Add', 'type: { into: Note, text: * }', 'tap: Send', 'expect: { visible: Sent }', 'expect: { visible: * }'] },
  { name: 'a short password among many', secret: PIN, right: 'x482176x482177x', wrong: 'x482176x482179x', steps: ['type: { into: Item, text: * }', 'tap: Add', 'type: { into: Password, env: SHOP_PASSWORD }', 'tap: Sign in', 'expect: { visible: Signed in }', 'expect: { visible: * }'] },
  { name: 'a short password among many, and the app is opened again', secret: PIN, right: 'x482176x482177x', wrong: 'x482176x482179x', steps: ['type: { into: Item, text: * }', 'tap: Add for good', 'type: { into: Password, env: SHOP_PASSWORD }', 'tap: { text: Sign in }', 'expect: { visible: * }', 'open', 'expect: { visible: * }'] },
  { name: 'the beginning of a secret on the screen', right: 'mango47tr', wrong: 'mango47tx', steps: ['type: { into: Item, text: * }', 'tap: Add and lose', 'expect: { visible: * }', 'expect: { notVisible: Error }'] },
  { name: 'a name in a longer text on the screen', right: 'Hwangbo Minsu', wrong: 'Kwangbo Minsu', steps: ['type: { into: Item, text: * }', 'tap: Add and lose', 'expect: { visible: * }', 'expect: { notVisible: Error }'] },
  { name: 'a word in one line with a secret', right: 'Jordan', wrong: 'Jorden', steps: ['type: { into: Item, text: * }', 'tap: Add and lose', 'expect: { visible: * }', 'expect: { notVisible: Error }'] },
  { name: 'a word of a longer text that comes up when the row goes', right: 'Dooly', wrong: 'Dolly', steps: ['type: { into: Item, text: * }', 'tap: Add and tell', 'expect: { visible: * }', 'expect: { notVisible: Error }'] },
  { name: 'a word of a text that comes up while someone types, before the app goes on', right: 'Dooly', wrong: 'Dolly', steps: ['type: { into: Nick, text: * }', 'expect: { visible: { role: textbox, name: Nick }, value: * }'] },
  { name: 'the beginning of a name on the screen', right: 'Hwang', wrong: 'Kwang', steps: ['type: { into: Item, text: * }', 'tap: Add and lose', 'expect: { visible: * }', 'expect: { notVisible: Error }'] },
];

for (const [name, seen] of [['with names only', 'names'], ['with all text', 'text'], ['for the command, before the app is allowed', 'off']] as const) test(`Tests that type one guess after the other tell nothing: ${name}`, { concurrency: 3 }, async (t) => {
  // Allowing an app changes the environment of this process for a moment, so one after the other.
  const ready: (() => Promise<void>)[] = [];
  for (const one of GUESSES) {
    const secret = one.secret ?? LONG, app = await site((path, q, answer) => { if (path === '/save') q.resume(); if (path === '/later') { setTimeout(() => answer.end('{}'), 900); return undefined; } return LIST(LONG); });
    const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: app.url, more: `    test_only: true\n${seen === 'off' ? '' : `    ai: ${seen}\n`}` } }, 'timeoutMs: 1000\n') }), told: string[] = [];
    if (seen !== 'off') await p.let('shop', seen);
    const tool = seen === 'off' ? undefined : await connect(p, { env: { SHOP_PASSWORD: secret } });
    ready.push(() => t.test(one.name, async () => { try {
      for (const guess of [one.right, one.wrong]) {
        await p.write('tests/guess.yaml', YAML(...one.steps.map((s) => s.replace('*', `"${guess}"`))));
        const said = tool ? (await tool.call('run_tests', { files: ['tests/guess.yaml'] })).text : await byAi(p, { SHOP_PASSWORD: secret });
        assert.match(said, /Signed in|"passed": 1|"failed": 1|1 test/, said);
        // The words of a file are hidden where they are a secret. That is told apart from what the app has.
        // How long it kept watching is only told from one second on. Here it is about that long for both.
        told.push(said.replaceAll(guess, 'GUESS').replaceAll(guess.replace(secret, '(hidden value)'), 'GUESS').replace(/app-data \w+/g, 'app-data').replace(/mimicproof-report[\\/][^"\s]+/g, 'report').replace(/\d+(?:\.\d+)?m?s\b/g, 'time').replace(/ *INFO +Kept watching for time.*\n/g, ''));
      }
      assert.equal(told[0], told[1]);
    } finally { await tool?.close(); await p.remove(); await app.close(); } }));
  }
  await Promise.all(ready.map((go) => go()));
});
