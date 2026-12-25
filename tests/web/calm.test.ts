import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import { WebDriver } from '../../src/drivers/web.ts';
import { lab, passes, runs, stops } from './pages.ts';

// Apps that work must not get a note every day, or nobody reads the ones that matter.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
/** What the server of the small app keeps. It never says "Saved". */
const kept = { items: [] as string[], name: '', news: false, broken: false, wait: 0, login: false };
const app = createServer((q, r) => {
  const url = new URL(q.url!, 'http://a'), known = !kept.login || /in=1/.test(q.headers.cookie ?? ''), send = (html: string) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(`<!doctype html><meta charset="utf-8"><body>${html}`); };
  if (q.method === 'POST') {
    let body = '';
    q.on('data', (d) => { body += d; }).on('end', () => {
      const sent = JSON.parse(body) as Record<string, never>;
      if (!kept.broken) { if (sent['add']) kept.items.push(sent['add']); if (sent['drop']) kept.items = kept.items.filter((i) => i !== sent['drop']); if (sent['name'] !== undefined) kept.name = sent['name']; if (sent['news'] !== undefined) kept.news = sent['news']; }
      r.end('{}');
    });
    return;
  }
  if (url.pathname === '/items') { setTimeout(() => r.end(JSON.stringify(kept.items)), kept.wait); return; }
  if (!known) return send(`<h1>Sign in</h1><label>Email <input id="e"></label><button onclick="document.cookie='in=1';location.reload()">Log in</button>`);
  const post = "send=(o)=>fetch('/',{method:'POST',body:JSON.stringify(o)})", menu = '<nav><a href="/">Shop</a> <a href="/settings">Settings</a></nav>';
  if (url.pathname === '/settings') return send(`${menu}<h1>My settings</h1><label>Name <input id="n" value="${kept.name}"></label><label><input type="checkbox" id="c" ${kept.news ? 'checked' : ''}> Email news</label><button onclick="send({name:n.value,news:c.checked})">Save</button><script>${post}</script>`);
  return send(`${menu}<h1>My list</h1><label>New item <input id="i"></label><button onclick="send({add:i.value})">Add</button><ul id="l"></ul><p>Free delivery</p><p>Open every day</p><script>${post};fetch('/items').then(r=>r.json()).then(a=>{l.innerHTML=a.map(t=>'<li>'+t+' <button onclick="send({drop:\\''+t+'\\'})">Remove</button></li>').join('')})</script>`);
});
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); await new Promise<void>((done) => app.listen(0, '127.0.0.1', done)); });
after(async () => { await web.close(); app.closeAllConnections(); app.close(); await rm(outDir, { recursive: true, force: true }); });
beforeEach(() => { Object.assign(kept, { items: ['Banana'], name: 'Kim', news: false, broken: false, wait: 0, login: false }); });

