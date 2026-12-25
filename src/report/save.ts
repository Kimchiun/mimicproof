import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { REPORT_DIR } from '../brand.ts';
import { say } from '../i18n/index.ts';
import { collect, hiding, type Run } from './data.ts';
import { page } from './html.ts';
import { junit } from './junit.ts';
import { finished } from './words.ts';

/** The same minute may bring several runs, also from several terminals at once. */
const MOST = 1_000;
const two = (n: number) => String(n).padStart(2, '0');
/** 1224-0705: December 24, 7:05. */
export const nameOf = (d: Date): string => `${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;

/** Writes the report and returns where it is. It never replaces an earlier one. */
export async function saveReport(run: Run): Promise<string> {
  const redact = hiding(run.ran), file = finished(page(collect(run, redact)), redact), dir = resolve(run.root, REPORT_DIR);
  if (file === undefined) throw new Error(say().report.secretLeft);
  await mkdir(dir, { recursive: true });
  for (let n = 1; ; n++) {
    const path = join(dir, `${nameOf(run.started)}${n > 1 ? `-${n}` : ''}.html`);
    try { await writeFile(path, file, { flag: 'wx' }); return path; }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || n >= MOST) throw e; }
  }
}

/** Writes the JUnit file. Build servers look for it in the same place every time, so an earlier one is replaced. */
export async function saveJunit(run: Run, path: string): Promise<void> {
  const redact = hiding(run.ran), file = finished(junit(collect(run, redact)), redact);
  if (file === undefined) throw new Error(say().report.secretLeft);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, file);
}
