import { say } from '../i18n/index.ts';
import type { Driver, Point, Rect, Roll, Snapshot } from './types.ts';

/** What has been seen so far in one scrolling box. Positions are in pixels from the very top. */
interface Tract {
  id: string; box: Rect; pos: number; max: number;
  /** Both ends of the range seen without gaps. */ lo: number; hi: number;
  /** How far it failed to move although it was scrolled. */ stuck: Record<Way, number>;
  /** Where it should be after the scroll. */ want?: number;
  /** Only set while it is on the screen. */ roll?: Roll;
  turns: number;
}
type Way = 'up' | 'down';

/** How many scrolls the first round makes. It doubles with every round. */
const FIRST = 4;
/** Scroll by this much of the box height at a time. No row may be skipped, even in lists that only draw the rows in view. */
const STEP = 0.8;
/** When this much has added up without any movement, it is the end. A plain stop adds STOP. If another element took the wheel, it adds 1, so that other places can be tried. */
const ENOUGH = 6, STOP = 3;
/** When scrolling where there is no scrolling box, this many scrolls in a row without a change mean the end. Screens that turn one page at a time ignore the wheel while a page is turning. */
const STILL = 4, REST_MS = 300;

/**
 * Scrolls up and down like a person and widens the part seen. It stops after every scroll and hands over the screen, so the caller decides whether it has found what it wants.
 * We do not know which way to go, so it never runs to one end first. It looks a little below, a little above, and doubles the distance with every round. Parts already seen are passed in one go.
 * When everything has been seen, it waits at the bottom, because the next page may arrive late.
 */
export class Search {
  /** Everything that can be seen has been seen. */
  done = false;
  /** The element that took the wheel instead of the box. If it is a map, its zoom may have changed. */
  taker?: string;
  private readonly driver: Driver;
  private readonly drag: (from: Point, to: Point) => Promise<Snapshot>;
  private readonly rest: (ms: number) => Promise<Snapshot>;
  private readonly tracts: Tract[] = [];
  private moved = false;
  /** Another element took the last scroll. */
  private diverted = false;

  /** drag reads the screen after scrolling and waiting for it to settle. rest reads it once the screen changes or the time is up. */
  constructor(driver: Driver, drag: (from: Point, to: Point) => Promise<Snapshot>, rest: (ms: number) => Promise<Snapshot>) {
    this.driver = driver; this.drag = drag; this.rest = rest;
  }

  /** How far the search went, for when nothing was found. */
  get story(): string {
    const m = say().engine, short = this.tracts.some((t) => t.max - t.hi > 1 || t.lo > 1);
    const how = !this.moved && !this.tracts.length ? m.noScroller : this.taker && short ? m.wheelTaken(this.taker) : this.done ? m.searchedAll : m.searchedPart;
    return `\n  ${how}\n  ${m.sideways}`;
  }

  async *pushes(first: Snapshot): AsyncGenerator<Snapshot, never> {
    await this.read();
    const loose = this.loosely(first);
    for (let legs = FIRST, free = true; ; legs *= 2) {
      let pushed = false;
      const main = this.tracts[0];
      if (main) for (const way of ['down', 'up'] as const) if (yield* this.leg(main, way, way === 'down' ? legs : legs / 2)) pushed = true;
      // Boxes that appear while scrolling are searched too. Even with many small boxes, there must be time left for the largest one.
      let left = legs * 2;
      for (const t of this.tracts.slice(1).sort((a, b) => a.turns - b.turns)) for (const way of ['down', 'up'] as const) {
        if (left <= 0) break;
        const n = yield* this.leg(t, way, Math.min(left, way === 'down' ? legs : legs / 2));
        if (n) { pushed = true; left -= n; t.turns++; }
      }
      if (free && !this.covers(first.viewport)) for (let n = 0; n < legs * 2; n++) {
        const next = await loose.next();
        if (next.done) { free = false; break; }
        pushed = true;
        yield next.value;
      }
      if (this.done = !pushed) { yield* this.linger(); legs = FIRST; }
    }
  }

  private open(t: Tract, way: Way): boolean { return t.stuck[way] < ENOUGH && (way === 'down' ? t.max - t.hi > 1 : t.lo > 1); }

