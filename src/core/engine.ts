import { say } from '../i18n/index.ts';
import { plain, reads, numberless } from './alike.ts';
import { added, aftermath, cameUp, cameWith, chunksOf, count, holder, inDialog, inRow, isOwn, judge, known, linesOf, linesWith, mayRoll, newsIn, only, otherTime, pastOf, picturesIn, replaced, sameLine, sameScreen, saysDoing, saysLeave, saysRefused, saysRule, saysTrouble, screenOf, stands, stays, textOf, toldOf, tookPlace, turned, whereIn, without, type Came, type Count, type Past, type Screen } from './lines.ts';
import { Asked, NotTested, OpenFailure, ToolError, UsageError } from './errors.ts';
import { FIELDS, PRESSED, describe, byRow, describeNode, innermost, locate, locateAll, lookalikes, piecesOf, rowName, says, sound, titleOf, wordsOf, type Selector } from './locate.ts';
import { rowsOf } from './rows.ts';
import { Saved, wrote } from './saved.ts';
import { Search } from './search.ts';
import { dropRest, hideIn, hideTorn, spareFor, traces, withoutPiece } from './secrets.ts';
import { callsAfter, listening } from './traffic.ts';
import type { Stale, Task } from './advice.ts';
import { fateOf } from './taken.ts';
import { holdsValue, writings } from './written.ts';
import { closerOf, inPopup, unlisted, type Popup } from './popups.ts';
import type { Inspection, DeviceEvent, Drawn, AppTarget, Call, Driver, Input, Key, OpenOptions, Option, Point, Rect, Snapshot, UiNode } from './types.ts';

/** Conditions to meet before an action, checked from top to bottom. */
export type Condition = 'exists' | 'unique' | 'visible' | 'in-view' | 'stable' | 'enabled' | 'editable' | 'listening' | 'receives-touch' | 'focused' | 'matches' | 'responding' | 'finished' | 'typed' | 'offered' | 'asked';

/** What is done to an element. The names match the ones in the message files. */
type Verb = 'tap' | 'longPress' | 'type' | 'clear' | 'choose' | 'scrollTo' | 'check';
/** How many elements of earlier screens are kept in all. */
const KEPT = 100_000;
const total = (c: Count): number => [...c.alone.values()].reduce((a, b) => a + b, 0);
/** The same check without what the app may change back by itself. */
const stateless = (e: Expectation): Expectation => ({ ...e, checked: undefined, value: undefined });
const stateOf = (n: UiNode, e: Expectation): string => JSON.stringify([e.checked !== undefined && !!n.checked, e.value !== undefined && (n.value ?? '')]);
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
  /** What is to stay the way it is, for an action that must not change anything. It has to be visible right before the action and after it. */
  still?: Selector;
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
/** A box that an app checks and then unchecks again does so within this time after the action, or right after the answer of the server. */
const BACK_MS = 500, ANSWERED_MS = 150;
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
/** The same for a comment that others see later. The Korean words mean: approval, review. */
const JUDGED = /\b(?:approv\w*|moderat\w*|under review|in review)\b|\uc2b9\uc778|\uac80\ud1a0|\uc2ec\uc0ac/iu;
/** A button that leads to the rest of a list: a page number, or words for "next" or "more". The others are Korean, Japanese and Chinese. */
const PAGER = /^(?:\d{1,4}|(?:next|older|newer|(?:load|show|see|view) (?:more|all|older|newer)|more)\b.*|\ub2e4\uc74c.*|.*\ub354 ?\ubcf4\uae30.*|.*(?:\ubaa8\ub450|\uc804\uccb4) ?\ubcf4\uae30.*|\u6b21\u3078?|.*\u3082\u3063\u3068.*|\u4e0b\u4e00\u9875|.*\u66f4\u591a.*)$/iu;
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
type Check = { ok: true; left?: Left } | { ok: false; condition: Condition; detail: string; settles?: string; until?: number; /** An element that lies where the keyboard of the device may be. */ under?: UiNode };
/** "Not visible" holds, but there is something to tell. */
interface Left { note: string; /** Not worth telling if the test has checked some text that is new since the last action. */ minor?: boolean; words?: string; /** Lines that appeared after the last action. Missing if some of the lines were there before it. */ fresh?: string[] }
/** Why the element is being looked for. When it cannot be found, this decides which kind of elements on the screen to list. */
type Aim = 'press' | 'edit';
/** How see-through the checked elements were when they were first seen, by id. */
type Fading = Map<string, { dim: number; at: number }>;
const no = (condition: Condition, detail = ''): Extract<Check, { ok: false }> => ({ ok: false, condition, detail });
/** A stop with a known reason. Any other error is the tool's own fault. */
export const isKnown = (e: unknown): boolean => e instanceof StepFailure || e instanceof NotTested || e instanceof OpenFailure || e instanceof ToolError;

/** The screen without its toasts. The same one if there is none on it. */
const lasting = (snap: Snapshot): Snapshot => (snap.nodes.some((n) => n.toast) ? { ...snap, nodes: snap.nodes.filter((n) => !n.toast) } : snap);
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
  /** What the field held right after typing, if the driver can tell. */
  wrote?: string;
  /** The note to give at the end if the last check that holds is about a field that the app has put away since, so nothing has seen what is there now. */
  unseen?: string;
  /** When the action started. */
  at: number;
  /** The same by the device's clock. */
  clock: number;
  /** When the action was over, by the same clock. On a phone, a tap takes a while. */
  over: number;
  /** The screen right before the action. Missing if the app was just opened. */
  before?: Snapshot;
  /** Whether it was a tap. Whether typed text went in is checked separately. */
  tapped: boolean;
  /** When the question that the app asked was answered with no, by both clocks. */
  declined?: { at: number; clock: number };
  /** How many app log entries there were when the action started. Used to find the alerts that came after it. */
  log: number;
  /** "Visible" and "not visible" checks that must hold on the same screen. */
  shown: { e: Expectation; /** Text that appeared after the action. It may be a message that goes away by itself. */ grew: boolean; /** The lines on the screen when it was checked. */ raws: string[]; /** The elements that were checked. */ nodes: UiNode[]; /** The lines that came up in one box with it, if they may go away with it. */ box: string[]; /** How it came up. page: with another screen. Missing if the screen before it is not known. */ as?: Came | 'page'; /** Whether it was in a row of a list or a table on such a new screen. */ row?: boolean; /** What came up with it in a row of a list or in a part of the page. */ added?: Added }[];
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
  /** A check has told already that an earlier run may have saved it. */
  stale?: 'all' | 'ai';
  /** Which tap it was, counted from the start of the test. */
  deed?: number;
  /** The name of the step, if the screen was scrolled after the action. */
  swiped?: string;
  /** Whether some check holds now that did not hold before the action. */
  changed: boolean;
  /** Whether the test says that nothing is to change: with still, or with "Cancel" as the answer to a question. */
  calm?: boolean;
  /** Whether a line that was not there before the action has been checked as visible. */
  renewed?: boolean;
  /** Whether a link to another place on the same screen was tapped. */
  jumped?: boolean;
  /** What else to check when only "not visible" was checked. */
  alone?: string;
  /** Whether a check failed. */
  broken?: boolean;
}

/**
 * Something new in a list or in the page. typed: what the test has typed and is in it. pending: it says that it is not there to stay, such as "Uploading". listed: it is one of a list.
 * rest: the lines besides it. then: the lines from before it came up. pictures: how many there were besides it. within: the ids of what was around it.
 */
interface Added { typed: string[]; pending: boolean; listed: boolean; rest: string[]; then: readonly string[]; pictures: number; within: string[] }

/** What the test has seen and typed between opening the app and opening it again. */
interface Visit { /** The screen when the app had opened. whole: nothing was on its way any more. */ first?: { snap: Snapshot; at: number; whole: boolean }; /** The screens right before each action. */ screens: Seen[]; typed: Typed[]; params: string }
/** whole: every request of the app had been answered by then, so nothing was missing on the screen. */
/** age: how long after the app was opened. */
interface Seen { snap: Snapshot; raws: string[]; whole: boolean; age: number }
/** A line that came up. ms: for how long it was there. up: since when it is there now. last: when it came up last. alert: it is a message, not a part of the page. spot: its place in the page. within: the ids of what is around it. fine: the app has done the work after all, or the line may only have been scrolled out of view. */
interface Line { ms: number; up?: number; last: number; alert?: boolean; spot?: number; within?: string[]; fine?: boolean }
/** at: how many screens there were before the text was typed or chosen. chosen: it is one of the options of the app. */
interface Typed { text: string; at: number; chosen?: true; /** What a note says must not depend on it. */ secret?: true }

