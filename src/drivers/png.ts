import { inflateSync } from 'node:zlib';

/** scale is how many pixels of the picture one pixel of the screen takes up. */
export interface Picture { width: number; height: number; depth: number; scale: number; data: Buffer }

/** The pixels of a picture taken by Chrome. Pictures that do not use one byte per color, or that are interlaced, are not read and give undefined. across is the width of the area taken. */
export function picture(png: Buffer, across?: number): Picture | undefined {
  let width = 0, height = 0, depth = 0;
  const parts: Buffer[] = [];
  for (let at = 8; at + 8 < png.length;) {
    const size = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8), d = png.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') {
      if (d[8] !== 8 || d[12] !== 0 || (d[9] !== 2 && d[9] !== 6)) return undefined;
      width = d.readUInt32BE(0); height = d.readUInt32BE(4); depth = d[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') parts.push(d);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * depth, data = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)]!, from = y * (row + 1) + 1, to = y * row;
    for (let x = 0; x < row; x++) {
      const left = x >= depth ? data[to + x - depth]! : 0, up = y ? data[to - row + x]! : 0, corner = y && x >= depth ? data[to - row + x - depth]! : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) { const p = left + up - corner, l = Math.abs(p - left), u = Math.abs(p - up), c = Math.abs(p - corner); guess = l <= u && l <= c ? left : u <= c ? up : corner; }
      data[to + x] = raw[from + x]! + guess;
    }
  }
  return { width, height, depth, scale: across ? width / across : 1, data };
}

/** Chrome occasionally draws a gradient one step off when it paints it again. Covers that hide more than 99% count as opaque, so differences of up to 2 steps, 1% of 256, are the same color. */
const SAME = 2;
/** A part of the area taken, in pixels of the screen. */
type Part = { x: number; y: number; width: number; height: number };

/** Gives the pixel numbers of that part one after another. Stops and returns true once what was looked for is found. */
function some(p: Picture, part: Part | undefined, test: (i: number) => boolean): boolean {
  const cut = (v: number, max: number) => Math.min(Math.max(Math.round(v * p.scale), 0), max);
  const l = part ? cut(part.x, p.width) : 0, r = part ? cut(part.x + part.width, p.width) : p.width, t = part ? cut(part.y, p.height) : 0, b = part ? cut(part.y + part.height, p.height) : p.height;
  for (let y = t; y < b; y++) for (let i = (y * p.width + l) * p.depth, end = (y * p.width + r) * p.depth; i < end; i++) if (test(i)) return true;
  return false;
}

/** Whether that part clearly differs between the two pictures. */
export function differs(a: Picture, b: Picture, part?: Part): boolean {
  if (a.width !== b.width || a.depth !== b.depth || a.data.length !== b.data.length) return true;
  return some(a, part, (i) => Math.abs(a.data[i]! - b.data[i]!) > SAME);
}

/** Whether nearly every point of that part has changed. If only the text color was changed, the background around the letters stays the same. */
export function floods(a: Picture, b: Picture, part?: Part): boolean {
  let all = 0, changed = 0;
  some(a, part, (i) => { if (i % a.depth === 0) { all++; for (let c = i; c < i + a.depth; c++) if (Math.abs(a.data[c]! - b.data[c]!) > SAME) { changed++; break; } } return false; });
  return changed > all * 0.95;
}

/**
 * On a moving screen: are the pictures without the change all the same, and the ones with it too, while the two groups differ at some point?
 * It has to hold for every color of a point. On a cover whose color keeps changing, one color such as red may do so by chance.
 */
export function responds(plain: Picture[], tinted: Picture[], part?: Part): boolean {
  const [a, t] = [plain[0]!, tinted[0]!], { depth } = a;
  if ([...plain, ...tinted].some((p) => p.data.length !== a.data.length || p.depth !== depth)) return false;
  const same = (p: Picture, q: Picture, i: number) => { for (let c = i; c < i + depth; c++) if (Math.abs(p.data[c]! - q.data[c]!) > SAME) return false; return true; };
  return some(a, part, (i) => i % depth === 0 && !same(a, t, i) && plain.every((x) => same(x, a, i)) && tinted.every((x) => same(x, t, i)));
}