const shop = async (steps: string, path = '') => {
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}/${path}`, flow = parseFlow(`app: shop\nsteps:\n  - open: { reset: true }\n${steps.trim().split('\n').map((l) => `  ${l.trim()}`).join('\n')}`, { file: 'a.yaml', env: {}, include: () => { throw new Error(); } });
  return runSteps('calm', flow.steps, { web: { url } }, web.driver as WebDriver, { timeoutMs: 1_500, outDir });
};
const NOTE = /Everything checked after "Tap (?:button )?\w+" was already true/, noted = (r: Awaited<ReturnType<typeof shop>>, note = NOTE) => { assert.equal(r.status, 'passed', JSON.stringify(r)); assert.match(r.notes.join('\n'), note); };

const ADD = "- type: { into: New item, text: Umbrella }\n- tap: Add\n- expect: { visible: My list }\n- expect: { notVisible: Could not save }\n- open\n- expect: { visible: Umbrella }";
test('A check that only waits for the app to save has no note if the new text is there after opening the app again', async () => passes(await shop(ADD)));
test('Bug, noted: nothing is saved, but the text is there since yesterday', async () => { Object.assign(kept, { broken: true, items: ['Umbrella'] }); noted(await shop(ADD)); });
test('Bug, noted: the same if the list was still loading when the test went on', async () => { Object.assign(kept, { broken: true, items: ['Umbrella'], wait: 3_500 }); noted(await shop(ADD)); });
const LOGIN = '- type: { into: Email, text: kim@example.com }\n- tap: Log in\n- expect: { visible: Banana }\n';
test('With a login first, the screens after it count', async () => {
  kept.login = true;
  passes(await shop(LOGIN + ADD));
  Object.assign(kept, { broken: true, items: ['Banana', 'Umbrella'] });
  noted(await shop(LOGIN + ADD));
});
test('Something else on the screen does not show that it was saved', async () => {
  for (const words of ['My list', 'Banana', 'Free delivery']) noted(await shop(ADD.replace('visible: Umbrella', `visible: ${words}`)));
});
const REMOVE = '- tap: { text: Remove, row: Banana }\n- expect: { visible: My list }\n- open\n- expect: { visible: Free delivery }\n- expect: { notVisible: Banana }';
test('What is gone after opening the app again shows that removing worked', async () => {
  passes(await shop(REMOVE));
  noted(await shop(ADD.replace('expect: { visible: Umbrella }', 'expect: { visible: Free delivery }\n- expect: { notVisible: Pear }')));
});

const again = (steps: string) => `- open\n${steps}`;
const NAME = '- type: { into: Name, text: Lee }\n- tap: Save\n- expect: { visible: My settings }\n', IS = '- expect: { visible: { role: textbox, name: Name }, value: Lee }', ON = '- expect: { visible: { role: checkbox, name: Email news }, checked: true }';
test('The same for the value of a field and for a checkbox', async () => {
  passes(await shop(NAME + again(IS), 'settings'));
  passes(await shop(`- tap: Email news\n- tap: Save\n- expect: { visible: My settings }\n${again(ON)}`, 'settings'));
  // Yesterday's value.
  Object.assign(kept, { broken: true, name: 'Lee' });
  noted(await shop(NAME + again(IS), 'settings'));
});
test('The page may be reached through a menu', async () => {
  const go = '- tap: Settings\n- expect: { visible: My settings }\n';
  passes(await shop(go + NAME + again(go + IS)));
  Object.assign(kept, { broken: true, name: 'Lee' });
  noted(await shop(go + NAME + again(go + IS)));
});
test('What the test does after opening the app again shows nothing about before', async () => {
  noted(await shop(`${NAME}${again(`- tap: Email news\n${ON}`)}`, 'settings'));
  noted(await shop(`${NAME}${again('- type: { into: Name, text: Lee }\n- press: tab')}\n${IS}`, 'settings'));
});

const LEFT = '<p id="n">1 item left</p><ul id="l"><li>Milk</li></ul><input aria-label="New" id="i">', add = (js: string) => `${LEFT}<button onclick="${js}">Add</button>`, EMPTY = '- tap: Add\n- expect: { still: 1 item left }';
test('An action that must not change anything is checked with still, without a note', async () => {
  for (const js of ['', "fetch('/quick')", "n.hidden=l.hidden=true;fetch('/slow').then(()=>{n.hidden=l.hidden=false})"]) {
    const r = await runs(web, add(js), EMPTY, outDir);
    passes(r);
    assert.match(r.steps.at(-1)!.title, /1 item left: still there/);
    assert.match(r.steps.at(-1)!.remark!, /only checked that nothing changed/);
  }
});
test('Bug, fails: it did change something, at once or after the answer', async () => {
  for (const js of ["n.textContent='2 items left'", "fetch('/slow').then(()=>{n.textContent='2 items left'})", "fetch('/slow').then(()=>setTimeout(()=>{n.textContent='2 items left'},300))"]) stops(await runs(web, add(js), EMPTY, outDir), /1 item left[\s\S]*not on the screen/);
});
test('still counts as a visible check for what has to be gone, and other checks may follow', async () => {
  const r = await runs(web, add("document.querySelector('li').remove()"), `${EMPTY}\n- expect: { notVisible: Milk }`, outDir);
  passes(r);
  assert.deepEqual(r.flaws, []);
});
test('still is only for what was there right before', async () => {
  stops(await runs(web, add("n.textContent='Added'"), '- tap: Add\n- expect: { still: Added }', outDir), /was not on the screen right before "Tap Add" either/);
  const r = await runs(web, add(''), '- expect: { still: 1 item left }', outDir);
  assert.equal(r.status, 'blocked');
  assert.match(r.steps.at(-1)!.error!, /still compares the screen with the one right before the last action/);
});
test('still says so if an answer has not come by the time limit', async () => {
  noted(await runs(web, add("fetch('/never',{method:'POST'})"), EMPTY, outDir), /1 item left.* was still there, but this request had no answer yet: POST .*\/never/);
});

const ASK = (js: string) => `${LEFT}<button onclick="if(${js})document.querySelector('li').remove()">Delete</button>`, CANCEL = '- tap: Delete\n- dialog: { text: Delete Milk?, answer: dismiss }\n- expect: { visible: Milk }';
test('After "Cancel", nothing has to change', async () => {
  passes(await runs(web, ASK("confirm('Delete Milk?')"), CANCEL, outDir));
  stops(await runs(web, ASK("confirm('Delete Milk?')||true"), CANCEL, outDir), /Milk/);
  // After "OK" it does.
  noted(await runs(web, ASK("confirm('Delete Milk?')&&false"), CANCEL.replace('dismiss', 'accept'), outDir), /already true/);
});

test('The browser asking whether to leave a page is told at the step, not as a note', async () => {
  const page = `${LEFT}<a href="/quick">Home</a><script>addEventListener('beforeunload',(e)=>{if(i.value)e.preventDefault()})</script>`, type = '- type: { into: New, text: Tea }\n';
  for (const steps of [`${type}- tap: Home\n- expect: { visible: ok }`, `${type}- tap: Home\n- dialog: accept\n- expect: { visible: ok }`]) {
    const r = await runs(web, page, steps, outDir);
    passes(r);
    assert.match(r.steps.find((s) => /Home/.test(s.title))!.closed!.join(), /asked whether to leave the page/);
  }
});

test('A button that must not be there at all is checked without row, and then there is no note', async () => {
  const page = '<h1>Orders</h1><ul><li>Milk</li><li>Bread</li></ul>';
  noted(await runs(web, page, '- expect: { visible: Orders }\n- expect: { notVisible: { text: Delete, row: Milk } }', outDir), /If "Delete" should not be anywhere on the screen, leave out row/);
  passes(await runs(web, page, '- expect: { visible: Orders }\n- expect: { notVisible: Delete }', outDir));
});
