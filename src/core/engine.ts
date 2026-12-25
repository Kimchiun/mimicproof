import { say } from '../i18n/index.ts';
import { plain, reads } from './alike.ts';
import { added, aftermath, cameUp, cameWith, chunksOf, count, holder, inDialog, inRow, judge, linesOf, linesWith, newsIn, pastOf, replaced, sameLine, sameScreen, screenOf, stands, stays, textOf, tookPlace, turned, whereIn, type Came, type Count, type Past, type Screen } from './lines.ts';
import { Asked, NotTested, OpenFailure, ToolError, UsageError } from './errors.ts';
import { FIELDS, PRESSED, describe, byRow, describeNode, innermost, locate, lookalikes, piecesOf, rowName, says, sound, titleOf, wordsOf, type Selector } from './locate.ts';
import { rowsOf } from './rows.ts';
import { Search } from './search.ts';
import { dropRest, hideIn, hideTorn, spareFor, traces } from './secrets.ts';
import { callsAfter, listening } from './traffic.ts';
import { fateOf } from './taken.ts';
import { closerOf, type Popup } from './popups.ts';
import type { Inspection, DeviceEvent, Drawn, AppTarget, Call, Driver, Input, Key, OpenOptions, Option, Point, Rect, Snapshot, UiNode } from './types.ts';

/** Conditions to meet before an action, checked from top to bottom. */
export type Condition = 'exists' | 'unique' | 'visible' | 'in-view' | 'stable' | 'enabled' | 'editable' | 'listening' | 'receives-touch' | 'focused' | 'matches' | 'responding' | 'finished' | 'typed' | 'offered' | 'asked';

/** What is done to an element. The names match the ones in the message files. */
type Verb = 'tap' | 'longPress' | 'type' | 'clear' | 'choose' | 'scrollTo' | 'check';
const doing = (verb: Verb, sel: Selector) => say().engine[verb](describe(sel));
/** The same words as the step names in the results. */
const titled = (verb: Exclude<Verb, 'check' | 'choose'>, sel: Selector) => say().step[verb](titleOf(sel));

export class StepFailure extends Error {
  readonly condition: Condition;
  readonly detail: string;
  constructor(what: string, condition: Condition, detail: string, waited: Map<Condition, number>, totalMs: number) {
    const { condition: meaning, engine: m } = say(), seconds = (ms: number) => (ms / 1000).toFixed(1);
    const spent = [...waited].map(([c, ms]) => m.spent(meaning[c], seconds(ms))).join(', ');
    super(`${m.failure(what, meaning[condition], detail)}${spent && `\n  ${m.waited(seconds(totalMs), spent)}`}`);
    this.name = 'StepFailure';
    this.condition = condition;
    this.detail = detail;
  }
}

export interface Expectation {
  visible?: Selector;
  notVisible?: Selector;
  /** The ones below are used together with visible. */
  text?: string;
  value?: string;
  enabled?: boolean;
  checked?: boolean;
  count?: number;
}

/** A screen older than this is read again. */
const FRESH_MS = 50;
/** News that an answer has arrived can come later than the screen it changed. Wait at least this long before deciding that there is no news. */
const NEWS_MS = 1_000;
/** How many lines of a select box a message shows. */
const MOST_OPTIONS = 12;
/** When nothing is left that can wake the app, tap the same button again after this much quiet. */
const CALM_MS = 300;
/** If the screen only says something new, such as "Saved", and no number on it has changed, wait for this much quiet instead. The app may still be doing something that we do not know of. */
const SURE_MS = 2_000;
/** A number that changes by itself: a time of day, a countdown or a percentage. The Korean ones mean: second, minute, hour. */
const TICKING = /\d:\d\d|\d\s*(?:%|(?:s|secs?|seconds?|m|mins?|minutes?|h|hours?)\b|\ucd08|\ubd84|\uc2dc\uac04)/iu;
/** Words that say that the app is still at it. The Korean and Chinese ones mean: in the middle of, one moment, please wait, received, waiting, loading. A language without its words here is only at risk when the app shows no "..." either. */
const WORKING = /(?:…|\.{3})\s*$|\b(?:loading|processing|saving|sending|submitting|uploading|updating|working|waiting|queued|pending|in progress|please wait)\b|\uc911(?![\uac00-\ud7a3])|\uc911(?:\uc785\ub2c8\ub2e4|\uc774\uc5d0\uc694|\uc784)|\uc7a0\uc2dc\ub9cc|\uae30\ub2e4\ub824|\uc811\uc218|\ub300\uae30|\ub85c\ub529|\u4e2d(?![\p{L}])/imu;
/** Watch a text this long to see how fast it fades out. */
const SLOW_MS = 100;
/** A text that people can still see for this long counts as visible, although it is fading out. */
const READ_MS = 1_000;
/** How often to ask again for texts drawn with CSS while nothing else changes. */
const DRAWN_MS = 250;
/** A clock on the screen changes within this time. A count does not. */
const TICK_MS = 1_100;
/** Some apps send their request a moment after the tap. If nothing was sent, watch for this long after the tap before tapping the same button again. */
const QUIET_MS = 1_000;
/**
 * Some pages show their buttons first and start listening for taps later. If nothing listens to a button yet, wait until the page has not loaded or run any code for this long, and then tap it anyway.
 * On public sites, the latest buttons came 0.6s after the page had loaded.
 */
const DEAF_MS = 1_500;
/** How often to check whether the earlier work has finished, or whether the app listens to a button yet. */
const POLL_MS = 50;
/** How often to read the screen again while watching a check that already holds. */
const WATCH_MS = 100;
const SETTLE_MS = 2_000;
/** How long to wait after each scroll when scrolling many times on a screen that never settles. */
const RESTLESS_MS = 200;
/** How long the user's long press itself lasts. This is not a wait. */
const LONG_PRESS_MS = 600;
/** If there is still no answer this long after the time limit, the app is considered frozen. */
const NO_ANSWER_MS = 3_000;
/** How long to wait for a picture of the failure when the app is frozen. */
const FROZEN_MS = 2_000;
const OPEN_MS = 90_000;

/** Secret values entered so far on each device, with what to look for to find them in a text. */
const SECRETS = new WeakMap<Driver, Map<string, string[]>>();

/** settles: a note to leave instead of failing if nothing changes until the time limit. Nothing is written when it is empty. until: check again at this time even if the screen does not change. */
type Check = { ok: true; left?: Left } | { ok: false; condition: Condition; detail: string; settles?: string; until?: number };
/** "Not visible" holds, but there is something to tell. */
interface Left { note: string; /** Not worth telling if the test has checked some text that is new since the last action. */ minor?: boolean; words?: string; /** Lines that appeared after the last action. Missing if some of the lines were there before it. */ fresh?: string[] }
/** Why the element is being looked for. When it cannot be found, this decides which kind of elements on the screen to list. */
type Aim = 'press' | 'edit';
/** How see-through the checked elements were when they were first seen, by id. */
type Fading = Map<string, { dim: number; at: number }>;
const no = (condition: Condition, detail = ''): Extract<Check, { ok: false }> => ({ ok: false, condition, detail });
/** A stop with a known reason. Any other error is the tool's own fault. */
export const isKnown = (e: unknown): boolean => e instanceof StepFailure || e instanceof NotTested || e instanceof OpenFailure || e instanceof ToolError;

const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const same = (a: Rect | undefined, b: Rect) => !!a && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** The part of an element that is inside the screen. */
export function visiblePart(r: Rect, view: Rect): Rect | null {
  const x = Math.max(r.x, view.x), y = Math.max(r.y, view.y);
  const right = Math.min(r.x + r.width, view.x + view.width), bottom = Math.min(r.y + r.height, view.y + view.height);
  return right - x >= 1 && bottom - y >= 1 ? { x, y, width: right - x, height: bottom - y } : null;
}

/**
 * One action and the checks that follow it until the next action. This is where we count what has to be checked before the action can be called done.
 * Scrolling does not change the app, only the part we look at, so it does not count as an action.
 */
interface Act {
  what: string;
  /** When the action started. */
  at: number;
  /** The screen right before the action. Missing if the app was just opened. */
  before?: Snapshot;
  /** Whether it was a tap. Whether typed text went in is checked separately. */
  tapped: boolean;
  /** How many app log entries there were when the action started. Used to find the alerts that came after it. */
  log: number;
  /** "Visible" and "not visible" checks that must hold on the same screen. */
  shown: { e: Expectation; /** Text that appeared after the action. It may be a message that goes away by itself. */ grew: boolean; /** The lines on the screen when it was checked. */ raws: string[]; /** The elements that were checked. */ nodes: UiNode[]; /** The lines that came up in one box with it, if they may go away with it. */ box: string[]; /** How it came up. page: with another screen. Missing if the screen before it is not known. */ as?: Came | 'page'; /** Whether it was in a row of a list or a table on such a new screen. */ row?: boolean }[];
  gone: Selector[];
  /** Text confirmed as visible after this action. */
  told: Told[];
  left: Left[];
  /** Text that went away while watching, but was accepted as a message that goes away by itself. */
  faded: Set<string>;
  /** Whether at least one "visible" check has passed. After scrolling it has to be checked again. */
  seen: boolean;
  /** Whether anything at all has been checked. */
  checked: boolean;
  /** The name of the step, if the screen was scrolled after the action. */
  swiped?: string;
  /** Whether some check holds now that did not hold before the action. */
  changed: boolean;
  /** Whether a line that was not there before the action has been checked as visible. */
  renewed?: boolean;
  /** Whether a link to another place on the same screen was tapped. */
  jumped?: boolean;
  /** What else to check when only "not visible" was checked. */
  alone?: string;
  /** Whether a check failed. */
  broken?: boolean;
}

const noAct = (): Act => ({ what: '', at: performance.now(), tapped: false, log: 0, shown: [], gone: [], told: [], left: [], faded: new Set(), seen: false, checked: false, changed: true });

/** When the app freezes, the driver does not answer either. Every request gets a deadline. */
function guard(d: Driver, limit: () => number, frozen: () => void, acts: () => void, spare: () => number, drop: (s: string) => string): Driver {
  /** Every text that a driver cuts goes through here. */
  const tidy = <T extends object>(r: T): T => { for (const k of ['by', 'why', 'name', 'text'] as const) { const v = (r as Record<string, unknown>)[k]; if (typeof v === 'string' && v.includes('\uFDD4')) (r as Record<string, unknown>)[k] = drop(v); } return r; };
  /** What was cut short by a question of the app. It goes on once that is answered. */
  const stuck = new Set<Promise<unknown>>();
  /** cut: what to answer if a question of the app comes up in the middle of an action. The action has worked then, and the question came of it. */
  const within = async <T>(work: () => Promise<T>, ms: number, cut?: () => T): Promise<T> => {
    const before = d.asks?.open();
    if (before !== undefined) throw asking(before);
    if (cut) acts();
    let timer: NodeJS.Timeout, unwatch: (() => void) | undefined;
    // An error that is made in a timer does not say who has been waiting.
    const from: { stack?: string } = {};
    Error.captureStackTrace(from, within);
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => {
      frozen();
      const e = new StepFailure(say().engine.request, 'responding', say().engine.frozen, new Map(), ms);
      e.stack = [`${e.name}: ${e.message}`, ...(from.stack ?? '').split('\n').slice(1)].join('\n');
      reject(e);
    }, ms); });
    const asked = new Promise<never>((_, reject) => { unwatch = d.asks?.watch((words) => reject(asking(words))); }), running = work();
    try { return await Promise.race([running, late, asked]); }
    catch (e) {
      if (e instanceof Asked) {
        const left = running.then(() => undefined, () => undefined).finally(() => stuck.delete(left));
        stuck.add(left);
        if (cut) return cut();
      }
      throw isKnown(e) ? e : new ToolError(`${(e as Error).name}: ${(e as Error).message}`, { cause: e });
    } finally { clearTimeout(timer!); unwatch?.(); }
  };
  const yes = () => ({ kind: 'yes' as const });
  return {
    platform: d.platform,
    ...(d.asks && { asks: { ...d.asks, answer: async (ok: boolean) => {
      await d.asks!.answer(ok);
      // The tap that has led to the question ends now. Another question may come of it.
      let timer: NodeJS.Timeout, unwatch: (() => void) | undefined;
      await Promise.race([Promise.all(stuck), new Promise<void>((done) => { timer = setTimeout(done, limit()); }), new Promise<void>((done) => { unwatch = d.asks!.watch(() => done()); })]);
      clearTimeout(timer!);
      unwatch?.();
    } } }),
    open: (app, o) => within(() => d.open(app, o), OPEN_MS, () => undefined),
    close: () => d.close(),
    snapshot: (settleMs = 0) => within(async () => { const s = await d.snapshot(settleMs, spare()); for (const n of s.nodes) { tidy(n); if (n.written) tidy(n.written); } return s; }, Math.max(limit(), settleMs + 1_000)),
    waitForChange: (since, ms) => within(() => d.waitForChange(since, ms), Math.max(limit(), ms + 1_000)),
    press: (n, at, holdMs, exact) => within(async () => tidy(await d.press(n, at, holdMs, exact)), holdMs + limit(), yes),
    ...(d.lineAt && { lineAt: (n: string, line: string) => within(() => d.lineAt!(n, line), limit()) }),
    ...(d.offers && { offers: (n: string, open: boolean) => within(() => d.offers!(n, open), limit()) }),
    ...(d.choose && { choose: (n: string, at: Point, index: number, label: string) => within(async () => tidy(await d.choose!(n, at, index, label)), limit(), yes) }),
    ...(d.hears && { hears: (n: string, at: Point) => within(() => d.hears!(n, at), limit()) }),
    inspect: (nodes, part) => within(async () => (await d.inspect(nodes, part)).map(tidy), limit()),
    ...(d.calls && { calls: () => d.calls!() }),
    ...(d.timers && { timers: (since: number, heard: number) => within(() => d.timers!(since, heard), limit()) }),
    ...(d.drawn && { drawn: (words: string) => within(() => d.drawn!(words), limit()) }),
    ...(d.inspectDrawn && { inspectDrawn: (text: Drawn) => within(async () => tidy(await d.inspectDrawn!(text)), limit()) }),
    ...(d.rolls && { rolls: () => within(() => d.rolls!(), limit()) }),
    ...(d.swallowed && { swallowed: () => within(async () => { const by = await d.swallowed!(); return by && drop(by); }, limit()) }),
    reveal: (n) => within(() => d.reveal(n), limit()),
    perform: (i) => within(async () => tidy(await d.perform(i)), limit(), yes),
    screenshot: (mask) => within(() => d.screenshot(mask), limit()),
    events: () => d.events(),
  };
}

