import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { Project, configFor, connect, site, type Tool } from './tool.ts';

let name = 'nobody', line = '', points = 4500, items = '2';
const small = await site((path, q, r) => {
  if (q.method === 'POST') { let b = ''; q.on('data', (d) => { b += d; }).on('end', () => { if (path === '/points') points += 500; else if (path === '/cart') items = new URLSearchParams(b).get('v')!; else if (path === '/who') line = new URLSearchParams(b).get('b')!; else name = new URLSearchParams(b).get('v')!; r.writeHead(303, { location: path }).end(); }); return undefined; }
  if (path === '/like') return '<h1>Like</h1><button onclick="n.textContent=\'1 like\';setTimeout(()=>{e.textContent=\'Could not save Kim\';setTimeout(()=>e.textContent=\'\',300)},50)">Like it</button><p id=n>0 likes</p><p id=e role=alert></p>';
  if (path === '/points') return `<h1>Customer</h1><p>Hong Gildong <b>points</b> ${points.toLocaleString('en')}</p><form method=post><label>Note <input name=a></label><label>New word <input name=b></label><button>Save</button></form><a href=/points>Again</a>`;
  if (path === '/cart') return `<h1>Cart</h1><p>${items} item${items === '1' ? '' : 's'} in it</p><form method=post><label>How many <input name=v></label><button>Save</button></form>`;
  if (path === '/past') return '<h1>Past</h1><p>Agent: Cloud</p><a href=/who>Customer</a>';
  if (path === '/who') return `<h1>Customer</h1><p>Agent: ${line}</p><form method=post><label>Note <input name=a></label><label>New agent <input name=b></label><button>Save</button></form><a href=/who>Again</a> <a href=/form>Other form</a>`;
  if (path === '/form') return '<h1>Form</h1><p>Agent: Cloud</p><form method=post action=/who><label>New agent <input name=b></label><button>Save</button></form>';
  return `<h1>Name</h1><p>Now: ${name}</p><form method=post><label>New name <input name=v></label><button>Save</button></form>`;
});
let p: Project, t: Tool;
before(async () => {
  p = await Project.create({ 'mimicproof.config.yaml': configFor({ name: { url: `${small.url}name` }, like: { url: `${small.url}like` }, past: { url: `${small.url}past` }, points: { url: `${small.url}points` }, cart: { url: `${small.url}cart` } }, 'timeoutMs: 1500\n') });
  t = await connect(p);
  for (const app of ['name', 'like', 'past', 'points', 'cart']) await p.let(app, 'names');
});
after(async () => { await t.close(); await small.close(); await p.remove(); });
const draft = async (app: string, ...steps: string[]) => { await t.call('open_app', { app }); for (const s of steps) { const r = await t.call('do_step', { step: s }); assert.equal(r.own.result, 'done', r.text); } };
const cli = (...args: string[]) => new Promise<string>((done) => { execFile(process.execPath, [resolve('src/cli.ts'), 'test', ...args], { cwd: p.root, encoding: 'utf8', env: { ...process.env, ...p.env } }, (_, out, err) => { done(out + err); }); });

