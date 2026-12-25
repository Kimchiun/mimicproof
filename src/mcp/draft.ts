import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { LineCounter, isMap, isNode, isScalar, isSeq, parseDocument, visit, type Node } from 'yaml';
import { ofOthers } from '../ai/env.ts';
import { FlowError, parseFlow, type LoadOptions, type Step } from '../core/flow.ts';
import { say } from '../i18n/index.ts';
import { inside } from './paths.ts';
import { Refused } from '../ai/watch.ts';

/** One step of a draft, as it goes into the file. steps: more than one if it uses another file. words: every text in it. */
export interface Entry { source: string; command: string; words: string[]; steps: Step[]; /** The file that it uses, seen from the folder of the project. */ uses?: string; /** What to know about it although it worked. */ remark?: string }

/** Why an environment variable cannot be used in a step here, or nothing if it can. Its value is not told. */
export function cannotUse(name: string): string | undefined {
  const m = say().mcp;
  return ofOthers(name) ? m.notForTests(name) : process.env[name]?.trim() ? undefined : m.noEnv(name);
}

/** What a test file may read when an AI tool runs it. refused: why something was not given out, since the reader of test files has its own words for that. */
export function gate(root: string): Pick<LoadOptions, 'env' | 'include'> & { refused?: string } {
  const g: ReturnType<typeof gate> = {
    env: new Proxy({}, { get: (_, name) => {
      const why = cannotUse(String(name));
      g.refused ??= why;
      return why !== undefined && ofOthers(String(name)) ? undefined : process.env[String(name)];
    } }),
    include: (path, from) => {
      const file = resolve(dirname(from), path);
      if (!/\.ya?ml$/i.test(file) || !inside(root, file)) { g.refused ??= say().mcp.outside(path); throw new Error(); }
      return { file, source: readFileSync(file, 'utf8') };
    },
  };
  return g;
}

/** What is wrong with a test file, without anything out of the files that it uses. */
export function wrongWith(e: unknown, file: string, root: string, g: { refused?: string }): Refused {
  const text = e instanceof Error ? e.message : String(e), own = text.startsWith(`${file}:`) ? text.slice(file.length + 1).replace(/^\d+: |^ /, '') : undefined;
  // In a file that this one uses, the words are not from the one who asked.
  if (g.refused) return new Refused(g.refused, own === undefined);
  if (e instanceof FlowError && own !== undefined) return new Refused(own);
  const at = /^(.+\.ya?ml):(\d+): /i.exec(text);
  return new Refused(at && e instanceof FlowError ? say().mcp.brokenFile(`${relative(root, at[1]!).replaceAll('\\', '/')}:${at[2]}`) : say().mcp.unreadable);
}

const item = (source: string): string => source.split('\n').map((l, i) => (i ? `    ${l}` : `  - ${l}`)).join('\n');
/** The text of a test file. */
export const fileOf = (name: string, app: string, entries: readonly { source: string }[]): string => `name: ${JSON.stringify(name)}\napp: ${JSON.stringify(app)}\nsteps:\n${entries.map((e) => item(e.source)).join('\n')}\n`;

/** Splits what an AI tool gave into steps. Each may start with "- ", as in a test file. */
export function split(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines.at(-1)) lines.pop();
  const edge = Math.min(...lines.filter(Boolean).map((l) => /^ */.exec(l)![0].length)), flat = lines.map((l) => l.slice(edge)), all: string[][] = [];
  if (!flat[0]?.startsWith('-')) return flat.length ? [flat.join('\n')] : [];
  for (const l of flat) { if (/^-(?:\s|$)/.test(l)) all.push([l.replace(/^-\s*/, '')]); else all.at(-1)?.push(l.replace(/^ {1,2}/, '')); }
  return all.map((one) => one.join('\n').trimEnd());
}

/** Reads one step with the code that reads test files. file: the one that the step will be in. */
export function entryOf(source: string, root: string, file = join(root, 'draft.yaml')): Entry {
  const g = gate(root), whole = `app: draft\nsteps:\n${item(source)}\n`;
  let steps: Step[];
  try { steps = parseFlow(whole, { file, env: g.env, include: g.include }).steps; } catch (e) { throw wrongWith(e, file, root, g); }
  // A step that is cut off in an odd way could turn into two, or into another part of the file.
  const doc = parseDocument(whole), list = isMap(doc.contents) && doc.contents.items.length === 2 ? doc.contents.get('steps', true) : undefined, one = isSeq(list) && list.items.length === 1 ? list.items[0] : undefined;
  const pair = isMap(one) ? one.items[0] : undefined, command = isScalar(one) ? String(one.value) : isScalar(pair?.key) ? String(pair.key.value) : undefined;
  if (command === undefined) throw new Refused(say().flow.oneCommand);
  // What an AI tool writes down has been in its conversation, so it is no secret any more.
  if (command === 'type' && steps[0]!.typed && 'text' in steps[0]!.typed && steps[0]!.secret !== undefined) throw new Refused(say().mcp.secretAsText);
  const words: string[] = [];
  visit(one as Node, { Scalar: (_, n) => { words.push(String(n.value), ...(n.source === undefined ? [] : [n.source])); } });
  return { source, command, words, steps, ...(command === 'use' && isScalar(pair?.value) && { uses: relative(root, resolve(dirname(file), String(pair.value.value))) }) };
}
export const entriesOf = (text: string, root: string): Entry[] => split(text).map((s) => entryOf(s, root));

