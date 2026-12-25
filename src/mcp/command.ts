import { Writable } from 'node:stream';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { TOOL } from '../brand.ts';
import { loadConfig } from '../core/config.ts';
import { say } from '../i18n/index.ts';
import { Journal, RecordedTransport } from './record.ts';
import { serverFor } from './server.ts';
import { Session, type Host } from './session.ts';

/** How long to wait for a browser to close before the program ends anyway. */
const CLOSE_MS = 5_000;
/** How long to wait for the program to end by itself after that. */
const END_MS = 1_000;

/** Lets an AI tool work with the apps, over the input and output of this program. No port is opened. It ends when the AI tool does. */
export async function mcp(host: Host): Promise<number> {
  // Only messages for the AI tool may go to the output. A single other word would break the connection.
  const write = process.stdout.write.bind(process.stdout), output = new Writable({ decodeStrings: false, write: (chunk: string, encoding, done) => { write(chunk, encoding, done); } });
  process.stdout.write = ((_: unknown, a?: unknown, b?: unknown) => { const done = typeof a === 'function' ? a : b; if (typeof done === 'function') queueMicrotask(done as () => void); return true; }) as typeof process.stdout.write;
  await loadConfig(host.cwd).catch(() => undefined); // Speak the language written in the settings file.
  if (process.stdin.isTTY) process.stderr.write(`${say().mcp.forTools}\n`);

  const session = new Session(host), journal = new Journal(), transport = new RecordedTransport(process.stdin, output, journal);
  let end: (code: number) => void = () => undefined;
  const ended = new Promise<number>((done) => { end = done; });
  // The AI tool may be gone, and then nobody reads this either. Without a listener, that would be one more error to write down, and so on without an end.
  process.stderr.on('error', () => undefined);
  const failed = (e: unknown) => { process.stderr.write(`${TOOL}: ${e instanceof Error ? e.name : 'error'}\n`); };
  // A page that goes away in the middle of something may leave an error that nobody waits for. It must not end the program, and what it says may come from the app.
  process.on('unhandledRejection', failed);
  process.on('uncaughtException', (e) => { failed(e); end(2); });
  process.stdin.on('end', () => end(0)).on('close', () => end(0)).on('error', () => end(0));
  output.on('error', () => end(0));
  process.stdout.on('error', () => end(0));
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => end(0));

  const server = serveStdio(() => serverFor(session, journal, transport), { transport, onerror: failed });
  const code = await ended;
  await Promise.race([Promise.all([session.close(), server.close().catch(() => undefined)]), new Promise((done) => setTimeout(done, CLOSE_MS).unref())]);
  // The program ends by itself, once nothing is left to do. Cutting it off right away crashes Node on Windows if it is still busy in the background.
  process.stdin.destroy();
  // A step that still waits for the app would keep it alive.
  setTimeout(() => process.exit(code), END_MS).unref();
  return code;
}