/** The set of commands shared by YAML and TypeScript tests. */
export class App {
  readonly driver: Driver;
  readonly timeoutMs: number;
  /** Things that could not be confirmed. The report shows them as they are. */
  readonly notes: string[] = [];
  /** The value typed or compared in the step that just finished. Never a secret value. */
  detail?: string;
  /** What an AI tool has written in its steps, if one reads the messages. */
  readonly said = new Set<string>();
  /** How many checks have run so far. */
  checks = 0;
  /** How many of those were clearly seen on the screen. */
  proven = 0;
  /** Reasons why a run that reached its end still cannot be called a pass. */
  readonly flaws: string[] = [];
  /** The lines on the screen right before each action of this run. */
  private readonly trail: Screen[] = [];
  private readonly counts = new WeakMap<Screen, Map<string, Count>>();
  /** Extra time spent watching for late changes after a check already held. */
  watchedMs = 0;
  /** Time spent waiting for earlier work to finish before tapping the same button again. */
  againMs = 0;
  /** Taps since the app was opened that the app may not have finished handling. */
  private presses: { what: string; sel: string; node: UiNode; /** Time by the device's clock. */ at: number; /** The lines of the screen right before the tap. */ was: string; /** What people could see then. */ state?: string[]; /** The lines in which only a number has changed since, and when each was first seen. */ counts?: Map<string, number> }[] = [];
  /** Messages that may go away by themselves: checked text that was added to a screen that otherwise stayed the same. */
  private readonly raised: Selector[] = [];
  /** A field that did not take all of the text. If the next step checks the value left in it, the test is about the app blocking the input. */
  short?: { sel: Selector; node: string; error: StepFailure; /** What to report instead if the text has shown up on the screen by now. Empty if there is nothing to report. */ late?: () => string | undefined };
  private altered?: { sel: Selector; node: string; note: string };
  /** A select box that did not keep the line we chose. instead: what it shows, or undefined if the chosen line is there after all. */
  private picked?: { sel: Selector; node: string; instead: (s: Snapshot) => string | undefined; note: (left: string) => string };
  private act: Act = noAct();
  /** The step that is running, and a promise that resolves when it ends. */
  private running?: { what: string; done: Promise<unknown> };
  private readonly secretTexts: Map<string, string[]>;
  private readonly target: AppTarget;
  private readonly secrets: Selector[] = [];
  /** The text shown right before the last tap. When something fails, it tells what has changed since. */
  private before?: Set<string>;
  /** The last element tapped. Checkboxes and fields are left out, since tapping them does not change any text. */
  private pressed?: string;
  /** Why the last tap may have gone unheard. */
  private unheard?: 'nobodyHeard' | 'tooEarly';
  /** Pages and elements where nothing listened even after waiting. Do not wait for them again. */
  private readonly deaf = new Set<string>();
  /** How long we have waited on each opened page for its buttons to listen. */
  private readonly listened = new Map<string, number>();
  private now?: Snapshot;
  /** The screen read after the last action. The next step uses it instead of reading again. */
  private fresh?: { snap: Snapshot; at: number };

  /** When the current step has to be finished. */
  private deadline = 0;
  private frozen = false;

  constructor(driver: Driver, target: AppTarget, timeoutMs = 10_000, noAnswerMs = NO_ANSWER_MS, /** Values that will be typed later. */ secrets: readonly string[] = []) {
    this.driver = guard(driver, () => (this.frozen ? Math.min(noAnswerMs, FROZEN_MS) : Math.max(noAnswerMs, this.deadline - performance.now())), () => { this.frozen = true; }, () => { this.reached = true; }, () => spareFor(this.secretTexts.keys()), (s) => dropRest(s, this.secretPattern));
    this.target = target;
    this.timeoutMs = timeoutMs;
    // Values from an earlier test may still be on the screen, so keep hiding them on the same device.
    this.secretTexts = SECRETS.get(driver) ?? SECRETS.set(driver, new Map()).get(driver)!;
    this.remember();
    for (const s of secrets) this.hide(s);
  }

  private begin(): number { return this.deadline = performance.now() + this.timeoutMs; }

  /** Steps run one at a time. A missing await in a TypeScript test makes two steps overlap, so say so right away. */
  private step(what: string, work: () => Promise<void>, answers = false): Promise<void> {
    const before = this.running;
    if (before) { this.unawaited(); return Promise.reject(new UsageError(say().engine.notAwaited(before.what))); }
    const done = this.heeding(work, answers).finally(() => { if (this.running === own) this.running = undefined; }), own = this.running = { what, done };
    return done;
  }
  /** When the app asks something after this step has done its part, such as tapping "Delete", the step is over. What to answer is for the next one to say. */
  private async heeding(work: () => Promise<void>, answers: boolean): Promise<void> {
    const open = answers ? undefined : this.driver.asks?.open();
    if (open !== undefined) throw asking(open);
    this.reached = false;
    this.shut.clear();
    this.unshut.clear();
    try { await work(); } catch (e) { if (!(e instanceof Asked) || !this.reached) throw e; }
  }
  private reached = false;
  /** The popups of the config file that this step has closed, and why it could not close others. */
  private readonly shut = new Set<Popup>();
  private readonly unshut = new Map<Popup, string>();
  /** The button that closes a popup, as it was the last time. */
  private closer?: UiNode;
  /** The windows that were closed because the config file says so, for the result. */
  readonly closed: string[] = [];
  /** The name of a step that has not finished yet. Its result is thrown away. */
  unawaited(): string | undefined {
    const left = this.running;
    left?.done.catch(() => undefined);
    return left?.what;
  }

  open(options: Partial<OpenOptions> = {}): Promise<void> {
    return this.step(say().step.open, async () => {
      this.whole();
      this.frozen = false;
      this.fresh = undefined;
      this.before = undefined;
      this.presses = [];
      this.start(say().step.open, false);
      // Whatever the test before this one has left open is not for this one to answer.
      if (!this.opened) await this.driver.asks?.answer(false);
      const left = this.driver.asks?.open();
      if (left !== undefined) throw asking(left);
      this.opened = true;
      this.params = options.params;
      await this.driver.open(this.target, { reset: options.reset ?? false, params: options.params ?? {} });
      this.act.at = performance.now();
      this.begin();
      await this.settle();
    }, true);
  }
  private opened = false;

  tap(sel: Selector): Promise<void> { return this.step(doing('tap', sel), async () => { this.whole(); await this.touch(sel, 'tap', 0); await this.settle(); }); }
  longPress(sel: Selector): Promise<void> { return this.step(doing('longPress', sel), async () => { this.whole(); await this.touch(sel, 'longPress', LONG_PRESS_MS); await this.settle(); }); }

  type(sel: Selector, text: string, options: { secret?: boolean } = {}): Promise<void> {
    return this.step(doing('type', sel), () => {
      if (options.secret) { this.secrets.push(sel); this.hide(text); }
      return this.edit(sel, 'type', (node) => {
        // Keep a password out of the records even if it is written directly in the file.
        if (node.secure) this.hide(text);
        this.detail = options.secret || node.secure ? say().hidden : text;
        return { kind: 'text', node: node.id, text };
      });
    });
  }

  clear(sel: Selector): Promise<void> {
    return this.step(doing('clear', sel), () => this.edit(sel, 'clear', (node) => ({ kind: 'clear', node: node.id })));
  }

  /** Chooses a line of a select box by the words that people see. If several can be chosen, the ones chosen before stay. under: the heading in the list, for when several have a line called "Other". */
  choose(sel: Selector, option: string, { under }: { under?: string } = {}): Promise<void> {
    const what = doing('choose', sel);
    return this.step(what, async () => {
      const m = say().engine, { driver } = this;
      this.whole();
      if (!option.trim() || (under !== undefined && !under.trim())) throw new UsageError(m.emptyWords);
      if (!driver.offers || !driver.choose) throw new UsageError(`${what}: ${m.noChoosing}`);
      let was: Snapshot | undefined, moved = false;
      const node = await this.ready(sel, 'choose', ['stable', 'enabled'], 'edit', async (n, at) => {
        const all = await driver.offers!(n.id, true), who = this.who(n), list = (words: string[]) => words.slice(0, MOST_OPTIONS).map((w) => `"${this.redact(w)}"`).join(', ') || say().nothing, rest = (words: string[]) => Math.max(0, words.length - MOST_OPTIONS);
        if (!all) throw new UsageError(`${what}: ${n.editable ? m.typeInstead(this.lineFor('from', n), flow(option)) : m.ownList(this.lineFor('tap', n), flow(option))}`);
        const groups = (from: Option[]) => [...new Set(from.flatMap((o) => o.group ?? []))], here = all.flatMap((o, index) => (under === undefined || reads(o.group, under) ? [{ o, index }] : [])), labels = here.map(({ o }) => o.label);
        if (!here.length && under !== undefined) return no('offered', `${who}\n  ${m.noGroup(under, list(groups(all)), rest(groups(all)))}`);
        const fits = here.filter(({ o }) => reads(o.label, option)), [one] = fits;
        if (!one) return no('offered', `${who}\n  ${m.noOption(option, list(labels), rest(labels))}`);
        if (fits.length > 1) {
          const apart = groups(fits.map(({ o }) => o)), write = apart.length > 1 ? `\n  ${m.sayUnder(this.lineFor('from', n), `under: ${flow(this.redact(apart[0]!))}, option: ${flow(option)}`)}` : '';
          return no('unique', `${who}\n  ${m.sameOption(option, apart.length ? list(apart) : '')}${write}`);
        }
        if (one.o.off) return no('enabled', `${who}\n  ${m.optionOff(option)}`);
        if (one.o.chosen) return { ok: true };
        was = await this.withLast(this.now);
        const log = driver.events().length, r = await driver.choose!(n.id, at, one.index, one.o.label);
        this.fresh = undefined;
        if (r.kind === 'blocked') {
          if (!moved) { moved = true; await driver.reveal(n.id); }
          // Some apps lay their own list over the real box, and make the real one transparent.
          return no('receives-touch', `${who}\n  ${m.inTheWay(r.by)}${n.dim === 0 ? `\n  ${m.hiddenBox}` : ''}`);
        }
        this.before = was && texts(was);
        this.pressed = this.unheard = undefined;
        this.start(say().step.choose(Object.values(sel).join(' '), under === undefined ? option : `${under} > ${option}`), true, was, log);
        if (r.kind === 'unknown') this.notes.push(m.unsureTap(describe(sel), r.why));
        return { ok: true };
      });
      await this.settle();
      if (!was) return;
      /** What the box shows instead of the chosen line. Some boxes go back to "Add a tag" by design, and then the tag shows up somewhere else. */
      const lines = (s: Snapshot) => linesOf(s).map((l) => l.raw), old = lines(was), instead = (s: Snapshot): string | undefined => {
        const left = s.nodes.find((n) => n.id === node.id)?.value;
        return left === undefined || [...left.split(', '), left].some((t) => reads(t, option)) || newsIn(old, lines(s)).some((raw) => chunksOf(raw).some((t) => plain(t).includes(plain(option)))) ? undefined : left;
      };
      // Apps that keep the choice themselves often put the old line back first, and show the new one when they are done.
      let now = this.recent() ?? await this.look();
      for (const end = performance.now() + NEWS_MS; instead(now) !== undefined && performance.now() < end; now = await this.look()) await driver.waitForChange(now.revision, POLL_MS);
      if (instead(now) !== undefined) this.picked = { sel, node: node.id, instead, note: (left) => m.wentBack(describe(sel), option, this.redact(left)) };
    });
  }

