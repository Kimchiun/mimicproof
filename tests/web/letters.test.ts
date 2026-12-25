import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import type { Role } from '../../src/core/types.ts';
import { lab } from './pages.ts';

// Many apps write "Place Order" and let CSS show it as "PLACE ORDER". People who look at the screen write it one way, and people or AI tools who read the code write it the other way.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
const see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } }), tap = (text: string): Move => (a) => a.tap({ text }), press = (role: Role, name: string): Move => (a) => a.tap({ role, name });
const check = (name: string, html: string, moves: Move[], want: 'passed' | 'failed', why?: RegExp) => test(name, async () => {
  await web.show(`<style>.u{text-transform:uppercase}.l{text-transform:lowercase}.c{text-transform:capitalize}.a::after{content:"Not saved";text-transform:uppercase}</style><h1>Shop</h1>${html}<p id="n"></p>`);
  const r = await runSteps('시험', [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: 1_500, outDir });
  assert.equal(r.status, want, JSON.stringify(r));
  assert.deepEqual(want === 'passed' ? r.notes : [], []);
  if (why) assert.match(JSON.stringify(r.steps.at(-1)), why);
});
const DONE = `onclick="n.textContent='Done'"`, done = see('Done'), ORDER = `<button class="u" ${DONE}>Place Order</button>`, FAILED = '<p class="u">Payment failed</p>';

for (const [what, moves] of [
  ['as the app has written it', [tap('Place Order')]], ['as people see it', [tap('PLACE ORDER')]],
  ['by role and name, as the app has written it', [press('button', 'Place Order')]], ['by role and name, as people see it', [press('button', 'PLACE ORDER')]],
] as const) check(`Taps a button that CSS shows in capital letters: ${what}`, ORDER, [...moves, done], 'passed');
check('Letters that are neither on the screen nor in the app are another name', ORDER, [tap('place order')], 'failed', /PLACE ORDER/);
for (const name of ['Cart', 'CART']) check(`Taps a button with a number next to its name: ${name}`, `<button class="u" ${DONE}>Cart <span>3</span></button>`, [tap(name), done], 'passed');
for (const [name, want] of [['Pay now', 'passed'], ['Pay NOW', 'passed'], ['PAY NOW', 'failed']] as const) check(`Only one word of the button is in capital letters: ${name}`, `<button ${DONE}>Pay <b class="u">now</b></button>`, [tap(name), done], want);
for (const name of ['Place Order', 'PLACE ORDER']) check(`Taps a button that has its name as a value: ${name}`, `<input type="button" class="u" value="Place Order" ${DONE}>`, [tap(name), done], 'passed');
for (const name of ['Buy milk', 'BUY MILK']) check(`Taps one line of an element: ${name}`, `<div class="u" style="white-space:pre" ${DONE}>Buy bread\nBuy milk</div>`, [tap(name), done], 'passed');
check('Two buttons that the app has written the same way are two candidates', `<button class="u">Buy</button><button ${DONE}>Buy</button>`, [tap('Buy')], 'failed', /2 candidates/);
check('Types into a field whose label is in capital letters', '<label class="u">Email <input oninput="n.textContent=this.value"></label>', [(a) => a.type({ field: 'Email' }, 'kim'), see('kim')], 'passed');

check('A text in capital letters is visible both ways', FAILED, [see('Payment failed'), see('PAYMENT FAILED')], 'passed');
check('A text in lower case is visible both ways', '<p class="l">Payment Failed</p>', [see('Payment Failed'), see('payment failed')], 'passed');
check('A text with capitals at the start of each word is visible both ways', '<p class="c">it\'s the 3rd well-known one</p>', [see("it's the 3rd well-known one"), see("It's The 3rd Well-Known One")], 'passed');
check('A piece of a line is visible both ways', '<p class="u">Banana <button>Remove</button></p>', [see('Banana'), see('BANANA')], 'passed');
check('A check of the text fits both ways', '<p class="u" data-testid="m">Payment failed</p>', [(a) => a.expect({ visible: { id: 'm' }, text: 'Payment failed' }), (a) => a.expect({ visible: { id: 'm' }, text: 'PAYMENT FAILED' })], 'passed');
check('A check of the text fails for other letters', '<p class="u" data-testid="m">Payment failed</p>', [(a) => a.expect({ visible: { id: 'm' }, text: 'payment failed' })], 'failed', /PAYMENT FAILED/);
check('Fails: the app itself has written capital letters', '<p>PAYMENT FAILED</p>', [see('Payment failed')], 'failed', /PAYMENT FAILED/);
for (const text of ['Payment failed', 'PAYMENT FAILED']) check(`Bug, fails: an error in capital letters is still there: ${text}`, FAILED, [gone(text)], 'failed');
for (const text of ['Payment failed', 'PAYMENT FAILED']) check(`Passes: an error in capital letters goes away: ${text}`, `<button onclick="t.textContent='Payment failed';setTimeout(()=>t.textContent='',900)">Pay</button><p class="u" id="t"></p>`, [tap('Pay'), see(text), gone('Payment failed')], 'passed');
check('A text that CSS draws in capital letters is visible both ways', '<p class="a"></p>', [see('Not saved'), see('NOT SAVED')], 'passed');
check('Bug, fails: a text that CSS draws in capital letters is still there', '<p class="a"></p>', [gone('Not saved')], 'failed');
