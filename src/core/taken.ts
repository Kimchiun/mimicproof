import { chunksOf, linesOf } from './lines.ts';
import type { Snapshot } from './types.ts';

/** The innermost visible texts without the ones in shown and their buttons, split into words and numbers, and the number of pictures. */
const partsOf = (s: Snapshot, shown: readonly RegExp[]) => {
  const has = s.nodes.filter((n) => n.visible && n.text), outer = new Set(has.map((n) => n.parent)), byId = new Map(s.nodes.map((n) => [n.id, n]));
  /** The "Remove" in a tag that is shown tells nothing of another tag. */
  const extra = (n: Snapshot['nodes'][number]) => {
    let button = false;
    for (let at: typeof n | undefined = n; at; at = at.parent === undefined ? undefined : byId.get(at.parent)) { button ||= at.role === 'button'; if (at.text && at.text !== n.text) return button && shown.some((find) => find.test(clean(at!.text!))); }
    return false;
  };
  const all = shown.reduce((t, find) => t.replace(new RegExp(find, 'gu'), ' '), has.filter((n) => !outer.has(n.id) && !(shown.length && extra(n))).map((n) => clean(n.text!)).join('\n'));
  return { words: all.match(/\p{L}+/gu) ?? [], numbers: all.match(/\p{N}+/gu) ?? [], pictures: s.nodes.filter((n) => n.visible && n.role === 'image').length };
};
/** What is in now and was not there before. The same word twice counts twice. */
const news = (before: string[], now: string[]) => { const rest = [...before]; return now.filter((t) => { const i = rest.indexOf(t); if (i >= 0) rest.splice(i, 1); return i < 0; }); };
const clean = (s: string) => s.normalize('NFKC').toLowerCase();
/** Finds a text even if there are other marks between its letters: 01012345678 in "010-1234-5678" or "+82 10-1234-5678". But 100 is not in "1,000". */
const finder = (t: string): RegExp => {
  const all = [...clean(t).replace(/[^\p{L}\p{N}]/gu, '')], digit = /\p{N}/u, phone = /^0\d{8,}$/.test(all.join(''));
  if (phone) all.shift();
  return new RegExp(`${phone ? '(?:(?<!\\p{N})0|\\+\\p{N}{1,3})[^\\p{L}\\p{N}]{0,2}' : digit.test(all[0] ?? '') ? '(?<!\\p{N})' : ''}${all.join('[^\\p{L}\\p{N}]{0,2}')}${digit.test(all.at(-1) ?? '') ? '(?!\\p{N}|[.,]\\p{N}{3}(?![\\p{N}-]))' : ''}`, 'u');
};

/**
 * shown: it has appeared as it was typed, perhaps with other marks between the digits.
 * unclear: something else is new: at least as many words, as when an address comes back as a name, as many photos, or a part of each number, as in "010-****-5678". Also if the text was on the screen before,
 *   or if it is only there within a sentence, which may say that the app does not take it.
 * lost: nothing on the screen tells of it.
 * counts: only these numbers tell of it, as with "2 people". They may also belong to a clock, so see whether they stay.
 */
export type Fate = 'shown' | 'unclear' | 'lost' | { counts: number[] };
/**
 * Tag fields take what was typed at every comma and empty themselves. Is the text they took (taken) on the screen now?
 * empty: the field is as empty as it was before typing. Only then is a new number a sign, because a counter for the letters in the field is back where it was.
 */
export function fateOf(taken: readonly string[], before: Snapshot, now: Snapshot, empty: boolean): Fate {
  const finds = taken.map(finder), times = (s: Snapshot, find: RegExp) => s.nodes.filter((n) => n.visible && n.text && find.test(clean(n.text))).length;
  const there = finds.map((f) => times(now, f)), away = finds.map((f, i) => there[i]! <= times(before, f)), missing = away.filter(Boolean).length;
  if (!missing) {
    const old = new Set(partsOf(before, []).words), told = (chunk: string) => (finds.reduce((t, f) => t.replace(new RegExp(f, 'gu'), ' '), chunk).match(/\p{L}+/gu) ?? []).some((w) => !old.has(w)), pieces = linesOf(now).flatMap((l) => chunksOf(l.raw)).map(clean);
    return finds.every((f) => pieces.some((c) => f.test(c) && !told(c))) ? 'shown' : 'unclear';
  }
  // What is known to be there tells nothing of the rest: with one of two addresses on the screen, its words are not a sign of the other one.
  const all = taken.length, seen = finds.filter((_, i) => !away[i]), was = partsOf(before, seen), is = partsOf(now, seen), some = news(was.numbers, is.numbers);
  const masked = taken.filter((t, i) => {
    if (!away[i]) return false;
    const digits = clean(t).replace(/\P{N}/gu, ''), at = some.findIndex((n) => (n.length >= 4 && digits.includes(n)) || (n.length === 3 && digits.length > 3 && digits.endsWith(n)));
    if (at >= 0) some.splice(at, 1);
    return at >= 0;
  }).length;
  if (there.every((n) => n > 0) || news(was.words, is.words).length >= missing || is.pictures - was.pictures >= missing || masked === missing) return 'unclear';
  // "2 people" after two, "+1" after the second one, or one number that went up or down by as many as were taken, as in "8 more allowed". "2 people" may also come up with the second one, if one alone has no number.
  const gone = news(is.numbers, was.numbers).map(Number), fits = (n: number) => [missing, all, all + 1].includes(n) || gone.some((g) => [missing, all].includes(Math.abs(n - g)));
  const counts = empty ? news(was.numbers, is.numbers).map(Number).filter(fits) : [];
  return counts.length ? { counts } : 'lost';
}
