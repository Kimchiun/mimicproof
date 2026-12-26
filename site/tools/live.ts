// Puts the real engine of MimicProof into two files that a web page can load, and the example shop next to them. Usage: node site/tools/live.ts [folder with the src to use]
// Without a folder it uses the src of this repository. The page should run what people get from npm, so give it the folder of the published version until the two are the same.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';

const SITE = join(import.meta.dirname, '..'), REPO = join(SITE, '..'), OUT = join(SITE, 'live'), FROM = resolve(process.argv[2] ?? REPO);
const { version } = JSON.parse(await readFile(join(FROM, 'package.json'), 'utf8')) as { version: string };
/** What the engine uses of Node.js. Nothing is written to a disk here. */
const NODE: Record<string, string> = {
  'node:fs/promises': 'const nothing = async () => {}; module.exports = { mkdir: nothing, rm: nothing, writeFile: nothing };',
  'node:path': "const join = (...all) => all.filter(Boolean).join('/'); module.exports = { join, resolve: join, dirname: (path) => path.replace(/\\/?[^/]*$/, '') };",
  'node:fs': "module.exports = { readFileSync() { throw new Error('There are no files here'); } };",
};
const SHIM = `const process = { env: {}, on() {}, off() {} }, setImmediate = (f) => setTimeout(f), Buffer = class Buffer extends Uint8Array { static from(text) { return new Buffer(typeof text === 'string' ? new TextEncoder().encode(text) : text); } static alloc(size) { return new Buffer(size); } static concat(all) { return Buffer.from(all.flatMap((b) => [...b])); } toString() { return btoa(String.fromCharCode(...this)); } };`;

// The compiler turns everything into CommonJS in a new temporary folder: our files, the chosen src, and the yaml package. The folder is left there.
const work = await mkdtemp(join(tmpdir(), 'mimicproof-live-')), JS = join(work, 'js');
await cp(join(FROM, 'src'), join(work, 'src'), { recursive: true });
await cp(join(SITE, 'tools/live'), join(work, 'site/tools/live'), { recursive: true });
await cp(join(REPO, 'node_modules/yaml/browser/dist'), join(work, 'yaml'), { recursive: true });
await writeFile(join(work, 'package.json'), '{}');
await writeFile(join(work, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'CommonJS', moduleResolution: 'bundler', rootDir: '.', outDir: 'js', allowJs: true, noCheck: true, removeComments: true, rewriteRelativeImportExtensions: true, types: [], paths: { yaml: ['./yaml/index.js'] } }, files: ['site/tools/live/driver.ts', 'site/tools/live/frame.ts'] }));
execFileSync(process.execPath, [join(REPO, 'node_modules/typescript/lib/tsc.js'), '-p', work], { stdio: 'inherit' });

/** Every file that entry needs, in one script. */
async function bundle(entry: string, name: string): Promise<string> {
  const ids = new Map<string, number>(), parts: string[] = [];
  const take = async (file: string): Promise<number> => {
    if (ids.has(file)) return ids.get(file)!;
    const id = ids.size; ids.set(file, id);
    let code = NODE[file] ?? (await readFile(file, 'utf8')).replace(/^"use strict";\r?\n/, '').replace(/^ +/gm, '');
    for (const [whole, what] of [...code.matchAll(/require\("([^"]+)"\)/g)]) code = code.replaceAll(whole, `require(${await take(what === 'yaml' ? join(JS, 'yaml/index.js') : NODE[what!] ? what! : resolve(dirname(file), what!))})`);
    parts[id] = `(module, exports, require) => {\n${code}\n}`;
    return id;
  };
  await take(join(JS, entry));
  return `(() => {\n"use strict";\n${SHIM}\nconst parts = [${parts.join(',\n')}], had = [];\nconst require = (n) => { if (!had[n]) { had[n] = { exports: {} }; parts[n](had[n], had[n].exports, require); } return had[n].exports; };\n${name ? `window.${name} = ` : ''}require(0);\n})();\n`;
}

await mkdir(OUT, { recursive: true });
const license = (await readFile(join(REPO, 'node_modules/yaml/LICENSE'), 'utf8')).trim();
const made = `Made by tools/live.ts from MimicProof ${version}; do not edit. https://github.com/Kimchiun/mimicproof`;
await writeFile(join(OUT, 'engine.js'), `/*! ${made}\nMimicProof: Apache-2.0. It includes yaml:\n${license} */\n${await bundle('site/tools/live/driver.js', 'MIMICPROOF_ENGINE')}window.MIMICPROOF_ENGINE.version = ${JSON.stringify(version)};\n`);
await writeFile(join(OUT, 'frame.js'), `/*! ${made} Apache-2.0 */\n${await bundle('site/tools/live/frame.js', '')}`);
const shop = await readFile(join(REPO, 'examples/shop-web/index.html'), 'utf8');
if (!shop.includes('</title>')) throw new Error('The example shop has no title to put the script after');
await writeFile(join(OUT, 'shop.html'), shop.replace('</title>', '</title><script src="frame.js"></script>'));
console.log(`MimicProof ${version} from ${FROM.split(sep).join('/')}`);
