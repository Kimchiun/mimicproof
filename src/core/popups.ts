import { locate, type Selector } from './locate.ts';
import type { Snapshot, UiNode } from './types.ts';

/** A window that only comes up now and then, such as an offer. */
export interface Popup {
  /** Something that shows that it is there. */
  visible: Selector;
  /** What closes it. Only looked for inside the window. */
  tap: Selector;
  /** The window itself, for when the page does not show where it begins and ends. */
  in?: Selector;
}

/** unclear: nobody can tell where the window begins and ends. none, several: what closes it is not in the window, or is there more than once. named: no button there shows this text, but a picture button has it as its name. */
export type NotClosed = 'unclear' | 'none' | 'several' | 'named';

/** A box that takes up more of the screen than this may just as well be the page itself. */
const MOST = 0.6;

/** What to tap to close this window. Undefined if it is not there, or if the step that is waiting looks for something inside it. */
export function closerOf(snap: Snapshot, popup: Popup, keep: Selector): { tap: UiNode } | { why: NotClosed } | undefined {
  const mark = locate(snap, popup.visible).find((n) => n.visible);
  if (!mark) return undefined;
  const byId = new Map(snap.nodes.map((n) => [n.id, n])), up = (n: UiNode) => (n.parent === undefined ? undefined : byId.get(n.parent));
  const holds = (box: UiNode, n: UiNode) => { for (let p: UiNode | undefined = n; p; p = up(p)) if (p === box) return true; return false; };
  const boxes: UiNode[] = [];
  if (popup.in) boxes.push(...locate(snap, popup.in).filter((n) => holds(n, mark)));
  else {
    const all = snap.viewport.width * snap.viewport.height;
    // A box that lies over the lines of something else is on top of the page. Apps also fix their whole page or its largest part to the screen, and such a box has nothing under it.
    for (let box: UiNode | undefined = mark; box; box = up(box)) if (box.float === 'dialog' || box.covers?.length || (box.float === 'fixed' && box.bounds.width * box.bounds.height < MOST * all)) boxes.push(box);
  }
  if (!boxes.length) return { why: 'unclear' };
  const outer = boxes.at(-1)!;
  if (locate(snap, keep).some((n) => holds(outer, n))) return undefined;
  const taps = locate(snap, popup.tap, true).filter((n) => n.visible);
  // The button may be next to the box with the text, but still in the layer around both.
  for (const box of boxes) { const inside = taps.filter((n) => holds(box, n)); if (inside.length) return inside.length > 1 ? { why: 'several' } : { tap: inside[0]! }; }
  const { text, ...rest } = popup.tap, named = text !== undefined && !Object.keys(rest).length && locate(snap, { role: 'button', name: text }).some((n) => n.visible && holds(outer, n));
  return { why: named ? 'named' : 'none' };
}
