import { existsSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { OUTPUT_DIR } from '../brand.ts';
import { say } from '../i18n/index.ts';
import { nameOf } from '../report/save.ts';
import { inside } from './paths.ts';

/** Where everything is kept that an AI tool was given. */
export const RECORD_DIR = `${OUTPUT_DIR}/ai`;
const MOST = 1_000;

/** Writes down what an AI tool was given, word for word. The user can look it up later. Only a secret value that the AI tool has written itself is hidden there. */
export class Journal {
  private file?: { root: string; path: string };
  private readonly started = new Date();
  /** The folder of the project. Without a config file there is none, and then nothing of an app can have been given either. */
  root?: string;

  private last: Promise<void> = Promise.resolve();

  /** Answers can be ready at the same moment. They are written one after the other. */
  add(line: object): Promise<void> {
    const done = this.last.then(() => this.write(line));
    this.last = done.catch(() => undefined);
    return done;
  }
  private async write(line: object): Promise<void> {
    const { root } = this;
    if (root === undefined) return;
    if (this.file?.root !== root) this.file = { root, path: await this.start(root) };
    await appendFile(this.file.path, `${JSON.stringify(line)}\n`);
  }
  private async start(root: string): Promise<string> {
    const dir = join(root, ...RECORD_DIR.split('/')), ignore = join(dir, '.gitignore');
    if (!inside(root, dir)) throw new Error(RECORD_DIR);
    await mkdir(dir, { recursive: true });
    if (!existsSync(ignore)) await writeFile(ignore, '*\n');
    for (let n = 1; ; n++) {
      const path = join(dir, `${nameOf(this.started)}${n > 1 ? `-${n}` : ''}.jsonl`);
      try { await writeFile(path, '', { flag: 'wx' }); return path; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || n >= MOST) throw e; }
    }
  }
}

type Message = Parameters<StdioServerTransport['send']>[0];
/** Talks to the AI tool. An answer only leaves once it is written down. */
export class RecordedTransport extends StdioServerTransport {
  private readonly record: Journal;
  /** Which tool a request was for, and what to write down in place of the answer. */
  private readonly asked = new Map<unknown, { tool: string; kept?: object }>();
  constructor(input: Readable, output: Writable, record: Journal) { super(input, output); this.record = record; }
  /** Called when a tool starts to work on a request. */
  begun(id: unknown, tool: string): void { this.asked.set(id, { tool }); }
  /** Called when the answer is ready, with the one to write down. */
  keep(id: unknown, kept: object): void { const one = this.asked.get(id); if (one) one.kept = kept; }

  override async send(message: Message): Promise<void> {
    const { id, result } = message as { id?: unknown; result?: { content?: unknown[] } };
    if (!Array.isArray(result?.content)) return super.send(message);
    const { tool, kept } = this.asked.get(id) ?? {};
    this.asked.delete(id);
    try {
      // Without the folder of a project there is no place to write it down.
      if (this.record.root === undefined && result.content.length > 1) throw new Error(RECORD_DIR);
      await this.record.add({ at: new Date().toISOString(), ...(tool !== undefined && { tool }), result: { ...result, ...kept } });
    }
    catch {
      // The second part is what came from the app. What nobody could look up later is not given.
      if (result.content.length > 1) return super.send({ ...message, result: { content: [{ type: 'text', text: JSON.stringify({ on: null, message: say().mcp.noRecord(RECORD_DIR) }) }], isError: true } } as Message);
    }
    return super.send(message);
  }
}
