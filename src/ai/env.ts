import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { looksSecret } from '../core/secrets.ts';

/** Environment variables that surely belong to other programs. Text on a screen may ask an AI tool to type one of them into the app. */
const OTHERS = /^(?:AWS|AZURE|GOOGLE|GCP|GCLOUD|GITHUB|GH|GITLAB|BITBUCKET|GIT|NPM|NODE|PNPM|YARN|ANTHROPIC|CLAUDE|OPENAI|CODEX|CURSOR|GEMINI|HF|SSH|GPG|DOCKER|KUBE|VERCEL|CLOUDFLARE)_/i;
export const ofOthers = (name: string): boolean => OTHERS.test(name);
/** Whether the user may let AI tools type this one into any field. The others only go into fields for passwords, or nowhere. */
export const mayBeAllowed = (name: unknown): name is string => typeof name === 'string' && /^[A-Za-z_]\w*$/.test(name) && !ofOthers(name) && !looksSecret(name);

/** Folders with a lot in them, and none of it a test. */
const SKIPPED = /^(?:\.|node_modules$|dist$|build$)/;
const DEEPEST = 8, MOST_FILES = 2_000;
async function filesIn(root: string): Promise<string[]> {
  const found: string[] = [], look = async (dir: string, depth: number): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (found.length >= MOST_FILES) return;
      if (e.isDirectory() && depth < DEEPEST && !SKIPPED.test(e.name)) await look(join(dir, e.name), depth + 1);
      else if (e.isFile() && /\.ya?ml$/i.test(e.name)) found.push(join(dir, e.name));
    }
  };
  await look(root, 0);
  return found;
}
/** The environment variables that the YAML tests of an app type, without those that can only go into a field for passwords. A file that cannot be read has none. */
export async function namesInTests(root: string, app: string): Promise<string[]> {
  const names = new Set<string>();
  for (const file of await filesIn(root)) {
    let test: { app?: unknown; steps?: unknown } | null;
    try { test = parse(await readFile(file, 'utf8'), { logLevel: 'silent' }) as typeof test; } catch { continue; }
    if (test?.app !== app || !Array.isArray(test.steps)) continue;
    for (const step of test.steps as ({ type?: { env?: unknown } } | null)[]) { const name = step?.type?.env; if (mayBeAllowed(name)) names.add(name); }
  }
  return [...names].sort();
}
