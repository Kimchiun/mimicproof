import { allowed, beginning, plainAddress } from '../ai/scope.ts';
import { RUN } from '../brand.ts';
import { loadConfig, type AppSettings, type Config } from '../core/config.ts';
import { App } from '../core/engine.ts';
import { Asked } from '../core/errors.ts';
import type { Step } from '../core/flow.ts';
import { titleOf } from '../core/locate.ts';
import { hideIn, looksSecret, secretsIn, traces, withoutPiece } from '../core/secrets.ts';
import type { Driver, Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { CODE, PASSWORD } from '../i18n/ko.ts';
import { placeOf } from '../look/command.ts';
import { readScreen, type Screen } from '../look/screen.ts';
import { entriesOf, entryOf, isCheck, opensFresh, withoutText, type Entry } from './draft.ts';
import { afterAway, changes, eventsOf, faultOf, fitting, meanings, notesOf, questionOf, rowsOf, unsure, whyOf, type Row, type Sight } from './share.ts';
import { Refused, watch, type Watch } from '../ai/watch.ts';

/** What the command gives to the server. */
export interface Host { version: string; platforms: Platform[]; /** The folder that the AI tool works in. */ cwd: string; timeoutMs?: number; start(platform: Platform): Driver }
/** What was operated. */
export interface On { app: string; address: string; device: string }
/** An app and how much of it may be shown. */
export interface Place { name: string; platform: Platform; address: string; settings: AppSettings; scope: 'names' | 'text'; /** The environment variables that may be typed into any field. */ env: readonly string[] }
/** own: our words and those of the AI tool. app: what came from the app. Nothing is hidden in the end any more, so words of a file and of the app have to go through Secrets before they get in here. places: the apps it came from, and how much of them was allowed when it was read. */
export interface Reply { on: On | On[] | null; own: Record<string, unknown>; app?: Record<string, unknown>; places?: Place[]; failed?: boolean }
export interface Call { signal: AbortSignal; progress(done: number, all: number, what: string): void }

/** How long to wait for answers from servers before the screen is shown. Some apps keep a request open all the time. */
const PATIENCE_MS = 3_000;
/** The most characters for the list of what is gone. */
const GONE_ROOM = 2_000;
/** A value this short is part of too many other texts. */
const SHORTEST_SECRET = 6;

const firstLine = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0]!;
/** The config file, or why it cannot be used. The parts of a wrong address stay here, since it may have a password in it. */
export async function configOf(host: Host): Promise<Config> {
  try { return await loadConfig(host.cwd); } catch (e) {
    const m = say().mcp, line = firstLine(e);
    if (line === say().config.missing(host.cwd)) throw new Refused(`${line}\n${m.noConfig}`);
    throw new Refused(m.badConfig(line.replace(/"[^"]*[@?#][^"]*"/g, '"..."')), true);
  }
}

/** Finds an app of the config file. It is refused if the user has not allowed AI tools to see it. */
export async function placeNow(host: Host, config: Config, name: string, platform?: Platform): Promise<Place> {
  let at: ReturnType<typeof placeOf>;
  try { at = placeOf(config, name, platform && [platform], host.platforms); } catch (e) { throw new Refused(firstLine(e)); }
  const { scope, moved, grant } = await allowed(config, name, at.address), m = say();
  if (scope === 'off') throw new Refused([m.mcp.off(name), ...(moved === undefined ? [] : [m.ai.moved(beginning(moved))]), m.ai.turnOn(name)].join('\n'));
  return { name, ...at, settings: config.apps[name]!, scope, env: grant?.env ?? [] };
}

/** Every value that must not reach the AI tool, wherever it shows up. */
export class Secrets {
  private readonly all = new Set<string>();
  private pattern?: RegExp;
  learn(...values: (string | undefined)[]): void { for (const v of values) if (v?.trim() && !this.all.has(v)) { this.all.add(v); this.pattern = undefined; } }
  /** Takes in the environment variables that are secret by their name. The AI tool may have started us with a file full of them. */
  learnFrom(env: Record<string, string | undefined>): void { for (const [name, value] of Object.entries(env)) if (looksSecret(name) && value && value.length >= SHORTEST_SECRET) this.learn(value); }
  /** The password in an address, and what stands after the ? under a name such as token. */
  learnAddress(address: string): void { this.learn(...secretsIn(address)); if (URL.canParse(address)) for (const [name, value] of new URL(address).searchParams) if (looksSecret(name)) this.learn(value); }
  list(): string[] { return [...this.all]; }
  /** said: what the AI tool has written itself. */
  redact(s: string, said?: ReadonlySet<string>): string {
    const parts = this.pattern ? [] : this.list().flatMap(traces).sort((a, b) => b.length - a.length);
    if (parts.length) this.pattern = new RegExp(parts.join('|'), 'giu');
    return this.pattern ? hideIn(s, this.pattern, said) : s;
  }
}

/** Which fields a step may type into. */
export function ruleFor(step: Step, place: Pick<Place, 'name' | 'env'>): Watch['rule'] {
  const { typed } = step, m = say().mcp;
  if (!typed) return undefined;
  if ('text' in typed) return (password) => { if (password) throw new Refused(m.passwordAsText); };
  // The app could show the value again or send it on. Text on a screen may ask for exactly that.
  if (!looksSecret(typed.env)) return place.env.includes(typed.env) ? undefined : (password) => { if (!password) throw new Refused(m.envNotAllowed(typed.env, `${RUN} ai ${place.name} --env ${typed.env}`)); };
  return (password, label) => { if (!password && !looksSecret(label.replace(/[^\p{L}\p{N}]+/gu, '_')) && !CODE.test(label)) throw new Refused(m.secretElsewhere(typed.env)); };
}
export const isPassword = (label: string): boolean => /\b(?:pass(?:word|code|phrase)|pwd)\b/i.test(label) || PASSWORD.test(label);

interface Live extends Omit<Place, 'scope' | 'env'> {
  root: string; on: On; watch: Watch; engine: App;
  draft: Entry[];
  /** The names of the steps that the AI tool wrote. */
  titles: string[];
  /** A typing step that did not get all of its text in, and its place in the draft. Whether it worked depends on what is checked next. */
  owing?: { error: unknown; at: number };
  /** The screen as it was shown last. */
  rows?: Row[]; rowsScope?: Place['scope'];
  /** How much of the log, of the notes and of the windows that were closed was told already. */
  told: { events: number; notes: number; closed: number };
  /** The step before was on a page that does not belong to the app. */
  wasAway: boolean;
}
interface Halt { entry: Entry; step: Step; error: unknown; /** It was an earlier step that failed, and this one was not even started. */ earlier?: Entry }

/** The app that an AI tool has open, and the steps that were done in it so far. */
export class Session {
  readonly host: Host;
  readonly secrets = new Secrets();
  private live?: Live;
  /** Why the app that was open is not any more. */
  private lost?: string;
  /** Steps that were done for a call that nobody waited for in the end. */
  private untold: string[] = [];
  /** Other browsers that are running now, such as the one that tries a test before it is saved. */
  readonly others = new Set<Driver>();
  constructor(host: Host) { this.host = host; }

  get isOpen(): boolean { return this.live !== undefined; }

  /** Closes everything that was started here. */
  async close(): Promise<void> {
    const all = [...(this.live ? [this.live.watch.driver] : []), ...this.others];
    this.live = undefined;
    await Promise.all(all.map((d) => d.close().catch(() => undefined)));
  }
  private async lose(): Promise<void> { this.lost = say().mcp.wasLost; await this.close(); }

  /** said: what the AI tool has written in the steps that this is about. */
  sight(place: Pick<Place, 'scope' | 'settings'>, w: Watch, said?: ReadonlySet<string>): Sight {
    // Why a window could not be closed is told in the words that the user has put into the config file.
    const sure = (place.settings.popups ?? []).flatMap((p) => Object.values(say().engine.notClosed).map((why) => this.secrets.redact(why(titleOf(p.visible), titleOf(p.tap)))));
    return { scope: place.scope, watch: w, redact: (s) => withoutPiece(this.secrets.redact(s)), tell: (s) => withoutPiece(this.secrets.redact(s, said)), ...(said && { said }), sure };
  }

  /** The open app, if it may still be shown. */
  async ready(): Promise<{ live: Live; config: Config; place: Place; sight: Sight }> {
    const { live } = this, m = say().mcp;
    if (!live) throw new Refused(this.lost ?? m.openFirst);
    const config = await configOf(this.host), place = await placeNow(this.host, config, live.name, live.platform);
    if (place.address !== live.address || config.root !== live.root) throw new Refused(m.addressChanged(live.name));
    // The user may have added a window to close while the app is open.
    live.settings.popups = place.settings.popups;
    return { live, config, place, sight: this.sight(place, live.watch, live.engine.said) };
  }

  /** Whether the app is still there. A page that asks something in a window answers nothing before it gets an answer. */
  private async isThere({ watch: w, engine }: Live): Promise<boolean> {
    if (w.gone()) return false;
    try { await engine.driver.snapshot(); return true; } catch (e) { return e instanceof Asked && await w.answers(); }
  }

  private startEngine(live: Pick<Live, 'watch' | 'settings'>, config: Config): App { return new App(live.watch.driver, live.settings, this.host.timeoutMs ?? config.timeoutMs, undefined, this.secrets.list(), true); }

  async open(name: string, platform: Platform | undefined, call: Call): Promise<Reply> {
    const config = await configOf(this.host), place = await placeNow(this.host, config, name, platform), m = say().mcp;
    await this.close();
    this.lost = undefined;
    this.untold = [];
    this.secrets.learnAddress(place.address);
    const w = watch(this.host.start(place.platform), place.address, isPassword), entry = entryOf('open: { reset: true }', config.root), on: On = { app: name, address: plainAddress(place.address), device: place.platform };
    const live: Live = { name, platform: place.platform, address: place.address, settings: place.settings, root: config.root, on, watch: w, engine: this.startEngine({ watch: w, settings: place.settings }, config), draft: [], titles: [], told: { events: 0, notes: 0, closed: 0 }, wasAway: false };
    this.live = live;
    const { halt } = await this.runAll(live, place, [entry], call), sight = this.sight(place, w, live.engine.said);
    on.device = w.device() ?? place.platform;
    if (halt) {
      const why = whyOf(faultOf(halt.error, false), sight), seen = eventsOf(w.driver.events(), sight), started = w.device() !== undefined;
      await this.close();
      return { on, places: [place], failed: true, own: { result: m.result.notOpened, why: started ? why.own : `${say().doctor.noBrowser}. ${String(halt.error).includes(say().driver.noStart) ? say().driver.noStart : say().doctor.installBrowser}`, ...seen.own }, app: { ...(why.app !== undefined && { why: why.app }), ...seen.app } };
    }
    return this.withScreen(live, place, { result: m.result.opened, ...(place.settings.test_only !== true && { realService: m.realService }), scope: m.scope[place.scope] }, true);
  }

  async look(find: string | undefined): Promise<Reply> {
    const { live, place } = await this.ready();
    live.watch.strayed = false;
    if (find !== undefined && !find.trim()) throw new Refused(say().mcp.emptyFind);
    return this.withScreen(live, place, {}, true, find);
  }

  async doStep(text: string, call: Call): Promise<Reply> {
    const { live, place, sight } = await this.ready(), m = say().mcp, entries = entriesOf(text, live.root);
    if (!entries.length) throw new Refused(m.noStep);
    // If the app is gone by now, nothing has been done yet, and that is worth knowing.
    if (!await this.isThere(live)) return this.goneBefore(live);
    live.watch.strayed = false;
    const { done, halt } = await this.runAll(live, place, entries, call);
    return this.outcome(live, place, sight, done, halt, entries);
  }

  async replace(from: number, text: string, call: Call): Promise<Reply> {
    const { live, config, place } = await this.ready(), m = say().mcp;
    if (!Number.isInteger(from) || from < 1 || from > live.draft.length + 1) throw new Refused(m.badFrom(live.draft.length));
    const fresh = entriesOf(text, live.root), all = [...live.draft.slice(0, from - 1), ...fresh];
    if (!opensFresh(all[0])) throw new Refused(m.startsWithOpen);
    if (!await this.isThere(live)) return this.goneBefore(live);
    Object.assign(live, { engine: this.startEngine(live, config), draft: [], titles: [], owing: undefined, rows: undefined });
    Object.assign(live.told, { notes: 0, closed: 0 });
    live.watch.strayed = false;
    const { done, halt } = await this.runAll(live, place, all, call);
    return this.outcome(live, place, this.sight(place, live.watch, live.engine.said), done, halt, all);
  }

  /** The AI tool stopped waiting for some answers. What was done for them is told with the next one that arrives. */
  settle(reply: Reply, given: boolean): Reply {
    const { steps } = reply.own as { steps?: { step: string }[] };
    if (!given) { if (reply.on && !Array.isArray(reply.on) && steps) this.untold.push(...steps.map((s) => s.step)); return reply; }
    if (this.untold.length) { reply.own.doneBefore = { note: say().mcp.untold, steps: this.untold }; this.untold = []; }
    return reply;
  }

  private async goneBefore(live: Live): Promise<Reply> {
    const draft = live.draft.map((e) => `- ${e.source}`);
    await this.lose();
    return { on: live.on, failed: true, own: { result: say().mcp.result.notDone, why: say().mcp.goneBefore, draft } };
  }

  /** Does the steps one after another, until one fails. What was done goes into the draft. */
  private async runAll(live: Live, place: Place, entries: Entry[], call: Call): Promise<{ done: Entry[]; halt?: Halt }> {
    const done: Entry[] = [];
    for (const [i, entry] of entries.entries()) {
      if (call.signal.aborted) break;
      call.progress(i, entries.length, say().mcp.doing(i + 1, entries.length));
      const halt = await this.run(live, place, entry);
      if (halt?.earlier) { const at = done.indexOf(halt.earlier); live.draft.splice(live.draft.indexOf(halt.earlier)); if (at >= 0) done.splice(at); }
      if (halt) return { done, halt };
      done.push(entry);
      live.draft.push(entry);
    }
    return { done };
  }

  private async run(live: Live, place: Place, entry: Entry): Promise<Halt | undefined> {
    const own = entry.uses === undefined, { engine, watch: w } = live;
    for (const step of entry.steps) {
      this.secrets.learn(step.secret);
      if (own) { for (const word of entry.words) engine.said.add(word); live.titles.push(step.title); if (step.typed && 'text' in step.typed) w.known.add(step.typed.text); }
      w.rule = own ? ruleFor(step, place) : undefined;
      engine.remark = undefined;
      try { await step.run(engine); if (own) entry.remark = engine.remark; }
      catch (error) {
        const { owing } = live;
        live.owing = undefined;
        return { entry, step, error, ...(owing && owing.error === error && { earlier: live.draft[owing.at] }) };
      } finally { w.rule = undefined; }
      if (!engine.short) live.owing = undefined; else if (live.owing?.error !== engine.short.error) live.owing = { error: engine.short.error, at: live.draft.length };
    }
    return undefined;
  }

  private async outcome(live: Live, place: Place, sight: Sight, done: Entry[], halt: Halt | undefined, entries: Entry[]): Promise<Reply> {
    const m = say().mcp, first = live.draft.length - done.length + 1, steps = done.map((e, i) => ({ number: first + i, step: `- ${e.source}`, result: m.result.done, ...(e.remark !== undefined && { note: e.remark }) }));
    const stopped = halt?.earlier ?? halt?.entry, left = entries.slice(done.length).flatMap((e) => (e === stopped ? [] : [`- ${withoutText(e)}`])), own: Record<string, unknown> = {}, app: Record<string, unknown> = {};
    if (halt && unsure(halt.error)) {
      const why = whyOf(faultOf(halt.error, halt.entry.command === 'expect'), sight);
      await this.lose();
      return { on: live.on, places: [place], failed: true, own: { result: m.result.unknown, why: m.cannotTell(`- ${withoutText(halt.entry)}`), reason: why.own, steps, notDone: left }, ...(why.app !== undefined && { app: { why: why.app } }) };
    }
    if (halt) {
      const failed = stopped!, check = failed.uses === undefined ? failed.command === 'expect' : isCheck(halt.step), why = whyOf(faultOf(halt.error, check), sight);
      // The app asked something before the step had done anything.
      own.result = halt.error instanceof Asked ? m.result.notDone : m.result.failed;
      // The user may have told the AI tool a password. It must not be written down with the answer.
      own.failedStep = `- ${withoutText(failed)}`;
      if (failed.uses !== undefined && halt.step.line !== undefined) own.at = m.inFile(failed.uses.replaceAll('\\', '/'), halt.step.line);
      if (halt.earlier) own.earlier = m.earlier;
      own.why = why.own;
      if (why.app !== undefined) app.why = why.app;
    } else own.result = m.result.done;
    if (steps.length) own.steps = steps;
    if (left.length) own.notDone = left;
    own.draftSteps = live.draft.length;
    if (live.owing) own.typed = m.typedPart;
    // Whether there are any must not be seen from the answer, so it only depends on what was asked for.
    if (place.scope === 'names' && entries.some((e) => e.uses !== undefined || e.command === 'expect')) own.otherNotes = m.otherNotes.names;
    return this.withScreen(live, place, own, false, undefined, app);
  }

  /** Adds the screen as it is now, and what the app has reported since the last answer. whole: all of it, not only what has changed. */
  private async withScreen(live: Live, place: Place, own: Record<string, unknown>, whole: boolean, find?: string, app: Record<string, unknown> = {}): Promise<Reply> {
    const m = say().mcp, { engine, watch: w, told } = live, sight = this.sight(place, w, engine.said);
    let screen: Screen | undefined, asked: string | undefined;
    try { screen = await readScreen(engine, Math.min(PATIENCE_MS, engine.timeoutMs)); } catch (e) {
      if (e instanceof Asked && !w.gone()) asked = engine.driver.asks?.open() ?? '';
    }
    if (!screen && asked === undefined) {
      // The step before may have done its work or not. Without a screen there is no telling, so it does not count as done.
      const draft = live.draft.map((e) => `- ${e.source}`);
      await this.lose();
      return { on: live.on, failed: true, own: { result: m.result.unknown, why: m.noScreen, draft } };
    }
    const all = screen && rowsOf(screen, sight, find), away = w.strayed || live.wasAway;
    if (asked !== undefined) {
      const question = questionOf(asked, sight);
      Object.assign(own, question.own, place.settings.test_only !== true && { askUser: m.askAnswer });
      Object.assign(app, question.app);
    } else if (!all) { own.screen = m.elsewhere; if (place.scope === 'text' && w.origin()) app.nowAt = w.origin(); live.rows = undefined; }
    else {
      const before = live.rowsScope === place.scope ? live.rows : undefined, diff = !whole && before ? changes(before, all.rows) : undefined;
      const wanted = !diff || diff.whole ? all.rows : diff.added, shown = fitting(wanted), gone: string[] = [];
      for (const g of diff && !diff.whole ? diff.gone : []) { if (gone.join('').length + g.length > GONE_ROOM) break; gone.push(g); }
      if (!diff || diff.whole) app.screen = shown; else if (shown.length || gone.length) app.changed = { ...(shown.length && { new: shown }), ...(gone.length && { gone }) }; else own.screen = m.sameScreen;
      if (find !== undefined) own.found = m.found(all.rows.length, find); else live.rows = all.rows;
      if (find === undefined) live.rowsScope = place.scope;
      if (shown.length < wanted.length) own.cut = m.cut(shown.length, wanted.length);
      if (diff && !diff.whole && gone.length < diff.gone.length) own.moreGone = diff.gone.length - gone.length;
      Object.assign(own, all.about);
      const means = meanings(shown);
      if (Object.keys(means).length) own.meaning = means;
      if (shown.some((r) => r.kind === 'password')) own.password = m.forPassword;
    }
    const rest = afterAway(sight), events = w.driver.events(), seen = eventsOf(events.slice(told.events), rest), notes = notesOf(engine.notes.slice(told.notes), live.titles, away ? { ...sight, watch: { ...w, strayed: true } } : rest);
    // These are words of the config file, and they say no more than that the window was there.
    const closed = engine.closed.slice(told.closed);
    if (closed.length) own.closedWindows = [...new Set(closed.map((c) => this.secrets.redact(c)))];
    live.told = { events: events.length, notes: engine.notes.length, closed: engine.closed.length };
    live.wasAway = w.strayed;
    w.passed = !w.home();
    Object.assign(own, seen.own);
    if (notes.own.length) own.notes = notes.own;
    // With names only, that there is one would tell something about the screen. See above for what is said instead.
    if (notes.kept && place.scope === 'text') own.otherNotes = m.otherNotes.text;
    if (notes.app.length) app.notes = notes.app;
    if (Object.keys(seen.app).length) app.reported = seen.app;
    return { on: live.on, places: [place], own, ...(Object.keys(app).length && { app }) };
  }
}
