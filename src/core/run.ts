import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { say } from '../i18n/index.ts';
import { App, StepFailure, answering, isKnown, type Condition } from './engine.ts';
import { Asked, EnvironmentError, NotTested, OpenFailure, ToolError, UsageError } from './errors.ts';
import type { AppTarget, DeviceEvent, Driver, Snapshot, UiNode } from './types.ts';
import { staleNotes, type Task } from './advice.ts';
import type { Step } from './flow.ts';
import { REFUSED } from './traffic.ts';

/** What stopped a step. app: a condition was not met, open: the app did not open, code: the test's own code threw an error. The others kept the app from being checked. server: it answered that it is not there right now, with this status. detail: what was seen on the screen. */
export interface Stop { why: 'app' | 'open' | 'code' | 'server' | 'environment' | 'test' | 'tool'; condition?: Condition; detail?: string; status?: number }
/** late: it came after the last action of the test had begun. asCut: the message with a piece of a secret in it that is hidden in message. An AI tool gets neither, see withoutTorn. */
export interface RunEvent extends DeviceEvent { late: boolean; asCut?: string }
export interface StepResult { title: string; /** The file and line where the step is written. */ file?: string; line?: number; /** When it started. */ at: number; ms: number; error?: string; stop?: Stop; /** What the field is called on the screen, if it typed into one. */ into?: string; /** The windows that were closed on the way, because the config file says so or because the test left a page. */ closed?: string[]; /** What else there is to say about it, although nothing is wrong. */ remark?: string; /** All that came up after the last tap, if the error only has a part of it. */ allNews?: string }
export interface RunResult { name: string; /** An AI tool has started it, so some texts are left out. */ forAi?: true; /** blocked: the app could not be checked because of the environment, the test file or the tool. */ status: 'passed' | 'failed' | 'blocked'; steps: StepResult[]; /** Every step finished, but these are reasons why it cannot be called a pass. */ flaws: string[]; notes: string[]; /** What is left to do about some of the notes. */ tasks: Task[]; /** Time spent watching after the checks already held. */ watchedMs: number; /** Time spent waiting before tapping the same button again. */ againMs: number; /** Errors of the app. */ events: RunEvent[]; /** Requests that the server turned down. That may be right, as with a wrong password, so they are not errors. */ refused: RunEvent[]; /** The alert and confirm dialogs of the app. */ dialogs: RunEvent[]; /** What got no answer until the end of a test that passed, in the words that events has for it if the test failed. */ silent?: string[]; /** The last element that was tapped, as messages write it. */ tapped?: string; /** The screen at the failure, as it was last read. */ screen?: Snapshot; /** What the app was opened with last. */ params?: Record<string, string>; screenshot?: string; /** The same screenshot. A test with the same name may replace the file. */ picture?: Uint8Array; /** Hides the secrets used up to the end of this test. */ redact(s: string): string }
export interface RunOptions { timeoutMs: number; outDir: string; /** Values to hide besides those of this test, such as the ones that a later test will type. */ secrets?: readonly string[]; /** An AI tool gets the result, too. */ forAi?: boolean; /** The test file, if it is not on the disk yet. */ source?: string; /** blocked: the step has stopped, but not because of the app. */ onStep?(s: StepResult, blocked: boolean): void }

/** The server, or the one in front of it, says that the app is not there right now. */
const DOWN = new Set([502, 503, 504]);

/** After the tool stops, how long to wait for news that the page has crashed. */
const CRASH_MS = 100;
/** The call stack of a tool error is of no use to the user. Only the first line is shown. */
const words = (e: unknown) => (e instanceof ToolError ? e.message.split('\n')[0]! : isKnown(e) ? (e as Error).message : e instanceof Error ? `${e.name}: ${e.message}` : String(e));

const stopOf = (e: unknown, broken: boolean, redact: (s: string) => string): Stop =>
  e instanceof StepFailure ? { why: 'app', condition: e.condition, detail: redact(e.detail) }
  : { why: e instanceof OpenFailure ? 'open' : e instanceof EnvironmentError ? 'environment' : e instanceof NotTested ? 'test' : broken ? 'tool' : 'code' };

