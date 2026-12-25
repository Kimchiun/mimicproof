import type { Condition } from '../core/engine.ts';
import type { Rect, Role } from '../core/types.ts';
import { CONFIG_FILE } from '../brand.ts';
import { say } from '../i18n/index.ts';
import type { EventEntry, StepEntry, TestEntry } from './data.ts';
import { called, otherNumber, windowIn } from './screen.ts';
import { written } from './window.ts';
import { fact, join, outside, tell, Words } from './words.ts';

type Answer = [answer: Words, what: Words, write?: Words[]];

/** What happened to one test, for people who have never seen the tool. */
export interface Told {
  /** One or two sentences. */
  headline: Words;
  facts: Words[];
  /** A question that helps to find out whose problem it is, with what to do for each answer, and what to write in the test for it. */
  ask: Words; answers: Answer[];
  /** The places on the picture that this is about. what is missing if there are several. */
  boxes: Rect[]; what?: Words;
  /** The reason in a few words, for the list of all tests. */
  brief: Words;
  /** Something to type in the terminal first, for each kind of terminal. */
  commands: [Words, Words][];
  /** The command to run it again should wait this long, in milliseconds. */
  timeout?: number;
}

const LONGEST = 280;
/** The engine writes no more than 40 characters of what is in the way. */
const CUT = /^("[\s\S]{40})" </;
const ROLES: readonly Role[] = ['button', 'link', 'textbox', 'checkbox', 'radio', 'switch', 'combobox', 'tab', 'menuitem', 'option', 'heading', 'image', 'list', 'listitem', 'text', 'other'];
/** An element as the engine writes it: button id="pay" name="Pay" (50,390 420x45) */
const ELEMENT = `(?:${ROLES.join('|')})(?: id="[^"]*")?(?: (?:name|text)=".*")? \\(-?\\d+,-?\\d+ \\d+x\\d+\\)`;
const PARTS = new RegExp(`^(\\w+)(?: id="([^"]*)")?(?: (?:name|text)="(.*)")? \\((-?\\d+),(-?\\d+) (\\d+)x(\\d+)\\)`);
const TAG = '<[a-z][\\w-]*(?: id="[^"]*")?(?: class="[^"]*")?>';
/** What to look for, as the engine writes it: role="button" name="Pay" */
const SELECTOR = '(?:id|role|name|text)="[^"]*"(?: (?:id|role|name|text|row)="[^"]*")*';
/** Anything else in quotes is left as it is, also if it looks like one of the others. */
const CODE = new RegExp(`(?<element>\\b${ELEMENT})|(?<label>"(?:[^"\\\\]|\\\\.)*") (?<of>${TAG})|(?<tag>${TAG})|(?<selector>\\b${SELECTOR})|"(?:[^"\\\\]|\\\\.)*"`, 'g');

const parts = (selector: string) => Object.fromEntries([...selector.matchAll(/(id|role|name|text|row)="(.*?)"(?=$| (?:id|role|name|text|row)=")/g)].map(([, key, value]) => [key, value])) as Partial<Record<'id' | 'role' | 'name' | 'text' | 'row', string>>;
const chosen = (selector: string): string => { const { id, name, text, role } = parts(selector); return `"${name ?? text ?? id ?? say().report.role[role as Role]}"`; };
/** A line of the engine without IDs, places and tags. */
const plain = (line: string): string => line.trim().replace(CODE, (all, ...rest) => {
  const g = rest.at(-1) as Record<'element' | 'label' | 'of' | 'tag' | 'selector', string | undefined>;
  if (g.element) { const [, role, , name] = PARTS.exec(g.element)!; return called(role!, name); }
  if (g.label) return g.label;
  if (g.tag) return say().report.cover;
  return g.selector ? chosen(g.selector) : all;
});
/** A message of the engine in words for people. */
export const simple = (message: string): Words => outside(message.split('\n').map(plain).join('\n'));
/** Cuts a long text. All of it is in the part for developers. */
export const short = (s: string, most = LONGEST): string => (s.length > most ? `${s.slice(0, most).toWellFormed()}…` : s);
export const time = (ms: number): Words => {
  const r = say().report, sec = Math.round(ms / 1000);
  return ms < 100 ? tell(r.instant) : ms < 60_000 ? tell(r.seconds, new Words((ms / 1000).toFixed(1))) : tell(r.minutes, Math.floor(sec / 60), sec % 60);
};
/** A text as a value in a test file. */
const yaml = (s: string) => (/^\p{L}[\p{L}\p{N} ]*$/u.test(s) && !/^(?:true|false|yes|no|on|off|null)$|\s$/i.test(s) ? s : JSON.stringify(s));
/** The name of an element can be a whole paragraph. */
const NAME = 80;
/** How many buttons of a window to name, and how many new texts to put into the headline. */
const NAMES = 12, FEW = 3;

/** Advice on what to write, in the words of a test file: { role: button }, "find it by id or role". It stays in the part for developers. */
const WRITTEN = /\{ \w+:|\b(?:id|role)\b/;
/** The sentences for people. A full stop within quotes does not end one. */
function sentences(message: string): string[] {
  const text = plain(message), all: string[] = [];
  let from = 0;
  for (const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[.?!](?= ["\p{Lu}\p{Lo}])/gu)) if (m[0].length === 1) { all.push(text.slice(from, m.index + 1)); from = m.index + 2; }
  all.push(text.slice(from));
  const kept = all.filter((s) => !WRITTEN.test(s.replace(/"(?:[^"\\]|\\.)*"/g, '""')));
  return kept.length < all.length ? kept : all;
}
const line = (s: string): Words => outside(short(sentences(s).join(' ')));
const lines = (all: string[]): Words[] => all.map(line).filter((w) => w.text !== outside('').text);

/** The first two sentences for the headline, and what is left of them. */
function opening(message: string): { headline: Words; left: Words[]; /** There is advice on what to write. */ written: boolean } {
  const all = sentences(message), some = all.length ? all : [plain(message)], head = some.slice(0, 2).join(' '), left = some.slice(2).join(' ');
  return { headline: outside(short(/[.?!:]$/.test(head) ? head : `${head}.`)), left: left ? [outside(short(left))] : [], written: all.join(' ') !== plain(message) };
}

const HOLES = ['\x01', '\x02'] as const;
/** The values that were filled in to one of the tool's own messages, or undefined if the text is another message. */
function filled(text: string, message: (a: string, b: string) => string, hole = '[\\s\\S]*?'): [string, string] | undefined {
  const order: number[] = [], code = message(...HOLES).split(/([\x01\x02])/).map((p) => { const i = HOLES.indexOf(p as '\x01'); if (i < 0) return p.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'); order.push(i); return `(${hole})`; }).join('');
  const m = new RegExp(`^${code}$`).exec(text);
  if (!m) return undefined;
  const out: [string, string] = ['', ''];
  order.forEach((hole, i) => { out[hole as 0 | 1] = m[i + 1]!; });
  return out;
}
/** A value as the engine compares it: JSON, cut off if it is long. */
const VALUE = '"(?:[^"\\\\]|\\\\.)*(?:"|…)|[^\\s"]+';
const shown = (json: string): Words => { const r = say().report; if (json === say().nothing) return tell(r.nothingShown); try { const v = JSON.parse(json) as unknown; return v === '' ? tell(r.nothingShown) : outside(short(typeof v === 'string' ? `"${short(v, NAME)}"` : String(v))); } catch { return outside(short(json)); } };

const VERBS = ['tap', 'longPress', 'type', 'clear', 'choose', 'scrollTo', 'check'] as const;
type Seen = { role: string; id?: string; name?: string; box: Rect };
const element = (text: string): Seen | undefined => { const m = PARTS.exec(text.trim()); return m && ROLES.includes(m[1] as Role) ? { role: m[1]!, id: m[2], name: m[3], box: { x: +m[4]!, y: +m[5]!, width: +m[6]!, height: +m[7]! } } : undefined; };

/** What to do for each answer to a question. Whoever is not sure gets the one that sends the file to a developer. */
function either(yes: Words, no: Words): Answer[] {
  const r = say().report, { text } = tell(r.send);
  return yes.text === text ? [[tell(r.yesOrUnsure), yes], [tell(r.no), no]] : [[tell(r.yes), yes], [tell(r.noOrUnsure), no]];
}

const lineOf = (at: { file?: string; line?: number }, file: string): Words => (at.line ? tell(say().report.lineIn, at.line, fact(at.file ?? file)) : fact(file));
/** Where the step is written. */
export const placeOf = (t: TestEntry): Words => lineOf(t.at ?? (t.stopped === undefined ? {} : t.steps[t.stopped - 1]!), t.file);
/** The name of the test. Without one, it is called by its file. */
export const nameOf = (t: TestEntry): Words => (t.name === t.file ? fact(t.file) : outside(t.name));
/** The names of the environment variables that a file needs, if that is why it could not run. */
export const missingEnv = (t: TestEntry): string | undefined => { const { flow } = say(); return t.status === 'skipped' ? (filled(t.error ?? '', flow.noEnv) ?? filled(t.error ?? '', flow.emptyEnv))?.[0] : undefined; };
/** A message of our own that starts with the name of something may start with a small letter. */
const capital = (w: Words): Words => new Words(w.text.replace(/^\p{Ll}/u, (c) => c.toUpperCase()));

/** "POST http://localhost:3000/pay: HTTP 500" as "POST /pay". The name of the server is only left in if it is not the app's own. */
export const request = (e: EventEntry): string => { const [, how, to] = /^(\S+) (\S+): /.exec(e.message) ?? []; if (to === undefined || !URL.canParse(to)) return to === undefined ? e.message : `${how} ${to}`; const { host, pathname } = new URL(to); return `${how} ${e.away ? host : ''}${pathname}`; };
/** A server answered with an error, or not at all. Pictures and scripts do not count. */
const asked = (e: EventEntry): boolean => e.status !== undefined || !!e.unanswered;
/** It is the fault of the server and not of what was asked. */
const broken = (e: EventEntry): boolean => !!e.unanswered || (e.status ?? 0) >= 500;
/** Saves or deletes something. */
const saves = (e: EventEntry): boolean => /^(?:POST|PUT|PATCH|DELETE) /.test(e.message) && asked(e);
/** Does nothing to the app. */
const looks = (s: StepEntry): boolean => { const { step } = say(); return !!(filled(s.title, step.check) ?? filled(s.title, step.checkGone) ?? filled(s.title, step.scrollTo)); };
/** A save that failed on the server after the test did something. If a test that passed has it too, that test may just not have checked what was saved. */
const lost = (e: EventEntry, t: TestEntry): boolean => saves(e) && broken(e) && (e.late || !e.away) && (t.code ? !!e.late && t.tapped !== undefined : t.steps.slice(0, e.step).some((s) => s.title !== say().step.open && !looks(s)));

/**
 * An error of the app that may be the reason. late: it came after the last action.
 * sure: it is the answer to that action, since the page did not come, the code of the app stopped, or the app's own server failed to save or to give the data. A picture that is missing or a tool of another company may have nothing to do with it.
 */
function blame(t: TestEntry): { words: Words; brief: Words; late: boolean; sure: boolean; /** The request only asked for data, so the test may have to change as well. */ read: boolean; /** A test that passed had the same error. */ usual: boolean } | undefined {
  const r = say().report, all = t.events.filter((e) => (!e.usual || lost(e, t)) && (asked(e) || e.thrown)), own = (e: EventEntry) => !e.away && (saves(e) || (asked(e) && broken(e))), rank = (e: EventEntry) => (e.page ? 5 : own(e) ? (saves(e) ? 4 : 3) : e.thrown ? 2 : e.away && broken(e) ? 1 : 0);
  const late = all.filter((e) => e.late), e = late.length ? late.reduce((a, b) => (rank(b) > rank(a) ? b : a)) : all.at(-1), more = { late: late.length > 0, sure: late.some((e) => e.page || e.thrown || own(e)), usual: !!e?.usual, read: !!e && asked(e) && !saves(e) && !e.page };
  if (!e) return undefined;
  const thrown = short(filled(e.message, say().driver.exception)?.[0] ?? e.message, NAME), step = late.length || t.code ? undefined : e.step;
  if (e.unanswered) return { words: step ? tell(r.noAnswerIn, step, short(request(e), NAME)) : tell(r.noAnswer, short(request(e), NAME)), brief: tell(r.brief.noAnswer), ...more };
  if (e.status === undefined) return { words: step ? tell(r.appErrorIn, step, thrown) : tell(r.appError, thrown), brief: tell(r.brief.error), ...more };
  const words = e.page && e.late ? tell(r.pageError, e.status) : step ? tell(r.serverErrorIn, step, short(request(e), NAME), e.status) : tell(r.serverError, short(request(e), NAME), e.status);
  return { words, brief: tell(r.brief.server, e.status), ...more };
}

/** The steps that typed the values which the last action sent: a login name and a password, for example. Nothing if the test did more than that one action since, or if no secret is among them. */
function sentValues(t: TestEntry): StepEntry[] {
  const { hidden } = say(), acts = t.steps.slice(0, t.stopped! - 1).filter((s) => !looks(s));
  const typed: StepEntry[] = [], from = acts.at(-1)?.typed ? acts.length - 1 : acts.length - 2;
  for (let i = from; i >= 0 && acts[i]!.typed; i--) typed.unshift(acts[i]!);
  return typed.some((s) => 'env' in s.typed! || s.typed!.text === hidden) ? typed : [];
}

export function explain(t: TestEntry): Told {
  const r = say().report, place = placeOf(t), send = tell(r.send),
    told = (headline: Words, ask: Words, more: Partial<Told> = {}): Told => ({ headline: capital(headline), ask, facts: [], answers: [], boxes: [], commands: [], brief: tell(r.state[t.status]), ...more });
  const [first = '', ...rest] = (t.error ?? '').split('\n').filter((l) => l.trim()), start = opening(first);
  const env = missingEnv(t);
  // The file is fine. The two lines for the terminal are in the message.
  if (env !== undefined) return told(tell(r.noEnv, fact(env)), tell(r.setEnv), { brief: tell(r.brief.env, fact(env)), commands: rest.map((l): [Words, Words] => { const at = l.indexOf(': '); return [fact(l.slice(0, at).trim()), fact(l.slice(at + 2))]; }) });
  // The app has asked something in a window, and the test has no step that answers.
  const asked = [t.error ?? '', ...t.flaws].map((l) => filled(l, say().engine.asking) ?? filled(l, say().run.leftAsking)).find((f) => f);
  if (asked) {
    const [words, step] = asked, last = t.stopped === undefined;
    return told(tell(r.unanswered, short(words, NAME)), tell(r.askQuestion), {
      brief: tell(r.brief.unanswered), facts: [tell(r.standsStill)],
      answers: [[tell(r.yes), last ? tell(r.answerLast, fact(t.file)) : tell(r.answerFirst, place), [outside(t.code ? `await app.dialog({ text: ${JSON.stringify(words)}, answer: 'accept' })` : step)]], [tell(r.noOrUnsure), send]],
    });
  }
  if (t.status === 'skipped') return told(start.headline, tell(r.fixFile, place), { facts: [...start.left, ...lines(rest)] });
  if (!t.stop) {
    // All steps finished, but that does not prove anything. The rest of the message says what to add.
    const [why = '', ...advice] = (t.flaws[0] ?? t.error ?? '').split('\n');
    const { headline, left } = opening(why);
    return told(headline, tell(r.addCheck, fact(t.file)), { brief: tell(r.brief.noCheck), facts: [...left, ...lines([...advice, ...t.flaws.slice(1)])] });
  }
  switch (t.stop.why) {
    case 'app': return failure(t, t.stop.condition!, t.stop.detail ?? '');
    case 'server': {
      return told(join([tell(r.serverDown, t.stop.status!), tell(r.noVerdict)], ' '), tell(r.askServer), { brief: tell(r.brief.server, t.stop.status!) });
    }
    case 'environment': { const url = filled(first, say().driver.unreachable)?.[0]; return told(url ? tell(r.notConnected, url) : start.headline, tell(r.connect), { brief: tell(r.brief.connect) }); }
    case 'test': {
      // "Type into field "Date": this field needs ..." starts with what was done to which element.
      const { engine: m } = say(), verb = VERBS.find((v) => v !== 'check' && filled(first, (a, b) => `${m[v](a)}: ${b}`)), [target, why] = verb ? filled(first, (a, b) => `${m[verb](a)}: ${b}`)! : [];
      const answer = filled(first, (a, b) => `${m.dialog(a)}: ${b}`) ?? filled(first, (_, b) => `${m.dialog('')}: ${b}`);
      if (answer) { const { headline, written } = opening(`${answer[1][0]!.toUpperCase()}${answer[1].slice(1)}`); return told(headline, written ? join([tell(r.fixTest, place), tell(r.howTo)], ' ') : tell(r.fixTest, place), { brief: tell(r.brief.test), facts: lines(rest) }); }
      const headline = verb && verb !== 'check' && target && why ? join([tell(r.could[verb], line(filled(target, m.field) ? `"${filled(target, m.field)![0]}"` : target)), line(`${why[0]!.toUpperCase()}${why.slice(1)}${/[.?!]$/.test(why) ? '' : '.'}`)], ' ') : start.headline;
      return told(headline, start.written ? join([tell(r.fixTest, place), tell(r.howTo)], ' ') : tell(r.fixTest, place), { brief: tell(r.brief.test), facts: [...start.left, ...lines(rest)] });
    }
    case 'tool': return told(tell(r.toolStopped), tell(t.status === 'failed' ? r.appFirst : r.reportTool));
    case 'open': return told(start.headline, tell(r.askOpens), { answers: either(tell(r.againThenSend), send) });
    case 'code': { const app = blame(t); return told(join([tell(r.threw, short(first)), ...(app ? [app.words] : [])], ' '), tell(r.lookAtCode, place), { brief: app?.brief ?? tell(r.brief.code) }); }
  }
}

function failure(t: TestEntry, condition: Condition, detail: string): Told {
  const { engine: m, condition: meaning, report: r } = say(), place = placeOf(t), error = t.error ?? '', app = blame(t), before = t.steps.slice(0, t.stopped! - 1);
  const send = tell(r.send), update = tell(r.update, place);
  // "Tap text="Pay": the element is not on the screen. ..." starts with what was done to which element.
  const what = error.slice(0, Math.max(0, error.indexOf(m.failure('', meaning[condition], '').trimEnd())));
  const verb = VERBS.find((v) => filled(what, m[v])), selector = verb && filled(what, m[verb])![0], field = selector && filled(selector, m.field)?.[0], wanted = selector ? parts(selector) : {};

  /* Sort the lines of the engine by what they say. */
  let found: Seen | undefined, by: string | undefined, similar: Seen[] = [], matching: Seen[] = [], into: Seen[] | undefined, count = 0, news: string[] = [], idle: string | undefined, held: string | undefined, /** More came up than the engine tells. */ many = false;
  const facts: string[] = [], has = (words: string) => detail.split('\n').some((l) => l.trim() === words);
  for (const l of detail.split('\n').map((l) => l.trim())) {
    const one = l.startsWith('- ') ? element(l.slice(2)) : undefined, candidates = filled(l, (n) => m.candidates(n as never));
    if (one && into) { into.push(one); continue; }
    into = undefined;
    if (l === m.similar) into = similar;
    else if (candidates) { into = matching; count = Number(candidates[0]); }
    else if (filled(l, m.lookingFor) || [m.blank, ''].includes(l)) continue;
    else if (filled(l, m.inTheWay) || filled(l, m.coveredBy)) by = (filled(l, m.inTheWay) ?? filled(l, m.coveredBy))![0];
    else if (!found && element(l)) {
      found = element(l);
      // Why it could not be seen stands behind the element.
      if (new RegExp(`^${ELEMENT}$`).test(l) || filled(l, m.covered)) continue;
      facts.push(l);
    } else if (l.startsWith('- ') && facts.at(-1)?.endsWith(':')) facts.push(`${facts.pop()}\n${l}`);
    else {
      facts.push(l);
      idle ??= filled(l, m.lastTapped)?.[0];
      const list = filled(l, (all) => m.appeared(all, ''))?.[0];
      // Every text is in quotes. After the last one it may say how many more there are.
      if (list !== undefined) { many = !list.endsWith('"'); news = list.slice(1, list.lastIndexOf('"')).split('", "'); }
      held ??= filled(l, m.dropped)?.[0];
    }
  }
  const waited = filled(error.split('\n').at(-1)!.trim(), m.waited), [seconds, spent] = waited ? [filled(waited[0], (a) => a)?.[0], waited[1]] : [];

  const name = field ?? wanted.name ?? wanted.text ?? found?.name ?? wanted.id ?? wanted.role;
  /** In code, a step has no title of its own that says more. */
  const x = name === undefined ? outside(`"${t.steps[t.stopped! - 1]!.title}"`) : outside(`"${short(name, NAME)}"`);
  // What people cannot see, or what the test itself typed, is not what they are looking for.
  similar = similar.filter((s) => !t.screen?.behind.some((b) => { const e = element(b); return e && e.role === s.role && e.name === s.name && e.box.x === s.box.x && e.box.y === s.box.y; }) && !before.some((b) => b.typed && 'text' in b.typed && b.typed.text === s.name));
  // Nor is it what the test has just tapped by its name: "Save", while "Saved" is missing.
  const tapped = t.tapped === undefined ? undefined : element(t.tapped);
  if (tapped) similar = similar.filter((s) => s.role !== tapped.role || s.id !== tapped.id || s.name !== tapped.name);
  // A check after a tap is about what the tap has done. What was there before the tap is not that, if something else has come up. What is new may be a part of the element, and the names of elements are cut off.
  const old = (s: Seen) => !news.some((n) => (n.length > 1 && s.name?.includes(n)) || (s.name?.length === 60 && n.startsWith(s.name)));
  if (verb === 'check' && news.length && !many) similar = similar.filter((s) => !old(s));
  const near = similar[0] && outside(called(similar[0].role, similar[0].name && short(similar[0].name, NAME))), cover = by === undefined ? undefined : new RegExp(`^${TAG}$`).test(by) ? tell(r.cover) : line(by.replace(CUT, '$1…" <'));
  const turnedDown = t.refused.filter((e) => e.late).map((e) => tell(r.refusedRequest, request(e), e.status!));
  /** Answers that all lead to a developer in the end. If there is an error to send already, there is no need to ask. */
  const sent = new Set([send.text, tell(r.againThenSend).text]);
  /** The test may have to change, but the error is still there after that. */
  const alsoTell = ([answer, what, ...more]: Answer): Answer => [answer, what.text === update.text ? join([what, tell(r.alsoTell)], ' ') : what, ...more];
  /** about test: it is clear what to change in the test, so an error of the app is not the reason. */
  const sentence = (headline: Words, ask: Words, answers: Answer[] = [], more: { about?: 'app' | 'test'; brief?: Words; facts?: Words[]; timeout?: number } = {}): Told => {
    const all: Words[] = [...turnedDown, ...more.facts ?? []], test = more.about === 'test', sure = !test && (app?.sure || (app?.late && answers.length > 0 && answers.every(([, what]) => sent.has(what.text))));
    if (app?.usual) all.unshift(tell(r.alsoPassed));
    if (app && test) all.unshift(app.words);
    if (seconds && Number(seconds)) all.push(spent && !filled(spent, (s) => m.spent(meaning[condition], s)) ? line(error.split('\n').at(-1)!) : tell(r.tried, seconds));
    if (matching.length) all.push(tell(r.matching, matching.map((s) => called(s.role, s.name)).join(', ')));
    if (similar.length > (nearby ? 1 : 0)) all.push(tell(r.alike, similar.map((s) => called(s.role, s.name)).join(', ')));
    all.push(...lines(facts));
    // A place on a picture is only worth showing if it was still the same when the picture was taken.
    const boxes = condition === 'stable' ? [] : matching.length ? matching.map((s) => s.box) : found ? [found.box] : nearby ? [similar[0]!.box] : [];
    return {
      headline: capital(app && !test ? join([headline, app.words], ' ') : headline), facts: all, ...(sure ? { ask: app?.read && answers.some(([, what]) => what.text === update.text) ? join([send, tell(r.onPurpose, place)], ' ') : send, answers: [] } : { ask, answers: app?.late && !test ? answers.map(alsoTell) : answers, timeout: more.timeout }), boxes, what: matching.length > 1 ? undefined : found || matching.length ? x : nearby ? near : undefined,
      brief: app && sure ? app.brief : more.brief ?? tell(r.brief[condition]), commands: [],
    };
  };
  /** "Could not tap "Pay". It was disabled." For a check, one sentence is enough. */
  const because = (why: Words, check: Words): Words => (verb === 'check' || !verb ? check : join([tell(r.could[verb], x), capital(why)], ' '));
  const test = { about: 'test' } as const;
  /** The similar element is what the report asks about. */
  let nearby = false;
  /** Something is in the way, or the app is busy. If it has buttons, waiting longer does not help. */
  const waiting = (headline: Words, cover = ''): Told => {
    const longest = Math.max(...before.map((s) => s.ms ?? 0)), limit = Math.max(30, Math.ceil(Number(seconds ?? 0) * 3)), box = windowIn(t.screen, /^"([\s\S]*)" <[a-z]/.exec(cover)?.[1] ?? '');
    const pace = !before.length || t.code ? [] : [before.length === 1 ? tell(r.paceOne, time(longest)) : tell(r.pace, before.length, time(longest))];
    if (!box) return sentence(headline, tell(r.askMoreTime, limit), [[tell(r.yes), tell(r.slow)], [tell(r.no), send]], { facts: pace, timeout: limit * 1_000 });
    const { buttons } = box, ways = box.ways(), names = join([join(buttons.slice(0, NAMES).map((b) => outside(`"${short(b, NAME)}"`)), ', '), ...(buttons.length > NAMES ? [tell(r.moreErrors, buttons.length - NAMES)] : [])], ' ');
    // Nobody can tell from its name alone what another button does. In "Really delete it?", one of them deletes.
    const steps = ways.flatMap((w) => (w.step ? [{ closes: w.closes, line: outside(t.code ? `await app.tap(${written(w.step.target, JSON.stringify)})` : w.step.use) }] : []));
    const closers = steps.filter((w) => w.closes), others = steps.filter((w) => !w.closes), first = closers.length ? closers : others, unlisted = (all: unknown[]) => (buttons.length > all.length ? [tell(r.moreButtons, buttons.length - all.length)] : []);
    const answer = (when: string, all: { closes: boolean; line: Words }[], ...what: Words[]): Answer => [tell(when), join([...(all[0]!.closes ? [] : [tell(r.mayChange)]), ...what], ' '), all.map((w) => w.line)];
    // The config file already has it if the engine says why it did not close it.
    const listed = facts.some((l) => Object.values(m.notClosed).some((f) => filled(l, f)));
    const known = listed || t.app === undefined ? [] : ways.flatMap((w) => (w.popup ? [{ closes: w.closes, line: outside(`- { visible: ${yaml(w.popup.visible)}, tap: ${w.popup.tap.text === undefined ? written(w.popup.tap, yaml) : yaml(w.popup.tap.text)} }`) }] : [])), popups = known.some((w) => w.closes) ? known.filter((w) => w.closes) : known;
    const inConfig = (when: string): Answer[] => (popups.length ? [answer(when, popups, ...(popups[0]!.closes ? [] : unlisted(popups)), tell(r.addPopup, fact(CONFIG_FILE), outside(t.app!)))] : []);
    const yes: Answer[] = first.length ? [answer(r.yes, first, ...(closers.length && others.length ? [] : unlisted(steps)), tell(first.length > 1 ? r.closeOne : r.closeFirst, place)), ...(closers.length && others.length ? [answer(r.otherButton, others, ...unlisted(steps), tell(r.addOther, place))] : []), ...inConfig(r.sometimes)] : popups.length ? inConfig(r.yes) : [[tell(r.yes), update]];
    return sentence(headline, tell(r.askClose), [...yes, [tell(r.noOrUnsure), send]], { facts: [tell(r.hasButtons, names), ...pace] });
  };

  if (has(m.unsupported.upload)) return sentence(because(line(m.unsupported.upload), line(facts[0]!)), tell(r.notYet, place), [], test);
  // A step that answers a window of the app: it says something else, or it did not come up.
  if (what === m.dialog('') || filled(what, m.dialog)) {
    const wanted = filled(what, m.dialog)?.[0], at = facts.findIndex((l) => filled(l, m.otherDialog)), other = at < 0 ? undefined : filled(facts.splice(at, 1)[0]!, m.otherDialog)![0];
    if (other !== undefined) return sentence(wanted === undefined ? tell(r.otherWindow, line(other)) : tell(r.otherWords, line(other), short(wanted, NAME)), tell(r.askWindow, line(other)), either(update, send), { facts: [tell(condition === 'matches' ? r.standsStill : r.notInPicture)], brief: tell(r.brief.matches) });
    const own = facts.findIndex((l) => filled(l, m.ownDialog));
    if (own >= 0) { const { headline } = opening(facts.splice(own, 1)[0]!); return sentence(headline, join([update, tell(r.howTo)], ' '), [], test); }
    const none = facts.indexOf(m.noDialog);
    if (none >= 0) facts.splice(none, 1);
    return sentence(wanted === undefined ? tell(r.noWindow) : tell(r.noWindowWith, short(wanted, NAME)), tell(r.askNoWindow), either(send, update));
  }
  const way = facts.findIndex((l) => l === m.hiddenBox || filled(l, m.chooseInstead));
  // How to write it in the test file is in the part for developers.
  if (way >= 0) { const [l] = facts.splice(way, 1); return sentence(because(opening(l!).headline, opening(l!).headline), opening(l!).written ? join([update, tell(r.howTo)], ' ') : update, [], test); }
  // { text: Delete, row: Apple }: it is not in that row, or nobody can tell which row that is.
  const rowAt = facts.findIndex((l) => [m.rowHas, m.rowLonger, ...Object.values(m.rowLost)].some((f) => filled(l, f)));
  if (rowAt >= 0) {
    const said = facts[rowAt]!, row = outside(`"${short(wanted.row ?? '', NAME)}"`);
    if (filled(said, m.rowHas) || filled(said, m.rowLost.apart)) return sentence(because(tell(r.notInRow, row), join([tell(r.missing, x), tell(r.notInRow, row)], ' ')), tell(r.askInRow, x), either(send, update));
    facts.splice(rowAt, 1);
    if (filled(said, m.rowLost.missing)) return sentence(because(tell(r.noRow, row), tell(r.noRow, row)), tell(r.askRow, row), either(send, update));
    const { headline } = opening(said);
    return sentence(because(headline, headline), join([update, tell(r.howTo)], ' '), [], test);
  }
  // "Overnight" is not in the list. It has: "Standard", "Express"
  const noGroup = facts.findIndex((l) => filled(l, (a) => m.noGroup(a, HOLES[1], 0))), inList = noGroup >= 0 ? noGroup : facts.findIndex((l) => filled(l, (a) => m.noOption(a, HOLES[1], 0)) || filled(l, m.optionOff));
  // A test that is changed to what the screen shows would pass although nothing was saved or found. So ask about the app first.
  for (const kind of ['within', 'onlyField'] as const) {
    const at = facts.findIndex((l) => filled(l, (a, b) => m[kind](a, b).split('\n')[0]!)), where = at < 0 ? undefined : line(filled(facts.splice(at, 1)[0]!, (a, b) => m[kind](a, b).split('\n')[0]!)![1]);
    if (where) return kind === 'within' ? sentence(tell(r.partOf, x, where), tell(r.askWhole, x), either(send, tell(r.writeWhole, place))) : sentence(tell(r.onlyInField, x, where), tell(r.askSaved, x), either(send, tell(r.checkField, place)));
  }
  switch (condition) {
    case 'exists': {
      const { dialog } = t, missing = (...then: Words[]) => because(join([tell(r.was.exists), ...then], ' '), join([tell(r.missing, x), ...then], ' '));
      // An alert is not in the picture.
      if (dialog) { similar = []; const at = facts.findIndex((l) => filled(l, m.lastTapped)); if (at >= 0) facts.splice(at, 1); }
      if (dialog) return sentence(missing(tell(r.alerted, short(dialog.words, NAME))), tell(r.askMessage, short(dialog.words, NAME)), either(update, send), { facts: [tell(r.notInPicture)] });
      if (detail.split('\n').some((l) => l.trim() === m.blank)) return sentence(missing(tell(r.emptyScreen)), tell(r.askEmpty), either(send, tell(r.onlyDrawn, place)), { brief: tell(r.brief.empty) });
      // The message itself is about this element and says what to write instead.
      const spoken = facts.length && !detail.startsWith(m.lookingFor('')) && !similar.length ? facts.shift() : undefined;
      if (spoken) { const { headline, written } = opening(spoken); return sentence(headline, written ? join([update, tell(r.howTo)], ' ') : update, [], test); }
      if (t.typedHere) {
        similar = [];
        const { step, env } = t.typedHere;
        return sentence(missing(env === undefined ? tell(r.typedIn, step) : tell(r.typedEnvIn, fact(env), step)), tell(r.askKept), either(tell(r.compare, place), send));
      }
      const other = wanted.text === undefined ? undefined : otherNumber(t.screen, wanted.text);
      if (other !== undefined && Object.keys(wanted).length === 1) {
        similar = [];
        const now = outside(`"${short(other, NAME)}"`);
        return sentence(missing(tell(r.showsInstead, now)), tell(r.askRight), [[x, send], [now, update], [tell(r.notSure), send]]);
      }
      if (idle !== undefined) {
        const tapped = line(idle);
        facts.splice(facts.findIndex((l) => filled(l, m.lastTapped)), 1);
        similar = [];
        return sentence(missing(tell(r.nothingChanged, tapped)), tell(r.askTap, tapped), either(tell(r.againThenSend), send));
      }
      if (near && !app?.sure) {
        nearby = true;
        const ask = tell(verb === 'check' ? r.askInstead : r.askSame, near, x);
        // An error that came after the last action is told first. The question names the similar element.
        return app?.late ? sentence(missing(), ask, either(update, send)) : sentence(because(tell(r.instead, near), tell(r.missingBut, x, near)), ask, either(update, send), test);
      }
      if (has(m.noButtons) || has(m.noFields)) return sentence(because(tell(r.was.exists), tell(r.missing, x)), tell(r.askData), [[tell(r.yes), send], [tell(r.no), tell(r.addData)], [tell(r.notSure), tell(r.askAround)]]);
      if (news.length && news.length <= FEW && !many) {
        // Something like "Wrong email or password" came up in place of the next screen.
        const [came = ''] = news, now = tell(r.cameUp, outside(news.map((n) => `"${n}"`).join(', ')));
        facts.splice(facts.findIndex((l) => filled(l, (list) => m.appeared(list, ''))), 1);
        // Several may be the right screen without the one thing that is missing. So do not ask whether they belong there.
        if (news.length > 1) return sentence(missing(now), tell(r.askOtherName, x), either(update, tell(r.ifNeeded)));
        if (before.some((s) => s.typed && 'text' in s.typed && s.typed.text === came)) return sentence(missing(tell(r.cameTyped, outside(`"${came}"`))), tell(r.askByHand), either(tell(r.compare, place), send));
        const typed = sentValues(t), at = typed.map((s) => { const where = lineOf(s, t.file); return 'env' in s.typed! ? tell(r.valueAt, where, fact(s.typed.env)) : where; });
        if (!typed.length) return sentence(missing(now), tell(r.askNews, outside(`"${came}"`)), either(update, send));
        const file = fact(typed.at(-1)!.file ?? t.file), same = t.sameValues === 1 ? tell(r.sameValue, file) : tell(r.sameValues, file, t.sameValues);
        return sentence(missing(now), join([...(t.sameValues ? [same] : []), tell(r.askValues)], ' '), either(send, tell(r.correctValues, join(at, ', '))));
      }
      return sentence(because(tell(r.was.exists), tell(r.missing, x)), tell(r.askOtherName, x), either(update, tell(r.ifNeeded)));
    }
    case 'unique': {
      const same = filled(facts[0] ?? '', (a, b) => m.sameLines(a as never, b));
      if (same) { facts.shift(); return sentence(because(tell(r.twice, same[0]), tell(r.twice, same[0])), tell(r.askWhich), either(tell(r.sayWhich, place), send)); }
      // "Other" is in the list 2 times, under "Drinks", "Snacks".
      const twice = facts.findIndex((l) => filled(l, m.sameOption) || filled(l, (a) => m.sameOption(a, '')));
      if (twice >= 0) {
        const { headline } = opening(facts.splice(twice, 1)[0]!), way = facts.findIndex((l) => filled(l, m.sayUnder));
        if (way >= 0) facts.splice(way, 1);
        return sentence(because(headline, headline), way >= 0 ? join([update, tell(r.howTo)], ' ') : send);
      }
      // The engine has found a text that tells the rows apart.
      const target = facts.map((l) => filled(l, m.sayRow)?.[0]).find((s) => s !== undefined), step = target === undefined || t.code ? undefined : verb === 'tap' || verb === 'longPress' || verb === 'scrollTo' ? `- ${verb}: ${target}` : verb === 'check' ? `- expect: { visible: ${target} }` : undefined;
      const answers: Answer[] = step === undefined ? either(tell(r.sayWhich, place), send) : [[tell(r.yes), tell(r.sayRow, place), [outside(step)]], [tell(r.noOrUnsure), send]];
      return sentence(because(tell(r.several, count), tell(r.several, count)), tell(r.askWhich), answers);
    }
    case 'offered': return sentence(inList < 0 ? tell(r.was.offered) : because(opening(facts.splice(inList, 1)[0]!).headline, tell(r.was.offered)), tell(noGroup >= 0 ? r.askGroup : r.askOption), either(update, send));
    case 'enabled': if (inList >= 0) return sentence(because(opening(facts.splice(inList, 1)[0]!).headline, tell(r.was.enabled)), tell(r.askOptionOff), either(tell(r.fillIn), send)); return sentence(because(tell(r.was.enabled), tell(r.was.enabled)), tell(r.askWhyOff), either(tell(r.fillIn), send));
    case 'receives-touch': return waiting(because(cover ? tell(r.inTheWay, cover) : tell(r.was[condition]), tell(r.was[condition])), by);
    case 'finished': return waiting(because(tell(r.was.finished), tell(r.was.finished)));
    case 'responding': return sentence(because(tell(r.frozen), tell(r.frozen)), tell(r.askFreeze), either(send, tell(r.againThenSend)));
    case 'typed': return sentence(because(...((none) => [none, none] as const)(tell(held === '""' || held === say().nothing ? r.typedNothing : r.was.typed))), tell(r.askAccept), either(send, tell(r.writeAccepted, place)));
    case 'visible': {
      if (cover) return waiting(because(tell(r.inTheWay, cover), tell(r.coveredBy, x, cover)), by);
      const list = found && t.screen?.options.find((o) => o.text === found!.name)?.list;
      if (list !== undefined) { found = undefined; return sentence(join([tell(r.missing, x), tell(r.onlyOption, list)], ' '), tell(r.askWhole, x), either(send, update), { brief: tell(r.brief.exists) }); }
      if (!found) return sentence(facts.length ? opening(facts.shift()!).headline : tell(r.was.visible), tell(r.askScreenRight), either(tell(r.writeShown, place), send));
      return sentence(because(tell(r.was.visible), tell(r.unseen, x)), tell(r.askByHand), either(tell(r.compare, place), send));
    }
    case 'matches': {
      const [head = '', ...more] = facts, told = filled(head, m.inDialog);
      if (told) { facts.splice(0, 1); return sentence(tell(r.inDialog, x), tell(r.askMessage, short(told[0], NAME)), either(update, send), { facts: [tell(r.notInPicture)] }); }
      for (const label of [m.text, m.value, m.enabled, m.checked]) {
        const values = filled(head, (a, b) => m.differs(label, a, b), VALUE);
        if (!values) continue;
        const [want, got] = values;
        facts.splice(0, 1);
        if (label === m.enabled || label === m.checked) return sentence(tell(r.turned[label === m.enabled ? (want === 'true' ? 'enabled' : 'disabled') : want === 'true' ? 'checked' : 'unchecked'], x), tell(r.askScreenRight), either(update, send));
        // An empty field on a screen that is fine is not "nothing".
        const empty = (json: string) => shown(json).text === tell(r.nothingShown).text, field = label === m.value, a = shown(want), b = shown(got);
        const headline = empty(got) ? tell(field ? r.fieldEmpty : r.textEmpty, x, a) : empty(want) ? tell(field ? r.fieldFilled : r.textFilled, x, b) : field ? tell(r.fieldDiffers, x, a, b) : tell(r.differs, a, b);
        return sentence(headline, tell(r.askRight), [[empty(want) ? tell(r.empty) : a, send], [empty(got) ? tell(r.empty) : b, update], [tell(r.notSure), send]]);
      }
      const one = filled(head, (_, b) => m.count(1, b as never), '\\d+'), number: [string, string] | undefined = one ? ['1', one[1]] : filled(head, (a, b) => m.count(a as never, b as never), '\\d+');
      if (number) { facts.splice(0, 1); return sentence(tell(r.count, x, number[0], number[1]), tell(r.askRight), [[outside(number[0]), send], [outside(number[1]), update], [tell(r.notSure), send]]); }
      const wrong = filled(head, m.unexpected);
      if (wrong) { found = element(wrong[0]); facts.splice(0, 1); return sentence(tell(r.unexpected, x), tell(r.askGone, x), either(send, update)); }
      facts.splice(0, facts.length, ...more);
      return sentence(head ? opening(head).headline : tell(r.was.matches), tell(r.askScreenRight), either(tell(r.writeShown, place), send));
    }
    default: return sentence(because(tell(r.was[condition]), tell(r.was[condition])), tell(r.askByHand), either(tell(r.compare, place), send));
  }
}