  /** How to write a step for this element in a test file. */
  private lineFor(verb: 'tap' | 'from', n: UiNode): string {
    const words = (s: string) => flow(this.redact(s));
    return n.name ? (verb === 'from' ? words(n.name) : `{ role: ${n.role}, name: ${words(n.name)} }`) : n.testId ? `{ id: ${words(n.testId)} }` : `{ role: ${n.role} }`;
  }

  press(key: Key): Promise<void> {
    return this.step(say().step.press(key), async () => {
      this.whole();
      this.begin();
      this.start(say().step.press(key), true, this.recent() ?? await this.driver.snapshot());
      await this.driver.perform({ kind: 'key', key });
      await this.settle();
    });
  }

  /**
   * Answers a question that the app asks in a window of the browser, with confirm() or prompt(). text: all of its words. If they are others, nothing is answered.
   * An alert() has only one button and is closed right away, so this checks that it came up.
   */
  dialog({ text, answer }: { text?: string; answer?: 'accept' | 'dismiss' } = {}): Promise<void> {
    const what = say().engine.dialog(text ?? '');
    return this.step(what, async () => {
      const m = say().engine, { asks } = this.driver, start = performance.now(), end = this.begin();
      this.whole();
      if (!asks) throw new UsageError(`${what}: ${m.noDialogs}`);
      if (text !== undefined && !text.trim()) throw new UsageError(m.emptyWords);
      const fail = (condition: Condition, detail: string) => { const spent = performance.now() - start; throw new StepFailure(what, condition, detail, new Map([[condition, spent]]), spent); };
      for (;;) {
        const words = asks.open(), told = this.driver.events().slice(this.act.log).filter((e) => e.dialog !== undefined && !e.usual), alert = told.find((e) => text === undefined || reads(e.dialog, text));
        // An alert may come right before the question that is open now. Then this step is about the alert.
        if (words !== undefined && !(alert && text !== undefined && !reads(words, text))) {
          if (text !== undefined && !reads(words, text)) fail('matches', m.otherDialog(this.quoted(words)));
          if (!answer) throw new UsageError(`${what}: ${m.sayAnswer(answering(words))}`);
          this.reached = true;
          await asks.answer(answer === 'accept');
          break;
        }
        if (alert) {
          // If the test names its words, there is no need to mention it. Otherwise it may say "Could not delete" in place of the question.
          if (text !== undefined) { alert.usual = true; this.checks++; this.proven++; }
          break;
        }
        const left = end - performance.now();
        if (left <= 0) {
          const drawn = text !== undefined && locate(await this.look(), { text }).some((n) => n.visible);
          fail('asked', told.length ? m.otherDialog(told.map((e) => this.quoted(e.dialog!)).join(', ')) : drawn ? m.ownDialog(quoted(this.tell(text!))) : m.noDialog);
        }
        await new Promise((done) => setTimeout(done, Math.min(POLL_MS, left)));
      }
      this.reached = true;
      this.fresh = undefined;
      await this.settle();
    }, true);
  }

  /** Starts a new action. The checks that belong to the previous one end here. */
  private start(what: string, tapped: boolean, before?: Snapshot, log = this.driver.events().length): void {
    this.close();
    const last = before ?? this.now;
    if (last) this.trail.push(screenOf(last));
    this.act = { ...noAct(), what, before, tapped, log, changed: before === undefined };
  }
  /** Only the part we look at has moved. What was seen before may no longer be on the screen. */
  private shift(): void { this.act.shown = []; this.act.gone = []; }
  /** Do not go on to the next action if the text did not go in completely and its value was not checked. */
  private whole(): void { this.unpicked(); const missing = this.missing(); this.altered = undefined; if (missing) throw missing; }
  /** A line that was chosen may still come back until the next action, so only then it is told that the app put another one in its place. */
  private unpicked(): void {
    const left = this.now && this.picked?.instead(this.now);
    if (left !== undefined) this.notes.push(this.picked!.note(left));
    this.picked = undefined;
  }
  /** The failure for text that did not go in. Forgets it. */
  private missing(): StepFailure | undefined {
    const { short } = this, late = short?.late?.();
    this.short = undefined;
    if (late) this.notes.push(late);
    return late === undefined ? short?.error : undefined;
  }
  /** If the value of the field was checked, the user knows that the app changes it that way. */
  private valued(e: Expectation, snap: Snapshot): void {
    const id = e.value === undefined ? undefined : locate(snap, e.visible!).find((n) => n.visible)?.id;
    if (id === undefined) return;
    const own = (f?: { sel: Selector; node: string }) => f !== undefined && (f.node === id || alike(f.sel, e.visible!));
    if (own(this.short)) this.short = undefined;
    if (own(this.picked)) this.picked = undefined;
    if (this.altered && own(this.altered)) { this.notes.splice(this.notes.lastIndexOf(this.altered.note), 1); this.altered = undefined; }
  }
  /** Compares the previous action with the checks that followed it. If the test ended with a failed check, there is no telling what the checks would have shown. */
  private close(ended = false): void {
    const { what, tapped, seen, checked, alone, changed, told, left, faded, swiped, renewed } = this.act, m = say().engine;
    // If the new message was also checked as visible, the user has told us that it is supposed to appear.
    for (const { note, words, fresh, minor } of left) if (!(minor && renewed) && !fresh?.every((raw) => tells(raw, words!, told))) this.notes.push(note);
    if (alone && !seen && !ended) this.flaws.push(m.onlyGone(swiped ?? what, alone));
    else {
      if (tapped && !changed && checked && !ended) this.notes.push(m.alreadySo(what));
      this.notes.push(...[...faded].map(m.faded));
    }
  }
  /** Ends the test. Reasons why it cannot be called a pass are left in flaws. */
  finish(failed = false): void {
    this.unpicked();
    const missing = this.missing();
    if (missing) this.flaws.push(missing.message);
    this.close(failed && this.act.broken);
    this.act = noAct();
  }

  swipe(direction: 'up' | 'down' | 'left' | 'right'): Promise<void> { return this.step(say().step.swipe(direction), async () => {
    this.whole();
    this.begin();
    // Some apps go blank when scrolled. What was seen before does not count: "not visible" needs a "visible" check after the scroll too.
    const { act } = this;
    if (act.alone && !act.seen) this.flaws.push(say().engine.onlyGone(act.swiped ?? act.what, act.alone));
    this.shift();
    await this.drag(direction);
    Object.assign(act, { alone: undefined, seen: false, swiped: say().step.swipe(direction), at: performance.now() });
  }); }
  private async drag(direction: 'up' | 'down' | 'left' | 'right'): Promise<void> {
    const v = (await this.driver.snapshot()).viewport, c = center(v);
    const dx = direction === 'left' ? -1 : direction === 'right' ? 1 : 0, dy = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
    const move = (k: number): Point => ({ x: c.x + (dx * k * v.width) / 2, y: c.y + (dy * k * v.height) / 2 });
    await this.driver.perform({ kind: 'swipe', from: move(-0.6), to: move(0.6) });
    await this.settle();
  }

  /** Scrolls up and down until the element is visible. If it is nowhere to be found, waits until the time limit in case the page grows. */
  scrollTo(sel: Selector): Promise<void> {
    return this.step(doing('scrollTo', sel), async () => {
      this.shift();
      if (this.driver.rolls) await this.find(sel); else await this.descend(sel);
      await this.ready(sel, 'scrollTo', ['stable'], undefined);
      this.saw({ visible: sel }, this.now!);
    });
  }

  private async find(sel: Selector): Promise<void> {
    const part = sel.text !== undefined || sel.name !== undefined ? 'text' : 'any';
    // On a screen that never stops changing, do not wait for it to settle every time.
    let patience = SETTLE_MS, last: Snapshot;
    const calm = async () => { last = await this.driver.snapshot(patience); if (!last.settled && !last.calm) patience = RESTLESS_MS; return last; };
    const search = new Search(this.driver, async (from, to) => { await this.driver.perform({ kind: 'swipe', from, to }); return calm(); }, async (ms) => { await this.driver.waitForChange(last.revision, ms); return calm(); });
    let pushes: ReturnType<Search['pushes']> | undefined;
    const look = async (snap: Snapshot): Promise<Check> => {
      for (last = snap; ;) {
        this.now = last;
        const one = this.single(last, sel);
        const { condition, detail } = 'node' in one ? { condition: 'visible' as const, detail: this.who(one.node) } : one;
        if ('node' in one && one.node.visible) {
          const { seen, by } = await this.uncovered([one.node], sel, part);
          if (seen.length) return { ok: true };
          // The thing in the way may go away. Wait instead of scrolling somewhere else.
          if (by !== undefined) return no('visible', this.under(one.node, by));
        }
        if (condition === 'unique') return no(condition, detail);
        if (performance.now() >= this.deadline) return no(condition, detail + search.story);
        pushes ??= search.pushes(last);
        last = (await pushes.next()).value;
      }
    };
    try { await this.until(doing('scrollTo', sel), look); } finally { if (search.taker) this.notes.push(say().engine.wheelTook(search.taker)); }
  }

  /** On platforms that cannot tell which boxes scroll, only scroll down in the middle of the screen. */
  private async descend(sel: Selector): Promise<void> {
    await this.until(doing('scrollTo', sel), async (snap) => {
      const one = this.single(snap, sel);
      if ('node' in one ? one.node.visible : one.condition !== 'exists') return 'node' in one ? { ok: true } : one;
      await this.drag('up');
      this.fresh = undefined;
      return 'node' in one ? no('visible', this.who(one.node)) : one;
    });
  }

  /** Where the last action begins in the events of the driver. What the app did before that was not an answer to it. */
  get acted(): number { return this.act.log; }
  /** What the app was opened with last. */
  params?: Record<string, string>;
  /** The screen as it was last read. */
  get screen(): Snapshot | undefined { return this.now; }

  /** Hides secret values in a text. Used for every message that leaves the tool. */
  redact(s: string): string { return this.secretPattern ? hideIn(s, this.secretPattern) : s; }
  /** The same for an error of the app, for people to read. */
  redactEvent({ message, cut }: DeviceEvent): string { return hideTorn(this.redact(message), this.secretTexts.keys(), cut); }
  /** The same for the words of the test. What an AI tool has written itself comes back the way it was. */
  tell(s: string): string { return this.secretPattern ? hideIn(s, this.secretPattern, this.said) : s; }
  private secretPattern?: RegExp;
  private hide(text: string): void {
    const found = traces(text);
    if (!found.length || this.secretTexts.has(text)) return;
    this.secretTexts.set(text, found);
    this.remember();
  }
  private remember(): void {
    if (this.secretTexts.size) this.secretPattern = new RegExp([...this.secretTexts.values()].flat().sort((a, b) => b.length - a.length).join('|'), 'giu');
  }
  /** Puts an element into words. Secrets are hidden before shortening, so that the start of one is never left behind. */
  private who(n: UiNode): string { return describeNode({ ...n, name: n.name && this.redact(n.name), text: n.text && this.redact(n.text) }); }
  private under(n: UiNode, by: string): string { return `${say().engine.covered(this.who(n))}\n  ${say().engine.coveredBy(by)}`; }
  private quoted(v: unknown): string { return quoted(typeof v === 'string' ? this.redact(v) : v); }
  private leaks(s: string | undefined): boolean { return s !== undefined && this.redact(s) !== s; }

