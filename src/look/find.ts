import { chunksOf } from '../core/lines.ts';
import { locate, matching, pick, rowMarks, type Selector } from '../core/locate.ts';
import { rowsOf } from '../core/rows.ts';
import type { Snapshot, UiNode } from '../core/types.ts';
import { bare, type Tree } from './elements.ts';

/** several: more than one matches before looking at which one is in front. */
export interface Found { hits: UiNode[]; several: boolean }
export type Finder = (sel: Selector, toPress: boolean) => Promise<Found>;
/** The engine's own rule for several matches when a window lies over all but one of them. */
export type Front = (sel: Selector, toPress: boolean) => Promise<Snapshot>;

/** Whatever the engine takes for the same words is also the same here. It may be the other way around, since the engine has the last word. */
const key = (s: string): string => bare(s).toLowerCase();

/**
 * Finds elements by the rules of the engine.
 * On a long table, going through all elements for each line would take minutes. The engine only gets those that have the words on them, and what is around them.
 */
export function finder(snap: Snapshot, tree: Tree, front: Front): Finder {
  const byWords = new Map<string, UiNode[]>(), place = new Map(snap.nodes.map((n, i) => [n, i])), known = new Map<string, Promise<Found>>();
  for (const n of snap.nodes) {
    const words = [n.testId, n.text, n.own, n.name, ...(n.line === undefined ? [] : chunksOf(n.line))];
    for (const w of new Set(words.flatMap((s) => (s === undefined ? [] : [key(s)])))) { const all = byWords.get(w); if (all) all.push(n); else byWords.set(w, [n]); }
  }
  const near = (sel: Selector): Snapshot => {
    const nodes = new Set<UiNode>();
    for (const n of byWords.get(key((sel.text ?? sel.field ?? sel.name ?? sel.id)!)) ?? []) for (let p: UiNode | undefined = n; p && !nodes.has(p); p = tree.parent(p)) nodes.add(p);
    return { ...snap, nodes: [...nodes].sort((a, b) => place.get(a)! - place.get(b)!) };
  };
  const look = (s: Snapshot, sel: Selector, toPress: boolean) => {
    const hits = locate(s, sel, toPress);
    // A check for a text does not count the hidden name of a picture.
    return toPress || sel.text === undefined || !hits.some((n) => n.silent) ? hits : locate({ ...s, nodes: s.nodes.filter((n) => !n.silent) }, sel).filter((n) => n.visible);
  };
  // On a table with a thousand rows, "Edit" is asked for a thousand times.
  let rows: ReturnType<typeof rowsOf> | undefined;
  const everywhere = new Map<string, ReturnType<typeof matching>>();
  const find = async (sel: Selector, toPress: boolean): Promise<Found> => {
    if (sel.row !== undefined) {
      const { row, ...rest } = sel, id = JSON.stringify([rest, toPress]), all = everywhere.get(id) ?? matching(near(rest), rest, toPress);
      everywhere.set(id, all);
      const found = pick(rows ??= rowsOf(snap), all, rowMarks(near({ text: row }), row)), hits = 'hits' in found ? found.hits : [];
      return { hits: toPress || sel.text === undefined ? hits : hits.filter((n) => !n.silent), several: hits.length > 1 };
    }
    const hits = look(near(sel), sel, toPress);
    return hits.length > 1 ? { hits: look(await front(sel, toPress), sel, toPress), several: true } : { hits, several: false };
  };
  return (sel, toPress) => {
    const id = JSON.stringify([sel, toPress]);
    let found = known.get(id);
    if (!found) known.set(id, found = find(sel, toPress));
    return found;
  };
}
