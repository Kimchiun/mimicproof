import { say } from '../i18n/index.ts';

/** Picks out the crashes of the app under test from the crash buffer of logcat. */
export class CrashLog {
  package: string;
  private readonly report: (message: string) => void;
  private rest = '';
  private ours = false;

  constructor(pkg: string, report: (message: string) => void) { this.package = pkg; this.report = report; }

  write(chunk: string): void {
    const lines = (this.rest + chunk).split(/\r?\n/);
    this.rest = lines.pop()!;
    for (const line of lines) this.line(line);
  }

  private line(line: string): void {
    const native = line.match(/>>> (\S+) <<</)?.[1];
    if (native && this.mine(native)) this.report(say().driver.crashedNative);
    const process = line.match(/^Process: ([^,\s]+)/)?.[1];
    if (process) { this.ours = this.mine(process); return; }
    // The line right after the Process line has the name and message of the exception.
    if (this.ours) { this.ours = false; this.report(say().driver.crashed(line.trim())); }
  }

  /** "package:name" is another process of the same app. */
  private mine(process: string): boolean { return process.split(':')[0] === this.package; }
}