export async function runSteps(name: string, steps: Step[], target: AppTarget, driver: Driver, options: RunOptions): Promise<RunResult> {
  const app = new App(driver, target, options.timeoutMs, undefined, [...options.secrets ?? [], ...steps.flatMap((s) => s.secret ?? [])], options.forAi), firstEvent = driver.events().length;
  const result: RunResult = { name, status: 'passed', steps: [], flaws: [], notes: [], tasks: [], watchedMs: 0, againMs: 0, events: [], refused: [], dialogs: [], redact: (s) => app.redact(s), ...(options.forAi && { forAi: true as const }) }, m = say().run;
  // Nobody handles the failure of a step without await. If it is not handled here, the program stops after printing a pass.
  const lost: unknown[] = [], hear = (e: unknown) => { lost.push(e); };
  process.on('unhandledRejection', hear);
  const shot = join(options.outDir, `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${driver.platform}.png`);
  await rm(shot, { force: true }); // Keep the last run's failure picture from looking like the result of this one.
  /** A typing step that did not get all of its text in. Whether it worked depends on the field's value being checked next, so its result is held back until then. */
  let owing: { step: StepResult; error: Error } | undefined;
  const held: StepResult[] = [], show = () => { for (const r of held.splice(0)) options.onStep?.(r, r.error !== undefined && result.status === 'blocked'); };
  /** Notes why a step has stopped, and what that means for the test. */
  const stopped = async (r: StepResult, e: unknown, code?: boolean): Promise<void> => {
    const broken = e instanceof ToolError || (!code && !isKnown(e));
    r.error = app.tell(broken ? m.toolError(words(e)) : isKnown(e) ? (e as Error).message : words(e));
    r.stop = stopOf(e, broken, (s) => app.tell(s));
    // If the app reported an error first or the page crashed, the app may be what stopped the tool.
    if (broken) await new Promise((done) => setTimeout(done, CRASH_MS));
    const upset = broken && driver.events().slice(firstEvent).some((e) => e.level === 'error' && !REFUSED.has(e.status!));
    // A question that the test does not expect may be new in the app, so that is not only about the test.
    result.status = (e instanceof NotTested && !(e instanceof Asked)) || (broken && !upset) ? 'blocked' : 'failed';
    // The app has never opened, and its server says why. What this test expects of the app was not checked then. If the answer is empty, the browser shows a page of its own, so the first step fails already.
    const page = driver.opened?.() === false && (e instanceof StepFailure || e instanceof OpenFailure) ? driver.events().slice(firstEvent).findLast((e) => e.page) : undefined;
    if (page && DOWN.has(page.status!)) {
      result.status = 'blocked';
      r.error = `${app.redact(m.down(page.message))}\n${r.error}`;
      r.stop = { why: 'server', status: page.status };
    }
  };
  const picture = async (): Promise<void> => {
    // Nobody can take a picture of a page that waits for an answer.
    const png = driver.asks?.open() !== undefined ? undefined : await app.screenshot().catch((e: Error) => { app.notes.push(say().run.noScreenshot(e.message.split('\n')[0]!)); return undefined; });
    if (png) {
      await mkdir(options.outDir, { recursive: true });
      await writeFile(result.screenshot = shot, result.picture = png);
    }
  };
  for (const [i, s] of steps.entries()) {
    app.at = i;
    app.detail = app.into = app.remark = app.allNews = undefined;
    const t = performance.now(), r: StepResult = { title: s.title, file: s.file, line: s.line, at: Date.now(), ms: 0 };
    let caught: unknown;
    try {
      await s.run(app);
      const left = app.unawaited();
      if (left) throw new UsageError(say().engine.notAwaited(left));
      if (s.code) await new Promise(setImmediate); // Unhandled failures are reported a little later.
      if (lost.length) throw new UsageError(m.lostPromise(words(lost[0])));
    } catch (e) {
      caught = e;
      await stopped(r, e, s.code);
    }
    r.title = app.tell(app.detail === undefined ? s.title : `${s.title} ← ${app.detail}`);
    if (app.into !== undefined) r.into = app.tell(app.into);
    if (app.remark !== undefined) r.remark = app.remark;
    if (r.error !== undefined && app.allNews !== undefined) r.allNews = app.tell(app.allNews);
    r.ms = Math.round(performance.now() - t);
    if (app.closed.length) r.closed = app.closed.splice(0).map((c) => app.redact(c));
    const { short } = app;
    if (owing && caught === owing.error) Object.assign(owing.step, { error: r.error, stop: r.stop }); // This step never started. It was the typing step before it that failed.
    else { result.steps.push(r); held.push(r); }
    if (r.error === undefined && short && !s.code) {
      if (owing?.error !== short.error) owing = { step: r, error: short.error };
      if (i < steps.length - 1) continue;
      Object.assign(owing.step, { error: app.tell(short.error.message), stop: stopOf(short.error, false, (s) => app.tell(s)) });
      result.status = 'failed';
      app.short = undefined;
    }
    // A check that went on without the answer of the server may still fail at the end, and each step is told once.
    if (result.status === 'passed') { if (!app.unanswered) show(); continue; }
    show();
    await picture();
    break;
  }
  // Some checks went on without the answer of the server. If it changes what they have seen, that belongs to the step with the check, although the others after it were fine.
  if (result.status === 'passed' && app.unanswered) {
    app.allNews = undefined;
    const t = performance.now(), wrong = await app.answers().then(() => undefined, (e: unknown) => ({ e })), r = result.steps[app.at]!;
    if (wrong) {
      await stopped(r, wrong.e, steps[app.at]!.code);
      if (app.allNews !== undefined) r.allNews = app.tell(app.allNews);
    }
    r.ms += Math.round(performance.now() - t);
    show();
    if (wrong) await picture();
  }
  process.off('unhandledRejection', hear);
  const { acted, params } = app;
  const cleaned = (n: UiNode) => Object.fromEntries(Object.entries(n).map(([k, v]) => [k, typeof v === 'string' && k !== 'id' && k !== 'parent' ? app.redact(v) : v])) as unknown as UiNode;
  if (app['pressed'] !== undefined) result.tapped = app.redact(app['pressed']);
  if (result.status !== 'passed' && app.screen) result.screen = { ...app.screen, page: undefined, nodes: app.screen.nodes.map(cleaned), unfinished: app.screen.unfinished?.map((u) => app.redact(u)) };
  // It may be the very reason why the screen does not change. A step that waits for the answer itself says so already.
  const silent = [...new Map(app.silent().map((c) => [c.to, c])).values()].map((c): RunEvent => ({ source: 'network', level: 'error', message: app.redact(m.silent(c.to)), at: c.at, unanswered: true, late: true }));
  const asked = driver.asks?.open();
  if (asked !== undefined) {
    if (result.status === 'passed') app.flaws.push(m.leftAsking(asked, answering(asked)));
    // Otherwise the next test would find the page standing still.
    await driver.asks!.answer(false);
  }
  app.finish(result.status === 'failed');
  // If only the field was checked after saving, the last value has to be checked after opening the app again, too. No lines before it can do that.
  const idle = new Set(app.tasks.map((t) => t.deed)), left = app.stale.map((s) => ({ ...s, start: s.start && !(s.echoes !== undefined && idle.has(s.echoes)) }));
  const old = staleNotes(steps, left, (s) => app.tell(s), options.source === undefined ? undefined : () => options.source!);
  app.tasks.push(...old);
  app.notes.push(...old.flatMap((t) => t.note ?? []));
  // Something that could not be confirmed is not a pass.
  if (result.status === 'passed' && !app.checks) app.flaws.push(m.noChecks);
  else if (result.status === 'passed' && !app.proven) app.flaws.push(m.unproven(app.notes[0] ?? ''));
  result.flaws = [...new Set(app.flaws.map((f) => app.tell(f)))];
  if (result.status === 'passed' && result.flaws.length) result.status = 'failed';
  result.watchedMs = Math.round(app.watchedMs);
  result.againMs = Math.round(app.againMs);
  if (params) result.params = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, app.redact(v)]));
  const spoken = (e: DeviceEvent) => { if (e.level !== 'error' || e.source !== 'app') return { message: app.redact(e.message) }; const asCut = app.hideKnown(e.message), message = app.redactEvent(e); return { message, ...(message !== asCut && { asCut }) }; };
  const events = driver.events().slice(firstEvent).map((e, i): RunEvent => ({ ...e, ...spoken(e), ...(e.dialog !== undefined && { dialog: app.redact(e.dialog) }), late: firstEvent + i >= acted }));
  result.events = events.filter((e) => e.level === 'error' && !REFUSED.has(e.status!) && !(e.usual && result.status === 'passed'));
  if (result.status === 'passed') result.silent = silent.map((e) => e.message);
  else if (result.steps.at(-1)?.stop?.condition !== 'finished') result.events.push(...silent);
  result.refused = events.filter((e) => REFUSED.has(e.status!));
  result.dialogs = events.filter((e) => e.dialog !== undefined);
  const outdone = new Set(app.tasks.filter((t) => t.outdone === 'all' && !app.tasks.some((o) => o.note === t.note && o.outdone !== 'all')).map((t) => t.note));
  result.tasks = app.tasks.filter((t) => t.outdone !== 'all').map((t) => ({ ...t, ...(t.note !== undefined && { note: app.tell(t.note) }), ...(t.own !== undefined && { own: app.tell(t.own) }) }));
  result.notes = [...new Set([...app.notes.filter((n) => !outdone.has(n)).map((n) => app.tell(n)), ...events.filter((e) => e.level === 'info' && !e.usual).map((e) => e.message)])];
  return result;
}