  expect(e: Expectation): Promise<void> {
    const sel = e.visible ?? e.notVisible;
    // Checking for zero elements is the same as checking that it is not visible.
    const none = e.notVisible ?? (e.count === 0 && Object.values(e).filter((v) => v !== undefined).length === 2 ? e.visible : undefined);
    return this.step(sel ? doing('check', sel) : 'expect', async () => {
      this.checks++;
      if (!sel) throw new UsageError(say().engine.needsTarget);
      sound(sel);
      const { act } = this;
      return (none ? this.expectGone(none) : this.expectShown(e, sel)).catch((e) => { act.broken = true; throw e; });
    });
  }

  private async expectShown(e: Expectation, sel: Selector): Promise<void> {
    const { act } = this;
    let sure = false, notes: string[] = [];
    // Some tests wait for something to go away and then come back.
    act.gone = act.gone.filter((g) => !alike(g, sel));
    const pale: Fading = new Map();
    await this.until(doing('check', sel), async (snap) => {
      const r = await this.shows(snap, e, pale);
      ({ sure, notes } = r);
      if (!r.check.ok) return r.check;
      // What was confirmed as gone must still be gone on this screen.
      for (const gone of act.gone) { const back = await this.gone(snap, gone, { spot: '' }); if (!back.ok && back.settles === undefined) return no('matches', say().engine.cameBack(describe(gone), describe(sel))); }
      return r.check;
    }, () => sel);
    this.notes.push(...notes);
    if (sure) this.proven++;
    this.valued(e, this.now!);
    this.saw(e, this.now!);
  }

  /** A "visible" check has passed. */
  private saw(e: Expectation, snap: Snapshot): void {
    const { act } = this, had = act.before ? this.agreeing(act.before, e) : [], was = had.length, nodes = this.agreeing(snap, e), grew = act.before !== undefined && nodes.length > was, raws = linesOf(snap).map((l) => l.raw);
    act.seen = act.checked = true;
    for (const text of [e.visible!.text, e.visible!.name, e.text]) if (text) act.told.push({ text, fresh: act.before === undefined || grew });
    act.changed ||= e.count === undefined ? was !== 1 : was !== e.count;
    // The "Pricing" link brought "Our prices" into view from outside the screen.
    const inside = (s: Snapshot, all: UiNode[]) => all.some((n) => visiblePart(n.bounds, s.viewport));
    act.changed ||= act.jumped === true && !inside(act.before!, had) && inside(snap, nodes);
    const words = plainWords(e.visible!), then = act.before && linesOf(act.before).map((l) => l.raw), base = grew || words === undefined ? undefined : this.beforeIt(words);
    // { id: status } alone does not say what the text should be, so an error there would do as well.
    if (grew && (e.visible!.text ?? e.visible!.name ?? e.text ?? e.value) !== undefined) act.renewed ||= linesWith(snap, nodes).some((l) => !then!.some((raw) => sameLine(raw, l.raw)));
    const from = grew ? then! : base?.raws, came = from && cameWith(snap, nodes, from), kept = grew && (stays(then!, raws) || cameUp(snap, nodes, then!)), other = from !== undefined && turned(from, raws);
    // Many apps go back to the list after "Save" and show "Saved" there. The message is only a small part of the new screen.
    const page = came && (came.as === 'message' ? other && came.lines.length * 2 > raws.length : other || (grew && !kept && nodes.some((n) => n.role === 'heading'))), as = page ? 'page' : came?.as;
    act.shown.push({ e, grew, raws, nodes, box: [...(page ? linesWith(snap, nodes).map((l) => l.raw) : came?.lines ?? []), ...inDialog(snap, nodes)], as, row: page && inRow(snap, nodes) });
    if (kept) this.raised.push(e.visible!);
  }
  /** The last screen without the words, right before they came up. */
  private beforeIt(words: string): Screen | undefined {
    const there = this.trail.map((t) => this.counted(t, words).alone.size > 0);
    return this.trail[there.findLastIndex((now, i) => now && i > 0 && !there[i - 1]) - 1];
  }
  /**
   * Checked text went away while we were watching. Can it be a message that goes away by itself? If "Added" is still showing when another item is added, the count does not go up,
   * so look at whether the text was added to an existing screen earlier in this run. Either way the rest of the screen must stay. A blank page or another screen does not qualify.
   */
  private fades({ e, raws, nodes, box, as, row }: Act['shown'][number], snap: Snapshot): boolean {
    const sel = e.visible!, words = plainWords(sel), now = linesOf(snap).map((l) => l.raw), calm = stays(raws.filter((raw) => !box.includes(raw)), now, words);
    if (this.act.before === undefined) {
      // After opening the app, all text is new. If other text was there too, it has to stay. A switch to the sign-in screen is not a message going away.
      // If "Loading" was all there was from the start, this cannot be told apart from content arriving in its place.
      const own = nodes.flatMap((n) => [n.line, n.text]), alone = raws.every((raw) => (words !== undefined && whereIn(raw, words) !== 'none') || own.some((t) => t !== undefined && sameLine(raw, t)));
      return now.length > 0 && (alone || calm);
    }
    const there = (t: Screen) => words !== undefined && this.counted(t, words).alone.size > 0;
    // "Copied" turning back into "Copy" is not a different text taking its place.
    if (replaced(nodes, [...raws, ...this.trail.filter((t) => !there(t)).flatMap((t) => t.raws)], snap)) return false;
    // On a screen with little else than a button, "Copied" has turned back into "Copy" if the same button is there and the screen is what it was before.
    const base = words === undefined ? undefined : this.beforeIt(words);
    if (base && sameScreen(base.raws, now) && nodes.some((n) => snap.nodes.some((s) => s.id === n.id || (s.id === n.parent && s.role === 'button')))) return true;
    // A message goes away as a whole. If one row of a new list is gone and the others are still there, it was no message.
    const many = (all: readonly string[], raw: string) => all.filter((r) => r === raw).length, whole = as !== undefined && !row && box.every((raw) => many(now, raw) < many(raws, raw));
    return calm && (whole || this.raised.some((r) => alike(r, sel)) || (words !== undefined && this.trail.some((t, i) => i > 0 && there(t) && !there(this.trail[i - 1]!) && stays(this.trail[i - 1]!.raws, t.raws))));
  }
  /** The elements on the screen that meet the conditions. */
  private agreeing(snap: Snapshot, e: Expectation): UiNode[] { return locate(snap, e.visible!).filter((n) => n.visible && this.agrees(n, e).ok); }

  /**
   * To confirm that something is gone, the screen has to be up properly, so what was confirmed as visible after the same action is checked together with it.
   * Things can come back or show up late, so even if it is already gone, keep watching until the time limit counted from the action.
   */
  private async expectGone(sel: Selector): Promise<void> {
    const { act } = this, m = say().engine, last = { spot: '' }, enough = act.at + this.timeoutMs;
    // Some tests see something appear and then wait for it to go away.
    act.shown = act.shown.filter(({ e }) => !alike(e.visible!, sel));
    let held: number | undefined, left: Left | undefined, absent: Selector | undefined;
    await this.until(doing('check', sel), async (snap) => {
      const r = await this.gone(snap, sel, last);
      left = r.ok ? r.left : undefined;
      absent = undefined;
      if (!r.ok && r.settles === undefined) { held = undefined; return r; }
      let missing: string | undefined, still = 0;
      const faded: string[] = [];
      for (const s of act.shown) if (s.grew) {
        if (this.agreeing(snap, s.e).length) continue;
        const what = describe(s.e.visible!), now = linesOf(snap).map((l) => l.raw);
        // No app that works ends on a screen without anything on it. A film that hides its title still shows a picture.
        if (snap.blank) { missing ??= `${m.notTogether(what)}\n  ${m.nothing}`; continue; }
        // A new message may go away by itself, and an app may move on after "Saved".
        if (s.as === undefined || s.as === 'message' || s.as === 'line') continue;
        // The same goes for a line of a new screen, such as "Welcome, Kim", if the rest of that screen stays or something else comes up.
        if (s.as === 'page' && (newsIn(s.raws, now).length || (!s.row && stays(s.raws.filter((raw) => !s.box.includes(raw)), now)))) continue;
        // A new row may be a comment that was lost, or "Making the report" in a list of jobs that is done now. The screen looks the same, so say it and leave it to people.
        faded.push(what);
      } else { const { e } = s, { check } = await this.shows(snap, e); if (check.ok || check.settles !== undefined) still++; else if (this.fades(s, snap)) faded.push(describe(e.visible!)); else missing ??= `${m[check.condition === 'unique' ? 'severalNow' : 'notTogether'](describe(e.visible!))}\n  ${snap.blank ? m.nothing : check.detail}`; }
      act.faded = new Set(act.before === undefined && still ? [] : faded);
      // After opening the app all text is new, so we cannot tell which of it is a passing message. It is enough if one of them is still there.
      if (missing !== undefined && !(act.before === undefined && still)) { held = undefined; absent = act.shown[0]?.e.visible; return no('matches', missing); }
      if (!r.ok) return r;
      const now = performance.now();
      held ??= now;
      return now < enough ? { ...no('matches'), settles: '', until: enough } : { ok: true };
    }, () => absent);
    if (held !== undefined) this.watchedMs += performance.now() - held;
    this.proven++;
    if (left) act.left.push(left);
    act.changed ||= present(act.before!, sel).length > 0;
    act.gone.push(sel);
    act.checked = true;
    act.alone ??= this.offer(sel, this.now!);
  }

  /** Text worth adding to a test that only checks "not visible". It was there before and still is, and what was closest to the text that went away comes first. */
  private offer(sel: Selector, snap: Snapshot): string {
    const m = say().engine, { before } = this.act, list = (all: string[]) => all.slice(0, 5).map((t) => `"${this.redact(t).slice(0, 60)}"`).join(', ');
    const heads = new Set(snap.nodes.filter((n) => n.role === 'heading').map((n) => n.text)), now = [...texts(snap)].filter((t) => !heads.has(t) && t.length <= 60);
    if (!before) return now.length ? m.addOne(list(now)) : m.addAny;
    const up = new Map(before.nodes.map((n) => [n.id, n.parent])), line = (id?: string) => { const all: string[] = []; for (; id; id = up.get(id)) all.push(id); return all; };
    const lost = present(before, sel)[0], near = line(lost?.id), far = (t: string) => Math.min(...before.nodes.filter((n) => n.visible && n.text === t).map((n) => { const at = line(n.id).findIndex((id) => near.includes(id)); return at < 0 ? Infinity : near.indexOf(line(n.id)[at]!); }));
    const old = texts(before), kept = now.filter((t) => old.has(t)).map((t) => [t, far(t)] as const).sort((a, b) => a[1] - b[1]).map(([t]) => t), fresh = now.filter((t) => !old.has(t)).sort((a, b) => Number(/\p{N}/u.test(a)) - Number(/\p{N}/u.test(b)));
    return [kept.length ? m.addOne(list(kept)) : m.addAny, ...(fresh.length ? [m.addFresh(list(fresh))] : [])].join('\n  ');
  }

