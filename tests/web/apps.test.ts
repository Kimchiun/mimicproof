import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

// Small pages with what we met in apps that other people wrote.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
const see = (text: string): Move => (a) => a.expect({ visible: { text } }), tap = (text: string): Move => (a) => a.tap({ text });
const run = async (html: string, moves: Move[]) => {
  await web.show(`<h1>Shop</h1>${html}<p id="n"></p>`);
  return runSteps('시험', [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: 2_500, outDir });
};
const passes = (r: Awaited<ReturnType<typeof run>>) => { assert.equal(r.status, 'passed', JSON.stringify(r)); assert.deepEqual([r.notes, r.events], [[], []]); };

const LAYER = '<style>.card{position:relative;display:inline-block;padding:12px}.layer{position:absolute;inset:0}.heart{position:absolute;left:0;top:0;width:44px;height:44px}</style>';
for (const [what, html] of [
  ['a link', `<a class="card" href="#t" onclick="n.textContent='Done'"><span>Search</span><span class="layer"></span></a>`],
  ['a link, with the layer first', `<a class="card" href="#t" onclick="n.textContent='Done'"><i class="layer" style="z-index:1"></i><span>Search</span></a>`],
  ['a button', `<button class="card" onclick="n.textContent='Done'"><span>Search</span><span class="layer"></span></button>`],
] as const) test(`Taps a text under an empty layer inside ${what}`, async () => passes(await run(LAYER + html, [tap('Search'), see('Done')])));
for (const [what, inner] of [
  ['a button of its own', `<button class="layer" aria-label="Like" onclick="event.preventDefault();n.textContent='Liked'"></button>`],
  ['a picture', `<img class="layer" style="width:100%;height:100%" src="/white.gif" alt="">`],
  ['a mark that covers only a part', `<i class="heart" onclick="event.preventDefault();n.textContent='Liked'"></i>`],
] as const) test(`Fails: ${what} inside the link lies over the text`, async () => {
  const r = await run(`${LAYER}<a class="card" style="padding:4px" href="#t"><span style="display:inline-block;width:60px">Milk</span>${inner}</a>`, [tap('Milk')]);
  assert.equal(r.status, 'failed', JSON.stringify(r));
  assert.match(r.steps.at(-1)!.error!, /in the way/);
});

const BAR = (label: string) => `<button onclick="box.hidden=false;let p=100;setInterval(()=>{p=(p||100)-1;bar.style.width=p+'%';bar.setAttribute('aria-valuenow',p);${label}},16)">Save</button><div id="box" hidden>Saved<div id="bar" role="progressbar" aria-valuenow="100" style="height:3px;background:#090"></div></div>`;
test('A bar that also says in its label how far it is does not keep a step waiting', async () => {
  const r = await run(BAR(`bar.setAttribute('aria-label',p+'%')`), [tap('Save'), see('Saved')]);
  passes(r);
});

