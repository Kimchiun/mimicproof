import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import { SHOP, onPhone, phone } from './device.ts';

const p = phone(), file = fileURLToPath(new URL('../../examples/flows/order.yaml', import.meta.url));
/** The same file that the web uses. params are added to its first step. */
const order = (params?: string, timeoutMs = 10_000) => {
  const read = (path: string) => ({ file: path, source: readFileSync(path, 'utf8') }), { source } = read(file);
  const { name, steps } = parseFlow(params ? source.replace('{ reset: true }', `{ reset: true, params: { ${params} } }`) : source, { file, env: { SHOP_PASSWORD: 'shop-pass-1' }, include: (path, from) => read(resolve(dirname(from), path)) });
  return runSteps(name, steps, SHOP, p.driver, { timeoutMs, outDir: join(tmpdir(), 'mimicproof-android') });
};

onPhone('The example order passes without a note', async () => {
  const r = await order();
  assert.equal(r.status, 'passed', r.steps.at(-1)?.error);
  assert.deepEqual([r.flaws, r.notes, r.events], [[], [], []]);
});
for (const params of ['delay: "3000"', 'anim: "800"', 'delay: "2000", anim: "600"']) onPhone(`The example order passes with ${params}`, async () => { const r = await order(params); assert.equal(r.status, 'passed', r.steps.at(-1)?.error); });

/** Each bug, and the step at which it has to be found. */
const BUGS: Record<string, RegExp> = {
  'login-noop': /Products/, 'login-reject': /Products/, 'list-empty': /Banana/, 'list-missing': /Banana/, 'price-wrong': /price/,
  'order-disabled': /Order/, 'pay-missing': /Pay/, 'pay-later': /Pay/, 'veil-stuck': /Recipient/, crash: /complete/,
};
for (const [bug, at] of Object.entries(BUGS)) onPhone(`The example order fails with the bug ${bug}`, async () => {
  const r = await order(`bug: ${bug}`, 3_000);
  assert.equal(r.status, 'failed');
  assert.match(r.steps.at(-1)!.title, at, r.steps.at(-1)!.error);
  if (bug === 'crash') assert.match(r.events.map((e) => e.message).join(), /Payment module not found/);
});
