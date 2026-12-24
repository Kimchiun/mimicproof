import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { connect, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { EnvironmentError, UsageError } from '../core/errors.ts';
import type { AppTarget, DeviceEvent, Driver, Input, Inspection, OpenOptions, Outcome, Point, Reception, Snapshot, Told, UiNode } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { Adb, pickDevice, quote } from './adb.ts';
import { CrashLog } from './crash-log.ts';
import { worded } from './told.ts';

const AGENT = 'dev.mimicproof.agent';
/** Whether this copy has the Android part. The one installed from npm lacks the folder that builds the app for the device. */
export const ANDROID = existsSync(new URL('../../android/', import.meta.url));
export const AGENT_APK = fileURLToPath(new URL('../../android/agent/build/outputs/apk/debug/agent-debug.apk', import.meta.url));
const KEYS = { back: 4, enter: 66, tab: 61, escape: 111 } as const;

export class AndroidDriver implements Driver {
  readonly platform = 'android';
  private readonly wanted?: string;
  private adb?: Adb;
  private agent?: Agent;
  private crashes?: { child: ChildProcess; log: CrashLog };
  private readonly installed = new Set<string>();
  private readonly log: DeviceEvent[] = [];

  constructor(options: { device?: string } = {}) { this.wanted = options.device; }

  async open(app: AppTarget, { reset, params }: OpenOptions): Promise<void> {
    if (!app.android) throw new UsageError(say().driver.noSettings('android'));
    const { package: pkg, apk } = app.android;
    const adb = this.adb ??= new Adb(pickDevice(await new Adb().devices(), this.wanted));
    if (apk && !this.installed.has(apk)) { await install(adb, pkg, apk); this.installed.add(apk); }
    this.agent ??= await Agent.start(adb);
    this.watchCrashes(adb, pkg);
    if (reset) {
      const out = await adb.shell('pm', 'clear', pkg);
      if (!out.includes('Success')) throw new EnvironmentError(say().driver.notCleared(pkg, out.trim()));
    }
    const activity = app.android.activity ? `${pkg}/${app.android.activity}` : await launcher(adb, pkg);
    const extras = Object.entries(params).flatMap(([k, v]) => ['--es', k, v]);
    const out = await adb.shell('am', 'start', '-S', '-W', '-n', activity, ...extras);
    if (/^Error/m.test(out)) throw new EnvironmentError(say().driver.notStarted(out.trim()));
  }

  async close(): Promise<void> {
    this.crashes?.child.kill();
    this.crashes = undefined;
    await this.agent?.stop();
    this.agent = undefined;
  }

  async snapshot(settleMs = 0): Promise<Snapshot> {
    const s = await this.live.call<{ revision: number; settled: boolean; width: number; height: number; nodes: UiNode[] }>('snapshot', { settleMs });
    return { revision: s.revision, settled: s.settled, viewport: { x: 0, y: 0, width: s.width, height: s.height }, nodes: s.nodes };
  }

  async waitForChange(since: number, timeoutMs: number): Promise<'changed' | 'timeout'> {
    const { changed } = await this.live.call<{ changed: boolean }>('waitForChange', { since, timeoutMs: Math.ceil(timeoutMs) });
    return changed ? 'changed' : 'timeout';
  }

  async press(node: string, at: Point, holdMs: number): Promise<Reception> {
    return worded(await this.live.call<Reception | Told>('press', { node, x: Math.round(at.x), y: Math.round(at.y), holdMs }));
  }

  /** Accessibility data does not tell whether a background is see-through. */
  async inspect(nodes: string[]): Promise<Inspection[]> { return nodes.map(() => ({ covered: 'unsure' })); }

  async reveal(node: string): Promise<void> { await this.live.call('reveal', { node }); }

  async perform(input: Input): Promise<Outcome> {
    switch (input.kind) {
      case 'text': return worded(await this.live.call<Outcome | Told>('setText', { node: input.node, text: input.text }));
      case 'clear': return worded(await this.live.call<Outcome | Told>('setText', { node: input.node, text: '' }));
      case 'key': await this.live.call('key', { code: KEYS[input.key] }); break;
      case 'swipe': await this.live.call('swipe', { x1: Math.round(input.from.x), y1: Math.round(input.from.y), x2: Math.round(input.to.x), y2: Math.round(input.to.y) }); break;
    }
    return { kind: 'yes' };
  }

  async screenshot(mask: string[]): Promise<Uint8Array> {
    const { png } = await this.live.call<{ png: string }>('screenshot', { mask });
    return Buffer.from(png, 'base64');
  }

  events(): DeviceEvent[] { return this.log; }

  private get live(): Agent { if (!this.agent) throw new UsageError(say().driver.openFirst); return this.agent; }

  private watchCrashes(adb: Adb, pkg: string): void {
    if (this.crashes) { this.crashes.log.package = pkg; return; }
    const log = new CrashLog(pkg, (message) => this.log.push({ at: Date.now(), source: 'app', level: 'error', message }));
    // Only read crashes that happen from now on.
    const child = spawn(adb.path, adb.args('logcat', '-b', 'crash', '-v', 'raw', '-T', '1'), { stdio: ['ignore', 'pipe', 'ignore'] });
    child.stdout!.setEncoding('utf8').on('data', (s: string) => log.write(s));
    this.crashes = { child, log };
  }
}

/** If the device already has the same file, it is not installed again. */
export async function install(adb: Adb, pkg: string, apk: string): Promise<void> {
  if (!existsSync(apk)) throw new EnvironmentError(say().driver.noApk(apk));
  const want = createHash('md5').update(await readFile(apk)).digest('hex');
  const path = (await adb.shell('pm', 'path', pkg).catch(() => '')).match(/^package:(.+?)\s*$/m)?.[1];
  if (path && (await adb.shell('md5sum', path).catch(() => '')).startsWith(want)) return;
  await adb.run('install', '-r', '-t', apk);
}

async function launcher(adb: Adb, pkg: string): Promise<string> {
  const out = await adb.shell('cmd', 'package', 'resolve-activity', '--brief', '-c', 'android.intent.category.LAUNCHER', pkg);
  const name = out.trim().split(/\r?\n/).at(-1)!;
  if (!name.includes('/')) throw new EnvironmentError(say().driver.noLauncher(pkg));
  return name;
}

/** The connection to the agent on the device. One line of answer for each line of request. */
class Agent {
  private readonly child: ChildProcess;
  private readonly socket: Socket;
  private readonly forget: () => Promise<unknown>;
  private readonly waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  private next = 1;
  private broken?: Error;

  private constructor(child: ChildProcess, socket: Socket, forget: () => Promise<unknown>) {
    this.child = child;
    this.socket = socket;
    this.forget = forget;
  }

  static async start(adb: Adb): Promise<Agent> {
    await install(adb, AGENT, AGENT_APK);
    const token = randomBytes(32).toString('hex'), name = `mimicproof-${randomBytes(8).toString('hex')}`;
    // Send the command through standard input so that the token does not show in the process list of the PC.
    const child = spawn(adb.path, adb.args('shell'), { stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin!.end(`exec am instrument -w -r -e token ${quote(token)} -e socket ${quote(name)} ${AGENT}/.Agent\n`);
    try {
      await ready(child);
      const port = Number((await adb.run('forward', 'tcp:0', `localabstract:${name}`)).trim());
      const forget = () => adb.run('forward', '--remove', `tcp:${port}`).catch(() => undefined);
      const socket = connect({ host: '127.0.0.1', port }).setNoDelay(true);
      const agent = new Agent(child, socket, forget);
      await agent.handshake(token);
      return agent;
    } catch (e) { child.kill(); throw e; }
  }

  call<T = unknown>(method: string, params: object): Promise<T> {
    if (this.broken) return Promise.reject(this.broken);
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.socket.write(`${JSON.stringify({ id, method, params })}\n`);
    });
  }

  async stop(): Promise<void> {
    await this.call('close', {}).catch(() => undefined);
    this.socket.destroy();
    await this.forget();
    this.child.kill();
  }

  private handshake(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let buffer = '', open = false;
      const fail = (why: string) => {
        this.broken = new Error(say().driver.agentLost(why));
        reject(this.broken);
        for (const w of this.waiting.values()) w.reject(this.broken);
        this.waiting.clear();
      };
      this.socket.setEncoding('utf8').on('error', (e) => fail(e.message)).on('close', () => fail(say().driver.closed))
        .on('data', (chunk: string) => {
          buffer += chunk;
          for (let end; (end = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(end + 1)) {
            const m = JSON.parse(buffer.slice(0, end)) as { id: number; result?: unknown; error?: string };
            if (!open) { open = true; resolve(); continue; }
            const w = this.waiting.get(m.id);
            this.waiting.delete(m.id);
            if (m.error === undefined) w?.resolve(m.result); else w?.reject(new Error(m.error));
          }
        });
      this.socket.write(`${token}\n`);
    });
  }
}

/** Waits until the agent says that it is ready. If it ends before that, what it printed is returned as the error. */
function ready(child: ChildProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    let out = '';
    const read = (s: string) => { out += s; if (out.includes('mimicproof=ready')) resolve(); };
    child.stdout!.setEncoding('utf8').on('data', read);
    child.stderr!.setEncoding('utf8').on('data', read);
    child.on('error', reject).on('exit', () => reject(new Error(say().driver.agentFailed(out.trim()))));
  });
}
