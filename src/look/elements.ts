import { plain, reads } from '../core/alike.ts';
import { chunksOf, linesOf } from '../core/lines.ts';
import { FIELDS, PRESSED } from '../core/locate.ts';
import type { Role, Snapshot, UiNode } from '../core/types.ts';

export type Kind = 'button' | 'link' | 'tab' | 'menuitem' | 'option' | 'field' | 'password' | 'file' | 'select' | 'checkbox' | 'radio' | 'switch' | 'heading' | 'text';

/** Something on the screen that a test may want to name. */
export interface Element {
  kind: Kind;
  /** For a text, the element whose line it is in. */
  node: UiNode;
  /** What people would call it, the best one first. Empty if nothing on it can be read. */
  names: string[];
  /** The button is a card with several texts. The ones that are not its name are listed as texts of their own. */
  card?: boolean;
  /** Everything it shows, if that is a little more than its name: "Cart 3". */
  whole?: string;
  /** The options of a select box. */
  options?: string[];
  /** The name that a test would have to use has the content of the field in it. */
  told?: true;
  /** It is made of what somebody wrote into the app: a heading in a comment, the title of a page that people can change right there. */
  typed?: true;
}

const TOGGLES: ReadonlySet<Role> = new Set<Role>(['checkbox', 'radio', 'switch']);
/** Without a letter or a number it is an arrow, a dot or a line between two texts. */
const says = /[\p{L}\p{N}]/u, letter = /\p{L}/u;
/** What changes from day to day, or the letter of an icon font. */
const passing = /[\p{N}\p{Co}]/u;
/** Labels often end with a colon or a star for "required". */
export const bare = (s: string): string => plain(s).replace(/^[*:\s]+|[*:\s]+$/g, '');

/** The family tree of a screen. */
export interface Tree { parent(n: UiNode): UiNode | undefined; inside(n: UiNode, box: UiNode): boolean; /** The button, field or checkbox that it is part of, or is itself. */ control(n: UiNode): UiNode | undefined }

export function treeOf(snap: Snapshot): Tree {
  const byId = new Map(snap.nodes.map((n) => [n.id, n])), parent = (n: UiNode) => (n.parent === undefined ? undefined : byId.get(n.parent));
  // Some select boxes are a box with that role around the real field.
  const wraps = new Set<UiNode>();
  for (const n of snap.nodes) if (n.editable) for (let p = parent(n); p; p = parent(p)) if (FIELDS.has(p.role) && !p.editable) wraps.add(p);
  const known = new Map<UiNode, UiNode | undefined>();
  const control = (n: UiNode): UiNode | undefined => {
    if (known.has(n)) return known.get(n);
    const up = parent(n), above = up && control(up), own = PRESSED.has(n.role) || TOGGLES.has(n.role) || (FIELDS.has(n.role) && !wraps.has(n));
    // What is inside a field is what someone typed or chose.
    const found = above && FIELDS.has(above.role) ? above : own ? n : above;
    known.set(n, found);
    return found;
  };
  for (const n of snap.nodes) control(n); // Parents come first, so this never goes deep.
  return { parent, control, inside: (n, box) => { for (let p: UiNode | undefined = n; p; p = parent(p)) if (p === box) return true; return false; } };
}

const kindOf = (n: UiNode): Kind =>
  !FIELDS.has(n.role) ? n.role as Kind
  : n.unsupported === 'upload' ? 'file' : n.secure ? 'password' : n.unsupported === 'choose' || (n.role === 'combobox' && !n.editable) ? 'select' : 'field';