  /** Whether the element cannot be seen on the screen now. last is an element that scrolling could not reach, and its place. */
  private async gone(snap: Snapshot, sel: Selector, last: { spot: string }): Promise<Check> {
    const m = say().engine, words = sel.id === undefined && sel.role === undefined && sel.row === undefined ? sel.text ?? sel.name : undefined, apart = plainWords(sel);
    if (apart !== undefined) snap = await this.withDrawn(snap, apart);
    // Alerts are closed as soon as they open, so they never stay on the screen. One that came up after the same action counts as shown.
    const told = words && this.driver.events().slice(this.act.log).find((e) => e.dialog !== undefined && (reads(e.dialog, words) || whereIn(e.dialog, words) === 'alone'));
    // "Apple / Removed from your cart" is an alert that names what was removed. If the line with those words is gone, only the screen counts. The text of the alert is reported separately.
    if (told && !(apart !== undefined && this.dropped(snap, apart))) return no('matches', m.inDialog(this.redact(told.dialog!)));
    // If nobody can tell which row it is, the thing may well be in it.
    if (sel.row !== undefined) {
      const found = byRow(snap, sel);
      if ('lost' in found && found.lost !== 'missing') return { ...this.notInRow(snap, sel), condition: 'matches' };
      // A row that was there before is gone for good, as after "Delete". One that never was may be written wrong in the test.
      if ('lost' in found) return { ok: true, left: this.trail.some((t) => this.counted(t, sel.row!).alone.size > 0) ? undefined : { note: m.rowGone(this.tell(titleOf({ ...sel, row: undefined })), this.tell(sel.row)), words: sel.row } };
      if (found.alone) return { ok: true, left: { note: m.rowAlone(this.tell(titleOf({ ...sel, row: undefined })), this.tell(sel.row)), words: sel.row } };
    }
    const lines = apart === undefined ? [] : linesOf(snap).filter((l) => stands(l.raw, apart) === 'alone').map((l) => ({ raw: l.raw, ...holder(snap, l, apart) }));
    const hits = apart === undefined ? locate(snap, sel).filter((n) => n.visible) : lines.map((l) => l.node);
    if (!hits.length) return { ok: true, left: apart === undefined ? undefined : this.mention(snap, apart) };
    const { seen, by, lost } = await this.uncovered(hits, sel, sel.text !== undefined || sel.name !== undefined ? 'text' : 'any');
    if (seen.length && apart === undefined) return no('matches', m.unexpected(this.who(seen[0]!)));
    if (seen.length && apart !== undefined) {
      const past = this.past(snap, apart), gone = past.lost.at(-1), old: string[] = [], fresh: string[] = [];
      for (const l of lines.filter((l) => seen.includes(l.node))) {
        const r = judge(past, l), notice = r.fresh && (gone?.alone || gone?.word);
        if (notice && tells(l.raw, apart, this.act.told)) continue;
        // It may be a message that is supposed to appear. In that case, check it as visible first.
        if (r.left === 'here') return no('matches', m.unexpected(this.who(l.node)) + (notice ? `\n  ${m.meantToShow(this.quoted(textOf(l.raw)))}` : past.shut ? `\n  ${m.windowShut(this.tell(apart))}` : ''));
        (notice ? fresh : old).push(l.raw);
      }
      const all = [...fresh, ...old];
      return { ok: true, left: all.length ? { note: m.stillElsewhere(this.tell(apart), all.slice(0, 3).map((t) => this.quoted(textOf(t))).join(', ')), words: apart, fresh: old.length ? undefined : fresh } : this.mention(snap, apart, past) };
    }
    if (by === undefined) {
      // A header that is just sliding in also starts outside the screen. If it is still there when read again, it cannot be seen.
      if (last.spot === lost) return { ok: true };
      last.spot = lost;
      return { ...no('stable', this.who(hits[0]!)), settles: m.movingLost(describe(sel)) };
    }
    // Do not take a moment covered by a loading screen for the element being gone.
    return { ...no('matches'), settles: m.stillThere(describe(sel), by) };
  }

  /** Texts drawn with CSS that have those words, and when they were read. */
  private drawn: { words: string; revision: number; at: number; gap: number; all: Drawn[] } | undefined;
  /**
   * Adds the texts drawn with CSS that have those words to the screen, as if they were elements of their own.
   * The screen counts as unchanged when only such a text changes. So while waiting, it is asked again after a while, and less often on large pages where it takes longer.
   */
  private async withDrawn(snap: Snapshot, words: string): Promise<Snapshot> {
    if (!this.driver.drawn || snap.nodes.some((n) => n.css && n.css.text.includes(words))) return snap;
    const start = performance.now();
    if (!this.drawn || this.drawn.words !== words || this.drawn.revision !== snap.revision || start - this.drawn.at >= this.drawn.gap) {
      const all = await this.driver.drawn(words), end = performance.now();
      this.drawn = { words, revision: snap.revision, at: end, gap: Math.max(DRAWN_MS, 10 * (end - start)), all };
    }
    const { all } = this.drawn;
    if (!all.length) return snap;
    const nodes = [...snap.nodes], find = (id?: string) => nodes.findIndex((n) => n.id === id);
    for (const css of all) {
      const at = find(css.host), host = nodes[at];
      // Without a place of its own, it is only known to be visible if its element is.
      if (!host || !(css.at || host.visible)) continue;
      const leaf: UiNode = { id: `${css.host}${css.before ? '<' : '>'}`, parent: css.host, role: 'text', text: css.text, ...(css.written !== undefined && { written: { text: css.written } }), bounds: css.at ?? host.bounds, visible: true, enabled: true, editable: false, secure: false, css };
      let line = at;
      while (css.as === 'beside' && line >= 0 && nodes[line]!.line === undefined) line = find(nodes[line]!.parent);
      if (css.as === 'beside' && line >= 0) { const l = nodes[line]!, own = host.text ?? '', i = l.line!.indexOf(own), j = css.before ? i : i + own.length; nodes[line] = { ...l, line: i < 0 ? `${l.line}\u0002${css.text}` : `${l.line!.slice(0, j)}${css.before ? `${css.text}\u0002` : `\u0002${css.text}`}${l.line!.slice(j)}` }; } else leaf.line = css.text;
      nodes.push(leaf);
    }
    return { ...snap, nodes };
  }

  /** The screen right before an action. If the test looked for a text that CSS drew, that text is part of it, so that an error which goes away counts as a change. */
  private async withLast(snap: Snapshot | undefined): Promise<Snapshot | undefined> { return snap && this.drawn?.all.length ? this.withDrawn(snap, this.drawn.words) : snap; }

  /** Words that no longer stand on their own but remain inside a longer text or as a name. Messages such as "Apple was removed" are not reported. */
  private mention(snap: Snapshot, words: string, past = this.past(snap, words)): Left | undefined {
    const m = say().engine, name = this.tell(words), same = (t: string | undefined) => t !== undefined && plain(t).toLowerCase() === plain(words).toLowerCase(),
      /** The test has said that this very line has to be there: "Article 33 rewritten" is no trace of "Article 33". */
      meant = (raw: string) => { const all = chunksOf(raw).filter((t) => whereIn(t, words) !== 'none'); return all.length > 0 && all.every((t) => this.act.told.some((x) => reads(x.text.toLowerCase(), t.toLowerCase()))); };
    const lines = linesOf(snap).filter((l) => stands(l.raw, words) === 'word' && !aftermath(past, l.raw) && !meant(l.raw) && !(added(past, l.raw) && tells(l.raw, words, this.act.told))).map((l) => l.raw);
    if (lines.length) return { note: m.partOfText(name, this.quoted(textOf(lines[0]!))), words, fresh: lines.every((raw) => added(past, raw)) ? lines : undefined };
    // It went away, but look at what is in its place now.
    const last = this.trail.at(-1), stuck = last && linesOf(snap).find((l) => stands(l.raw, words) === 'word' && added(past, l.raw) && tookPlace(last, l, words) && !tells(l.raw, words, this.act.told));
    if (stuck) {
      // Someone may add this check as it is. A time or a number would make it fail on another day.
      const write = this.redact(chunksOf(stuck.raw).find((t) => whereIn(t, words) !== 'none') ?? textOf(stuck.raw));
      return { note: m.inItsPlace(name, this.quoted(textOf(stuck.raw)), /\p{N}/u.test(write) ? undefined : JSON.stringify(write)), words, fresh: [stuck.raw], minor: true };
    }
    if (past.seen) return undefined;
    const field = snap.nodes.find((n) => n.visible && same(n.drawn));
    if (field) return { note: m.heldByField(name, this.who(field)), words };
    const button = snap.nodes.find((n) => n.visible && PRESSED.has(n.role) && (n.silent || !same(n.text)) && (same(n.name) || same(n.text)));
    return button && { note: m.namedButton(name, button.role), words };
  }
  /** Whether a line with those words went away after the last action. */
  private dropped(snap: Snapshot, words: string): boolean {
    const gone = this.past(snap, words).lost.at(-1);
    return gone !== undefined && (gone.alone || gone.word);
  }
  /** How the lines with those words have changed during this run. Earlier screens are not counted again and again while watching. */
  private past(snap: Snapshot, words: string): Past {
    const now = screenOf(snap);
    return pastOf([...this.trail, now], words, (s, next) => (s === now || next === now ? count(s, words, next) : this.counted(s, words, next)));
  }
  private counted(s: Screen, words: string, next?: Screen): Count {
    let all = this.counts.get(s);
    if (!all) this.counts.set(s, all = new Map());
    const key = `${next ? 'next' : 'all'} ${words}`;
    let c = all.get(key);
    if (!c) all.set(key, c = count(s, words, next));
    return c;
  }

  /**
   * When one of several matches is in a window and the window hides all the others, the others are left out: people see only the one. A message that happens to lie over one of two "Delete" buttons does not make the other one the right one.
   */
  private async inFront(snap: Snapshot, sel: Selector, toPress = false): Promise<Snapshot> {
    const hits = locate(snap, sel, toPress).filter((n) => n.visible);
    if (hits.length < 2) return snap;
    const up = new Map(snap.nodes.map((n) => [n.id, n.parent])), line = (n: UiNode) => { const all: string[] = []; for (let id: string | undefined = n.id; id; id = up.get(id)) all.push(id); return all; };
    const alone = snap.nodes.filter((w) => w.float).flatMap((w) => { const all = hits.filter((n) => line(n).includes(w.id)); return all.length === 1 ? all : []; });
    if (!alone.length) return snap;
    const { seen, lost, moving } = await this.uncovered(hits, sel, 'any');
    if (seen.length !== 1 || lost || moving || !alone.includes(seen[0]!)) return snap;
    // The boxes around a hidden one may have the same text.
    const keep = new Set(line(seen[0]!)), hidden = new Set(hits.filter((n) => n !== seen[0]).flatMap(line).filter((id) => !keep.has(id)));
    return { ...snap, nodes: snap.nodes.filter((n) => !hidden.has(n.id)) };
  }

  /** Whether the element is visible on the screen now, as described. sure means that the text itself was confirmed to be visible. */
  private async shows(snap: Snapshot, e: Expectation, pale: Fading = new Map()): Promise<{ check: Check; notes: string[]; sure: boolean }> {
    if (e.count === undefined) snap = await this.inFront(snap, e.visible!);
    const m = say().engine, sel = e.visible!;
    if (plainWords(sel) !== undefined && !locate(snap, sel).some((n) => n.visible)) { const more = await this.withDrawn(snap, sel.text!); if (more !== snap) { if (this.now === snap) this.now = more; snap = more; } }
    const all = locate(snap, sel).filter((n) => n.visible), fails = (check: Check) => ({ check, notes: [], sure: false });
    // If it was found by its text, or its text is compared, that text has to be visible.
    const part = sel.text !== undefined || sel.name !== undefined || e.text !== undefined ? 'text' : 'any';
    // A name that only screen readers read, such as "Delete" on a trash can icon, does not count as visible when the check is written as text.
    if (sel.text !== undefined && all.some((n) => n.silent)) {
      snap = { ...snap, nodes: snap.nodes.filter((n) => !n.silent) };
      if (all.every((n) => n.silent)) return fails(no('visible', m.pictureOnly(sel.text, all[0]!.role, flow(sel.text))));
    }
    const hits = all.filter((n) => sel.text === undefined || !n.silent);
    if (e.count === undefined) {
      const one = this.single(snap, sel);
      // If it is visible as part of a longer text, "not on the screen" would be wrong.
      if ('node' in one ? !one.node.visible : one.condition === 'exists') {
        const why = this.partly(snap, sel), name = why === undefined ? this.unread(snap, sel) : undefined;
        if (why ?? name) return fails(no(why ? 'matches' : 'visible', why ?? name));
      }
      if (!('node' in one)) return fails(one);
      if (!one.node.visible) return fails(no('visible', this.who(one.node)));
    } else if (hits.length < e.count) return fails(no('matches', [m.count(e.count, hits.length), ...(hits.length ? [] : [this.partly(snap, sel) ?? this.unread(snap, sel) ?? this.namesake(snap, sel)])].filter(Boolean).join('\n  ')));
    // With a count, every element found has to meet the other conditions.
    const wrong = (nodes: UiNode[]) => nodes.map((n) => this.agrees(n, e)).find((r) => !r.ok);
    if (e.count === undefined) { const r = wrong(hits); if (r) return fails(r); }
    // What is fading out is as good as gone. One look cannot tell it from text that is always a little see-through.
    let leaving = false;
    const fading = (n: UiNode): boolean => {
      if (n.dim === undefined || n.moving) return false;
      const was = pale.get(n.id), now = performance.now();
      if (!was) { pale.set(n.id, { dim: n.dim, at: now }); return true; }
      // People can read a message that takes seconds to fade out.
      const lost = was.dim - n.dim, spent = now - was.at;
      leaving ||= lost > 0;
      return lost > 0 && (spent < SLOW_MS || (n.dim * spent) / lost < READ_MS);
    };
    if (hits.filter(fading).length) return fails({ ...no('stable', this.who(hits[0]!)), settles: '' });
    const { seen, by, notes, moving, lost, sure } = await this.uncovered(hits, sel, part);
    if (e.count !== undefined && seen.length !== e.count) return fails(no('matches', `${m.count(e.count, seen.length)}${by ? `\n  ${m.notCountedCovered(by)}` : ''}${lost ? `\n  ${m.notCountedLost}` : ''}`));
    if (e.count === undefined && !seen.length && by === undefined) return fails(no('visible', `${m.lost(this.who(hits[0]!))}\n  ${m.scrollFirst}\n  ${m.sideways}`));
    if (e.count === undefined && !seen.length) return fails(no('visible', this.under(hits[0]!, by!)));
    const r = wrong(seen);
    if (r) return fails(r);
    // A message that came up after the action goes away by itself. Something older that goes away may make room for what the test should look for.
    if (leaving && !(this.act.before && this.agreeing(this.act.before, e).length < hits.length)) notes.push(m.leaving(describe(sel)));
    // We will know once it stops moving. If it keeps moving to the end, leave a note and go on.
    return { check: moving ? { ...no('stable', this.who(seen[0]!)), settles: '' } : { ok: true }, notes, sure: sure && !moving };
  }

