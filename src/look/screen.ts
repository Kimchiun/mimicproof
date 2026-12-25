import { plain } from '../core/alike.ts';
import { visiblePart, type App } from '../core/engine.ts';
import { chunksOf, linesOf } from '../core/lines.ts';
import { rowsOf } from '../core/rows.ts';
import { holdsValue, writings } from '../core/written.ts';
import type { Inspection, Option, Snapshot, UiNode } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { elementsOf, treeOf, type Element, type Kind, type Tree } from './elements.ts';
import { finder } from './find.ts';
import { lineOf, type Line, type Missing } from './line.ts';
import { inOrder } from './order.ts';

/** here: on the screen, or in a box on it that scrolls. beyond: further down the page or to its side. covered: behind something, even if it shows through. unseen: people cannot get to see it now. */
export type Place = 'here' | 'beyond' | 'covered' | 'unseen';
export interface Item {
  kind: Kind;
  /** Missing if it has none. */
  name?: string;
  /** Everything it shows, if that is more than its name. */
  shows?: string;
  id?: string;
  /** The line to put into a test. It was looked up on this screen and finds this element and no other. */
  use?: string;
  /** What the line goes by. */
  by?: 'text' | 'name' | 'id';
  /** The line has more of the text of a card in it than the name. */
  wide?: true;
  /** The text that the line says is in the same row, since others have the same name. */
  row?: string;
  /** That text is something that somebody wrote into the app. */
  theirs?: true;
  /** Why there is no line. withheld: it may not be shown to an AI tool. */
  missing?: Missing | 'unseen' | 'withheld';
  place: Place;
  unseen?: NonNullable<UiNode['hiddenBy']>;
  coveredBy?: string;
  disabled?: true;
  readOnly?: true;
  checked?: boolean;
  /** The field has something in it. What it is stays out of here. */
  filled?: true;
  options?: string[];
  /** Somebody wrote it into the app, in an area that is not marked as a field or that is more than a field. */
  typed?: true;
}
/** What is on one screen. Nothing in here is a secret value or something typed into a field. */
export interface Screen {
  items: Item[];
  /** Areas that cannot be read inside. */
  unreadable: string[];
  /** The screen was still changing when it was read. */
  restless: boolean;
  /** How many requests to a server had no answer yet. */
  waiting: number;
}

const SETTLE_MS = 2_000;
/** How often to look whether the server has answered. */
const POLL_MS = 100;
/** How many elements to ask about in one go. A page with thousands would take longer than an answer may take. */
const AT_ONCE = 400;

/** Reads the screen that the app shows now. patienceMs: how long to wait for answers from servers. Some apps keep a request open all the time. */
export async function readScreen(app: App, patienceMs = app.timeoutMs): Promise<Screen> {
  const { driver } = app, end = performance.now() + patienceMs, open = () => driver.calls?.().filter((c) => c.done === undefined && !c.begun).length ?? 0;
  let snap = await driver.snapshot(SETTLE_MS);
  while (open() && performance.now() < end) { await driver.waitForChange(snap.revision, POLL_MS); snap = await driver.snapshot(SETTLE_MS); }
  const waiting = open(), tree = treeOf(snap), wrote = writings(snap), floats = snap.nodes.some((n) => n.float), redact = (s: string) => app.redact(s);
  const elements = elementsOf(snap, tree), rows = rowsOf(snap), lines: Line[] = [];
  const find = finder(snap, tree, (sel, toPress) => (floats ? app['inFront'](snap, sel, toPress) : Promise.resolve(snap)));
  for (const e of elements) lines.push(await lineOf(e, { tree, redact, find, rows }));
  const seen = await inspected(app, elements.map((e, i) => ({ node: lines[i]!.node, part: e.kind === 'heading' || e.kind === 'text' ? 'text' as const : 'any' as const })).filter((a) => a.node.visible));
  // The nodes of the options do not say which heading they are under, or whether they can be chosen.
  for (const e of elements) if (e.options) e.options = optionsOf(await driver.offers?.(e.node.id, false)) ?? e.options;
  const over = overOf(snap, tree, wrote), items = elements.map((e, i) => { const { node } = lines[i]!; return { node: node.id, item: itemOf(e, lines[i]!, snap, seen.get(node), over(node), redact, wrote) }; });
  return { items: inOrder(snap, items), unreadable: (snap.unseen ?? []).map((u) => u.what), restless: !snap.settled && !snap.calm, waiting };
}

