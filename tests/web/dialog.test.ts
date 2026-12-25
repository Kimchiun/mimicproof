import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Asked, UsageError } from '../../src/core/errors.ts';
import { failsWith, lab, passes, runs, stops } from './pages.ts';

// Windows of the browser: confirm(), prompt() and alert(). While one is open, the page stands still.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

const run = (html: string, steps: string, timeoutMs?: number) => runs(web, `<h1>Orders</h1><ul><li id="o">Apple</li></ul><p id="n">Ready</p>${html}`, steps, outDir, timeoutMs);
const DELETE = `<button onclick="if(confirm('Delete Apple?')){o.remove();n.textContent='Deleted'}else n.textContent='Kept'">Delete</button>`;

test('Answers OK, and the app goes ahead', async () => passes(await run(DELETE, `
  - tap: Delete
  - dialog: { text: Delete Apple?, answer: accept }
  - expect: { visible: Deleted }
  - expect: { notVisible: Apple }`)));
test('Answers Cancel, and the app leaves everything as it was', async () => passes(await run(DELETE, `
  - tap: Delete
  - dialog: { text: Delete Apple?, answer: dismiss }
  - expect: { visible: Kept }
  - expect: { visible: Apple }`)));
/** no: what the app does when the answer is Cancel. */
const NO = '- tap: { text: Delete, row: Milk }\n- dialog: { text: Delete?, answer: dismiss }\n', KEEPS = `${NO}- expect: { visible: Milk }`;
const list = (no: string) => `<ul><li>Milk <button onclick="const li=this.parentNode;if(confirm('Delete?'))li.remove();else{${no}}">Delete</button></li><li>Tea <button>Delete</button></li></ul><p id="k"></p>`;
test('Bug, fails: the app does it although the answer was Cancel, only a little later', async () => {
  stops(await run(list('setTimeout(()=>li.remove(),300)'), KEEPS), /Milk/);
  stops(await run(list('setTimeout(()=>li.remove(),400)'), `${NO}- expect: { visible: Delete, count: 2 }`), /Expected 2 elements, got 1/);
  stops(await run(`<label><input type="checkbox" id="c" checked onclick="if(!confirm('Turn off?')){event.preventDefault();setTimeout(()=>c.checked=false,400)}"> Backup</label>`, "- tap: Backup\n- dialog: { text: 'Turn off?', answer: dismiss }\n- expect: { visible: { role: checkbox, name: Backup }, checked: true }"), /checked/i);
  // The server does it.
  web.wait = 1_400;
  stops(await run(list("setTimeout(()=>fetch('/wait',{method:'POST'}).then(()=>li.remove()),50)"), KEEPS, 4_000), /Milk/);
});
test('After Cancel, an app that works passes, and all checks together take about a second more', async () => {
  const r = await run(list(''), `${KEEPS}\n- expect: { visible: Tea }\n- expect: { visible: Delete, count: 2 }`), took = r.steps.slice(3).reduce((n, s) => n + s.ms, 0);
  passes(r);
  assert.ok(took >= 700 && took < 2_000, String(took));
  // It fetches the list again.
  web.wait = 300;
  passes(await run(list("li.hidden=true;fetch('/wait').then(()=>li.hidden=false)"), KEEPS, 3_000));
  // What it says now may be gone by the time the answer comes, so the note is all that is left to say.
  const says = await run(list("k.textContent='Nothing was deleted';setTimeout(()=>k.textContent='',2600);setTimeout(()=>fetch('/never',{method:'POST'}),50)"), `${KEEPS}\n- expect: { visible: Nothing was deleted }`, 5_000);
  assert.equal(says.status, 'passed', JSON.stringify(says));
  assert.match(says.notes.join('\n'), /no answer yet: POST .*\/never/);
});
test('Answers without looking at the words', async () => passes(await run(DELETE, '- tap: Delete\n- dialog: accept\n- expect: { visible: Deleted }')));
test('The words may be on several lines', async () => passes(await run(`<button onclick="if(confirm('Delete Apple?\\n\\nThis cannot be undone.'))n.textContent='Deleted'">Delete</button>`, '- tap: Delete\n- dialog: { text: Delete Apple? This cannot be undone., answer: accept }\n- expect: { visible: Deleted }')));

