import { say } from '../i18n/index.ts';
import { plain, reads } from './alike.ts';
import { UsageError } from './errors.ts';
import { chunksOf } from './lines.ts';
import { FIELDS, inTitles, PRESSED, rowsOf, type Found, type Rows } from './rows.ts';
import { similar } from './similar.ts';
import type { Role, Snapshot, UiNode } from './types.ts';

export interface Selector { id?: string; role?: Role; name?: string; text?: string; /** The label of a field. */ field?: string; /** A text that is in the same row: the "Delete" of "Apple". */ row?: string }

/** Roles whose name can be written either as the screen reader name or as the visible text. Headings sometimes hide their text and draw a logo. */
const NAMED: ReadonlySet<Role> = new Set<Role>([...PRESSED, 'heading']);
export { FIELDS, PRESSED };
/** Drops the required mark and colon that labels often have. "Recipient *" is the same as "Recipient". */
const label = (s: string | undefined) => s && plain(s).replace(/^[*:\s]+|[*:\s]+$/g, '').toLowerCase();

/** Whether a text of the element is this one, as people see it or as the app has written it. CSS may show "Sign in" as "SIGN IN", and people who look into the code know it the other way. */
export const says = (n: UiNode, what: 'name' | 'text' | 'own', words: string): boolean => reads(n[what], words) || reads(n.written?.[what], words);
/** The pieces of its line that are this text, as the app has written them. */
export function piecesOf(n: UiNode, words: string): string[] {
  const seen = chunksOf(n.line ?? ''), written = n.written?.line === undefined ? seen : chunksOf(n.written.line);
  return written.filter((t, i) => reads(t, words) || (written.length === seen.length && reads(seen[i], words)));
}

/** toPress: looks for something to tap. A button with a badge, such as "Cart 3", is also found by the "Cart" written directly in it. */
export function matches(node: UiNode, sel: Selector, toPress = false): boolean {
  if (sel.id !== undefined && node.testId !== sel.id) return false;
  if (sel.role !== undefined && node.role !== sel.role) return false;
  if (sel.name !== undefined && !says(node, 'name', sel.name) && !(NAMED.has(node.role) && says(node, 'text', sel.name))) return false;
  if (sel.text !== undefined && !says(node, 'text', sel.text) && !(toPress && says(node, 'own', sel.text))) return false;
  if (sel.field !== undefined && !(FIELDS.has(node.role) && label(node.name) === label(sel.field))) return false;
  return true;
}

/**
 * Returns every element that matches. If some of them are visible, only those are returned.
 * When searching by text, if a parent and a child have the same text, only the innermost one is kept.
 * When not looking for something to tap, and no element has exactly this text, it also looks at the pieces between buttons, line breaks and blocks: the "Banana" in "Banana [Remove]", or a text right next to a heading.
 */
export function locate(snap: Snapshot, sel: Selector, toPress = false): UiNode[] {
  return named(locateAll(snap, sel, toPress), sel.name);
}
/** Also those that only show the name while another one is really called that. When something has to be gone, or must not be in a picture, that goes for all of them. */
export function locateAll(snap: Snapshot, sel: Selector, toPress = false): UiNode[] {
  sound(sel);
  if (sel.row === undefined) return anywhere(snap, sel, toPress);
  const found = byRow(snap, sel, toPress);
  return 'hits' in found ? found.hits : [];
}
/** A screen reader may say "Remove Milk" where people see "Delete". Such a button is only meant by the name "Delete" if none is really called that. */
export const named = (hits: UiNode[], name: string | undefined): UiNode[] => {
  const exact = name === undefined ? [] : hits.filter((n) => says(n, 'name', name));
  return exact.length ? exact : hits;
};

/** Looks only in the row that has the text of sel.row in it. */
export function byRow(snap: Snapshot, { row, ...sel }: Selector, toPress = false): Found {
  return inThatRow(rowsOf(snap), matching(snap, sel, toPress), rowMarks(snap, row!));
}
/** All that match, on any row. The one in this row may be hidden while those in other rows are not. */
export const matching = (snap: Snapshot, sel: Selector, toPress: boolean) => ({ hits: anywhere(snap, sel, toPress), hidden: innermost(snap, snap.nodes.filter((n) => !n.visible && matches(n, sel, toPress))), name: sel.name });
/** Where the text that names a row is. */
export const rowMarks = (snap: Snapshot, row: string): UiNode[] => innermost(snap, snap.nodes.filter((n) => n.visible && (says(n, 'text', row) || says(n, 'name', row) || piecesOf(n, row).length > 0)));
function inThatRow(rows: Rows, { hits, hidden }: ReturnType<typeof matching>, marks: readonly UiNode[]): Found {
  const found = rows.find(hits, marks);
  return 'hits' in found && !found.hits.length ? rows.find(hidden, marks) : found;
}
/** What a step means that names this row. The row comes first: in this one there may be none that is really called that, although there is one in another row. */
export function pick(rows: Rows, all: ReturnType<typeof matching>, marks: readonly UiNode[]): Found {
  const found = inThatRow(rows, all, marks);
  return 'hits' in found ? { ...found, hits: named(found.hits, all.name) } : found;
}

