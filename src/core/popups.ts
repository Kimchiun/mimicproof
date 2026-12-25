import { besides, linesOf, textOf } from './lines.ts';
import { locate, locateAll, named, titleOf, type Selector } from './locate.ts';
import { mistyped } from './similar.ts';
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
/** How much of a long line is compared with the words of the config file. */
const LONGEST = 200;

/** Letters of a language that puts spaces between its words. */
const LETTER = /[\p{L}\p{N}]/u, UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
const splits = (a = '', b = ''): boolean => LETTER.test(a) && LETTER.test(b) && !UNSPACED.test(a) && !UNSPACED.test(b);
/** Whether these words are in the text, from the beginning of a word on. "Offer" is in "Offers for you", but "ok" is not in "cookies". */
function inside(words: string, text: string): boolean {
  for (let i = text.indexOf(words); words && i >= 0; i = text.indexOf(words, i + 1)) if (!splits(text[i - 1], words[0])) return true;
  return false;
}
/** Whether a line of the window may be what the config file means. If the line is the shorter one, it has to be most of the words. Otherwise "Address" would do for "Is this still your address?". */
function meant(words: string, line: string): boolean {
  const [w, l] = [words, line].map((s) => s.toLowerCase().replace(/\s+/g, ' ').trim()) as [string, string];
  return mistyped(w, l) || inside(w, l) || (l.length * 2 >= w.length && inside(l, w));
}

/** The elements around another one, by their ids. */
const around = (snap: Snapshot) => {
  const byId = new Map(snap.nodes.map((n) => [n.id, n])), up = (n: UiNode) => (n.parent === undefined ? undefined : byId.get(n.parent));
  return { up, holds: (box: UiNode, n: UiNode): boolean => { for (let p: UiNode | undefined = n; p; p = up(p)) if (p === box) return true; return false; } };
};
/** A box that lies over the lines of something else is on top of the page. Apps also fix their whole page or its largest part to the screen, and such a box has nothing under it. */
const over = (snap: Snapshot, box: UiNode): boolean => box.float === 'dialog' || !!box.covers?.length || (box.float === 'fixed' && box.bounds.width * box.bounds.height < MOST * snap.viewport.width * snap.viewport.height);

/** The text of the window that lies over an element, for when none of the windows in the config file is there. near: one of those that is written a little differently, and the line of the window that it may mean. */
export function unlisted(snap: Snapshot, popups: readonly Popup[], behind: Selector): { lines: string[]; near?: { popup: Popup; line: string } } | undefined {
  if (popups.some((p) => locate(snap, p.visible).some((n) => n.visible))) return undefined;
  const { holds } = around(snap), hidden = locate(snap, behind)[0];
  if (!hidden) return undefined;
  const x = hidden.bounds.x + hidden.bounds.width / 2, y = hidden.bounds.y + hidden.bounds.height / 2;
  // What lies over the element may only be the layer behind the window. But a bar that is fixed to an edge of the screen has to be right there.
  const boxes = snap.nodes.filter(({ bounds: b, ...n }) => n.visible && (n.float === 'dialog' || n.covers?.length || (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height))).filter((n) => over(snap, n) && !holds(n, hidden));
  const all = linesOf(snap).filter((l) => l.node.visible && boxes.some((b) => holds(b, l.node))).sort((a, b) => a.node.bounds.y - b.node.bounds.y || a.node.bounds.x - b.node.bounds.x).map((l) => { const button = l.node.role === 'button'; return { button, text: button ? textOf(l.raw) : besides(l.raw) }; }).filter((l) => l.text);
  if (!all.length) return undefined;
  const lines = [...new Set(all.map((l) => l.text))];
  for (const popup of popups) {
    if (popup.visible.id !== undefined) continue;
    // Every window has an "OK", also the one with an error. So a button says nothing about which window it is.
    const words = popup.visible.text ?? popup.visible.name ?? titleOf(popup.visible), line = all.find((l) => l.button === (popup.visible.role === 'button') && meant(words, l.text.slice(0, LONGEST)));
    if (line) return { lines, near: { popup, line: line.text } };
  }
  return { lines };
}

/** The boxes of this window, from the inside out. Undefined if it is not there. */
function boxesOf(snap: Snapshot, popup: Popup): UiNode[] | undefined {
  const mark = locate(snap, popup.visible).find((n) => n.visible), { up, holds } = around(snap), boxes: UiNode[] = [];
  if (!mark) return undefined;
  if (popup.in) return locate(snap, popup.in).filter((n) => holds(n, mark));
  for (let box: UiNode | undefined = mark; box; box = up(box)) if (over(snap, box)) boxes.push(box);
  return boxes;
}
/** Whether an element is in this window. */
export const inPopup = (snap: Snapshot, popup: Popup, n: UiNode): boolean => { const outer = boxesOf(snap, popup)?.at(-1); return outer !== undefined && around(snap).holds(outer, n); };

/** What to tap to close this window. Undefined if it is not there, or if the step that is waiting looks for something inside it. known: the test has just checked the text of the window, so it means what is in there. */
export function closerOf(snap: Snapshot, popup: Popup, keep: Selector, known = false): { tap: UiNode } | { why: NotClosed } | undefined {
  const boxes = boxesOf(snap, popup), { holds } = around(snap);
  if (!boxes) return undefined;
  if (!boxes.length) return { why: 'unclear' };
  const outer = boxes.at(-1)!, wanted = locate(snap, keep);
  // Such a window only comes up now and then. If the page has what the step looks for, too, the step means the same as on a day without the window.
  if (wanted.some((n) => holds(outer, n)) && (known || !wanted.some((n) => n.visible && !holds(outer, n)))) return undefined;
  const taps = locateAll(snap, popup.tap, true).filter((n) => n.visible);
  // The button may be next to the box with the text, but still in the layer around both. Its name is only compared with those in the same box.
  for (const box of boxes) { const inside = named(taps.filter((n) => holds(box, n)), popup.tap.name); if (inside.length) return inside.length > 1 ? { why: 'several' } : { tap: inside[0]! }; }
  const { text, ...rest } = popup.tap, picture = text !== undefined && !Object.keys(rest).length && locate(snap, { role: 'button', name: text }).some((n) => n.visible && holds(outer, n));
  return { why: picture ? 'named' : 'none' };
}
