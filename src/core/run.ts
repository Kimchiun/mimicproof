import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { say } from '../i18n/index.ts';
import { App, isKnown } from './engine.ts';
import { NotTested, ToolError, UsageError } from './errors.ts';
import type { AppTarget, DeviceEvent, Driver } from './types.ts';
import type { Step } from './flow.ts';

export interface StepResult { title: string; /** The file and line where the step is written. */ file?: string; line?: number; ms: number; error?: string }
export interface RunResult { name: string; /** blocked: the app could not be checked because of the environment, the test file or the tool. */ status: 'passed' | 'failed' | 'blocked'; steps: StepResult[]; /** Every step finished, but these are reasons why it cannot be called a pass. */ flaws: string[]; notes: string[]; /** Time spent watching after the checks already held. */ watchedMs: number; /** Time spent waiting before tapping the same button again. */ againMs: number; events: DeviceEvent[]; screenshot?: string }
export interface RunOptions { timeoutMs: number; outDir: string; onStep?(s: StepResult): void }

/** After the tool stops, how long to wait for news that the page has crashed. */
const CRASH_MS = 100;
/** The call stack of a tool error is of no use to the user. Only the first line is shown. */
const words = (e: unknown) => (e instanceof ToolError ? e.message.split('\n')[0]! : isKnown(e) ? (e as Error).message : e instanceof Error ? `${e.name}: ${e.message}` : String(e));

export async function runSteps(name: string, steps: Step[], target: AppTarget, driver: Driver, options: RunOptions): Promise<RunResult> {
  const app = new App(driver, target, options.timeoutMs), firstEvent = driver.events().length;
  const result: RunResult = { name, status: 'passed', steps: [], flaws: [], notes: [], watchedMs: 0, againMs: 0, events: [] }, m = say().run;
  // Nobody handles the failure of a step without await. If it is not handled here, the program stops after printing a pass.
  const lost: unknown[] = [], hear = (e: unknown) => { lost.push(e); };
  process.on('unhandledRejection', hear);
  const shot = join(options.outDir, `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${driver.platform}.png`);
  await rm(shot, { force: true }); // Keep the last run's failure picture from looking like the result of this one.
  /** A typing step that did not get all of its text in. Whether it worked depends on the field's value being checked next, so its result is held back until then. */
  let owing: { step: StepResult; error: Error } | undefined;
  const held: StepResult[] = [], show = () => { for (const r of held.splice(0)) options.onStep?.(r); };
  for (const [i, s] of steps.entries()) {
    app.detail = undefined;
    const t = performance.now(), r: StepResult = { title: s.title, file: s.file, line: s.line, ms: 0 };
    let caught: unknown;
    try {
      await s.run(app);
      const left = app.unawaited();
      if (left) throw new UsageError(say().engine.notAwaited(left));
      if (s.code) await new Promise(setImmediate); // Unhandled failures are reported a little later.
      if (lost.length) throw new UsageError(m.lostPromise(words(lost[0])));
    } catch (e) {
      caught = e;
      const broken = e instanceof ToolError || (!s.code && !isKnown(e));
      r.error = app.redact(broken ? m.toolError(words(e)) : isKnown(e) ? (e as Error).message : words(e));
      // If the app reported an error first or the page crashed, the app may be what stopped the tool.
      if (broken) await new Promise((done) => setTimeout(done, CRASH_MS));
      const upset = broken && driver.events().slice(firstEvent).some((e) => e.level === 'error');
      result.status = e instanceof NotTested || (broken && !upset) ? 'blocked' : 'failed';
    }
    r.title = app.redact(app.detail === undefined ? s.title : `${s.title} ← ${app.detail}`);
    r.ms = Math.round(performance.now() - t);
    const { short } = app;
    if (owing && caught === owing.error) owing.step.error = r.error; // This step never started. It was the typing step before it that failed.
    else { result.steps.push(r); held.push(r); }
    if (r.error === undefined && short && !s.code) {
      if (owing?.error !== short.error) owing = { step: r, error: short.error };
      if (i < steps.length - 1) continue;
      owing.step.error = app.redact(short.error.message);
      result.status = 'failed';
      app.short = undefined;
    }
    show();
    if (result.status === 'passed') continue;
    const png = await app.screenshot().catch((e: Error) => { app.notes.push(say().run.noScreenshot(e.message.split('\n')[0]!)); return undefined; });
    if (png) {
      await mkdir(options.outDir, { recursive: true });
      await writeFile(result.screenshot = shot, png);
    }
    break;
  }
  process.off('unhandledRejection', hear);
  app.finish();
  // Something that could not be confirmed is not a pass.
  if (result.status === 'passed' && !app.checks) app.flaws.push(m.noChecks);
  else if (result.status === 'passed' && !app.proven) app.flaws.push(m.unproven(app.notes[0] ?? ''));
  result.flaws = [...new Set(app.flaws.map((f) => app.redact(f)))];
  if (result.status === 'passed' && result.flaws.length) result.status = 'failed';
  result.watchedMs = Math.round(app.watchedMs);
  result.againMs = Math.round(app.againMs);
  const events = driver.events().slice(firstEvent).map((e) => ({ ...e, message: app.redact(e.message) }));
  result.events = events.filter((e) => e.level === 'error');
  result.notes = [...new Set([...app.notes.map((n) => app.redact(n)), ...events.filter((e) => e.level === 'info').map((e) => e.message)])];
  return result;
}
