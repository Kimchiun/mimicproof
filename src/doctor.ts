import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { promisify } from 'node:util';
import { loadConfig } from './core/config.ts';
import { say } from './i18n/index.ts';
import type { Platform } from './core/types.ts';
import { Adb, findSdk, sdkTool, type Device } from './drivers/adb.ts';
import { AGENT_APK } from './drivers/android.ts';
import { launchBrowser } from './drivers/web.ts';
import { nodeIsNew } from './node.ts';

const run = promisify(execFile);

export interface Finding { ok: boolean; what: string; fix?: string }
const good = (what: string): Finding => ({ ok: true, what });
const bad = (what: string, fix: string): Finding => ({ ok: false, what, fix });

/** Checks what is needed to run tests and tells how to fix what is missing. */
export async function doctor(platforms: Platform[]): Promise<number> {
  await loadConfig().catch(() => undefined); // Speak the language written in the settings file.
  const m = say().doctor, groups: [string, Promise<Finding[]>][] = [[m.common, common()]];
  if (platforms.includes('web')) groups.push([m.web, web()]);
  if (platforms.includes('android')) groups.push([m.android, android()]);
  let problems = 0;
  const verdicts: string[] = [];
  for (const [title, found] of groups) {
    console.log(`\n${title}`);
    const list = await found, bad = list.filter((f) => !f.ok).length;
    if (title !== m.common) verdicts.push(bad ? m.problems(title, bad) : m.ready(title));
    for (const f of list) {
      console.log(`  ${f.ok ? m.ok : m.problem}  ${f.what}`);
      if (!f.ok) { problems++; console.log(`        ${m.fix} ${f.fix}`); }
    }
  }
  console.log(`\n${verdicts.join('\n')}`);
  if (problems && platforms.length > 1) console.log(m.onePlatform);
  return problems ? 2 : 0;
}

async function common(): Promise<Finding[]> {
  const m = say().doctor, config = await loadConfig().then((c) => good(m.apps(Object.keys(c.apps).join(', '))), (e: Error) => bad(e.message, m.writeConfig));
  return [nodeIsNew() ? good(`Node.js ${process.versions.node}`) : bad(`Node.js ${process.versions.node}`, m.installNode), config];
}

async function web(): Promise<Finding[]> {
  try {
    const { browser, name } = await launchBrowser({});
    const version = browser.version();
    await browser.close();
    return [good(`${name} ${version}`), ...await reachable()];
  } catch { return [bad(say().doctor.noBrowser, say().doctor.installBrowser)]; }
}

/** Checks whether the address written in the settings file opens. */
async function reachable(): Promise<Finding[]> {
  const m = say().doctor, apps = await loadConfig().then((c) => Object.entries(c.apps), () => []);
  return Promise.all(apps.flatMap(([name, app]) => (app.web ? [{ name, url: app.web.url }] : [])).map(({ name, url }) =>
    fetch(url, { signal: AbortSignal.timeout(5_000) }).then(() => good(m.connected(name, url)), () => bad(m.notConnected(name, url), m.startApp))));
}

async function android(): Promise<Finding[]> {
  const m = say().doctor;
  if (!sdkTool('platform-tools', 'adb')) return [bad(m.noAdb(findSdk() ?? ''), m.installSdk)];
  const agent = existsSync(AGENT_APK) ? good(m.agent) : bad(m.noAgent, m.buildAgent);
  let devices: Device[];
  try { devices = await new Adb().devices(); } catch (e) { return [agent, bad((e as Error).message, m.restartAdb)]; }
  const out = [good(`Android SDK: ${findSdk()}`), agent, ...devices.map(describeDevice)];
  if (devices.some((d) => d.state === 'device')) return out;
  if (!devices.length) out.push(bad(m.noDevice, m.connectDevice));
  // Only if there is no device, checks whether this PC can run an emulator.
  const emulator = sdkTool('emulator', 'emulator');
  if (emulator) out.push(await acceleration(emulator));
  return out;
}

export function describeDevice(d: Device): Finding {
  const m = say().doctor;
  if (d.state === 'device') return good(m.device(d.serial));
  if (d.state === 'unauthorized') return bad(m.unauthorized(d.serial), m.allow);
  return bad(m.deviceState(d.serial, d.state), m.waitDevice);
}

async function acceleration(emulator: string): Promise<Finding> {
  const m = say().doctor, what = m.noAcceleration;
  if (await run(emulator, ['-accel-check']).then(() => true, () => false)) return good(m.acceleration);
  if (process.platform === 'linux') return bad(what, m.kvm);
  if (process.platform !== 'win32') return bad(what, m.accelCheck);
  const query = '(Get-CimInstance Win32_Processor | Select-Object -First 1).VirtualizationFirmwareEnabled; (Get-CimInstance Win32_ComputerSystem).HypervisorPresent';
  const on = await run('powershell.exe', ['-NoProfile', '-Command', query]).then((r) => /True/.test(r.stdout), () => undefined);
  if (on === false) return bad(`${what}. ${m.biosOff}`, m.bios);
  return bad(what, m.hypervisor);
}
