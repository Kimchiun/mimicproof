import { lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, relative, resolve } from 'node:path';

const real = (path: string): string | undefined => { try { return realpathSync.native(path); } catch { return undefined; } };
/** Where a path really leads, also if its last parts do not exist yet. Links in it are followed. */
export function leadsTo(path: string): string {
  const all = resolve(path), found = real(all);
  if (found !== undefined || dirname(all) === all) return found ?? all;
  // A link to something that does not exist is not followed any further. isLink finds it.
  return join(leadsTo(dirname(all)), basename(all));
}
/** Whether a path leads to a place inside this folder, and not to the folder itself. */
export function inside(folder: string, path: string): boolean {
  const way = relative(leadsTo(folder), leadsTo(path));
  return way !== '' && !isAbsolute(way) && way.split(/[\\/]/)[0] !== '..';
}
/** A path as it is seen from this folder. One of the two may go through a link and the other not: on a Mac, /var is /private/var. */
export function seenFrom(folder: string, path: string): string {
  const way = relative(folder, path);
  return (isAbsolute(way) || way.split(/[\\/]/)[0] === '..') && inside(folder, path) ? relative(leadsTo(folder), join(leadsTo(dirname(path)), basename(path))) : way;
}
export const isLink = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;

/** Windows reads "a.txt:b.yaml" as a hidden part of a.txt, and drops dots and spaces at the end of a name. */
const ODD = /[<>:"|?*\p{C}]|[. ]$/u, DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;
/** Whether each part of a path, as it was given, is a plain name. Folders that start with a dot belong to other programs. */
export function plainPath(path: string): boolean {
  const parts = path.split(/[\\/]+/).filter((p) => p !== '.' && p !== '');
  return !isAbsolute(path) && parse(path).root === '' && parts.length > 0 && parts.every((p) => !p.startsWith('.') && p !== 'node_modules' && !ODD.test(p) && !DEVICE.test(p));
}

/** Whether a program was started in a folder that is surely not a project. Some AI tools start their servers in the folder of the user. */
export const noProject = (folder: string): boolean => { const at = leadsTo(folder); return dirname(at) === at || at === leadsTo(homedir()) || /^[a-z]:\\windows(?:\\|$)/i.test(at); };