const ASK = (status: number) => `<button onclick="fetch('/status/${status}',{method:'POST'}).then((r)=>n.textContent=r.ok?'Welcome':'Wrong password')">Sign in</button>`;
for (const status of [400, 401, 403, 409, 422]) test(`A test that passed does not mention that the server said no: ${status}`, async () => passes(await run(ASK(status), [tap('Sign in'), see('Wrong password')])));
for (const status of [404, 500]) test(`A test that passed mentions that the app asked for something in vain: ${status}`, async () => {
  const r = await run(ASK(status), [tap('Sign in'), see('Wrong password')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.events.map((e) => e.message).join('\n'), new RegExp(`HTTP ${status}`));
});
test('A test that failed shows that the server said no', async () => {
  const r = await run(ASK(401), [tap('Sign in'), see('Welcome')]);
  assert.equal(r.status, 'failed');
  assert.match(r.refused.map((e) => e.message).join('\n'), /HTTP 401/);
  assert.deepEqual(r.events, []);
});

const STOP = (method: string) => `<button onclick="const c=new AbortController();fetch('/never',{method:'${method}',signal:c.signal}).catch(()=>n.textContent='Stopped');setTimeout(()=>c.abort(),200)">Go</button>`;
test('A test that passed does not mention a question that the app itself stopped', async () => passes(await run(STOP('GET'), [tap('Go'), see('Stopped')])));
test('A test that passed mentions a save that was cut off', async () => {
  const r = await run(STOP('POST'), [tap('Go'), see('Stopped')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.events.map((e) => e.message).join('\n'), /ERR_ABORTED/);
});

const FADE = (ms: number) => `<style>.go{opacity:0;transition:opacity ${ms}ms linear}</style><button onclick="t.classList.add('go');setTimeout(()=>n.textContent='I got it',150)">Send</button><p id="t"><b>mina</b> is typing</p>`;
test('A text that people can still read while it slowly fades out leaves a note', async () => {
  const r = await run(FADE(4_000), [tap('Send'), see('I got it'), see('mina')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join('\n'), /fading out/);
});
test('A message that comes up after the tap and slowly fades out leaves no note', async () => {
  const r = await run(`<style>@keyframes o{to{opacity:0}}</style><button onclick="t.innerHTML='<p style=&quot;animation:o 3s linear forwards&quot;>Added</p>'">Add</button><div id="t"></div>`, [tap('Add'), see('Added')]);
  assert.deepEqual([r.status, r.notes], ['passed', []]);
});
test('Bug, fails: the text is fading out and nothing comes in its place', async () => assert.equal((await run(FADE(700), [tap('Send'), see('I got it'), see('mina')])).status, 'failed'));
test('A text that is always a little see-through leaves no note', async () => passes(await run('<p style="opacity:.6">mina</p>', [see('mina')])));

const MENU = `<button onclick="m.hidden=false">Display</button><table><tr><th>Name</th><th>Location</th></tr><tr><td>Alex</td><td>Paris</td></tr></table><div id="m" role="menu" hidden>
  <div role="menuitem" onclick="n.textContent='Copied'">Name</div><div role="menuitemcheckbox" aria-checked="true" onclick="n.textContent='Column hidden'">Location</div><a role="menuitem" href="#x" onclick="n.textContent='Opened'">Paris</a></div>`;
for (const [name, then] of [['Name', 'Copied'], ['Location', 'Column hidden'], ['Paris', 'Opened']] as const) test(`Taps a menu item that has the same words as the table: ${name}`, async () => passes(await run(MENU, [tap('Display'), (a) => a.tap({ role: 'menuitem', name }), see(then)])));
test('Checks whether a menu item is on', async () => passes(await run(MENU, [tap('Display'), (a) => a.expect({ visible: { role: 'menuitem', name: 'Location' }, checked: true })])));
test('Chooses from a list that the app has drawn, by the role of the option', async () => passes(await run(`<p>Express</p><button onclick="l.hidden=false">Shipping</button><ul id="l" role="listbox" hidden><li role="option">Standard</li><li role="option" onclick="l.hidden=true;n.textContent='Chosen'">Express</li></ul>`, [tap('Shipping'), (a) => a.tap({ role: 'option', name: 'Express' }), see('Chosen')])));

const LOGIN = '<label>Email <input></label><button>Next</button><a href="#help">Help</a>';
for (const [what, move] of [['a tap', tap('Pay')], ['typing', (a: App) => a.type({ field: 'Password' }, 'x')], ['a check on the first screen', see('Welcome')]] as const) test(`When nothing similar is there, ${what} that fails names the buttons and the fields on the screen`, async () => {
  const r = await run(LOGIN, [move]), error = r.steps.at(-1)!.error!;
  assert.equal(r.status, 'failed');
  assert.match(error, /Buttons and links on the screen: "Next", "Help"/);
  assert.match(error, /Text fields on the screen: "Email"/);
});
