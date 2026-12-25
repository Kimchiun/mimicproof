const squash = (s: string) => s.toLowerCase().replace(/[\s_\-.]+/g, '');

/** How many edits it takes to make them equal. Swapping two neighboring letters counts as one. */
function distance(a: string, b: string): number {
  let above: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, above[j - 2]! + 1);
    }
    [above, row] = [row, next];
  }
  return row[b.length]!;
}

/** Treats them as similar if it looks like a typing mistake or one contains the other. Only used in messages, never to choose an element. */
export function similar(a: string, b: string): boolean {
  const x = squash(a), y = squash(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return (short.length >= 2 && long.includes(short)) || mistyped(a, b);
}
/** Whether the difference is so small that it looks like a typing mistake. */
export function mistyped(a: string, b: string): boolean {
  const x = squash(a), y = squash(b), long = Math.max(x.length, y.length);
  return !!x && !!y && (x === y || (long >= 4 && distance(x, y) <= Math.max(1, Math.floor(long / 5))));
}

/** The one known word that was probably meant. */
export const closest = (word: string, all: readonly string[]) => all.filter((w) => similar(word, w) || (word.length >= 3 && distance(word, w) <= 1)).sort((a, b) => distance(word, a) - distance(word, b))[0];
