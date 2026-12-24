import { say } from '../i18n/index.ts';
import { plain, reads } from './alike.ts';
import { added, aftermath, count, holder, judge, linesOf, pastOf, replaced, sameLine, screenOf, stays, textOf, whereIn, type Count, type Past, type Screen } from './lines.ts';
import { NotTested, OpenFailure, ToolError, UsageError } from './errors.ts';
import { FIELDS, PRESSED, describe, describeNode, innermost, locate, lookalikes, type Selector } from './locate.ts';
import { Search } from './search.ts';
import { callsAfter, listening } from './traffic.ts';
import type { AppTarget, Call, Driver, Input, Key, OpenOptions, Point, Rect, Snapshot, UiNode } from './types.ts';

/** Conditions to meet before an action, checked from top to bottom. */
export type Condition = 'exists' | 'unique' | 'visible' | 'in-view' | 'stable' | 'enabled' | 'editable' | 'receives-touch' | 'focused' | 'matches' | 'responding' | 'finished' | 'typed';

/** What is done to an element. The names match the ones in the message files. */
type Verb = 'tap' | 'longPress' | 'type' | 'clear' | 'scrollTo' | 'check';
const doing = (verb: Verb, sel: Selector) => say().engine[verb](describe(sel));
/** The same words as the step names in the results. */
const titled = (verb: Exclude<Verb, 'check'>, sel: Selector) => say().step[verb](Object.values(sel).join(' '));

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
/** Some apps send their request a moment after the tap. If nothing was sent, watch for this long after the tap before tapping the same button again. */
const QUIET_MS = 1_000;
/** How often to check whether the earlier work has finished. */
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

/** Secret values entered so far on each device. */
const SECRETS = new WeakMap<Driver, Set<string>>();

/** settles: a note to leave instead of failing if nothing changes until the time limit. Nothing is written when it is empty. until: check again at this time even if the screen does not change. */
type Check = { ok: true; left?: Left } | { ok: false; condition: Condition; detail: string; settles?: string; until?: number };
/** "Not visible" holds, but there is something to tell. */
interface Left { note: string; words?: string; /** Lines that appeared after the last action. Missing if some of the lines were there before it. */ fresh?: string[] }
/** Why the element is being looked for. When it cannot be found, this decides which kind of elements on the screen to list. */
type Aim = 'press' | 'edit';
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
  shown: { e: Expectation; /** Text that appeared after the action. It may be a message that goes away by itself. */ grew: boolean; /** The lines on the screen when it was checked. */ raws: string[]; /** The elements that were checked. */ nodes: UiNode[] }[];
  gone: Selector[];
  /** Text confirmed as visible after this action. */
  told: string[];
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
  /** Whether a link to another place on the same screen was tapped. */
  jumped?: boolean;
  /** What else to check when only "not visible" was checked. */
  alone?: string;
}

const noAct = (): Act => ({ what: '', at: performance.now(), tapped: false, log: 0, shown: [], gone: [], told: [], left: [], faded: new Set(), seen: false, checked: false, changed: true });

