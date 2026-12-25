import { within } from '../ai/scope.ts';
import { StepFailure, answering, isKnown, type Condition } from '../core/engine.ts';
import { Asked, EnvironmentError, NotTested, OpenFailure, ToolError } from '../core/errors.ts';
import type { Task } from '../core/advice.ts';
import type { RunEvent, RunResult, StepResult, Stop } from '../core/run.ts';
import { withoutTorn } from '../core/secrets.ts';
import type { DeviceEvent } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { Item, Screen } from '../look/screen.ts';
import { Refused, type Watch } from '../ai/watch.ts';
import { holdsValue } from '../core/written.ts';

/**
 * Decides what an AI tool gets of what happened in an app. There are two ways out: "own" is what we or the AI tool itself have written, and "app" is what came from the app.
 * Whatever is not known to be harmless counts as text of the app, and with the range "names" such text stays here.
 */
export interface Sight { scope: 'names' | 'text'; watch: Watch; /** Hides secret values. */ redact(s: string): string; /** The same, but what the AI tool has written itself stays the way it was. */ tell(s: string): string; /** What the AI tool has written itself. */ said?: ReadonlySet<string>; /** Sentences with nothing in them but words of the config file. */ sure: readonly string[] }

/** The most elements and characters of a screen in one answer. */
export const MOST = 200, ROOM = 8_000;
const LONGEST = 600, MOST_EVENTS = 5;

