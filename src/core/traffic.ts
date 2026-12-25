import type { Call } from './types.ts';

/** With these the server says no, as it should to a wrong password or a name that is taken. */
export const REFUSED: ReadonlySet<number> = new Set([400, 401, 403, 409, 422]);

/** Requests sent within this time of each other were sent together, not repeated. */
const BURST_MS = 100;
/** After this many repeats, a request counts as asking whether the work is done, not as one waiting for an answer. */
const LOOP = 3;

/**
 * Picks out the requests sent since the tap. sent: the tap may have caused them. waiting: the ones among them whose answer has to be waited for.
 * Requests that the app repeats on its own and connections that were already open and waiting before the tap are left out.
 * open: questions such as "is it done yet?" that have no answer yet. news: the app was already asking or listening before the tap, so what it hears may belong to the tap.
 * Fetching something for the screen itself cannot be sent twice by mistake, so it is not in sent. The app may still send something once it has it, so the watch starts again from the last arrival (from).
 */
export function callsAfter(calls: Call[], pressed: number): { sent: Call[]; waiting: Call[]; from: number; open: Call[]; news: boolean; heard: number } {
  const files = calls.filter((c) => c.file && c.at >= pressed), sent: Call[] = [], waiting = files.filter((c) => c.done === undefined), open: Call[] = [];
  let news = false, heard = 0;
  for (const all of Map.groupBy(calls.filter((c) => !c.file), (c) => c.to).values()) {
    const since = all.filter((c) => c.at >= pressed), before = all.length - since.length;
    const kept = all.filter((c) => c.at < pressed && !(c.done !== undefined && c.done <= pressed)), late = since.filter((c) => c.done === undefined).slice(kept.length);
    if (kept.some((c) => c.done === undefined) || (since.length && (kept.length || (before >= 3 && steady(all.map((c) => c.at)))))) news = true;
    heard = Math.max(heard, ...kept.map((c) => c.done ?? 0));
    if (!since.length || (before >= 3 && steady(all.map((c) => c.at)))) continue;
    sent.push(...since);
    const rounds = since.filter((c, i) => !i || c.at - since[i - 1]!.at > BURST_MS).length;
    if (rounds >= LOOP) { open.push(...late); continue; }
    // If a connection asks again as soon as it gets an answer, one that was opened after the tap is also one the app always keeps open.
    waiting.push(...late);
  }
  return { sent, waiting, from: Math.max(pressed, ...files.map((c) => c.done ?? 0)), open, news, heard: Math.max(pressed, heard, ...files.map((c) => c.done ?? 0), ...sent.map((c) => c.done ?? c.at)) };
}

/**
 * Whether a request that is still open after the time limit looks like a connection that waits for news. Either its answer has already started to arrive,
 * or it is a GET, which changes nothing, and the tap has clearly worked (moved: another request was answered or the screen changed). This keeps it apart from an answer to the tap that has not come yet.
 */
export const listening = (c: Call, sent: readonly Call[], moved: boolean): boolean => c.begun !== undefined || (c.to.startsWith('GET ') && (moved || sent.some((o) => o.done !== undefined)));

/** Whether they were sent at even intervals. If the button sent one more to the same address, one of two neighboring intervals is less than half as long. */
function steady(times: number[]): boolean {
  const gaps = times.slice(1).map((t, i) => t - times[i]!), usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1]!;
  return usual > 0 && gaps.every((g) => g > 0.6 * usual && g < 1.6 * usual);
}
