import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { lab, passes, runs, stops } from './pages.ts';

// The same button on every row: { text: Delete, row: Apple }.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

/** On these screens, every button with data-of notes its row. */
const run = (html: string, steps: string) => runs(web, `<h1>Cart</h1>${html}<p id="n"></p><script>addEventListener('click',(e)=>{const b=e.target.closest('[data-of]');if(b)n.textContent='Did '+b.dataset.of})</script>`, steps, outDir);

const FRUIT = ['Apple', 'Banana', 'Cherry'], each = (one: (f: string) => string, all = FRUIT) => all.map(one).join(''), del = (f: string) => `<button data-of="${f}">Delete</button>`;
const LISTS: [string, string][] = [
  ['a list', `<ul>${each((f) => `<li><span>${f}</span> $3 ${del(f)}</li>`)}</ul>`],
  ['a list with the text right next to the button', `<ul>${each((f) => `<li>${f} ${del(f)}</li>`)}</ul>`],
  ['a table', `<table><tr><th>Item<th>Price<th></tr>${each((f) => `<tr><td>${f}</td><td>$3</td><td>${del(f)}</td></tr>`)}</table>`],
  ['a table with several things in each cell', `<table>${each((f) => `<tr><td><b>${f}</b> <small>fresh</small></td><td>2 <small>left</small></td><td>${del(f)}</td></tr>`)}</table>`],
  ['a table with one row left', `<table><tr><td>Apple</td><td>$3</td><td>${del('Apple')}</td></tr></table>`],
  ['a table made of boxes with roles', `<div role="table">${each((f) => `<div role="row"><div role="cell">${f}</div><div role="cell">${del(f)}</div></div>`)}</div>`],
  ['boxes without any role', `<div>${each((f) => `<div><div>${f}</div><div>$3</div>${del(f)}</div>`)}</div>`],
  ['boxes with the text right next to the button', `<div>${each((f) => `<div>${f} ${del(f)}</div>`)}</div>`],
  ['cards with a picture of the same name', `<div style="display:flex">${each((f) => `<div><img alt="${f}" src="/white.gif" width="40" height="40"><h3>${f}</h3><p>$3</p>${del(f)}</div>`)}</div>`],
  ['articles with a heading and a footer', each((f) => `<article><header><h3>${f}</h3></header><p>Good</p><footer>${del(f)}</footer></article>`)],
  ['a list in groups, with a button for each group', each((g) => `<section><h2>Shop ${g}</h2><ul>${each((f) => `<li><span>${f}${g}</span>${del(f + g)}</li>`)}</ul><footer>${del(`all of ${g}`)}</footer></section>`, ['', '2'])],
  ['names in capital letters', `<style>span{text-transform:uppercase}</style><ul>${each((f) => `<li><span>${f}</span> ${del(f)}</li>`)}</ul>`],
];
for (const [what, html] of LISTS) test(`Taps the button in the row of a text: ${what}`, async () => passes(await run(html, `- tap: { text: Delete, row: Apple }\n- expect: { visible: Did Apple }`)));
test('Taps the button in the last row, too', async () => passes(await run(LISTS[2]![1], `- tap: { text: Delete, row: Cherry }\n- expect: { visible: Did Cherry }`)));
test('Taps a picture button by its role and name in a row', async () => passes(await run(`<ul>${each((f) => `<li>${f} <button aria-label="Delete" data-of="${f}"><svg width="16" height="16"><rect width="16" height="16"/></svg></button></li>`)}</ul>`, `- tap: { role: button, name: Delete, row: Banana }\n- expect: { visible: Did Banana }`)));
test('Types into the field of a row and checks it', async () => passes(await run(`<table>${each((f) => `<tr><td>${f}</td><td><input aria-label="Quantity" value="1"></td></tr>`)}</table>`, `- type: { into: { name: Quantity, row: Banana }, text: "5" }\n- expect: { visible: { name: Quantity, row: Banana }, value: "5" }\n- expect: { visible: { name: Quantity, row: Apple }, value: "1" }`)));
test('Chooses from the select box of a row', async () => passes(await run(`<table>${each((f) => `<tr><td>${f}</td><td><select aria-label="Size"><option>S<option>L</select></td></tr>`)}</table>`, `- choose: { from: { name: Size, row: Banana }, option: L }\n- expect: { visible: { name: Size, row: Banana }, value: L }\n- expect: { visible: { name: Size, row: Apple }, value: S }`)));