/** When the app freezes, the driver does not answer either. Every request gets a deadline. */
function guard(d: Driver, limit: () => number, frozen: () => void): Driver {
  const within = async <T>(work: Promise<T>, ms: number): Promise<T> => {
    let timer: NodeJS.Timeout;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => { frozen(); reject(new StepFailure(say().engine.request, 'responding', say().engine.frozen, new Map(), ms)); }, ms); });
    try { return await Promise.race([work, late]); }
    catch (e) { throw isKnown(e) ? e : new ToolError(`${(e as Error).name}: ${(e as Error).message}`, { cause: e }); } finally { clearTimeout(timer!); }
  };
  return {
    platform: d.platform,
    open: (app, o) => within(d.open(app, o), OPEN_MS),
    close: () => d.close(),
    snapshot: (settleMs = 0) => within(d.snapshot(settleMs), Math.max(limit(), settleMs + 1_000)),
    waitForChange: (since, ms) => within(d.waitForChange(since, ms), Math.max(limit(), ms + 1_000)),
    press: (n, at, holdMs) => within(d.press(n, at, holdMs), holdMs + limit()),
    inspect: (nodes, part) => within(d.inspect(nodes, part), limit()),
    ...(d.calls && { calls: () => d.calls!() }),
    ...(d.rolls && { rolls: () => within(d.rolls!(), limit()) }),
    ...(d.swallowed && { swallowed: () => within(d.swallowed!(), limit()) }),
    reveal: (n) => within(d.reveal(n), limit()),
    perform: (i) => within(d.perform(i), limit()),
    screenshot: (mask) => within(d.screenshot(mask), limit()),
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
  private presses: { what: string; sel: string; node: UiNode; /** Time by the device's clock. */ at: number; /** The screen right before the tap. */ was: string }[] = [];
  /** Messages that may go away by themselves: checked text that was added to a screen that otherwise stayed the same. */
  private readonly raised: Selector[] = [];
  /** A field that did not take all of the text. If the next step checks the value left in it, the test is about the app blocking the input. */
  short?: { sel: Selector; node: string; error: StepFailure };
  private altered?: { sel: Selector; node: string; note: string };
  private act: Act = noAct();
  /** The step that is running, and a promise that resolves when it ends. */
  private running?: { what: string; done: Promise<unknown> };
  private readonly secretTexts: Set<string>;
  private readonly target: AppTarget;
  private readonly secrets: Selector[] = [];
  /** The text shown right before the last tap. When something fails, it tells what has changed since. */
  private before?: Set<string>;
  /** The last element tapped. Checkboxes and fields are left out, since tapping them does not change any text. */
  private pressed?: string;
  private now?: Snapshot;
  /** The screen read after the last action. The next step uses it instead of reading again. */
  private fresh?: { snap: Snapshot; at: number };

  /** When the current step has to be finished. */
  private deadline = 0;
  private frozen = false;

  constructor(driver: Driver, target: AppTarget, timeoutMs = 10_000, noAnswerMs = NO_ANSWER_MS) {
    this.driver = guard(driver, () => (this.frozen ? Math.min(noAnswerMs, FROZEN_MS) : Math.max(noAnswerMs, this.deadline - performance.now())), () => { this.frozen = true; });
    this.target = target;
    this.timeoutMs = timeoutMs;
    // Values from an earlier test may still be on the screen, so keep hiding them on the same device.
    this.secretTexts = SECRETS.get(driver) ?? SECRETS.set(driver, new Set()).get(driver)!;
    this.remember();
  }

  private begin(): number { return this.deadline = performance.now() + this.timeoutMs; }

  /** Steps run one at a time. A missing await in a TypeScript test makes two steps overlap, so say so right away. */
  private step(what: string, work: () => Promise<void>): Promise<void> {
    const before = this.running;
    if (before) { this.unawaited(); return Promise.reject(new UsageError(say().engine.notAwaited(before.what))); }
    const done = work().finally(() => { if (this.running === own) this.running = undefined; }), own = this.running = { what, done };
    return done;
  }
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
      await this.driver.open(this.target, { reset: options.reset ?? false, params: options.params ?? {} });
      this.act.at = performance.now();
      this.begin();
      await this.settle();
    });
  }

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

  press(key: Key): Promise<void> {
    return this.step(say().step.press(key), async () => {
      this.whole();
      this.begin();
      this.start(say().step.press(key), true, this.recent() ?? await this.driver.snapshot());
      await this.driver.perform({ kind: 'key', key });
      await this.settle();
    });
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
  private whole(): void { const { short } = this; this.short = this.altered = undefined; if (short) throw short.error; }
  /** If the value of the field was checked, the user knows that the app changes it that way. */
  private valued(e: Expectation, snap: Snapshot): void {
    const id = e.value === undefined ? undefined : locate(snap, e.visible!).find((n) => n.visible)?.id;
    if (id === undefined) return;
    const own = (f?: { sel: Selector; node: string }) => f !== undefined && (f.node === id || alike(f.sel, e.visible!));
    if (own(this.short)) this.short = undefined;
    if (this.altered && own(this.altered)) { this.notes.splice(this.notes.lastIndexOf(this.altered.note), 1); this.altered = undefined; }
  }
  /** Compares the previous action with the checks that followed it. */
  private close(): void {
    const { what, tapped, seen, checked, alone, changed, told, left, faded, swiped } = this.act, m = say().engine;
    // If the new message was also checked as visible, the user has told us that it is supposed to appear.
    for (const { note, words, fresh } of left) if (!fresh?.every((raw) => tells(raw, words!, told))) this.notes.push(note);
    if (alone && !seen) this.flaws.push(m.onlyGone(swiped ?? what, alone));
    else if (tapped && !changed && checked) this.notes.push(m.alreadySo(what));
    else this.notes.push(...[...faded].map(m.faded));
  }
  /** Ends the test. Reasons why it cannot be called a pass are left in flaws. */
  finish(): void {
    if (this.short) this.flaws.push(this.short.error.message);
    this.short = undefined;
    this.close();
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
    const calm = async () => { last = await this.driver.snapshot(patience); if (!last.settled) patience = RESTLESS_MS; return last; };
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

  /** Hides secret values in a text. Used for every message that leaves the tool. */
  redact(s: string): string {
    return this.secretPattern ? s.replace(this.secretPattern, say().hidden) : s;
  }
  private secretPattern?: RegExp;
  private hide(text: string): void {
    if (!text.trim()) return; // Hiding a space would hide every space in the message.
    const exact = (t: string) => t.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
    // Find it even if the app shows it again with spaces, dashes or dots added or removed, as with card numbers.
    const bare = [...text.replace(/[\s\-.]/g, '')];
    if (bare.length >= 4) this.secretTexts.add(bare.map(exact).join('[\\s\\-.]*'));
    // A very short value may be part of another text. Hide it only where it stands on its own.
    else this.secretTexts.add(`(?<![\\p{L}\\p{N}])${exact(text)}(?![\\p{L}\\p{N}])`);
    // Logs may also hold it as JSON, inside an address or as base64.
    if (text.length >= 4) for (const t of [JSON.stringify(text).slice(1, -1), encodeURIComponent(text), Buffer.from(text).toString('base64')]) this.secretTexts.add(exact(t));
    this.remember();
  }
  private remember(): void {
    if (this.secretTexts.size) this.secretPattern = new RegExp([...this.secretTexts].sort((a, b) => b.length - a.length).join('|'), 'giu');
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
    return this.step(sel ? doing('check', sel) : 'expect', () => {
      this.checks++;
      if (!sel) throw new UsageError(say().engine.needsTarget);
      return none ? this.expectGone(none) : this.expectShown(e, sel);
    });
  }

  private async expectShown(e: Expectation, sel: Selector): Promise<void> {
    const { act } = this;
    let sure = false, notes: string[] = [];
    // Some tests wait for something to go away and then come back.
    act.gone = act.gone.filter((g) => !alike(g, sel));
    await this.until(doing('check', sel), async (snap) => {
      const r = await this.shows(snap, e);
      ({ sure, notes } = r);
      if (!r.check.ok) return r.check;
      // What was confirmed as gone must still be gone on this screen.
      for (const gone of act.gone) { const back = await this.gone(snap, gone, { spot: '' }); if (!back.ok && back.settles === undefined) return no('matches', say().engine.cameBack(describe(gone), describe(sel))); }
      return r.check;
    });
    this.notes.push(...notes);
    if (sure) this.proven++;
    this.valued(e, this.now!);
    this.saw(e, this.now!);
  }

  /** A "visible" check has passed. */
  private saw(e: Expectation, snap: Snapshot): void {
    const { act } = this, had = act.before ? this.agreeing(act.before, e) : [], was = had.length, nodes = this.agreeing(snap, e), grew = act.before !== undefined && nodes.length > was, raws = linesOf(snap).map((l) => l.raw);
    act.seen = act.checked = true;
    for (const t of [e.visible!.text, e.visible!.name, e.text]) if (t) act.told.push(t);
    act.changed ||= e.count === undefined ? was !== 1 : was !== e.count;
    // The "Pricing" link brought "Our prices" into view from outside the screen.
    const inside = (s: Snapshot, all: UiNode[]) => all.some((n) => visiblePart(n.bounds, s.viewport));
    act.changed ||= act.jumped === true && !inside(act.before!, had) && inside(snap, nodes);
    act.shown.push({ e, grew, raws, nodes });
    if (grew && stays(linesOf(act.before!).map((l) => l.raw), raws)) this.raised.push(e.visible!);
  }
  /**
   * Checked text went away while we were watching. Can it be a message that goes away by itself? If "Added" is still showing when another item is added, the count does not go up,
   * so look at whether the text was added to an existing screen earlier in this run. Either way the rest of the screen must stay. A blank page or another screen does not qualify.
   */
  private fades(e: Expectation, raws: string[], nodes: UiNode[], snap: Snapshot): boolean {
    const sel = e.visible!, words = plainWords(sel), now = linesOf(snap).map((l) => l.raw), calm = stays(raws, now, words);
    if (this.act.before === undefined) {
      // After opening the app, all text is new. If other text was there too, it has to stay. A switch to the sign-in screen is not a message going away.
      // If "Loading" was all there was from the start, this cannot be told apart from content arriving in its place.
      const own = nodes.flatMap((n) => [n.line, n.text]), alone = raws.every((raw) => (words !== undefined && whereIn(raw, words) !== 'none') || own.some((t) => t !== undefined && sameLine(raw, t)));
      return now.length > 0 && (alone || calm);
    }
    const there = (t: Screen) => words !== undefined && this.counted(t, words).alone.size > 0;
    // "Copied" turning back into "Copy" is not a different text taking its place.
    if (replaced(nodes, [...raws, ...this.trail.filter((t) => !there(t)).flatMap((t) => t.raws)], snap)) return false;
    return calm && (this.raised.some((r) => alike(r, sel)) || (words !== undefined && this.trail.some((t, i) => i > 0 && there(t) && !there(this.trail[i - 1]!) && stays(this.trail[i - 1]!.raws, t.raws))));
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
    let held: number | undefined, left: Left | undefined;
    await this.until(doing('check', sel), async (snap) => {
      const r = await this.gone(snap, sel, last);
      left = r.ok ? r.left : undefined;
      if (!r.ok && r.settles === undefined) { held = undefined; return r; }
      let missing: string | undefined, still = 0;
      const faded: string[] = [];
      for (const { e, grew, raws, nodes } of act.shown) if (!grew) { const { check } = await this.shows(snap, e); if (check.ok || check.settles !== undefined) still++; else if (this.fades(e, raws, nodes, snap)) faded.push(describe(e.visible!)); else missing ??= `${m.notTogether(describe(e.visible!))}\n  ${check.detail}`; }
      act.faded = new Set(act.before === undefined && still ? [] : faded);
      // After opening the app all text is new, so we cannot tell which of it is a passing message. It is enough if one of them is still there.
      if (missing !== undefined && !(act.before === undefined && still)) { held = undefined; return no('matches', missing); }
      if (!r.ok) return r;
      const now = performance.now();
      held ??= now;
      return now < enough ? { ...no('matches'), settles: '', until: enough } : { ok: true };
    });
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
    const old = texts(before), kept = now.filter((t) => old.has(t)).map((t) => [t, far(t)] as const).sort((a, b) => a[1] - b[1]).map(([t]) => t), fresh = now.filter((t) => !old.has(t));
    return [kept.length ? m.addOne(list(kept)) : m.addAny, ...(fresh.length ? [m.addFresh(list(fresh))] : [])].join('\n  ');
  }

  /** Whether the element cannot be seen on the screen now. last is an element that scrolling could not reach, and its place. */
  private async gone(snap: Snapshot, sel: Selector, last: { spot: string }): Promise<Check> {
    const m = say().engine, words = sel.id === undefined && sel.role === undefined ? sel.text ?? sel.name : undefined, apart = plainWords(sel);
    // Alerts are closed as soon as they open, so they never stay on the screen. One that came up after the same action counts as shown.
    const told = words && this.driver.events().slice(this.act.log).find((e) => e.dialog !== undefined && (reads(e.dialog, words) || whereIn(e.dialog, words) === 'alone'));
    // "Apple / Removed from your cart" is an alert that names what was removed. If the line with those words is gone, only the screen counts. The text of the alert is reported separately.
    if (told && !(apart !== undefined && this.dropped(snap, apart))) return no('matches', m.inDialog(this.redact(told.dialog!)));
    const lines = apart === undefined ? [] : linesOf(snap).filter((l) => whereIn(l.raw, apart) === 'alone').map((l) => ({ raw: l.raw, ...holder(snap, l, apart) }));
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
        if (r.left === 'here') return no('matches', m.unexpected(this.who(l.node)) + (notice ? `\n  ${m.meantToShow(this.quoted(textOf(l.raw)))}` : past.shut ? `\n  ${m.windowShut(this.redact(apart))}` : ''));
        (notice ? fresh : old).push(l.raw);
      }
      const all = [...fresh, ...old];
      return { ok: true, left: all.length ? { note: m.stillElsewhere(this.redact(apart), all.slice(0, 3).map((t) => this.quoted(textOf(t))).join(', ')), words: apart, fresh: old.length ? undefined : fresh } : this.mention(snap, apart, past) };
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

  /** Words that no longer stand on their own but remain inside a longer text or as a name. Messages such as "Apple was removed" are not reported. */
  private mention(snap: Snapshot, words: string, past = this.past(snap, words)): Left | undefined {
    const m = say().engine, name = this.redact(words), same = (t: string | undefined) => t !== undefined && plain(t).toLowerCase() === plain(words).toLowerCase();
    const lines = linesOf(snap).filter((l) => whereIn(l.raw, words) === 'word' && !aftermath(past, l.raw) && !(added(past, l.raw) && tells(l.raw, words, this.act.told))).map((l) => l.raw);
    if (lines.length) return { note: m.partOfText(name, this.quoted(textOf(lines[0]!))), words, fresh: lines.every((raw) => added(past, raw)) ? lines : undefined };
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

  /** Whether the element is visible on the screen now, as described. sure means that the text itself was confirmed to be visible. */
  private async shows(snap: Snapshot, e: Expectation): Promise<{ check: Check; notes: string[]; sure: boolean }> {
    const m = say().engine, sel = e.visible!, all = locate(snap, sel).filter((n) => n.visible), fails = (check: Check) => ({ check, notes: [], sure: false });
    // If it was found by its text, or its text is compared, that text has to be visible.
    const part = sel.text !== undefined || sel.name !== undefined || e.text !== undefined ? 'text' : 'any';
    // A name that only screen readers read, such as "Delete" on a trash can icon, does not count as visible when the check is written as text.
    if (sel.text !== undefined && all.some((n) => n.silent)) {
      snap = { ...snap, nodes: snap.nodes.filter((n) => !n.silent) };
      if (all.every((n) => n.silent)) return fails(no('visible', m.pictureOnly(sel.text, all[0]!.role)));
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
    const { seen, by, notes, moving, lost, sure } = await this.uncovered(hits, sel, part);
    if (e.count !== undefined && seen.length !== e.count) return fails(no('matches', `${m.count(e.count, seen.length)}${by ? `\n  ${m.notCountedCovered(by)}` : ''}${lost ? `\n  ${m.notCountedLost}` : ''}`));
    if (e.count === undefined && !seen.length && by === undefined) return fails(no('visible', `${m.lost(this.who(hits[0]!))}\n  ${m.scrollFirst}\n  ${m.sideways}`));
    if (e.count === undefined && !seen.length) return fails(no('visible', this.under(hits[0]!, by!)));
    const r = wrong(seen);
    if (r) return fails(r);
    // We will know once it stops moving. If it keeps moving to the end, leave a note and go on.
    return { check: moving ? { ...no('stable', this.who(seen[0]!)), settles: '' } : { ok: true }, notes, sure: sure && !moving };
  }

  private agrees(n: UiNode, e: Expectation): Check {
    if (n.secure && e.value !== undefined) throw new UsageError(say().engine.passwordValue);
    const m = say().engine;
    const wants: [string, unknown, unknown][] = [
      [m.text, e.text, n.silent ? '' : squash(n.text ?? n.name)], [m.value, e.value, n.value],
      [m.enabled, e.enabled, n.enabled], [m.checked, e.checked, n.checked],
    ];
    for (const [label, want, got] of wants) if (want !== undefined && want !== got && !(typeof want === 'string' && typeof got === 'string' && reads(want, got))) return no('matches', m.differs(label, this.quoted(want), this.quoted(got)));
    return { ok: true };
  }

  /** No element has exactly this text. If the text is somewhere on the screen, says where. */
  private partly(snap: Snapshot, sel: Selector): string | undefined {
    const m = say().engine, words = plainWords(sel);
    if (words === undefined) return undefined;
    const field = snap.nodes.find((n) => n.visible && reads(n.drawn, words));
    if (field) return m[field.hint ? 'onlyHint' : 'onlyField'](this.redact(words), this.who(field));
    const same = (t: string | undefined) => t !== undefined && plain(t).toLowerCase() === plain(words).toLowerCase(), twin = snap.nodes.find((n) => n.visible && !n.silent && same(n.text));
    if (twin) return m.otherCase(this.redact(words), this.quoted(twin.text!));
    const line = linesOf(snap).find((l) => whereIn(l.raw, words) !== 'none');
    return line && m.within(this.redact(words), this.quoted(textOf(line.raw)));
  }
  /** If the text is only the name of a button or picture, says how to write that. */
  private unread(snap: Snapshot, sel: Selector): string | undefined {
    const words = plainWords(sel), named = words === undefined ? undefined : snap.nodes.find((n) => n.visible && (PRESSED.has(n.role) || n.role === 'image') && reads(n.name, words));
    return named && say().engine.nameOnly(this.redact(words!), named.role);
  }
  /** Nothing matches both the role and the name: elements with the same name but another role. */
  private namesake(snap: Snapshot, sel: Selector): string | undefined {
    if (sel.role === undefined || sel.name === undefined) return undefined;
    const roles = innermost(snap, snap.nodes.filter((n) => n.visible && n.role !== sel.role && !['text', 'other', 'list', 'listitem'].includes(n.role) && reads(n.name, sel.name!))).map((n) => n.role);
    return roles.length ? say().engine.sameName([...new Set(roles)].map((r) => `${r} ${roles.filter((x) => x === r).length}`).join(', ')) : undefined;
  }

  /** Leaves out what is completely covered by something else or cannot be reached by scrolling. Used only for elements a check has picked. lost holds the ones that cannot be reached, with their place. */
  private async uncovered(hits: UiNode[], sel: Selector, part: 'text' | 'any'): Promise<{ seen: UiNode[]; by?: string; notes: string[]; moving: boolean; lost: string; sure: boolean }> {
    const seen: UiNode[] = [], notes = new Set<string>(), m = say().engine;
    let by: string | undefined, moving = false, lost = '', sure = true;
    const answers = await this.driver.inspect(hits.map((n) => n.id), part);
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
      const unknown = this.secretTexts.size ? (snap.unseen ?? []).map((u) => u.id) : [];
      return [...new Set([...unknown, ...[...snap.nodes.filter((n) => n.secure), ...this.secrets.flatMap((sel) => locate(snap, sel)), ...shown].map((n) => n.id)])];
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
    const own = describe(sel), words = sel.text ?? sel.name, turned = (p: App['presses'][number]) => words !== undefined && !reads(p.node.text, words) && !reads(p.node.name, words);
    const last = this.presses.findLast((p) => p.sel === own || (!turned(p) && (p.node.id === n.id || (n.testId !== undefined && p.node.testId === n.testId && p.node.role === n.role))));
    if (!last || !this.driver.calls) return undefined;
    if (!this.done(last).done) return last;
    this.presses = this.presses.filter((p) => p !== last);
    return undefined;
  }
  /** If a request was sent, keep watching until the time limit, since some apps keep asking whether the work is done even after the answer. If none was sent, only watch for a late one. */
  private done(last: App['presses'][number]): { done: boolean; sent: Call[]; waiting: Call[] } {
    const { sent, waiting, from } = callsAfter(this.driver.calls!(), last.at);
    return { done: !waiting.length && Date.now() >= (sent.length ? last.at + this.timeoutMs : from + Math.min(QUIET_MS, this.timeoutMs)), sent, waiting };
  }
  /** Waits for the earlier work to finish so that nothing is sent twice. It fails if one answer takes longer than the time limit. */
  private async finishing(last: App['presses'][number], what: string): Promise<void> {
    const start = performance.now();
    for (;;) {
      const { done, sent, waiting } = this.done(last), stuck = waiting.find((c) => Date.now() - c.at > this.timeoutMs), spent = performance.now() - start;
      if (stuck && spent > NEWS_MS) {
        const moved = linesOf(await this.look()).map((l) => l.raw).join('\n') !== last.was;
        if (!waiting.every((c) => listening(c, sent, moved))) throw new StepFailure(what, 'finished', say().engine.stillBusy(last.what, stuck.to), new Map([['finished', spent]]), spent);
        // A connection that waits for news never ends. If only those are left, tap and leave a note.
        this.notes.push(say().engine.stillOpen(last.what, stuck.to));
        this.presses = this.presses.filter((p) => p !== last);
      }
      if (done || (stuck && spent > NEWS_MS)) { this.againMs += spent; this.fresh = undefined; return; }
      await new Promise((done) => setTimeout(done, POLL_MS));
    }
  }

  private aim(sel: Selector, verb: Verb, holdMs: number, aim: Aim, wait: (n: UiNode) => boolean): Promise<UiNode> {
    let moved = false;
    const needs: Condition[] = ['stable', 'enabled'];
    if (aim === 'edit') needs.push('editable');
    return this.ready(sel, verb, needs, aim, async (n, at) => {
      if (n.focused && aim === 'edit') return { ok: true }; // It already has the focus, so do not tap it again.
      if (aim === 'press' && wait(n)) return { ok: true }; // Return without tapping.
      const was = this.now, log = this.driver.events().length, start = performance.now(), clock = Date.now(), r = await this.driver.press(n.id, at, holdMs);
      if (r.kind !== 'blocked') { this.before = was && texts(was); this.pressed = aim === 'edit' || TOGGLES.has(n.role) ? undefined : this.who(n); }
      if (r.kind !== 'blocked' && aim === 'press') {
        const what = titled(verb as 'tap', sel);
        this.start(what, true, was, log);
        this.act.at = start;
        this.act.jumped = was !== undefined && within(was, n, (x) => x.anchor === true);
        this.presses.push({ what, sel: describe(sel), node: n, at: clock, was: was ? linesOf(was).map((l) => l.raw).join('\n') : '' });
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
      const node = await this.touch(sel, verb, 0, 'edit'), was = this.now, log = this.driver.events().length, r = await this.driver.perform(input(node));
      this.fresh = undefined;
      if (r.kind === 'refused') throw new UsageError(`${doing(verb, sel)}: ${r.why}`);
      if (r.kind !== 'blocked') {
        this.start(titled(verb as 'type', sel), false, was, log);
        if (r.kind === 'yes' && r.got !== undefined) {
          const m = say().engine, got = this.detail === say().hidden ? m.characters([...r.got].length) : `"${r.got}"`, spent = performance.now() - start;
          // There is no way to check the value of a password.
          if (r.lost && node.secure) throw new StepFailure(doing(verb, sel), 'typed', m.dropped(got), new Map(), spent);
          if (r.lost) this.short = { sel, node: node.id, error: new StepFailure(doing(verb, sel), 'typed', `${m.dropped(got)}\n  ${m.orCheck(node.name ? `role: ${node.role}, name: ${JSON.stringify(this.redact(node.name))}` : node.testId ? `id: ${JSON.stringify(node.testId)}` : `role: ${node.role}`, this.detail === say().hidden ? '...' : JSON.stringify(r.got))}`, new Map(), spent) };
          else this.notes.push((this.altered = { sel, node: node.id, note: m.altered(describe(sel), got) }).note);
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

  private single(snap: Snapshot, sel: Selector, aim?: Aim): { node: UiNode } | Extract<Check, { ok: false }> {
    const hits = locate(snap, sel, !!aim), m = say().engine;
    if (!hits.length) {
      const near = lookalikes(snap, sel).map((n) => `\n    - ${this.who(n)}`).join('');
      const unseen = snap.unseen?.length ? `\n  ${m.unreadable(snap.unseen.map((u) => u.what).join(', '))}` : '';
      const want = sel.name ?? sel.text ?? sel.field, aside = want && snap.nodes.find((n) => reads(n.aside, want));
      const silent = aside ? `\n  ${m.silent(this.who(aside))}` : '';
      return no('exists', `${m.lookingFor(describe(sel))}${silent}${near ? `\n  ${m.similar}${near}` : blank(snap) ? `\n  ${m.blank}` : aim ? this.others(snap, aim) : ''}${unseen}`) as Extract<Check, { ok: false }>;
    }
    if (hits.length > 1) return no('unique', `${m.candidates(hits.length)}\n${hits.slice(0, 5).map((n) => `    - ${this.who(n)}`).join('\n')}`) as Extract<Check, { ok: false }>;
    return { node: hits[0]! };
  }

  /** When nothing similar exists either: what is on the screen instead. */
  private others(snap: Snapshot, aim: Aim): string {
    const m = say().engine, kind = aim === 'edit' ? FIELDS : PRESSED, all = snap.nodes.filter((n) => n.visible && kind.has(n.role));
    if (!all.length) return `\n  ${aim === 'edit' ? m.noFields : m.noButtons}`;
    const called = all.map((n) => { const name = squash(n.name ?? n.text); return name ? `"${this.redact(name).slice(0, 40)}"` : n.testId ? `id="${n.testId}"` : m.unnamed; });
    return `\n  ${m[aim === 'edit' ? 'fields' : 'buttons'](called.slice(0, 8).join(', '), called.length > 8 ? m.more(called.length - 8) : '')}`;
  }

  /** Waits until all conditions are met. With act, runs it the moment they are, and keeps waiting if act refuses. */
  private async ready(sel: Selector, verb: Verb, needs: Condition[], aim: Aim | undefined, act?: (n: UiNode, at: Point) => Promise<Check>): Promise<UiNode> {
    let last: { id: string; bounds: Rect } | undefined;
    let found: UiNode | undefined;
    await this.until(doing(verb, sel), async (snap) => {
      const one = this.single(snap, sel, aim);
      if (!('node' in one)) return one;
      const n = one.node, who = this.who(n), yet = n.unsupported ? `\n  ${say().engine.unsupported[n.unsupported]}` : '';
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
      if (act) { const r = await act(n, center(part)); if (!r.ok) return r; }
      found = n;
      return { ok: true };
    });
    return found!;
  }

  private async until(what: string, check: (snap: Snapshot) => Check | Promise<Check>): Promise<void> {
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
      if (left <= 0) {
        if (r.settles !== undefined) { if (r.settles) this.notes.push(r.settles); return; }
        waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
        throw new StepFailure(what, r.condition, r.detail + this.since(snap, r.condition), waited, performance.now() - start);
      }
      // Movement only shows by comparing with the very next frame. Everything else changes only when the screen does.
      if (r.until !== undefined) {
        // It already holds. All that is left is to watch until the set time, so read slowly even if the screen never stops changing.
        const rest = Math.max(1, Math.min(left, r.until - performance.now()));
        await Promise.all([this.driver.waitForChange(snap.revision, rest), new Promise((done) => setTimeout(done, Math.min(rest, WATCH_MS)))]);
      } else if (r.condition !== 'stable') await this.driver.waitForChange(snap.revision, left);
      waited.set(r.condition, (waited.get(r.condition) ?? 0) + performance.now() - t);
    }
  }

  /** What has changed on the screen since the last tap, for when something is missing or has another value. */
  private since(snap: Snapshot, condition: Condition): string {
    if (!this.before || !['exists', 'visible', 'matches'].includes(condition)) return '';
    const m = say().engine, now = texts(snap), added = [...now].filter((t) => !this.before!.has(t));
    if (added.length) return `\n  ${m.appeared(added.slice(0, 5).map((t) => `"${this.redact(t).slice(0, 80)}"`).join(', '), added.length > 5 ? m.more(added.length - 5) : '')}`;
    return this.pressed && now.size === this.before.size ? `\n  ${m.lastTapped(this.pressed)}` : '';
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
    if (!snap.settled) this.notes.push(say().engine.restless(SETTLE_MS / 1000));
    for (const u of snap.unfinished ?? []) this.notes.push(say().engine.unfinished(SETTLE_MS / 1000, u));
  }
}

/** Whether a new line is the message that was also checked as visible. Checking the title "Cart" does not mean checking "Error while removing from Cart". */
const tells = (raw: string, words: string, told: readonly string[]) => told.some((t) => !reads(t, words) && whereIn(raw, t) === 'alone');
const alike = (a: Selector, b: Selector) => plain(describe(a)) === plain(describe(b));
/** The text of a check that has nothing but text. With a role or an ID, only that element counts. */
const plainWords = ({ text, id, role, name, field }: Selector): string | undefined => (id === undefined && role === undefined && name === undefined && field === undefined ? text : undefined);
/** Elements where the words stand on their own. "Not visible" searches more widely than "visible" (lines.ts). */
const present = (snap: Snapshot, sel: Selector): UiNode[] => {
  const words = plainWords(sel);
  if (words === undefined) return locate(snap, sel).filter((n) => n.visible);
  return linesOf(snap).filter((l) => whereIn(l.raw, words) === 'alone').map((l) => holder(snap, l, words).node);
};
/** Whether the element itself or anything around it is like that. */
const within = (snap: Snapshot, node: UiNode, is: (n: UiNode) => boolean): boolean => {
  const byId = new Map(snap.nodes.map((n) => [n.id, n]));
  for (let at: UiNode | undefined = node; at; at = at.parent === undefined ? undefined : byId.get(at.parent)) if (is(at)) return true;
  return false;
};
/** No text, no picture and no button. If some area cannot be read, the screen is not called blank. */
const blank = (snap: Snapshot): boolean => !snap.unseen?.length && !snap.nodes.some((n) => n.visible && (n.text || n.role !== 'other'));
const TOGGLES: ReadonlySet<UiNode['role']> = new Set<UiNode['role']>(['checkbox', 'radio', 'switch']);
/** The text shown on the screen. Wrappers are left out: only the innermost elements that hold text themselves count. */
const texts = (s: Snapshot): Set<string> => {
  const has = s.nodes.filter((n) => n.visible && n.text), outer = new Set(has.map((n) => n.parent));
  return new Set(has.filter((n) => !outer.has(n.id)).map((n) => n.text!));
};
const squash = (s: string | undefined) => s?.replace(/\s+/g, ' ').trim();
const quoted = (v: unknown) => { const s = JSON.stringify(v) ?? say().nothing; return s.length > 300 ? `${s.slice(0, 300)}…` : s; };