/** Lists what is on the screen, in the order of the page. Leaves out what the app keeps in the page without drawing it. */
export function elementsOf(snap: Snapshot, tree = treeOf(snap)): Element[] {
  const drawn = (n: UiNode) => n.visible || n.hiddenBy !== undefined;
  /** The texts of each line, by the button they are in. */
  const lines = linesOf(snap).filter((l) => l.node.visible).map((l) => ({ node: l.node, texts: chunksOf(l.raw).filter((t) => says.test(t)), control: tree.control(l.node), heading: headingOf(l.node, tree) }));
  const inner = Map.groupBy(lines, (l) => l.control), found = new Map<UiNode, Element>();
  for (const n of snap.nodes) {
    if (tree.control(n) === n && drawn(n)) found.set(n, FIELDS.has(n.role) ? fieldOf(n, snap, tree) : pressedOf(n, inner.get(n) ?? []));
    else if (n.role === 'heading' && drawn(n) && says.test(n.text ?? n.name ?? '')) found.set(n, { kind: 'heading', node: n, names: [plain(n.text ?? n.name!)] });
  }
  // The title of a card is its name already.
  for (const e of [...found.values()]) if (e.kind === 'heading') { const card = tree.control(e.node); if (card && found.get(card)?.names[0] === e.names[0]) found.delete(e.node); }

  const labels = new Set([...found.values()].filter((e) => FIELDS.has(e.node.role) || TOGGLES.has(e.node.role)).flatMap((e) => e.names.map(bare)));
  /** The words of the links in a line. A menu is one line of links, and that is no text of its own. */
  const links = Map.groupBy([...found.values()].filter((e) => PRESSED.has(e.kind as Role) && e.node.line === undefined), (e) => lineOf(e.node, tree));
  const texts = lines.flatMap(({ node, texts, control, heading }): [UiNode, Element][] => {
    if (heading || (control && FIELDS.has(control.role))) return [];
    const card = control && found.get(control), linked = links.get(node)?.map((e) => plain(e.node.text ?? '')).filter(Boolean) ?? [];
    if (control && !card?.card) return [];
    return texts.filter((t) => t !== card?.names[0] && !labels.has(bare(t)) && says.test(linked.reduce((left, l) => left.replace(l, ' '), t))).map((t) => [node, { kind: 'text', node, names: [t] }]);
  });
  const own = Map.groupBy(texts, ([n]) => n), all = snap.nodes.flatMap((n) => [...(found.has(n) ? [found.get(n)!] : []), ...(own.get(n)?.map(([, e]) => e) ?? [])]);
  const areas = snap.nodes.filter((n) => n.rich && !tree.parent(n)?.rich && n.text);
  if (areas.length) for (const e of all) {
    // A long name was cut off, and nobody knows what the end was.
    const has = (a: UiNode) => [...e.names, e.whole].some((w) => w !== undefined && (w.includes(plain(a.text!).slice(0, 16)) || w.endsWith('…')));
    if (e.node.called || (!FIELDS.has(e.node.role) && (e.node.rich || areas.some((a) => tree.inside(a, e.node) && has(a))))) e.typed = true;
  }
  return all;
}

const headingOf = (n: UiNode, tree: Tree): boolean => { for (let p: UiNode | undefined = n; p; p = tree.parent(p)) if (p.role === 'heading') return true; return false; };
const lineOf = (n: UiNode, tree: Tree): UiNode | undefined => { let p: UiNode | undefined = n; while (p && p.line === undefined) p = tree.parent(p); return p; };

/** The value of a field is never read here, only whether there is one. */
function fieldOf(n: UiNode, snap: Snapshot, tree: Tree): Element {
  const kind = kindOf(n), given = plain(n.name ?? ''), label = labelOf(n, given, snap, tree), name = bare(label);
  const options = kind === 'select' && n.unsupported === 'choose' ? snap.nodes.filter((o) => o !== n && o.unsupported === 'choose' && o.text && tree.control(o) === n).map((o) => plain(o.text!)) : [];
  return { kind, node: n, names: name ? [name] : [], ...(options.length && { options }), ...(label !== given && { told: true as const }) };
}
/** Browsers count the content of a <textarea> and the options of a <select> as words of the label around them. Takes the name back to what the label shows. */
function labelOf(n: UiNode, given: string, snap: Snapshot, tree: Tree): string {
  if (!given) return given;
  let label = given;
  const value = plain(n.value ?? '');
  if (value && label !== value && label.includes(value)) label = plain(label.replace(value, ' '));
  for (let box = tree.parent(n); box; box = tree.parent(box)) {
    const around = box, shown = plain(box.text ?? '');
    if (!shown) continue;
    if (!label.includes(shown)) break;
    // Words that only screen readers get are part of the label. Whatever is left then is from inside the field.
    const hidden = snap.nodes.filter((h) => h !== n && !h.visible && h.text && tree.control(h) !== n && tree.inside(h, around)).map((h) => plain(h.text!)), rest = hidden.reduce((left, h) => left.replace(h, ' '), label.replace(shown, ' '));
    if (says.test(rest)) label = shown;
  }
  return label;
}

function pressedOf(n: UiNode, lines: { node: UiNode; texts: string[]; heading: boolean }[]): Element {
  const kind = kindOf(n), given = n.name && !reads(n.name, n.text) ? [plain(n.name)] : [], text = plain(n.text ?? ''), pieces = lines.flatMap((l) => l.texts.map((t) => ({ t, heading: l.heading })));
  const named = pieces.filter((p) => letter.test(p.t)).sort((a, b) => Number(b.heading) - Number(a.heading)).map((p) => p.t);
  // A card shows its price or a status next to its name. The name alone is easier to read, and still right when the price changes.
  if (pieces.length > 1 && named.length) return { kind, node: n, names: [...new Set([...named, ...given, text])], card: true };
  const own = plain(n.own ?? '');
  if (letter.test(own) && own !== text && text.includes(own) && passing.test(text.replace(own, ''))) return { kind, node: n, names: [...new Set([own, ...given, text])], whole: text };
  // "×" says less than the name that was given to it.
  const all = says.test(text) ? [text, ...given] : [...given, text];
  return { kind, node: n, names: all.filter(Boolean) };
}
