import { readFileSync } from 'node:fs';
import { say } from '../i18n/index.ts';
import type { Step } from './flow.ts';
import { wrote } from './saved.ts';

/**
 * What is left to do about a test that has passed. app: the app has said that it could not do something. test: it checks too little to tell whether that worked.
 * note: what people are told. own: what an AI tool may get that must not have text of the app. There are only words of the test in it, and whether it is there does not depend on what else the test has typed. So it may be there without a note. It never says so, but always that the report counts.
 */
export interface Task { for: 'app' | 'test'; note?: string; own?: string; /** Which tap it is about, if a better note about the same one may still come. */ deed?: number; /** There is such a note. ai: only an AI tool gets it. */ outdone?: 'all' | 'ai' }
/** A value that an earlier run may have saved. typed, checked: the steps. back: after the check, the same field is there again. */
export interface Stale { what: string; text?: string; typed: number; checked: number; back: boolean; /** Whether people are told, too. */ sure: boolean; /** The check has nothing but the value. */ alone: boolean; /** The page was not loaded again before the check, so the app may only show what was typed. Another value that is checked in the same way proves nothing either. */ stays?: boolean; /** The first screen after opening the app shows it, too. */ start?: boolean; /** For the value of a field, the tap that saves it. The field has shown the value since it was typed. */ echoes?: number }

/** Another value of the same kind. An app may refuse a word where it wants a number or a date. */
export function another(value: string): string {
  if (/^\d{4}-\d\d-\d\d$/.test(value)) { const d = new Date(`${value}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return Number.isNaN(d.getTime()) ? value : d.toISOString().slice(0, 10); }
  if (/^[^\s@]+@[^\s@]+$/.test(value)) return value.replace('@', '2@');
  if (!/\p{L}/u.test(value)) return value.replace(/\d(?=\D*$)/, (d) => (d === '1' ? '2' : d === '0' ? '1' : String(Number(d) - 1)));
  return say().engine.anotherValue;
}

/** What a step does that only leads to a screen. */
const LEADS = /^\s*- (?:tap|longPress|press|swipe|scrollTo|clear|expect)\b/;
/**
 * The lines of the test once more with other values, to put in before one of its lines. Undefined if they cannot be made from what is in the file, or if the test might fail with them.
 * reopen: if the page was not loaded again, open the app once more and check the other value there, too.
 */
export function linesFor(steps: readonly Step[], all: readonly Stale[], read: (file: string) => string, reopen = true): { lines: string; before: number; to: number; /** The lines as they are in the file. */ own: string } | undefined {
  const typed = Math.min(...all.map((s) => s.typed)), last = Math.max(...all.map((s) => s.checked)), opened = steps.slice(0, typed).findLastIndex((s) => s.opens), again = reopen && all.some((s) => s.stays);
  const file = steps[typed]?.file;
  let from = all.every((s) => s.back) ? typed : opened, source: string[];
  try { source = read(file!).split(/\r?\n/); } catch { return undefined; }
  if (again) {
    // Opening the app leads to its first screen, so the value has to be there.
    if (opened < 0 || !all.every((s) => s.start)) return undefined;
    const way = steps.slice(opened, typed).map((s) => (s.file === file && s.line ? source[s.line - 1]! : ''));
    if (!way[0] || !way.slice(1).every((l) => LEADS.test(l))) return undefined;
    // If the test had to go somewhere before it typed, it has to go there again.
    from = way.slice(1).every((l) => /^\s*- expect\b/.test(l)) ? typed : opened;
  }
  const part = steps.slice(from, last + 1);
  if (from < 0 || !file || part.some((s) => s.file !== file || !s.line || s.code) || part.some((s, i) => i > 0 && s.line! <= part[i - 1]!.line!)) return undefined;
  const start = part[0]!.line!, dash = /^(\s*)- /.exec(source[start - 1]!)?.[1];
  if (dash === undefined) return undefined;
  /** Up to which line a step goes. */
  const endOf = (line: number) => { let end = line; while (end < source.length && (source[end]!.startsWith(`${dash} `) || !source[end]!.trim())) end++; return end; };
  const textOf = (first: number, end: number) => source.slice(first - 1, end).map((l) => l.slice(dash.length).trimEnd()).filter((l) => l && !l.trimStart().startsWith('#')).join('\n'), step = (i: number) => textOf(steps[i]!.line!, endOf(steps[i]!.line!));
  let end = endOf(part.at(-1)!.line!);
  const own = textOf(start, end);
  let lines = again ? [own, step(opened), ...[...new Set(all.map((s) => s.checked))].sort((a, b) => a - b).map(step)].join('\n') : own;
  // One value may be checked twice, and one may be a part of another.
  for (const text of new Set(all.map((s) => s.text).sort((a, b) => (b?.length ?? 0) - (a?.length ?? 0)))) {
    // It has to be written there as it is, where it is typed and where it is checked.
    if (!text || own.split(text).length < 3) return undefined;
    const other = another(text);
    if (wrote(other, text)) return undefined;
    lines = lines.replaceAll(text, () => other);
  }
  while (!source[end - 1]!.trim()) end--;
  return { lines, before: start, to: end, own };
}

/** One note for each group of values that are typed and checked together. */
export function staleNotes(steps: readonly Step[], all: readonly Stale[], redact: (s: string) => string, read = (file: string) => readFileSync(file, 'utf8')): Task[] {
  const groups: Stale[][] = [], m = say().engine;
  for (const s of [...all].sort((a, b) => a.typed - b.typed)) { const near = groups.find((g) => g.some((o) => s.typed <= o.checked)); if (near) near.push(s); else groups.push([s]); }
  return groups.map((group): Task => {
    const told = (g: Stale[], how: string) => redact(m.savedBefore([...new Set(g.map((s) => s.what))].join(', '), g.some((s) => s.text === undefined) ? '' : how, g.every((s) => s.alone))), sure = group.filter((s) => s.sure);
    const example = (again: boolean) => (again ? m.reopen + m.reopenExample : m.linesExample);
    // The other value is so close to the one in the test that it would tell a secret. An AI tool must not find out from this whether it has typed one, so it gets the same in any case.
    const people = () => { const more = linesFor(steps, sure, read); return !more || redact(more.own) !== more.own ? example(sure.some((s) => s.stays)) : m.linesBefore(more.lines, more.before); };
    // The check may hold a moment before the new page is there. An AI tool gets the same words in both cases, so that they do not come and go from one run to the next.
    const tool = () => { const more = linesFor(steps, group, read, false); return more ? m.linesAgain(more.before, more.to) + m.reopen : example(true); };
    return { for: 'test', ...(sure.length && { note: told(sure, people()) }), own: told(group, tool()) + m.ifReported };
  });
}