const order = (title: string, things: string[], n: number) => `<li>${title} <ul>${each((t) => `<li>${t}</li>`, things)}</ul> <button data-of="order ${n}">Delete</button></li>`;
for (const [what, title] of [['next to the list', (n: number) => `Order ${n}`], ['in a heading', (n: number) => `<h2>Order ${n}</h2>`], ['in an element', (n: number) => `<span>Order ${n}</span>`]] as const) for (const things of [['Apple'], ['Apple', 'Banana']]) {
  const html = `<ul>${order(title(1), things, 1)}${order(title(2), ['Pear'], 2)}</ul>`;
  test(`Does not delete a whole order for one of its ${things.length} things, with its number ${what}`, async () => {
    stops(await run(html, '- tap: { text: Delete, row: Apple }'), /only in a bigger box around that row/);
    passes(await run(html, '- tap: { text: Delete, row: Order 1 }\n- expect: { visible: Did order 1 }'));
  });
}
// A card with its name in a list and an order without a title look the same.
for (const [what, before, things] of [['two things', '', ['Apple', 'Banana']], ['one thing', '', ['Apple']], ['a checkbox and a button before them', '<input type="checkbox" aria-label="Pick"> <button>Fold</button>', ['Apple', '$3']]] as const) for (const [box, end] of [['li', 'li'], ['article', 'article']]) {
  const html = [things, ['Pear', 'Plum']].map((all, i) => `<${box}>${before}<ul>${all.map((t) => `<li>${t}</li>`).join('')}</ul> <button data-of="order ${i + 1}">Delete</button></${end}>`).join('');
  test(`Does not delete a whole order without a title for its first thing: <${box}> with ${what}`, async () => stops(await run(box === 'li' ? `<ul>${html}</ul>` : html, '- tap: { text: Delete, row: Apple }'), /only in a bigger box around that row[^]*or look for the element by its ID/));
}
/** The button for the whole order is in an item of its own at the end of the list. */
const last = (title: string, button = 'Delete', css = '') => `<style>${css}</style><ul>${[['Apple', 'Banana'], ['Pear', 'Plum']].map((all, i) => `<li>${title && `<h2>${title} ${i + 1}</h2>`}<ul class="things">${all.map((t) => `<li>${t}</li>`).join('')}<li><button data-of="order ${i + 1}">${button}</button></li></ul></li>`).join('')}</ul>`;
for (const [what, html] of [['below the things', last('Order')], ['below the things of an order without a title', last('')], ['next to the things of an order with a title', last('Order', 'Delete', '.things{display:flex}')]] as const) test(`Does not delete a whole order for one of its things, with the button ${what}`, async () => {
  for (const row of ['Apple', 'Banana']) stops(await run(html, `- tap: { text: Delete, row: ${row} }`), /only in a bigger box around that row/);
});

const TODO = (inner: (f: string) => string, all = FRUIT) => `<ul>${each((f) => `<li>${inner(f)}</li>`, all)}</ul>`;
for (const [what, inner, role] of [
  ['a checkbox', (f: string) => `<input type="checkbox" data-of="${f}"><label>${f}</label>`, 'checkbox'],
  ['a checkbox that the app draws itself', (f: string) => `<input type="checkbox" style="opacity:0" data-of="${f}"><label>${f}</label>`, 'checkbox'],
  ['a picture button', (f: string) => `<label>${f}</label><button data-of="${f}"><svg width="16" height="16"><rect width="16" height="16"/></svg></button>`, 'button'],
] as const) for (const all of [FRUIT, ['Apple']]) test(`Finds the row of a list that has only a text and ${what} without a name, with ${all.length} left`, async () =>
  passes(await run(TODO(inner, all), `- tap: { role: ${role}, row: Apple }\n- expect: { visible: Did Apple }`)));
test('OK, passes with a note: people who may only read the list have no button in the row', async () => {
  const r = await run(TODO((f) => f), '- expect: { visible: Apple }\n- expect: { notVisible: { text: Delete, row: Apple } }');
  assert.equal(r.status, 'passed');
  assert.match(r.notes.join(), /^"Apple" stands alone in its row, so "Delete" is not there either\./);
});
test('Bug, passes only with a note: the row is gone, and a menu has the same word', async () => {
  for (const menu of [TODO((f) => f), TODO((f) => `<a href="#">${f}</a>`)]) {
    const r = await run(`<nav>${menu}</nav><table>${each((f) => `<tr><td>${f}</td><td>Done</td></tr>`, ['Melon', 'Peach'])}</table>`, '- expect: { visible: Melon }\n- expect: { notVisible: { text: Waiting, row: Apple } }');
    assert.deepEqual([r.status, r.notes.length], ['passed', 1], JSON.stringify(r));
    assert.match(r.notes[0]!, /because "Apple" is also in a menu/);
  }
});

