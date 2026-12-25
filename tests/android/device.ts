import '../ko.ts';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { App } from '../../src/core/engine.ts';
import { sdkTool } from '../../src/drivers/adb.ts';
import { AGENT_APK, AndroidDriver } from '../../src/drivers/android.ts';
import { UNTOLD, type Untold } from './untold.ts';

/**
 * These tests need a phone or an emulator with the screen on and unlocked. Without one they are skipped, and so they are not part of "npm test".
 * If several are connected, MIMICPROOF_DEVICE names the one to use. They install the agent and two example apps, and leave them there for the next run.
 */
const adbPath = sdkTool('platform-tools', 'adb');
const ready = adbPath ? execFileSync(adbPath, ['devices'], { encoding: 'utf8' }).split(/\r?\n/).slice(1).flatMap((l) => (l.endsWith('\tdevice') ? [l.split('\t')[0]!] : [])) : [];
export const serial = process.env.MIMICPROOF_DEVICE ?? (ready.length === 1 ? ready[0] : undefined);
const built = (name: string) => fileURLToPath(new URL(`../../android/${name}/build/outputs/apk/debug/${name}-debug.apk`, import.meta.url));
export const LAB = { android: { package: 'dev.mimicproof.lab', apk: built('lab') } }, SHOP = { android: { package: 'dev.mimicproof.shop', apk: built('shop') } };
const missing = [AGENT_APK, LAB.android.apk, SHOP.android.apk].filter((f) => !existsSync(f));
export const skip = !serial || !ready.includes(serial) ? 'no Android device is connected' : missing.length ? `not built: ${missing.join(', ')}` : false;

export const adb = (...args: string[]) => execFileSync(adbPath!, ['-s', serial!, ...args], { encoding: 'utf8' });

/** One line that the example app wrote down: how long after "Start", and what. */
export interface Noted { at: number; what: string }

/** The connection to the device for one test file. */
export function phone() {
  let driver: AndroidDriver, log = '', watch: ReturnType<typeof spawn> | undefined, runs = 0;
  before(() => {
    if (skip) return;
    driver = new AndroidDriver({ device: serial });
    watch = spawn(adbPath!, ['-s', serial!, 'logcat', '-v', 'raw', '-s', 'MPLAB:I', '-T', '1'], { stdio: ['ignore', 'pipe', 'ignore'] });
    watch.stdout!.setEncoding('utf8').on('data', (d: string) => (log += d));
  });
  after(async () => { watch?.kill(); await driver?.close(); });
  return {
    get driver() { return driver; },
    /** Waits until this text can be read. Android tells of a new window up to a twentieth of a second after it was drawn, and until then, what is under it can still be seen and tapped. */
    async up(text: string) { for (const end = Date.now() + 5_000; !(await driver.snapshot()).nodes.some((n) => n.text === text);) if (Date.now() > end) throw new Error(`"${text}" did not come up`); },
    /** Opens a screen of the lab app and taps "Start". noted: what the app has written down since. */
    async lab(screen: string, { t = 1_500, timeoutMs = 4_000, secrets = [] as string[] } = {}) {
      const run = `test-${process.pid}-${++runs}`, app = new App(driver, LAB, timeoutMs, undefined, secrets);
      await app.open({ params: { screen, run, t: String(t) } });
      await app.tap({ text: 'Start' });
      // How long the app takes to draw its first screen depends on the phone. No test is about that.
      app.notes.length = 0;
      const noted = (): Noted[] => log.split(/\r?\n/).filter((l) => l.startsWith(`run=${run} `)).map((l) => { const [, at, what] = l.match(/ at=(-?\d+) (.*)$/)!; return { at: Number(at), what: what! }; });
      /** What reacted to a tap. The log takes a moment to arrive, so first wait for a line written now. */
      const hits = async () => { await flushed(run, noted); return noted().flatMap((n) => n.what.match(/^hit (.*)$/)?.[1] ?? []); };
      return { app, noted, hits };
    },
  };
  /** Logcat passes lines on in order. A line of our own that has arrived means that those before it have, too. */
  async function flushed(run: string, noted: () => Noted[]): Promise<void> {
    const mark = `flush-${++runs}`;
    adb('shell', 'log', '-t', 'MPLAB', '-p', 'i', `'run=${run} screen=- at=0 ${mark}'`);
    for (const end = Date.now() + 5_000; !noted().some((n) => n.what === mark); await new Promise((done) => setTimeout(done, 20))) if (Date.now() > end) throw new Error('the log of the device does not arrive');
  }
}

/** The notes without the one that the screen went on changing. How long the first screen of a Compose app takes depends on the phone, and no test is about that. */
export const calm = (notes: readonly string[]) => notes.filter((n) => !/화면이 계속 바뀜/.test(n));

/** A test that needs the device. untold: it is known to fail, because Android does not tell enough about this screen. */
export const onPhone = (name: string, work: () => Promise<void>, untold?: Untold) => test(name, { skip, ...(untold && { todo: UNTOLD[untold] }) }, work);
