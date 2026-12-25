import { homedir, release } from 'node:os';
import { dirname, isAbsolute, parse, relative } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { RUN } from '../brand.ts';
import type { Step } from '../core/flow.ts';
import type { RunEvent, RunResult, Stop } from '../core/run.ts';
import { isShort, looksSecret } from '../core/secrets.ts';
import type { DeviceEvent, Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { screenOf, type ScreenEntry } from './screen.ts';
import { fact, join, MARKS, Words } from './words.ts';

/** What main.ts knows about one test after it has run. address: where the app is, or its package name. */
export interface Ran { name: string; file: string; app: string; address?: string; platform: Platform; steps: Step[]; result: RunResult }
export interface Run {
  started: Date; ms: number; version: string;
  ran: Ran[];
  /** Files that could not be run at all, and why. */
  skipped: { file: string; error: string }[];
  /** The folder the command was typed in, and the one with the config file. */
  cwd: string; root: string;
  /** The options to repeat when running again. */
  options: string[];
}

/** healed: passed after finding a changed element again. Nothing sets it yet. */
export type Status = 'failed' | 'healed' | 'blocked' | 'skipped' | 'passed';
/** Whose problem a failure looks like. Nothing sets it yet, and it must not be shown before something does. */
export type Cause = 'app' | 'test' | 'environment' | 'unclear';
export interface StepEntry {
  title: string; status: 'passed' | 'healed' | 'failed' | 'not-run'; ms?: number; file?: string; line?: number;
  /** What it typed: the name of the environment variable, or the text. Only for steps that finished, since only then we know whether the field is one for passwords. */
  typed?: { env: string } | { text: string };
  /** What the field that it typed into is called on the screen. */
  into?: string;
  /** The windows that were closed on the way, because the config file says so or because the test left a page. */
  closed?: string[];
  /** What else there is to say about it, although nothing is wrong. */
  remark?: string;
}
/** times: how often the same thing was reported. step: the number of the step that was running. late: after the last action of the test. usual: a test that passed has it too. away: the request went to a server that is not the app's own. */
export interface EventEntry { source: DeviceEvent['source']; message: string; times: number; step?: number; status?: number; unanswered?: boolean; page?: boolean; thrown?: boolean; late?: boolean; usual?: boolean; away?: boolean }
export interface Picture { data: string; width: number; height: number }
export interface TestEntry {
  name: string; status: Status; cause?: Cause;
  file: string; app?: string; address?: string; platform?: Platform;
  /** The address with what the test opened the app with. */
  opened?: string;
  ms: number; steps: StepEntry[];
  /** An AI tool has run it, and because of that some text of the app is left out. */
  leftOut?: true;
  /** The number of the step that failed. Missing if all steps finished. */
  stopped?: number; stop?: Stop; error?: string;
  /** All that came up after the last tap, if the error only has a part of it. The engine has cut it already. What matters may be at its end. */
  allNews?: string;
  /** Where a file that could not be run is wrong. It may be in another file that it uses. */
  at?: { file: string; line: number };
  /** Written in TypeScript, where the tool does not see the single steps. */
  code: boolean;
  flaws: string[]; notes: string[]; /** What is left to do about it, although it has passed. */ todo?: 'app' | 'test'; events: EventEntry[]; /** How many more kinds of events there were. */ moreEvents: number;
  /** Requests that the server turned down. */
  refused: EventEntry[];
  /** The last window that came up after the last action, if the test has no step for it. */
  dialog?: { words: string };
  /** The last element that was tapped, as the engine writes it. */
  tapped?: string;
  /** How many tests that passed typed the same values, because they use the same steps of the same file. */
  sameValues: number;
  /** The step before the failure that typed the very text which is missing now, and the environment variable it came from. */
  typedHere?: { step: number; env?: string };
  screen?: ScreenEntry;
  picture?: Picture;
}
export interface Report { started: Date; ms: number; version: string; system: string; tests: TestEntry[]; options: string[] }

/** A page can write the same error thousands of times, and one error can be as long as a file. */
const MOST_EVENTS = 20, LONGEST = 4_000;

/** Hides the secrets of all tests in this run. A value that was only typed in the last test may already have been on the screen in the first one. */
export function hiding(ran: Ran[]): (s: string) => string {
  // Each test also knows the secrets of the ones before it on the same platform.
  const all = [...new Map(ran.map((r) => [r.platform, r.result])).values()], { hidden } = say();
  // What is hidden already is left alone, or the password "value" would be found in "(hidden value)".
  return (s) => all.reduce((text, r) => text.split(hidden).map((part) => r.redact(part)).join(hidden), s);
}

const WINDOWS = process.platform === 'win32', SLASH = '(?:[\\\\/]+|%5C|%2F)';
/** Finds a folder in a text in every way that it may be written: with / or \, with each \ doubled as in JSON, as the address of a file, percent-encoded, and the way Git Bash writes it. */
export function folder(dir: string, end: string): RegExp {
  const { root } = parse(dir);
  if (dir === root) return /(?!)/g;
  const exact = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  const parts = dir.slice(root.length).split(/[\\/]+/).filter(Boolean).map((p) => `(?:${[...new Set([p, encodeURI(p), encodeURIComponent(p)])].map(exact).join('|')})`);
  const drive = /^([a-z]):/i.exec(root)?.[1], start = drive ? `(?:file:\\/*)?(?:${drive}(?::|%3A)|\\/(?:mnt\\/|cygdrive\\/)?${drive}(?=\\/))` : `(?:file:\\/*(?=\\/))?${root.startsWith('\\\\') ? `${SLASH}${exact(root.replace(/^\\+|\\+$/g, '')).replaceAll('\\\\', SLASH)}` : ''}`;
  return new RegExp(`(?<![\\p{L}\\p{N}_.-])${start}${SLASH}${parts.join(SLASH)}${end}`, WINDOWS ? 'giu' : 'gu');
}

export function collect(run: Run, redact: (s: string) => string): Report {
  const roots = [...new Set([run.cwd, run.root])].filter((dir) => dirname(dir) !== dir).sort((a, b) => b.length - a.length).map((dir) => folder(dir, SLASH)), home = folder(homedir(), '(?![\\p{L}\\p{N}_-])');
  /** Whoever gets the file does not need to know the name of the user, which is part of most paths. */
  const near = (s: string) => roots.reduce((t, dir) => t.replace(dir, ''), s).replace(home, '~');
  const tidy = (s: string) => stripVTControlCharacters(s).replace(/\r\n?/g, '\n').replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffe\uffff]/g, '').replace(MARKS, '').toWellFormed();
  const whole = (s: string) => near(redact(tidy(s))), text = (s: string) => {
    const all = whole(s);
    return all.length > LONGEST ? `${all.slice(0, LONGEST).toWellFormed()}…` : all;
  };
  /** The name of a file is never a secret. With one part of it hidden, nobody could find the file. */
  const place = (file: string) => { const path = relative(run.cwd, file); return near(tidy(isAbsolute(path) ? file : path)).replaceAll('\\', '/'); };
  const usual = new Set(run.ran.filter((r) => r.result.status === 'passed').flatMap((r) => [...r.result.events.map((e) => e.message), ...r.result.silent ?? []].map(text)));
  const entry = ({ name, file, app, address, platform, steps, result }: Ran): TestEntry => {
    const found = result.steps.findIndex((s) => s.error !== undefined), stopped = found < 0 ? undefined : found + 1, failed = result.steps[found];
    const told = (all: RunEvent[]) => {
      const events = new Map<string, EventEntry>();
      for (const e of all) {
        const step = result.steps.findLastIndex((s) => s.at <= e.at) + 1 || undefined, message = text(e.message), key = `${e.source} ${message}`, old = events.get(key);
        if (!old) events.set(key, { source: e.source, message, times: 1, step, ...(e.status !== undefined && { status: e.status }), ...(e.unanswered && { unanswered: true }), ...(e.page && { page: true }), ...(e.thrown && { thrown: true }), ...(e.late && { late: true }), ...(usual.has(message) && result.status !== 'passed' && { usual: true }), ...(address !== undefined && elsewhere(address, e.message) && { away: true }) });
        // The one after the last action is the one that matters for the failure.
        else { old.times++; if (e.late && !old.late) Object.assign(old, { late: true, step }); }
      }
      return [...events.values()];
    };
    const events = told(result.events), refused = told(result.refused), dialog = result.dialogs.findLast((d) => d.late && !d.usual);
    const { step: titles } = say(), title = steps[found]?.title, by = found < 0 ? -1 : steps.slice(0, found).findLastIndex((s) => { const v = s.secret ?? (s.typed && 'text' in s.typed ? s.typed.text : undefined); return v !== undefined && [titles.check(v, ''), titles.tap(v), titles.scrollTo(v)].includes(title!); });
    const typed = found < 0 ? undefined : steps.slice(0, found).findLast((s) => s.typed && s.file && s.line);
    return {
      name: name === file ? place(file) : text(name), status: result.status, file: place(file), app: text(app), address: address && text(bare(address)), opened: address && text(opened(address, result.params ?? {})), platform,
      ms: result.steps.reduce((sum, s) => sum + s.ms, 0), code: steps.some((s) => s.code),
      // The result only has the steps that were started, and their titles may show what was typed. The test has all of them.
      steps: steps.map((s, i): StepEntry => {
        const r = result.steps[i], typed = r && r.error === undefined ? s.typed : undefined;
        return { title: text(s.title), status: !r ? 'not-run' : r.error === undefined ? 'passed' : 'failed', ms: r?.ms, file: s.file && place(s.file), line: s.line, ...(r?.closed && { closed: r.closed.map(text) }), ...(r?.remark && { remark: r.remark }), ...(typed && { typed: 'env' in typed ? typed : { text: text(s.secret === undefined ? typed.text : say().hidden) } }), ...(typed && r?.into && { into: text(r.into) }) };
      }),
      stopped, stop: failed?.stop && { ...failed.stop, detail: failed.stop.detail && text(failed.stop.detail) }, error: failed?.error && text(failed.error), ...(failed?.allNews && { allNews: whole(failed.allNews) }),
      flaws: result.flaws.map(text), notes: result.notes.map(text), ...(result.status === 'passed' && { todo: (['app', 'test'] as const).find((f) => result.tasks.some((t) => t.for === f && t.note !== undefined)) }), events: events.slice(0, MOST_EVENTS), moreEvents: Math.max(0, events.length - MOST_EVENTS), refused: refused.slice(0, MOST_EVENTS),
      dialog: dialog && { words: text(dialog.dialog!) }, tapped: result.tapped && text(result.tapped),
      sameValues: typed ? run.ran.filter((r) => r.result.status === 'passed' && r.app === app && r.platform === platform && r.steps.some((s) => s.typed && s.file === typed.file && s.line === typed.line)).length : 0,
      ...(by >= 0 && { typedHere: { step: by + 1, ...(steps[by]!.typed && 'env' in steps[by]!.typed && { env: steps[by]!.typed.env }) } }),
      screen: result.screen && screenOf(result.screen, text),
      picture: result.picture && pictureOf(result.picture),
      ...(result.forAi && [failed?.error, failed?.allNews, ...result.flaws, ...result.notes, ...result.dialogs.map((d) => d.dialog), ...result.steps.flatMap((s) => s.closed ?? [])].some((s) => s !== undefined && isShort(s)) && { leftOut: true as const }),
    };
  };
  const skipped = run.skipped.map(({ file, error }): TestEntry => {
    const [, path, line, why] = /^(.+?\.\w+):(\d+): ([\s\S]*)$/.exec(error) ?? [];
    return { name: place(file), status: 'skipped', file: place(file), ms: 0, steps: [], error: text(why ?? error), at: path === undefined ? undefined : { file: place(path), line: Number(line) }, code: false, flaws: [], notes: [], events: [], moreEvents: 0, refused: [], sameValues: 0 };
  });
  const order: Status[] = ['failed', 'blocked', 'skipped', 'healed', 'passed'], 
    /** Among the tests that passed, the ones with something to read come first. */
    shown = (t: TestEntry) => (t.status !== 'passed' ? 0 : t.todo === 'app' ? 3 : t.todo === 'test' ? 2 : Number(t.notes.length + t.events.length > 0));
  return {
    started: run.started, ms: run.ms, version: run.version, system: `Node.js ${process.versions.node}, ${process.platform} ${release()}`,
    tests: [...run.ran.map(entry), ...skipped].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || shown(b) - shown(a)),
    options: run.options.map(tidy),
  };
}