/** Whether a text is a test file. No other file is ever replaced or quoted. */
export function isTest(source: string): boolean {
  const doc = parseDocument(source, { prettyErrors: false });
  return !doc.errors.length && isMap(doc.contents) && doc.contents.has('steps') && doc.contents.items.every((p) => ['name', 'app', 'steps'].includes(String(p.key)));
}

/** A step without the text that it types. An AI tool may have written a password, and what it did not get to do is in no file yet. */
export function withoutText({ command, source }: Pick<Entry, 'command' | 'source'>): string {
  if (command !== 'type') return source;
  const doc = parseDocument(source), text = isMap(doc.contents) && isMap(doc.contents.get('type', true)) ? doc.getIn(['type', 'text'], true) : undefined;
  if (text === undefined) return source;
  return isScalar(text) && text.range ? `${source.slice(0, text.range[0])}...${source.slice(text.range[1])}` : 'type: ...';
}

/** Whether a step opens the app without anything left from before. */
export function opensFresh(entry: Entry | undefined): boolean {
  const step = entry?.command === 'open' ? parseDocument(entry.source).toJS() as { open?: { reset?: unknown } | null } | string : undefined;
  return typeof step === 'object' && step?.open?.reset === true;
}

/** Whether a step proves something about the app. A dialog that only has a text checks that such a message came up. */
export function proves(entry: Entry): boolean {
  if (entry.command === 'expect') return true;
  const step = entry.command === 'dialog' ? parseDocument(entry.source).toJS() as { dialog?: { text?: unknown; answer?: unknown } | string } : undefined;
  return typeof step?.dialog === 'object' && step.dialog.text !== undefined && step.dialog.answer === undefined;
}

/** Whether a step of a file is a check. If that cannot be told, it counts as one, since less is said about those. */
export function isCheck(step: Step): boolean {
  if (step.file === undefined || step.line === undefined) return true;
  let source: string;
  try { source = readFileSync(step.file, 'utf8'); } catch { return true; }
  const lines = new LineCounter(), doc = parseDocument(source, { lineCounter: lines }), list = isMap(doc.contents) ? doc.contents.get('steps', true) : undefined;
  const one = isSeq(list) ? list.items.find((n) => isNode(n) && n.range && lines.linePos(n.range[0]).line === step.line) : undefined, key = isMap(one) ? one.items[0]?.key : one;
  return !isScalar(key) || key.value === 'expect';
}

/** The words that make an expected value wrong. No app shows them. */
const WRONG = ' ~ not this ~';
const text = (n: unknown): unknown => (isMap(n) ? Object.fromEntries(n.items.map((p) => [String(isScalar(p.key) ? p.key.value : ''), text(p.value)])) : isScalar(n) ? (typeof n.value === 'string' || typeof n.value === 'boolean' ? n.value : n.source ?? String(n.value)) : undefined);
/** The same check, but expecting something that is not so. A test that passes with it as well does not check anything. */
export function madeWrong(source: string): string {
  const all = text(parseDocument(source).contents) as { expect: Record<string, unknown>; dialog?: { text: string } };
  if (all.dialog) return `dialog: ${JSON.stringify({ text: `${all.dialog.text}${WRONG}` })}`;
  const { expect: e } = all, { visible: v } = e, sel = v as Record<string, string> | string;
  const key = typeof v === 'object' ? (['text', 'name', 'id'] as const).find((k) => k in (v as object)) : undefined;
  // Words that no app shows were not there before either, so this fails as well.
  const still = e.still as Record<string, string> | string | undefined, by = typeof still === 'object' ? (['text', 'name', 'id'] as const).find((k) => k in still) : undefined;
  const wrong = still !== undefined ? { still: typeof still !== 'object' ? `${still}${WRONG}` : { ...still, [by ?? 'text']: `${by ? still[by] : ''}${WRONG}` } }
    : e.notVisible !== undefined ? { visible: e.notVisible }
    : e.count !== undefined ? { ...e, count: Number(e.count) + 1 }
    : e.value !== undefined ? { ...e, value: `${e.value as string}${WRONG}` } : e.text !== undefined ? { ...e, text: `${e.text as string}${WRONG}` }
    : e.checked !== undefined ? { ...e, checked: !e.checked } : e.enabled !== undefined ? { ...e, enabled: !e.enabled }
    : typeof sel !== 'object' ? { visible: `${sel}${WRONG}` } : key ? { visible: { ...sel, [key]: `${sel[key]}${WRONG}` } } : { notVisible: sel };
  return `expect: ${JSON.stringify(wrong)}`;
}

/** The same step for a file in another folder. */
export function moved(entry: Entry, root: string, folder: string): Entry {
  return entry.uses === undefined ? entry : { ...entry, source: `use: ${JSON.stringify(relative(folder, resolve(root, entry.uses)).replaceAll('\\', '/'))}` };
}
