import { relative } from 'node:path';
import { LineCounter, isMap, isSeq, parseDocument } from 'yaml';
import { allowed, forPeople, plainAddress, startedByAi, within } from '../ai/scope.ts';
import { watch } from '../ai/watch.ts';
import { holdsValue } from '../core/written.ts';
import type { Config } from '../core/config.ts';
import { App, StepFailure, answering } from '../core/engine.ts';
import { Asked, EnvironmentError, NotTested, OpenFailure, ToolError, UsageError } from '../core/errors.ts';
import type { Step } from '../core/flow.ts';
import { closest } from '../core/similar.ts';
import type { Driver, Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { CodeFlow } from '../index.ts';
import { print, has, type View } from './print.ts';
import { readScreen } from './screen.ts';

/** How many questions of an app, one after another, are answered with "Cancel" before its screen is read. */
const MOST_QUESTIONS = 5;

export interface LookOptions {
  /** Where the app has to run, if it was given. */
  asked?: Platform[]; platforms: Platform[]; timeoutMs: number;
  flow?: string; steps?: number; find?: string; all?: boolean; json?: boolean;
  /** Reads a test file. With part, only the steps that are left in the text it returns, and without asking for the name of an app. */
  load(file: string, part: (source: string) => string): Promise<CodeFlow[]>;
  start(platform: Platform): Driver;
}

/** The app that was asked for, and where it runs. */
export function placeOf(config: Config, name: string, asked: Platform[] | undefined, platforms: Platform[]): { platform: Platform; address: string } {
  const app = Object.hasOwn(config.apps, name) ? config.apps[name] : undefined, m = say(), names = Object.keys(config.apps);
  if (!app) throw new Error(m.look.noApp(name, closest(name, names) ?? '', names.join(', '), config.path));
  const on = (asked ?? platforms).filter((p) => app[p]);
  if (!on.length) throw new Error(m.cli.noPlatform(name, (asked ?? platforms)[0]!, config.path));
  if (on.length > 1) throw new Error(m.cli.choosePlatform(name, on.join(', '), on[0]!, config.path));
  return { platform: on[0]!, address: (on[0] === 'web' ? app.web?.url : on[0] === 'android' ? app.android?.package : app.ios?.bundleId) ?? '' };
}

/** Leaves only the first steps of a test file, as they are counted in the file. A use counts as one. Whatever comes after them does not have to be finished yet. */
export function firstSteps(source: string, n: number): string {
  const lines = new LineCounter(), doc = parseDocument(source, { lineCounter: lines, prettyErrors: false }), steps = isMap(doc.contents) ? doc.contents.get('steps', true) : undefined;
  const next = isSeq(steps) && !steps.flow ? (steps.items[n] as { range?: [number, number, number] | null } | undefined)?.range : undefined;
  if (!next) return source;
  const all = source.split('\n');
  let line = lines.linePos(next[0]).line - 1;
  while (line > 0 && !/^\s*-(\s|$)/.test(all[line]!)) line--;
  return all.slice(0, line).join('\n');
}

interface Stop { step: Step; error: unknown }
/** Does the steps one after another. Returns where they stopped, if they did. */
export async function walk(app: App, steps: Step[]): Promise<Stop | undefined> {
  /** A typing step that did not get all of its text in. The app only counts as stopped if the next step does not check that. */
  let owing: Stop | undefined;
  for (const step of steps) {
    try {
      await step.run(app);
      const left = app.unawaited();
      if (left) throw new UsageError(say().engine.notAwaited(left));
    } catch (error) { return owing && owing.error === error ? owing : { step, error }; }
    if (!app.short) owing = undefined; else if (owing?.error !== app.short.error) owing = { step, error: app.short.error };
  }
  return owing;
}

/** Why the steps stopped. answer: the step that answers what the app asks. full: a person reads it. The message of the engine shows what is on the screen, so an AI tool only gets the condition. What is in a field is shown to nobody. */
function whyOf(error: unknown, app: App, title: string, full: boolean, typed: readonly string[], answer: string): string {
  const m = say(), short = error instanceof Asked ? m.look.asks(answer) : error instanceof StepFailure ? m.condition[error.condition] : error instanceof NotTested ? app.redact(error.message) : error instanceof ToolError ? m.look.toolStopped : m.look.ownCode;
  const message = app.redact(error instanceof Error ? error.message : String(error)), told = !full || typed.some((v) => message.includes(v) || message.includes(JSON.stringify(v).slice(1, -1)));
  return told ? (full ? `${app.redact(title)}: ${short}` : short) : message;
}

export async function look(config: Config, name: string, o: LookOptions): Promise<number> {
  const { platform, address } = placeOf(config, name, o.asked, o.platforms), m = say(), shown = plainAddress(address);
  const free = forPeople(), { scope, grant, moved } = await allowed(config, name, address);
  if (!free && scope === 'off') {
    const why = [m.ai.off(name), ...(moved === undefined ? [] : [m.ai.moved(plainAddress(moved))]), '', m.ai.turnOn(name), startedByAi() ? m.ai.ownWindow : m.ai.person].join('\n');
    if (o.json) console.log(JSON.stringify({ app: name, scope: 'off', message: why }, null, 2)); else console.error(why);
    return 2;
  }
  const sight = free ? 'all' : scope as 'names' | 'text';
  const { flow, steps: first } = o, found = flow === undefined ? [] : await o.load(flow, (source) => (first === undefined ? source : firstSteps(source, first)));
  if (flow !== undefined && found.length !== 1) throw new Error(found.length ? m.look.several(flow, found.length) : m.cli.noTests(flow));
  const test = found[0], steps = test?.steps ?? [];
  if (test?.app && test.app !== name) throw new Error(m.look.otherApp(flow!, test.app, name));

  // An app can move on to another site, such as one to sign in with. The user has only allowed this one.
  const w = watch(o.start(platform), address, () => false), { driver } = w;
  try {
    const app = new App(driver, config.apps[name]!, o.timeoutMs, undefined, steps.flatMap((s) => s.secret ?? []), !free);
    if (flow !== undefined && !o.json) console.log(`${m.look.running(flow)}\n`);
    // A file that other tests use, such as the login, does not open the app itself.
    if (!steps[0]?.code && steps[0]?.title !== m.step.open) await app.open({ reset: true });
    const stop = await walk(app, steps);
    if (stop && (stop.error instanceof EnvironmentError || stop.error instanceof OpenFailure)) throw stop.error;
    // Nobody knows which page has shown a message, so once the app was somewhere else, a program gets none. It does not get what was in a field either.
    const log = !free && (w.passed || !w.home()) ? [] : driver.events().flatMap((e) => (e.dialog === undefined || (!free && holdsValue(e.message, w.values)) ? [] : [app.redact(e.message)]));
    // The page can only be read once somebody has answered.
    const asking = app.driver.asks?.open(), askedHere = free || w.home();
    // The step only works with all of the words. If some of them have to stay here, there is only the one without any.
    const whole = asking !== undefined && sight !== 'names' && askedHere && app.redact(asking) === asking && (free || !holdsValue(asking, w.values)), answer = whole ? answering(asking) : '';
    // Some apps ask again after a "Cancel". One that never stops asking is not followed any further.
    for (let k = 0; k < MOST_QUESTIONS && app.driver.asks?.open() !== undefined; k++) await app.driver.asks.answer(false);
    // The driver of the app gives up after a while, since a frozen page never answers. What was in the fields before counts if they cannot be read now, or if they may have changed with the answer.
    const now = stop && await app.driver.snapshot().then((s) => s.nodes.flatMap((n) => (n.value && n.editable ? [n.value] : [])), () => undefined), typed = asking === undefined && now ? now : [...w.values];
    const stopped = stop && { at: stop.step.file && stop.step.line ? `${relative(process.cwd(), stop.step.file)}:${stop.step.line}` : flow!, why: whyOf(stop.error, app, stop.step.title, sight === 'all', typed, answer) };
    w.strayed = false;
    const screen = await readScreen(app).catch((e: Error) => { throw new Error(m.look.noScreen([stopped && `${m.look.stopped(stopped.at)}\n  ${stopped.why}`, sight === 'all' ? app.redact(e.message) : ''].filter(Boolean).join('\n'))); });
    const elsewhere = w.strayed || !w.home();
    if (elsewhere && !free) {
      // Why a step stopped may have something of that site in it.
      const why = [...(stopped ? [m.look.stopped(stopped.at)] : []), m.look.elsewhere].join('\n');
      if (o.json) console.log(JSON.stringify({ app: name, address: shown, scope, ...(stopped && { stopped: { at: stopped.at } }), message: m.look.elsewhere }, null, 2)); else console.error(why);
      return 2;
    }
    const view: View = {
      app: name, address: shown, scope: sight, ...(grant && sight !== 'all' && { since: grant.since }),
      ...(flow !== undefined && { after: { file: flow, ...(first !== undefined && { first }) } }), ...(stopped && { stopped }), ...(asking !== undefined && { asking: answer }), ...(sight !== 'names' && log.length && { dialogs: log }), ...(app.closed.length && { closed: app.closed.map((c) => app.redact(c)) }), ...(elsewhere && { elsewhere: w.origin() ?? '' }),
      ...(sight === 'all' ? screen : within(screen, sight)),
    };
    if (o.json) { const { items, ...rest } = view; console.log(JSON.stringify({ ...rest, total: items.length, items: o.find === undefined ? items : items.filter((i) => has(i, o.find!)) }, null, 2)); } else console.log(print(view, o));
    return stopped ? 1 : 0;
  } finally { await driver.close(); }
}