test('Without a step for it, the next step fails and shows the line to write', async () => {
  const r = await run(DELETE, '- tap: Delete\n- expect: { visible: Deleted }');
  stops(r, /The app asks "Delete Apple\?", and the page stands still[\s\S]*- dialog: \{ text: "Delete Apple\?", answer: accept \}/);
  assert.equal(r.steps.length, 3);
  passes(await run(DELETE, `- tap: Delete\n${/- dialog: \{.*?\}/.exec(r.steps.at(-1)!.error!)![0]}\n- expect: { visible: Deleted }`));
});
test('A test that ends while the app is asking does not pass, and the next one starts as usual', async () => {
  stops(await run(DELETE, '- tap: Delete'), /still asks "Delete Apple\?"/);
  stops(await run(DELETE, '- expect: { visible: Apple }\n- tap: Delete'), /still asks "Delete Apple\?"/);
  passes(await run(DELETE, '- expect: { visible: Ready }'));
});
test('Bug, fails: the app asks about something else, and nothing is answered', async () => {
  stops(await run(DELETE, '- tap: Delete\n- dialog: { text: Delete Pear?, answer: accept }\n- expect: { visible: Deleted }'), /says something else: "Delete Apple\?"/);
  assert.equal(await web.inPage('n.textContent'), 'Kept');
});
test('Bug, fails: the app no longer asks', async () => stops(await run(`<button onclick="o.remove();n.textContent='Deleted'">Delete</button>`, '- tap: Delete\n- dialog: { text: Delete Apple?, answer: accept }\n- expect: { visible: Deleted }'), /did not come up|has not opened a window/));
test('When the app draws the window itself, says to tap its button', async () => stops(await run(`<button onclick="d.showModal()">Delete</button><dialog id="d"><p>Delete Apple?</p><button>OK</button></dialog>`, '- tap: Delete\n- dialog: { text: Delete Apple?, answer: accept }'), /on the page itself[\s\S]*- tap: OK/));

test('Waits for a question that comes after an answer of the server', async () => {
  web.wait = 700;
  passes(await run(`<button onclick="fetch('/wait').then(()=>{if(confirm('Delete Apple?'))n.textContent='Deleted'})">Delete</button>`, '- tap: Delete\n- dialog: { text: Delete Apple?, answer: accept }\n- expect: { visible: Deleted }'));
});
test('Answers two questions in a row', async () => passes(await run(`<button onclick="if(confirm('Delete?')&&confirm('Really?'))n.textContent='Deleted'">Delete</button>`, '- tap: Delete\n- dialog: { text: Delete?, answer: accept }\n- dialog: { text: Really?, answer: accept }\n- expect: { visible: Deleted }')));
test('Answers a question that comes up while the app opens', async () => passes(await run(`<script>if(confirm('Use dark mode?'))n.textContent='Dark'</script>`, '- dialog: { text: Use dark mode?, answer: accept }\n- expect: { visible: Dark }')));
test('Answers a question that comes from choosing in a select box or typing', async () => {
  passes(await run(`<select aria-label="Size" onchange="n.textContent=confirm('Change it?')?this.value:'Kept'"><option>S<option>L</select>`, '- choose: { from: Size, option: L }\n- dialog: accept\n- expect: { visible: { id: n }, text: L }'));
  passes(await run(`<input aria-label="Name" onchange="n.textContent=confirm('Save it?')?this.value:'Kept'">`, '- type: { into: Name, text: Kim }\n- press: enter\n- dialog: accept\n- expect: { visible: { id: n }, text: Kim }'));
});
test('A form that asks before it is sent goes to the next page', async () => passes(await run(`<form method="post" action="/frame" onsubmit="return confirm('Send it?')"><button>Send</button></form>`, '- tap: Send\n- dialog: { text: Send it?, answer: accept }\n- expect: { visible: 카드 결제 }')));
test('OK in a prompt gives the text that the app has put in', async () => passes(await run(`<button onclick="n.textContent='Hi '+prompt('Name?','Kim')">Name</button>`, '- tap: Name\n- dialog: { text: Name?, answer: accept }\n- expect: { visible: Hi Kim }')));