test('An AI tool hears that an earlier run may have saved the value, and which lines to write again', async () => {
  await draft('name', 'type: { into: New name, text: Kim }', 'tap: Save', 'expect: { visible: "Now: Kim" }');
  const { own, text } = await t.call('save_test', { file: 'name.yaml', name: 'Name' });
  assert.equal(own.saved, true, text);
  const [note, ...others] = own.notes as string[];
  assert.equal(others.length, 0, text);
  assert.match(note!, /"Now: Kim" was already there on a screen before this test typed or switched it/);
  const [, from, to] = /Write lines (\d+) to (\d+) once more/.exec(note!)!, lines = (await readFile(join(p.root, 'name.yaml'), 'utf8')).split('\n');
  assert.deepEqual([lines[Number(from) - 1], lines[Number(to) - 1]], ['  - type: { into: New name, text: Kim }', '  - expect: { visible: "Now: Kim" }']);
  assert.match(own.toFix as string, /ask whether to do it[^]*report does not have this note/);
  const out = await cli('name.yaml');
  assert.match(out, /1 passed \(1 where the test needs a change\)/);
  lines.splice(Number(from) - 1, 0, ...lines.slice(Number(from) - 1, Number(to)).map((l) => l.replace('Kim', 'Park')));
  await writeFile(join(p.root, 'name.yaml'), lines.join('\n'));
  assert.doesNotMatch(await cli('name.yaml'), /passed \(|earlier run/);
});

test('An AI tool hears that the app has said no, but not what it said', async () => {
  await draft('like', 'tap: Like it', 'expect: { visible: 1 like }', 'expect: { notVisible: 0 likes }');
  const { own, text } = await t.call('save_test', { file: 'like.yaml', name: 'Like' });
  assert.deepEqual(own.notes, ['After "Tap Like it", the app said that it could not do something. The text is in the report'], text);
  assert.doesNotMatch(text, /Kim|Could not/);
  assert.equal(own.toFix, undefined);
  const out = await cli('like.yaml');
  assert.match(out, /1 passed \(1 to look at in the app\)/);
  assert.doesNotMatch(out, /Kim|Could not/);
});

test('Whether the note is there does not depend on a part of a text that the test has guessed', async () => {
  // On the way there, the check may already hold right before saving. The note about that must not come and go either.
  for (const [way, to] of [['Again', ''], ['Again', '  - tap: Other form\n']]) {
  const said: string[] = [];
  for (const guess of ['X', 'H', 'Hong', 'Hong Gildong']) {
    line = 'Hong Gildong, VIP';
    await writeFile(join(p.root, 'guess.yaml'), `app: past\nsteps:\n  - open: { reset: true }\n  - tap: Customer\n  - type: { into: Note, text: ${guess} }\n  - tap: ${way}\n${to}  - type: { into: New agent, text: Cloud }\n  - tap: Save\n  - expect: { visible: "Agent: Cloud" }\n`);
    said.push((await cli('guess.yaml')).split('\n').map((l) => l.trim().replace(/\(\d+ms\)|\d+-\d+(-\d+)?\.html/, '')).join('\n'));
  }
  assert.match(said[0]!, /earlier run/);
  assert.equal(new Set(said).size, 1, said.join('\n---\n'));
  }
});

test('A dash or a space in what is typed does not give a guess away either', async () => {
  const said: string[] = [];
  for (const guess of ['X-', 'H-', 'Hong-Gil', 'Hong Gildong-', '4500']) {
    points = 4500;
    await writeFile(join(p.root, 'dash.yaml'), `app: points\nsteps:\n  - open: { reset: true }\n  - type: { into: Note, text: "${guess}" }\n  - tap: Again\n  - type: { into: New word, text: poi nts }\n  - tap: Save\n  - expect: { visible: points }\n`);
    said.push((await cli('dash.yaml')).split('\n').map((l) => l.trim().replace(/\(\d+ms\)|\d+-\d+(-\d+)?\.html/, '')).join('\n'));
  }
  assert.match(said[0]!, /earlier run/);
  assert.equal(new Set(said).size, 1, said.join('\n---\n'));
});

// Otherwise nothing that it does could make the note go away. It gives nothing away, since the test has the whole line.
test('An AI tool hears nothing more once the test saves another value first, also if more of the line changes with it', async () => {
  const save = (n: string, shown: string) => `  - type: { into: How many, text: "${n}" }\n  - tap: Save\n  - expect: { visible: "${shown}" }\n`, start = 'app: cart\nsteps:\n  - open: { reset: true }\n';
  await writeFile(join(p.root, 'cart.yaml'), start + save('2', '2 items in it'));
  assert.match(await cli('cart.yaml'), /earlier run/);
  await writeFile(join(p.root, 'cart.yaml'), start + save('1', '1 item in it') + save('2', '2 items in it'));
  assert.doesNotMatch(await cli('cart.yaml'), /passed \(|earlier run/);
});
