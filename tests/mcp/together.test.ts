import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';
import { Project, configFor, connect, read, site, type Said, type Site, type Tool } from './tool.ts';

const PAGE = (done = '') => `<!doctype html><title>Shop</title><h1>Order form</h1><form method=post action=/order><label>Voucher <input name=v></label><label>Password <input type=password></label><button>Order now</button></form><button onclick="setTimeout(() => { late.textContent = 'Ready' }, 600)">Prepare</button><p id=late></p>${done}`;

/** A shop that counts its orders. The variable that the test types from is not set. */
async function shop(work: (o: { tool: Tool; p: Project; app: Site; orders: () => number; bare(name: string, args: Record<string, unknown>): Promise<Said> }) => Promise<void>): Promise<void> {
  let orders = 0;
  const app = await site((path) => { if (path === '/order') { orders++; return PAGE('<h2>Thank you</h2>'); } return PAGE(); });
  const p = await Project.create({ 'mimicproof.config.yaml': configFor({ shop: { url: app.url, more: '    test_only: true\n    ai: names\n' }, admin: { url: `${app.url}admin`, more: '    test_only: true\n' } }, 'timeoutMs: 1000\n') });
  await p.let('shop', 'names');
  const tool = await connect(p);
  try {
    assert.equal((await tool.call('open_app', { app: 'shop' })).own.result, 'opened');
    // Such a call has been written before anybody could read the last answer.
    await work({ tool, p, app, orders: () => orders, bare: async (name, args) => read(await tool.client.callTool({ name, arguments: args })) });
  } finally { await tool.close(); await p.remove(); await app.close(); }
}
const order = { step: 'tap: Order now' };

test('A step that was sent together with one that did not work is not done, and the saved test does not have it', () => shop(async ({ tool, p, orders }) => {
  for (const wrong of ['type: { into: Password, env: SHOP_PASSWORD }', 'type: { into: Voucher number, text: A1 }']) {
    const [first, second, third] = await Promise.all([tool.call('do_step', { step: wrong }), tool.call('do_step', order), tool.call('do_step', { step: 'expect: { visible: Order form }' })]);
    // The value is never a number, which an AI tool might write without quotes.
    for (const said of [first, second, third]) assert.match(said.own.failure, /^f[0-9a-f]{6}$/);
    for (const late of [second, third]) assert.deepEqual([late.on, late.own.result, late.error], [null, 'not done', true]);
    assert.equal(orders(), 0);
  }
  // Once it has read the answer, it goes on with one call.
  assert.equal((await tool.call('do_step', { step: 'type: { into: Voucher, text: A1 }' })).own.result, 'done');
  assert.equal((await tool.call('do_step', order)).own.result, 'done');
  assert.deepEqual([(await tool.call('do_step', { step: 'expect: { visible: Thank you }' })).own.draftSteps, orders()], [4, 1]);
  assert.equal((await tool.call('save_test', { file: 'tests/order.yaml', name: 'Order' })).own.saved, true);
  assert.equal((await p.file('tests/order.yaml')).match(/Order now/g)?.length, 1);
}));

test('It is not done either if it only arrives after the answer, and a value from an older answer does not help', () => shop(async ({ orders, bare }) => {
  const first = await bare('do_step', { step: 'tap: Nothing like this' });
  const late = await bare('do_step', order);
  assert.deepEqual([late.own.result, orders()], ['not done', 0]);
  assert.deepEqual([(await bare('look', {})).own.failure, (await bare('check_setup', {})).own.failure], [late.own.failure, late.own.failure]);
  const again = await bare('do_step', { step: 'tap: Nothing like this', failure: late.own.failure });
  assert.equal(new Set([first, late, again].map((r) => r.own.failure)).size, 3);
  for (const old of [first, late]) assert.deepEqual([(await bare('do_step', { ...order, failure: old.own.failure })).own.result, orders()], ['not done', 0]);
  const last = await bare('replace_steps', { from: 2, steps: '- tap: Order now' });
  assert.deepEqual([last.own.result, orders()], ['not done', 0]);
  assert.deepEqual([(await bare('do_step', { ...order, failure: last.own.failure })).own.result, orders()], ['done', 1]);
  assert.deepEqual([(await bare('look', {})).own.failure, (await bare('do_step', order)).own.result], [undefined, 'done']);
}));

test('Of two steps that were sent together, the second one is not done if only that one has the value', () => shop(async ({ orders, bare }) => {
  const { failure } = (await bare('do_step', { step: 'type: { into: Voucher number, text: A1 }' })).own;
  const [type, tap] = await Promise.all([bare('do_step', { step: 'type: { into: Voucher, text: A1 }' }), bare('do_step', { ...order, failure })]);
  assert.deepEqual([type.own.result, tap.own.result, orders()], ['not done', 'not done', 0]);
  // With the value in the first one, both are done.
  const both = await Promise.all([bare('do_step', { step: 'type: { into: Voucher, text: A1 }', failure: tap.own.failure }), bare('do_step', order)]);
  assert.deepEqual([both.map((r) => r.own.result), orders()], [['done', 'done'], 1]);
}));

