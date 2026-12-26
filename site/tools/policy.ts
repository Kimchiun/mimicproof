// What the browser refuses on the published page, and on the one that serve.ts serves for the tests.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SITE = join(import.meta.dirname, '..');

/** Nothing comes from outside this site. The inline scripts, one in the page and one in the example shop, are named by their hashes. Only this site shows the shop in a frame. */
export async function rules(): Promise<string> {
  const pages = await Promise.all(['index.html', 'live/shop.html'].map((f) => readFile(join(SITE, f), 'utf8')));
  const inline = pages.flatMap((html) => [...html.replaceAll('\r\n', '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)]).map((m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`);
  return `default-src 'none'; script-src 'self' ${inline.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`;
}
