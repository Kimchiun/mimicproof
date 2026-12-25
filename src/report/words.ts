/**
 * Everything that comes from the app, the test or this computer is kept between these two marks until the file is written. So the finished file can be checked for secrets
 * without taking our own words for one: with the password "test", the title "3 tests" is not a leak. The marks are code points that never stand for a character.
 */
const FROM = '\uFDD0', TO = '\uFDD1';
/** The same for what can never be a secret, such as the name of a file. It is marked so that nobody takes it for our own words, but it is not searched for secrets. */
const FACT = '\uFDD2', END = '\uFDD3';
export const MARKS = /[\uFDD0-\uFDD3]/g;

/** Text to show to people. What came from outside is marked. */
export class Words {
  readonly text: string;
  constructor(text: string) { this.text = text; }
}
/** Text that came from outside. */
export const outside = (s: string): Words => new Words(s && `${FROM}${s}${TO}`);
/** The name of a file, a platform or a device, a version or an option of the command. With the password "login", tests/login.yaml still has to be found, and its name gives nothing away. */
export const fact = (s: string): Words => new Words(s && `${FACT}${s}${END}`);
const worded = (v: string | Words): Words => (v instanceof Words ? v : outside(v));

type Given<A extends unknown[]> = { [K in keyof A]: string extends A[K] ? string | number | Words : A[K] };
/** One of our own messages. Whatever is filled in counts as text from outside, so there is no way to forget the marks. */
export function tell<A extends (string | number)[]>(message: string | ((...a: A) => string), ...given: Given<A>): Words {
  if (typeof message === 'string') return new Words(message);
  return new Words(message(...given.map((v) => (typeof v === 'number' ? v : worded(v as string | Words).text)) as A));
}
export const join = (all: (string | Words)[], between: string): Words => new Words(all.map((w) => worded(w).text).join(between));

const SAFE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text for HTML and XML, also inside quotes. */
export const escape = (s: string): string => s.replace(/[&<>"']/g, (c) => SAFE[c]!);
const PLAIN = new Map(Object.entries(SAFE).map(([c, code]) => [code, c]));
const unescape = (s: string): string => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (code) => PLAIN.get(code)!);

/** A piece of HTML or XML that is ready to be written. */
export class Markup {
  readonly code: string;
  constructor(code: string) { this.code = code; }
}
type Piece = Markup | Words | string | number | undefined | false | Piece[];
const put = (p: Piece): string => (p === undefined || p === false ? '' : Array.isArray(p) ? p.map(put).join('') : p instanceof Markup ? p.code : typeof p === 'number' ? String(p) : escape(worded(p).text));
/** Builds HTML or XML. Only what is written here in the code counts as markup. Everything that is filled in is text. */
export const markup = (code: TemplateStringsArray, ...filled: Piece[]): Markup => new Markup(code.reduce((all, part, i) => all + put(filled[i - 1]) + part));

/**
 * Takes out the marks, right before writing. Everything from outside was cleaned before, but if it holds a secret now that it is put together, it is hidden here. With the password "button", that may be a word
 * that we added to the name of an element. Returns undefined if a secret cannot be hidden, and then no file may be written.
 */
export function finished(file: string, redact: (s: string) => string): string | undefined {
  let left = false;
  const clean = file.replace(/\uFDD0([^\uFDD1]*)\uFDD1/g, (all, inside: string) => { const s = unescape(inside), safe = redact(s); left ||= redact(safe) !== safe; return safe === s ? all : escape(safe); });
  return left ? undefined : clean.replace(MARKS, '');
}
