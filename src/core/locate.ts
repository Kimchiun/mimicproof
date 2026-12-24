import { say } from '../i18n/index.ts';
import { plain, reads } from './alike.ts';
import { chunksOf } from './lines.ts';
import { similar } from './similar.ts';
import type { Role, Snapshot, UiNode } from './types.ts';

export interface Selector { id?: string; role?: Role; name?: string; text?: string; /** The label of a field. */ field?: string }

/** Made to be tapped. */
export const PRESSED: ReadonlySet<Role> = new Set<Role>(['button', 'link', 'tab']);
/** Roles whose name can be written either as the screen reader name or as the visible text. Headings sometimes hide their text and draw a logo. */
const NAMED: ReadonlySet<Role> = new Set<Role>([...PRESSED, 'heading']);
export const FIELDS: ReadonlySet<Role> = new Set<Role>(['textbox', 'combobox']);
/** Drops the required mark and colon that labels often have. "Recipient *" is the same as "Recipient". */
const label = (s: string | undefined) => s && plain(s).replace(/^[*:\s]+|[*:\s]+$/g, '').toLowerCase();

/** toPress: looks for something to tap. A button with a badge, such as "Cart 3", is also found by the "Cart" written directly in it. */
export function matches(node: UiNode, sel: Selector, toPress = false): boolean {
  if (sel.id !== undefined && node.testId !== sel.id) return false;
  if (sel.role !== undefined && node.role !== sel.role) return false;
  if (sel.name !== undefined && !reads(node.name, sel.name) && !(NAMED.has(node.role) && reads(node.text, sel.name))) return false;
  if (sel.text !== undefined && !reads(node.text, sel.text) && !(toPress && reads(node.own, sel.text))) return false;
  if (sel.field !== undefined && !(FIELDS.has(node.role) && label(node.name) === label(sel.field))) return false;
  return true;
}

/**
 * Returns every element that matches. If some of them are visible, only those are returned.
 * When searching by text, if a parent and a child have the same text, only the innermost one is kept.
 * When not looking for something to tap, and no element has exactly this text, it also looks at the pieces between buttons and line breaks: the "Banana" in "Banana [Remove]".
 */
export function locate(snap: Snapshot, sel: Selector, toPress = false): UiNode[] {
  const all = snap.nodes.filter((n) => matches(n, sel, toPress));
  const shown = all.filter((n) => n.visible);
  if (shown.length || toPress || sel.text === undefined) return innermost(snap, shown.length ? shown : all);
  const { text, ...rest } = sel, parts = snap.nodes.filter((n) => n.visible && n.line !== undefined && /[\n\u0001]/.test(n.line) && matches(n, rest) && chunksOf(n.line).some((t) => reads(t, text)));
  return innermost(snap, parts.length ? parts : all);
}

/** Keeps only the innermost of elements that are inside one another. */
export function innermost(snap: Snapshot, hits: UiNode[]): UiNode[] {
  if (hits.length < 2) return hits;
  const parents = new Map(snap.nodes.map((n) => [n.id, n.parent]));
  const ids = new Set(hits.map((n) => n.id));
  const outer = new Set<string>();
  for (const n of hits) for (let p = n.parent; p; p = parents.get(p)) if (ids.has(p)) outer.add(p);
  return hits.filter((n) => !outer.has(n.id));
}

/** Similar elements to show when nothing was found. They are never tapped instead. */
export function lookalikes(snap: Snapshot, sel: Selector): UiNode[] {
  const near = (want: string | undefined, ...got: (string | undefined)[]) => want !== undefined && got.some((g) => g !== undefined && similar(want, g));
  return innermost(snap, snap.nodes.filter((n) => n.visible && (near(sel.id, n.testId) || near(sel.name ?? sel.text, n.name, n.text) || (FIELDS.has(n.role) && near(sel.field, n.name))))).slice(0, 3);
}

export function describe(sel: Selector): string {
  if (sel.field !== undefined) return say().engine.field(sel.field);
  return (['id', 'role', 'name', 'text'] as const).filter((k) => sel[k] !== undefined).map((k) => `${k}="${sel[k]}"`).join(' ');
}

export function describeNode(n: UiNode): string {
  const b = n.bounds;
  return [n.role, n.testId && `id="${n.testId}"`, n.name ? `name="${n.name.slice(0, 60)}"` : n.text && `text="${n.text.slice(0, 60)}"`, `(${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)})`, !n.visible && n.hiddenBy && `- ${say().unseen[n.hiddenBy]}`].filter(Boolean).join(' ');
}
