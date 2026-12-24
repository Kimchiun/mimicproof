import { plain, reads } from './alike.ts';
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
  /** Windows, menus and messages that float above the rest. Missing if there are none. */
  windows?: readonly Window[];
  /** For each line, the windows it is in. */
  within?: readonly (readonly Window[])[];
}
export interface Window { id: string; kind: UiNode['float']; /** The lines inside. Buttons are left out, since every window has them. */ lines: readonly string[]; /** The lines it covers. */ covers: readonly string[] }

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
const known = new Map<string, string>();
const lowOf = (raw: string): string => {
  let t = known.get(raw);
  if (t === undefined) { if (known.size > 20_000) known.clear(); known.set(raw, t = low(textOf(raw))); }
  return t;
};
/** The pieces between buttons, fields and line breaks. "Visible" also holds if it equals one whole piece. */
export const chunksOf = (raw: string): string[] => raw.replace(/\u0001[^\u0004]*\u0004/g, '\n').split('\n').map((s) => plain(s.replace(/\u0002/g, ''))).filter(Boolean);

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
    const left = l === 0 || begun || (crossed(l, at) && !number(text[l - 1]!, first));
    while (r < text.length && /[.!?。~]/.test(text[r]!)) r++;
    // The 1 in "1. Choose a product" is a number in a list, not a sentence.
    const ended = r > end && (r === text.length || (text[r] === ' ' && !(text[end] === '.' && (digit.test(last) || short.test(text.slice(0, end + 1))))));
    while (r < text.length && !crossed(end, r) && trail.test(text[r]!)) r++;
    const right = r === text.length || ended || (crossed(end, r) && !number(last, text[r]!));
    if (left && right) return 'alone';
    const before = text[at - 1] ?? ' ', after = text.slice(end);
    if (!letter.test(before) && !letter.test(after[0] ?? ' ') && !number(before, first) && !(digit.test(last) && /^[.,]\p{N}/u.test(after))) found = 'word';
  }
  return found;
}

/** The lines on the screen. For a driver that does not split lines, the innermost elements with text count as lines. */
export function linesOf(snap: Snapshot): Line[] {
  const split = snap.nodes.filter((n) => n.line !== undefined);
  if (split.length) return split.map((node) => ({ node, raw: node.line! }));
  const own = snap.nodes.filter((n) => n.visible && n.text && !n.silent), outer = new Set(own.map((n) => n.parent));
  return own.filter((n) => !outer.has(n.id)).map((node) => ({ node, raw: node.text! }));
}

const keyOf = (raw: string) => lowOf(raw).replace(/\p{N}+/gu, '0');
/** Reads the screen as lines and records which windows each line is in. */
export function screenOf(snap: Snapshot): Screen {
  const lines = linesOf(snap), raws = lines.map((l) => l.raw), key = new Map(lines.filter((l) => l.node.role !== 'button').map((l) => [l.node.id, keyOf(l.raw)])); // Buttons are common on other screens too.
  const open = new Map(snap.nodes.filter((n) => n.float).map((n) => [n.id, { id: n.id, kind: n.float, lines: [] as string[], covers: (n.covers ?? []).flatMap((c) => key.get(c) ?? []) }]));
  if (!open.size) return { raws };
  const up = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  const within = lines.map(({ node, raw }) => {
    const all: Window[] = [];
    for (let id: string | undefined = node.id; id !== undefined; id = up.get(id)) { const w = open.get(id); if (w) { all.push(w); if (node.role !== 'button' && chunksOf(raw).length) w.lines.push(keyOf(raw)); } }
    return all;
  });
  return { raws, windows: [...open.values()], within };
}

/**
 * Whether a window that was open in then has closed as a whole in next. If only one line went away in a cart that slides in from the side, the window is still there.
 * Apps may draw a window anew, so a different element with some of the same lines is the same window. In lists that position every row, rows look like they float too, so something that covers no other line does not count as a window.
 */
function shut(w: Window, then: Screen, next: Screen, words: string): boolean {
  if (!w.covers.length && w.kind === 'placed') return false;
  const rest = new Set(w.lines.filter((k) => !k.includes(low(words).replace(/\p{N}+/gu, '0')))), alike = (n: Window) => n.lines.some((k) => rest.has(k)), same = next.windows?.find((n) => n.id === w.id);
  // Some apps use one dialog over and over. If "Delete this?" has changed to "Could not delete", the first window has closed.
  if (same && (w.kind !== 'dialog' || alike(same))) return false;
  if (next.windows?.some((n) => !then.windows!.some((t) => t.id === n.id) && alike(n))) return false;
  if (w.kind === 'dialog') return true;
  // Leaving a screen with a fixed header changes everything else too. If only a window closed, the rest stays the same.
  if (!stays(then.raws.filter((_, i) => !then.within?.[i]!.includes(w)), next.raws)) return false;
  // For positioned elements, a line they covered has to come into view. A question fixed in a corner may not have covered anything.
  return w.kind === 'fixed' || next.raws.some((raw) => { const k = keyOf(raw); return w.covers.includes(k) && !next.windows?.some((n) => n.covers.includes(k)); });
}