  private agrees(n: UiNode, e: Expectation): Check {
    if (n.secure && e.value !== undefined) throw new UsageError(say().engine.passwordValue);
    const m = say().engine;
    const written = !n.silent && e.text !== undefined && (says(n, 'text', e.text) || (n.text === undefined && says(n, 'name', e.text)));
    const wants: [string, unknown, unknown][] = [
      ...(written ? [] : [[m.text, e.text, n.silent ? '' : squash(n.text ?? n.name)] as [string, unknown, unknown]]), [m.value, e.value, n.value],
      [m.enabled, e.enabled, n.enabled], [m.checked, e.checked, n.checked],
    ];
    for (const [label, want, got] of wants) if (want !== undefined && want !== got && !(want === '' && !got) && !(typeof want === 'string' && typeof got === 'string' && reads(want, got))) return no('matches', m.differs(label, quoted(typeof want === 'string' ? this.tell(want) : want), this.quoted(got)));
    return { ok: true };
  }

  /** No element has exactly this text. If the text is somewhere on the screen, says where. */
  private partly(snap: Snapshot, sel: Selector): string | undefined {
    const m = say().engine, words = plainWords(sel);
    if (words === undefined) return undefined;
    const field = snap.nodes.find((n) => n.visible && reads(n.drawn, words));
    if (field) return m[field.hint ? 'onlyHint' : 'onlyField'](this.tell(words), this.who(field));
    const same = (t: string | undefined) => t !== undefined && plain(t).toLowerCase() === plain(words).toLowerCase(), twin = snap.nodes.find((n) => n.visible && !n.silent && same(n.text));
    if (twin) return m.otherCase(this.tell(words), this.quoted(twin.text!));
    const line = linesOf(snap).find((l) => whereIn(l.raw, words) !== 'none');
    return line && m.within(this.tell(words), this.quoted(textOf(line.raw)));
  }
  /** If the text is only the name of a button or picture, says how to write that. */
  private unread(snap: Snapshot, sel: Selector): string | undefined {
    const words = plainWords(sel), named = words === undefined ? undefined : snap.nodes.find((n) => n.visible && (PRESSED.has(n.role) || n.role === 'image') && says(n, 'name', words));
    return named && say().engine.nameOnly(this.tell(words!), named.role, flow(this.tell(words!)));
  }
  /** Nothing matches both the role and the name: elements with the same name but another role. */
  private namesake(snap: Snapshot, sel: Selector): string | undefined {
    if (sel.role === undefined || sel.name === undefined) return undefined;
    const roles = innermost(snap, snap.nodes.filter((n) => n.visible && n.role !== sel.role && !['text', 'other', 'list', 'listitem'].includes(n.role) && says(n, 'name', sel.name!))).map((n) => n.role);
    return roles.length ? say().engine.sameName([...new Set(roles)].map((r) => `${r} ${roles.filter((x) => x === r).length}`).join(', ')) : undefined;
  }

  /** Leaves out what is completely covered by something else or cannot be reached by scrolling. Used only for elements a check has picked. lost holds the ones that cannot be reached, with their place. */
  private async uncovered(hits: UiNode[], sel: Selector, part: 'text' | 'any'): Promise<{ seen: UiNode[]; by?: string; notes: string[]; moving: boolean; lost: string; sure: boolean }> {
    const seen: UiNode[] = [], notes = new Set<string>(), m = say().engine;
    let by: string | undefined, moving = false, lost = '', sure = true;
    const ask = hits.filter((n) => !n.css), css = hits.filter((n) => n.css), done = new Map<UiNode, Inspection>();
    if (ask.length) (await this.driver.inspect(ask.map((n) => n.id), part)).forEach((r, i) => done.set(ask[i]!, r));
    for (const n of css) {
      const r = await this.driver.inspectDrawn!(n.css!);
      done.set(n, r);
      if (r.host && n.css!.as === 'inside') notes.add(m.drawnHere(describe(sel)));
    }
    const answers = hits.map((n) => done.get(n)!);
    for (const [i, n] of hits.entries()) {
      const r = answers[i]!;
      moving ||= r.moving === true;
      if (r.unreached) { lost += `${n.id} ${Object.values(n.bounds).join()} `; continue; }
      if (r.covered === 'yes') { by ??= r.by ?? m.unknown; continue; }
      // On platforms that can never tell whether something is covered, not knowing is not enough to call the check unconfirmed.
      if (r.covered === 'unsure' && r.by) sure = false;
      if (r.covered === 'unsure') notes.add(r.by ? `${m.unsure(describe(sel), r.by)}${r.far ? `. ${m.unsureFar}` : ''}` : m.unsurePlatform);
      seen.push(n);
    }
    return { seen, by, notes: [...notes], moving, lost, sure };
  }

  /** The screen with secret fields, elements typed into with secret, and elements that show a secret value again all hidden. */
  async screenshot(): Promise<Uint8Array> {
    this.begin();
    const secret = async () => {
      const snap = await this.driver.snapshot();
      const shown = innermost(snap, snap.nodes.filter((n) => this.leaks(n.text) || this.leaks(n.value) || this.leaks(n.name)));
      // We cannot know whether an unreadable area holds a secret value, so hide all of it.
      const unknown = this.secretTexts.size ? (snap.unseen ?? []).map((u) => u.id) : [], drawn = new Set<string>();
      // A text drawn with CSS is in no element, so ask for each secret and hide the element it belongs to.
      if (this.driver.drawn) for (const text of this.secretTexts.keys()) for (const { host } of await this.driver.drawn(text)) drawn.add(host);
      return [...new Set([...unknown, ...drawn, ...[...snap.nodes.filter((n) => n.secure), ...this.secrets.flatMap((sel) => locate(snap, sel)), ...shown].map((n) => n.id)])];
    };
    // If a secret value showed up in a new element while the picture was taken, throw it away and take another.
    for (let tries = 0, mask = await secret(); tries < 3; tries++) {
      const png = await this.driver.screenshot(mask), after = await secret();
      if (after.every((id) => mask.includes(id))) return png;
      mask = after;
    }
    throw new Error(say().engine.maskFailed);
  }

  /** Taps when the conditions are met. If something got in the way right before the tap, starts waiting again. */
  private async touch(sel: Selector, verb: Verb, holdMs: number, aim: Aim = 'press'): Promise<UiNode> {
    for (;;) {
      let busy: App['presses'][number] | undefined;
      const node = await this.aim(sel, verb, holdMs, aim, (n) => (busy = this.unfinished(n, sel)) !== undefined);
      if (!busy) return node;
      await this.finishing(busy, doing(verb, sel));
    }
  }

  /** The record of an earlier tap on the same button, if we do not yet know that the app has finished with it. Names are not compared, because some buttons change to "Processing" when tapped. */
  private unfinished(n: UiNode, sel: Selector): App['presses'][number] | undefined {
    // If the test names the new text of a button that changed to "Tap again to delete", the first tap has clearly worked. Waiting would let it change back.
    const own = describe(sel), words = sel.text ?? sel.name, turned = (p: App['presses'][number]) => words !== undefined && !says(p.node, 'text', words) && !says(p.node, 'name', words);
    const last = this.presses.findLast((p) => p.sel === own || (!turned(p) && (p.node.id === n.id || (n.testId !== undefined && p.node.testId === n.testId && p.node.role === n.role))));
    if (!last || !this.driver.calls) return undefined;
    if (this.driver.timers || !this.done(last).done) return last;
    this.presses = this.presses.filter((p) => p !== last);
    return undefined;
  }
  /** If a request was sent, keep watching until the time limit, since some apps keep asking whether the work is done even after the answer. If none was sent, only watch for a late one. */
  private done(last: App['presses'][number]): { done: boolean; sent: Call[]; waiting: Call[] } {
    const { sent, waiting, from } = callsAfter(this.driver.calls!(), last.at);
    return { done: !waiting.length && Date.now() >= (sent.length ? last.at + this.timeoutMs : from + Math.min(QUIET_MS, this.timeoutMs)), sent, waiting };
  }
  /**
   * Like done, but does not wait for the time to run out when it is clear that nothing more will come: every request was answered, nothing is left that can wake the app, and the screen says that the tap has worked.
   * It only waits longer than done while the browser still works on something for the app, and never longer than the time limit.
   */
  private async over(last: App['presses'][number]): Promise<{ done: boolean; sent: Call[]; waiting: Call[] }> {
    const r = this.done(last), limit = last.at + this.timeoutMs;
    if (r.waiting.length || !this.driver.timers || (r.done && Date.now() >= limit)) return r;
    const { from, open, news, heard } = callsAfter(this.driver.calls!(), last.at);
    if (!r.done && (news || open.length)) return r;
    const t = await this.driver.timers(last.at, heard), now = Date.now(), until = r.sent.length ? limit : from + Math.min(QUIET_MS, this.timeoutMs);
    // The app may go on once it has the result.
    if (t.jobs) return { ...r, done: false };
    if (r.done) return r;
    // If nothing was sent there is only a moment to win, so any timer that is left is reason enough to wait.
    const quiet = now - Math.max(heard, t.last);
    if (t.streams || t.due.some((d) => !r.sent.length || d <= until || d === Infinity) || quiet < CALM_MS) return r;
    // There are more ways to wake an app than we know. So the screen has to say that the tap has worked, and not that the app is still at it.
    const old = new Set(last.state), rest = new Set(last.state?.map(numberless)), fresh = signs(await this.look()).filter((s) => !old.has(s) && !(rest.has(numberless(s)) && TICKING.test(s)));
    if (!last.state || !fresh.length || fresh.some((s) => WORKING.test(s))) return r;
    // A number that went from 1 to 2 is the best sign. A mere "Saved" needs more quiet, and no timer of the app that runs all the time, since that may be what moves the app on.
    last.counts = new Map(fresh.filter((s) => rest.has(numberless(s))).map((s) => [s, last.counts?.get(s) ?? now]));
    return { ...r, done: t.loops ? [...last.counts.values()].some((at) => now - at >= TICK_MS) : last.counts.size > 0 || quiet >= SURE_MS };
  }

  /** Waits for the earlier work to finish so that nothing is sent twice. It fails if one answer takes longer than the time limit. */
  private async finishing(last: App['presses'][number], what: string): Promise<void> {
    const start = performance.now();
    for (;;) {
      const { done, sent, waiting } = await this.over(last), stuck = waiting.find((c) => Date.now() - c.at > this.timeoutMs), spent = performance.now() - start;
      if (stuck && spent > NEWS_MS) {
        const moved = linesOf(await this.look()).map((l) => l.raw).join('\n') !== last.was;
        if (!waiting.every((c) => listening(c, sent, moved))) throw new StepFailure(what, 'finished', say().engine.stillBusy(last.what, stuck.to), new Map([['finished', spent]]), spent);
        // A connection that waits for news never ends. If only those are left, tap and leave a note.
        this.notes.push(say().engine.stillOpen(last.what, stuck.to));
        this.presses = this.presses.filter((p) => p !== last);
      }
      if (done) this.presses = this.presses.filter((p) => p !== last);
      if (done || (stuck && spent > NEWS_MS)) { this.againMs += spent; this.fresh = undefined; return; }
      await new Promise((done) => setTimeout(done, POLL_MS));
    }
  }

