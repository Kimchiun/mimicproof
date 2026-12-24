import '../ko.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { differs, floods, picture, responds } from '../../src/drivers/png.ts';

const chunk = (type: string, d: Buffer) => { const size = Buffer.alloc(4); size.writeUInt32BE(d.length); return Buffer.concat([size, Buffer.from(type, 'latin1'), d, Buffer.alloc(4)]); };
/** A picture that stores every row in the given way. */
function png(rows: number[][], filters: number[], depth = 3, bits = 8): Buffer {
  const head = Buffer.alloc(13); head.writeUInt32BE(rows[0]!.length / depth, 0); head.writeUInt32BE(rows.length, 4); head[8] = bits; head[9] = depth === 4 ? 6 : 2;
  const raw = rows.flatMap((row, y) => [filters[y]!, ...row.map((v, x) => {
    const l = x >= depth ? row[x - depth]! : 0, u = y ? rows[y - 1]![x]! : 0, c = y && x >= depth ? rows[y - 1]![x - depth]! : 0, p = l + u - c;
    const near = [l, u, c].reduce((best, v) => (Math.abs(p - v) < Math.abs(p - best) ? v : best));
    return (v - [0, l, u, (l + u) >> 1, near][filters[y]!]!) & 255;
  })]);
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))]);
}
const read = (...args: Parameters<typeof png>) => picture(png(...args))!;
const random = (seed: number, depth: number) => { let s = seed; return Array.from({ length: 5 }, () => Array.from({ length: 7 * depth }, () => (s = (s * 1103515245 + 12345) % 2147483648) >> 16 & 255)); };

test('The same pixels make the same picture, however they are stored', () => {
  for (const depth of [3, 4]) for (const seed of [1, 2, 3]) assert.equal(differs(read(random(seed, depth), [0, 0, 0, 0, 0], depth), read(random(seed, depth), [0, 1, 2, 3, 4], depth)), false);
});

test('Up to 2 levels is jitter from drawing again, and 3 levels or more is a different picture', () => {
  const at = (v: number) => read([[100, 100, 100], [100, v, 100]], [0, 4]);
  assert.deepEqual([98, 102, 97, 103].map((v) => differs(at(100), at(v))), [false, false, true, true]);
});

test('Different sizes are different, and a picture that cannot be read is unknown', () => {
  assert.equal(differs(read([[1, 1, 1]], [0]), read([[1, 1, 1, 1, 1, 1]], [0])), true);
  assert.equal(picture(png([[1, 1, 1]], [0], 3, 16)), undefined);
});

test('Compares only one part of a picture', () => {
  // In a picture 4 wide and 2 high, change only the point at the bottom right.
  const at = (v: number, across = 4) => picture(png([Array(12).fill(10), [...Array(9).fill(10), v, 10, 10]], [0, 0]), across)!, left = { x: 0, y: 0, width: 3, height: 2 }, right = { x: 3, y: 1, width: 1, height: 1 };
  assert.deepEqual([left, right, undefined].map((part) => differs(at(10), at(90), part)), [false, true, true]);
  // A picture with two pixels for each pixel of the screen.
  assert.deepEqual([{ x: 0, y: 0, width: 1.5, height: 1 }, { x: 1.5, y: 0.5, width: 0.5, height: 0.5 }].map((part) => differs(at(10, 2), at(90, 2), part)), [false, true]);
  // Points that change by themselves do not count.
  assert.equal(responds([at(10), at(10)], [at(90), at(90)], right), true);
  assert.equal(responds([at(10), at(90)], [at(90), at(10)], right), false);
  // On a point whose color keeps changing, one color matching by chance does not count either.
  const dot = (...rgb: number[]) => read([rgb], [0]);
  assert.equal(responds([dot(10, 20, 30), dot(10, 90, 60)], [dot(200, 50, 70), dot(200, 10, 99)]), false);
  assert.equal(responds([dot(10, 20, 30), dot(10, 20, 30)], [dot(10, 20, 90), dot(10, 20, 90)]), true);
});

test('Tells a picture where only text changed apart from one that changed as a whole', () => {
  const at = (...row: number[]) => read([row.flatMap((v) => [v, v, v])], [0]);
  assert.equal(floods(at(10, 10, 10), at(10, 90, 10)), false);
  assert.equal(floods(at(10, 10, 10), at(90, 90, 90)), true);
});
