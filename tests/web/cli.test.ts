import '../ko.ts';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { forPeople } from '../people.ts';

const cli = resolve('src/cli.ts'), server = createServer((q, r) => { if (/down|empty/.test(q.url!)) r.statusCode = 503; r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/empty' ? '' : q.url === '/down' ? '<h1>503</h1>' : '<p>본문</p>'); });
let dir = '';
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-cli-'));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: http://127.0.0.1:${(server.address() as AddressInfo).port}/\n`);
  await writeFile(join(dir, 'good.yaml'), 'name: 멀쩡함\napp: shop\nsteps:\n  - open\n  - expect: { visible: 본문 }\n');
  await writeFile(join(dir, 'typo.yaml'), 'name: 오타\napp: shop\nsteps:\n  - tpa: 본문\n');
  // A test where nobody handles a step that has already failed, and one that only checks things that are not visible.
  await writeFile(join(dir, 'lost.ts'), `import { flow } from ${JSON.stringify(pathToFileURL(resolve('src/index.ts')).href)};\nflow('빠뜨림', 'shop', async (app) => { await app.open(); void app.expect({ visible: { text: '없는 글자' } }); await new Promise((r) => setTimeout(r, 1_500)); });\nflow('제 확인', 'shop', async (app) => { await app.open(); await app.expect({ visible: { text: '본문' } }); throw new RangeError('제가 정한 조건'); });\n`);
  await writeFile(join(dir, 'gone.yaml'), 'name: 안 보임만\napp: shop\nsteps:\n  - open\n  - expect: { notVisible: 오류 }\n');
  await writeFile(join(dir, 'hidden.yaml.txt'), '');
  await writeFile(join(dir, 'part.yaml'), 'steps:\n  - expect: { visible: 본문 }\n  - expect: { visible: 없음 }\n');
  await writeFile(join(dir, 'uses.yaml'), 'name: 불러옴\napp: shop\nsteps:\n  - open\n  - use: part.yaml\n');
  await writeFile(join(dir, 'noapp.yaml'), 'name: 없는 앱\napp: shpo\nsteps:\n  - open\n');
});
after(async () => { server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true }); });
const inside = (cwd: string, ...args: string[]) => new Promise<{ code: number; out: string }>((done) => { execFile(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', env: forPeople() }, (e, out, err) => done({ code: Number(e?.code ?? 0), out: out + err })); });
const run = (...files: string[]) => inside(dir, 'test', ...files, '--platform', 'web');
/** Runs good.yaml with another config file. */
const withConfig = async (config: string, ...args: string[]) => {
  const other = await mkdtemp(join(tmpdir(), 'mimicproof-config-'));
  try {
    await writeFile(join(other, 'mimicproof.config.yaml'), config);
    return await inside(other, 'test', join(dir, 'good.yaml'), ...args);
  } finally { await rm(other, { recursive: true, force: true }); }
};

test('One wrong file does not stop the others, and files that could not run are counted', async () => {
  const { code, out } = await run('typo.yaml', 'good.yaml', 'noapp.yaml', 'missing.yaml');
  assert.match(out, /typo\.yaml:4: "tpa" 명령은 없습니다/);
  assert.match(out, /통과 {2}검증: 본문 보임/);
  assert.match(out, /4개 가운데 통과 1, 실패 0, 실행하지 못함 3: typo\.yaml, noapp\.yaml, missing\.yaml/);
  assert.equal(code, 2);
});

test('Tells you when a file has .txt after its name', async () => {
  const { code, out } = await run('hidden.yaml');
  assert.match(out, /파일이 없습니다: .*hidden\.yaml\n\s+이름이 hidden\.yaml\.txt인 파일이 있습니다/);
  assert.equal(code, 2);
});

test('Tells which file and line the failed step is in', async () => {
  const { code, out } = await run('uses.yaml', '--timeout', '300');
  assert.match(out, /실패 {2}검증: 없음 보임[\s\S]*이 단계가 적힌 곳: part\.yaml:3/);
  assert.equal(code, 1);
});

test('When the server is not there, no step is told as failed, since the end says that no test has failed', async () => {
  for (const [page, step] of [['down', '검증: 본문 보임'], ['empty', '앱 열기']] as const) {
    const { code, out } = await withConfig(`apps:\n  shop:\n    web:\n      url: http://127.0.0.1:${(server.address() as AddressInfo).port}/${page}\n`, '--platform', 'web', '--timeout', '500');
    assert.match(out, new RegExp(`여기서 멈춤 {2}${step}`));
    assert.match(out, /실패 0, 확인하지 못함 1/);
    assert.doesNotMatch(out, /실패 {2}/);
    assert.equal(code, 2);
  }
});

test('Ends without starting a browser when there is no file to run', async () => {
  const { code, out } = await run('typo.yaml');
  assert.match(out, /1개 가운데 통과 0, 실패 0, 실행하지 못함 1: typo\.yaml/);
  assert.equal(code, 2);
});

test('A failed step without await does not slip by as a pass, and an error thrown by the test counts as a failure', async () => {
  const { code, out } = await run('lost.ts', '--timeout', '500');
  assert.match(out, /기다리지 않은 일이 이 테스트 안에서 실패했습니다\. 모든 단계 앞에 await를 적어 주세요\.[\s\S]*없는 글자/);
  assert.match(out, /실패 {2}제 확인 [\s\S]*RangeError: 제가 정한 조건/);
  assert.match(out, /2개 가운데 통과 0, 실패 1, 확인하지 못함 1/);
  assert.equal(code, 1);
});

test('Writes why it cannot call it a pass under the step, and ends as failed', async () => {
  const { code, out } = await run('gone.yaml', '--timeout', '2500');
  assert.match(out, /통과 {2}검증: 오류 안 보임[\s\S]*실패 {2}"앱 열기" 뒤에 안 보이는 것만 확인함\. 화면이 비어 있거나 망가져도 맞게 됨\.\s+남아 있어야 하는 것도 하나 확인해야 함\. 지금 화면에 있는 것: "본문"/);
  assert.match(out, /알림 {2}맞은 뒤에도 되돌아오는 것이 있는지 [12]\.\d초를 더 지켜봤습니다/);
  assert.equal(code, 1);
});

test('When the time limit in the config file is wrong, does not blame an option that was not used', async () => {
  const sub = await mkdtemp(join(dir, 'sub-'));
  await writeFile(join(sub, 'mimicproof.config.yaml'), 'apps:\n  shop:\n    web:\n      url: http://127.0.0.1:1/\ntimeoutMs: 10\n');
  const out = await new Promise<string>((done) => { execFile(process.execPath, [cli, 'test', join(dir, 'good.yaml'), '--platform', 'web'], { cwd: sub, encoding: 'utf8', env: forPeople() }, (_e, out, err) => done(out + err)); });
  assert.match(out, /sub-.*mimicproof\.config\.yaml: timeoutMs는 밀리초 단위이고 100 이상이어야 합니다/);
  assert.doesNotMatch(out, /--timeout/);
});

test('Runs without --platform where the app has settings', async () => {
  const { code, out } = await inside(dir, 'test', 'good.yaml');
  assert.match(out, /\[web\] 멀쩡함[\s\S]*1개 가운데 통과 1/);
  assert.equal(code, 0);
});

test('Asks which platform to use when the app has settings for two, instead of choosing by itself', async () => {
  const both = 'apps:\n  shop:\n    web: { url: "http://127.0.0.1:1/" }\n    android: { package: a.b }\n', { code, out } = await withConfig(both);
  assert.match(out, /플랫폼이 둘 이상 적혀 있습니다: web, android\. [\s\S]*예: --platform web/);
  assert.equal(code, 2);
});

test('Shows how to write the address when it is missing or in the wrong place', async () => {
  for (const [config, url] of [
    ['apps:\n  shop:\n', 'http://localhost:3000/'],
    ['apps:\n  shop: http://127.0.0.1:1/\n', 'http://127.0.0.1:1/'],
    ['apps:\n  shop:\n    web: http://127.0.0.1:1/\n', 'http://127.0.0.1:1/'],
    ['apps:\n  shop:\n    url: http://127.0.0.1:1/\n', 'http://127.0.0.1:1/'],
    ['apps:\n  shop:\n  web:\n    url: http://127.0.0.1:1/\n', 'http://localhost:3000/'],
  ] as const) {
    const { code, out } = await withConfig(config);
    assert.ok(out.includes(`"shop"의 주소를 아래처럼 적어 주세요`) && out.includes(`  apps:\n    shop:\n      web:\n        url: ${url}`), `${config}\n${out}`);
    assert.equal(code, 2);
  }
});

test('An address without http:// is reported before a browser is opened', async () => {
  for (const url of ['localhost:3000', 'www.example.com', '']) {
    const { code, out } = await withConfig(`apps:\n  shop:\n    web:\n      url: ${url}\n`);
    assert.match(out, /apps\.shop\.web\.url에는 http:\/\/localhost:3000\/ 같은 전체 주소가 필요합니다/);
    assert.equal(code, 2);
  }
});

test('Ends when it is done, with the same exit code, also if something is left that would keep it alive', async () => {
  // Such as a browser that has hung while it started.
  const env = { ...forPeople(), NODE_OPTIONS: '--import=data:text/javascript,setInterval(()=>{},1000)' };
  for (const [file, code] of [['good.yaml', 0], ['typo.yaml', 2]] as const) {
    const r = await new Promise<{ code: number | null; killed: boolean; out: string }>((done) => { const p = execFile(process.execPath, [cli, 'test', file], { cwd: dir, encoding: 'utf8', env, timeout: 30_000 }, (_, out, err) => done({ code: p.exitCode, killed: p.killed, out: out + err })); });
    assert.deepEqual([r.code, r.killed], [code, false], r.out);
    if (code === 0) assert.match(r.out, /\.html/);
  }
});
