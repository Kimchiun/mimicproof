import type { Rect, Snapshot } from '../core/types.ts';

/** Boxes that overlap by less than this are still one below the other. */
const OVERLAP = 3;
interface Part<T> { box: Rect; all: T[] }

const right = (b: Rect) => b.x + b.width, bottom = (b: Rect) => b.y + b.height;
const around = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, width: Math.max(right(a), right(b)) - x, height: Math.max(bottom(a), bottom(b)) - y }; };

/** Splits into groups with a gap between them. */
function split<T>(parts: Part<T>[], from: (b: Rect) => number, to: (b: Rect) => number): Part<T>[][] {
  const groups: Part<T>[][] = [];
  let end = -Infinity;
  for (const p of [...parts].sort((a, b) => from(a.box) - from(b.box))) {
    if (from(p.box) >= end - OVERLAP) groups.push([p]); else groups.at(-1)!.push(p);
    end = Math.max(end, to(p.box));
  }
  return groups;
}
function sorted<T>(parts: Part<T>[]): Part<T>[] {
  if (parts.length < 2) return parts;
  for (const groups of [split(parts, (b) => b.y, bottom), split(parts, (b) => b.x, right)]) if (groups.length > 1) return groups.flatMap(sorted);
  return [...parts].sort((a, b) => a.box.y - b.box.y);
}

/** From top to bottom, and from left to right within a row. What is in one box stays together, so that a menu at the side does not get mixed with the page next to it. */
export function inOrder<T>(snap: Snapshot, items: readonly { node: string; item: T }[]): T[] {
  const own = Map.groupBy(items, (i) => i.node), parts = new Map<string | undefined, Part<T>[]>();
  // Parents come before their children, so going backwards every box is complete when its turn comes.
  for (const n of [...snap.nodes].reverse()) {
    const mine = own.get(n.id)?.map((i) => i.item) ?? [], inner = sorted((parts.get(n.id) ?? []).reverse());
    if (!mine.length && !inner.length) continue;
    const box = inner.reduce<Rect | undefined>((b, p) => (b ? around(b, p.box) : p.box), mine.length ? n.bounds : undefined)!, up = parts.get(n.parent) ?? [];
    up.push({ box, all: [...mine, ...inner.flatMap((p) => p.all)] });
    parts.set(n.parent, up);
  }
  return sorted((parts.get(undefined) ?? []).reverse()).flatMap((p) => p.all);
}
