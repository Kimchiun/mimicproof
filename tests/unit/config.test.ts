import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { loadConfig } from '../../src/core/config.ts';
import { setLanguage } from '../../src/i18n/index.ts';

let dir = '';
before(async () => { dir = await mkdtemp(join(tmpdir(), 'mimicproof-config-')); });
after(async () => { setLanguage('option', undefined); await rm(dir, { recursive: true, force: true }); });
const popups = async (list: string) => {
  await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: http://localhost:3000/\n    popups: ${list}\n`);
  return (await loadConfig(dir)).apps.shop!.popups;
};

test('Reads the windows that may be closed, named as in a test file', async () => {
  assert.deepEqual(await popups('[{ visible: Special offer, tap: Close }, { visible: { id: news }, tap: { role: button, name: Close }, in: { id: box } }]'), [
    { visible: { text: 'Special offer' }, tap: { text: 'Close' } },
    { visible: { id: 'news' }, tap: { role: 'button', name: 'Close' }, in: { id: 'box' } },
  ]);
  assert.deepEqual(await popups('[]'), []);
});

test('A window without a button, or with a misspelled one, stops before anything runs and shows how to write it', async () => {
  setLanguage('option', 'en');
  for (const wrong of ['Special offer', '[Special offer]', '[{ visible: Special offer }]', '[{ tap: Close }]', '[{ visible: Special offer, click: Close }]', '[{ visible: Special offer, tap: "" }]', '[{ visible: { title: Offer }, tap: Close }]', '[{ visible: { id: [a] }, tap: Close }]', '{ visible: Special offer, tap: Close }']) await assert.rejects(popups(wrong), /apps\.shop\.popups is a list of windows[\s\S]*- \{ visible: Special offer, tap: Close \}/, wrong);
});

test('A wrong address is shown without the password or the token in it', async () => {
  setLanguage('option', 'en');
  const said = async (web: string) => { await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop: ${web}\n`); return loadConfig(dir).then(() => assert.fail(web), (e: Error) => e.message); };
  for (const url of ['htp://kim:hun/ter@2@example.com/a?token=hunter-2', 'kim:hunter2@example.com:3000', 'localhost:3000/?a=1&key=hunter2#hunter2', '//kim:hunter2@example.com/']) {
    for (const web of [`{ web: { url: "${url}" } }`, `{ web: "${url}" }`, `"${url}"`]) {
      const message = await said(web);
      assert.doesNotMatch(message, /hun|ter|kim/, message);
      assert.match(message, /example\.com|localhost:3000/);
    }
  }
  assert.match(await said('{ web: { url: "localhost:3000/shop" } }'), /It is "localhost:3000\/shop" now/);
});
