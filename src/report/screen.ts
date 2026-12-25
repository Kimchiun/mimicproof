import { describeNode } from '../core/locate.ts';
import { chunksOf } from '../core/lines.ts';
import type { Role, Snapshot, UiNode } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { windowsOf, type Window } from './window.ts';

/** Kinds that people do not think of as a thing with a name. */
const PLAIN: ReadonlySet<string> = new Set<Role>(['text', 'other', 'list', 'listitem']);
/** An element in words for people: "Pay" (button). */
export const called = (role: string, name: string | undefined): string => { const r = say().report, kind = r.role[role as Role]; return !name ? r.noName(kind) : PLAIN.has(role) ? `"${name}"` : r.named(name, kind); };

/** What the report needs to know about the screen at the failure, besides what the message of the engine says. */
export interface ScreenEntry {
  /** The texts that people could see, each once. */
  texts: string[];
  /** The texts in the place of a box that the app has only put there, not a window. Often nothing is drawn in that place, as with a list of filters that is as wide as the line below the list, and people see the text all the same. */
  beneath: string[];
  /** What floats above the page. */
  windows: Window[];
  /** Elements behind one of those, written the way the engine does. */
  behind: string[];
  /** The lines of select boxes that are closed. People do not see them until they open the box. list: the box, written for people. */
  options: { text: string; list: string }[];
}

export function screenOf(snap: Snapshot, clean: (s: string) => string): ScreenEntry {
  const up = new Map(snap.nodes.map((n) => [n.id, n])), under = new Set(snap.nodes.flatMap((n) => (n.visible && n.covers) || []));
  const around = function* (n: UiNode) { for (let at: UiNode | undefined = n; at; at = at.parent === undefined ? undefined : up.get(at.parent)) yield at; };
  const seen = snap.nodes.filter((n) => n.visible), behind = new Set(under.size ? seen.filter((n) => [...around(n)].some((o) => under.has(o.id))) : []);
  const shut = new Set(snap.nodes.flatMap((n) => (n.visible && n.float !== 'placed' && n.covers) || [])), words = (all: UiNode[]) => [...new Set(all.filter((n) => !n.silent).flatMap((n) => [n.text ?? '', ...chunksOf(n.line ?? '')]).filter(Boolean).map(clean))];
  return {
    texts: words(seen.filter((n) => !behind.has(n))),
    beneath: words([...behind].filter((n) => ![...around(n)].some((o) => shut.has(o.id)))),
    windows: windowsOf(snap, behind, clean),
    behind: [...behind].map((n) => clean(describeNode(n))),
    options: snap.nodes.flatMap((n) => { const box = n.visible || !(n.text ?? n.name) ? undefined : [...around(n)].find((o) => o.role === 'combobox' && o.visible); return box ? [{ text: clean((n.text ?? n.name)!), list: called(box.role, box.name && clean(box.name)) }] : []; }),
  };
}

const bare = (s: string) => s.replace(/\s+/g, '').toLowerCase();
/** What was in the way, given the words in it, if it has buttons. */
export function windowIn(screen: ScreenEntry | undefined, words: string): Window | undefined {
  const want = bare(words);
  return want ? screen?.windows.filter((w) => w.buttons.length && bare(w.text).includes(want)).sort((a, b) => a.text.length - b.text.length)[0] : undefined;
}

const NUMBER = /\d+(?:[.,]\d+)*/g;
/** "item" and "items" are the same word next to a number. */
const singular = (word: string) => word.replace(/ies$/, 'y').replace(/(x|ch|sh|ss)es$/, '$1').replace(/([^s])s$/, '$1');
const form = (s: string) => bare(s.replace(NUMBER, '#').replace(/\p{L}+/gu, singular));
export const sameButNumber = (a: string, b: string): boolean => form(a) === form(b);
/** The one text on the screen that only differs in its numbers: "39 events" for "8 events", or "1 item left" for "2 items left". Nothing if there are several, since then nobody can tell which one it is. */
export function otherNumber(screen: ScreenEntry | undefined, words: string): string | undefined {
  const want = form(words);
  if (!screen || !want.includes('#')) return undefined;
  const alike = (all: string[]) => all.filter((t) => form(t) === want), front = alike(screen.texts), found = front.length ? front : alike(screen.beneath);
  return found.length === 1 ? found[0] : undefined;
}