/** The word that names the row is on the page before the row, too. */
const TABLE = `<table>${each((f) => `<tr><td>${f}</td><td>${f === 'Apple' ? 'Paid' : 'Open'}</td><td>${del(f)}</td></tr>`)}</table>`;
for (const [what, before] of [['the title of the page', '<h2>Apple</h2>'], ['a text', '<p>Apple</p>'], ['a link in a menu', '<nav><a href="#">Apple</a> <a href="#">Pear</a></nav>'], ['an item of a menu', '<nav><ul><li>Apple</li><li>Pear</li></ul></nav>'], ['a button that filters', '<button>Apple</button>']] as const) {
  test(`Finds the row when ${what} above it has the same word`, async () => {
    passes(await run(before + TABLE, '- tap: { text: Delete, row: Apple }\n- expect: { visible: Did Apple }\n- expect: { visible: { text: Paid, row: Apple } }\n- expect: { notVisible: { text: Open, row: Apple } }'));
    stops(await run(before + TABLE, '- tap: Delete'), /3 elements match|\{ text: Delete, row: \w+ \}/);
  });
}

const NEXT = '<style>.tr{display:flex}.tr>li{list-style:none;margin:0 9px}</style>';
const columns = (cells: (f: string, i: number) => string[], tag = 'ul class="tr"') => FRUIT.map((f, i) => `<${tag}>${cells(f, i).map((c) => `<li>${c}</li>`).join('')}</${tag.split(' ')[0]}>`).join('');
for (const [what, html] of [
  ['with a number first', columns((f, i) => [`${i + 1}`, f, '$3', del(f)])],
  ['with a state first', columns((f) => ['On its way', f, del(f)])],
  ['with several buttons', columns((f, i) => [`${i + 1}`, f, `<button>Edit</button> ${del(f)}`])],
  ['inside a list', `<ul>${FRUIT.map((f, i) => `<li><ul class="tr"><li>${i + 1}</li><li>${f}</li><li>${del(f)}</li></ul></li>`).join('')}</ul>`],
  ['with titles', `<ul class="tr"><li>No.</li><li>Name</li><li>Price</li><li>Action</li></ul>${columns((f, i) => [`${i + 1}`, f, '$3', del(f)])}`],
] as const) test(`Finds the row of a table whose columns are the items of a list, ${what}`, async () => passes(await run(`${NEXT}<div>${html}</div>`, '- tap: { text: Delete, row: Banana }\n- expect: { visible: Did Banana }')));
test('Checks another column of a table whose columns are the items of a list', async () => {
  const html = `${NEXT}<div>${columns((f, i) => [`${i + 1}`, f, f === 'Banana' ? 'Paid' : 'Open'])}</div>`;
  passes(await run(html, '- expect: { visible: { text: Paid, row: Banana } }\n- expect: { notVisible: { text: Open, row: Banana } }'));
  stops(await run(html, '- expect: { visible: { text: Paid, row: Apple } }'), /The row with "Apple"/);
});
for (const [what, title] of [['a link', (n: string) => `<a href="#">${n}</a>`], ['a link in a heading', (n: string) => `<h2><a href="#">${n}</a></h2>`], ['a button in a heading', (n: string) => `<h2><button>${n}</button></h2>`]] as const) test(`Does not delete a whole order for one of its things beside each other, with ${what} for a title`, async () => {
  const html = [['Order 1', 'Apple', 'Banana'], ['Order 2', 'Pear', 'Melon']].map(([n, a, b]) => `<div>${title(n!)}<ul style="display:flex;gap:16px;list-style:none"><li>${a}</li><li>${b}</li><li>${del(n!)}</li></ul></div>`).join('');
  stops(await run(html, '- tap: { text: Delete, row: Apple }'), /only in a bigger box around that row/);
});
/** The things in an order are beside each other here, as the columns of a table are. */
const beside = (order: (n: number, list: string) => string) => [['Apple', 'Banana'], ['Pear', 'Melon']].map(([a, b], i) => order(i + 1, `<ul style="display:flex;gap:16px;list-style:none"><li>${a}</li><li>${b}</li><li>${del(`order ${i + 1}`)}</li></ul>`)).join('');
for (const [what, order] of [
  ['a picture', (n, list) => `<div><img alt="Shop ${n}" src="/white.gif" width="40" height="20">${list}</div>`],
  ['the name of its box', (n, list) => `<article aria-label="Order ${n}">${list}</article>`],
  ['a heading that only screen readers read', (n, list) => `<article><h2 style="position:absolute;width:1px;height:1px;overflow:hidden">Order ${n}</h2>${list}</article>`],
  ['nothing but the same link on each', (_, list) => `<div><a href="#">Details</a>${list}</div>`],
] as [string, (n: number, list: string) => string][]) test(`Does not delete a whole order for one of its things beside each other, with ${what} for a title`, async () => stops(await run(beside(order), '- tap: { text: Delete, row: Banana }'), /only in a bigger box around that row/));
test('Finds the row of a table made of lists that has a picture and a checkbox without a name beside it', async () => {
  const html = FRUIT.map((f, i) => `<div><input type="checkbox"><img alt="" src="/white.gif" width="20" height="20"><button>⋮</button><ul style="display:flex;gap:16px;list-style:none"><li>${i + 1}</li><li>${f}</li><li>${del(f)}</li></ul><p hidden>More</p></div>`).join('');
  passes(await run(html, '- tap: { text: Delete, row: Banana }\n- expect: { visible: Did Banana }'));
});
test('Does not take the button of another thing in the order for a column', async () => {
  const html = `<ul>${['1', '2'].map((n) => `<li>Order ${n} <ul><li>Fruit ${n}</li><li>Bread ${n} ${del('bread')}</li></ul></li>`).join('')}</ul>`;
  stops(await run(html, '- tap: { text: Delete, row: Fruit 1 }'), /only in a bigger box around that row|does not say which one|begins and ends/);
});
test('Bug, fails: a button is there, but nobody can tell whether it belongs to the row', async () => stops(await run(`${TODO((f) => f)}<button>Delete</button>`, '- expect: { notVisible: { text: Delete, row: Apple } }'), /"Apple" is on the screen, but with nothing else in its row[\s\S]*does not show what else belongs to it/));
test('If the row is gone and only a menu has the same word, says so', async () => {
  const menu = `<ul>${each((f) => `<li><a href="#${f}">${f}</a></li>`)}</ul>`, table = (all: string[]) => `<table><tr><th>Item<th></tr>${each((f) => `<tr><td>${f}</td><td>${del(f)}</td></tr>`, all)}</table>`;
  for (const steps of ['- tap: { text: Delete, row: Apple }', '- expect: { visible: { text: Delete, row: Apple } }', '- expect: { notVisible: { text: Delete, row: Apple } }']) stops(await run(menu + table(['Banana', 'Cherry']), steps), /"Apple" is on the screen, but with nothing else in its row, as in a menu\. The row that you mean may be gone/);
  passes(await run(menu + table(FRUIT), '- tap: { text: Delete, row: Apple }\n- expect: { visible: Did Apple }'));
});
for (const [what, html] of [
  ['a table', '<table><tr><th>Name</th><th>Active</th></tr><tr><td>Night job</td><td>Active</td></tr></table>'],
  ['a table made of boxes', '<div role="table"><div role="row"><div role="columnheader">Name</div><div role="columnheader">Active</div></div><div role="row"><div role="cell">Night job</div><div role="cell">Active</div></div></div>'],
]) test(`Does not say to look in the row with the titles, which is always there: ${what}`, async () => stops(await run(html!, '- expect: { visible: Active }'), /\{ text: Active, row: Night job \}/));

