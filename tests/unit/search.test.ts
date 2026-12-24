import '../ko.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Search } from '../../src/core/search.ts';
import type { Driver, Point, Roll, Snapshot } from '../../src/core/types.ts';

/** A list that only has the rows in view. Scrolling changes the position, and at the end the app does its work. */
class List {
  pos: number; max: number; pushes = 0; readonly seen = new Set<number>(); readonly id: string; readonly x: number;
  constructor(id: string, max: number, pos = 0, x = 0) { this.id = id; this.max = max; this.pos = pos; this.x = x; this.look(); }
  look() { for (let y = Math.floor(this.pos / 40); y * 40 < this.pos + 400; y++) this.seen.add(y); }
  roll(): Roll { const at = { x: this.x + 50, y: 200 }; return { id: this.id, box: { x: this.x, y: 0, width: 100, height: 400 }, up: this.pos, down: this.max - this.pos, at: { up: at, down: at } }; }
}
const screen = (lists: List[], edge: (l: List) => void = () => {}) => {
  const snap: Snapshot = { revision: 0, settled: true, viewport: { x: 0, y: 0, width: 100, height: 400 }, nodes: [] };
  const drag = async (from: Point, to: Point) => { const l = lists.find((l) => from.x >= l.x && from.x < l.x + 100); if (l) { l.pushes++; l.pos = Math.min(Math.max(l.pos + from.y - to.y, 0), l.max); l.look(); if (!l.pos || l.pos === l.max) edge(l); } return snap; };
  const search = new Search({ rolls: async () => lists.map((l) => l.roll()) } as unknown as Driver, drag, async () => snap), pushes = search.pushes(snap);
  return { search, until: async (found: () => boolean, most = 200) => { let n = 0; for (; n < most && !found(); n++) await pushes.next(); return n; } };
};

test('Looks up and down in turn, and does not go all the way to one side first', async () => {
  const l = new List('a', 1e6, 500_000), { until } = screen([l]);
  assert.ok(await until(() => l.seen.has(500_000 / 40 - 30)) < 20);
  assert.ok(await until(() => l.seen.has(500_000 / 40 + 100)) < 40);
});

test('Looks without skipping any line', async () => {
  const l = new List('a', 8_000, 3_000), { until, search } = screen([l]);
  await until(() => search.done);
  assert.deepEqual([...l.seen].sort((a, b) => a - b), Array.from({ length: 210 }, (_, i) => i));
  assert.ok(l.pushes < 45, `${l.pushes} pushes`);
});

test('With several boxes, an endless one does not keep it from searching the others', async () => {
  const lists = [new List('a', 1e7), new List('b', 1e7, 0, 100), new List('c', 2_000, 0, 200)], { until } = screen(lists);
  assert.ok(await until(() => lists[2]!.seen.has(55)) < 40);
  assert.ok(await until(() => lists[1]!.seen.has(100)) < 80);
});

test('When older messages are added above, searches only the new part', async () => {
  let more = 5;
  const l = new List('a', 1_200, 1_200), { until, search } = screen([l], (l) => { if (!l.pos && more) { more--; l.max += 1_200; l.pos += 1_200; } });
  await until(() => search.done);
  assert.equal(more, 0);
  assert.ok(l.pushes < 60, `${l.pushes} pushes`);
});

test('Goes on searching when another page loads after it has seen everything', async () => {
  const l = new List('a', 800), { until, search } = screen([l]);
  await until(() => search.done);
  assert.match(search.story, /끝까지 스크롤해도 없음/);
  l.max = 4_000;
  assert.ok(await until(() => l.seen.has(109)) < 20);
});

test('Does not keep trying a box that does not move', async () => {
  const stuck = new List('a', 5_000), l = new List('b', 5_000, 0, 100), { until } = screen([stuck, l]);
  Object.defineProperty(stuck, 'pos', { get: () => 0, set: () => {} });
  assert.ok(await until(() => l.seen.has(134)) < 60);
  assert.ok(stuck.pushes < 5, `${stuck.pushes} pushes`);
});
