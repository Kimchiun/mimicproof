import { numberless, plain } from './alike.ts';
import type { Expectation } from './engine.ts';
import { linesOf, textOf } from './lines.ts';
import type { Selector } from './locate.ts';
import type { Call, Snapshot, UiNode } from './types.ts';

/** A line on the screen, or the value of a field. way: the kinds of the elements around it, without which one of its kind each is. */
interface Row { id: string; words: string; way: string; spot?: number; /** The name of the field. */ field?: string }
/** A screen that the test went through, the way it was right before an action. typing: the action was typing. opening: it was opening the app. */
interface Past { address: string; born: string; /** Missing if it was let go, since there were too many. */ snap?: Snapshot; rows?: Row[]; typing?: true; opening?: true; /** When the action was. */ clock?: number }
/**
 * Something that the test has typed, chosen or switched. at: how many screens there were before that. clock: when it was.
 * For what is switched on and off, from and fromNew: since which screen we know that it had the other state in this run, and the same for what was read from a new document.
 */
interface Edit extends Place { /** Which screen was the first one after the app was opened last. */ start: number; /** It was typed to look for something. What is sent by the action after that is the search. An address that was found may be saved by a later one. */ search?: boolean; key: string; text?: string; at: number; clock: number; opened: boolean; from: number; fromNew: number; sure?: number; sureNew?: number }

/** Where in the test it was. step: its number. deeds: how many taps there were before. field: the step has typed into this one. */
interface Place { step: number; deeds: number; field?: Selector }
/** sure: nothing shows that it has been overwritten. Otherwise it only looks like that as long as nobody counts words of longer texts. */
export interface Left extends Place { text?: string; sure: boolean; /** The check has nothing but what was typed, as for a line that was added to a list. */ alone: boolean; /** The page was not loaded again since it was typed, so the app may only show what was typed. */ stays: boolean; /** The first screen after opening the app shows it, too, and nothing was saved from there on until it was typed. */ start: boolean }

