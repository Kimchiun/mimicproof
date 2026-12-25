import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { lab, passes, runs } from './pages.ts';

// A server that takes a request and never answers it. If that is why the test stopped, the result has to say so.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

const button = (js: string, more = '') => `<h1>Shop</h1><button onclick="${js}">Save</button><p id="o"></p>${more}`;
const STEPS = '- tap: Save\n- expect: { visible: Saved }', POST = "fetch('/never',{method:'POST'}).then(()=>o.textContent='Saved')", LIST = "fetch('/never').then(()=>o.textContent='Saved')";
const quiet = async (html: string, steps = STEPS) => { const r = await runs(web, html, steps, outDir); return { r, silent: r.events.filter((e) => e.unanswered).map((e) => e.message.replace(web.url, '/')) }; };
const NONE = ': no answer had come when the test stopped';

for (const [what, js, request] of [
  ['something is saved', POST, 'POST /never'],
  ['a list is loaded', LIST, 'GET /never'],
  ['the screen only says that it is loading', `o.textContent='Loading…';${LIST}`, 'GET /never'],
  ['the screen has changed, but something is saved', `o.textContent='1 item';${POST}`, 'POST /never'],
] as const) test(`Says which request got no answer when ${what}`, async () => {
  const { r, silent } = await quiet(button(js));
  assert.equal(r.status, 'failed');
  assert.deepEqual(silent, [request + NONE]);
  assert.ok(r.events.at(-1)!.late);
});

for (const [what, html] of [
  ['the page has waited for news since before the tap', button("o.textContent='1 item'", "<script>fetch('/never')</script>")],
  ['the tap opens a connection that waits for news, and the screen shows that it has worked', button("o.textContent='1 item';fetch('/never')")],
  ['the answer comes bit by bit', button("fetch('/stream',{method:'POST'})")],
  ['only a picture does not come', button("document.body.append(Object.assign(new Image(),{src:'/never'}))")],
  ['every answer has come', button("fetch('/quick',{method:'POST'})")],
] as const) test(`Does not say so when ${what}`, async () => {
  const { r, silent } = await quiet(html);
  assert.equal(r.status, 'failed');
  assert.deepEqual(silent, []);
});

test('A test that passes only keeps it for the others', async () => {
  const { r, silent } = await quiet(button(`o.textContent='Saved';${POST}`));
  assert.equal(r.status, 'passed');
  assert.deepEqual([silent, r.events], [[], []]);
  assert.deepEqual(r.silent?.map((s) => s.replace(web.url, '/')), [`POST /never${NONE}`]);
  passes((await quiet(button("o.textContent='Saved'"))).r);
});

test('Does not say it twice when the step itself waits for the answer', async () => {
  const { r, silent } = await quiet(button(POST), '- tap: Save\n- tap: Save');
  assert.equal(r.steps.at(-1)!.stop?.condition, 'finished');
  assert.deepEqual(silent, []);
});