function anywhere(snap: Snapshot, sel: Selector, toPress: boolean): UiNode[] {
  const all = snap.nodes.filter((n) => matches(n, sel, toPress));
  const shown = all.filter((n) => n.visible);
  if (shown.length || toPress || sel.text === undefined) return innermost(snap, shown.length ? shown : all);
  const { text, ...rest } = sel, parts = snap.nodes.filter((n) => n.visible && n.line !== undefined && n.line !== n.text && matches(n, rest) && piecesOf(n, text).length > 0);
  return innermost(snap, parts.length ? parts : all);
}

/** Nothing on a screen is called "". A check that such a thing is not there would always pass. */
export function sound(sel: Selector): void { if (Object.values(sel).some((v) => v !== undefined && !v.trim())) throw new UsageError(say().engine.emptyWords); }

/** Keeps only the innermost of elements that are inside one another. */
export function innermost(snap: Snapshot, hits: UiNode[]): UiNode[] {
  if (hits.length < 2) return hits;
  const parents = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  const ids = new Set(hits.map((n) => n.id));
  const outer = new Set<string>();
  for (const n of hits) for (let p = n.parent; p; p = parents.get(p)) if (ids.has(p)) outer.add(p);
  return hits.filter((n) => !outer.has(n.id));
}

/** The texts of one thing in a row. What is chosen or typed into a field is not one. */
export const wordsOf = (n: UiNode): string[] => (FIELDS.has(n.role) ? [n.name ?? ''] : n.line === undefined ? [n.text ?? n.name ?? ''] : chunksOf(n.line)).map(plain).filter(Boolean);
/** Texts that may tell the row of an element from the other rows, the best ones first. */
export function rowWords(rows: Rows, hit: UiNode): string[] {
  return [...new Set(rows.around(hit).flatMap((row) => {
    const parts = rows.parts(row).filter((n) => n !== hit && n.visible && !FIELDS.has(n.role) && n.unsupported === undefined);
    // Buttons are often the same in every row.
    return [...new Set([...parts.filter((n) => !PRESSED.has(n.role)), ...parts.filter((n) => PRESSED.has(n.role))].flatMap(wordsOf))].filter((t) => /\p{L}/u.test(t) && t.length <= 60).slice(0, 4);
  }))];
}

/** Of several elements that match, a text in the row of the first one that tells it from the others. */
export function rowName(snap: Snapshot, sel: Selector, hits: readonly UiNode[], toPress = false): string | undefined {
  if (sel.row !== undefined) return undefined;
  // The title of a column is on the screen whatever the app does. A check that names its row would always pass.
  const rows = rowsOf(snap), all = matching(snap, sel, toPress), title = inTitles(snap), others = hits.filter((h) => !title(h));
  for (const hit of (others.length ? others : hits).slice(0, 3)) for (const row of rowWords(rows, hit)) { const found = pick(rows, all, rowMarks(snap, row)); if ('hits' in found && found.hits.length === 1 && found.hits[0] === hit) return row; }
  return undefined;
}

/** Similar elements to show when nothing was found. They are never tapped instead. */
export function lookalikes(snap: Snapshot, sel: Selector): UiNode[] {
  const near = (want: string | undefined, ...got: (string | undefined)[]) => want !== undefined && got.some((g) => g !== undefined && similar(want, g));
  return innermost(snap, snap.nodes.filter((n) => n.visible && (near(sel.id, n.testId) || near(sel.name ?? sel.text, n.name, n.text) || (FIELDS.has(n.role) && near(sel.field, n.name))))).slice(0, 3);
}

/** The way a step names it: Delete (Apple). */
export const titleOf = ({ row, ...sel }: Selector): string => Object.values(sel).join(' ') + (row === undefined ? '' : ` (${row})`);

export function describe(sel: Selector): string {
  if (sel.field !== undefined) return say().engine.field(sel.field) + (sel.row === undefined ? '' : ` row="${sel.row}"`);
  return (['id', 'role', 'name', 'text', 'row'] as const).filter((k) => sel[k] !== undefined).map((k) => `${k}="${sel[k]}"`).join(' ');
}

export function describeNode(n: UiNode): string {
  const b = n.bounds;
  return [n.role, n.testId && `id="${n.testId}"`, n.name ? `name="${n.name.slice(0, 60)}"` : n.text && `text="${n.text.slice(0, 60)}"`, `(${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)})`, !n.visible && n.hiddenBy && `- ${say().unseen[n.hiddenBy]}`].filter(Boolean).join(' ');
}
