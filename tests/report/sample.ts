import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Step } from '../../src/core/flow.ts';
import type { RunResult, StepResult } from '../../src/core/run.ts';
import type { Ran, Run } from '../../src/report/data.ts';

export const CWD = join(tmpdir(), 'somewhere', 'project');
/** A PNG of the given size, as far as its first bytes tell. */
export const png = (width: number, height: number): Uint8Array => { const b = Buffer.alloc(24); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); return b; };
/** Hides the given values, the way the engine does. */
export const hides = (...secrets: string[]) => (s: string) => secrets.reduce((text, one) => text.replaceAll(one, '(hidden value)'), s);

/** A test with the given steps. The last of the results may have failed. */
export function ran(name: string, titles: string[], results: Partial<StepResult>[] = titles.map(() => ({})), more: Partial<RunResult> = {}, over: Partial<Ran> = {}): Ran {
  const file = over.file ?? join(CWD, 'tests', `${name}.yaml`), steps = titles.map((title, i): Step => ({ title, file, line: i + 4, run: async () => {} }));
  const done = results.map((r, i): StepResult => ({ title: titles[i]!, file, line: i + 4, at: 1_000 * i, ms: 500, ...r }));
  return { name, file, app: 'shop', address: 'http://localhost:3000/', platform: 'web', steps, result: { name, status: done.some((s) => s.error !== undefined) ? 'failed' : 'passed', steps: done, flaws: [], notes: [], tasks: [], watchedMs: 0, againMs: 0, events: [], refused: [], dialogs: [], redact: (s) => s, ...more }, ...over };
}
export const run = (all: Ran[], over: Partial<Run> = {}): Run => ({ started: new Date(2026, 11, 24, 7, 5), ms: 12_300, version: '0.1.0', ran: all, skipped: [], cwd: CWD, root: CWD, options: ['--platform', 'web'], ...over });

/** What the engine says when a button has another name. */
export const renamed: Partial<StepResult> = {
  error: 'Tap text="Pay": the element is not on the screen. Looking for: text="Pay"\n  Similar elements:\n    - button id="pay-7" name="Pay later" (438,500 404x44)\n  Waited 10.0s (the element is not on the screen 10.0s)',
  stop: { why: 'app', condition: 'exists', detail: 'Looking for: text="Pay"\n  Similar elements:\n    - button id="pay-7" name="Pay later" (438,500 404x44)' },
};
