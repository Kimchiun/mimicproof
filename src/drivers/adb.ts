import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { EnvironmentError } from '../core/errors.ts';
import { say } from '../i18n/index.ts';

const run = promisify(execFile);
const EXE = process.platform === 'win32' ? '.exe' : '';

/** The Android SDK folder. Without the environment variable, looks where Android Studio puts it by default. */
export function findSdk(): string | undefined {
  const { ANDROID_HOME, ANDROID_SDK_ROOT, LOCALAPPDATA } = process.env;
  return [ANDROID_HOME, ANDROID_SDK_ROOT, LOCALAPPDATA && join(LOCALAPPDATA, 'Android', 'Sdk'), join(homedir(), 'Library', 'Android', 'sdk'), join(homedir(), 'Android', 'Sdk')]
    .find((p): p is string => !!p && existsSync(p));
}

export function sdkTool(folder: 'platform-tools' | 'emulator', name: 'adb' | 'emulator'): string | undefined {
  const sdk = findSdk(), path = sdk && join(sdk, folder, name + EXE);
  return path && existsSync(path) ? path : undefined;
}

export interface Device { serial: string; state: string }

export class Adb {
  readonly path: string;
  readonly serial?: string;
  constructor(serial?: string) {
    const path = sdkTool('platform-tools', 'adb');
    if (!path) throw new EnvironmentError(say().driver.noAdb);
    this.path = path;
    this.serial = serial;
  }

  args(...rest: string[]): string[] { return this.serial ? ['-s', this.serial, ...rest] : rest; }

  async run(...rest: string[]): Promise<string> {
    try { return (await run(this.path, this.args(...rest), { maxBuffer: 64 << 20 })).stdout; }
    catch (e) {
      const { stderr, stdout, message } = e as { stderr?: string; stdout?: string; message: string };
      throw new EnvironmentError(say().driver.adbFailed(String(rest[0]), (stderr || stdout || message).trim()));
    }
  }

  /** Quotes every argument so that the shell on the device does not interpret it again. */
  shell(...rest: string[]): Promise<string> { return this.run('shell', rest.map(quote).join(' ')); }

  async devices(): Promise<Device[]> {
    const out = await new Adb().run('devices');
    return out.split(/\r?\n/).slice(1).flatMap((l) => { const [serial, state] = l.split('\t'); return serial && state ? [{ serial, state }] : []; });
  }
}

export const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;

/** Decides which device to use. If there are several, it does not just pick one. */
export function pickDevice(all: Device[], wanted?: string): string {
  const m = say().driver, list = all.map((d) => `${d.serial} (${d.state})`).join(', ') || m.none;
  if (wanted) {
    const d = all.find((d) => d.serial === wanted);
    if (d?.state === 'device') return wanted;
    throw new EnvironmentError(d ? m.deviceState(wanted, d.state) : m.noSuchDevice(wanted, list));
  }
  const ready = all.filter((d) => d.state === 'device');
  if (ready.length === 1) return ready[0]!.serial;
  throw new EnvironmentError(ready.length ? m.manyDevices(list) : m.noDevice(list));
}
