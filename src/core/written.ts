import { plain } from './alike.ts';
import { chunksOf, linesOf } from './lines.ts';
import { PRESSED } from './rows.ts';
import type { Snapshot } from './types.ts';

const flat = (s: string): string => s.replace(/\\[nrt]|\s+/g, ' ').toLowerCase();
/** The lines that we suggest have simple words without quotes: { text: Delete, row: Apple }. */
const UNQUOTED = /\b(text|name|row|into|from|option|under|tap|visible|notVisible): (\p{L}[\p{L}\p{N} ]*?)(?=[,)\n]| \}|$)/gu;

/**
 * Whether a message shows something that a field held, or that somebody wrote into the app. A long value may have been cut off.
 * A short one only counts in quotes, or nearly every message would have it. There it may be one word of several, unless it is a number.
 * said: what the reader has written. Where a message only repeats that, it shows nothing. If it were held back for that, the reader would know that a field has the same in it.
 */
export function holdsValue(message: string, values: ReadonlySet<string>, said: Iterable<string> = []): boolean {
  let m = flat(message.replace(UNQUOTED, '$1: "$2"'));
  if (values.size) for (const word of said) for (const w of new Set([flat(word), flat(JSON.stringify(word).slice(1, -1))])) if (w.trim()) m = m.replaceAll(`"${w}"`, '""');
  let quotes: string[] | undefined;
  for (const value of values) {
    const v = flat(value).trim(), told = flat(JSON.stringify(value).slice(1, -1)).trim();
    if (!v) continue;
    if (v.length >= 3) { if (m.includes(v.slice(0, 16)) || m.includes(told.slice(0, 16))) return true; continue; }
    if (m.includes(`"${told}"`) || m.includes(`"${v}"`)) return true;
    // In some languages two letters are a whole name, and other words are written right after it.
    if (/\p{L}/u.test(v) && (quotes ??= m.match(/"(?:[^"\\]|\\.)*"/g) ?? []).some((q) => (/[^\x00-\x7f]/.test(v) ? q.includes(v) : q.split(/[^\p{L}\p{N}]+/u).includes(v)))) return true;
  }
  return false;
}

/** What people have written into the app itself, such as a comment with bold text. The words for holdsValue. */
export function writings(snap: Snapshot): Set<string> {
  const found = new Set<string>(), rich = snap.nodes.filter((n) => n.rich);
  if (!rich.length) return found;
  const inside = new Set(rich.map((n) => n.id)), add = (s: string | undefined) => { const t = plain(s ?? ''); if (t) found.add(t); };
  for (const n of rich) {
    if (n.parent === undefined || !inside.has(n.parent) || PRESSED.has(n.role) || n.role === 'heading') { add(n.text); if (PRESSED.has(n.role) || n.role === 'heading') add(n.name); }
    // One bold word of a text may be any word. It only counts if a message has it by itself.
    else if (n.text && n.line === undefined) found.add(`"${plain(n.text)}"`);
  }
  for (const { node, raw } of linesOf(snap)) if (node.rich) chunksOf(raw).forEach(add);
  return found;
}