/** Counts the lines with the words. With next, lines in windows that closed as a whole on the way to next are left out: a window closing does not mean that a line was removed. */
export function count(screen: Screen, words: string, next?: Screen): Count {
  const all = { alone: new Map<string, number>(), word: new Map<string, number>() }, closed = new Map<Window, boolean>();
  const isShut = (w: Window) => { let r = closed.get(w); if (r === undefined) closed.set(w, r = shut(w, screen, next!, words)); return r; };
  screen.raws.forEach((raw, i) => {
    const how = whereIn(raw, words);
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
  /** Whether the words ever stood on their own on an earlier screen, leaving out windows that closed as a whole. */
  was: boolean;
  /** Whether they ever stood on their own, closed windows included. */
  seen: boolean;
  /** Whether a window with the words closed as a whole after the last action. */
  shut: boolean;
}
export function pastOf(screens: readonly Screen[], words: string, counted: (s: Screen, next?: Screen) => Count = (s, next) => count(s, words, next)): Past {
  const all = screens.map((s) => counted(s)), left = screens.slice(0, -1).map((s, i) => (s.windows ? counted(s, screens[i + 1]) : all[i]!));
  const fewer = (then: Tally, next: Tally) => [...then].some(([k, n]) => n > times(next, k));
  return { all, lost: left.map((c, i) => ({ alone: fewer(c.alone, all[i + 1]!.alone), word: fewer(c.word, all[i + 1]!.word) })), was: left.some((c) => c.alone.size > 0), seen: all.slice(0, -1).some((c) => c.alone.size > 0), shut: left.length > 0 && total(left.at(-1)!) < total(all[left.length - 1]!) };
}

/**
 * Whether the rest of the screen stayed the same between then and now. This tells a message that came or went from a move to another screen or a page that went blank.
 * Other lines may change along with a message, so a few are allowed. Lines that differ only in their numbers are the same line.
 */
export function stays(then: readonly string[], now: readonly string[], words?: string): boolean {
  const have = new Map<string, number>(), rest = then.filter((raw) => words === undefined || whereIn(raw, words) !== 'alone');
  for (const raw of now) { const k = keyOf(raw); have.set(k, (have.get(k) ?? 0) + 1); }
  const kept = rest.filter((raw) => { const k = keyOf(raw), n = have.get(k) ?? 0; have.set(k, n - 1); return n > 0; }).length;
  return kept > 0 && rest.length - kept <= Math.max(1, rest.length * 0.2);
}

/** Whether two lines are the same. Lines that differ only in their numbers are the same line. */
export const sameLine = (a: string, b: string): boolean => keyOf(a) === keyOf(b);

const times = (t: Tally | undefined, key: string) => t?.get(key) ?? 0;
const total = ({ alone, word }: Count) => [...alone.values(), ...word.values()].reduce((a, b) => a + b, 0);

/**
 * Whether a line where the words stand on their own is allowed to stay.
 * here: it is shown. rest: another line with the words is gone, so this one may have been there all along or may be a new message. whole means that the line has an element with nothing but the words.
 */
export function judge({ all, lost }: Past, line: { raw: string; whole: boolean }): { left: 'here' | 'rest'; /** The line appeared after the last action. */ fresh: boolean } {
  const key = keyOf(line.raw), past = all.slice(0, -1), now = times(all.at(-1)!.alone, key), last = lost.at(-1), fresh = !times(past.at(-1)?.alone, key);
  // It was there before the lines with the words increased in this run, and has not decreased since.
  const older = past.slice(0, -1).some((c, i) => total(all[i + 1]!) > total(c) && past.slice(i).every((q) => times(q.alone, key) >= now));
  // It was there when an earlier line went away, and has stayed as it was.
  const stayed = lost.some(({ alone }, i) => alone && times(all[i]!.alone, key) > 0 && times(all[i + 1]!.alone, key) > 0);
  // If the only thing that went away is a line in one piece, such as "Apple $3.00", accept only new lines and lines that were always there. What went away may have been an earlier message.
  const spared = last?.alone || (last?.word && (fresh || older)) || stayed;
  return { left: (line.whole && !older) || !spared ? 'here' : 'rest', fresh };
}

/**
 * For a line that only has the words inside a longer text: is it a message that came up as a line with the words went away ("Apple was removed"), or a line that stayed as it was even then?
 * Only if the words stood on their own before. If no line went away, nothing has happened, and if a line seen before has come back, it is not a message.
 */
export function aftermath({ all, lost, was }: Past, raw: string): boolean {
  const key = keyOf(raw), last = lost.at(-1), had = (i: number) => times(all[i]!.word, key) > 0;
  return was && ((!!(last?.alone || last?.word) && !all.slice(0, -1).some((_, i) => had(i))) || lost.some((l, i) => (l.alone || l.word) && had(i) && had(i + 1)));
}
/** Whether it is a line that appeared after the last action and only has the words inside a longer text. */
export const added = ({ all }: Past, raw: string): boolean => all.length > 1 && !times(all.at(-2)!.word, keyOf(raw)) && !times(all.at(-2)!.alone, keyOf(raw));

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

/**
 * Finds the element in a line that has the words. whole means that the element has nothing but the words. A sentence such as "<b>Apple</b> was removed",
 * where only the name is bold or a link, is treated just like one without the bold.
 */
export function holder(snap: Snapshot, line: Line, words: string): { node: UiNode; whole: boolean } {
  const { node } = line, want = low(words), all = new Map(snap.nodes.map((n) => [n.id, n]));
  const inside = snap.nodes.flatMap((n) => {
    if (n === node || !n.visible || n.line !== undefined || !n.text || !low(n.text).includes(want)) return [];
    let prose = false, up: UiNode | undefined = n.parent === undefined ? undefined : all.get(n.parent);
    for (; up && up !== node && up.line === undefined; up = up.parent === undefined ? undefined : all.get(up.parent)) prose ||= up.prose === true;
    return up === node ? [{ n, prose: prose || node.prose === true }] : [];
  });
  const whole = inside.findLast(({ n, prose }) => !prose && reads(n.text, words));
  if (whole) return { node: whole.n, whole: true };
  if (reads(textOf(line.raw), words) && !line.raw.includes('\u0001')) return { node, whole: true };
  return { node: inside.length === 1 ? inside[0]!.n : node, whole: false };
}