/** The options as people read them. If several have the same words, the heading they are under comes first. */
function optionsOf(all: Option[] | undefined): string[] | undefined {
  const m = say().look;
  return all?.filter((o) => plain(o.label)).map((o) => { const label = plain(o.label), named = o.group && all.some((x) => x !== o && plain(x.label) === label) ? `${plain(o.group)} > ${label}` : label; return o.off ? m.optionOff(named) : named; });
}

/** The window or layer that lies over an element. People may see through it, but a tap lands on it. Undefined if there is none with text in it. Empty if people wrote all of its text. */
function overOf(snap: Snapshot, tree: Tree, wrote: ReadonlySet<string>): (n: UiNode) => string | undefined {
  const byLine = new Map<string, UiNode[]>(), lines = linesOf(snap).flatMap(({ node, raw }) => { const text = chunksOf(raw)[0]; return node.visible && text && !holdsValue(`"${text}"`, wrote) ? [{ node, text }] : []; });
  for (const w of snap.nodes) for (const id of w.covers ?? []) byLine.set(id, [...byLine.get(id) ?? [], w]);
  return (n) => {
    if (!byLine.size) return undefined;
    const x = n.bounds.x + n.bounds.width / 2, y = n.bounds.y + n.bounds.height / 2;
    for (let p: UiNode | undefined = n; p; p = tree.parent(p)) {
      if (p.line === undefined) continue;
      const w = byLine.get(p.id)?.find(({ bounds: b }) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height);
      if (!w) return undefined;
      const words = plain(w.name ?? lines.find((l) => tree.inside(l.node, w))?.text ?? w.text ?? '');
      return words && !holdsValue(`"${words}"`, wrote) ? `"${words}"` : '';
    }
    return undefined;
  };
}

async function inspected(app: App, asked: { node: UiNode; part: 'text' | 'any' }[]): Promise<Map<UiNode, Inspection>> {
  const found = new Map<UiNode, Inspection>();
  for (const [part, all] of Map.groupBy(asked, (a) => a.part)) {
    const nodes = [...new Set(all.map((a) => a.node))];
    for (let i = 0; i < nodes.length; i += AT_ONCE) { const some = nodes.slice(i, i + AT_ONCE); (await app.driver.inspect(some.map((n) => n.id), part)).forEach((r, k) => found.set(some[k]!, r)); }
  }
  return found;
}

/** Puts one element into words that can leave the tool. */
export function itemOf(e: Element, line: Line, snap: Snapshot, seen: Inspection | undefined, over: string | undefined, redact: (s: string) => string, wrote: ReadonlySet<string> = new Set()): Item {
  const { kind, node } = e, at = line.node, found = 'use' in line ? line : undefined, name = (found?.wide ? undefined : found?.name) ?? e.names[0], field = kind === 'field' || kind === 'password' || kind === 'file' || kind === 'select';
  const unseen = at.visible ? (seen?.unreached ? 'cut' : undefined) : at.hiddenBy ?? 'cut';
  const place: Place = unseen ? 'unseen' : seen?.covered === 'yes' || over !== undefined ? 'covered' : visiblePart(at.bounds, snap.viewport) ? 'here' : 'beyond';
  // A button that comes up when the mouse is over it can be tapped, and one behind a window is still the right one. A check for a text that people cannot see now would only fail.
  const words = kind === 'heading' || kind === 'text', works = words ? !unseen && seen?.covered !== 'yes' : !unseen || (unseen === 'faint' && at.faint === true), by = over || seen?.by;
  const shows = e.whole !== name ? e.whole : undefined;
  return {
    kind, ...(name !== undefined && { name: redact(name) }), ...(shows !== undefined && { shows: redact(shows) }),
    ...(node.testId !== undefined && redact(node.testId) === node.testId && { id: node.testId }),
    ...(found && works ? { use: found.use, by: found.by, ...(found.wide && { wide: true as const }), ...(found.row !== undefined && { row: found.row, ...(holdsValue(`"${found.row}"`, wrote) && { theirs: true as const }) }) } : { missing: 'missing' in line ? line.missing : 'unseen' }),
    place, ...(unseen && { unseen }), ...(place === 'covered' && by !== undefined && { coveredBy: redact(by) }),
    ...(!at.enabled && !words && { disabled: true }), ...((kind === 'field' || kind === 'password') && !node.editable && { readOnly: true }),
    ...(node.checked !== undefined && { checked: node.checked }), ...(field && kind !== 'select' && node.value && { filled: true }), ...(e.options && { options: e.options.map(redact) }), ...(e.typed && { typed: true as const }),
  };
}
