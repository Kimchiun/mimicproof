import assert from 'node:assert/strict';
import { StepFailure } from '../../src/core/engine.ts';
import { onPhone, phone } from './device.ts';

const p = phone();
const holds = (s: { noted(): { what: string }[] }, field: string) => s.noted().findLast((n) => n.what.startsWith(`holds ${field} "`))?.what.slice(`holds ${field} "`.length, -1);

onPhone('Types every letter, in Korean and in English, also when the text is long', async () => {
  const s = await p.lab('fields');
  for (const text of ['홍길동', '값이 읽히는 닭볶음탕 짧은 앉다', 'Alex Kim', '가나다 ABC 123 !@#$%^&*()_+"\'\\', '빠르게 치는 긴 글 '.repeat(40)]) {
    await s.app.type({ field: 'Name' }, text);
    await s.app.expect({ visible: { role: 'textbox', name: 'Name' }, value: text.trim() });
    await s.hits();
    assert.equal(holds(s, 'Name'), text);
  }
  await s.app.clear({ field: 'Name' });
  await s.hits();
  assert.equal(holds(s, 'Name'), '');
  assert.deepEqual(s.app.notes, []);
});

onPhone('Fails when a field does not take the whole text, and passes when the app only writes it in another way', async () => {
  const s = await p.lab('fields');
  await s.app.type({ field: 'Phone' }, '01012345678');
  await s.app.expect({ visible: { role: 'textbox', name: 'Phone' }, value: '010-1234-5678' });
  await s.app.type({ field: 'Digits' }, '4500');
  // The next action finds out that the text was cut off.
  await s.app.type({ field: 'Short' }, '가나다라마');
  await assert.rejects(s.app.type({ field: 'Digits' }, '1'), (e) => e instanceof StepFailure && e.condition === 'typed' && /가나다/.test(e.message));
});

onPhone('A field that is meant to cut the text off can be checked', async () => {
  const s = await p.lab('fields');
  await s.app.type({ field: 'Short' }, '가나다라마');
  await s.app.expect({ visible: { role: 'textbox', name: 'Short' }, value: '가나다' });
  await s.app.type({ field: 'Digits' }, '12');
});

onPhone('Types passwords without reading them back, and notices when some of one is missing', async () => {
  const s = await p.lab('fields');
  await s.app.type({ field: 'Secret' }, 'shop-pass-1');
  await s.hits();
  assert.equal(holds(s, 'Secret'), 'shop-pass-1');
  assert.ok(!JSON.stringify(s.app.screen).includes('shop-pass-1'));
  await assert.rejects(s.app.type({ field: 'Short secret' }, '12345678'), (e) => e instanceof StepFailure && e.condition === 'typed' && !e.message.includes('1234'));
});

onPhone('Types into fields that scrolling brings up, on several lines and in Compose, and Enter reaches the app', async () => {
  const s = await p.lab('fields');
  await s.app.type({ field: 'Notes' }, '첫 줄\n둘째 줄');
  await s.app.type({ field: 'Composed' }, '컴포즈 입력');
  await s.app.expect({ visible: { role: 'textbox', name: 'Composed' }, value: '컴포즈 입력' });
  await s.app.type({ field: 'Search' }, '바나나');
  await s.app.press('enter');
  assert.deepEqual(await s.hits(), ['search 바나나']);
});
