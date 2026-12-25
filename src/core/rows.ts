import type { Role, Snapshot, UiNode } from './types.ts';

/** Made to be tapped. */
export const PRESSED: ReadonlySet<Role> = new Set<Role>(['button', 'link', 'tab', 'menuitem', 'option']);
/** What takes text or a choice. */
export const FIELDS: ReadonlySet<Role> = new Set<Role>(['textbox', 'combobox']);
/** What people work with. It counts as something in a row even if the app gives it no name, as with the checkboxes of many to-do lists. */
const CONTROLS: ReadonlySet<Role> = new Set<Role>([...PRESSED, ...FIELDS, 'checkbox', 'radio', 'switch']);
/** One of several in a list. */
export const ROW: ReadonlySet<Role> = new Set<Role>(['listitem', 'option', 'menuitem']);

/**
 * missing: the text is not on the screen. several: it is in more than one row. unclear: nobody can tell from the page where the row begins and ends.
 * bare: the text is only in items of a list that have nothing else, as in a menu, while what was looked for is somewhere else. The row that is meant may be gone.
 * apart: what was looked for is only in a bigger box around the row, or in the one next to it.
 */
export type Lost = 'missing' | 'several' | 'unclear' | 'bare' | 'apart';
/** alone: there is nothing in the row but the text, so it may as well be the same word in a menu. */
export type Found = { hits: UiNode[]; row: UiNode; alone?: true } | { lost: Lost };

/** A box around the text that has something else in it, too, and that is one of several. sure: the app says that it is a row. bare: it has nothing but the text, while others of its kind have more. */
interface Level { box: UiNode; sure: boolean; bare: boolean; like: (s: UiNode) => boolean }

/** The rows of one screen. */
export interface Rows { /** The boxes around an element that may be its row, from the inside to the outside. */ around(n: UiNode): UiNode[]; find(hits: readonly UiNode[], marks: readonly UiNode[]): Found; /** The separate things in a row, in the order of the page. */ parts(row: UiNode): UiNode[] }

/** Whether the app may have made two elements with the same code. A row that is chosen or sold out has a class more or less. When there are no classes, nothing speaks against it. */
function alike(a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined || a === b) return true;
  const [tag, ...mine] = a.split(/\s+/), [other, ...others] = b.split(/\s+/), [few, many] = mine.length < others.length ? [mine, others] : [others, mine];
  return tag === other && few.filter((c) => many.includes(c)).length * 2 >= few.length;
}

/** The elements in the row of a table that has the titles of its columns. */
export function inTitles(snap: Snapshot): (n: UiNode) => boolean {
  const byId = new Map(snap.nodes.map((n) => [n.id, n])), title = (n: UiNode) => /^TH\b/.test(n.kind ?? ''), plain = new Set(snap.nodes.filter((n) => n.cell !== undefined && !title(n)).map((n) => n.parent));
  return (n) => { for (let p: UiNode | undefined = n; p; p = p.parent === undefined ? undefined : byId.get(p.parent)) if (p.cell !== undefined) return title(p) && !plain.has(p.parent); return false; };
}

