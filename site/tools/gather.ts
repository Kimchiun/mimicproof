// Copies what visitors need, and nothing else, into a new folder that can be uploaded as it is. Usage: node site/tools/gather.ts <new folder>
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SITE = join(import.meta.dirname, '..'), PUBLIC = ['index.html', 'style.css', 'page.js', 'runs.js', 'logo.svg', 'share.png', 'fonts', 'shots', 'words'], to = process.argv[2];
if (!to) throw new Error('Usage: node site/tools/gather.ts <new folder>');
await mkdir(to); // Fails when the folder exists, so nothing old is published by accident
for (const name of PUBLIC) await cp(join(SITE, name), join(to, name), { recursive: true });

// The browser itself then refuses anything from outside this site. The one inline script is named by its hash.
const inline = [...(await readFile(join(SITE, 'index.html'), 'utf8')).replaceAll('\r\n', '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]!).digest('base64')}'`);
const policy = `default-src 'none'; script-src 'self' ${inline.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
const headers = { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
// The address that Vercel gives the project sends people to the page's own address. With /:path*, Vercel left out the first page.
const redirects = [{ source: '/(.*)', has: [{ type: 'host', value: 'mimicproof.vercel.app' }], destination: 'https://mimicproof.js.org/$1', permanent: false }];
await writeFile(join(to, 'vercel.json'), JSON.stringify({ framework: null, buildCommand: null, installCommand: null, outputDirectory: '.', redirects, headers: [{ source: '/(.*)', headers: Object.entries(headers).map(([key, value]) => ({ key, value })) }] }, null, 2));
console.log((await readdir(to, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length, 'files in', to);
