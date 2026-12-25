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

test('A check does not hold on the old page when the answer has brought a new one', async () => {
  // The name is gone after saving. The old page still has it for as long as the server takes, and it may be read just before the new page is there.
  let wait = 0;
  const page = (v: string) => `<!doctype html><title>Profile</title><h1>Profile</h1>${v}<form method=post action=/save><label>Phone <input name=v></label><button>Save</button></form>`;
  const app = await site((path, q, r) => { if (path !== '/save') return page('<p>Name: Kim</p>'); q.resume(); setTimeout(() => r.end(page('<p>Saved</p>')), wait); return undefined; });
  const steps = parseFlow('name: A\napp: a\nsteps:\n  - open: { reset: true }\n  - type: { into: Phone, text: "123" }\n  - tap: Save\n  - expect: { visible: "Name: Kim" }\n  - expect: { visible: Saved }\n', { file: 'a.yaml', env: {}, include: () => { throw new Error('none'); } }).steps;
  const d = new WebDriver(), outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')), all: string[] = [];
  try {
    for (wait of [200, 260, 300, 340, 400, 700, 200, 300, 400, 700]) { const r = await runSteps('A', steps, { web: { url: app.url } }, d, { timeoutMs: 500, outDir }); all.push(`${wait}: ${r.status} ${r.steps.findIndex((s) => s.error !== undefined)}`); }
  } finally { await d.close(); await app.close(); }
  assert.deepEqual(all, all.map((s) => `${s.split(':')[0]}: failed 3`));
});
