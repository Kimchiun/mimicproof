import { plain, reads } from '../core/alike.ts';
import { locate, type Selector } from '../core/locate.ts';
import { closerOf } from '../core/popups.ts';
import { rowsOf } from '../core/rows.ts';
import type { Snapshot, UiNode } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { CANCEL, CLOSE, CLOSING } from '../i18n/ko.ts';
import { elementsOf, treeOf, type Element } from '../look/elements.ts';
import { lineNow, targetOf, type Judge } from '../look/line.ts';

/** A button in a window, with what to write to tap it. */
export interface Way {
  name: string;
  /** Its name says that it closes the window and does nothing else. */
  closes: boolean;
  /** The step for a test file, and what it looks for. Missing if there is no step that is sure to find this button and no other. */
  step?: { use: string; target: Selector };
  /** For the list of windows in the config file. Missing if the window would not be closed with it. */
  popup?: { visible: string; tap: Selector };
}
/** Something that floats above the page. */
export interface Window {
  text: string;
  /** The names of all buttons in it that can be tapped. */
  buttons: string[];
  /** The first few of them that can be tapped with a line of ours, the ones that only close the window before the others. Looked up when it is asked for, since that takes seconds on a page with thousands of elements. */
  ways(): Way[];
}

/** How many buttons to give a step for, and how many to look at for that. A layer around the whole page can hold hundreds. */
const MOST = 3, TRIED = 12;
/** Stands for the element that the test is waiting for. It is behind the window, so nothing in the window is it. */
const BEHIND: Selector = { id: '\0' };

/**
 * Names that say "close this" or "not now" in English and Korean, and nothing else besides. "Cancel" is one, "Cancel order" is not.
 * This list only has to hold what is clear. A button that is not in it is still shown, but with a warning.
 */
const CLOSES = new RegExp(`^(?:${[
  '[x\u00D7\u2715\u2716\u2717\u2A2F]', '(?:close|dismiss)(?: (?:this|the))?(?: (?:window|dialog|popup|message|notice|banner|ad))?', 'cancel', 'no', 'no,? thank(?:s| you)', 'not (?:now|today)', '(?:maybe )?later', "(?:do not|don't) show (?:this |it )?(?:again|today)", CLOSING,
].join('|')})[.!]?(?: ?[\u00D7\u2715\u2716\u2717\u2A2F])?$`, 'iu');
/** "Cancel this order?" with a button "Cancel", or "Close your account?" with "Close": then the button does what the window asks about. */
const ASKED = [new RegExp(`(?<!\\p{L})cancel|${CANCEL}`, 'iu'), new RegExp(`(?<!\\p{L})clos(?:e|ing)|${CLOSE}`, 'iu')];
export const closes = (name: string, words: readonly string[]): boolean => CLOSES.test(plain(name)) && !ASKED.some((it) => it.test(name) && words.some((w) => it.test(w)));

/** clean: gets a text ready to be shown, without secrets. behind: the elements that a window lies over. */
export function windowsOf(snap: Snapshot, behind: ReadonlySet<UiNode>, clean: (s: string) => string): Window[] {
  const floats = snap.nodes.filter((n) => n.visible && n.float);
  if (!floats.length) return [];
  const tree = treeOf(snap), all = elementsOf(snap, tree).filter((e) => e.node.visible);
  // A value that was hidden cannot be written into a test.
  const redact = (s: string) => (s.includes(say().hidden) ? '' : clean(s));
  // When the test runs, the engine leaves out what the window hides. Here it is known only from the kept screen.
  const find = (sel: Selector, toPress: boolean) => { const hits = locate(snap, sel, toPress), front = hits.filter((n) => !behind.has(n)); return { hits: front.length === 1 ? front : hits, several: hits.length > 1 }; };
  const popupOf = (e: Element, words: readonly string[], judge: Omit<Judge, 'find'>): Way['popup'] => {
    for (const visible of words.slice(0, MOST)) {
      if (redact(visible) !== visible) continue;
      // The config file has rules of its own: it only looks inside the window. So its own code decides.
      const line = lineNow(e, { ...judge, find: (tap) => { const found = closerOf(snap, { visible: { text: visible }, tap }, BEHIND); return { hits: found && 'tap' in found ? [found.tap] : [], several: false }; } }), tap = 'use' in line ? targetOf(line.use) : undefined;
      if (tap) return { visible, tap };
    }
    return undefined;
  };
  return floats.map((w) => {
    const inside = all.filter((e) => tree.inside(e.node, w)), words = inside.filter((e) => e.kind === 'heading' || e.kind === 'text').flatMap((e) => e.names.slice(0, 1));
    const buttons = inside.filter((e) => e.kind === 'button' && e.node.enabled && e.names.length), sure = (e: Element) => [e.names[0]!, e.node.name].every((name) => !name || closes(name, words));
    let ways: Way[] | undefined;
    const look = () => {
      const found: Way[] = [], judge = { tree, rows: rowsOf(snap), redact };
      for (const e of [...buttons.filter(sure), ...buttons.filter((e) => !sure(e))].slice(0, TRIED)) {
        const name = clean(e.names[0]!);
        if (found.length === MOST) break;
        if (found.some((o) => reads(o.name, name))) continue;
        const line = lineNow(e, { ...judge, find }), target = 'use' in line ? targetOf(line.use) : undefined, step = 'use' in line && target ? { use: line.use, target } : undefined, popup = popupOf(e, words, judge);
        if (step || popup) found.push({ name, closes: sure(e), step, popup });
      }
      return found;
    };
    return { text: clean(w.text ?? ''), buttons: [...new Set(buttons.map((e) => clean(e.names[0]!)))], ways: () => (ways ??= look()) };
  });
}

/** What to look for, as it is written in the config file or in a test in TypeScript. value: writes one text there. */
export const written = (sel: Selector, value: (s: string) => string): string => `{ ${Object.entries(sel).map(([k, v]) => `${k}: ${value(v!)}`).join(', ')} }`;
