import { NODE } from './brand.ts';

const parts = (v: string) => v.split('.').map(Number) as [number, number];
/** Whether this tool runs on this Node. Do not use anything here that only works in later versions. */
export function nodeIsNew(version = process.versions.node): boolean {
  const [major, minor] = parts(version), [least, from] = parts(NODE);
  return major > least || (major === least && minor >= from);
}