test('Opening the app again does not let a step go on that was sent before the answer', () => shop(async ({ orders, bare }) => {
  const [check, open, tap] = await Promise.all([bare('do_step', { step: 'expect: { visible: Total for three }' }), bare('open_app', { app: 'shop' }), bare('do_step', order)]);
  assert.deepEqual([check.own.result, open.own.result, tap.own.result, orders()], ['failed', 'opened', 'not done', 0]);
  // Who has read it gives the value to open_app and goes on from there.
  const again = await Promise.all([bare('open_app', { app: 'shop', failure: tap.own.failure }), bare('do_step', order)]);
  assert.deepEqual([again.map((r) => [r.own.result, r.own.failure]), orders()], [[['opened', undefined], ['done', undefined]], 1]);
}));

test('Nothing goes on after a step that was canceled, whether it had begun or not', () => shop(async ({ tool, orders, bare }) => {
  const cancel = async (steps: Record<string, unknown>[], which: number) => {
    const stop = new AbortController();
    const all = steps.map((a, i) => tool.client.callTool({ name: 'app' in a ? 'open_app' : 'do_step', arguments: a }, i === which ? { signal: stop.signal } : {}).then(read, () => undefined));
    await new Promise((done) => { setTimeout(done, 300); });
    stop.abort();
    return Promise.all(all);
  };
  // The first line is done, the second one waits, and the last one is never begun.
  const [, begun] = await cancel([{ step: '- type: { into: Voucher, text: A1 }\n- expect: { visible: Never }\n- type: { into: Voucher, text: B2 }' }, order], 0);
  assert.deepEqual([begun!.own.result, orders()], ['not done', 0], begun!.text);
  const { failure } = (await bare('look', {})).own;
  assert.match(failure, /^f/);
  const [wait, , waiting] = await cancel([{ step: 'expect: { visible: Never }', failure }, { app: 'admin' }, order], 1);
  assert.deepEqual([wait!.own.result, waiting!.own.result, orders()], ['failed', 'not done', 0]);
  // The one that is canceled waits behind one that works.
  const [fine, , after] = await cancel([{ step: '- tap: Prepare\n- expect: { visible: Ready }', failure: waiting!.own.failure }, { app: 'admin' }, order], 1);
  assert.deepEqual([fine!.own.result, after!.own.result, orders()], ['done', 'not done', 0]);
}));

test('A test is not saved together with a check that has failed', () => shop(async ({ tool, p }) => {
  await tool.call('do_step', order);
  await tool.call('do_step', { step: 'expect: { visible: Thank you }' });
  const [check, save] = await Promise.all([tool.call('do_step', { step: 'expect: { visible: Total for three }' }), tool.call('save_test', { file: 'tests/order.yaml', name: 'Order' })]);
  assert.deepEqual([check.own.result, save.own.result], ['failed', 'not done']);
  await assert.rejects(access(p.path('tests/order.yaml')));
  assert.equal((await tool.call('save_test', { file: 'tests/order.yaml', name: 'Order' })).own.saved, true);
}));

test('If another app could not be opened, or a call was written wrong, the next step is not done in the app that is still open', () => shop(async ({ tool, orders }) => {
  const [other, tap] = await Promise.all([tool.call('open_app', { app: 'admin' }), tool.call('do_step', order)]);
  assert.deepEqual([other.own.result, tap.own.result, orders()], ['refused', 'not done', 0]);
  await tool.call('open_app', { app: 'shop' });
  const [wrong, next] = await Promise.all([tool.client.callTool({ name: 'do_step', arguments: { steps: 'type: { into: Voucher, text: A1 }' } }).then(read, (e: Error) => e), tool.call('do_step', order)]);
  assert.ok(wrong instanceof Error || wrong.error);
  assert.deepEqual([next.own.result, orders()], ['not done', 0]);
  assert.deepEqual([(await tool.call('do_step', order)).own.result, orders()], ['done', 1]);
}));

test('Steps that were sent together and all work are done one after the other', () => shop(async ({ tool, orders }) => {
  const all = await Promise.all([{ step: 'type: { into: Voucher, text: A1 }' }, order, { step: 'expect: { visible: Thank you }' }].map((s) => tool.call('do_step', s)));
  assert.deepEqual([all.map((r) => [r.own.result, r.own.draftSteps, r.own.failure]), orders()], [[['done', 2, undefined], ['done', 3, undefined], ['done', 4, undefined]], 1]);
}));