const STATE = (of: string) => `<table>${each((f) => `<tr><td>${f}</td><td>${f === of ? 'Canceled' : 'On its way'}</td></tr>`)}</table>`;
test('Checks the state in the row of a text', async () => passes(await run(STATE('Apple'), '- expect: { visible: { text: Canceled, row: Apple } }\n- expect: { notVisible: { text: Canceled, row: Banana } }')));
test('Bug, fails: another row was canceled instead', async () => stops(await run(STATE('Banana'), '- expect: { visible: { text: Canceled, row: Apple } }'), /The row with "Apple" has only: "Apple", "On its way"/));
test('Bug, fails: the state that should be gone is still in the row', async () => stops(await run(STATE('Apple'), '- expect: { notVisible: { text: Canceled, row: Apple } }'), /should not be visible/));

test('Fails: the button is gone from the row, and the one for the whole group is not tapped instead', async () => {
  const list = (tag: string) => each((g) => `<div><h2>Shop ${g}</h2><div>${each((f) => `<${tag}><span>${f}${g}</span><span>$3</span>${f === 'Apple' ? '' : del(f + g)}</${tag}>`)}</div><footer>${del(`all of ${g}`)}</footer></div>`, ['', '2']);
  for (const tag of ['div', 'li']) stops(await run(list(tag), '- tap: { text: Delete, row: Apple }'), tag === 'li' ? /The row with "Apple" has only: "Apple", "\$3"/ : /does not show where the row with "Apple" begins/);
});
// A list inside something that is a row, too. If the button is missing in the row, the one of another row or of the whole box must not be tapped.
const line = (f: string, more: string) => `<div><span>${f}</span> <span>$3</span> ${more}</div>`, plus = '<button>+</button>';
const NESTED: [string, string][] = [
  ['an article around a list of boxes', `<article><h2>Your fruit</h2>${line('Apple', plus)}${line('Banana', del('Banana'))}</article>`],
  ['an article around a list in which this row has only its name', `<article><h2>Your fruit</h2><div>Apple</div><div>Banana ${del('Banana')}</div></article>`],
  ['a table that is used for the layout', `<table><tr><td>Menu</td><td>${line('Apple', plus)}${line('Banana', del('Banana'))}</td></tr></table>`],
  ['the things in an order', `<ul><li><h3>Order 17</h3>${line('Apple', '')}${line('Banana', del('Banana'))}</li><li><h3>Order 18</h3>${line('Cherry', del('Cherry'))}</li></ul>`],
  ['things that go well with the one on the card', `<article><h2>Cherry</h2><p>Sweet</p>${del('Cherry')}<div><h3>Goes well with</h3><div><b>Apple</b> <span>Sold out</span></div><div><b>Banana</b> <span>$3</span></div></div></article>`],
  ['answers below a comment', `<ol><li><p>First</p><div><b>Apple</b><p>Hello</p></div><div><b>Banana</b><p>Hi</p>${del('Banana')}</div></li></ol>`],
  ['the only thing in a basket that has the same button', each((g) => `<section><h2>Basket ${g}</h2>${del(`basket ${g}`)}<div><span>${g === '1' ? 'Apple' : 'Melon'}</span> ${plus}</div></section>`, ['1', '2'])],
];
for (const [what, html] of NESTED) test(`Fails: the button is not in the row, but in ${what}`, async () => stops(await run(html, '- tap: { text: Delete, row: Apple }'), /The row with "Apple" does not have it\. It is only in a bigger box/));
test('Taps the button in its own row, although the list is inside another row', async () => {
  for (const html of [`<article><h2>Your fruit</h2>${each((f) => line(f, del(f)))}</article>`, `<table><tr><td>Menu</td><td>${each((f) => line(f, del(f)))}</td></tr></table>`]) {
    const r = await run(html, '- tap: Delete');
    stops(r, /from its row: \{ text: Delete, row: Apple \}/);
    passes(await run(html, '- tap: { text: Delete, row: Banana }\n- expect: { visible: Did Banana }'));
  }
});
test('Bug, fails: the state is the one of another row in the same box', async () => {
  const html = `<article><h2>To do</h2>${line('Apple', '<b>Open</b>')}${line('Banana', '<b>Done</b>')}</article>`;
  stops(await run(html, '- expect: { visible: { text: Done, row: Apple } }'), /The row with "Apple" does not have it/);
  passes(await run(html, '- expect: { visible: { text: Done, row: Banana } }'));
});
test('A name that belongs to two rows of a table stands for both', async () => {
  const table = (a: string, b: string) => `<table><tr><td rowspan="2">Apple</td><td>Red</td><td>${a}</td></tr><tr><td>Green</td><td>${b}</td></tr><tr><td>Banana</td><td>Yellow</td><td>${del('Banana')}</td></tr></table>`;
  stops(await run(table(del('red'), del('green')), '- tap: { text: Delete, row: Apple }'), /2 candidates/);
  passes(await run(table('Sold out', del('green')), '- tap: { text: Delete, row: Apple }\n- expect: { visible: Did green }'));
  stops(await run(table('Ready', 'Waiting'), '- expect: { notVisible: { text: Waiting, row: Apple } }'), /should not be visible/);
});
// The parts of a card are boxes next to one another, too.
const flex = (inside: string) => `<div class="flex items-center justify-between">${inside}</div>`;
const CARDS: [string, string][] = [
  ['a name and a price in boxes with the same classes', `<ul>${each((f) => `<li class="card">${flex(`<span class="font-bold text-lg">${f}</span><span class="text-sm">Fresh</span>`)}${flex(`<span class="text-gray-500">$3</span>${del(f)}`)}</li>`)}</ul>`],
  ['the same in boxes that nothing calls a row', `<div>${each((f) => `<div class="card">${flex(`<span class="font-bold text-lg">${f}</span><span class="text-sm">Fresh</span>`)}${flex(`<span class="text-gray-500">$3</span>${del(f)}`)}</div>`)}</div>`],
  ['parts with classes of their own', `<div>${each((f) => `<div class="Card_root__x1"><div class="Card_info__a2"><span>${f}</span><span>Fresh</span></div><div class="Card_foot__b3"><span>$3</span>${del(f)}</div></div>`)}</div>`],
  ['a word above the name', `<ul>${each((f) => `<li><small>New</small><div class="info"><b>${f}</b> <span>Fresh</span></div><div class="foot"><span>$3</span>${del(f)}</div></li>`)}</ul>`],
  ['a table with numbers first and two lines in each cell', `<table>${each((f) => `<tr><td>${FRUIT.indexOf(f) + 1}</td><td><div>${f}</div><small>Fresh</small></td><td><div>$3</div><small>each</small></td><td>${del(f)}</td></tr>`)}</table>`],
  ['a checkbox and a picture first', `<ul>${each((f) => `<li><input type="checkbox" aria-label="Choose"><img alt="Photo" src="/white.gif" width="20" height="20"><div><b>${f}</b> <span>Fresh</span></div><div><i>$3</i> <span>each</span></div>${del(f)}</li>`)}</ul>`],
  ['one card that is made a little differently', `<div>${each((f) => `<div class="card${f === 'Apple' ? ' card-new' : ''}"><div class="info"><span>${f}</span><span>Fresh</span></div><div class="foot"><span>$3</span>${del(f)}</div></div>`)}</div>`],
];
for (const [what, html] of CARDS) test(`Taps the button of a card: ${what}`, async () => {
  for (const f of FRUIT) passes(await run(html, `- tap: { text: Delete, row: ${f} }\n- expect: { visible: Did ${f} }`));
  stops(await run(html.replace(del('Apple'), ''), '- tap: { text: Delete, row: Apple }'), /"Apple"/);
});
test('Taps the button of its own row when it only shows under the mouse', async () => passes(await run(`<style>li button{opacity:0}li:hover button{opacity:1}</style>${LISTS[0]![1]}`, '- tap: { text: Delete, row: Banana }\n- expect: { visible: Did Banana }')));
test('A row that has nothing but its name is still a row when the others have more', async () => {
  const sold = (tag: string) => `<${tag}><li>Apple <b>Sold out</b></li><li>Banana</li></${tag}>`, table = '<table><tr><td>Apple</td><td>Sold out</td></tr><tr><td>Banana</td><td></td></tr></table>';
  for (const html of [sold('ul'), table]) {
    passes(await run(html, '- expect: { visible: Banana }\n- expect: { notVisible: { text: Sold out, row: Banana } }'));
    stops(await run(html, '- expect: { visible: { text: Sold out, row: Banana } }'), /The row with "Banana" has only: "Banana"/);
  }
  // The items of the list are only labels, and nothing says where the row is.
  const labels = `<div>${each((f) => `<div><ul><li>${f}</li><li>Fresh <b>New</b></li></ul><p>${f === 'Apple' ? 'Canceled' : 'On its way'}</p></div>`)}</div>`;
  stops(await run(labels, '- expect: { notVisible: { text: Canceled, row: Apple } }'), /does not show where the row/);
});
test('A button that is hidden in this row is not taken for the one of another row', async () => stops(await run(LISTS[0]![1].replace('data-of="Apple"', 'data-of="Apple" style="display:none"'), '- tap: { text: Delete, row: Apple }'), /not visible|hidden|has only/));
test('What is typed into a field does not say which row it is', async () => {
  const r = await run(`<ul>${each((f) => `<li><div contenteditable role="textbox" aria-label="Note">Note ${f}</div><button>Delete</button></li>`)}</ul>`, '- tap: Delete');
  stops(r, /3 candidates/);
  assert.doesNotMatch(r.steps.at(-1)!.error!, /from its row/);
});
test('Fails and says why when it cannot tell which row is meant', async () => {
  const [, list] = LISTS[0]!;
  stops(await run(list, '- tap: { text: Delete, row: Melon }'), /No row on the screen has "Melon" in it/);
  stops(await run(list.replace('Banana', 'Apple'), '- tap: { text: Delete, row: Apple }'), /"Apple" is in more than one row/);
  stops(await run(list.replace('<span>Apple</span>', '<span>Apple x 2</span>'), '- tap: { text: Delete, row: Apple }'), /"Apple" is only part of a longer text: "Apple x 2/);
  stops(await run('<div><span>Apple</span><button>Delete</button></div>', '- tap: { text: Delete, row: Apple }'), /does not show where the row/);
});
test('Bug, fails: "not visible" does not pass when nobody can tell which row it is', async () => stops(await run('<div><span>Apple</span><b>Canceled</b></div>', '- expect: { notVisible: { text: Canceled, row: Apple } }'), /does not show where the row/));
test('Says so when "not visible" passes only because the whole row is gone', async () => {
  const html = `<table><tr><td>Banana</td><td>Waiting</td></tr></table>`, r = await run(html, '- expect: { visible: Banana }\n- expect: { notVisible: { text: Waiting, row: Apple } }');
  assert.match(r.notes.join('\n'), /No row on the screen has "Apple" in it, so "Waiting" is not there either/);
  passes(await run(html, '- expect: { visible: Banana }\n- expect: { notVisible: { text: Paid, row: Banana } }'));
});
test('Passes without a note when the row was there and the test has deleted it', async () => {
  const gone = each((f) => `<li><span>${f}</span> <button onclick="this.parentNode.remove()">Delete</button></li>`), check = '- expect: { notVisible: { text: Delete, row: Apple } }\n- expect: { visible: Banana }';
  const r = await run(`<ul>${gone}</ul>`, `- tap: { text: Delete, row: Apple }\n${check}`);
  passes(r);
  assert.deepEqual(r.notes, []);
  // Also if something else was done in between.
  const later = await run(`<ul>${gone}</ul>`, `- tap: { text: Delete, row: Apple }\n- expect: { notVisible: Apple }\n- expect: { visible: Banana }\n- tap: { text: Delete, row: Cherry }\n- expect: { notVisible: Cherry }\n${check}`);
  passes(later);
  assert.deepEqual(later.notes, []);
  assert.match((await run(`<ul>${gone}</ul>`, `- tap: { text: Delete, row: Apple }\n- expect: { notVisible: { text: Delete, row: Appel } }\n- expect: { visible: Banana }`)).notes.join('\n'), /No row on the screen has "Appel" in it/);
});
test('Says how to write it when the button in the row is only a picture', async () => {
  const r = await run(`<ul>${each((f) => `<li>${f} <button aria-label="Delete"><svg width="16" height="16"></svg></button></li>`)}</ul>`, '- tap: { text: Delete, row: Apple }');
  stops(r, /write tap: \{ role: button, name: Delete, row: Apple \}/);
});
test('When several elements match, the line it shows works as it is', async () => {
  for (const [, html] of LISTS.filter(([what]) => !/one row|groups/.test(what))) {
    const r = await run(html, '- tap: Delete');
    stops(r, /3 candidates/);
    const [, line] = /from its row: (\{.*\})/.exec(r.steps.at(-1)!.error!) ?? [];
    assert.ok(line, r.steps.at(-1)!.error);
    passes(await run(html, `- tap: ${line}\n- expect: { visible: Did Apple }`));
  }
});
const HOVER = (inner: (f: string) => string, css: string) => `<style>li button{${css}}li:hover button{display:inline;visibility:visible}</style><ul>${each((f) => `<li>${inner(f)} ${del(f)}</li>`)}</ul>`;
for (const css of ['display:none', 'visibility:hidden']) test(`Says to tap the row first when its button only comes up under the mouse: ${css}`, async () => {
  const html = HOVER((f) => `<input type="checkbox"> <label>${f}</label>`, css), told = await run(html, '- tap: { role: button, name: Delete, row: Banana }');
  stops(told, /Write the step - tap: Banana before this one/);
  passes(await run(html, '- tap: Banana\n- tap: { role: button, name: Delete, row: Banana }\n- expect: { visible: Did Banana }'));
});
test('Does not say so if the text of the row does something by itself, or is on the screen twice', async () => {
  for (const [html, steps] of [
    [HOVER((f) => `<a href="#${f}">${f}</a>`, 'display:none'), '- tap: { role: button, name: Delete, row: Banana }'],
    [`<p>Banana</p>${HOVER((f) => `<b>${f}</b>`, 'display:none')}`, '- tap: { role: button, name: Delete, row: Banana }'],
    [`<ul>${each((f) => `<li><b>${f}</b> <a href="#">Open</a></li>`)}</ul>`, '- tap: { role: button, name: Delete, row: Banana }'],
    [HOVER((f) => `<b>${f}</b>`, 'display:none'), '- expect: { visible: { role: button, name: Delete, row: Banana } }'],
  ] as const) stops(await run(html, steps), /^(?![\s\S]*the mouse is over)[\s\S]*(?:not visible|not on the screen)/);
});
const POSTS = (more: string) => `<div>${each((f) => `<div class="post"><button data-of="${f}">♥ ${f === 'Banana' ? 1 : 0}</button><a href="#${f}"><h3>${f}</h3><p>Good</p></a></div>`)}${more}</div>`, PAGES = '<ul><li><button>♥ 1</button></li><li><button>♥ 2</button></li></ul>';
test('The numbers of the pages below a list do not belong to a row', async () => {
  const none = '- tap: { role: button, name: "♥ 0", row: Apple }\n- expect: { visible: Did Apple }\n- expect: { notVisible: { role: button, name: "♥ 1", row: Apple } }';
  const r = await run(POSTS(`<nav>${PAGES}</nav>`), none);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  // The button that should not be there is in the row.
  stops(await run(POSTS(`<nav>${PAGES}</nav>`), none.replaceAll('Apple', 'Banana').replace('"♥ 0"', '"♥ 1"')), /should not be visible/);
  // What is below a row in the same box may belong to it, so nobody can tell.
  stops(await run(POSTS('<p><button>♥ 1</button></p>').replace('♥ 1</button><a', '♥ 0</button><a'), none), /does not show where the row with "Apple" begins/);
});
test('A row alone is refused, because it does not say what to find', async () => { await assert.rejects(run('', '- tap: { row: Apple }'), /row only says where to look/); });

test('Says so when the row never came, although its words were on an earlier screen', async () => {
  const cart = '<h2>Your order</h2><table><tr><td>Banana<td>Sold out<tr><td>Cherry<td>In stock</table>', check = '- tap: Add\n- expect: { visible: Your order }\n- expect: { notVisible: { text: Sold out, row: Apple } }';
  const shop = (from: string) => `<div id=m>${from}<button onclick="m.innerHTML=k.innerHTML">Add</button></div><template id=k>${cart}</template>`;
  // The page of the product, a tab with its name, and its card in a list.
  for (const from of ['<h1>Apple</h1><p>$3</p>', '<div role=tablist><button role=tab>Apple</button><button role=tab>Pear</button></div>', '<ul><li><b>Apple</b> <i>$3</i></li><li><b>Pear</b> <i>$4</i></li></ul>']) {
    const r = await run(shop(from), check);
    assert.equal(r.status, 'passed', JSON.stringify(r));
    assert.match(r.notes.join('\n'), /No row on the screen has "Apple" in it/, from);
  }
});

test('Passes without a note when it was seen in the row only for a moment', async () => {
  const rows = each((f) => `<li><span>${f}</span> <em></em> <button onclick="const l = this.parentNode; l.children[1].textContent = 'Deleting'; setTimeout(() => l.remove(), 1200)">Delete</button></li>`);
  const r = await run(`<ul>${rows}</ul>`, '- tap: { text: Delete, row: Apple }\n- expect: { visible: { text: Deleting, row: Apple } }\n- expect: { notVisible: { text: Deleting, row: Apple } }\n- expect: { visible: Banana }');
  passes(r);
  assert.deepEqual(r.notes, []);
});

