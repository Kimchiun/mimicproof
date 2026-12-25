import { LineCounter, parseDocument, isMap, isScalar, isSeq, type Node, type YAMLMap } from 'yaml';
import { say } from '../i18n/index.ts';
import type { App, Expectation } from './engine.ts';
import { sound, titleOf, type Selector } from './locate.ts';
import { closest } from './similar.ts';
import type { Key, Role } from './types.ts';

/** code: the user wrote it in TypeScript. An error inside it is not the tool's fault. */
export interface Step { title: string; /** The file and line where the step is written. */ file?: string; line?: number; code?: boolean; /** It opens the app. */ opens?: true; /** The secret value that it types. Known before the test starts, so that it is hidden even if the test stops before this step. */ secret?: string; /** What a step types, for the report: the name of the environment variable that holds it, or the text itself. */ typed?: { env: string } | { text: string }; run(app: App): Promise<void> }
export interface Flow { name: string; app: string; file: string; steps: Step[] }

/** Thrown when a test file is wrong. This is kept apart from failures of the app. */
export class FlowError extends Error { override name = 'FlowError'; }

const ROLES: Role[] = ['button', 'link', 'textbox', 'checkbox', 'radio', 'switch', 'combobox', 'tab', 'menuitem', 'option', 'heading', 'image', 'list', 'listitem', 'text'];
const COMMANDS = ['open', 'tap', 'longPress', 'type', 'clear', 'choose', 'dialog', 'press', 'swipe', 'scrollTo', 'expect', 'use'];
/** Names that people coming from other tools often use. */
const ALIASES: Record<string, string> = { click: 'tap', touch: 'tap', input: 'type', inputText: 'type', fill: 'type', select: 'choose', selectOption: 'choose', pick: 'choose', confirm: 'dialog', alert: 'dialog', acceptAlert: 'dialog', acceptDialog: 'dialog', scroll: 'scrollTo', assert: 'expect', assertVisible: 'expect', check: 'expect', launchApp: 'open', goto: 'open', runFlow: 'use' };
const KEYS: Key[] = ['back', 'enter', 'tab', 'escape'];

/** The way other tools take the value of a variable, as in "${SHOP_PASSWORD}". Typed as it is, the login fails, and that looks like a bug in the app. */
const VARIABLE = '\\$\\{\\s*(?:process\\.env\\.|env\\.)?([A-Za-z_]\\w*)\\s*\\}', variable = (s: string) => new RegExp(`^\\s*${VARIABLE}\\s*$`).exec(s)?.[1];
export interface LoadOptions { file: string; env: Record<string, string | undefined>; include(path: string, from: string): { file: string; source: string } }

const command0 = (n: Node) => String(isScalar(n) ? n.value : '');

