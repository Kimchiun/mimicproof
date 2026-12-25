import assert from 'node:assert/strict';
import { StepFailure } from '../../src/core/engine.ts';
import { calm, onPhone, phone } from './device.ts';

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

onPhone('Types into the fields of a Compose app, which have the text only when the next frame is drawn', async () => {
  const s = await p.lab('composeForm');
  for (const text of ['kim@example.com', 'lee@example.com', 'park@example.com']) await s.app.type({ field: 'Email' }, text);
  await s.app.clear({ field: 'Email' });
  await s.app.type({ field: 'Email' }, 'choi@example.com');
  await s.app.type({ field: 'Password' }, 'practice-1');
  // The app keeps this one on another thread.
  for (const text of ['Seoul', 'Busan', 'Jeju']) await s.app.type({ field: 'City' }, text);
  await s.app.type({ field: 'Phone' }, '01012345678');
  await s.app.tap({ text: 'Log in' });
  assert.deepEqual([await s.hits(), calm(s.app.notes)], [['login choi@example.com 10'], []]);
  await s.app.type({ field: 'Code' }, '12345');
  await assert.rejects(s.app.tap({ text: 'Log in' }), (e) => e instanceof StepFailure && e.condition === 'typed' && /"123"/.test(e.message));
});

onPhone('Goes on when the field is gone as soon as the code in it is complete', async () => {
  const s = await p.lab('code');
  await s.app.type({ role: 'textbox' }, '1234');
  await s.app.tap({ text: 'Pay' });
  assert.deepEqual([await s.hits(), holds(s, 'Code'), s.app.notes], [['pay'], '1234', []]);
});
