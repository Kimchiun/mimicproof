import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { allow, forbid } from '../../src/ai/scope.ts';
import { loadConfig } from '../../src/core/config.ts';

/** What an AI tool gets for one call. own: our part. app: the part of the app. text: every letter of it. */
export interface Said { on: unknown; own: Record<string, any>; app: Record<string, any> | undefined; error: boolean; text: string; content: { type: string; text: string }[] }
export const read = (result: unknown): Said => {
  const { content, isError } = result as { content: { type: string; text: string }[]; isError?: boolean }, text = content.map((c) => c.text).join('\n');
  let own: Record<string, unknown> = {};
  try { own = JSON.parse(content[0]!.text) as Record<string, unknown>; } catch { own = { why: content[0]!.text }; }
  const m = content[1] && /<app-data (\w+)>\n([\s\S]*)\n<\/app-data \1>$/.exec(content[1].text);
  return { on: own.on, own, app: m ? JSON.parse(m[2]!) as Record<string, unknown> : undefined, error: isError === true, text, content };
};

/** The folder of a project and the folder of a user, both only for this test. */
export class Project {
  readonly dir: string; readonly home: string;
  private constructor(dir: string) { this.dir = dir; this.home = join(dir, 'home'); }
  static async create(files: Record<string, string>): Promise<Project> {
    const p = new Project(await mkdtemp(join(tmpdir(), 'mimicproof-mcp-')));
    // Chrome does not start without this folder on Windows.
    await mkdir(join(p.home, 'AppData', 'Local'), { recursive: true });
    await mkdir(join(p.dir, 'project'));
    for (const [name, text] of Object.entries(files)) await p.write(name, text);
    return p;
  }
  get root(): string { return join(this.dir, 'project'); }
  path(name: string): string { return join(this.root, name); }
  async write(name: string, text: string): Promise<void> { await mkdir(resolve(this.path(name), '..'), { recursive: true }); await writeFile(this.path(name), text); }
  file(name: string): Promise<string> { return readFile(this.path(name), 'utf8'); }
  get env(): Record<string, string> { return { USERPROFILE: this.home, HOME: this.home, LOCALAPPDATA: join(this.home, 'AppData', 'Local') }; }

  /** What the user does with "mimicproof ai". undefined turns it off. */
  async let(app: string, scope: 'names' | 'text' | undefined, env: readonly string[] = []): Promise<void> {
    const before = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
    Object.assign(process.env, { USERPROFILE: this.home, HOME: this.home });
    try { const c = await loadConfig(this.root); if (scope) await allow(c, app, c.apps[app]!.web!.url, scope, env); else await forbid(c, app); }
    finally { for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
  /** Every line of what was written down for the user. */
  async records(): Promise<{ at: string; tool?: string; result: { content: { text: string }[] } }[]> {
    const dir = this.path('.mimicproof/ai'), files = (await readdir(dir).catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return []; throw e; })).filter((f) => f.endsWith('.jsonl')).sort();
    return (await Promise.all(files.map((f) => readFile(join(dir, f), 'utf8')))).join('').split('\n').filter(Boolean).map((l) => JSON.parse(l) as never);
  }
  async remove(): Promise<void> { await rm(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

export interface Tool {
  call(name: string, args?: Record<string, unknown>, options?: { signal?: AbortSignal; onprogress?: (p: { progress: number; total?: number; message?: string }) => void }): Promise<Said>;
  client: Client; pid: number; stderr(): string; close(): Promise<void>;
  /** Only ends the input of the program, as it happens when the AI tool goes away. */
  hangUp(): void;
}
/** Starts the real program and connects to it as an AI tool does. */
export async function connect(project: Project, o: { env?: Record<string, string>; args?: string[]; program?: string[]; mode?: 'legacy' | 'auto' } = {}): Promise<Tool> {
  const client = new Client({ name: 'test', version: '1' }, o.mode === undefined ? undefined : { versionNegotiation: { mode: o.mode } });
  const { CI: _, MIMICPROOF_LANG: __, ...rest } = process.env, [command, ...args] = o.program ?? [process.execPath, resolve('src/cli.ts')];
  const transport = new StdioClientTransport({ command: command!, args: [...args, 'mcp', ...o.args ?? []], cwd: project.root, env: { ...rest as Record<string, string>, ...project.env, ...o.env }, stderr: 'pipe' });
  let err = '', failure: string | undefined;
  transport.stderr?.on('data', (d: Buffer) => { err += d.toString(); });
  await client.connect(transport);
  return {
    client, pid: transport.pid!, stderr: () => err,
    // An AI tool that reads the answers gives the "failure" of the last one with the next step. What it sends together with another call cannot have it yet.
    call: async (name, a = {}, more = {}) => {
      const known = failure !== undefined && ['open_app', 'do_step', 'replace_steps', 'save_test'].includes(name) ? { failure } : {}, said = read(await client.callTool({ name, arguments: { ...known, ...a } }, { timeout: 120_000, ...more }));
      if (said.own.failure !== undefined || ['open_app', 'do_step', 'replace_steps', 'save_test'].includes(name)) failure = said.own.failure as string | undefined;
      return said;
    },
    close: () => client.close(),
    hangUp: () => { (transport as unknown as { _process: { stdin: { end(): void } } })._process.stdin.end(); },
  };
}

export interface Site { url: string; port: number; close(): Promise<void>; hits: string[] }
/** A small app of our own. */
export async function site(answer: (path: string, q: IncomingMessage, r: ServerResponse) => string | undefined): Promise<Site> {
  const hits: string[] = [], server = createServer((q, r) => { hits.push(q.url!); r.setHeader('content-type', 'text/html; charset=utf-8'); const body = answer(q.url!.split('?')[0]!, q, r); if (body !== undefined) r.end(body); });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, port, hits, close: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); }) };
}
export const configFor = (apps: Record<string, { url: string; more?: string }>, more = ''): string => `apps:\n${Object.entries(apps).map(([n, a]) => `  ${n}:\n    web:\n      url: ${a.url}\n${a.more ?? ''}`).join('')}${more}`;

/** The browsers that a program has started. */
export function browsersOf(pid: number): number[] {
  const out = process.platform === 'win32'
    ? execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.Name)" }`], { encoding: 'utf8' })
    : execFileSync('ps', ['-eo', 'pid=,ppid=,comm='], { encoding: 'utf8' });
  // Windows may still list one for a while that has ended already.
  // The name may have spaces in it. On a Mac it is a whole path, such as /Applications/Google Chrome.app/Contents/MacOS/Google Chrome.
  return out.split(/\r?\n/).flatMap((l) => { const [, own, parent, name] = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l) ?? []; return Number(parent) === pid && /chrom|headless/i.test(name!) ? [Number(own)] : []; }).filter(alive);
}
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
export async function gone(pids: number[]): Promise<boolean> {
  for (let i = 0; i < 100; i++) { if (!pids.some(alive)) return true; await new Promise((done) => { setTimeout(done, 100); }); }
  return false;
}
/** Ends the browser of a program, as a crash would. */
export async function stopBrowsers(pid: number, /** Looking for them may take seconds on a busy computer, so do that before anything that has a time limit. */ all = browsersOf(pid)): Promise<void> {
  assert.equal(all.length, 1, 'one browser');
  for (const one of all) process.kill(one, 'SIGKILL');
  assert.ok(await gone(all));
  // The program hears of it a moment later.
  await new Promise((done) => { setTimeout(done, 300); });
}