export function parseFlow(source: string, options: LoadOptions, trail: string[] = []): Flow {
  const { file } = options, lines = new LineCounter(), { flow: words, step: titles } = say();
  const doc = parseDocument(source, { lineCounter: lines, prettyErrors: false });
  const lineOf = (n: Node | null | undefined) => (n?.range ? lines.linePos(n.range[0]).line : undefined);
  const fail = (n: Node | null | undefined, message: string): never => { const l = lineOf(n); throw new FlowError(`${file}${l ? `:${l}` : ''}: ${message}`); };
  const broken = doc.errors[0];
  if (broken) {
    // Without quotes, the braces do not even make a line that can be read.
    const at = lines.linePos(broken.pos[0]).line, near = source.split('\n').slice(Math.max(0, at - 2), at).map((l) => new RegExp(`\\btype:\\s*\\{(?:.*?\\binto:\\s*([^,{}]+),)?.*?\\b(?:text|env):\\s*${VARIABLE}`).exec(l)).find((m) => m);
    if (near) throw new FlowError(`${file}:${at}: ${words.variable(near[2]!, near[1]?.trim())}`);
    const why = broken.code === 'TAB_AS_INDENT' ? words.tab
      : broken.code === 'DUPLICATE_KEY' ? words.duplicate
      : words.syntax;
    throw new FlowError(`${file}:${lines.linePos(broken.pos[0]).line}: ${why}\n  (${broken.message})`);
  }

  const map = (n: unknown, allowed: string[], what: string): Record<string, Node> => {
    if (!isMap(n)) return fail(n as Node, words.needsMap(what));
    const out: Record<string, Node> = {};
    for (const p of (n as YAMLMap<Node, Node>).items) {
      const k = String(isScalar(p.key) ? p.key.value : p.key);
      if (!allowed.includes(k)) {
        // Without quotes, as in { text: $4,500 }, YAML cuts the value at the comma and reads the rest as an entry without a value.
        const cut = (n as YAMLMap).flow && !p.value && Object.keys(out).at(-1);
        if (cut) {
          // Several commas leave several pieces. Show the text as it is in the file, spaces included.
          const items = (n as YAMLMap<Node, Node>).items, rest = items.slice(items.indexOf(p)), end = rest.findIndex((q) => q.value), last = rest.at(end < 0 ? -1 : end - 1)!;
          fail(p.key, words.cut(cut, what === 'type' ? '...' : source.slice(out[cut]!.range![0], last.key.range![1]).replace(/"/g, '\\"')));
        }
        fail(p.key, words.unknownKey(what, k, allowed.join(', ')));
      }
      out[k] = p.value ?? fail(p.key, words.emptyValue(k));
    }
    return out;
  };
  // 01012345678 and 1.10 would change if they were read as numbers. Use the text as it is in the file.
  const scalar = (n: Node | undefined, what: string): string => (isScalar(n) && n.value !== null ? (typeof n.value === 'string' ? n.value : n.source ?? String(n.value)) : fail(n, words.needsScalar(what)));
  const bool = (n: Node | undefined, what: string): boolean => (isScalar(n) && typeof n.value === 'boolean' ? n.value : fail(n, words.needsBoolean(what)));
  const optional = <T>(n: Node | undefined, f: (n: Node) => T): T | undefined => (n === undefined ? undefined : f(n));
  const oneOf = <T extends string>(n: Node | undefined, all: T[], what: string): T => { const v = scalar(n, what) as T; return all.includes(v) ? v : fail(n, words.unknownValue(what, v, all.join(', '))); };
  /** Found before anything runs, with the line it is in. */
  const filled = (n: Node | undefined, s: Selector): Selector => { try { sound(s); } catch (e) { fail(n, (e as Error).message); } return s; };
  const selector = (n: Node | undefined, what: string): Selector => {
    if (isScalar(n)) return filled(n, { text: scalar(n, what) });
    const m = map(n, ['id', 'role', 'name', 'text', 'row'], what);
    if (!Object.keys(m).length) fail(n, words.noConditions(what));
    if (m.row && Object.keys(m).length === 1) fail(m.row, words.onlyRow);
    return filled(n, { ...(m.id && { id: scalar(m.id, 'id') }), ...(m.role && { role: oneOf(m.role, ROLES, 'role') }), ...(m.name && { name: scalar(m.name, 'name') }), ...(m.text && { text: scalar(m.text, 'text') }), ...(m.row && { row: scalar(m.row, 'row') }) });
  };
  /** Text alone means the field with that label. */
  const field = (n: Node | undefined, what: string): Selector => (isScalar(n) ? filled(n, { field: scalar(n, what) }) : selector(n, what));
  const unknown = (n: Node, command: string, bare = false): never => {
    const glued = command.match(/^(\w+):/)?.[1];
    if (glued && COMMANDS.includes(glued)) fail(n, words.needsSpace(glued));
    if (COMMANDS.includes(command)) fail(n, words.needsValue(command));
    if (/^(wait|sleep|delay|pause)/i.test(command)) fail(n, words.noWaiting(command));
    const guess = ALIASES[command] ?? closest(command, COMMANDS);
    if ((KEYS as string[]).includes(command) && (bare || !guess)) fail(n, words.keyCommand(command));
    return fail(n, words.unknownCommand(command, guess ?? '', COMMANDS.join(', ')));
  };

  const step = (n: Node): Step[] => {
    const line = lineOf(n);
    if (isScalar(n) && n.value === 'open') return [{ title: titles.open, file, line, opens: true, run: (a) => a.open() }];
    if (isScalar(n)) return n.value === null ? fail(n, words.emptyStep) : unknown(n, command0(n), true);
    if (!isMap(n) || n.items.length !== 1) return fail(n, words.oneCommand);
    const pair = (n as YAMLMap<Node, Node>).items[0]!, command = String(isScalar(pair.key) ? pair.key.value : ''), v = pair.value ?? fail(pair.key, words.emptyValue(command0(pair.key)));
    const make = (title: string, run: Step['run'], more: Pick<Step, 'secret' | 'typed' | 'opens'> = {}): Step[] => [{ title, file, line, ...more, run }];
    switch (command) {
      case 'open': {
        const m = map(v, ['reset', 'params'], 'open');
        const reset = optional(m.reset, (x) => bool(x, 'reset')) ?? false;
        if (m.params && !isMap(m.params)) fail(m.params, words.needsMap('params'));
        const params = Object.fromEntries(isMap(m.params) ? (m.params as YAMLMap<Node, Node>).items.map((p) => [String(isScalar(p.key) ? p.key.value : ''), scalar(p.value ?? undefined, words.paramValue)]) : []);
        return make(titles.open, (a) => a.open({ reset, params }), { opens: true });
      }
      case 'tap': { const s = selector(v, command); return make(titles.tap(titleOf(s)), (a) => a.tap(s)); }
      case 'longPress': { const s = selector(v, command); return make(titles.longPress(titleOf(s)), (a) => a.longPress(s)); }
      case 'clear': { const s = field(v, command); return make(titles.clear(titleOf(s)), (a) => a.clear(s)); }
      case 'choose': {
        const m = map(v, ['from', 'under', 'option'], 'choose');
        if (!m.from || !m.option) fail(n, words.needsFrom);
        const s = field(m.from, 'from'), under = optional(m.under, (x) => scalar(x, 'under')), option = scalar(m.option, 'option');
        return make(titles.choose(titleOf(s), under === undefined ? option : `${under} > ${option}`), (a) => a.choose(s, option, { under }));
      }
      case 'dialog': {
        const answers: ('accept' | 'dismiss')[] = ['accept', 'dismiss'];
        if (isScalar(v)) { const answer = answers.find((a) => a === v.value) ?? fail(v, words.needsAnswer); return make(titles.dialog(answer, ''), (a) => a.dialog({ answer })); }
        const m = map(v, ['text', 'answer'], 'dialog'), text = optional(m.text, (x) => scalar(x, 'text')), answer = optional(m.answer, (x) => oneOf(x, answers, 'answer'));
        if ((text === undefined && answer === undefined) || (text !== undefined && !text.trim())) fail(n, words.needsAnswer);
        return make(titles.dialog(answer ?? '', text ?? ''), (a) => a.dialog({ text, answer }));
      }
      case 'scrollTo': { const s = selector(v, command); return make(titles.scrollTo(titleOf(s)), (a) => a.scrollTo(s)); }
      case 'press': { const k = oneOf(v, KEYS, 'press'); return make(titles.press(k), (a) => a.press(k)); }
      case 'swipe': { const d = oneOf(v, ['up', 'down', 'left', 'right'], 'swipe'); return make(titles.swipe(d), (a) => a.swipe(d)); }
      case 'type': {
        const m = map(v, ['into', 'text', 'env', 'secret'], 'type');
        if (!m.into) fail(n, words.needsInto);
        if (!m.text === !m.env) fail(n, words.textOrEnv);
        const s = field(m.into, 'into'), name = optional(m.env, (x) => scalar(x, 'env')), secret = (optional(m.secret, (x) => bool(x, 'secret')) ?? false) || name !== undefined;
        const given = variable(name ?? scalar(m.text, 'text')), into = source.slice(m.into!.range![0], m.into!.range![1]);
        if (given !== undefined) fail(name === undefined ? m.text : m.env, words.variable(given, into.includes('\n') ? undefined : into));
        const text = name === undefined ? scalar(m.text, 'text') : options.env[name] ?? fail(m.env, words.noEnv(name));
        // With an empty password the login would fail, and that would look like a bug in the app.
        if (name !== undefined && !text.trim()) fail(m.env, words.emptyEnv(name));
        // Whether it is a password field is only known when it runs. The title does not show the value; the engine tells after typing.
        return make(titles.type(titleOf(s)), (a) => a.type(s, text, { secret }), { secret: secret ? text : undefined, typed: name === undefined ? { text } : { env: name } });
      }
      case 'expect': {
        const m = map(v, ['visible', 'notVisible', 'still', 'text', 'value', 'enabled', 'checked', 'count'], 'expect');
        if (m.still) {
          if (Object.keys(m).length > 1) fail(n, words.stillAlone);
          const still = selector(m.still, 'still');
          return make(titles.checkStill(titleOf(still)), (a) => a.expect({ still }));
        }
        if (!m.visible === !m.notVisible) fail(n, words.visibleOrNot);
        if (m.notVisible && Object.keys(m).length > 1) fail(n, words.notVisibleAlone);
        const e: Expectation = {
          visible: optional(m.visible, (x) => selector(x, 'visible')), notVisible: optional(m.notVisible, (x) => selector(x, 'notVisible')),
          text: optional(m.text, (x) => scalar(x, 'text')), value: optional(m.value, (x) => scalar(x, 'value')),
          enabled: optional(m.enabled, (x) => bool(x, 'enabled')), checked: optional(m.checked, (x) => bool(x, 'checked')),
          count: optional(m.count, (x) => { const c = Number(scalar(x, 'count')); return Number.isInteger(c) && c >= 0 ? c : fail(x, words.badCount); }),
        };
        const facts = [e.text !== undefined && titles.text(e.text), e.value !== undefined && titles.value, e.enabled !== undefined && (e.enabled ? titles.enabled : titles.disabled), e.checked !== undefined && (e.checked ? titles.checked : titles.unchecked), e.count !== undefined && titles.count(e.count)].filter(Boolean);
        return make(e.visible ? titles.check(titleOf(e.visible), facts.join(', ')) : titles.checkGone(titleOf(e.notVisible!)), (a) => a.expect(e));
      }
      case 'use': {
        const path = scalar(v, 'use');
        let inc: ReturnType<LoadOptions['include']>;
        try { inc = options.include(path, file); } catch { return fail(v, words.noUse(path)); }
        if ([...trail, file].includes(inc.file)) fail(v, words.loop([...trail, file, inc.file].join(' → ')));
        return parseFlow(inc.source, { ...options, file: inc.file }, [...trail, file]).steps;
      }
      default: return unknown(pair.key, command);
    }
  };

  const top = map(doc.contents, ['name', 'app', 'steps'], words.testFile);
  if (!isSeq(top.steps) || !top.steps.items.length) fail(top.steps ?? doc.contents, words.noSteps);
  return { file, name: optional(top.name, (x) => scalar(x, 'name')) ?? file, app: top.app ? scalar(top.app, 'app') : trail.length ? '' : fail(doc.contents, words.noApp), steps: (top.steps as unknown as { items: Node[] }).items.flatMap(step) };
}
