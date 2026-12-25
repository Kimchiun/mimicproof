import { DATE, ENDING, asksToLeave, saysAtIt, saysDone, saysFailed, saysNever, saysWrong, ties, withoutNone } from '../i18n/ko.ts';
import { plain, reads } from './alike.ts';
import { ROW } from './rows.ts';
import type { Snapshot, UiNode } from './types.ts';

/*
 * Decides whether words written as "not visible" are still on the screen.
 *
 * A wrong "visible" check fails, so it is noticed right away. With "not visible" it is the other way round: the stricter the comparison, the more easily an error on the screen
 * passes without a word. So the screen is split into the lines a person reads, and words that stand on their own within a line count as shown.
 * In return, once at least one line with those words is gone, the words left in other lines are reported instead of failing. They may have been there all along, as under "Recently viewed".
 */

/** One line. raw holds the boundaries put in by the driver (UiNode.line). */
export interface Line { node: UiNode; raw: string }
/** The lines on one screen that have the words, counted by text. Lines that differ only in their numbers are the same line. */
export type Tally = ReadonlyMap<string, number>;
/** alone: lines where the words stand on their own. word: lines that only have them as words of a longer text. */
export interface Count { alone: Tally; word: Tally }
/** The screen right before an action, or the screen now. */
export interface Screen {
  raws: readonly string[];
  /** The same lines the way an AI tool may know them, with the secrets hidden. Missing if they are the same or only people read the messages. */
  told?: readonly string[];
  /** For each line, its place in the page (UiNode.spot). */
  spots?: readonly (number | undefined)[];
  /** Windows, menus and messages that float above the rest. Missing if there are none. */
  windows?: readonly Window[];
  /** For each line, the windows it is in. */
  within?: readonly (readonly Window[])[];
}
export interface Window { id: string; kind: UiNode['float']; /** The name given to it for screen readers. */ name?: string; /** The lines inside. Buttons are left out, since every window has them. */ lines: readonly string[]; /** The lines it covers. */ covers: readonly string[] }