export function rowsOf(snap: Snapshot): Rows {
  const byId = new Map(snap.nodes.map((n) => [n.id, n])), kids = Map.groupBy(snap.nodes, (n) => n.parent);
  const up = (n: UiNode) => (n.parent === undefined ? undefined : byId.get(n.parent)), under = (n: UiNode) => kids.get(n.id) ?? [];
  const holds = (box: UiNode, n: UiNode) => { for (let p: UiNode | undefined = n; p; p = up(p)) if (p === box) return true; return false; };
  const speaks = (n: UiNode) => n.visible && (CONTROLS.has(n.role) || (!['other', 'list'].includes(n.role) && !!(n.text || n.name)));
  /** A button that shows when the mouse is over the row, or that is scrolled out of a wide table. Or a checkbox that is see-through because the app draws its own. */
  const comes = (n: UiNode) => n.hiddenBy !== undefined && CONTROLS.has(n.role);
  /** How many separate things are in each element. Parents come first in a screen, so going backwards adds up all of them. */
  const sum = new Map<string, number>(), own = new Set<UiNode>();
  for (const n of snap.nodes.toReversed()) {
    const inner = sum.get(n.id) ?? 0, mine = n.prose ? n.visible : !inner && (speaks(n) || comes(n));
    if (mine) own.add(n);
    sum.set(n.id, inner + Number(mine));
    if (n.parent !== undefined) sum.set(n.parent, (sum.get(n.parent) ?? 0) + inner + Number(mine));
  }
  const things = (n: UiNode) => sum.get(n.id) ?? 0;
  const sure = (n: UiNode) => n.row === true || ROW.has(n.role);

  const known = new Map<UiNode, Level[]>();
  const around = (mark: UiNode): Level[] => { let levels = known.get(mark); if (!levels) known.set(mark, levels = levelsOf(mark)); return levels; };
  const isBare = (box: UiNode, mark: UiNode) => things(box) - (box === mark ? 1 : things(mark)) < 1;
  /** Whether an element looks the same as this box: the same kind of box, with a text in the same place and something else. Unless the app says that they are rows, they also have to be made the same way. */
  const likeness = (box: UiNode, mark: UiNode): Level['like'] => {
    const path: UiNode[] = [], same = (a: UiNode, b: UiNode) => a.role === b.role && (sure(box) || alike(a.kind, b.kind));
    for (let p = mark; p !== box; p = up(p)!) path.unshift(p);
    return (s) => s !== box && s.visible && same(s, box) && sure(s) === sure(box) && things(s) > 1
      && path.reduce<UiNode[]>((all, p) => all.flatMap(under).filter((n) => same(n, p)), [s]).some((n) => (path.length ? n.visible && !!(n.text || n.name) : own.has(n)));
  };
  const levelsOf = (mark: UiNode): Level[] => {
    const levels: Level[] = [];
    for (let box: UiNode | undefined = mark; box && up(box); box = up(box)) {
      const bare = isBare(box, mark);
      if (box.cell !== undefined || (bare && !sure(box))) continue;
      const like = likeness(box, mark);
      if ((sure(box) && !bare) || under(up(box)!).some(like)) levels.push({ box, sure: sure(box), bare, like });
    }
    return levels;
  };

  const baseOf = (levels: Level[]) => levels.find((l) => l.sure) ?? levels[0];

  const find = (hits: readonly UiNode[], marks: readonly UiNode[]): Found => {
    if (!marks.length) return { lost: 'missing' };
    // The same words in a title or a message are no row.
    const rows = marks.map((mark) => { const levels = around(mark); return { mark, levels, base: baseOf(levels) }; }).filter((r) => r.base);
    if (!rows.length) {
      // An item of a list that has nothing but the text. It is a row all the same, as long as nothing else on the screen may belong to it.
      const items = new Set(marks.flatMap((mark) => { for (let p: UiNode | undefined = mark; p; p = up(p)) if (sure(p) && p.cell === undefined) return [p]; return []; })), [item] = items, within = item && items.size === 1 ? hits.filter((h) => holds(item, h)) : [];
      return item && items.size === 1 && (within.length || !hits.length) ? { hits: within, row: item, ...(!within.length && { alone: true as const }) } : { lost: marks.every((mark) => [...items].some((p) => holds(p, mark))) ? 'bare' : 'unclear' };
    }
    if (new Set(rows.map((r) => r.base!.box)).size > 1) return { lost: 'several' };
    // The first place with these words may be a title above the rows. The one in the row is what counts from here on.
    const { mark, levels, base } = rows[0]! as { mark: UiNode; levels: Level[]; base: Level }, all = spanned(mark, base.box), inside = hits.filter((h) => all.some((row) => holds(row, h)));
    if (inside.length) return closest(mark, base.box, inside);
    // It may be only a cell of the real row. And the state of an order is often in a line of its own below it. The numbers of the pages below a list lead to other places and say nothing about a row.
    const outer = levels.slice(levels.indexOf(base) + 1).filter((l) => l.sure || !base.sure || base.bare), beside = up(base.box)!;
    const between = (h: UiNode) => { for (let p: UiNode | undefined = h; p && !/^NAV\b/.test(p.kind ?? ''); p = up(p)) if (up(p) === beside) return !base.like(p); return false; };
    return hits.some((h) => outer.some((l) => holds(l.box, h)) || between(h)) ? { lost: 'unclear' } : { hits: [], row: base.box };
  };

  /** A cell may belong to the rows below it, too. */
  const spanned = (mark: UiNode, row: UiNode): UiNode[] => {
    let rows = 1;
    for (let p = mark; p !== row; p = up(p)!) rows = Math.max(rows, p.cell ?? 1);
    if (rows === 1) return [row];
    const all = under(up(row)!).filter(sure), at = all.indexOf(row);
    return all.slice(at, at + rows);
  };

  /**
   * A list may be in a box that is a row, too, such as the things in an order. Then a button in the bigger box may belong to another thing in it, or to the order.
   * It counts if nothing shows that the text is in a row of its own: the app does not call the box around the text an item of a list, and it is not made like the ones next to it, or the text comes first, as the name of a card does.
   * A card with its name in a list looks the same as an order without a title. Nobody can tell what its button belongs to, so it is not taken.
   */
  const closest = (mark: UiNode, row: UiNode, inside: UiNode[]): Found => {
    const wraps = (p: UiNode) => p !== mark && p.prose === true && holds(p, mark), shown = parts(row).filter((p) => p.visible && !wraps(p)), before = shown.slice(0, Math.max(0, shown.findIndex((p) => holds(mark, p) || holds(p, mark))));
    /** Whether an element has words of its own before the text, such as "Order 5" in <li>Order 5 <ul>...</ul></li>. */
    const opens = (p: UiNode) => /[\p{L}\p{N}]/u.test(before.reduce((left, b) => left.replace(b.text ?? '', ''), (p.text ?? '').split(mark.text ?? mark.name ?? '')[0]!));
    let leads = before.every((p) => PRESSED.has(p.role) || FIELDS.has(p.role) || ['checkbox', 'radio', 'switch', 'image'].includes(p.role));
    for (let p = mark; leads && p !== row; p = up(p)!) if (wraps(up(p)!) && opens(up(p)!)) leads = false;
    const titled = (p: UiNode) => { for (let q: UiNode | undefined = p; q && q !== row; q = up(q)) if (q.role === 'heading') return true; return false; };
    const named = (s: string) => s === (mark.text ?? mark.name), item = (b: UiNode) => ROW.has(b.role) || (b.row === true && !/^ARTICLE\b/.test(b.kind ?? ''));
    /**
     * Some apps make the columns of a table with the items of a list. People see them next to one another, and there are no other words in the row.
     * What was looked for has a column to itself, or the same buttons are together in the other rows, too. The things in an order are below one another, or the order has a title.
     */
    const level = (a: UiNode, b: UiNode) => { const [p, q] = [a.bounds, b.bounds]; return Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y) > Math.min(p.height, q.height) / 2 && (p.x + p.width <= q.x + 1 || q.x + q.width <= p.x + 1); };
    const says = (s: string | undefined) => /[\p{L}\p{N}]/u.test(s ?? '') && !named(s!);
    /** Links, buttons, pictures and what only screen readers say count, too: the number of an order is often a link, or the name of the box. */
    const table = (list: UiNode) => snap.nodes.every((p) => !holds(row, p) || (p !== list && holds(list, p)) || (holds(p, list) ? !own.has(p) && (p.name === p.text || !says(p.name)) : !says(p.name ?? p.text)));
    const found = (p: UiNode) => inside.some((h) => holds(h, p) || (holds(p, h) && (p.text ?? p.name) === (h.text ?? h.name))), words = (b: UiNode) => parts(b).map((p) => `${p.role} ${p.name ?? p.text ?? ''}`).join('\n');
    const column = (b: UiNode) => sure(b) && inside.some((h) => holds(b, h)) && (parts(b).every(found) || (parts(b).every((p) => CONTROLS.has(p.role)) && snap.nodes.some((x) => x.role === b.role && x !== b && !holds(row, x) && holds(up(row)!, x) && words(x) === words(b))));
    for (let box = mark; box !== row; box = up(box)!) {
      if (box.cell !== undefined) continue;
      const like = likeness(box, mark), beside = under(up(box)!).filter((s) => s !== box && s.role === box.role && alike(s.kind, box.kind)), twins = beside.filter(like);
      const here = inside.filter((h) => holds(box, h)), bare = isBare(box, mark), elsewhere = (boxes: UiNode[]) => inside.some((h) => boxes.some((b) => holds(b, h)));
      if (here.length === inside.length || (here.length && twins.length && !bare)) return { hits: here, row: box };
      if (sure(box) && !elsewhere(twins) && beside.some((b) => level(b, box) && column(b)) && table(up(box)!)) continue;
      if (elsewhere(twins) || item(box) || (!leads && sure(box)) || (!leads && !bare && (twins.length || elsewhere(beside) || before.some((p) => titled(p) && !holds(box, p))))) return { lost: 'apart' };
    }
    return { hits: inside, row };
  };

  // What is inside a field was typed or chosen by someone.
  const parts = (row: UiNode): UiNode[] => (FIELDS.has(row.role) ? (row.visible ? [row] : []) : [...(own.has(row) ? [row] : []), ...under(row).flatMap(parts)]);
  return { around: (n) => { const levels = around(n), base = baseOf(levels); return base ? levels.slice(0, levels.indexOf(base) + 1).filter((l) => !l.bare || l === base).map((l) => l.box) : []; }, find, parts };
}