  /** Scrolls a few times towards the part not seen yet. Returns how many times it scrolled. */
  private async *leg(t: Tract, way: Way, steps: number): AsyncGenerator<Snapshot, number> {
    if (!this.open(t, way)) return 0;
    // If the box that was on the screen has been pushed out, go back to it.
    if (!t.roll) { await this.driver.reveal(t.id); await this.rest(0); await this.read(); }
    const edge = () => (way === 'down' ? t.hi : t.lo);
    let n = 0;
    if (Math.abs(edge() - t.pos) > 1) { const s = await this.push(t, edge() - t.pos); if (!s) return n; n++; yield s; }
    while (n < steps && this.open(t, way)) {
      const was = edge(), grown = t.max, s = await this.push(t, (way === 'down' ? 1 : -1) * STEP * t.box.height);
      if (!s) return n;
      if (way === 'down') t.hi = Math.max(t.hi, t.pos); else t.lo = Math.min(t.lo, t.pos);
      t.stuck[way] = Math.abs(edge() - was) > 1 || t.max !== grown ? 0 : t.stuck[way] + (this.diverted ? 1 : STOP);
      n++;
      yield s;
    }
    return n;
  }

  private async push(t: Tract, by: number): Promise<Snapshot | undefined> {
    const at = t.roll?.at[by > 0 ? 'down' : 'up'], was = t.pos;
    if (!at) return undefined;
    t.want = Math.min(Math.max(t.pos + by, 0), t.max);
    let snap = await this.drag(at, { x: at.x, y: at.y - by });
    await this.read();
    // A screen that has only just started to scroll may still look the same.
    if (t.pos === was) { snap = await this.rest(100); await this.read(); }
    // If another element took the wheel, this is not the end. Next time, scroll from a place outside that element.
    const taker = t.pos === was ? await this.driver.swallowed?.() : undefined;
    this.diverted = taker !== undefined;
    if (taker !== undefined) { this.taker = taker; await this.read(); }
    this.moved = true;
    return snap;
  }

  private async read(): Promise<void> {
    const rolls = await this.driver.rolls!();
    for (const t of this.tracts) t.roll = undefined;
    const fresh = rolls.filter((r) => { const t = this.tracts.find((t) => t.id === r.id); if (t) this.update(t, r); return !t; });
    for (const r of fresh) {
      // If the app replaced the box with a new one, go on from where we were.
      const twin = this.tracts.find((t) => !t.roll && t.box.x === r.box.x && t.box.y === r.box.y && t.box.width === r.box.width && t.box.height === r.box.height);
      if (twin) { twin.id = r.id; this.update(twin, r); }
      else this.tracts.push({ id: r.id, box: r.box, pos: r.up, max: r.up + r.down, lo: r.up, hi: r.up, stuck: { up: 0, down: 0 }, roll: r, turns: 0 });
    }
  }

  private update(t: Tract, r: Roll): void {
    const max = r.up + r.down, grown = max - t.max, want = t.want ?? t.pos;
    // If older messages are added at the top, the place we were looking at moves down by that much.
    const above = grown > 1 && Math.abs(r.up - want - grown) < Math.abs(r.up - want) ? grown : 0;
    if (Math.abs(grown) > 1) t.stuck = { up: 0, down: 0 };
    Object.assign(t, { roll: r, box: r.box, pos: r.up, max, lo: Math.min(t.lo + above, max), hi: Math.min(t.hi + above, max), want: undefined });
  }

  /** Whether the middle of the screen is inside a scrolling box. */
  private covers(view: Rect): boolean {
    const x = view.x + view.width / 2, y = view.y + view.height / 2;
    return this.tracts.some(({ roll }) => roll && x >= roll.box.x && x < roll.box.x + roll.box.width && y >= roll.box.y && y < roll.box.y + roll.box.height);
  }

  /** Some screens listen to the wheel themselves without a scrolling box. Scroll in the middle of the screen, all the way down and then all the way up. */
  private async *loosely(first: Snapshot): AsyncGenerator<Snapshot, void> {
    const { x, y, width, height } = first.viewport, mid = { x: x + width / 2, y: y + height / 2 }, look = (s: Snapshot) => JSON.stringify(s.nodes.map((n) => [n.id, n.visible, n.bounds, n.text]));
    let was = look(first), heard = false;
    // A screen that never changes does not listen to the wheel.
    for (const way of [1, -1]) for (let still = 0; still < (heard ? STILL : 1);) {
      let snap = await this.drag(mid, { x: mid.x, y: mid.y - way * height * 0.6 });
      if (look(snap) === was) snap = await this.rest(REST_MS);
      const now = look(snap);
      if (now === was) still++; else { still = 0; this.moved = heard = true; }
      was = now;
      yield snap;
    }
  }

  /** Everything has been seen. The next page may arrive late, so wait a moment for something new to look at, then stay at the bottom. */
  private async *linger(): AsyncGenerator<Snapshot> {
    const more = () => this.tracts.some((t) => this.open(t, 'down') || this.open(t, 'up'));
    yield await this.rest(REST_MS);
    await this.read();
    const t = this.tracts[0];
    if (more() || !t || t.max - t.pos <= 1) return;
    const s = await this.push(t, t.max - t.pos);
    if (s) yield s;
  }
}