/** Takes away what follows the ? or the # of an address. It may hold a token. */
export const noQuery = (s: string): string => s.replace(/((?:[a-z][a-z\d+.-]*:)?\/[^\s"'<>`?#]*)[?#][^\s"'<>`]+/gi, '$1').replace(/([a-z][a-z\d+.-]*:\/\/)[^\s/"'<>@]*@/gi, '$1');
const cut = (s: string): string => (s.length > LONGEST ? `${s.slice(0, LONGEST).toWellFormed()}…` : s);

/** What may be told of errors, messages and notes. Nobody knows which page they are from, so after a visit to another site nothing of them is. */
export const afterAway = (sight: Sight): Sight => (sight.watch.passed ? { ...sight, watch: { ...sight.watch, strayed: true } } : sight);
/** Whether text of the app may go out at all now. */
const open = ({ scope, watch }: Sight): boolean => scope === 'text' && !watch.strayed && watch.home();
/** A message with text of the app in it, or nothing if it must stay here. ours: we made it, out of words of the step and of the app. */
const cleared = (s: string, sight: Sight, ours = false): string | undefined => (open(sight) && !holdsValue(s, sight.watch.values, ours ? sight.said : undefined) ? cut(noQuery(ours ? sight.tell(s) : sight.redact(s))) : undefined);

/** Why something stopped. check: it was an expect step. */
export interface Fault { why: Stop['why']; condition?: Condition; status?: number; message: string; check: boolean; refused?: boolean; /** The app asks something in a window of the browser, and nothing goes on before that is answered. */ asked?: boolean }
export function faultOf(e: unknown, check: boolean): Fault {
  const message = e instanceof Error ? e.message : String(e);
  if (e instanceof StepFailure) return { why: 'app', condition: e.condition, message, check };
  return { why: e instanceof OpenFailure ? 'open' : e instanceof EnvironmentError ? 'environment' : e instanceof NotTested ? 'test' : 'tool', message, check, refused: e instanceof Refused, asked: e instanceof Asked };
}
/** Whether it is unknown if the app has got the step. */
export const unsure = (e: unknown): boolean => !isKnown(e) || e instanceof ToolError || e instanceof EnvironmentError || (e instanceof StepFailure && e.condition === 'responding');

/** For a check, the difference between these would tell that the words are a part of a longer text. Trying one letter after the other, an AI tool could read the whole text that way. */
const ALIKE: ReadonlySet<Condition> = new Set<Condition>(['exists', 'visible', 'matches', 'stable', 'in-view']);
const HOLE = '\x01';
/** Whether a message was made from this one of ours. */
const madeFrom = (message: string, made: string): boolean => { let at = 0; return made.split(HOLE).every((part) => { const i = message.indexOf(part, at); at = i + part.length; return i >= 0; }); };

/** How fields for dates, times and the like want to be filled, as the web driver says it. The longer ones come first. */
export const FORMATS = ['2026-12-23T09:30', '2026-12-23', '2026-W52', '2026-12', '09:30', '#1a2b3c', '50'];

/** The advice in a message that has nothing of the app in it. */
function advice(message: string, sure: readonly string[]): string[] {
  const { engine: m, mcp, cause } = say(), plain = [mcp.passwordAsText, m.noFields, m.noButtons, m.blank, m.hiddenBox, m.unsupported.upload, m.passwordValue, m.noChoosing, m.emptyWords, m.needsTarget, m.stillNeedsAction, m.turnedBack];
  const lines = message.split('\n').map((l) => l.trim()), found = plain.filter((p) => lines.includes(p) || lines.some((l) => l.endsWith(`: ${p}`)));
  if (madeFrom(message, m.ownList(HOLE, HOLE))) found.push(m.ownList('...', '...'));
  if (madeFrom(message, m.buttonList(HOLE, HOLE, HOLE))) found.push(m.buttonList('...', '...', '...'));
  if (madeFrom(message, m.typeInstead(HOLE, HOLE))) found.push(m.typeInstead('...', '...'));
  if (madeFrom(message, mcp.secretElsewhere(HOLE))) found.push(mcp.secretElsewhere('...'));
  if (madeFrom(message, mcp.envNotAllowed(HOLE, HOLE))) found.push(mcp.envNotAllowed('...', '...'));
  if (madeFrom(message, m.notBefore(HOLE, HOLE))) found.push(mcp.notBefore);
  if (madeFrom(message, m.newWindow(HOLE))) found.push(m.newWindow('...'));
  if (madeFrom(message, m.sayRow(HOLE))) found.push(m.sayRow('{ text: ..., row: ... }'));
  if (madeFrom(message, m.sayAnswer(HOLE))) found.push(mcp.sayAnswer);
  // Whether a text is a part of a longer one or not there at all stays here, so only these are told.
  for (const made of [m.rowLost.several, m.rowLost.unclear, m.rowLost.bare, m.rowLost.apart, m.overRow, m.ownDialog]) if (madeFrom(message, made(HOLE))) found.push(made('...'));
  found.push(...sure.filter((s) => lines.includes(s)));
  const format = FORMATS.map((f) => cause.format(f)).find((f) => message.includes(f));
  if (format !== undefined) found.push(format);
  return found;
}

/** The browser hung while it started, so nobody has asked the app anything yet. */
const hung = (message: string): boolean => message.includes(say().driver.noStart);
/** own: why it stopped, in general words. app: all that the engine has to say. */
export function whyOf(f: Fault, sight: Sight): { own: string; app?: string } {
  const m = say(), app = f.refused || f.why === 'tool' ? undefined : cleared(f.message, sight, true);
  const own = f.refused ? f.message : f.asked ? m.mcp.asksFirst
    : f.why === 'app' ? (f.check && app === undefined && ALIKE.has(f.condition!) ? m.mcp.notAsExpected : m.condition[f.condition!])
    : f.why === 'server' ? m.mcp.down(f.status!) : f.why === 'open' ? m.mcp.notOpened : f.why === 'environment' ? (hung(f.message) ? m.driver.noStart : m.mcp.notReached) : f.why === 'test' ? m.mcp.wrongStep : f.why === 'code' ? m.mcp.codeStopped : m.mcp.broke;
  return { own: [own, ...(f.refused || f.asked ? [] : advice(f.message, sight.sure))].join('\n'), ...(app !== undefined && { app }) };
}

/** What could not be confirmed. titles: the steps so far. Their names are the words of the test. */
export function notesOf(notes: readonly string[], titles: readonly string[], sight: Sight, tasks: readonly Task[] = []): { own: string[]; app: string[]; kept: number } {
  const { engine: m, run } = say(), known = new Set([m.restless(2), m.unsurePlatform, run.noChecks, ...titles.map(m.alreadySo), ...titles.map(m.newScreen), ...titles.map(m.putAway)]), own: string[] = [], app: string[] = [];
  let kept = 0;
  const unproven = run.unproven('').trimEnd(), all = open(sight), stale = new Set(tasks.filter((t) => t.for === 'test' && (t.own !== undefined || (t.outdone && !tasks.some((o) => o.note === t.note && !o.outdone)))).map((t) => t.note));
  for (const n of new Set(notes)) {
    if (stale.has(n)) continue;
    if (n.startsWith(unproven)) { own.push(unproven); continue; }
    if (madeFrom(n, run.leftAsking(HOLE, HOLE))) { const told = cleared(n, sight); own.push(say().mcp.leftAsking); if (told !== undefined) app.push(told); continue; }
    const gone = titles.find((t) => n.startsWith(m.onlyGone(t, '').trimEnd())), text = known.has(n) || gone !== undefined ? undefined : cleared(n, sight, true);
    if (known.has(n)) own.push(n); else if (gone !== undefined) own.push(m.onlyGone(gone, m.addAny)); else if (text !== undefined) app.push(text); else kept++;
  }
  // That a check held before the step is what the test could have checked there, too. That the app has said no does not depend on any words of the test. After a visit to another site, it may be that one that said it.
  own.push(...new Set(tasks.flatMap((t) => (t.own === undefined || (t.for === 'app' && (sight.watch.strayed || (all && app.some((a) => a === cleared(t.note ?? '', sight, true))))) ? [] : [t.own]))));
  return { own, app, kept };
}

/** What the app asks in a window of the browser, and the steps that answer it. */
export function questionOf(words: string, sight: Sight): { own: Record<string, unknown>; app: Record<string, unknown> } {
  const m = say().mcp, told = cleared(words, sight), line = answering(words);
  // A step only works with all of the words. If some of them had to be left out, it has to do without any.
  const whole = told === words && words.trim() !== '';
  return {
    own: { asks: m.asks, ...(!whole && { answers: ['- dialog: accept', '- dialog: dismiss'], anyQuestion: m.anyQuestion }), buttons: m.buttons },
    app: { ...(told !== undefined && { question: told }), ...(whole && { answers: [line, line.replace(/accept \}$/, 'dismiss }')] }) },
  };
}