  private aim(sel: Selector, verb: Verb, holdMs: number, aim: Aim, wait: (n: UiNode) => boolean): Promise<UiNode> {
    let moved = false, deaf: number | undefined;
    const needs: Condition[] = ['stable', 'enabled'], end = performance.now() + this.timeoutMs;
    if (aim === 'edit') needs.push('editable');
    return this.ready(sel, verb, needs, aim, async (n, at, exact) => {
      if (n.focused && aim === 'edit') return { ok: true }; // It already has the focus, so do not tap it again.
      if (aim === 'press' && wait(n)) return { ok: true }; // Return without tapping.
      const ears = aim === 'press' ? await this.driver.hears?.(n.id, at) : undefined;
      const place = `${ears?.page} ${describe(sel)}`, visit = ears?.visit ?? '';
      // Another script may start to listen for the whole page while we wait. That does not mean that the button is ready.
      if ((ears?.by === 'no' || (ears?.outer && deaf !== undefined)) && ears.calm < DEAF_MS && !this.deaf.has(place)) {
        // Half of the time limit is left for the tap itself and whatever is in its way. All the buttons on one page share that time. If the browser does something by itself, it may well be meant that way.
        const now = performance.now(), used = this.listened.get(visit) ?? 0;
        deaf ??= now;
        if (now < Math.min(deaf + (ears.own ? Math.min(DEAF_MS, this.timeoutMs / 2) : this.timeoutMs / 2 - used), end - 2 * POLL_MS)) return no('listening', this.who(n));
      }
      if (deaf !== undefined) { this.listened.set(visit, (this.listened.get(visit) ?? 0) + performance.now() - deaf); deaf = undefined; }
      // Do not wait again the next time this page opens.
      if (ears?.by === 'no') this.deaf.add(place);
      const was = await this.withLast(this.now), log = this.driver.events().length, start = performance.now(), clock = Date.now(), r = await this.driver.press(n.id, at, holdMs, exact);
      if (r.kind !== 'blocked') { this.before = was && texts(was); this.pressed = aim === 'edit' || TOGGLES.has(n.role) ? undefined : this.who(n); this.unheard = ears?.by === 'no' && !ears.own ? 'nobodyHeard' : ears && ears.by !== 'yes' && ears.calm < DEAF_MS ? 'tooEarly' : undefined; }
      if (r.kind !== 'blocked' && aim === 'press') {
        const what = titled(verb as 'tap', sel);
        this.start(what, true, was, log);
        this.act.at = start;
        this.act.jumped = was !== undefined && within(was, n, (x) => x.anchor === true);
        this.presses.push({ what, sel: describe(sel), node: n, at: clock, was: was ? linesOf(was).map((l) => l.raw).join('\n') : '', state: was && signs(was) });
      }
      this.fresh = undefined;
      // It may be behind a fixed bar or the edge of a scrolling box. Move it to the middle of the screen once.
      if (r.kind === 'blocked' && !moved) { moved = true; await this.driver.reveal(n.id); }
      if (r.kind === 'blocked') return no('receives-touch', `${this.who(n)}\n  ${say().engine.inTheWay(r.by)}`);
      if (r.kind === 'unknown') this.notes.push(say().engine.unsureTap(describe(sel), r.why));
      return { ok: true };
    });
  }

  /** Taps a field and changes its text. If the focus is not in that field, the driver types nothing. */
  private async edit(sel: Selector, verb: Verb, input: (node: UiNode) => Input): Promise<void> {
    this.whole();
    const start = performance.now();
    for (;;) {
      const node = await this.touch(sel, verb, 0, 'edit'), was = await this.withLast(this.now), log = this.driver.events().length, clock = Date.now(), r = await this.driver.perform(input(node));
      this.fresh = undefined;
      if (r.kind === 'refused') throw new UsageError(`${doing(verb, sel)}: ${r.why}`);
      if (r.kind !== 'blocked') {
        this.start(titled(verb as 'type', sel), false, was, log);
        if (r.kind === 'yes' && r.got !== undefined) {
          const empty = !r.got && !node.value, fate = r.taken && was ? await this.arrives(r.taken, was, empty, clock) : undefined, lost = fate ? fate === 'lost' : r.lost;
          const m = say().engine, got = this.detail === say().hidden ? m.characters([...r.got].length) : `"${this.redact(r.got)}"`, spent = performance.now() - start;
          // There is no way to check the value of a password.
          if (lost && node.secure) throw new StepFailure(doing(verb, sel), 'typed', m.dropped(got), new Map(), spent);
          const away = m.takenAway(describe(sel)), note = fate === 'unclear' ? away : m.altered(describe(sel), got);
          if (lost) this.short = { sel, node: node.id, late: r.taken && was ? () => { const by = this.now && fateOf(r.taken!, was, this.now, empty); return by === 'shown' ? '' : by === 'unclear' ? away : undefined; } : undefined, error: new StepFailure(doing(verb, sel), 'typed', `${m.dropped(got)}\n  ${m.orCheck(node.name ? `role: ${node.role}, name: ${JSON.stringify(this.redact(node.name))}` : node.testId ? `id: ${JSON.stringify(node.testId)}` : `role: ${node.role}`, this.detail === say().hidden ? '...' : JSON.stringify(this.redact(r.got)))}`, new Map(), spent) };
          else if (fate !== 'shown') this.notes.push((this.altered = { sel, node: node.id, note }).note);
        }
        return this.settle();
      }
      const spent = performance.now() - start;
      if (spent > this.timeoutMs) throw new StepFailure(doing(verb, sel), 'focused', r.by, new Map([['focused', spent]]), spent);
      // If another field still has the focus after the screen has settled, waiting will not bring it back. Tap again, as a person would.
      const snap = await this.look(SETTLE_MS), own = locate(snap, sel);
      if (!snap.nodes.some((n) => n.focused && n.editable && !own.includes(n))) await this.ready(sel, verb, ['enabled', 'editable', 'focused'], 'edit');
    }
  }

  /** Waits for the text that the app took out of the field to show up. As long as a server has not answered, it may still be on its way. */
  private async arrives(taken: string[], before: Snapshot, empty: boolean, clock: number): Promise<'shown' | 'unclear' | 'lost'> {
    /** Since when each number that may tell of it has been there. */
    let seen = new Map<number, number>();
    for (const start = performance.now(); ; ) {
      const snap = await this.look(), fate = fateOf(taken, before, snap, empty), now = performance.now(), spent = now - start, waiting = this.driver.calls ? callsAfter(this.driver.calls(), clock).waiting.length > 0 : false;
      if (typeof fate === 'string' && fate !== 'lost') return fate;
      seen = new Map(typeof fate === 'string' ? [] : fate.counts.map((n) => [n, seen.get(n) ?? now]));
      if ([...seen.values()].some((t) => now - t >= TICK_MS)) return 'unclear';
      // A number that has just come up is given the time to show that it is not a clock.
      if (spent >= (waiting ? this.timeoutMs : Math.min(NEWS_MS, this.timeoutMs)) + (seen.size ? TICK_MS : 0)) return 'lost';
      await this.driver.waitForChange(snap.revision, POLL_MS);
    }
  }

  private single(snap: Snapshot, sel: Selector, aim?: Aim, verb?: Verb): { node: UiNode } | Extract<Check, { ok: false }> {
    const hits = locate(snap, sel, !!aim), m = say().engine;
    if (!hits.length && sel.row !== undefined) return this.notInRow(snap, sel, aim, verb);
    if (!hits.length) {
      const near = lookalikes(snap, sel).map((n) => `\n    - ${this.who(n)}`).join('');
      const unseen = snap.unseen?.length ? `\n  ${m.unreadable(snap.unseen.map((u) => u.what).join(', '))}` : '';
      const want = sel.name ?? sel.text ?? sel.field, aside = want && snap.nodes.find((n) => reads(n.aside, want));
      const silent = aside ? `\n  ${m.silent(this.who(aside))}` : '';
      // A picture button is found by its name, not by a text that nobody can see.
      const words = plainWords(sel), named = aim === 'press' && verb && words !== undefined ? snap.nodes.find((n) => n.visible && PRESSED.has(n.role) && says(n, 'name', words)) : undefined;
      if (named) return no('exists', m.pressByName(this.tell(words!), named.role, verb!, flow(this.tell(words!)))) as Extract<Check, { ok: false }>;
      return no('exists', `${m.lookingFor(describe(sel))}${silent}${near ? `\n  ${m.similar}${near}` : blank(snap) ? `\n  ${m.blank}` : this.others(snap, aim)}${unseen}`) as Extract<Check, { ok: false }>;
    }
    if (hits.length > 1) {
      const row = rowName(snap, sel, hits, !!aim), one = Object.entries(sel).map(([k, v]) => `${k}: ${flow(v!)}`).join(', ');
      return no('unique', `${m.candidates(hits.length)}\n${hits.slice(0, 5).map((n) => `    - ${this.who(n)}`).join('\n')}${row !== undefined && !this.leaks(row) && sel.field === undefined ? `\n  ${m.sayRow(`{ ${this.tell(one)}, row: ${flow(row)} }`)}` : ''}`) as Extract<Check, { ok: false }>;
    }
    return { node: hits[0]! };
  }

  /** Why nothing was found in the row that the test names. */
  private notInRow(snap: Snapshot, sel: Selector, aim?: Aim, verb?: Verb): Extract<Check, { ok: false }> {
    const m = say().engine, found = byRow(snap, sel, !!aim), row = this.tell(sel.row!), refuse = (condition: Condition, detail: string) => no(condition, `${m.lookingFor(describe(sel))}\n  ${detail}`) as Extract<Check, { ok: false }>;
    if ('lost' in found) {
      const longer = found.lost === 'missing' && linesOf(snap).find((l) => whereIn(l.raw, sel.row!) !== 'none');
      return refuse(found.lost === 'missing' || found.lost === 'apart' ? 'exists' : 'unique', longer ? m.rowLonger(row, this.quoted(textOf(longer.raw))) : m.rowLost[found.lost](row));
    }
    const parts = rowsOf(snap).parts(found.row), named = aim === 'press' && verb && sel.text !== undefined ? parts.find((n) => n.visible && PRESSED.has(n.role) && says(n, 'name', sel.text!)) : undefined;
    if (named) return no('exists', m.pressByName(this.tell(sel.text!), named.role, verb!, `${flow(this.tell(sel.text!))}, row: ${flow(row)}`)) as Extract<Check, { ok: false }>;
    const all = parts.flatMap(wordsOf);
    return refuse('exists', m.rowHas(row, [...new Set(all)].slice(0, 8).map((t) => `"${this.redact(t).slice(0, 40)}"`).join(', ')));
  }

  /** When nothing similar exists either: the names of the buttons and the fields that are on the screen instead, so that nobody has to guess them. The kind that the step was looking for comes first. */
  private others(snap: Snapshot, aim?: Aim): string {
    const m = say().engine, shown = snap.nodes.filter((n) => n.visible), list = (kind: 'buttons' | 'fields'): string => {
      const called = shown.filter((n) => (kind === 'fields' ? FIELDS : PRESSED).has(n.role)).map((n) => { const name = squash(n.name ?? n.text); return name ? `"${this.redact(name).slice(0, 40)}"` : n.testId ? `id="${n.testId}"` : m.unnamed; });
      if (!called.length) return kind === (aim === 'edit' ? 'fields' : aim && 'buttons') ? `\n  ${m[kind === 'fields' ? 'noFields' : 'noButtons']}` : '';
      return `\n  ${m[kind](called.slice(0, 8).join(', '), called.length > 8 ? m.more(called.length - 8) : '')}`;
    };
    return aim === 'edit' ? list('fields') + list('buttons') : list('buttons') + list('fields');
  }