const bare = (s: string) => plain(s).toLowerCase().replace(/[\s,-]/g, ''), digit = /\d/, letter = /\p{L}/u;
/** Whether what was typed is in the text. "2" is not in "12,000". */
export const wrote = (text: string, typed: string): boolean => {
  const all = bare(text), one = bare(typed);
  for (let i = one ? all.indexOf(one) : -1; i >= 0; i = all.indexOf(one, i + 1)) if (!(digit.test(one[0]!) && digit.test(all[i - 1] ?? '')) && !(digit.test(one.at(-1)!) && digit.test(all[i + one.length] ?? ''))) return true;
  return false;
};
/** The text with a gap where the typed value is. */
const gap = (text: string, typed: string): string => text.toLowerCase().split(typed.toLowerCase()).join('\u25a1');
/** The same for the address of a page, where the title of a note may stand with dashes in it. Only whole words count, since there may be a key in it as well. */
const outOf = (address: string, typed: string): string => {
  const words = plain(typed).match(/[\p{L}\p{N}]+/gu);
  if (!words) return address;
  let text = address;
  try { text = decodeURIComponent(address); } catch { /* It is only compared with others. */ }
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${words.join('[^\\p{L}\\p{N}/]+')}(?![\\p{L}\\p{N}])`, 'giu'), '\u25a1');
};
/** The same without the other numbers, and also if the app writes 12000 as 12,000. Typed as "H-", an H in the text is no less a guess. */
const hole = (text: string, typed: string): string => numberless(plain(text).replace(new RegExp([...bare(typed)].map((c) => c.replace(/[^\p{L}\p{N}]/u, '\\$&')).join('[\\s,-]*'), 'giu'), '\u25a1'));
const TOGGLES: ReadonlySet<UiNode['role']> = new Set<UiNode['role']>(['checkbox', 'radio', 'switch']);

/**
 * Tells whether a value that the test has saved may only be there because an earlier run has saved it.
 * If it was on a screen that the test went through before typing it, and nothing shows that it has been overwritten since, a check that finds it says nothing about this run.
 */
export class Saved {
  private readonly past: Past[] = [];
  private readonly edits = new Map<string, Edit>();
  private readonly typed: { text: string; at: number }[] = [];
  /** Whole texts that the test has checked, so whoever wrote it knows them. */
  private readonly known = new Set<string>();
  private nodes = 0;
  private start = 0;
  private readonly most: number;
  private readonly agrees: (snap: Snapshot, e: Expectation) => UiNode[];
  private readonly secret: (text: string) => boolean;
  /** most: how many elements to keep at most, of all screens. agrees: the visible elements that a check holds for. secret: whether there is a secret value in a text. */
  constructor(most: number, agrees: (snap: Snapshot, e: Expectation) => UiNode[], secret: (text: string) => boolean) { this.most = most; this.agrees = agrees; this.secret = secret; }

  /** The screen right before an action. Without the address of the page, there is no telling one screen from another. */
  before(snap: Snapshot, clock: number): void {
    if (!snap.page) return;
    this.past.push({ ...snap.page, snap, clock });
    this.nodes += snap.nodes.length;
    for (const p of this.past) { if (this.nodes <= this.most) break; if (p.snap) { this.nodes -= p.snap.nodes.length; p.snap = p.rows = undefined; } }
  }
  /** text: undefined if it is a secret. Whether there is a note must not depend on what a secret is, or one could find it out by trying. */
  type(node: UiNode, text: string | undefined, clock: number, place: Place): void {
    const last = this.past.at(-1);
    if (last) last.typing = true;
    if (text === undefined) { this.edits.delete(`field ${node.name ?? node.testId ?? node.id}`); return; }
    this.edit(`field ${node.name ?? node.testId ?? node.id}`, clock, place, text, node.search);
    this.typed.push({ text, at: this.past.length });
  }
  /** If an element that is on or off was tapped, or its label. Of the choices of which only one can be on, each one stands for all. */
  toggle(node: UiNode, snap: Snapshot, clock: number, place: Place): void {
    const all = snap.nodes.filter((n) => TOGGLES.has(n.role)), own = all.filter((n) => n.id === node.id || inside(snap, n.id, node.id)), one = own.length ? own : all.filter((n) => n.name !== undefined && n.name === node.name);
    if (one.length === 1) this.edit(keyOf(one[0]!, snap), clock, place);
  }
  /** The app was opened again. */
  opened(): void { const last = this.past.at(-1); if (last) last.opening = true; this.start = this.past.length; for (const e of this.edits.values()) e.opened = true; }

  private edit(key: string, clock: number, place: Place, text?: string, search?: boolean): void {
    const was = this.edits.get(key);
    this.edits.set(key, { ...place, start: this.start, key, text, search, at: this.past.length, clock, opened: false, from: was?.sure ?? was?.from ?? 0, fromNew: was?.sureNew ?? was?.fromNew ?? 0 });
  }

  /** A check has held. The answer is what it would have held for without this run. */
  stale(e: Expectation, snap: Snapshot, calls: readonly Call[] | undefined): Left[] {
    for (const w of [e.text, e.visible?.text, e.visible?.name]) if (w !== undefined) this.known.add(bare(w));
    if (!snap.page || !this.edits.size) return [];
    const found = this.agrees(snap, e), node = found[0], now: Past = { ...snap.page, snap };
    if (!node) return [];
    const stale: Left[] = [];
    for (const o of this.edits.values()) {
      if (!this.concerns(o, e, node, snap)) continue;
      const from = o.search ? this.past[o.at + 1]?.clock ?? Infinity : o.clock;
      if (!o.opened && !calls?.some((c) => c.at >= from && !c.to.startsWith('GET ') && !c.asks?.() && this.carries(c, o.text, e))) continue;
      const fresh = now.born !== this.past[o.at - 1]?.born, since = o.text !== undefined ? 0 : fresh ? o.fromNew : o.from;
      if (o.text === undefined) { o.sure ??= this.past.length; if (fresh) o.sureNew ??= this.past.length; }
      if (this.past.slice(since, o.at).some((p) => p.snap && this.agrees(p.snap, e).length > 0)) {
        const { text, step, deeds, field } = o, gone = (whole: boolean) => text !== undefined && this.overwritten(text, o.at, now, found, snap, whole);
        if (!gone(true)) stale.push({ text, step, deeds, field, sure: !gone(false), alone: text !== undefined && [e.text, e.visible?.text, e.visible?.name].some((w) => w !== undefined && bare(w) === bare(text)), stays: text !== undefined && this.stays(o.at, now, e.value !== undefined), start: this.startsWith(o, e, now, calls) });
      }
    }
    return stale;
  }
  /** Whether it takes another loading of the page until overwritten() believes what is there now. */
  private stays(at: number, now: Past, field: boolean): boolean { const all = [...this.past, now]; return moves(all, at - 1, all.length - 1) < (field && sent(all, at) ? 2 : 1); }
  private startsWith(o: Edit, e: Expectation, now: Past, calls: readonly Call[] | undefined): boolean {
    const first = this.past[o.start];
    return first?.snap !== undefined && first.address === now.address && this.agrees(first.snap, e).length > 0 && !calls?.some((c) => c.at >= first.clock! && c.at < o.clock && !c.to.startsWith('GET ') && !c.asks?.());
  }
  /**
   * Whether a request may have saved it. If its body cannot be read, it may have.
   * Only a value counts that is what was typed, or that makes up most of what is checked, as an address that was found by a part of it.
   * There are passwords and keys in a request, too, and nobody may find out how one begins by typing one guess after the other. For the same reason, a value with a secret in it never counts.
   */
  private carries(c: Call, text: string | undefined, e: Expectation): boolean {
    const values = text === undefined ? undefined : c.values?.(), typed = bare(text ?? ''), checked = [e.value, e.text, e.visible?.text, e.visible?.name].flatMap((w) => (w === undefined ? [] : [bare(w)]));
    const all = (v: string) => v === typed || (wrote(v, typed) && checked.some((w) => wrote(w, v) && v.length * 2 >= w.length));
    return values === undefined || (typed !== '' && values.some((v) => !this.secret(v) && (all(bare(v)) || (v.includes('<') && all(bare(v.replace(/<[^>]*>/g, ' ')))))));
  }
  /** Whether a check is about what this edit has changed. */
  private concerns(o: Edit, e: Expectation, node: UiNode, snap: Snapshot): boolean {
    if (o.text === undefined) return e.checked !== undefined && keyOf(node, snap) === o.key;
    if (e.checked !== undefined) return false;
    if (e.value !== undefined) return o.key === `field ${node.name ?? node.testId ?? node.id}` && bare(e.value) === bare(o.text);
    return [e.text, e.visible?.text, e.visible?.name].some((w) => w !== undefined && wrote(w, o.text!));
  }
  /**
   * Whether we have seen the value come into its place. In the place of one of the lines that the check holds for, there was another value that this test has typed,
   * and from then on until the value was typed, there were fewer such lines than now.
   * whole: the line was the same but for the value and the numbers, or the test has checked all of it before. Otherwise somebody who types one guess after the other could find out what a line has in it.
   */
  private overwritten(text: string, end: number, now: Past, found: UiNode[], snap: Snapshot, whole: boolean): boolean {
    const { past, typed } = this, hits = rowsOf(now).filter((r) => wrote(r.words, text) && found.some((n) => r.id === n.id || inside(snap, r.id, n.id) || inside(snap, n.id, r.id)));
    const where = (p: Past) => [text, ...typed.map((t) => t.text)].reduce(outOf, p.address), here = where(now), many = (p: Past, m: Row) => rowsOf(p).filter((r) => r.words === m.words && r.field === m.field).length;
    const same = (r: Row, was: string, m: Row) => {
      if (whole && !this.known.has(bare(r.words)) && hole(r.words, was) !== hole(m.words, text)) return false;
      if ((r.spot !== undefined && r.spot === m.spot) || (r.field !== undefined && r.field === m.field)) return true;
      const left = gap(m.words, text);
      return gap(r.words, was) === left && (letter.test(left.replaceAll('\u25a1', '')) || r.way === m.way);
    };
    const newDocument = now.born !== past[end - 1]?.born;
    return hits.some((m) => {
      for (let j = end - 1; j >= 0; j--) {
        const p = past[j]!;
        if (!p.snap) return false;
        if (where(p) !== here) continue;
        if (many(p, m) >= many(now, m)) return false;
        const field = m.field !== undefined;
        if (rowsOf(p).some((r) => (r.field !== undefined) === field && typed.some((u) => u.at <= j && bare(u.text) !== bare(text) && wrote(r.words, u.text) && (!newDocument || p.born !== past[u.at - 1]!.born) && moves(past, u.at - 1, j) >= (field && sent(past, u.at) ? 2 : 1) && same(r, u.text, m)))) return true;
      }
      return false;
    });
  }
}

const moved = (a: Past, b: Past): boolean => a.born !== b.born || a.address !== b.address;
/** How often another page has come, or the same one was loaded again. */
const moves = (all: readonly Past[], from: number, to: number): number => { let n = 0; for (let k = from + 1; k <= to; k++) if (moved(all[k - 1]!, all[k]!)) n++; return n; };
/** The first page that comes after saving may only give back what was typed, so a value in a field does not count there. */
const sent = (all: readonly Past[], at: number): boolean => { let k = at; while (all[k]?.typing) k++; return all[k + 1] !== undefined && !all[k]!.opening && moved(all[k]!, all[k + 1]!); };
/** Only a check of something that was typed needs them, so they are made when they are asked for. */
const rowsOf = (p: Past): Row[] => {
  if (p.rows || !p.snap) return p.rows ?? [];
  const { nodes } = p.snap, of = new Map(nodes.map((n) => [n.id, n])), way = (n: UiNode): string => { const all: string[] = []; for (let at: UiNode | undefined = n; at; at = at.parent === undefined ? undefined : of.get(at.parent)) all.push(at.role); return all.join('<'); };
  const lines = linesOf(p.snap).map(({ node, raw }): Row => ({ id: node.id, words: textOf(raw), way: way(node), spot: node.spot })).filter((r) => r.words);
  return p.rows = [...lines, ...nodes.filter((n) => n.visible && n.value).map((n): Row => ({ id: n.id, words: n.value!, way: way(n), field: n.name ?? n.testId ?? '' }))];
};
const inside = (snap: Snapshot, id: string, outer: string): boolean => {
  const of = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  for (let at = of.get(id); at !== undefined; at = of.get(at)) if (at === outer) return true;
  return false;
};
/** The kinds of elements around a choice stand for its group. */
const keyOf = (n: UiNode, snap: Snapshot): string => {
  if (n.role !== 'radio') return `${n.role} ${n.name ?? n.testId ?? n.id}`;
  const of = new Map(snap.nodes.map((x) => [x.id, x])), all: string[] = [];
  for (let at = n.parent === undefined ? undefined : of.get(n.parent); at; at = at.parent === undefined ? undefined : of.get(at.parent)) all.push(at.role);
  return `radio ${all.join('<')}`;
};