/** The errors and messages of the app. In general words that is how many there were and what the servers answered. */
export function eventsOf(events: readonly (DeviceEvent | RunEvent)[], sight: Sight): { own: Record<string, unknown>; app: Record<string, unknown> } {
  const errors = events.filter((e) => e.level === 'error' && !e.usual), turned = events.filter((e) => e.usual && e.status !== undefined), dialogs = events.filter((e) => e.dialog !== undefined && !e.usual), statuses = (all: readonly DeviceEvent[]) => [...new Set(all.flatMap((e) => e.status ?? []))];
  // Whether something is hidden in an error that the browser has cut must not be seen here.
  const textOf = (e: DeviceEvent | RunEvent) => { const text = withoutTorn('asCut' in e && e.asCut !== undefined ? e.asCut : e.message, e.cut); return text === undefined ? open(sight) ? say().mcp.torn : undefined : cleared(text, sight); };
  const texts = [...new Set(errors.map(textOf))].filter((t) => t !== undefined).slice(-MOST_EVENTS), said = dialogs.map((d) => cleared(d.dialog!, sight)).filter((t) => t !== undefined).slice(-MOST_EVENTS);
  return {
    own: {
      ...(errors.length && { appErrors: { count: errors.length, ...(statuses(errors).length && { serverAnswered: statuses(errors) }) } }),
      ...(turned.length && { serverSaidNo: statuses(turned) }),
      ...(dialogs.length && { dialogs: dialogs.map(() => say().mcp.closed) }),
      // Its address may hold a token.
      ...(events.some((e) => e.window === 'open') && { newWindow: say().mcp.newWindow }),
    },
    app: { ...(texts.length && { appErrors: texts }), ...(said.length && { dialogs: said }) },
  };
}

/** Why a step of a test stopped. asked: the app asked something that the test does not answer. */
export function reasonOf(step: StepResult, check: boolean, sight: Sight): { own: string; app?: string; asked: boolean } {
  const { why, condition, status } = step.stop!, asked = madeFrom(step.error!, say().engine.asking(HOLE, HOLE)), told = whyOf({ why, condition, status, message: step.error!, check, asked }, sight);
  return { ...told, asked, ...(asked && { own: say().mcp.notAnswered }) };
}

/** What became of a whole test. titles: the names of the steps that the AI tool may read. checks: whether the step at this place is a check. */
export function resultOf(r: RunResult, titles: readonly string[], sight: Sight, check: (at: number) => boolean): { own: Record<string, unknown>; app: Record<string, unknown> } {
  const m = say().mcp, at = r.steps.findLastIndex((s) => s.error !== undefined), step = r.steps[at], own: Record<string, unknown> = { result: m.result[r.status] }, app: Record<string, unknown> = {};
  if (step?.stop) {
    const told = reasonOf(step, check(at), sight);
    own.why = told.own;
    own.next = told.asked ? m.next.answer : hung(step.error!) ? m.next.browser : m.next[step.stop.why];
    if (told.app !== undefined) app.why = told.app;
  }
  const rest = afterAway(sight), names = sight.scope === 'names', flaws = notesOf(r.flaws, titles, rest), notes = notesOf(r.notes, titles, rest, r.tasks), seen = eventsOf([...new Set([...r.events, ...r.refused, ...r.dialogs])], rest);
  if (r.flaws.length && !step) { own.why = [m.proves, ...flaws.own].join('\n'); own.next = flaws.own.includes(m.leftAsking) ? m.next.answerLast : m.next.proof; if (flaws.app.length) app.why = flaws.app.join('\n'); }
  if (notes.own.length) own.notes = notes.own;
  // How many there are, or only that there is one, would tell whether a word is somewhere on the screen.
  if (names || notes.kept) own.otherNotes = m.otherNotes[names ? 'names' : 'text'];
  if (notes.app.length) app.notes = notes.app;
  Object.assign(own, seen.own);
  if (Object.keys(seen.app).length) app.reported = seen.app;
  const closed = [...new Set(r.steps.flatMap((s) => s.closed ?? []))];
  if (closed.length) own.closedWindows = closed;
  return { own, app };
}