  /** Waits until all conditions are met. With act, runs it the moment they are, and keeps waiting if act refuses. */
  private async ready(sel: Selector, verb: Verb, needs: Condition[], aim: Aim | undefined, act?: (n: UiNode, at: Point, exact: boolean) => Promise<Check>): Promise<UiNode> {
    let last: { id: string; bounds: Rect } | undefined;
    let found: UiNode | undefined;
    await this.until(doing(verb, sel), async (snap) => {
      snap = await this.inFront(snap, sel, !!aim);
      let one = this.single(snap, sel, aim, verb), spot: Point | undefined;
      // "Buy bread" may be only one line of an element. Tap where that line is drawn, because there may be a button in the middle of the element.
      if (act && aim === 'press' && !('node' in one) && one.condition === 'exists' && plainWords(sel) !== undefined && this.driver.lineAt) {
        const whole = this.single(snap, sel), same = 'node' in whole && whole.node.visible ? piecesOf(whole.node, sel.text!) : [], line = same[0];
        if (same.length > 1 && 'node' in whole) return no('unique', say().engine.sameLines(same.length, this.who(whole.node)));
        if (line !== undefined && 'node' in whole && (spot = await this.driver.lineAt(whole.node.id, line))) one = whole;
      }
      if (!('node' in one)) return one;
      const n = one.node, who = this.who(n), yet = n.unsupported ? `\n  ${n.unsupported === 'upload' ? say().engine.unsupported.upload : this.toChoose(snap, n, verb)}` : '';
      if (!n.visible && !(act && n.faint)) return no('visible', who + yet);
      const part = visiblePart(n.bounds, snap.viewport);
      if (!part) { await this.driver.reveal(n.id); return no('in-view', who); }
      const still = (snap.settled && !n.moving) || (last?.id === n.id && same(last.bounds, n.bounds));
      last = { id: n.id, bounds: n.bounds };
      if (needs.includes('stable') && !still) return no('stable', who);
      if (needs.includes('enabled') && !n.enabled) return no('enabled', who);
      if (needs.includes('editable') && !n.editable) {
        const words = sel.text ?? sel.name, field = words !== undefined && locate(snap, { field: words }).some((f) => f.editable);
        return no('editable', `${who}${field ? `\n  ${say().engine.labelled(words!)}` : ''}${yet}`);
      }
      if (needs.includes('focused') && !n.focused) return no('focused', who);
      if (spot && !visiblePart({ ...spot, width: 1, height: 1 }, snap.viewport)) { await this.driver.reveal(n.id); return no('in-view', who); }
      if (act) { const r = await act(n, spot ?? center(part), spot !== undefined); if (!r.ok) return r; }
      found = n;
      return { ok: true };
    }, () => sel);
    return found!;
  }

  /** What to write for a select box or one of its lines. */
  private toChoose(snap: Snapshot, n: UiNode, verb: Verb): string {
    const m = say().engine, up = new Map(snap.nodes.map((x) => [x.id, x]));
    let box: UiNode | undefined = n;
    while (box && box.role !== 'combobox') box = box.parent === undefined ? undefined : up.get(box.parent);
    // Apps that draw their own list keep the real box out of sight.
    if (verb === 'choose' || (box && !box.visible)) return m.hiddenBox;
    return m.chooseInstead(box ? this.lineFor('from', box) : '...', box && box !== n && n.text ? flow(this.redact(n.text)) : '...');
  }

  /** keep: what this step is looking for, if a window that is in its way may be closed. */
  private async until(what: string, check: (snap: Snapshot) => Check | Promise<Check>, keep?: () => Selector | undefined): Promise<void> {
    const start = performance.now(), deadline = this.begin();
    const waited = new Map<Condition, number>();
    for (;;) {
      const t = performance.now();
      const snap = this.recent() ?? await this.driver.snapshot();
      this.now = snap;
      const r = await check(snap);
      if (r.ok) return;
      this.fresh = undefined;
      const left = deadline - performance.now();
      // Not listening is no reason to fail. The next check taps it anyway.
      if (left <= 0 && r.condition !== 'listening') {
        if (r.settles !== undefined) { if (r.settles) this.notes.push(r.settles); return; }
        waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
        throw new StepFailure(what, r.condition, r.detail + this.since(snap, r.condition) + this.stillOpen(snap), waited, performance.now() - start);
      }
      const wanted = r.settles === undefined && !['stable', 'listening'].includes(r.condition) ? keep?.() : undefined, closing = wanted && this.target.popups?.length ? await this.closePopup(snap, wanted) : undefined;
      if (closing) {
        this.fresh = undefined;
        // The page may stand still from here on, so do not wait for it to change.
        if (closing === 'soon') await new Promise((done) => setTimeout(done, POLL_MS));
        waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
        continue;
      }
      // Movement only shows by comparing with the very next frame. Everything else changes only when the screen does.
      if (r.until !== undefined) {
        // It already holds. All that is left is to watch until the set time, so read slowly even if the screen never stops changing.
        const rest = Math.max(1, Math.min(left, r.until - performance.now()));
        await Promise.all([this.driver.waitForChange(snap.revision, rest), new Promise((done) => setTimeout(done, Math.min(rest, WATCH_MS)))]);
      } else if (r.condition === 'listening') await new Promise((done) => setTimeout(done, POLL_MS)); // The screen does not change when an app starts listening.
      else if (r.condition !== 'stable') await this.driver.waitForChange(snap.revision, Math.min(left, this.drawn?.revision === snap.revision ? this.drawn.gap : left));
      waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
    }
  }

  /** Closes a window that the config file lists under popups, once in each step. soon: it is there, but its button is not ready yet. */
  private async closePopup(snap: Snapshot, keep: Selector): Promise<'closed' | 'soon' | undefined> {
    for (const p of this.target.popups ?? []) {
      const found = this.shut.has(p) ? undefined : closerOf(snap, p, keep), m = say().engine, words = titleOf(p.visible);
      if (!found) continue;
      if ('why' in found) { this.unshut.set(p, m.notClosed[found.why](words, titleOf(p.tap))); continue; }
      const n = found.tap, part = visiblePart(n.bounds, snap.viewport);
      if (!n.enabled) continue;
      if (!part) { await this.driver.reveal(n.id); return 'soon'; }
      const was = this.closer;
      this.closer = n;
      if ((!snap.settled || n.moving) && !(was?.id === n.id && same(was.bounds, n.bounds))) return 'soon';
      const ears = await this.driver.hears?.(n.id, center(part));
      if (ears?.by === 'no' && ears.calm < DEAF_MS) return 'soon';
      if ((await this.driver.press(n.id, center(part), 0, false)).kind === 'blocked') continue;
      this.shut.add(p);
      this.unshut.set(p, m.notClosed.stays(words, titleOf(p.tap)));
      this.closed.push(say().run.closed(words));
      return 'closed';
    }
    return undefined;
  }
  /** Why a window of the config file is still there. */
  private stillOpen(snap: Snapshot): string {
    return [...this.unshut].filter(([p]) => locate(snap, p.visible).some((n) => n.visible)).map(([p, why]) => {
      // Its button was tapped, but that did not close it. So the result must not say that it was closed.
      if (this.shut.has(p)) this.closed.splice(this.closed.lastIndexOf(say().run.closed(titleOf(p.visible))), 1);
      return `\n  ${why}`;
    }).join('');
  }

  /** What has changed on the screen since the last tap, for when something is missing or has another value. */
  private since(snap: Snapshot, condition: Condition): string {
    if (!this.before || !['exists', 'visible', 'matches'].includes(condition)) return '';
    const m = say().engine, now = texts(snap), added = [...now].filter((t) => !this.before!.has(t));
    if (added.length) return `\n  ${m.appeared(added.slice(0, 5).map((t) => `"${this.redact(t).slice(0, 80)}"`).join(', '), added.length > 5 ? m.more(added.length - 5) : '')}`;
    // A text that came up and went away again is a change too, and so is one that CSS draws.
    return this.pressed && !this.drawn?.all.length && now.size === this.before.size && !this.act.told.some((t) => t.fresh) ? `\n  ${m.lastTapped(this.pressed)}${this.unheard ? `\n  ${m[this.unheard]}` : ''}` : '';
  }

  private async look(settleMs = 0): Promise<Snapshot> {
    const snap = this.now = await this.driver.snapshot(settleMs);
    this.fresh = { snap, at: performance.now() };
    return snap;
  }

  private recent(): Snapshot | undefined {
    return this.fresh && performance.now() - this.fresh.at < FRESH_MS ? this.fresh.snap : undefined;
  }

  /** Waits until the screen settles. If it never stops moving, leaves a note and goes on. */
  private async settle(): Promise<void> {
    const snap = await this.look(SETTLE_MS);
    if (!snap.settled && !snap.calm) this.notes.push(say().engine.restless(SETTLE_MS / 1000));
    // A page that loads many small files would leave a line for each of them.
    const late = snap.unfinished ?? [];
    if (late.length) this.notes.push(say().engine.unfinished(SETTLE_MS / 1000, late.length, late.slice(0, 3).join(', '), late.length > 3 ? say().engine.more(late.length - 3) : ''));
  }
}

/** Text that was checked as visible after the last action. fresh: it was not there before. */
interface Told { text: string; fresh: boolean }
/**
 * Whether a new line is the message that was also checked as visible. Checking the title "Cart" does not mean checking "Error while removing from Cart".
 * If that text was there before the action, it has to have the words too: a new box that starts with "Cart" as well is not the title that was checked.
 */
const tells = (raw: string, words: string, told: readonly Told[]) => told.some(({ text: t, fresh }) => !reads(t, words) && (fresh || plain(t).toLowerCase().includes(plain(words).toLowerCase())) && (whereIn(raw, t) === 'alone' || reads(textOf(raw), t)));
const alike = (a: Selector, b: Selector) => plain(describe(a)) === plain(describe(b));
/** The text of a check that has nothing but text. With a role, an ID or a row, only that element counts. */
/** The step that answers this question. */
export const answering = (words: string): string => `- dialog: { text: ${flow(words)}, answer: accept }`;
const asking = (words: string) => new Asked(say().engine.asking(words, answering(words)));
const plainWords = ({ text, id, role, name, field, row }: Selector): string | undefined => (id === undefined && role === undefined && name === undefined && field === undefined && row === undefined ? text : undefined);
/** Elements where the words stand on their own. "Not visible" searches more widely than "visible" (lines.ts). */
const present = (snap: Snapshot, sel: Selector): UiNode[] => {
  const words = plainWords(sel);
  if (words === undefined) return locate(snap, sel).filter((n) => n.visible);
  return linesOf(snap).filter((l) => stands(l.raw, words) === 'alone').map((l) => holder(snap, l, words).node);
};
/** Whether the element itself or anything around it is like that. */
const within = (snap: Snapshot, node: UiNode, is: (n: UiNode) => boolean): boolean => {
  const byId = new Map(snap.nodes.map((n) => [n.id, n]));
  for (let at: UiNode | undefined = node; at; at = at.parent === undefined ? undefined : byId.get(at.parent)) if (is(at)) return true;
  return false;
};
/** No text, no picture and no button. If some area cannot be read, the screen is not called blank. */
const blank = (snap: Snapshot): boolean => !snap.unseen?.length && !snap.nodes.some((n) => n.visible && (n.text || n.role !== 'other'));
/** What people can see: each line, and each button, link and field with its state. */
const signs = (snap: Snapshot): string[] => [...linesOf(snap).map((l) => l.raw), ...snap.nodes.filter((n) => n.visible && !['text', 'other', 'list', 'listitem'].includes(n.role)).map((n) => `${n.role} ${n.checked ?? ''} ${n.enabled} ${n.value ?? ''}\n${n.name ?? n.text ?? ''}`)];
const numberless = (s: string): string => s.replace(/\d[\d.,]*/g, '#');
const TOGGLES: ReadonlySet<UiNode['role']> = new Set<UiNode['role']>(['checkbox', 'radio', 'switch']);
/** The text shown on the screen. Wrappers are left out: only the innermost elements that hold text themselves count. */
const texts = (s: Snapshot): Set<string> => {
  const has = s.nodes.filter((n) => n.visible && n.text), outer = new Set(has.map((n) => n.parent));
  return new Set(has.filter((n) => !outer.has(n.id)).map((n) => n.text!));
};
/** A text as a value inside { } in YAML. */
const flow = (s: string) => (/^\p{L}[\p{L}\p{N} ]*$/u.test(s) && !/^(?:true|false|yes|no|on|off|null)$|\s$/i.test(s) ? s : JSON.stringify(s));
const squash = (s: string | undefined) => s?.replace(/\s+/g, ' ').trim();
const quoted = (v: unknown) => { const s = JSON.stringify(v) ?? say().nothing; return s.length > 300 ? `${s.slice(0, 300)}…` : s; };