const noAct = (): Act => ({ what: '', at: performance.now(), clock: Date.now(), over: Date.now(), tapped: false, log: 0, shown: [], gone: [], told: [], left: [], faded: new Set(), seen: false, checked: false, changed: true });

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
    ...(d.behind && { behind: () => within(() => d.behind!(), limit()) }),
    ...(d.closeKeyboard && { closeKeyboard: (node?: string) => within(() => d.closeKeyboard!(node), limit()) }),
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
  /** What is left to do about some of the notes. */
  readonly tasks: Task[] = [];
  /** Checks that hold because of a value that an earlier run may have saved. */
  readonly stale: Stale[] = [];
  /** The number of the step that is running. While waiting for late answers, the one that the check belongs to. */
  at = 0;
  /** The value typed or compared in the step that just finished. Never a secret value. */
  detail?: string;
  /** What people see as the name of the field that the step typed into. */
  into?: string;
  /** What the report has to say about the step that just finished, although nothing is wrong with it. */
  remark?: string;
  /** All that came up after the last tap, if the message of the failure only has a part of it. */
  allNews?: string;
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
  /** The same screens without their toasts. */
  private readonly lasting: Screen[] = [];
  /** The same screens as they were read, to see what was in a row. A page with 5,000 elements takes about 3 MB, so the oldest ones are let go. */
  private readonly read: (Snapshot | undefined)[] = [];
  /** For each check of a row, how many of those screens have been looked at, and how many lines had the words of the row when it was last in the row. Missing if it never was. */
  private readonly inRows = new Map<string, { at: number; lines?: number }>();
  private readonly counts = new WeakMap<Screen, Map<string, Count>>();
  /** Extra time spent watching for late changes after a check already held. */
  watchedMs = 0;
  /** Time spent waiting for earlier work to finish before tapping the same button again. */
  againMs = 0;
  /** Taps since the app was opened that the app may not have finished handling. */
  private presses: { what: string; sel: string; node: UiNode; /** Time by the device's clock. */ at: number; /** The lines of the screen right before the tap. */ was: string; /** What people could see then. */ state?: string[]; /** Before a later action, the screen said that the tap had worked. By now the test may have come back to where it was. */ worked?: boolean; /** The lines in which only a number has changed since, and when each was first seen. */ counts?: Map<string, number> }[] = [];
  /** Messages that may go away by themselves: checked text that was added to a screen that otherwise stayed the same. */
  private readonly raised: Selector[] = [];
  /** A field that did not take all of the text. If the next step checks the value left in it, the test is about the app blocking the input. */
  short?: { sel: Selector; node: string; error: StepFailure; /** What to report instead if the text has shown up on the screen by now. Empty if there is nothing to report. */ late?: () => string | undefined };
  private altered?: { sel: Selector; node: string; note: string };
  /** A select box that did not keep the line we chose. instead: what it shows, or undefined if the chosen line is there after all. */
  private picked?: { sel: Selector; node: string; instead: (s: Snapshot) => string | undefined; note: (left: string) => string };
  private act: Act = noAct();
  /** The line that is being chosen from a list. */
  private option?: string;
  /** Since the app was opened last. */
  private visit: Visit = { screens: [], typed: [], params: '' };
  /** A note about an action that is held back, since the app is opened again right after it. visit: the time before that. */
  private owed?: { note: string; visit: Visit; deed?: number; outdone?: 'all' | 'ai' };
  /** The step that is running, and a promise that resolves when it ends. */
  private running?: { what: string; done: Promise<unknown> };
  private readonly secretTexts: Map<string, string[]>;
  private readonly forAi: boolean;
  private readonly target: AppTarget;
  private readonly secrets: Selector[] = [];
  /** The text shown right before the last tap. When something fails, it tells what has changed since. */
  private before?: Set<string>;
  /** The text that has come up since the last tap: when it was first seen, for how long it was there, and since when it is there now. */
  private readonly came = new Map<string, { at: number; ms: number; up?: number }>();
  /** The same for whole lines. An error with a close button is one line, but no text of its own. absent: lines from before the tap that have been gone since then. last: when it came up last. */
  private lines?: { before: Set<string>; absent: Set<string>; came: Map<string, Line> };
  /** The words that the test has found on the screen since the last tap, and those that must not be there. */
  private expected: string[] = [];
  private unwanted: string[] = [];
  /** How many taps there were. */
  private deeds = 0;
  /** The last step that did something to the app. typed: it was typing, and apps check a text while it is typed. */
  private deed = { what: '', at: 0, typed: false };
  /** Notes that come last: if nothing in the test could be confirmed, the first note says why. */
  private readonly asides: string[] = [];
  /** Finds what may only be on the screen because an earlier run has saved it. */
  private readonly saved = new Saved(KEPT, (snap, e) => { const all = this.agreeing(snap, e); return e.count === undefined || all.length === e.count ? all : []; }, (s) => this.hideKnown(s) !== s);
  /** The last screen that was read for that. */
  private followed?: number;
  /** The last element tapped. Checkboxes and fields are left out, since tapping them does not change any text. */
  private pressed?: string;
  /** Why the last tap may have gone unheard. */
  private unheard?: 'nobodyHeard' | 'tooEarly';
  /** How many app log entries there were right before the last tap. */
  private tapLog = 0;
  /** Pages and elements where nothing listened even after waiting. Do not wait for them again. */
  private readonly deaf = new Set<string>();
  /** How long we have waited on each opened page for its buttons to listen. */
  private readonly listened = new Map<string, number>();
  private now?: Snapshot;
  /** The answers that came until then are on that screen. By the device's clock. */
  private readAt = 0;
  /** The screen read after the last action. The next step uses it instead of reading again. */
  private fresh?: { snap: Snapshot; at: number };

  /** When the current step has to be finished. */
  private deadline = 0;
  private frozen = false;

  constructor(driver: Driver, target: AppTarget, timeoutMs = 10_000, noAnswerMs = NO_ANSWER_MS, /** Values that will be typed later. */ secrets: readonly string[] = [], /** An AI tool reads what comes out of here. */ forAi = false) {
    this.forAi = forAi;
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
    const log = this.driver.events().length;
    try { await work(); } catch (e) { if (!(e instanceof Asked) || !this.reached) throw e; }
    if (this.driver.events().slice(log).some((e) => e.leaving)) this.closed.push(say().run.left);
  }
  private reached = false;
  /** The popups of the config file that this step has closed, and why it could not close others. */
  private readonly shut = new Set<Popup>();
  private readonly unshut = new Map<Popup, string>();
  /** The button that closes a popup, as it was the last time. */
  private closer?: UiNode;
  /** The windows that were closed because the config file says so, or because the test went to another page, for the result. */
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
      this.tellTrouble();
      this.before = this.lines = undefined;
      this.presses = [];
      const { params = {} } = options, { visit } = this;
      this.start(say().step.open, false, undefined, { opening: true });
      this.saved.opened();
      this.visit = { screens: [], typed: [], params: JSON.stringify(params) };
      // Another page of the app may have the text without anything having been saved.
      if (visit.params !== this.visit.params) this.settleUp();
      // Whatever the test before this one has left open is not for this one to answer.
      if (!this.opened) await this.driver.asks?.answer(false);
      const left = this.driver.asks?.open();
      if (left !== undefined) throw asking(left);
      this.opened = true;
      this.params = options.params;
      await this.driver.open(this.target, { reset: options.reset ?? false, params: params });
      this.act.at = performance.now();
      this.begin();
      await this.settle();
      if (this.now) this.visit.first = { snap: this.now, at: performance.now(), whole: !this.driver.calls || !callsAfter(this.driver.calls(), 0).waiting.length };
    }, true);
  }
  private opened = false;

  tap(sel: Selector): Promise<void> { return this.step(doing('tap', sel), async () => { this.whole(); await this.touch(sel, 'tap', 0); await this.settle(); }); }
  longPress(sel: Selector): Promise<void> { return this.step(doing('longPress', sel), async () => { this.whole(); await this.touch(sel, 'longPress', LONG_PRESS_MS); await this.settle(); }); }

  type(sel: Selector, text: string, options: { secret?: boolean } = {}): Promise<void> {
    return this.step(doing('type', sel), () => {
      if (options.secret) { this.secrets.push(sel); this.hide(text); }
      return this.edit(sel, 'type', (node) => {
        this.masked = options.secret === true || node.secure === true;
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
      this.option = option;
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
        const log = driver.events().length, clock = Date.now(), r = await driver.choose!(n.id, at, one.index, one.o.label);
        this.fresh = undefined;
        if (r.kind === 'blocked') {
          if (!moved) { moved = true; await driver.reveal(n.id); }
          // Some apps lay their own list over the real box, and make the real one transparent.
          return no('receives-touch', `${who}\n  ${m.inTheWay(r.by)}${n.dim === 0 ? `\n  ${m.hiddenBox}` : ''}`);
        }
        this.from(was, log);
        this.pressed = this.unheard = undefined;
        this.start(say().step.choose(Object.values(sel).join(' '), under === undefined ? option : `${under} > ${option}`), true, was, { log, clock });
        this.visit.typed.push({ text: option, at: this.visit.screens.length, chosen: true });
        this.saved.type(n, option, clock, { step: this.at, deeds: this.deeds });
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
      const before = this.recent() ?? await this.driver.snapshot();
      this.start(say().step.press(key), true, before);
      // On a phone, the first Back only closes the keyboard. The same test has to go back on every platform.
      const keyboard = key === 'back' ? await this.driver.closeKeyboard?.() : undefined;
      if (keyboard === 'closed') this.closed.push(say().run.keyboardClosed);
      if (keyboard !== 'left') await this.send(key, before);
      await this.settle();
    });
  }
  /** On a phone, a keyboard that the app brings up again takes the Back key. It may still go down, so wait for that, but nobody closes it a second time: people could not go back there either. */
  private async send(key: Key, before: Snapshot): Promise<void> {
    const lines = (s: Snapshot) => linesOf(s).map((l) => l.raw).join('\n'), m = say().engine.keyboard;
    while ((await this.driver.perform({ kind: 'key', key })).kind === 'blocked') {
      const snap = await this.driver.snapshot(), left = this.deadline - performance.now(), spent = this.timeoutMs - left;
      if (left > 0) { await this.driver.waitForChange(snap.revision, left); continue; }
      if (lines(before) === lines(snap) && this.toasted(() => true) === undefined) throw new StepFailure(say().step.press(key), 'receives-touch', m.keeps, new Map([['receives-touch', spent]]), spent);
      // The app may have taken the first key itself, and gone back or said "Press back again to quit".
      this.notes.push(m.stays);
      return;
    }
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
        const words = asks.open(), told = this.driver.events().slice(this.act.log).filter((e) => e.dialog !== undefined && (!e.usual || e.leaving)), alert = told.find((e) => text === undefined || reads(e.dialog, text));
        // An alert may come right before the question that is open now. Then this step is about the alert.
        if (words !== undefined && !(alert && text !== undefined && !reads(words, text))) {
          if (text !== undefined && !reads(words, text)) fail('matches', m.otherDialog(this.quoted(words)));
          if (!answer) throw new UsageError(`${what}: ${m.sayAnswer(answering(words))}`);
          this.reached = true;
          await asks.answer(answer === 'accept');
          this.act.calm = answer === 'dismiss';
          this.act.declined = answer === 'dismiss' ? { at: performance.now(), clock: Date.now() } : undefined;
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

  /** Starts a new action. The checks that belong to the previous one end here. clock: when it was done, by the device's clock. */
  private start(what: string, tapped: boolean, before?: Snapshot, { log = this.driver.events().length, clock = Date.now(), opening = false } = {}): void {
    this.close(false, opening);
    for (const p of before ? this.presses : []) { const fresh = p.worked ? [] : freshly(before!, p.state); if (fresh.length && !fresh.some((s) => WORKING.test(s))) p.worked = true; }
    const last = before ?? this.now;
    if (last) {
      this.saved.before(last, clock);
      this.trail.push(screenOf(last, this.asTold(last)));
      this.lasting.push(this.withoutToasts(last) ?? this.trail.at(-1)!);
      this.read.push(this.asTold(last));
      for (let i = this.read.length - 1, sum = 0; i >= 0 && this.read[i]; i--) if ((sum += this.read[i]!.nodes.length) > KEPT) this.read[i] = undefined;
    }
    if (before) this.visit.screens.push({ snap: before, raws: linesOf(before).map((l) => l.raw), whole: this.driver.calls ? !callsAfter(this.driver.calls().filter((c) => c.at < clock).map((c) => (c.done !== undefined && c.done > this.readAt ? { ...c, done: undefined } : c)), 0).waiting.length : before.settled, age: this.visit.first ? performance.now() - this.visit.first.at : 0 });
    this.act = { ...noAct(), what, before, tapped, log, clock, changed: before === undefined };
    if (tapped) { this.act.deed = ++this.deeds; this.tellTrouble(); this.expected = []; this.unwanted = []; this.deed = { what, at: performance.now(), typed: false }; }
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
  private close(ended = false, opening = false): void {
    const { what, tapped, seen, checked, alone, changed, calm, told, left, faded, swiped, renewed } = this.act, m = say().engine;
    // If the new message was also checked as visible, the user has told us that it is supposed to appear.
    for (const { note, words, fresh, minor } of left) if (!(minor && renewed) && !fresh?.every((raw) => tells(raw, words!, told))) this.notes.push(note);
    if (alone && !seen && !ended) this.flaws.push(m.onlyGone(swiped ?? what, alone));
    else {
      if (tapped && !changed && !calm && checked && !ended) {
        this.settleUp();
        // The checks may only wait until the app has saved. What comes after opening it again can still tell whether it has.
        this.owed = { note: m.alreadySo(what), visit: this.visit, deed: this.act.deed, outdone: this.act.stale };
        if (!opening) this.settleUp();
      }
      this.notes.push(...[...faded].map(m.faded));
    }
  }
  /** Tells what was left open until the app was opened again, if nothing has shown since that the action has worked. */
  private settleUp(): void {
    if (this.owed) { this.notes.push(this.owed.note); this.tasks.push({ for: 'test', note: this.owed.note, deed: this.owed.deed, outdone: this.owed.outdone }); }
    this.owed = undefined;
  }
  /**
   * The app was opened again after an action, and a check holds. If the same screen was without it before that action, the action has worked.
   * Text that the test has typed is on the screen before it is saved, so only the screens before typing count for that. now: the lines on the screen.
   */
  private proves(e: Expectation, snap: Snapshot): void {
    const { owed, act, visit } = this;
    if (!owed || this.visit === owed.visit) return;
    const now = linesOf(snap).map((l) => l.raw), { screens, typed } = owed.visit, same = (s: Seen) => !turned(s.raws, now);
    // Whatever is done after opening the app again may change it as well. Going to another page does not.
    if (act.before && !turned(linesOf(act.before).map((l) => l.raw), now)) return;
    if (e.notVisible) { if (!visit.typed.length && screens.some((s) => same(s) && present(s.snap, e.notVisible!).length > 0)) this.owed = undefined; return; }
    const sel = e.visible!, words = [e.value, e.text, sel.text, sel.name], has = (t: Typed) => !t.secret && words.some((w) => w !== undefined && wrote(w, t.text)), own = typed.filter(has);
    if (visit.typed.length && (!own.length || visit.typed.some(has))) return;
    const then = own.length ? screens.slice(0, Math.max(...own.map((t) => t.at))) : screens, holds = (snap: Snapshot) => { const n = this.agreeing(snap, e).length; return e.count === undefined ? n > 0 : n === e.count; };
    // For the state of an element, it is enough that the element was there in another state.
    const facts = e.count === undefined && [e.value, e.text, e.checked, e.enabled].some((f) => f !== undefined);
    // An app may look ready before it even asks for what it has saved. If this only came up some time after that, a screen before the action may have been without it for the same reason. Unless it was there for as long, or already had more on it than the app shows at first.
    const { first } = visit, late = first?.whole && !holds(first.snap) ? performance.now() - first.at : 0, start = new Set(late ? linesOf(first!.snap).map((l) => numberless(l.raw)) : []);
    const loaded = (s: Seen) => s.age >= late || linesOf(s.snap).some((l) => !FIELDS.has(l.node.role) && !start.has(numberless(l.raw)) && !TICKING.test(l.raw));
    const had = then.filter((s) => loaded(s) && (facts ? locate(s.snap, sel).some((n) => n.visible) : s.whole && same(s)));
    if (had.length && !(own.length || !(facts || e.count !== undefined) ? then : had.slice(0, 1)).some((s) => holds(s.snap))) this.owed = undefined;
  }
  /** Ends the test. Reasons why it cannot be called a pass are left in flaws. */
  finish(failed = false): void {
    this.unpicked();
    const missing = this.missing();
    if (missing) this.flaws.push(missing.message);
    if (!failed) this.tellTrouble();
    if (!failed && this.act.unseen && !this.notes.includes(say().engine.newScreen(this.act.what))) this.notes.push(this.act.unseen);
    this.close(failed && this.act.broken);
    this.settleUp();
    this.act = noAct();
    this.notes.push(...new Set(this.asides.splice(0)));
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
  /** What the last action has asked the server for without getting any answer until now. A connection that waits for news never gets one, and that is not a problem. */
  silent(): Call[] {
    if (!this.driver.calls) return [];
    const { sent, waiting } = callsAfter(this.driver.calls(), this.act.clock), old = new Set(this.act.before && signs(this.act.before)), fresh = this.now ? signs(this.now).filter((s) => !old.has(s)) : [];
    const moved = fresh.length > 0 && !fresh.some((s) => WORKING.test(s));
    return waiting.filter((c) => !c.file && !listening(c, sent, moved) && Date.now() - c.at >= this.timeoutMs / 2);
  }
  /** What the app was opened with last. */
  params?: Record<string, string>;
  /** The screen as it was last read. */
  get screen(): Snapshot | undefined { return this.now; }

  /** Hides secret values in a text. Used for every message that leaves the tool. */
  redact(s: string): string { return this.noPiece(this.hideKnown(s)); }
  /** Hides only the secret values that are there from the first to the last character. */
  hideKnown(s: string): string { return this.secretPattern ? hideIn(s, this.secretPattern) : s; }
  /** The app may show an error in which the browser has left only a piece of a text. An AI tool must not learn from what is hidden in it, so it gets none of these pieces. */
  private noPiece(s: string): string { return this.forAi ? withoutPiece(s) : hideTorn(s, this.secretTexts.keys()); }
  /** The same for an error of the app, for people to read. */
  redactEvent({ message, cut }: DeviceEvent): string { return hideTorn(this.hideKnown(message), this.secretTexts.keys(), cut); }
  /** The same for the words of the test. What an AI tool has written itself comes back the way it was. */
  tell(s: string): string { return this.noPiece(this.secretPattern ? hideIn(s, this.secretPattern, this.said) : s); }
  /** What was typed last is a secret. */
  private masked = false;
  /** What this test has typed into each field. */
  private readonly filled = new Map<string, string>();
  /** The screens that asTold has made, and how many secrets it knew then. */
  private readonly openly = new WeakMap<Snapshot, { secrets: number; snap: Snapshot }>();
  /**
   * The screen from which a message picks what it adds, such as similar elements or a longer text with the same words. For people, it is the screen the way it is.
   * For an AI tool the secrets are hidden before, not after. "Similar: (hidden value)" only comes up if the beginning of the secret was right, so it would give away one character after the other.
   * What people have written into the app and what is in its fields is left out for the same reason, unless this test has typed it there.
   */
  private asTold(snap: Snapshot): Snapshot {
    if (!this.forAi) return snap;
    const had = this.openly.get(snap), secrets = this.secretTexts.size;
    if (had?.secrets === secrets) return had.snap;
    const up = new Map(snap.nodes.map((n) => [n.id, n])), torn = new Set<UiNode>(), wrote = writings(snap), theirs = (s: string) => wrote.size > 0 && holdsValue(`"${s}"`, wrote), hide = (s: string) => this.redact(s);
    // An app may draw the first letter of a secret in bold. Then only the whole line shows that it is one, and no element in it may be told by its own text.
    const inner = new Map<string, UiNode[]>(), times = (s = '') => (this.secretPattern ? [...s.matchAll(this.secretPattern)].length : 0);
    for (const n of snap.nodes) if (n.parent !== undefined) { const all = inner.get(n.parent); if (all) all.push(n); else inner.set(n.parent, [n]); }
    const inOne = (n: UiNode): number => { const all = inner.get(n.id) ?? []; return times(n.own ?? (all.length ? undefined : n.text)) + all.reduce((sum, one) => sum + inOne(one), 0); };
    const line = (n: UiNode, raw: string) => { if (theirs(textOf(raw))) return ''; const found = times(textOf(raw)), s = hide(raw), whole = textOf(s); if (found && found > inOne(n)) torn.add(n); return this.leaks(whole) ? hide(whole) : s; };
    let changed = false;
    const nodes = snap.nodes.map((n) => {
      const made = { ...n }, { css, written } = n;
      for (const k of TEXTS) if (n[k] !== undefined) made[k] = theirs(n[k]) ? undefined : hide(n[k]);
      if (FIELDS.has(n.role) && !n.hint && !reads(n.drawn ?? n.value, this.filled.get(n.id))) made.drawn = made.value = undefined;
      if (n.line !== undefined) made.line = line(n, n.line);
      if (written) made.written = Object.fromEntries(Object.entries(written).map(([k, v]) => [k, k === 'line' ? line(n, v) : theirs(v) ? undefined : hide(v)]));
      if (css) made.css = { ...css, text: hide(css.text), ...(css.written !== undefined && { written: hide(css.written) }) };
      const same = !written && !css && made.line === n.line && TEXTS.every((k) => made[k] === n[k]);
      changed ||= !same;
      return same ? n : made;
    });
    if (torn.size) nodes.forEach((n, i) => {
      for (let p = snap.nodes[i]; p; p = p.parent === undefined ? undefined : up.get(p.parent)) if (torn.has(p)) { nodes[i] = { ...n, own: undefined, ...(p !== snap.nodes[i] && { name: undefined, text: undefined, written: undefined }) }; changed = true; return; }
    });
    const told = changed ? { ...snap, nodes } : snap;
    this.openly.set(snap, { secrets, snap: told });
    return told;
  }
  private texts(snap: Snapshot): Set<string> { return texts(this.asTold(snap)); }
  /** The lines of the screen, and what a message may know of each. */
  private linesTold(snap: Snapshot): { node: UiNode; raw: string; told: string }[] { const lines = linesOf(snap), told = toldOf(lines, this.asTold(snap)); return lines.map((l, i) => ({ ...l, told: told[i]! })); }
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
    const sel = e.visible ?? e.notVisible ?? e.still;
    // Checking for zero elements is the same as checking that it is not visible.
    const none = e.notVisible ?? (e.count === 0 && Object.values(e).filter((v) => v !== undefined).length === 2 ? e.visible : undefined);
    return this.step(sel ? doing('check', sel) : 'expect', async () => {
      this.checks++;
      if (!sel) throw new UsageError(say().engine.needsTarget);
      sound(sel);
      const { act } = this;
      return (none ? this.expectGone(none) : e.still ? this.expectShown({ visible: e.still }, e.still, true) : this.expectShown(e, sel)).catch((e) => { act.broken = true; throw e; });
    });
  }

  /** Checks that went on without the answer of the server. seen: the screen on which each was as expected. */
  private late: { step: number; act: Act; e: Expectation; sel: Selector; seen: Snapshot; note: string }[] = [];
  /** Whether there are such checks about the last action. */
  get unanswered(): boolean { return this.late.some((o) => o.act === this.act); }
  /** At the end of the test, no later step can miss a short message any more. So wait for the answer now, unless another action has come since. All checks together get the time of one step. */
  async answers(): Promise<void> {
    const by = performance.now() + this.timeoutMs, last = this.now, late = this.late.splice(0).filter((o) => o.act === this.act);
    for (const o of late) await this.step(doing('check', o.sel), () => {
      this.at = o.step;
      this.notes.splice(this.notes.indexOf(o.note), 1);
      return this.expectShown(o.e, o.sel, false, o.seen, by);
    });
    if (last && this.now && await this.unseen(last, this.now, late.map((o) => o.e))) this.notes.push(say().engine.newScreen(this.act.what));
  }
  /**
   * Whether the app has done something with the answer that no check has seen: it has gone on, or it has taken the field away, locked it or put something over it. last: the screen of the last check. checked: what was as expected before the answer.
   * There are far too many ways to say that something was not saved to know them all, so everything counts but a short "Saved". A clock and a number that goes up say nothing.
   */
  private async unseen(last: Snapshot, now: Snapshot, checked: readonly Expectation[]): Promise<boolean> {
    const [then, here] = [last, now].map((s) => linesOf(s).map((l) => l.raw)) as [string[], string[]], came = newsIn(then, here).map(textOf), left = newsIn(here, then).map(textOf);
    if (turned(then, here) || came.some((t) => saysTrouble(t) && !(saysRefused(t) && saysRule(t)))) return true;
    // "You are offline. Saved on this device only" says more than that.
    if (came.some((t) => saysDoing(t) && !WORKING.test(t) && t.split(/\s+/).length <= 6 && !/[.!?\u3002]\s*\S/u.test(t.replace(/\d[.:]\d/g, '')))) return false;
    if ([...came, ...left].some((t) => !TICKING.test(t))) return true;
    const open = (s: Snapshot, e: Expectation) => this.agreeing(s, e).some((n) => n.enabled);
    for (const e of checked) if (open(last, e) && (!open(now, e) || !(await this.shows(now, e)).check.ok)) return true;
    return false;
  }
  /** still: it has to be the same as before the action, also after all answers have come. first: it was as expected on this screen, and now the answer counts. by: until when it is waited for. */
  private async expectShown(e: Expectation, sel: Selector, still = false, first?: Snapshot, by = Infinity): Promise<void> {
    const { act } = this, start = performance.now(), m = say().engine;
    if (still && !act.before) throw new UsageError(m.stillNeedsAction);
    if (still && !this.agreeing(act.before!, e).length) throw new StepFailure(doing('check', sel), 'matches', m.notBefore(describe(sel), act.what), new Map(), performance.now() - start);
    /** Since when it is there with nothing left to wait for. */
    let held: number | undefined, late: string | undefined, asked: { at: number; to: string } | undefined;
    /** The state before the action, if the action has changed it. seen: the first screen on which it was as expected. busy: when an answer was still missing. cut: it is not waited for, since the app has said something. */
    const was = still ? undefined : this.stateBefore(e);
    /** The app was told not to do it, so what was there before has to stay. since: from when on it is watched. */
    const kept = !still && !first && act.declined !== undefined && act.before !== undefined && (e.count === undefined ? this.agreeing(act.before, e).length > 0 : this.agreeing(act.before, e).length === e.count);
    let since = kept ? act.declined!.at : undefined, seen = first, busy = first ? Date.now() : 0, cut = false;
    /** at: when it was as before the action again. read: when the last screen since then was read. moved: other text is gone, too, so the app may have moved on. refused: the app says that it could not save. */
    let back: { at: number; read?: number; moved?: boolean; refused?: boolean } | undefined;
    let sure = false, notes: string[] = [], passed = false, away = false;
    /** What to look for in toasts. There is nothing else to check about one, and nothing stays in one. */
    const words = !still && Object.values(e).filter((v) => v !== undefined).length === 1 ? plainWords(sel) : undefined;
    // Some tests wait for something to go away and then come back.
    act.gone = act.gone.filter((g) => !alike(g, sel));
    const pale: Fading = new Map();
    await this.until(doing('check', sel), async (snap) => {
      const r = await this.shows(snap, e, pale);
      away = !r.check.ok;
      // Once it was as expected, that is what counts, also if the app has put it away since.
      if (r.check.ok || !seen) ({ sure, notes } = r);
      // A toast goes away whether the app is done or not. It may have come up and gone while the test was looking at something else.
      passed = !r.check.ok && words !== undefined && ['exists', 'visible', 'matches'].includes(r.check.condition) && this.toasted((t) => reads(t, words)) !== undefined;
      if (passed) { sure = true; notes = []; } else if (!r.check.ok) {
        held = since = undefined;
        if (!seen) return r.check;
        // The app may put away what is done, but not everything. While it goes to another page, there may be nothing for a moment.
        if (snap.blank) return { ...r.check, detail: `${r.check.detail}\n  ${m.wentBlank}` };
        // It has gone back to what it was. If the element is not there any more, the app may have put away what is done.
        const n = this.agreeing(snap, stateless(e)).find((n) => stateOf(n, e) === was);
        if (n) {
          back ??= { at: this.readAt };
          // The box and the text around it may not change at the very same time, and the next question may have to come from the server. Later on, an old message that goes away by itself says nothing about the box.
          const { last, open } = this.answered(back.at), end = Math.max(back.at, last) + BACK_MS;
          // On a slow phone, there may be no other look within that time. So the first screen that was read after it counts, too.
          if (back.read === undefined || back.read < end) {
            back.moved ||= this.movedOn(act.before!, seen, snap, this.agreeing(seen, stateless(e)).some((s) => s.id === n.id));
            back.refused ||= this.refused(act.before!, seen, snap);
          }
          back.read = this.readAt;
          // The text may change before the browser says that the answer has come, so look again soon.
          const next = open ? POLL_MS : this.readAt < end ? end - Date.now() : undefined;
          if (!back.moved || back.refused) return { ...r.check, detail: `${r.check.detail}\n  ${m.turnedBack}`, ...(next !== undefined && { until: performance.now() + next }) };
        }
      } else back = undefined;
      // What was confirmed as gone must still be gone on this screen.
      for (const gone of act.gone) { const back = await this.gone(snap, gone, { spot: '' }); if (!back.ok && back.settles === undefined) return no('matches', m.cameBack(describe(gone), describe(sel))); }
      if (!still && !kept) {
        if (was === undefined) return { ok: true };
        seen ??= snap;
        const now = Date.now();
        const { waiting = [], sent = [] } = this.driver.calls ? callsAfter(this.driver.calls(), act.clock) : {}, needed = performance.now() >= by ? undefined : waiting.find((c) => !(first && now - (c.begun ?? c.at) > SETTLE_MS && listening(c, sent, false)));
        // At the end of the test, a connection that the tap has opened to hear the news is not waited for: its answer may never come. If it is the only request, it may be what saves, so it is. The note stays. An answer that has just begun to arrive gets the time to be complete.
        const quiet = first !== undefined && needed === undefined;
        asked = needed ?? waiting[0] ?? asked;
        late = (needed ?? waiting[0])?.to;
        if (late !== undefined && !quiet) busy = now;
        // The answer may have come after this screen was read. So the screen has to be from after the answer, not only from after the last look at the requests.
        // The time of a request is a little more exact once it is answered, so take the nearest one.
        const came = busy && asked ? sent.filter((c) => c.to === asked!.to).sort((a, b) => Math.abs(a.at - asked!.at) - Math.abs(b.at - asked!.at))[0]?.done ?? 0 : 0;
        // What the app says now may be gone by the time the answer comes, and the next step may need it: "Saved [Undo]". So do not wait any longer then.
        const said = late === undefined || first ? undefined : this.spoke(e.value), done = late === undefined || said !== undefined || quiet, end = Math.max(act.over + BACK_MS, said !== undefined ? said + ANSWERED_MS : busy && Math.max(busy, came) + ANSWERED_MS);
        cut = said !== undefined;
        // Finding out whether something covers it can take longer than that. So what counts is when the screen was read, not what time it is now.
        return done && this.readAt >= end ? { ok: true } : { ...no('matches'), settles: '', until: performance.now() + (done ? end - now : POLL_MS) };
      }
      // A list that is fetched again may be gone for a moment, so only what is there after the last answer counts.
      const now = performance.now(), waiting = this.driver.calls ? callsAfter(this.driver.calls(), kept ? act.declined!.clock : act.clock).waiting : [];
      late = waiting[0]?.to;
      // As above: "Nothing was deleted" may be gone by the time the answer comes, and the next step may need it.
      if (kept && waiting.length && now - act.declined!.at >= NEWS_MS && this.spoke(e.value) !== undefined) return r.check;
      if (waiting.length) since = undefined;
      held = waiting.length ? undefined : held ?? since ?? now;
      return held !== undefined && now - held >= NEWS_MS ? r.check : { ...no('matches'), settles: '', until: held === undefined ? now + POLL_MS : held + NEWS_MS };
    }, () => sel, lookedFor(sel));
    this.tellShownAs(sel);
    if (late !== undefined) {
      const note = m.stillWaiting(describe(sel), late, ((performance.now() - (first ? by - this.timeoutMs : start)) / 1000).toFixed(1));
      this.notes.push(note);
      if (cut) this.late = [...this.late.filter((o) => o.act === act), { step: this.at, act, e, sel, seen: seen!, note }];
    }
    if (back?.moved) this.notes.push(m.movedOn(describe(sel)));
    if (first) return;
    // A later check that holds has seen what the app has done with the answer.
    act.unseen = away && !passed && e.value !== undefined && act.wrote !== undefined ? m.putAway(act.what) : undefined;
    if (still) { act.calm = true; this.remark = m.onlyStill; }
    this.notes.push(...notes);
    if (sure) this.proven++;
    if (passed) {
      Object.assign(act, { seen: true, checked: true, changed: true, renewed: true });
      act.told.push({ text: words!, fresh: true });
      this.closed.push(say().run.toastGone);
      return;
    }
    const now = seen ?? this.now!;
    this.valued(e, now);
    this.proves(e, now);
    const left = still ? [] : this.saved.stale(e, now, this.driver.calls?.());
    for (const { text, step, deeds, field, sure, alone, stays, start } of left) this.stale.push({ what: describe(sel), alone, stays, start, ...(e.value !== undefined && { echoes: deeds + 1 }), text, typed: step, checked: this.at, back: field !== undefined && locate(now, field, true).some((n) => n.visible && n.editable), sure });
    if (left.length) {
      // Both say that this run does not show whether it was saved. This one says how to find out. An AI tool gets it more often than people do, so for the two of them the other one is left out apart.
      act.stale = act.stale === 'all' || left.some((s) => s.sure) ? 'all' : 'ai';
      const saving = new Set(left.map((s) => s.deeds + 1)), other = [this.owed, ...this.tasks].find((t) => t?.deed !== undefined && saving.has(t.deed));
      if (other && other.outdone !== 'all') other.outdone = act.stale;
    }
    this.saw(e, still ? now : await this.arrived(e, now));
  }

  /**
   * A quiz goes on to the next question by itself, and nobody has answered that one yet. The app has not taken anything back then: what stood there before the action, and was still there when the box was checked, is gone.
   * same: the box is the same element. Another one does not mean another question, since many apps draw everything anew. So only a person can tell, and there is always a note.
   */
  private movedOn(before: Snapshot, seen: Snapshot, now: Snapshot, same: boolean): boolean {
    const at = this.texts(seen), left = this.texts(now), kinds = new Set([...left].map(numberless)), gone = [...this.texts(lasting(before))].filter((t) => at.has(t) && !left.has(t));
    // A toast goes away and a clock goes on whatever the app does. "Question 1" and "Question 2" are only told from it if the box is another one, too.
    return gone.some((t) => !kinds.has(numberless(t)) || (!same && !TICKING.test(t)));
  }
  /** The app says that it could not save, so it has taken the choice back, whatever else has changed. */
  private refused(before: Snapshot, seen: Snapshot, now: Snapshot): boolean {
    const old = new Set([...this.texts(before), ...this.texts(seen)]);
    return [...this.texts(now)].some((t) => !old.has(t) && saysRefused(t));
  }
  /** Since when there is something new on the screen that the app says about the action, by the device's clock. A number that goes up, "Saving…" and the typed text itself say nothing yet. Neither does a line with that text in it, but how long an AI tool waits must not tell it which words are in a longer text. */
  private spoke(typed = ''): number | undefined {
    const old = new Set([...this.texts(this.act.before!)].map(numberless)), at = [...this.came].filter(([t, c]) => c.up !== undefined && !old.has(numberless(t)) && !WORKING.test(t) && (this.forAi ? whereIn(t, typed) !== 'alone' : whereIn(t, typed) === 'none')).map(([, c]) => c.at);
    return at.length ? Math.min(...at) - performance.now() + Date.now() : undefined;
  }
  /** What the app has sent since the action, up to a moment after it took the choice back. last: when the last answer came, by the device's clock. open: some have no answer yet. */
  private answered(back: number): { last: number; open: boolean } {
    const sent = this.driver.calls ? callsAfter(this.driver.calls(), this.act.clock).sent.filter((c) => c.at < back + BACK_MS) : [];
    return { last: Math.max(0, ...sent.map((c) => c.done ?? 0)), open: sent.some((c) => c.done === undefined) };
  }

  /** Whether an element is checked, or what it holds, right before the last action. Missing if the check does not ask for that, or if it was like that before, too. */
  private stateBefore(e: Expectation): string | undefined {
    const before = this.act.before;
    if (!before || (e.checked === undefined && e.value === undefined)) return undefined;
    const [n, ...more] = this.agreeing(before, stateless(e));
    return n && !more.length && !this.agrees(n, e).ok ? stateOf(n, e) : undefined;
  }

  private inView(snap: Snapshot, e: Expectation): boolean { return this.agreeing(snap, e).some((n) => visiblePart(n.bounds, snap.viewport)); }
  /** After a tap on a link to another place on the same screen, the app may only be about to move there. Gives it a moment, or the link would be said to have done nothing. */
  private async arrived(e: Expectation, snap: Snapshot): Promise<Snapshot> {
    const { act } = this, end = performance.now() + NEWS_MS;
    if (!act.jumped || act.changed || this.agreeing(act.before!, e).length !== (e.count ?? 1) || this.inView(act.before!, e)) return snap;
    for (let now = snap; ; now = await this.look()) {
      if (this.inView(now, e)) return now;
      if (performance.now() >= end) return snap;
      await this.driver.waitForChange(now.revision, POLL_MS);
    }
  }

  /** A "visible" check has passed. */
  private saw(e: Expectation, snap: Snapshot): void {
    const { act } = this, had = act.before ? this.agreeing(act.before, e) : [], was = had.length, nodes = this.agreeing(snap, e), grew = act.before !== undefined && nodes.length > was, raws = linesOf(snap).map((l) => l.raw);
    act.seen = act.checked = true;
    if (e.visible!.row !== undefined && nodes.length) this.sawInRow(snap, e.visible!);
    for (const text of [e.visible!.text, e.visible!.name, e.text]) if (text) { act.told.push({ text, fresh: act.before === undefined || grew }); this.expected.push(text); }
    act.changed ||= e.count === undefined ? was !== 1 : was !== e.count;
    // The "Pricing" link brought "Our prices" into view from outside the screen.
    act.changed ||= act.jumped === true && !this.inView(act.before!, e) && this.inView(snap, e);
    const words = plainWords(e.visible!), then = act.before && linesOf(act.before).map((l) => l.raw), base = grew || words === undefined ? undefined : this.beforeIt(words);
    // { id: status } alone does not say what the text should be, so an error there would do as well.
    if (grew && (e.visible!.text ?? e.visible!.name ?? e.text ?? e.value) !== undefined) act.renewed ||= linesWith(snap, nodes).some((l) => !then!.some((raw) => sameLine(raw, l.raw)));
    const from = grew ? then! : base?.raws, came = from && cameWith(snap, nodes, from), kept = grew && (stays(then!, raws) || cameUp(snap, nodes, then!)), other = from !== undefined && turned(from, raws);
    // Many apps go back to the list after "Save" and show "Saved" there. The message is only a small part of the new screen.
    const page = came && (came.as === 'message' ? other && came.lines.length * 2 > raws.length : other || (grew && !kept && nodes.some((n) => n.role === 'heading'))), as = page ? 'page' : came?.as;
    // Nobody can expect a toast to be there still when something else is checked.
    if (!nodes.length || nodes.some((n) => !n.toast)) act.shown.push({ e, grew, raws, nodes, box: [...(page ? linesWith(snap, nodes).map((l) => l.raw) : came?.lines ?? []), ...inDialog(snap, nodes)], as, row: page && inRow(snap, nodes), added: came && from && !page ? this.addedAs(came, raws, from) : undefined });
    if (kept) this.raised.push(e.visible!);
  }
  /** The app has lost a row. If it was right to go, the test can say so. */
  private notKept(sel: Selector): string {
    const m = say().engine, all = Object.entries(sel).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${flow(this.redact(String(v)))}`);
    return `${m.notKept(describe(sel))}\n  ${m.rowEither(`- expect: { notVisible: ${sel.text !== undefined && all.length === 1 ? flow(this.redact(sel.text)) : `{ ${all.join(', ')} }`} }`)}`;
  }
  private addedAs({ lines, as, listed, pictures, within }: ReturnType<typeof cameWith>, raws: readonly string[], then: readonly string[]): Added | undefined {
    if (as === 'message' || (as === 'line' && !listed)) return undefined;
    const typed = [...new Set(this.visit.typed.filter((t) => !t.chosen && !t.secret && lines.some((raw) => isOwn(raw, t.text))).map((t) => t.text))], rest = [...raws];
    for (const raw of lines) { const i = rest.indexOf(raw); if (i >= 0) rest.splice(i, 1); }
    const own = lines.map((raw) => typed.reduce((s, t) => s.replaceAll(plain(t), ' '), textOf(raw)));
    return { typed, pending: own.some((s) => WORKING.test(s) || JUDGED.test(s)), listed, rest, then, pictures, within };
  }
  /**
   * What has become of a row or a part of the page that was checked and is gone. lost: it had what the test has typed, that is nowhere else, and the rest of the screen is as if it had never been there. So the app has not kept it.
   * moved: something else came up instead, or what was typed is still there. The app has gone on. unclear: nobody can tell, since jobs that are done go away as well, and a new comment may be on the next page of the list. rolled: it would count as lost, but the list has more rows than can be seen, and it may be one of those.
   */
  private fate({ as, added, raws }: Act['shown'][number], snap: Snapshot): 'lost' | 'rolled' | 'moved' | 'unclear' | undefined {
    if (!added) return undefined;
    const now = linesOf(snap).map((l) => l.raw), { typed, pending, listed, rest, then } = added, { news, same } = without(raws, rest, then, now, (t) => TICKING.test(t)), more = news || picturesIn(snap) > added.pictures;
    // It is still there if it stands by itself, or if it is a word of a line that has come up since. That a longer text from before has the same word shows nothing about the row, and the result would tell which words are in that text.
    const told = this.asTold(snap), there = typed.length ? screenOf(snap, told) : undefined, had = new Set([...rest, ...then].map((raw) => numberless(textOf(raw)))), fresh = toldOf(linesOf(snap).filter((l) => !had.has(numberless(textOf(l.raw)))), told).map(textOf);
    const kept = typed.some((t) => this.counted(there!, t).alone.size > 0 || fresh.some((line) => whereIn(line, t) !== 'none')), paged = snap.nodes.some((n) => n.visible && PRESSED.has(n.role) && PAGER.test(plain(n.text ?? n.name ?? '')));
    if (typed.length && !kept && listed && same && !more && !pending) return paged ? 'unclear' : mayRoll(snap, added.within) ? 'rolled' : 'lost';
    if (as === 'line') return undefined;
    // An AI tool must not learn from a note whether what it has typed is a word of a text that came up.
    return more && (kept || pending || !typed.length || this.forAi) ? 'moved' : 'unclear';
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
    // The button that said "Saved" says "Save" again, and a line that came with it, such as "Last saved: just now", has changed once more. No line may be missing, and what was there before the message has to be there still. An error in place of the time is no such line.
    const back = linesWith(snap, snap.nodes.filter((s) => PRESSED.has(s.role) && nodes.some((n) => n.id === s.id || n.parent === s.id))), has = (all: readonly string[], raw: string) => all.some((one) => sameLine(one, raw));
    if (base && back.some((l) => has(base.raws, l.raw)) && now.length >= raws.length && raws.every((raw) => has(now, raw) || !has(base.raws, raw))
      && now.every((raw) => has(raws, raw) || has(base.raws, raw) || raws.some((one) => !has(now, one) && otherTime(one, raw)))) return true;
    // A message goes away as a whole. If one row of a new list is gone and the others are still there, it was no message.
    const many = (all: readonly string[], raw: string) => all.filter((r) => r === raw).length, whole = as !== undefined && !row && box.every((raw) => many(now, raw) < many(raws, raw));
    return calm && (whole || this.raised.some((r) => alike(r, sel)) || (words !== undefined && this.trail.some((t, i) => i > 0 && there(t) && !there(this.trail[i - 1]!) && stays(this.trail[i - 1]!.raws, t.raws))));
  }
  /** The elements on the screen that meet the conditions. */
  private agreeing(snap: Snapshot, e: Expectation): UiNode[] { return this.meant(snap, e).filter((n) => n.visible && this.agrees(n, e).ok); }
  /** To tap the right one, only one that is really called "Delete" is meant. But people who count see every button that says so. */
  private meant(snap: Snapshot, e: Expectation): UiNode[] { return (e.count === undefined ? locate : locateAll)(snap, e.visible!); }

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
      let missing: string | undefined, under: UiNode | undefined, still = 0;
      const faded: string[] = [];
      for (const s of act.shown) if (s.grew) {
        if (this.agreeing(snap, s.e).length) continue;
        const what = describe(s.e.visible!), now = linesOf(snap).map((l) => l.raw);
        // No app that works ends on a screen without anything on it. A film that hides its title still shows a picture.
        // The same if only the picture behind the page is left of a screen that had more on it before the text came up. It may be all of a new screen, such as the last one of a film.
        if (snap.blank && !(snap.blank === 'picture' && s.as === 'page')) { missing ??= `${m.notTogether(what)}\n  ${snap.blank === 'picture' ? m.onlyBehind : m.nothing}`; continue; }
        const fate = this.fate(s, snap);
        if (fate === 'lost') { missing ??= this.notKept(s.e.visible!); continue; }
        if (fate === 'moved') continue;
        if (fate === 'rolled') { faded.push(what); continue; }
        // A new message may go away by itself, and an app may move on after "Saved".
        if (s.as === undefined || s.as === 'message' || s.as === 'line') continue;
        // The same goes for a line of a new screen, such as "Welcome, Kim", if the rest of that screen stays or something else comes up.
        if (s.as === 'page' && (newsIn(s.raws, now).length || (!s.row && stays(s.raws.filter((raw) => !s.box.includes(raw)), now)))) continue;
        // A new row may be a comment that was lost, or "Making the report" in a list of jobs that is done now. The screen looks the same, so say it and leave it to people.
        faded.push(what);
      } else { const { e } = s, { check } = await this.shows(snap, e); if (check.ok || check.settles !== undefined) still++; else if (!this.agreeing(snap, e).length && this.fate(s, snap) === 'lost') missing ??= this.notKept(e.visible!); else if (this.fades(s, snap)) { if (this.fate(s, snap) !== 'moved') faded.push(describe(e.visible!)); } else { under ??= check.under; missing ??= `${m[check.condition === 'unique' ? 'severalNow' : 'notTogether'](describe(e.visible!))}\n  ${snap.blank ? (snap.blank === 'picture' ? m.onlyBehind : m.nothing) : check.detail}`; } }
      act.faded = new Set(act.before === undefined && still ? [] : faded);
      // After opening the app all text is new, so we cannot tell which of it is a passing message. It is enough if one of them is still there.
      if (missing !== undefined && !(act.before === undefined && still)) { held = undefined; absent = act.shown[0]?.e.visible; return { ...no('matches', missing), under }; }
      if (!r.ok) return r;
      const now = performance.now();
      held ??= now;
      return now < enough ? { ...no('matches'), settles: '', until: enough } : { ok: true };
    }, () => absent);
    if (held !== undefined) this.watchedMs += performance.now() - held;
    if (await this.driver.behind?.()) this.notes.push(m.behindGone(describe(sel))); else this.proven++;
    if (left) act.left.push(left);
    act.changed ||= present(act.before!, sel).length > 0;
    act.gone.push(sel);
    this.unwanted.push(...[sel.text ?? sel.name].filter((w) => w !== undefined));
    this.proves({ notVisible: sel }, this.now!);
    act.checked = true;
    act.alone ??= this.offer(sel, this.now!);
  }

  /** Text worth adding to a test that only checks "not visible". It was there before and still is, and what was closest to the text that went away comes first. */
  private offer(sel: Selector, snap: Snapshot): string {
    const m = say().engine, { before } = this.act, list = (all: string[]) => all.slice(0, 5).map((t) => `"${this.redact(t).slice(0, 60)}"`).join(', ');
    const heads = new Set(this.asTold(snap).nodes.filter((n) => n.role === 'heading').map((n) => n.text)), now = [...this.texts(snap)].filter((t) => !heads.has(t) && t.length <= 60);
    if (!before) return now.length ? m.addOne(list(now)) : m.addAny;
    const up = new Map(before.nodes.map((n) => [n.id, n.parent])), line = (id?: string) => { const all: string[] = []; for (; id; id = up.get(id)) all.push(id); return all; };
    const lost = present(before, sel)[0], near = line(lost?.id), far = (t: string) => Math.min(...before.nodes.filter((n) => n.visible && n.text === t).map((n) => { const at = line(n.id).findIndex((id) => near.includes(id)); return at < 0 ? Infinity : near.indexOf(line(n.id)[at]!); }));
    const old = this.texts(before), kept = now.filter((t) => old.has(t)).map((t) => [t, far(t)] as const).sort((a, b) => a[1] - b[1]).map(([t]) => t), fresh = now.filter((t) => !old.has(t)).sort((a, b) => Number(/\p{N}/u.test(a)) - Number(/\p{N}/u.test(b)));
    return [kept.length ? m.addOne(list(kept)) : m.addAny, ...(fresh.length ? [m.addFresh(list(fresh))] : [])].join('\n  ');
  }

  /** A toast that has come up since the last action. */
  private toasted(fits: (text: string) => boolean): string | undefined { return this.driver.events().slice(this.act.log).flatMap((e) => (e.toast === 'fresh' ? [...e.message.split('\n'), e.message] : [])).find(fits); }

  /** Whether the element cannot be seen on the screen now. last is an element that scrolling could not reach, and its place. */
  private async gone(snap: Snapshot, sel: Selector, last: { spot: string }): Promise<Check> {
    const m = say().engine, words = sel.id === undefined && sel.role === undefined && sel.row === undefined ? sel.text ?? sel.name : undefined, apart = plainWords(sel);
    if (apart !== undefined) snap = await this.withDrawn(snap, apart);
    // Alerts are closed as soon as they open, so they never stay on the screen. One that came up after the same action counts as shown.
    const told = words && this.driver.events().slice(this.act.log).find((e) => e.dialog !== undefined && (reads(e.dialog, words) || whereIn(e.dialog, words) === 'alone'));
    // "Apple / Removed from your cart" is an alert that names what was removed. If the line with those words is gone, only the screen counts. The text of the alert is reported separately.
    // One that says nothing but the words has no word about removing anything. It is what the test does not want to see.
    if (told && (only(told.dialog!, words!) || !(apart !== undefined && this.dropped(snap, apart)))) return no('matches', m.inDialog(this.redact(told.dialog!)));
    // A toast is gone before the time limit, so looking at the screen would never catch one. If the test has seen it after the same action, it is waiting for it to go away.
    const toast = words && !this.act.told.some((t) => reads(t.text, words)) ? this.toasted((t) => reads(t, words) || whereIn(t, words) === 'alone') : undefined;
    // As with an alert, "Apple / Removed" may only name what was removed.
    const bare = toast !== undefined && this.driver.events().slice(this.act.log).some((e) => e.toast === 'fresh' && only(e.message, words!));
    if (toast !== undefined && (bare || !(apart !== undefined && this.dropped(snap, apart)))) return no('matches', `${m.inToast(this.redact(toast))}\n  ${m.toastEither(`- expect: { visible: ${flow(this.redact(words!))} }`)}`);
    // If nobody can tell which row it is, the thing may well be in it.
    if (sel.row !== undefined) {
      const found = byRow(snap, sel);
      if ('lost' in found && found.lost !== 'missing') return { ...this.notInRow(snap, sel), condition: 'matches' };
      // If it was in the row before, both are gone for good, as after "Delete". Otherwise the row may be written wrong in the test, or the app has lost it.
      if ('lost' in found) return { ok: true, left: this.wasInRow(sel) !== undefined ? undefined : { note: m.rowGone(this.tell(titleOf({ ...sel, row: undefined })), this.tell(sel.row)), words: sel.row } };
      // If no line with these words has gone since, it is the same row and not a menu.
      if (found.alone) return { ok: true, left: total(count(screenOf(snap, this.asTold(snap)), sel.row)) >= (this.wasInRow(sel) ?? Infinity) ? undefined : { note: m.rowAlone(this.tell(titleOf({ ...sel, row: undefined })), this.tell(sel.row)), words: sel.row } };
    }
    const lines = apart === undefined ? [] : linesOf(snap).filter((l) => stands(l.raw, apart) === 'alone').map((l) => ({ raw: l.raw, ...holder(snap, l, apart) }));
    const hits = apart === undefined ? locateAll(snap, sel).filter((n) => n.visible) : lines.map((l) => l.node);
    if (hits.length && sel.row !== undefined) this.sawInRow(snap, sel);
    if (!hits.length) return { ok: true, left: apart === undefined ? undefined : this.mention(snap, apart) };
    const { seen, by, under, lost } = await this.uncovered(hits, sel, sel.text !== undefined || sel.name !== undefined ? 'text' : 'any');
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
    // Only the keyboard hides it, and people can close that.
    if (under) return { ...no('matches', `${m.unexpected(this.who(under))}\n  ${m.coveredBy(by)}`), under };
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
      // For an AI tool, a text that only has the words within a secret is not one of them.
      const all = (await this.driver.drawn(words)).filter(({ text }) => !this.forAi || reads(text, words) || !this.leaks(text) || this.redact(text).includes(words)), end = performance.now();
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
    const lines = this.linesTold(snap).filter((l) => known(l.raw, l.told, words) === 'word' && !aftermath(past, l.raw) && !meant(l.raw) && !(added(past, l.raw) && tells(l.raw, words, this.act.told))).map((l) => l.raw);
    if (lines.length) return { note: m.partOfText(name, this.quoted(textOf(lines[0]!))), words, fresh: lines.every((raw) => added(past, raw)) ? lines : undefined };
    // The same for a toast that is gone by now. One that names what was removed has nothing to add.
    const toast = this.dropped(snap, words) ? undefined : this.toasted((t) => known(t, this.redact(t), words) === 'word' && !this.act.told.some((x) => reads(x.text, t)));
    if (toast !== undefined) return { note: m.partOfText(name, this.quoted(toast)), words, fresh: [toast] };
    // It went away, but look at what is in its place now.
    const last = this.trail.at(-1), stuck = last && this.linesTold(snap).find((l) => known(l.raw, l.told, words) === 'word' && added(past, l.raw) && tookPlace(last, l, words) && !tells(l.raw, words, this.act.told));
    if (stuck) {
      // Someone may add this check as it is. A time or a number would make it fail on another day.
      const write = this.redact(chunksOf(stuck.told).find((t) => whereIn(t, words) !== 'none') ?? textOf(stuck.told));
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
    // A toast goes away by itself, so nothing was removed. An error may well come up a second time while the first one is still there.
    const gone = this.pastOn(this.lasting, this.withoutToasts(snap) ?? screenOf(snap, this.asTold(snap)), words).lost.at(-1);
    return gone !== undefined && (gone.alone || gone.word);
  }
  /** Missing if there is none on it. */
  private withoutToasts(snap: Snapshot): Screen | undefined {
    const rest = lasting(snap);
    return rest === snap ? undefined : screenOf(rest, this.asTold(rest));
  }
  /** How the lines with those words have changed during this run. Earlier screens are not counted again and again while watching. */
  private past(snap: Snapshot, words: string): Past {
    return this.pastOn(this.trail, screenOf(snap, this.asTold(snap)), words);
  }
  private pastOn(trail: readonly Screen[], now: Screen, words: string): Past {
    return pastOf([...trail, now], words, (s, next) => (s === now || next === now ? count(s, words, next) : this.counted(s, words, next)));
  }
  /**
   * How many lines had the words of the row when it was last seen in that row. Missing if it never was there in this run.
   * It is not enough that the words were on the screen: the product may have been in a list before, and never have come into the cart. Of a screen that was let go, only the words are known.
   */
  private wasInRow(sel: Selector): number | undefined {
    const key = describe(sel), known = this.inRows.get(key) ?? { at: 0 };
    this.inRows.set(key, known);
    for (; known.at < this.trail.length; known.at++) {
      const lines = total(this.counted(this.trail[known.at]!, sel.row!)), read = this.read[known.at];
      if (lines && (!read || locateAll(read, sel).length)) known.lines = lines;
    }
    return known.lines;
  }
  /** A check has just found it there. It may be gone before the next action, as "Deleting" is. */
  private sawInRow(snap: Snapshot, sel: Selector): void { this.inRows.set(describe(sel), { at: this.trail.length, lines: total(count(screenOf(snap, this.asTold(snap)), sel.row!)) }); }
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
    const hits = locate(snap, sel, toPress).filter((n) => n.visible), all = sel.name === undefined ? hits : locateAll(snap, sel, toPress).filter((n) => n.visible);
    // All that are really called "Save" may be behind the window, with a button in it that only shows this word.
    const exact = await this.onlyFront(snap, sel, hits), front = exact ?? (all.length > hits.length ? await this.onlyFront(snap, sel, all) : undefined);
    this.shownAs = undefined;
    // A window that the config file lists is closed first.
    if (!front || (this.target.popups ?? []).some((p) => !this.knows(p) && inPopup(snap, p, front.node))) return snap;
    if (!exact) this.shownAs = front.node;
    return front.snap;
  }
  /** What was taken for the name of the selector, although it only shows this text. */
  private shownAs?: UiNode;
  private tellShownAs(sel: Selector): void {
    const note = this.shownAs && say().engine.shownAs(quoted(this.tell(sel.name!)), this.who(this.shownAs), flow(this.redact(this.shownAs.name ?? '')));
    if (note && !this.notes.includes(note)) { this.notes.push(note); this.tasks.push({ for: 'test', note }); }
    this.shownAs = undefined;
  }
  /** The test has just checked the text of this window, so it means the window. */
  private knows(p: Popup): boolean { const words = titleOf(p.visible); return this.expected.some((w) => whereIn(words, w) !== 'none' || whereIn(w, words) !== 'none'); }
  private async onlyFront(snap: Snapshot, sel: Selector, hits: UiNode[]): Promise<{ snap: Snapshot; node: UiNode } | undefined> {
    if (hits.length < 2) return undefined;
    const up = new Map(snap.nodes.map((n) => [n.id, n.parent])), line = (n: UiNode) => { const all: string[] = []; for (let id: string | undefined = n.id; id; id = up.get(id)) all.push(id); return all; };
    const alone = snap.nodes.filter((w) => w.float).flatMap((w) => { const all = hits.filter((n) => line(n).includes(w.id)); return all.length === 1 ? all : []; });
    if (!alone.length) return undefined;
    const { seen, lost, moving } = await this.uncovered(hits, sel, 'any');
    if (seen.length !== 1 || lost || moving || !alone.includes(seen[0]!)) return undefined;
    // The boxes around a hidden one may have the same text.
    const keep = new Set(line(seen[0]!)), hidden = new Set(hits.filter((n) => n !== seen[0]).flatMap(line).filter((id) => !keep.has(id)));
    return { snap: { ...snap, nodes: snap.nodes.filter((n) => !hidden.has(n.id)) }, node: seen[0]! };
  }

  /** Whether the element is visible on the screen now, as described. sure means that the text itself was confirmed to be visible. */
  private async shows(snap: Snapshot, e: Expectation, pale: Fading = new Map()): Promise<{ check: Check; notes: string[]; sure: boolean }> {
    if (e.count === undefined) snap = await this.inFront(snap, e.visible!);
    const m = say().engine, sel = e.visible!;
    if (plainWords(sel) !== undefined && !locate(snap, sel).some((n) => n.visible)) { const more = await this.withDrawn(snap, sel.text!); if (more !== snap) { if (this.now === snap) this.now = more; snap = more; } }
    const all = this.meant(snap, e).filter((n) => n.visible), fails = (check: Check) => ({ check, notes: [], sure: false });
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
    const { seen, by, under, notes, moving, lost, sure } = await this.uncovered(hits, sel, part);
    if (e.count !== undefined && seen.length !== e.count) return fails({ under, ...no('matches', `${m.count(e.count, seen.length)}${by ? `\n  ${m.notCountedCovered(by)}` : ''}${lost ? `\n  ${m.notCountedLost}` : ''}`) });
    if (e.count === undefined && !seen.length && by === undefined) return fails(no('visible', `${m.lost(this.who(hits[0]!))}\n  ${m.scrollFirst}\n  ${m.sideways}`));
    if (e.count === undefined && !seen.length) return fails({ ...no('visible', this.under(hits[0]!, by!)), under });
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
    snap = this.asTold(snap);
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
  private async uncovered(hits: UiNode[], sel: Selector, part: 'text' | 'any'): Promise<{ seen: UiNode[]; by?: string; under?: UiNode; notes: string[]; moving: boolean; lost: string; sure: boolean }> {
    const seen: UiNode[] = [], notes = new Set<string>(), m = say().engine;
    let by: string | undefined, under: UiNode | undefined, moving = false, lost = '', sure = true;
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
      if (r.covered === 'yes') { by ??= r.by ?? m.unknown; if (r.keyboard && this.driver.closeKeyboard) under ??= n; continue; }
      // On platforms that can never tell whether something is covered, not knowing is not enough to call the check unconfirmed.
      if (r.covered === 'unsure' && r.by) sure = false;
      if (r.covered === 'unsure') notes.add(r.by ? `${m.unsure(describe(sel), r.by)}${r.far ? `. ${m.unsureFar}` : ''}` : m.unsurePlatform);
      seen.push(n);
    }
    return { seen, by, under, notes: [...notes], moving, lost, sure };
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
      return [...new Set([...unknown, ...drawn, ...[...snap.nodes.filter((n) => n.secure), ...this.secrets.flatMap((sel) => locateAll(snap, sel)), ...shown].map((n) => n.id)])];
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
    const rest = new Set(last.state?.map(numberless)), fresh = freshly(await this.look(), last.state);
    if (!last.state || !(fresh.length || last.worked) || fresh.some((s) => WORKING.test(s))) return r;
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
    const needs: Condition[] = ['stable', 'enabled'], begun = performance.now(), end = begun + this.timeoutMs;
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
      if (r.kind !== 'blocked') { this.from(was, log); this.pressed = aim === 'edit' || TOGGLES.has(n.role) ? undefined : this.who(n); this.unheard = ears?.by === 'no' && !ears.own ? 'nobodyHeard' : ears && ears.by !== 'yes' && ears.calm < DEAF_MS ? 'tooEarly' : undefined; }
      if (r.kind !== 'blocked' && aim === 'press') {
        const what = titled(verb as 'tap', sel);
        this.start(what, true, was, { log, clock });
        if (was) this.saved.toggle(n, was, clock, { step: this.at, deeds: this.deeds });
        this.act.at = start;
        this.act.jumped = was !== undefined && within(was, n, (x) => x.anchor === true);
        this.presses.push({ what, sel: describe(sel), node: n, at: clock, was: was ? linesOf(was).map((l) => l.raw).join('\n') : '', state: was && signs(was) });
      }
      this.fresh = undefined;
      if (r.kind === 'missed') { const spent = performance.now() - begun; throw new StepFailure(doing(verb, sel), 'receives-touch', `${this.who(n)}\n  ${say().engine.missed(r.by)}`, new Map(), spent); }
      // It may be behind a fixed bar or the edge of a scrolling box. Move it to the middle of the screen once.
      if (r.kind === 'blocked' && !moved) { moved = true; await this.driver.reveal(n.id); }
      if (r.kind === 'blocked') return r.unseen ? no('visible', `${this.who(n)}\n  ${r.by}`) : no('receives-touch', `${this.who(n)}\n  ${say().engine.inTheWay(r.by)}`);
      if (r.kind === 'unknown') this.notes.push(say().engine.unsureTap(describe(sel), r.why));
      return { ok: true };
    });
  }

  /** Taps a field and changes its text. If the focus is not in that field, the driver types nothing. */
  private async edit(sel: Selector, verb: Verb, input: (node: UiNode) => Input): Promise<void> {
    this.whole();
    const start = performance.now();
    for (;;) {
      const node = await this.touch(sel, verb, 0, 'edit');
      this.into = node.name;
      const was = await this.withLast(this.now), log = this.driver.events().length, clock = Date.now(), change = input(node), text = change.kind === 'text' ? change.text : '', r = await this.driver.perform(change);
      this.fresh = undefined;
      if (r.kind === 'refused') throw new UsageError(`${doing(verb, sel)}: ${r.why}`);
      if (r.kind !== 'blocked') {
        this.start(titled(verb as 'type', sel), false, was, { log, clock });
        this.deed = { what: titled(verb as 'type', sel), at: performance.now(), typed: true };
        if (r.kind === 'yes') this.act.wrote = r.has;
        if (text) { this.visit.typed.push({ text, at: this.visit.screens.length, ...(this.masked && { secret: true as const }) }); this.saved.type(node, this.masked ? undefined : text, clock, { step: this.at, deeds: this.deeds, field: sel }); }
        this.filled.set(node.id, text);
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
      const near = lookalikes(this.asTold(snap), sel).map((n) => `\n    - ${this.who(n)}`).join('');
      const unseen = snap.unseen?.length ? `\n  ${m.unreadable(snap.unseen.map((u) => u.what).join(', '))}` : '';
      const want = sel.name ?? sel.text ?? sel.field, aside = want && snap.nodes.find((n) => reads(n.aside, want));
      const silent = aside ? `\n  ${m.silent(this.who(aside))}` : '';
      // A picture button is found by its name, not by a text that nobody can see.
      const drawn = verb === 'choose' && this.option !== undefined ? this.listButton(snap, sel) : undefined;
      if (drawn) return no('exists', m.buttonList(this.tell(sel.field ?? sel.name ?? sel.text!), this.lineFor('tap', drawn), flow(this.option!))) as Extract<Check, { ok: false }>;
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

  /** The button that opens a list which the app draws itself, if there is no list with that name. It is called that, or it is the only one next to the text. */
  private listButton(snap: Snapshot, sel: Selector): UiNode | undefined {
    const want = sel.field ?? sel.name ?? sel.text;
    if (want === undefined || sel.id !== undefined || sel.row !== undefined) return undefined;
    const buttons = snap.nodes.filter((n) => n.visible && n.role === 'button'), called = buttons.filter((n) => reads(n.name, want) || reads(n.text, want));
    if (called.length) return called.length === 1 ? called[0] : undefined;
    const up = new Map(snap.nodes.map((n) => [n.id, n.parent])), path = (id?: string) => { const all: string[] = []; for (; id !== undefined; id = up.get(id)) all.push(id); return all; }, paths = buttons.map((b) => path(b.id));
    const [label, more] = locate(snap, { text: want }).filter((n) => n.visible);
    if (!label || more) return undefined;
    for (const box of path(label.id)) { const inside = buttons.filter((_, i) => paths[i]!.includes(box)); if (inside.length) return inside.length === 1 ? inside[0] : undefined; }
    return undefined;
  }

  /** Why nothing was found in the row that the test names. */
  private notInRow(snap: Snapshot, sel: Selector, aim?: Aim, verb?: Verb): Extract<Check, { ok: false }> {
    const m = say().engine, found = byRow(snap, sel, !!aim), row = this.tell(sel.row!), refuse = (condition: Condition, detail: string) => no(condition, `${m.lookingFor(describe(sel))}\n  ${detail}`) as Extract<Check, { ok: false }>;
    if ('lost' in found) {
      const longer = found.lost === 'missing' && linesOf(this.asTold(snap)).find((l) => whereIn(l.raw, sel.row!) !== 'none');
      return refuse(['missing', 'bare', 'apart'].includes(found.lost) ? 'exists' : 'unique', longer ? m.rowLonger(row, this.quoted(textOf(longer.raw))) : m.rowLost[found.lost](row));
    }
    const parts = rowsOf(snap).parts(found.row), named = aim === 'press' && verb && sel.text !== undefined ? parts.find((n) => n.visible && PRESSED.has(n.role) && says(n, 'name', sel.text!)) : undefined;
    if (named) return no('exists', m.pressByName(this.tell(sel.text!), named.role, verb!, `${flow(this.tell(sel.text!))}, row: ${flow(row)}`)) as Extract<Check, { ok: false }>;
    // A hidden button has no text and no name yet.
    const all = parts.flatMap(wordsOf), hidden = aim === 'press' && snap.nodes.find((n) => !n.visible && PRESSED.has(n.role) && within(snap, n, (p) => p === found.row));
    return refuse('exists', m.rowHas(row, [...new Set(all)].slice(0, 8).map((t) => `"${this.redact(t).slice(0, 40)}"`).join(', ')) + (hidden ? this.overRow(snap, sel, hidden) : ''));
  }

  /** Many lists only show the buttons of a row when the mouse is over it. A tap on the text of the row brings them up, if that text does nothing by itself. */
  private overRow(snap: Snapshot, sel: Selector, n: UiNode): string {
    const [text, more] = sel.row === undefined || n.hiddenBy ? [] : locate(snap, { text: sel.row }).filter((t) => t.visible), acts = (t: UiNode) => PRESSED.has(t.role) || FIELDS.has(t.role) || TOGGLES.has(t.role);
    return !text || more || within(snap, text, acts) ? '' : `\n  ${say().engine.overRow(flow(this.tell(sel.row!)))}`;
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
      if (!n.visible && !(act && n.faint)) return no('visible', who + yet + (aim === 'press' ? this.overRow(snap, sel, n) : ''));
      const part = visiblePart(n.bounds, snap.viewport);
      if (!part) { await this.driver.reveal(n.id); return { ...no('in-view', who), under: n }; }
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
    }, () => sel, lookedFor(sel));
    this.tellShownAs(sel);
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
  private async until(what: string, check: (snap: Snapshot) => Check | Promise<Check>, keep?: () => Selector | undefined, wanted?: string): Promise<void> {
    const start = performance.now(), deadline = this.begin();
    const waited = new Map<Condition, number>();
    /** Where the element under the keyboard was after the screen was told to bring it up. shut: how it went when the keyboard was closed. */
    let pushed: Rect | undefined, shut: 'closed' | 'stays' | 'left' | undefined;
    for (;;) {
      const t = performance.now();
      const read = Date.now(), old = this.recent(), snap = old ?? await this.driver.snapshot();
      if (!old) this.readAt = read;
      this.now = snap;
      this.follow(snap);
      const r = await check(snap);
      if (r.ok) return;
      this.fresh = undefined;
      const left = deadline - performance.now();
      // Not listening is no reason to fail. The next check taps it anyway.
      if (left <= 0 && r.condition !== 'listening') {
        if (r.settles !== undefined) { if (r.settles) this.notes.push(r.settles); return; }
        waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
        throw new StepFailure(what, r.condition, r.detail + (r.under && shut ? `\n  ${say().engine.keyboard[shut]}` : '') + (r.condition === 'exists' && await this.driver.behind?.() ? `\n  ${say().engine.behind}` : '') + this.since(snap, r.condition, wanted, start) + this.stillOpen(snap) + this.notListed(snap, r, keep?.()), waited, performance.now() - start);
      }
      if (r.under && !shut && this.driver.closeKeyboard) {
        // Like people, first try to scroll it up. If it stays where it is, close the keyboard, once in each step.
        const was = pushed;
        pushed = r.under.bounds;
        if (!was && r.condition !== 'in-view') await this.driver.reveal(r.under.id);
        const done = was && same(was, pushed) ? await this.driver.closeKeyboard(r.under.id) : undefined;
        if (done === 'left') { const spent = performance.now() - start; throw new StepFailure(what, r.condition, `${r.detail}\n  ${say().engine.keyboard.left}`, waited, spent); }
        if (done === 'closed') this.closed.push(say().run.keyboardClosed);
        if (done !== 'none') {
          shut = done;
          waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
          continue;
        }
      }
      const kept = r.settles === undefined && !['stable', 'listening'].includes(r.condition) ? keep?.() : undefined, closing = kept && this.target.popups?.length ? await this.closePopup(snap, kept) : undefined;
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
      const found = this.shut.has(p) ? undefined : closerOf(snap, p, keep, this.knows(p)), m = say().engine, words = titleOf(p.visible);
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
      if (['blocked', 'missed'].includes((await this.driver.press(n.id, center(part), 0, false)).kind)) continue;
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

  /** What to change in the config file if a window is in the way that is not written there, or in other words. */
  private notListed(snap: Snapshot, r: Extract<Check, { ok: false }>, keep?: Selector): string {
    const m = say().engine, popups = this.target.popups ?? [], covered = r.condition === 'receives-touch' || (r.condition === 'visible' && r.detail.includes(m.coveredBy('')));
    const found = popups.length && keep && covered ? unlisted(this.asTold(snap), popups, keep) : undefined, few = (all: string[]) => all.slice(0, 3).join(', ');
    if (!found) return '';
    const { near, lines } = found;
    return `\n  ${near ? m.popupNear(titleOf(near.popup.visible), this.redact(near.line).slice(0, 60)) : m.popupNone(few(popups.map((p) => `"${titleOf(p.visible)}"`)), few(lines.map((l) => `"${this.redact(l).slice(0, 60)}"`)))}`;
  }

  /** A tap has worked. was: the screen right before it. log: how many app log entries there were. */
  private from(was: Snapshot | undefined, log: number): void { if (was) this.follow(was); this.tellTrouble(); this.lines = was && { before: this.wholeLines(was), absent: new Set(), came: new Map() }; this.tapLog = log; this.before = was && this.texts(was); this.came.clear(); this.followed = was?.revision; }
  /** Keeps what comes up after a tap. A message that goes away by itself is gone by the time a later check fails. */
  private follow(snap: Snapshot): void {
    if (!this.before || snap.revision === this.followed) return;
    this.followed = snap.revision;
    const now = this.texts(snap), at = performance.now();
    for (const t of now) {
      if (this.before.has(t)) continue;
      const c = this.came.get(t);
      if (!c) this.came.set(t, { at, ms: 0, up: at }); else c.up ??= at;
    }
    for (const [t, c] of this.came) if (c.up !== undefined && !now.has(t)) { c.ms += at - c.up; c.up = undefined; }
    if (!this.lines) return;
    const { before, absent, came } = this.lines, whole = this.wholeLines(snap);
    // An error that was there before the tap, was cleared and has come up again is a new one.
    for (const t of before) if (!whole.has(t)) absent.add(t);
    for (const t of whole) {
      const c = came.get(t);
      if (!c) { if (!before.has(t) || absent.has(t)) { const { within, ...place } = saysTrouble(t) ? this.placeOf(snap, t) : {}; came.set(t, { ms: 0, up: at, last: at, within, ...(saysRefused(t) && place) }); } } else if (c.up === undefined) { c.up = c.last = at; c.fine = false; }
    }
    for (const [t, c] of came) if (c.up !== undefined && !whole.has(t)) {
      c.ms += at - c.up; c.up = undefined;
      // "Not saved" has become "Saving" or "Saved" in the same place.
      c.fine = mayRoll(snap, c.within) || (c.spot !== undefined && linesOf(this.asTold(snap)).some((l) => l.node.spot === c.spot && saysDoing(textOf(l.raw))));
    }
  }
  private placeOf(snap: Snapshot, text: string): Pick<Line, 'alert' | 'spot' | 'within'> {
    const lines = linesOf(this.asTold(snap)), node = lines.find((l) => textOf(l.raw) === text)?.node, of = new Map(snap.nodes.map((n) => [n.id, n]));
    const around = (n: UiNode | undefined) => { const all: UiNode[] = []; for (let at = n; at; at = at.parent === undefined ? undefined : of.get(at.parent)) all.push(at); return all; };
    /** The lines in it, without those that have nothing but buttons. */
    const inside = (box: UiNode) => lines.filter((l) => !PRESSED.has(l.node.role) && chunksOf(l.raw).length > 0 && around(l.node).includes(box));
    /** A box above the page that says no more than this. A form or a whole page may float as well, and tell what cannot be changed there. */
    const small = (box: UiNode) => box.float !== undefined && !snap.nodes.some((n) => FIELDS.has(n.role) && around(n).includes(box)) && inside(box).length <= 2;
    const box = around(node).find((n) => n.live || n.toast || small(n));
    return { alert: !!box && !saysLeave([text, ...inside(box).map((l) => textOf(l.raw))].join('\n')), spot: node?.spot, within: around(node).map((n) => n.id) };
  }

  private wholeLines(snap: Snapshot): Set<string> { return new Set(linesOf(this.asTold(snap)).map((l) => textOf(l.raw)).filter(Boolean)); }
  /**
   * Tells about an error that came up after the last tap and went away by itself. All checks may hold then, although nothing was saved.
   * An app that says that it could not save is always told. Other errors only count if the test says that they must not be there. "Loading" or "No results" comes and goes in apps that work, so nothing is said about that.
   */
  private tellTrouble(): void {
    const m = say().engine, kinds = new Set<string>();
    for (const [text, { ms, up, last, alert, fine }] of this.lines?.came ?? []) {
      const listed = !this.deed.typed && this.unwanted.some((w) => reads(text, w) || whereIn(text, w) === 'alone');
      if ((up !== undefined && !alert) || fine || last < this.deed.at || !((saysRefused(text) && !saysRule(text)) || (listed && saysTrouble(text))) || kinds.has(numberless(text))) continue;
      // Whether some letters are a part of what the app says must not be told to an AI tool. That they are all of a line it can check itself.
      const known = this.expected.map((w) => whereIn(text, w)), told = known.every((w) => w === 'none');
      if (known.includes('alone')) continue;
      kinds.add(numberless(text));
      const said = this.redact(text).slice(0, 80);
      const line = `- expect: { visible: ${flow(said)} }`, note = up !== undefined ? m.troubleUp(said, this.deed.what, line) : m.trouble(said, this.deed.what, Math.max(0.1, ms / 1000).toFixed(1), line);
      if (told) this.asides.push(note);
      this.tasks.push({ for: 'app', ...(told && { note }), own: m.saidNo(this.deed.what) });
    }
  }

  /** What has changed on the screen since the last tap, for when something is missing or has another value. wanted: the words that this step looks for. start: when it began. */
  private since(snap: Snapshot, condition: Condition, wanted: string | undefined, start: number): string {
    this.allNews = undefined;
    if (!this.before || !['exists', 'visible', 'matches'].includes(condition)) return '';
    const m = say().engine, now = this.texts(snap), told = (text: string) => this.redact(text).slice(0, 80), seconds = (ms: number) => Math.max(0.1, ms / 1000).toFixed(1), timed = ({ text, ms }: { text: string; ms: number }) => m.forSeconds(told(text), seconds(ms));
    // The longer it was there, the more likely it is a message for people.
    const all = [...this.came].flatMap(([text, { at, ms }]) => (now.has(text) ? [] : [{ text, at, ms }])).sort((a, b) => b.ms - a.ms), missed = wanted === undefined || condition === 'matches' ? undefined : all.find(({ text }) => reads(text, wanted));
    // It was there before this step began, so the step stands too late in the test. Otherwise it was gone too soon.
    const gone = missed ? `\n  ${m[missed.at < start ? 'tooLate' : 'tooSoon'](told(missed.text), seconds(missed.ms))}` : '';
    // "Saved", and then "Could not save": only what came up later can tell that the app has taken it back.
    const later = (at = Infinity) => !missed || at > missed.at, went = all.filter((w) => later(w.at)), added = [...now].filter((t) => !this.before!.has(t) && later(this.came.get(t)?.at));
    // Of a countdown, one number is enough. A clock or a count that was there before is not what the app has to say, so it is told apart. If a number went up and down again, and nothing else has changed, that is worth more.
    const old = new Set([...this.before].map(numberless)), left = new Set(added.map(numberless)), kinds = new Set<string>();
    const each = went.filter(({ text }) => { const kind = numberless(text), first = !kinds.has(kind); kinds.add(kind); return first; }), words = each.filter(({ text }) => !old.has(numberless(text)) && !left.has(numberless(text)));
    const flashed = new Set(words.length || added.length ? words : each), here = new Set(added.filter((t) => !old.has(numberless(t)))), counted = new Map<string, string>();
    for (const w of each) if (!flashed.has(w)) counted.set(numberless(w.text), timed(w));
    for (const t of added) if (!here.has(t)) counted.set(numberless(t), `"${told(t)}"`);
    for (const t of here) counted.delete(numberless(t));
    const line = <T>(say: (list: string, more: string) => string, all: Iterable<T>, most: number, words: (list: T[]) => string[], both = false) => { const list = [...all], more = list.length - most, half = most / 2, kept = both && more > 0 ? [...words(list.slice(0, half)), '\u2026', ...words(list.slice(-half))] : words(list.slice(0, most)); return list.length ? `\n  ${say(kept.join(', '), more > 0 ? m.more(more) : '')}` : ''; };
    const lines = (few: number, some: number) => line(m.flashed, flashed, few, (list) => list.sort((a, b) => a.at - b.at).map(timed)) + line(m.appeared, here, some, (list) => list.map((t) => `"${told(t)}"`), some === MOST_NEWS) + line(m.counted, counted.values(), few, (list) => list);
    const changed = lines(3, 5), whole = lines(MOST_NEWS, MOST_NEWS);
    // An error may be the last of many texts on a new screen. Apps often add a message at the very end of the page, so both ends of a long list are kept.
    if (whole !== changed) this.allNews = whole.trim().replace(/\n +/g, '\n');
    // What the test looks for may be in there. This is worth more than that the first window has stayed the same.
    const elsewhere = this.pressed && this.driver.events().slice(this.tapLog).some((e) => e.window === 'open') ? `\n  ${m.newWindow(this.pressed)}` : '';
    if (gone || changed || elsewhere) return gone + changed + elsewhere;
    // A text that CSS draws is a change too.
    return this.pressed && !this.drawn?.all.length && now.size === this.before.size && !this.act.told.some((t) => t.fresh) ? `\n  ${m.lastTapped(this.pressed)}${this.unheard ? `\n  ${m[this.unheard]}` : ''}` : '';
  }

  private async look(settleMs = 0): Promise<Snapshot> {
    const read = Date.now(), snap = this.now = await this.driver.snapshot(settleMs);
    // After waiting for the screen to settle, it has all the answers that came until then.
    this.readAt = settleMs && snap.settled && !snap.unfinished?.length ? Date.now() : read;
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
/** The words that a step looks for, also when they are the name of a button. */
const lookedFor = ({ text, name, id, field, row }: Selector): string | undefined => (id === undefined && field === undefined && row === undefined ? text ?? name : undefined);
const plainWords = ({ text, id, role, name, field, row }: Selector): string | undefined => (id === undefined && role === undefined && name === undefined && field === undefined && row === undefined ? text : undefined);
/** Elements where the words stand on their own. "Not visible" searches more widely than "visible" (lines.ts). */
const present = (snap: Snapshot, sel: Selector): UiNode[] => {
  const words = plainWords(sel);
  if (words === undefined) return locateAll(snap, sel).filter((n) => n.visible);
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
/** What is on the screen now and was not there before. A clock that goes on is nothing new. */
const freshly = (snap: Snapshot, was: readonly string[] = []): string[] => { const old = new Set(was), rest = new Set(was.map(numberless)); return signs(snap).filter((s) => !old.has(s) && !(rest.has(numberless(s)) && TICKING.test(s))); };
const signs = (snap: Snapshot): string[] => [...linesOf(snap).map((l) => l.raw), ...snap.nodes.filter((n) => n.visible && !['text', 'other', 'list', 'listitem'].includes(n.role)).map((n) => `${n.role} ${n.checked ?? ''} ${n.enabled} ${n.value ?? ''}\n${n.name ?? n.text ?? ''}`)];
/** Of each kind, this many texts that came up after the last tap are kept for developers. */
const MOST_NEWS = 100;
const TOGGLES: ReadonlySet<UiNode['role']> = new Set<UiNode['role']>(['checkbox', 'radio', 'switch']);
/** Whatever an element may have a secret in, besides its line. */
const TEXTS = ['testId', 'name', 'text', 'own', 'aside', 'drawn', 'value'] as const;
/** The text shown on the screen. Wrappers are left out: only the innermost elements that hold text themselves count. */
const texts = (s: Snapshot): Set<string> => {
  const has = s.nodes.filter((n) => n.visible && n.text), outer = new Set(has.map((n) => n.parent));
  return new Set(has.filter((n) => !outer.has(n.id)).map((n) => n.text!));
};
/** A text as a value inside { } in YAML. */
const flow = (s: string) => (/^\p{L}[\p{L}\p{N} ]*$/u.test(s) && !/^(?:true|false|yes|no|on|off|null)$|\s$/i.test(s) ? s : JSON.stringify(s));
const squash = (s: string | undefined) => s?.replace(/\s+/g, ' ').trim();
const quoted = (v: unknown) => { const s = JSON.stringify(v) ?? say().nothing; return s.length > 300 ? `${s.slice(0, 300)}…` : s; };