const SAVE = (words: string) => `<button onclick="n.textContent='Done';alert('${words}')">Save</button>`;
test('Checks the words of an alert', async () => {
  passes(await run(SAVE('Saved'), '- tap: Save\n- dialog: { text: Saved }\n- expect: { visible: Done }'));
  passes(await run(SAVE('Saved'), '- tap: Save\n- dialog: { text: Saved, answer: accept }'));
  stops(await run(SAVE('Could not save'), '- tap: Save\n- dialog: { text: Saved }'), /says something else: "Could not save"/);
});
test('An alert that no step names is closed and mentioned', async () => {
  const r = await run(SAVE('Saved'), '- tap: Save\n- expect: { visible: Done }');
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join('\n'), /"Saved"/);
});
test('Checks an alert and answers the question that comes right after it', async () => {
  const both = (alert: string) => `<button onclick="alert('${alert}');n.textContent=confirm('Close the window?')?'Closed':'Still open'">Save</button>`, steps = '- tap: Save\n- dialog: { text: Saved }\n- dialog: { text: Close the window?, answer: dismiss }\n- expect: { visible: Still open }';
  passes(await run(both('Saved'), steps));
  stops(await run(both('Not saved'), steps, 700), /The window says something else: "Close the window\?"/);
});
test('One alert does not count for two steps', async () => stops(await run(SAVE('Saved'), '- tap: Save\n- dialog: { text: Saved }\n- dialog: { text: Saved }', 700), /has not opened a window/));
test('Mentions an alert that came up in place of the question, if the step does not name its words', async () => {
  const r = await run(`<button onclick="alert('Could not delete')">Delete</button>`, '- tap: Delete\n- dialog: accept\n- expect: { visible: Delete }');
  assert.match(r.notes.join('\n'), /Could not delete/);
});
test('For a question, the button has to be named', async () => stops(await run(DELETE, '- tap: Delete\n- dialog: { text: Delete Apple? }'), /more than one button[\s\S]*answer: accept/, 'blocked'));
test('Refuses what it cannot read', async () => {
  for (const step of ['- dialog: Saved', '- dialog: {}', '- dialog: { text: "" }', '- dialog: { answer: yes }']) await assert.rejects(run('', step), /dialog|accept/, step);
});

test('In code, the tap returns when the app asks, and the page answers again afterwards', async () => {
  const app = await web.show(`${DELETE}<p id="n">Ready</p><p id="o">Apple</p>`);
  await app.tap({ text: 'Delete' });
  await assert.rejects(app.tap({ text: 'Delete' }), Asked);
  await failsWith(app.dialog({ text: 'Delete Pear?', answer: 'accept' }), 'matches');
  await assert.rejects(app.dialog({ text: 'Delete Apple?' }), UsageError);
  await app.dialog({ text: 'Delete Apple?', answer: 'accept' });
  await app.expect({ visible: { text: 'Deleted' } });
});
test('An alert that says only the words counts, although they went away as a line. One that says what was removed does not', async () => {
  const page = (alert: string) => `<p id="s">Sign in first</p><button onclick="s.remove();alert('${alert}')">Pay</button>`, steps = '- tap: Pay\n- expect: { notVisible: Sign in first }\n- expect: { visible: Apple }';
  const bug = await run(page('Sign in first.'), steps);
  assert.equal(bug.status, 'failed', JSON.stringify(bug));
  assert.match(bug.steps.at(-1)!.error!, /It came up in a dialog: "Sign in first\."/);
  assert.equal((await run(page('Sign in first\\nwas removed'), steps)).status, 'passed');
});
