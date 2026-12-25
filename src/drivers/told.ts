import type { Outcome, Reception, Told } from '../core/types.ts';
import { say } from '../i18n/index.ts';

/** Turns the reason sent by code inside the page or device into the chosen language. */
export function worded<T extends Reception | Outcome>(r: T | Told): T {
  if (!('cause' in r)) return r;
  const words = say().cause[r.cause](r.what ?? '');
  return (r.kind === 'blocked' || r.kind === 'missed' ? { kind: r.kind, by: words } : { kind: r.kind, why: words }) as T;
}