/** Below names like co.kr and com.au anyone can have a name of their own. */
const SHARED = /^(?:com?|net?|org?|gov?|go|edu?|ac|re|pe|ltd|plc)$/, NUMBERS = /^[\d.]+$|^\[/, HERE = /^(?:localhost|127\.[\d.]+|\[::1\])$/;
/** Whether an event is about a request to another server than those of the app, as far as the names tell. api.shop.com belongs to www.shop.com, and whatever runs on this computer belongs together. */
export function elsewhere(app: string, message: string): boolean {
  const to = /^[A-Z]+ (\S+): /.exec(message)?.[1];
  if (to === undefined || !URL.canParse(to) || !/^https?:/i.test(app) || !URL.canParse(app)) return false;
  const a = new URL(app).hostname, b = new URL(to).hostname;
  if (a === b || (HERE.test(a) && HERE.test(b))) return false;
  if (NUMBERS.test(a) || NUMBERS.test(b)) return true;
  const [x, y] = [a.split('.').reverse(), b.split('.').reverse()], least = Math.min(x.length, y.length), other = x.findIndex((part, i) => part !== y[i]), same = other < 0 ? least : Math.min(other, least);
  return same < least && same < (x[0]!.length === 2 && SHARED.test(x[1]!) ? 3 : 2);
}

/** The address may hold a password or a token. */
function bare(address: string): string {
  if (!URL.canParse(address)) return address;
  const url = new URL(address);
  url.username = url.password = url.search = url.hash = '';
  return url.href;
}
/** With what the test added to it, written so that people can read it. What was in the config file is only named, since it may be a token. */
function opened(address: string, params: Record<string, string>): string {
  if (!URL.canParse(address)) return address;
  const { hidden } = say(), all = new Map<string, string>(), code = (s: string) => s.replace(/[\s&#+%=]/g, encodeURIComponent);
  for (const k of new URL(address).searchParams.keys()) all.set(k, hidden);
  for (const [k, v] of Object.entries(params)) all.set(k, looksSecret(k) || v === hidden ? hidden : code(v));
  return `${bare(address)}${all.size ? '?' : ''}${[...all].map(([k, v]) => `${code(k)}=${v}`).join('&')}`;
}

/** The size of a PNG is in its first bytes. Without it there is no picture. */
function pictureOf(png: Uint8Array): Picture | undefined {
  const b = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return undefined;
  return { data: b.toString('base64'), width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

/** The command that runs these tests again. Paths are written with /, which works in every terminal. timeout: a longer limit to try. */
export function again(report: Report, tests: TestEntry[], timeout?: number): Words {
  const quote = (s: string) => (/^[\p{L}\p{N}_./:@,=~+-]+$/u.test(s) ? s : /[$`"!]/.test(s) ? `'${s}'` : `"${s}"`), { options } = report, at = options.indexOf('--timeout');
  const all = timeout === undefined ? options : [...(at < 0 ? options : options.toSpliced(at, 2)), '--timeout', String(timeout)];
  return join([new Words(`${RUN} test`), ...[...new Set(tests.map((t) => t.file)), ...all].map((s) => fact(quote(s)))], ' ');
}