const letter = /[\p{L}\p{N}]/u, digit = /\p{N}/u, ender = /[.!?。]/;
/** Text that ends with a period without ending a sentence: "Dr. Kim", "J. Kim". */
const short = /(?:^|[^\p{L}\p{N}])(?:\p{L}|dr|mr|mrs|ms|prof|sr|jr|st|no|vs)\.$/u;
/** What is not skipped in front of the words. A colon does not end a sentence: "Removed: Apple" is a normal message after removing something. */
const wall = /[.!?。:,(]/;
/** What is skipped after the words: closing marks and emoji. */
const trail = /[\s"')\]}»」』×✓✔✕✖\ufe0f\p{Extended_Pictographic}\p{Co}]/u;
const low = (s: string) => plain(s).toLowerCase();

/** The text without the boundaries. */
export const textOf = (raw: string): string => plain(raw.replace(/[\u0001\u0002\u0004]/g, '').replace(/\n/g, ' '));
/** Avoids cleaning up the same line again and again while watching. */
const cleaned = new Map<string, string>();
const lowOf = (raw: string): string => {
  let t = cleaned.get(raw);
  if (t === undefined) { if (cleaned.size > 20_000) cleaned.clear(); cleaned.set(raw, t = low(textOf(raw))); }
  return t;
};
/** The pieces between buttons, fields and line breaks. "Visible" also holds if it equals one whole piece. */
export const chunksOf = (raw: string): string[] => raw.replace(/\u0001[^\u0004]*\u0004/g, '\n').split('\n').map((s) => plain(s.replace(/\u0002/g, ''))).filter(Boolean);

/** What says something: letters, numbers, and the few signs that mean removed or done. A warning sign or a full stop says nothing about that. */
const saying = /[\p{L}\p{N}🗑🚮✓✔☑✅]/u;
/** Whether a message says these words and nothing more. */
export const only = (message: string, words: string): boolean => { const all = low(message), want = low(words); return !!want && all.includes(want) && !saying.test(all.replace(want, () => '')); };

/** alone: it stands on its own. word: it is only there as words of a longer text. */
export function whereIn(raw: string, words: string): 'alone' | 'word' | 'none' {
  const want = low(words);
  // Most lines do not have it. A boundary can fall inside a word, so look without them.
  if (!want || !lowOf(raw).includes(want)) return 'none';
  let text = '', found: 'word' | 'none' = 'none';
  /** Where the boundaries are: right before the character at that place. */
  const edges = new Set<number>(), gap = () => { if (text && !text.endsWith(' ')) text += ' '; };
  // The text of a button is looked at in the button's own line.
  for (const part of raw.replace(/\u0001[^\u0004]*\u0004/g, '\u0001').split(/([\u0001\u0002\n])/)) {
    if (part === '\u0002') edges.add(text.length);
    else if (part === '\u0001' || part === '\n') { edges.add(text.length); gap(); edges.add(text.length); }
    else if (part) { const words = low(part); if (/^\s/.test(part)) gap(); text += words; if (words && /\s$/.test(part)) gap(); }
  }
  const crossed = (from: number, to: number) => { for (let i = from; i <= to; i++) if (edges.has(i)) return true; return false; };
  // A price of 12,000 drawn as "1" and "2,000" does not contain 2,000.
  const number = (left: string, right: string) => /[\p{N},.]/u.test(left) && digit.test(right);
  for (let at = text.indexOf(want); at >= 0; at = text.indexOf(want, at + 1)) {
    const end = at + want.length, first = want[0]!, last = want.at(-1)!;
    let l = at, r = end;
    // A minus sign or currency sign in front of an amount is not decoration.
    while (l > 0 && !crossed(l, at) && !letter.test(text[l - 1]!) && !wall.test(text[l - 1]!) && !(digit.test(first) && /[-+\p{Sc}]/u.test(text[l - 1]!))) l--;
    // A sentence only ends if a space follows the mark. The 5 in "1.5" does not start a sentence.
    // Neither does the 3 in the date "1. 3." or the Kim in "Dr. Kim".
    const head = text.slice(0, l), begun = ender.test(text[l - 1] ?? '') && text[l] === ' ' && !(head.endsWith('.') && (short.test(head) || (digit.test(first) && /\p{N}\.$/u.test(head))));
    // "<b>Kim</b><span>님을 내보냈습니다</span>" is one sentence, in whatever way its parts are drawn.
    const tied = edges.has(end) && ties(want, text.slice(end));
    const left = l === 0 || begun || (crossed(l, at) && !number(text[l - 1]!, first));
    while (r < text.length && /[.!?。~]/.test(text[r]!)) r++;
    // The 1 in "1. Choose a product" is a number in a list, not a sentence.
    const ended = r > end && (r === text.length || (text[r] === ' ' && !(text[end] === '.' && (digit.test(last) || short.test(text.slice(0, end + 1))))));
    while (r < text.length && !crossed(end, r) && trail.test(text[r]!)) r++;
    const right = r === text.length || ended || (crossed(end, r) && !number(last, text[r]!));
    if (left && right && !tied) return 'alone';
    if (tied) { found = 'word'; continue; }
    const before = text[at - 1] ?? ' ', after = text.slice(end);
    if (!letter.test(before) && !letter.test(after[0] ?? ' ') && !number(before, first) && !(digit.test(last) && /^[.,]\p{N}/u.test(after))) found = 'word';
  }
  return found;
}

const GAP = '[\\u0002\\s]*', MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?', DAY = '\\d{1,2}(?:st|nd|rd|th)?';
/** Whether the words stand on their own and are no part of a message: "<b>Milk</b> was saved" is a sentence about milk, and "<b>Milk</b> <small>just now</small>" is not. */
export function isOwn(raw: string, words: string): boolean {
  const flat = raw.toLowerCase(), want = low(words), at = flat.indexOf(want);
  return whereIn(raw, words) === 'alone' && (at < 0 || !letter.test(raw.slice(at + want.length).split(/[\u0001\n]/)[0]!.replace(/^\u0002/, '').replace(/\u0002[^\u0002]*(?:\u0002|$)/g, '')));
}
/** Dates, times, page numbers such as 1/3, and the numbers of a list. */
const CLOCK = new RegExp([
  `\\d{4}${GAP}[./-]${GAP}\\d{1,2}(?:${GAP}[./-]${GAP}\\d{1,2})?\\.?`, `\\d{1,2}${GAP}[./-]${GAP}\\d{1,2}${GAP}[./-]${GAP}\\d{2,4}\\.?`, `\\d{1,2}${GAP}:${GAP}\\d{2}(?:${GAP}:${GAP}\\d{2})?`, DATE(GAP),
  `\\b${MONTH}${GAP}${DAY}(?:,?${GAP}\\d{4})?`, `${DAY}${GAP}${MONTH}(?:,?${GAP}\\d{4})?`, `\\d+${GAP}/${GAP}\\d+`, `\\d+${GAP}of${GAP}\\d+`, `(?<=^|\\n)${GAP}\\d+[.)](?=[\\u0002\\s]+[^\\u0002\\s])`,
].map((r) => `(?<![\\p{L}\\p{N},.])(?:${r})(?![\\p{L}\\p{N}])`.replace('(?<![\\p{L}\\p{N},.])(?:(?<=', '(?:(?<=')).join('|'), 'giu');
/** Like whereIn, but a number on its own is not looked for in dates, times, page numbers and the numbers of a list. "3" would be found or not depending on the day. */
export const stands = (raw: string, words: string): 'alone' | 'word' | 'none' => whereIn(/^\p{N}+$/u.test(words.trim()) ? raw.replace(CLOCK, 'x') : raw, words);
/** The same for what is said about it. Words that are only there within a secret are not there for an AI tool. If they stand on their own, the step has told that already. */
export const known = (raw: string, told: string, words: string): 'alone' | 'word' | 'none' => { const how = stands(raw, words); return how === 'word' && told !== raw && stands(told, words) === 'none' ? 'none' : how; };

/** The lines on the screen. For a driver that does not split lines, the innermost elements with text count as lines. */
export function linesOf(snap: Snapshot): Line[] {
  const split = snap.nodes.filter((n) => n.line !== undefined);
  if (split.length) return split.map((node) => ({ node, raw: node.line! }));
  const own = snap.nodes.filter((n) => n.visible && n.text && !n.silent), outer = new Set(own.map((n) => n.parent));
  return own.filter((n) => !outer.has(n.id)).map((node) => ({ node, raw: node.text! }));
}

/** The same lines on a screen where some texts are hidden or left out. */
export function toldOf(lines: readonly Line[], told: Snapshot): string[] { const by = new Map(linesOf(told).map((l) => [l.node.id, l.raw])); return lines.map((l) => by.get(l.node.id) ?? ''); }

/** The lines that the elements are in. */
export function linesWith(snap: Snapshot, nodes: readonly UiNode[]): Line[] {
  const all = new Map(linesOf(snap).map((l) => [l.node.id, l])), up = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  return [...new Set(nodes.map((n) => { let id: string | undefined = n.id; while (id !== undefined && !all.has(id)) id = up.get(id); return id; }))].flatMap((id) => (id === undefined ? [] : all.get(id)!));
}

const keyOf = (raw: string) => lowOf(raw).replace(/\p{N}+/gu, '0');
/** Reads the screen as lines and records which windows each line is in. told: the same screen with the secrets hidden, for an AI tool. */
export function screenOf(snap: Snapshot, told = snap): Screen {
  const lines = linesOf(snap), raws = lines.map((l) => l.raw), key = new Map(lines.filter((l) => l.node.role !== 'button').map((l) => [l.node.id, keyOf(l.raw)])); // Buttons are common on other screens too.
  const open = new Map(snap.nodes.filter((n) => n.float).map((n) => [n.id, { id: n.id, kind: n.float, ...(n.name !== undefined && { name: n.name }), lines: [] as string[], covers: (n.covers ?? []).flatMap((c) => key.get(c) ?? []) }]));
  const screen = { raws, ...(told !== snap && { told: toldOf(lines, told) }), ...(lines.some((l) => l.node.spot !== undefined) && { spots: lines.map((l) => l.node.spot) }) };
  if (!open.size) return screen;
  const up = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  const within = lines.map(({ node, raw }) => {
    const all: Window[] = [];
    for (let id: string | undefined = node.id; id !== undefined; id = up.get(id)) { const w = open.get(id); if (w) { all.push(w); if (node.role !== 'button' && chunksOf(raw).length) w.lines.push(keyOf(raw)); } }
    return all;
  });
  return { ...screen, windows: [...open.values()], within };
}

/**
 * Whether a window that was open in then has closed as a whole in next. If only one line went away in a cart that slides in from the side, the window is still there.
 * Apps may draw a window anew, so a different element with some of the same lines, or a dialog with the same name, is the same window. In lists that position every row, rows look like they float too, so something that covers no other line does not count as a window.
 */
function shut(w: Window, then: Screen, next: Screen, words: string): boolean {
  if (!w.covers.length && w.kind === 'placed') return false;
  const rest = new Set(w.lines.filter((k) => !k.includes(low(words).replace(/\p{N}+/gu, '0')))), alike = (n: Window) => n.lines.some((k) => rest.has(k)) || (w.kind === 'dialog' && !!w.name && n.name === w.name), same = next.windows?.find((n) => n.id === w.id);
  // Some apps use one dialog over and over. If "Delete this?" has changed to "Could not delete", the first window has closed.
  if (same && (w.kind !== 'dialog' || alike(same))) return false;
  if (next.windows?.some((n) => !then.windows!.some((t) => t.id === n.id) && alike(n))) return false;
  if (w.kind === 'dialog') return true;
  // Leaving a screen with a fixed header changes everything else too. If only a window closed, the rest stays the same. A question on top of it closes together with it.
  const open = new Set(next.windows?.map((n) => n.id)), now = new Set(next.raws.map(keyOf)), closed = (o: Window) => !open.has(o.id) && (o.kind === 'dialog' || !o.lines.some((k) => now.has(k)));
  if (!stays(then.raws.filter((_, i) => !then.within?.[i]!.some((o) => o === w || closed(o))), next.raws)) return false;
  // For positioned elements, a line they covered has to come into view. A question fixed in a corner may not have covered anything.
  return w.kind === 'fixed' || next.raws.some((raw) => { const k = keyOf(raw); return w.covers.includes(k) && !next.windows?.some((n) => n.covers.includes(k)); });
}

/** Counts the lines with the words. With next, lines in windows that closed as a whole on the way to next are left out: a window closing does not mean that a line was removed. */
export function count(screen: Screen, words: string, next?: Screen): Count {
  const all = { alone: new Map<string, number>(), word: new Map<string, number>() }, closed = new Map<Window, boolean>();
  const isShut = (w: Window) => { let r = closed.get(w); if (r === undefined) closed.set(w, r = shut(w, screen, next!, words)); return r; };
  screen.raws.forEach((raw, i) => {
    const how = known(raw, screen.told?.[i] ?? raw, words);
    if (how === 'none' || (next && screen.within?.[i]!.some(isShut))) return;
    const k = keyOf(raw);
    all[how].set(k, (all[how].get(k) ?? 0) + 1);
  });
  return all;
}

/** How the lines with the words have changed during this run. */
export interface Past {
  /** The screens right before each action. The last one is the screen now. */
  all: readonly Count[];
  /** Whether lines with the words went away between screen i and the next one. Lines in windows that closed as a whole do not count. */
  lost: readonly { alone: boolean; word: boolean }[];
  /** Whether a line other than this one went away between screen i and the next one while the rest of the screen stayed. */
  other: (i: number, key: string) => boolean;
  /** Whether a line where the words stood on their own has gone away since screen i. */
  since: (i: number) => boolean;
  /** Whether the words ever stood on their own on an earlier screen, leaving out windows that closed as a whole. */
  was: boolean;
  /** Whether they ever stood on their own, closed windows included. */
  seen: boolean;
  /** Whether a window with the words closed as a whole after the last action. */
  shut: boolean;
}
export function pastOf(screens: readonly Screen[], words: string, counted: (s: Screen, next?: Screen) => Count = (s, next) => count(s, words, next)): Past {
  const all = screens.map((s) => counted(s)), left = screens.slice(0, -1).map((s, i) => (s.windows ? counted(s, screens[i + 1]) : all[i]!));
  const less = (then: Tally, next: Tally) => [...then].filter(([k, n]) => n > times(next, k)).map(([k]) => k);
  /**
   * Details or a question such as "Delete this?" may take the place of the list. When the list is back, look at the last earlier screen that had the rest of what is shown now: that is the list from before.
   * Without it, a row that was really removed would look like one that only went away with the window, or like one that was never there.
   */
  const under = (i: number): Count => {
    const hidden = !total(all[i]!);
    if (!hidden && total(left[i]!) === total(all[i]!)) return left[i]!;
    for (let j = i - 1; j >= 0; j--) if (total(all[j]!) && stays(screens[j]!.raws, screens[i + 1]!.raws, words) && !(hidden && stays(screens[j]!.raws, screens[i]!.raws, words) && !passing(screens[j]!.raws, screens[i]!.raws, screens[i + 1]!.raws, words))) return screens[j]!.windows ? counted(screens[j]!, screens[i + 1]) : all[j]!;
    return left[i]!;
  };
  return { all, lost: left.map((c, i) => {
    const from = [c, under(i)], next = all[i + 1]!;
    return { alone: from.some((b) => less(b.alone, next.alone).length), word: from.some((b) => less(b.word, next.word).length) };
  }), other: (i, key) => {
    // The buttons of a line go away with it, so a few more lines may be gone.
    const next = all[i + 1]!, { kept, lost } = compare(screens[i]!.raws, screens[i + 1]!.raws, words), list = times(all[i]!.word, key) ? -1 : all.slice(0, i).findLastIndex((c) => times(c.word, key) > 0);
    // We only came back from another page, such as "Thank you for your order", to a list that still has all of its lines. The menu of the app is on both, so more may have stayed than gone.
    if (list >= 0 && times(next.word, key) && compare(screens[list]!.raws, screens[i + 1]!.raws, words).lost < lost && !less(all[list]!.alone, next.alone).length && !less(all[list]!.word, next.word).length) return false;
    return kept > lost && [left[i]!, under(i)].some((b) => [...less(b.alone, next.alone), ...less(b.word, next.word)].some((k) => k !== key));
  }, since: (i) => less((screens[i]!.windows ? counted(screens[i]!, screens.at(-1)) : all[i]!).alone, all.at(-1)!.alone).length > 0, was: left.some((c) => c.alone.size > 0), seen: all.slice(0, -1).some((c) => c.alone.size > 0), shut: left.length > 0 && total(left.at(-1)!) < total(all[left.length - 1]!) };
}

/**
 * Whether the rest of the screen stayed the same between then and now. This tells a message that came or went from a move to another screen or a page that went blank.
 * Other lines may change along with a message, so a few are allowed. Lines that differ only in their numbers are the same line.
 */
export function stays(then: readonly string[], now: readonly string[], words?: string): boolean {
  const { kept, lost } = compare(then, now, words);
  return kept > 0 && lost <= Math.max(1, (kept + lost) * 0.2);
}
/** Whether more than half of what was there is gone, so that this is another screen. */
export const turned = (then: readonly string[], now: readonly string[]): boolean => { const { kept, lost } = compare(then, now); return lost > kept; };
/** The lines that are on this screen and were not there before. */
export const newsIn = (then: readonly string[], now: readonly string[]): string[] => { const had = new Set(bare(then).map(keyOf)); return bare(now).filter((raw) => !had.has(keyOf(raw))); };
function compare(then: readonly string[], now: readonly string[], words?: string): { kept: number; lost: number } {
  const have = new Map<string, number>(), rest = bare(then).filter((raw) => words === undefined || whereIn(raw, words) !== 'alone');
  for (const raw of bare(now)) { const k = keyOf(raw); have.set(k, (have.get(k) ?? 0) + 1); }
  const kept = rest.filter((raw) => { const k = keyOf(raw), n = have.get(k) ?? 0; have.set(k, n - 1); return n > 0; }).length;
  return { kept, lost: rest.length - kept };
}
/**
 * Whether a question took the place of a list with a single row, where little else changes: everything that came up on this screen is gone again on the next one, a button among it, and something else is there instead, such as "Your cart is empty".
 * If only a line with the words comes up instead, this screen may have been a message about a row that was already gone.
 */
function passing(then: readonly string[], here: readonly string[], next: readonly string[], words: string): boolean {
  const had = new Set(then.map(keyOf)), now = new Set(here.map(keyOf)), still = new Set(next.map(keyOf)), came = here.filter((raw) => !had.has(keyOf(raw)));
  const buttons = new Set(next.flatMap((raw) => [...raw.matchAll(/\u0001([^\u0004]*)\u0004/g)].map((m) => keyOf(m[1]!))));
  return came.some((raw) => raw.includes('\u0001')) && !came.some((raw) => still.has(keyOf(raw))) && next.some((raw) => !now.has(keyOf(raw)) && !buttons.has(keyOf(raw)) && whereIn(raw, words) === 'none');
}
/** The text of a line without that of the buttons in it. */
export const besides = (raw: string): string => textOf(raw.replace(/\u0001[^\u0004]*\u0004/g, '\n'));
/** The lines without the text of the buttons in them. A button has a line of its own, so otherwise one changed button would count as two changed lines. */
const bare = (raws: readonly string[]): string[] => raws.map((raw) => raw.replace(/\u0001[^\u0004]*\u0004/g, '\n')).filter((raw) => lowOf(raw));
/** Whether two screens have the same lines. */
export const sameScreen = (a: readonly string[], b: readonly string[]): boolean => compare(a, b).lost === 0 && compare(b, a).lost === 0;

/** The text of a button that closes something. */
const CROSS = /^[^\p{L}\p{N}]*[xX]?[^\p{L}\p{N}]*$/u;

/** For each line, the elements around it, from the inside out. */
function around(snap: Snapshot, lines: readonly Line[]): string[][] {
  const up = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  return lines.map(({ node }) => { const all: string[] = []; for (let id: string | undefined = node.id; id !== undefined; id = up.get(id)) all.push(id); return all; });
}
/** How a checked text came up. message: above the page, or marked by the app as a message. row: added to a list that had rows already. part: added to the page together with other new lines. line: anything else. */
export type Came = 'message' | 'row' | 'part' | 'line';
/**
 * How the checked elements (nodes) came up on a screen that had the lines of then before, and the lines that came up in one box with them: "Added", the product, its price and "View cart".
 * The box is the largest one around them without any line of then. A message goes away as a whole. A row or a part that was added to the page has to stay, such as a comment that was just posted.
 */
export function cameWith(snap: Snapshot, nodes: readonly UiNode[], then: readonly string[]): { lines: string[]; as: Came; /** It is one of a list, or the first one, whatever else has changed with it. */ listed: boolean; /** How many pictures there are outside of the box. */ pictures: number; /** The ids of everything around the elements, themselves included. */ within: string[] } {
  const lines = linesOf(snap), outer = around(snap, lines), own = around(snap, nodes.map((node) => ({ node, raw: '' }))), had = new Map<string, number>(), same = new Map<string, number[]>();
  for (const t of bare(then)) had.set(keyOf(t), (had.get(keyOf(t)) ?? 0) + 1);
  lines.forEach((l, i) => { for (const t of bare([l.raw])) same.set(keyOf(t), [...(same.get(keyOf(t)) ?? []), i]); });
  // The name of the product is in the list and now in the message too. The one farthest from the message is the old one.
  const far = (i: number) => Math.min(...own.map((ids) => ids.findIndex((id) => outer[i]!.includes(id))));
  const old = new Set([...same].flatMap(([k, all]) => all.toSorted((a, b) => far(b) - far(a)).slice(0, had.get(k) ?? 0).flatMap((i) => outer[i]!)));
  const all = new Map(snap.nodes.map((n) => [n.id, n]));
  /** Whether an element of the same kind right next to it was there before. */
  const joins = (id: string, kind: (n: UiNode) => boolean) => { const { parent } = all.get(id)!; return kind(all.get(id)!) && snap.nodes.some((n) => n.parent === parent && n.id !== id && old.has(n.id) && kind(n)); };
  const inside = Map.groupBy(snap.nodes, (n) => n.parent), roles = (id: string) => String((inside.get(id) ?? []).map((n) => n.role));
  /** The row of a table is only a box of cells, and so are the rows of many lists. Then a row right next to it has the same cells. A picture and one text are no cells: a message often looks like the boxes around it. */
  const cells = (id: string) => (inside.get(id) ?? []).filter((n) => n.text && n.role !== 'image').length > 1 && joins(id, (n) => roles(n.id) === roles(id));
  /** The app says that it is a row, puts it into a list, or gives it the same classes as the box next to it. A row may have one text only, and so may a message, so there have to be two of the same kind before that counts as a list. */
  const listed = (n: UiNode) => ROW.has(n.role) || n.row === true || all.get(n.parent ?? '')?.role === 'list', twins = (id: string) => { const { parent, kind } = all.get(id)!; return kind?.includes(' ') ? (inside.get(parent) ?? []).filter((n) => n.id !== id && old.has(n.id) && n.kind === kind).length : 0; };
  /** Whether it floats above something else. Lists that position every row look like they float too, and so does an app that is drawn in one box as large as the screen. */
  const floating = (id: string) => all.get(id)!.float !== undefined && !joins(id, (n) => n.float === 'placed') && outer.some((ids) => !ids.includes(id));
  /** The largest new box around it that is a message, or that came up inside a window or next to other messages. */
  const message = (ids: string[]) => ids.findLast((id) => !old.has(id) && (all.get(id)!.live || floating(id))) ?? (ids.some(floating) ? ids.findLast((id) => !old.has(id)) : undefined);
  const messages = own.flatMap((ids) => message(ids) ?? []), floats = own.length > 0 && messages.length === own.length, boxes = new Set(floats ? messages : own.flatMap((ids) => ids.findLast((id) => !old.has(id)) ?? []));
  const box = lines.filter((_, i) => outer[i]!.some((id) => boxes.has(id))).map((l) => l.raw);
  // "Milk deleted [Undo]" takes the place of a row and goes away after a while. A comment or a cart is added, and what was there stays.
  const added = compare(then, lines.map((l) => l.raw)).lost === 0;
  return { lines: box, as: floats ? 'message' : added && [...boxes].some((id) => joins(id, listed) || cells(id) || twins(id) > 1) ? 'row' : added && newsIn(then, box).filter((raw) => !CROSS.test(raw)).length > 1 ? 'part' : 'line',
    listed: !floats && (own.some((ids) => ids.slice(0, ids.findLastIndex((id) => boxes.has(id)) + 1).some((id) => listed(all.get(id)!))) || [...boxes].some((id) => cells(id) || twins(id) > 0)),
    pictures: picturesIn(snap, boxes), within: own.flat() };
}
/** Whether a list around something may still have it out of view. within: the ids of what was around it. */
export const mayRoll = (snap: Snapshot, within: readonly string[] = []): boolean => snap.nodes.some((n) => n.more && within.includes(n.id));
/** How many pictures can be seen, apart from those in the boxes. */
export function picturesIn(snap: Snapshot, boxes: ReadonlySet<string> = new Set()): number {
  const up = new Map(snap.nodes.map((n) => [n.id, n.parent])), within = (id: string | undefined): boolean => id !== undefined && (boxes.has(id) || within(up.get(id)));
  return snap.nodes.filter((n) => n.role === 'image' && n.visible && !within(n.id)).length;
}
/**
 * What has changed since a box went away. all: the lines that were there. rest: the same without those in the box. then: the lines from before the box came up. ticks: whether a line has a time that goes on by itself.
 * news: something has come up that was not there before, so the app has moved on. What is left of the box is no news. same: the screen is what it was before the box came up.
 */
export function without(all: readonly string[], rest: readonly string[], then: readonly string[], now: readonly string[], ticks: (text: string) => boolean): { news: boolean; same: boolean } {
  const plainOf = (raws: readonly string[]) => raws.map(textOf).filter(Boolean), minus = (a: readonly string[], b: readonly string[]) => { const left = [...b]; return a.filter((t) => { const i = left.indexOf(t); if (i >= 0) left.splice(i, 1); return i < 0; }); };
  const [old, before, here] = [plainOf(rest), new Set(plainOf(then)), plainOf(now)], gone = minus(old, here), fresh = minus(here, plainOf(all)), left = minus(here, old).some((t) => !before.has(t) && !fresh.includes(t));
  // "3 comments" has become "2 comments" again. A number that was not there before the tap is news.
  const goesOn = (t: string, others: readonly string[]) => ticks(t) && others.some((o) => sameLine(o, t)), news = fresh.some((t) => !before.has(t) && !goesOn(t, gone));
  return { news, same: !news && !left && gone.every((t) => !before.has(t) || goesOn(t, fresh)) };
}
/** Whether the checked elements (nodes) are in a row of a list or a table. */
export function inRow(snap: Snapshot, nodes: readonly UiNode[]): boolean {
  const all = new Map(snap.nodes.map((n) => [n.id, n])), inside = Map.groupBy(snap.nodes, (n) => n.parent), cells = (id: string) => (inside.get(id) ?? []).map((n) => n.role);
  return around(snap, nodes.map((node) => ({ node, raw: '' }))).some((ids) => {
    const row = ids.find((id) => cells(id).length > 1);
    return ids.some((id) => ROW.has(all.get(id)!.role)) || (row !== undefined && (inside.get(all.get(row)!.parent) ?? []).some((n) => n.id !== row && String(cells(n.id)) === String(cells(row))));
  });
}
/** The lines of the dialogs that the checked elements (nodes) are in. A dialog that says "Saved" closes after a while, and everything in it goes away. */
export function inDialog(snap: Snapshot, nodes: readonly UiNode[]): string[] {
  const lines = linesOf(snap), outer = around(snap, lines), dialogs = new Set(snap.nodes.filter((n) => n.float === 'dialog').map((n) => n.id));
  const own = new Set(around(snap, nodes.map((node) => ({ node, raw: '' }))).flatMap((ids) => ids.findLast((id) => dialogs.has(id)) ?? []));
  return own.size ? lines.filter((_, i) => outer[i]!.some((id) => own.has(id))).map((l) => l.raw) : [];
}
/**
 * Whether a checked message (nodes) came up on a screen that is still the same, although other parts of it changed too, such as the recommended products.
 * On another screen, a new line is among other new lines. A message is at least as close to a line that was there before, and at least half of those are still there.
 */
export function cameUp(snap: Snapshot, nodes: readonly UiNode[], then: readonly string[]): boolean {
  const lines = linesOf(snap), { kept, lost } = compare(then, lines.map((l) => l.raw));
  if (!nodes.length || !kept || lost > kept || nodes.some((n) => n.role === 'heading')) return false;
  const outer = around(snap, lines), had = new Set(bare(then).map(keyOf));
  return around(snap, nodes.map((node) => ({ node, raw: '' }))).every((ids) => {
    const near = (old: boolean) => Math.min(...lines.flatMap(({ raw }, i) => (outer[i]!.includes(ids[0]!) || !bare([raw]).length || had.has(keyOf(bare([raw])[0]!)) !== old ? [] : [ids.findIndex((id) => outer[i]!.includes(id))])));
    return near(true) <= near(false);
  });
}

/** Whether two lines are the same. Lines that differ only in their numbers are the same line. */
export const sameLine = (a: string, b: string): boolean => keyOf(a) === keyOf(b);

/** A word of a time as apps write it out: "just now", "3 minutes ago", "14:05". The Korean, Chinese and Japanese ones mean: just now, today, yesterday, a moment, some, in the morning, in the afternoon, ago, and the units from seconds to years. */
const TIME = /^(?:\d[\d:.,/-]*(?:am|pm|s|m|h|d|(?:\ucd08|\ubd84|\uc2dc|\uc2dc\uac04|\uc77c|\uc8fc|\uac1c\uc6d4|\uc6d4|\ub144)(?:\uc804|\uc804\uc5d0)?)?|just|now|an?|few|about|less|than|at|ago|moments?|today|yesterday|am|pm|(?:sec|second|min|minute|hour|day|week|month|year)s?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\ubc29\uae08|\uc9c0\uae08|\ub9c9|\uc870\uae08|\uc7a0\uc2dc|\uba87|\uc624\ub298|\uc5b4\uc81c|\uc624\uc804|\uc624\ud6c4|\uc804|\uc804\uc5d0|\ucd08|\ubd84|\uc2dc\uac04|\uc77c|[\d:\u5e74\u6708\u65e5\u5929\u65f6\u6642\u5c0f\u5206\u79d2\u70b9\u9ede\u949f\u9418\u9593\u95f4\u524d\u521a\u525b\u624d\u4eca\u6628\u4e0a\u4e0b\u5348\u5468\u9031\u500b\u4e2a\u6570\u6578\u51e0\u5e7e\u305f\u3063\u305f]+)$/iu;
/** Whether two lines say the same but for the time in them, and it is still a time: "Last saved: just now" and "Last saved: 2 minutes ago". "Last saved: error" does not count. */
export function otherTime(a: string, b: string): boolean {
  const [x, y] = [a, b].map((raw) => chunksOf(raw).join(' ').split(' ')) as [string[], string[]], most = Math.min(x.length, y.length);
  let head = 0, tail = 0;
  while (head < most && x[head] === y[head]) head++;
  while (tail < most - head && x.at(-1 - tail) === y.at(-1 - tail)) tail++;
  return [x, y].every((all) => { const own = all.slice(head, all.length - tail); return own.length > 0 && own.every((w) => w.length < 30 && TIME.test(w.replace(/^[(\[]+|[)\].,]+$/g, ''))); });
}

const times = (t: Tally | undefined, key: string) => t?.get(key) ?? 0;
const total = ({ alone, word }: Count) => [...alone.values(), ...word.values()].reduce((a, b) => a + b, 0);

/**
 * Whether a line where the words stand on their own is allowed to stay.
 * here: it is shown. rest: another line with the words is gone, so this one may have been there all along or may be a new message. whole means that the line has an element with nothing but the words. said: the rest of the line says what was done to it.
 */
export function judge({ all, lost, since }: Past, line: { raw: string; whole: boolean; said?: boolean }): { left: 'here' | 'rest'; /** The line appeared after the last action. */ fresh: boolean } {
  const key = keyOf(line.raw), past = all.slice(0, -1), now = times(all.at(-1)!.alone, key), last = lost.at(-1), fresh = !times(past.at(-1)?.alone, key);
  // It was there before the lines with the words increased in this run, and has not decreased since.
  const older = past.slice(0, -1).some((c, i) => total(all[i + 1]!) > total(c) && past.slice(i).every((q) => times(q.alone, key) >= now));
  // It was there when an earlier line went away, and has stayed as it was.
  const stayed = lost.some(({ alone }, i) => alone && times(all[i]!.alone, key) > 0 && times(all[i + 1]!.alone, key) > 0);
  // It has come back with a list that a page such as "Delete this?" had replaced. Leaving that page does not remove anything, so compare with the list from before.
  const back = fresh ? past.findLastIndex((c) => times(c.alone, key) > 0) : -1;
  if (back >= 0 && !since(back)) return { left: 'here', fresh };
  // If the only thing that went away is a line in one piece, such as "Apple $3.00", accept only new lines and lines that were always there. What went away may have been an earlier message.
  const spared = last?.alone || (last?.word && (fresh || older)) || stayed;
  return { left: (line.whole && !older && !(line.said && fresh && last?.alone)) || !spared ? 'here' : 'rest', fresh };
}

/**
 * For a line that only has the words inside a longer text: is it a message that came up as a line with the words went away ("Apple was removed"), or a line that stayed as it was even then?
 * Only if the words stood on their own before. If no line went away, nothing has happened, and if a line seen before has come back, it is not a message.
 * It may also be on a screen opened later ("Apple juice, on sale"). Then another line has to have gone away since it was last seen.
 */
export function aftermath({ all, lost, was, other }: Past, raw: string): boolean {
  const key = keyOf(raw), last = lost.at(-1), had = (i: number) => times(all[i]!.word, key) > 0, seen = all.slice(0, -1).findLastIndex((_, i) => had(i));
  return was && ((!!(last?.alone || last?.word) && !all.slice(0, -1).some((_, i) => had(i))) || lost.some((l, i) => ((l.alone || l.word) && had(i) && had(i + 1)) || (i >= seen && (l.alone || l.word) && other(i, key))));
}
/** Whether it is a line that appeared after the last action and only has the words inside a longer text. */
export const added = ({ all }: Past, raw: string): boolean => all.length > 1 && !times(all.at(-2)!.word, keyOf(raw)) && !times(all.at(-2)!.alone, keyOf(raw));

/**
 * Whether a new line has come up in the very place of a line with the words that went away: "Apple (deleting…)" for "Apple". The app may be stuck, or it may have changed the text on purpose.
 * before: the screen right before the last action.
 */
export const tookPlace = (before: Screen, line: Line, words: string): boolean => line.node.spot !== undefined && before.raws.some((raw, i) => before.spots?.[i] === line.node.spot && known(raw, before.told?.[i] ?? raw, words) !== 'none' && !sameLine(raw, line.raw));

/**
 * Whether other text has taken the place of the checked message (nodes) that went away. If "Added to cart" turned into "Could not add", the message did not go away by itself.
 * Only the box right around it counts as the same place, and not if that box is the whole screen. raws holds the lines on the screen when it was checked.
 */
export function replaced(nodes: readonly UiNode[], raws: readonly string[], now: Snapshot): boolean {
  const had = new Set(raws.map(keyOf)), up = new Map(now.nodes.map((n) => [n.id, n.parent])), lines = linesOf(now);
  // Only the number changed: "1 item added" became "2 items added".
  if (nodes.some((n) => n.text && lines.some((l) => keyOf(l.raw) === keyOf(n.text!)))) return true;
  const spots = new Set(nodes.flatMap((n) => [n.id, ...(n.parent !== undefined && up.get(n.parent) !== undefined ? [n.parent] : [])]));
  return lines.some((l) => letter.test(l.raw) && !had.has(keyOf(l.raw)) && (spots.has(l.node.id) || (l.node.parent !== undefined && spots.has(l.node.parent))));
}

/** The rest of a message after the name says that it was taken away: "was removed", "deleted", "is no longer in your cart". Not "could not be removed", "is still here" or "removed? Something went wrong". */
const REMOVED = /^\s+(?:(?:(?:was|were|is|are|(?:has|have|had)(?:\s+been)?)\s+)?(?:(?:now|just|successfully|permanently)\s+)?(?:removed|deleted|cleared|archived|dismissed|discarded|cancell?ed|moved|taken|hidden|closed|left|gone)|(?:is|are)\s+no\s+longer)(?!\p{L})/iu, NOT_REMOVED = /\b(?:not|fail\w*|errors?|wrong|still|again|unable|cannot)\b|n['’]t\b|\?/i;
const REFUSED = /\b(?:(?:could|can|did|was|were)(?:\s+not|n['’]t)|cannot|unable\s+to|failed\s+to)\s+(?:be\s+)?(?:sav|updat|chang|appl|send|sent|submit|connect)\p{L}*|\b(?:saving|save|update|change|request|connection)\s+failed\b/iu;
/** Whether a message says that the app could not save: "저장하지 못했습니다", "Could not save. Try again?". Not a question of a survey such as "Were you unable to change your plans?". */
export const saysRefused = (text: string): boolean => (withoutNone(text.replace(NONE, ' ')).match(/[^.!?。\n]+[.!?。]?/gu) ?? []).some((s) => !s.endsWith('?') && (REFUSED.test(s) || saysFailed(s)));
/** Whether a message says that the app is saving or has saved: "저장 중", "모두 저장됨", "Saved". Not "Not saved" or "Not connected". */
export const saysDoing = (text: string): boolean => !saysRefused(text) && !/\b(?:not|never|nothing|no\s+longer)\b|n['’]t\b/i.test(text) && (/\b(?:sav(?:ing|ed)|updat(?:ing|ed)|appl(?:ying|ied)|sending|sent|submitted|(?:re)?connected)\b/i.test(text) || saysAtIt(text));
/** What can never be changed, or not at some time. What cannot be saved is no rule, whenever it is: "You cannot save while you are offline". */
const NEVER = /\bcan(?:not|\s+not|n['’]t)\s+(?:be\s+)?(?:chang|updat)/i, WHEN = /\b(?:after|once|while|until|later|if|when)\b|\bbe\s+(?:chang|updat)ed\b(?!\s+(?:right\s+now|now|at\s+th|currently))/i;
/** Whether a message only tells such a rule: "제출하면 수정할 수 없습니다", "It cannot be changed after you order". It is no error, and apps ask it before they go on. */
export const saysRule = (text: string): boolean => (text.match(/[^.!?。\n]+[.!?。]?/gu) ?? []).every((s) => !(REFUSED.test(s) || saysFailed(s)) || NEVER.test(s) && WHEN.test(s) || saysNever(s));
/** Whether an app asks if the user wants to go on without saving: "Your changes were not saved. Leave anyway?". Nothing went wrong then, unless it says that it could not save. */
export const saysLeave = (text: string): boolean => (/\b(?:leave|discard|exit|quit|close|without\s+saving)\b[^.!?]{0,80}\?/i.test(text) || asksToLeave(text)) && !/\b(?:could|can|did)(?:\s+not|n['’]t)|\bcannot|\bunable|\bfailed/i.test(text) && !saysWrong(text);
/** The Japanese and Chinese words mean: error, failed, cannot. */
const TROUBLE = /\b(?:errors?|fail(?:ed|ure|s)?|unable|cannot|invalid|den(?:y|ied)|declined|rejected|refused|wrong)\b|\b(?:could|can|did|was|were)(?:\s+not\b|n['’]t\b)|\u30a8\u30e9\u30fc|\u5931\u6557|\u3067\u304d\u307e\u305b\u3093|\u9519\u8bef|\u932f\u8aa4|\u5931\u8d25|\u5931\u6557|\u65e0\u6cd5|\u7121\u6cd5/iu;
/** Whether a message tells about something that went wrong, whatever it was. */
export const saysTrouble = (text: string): boolean => { const rest = withoutNone(text.replace(NONE, ' ')); return TROUBLE.test(rest) || saysWrong(rest) || saysRefused(rest); };
/** A report such as "10 sent, 0 failed" says that nothing went wrong. */
const NONE = /(?<![\d.,])(?:0|no)\s{1,3}(?:errors?|failures?|failed)\b|\b(?:errors?|failures?|failed)\s{0,3}[:=]?\s{0,3}0(?![\d.,]*\d|\p{L}|\s{0,3}(?:s|sec|min|hour|day)[a-z]*\b)/giu;
const saysRemoved = (rest: string): boolean => (REMOVED.test(rest) && !NOT_REMOVED.test(rest)) || (/^\s/.test(rest) && saysDone(rest));
/**
 * Finds the element in a line that has the words. whole means that the element has nothing but the words. A sentence such as "<b>Apple</b> was removed",
 * where only the name is bold or a link, is treated just like one without the bold. If the rest is wrapped too, said is set for a sentence that says what was done. In Korean, the rest of the sentence is often wrapped too: "<b>Kim</b><span>님을 내보냈습니다</span>".
 */
export function holder(snap: Snapshot, line: Line, words: string): { node: UiNode; whole: boolean; said?: boolean } {
  const { node } = line, want = low(words), all = new Map(snap.nodes.map((n) => [n.id, n]));
  const inside = snap.nodes.flatMap((n) => {
    if (n === node || !n.visible || n.line !== undefined || !n.text || !low(n.text).includes(want)) return [];
    let prose = false, up: UiNode | undefined = n.parent === undefined ? undefined : all.get(n.parent);
    for (; up && up !== node && up.line === undefined; up = up.parent === undefined ? undefined : all.get(up.parent)) prose ||= up.prose === true;
    return up === node ? [{ n, prose: prose || node.prose === true }] : [];
  });
  const flat = line.raw.toLowerCase(), at = flat.indexOf(want), tied = at >= 0 && ENDING.test(flat.slice(at + want.length));
  const whole = !tied && inside.findLast(({ n, prose }) => !prose && (reads(n.text, words) || reads(n.written?.text, words)));
  const rest = at < 0 ? '' : line.raw.slice(at + want.length).split(/[\u0001\n]/)[0]!.replace(/\u0002/g, '');
  if (whole) return { node: whole.n, whole: true, said: saysRemoved(rest) };
  if (reads(textOf(line.raw), words) && !line.raw.includes('\u0001')) return { node, whole: true };
  return { node: inside.length === 1 ? inside[0]!.n : node, whole: false };
}
