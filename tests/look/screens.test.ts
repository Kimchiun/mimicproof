import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { parseFlow } from '../../src/core/flow.ts';
import { locate } from '../../src/core/locate.ts';
import { targetOf } from '../../src/look/line.ts';
import { print } from '../../src/look/print.ts';
import { readScreen, type Item } from '../../src/look/screen.ts';
import { within } from '../../src/ai/scope.ts';
import { lab } from '../web/pages.ts';

let page: Awaited<ReturnType<typeof lab>>;
before(async () => { page = await lab(); });
after(() => page.close());

const shown = (screen: Awaited<ReturnType<typeof readScreen>>, find?: string) => print({ app: 'demo', address: page.url, scope: 'all', ...screen }, { find, all: true });
/** What a person copies: every row between the head and the notes. */
const pasted = (out: string) => out.split('\n').filter((l) => /^ {2}(- |# )/.test(l)).join('\n');
const steps = (block: string) => parseFlow(`app: demo\nsteps:\n${block}\n`, { file: 'pasted.yaml', env: {}, include: () => { throw new Error('no other file'); } }).steps;
const at = (items: Item[], name: string) => { const all = items.filter((i) => i.name === name); assert.equal(all.length, 1, `${name}: ${JSON.stringify(all)}`); return all[0]!; };

/** The page notes which element with data-n was clicked or typed into last. This does not go through the tool. */
const EARS = `<script>for (const type of ['click', 'focusin']) addEventListener(type, (e) => { S.n = e.target.closest('[data-n]')?.dataset.n; if (type === 'click') e.preventDefault(); }, true)</script>`;

/**
 * Pastes everything that look prints for this page into a test and does each step with the engine on a fresh page.
 * wanted: the lines that have to be there, with the data-n of the element that each has to reach. Lines that are not in it fail the test.
 */
async function pastes(html: string, wanted: Record<string, string>, app?: App): Promise<{ items: Item[]; out: string }> {
  app ??= await page.show(EARS + html);
  const screen = await readScreen(app), out = shown(screen), uses = screen.items.flatMap((i) => i.use ?? []);
  assert.deepEqual([...uses].sort(), Object.keys(wanted).sort());
  const all = steps(pasted(out));
  assert.equal(all.length, uses.length, 'Everything that was printed can be pasted at once');
  for (const use of uses) {
    const sel = targetOf(use)!, n = wanted[use]!, toPress = !use.startsWith('- expect');
    if (toPress) {
      app = await page.show(EARS + html);
      await steps(`  ${use}`)[0]!.run(app);
      assert.equal(await page.inPage('S.n'), n, use);
    } else {
      app = await page.show(EARS + html);
      await steps(`  ${use}`)[0]!.run(app);
      // Without that one element the check finds nothing any more, so it was not about another one.
      await page.inPage(`document.querySelector('[data-n="${n}"]').remove()`);
      assert.deepEqual(locate(await app.driver.snapshot(500), sel).filter((e) => e.visible && !e.silent).map((e) => e.text), [], use);
    }
  }
  return { items: screen.items, out };
}

test('Every line for a page with buttons, links and texts reaches its own element', async () => {
  await pastes(`<h1 data-n=1>Home</h1><nav><a data-n=2 href=/a>Home</a> <a data-n=3 href=/b>Orders</a></nav><p data-n=4>Welcome back, Kim</p><button data-n=5>Cart <span>3</span></button>
    <button data-n=6 aria-label="Close menu">&times;</button><button data-n=7 aria-label="Delete"><svg width=16 height=16><rect width=16 height=16 /></svg></button>`, {
    '- expect: { visible: { role: heading, name: Home } }': '1', '- tap: { role: link, name: Home }': '2', '- tap: Orders': '3', '- expect: { visible: "Welcome back, Kim" }': '4',
    '- tap: Cart': '5', '- tap: ×': '6', '- tap: { role: button, name: Delete }': '7',
  });
});

test('Names that mean something else in YAML are written so that they are read back as they are', async () => {
  const names = ['null', '#1 pick', 'Say "hi"', '- dash', 'a: b', '[x]', '{y}', "'single'", '* star', '&and', '!bang', '@me', 'C:\\temp\\new', 'x #y', '| pipe', '~', 'true', '12', '100%', 'a, b', 'trailing:', '1.50', '2026-01-02', '한글 버튼', '🍌 Banana', '? what', '%x', '`tick`', 'It’s “fine”…', 'a } b', '\ue8b6 Search', '0x1F', 'yes', '=', '<<'].filter((n) => n !== '=' && n !== '<<');
  const app = await page.show(EARS + names.map((n, i) => `<button data-n=${i} style="display:block">${n.replace(/&/g, '&amp;')}</button>`).join('')), screen = await readScreen(app), out = shown(screen);
  assert.equal(steps(pasted(out)).length, names.length);
  for (const [i, item] of screen.items.entries()) {
    assert.ok(item.use, JSON.stringify(item));
    await steps(`  ${item.use}`)[0]!.run(app);
    assert.equal(await page.inPage('S.n'), String(i), item.use);
  }
});

test('Of several elements with the same name, those with an ID get a line for the ID, and the others one for their row', async () => {
  const { items, out } = await pastes(`<ul>${['Apple', 'Banana'].map((n, i) => `<li><span data-n=t${i}>${n}</span> <button data-n=d${i} data-testid=del-${i}>Delete</button> <button data-n=v${i}>View</button></li>`).join('')}</ul><p>In stock</p><p>In stock</p>`, {
    '- expect: { visible: Apple }': 't0', '- expect: { visible: Banana }': 't1', '- tap: { id: del-0 }': 'd0', '- tap: { id: del-1 }': 'd1', '- tap: { text: View, row: Apple }': 'v0', '- tap: { text: View, row: Banana }': 'v1',
  });
  assert.deepEqual(items.filter((i) => i.name === 'In stock').map((i) => [i.use, i.missing]), Array(2).fill([undefined, 'same']));
  assert.match(out, /글자 2개 "In stock": 같은 이름이 둘 이상이라 고를 수 없음/);
});

test('A text that is twice in one paragraph gets no line', async () => {
  const { items } = await pastes('<h1 data-n=1>Fruit</h1><p>Apple<br><b data-n=2>Pear</b><br>Apple</p>', { '- expect: { visible: Fruit }': '1', '- expect: { visible: Pear }': '2' });
  assert.deepEqual(items.filter((i) => i.name === 'Apple').map((i) => i.missing), ['same', 'same']);
});

test('Picture buttons without a name are shown as such, with the line for the ID if there is one', async () => {
  const picture = '<svg width=16 height=16><rect width=16 height=16 /></svg>';
  const { items, out } = await pastes(`<button>${picture}</button><button data-n=1 id=like>${picture}</button><button data-n=2 id=":r1:" aria-label=Share>${picture}</button><button id="radix-7">${picture}</button>`, { '- tap: { id: like }': '1', '- tap: { role: button, name: Share }': '2' });
  assert.deepEqual(items.map((i) => i.missing), ['unnamed', undefined, undefined, 'unnamed']);
  assert.match(out, /버튼 2개 이름이 없어서/);
});

test('Marks what is behind something, and what cannot be used now', async () => {
  const veiled = await pastes(`<h1 data-n=1>Files</h1><label data-n=2>Name <input></label><div data-n=3 style="position:fixed;inset:0;background:#0008;pointer-events:none">Loading</div>`, { '- expect: { visible: Files }': '1', '- type: { into: Name, text: "" }': '2', '- expect: { visible: Loading }': '3' });
  assert.deepEqual(veiled.items.map((i) => [i.name, i.place, i.coveredBy]), [['Loading', 'here', undefined], ['Files', 'covered', '"Loading"'], ['Name', 'covered', '"Loading"']]);

  const app = await page.show('<button>Pay</button><button disabled>Save</button><div style="position:fixed;left:0;top:0;width:60px;height:60px;background:#fff">Wait</div>'), { items } = await readScreen(app);
  assert.equal(at(items, 'Pay').place, 'covered');
  assert.equal(at(items, 'Save').disabled, true);
  // The line is right, but the engine says that something is in the way.
  await assert.rejects(steps(`  ${at(items, 'Pay').use}`)[0]!.run(app), /Wait/);
});

test('Behind a dialog, a button with the same name gets no line, and the one in the dialog does', async () => {
  const { items } = await pastes(`<h1>Files</h1><button>Delete</button><div style="position:fixed;inset:0;background:#000"></div><div role=dialog style="position:fixed;left:300px;top:200px;width:300px;background:#fff"><h2 data-n=2>Delete this file?</h2><button data-n=3>Cancel</button><button data-n=4>Delete</button></div>`, {
    '- expect: { visible: Delete this file? }': '2', '- tap: Cancel': '3', '- tap: Delete': '4',
  });
  // Nobody can see the title now, so a check for it would fail.
  assert.deepEqual([at(items, 'Files').use, at(items, 'Files').missing], [undefined, 'unseen']);
  assert.deepEqual(items.filter((i) => i.name === 'Delete').map((i) => [i.place, i.missing]), [['covered', 'same'], ['here', undefined]]);
});

test('Shows neither what is typed into fields nor secret values', async () => {
  const app = await page.show(`<label>Memo <textarea>typed-one</textarea></label><label>Note <textarea id=t>typed-two</textarea></label><input aria-label=Code value=typed-three><input type=password aria-label=Password value=typed-four>
    <div role=textbox contenteditable aria-label=Letter>typed-five</div><label>Mail <input id=m></label><label>Pass <input type=password id=p></label><p id=echo>hello</p><button id=who>Log out</button>
    <script>t.value = 'typed-six'; m.oninput = () => { who.textContent = 'Log out ' + m.value; }; p.oninput = () => { echo.textContent = 'Your password: ' + p.value; }</script>`);
  await app.type({ field: 'Mail' }, 'mail-secret-1', { secret: true });
  await app.type({ field: 'Pass' }, 'pass-secret-2', { secret: true });
  const screen = await readScreen(app), all = [shown(screen), JSON.stringify(screen), JSON.stringify(within(screen, 'names')), JSON.stringify(within(screen, 'text'))];
  for (const out of all) assert.doesNotMatch(out, /typed-|secret-\d/);
  const { items } = screen;
  assert.deepEqual(['Memo', 'Note'].map((n) => [at(items, n).use, at(items, n).missing, at(items, n).filled]), [['- type: { into: Memo, text: "" }', undefined, true], ['- type: { into: Note, text: "" }', undefined, true]]);
  assert.equal(at(items, 'Password').use, '- type: { into: Password, text: "" }');
  // The name of the button shows the secret address, so only the ID is left.
  assert.equal(items.find((i) => i.id === 'who')!.use, '- tap: { id: who }');
});

test('Names only: prices, messages and other texts are not in there, not even as part of a card', async () => {
  const app = await page.show('<h1>Shop</h1><p>Welcome back, Kim Minsu</p><button style="display:grid"><b>Banana</b><span>$4.50</span></button><button>Cart <span>3</span></button><button style="display:grid"><b>Grapes</b><i>$1</i></button><button style="display:grid"><b>Grapes</b><i>$2</i></button><input aria-label=Search value=pears><p role=alert>Payment failed for card 1234</p>');
  const screen = await readScreen(app), names = within(screen, 'names'), out = print({ app: 'demo', address: page.url, scope: 'names', since: '2026-01-02', ...names });
  for (const o of [out, JSON.stringify(names)]) { assert.doesNotMatch(o, /4\.50|\$[12]\b|Minsu|failed|1234|pears|Cart 3/); assert.match(o, /Banana/); }
  assert.match(out, /다른 글자가 \d+개 더 있습니다/);
  assert.match(shown(screen), /\$4\.50[\s\S]*Payment failed/);
});

test('Tells what is further down, what people cannot see, and which areas cannot be read', async () => {
  const app = await page.show('<h1>Top</h1><button style="opacity:0">Ghost</button><div style="height:3000px"></div><button>Bottom</button><div style="position:absolute;left:-900px;top:0"><button>Aside</button></div><button style="display:none">Never</button><iframe src="/frame" width=300 height=100 style="position:absolute;top:100px;left:300px"></iframe>'), screen = await readScreen(app), out = shown(screen), { items } = screen;
  assert.equal(at(items, 'Bottom').place, 'beyond');
  await steps(`  ${at(items, 'Bottom').use}`)[0]!.run(app);
  assert.deepEqual([at(items, 'Aside').use, at(items, 'Aside').place], [undefined, 'unseen']);
  assert.equal(at(items, 'Ghost').unseen, 'faint');
  assert.doesNotMatch(out, /Never|카드 결제/);
  assert.match(out, /안을 읽을 수 없어서 목록에 없는 곳: iframe/);
});

test('Waits for the answer of the server before it reads the screen', async () => {
  page.wait = 700;
  const app = await page.show('<p id=a>Please wait</p><script>fetch("/wait").then(() => { a.textContent = "Three orders"; })</script>', 4_000), { items, waiting } = await readScreen(app);
  assert.deepEqual([items.map((i) => i.name), waiting], [['Three orders'], 0]);
});

test('A select box gets a line only if the tests of this version can choose from it', async () => {
  const app = await page.show('<label for=s>Shipping</label><select id=s><option>Standard<option>Express</select><label>Color <select><option>Red<option>Blue</select></label>'), { items } = await readScreen(app), able = targetOf('- choose: { from: Shipping, option: Express }') !== undefined, item = at(items, 'Shipping');
  assert.deepEqual([item.kind, item.use, item.missing], able ? ['select', '- choose: { from: Shipping, option: "" }', undefined] : ['select', undefined, 'choose']);
  assert.deepEqual(item.options, ['Standard', 'Express']);
  assert.ok(items.some((i) => i.name === 'Color' && i.kind === 'select'), JSON.stringify(items));
});

test('Options with the same words are told apart by their heading, and those that cannot be chosen are marked', async () => {
  const app = await page.show('<label for=s>Kind</label><select id=s><optgroup label=Drinks><option>Water<option>Other</optgroup><optgroup label=Food><option disabled>Bread<option>Other</optgroup></select>'), { items } = await readScreen(app);
  assert.deepEqual(at(items, 'Kind').options, ['Water', 'Drinks > Other', 'Bread(지금은 고를 수 없음)', 'Food > Other']);
  assert.match(print({ app: 'demo', address: page.url, scope: 'all', ...await readScreen(app) }), /under: 음료/);
  // The options may be data, such as the names of customers.
  assert.doesNotMatch(JSON.stringify(within(await readScreen(app), 'names')), /Water|Other/);
});

test('A long name with a secret where it is cut off shows no part of the secret, and is not suggested', async () => {
  const key = 'tok9Z81kQwLmXy72', long = `${'New key '.repeat(36)}${key}`;
  for (const [style, words] of [['', long], ['text-transform:uppercase', long.toUpperCase()]] as const) {
    const app = await page.show(`<input id="pw" type="password"><script>pw.oninput=()=>setTimeout(()=>{document.body.innerHTML='<a href="#" style="${style}">${long} and more</a><a href="#">Help</a>'},0)</script>`);
    await app.type({ id: 'pw' }, key, { secret: true });
    const { items } = await readScreen(app), link = items.find((i) => i.name?.startsWith(words.slice(0, 40)))!, all = JSON.stringify([items, app.screen]);
    assert.equal(link.use, undefined);
    assert.match(link.name!, /\(가려진 값\)/);
    assert.doesNotMatch(all, /[\uFDD4\uFDD5]/);
    for (let i = 0; i + 4 <= key.length; i++) assert.ok(!JSON.stringify(items).toLowerCase().includes(key.slice(i, i + 4).toLowerCase()), key.slice(i, i + 4));
  }
});
