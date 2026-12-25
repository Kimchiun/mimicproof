import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import { WebDriver } from '../../src/drivers/web.ts';
import { site } from '../mcp/tool.ts';

test('Says so if the app puts a field away after its value was as expected, and fails if no check has seen it', async () => {
  // Some apps send a code as soon as it is complete, others a moment later. When the answer is there, they put the field away.
  let gap = 0, then = '';
  const over = (text: string) => `document.body.insertAdjacentHTML('beforeend','<div role=dialog style="position:fixed;inset:0;background:#fff"><p>${text}</p><button>OK</button></div>')`;
  const app = await site((path, q, r) => {
    if (path === '/save') { q.resume(); setTimeout(() => r.end('{}'), 100); return undefined; }
    return `<!doctype html><title>Sign in</title><div id=r><h1>Sign in</h1><p>We have sent you a code</p><label>Code <input id=q></label></div><p>We are here to help</p><script>const go=()=>fetch('/save',{method:'POST'}).then(()=>{${then}});q.oninput=()=>{if(q.value==='4711'){if(${gap})setTimeout(go,${gap});else go()}}</script>`;
  });
  const flow = (more = '') => parseFlow(`name: A\napp: a\nsteps:\n  - open: { reset: true }\n  - type: { into: Code, text: "4711" }\n  - expect: { visible: { role: textbox, name: Code }, value: "4711" }\n${more}`, { file: 'a.yaml', env: {}, include: () => { throw new Error('none'); } }).steps;
  const d = new WebDriver(), outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')), next = "r.innerHTML='<h1>Orders</h1><p>Two parcels</p>'", see = (text: string) => `  - expect: { visible: ${text} }\n`;
  const run = async (what: string, more?: string) => { then = what; const r = await runSteps('A', flow(more), { web: { url: app.url } }, d, { timeoutMs: 1000, outDir }); return [r.status, r.steps.findIndex((s) => s.error !== undefined), r.notes]; };
  const away = ['passed', -1, [] as string[]];
  try {
    // The check has seen the field before the app goes on.
    gap = 300;
    const first = await run(next);
    assert.deepEqual([first[0], first[1], (first[2] as string[]).length], ['passed', -1, 1], 'next screen');
    away[2] = first[2] as string[];
    assert.match((first[2] as string[])[0]!, /그 칸을 치우거나 다른 것으로 덮음/);
    assert.deepEqual(await run(next, see('Two parcels')), ['passed', -1, []], 'next screen, checked');
    assert.deepEqual(await run(over('Your session has expired')), away, 'covered');
    assert.deepEqual(await run('q.parentNode.remove()'), away, 'gone');
    // Many windows say something like that although all is well, so that is no reason to fail.
    assert.deepEqual(await run(over('Submit it now? This cannot be undone')), away, 'covered by a question');
    const error = await run(over('Could not sign in'));
    assert.deepEqual([...error.slice(0, 2), (error[2] as string[]).length > 0], ['passed', -1, true], 'covered by an error');
    assert.deepEqual((await run(over('Could not sign in'), see('Could not sign in'))).slice(0, 2), ['passed', -1], 'covered by an error, checked');
    // A field that is still there counts as it is.
    assert.deepEqual((await run("q.value=''")).slice(0, 2), ['failed', 2], 'emptied');
    assert.deepEqual((await run("document.body.innerHTML=''")).slice(0, 2), ['failed', 2], 'blank');
    assert.deepEqual(await run(''), ['passed', -1, []], 'stays');
    // No check has seen the field, so what was typed into it proves nothing, whatever is checked after that.
    gap = 0;
    for (const more of ['', see('We are here to help')]) for (const js of ['q.parentNode.remove()', over('Your session has expired'), "r.innerHTML='<p>Something went wrong</p>'", "const h=r.innerHTML;r.innerHTML='<p>Saved</p>';setTimeout(()=>{r.innerHTML=h},800)"]) assert.deepEqual((await run(js, more)).slice(0, 2), ['failed', 2], js + more);
  } finally { await d.close(); await app.close(); }
});
