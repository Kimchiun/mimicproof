import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Messages } from '../i18n/en.ts';
import { say } from '../i18n/index.ts';

/** What may stand between two characters of a secret that has spaces, dashes or dots. In a form, a space is a plus. */
const GAP = '(?:[\\s\\-.+]|%(?:25)*(?:20|09|0a|0d|2d|2e|c2%(?:25)*a0)|&(?:amp;)*(?:#0*(?:9|10|13|32|45|46|160)|#x0*(?:9|a|d|20|2d|2e|a0)|nbsp);|\\\\{1,8}(?:[nrt]|u00(?:0[9ad]|2[0de]|a0)))*';
const NAMED: Record<string, string> = { '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', "'": 'apos' };
const exact = (s: string) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
/** One character of a secret in every form that logs have it in: as it is, in an address or a form, in HTML and in JSON. Any of them may have been applied twice. */
function written(c: string): string {
  const code = c.codePointAt(0)!, bytes = [...Buffer.from(c)].map((b) => `%(?:25)*${b.toString(16).padStart(2, '0')}`).join('');
  const units = c.split('').map((u) => `\\\\{1,8}u${u.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');
  return `(?:${bytes}|&(?:amp;)*(?:#0*${code}|#x0*${code.toString(16)}${NAMED[c] ? `|${NAMED[c]}` : ''});|${units}|${c === '\\' ? '\\\\{1,8}' : `${/["'/]/.test(c) ? '\\\\{0,8}' : ''}${exact(c)}`})`;
}
/** What to look for to find a secret in a text, as parts of a regular expression. */
export function traces(secret: string): string[] {
  if (!secret.trim()) return []; // Hiding a space would hide every space in the message.
  // Find it even if the app shows it again with spaces, dashes or dots added or removed, as with card numbers.
  const bare = [...secret.replace(/[\s\-.]/g, '')], gap = /[\s\-.]/.test(secret) ? GAP : '[\\s\\-.]*';
  const all = bare.length >= 4 ? bare.map(written).join(gap)
    // A very short value may be part of another text. Hide it only where it stands on its own.
    : `(?<![\\p{L}\\p{N}])${[...secret].map(written).join('')}(?![\\p{L}\\p{N}])`;
  return secret.length >= 4 ? [all, ...encoded(secret)] : [all];
}
/**
 * The secret within a longer text in base64, such as "name:password" in a header. Three bytes become four characters, so there are three ways to write it, depending on what is before it.
 * The first and the last character may be made of what is next to the secret, too.
 */
function encoded(secret: string): string[] {
  const bytes = Buffer.from(secret), any = '[A-Za-z0-9+/_\\-]';
  return [0, 1, 2].map((before) => {
    const rest = (before + bytes.length) % 3, from = Math.ceil(before * 8 / 6), to = Math.floor((before + bytes.length) * 8 / 6), sure = Buffer.concat([Buffer.alloc(before), bytes]).toString('base64').slice(from, to);
    return `${before ? `${any}?` : ''}${sure.replaceAll('+', '[+\\-]').replaceAll('/', '[/_]')}${rest ? `${any}?={0,${3 - rest}}` : ''}`;
  });
}

const HOLE = '\x01', OURS = new WeakMap<Messages, RegExp>();
/** The fixed parts of our own messages about a test. Single words do not count, since those are in every text. */
function ours(book: Messages): RegExp {
  const known = OURS.get(book);
  if (known) return known;
  const all = new Set<string>(), take = (m: unknown): void => {
    if (typeof m === 'function') take(String(m(HOLE, HOLE, HOLE, HOLE)));
    else if (typeof m === 'string') { for (const part of m.split(/[\x01\n]/)) if (part.trim().length >= 8 && /\S\s\S/.test(part)) all.add(part.trim()); }
    else if (m) for (const one of Object.values(m)) take(one);
  };
  for (const group of [book.condition, book.unseen, book.cause, book.engine, book.run, book.driver, book.flow]) take(group);
  const made = new RegExp([book.hidden, ...[...all].sort((a, b) => b.length - a.length)].map(exact).join('|'), 'g');
  OURS.set(book, made);
  return made;
}

/** This many characters are enough to find the beginning of a long text. */
const BEGINNING = 40;
/** Every place where these words are in a text. In quotes, some characters are written in another way, and a long text ends with "…" where it was cut off. */
function placesOf(words: Iterable<string>, s: string): { from: number; to: number }[] {
  const all: { from: number; to: number }[] = [];
  for (const word of words) for (const w of new Set([word, JSON.stringify(word).slice(1, -1), word.replace(/\s+/g, ' ').trim()])) {
    const start = w.slice(0, BEGINNING);
    for (let at = w ? s.indexOf(start) : -1; at >= 0; at = s.indexOf(start, at)) {
      let to = at + start.length;
      while (to - at < w.length && s[to] === w[to - at]) to++;
      if (to - at < w.length && s[to] !== '…') { at++; continue; }
      all.push({ from: at, to });
      at = to;
    }
  }
  return all;
}

/**
 * Hides what the pattern finds, but not within our own words. With the password "test", "not what the test expects" gives nothing away, and with "value", "(hidden value)" does not either.
 * said: what the reader has written. Hiding a part of that would tell which part of it is the secret.
 */
export function hideIn(s: string, pattern: RegExp, said: Iterable<string> = []): string {
  const book = say();
  let own: { from: number; to: number }[] | undefined, known: typeof own;
  return s.replace(pattern, (found: string, ...rest: unknown[]) => {
    const at = rest.find((v) => typeof v === 'number') as number, within = ({ from, to }: { from: number; to: number }) => from <= at && at + found.length <= to;
    own ??= [...s.matchAll(ours(book))].map((m) => ({ from: m.index, to: m.index + m[0].length }));
    known ??= placesOf(said, s);
    return own.some((o) => within(o) && o.to - o.from > found.length) || known.some(within) ? found : book.hidden;
  });
}

/** A driver has cut a text where the first mark (U+FDD4) is, and sends some more up to the second (U+FDD5). Drops that. A secret that goes across the cut is hidden first, so that its beginning is not left behind. */
export function dropRest(s: string, pattern: RegExp | undefined): string {
  return s.replace(/^([^\uFDD4]*)\uFDD4([^\uFDD5]*)\uFDD5/, (_, head: string, rest: string) => {
    for (const m of pattern ? (head + rest).matchAll(pattern) : []) if (m.index < head.length && m.index + m[0].length > head.length) return head.slice(0, m.index) + say().hidden;
    return head;
  });
}
/** How much a driver has to send after a cut. An app may show a secret with spaces in between, or as in an address, where one Korean letter takes nine characters, or fifteen if that was done twice. */
export const spareFor = (secrets: Iterable<string>): number => 16 * Math.max(0, ...[...secrets].map((s) => s.length));

/**
 * The browser puts only a piece of a text in this error: "practice-S"... is not valid JSON. Returns where the piece starts and ends, with its quotes and dots.
 * One regular expression for all of it would go through the rest of the text for every quote, and some apps log whole answers of a server.
 */
function pieceIn(s: string): [start: number, end: number] | undefined {
  const first = s.indexOf('"');
  for (let end = s.lastIndexOf(' is not valid JSON'); end > first && first >= 0; end = s.lastIndexOf(' is not valid JSON', end - 1)) {
    const quote = s.endsWith('"...', end) ? end - 4 : end - 1;
    if (quote > first && s[quote] === '"') return [s.endsWith('...', first) ? first - 3 : first, end];
  }
  return undefined;
}
/** The words before such a piece. */
const BEFORE_PIECE = /Unexpected token '[^]{1,2}', (?=(?:\.\.\.)?\\{0,8}")/g;
/** Changes every such piece in a text of the app. An app may have put the error into a longer text or in quotes once more, or have left out its end. */
function pieces(s: string, on: (piece: string) => string): string {
  let made = '', from = 0;
  for (const { index, 0: words } of s.matchAll(BEFORE_PIECE)) {
    const start = index + words.length, open = s.indexOf('"', start);
    if (start < from) continue;
    let end = s.indexOf(' is not valid JSON', open);
    while (end >= 0 && !(end - 1 > open && s[end - 1] === '"') && !(end - 4 > open && s.endsWith('"...', end))) end = s.indexOf(' is not valid JSON', end + 1);
    if (end < 0) end = s.length;
    made += s.slice(from, start) + on(s.slice(start, end));
    from = end;
  }
  const rest = made + s.slice(from), at = pieceIn(rest);
  return at ? rest.slice(0, at[0]) + on(rest.slice(...at)) + rest.slice(at[1]) : rest;
}
/** This much of a secret has to be there. Less than that is in many other texts. */
const PIECE = 4;
/**
 * The browser cuts some errors before anyone can look at them. Hides the beginning of a secret before such a cut, and the end of one after it. cut: see DeviceEvent.
 * Only for what people read. An AI tool could find out a secret with it, one character after the other, since a right beginning is hidden and a wrong one is not.
 */
export function hideTorn(s: string, secrets: Iterable<string>, cut?: boolean): string {
  const all = [...secrets].flatMap((x) => [...new Set([x, JSON.stringify(x).slice(1, -1), encodeURIComponent(x.toWellFormed())])]), { hidden } = say();
  /** How much of the beginning of a secret is at the end of this text, and how much of its end is at the beginning of the text. */
  const before = (text: string) => { const last = text.slice(-PIECE); return last.length < PIECE ? 0 : Math.max(0, ...all.map((x) => { for (let at = x.lastIndexOf(last); at >= 0; at = at ? x.lastIndexOf(last, at - 1) : -1) if (text.endsWith(x.slice(0, at + PIECE))) return at + PIECE; return 0; })); };
  const after = (text: string) => { const next = text.slice(0, PIECE); return next.length < PIECE ? 0 : Math.max(0, ...all.map((x) => { for (let at = x.indexOf(next); at >= 0; at = x.indexOf(next, at + 1)) if (text.startsWith(x.slice(at))) return x.length - at; return 0; })); };
  const around = (text: string, mark: RegExp) => text.split(mark).map((part, i, { length }) => {
    if (i % 2) return part;
    const end = i < length - 1 ? before(part) : 0, kept = end ? part.slice(0, -end) + hidden : part, start = i ? after(kept) : 0;
    return start ? hidden + kept.slice(start) : kept;
  }).join('');
  const told = pieces(s, (piece) => around(piece, /(\\{0,8}"\.\.\.|\.\.\.\\{0,8}")/));
  return cut ? around(told, /(\u2026)/) : told;
}
/** The same for an AI tool: leaves out what the browser has cut, with a secret in it or without. Returns undefined if nobody can tell where that is. */
export const withoutTorn = (s: string, cut?: boolean): string | undefined => (cut ? undefined : withoutPiece(s));
/** The same for a text that the app shows. An app may show such an error itself. */
export const withoutPiece = (s: string): string => pieces(s, (piece) => { const at = FIXED.exec(piece); return at?.[1] ? `${at[1]}\u2026` : at?.[2] ?? '\u2026'; });
/**
 * What a piece may begin with, or be, without telling anything: these words are ours, and nothing here is compared with a secret.
 * A page in place of JSON, and a value that the app has forgotten to fill in, are what most of these errors are about.
 * They are told without quotes. A reason goes through here again as a part of a longer text, and must come out the same.
 */
const FIXED = /^\\{0,8}"(?:\s{0,4}(<!DOCTYPE |<html)|(undefined|NaN|Infinity|\[object Object\])\\{0,8}"$)/i;
/** Whether something was left out of this text for an AI tool. */
export const isShort = (s: string): boolean => /Unexpected token '[^]{1,2}', (?:<!DOCTYPE |<html)?\u2026|(?:^|[\s:(])\u2026 is not valid JSON/i.test(s);

/** Whether something with this name holds a secret. PWD alone is the current folder. */
export const looksSecret = (name: string): boolean => !/^(?:OLD)?PWD$/.test(name) && /pass|secret|token|credential|api_?key|(?:^|[_-])(?:pw|pwd|key|pin|otp|auth|sig)(?:[_-]|$)/i.test(name.replace(/([a-z\d])([A-Z])/g, '$1_$2'));

/** A value after ?key= that is shorter than this is more likely the name of a page, and is in many other texts. */
const SHORTEST = 6;

/** The password in "http://name:password@host/", and what stands after the ? under a name such as token. Some services take a token in place of the name, without a password. */
export function secretsIn(address: string | undefined): string[] {
  if (address === undefined || !URL.canParse(address)) return [];
  const { username, password, searchParams } = new URL(address), one = password || username, named = [...searchParams].flatMap(([name, value]) => (looksSecret(name) && value.length >= SHORTEST ? [value] : []));
  try { return [...(one ? [decodeURIComponent(one)] : []), ...named]; } catch { return [one, ...named]; }
}

/**
 * A test in TypeScript only tells us a secret when it types it, and it may stop before that. So hide the environment variables that the file, or a file of the same project that it imports, names,
 * if their names say that they are secret. A password written right into the code cannot be known before it is typed.
 */
export function secretsNamedIn(file: string, env: Record<string, string | undefined> = process.env): string[] {
  const names = Object.keys(env).filter((name) => env[name] && looksSecret(name)), found = new Set<string>(), seen = new Set<string>();
  const look = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    let source: string;
    try { source = readFileSync(path, 'utf8'); } catch { return; }
    const words = new Set(source.match(/[\p{L}\p{N}_$]+/gu));
    for (const name of names) if (words.has(name)) found.add(env[name]!);
    for (const [, to] of source.matchAll(/\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"'\n]+)["']/g)) look(resolve(dirname(path), to!));
  };
  look(file);
  return [...found];
}