/** One element, as short as it can be. */
export type Row = Omit<Partial<Item>, 'by' | 'wide' | 'row'>;
/** These hold words of our own. */
const OURS: ReadonlySet<string> = new Set(['kind', 'place', 'missing', 'unseen'] satisfies (keyof Row)[]);
const tidy = (row: Row, { redact }: Sight): Row => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined).map(([k, v]) => [k, OURS.has(k) ? v : typeof v === 'string' ? redact(v) : Array.isArray(v) ? v.map(redact) : v]));
const LINKED = /[a-z][a-z\d+.-]*:\/\/\S*[?#]|\/\S*\?\S*=/i;
/** find: only the elements with these words in what is shown of them. */
export function rowsOf(screen: Screen, sight: Sight, find?: string): { rows: Row[]; about: Record<string, unknown> } | undefined {
  // Another app is on the screen, and nobody was asked about that one.
  if (sight.watch.strayed || !sight.watch.home()) return undefined;
  const seen = within(screen, sight.scope), names = sight.scope === 'names';
  // A line that names a row says which one by itself.
  const rows = seen.items.map(({ by: _, wide: __, row: ___, use, name, id, place, missing, kind, ...rest }): Row => {
    // A link may be called by its whole address.
    const address = names && [name, use].some((t) => t !== undefined && LINKED.test(t)), shown = address && name !== undefined ? noQuery(name) : name;
    return tidy({ ...(use !== undefined && !address ? { use } : { missing: address ? 'withheld' : missing }), kind, ...(shown !== undefined && !(use?.includes(shown) && !address) && { name: shown }), ...(id !== undefined && (kind === 'text' || use === undefined) && { id }), ...(place !== 'here' && { place }), ...rest }, sight);
  });
  const areas = seen.unreadable.map((u) => u.split(' ')[0]!), wanted = find?.trim().toLowerCase();
  const found = wanted === undefined ? rows : rows.filter((r) => [r.name, r.shows, r.id, r.use].some((t) => t?.toLowerCase().includes(wanted)));
  return { rows: found, about: { ...(seen.texts && { otherTexts: seen.texts }), ...(seen.typed && { writtenByPeople: seen.typed }), ...(areas.length && { unreadable: [...new Set(areas)] }), ...(seen.restless && { stillChanging: true }), ...(seen.waiting && { requestsWithoutAnswer: seen.waiting }) } };
}

/** What the short words in the rows mean. */
export function meanings(rows: readonly Row[]): Record<string, string> {
  const m = say().look, all: [string, string][] = [];
  for (const r of rows) {
    if (r.missing && !r.unseen) all.push([r.missing, m.missing[r.missing]]);
    if (r.place === 'beyond' || r.place === 'covered' || r.place === 'unseen') all.push([r.place, m[r.place]]);
    if (r.unseen) all.push([r.unseen, r.unseen === 'faint' && r.use !== undefined ? m.hover : m.why[r.unseen]]);
  }
  return Object.fromEntries(all);
}

/** As many rows as fit into one answer. */
export function fitting(rows: readonly Row[], room = ROOM): Row[] {
  const some: Row[] = [];
  for (const r of rows) { room -= JSON.stringify(r).length + 2; if (room < 0 || some.length >= MOST) break; some.push(r); }
  return some;
}

/** What is new on a screen and what is gone. whole: so much of it is new that it is another screen. */
export function changes(before: readonly Row[], now: readonly Row[]): { whole: boolean; added: Row[]; gone: string[] } {
  const count = (rows: readonly Row[]) => { const all = new Map<string, number>(); for (const r of rows) { const k = JSON.stringify(r); all.set(k, (all.get(k) ?? 0) + 1); } return all; };
  const less = (rows: readonly Row[], by: Map<string, number>) => rows.filter((r) => { const k = JSON.stringify(r), n = by.get(k) ?? 0; if (n) by.set(k, n - 1); return !n; });
  const added = less(now, count(before)), gone = less(before, count(now));
  return { whole: !before.length || added.length * 2 > now.length, added, gone: gone.map((r) => r.use ?? `${r.kind}${r.name === undefined ? '' : ` ${JSON.stringify(r.name)}`}`) };
}
