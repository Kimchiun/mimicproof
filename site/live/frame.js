/*! Made by tools/live.ts from MimicProof 0.1.0-alpha.4; do not edit. https://github.com/Kimchiun/mimicproof Apache-2.0 */
(() => {
"use strict";
const process = { env: {}, on() {}, off() {} }, setImmediate = (f) => setTimeout(f), Buffer = class Buffer extends Uint8Array { static from(text) { return new Buffer(typeof text === 'string' ? new TextEncoder().encode(text) : text); } static alloc(size) { return new Buffer(size); } static concat(all) { return Buffer.from(all.flatMap((b) => [...b])); } toString() { return btoa(String.fromCharCode(...this)); } };
const parts = [(module, exports, require) => {
Object.defineProperty(exports, "__esModule", { value: true });
const typed_ts_1 = require(1);
const web_page_ts_1 = require(2);
const timers_ts_1 = require(3);
(0, web_page_ts_1.installPageAgent)('__mimicproofLive', typed_ts_1.compareTyped);
(0, timers_ts_1.installTimers)('__mimicproofLiveTimers');
if (parent !== window) {
const { scrollIntoView } = Element.prototype, { focus } = HTMLElement.prototype;
Element.prototype.scrollIntoView = function (how) { const { scrollX: left, scrollY: top } = parent; scrollIntoView.call(this, how); if (parent.scrollX !== left || parent.scrollY !== top)
parent.scrollTo({ left, top, behavior: 'instant' }); };
HTMLElement.prototype.focus = function (how) { focus.call(this, { ...how, preventScroll: true }); if (!how?.preventScroll)
this.scrollIntoView({ block: 'nearest', behavior: 'instant' }); };
parent.MIMICPROOF_FRAME?.(window);
}

},
(module, exports, require) => {
Object.defineProperty(exports, "__esModule", { value: true });
exports.compareTyped = compareTyped;
function compareTyped(typed, got) {
const even = (s) => s.replace(/[\u2018-\u201B\u2032\u02BC]/g, "'").replace(/[\u201C-\u201F\u2033]/g, '"').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').toLowerCase().trim();
const kept = (want) => {
const all = [...want].filter((c) => /\S/.test(c));
let i = 0;
for (const c of even(got)) {
if (c === all[i])
i++;
else if (!/[\s,()\/·:\p{Sc}]/u.test(c) && !(c === '-' && i > 0))
return false;
}
return i === all.length;
};
const want = even(typed);
const as = (want) => {
const thousands = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(want), split = want.replace(/\D/g, '').length >= 8 && /^\d{2,}([- ]\d{2,}){2,}$|^\d{2,}(\.\d{2,}){2}$/.test(want);
return kept(want) || (thousands && kept(want.replace(/,/g, ''))) || (split && kept(want.replace(/[-. ]/g, '')));
};
if (as(want))
return 'same';
const numeric = !/\p{L}/u.test(want), held = even(got), digits = (s) => s.replace(/\D/g, '');
const bare = want.replace(/^(https?:\/\/|\p{Sc}\s*)/u, '');
if (bare && bare !== want && as(bare))
return 'changed';
const plain = /^-?[\d,]*\.\d+$/.test(want) && /^-?[\d,]*\.?\d+$/.test(held);
if (plain && Number(want.replace(/,/g, '')) === Number(held.replace(/,/g, '')))
return 'changed';
const local = digits(want).slice(1), dialed = digits(held), code = dialed.length - local.length;
if (/^0[\d\s-]{7,}$/.test(want) && held.startsWith('+') && dialed.endsWith(local) && code >= 1 && code <= 3)
return 'changed';
const cells = (s) => [...s].filter((c) => !/[\s-]/.test(c)), shown = cells(held), meant = cells(want);
if (/[*•●]/.test(held) && !/[*•●]/.test(want) && shown.length === meant.length && shown.every((c, i) => c === meant[i] || /[*•●]/.test(c)))
return 'changed';
const face = /[:;=]-?[()dpo|\/\\*]|<3/g, picture = /[\p{Extended_Pictographic}\ufe0f]/gu, solid = (s) => s.replace(/\s/g, '');
if (picture.test(held) && !/\p{Extended_Pictographic}/u.test(want) && face.test(want) && solid(want.replace(face, '')) === solid(held.replace(picture, '')))
return 'changed';
if (/^-\s*[\d.]/.test(want) && !/^[^\d]*[-△▲(]/.test(held))
return 'lost';
const point = want.split('.').length === 2 ? /^[^\d.]*[\d,]*\.(\d+)/.exec(want) : null;
if (point && !held.includes(`.${point[1]}`))
return 'lost';
const divider = numeric ? /[\s\-,()/:.]/ : /[\s-]/, left = [...held];
for (const c of want)
if (!divider.test(c)) {
const at = left.indexOf(c);
if (at < 0)
return 'lost';
left.splice(0, at + 1);
}
return 'changed';
}

},
(module, exports, require) => {
Object.defineProperty(exports, "__esModule", { value: true });
exports.unpack = void 0;
exports.installPageAgent = installPageAgent;
const unpack = (n, kinds) => ({
id: n.id, parent: n.up, role: n.role, testId: n.testId, name: n.name === 1 ? n.text : n.name, text: n.text, own: n.own, written: n.written, aside: n.aside, silent: n.silent && true, float: n.float, covers: n.covers, live: n.live && true, rich: n.rich && true, called: n.called && true, line: n.line === 1 ? n.text : n.line, spot: n.spot, prose: n.prose && true, drawn: n.drawn, hint: n.hint && true, value: n.value,
bounds: { x: n.at[0], y: n.at[1], width: n.at[2], height: n.at[3] },
visible: !n.hidden, hiddenBy: n.hidden === 1 ? undefined : n.hidden, faint: n.faint && true, dim: n.dim, enabled: !n.off, editable: !!n.editable, unsupported: n.unsupported, secure: !!n.secure, search: n.search && true, checked: n.checked, focused: n.focused && true, moving: n.moving && true, row: n.row && true, cell: n.cell, kind: kinds[n.kind], anchor: n.anchor && true,
});
exports.unpack = unpack;
function installPageAgent(key, compareTyped) {
const w = window;
if (w[key])
return;
const { setTimeout, clearTimeout, requestAnimationFrame } = { setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window) };
const epoch = Math.random().toString(36).slice(2, 8);
const ids = new WeakMap();
const byId = new Map();
const watched = new WeakSet();
let count = 0, revision = Math.floor(Math.random() * 2 ** 31) * 2 ** 20;
let wake = [];
let loud = 0, settling = false;
const trinket = (n) => {
const e = n instanceof Element ? n : undefined, real = 'input,select,textarea,button,a,img,picture,video,iframe,canvas,[contenteditable]';
if (!e?.isConnected || e.shadowRoot || e === document.body || e === document.documentElement || /\S/.test(e.textContent ?? '') || e.matches(real) || e.querySelector(real))
return false;
const r = e.getBoundingClientRect();
return Math.min(r.width, r.height) <= 64;
};
const LOOKS = /^(style|aria-value\w+|data-value|width|height|x|y|d|transform|stroke-dash\w+)$/;
const looks = (m) => m.type === 'attributes' && (LOOKS.test(m.attributeName) || (m.attributeName === 'aria-label' && m.target.hasAttribute('aria-valuenow')));
const noticed = (all) => { if (settling && (all.length > 50 || all.some((m) => !looks(m) || !trinket(m.target))))
loud++; bump(); };
const felt = (ev) => { if (!/^(transition|animation)end$/.test(ev.type) || !trinket(ev.target))
loud++; bump(); };
const bump = () => { revision++; const w = wake; wake = []; for (const f of w)
f(); };
const placeOf = (e) => [e.scrollLeft, e.scrollTop], alike = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
const heard = new WeakMap(), quiet = new Map();
const hush = (root) => {
for (const t of ['scroll', 'scrollend'])
root.addEventListener(t, (ev) => {
const target = ev.composedPath()[0], e = target instanceof Document ? target.scrollingElement : target instanceof Element ? target : null, kept = e && quiet.get(e);
if (!e)
return;
if (kept && alike(kept, placeOf(e))) {
ev.stopImmediatePropagation();
return;
}
quiet.delete(e);
heard.set(e, placeOf(e));
}, { capture: true });
};
hush(window);
const peek = (list) => {
const from = list.map((e) => ({ e, at: placeOf(e), told: alike(heard.get(e) ?? [0, 0], placeOf(e)) }));
return () => {
for (const { e, at: [left, top] } of from)
e.scrollTo({ left, top, behavior: 'instant' });
const mine = from.filter((f) => f.told).map(({ e }) => [e, placeOf(e)]);
for (const [e, at] of mine)
quiet.set(e, at);
requestAnimationFrame(() => requestAnimationFrame(() => { for (const [e, at] of mine)
if (quiet.get(e) === at)
quiet.delete(e); }));
};
};
let hushed = false;
for (const t of ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel'])
window.addEventListener(t, (ev) => { if (hushed && ev.propertyName === 'pointer-events')
ev.stopImmediatePropagation(); }, { capture: true });
let shades = [];
const watch = (root) => {
if (watched.has(root))
return;
watched.add(root);
if (root instanceof ShadowRoot) {
hush(root);
shades.push(new WeakRef(root));
}
new MutationObserver(noticed).observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
for (const t of ['input', 'change', 'focusin', 'focusout', 'scroll', 'transitionend', 'animationend', 'load'])
root.addEventListener(t, felt, { capture: true, passive: true });
};
watch(document);
window.addEventListener('resize', felt);
const idOf = (e) => {
let id = ids.get(e);
if (!id) {
id = `${epoch}-${++count}`;
ids.set(e, id);
byId.set(id, new WeakRef(e));
}
return id;
};
const squash = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const children = (e) => (e.shadowRoot ? [...e.shadowRoot.children] : e instanceof HTMLSlotElement && e.assignedElements().length ? e.assignedElements() : [...e.children]);
const titled = (e) => (e instanceof SVGSVGElement && !e.ownerSVGElement ? [...e.children].find((c) => c.tagName === 'title' && squash(c.textContent)) : undefined);
const roleOf = (e, words) => {
const given = e.getAttribute('role');
const known = { button: 'button', link: 'link', textbox: 'textbox', searchbox: 'textbox', checkbox: 'checkbox', radio: 'radio', switch: 'switch', combobox: 'combobox', tab: 'tab', menuitem: 'menuitem', menuitemcheckbox: 'menuitem', menuitemradio: 'menuitem', option: 'option', heading: 'heading', img: 'image', list: 'list', listitem: 'listitem' };
if (given && known[given])
return known[given];
if (e instanceof HTMLInputElement)
return e.type === 'checkbox' ? 'checkbox' : e.type === 'radio' ? 'radio' : ['button', 'submit', 'reset', 'image'].includes(e.type) ? 'button' : 'textbox';
if (e instanceof HTMLAnchorElement)
return e.href ? 'link' : 'other';
const tags = { BUTTON: 'button', TEXTAREA: 'textbox', SELECT: 'combobox', H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', IMG: 'image', UL: 'list', OL: 'list', LI: 'listitem' };
if (tags[e.tagName])
return tags[e.tagName];
return words ? 'text' : titled(e) ? 'image' : 'other';
};
const spoken = (n, all) => n.nodeType === 3 ? n.data
: !(n instanceof Element) || n.matches('select, textarea, script, style, template') || !(all || n.checkVisibility({ visibilityProperty: true })) ? '' : [...n.childNodes].map((c) => spoken(c, all)).join('');
let spare = 0;
const cutAt = (s, most, end) => {
if (s.length <= most)
return s;
const [head, rest] = [s.slice(0, most), s.slice(most, most + spare)].map((t) => t.replace(/[\uFDD4\uFDD5]/g, ' '));
return `${head}${rest && `\uFDD4${rest}\uFDD5`}${end}`;
};
const nameOf = (e, role, content) => {
const by = e.getAttribute('aria-labelledby');
if (by) {
const root = e.getRootNode();
const t = squash(by.split(/\s+/).map((i) => root.getElementById(i)?.textContent ?? '').join(' '));
if (t)
return t;
}
const own = squash(e.getAttribute('aria-label'));
if (own)
return own;
const labels = e.labels;
if (labels?.length) {
const t = squash([...labels].map((l) => spoken(l, !l.checkVisibility({ visibilityProperty: true }))).join(' '));
if (t)
return t;
}
if (e instanceof HTMLImageElement)
return squash(e.alt);
const title = titled(e);
if (title)
return squash(title.textContent);
if (e instanceof HTMLInputElement) {
if (role === 'button')
return squash(e.value);
}
else if (content && ['button', 'link', 'heading', 'tab', 'menuitem', 'option', 'listitem', 'text', 'checkbox', 'radio', 'switch'].includes(role))
return cutAt(content, 300, '…');
return squash(e.getAttribute('placeholder')) || squash(e.getAttribute('title'));
};
const round = (v) => Math.round(v * 100) / 100;
const deepFocus = () => { let f = document.activeElement; while (f?.shadowRoot?.activeElement)
f = f.shadowRoot.activeElement; return f; };
const EDITABLE = '[contenteditable]', penned = (e) => e.isContentEditable === true, pennedIn = (e) => penned(e) || [...e.querySelectorAll(EDITABLE)].some(penned);
const ownWords = (e) => {
if (penned(e))
return '';
if (!pennedIn(e))
return e.innerText;
const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), found = [];
for (let n = walk.nextNode(); n; n = walk.nextNode()) {
const by = n.parentElement;
if (!penned(by) && !by.matches('script, style, template') && by.checkVisibility({ visibilityProperty: true }))
found.push(n.data);
}
return found.join(' ');
};
const label = (e) => {
const words = cutAt(squash(ownWords(e)), 40, '');
return `${words && `"${words}" `}<${e.tagName.toLowerCase()}${e.id ? ` id="${e.id}"` : ''}${e.classList[0] ? ` class="${e.classList[0]}"` : ''}>`;
};
const FAINT = 0.05, TOP = ':modal, :popover-open';
const meet = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
const boxOf = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
const span = (how, outer, box, all) => {
if (how === 'visible')
return outer;
const from = Math.max(outer[0], box[0]), to = Math.min(outer[1], box[1]);
if (how !== 'auto' && how !== 'scroll')
return [from, to];
if (to <= from)
return [0, 0];
const [first, last] = all();
return [from - (box[0] - first), to + (last - box[1])];
};
const missed = (r, reach, kept) => { const seen = kept ? meet(reach, kept) : reach; return Math.min(r.right, seen.r) - Math.max(r.left, seen.l) < Math.min(3, r.width - 0.5) || Math.min(r.bottom, seen.b) - Math.max(r.top, seen.t) < Math.min(3, r.height - 0.5); };
const clipOf = (e, s, r, reach, source) => {
const confined = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), how = (o) => (confined && o === 'visible' ? 'clip' : o);
if (!((confined || s.overflowX !== 'visible' || s.overflowY !== 'visible') && e !== source && !(e instanceof SVGElement && e.parentElement instanceof SVGElement) && !/^(inline|contents|table-(row|header|footer|column).*)$/.test(s.display)))
return undefined;
const b = boxOf(r), side = s.overflowX !== s.overflowY && facing(e).side, [across, down] = side ? [s.overflowY, s.overflowX] : [s.overflowX, s.overflowY];
let whole;
const all = () => (whole ??= contentOf(e, b, s));
const [l, right] = span(how(across), [reach.l, reach.r], [b.l, b.r], () => [all().l, all().r]), [t, bottom] = span(how(down), [reach.t, reach.b], [b.t, b.b], () => [all().t, all().b]);
return { l, t, r: right, b: bottom };
};
const holds = (s, fixed) => s.display !== 'contents' && ((!fixed && s.position !== 'static') || s.filter !== 'none' || s.backdropFilter !== 'none' || s.contentVisibility === 'auto' || (s.display !== 'inline'
&& (s.transform !== 'none' || s.translate !== 'none' || s.rotate !== 'none' || s.scale !== 'none' || s.perspective !== 'none' || /paint|layout|strict|content/.test(s.contain) || /transform|filter|perspective/.test(s.willChange))));
const anchorOf = (e, s) => {
const name = s.positionAnchor;
if (!name?.startsWith('--') || s.position !== 'fixed')
return undefined;
const from = [...e.getRootNode().querySelectorAll('*')].reverse().find((n) => n !== e && getComputedStyle(n).anchorName?.split(', ').includes(name));
if (!from)
return undefined;
const spot = () => ['top', 'right', 'bottom', 'left'].map((side) => String(e.computedStyleMap().get(side))).join(), was = spot();
const off = s.positionArea === 'none' && e.animate({ positionAnchor: ['--none', '--none'] }, { duration: 1, fill: 'both' });
if (!off)
return from;
try {
return spot() !== was ? from : undefined;
}
finally {
off.cancel();
}
};
const erased = (s, r, lifted) => {
if (lifted && s.clip !== 'auto') {
const [t, right, b, l] = s.clip.slice(5, -1).split(/[ ,]+/).map(parseFloat);
if (right - l <= 1 || b - t <= 1)
return true;
}
if (/^circle\(0(px|%)?[ )]/.test(s.clipPath))
return true;
const left = trimmed(s, r, 1);
return left !== undefined && (left.b - left.t <= 1 || left.r - left.l <= 1);
};
const trimmed = (s, r, zoom) => {
const from = 'l' in r ? r : boxOf(r), w = from.r - from.l, h = from.b - from.t, size = (v, of) => (/^-?[\d.e-]+(px|%)$|^0$/.test(v) ? (v.endsWith('%') ? parseFloat(v) / 100 * of : parseFloat(v) * zoom) : NaN);
const inset = s.clipPath.match(/^inset\(([^()]*?)( round .*)?\)$/)?.[1]?.split(' '), points = s.clipPath.match(/^polygon\((?:nonzero, |evenodd, )?([^()]*)\)$/)?.[1]?.split(', ').map((p) => p.split(' '));
let kept;
if (inset) {
const [t = '0', right = t, b = t, l = right] = inset;
kept = { l: from.l + size(l, w), t: from.t + size(t, h), r: from.r - size(right, w), b: from.b - size(b, h) };
}
if (points) {
const xs = points.map((p) => from.l + size(p[0], w)), ys = points.map((p) => from.t + size(p[1], h));
kept = { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
}
return kept && ![kept.l, kept.t, kept.r, kept.b].some(Number.isNaN) ? kept : undefined;
};
const illegible = (s, r, outer) => {
if (s.fontSize === '0px')
return true;
if (clear(s.getPropertyValue('-webkit-text-fill-color')) && s.textShadow === 'none') {
let o = outer, at = s;
while (at && !at.getPropertyValue('-webkit-background-clip').includes('text')) {
at = o?.style;
o = o?.up;
}
if (!at)
return true;
}
if (s.textIndent === '0px')
return false;
const by = s.textIndent.endsWith('%') ? parseFloat(s.textIndent) / 100 * r.width : parseFloat(s.textIndent);
return by <= -500 || (s.overflowX !== 'visible' && r.width > 0 && Math.abs(by) >= r.width);
};
const inkOf = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter((q) => q.width > 1 && q.height > 1); };
const badge = (n, side, size) => {
for (let at = n; at instanceof Element;) {
const s = getComputedStyle(at);
if (at.tagName !== 'MARK' && (fills(s) || Math.abs(parseFloat(s.fontSize) / size - 1) > 0.1))
return true;
let next = at[side];
while (next && !(next instanceof Element) && !/\S/.test(next.nodeValue ?? ''))
next = side === 'firstChild' ? next.nextSibling : next.previousSibling;
at = next;
}
return false;
};
const fused = (a, left, b, right) => {
if (!/[\p{L}\p{N}]$/u.test(left) || !/^[\p{L}\p{N}]/u.test(right))
return false;
const font = (n) => getComputedStyle(n instanceof Element ? n : n.parentElement).fontFamily, ink = (n) => { const g = document.createRange(); g.selectNodeContents(n); return [...g.getClientRects()].filter((q) => q.width > 0); };
if ((a instanceof Element || b instanceof Element) && a.parentElement && b.parentElement && font(a) !== font(b))
return false;
const end = ink(a).at(-1), start = ink(b)[0];
if (end && start && Math.abs(start.top - end.top) <= end.height / 2 && start.left - end.right >= end.height * 0.15)
return false;
if (/\p{N}$/u.test(left) && /^\p{N}/u.test(right))
return true;
const size = parseFloat(getComputedStyle((a.parentElement ?? b.parentElement)).fontSize), before = a instanceof Element ? a : undefined, after = b instanceof Element ? b : undefined;
if ((before && badge(before, 'lastChild', size)) || (after && (after.matches('a[href]') || badge(after, 'firstChild', size))))
return false;
return !before || !after || [before, after].some((e) => e.tagName === 'MARK') || [before, after].every((e) => [...(e.textContent ?? '').trim()].length === 1);
};
const clear = (color) => /^rgba\(.*, 0\)$|\/ 0\)$/.test(color);
const fills = (s) => s.backgroundImage !== 'none' || !clear(s.backgroundColor) || s.boxShadow !== 'none' || (s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || ['Top', 'Right', 'Bottom', 'Left'].some((side) => s[`border${side}Width`] !== '0px');
const paints = (e, s) => e instanceof SVGElement || /^(IMG|CANVAS|VIDEO|IFRAME|HR|OBJECT|EMBED|PROGRESS|METER)$/.test(e.tagName) || (e.tagName.includes('-') && !e.shadowRoot) || fills(s)
|| ['::before', '::after'].some((p) => { const q = getComputedStyle(e, p); return q.content !== 'none' && q.content !== 'normal' && q.display !== 'none' && (q.content !== '""' || fills(q)); });
const unborn = (e) => e.checkVisibility() && !e.checkVisibility({ contentVisibilityAuto: true });
const unrolled = (e, s) => s.contentVisibility === 'auto' && waits(e.shadowRoot ?? e) !== false;
const waits = (from) => {
const placed = from instanceof HTMLSlotElement ? from.assignedElements({ flatten: true }) : [];
for (const c of placed.length ? placed : from.children) {
const answer = c.checkVisibility() ? unborn(c) : getComputedStyle(c).display === 'contents' ? waits(c.shadowRoot ?? c) : undefined;
if (answer !== undefined)
return answer;
}
return undefined;
};
const rolled = (from, visit) => {
const late = [], walk = (e) => {
if (e !== from && unrolled(e, getComputedStyle(e))) {
late.push(e);
return;
}
visit(e);
for (const c of e.children)
walk(c);
if (e.shadowRoot)
for (const c of e.shadowRoot.children)
walk(c);
};
walk(from);
return late;
};
const unfurl = (late, look) => {
const forced = late.map((e) => [e, getComputedStyle(e)]).map(([e, s]) => [e, { contentVisibility: 'visible', ...(s.overflow === 'visible' ? { overflow: 'hidden' } : {}), ...(s.transform === 'none' ? { transform: 'translate(0px)' } : {}) }])
.map(([e, css]) => { const a = e.animate([css, css], { duration: 1_000, fill: 'both' }); a.pause(); return a; });
try {
const inner = late.flatMap((e) => rolled(e, () => { }));
return inner.length ? unfurl(inner, look) : look();
}
finally {
for (const a of forced)
a.cancel();
}
};
const backward = (s, flex = /flex/.test(s.display)) => {
const rtl = s.direction === 'rtl', row = s.flexDirection.startsWith('row'), turned = flex && s.flexDirection.endsWith('reverse'), wrapped = flex && s.flexWrap === 'wrap-reverse';
const line = (s.writingMode === 'sideways-lr' ? !rtl : rtl) !== (row ? turned : wrapped), stack = s.writingMode.endsWith('-rl') !== (row ? wrapped : turned);
return s.writingMode === 'horizontal-tb' ? { x: line, y: stack } : { x: stack, y: line };
};
const pageBox = (source) => {
const root = document.documentElement, s = getComputedStyle(source), back = backward(getComputedStyle(document.body ?? root), false);
const all = document.scrollingElement ?? root, l = (back.x ? root.clientWidth - all.scrollWidth : 0) - scrollX, t = (back.y ? root.clientHeight - all.scrollHeight : 0) - scrollY, cut = (how) => how === 'hidden' || how === 'clip';
return { ...(cut(s.overflowX) ? { l: 0, r: innerWidth } : { l, r: l + all.scrollWidth }), ...(cut(s.overflowY) ? { t: 0, b: innerHeight } : { t, b: t + all.scrollHeight }) };
};
const portOf = () => (/visible/.test(getComputedStyle(document.documentElement).overflow) && document.body ? document.body : document.documentElement);
const NOTHING = { seen: '', said: '', told: '', raw: '', ink: false }, NO_BOX = new DOMRect(), ICONS = new Set(['button', 'link', 'tab', 'menuitem', 'option', 'heading']);
const cased = (how, t) => (how === 'uppercase' ? t.toUpperCase() : how === 'lowercase' ? t.toLowerCase() : how === 'capitalize' ? t.replace(/(?<![\p{L}\p{N}'\u2019])\p{L}/gu, (c) => c.toUpperCase()) : t);
const DIALOG = 'dialog,[role=dialog],[role=alertdialog],[aria-modal=true]', LIVE = '[role=alert],[role=status],output,[aria-live=polite],[aria-live=assertive]';
const overlaps = (nodes, lined, layers) => {
if (!layers.some((w) => w.kind))
return;
const BAND = 128, boxed = (q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }), hits = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
const items = lined.map((l) => ({ l, box: boxed(l.r) })).sort((a, b) => a.l.place - b.l.place), own = new Set(lined.map((l) => l.e)), bands = new Map(), tall = [];
for (const item of items) {
const from = Math.floor(item.box.t / BAND), to = Math.floor(item.box.b / BAND);
if (to - from > 8)
tall.push(item);
else
for (let k = from; k <= to; k++) {
const all = bands.get(k);
if (all)
all.push(item);
else
bands.set(k, [item]);
}
}
const near = (b) => {
const from = Math.floor(b.t / BAND), to = Math.floor(b.b / BAND);
if (to - from > bands.size)
return items;
const all = new Set(tall);
for (let k = from; k <= to; k++)
for (const item of bands.get(k) ?? [])
all.add(item);
return all;
};
const spoken = (w) => { let lo = 0, hi = items.length; while (lo < hi) {
const mid = (lo + hi) >> 1;
if (items[mid].l.place < w.place)
lo = mid + 1;
else
hi = mid;
} return lo < items.length && items[lo].l.place < w.end; };
const ink = (item) => {
if (item.ink)
return item.ink;
const all = item.ink = [], g = document.createRange(), walk = (e) => {
for (const c of e.shadowRoot ? e.shadowRoot.childNodes : e instanceof HTMLSlotElement && e.assignedNodes().length ? e.assignedNodes() : e.childNodes)
if (c instanceof Element) {
if (!own.has(c))
walk(c);
}
else if (c.nodeType === 3 && /\S/.test(c.nodeValue ?? '')) {
g.selectNodeContents(c);
for (const q of g.getClientRects())
all.push(boxed(q));
}
};
walk(item.l.e);
if (item.l.e instanceof HTMLInputElement)
all.push(item.box);
return all;
};
const order = [...layers].sort((a, b) => a.place - b.place), around = new Map();
const open = [], wanted = [...new Set([...items.map((q) => q.l.place), ...order.map((w) => w.place)])].sort((a, b) => a - b);
let k = 0;
for (const at of wanted) {
while (open.length && open.at(-1).end <= at)
open.pop();
for (; k < order.length && order[k].place <= at; k++) {
while (open.length && open.at(-1).end <= order[k].place)
open.pop();
if (order[k].end > at)
open.push(order[k]);
}
around.set(at, [...open]);
}
const peers = (a, b) => a.kind === 'placed' && b.kind === 'placed' && a.e.parentElement === b.e.parentElement && a.e.tagName === b.e.tagName && (a.e.className === b.e.className || [...a.e.classList].some((c) => b.e.classList.contains(c)));
for (const w of layers) {
if (!w.kind || !spoken(w))
continue;
const box = boxed(w.r), under = [], mine = around.get(w.place);
for (const item of near(box)) {
const at = item.l.place;
if ((at >= w.place && at < w.end) || !hits(item.box, box))
continue;
const theirs = around.get(at);
let i = 0;
while (mine[i] && mine[i] === theirs[i])
i++;
const a = mine[i] ?? w, b = theirs[i];
if (b && peers(a, b))
continue;
if ((b ? a.z > b.z || (a.z === b.z && a.place > b.place) : a.z >= 0) && ink(item).some((q) => hits(q, box)))
under.push(item);
}
if (under.length)
nodes[w.place].covers = under.map((q) => nodes[q.l.place].id);
nodes[w.place].float = w.kind;
}
};
const readOnce = () => {
const source = portOf();
if (!lazy) {
const page = readThrough(source);
if (page)
return page;
lazy = true;
}
return opened((places) => readThrough(source, places));
};
const opened = (look) => {
const places = new Map(), scrolled = [];
const late = document.body ? rolled(document.body, (e) => { places.set(e, e.getBoundingClientRect()); if (e.scrollTop || e.scrollLeft)
scrolled.push(e); }) : [];
for (const e of late)
places.set(e, e.getBoundingClientRect());
if (scrollX || scrollY)
scrolled.push(document.scrollingElement ?? document.documentElement);
const kept = late.length ? scrolled.filter((e) => getComputedStyle(e).overflowAnchor === 'none').map((e) => { const a = e.animate([{ overflowAnchor: 'auto' }, { overflowAnchor: 'auto' }], { duration: 1_000, fill: 'both' }); a.pause(); return a; }) : [];
const was = scrolled.map(placeOf), back = peek(scrolled);
try {
return unfurl(late, () => look(places));
}
finally {
const moved = late.length && scrolled.some((e, i) => !alike(placeOf(e), was[i]));
for (const a of kept)
a.cancel();
if (moved)
back();
}
};
let lazy = false;
const readThrough = (source, places) => {
let stopped = false;
turns = new Map();
const kinds = new Map(), kindOf = (tag, e) => { const kind = `${tag} ${e.getAttribute('class') ?? ''}`.trim(), known = kinds.get(kind) ?? kinds.size; kinds.set(kind, known); return known; };
const nodes = [], unseen = [], focus = deepFocus(), lined = [], layers = [];
const endless = new Set(document.getAnimations().filter((a) => a.playState === 'running' && forever(a)).map((a) => a.effect?.target));
const page = pageBox(source), view = { l: 0, t: 0, r: innerWidth, b: innerHeight };
const enter = (e, s, r, outer) => {
let { reach, alpha, kept: left } = outer;
const where = s.position, fixed = where === 'fixed', lifted = fixed || where === 'absolute';
if (lifted && e.matches(TOP)) {
alpha = 1;
reach = fixed && missed(r, view, undefined) && anchorOf(e, s) ? page : view;
left = undefined;
}
else if (lifted) {
let o = outer;
while (o?.style && !holds(o.style, fixed))
o = o.up;
reach = o?.style ? o.reach : fixed && !(missed(r, view, undefined) && anchorOf(e, s)) ? view : page;
}
const opacity = s.opacity;
if (opacity !== '1')
alpha *= parseFloat(opacity);
const scale = () => (e.offsetWidth ? r.width / e.offsetWidth : 1), clip = clipOf(e, s, r, reach, source);
if (s.clipPath !== 'none' && s.display !== 'contents') {
const own = trimmed(s, r, scale());
left = own && left ? meet(own, left) : own ?? left;
}
const erases = erased(s, r, lifted) || (clip !== undefined && (r.width <= 1 || r.height <= 1)), cut = erases || (r.width > 0 && r.height > 0 && (missed(r, reach, left) || (s.display === 'inline' && !inside(r, reach, left) && [...e.getClientRects()].every((line) => missed(line, reach, left)))));
if (erases)
reach = { l: 0, t: 0, r: 0, b: 0 };
else if (clip)
reach = clip;
return { reach, alpha, cut, kept: left };
};
const inside = (r, reach, kept) => { const seen = kept ? meet(reach, kept) : reach; return r.left >= seen.l && r.top >= seen.t && r.right <= seen.r && r.bottom <= seen.b; };
const threaded = (root, outer) => {
const into = new Map(), walk = (e, outer) => {
const s = getComputedStyle(e);
if (s.display === 'none' || s.contentVisibility === 'hidden')
return;
const { reach, alpha, kept } = enter(e, s, e.getBoundingClientRect(), outer), inner = { ...outer, reach, alpha, kept, style: s, up: outer };
if (e instanceof HTMLSlotElement && e.getRootNode() === root)
for (const n of e.assignedNodes())
into.set(n, inner);
else
for (const c of kids(e))
walk(c, inner);
};
for (const c of root.children)
walk(c, outer);
return into;
};
const visit = (e, outer) => {
const tag = e.tagName;
if (stopped || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE')
return NOTHING;
if (e instanceof SVGElement && /^(title|desc|metadata)$/.test(tag))
return tag === 'title' && titled(e.parentElement) === e ? { ...NOTHING, told: ` ${e.textContent} ` } : NOTHING;
if (e.shadowRoot)
watch(e.shadowRoot);
const nth = (outer.kids.get(tag) ?? 0) + 1, spot = [...`${tag}${nth}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, outer.spot ^ 0x9e3779b);
outer.kids.set(tag, nth);
const id = idOf(e), style = outer.hidden ? null : getComputedStyle(e), hidden = !style || style.display === 'none', shown = !hidden && style.visibility === 'visible';
const place = nodes.push(undefined) - 1;
const input = e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement ? e : null;
const native = e.matches(':disabled'), marked = e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('inert');
const acts = input !== null || tag === 'BUTTON' || (tag === 'A' && e.hasAttribute('href'));
const inLabel = !acts && (outer.label || (e instanceof HTMLLabelElement && !!e.control?.matches(':disabled')));
const moving = outer.moving || endless.has(e);
const r = hidden ? NO_BOX : e.getBoundingClientRect(), was = hidden ? undefined : places?.get(e), dx = was ? was.x - r.x : outer.dx, dy = was ? was.y - r.y : outer.dy;
if (!hidden && !places && unrolled(e, style)) {
stopped = true;
return NOTHING;
}
const { reach, alpha, cut, kept } = hidden ? { ...outer, cut: false } : enter(e, style, r, outer);
const rich = outer.rich || e.isContentEditable === true;
const inner = { id, hidden: hidden || style.contentVisibility === 'hidden', off: outer.off || marked || (native && tag !== 'FIELDSET'), label: inLabel, moving, alpha, rich, reach, kept, dx, dy, spot, kids: new Map(), style: style ?? undefined, up: outer };
const folded = tag === 'DETAILS' && !e.open ? { ...inner, hidden: true } : null, summary = folded && e.querySelector(':scope > summary');
let seen = '', said = '', told = e instanceof HTMLImageElement ? ` ${e.alt} ` : '', raw = '', joined = false, prose = false, own = '', aside = '', words = false, ink = false, legible, written;
const shade = sealed.get(e), into = shade && !inner.hidden ? threaded(shade, inner) : undefined;
let last;
const add = (n, t) => { if (last && !/[\n\u0001-\u0004]$/.test(raw) && !/^[\n\u0001-\u0004]/.test(t)) {
if (!fused(last, raw, n, t))
raw += '\u0002';
} if (t !== '\n' || !raw.endsWith('\n'))
raw += t; last = n; };
if (shade)
watch(shade);
if (tag === 'BR') {
seen = said = told = ' ';
raw = '\n';
}
else
for (const n of e.shadowRoot ? e.shadowRoot.childNodes : e instanceof HTMLSlotElement && e.assignedNodes().length ? e.assignedNodes() : e.childNodes) {
const place = into?.get(n), dim = place !== undefined && place.alpha < FAINT && alpha >= FAINT;
if (n.nodeType === 1) {
const c = visit(n, into ? place ?? { ...inner, hidden: true } : folded && n !== summary ? folded : inner), silent = n.getAttribute('aria-hidden') === 'true', from = raw.length;
if (dim)
continue;
if (c.written)
written ??= { seen, said, told, raw, own };
if (c.raw) {
add(n, c.raw);
joined = false;
}
if (written) {
const w = c.written ?? c;
written.seen += w.seen;
written.said += w.said;
if (!silent)
written.told += w.told;
if (raw.length > from)
written.raw += raw.slice(from, raw.length - c.raw.length) + w.raw;
}
seen += c.seen;
said += c.said;
ink ||= c.ink;
if (!silent)
told += c.told;
}
else if (n.nodeType === 3 && shown && !input && (!into || (place && !dim))) {
const home = place ?? (!r.width && !r.height && style.display === 'contents' ? inner : undefined);
if (home) {
const g = document.createRange();
g.selectNode(n);
legible = home.style.visibility === 'visible' && !missed(g.getBoundingClientRect(), home.reach, home.kept) && !illegible(home.style, r, home.up);
}
const t = n.nodeValue ?? '', as = cased(style.textTransform, t);
if (!words && /\S/.test(t))
words = true;
if (as !== t)
written ??= { seen, said, told, raw, own };
said += as;
told += as;
if (written) {
written.said += t;
written.told += t;
}
const before = seen, from = raw.length;
if (words && (legible ??= !cut && !illegible(style, r, outer))) {
seen += as;
own += as;
if (written) {
written.seen += t;
written.own += t;
}
}
else if (words)
aside += as;
else {
seen += as;
if (written)
written.seen += t;
}
if (seen !== before) {
if (joined) {
raw += as;
last = n;
}
else
add(n, as);
if (written && raw.length > from)
written.raw += raw.slice(from, raw.length - as.length) + t;
joined = true;
if (words && !prose && e.firstElementChild)
prose = /^[^\p{L}\p{N}]*(\p{L}{2}|\p{L}+\s)/u.test(as);
}
}
}
if (input) {
seen = said = told = raw = '';
written = undefined;
}
const value = e instanceof HTMLInputElement && /^(submit|button|reset)$/.test(e.type) ? squash(e.value) : '', caption = value && style ? cased(style.textTransform, value) : value;
const role = roleOf(e, words), faint = alpha < FAINT;
let at = { x: r.x + dx, y: r.y + dy, width: was?.width || r.width, height: was?.height || r.height }, drawn = shown && r.width > 0 && r.height > 0;
const read = squash(seen);
if (shown && !drawn && read) {
const marks = inkOf(e);
if (marks.length) {
const x = Math.min(...marks.map((m) => m.left)), y = Math.min(...marks.map((m) => m.top));
drawn = true;
at = { x: x + dx, y: y + dy, width: Math.max(...marks.map((m) => m.right)) - x, height: Math.max(...marks.map((m) => m.bottom)) - y };
}
}
let visible = drawn && !cut && !faint;
if (read || input)
ink = true;
const empty = visible && !ink && !paints(e, style);
if (visible && !empty)
ink = true;
else
visible = false;
if (input && drawn && !visible) {
const drawnLabel = input instanceof HTMLSelectElement ? undefined : [...input.labels ?? []].find((l) => { const b = l.getBoundingClientRect(); return b.width > 1 && b.height > 1 && l.checkVisibility({ opacityProperty: true, visibilityProperty: true }); });
if (drawnLabel) {
const b = drawnLabel.getBoundingClientRect(), there = places?.get(drawnLabel);
visible = true;
at = there ?? { x: b.x + dx, y: b.y + dy, width: b.width, height: b.height };
}
else if (!cut && style.pointerEvents !== 'none')
visible = true;
}
const secure = e instanceof HTMLInputElement && e.type === 'password', tick = e instanceof HTMLInputElement && /^(checkbox|radio)$/.test(e.type);
const typed = input ? !/^(checkbox|radio|button|submit|reset|image|file|hidden|select.*)$/.test(input.type) : (role === 'textbox' || role === 'combobox') && e.isContentEditable;
const testId = e.getAttribute('data-testid') || e.id || undefined;
const inField = input instanceof HTMLSelectElement ? !input.multiple && input.size <= 1 && input.selectedOptions[0]?.label : input?.matches(':placeholder-shown') ? input.placeholder : /^(text|search|email|url|tel|number|textarea)$/.test(input?.type ?? '') && input.value;
const control = input !== null || tag === 'BUTTON' || e.getAttribute('role') === 'button', across = !hidden && /^(inline|contents|ruby)/.test(style.display), folds = e instanceof HTMLOptionElement && r.width === 0;
const wording = (t, caption) => {
const read = squash(t.seen), heard = (t.said === t.seen ? read : squash(t.said)) || caption || (ICONS.has(role) && visible && e instanceof HTMLElement && e.firstElementChild && !squash(t.told) ? squash(e.innerText) : ''), plain = visible ? read || (caption && !illegible(style, r, outer) ? caption : '') : heard, text = plain || (ICONS.has(role) ? heard : ''), listed = caption && visible ? caption : t.raw;
return {
plain, text: testId || words ? text : cutAt(text, 500, '…'),
name: nameOf(e, role, ICONS.has(role) || role === 'checkbox' || role === 'radio' || role === 'switch' ? squash(t.told) || heard : text) || undefined,
own: ICONS.has(role) && role !== 'heading' && squash(t.own) !== text ? squash(t.own) || undefined : undefined,
line: !faint && !folds && (control || !across) && /[^\s\u0001-\u0004]/.test(listed) ? listed.replace(/[^\S\n]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').replace(/^[\s\u0002]+|[\s\u0002]+$/g, '') : undefined,
};
};
const { plain, text, name, line, own: direct } = wording({ seen, said, told, raw, own }, caption), code = written || caption !== value ? wording(written ?? { seen, said, told, raw, own }, value) : undefined;
const other = code && { ...(code.name !== name && { name: code.name }), ...(code.text !== text && { text: code.text }), ...(code.own !== direct && { own: code.own }), ...(code.line !== line && { line: code.line }) };
nodes[place] = {
id, up: outer.id, role, secure: secure ? 1 : undefined, testId,
name: name && name === text ? 1 : name, text: text || undefined, written: other && Object.keys(other).length ? other : undefined,
value: input && !secure && !tick ? (input instanceof HTMLSelectElement ? [...input.selectedOptions].map((o) => squash(o.label)).join(', ') : input.value) : undefined,
own: direct,
aside: aside && visible ? squash(aside) : undefined,
silent: visible && !plain && text ? 1 : undefined, line: line === undefined ? undefined : line === text ? 1 : line, spot: line === undefined ? undefined : spot, live: !hidden && text && e.matches(LIVE) ? 1 : undefined, prose: prose ? 1 : undefined, drawn: inField || undefined, hint: inField && input.matches(':placeholder-shown') ? 1 : undefined,
at: [round(at.x), round(at.y), round(at.width), round(at.height)],
hidden: visible ? undefined : !drawn ? 1 : cut ? 'cut' : faint ? 'faint' : 'empty',
faint: drawn && !cut && !visible ? 1 : undefined, dim: visible && alpha < 1 ? round(alpha * 100) / 100 : undefined,
off: outer.off || native || marked || inLabel ? 1 : undefined,
anchor: e instanceof HTMLAnchorElement && /^#[^/!]/.test(e.hash) && e.href.split('#')[0] === location.href.split('#')[0] ? 1 : undefined,
unsupported: e instanceof HTMLSelectElement || e instanceof HTMLOptionElement ? 'choose' : input?.type === 'file' ? 'upload' : undefined,
editable: typed && !input?.readOnly ? 1 : undefined,
rich: rich ? 1 : undefined,
search: input && (e.matches('[type=search],[role=searchbox]') || e.closest('search,[role=search]')) ? 1 : undefined,
called: input && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && [...input.labels ?? []].some(pennedIn) ? 1 : undefined,
checked: tick ? e.checked : e.hasAttribute('aria-checked') ? e.getAttribute('aria-checked') === 'true' : undefined,
focused: e === focus && e !== document.body ? 1 : undefined,
moving: moving ? 1 : undefined,
row: tag === 'TR' || tag === 'ARTICLE' || /^(row|article|treeitem)$/.test(e.getAttribute('role') ?? '') ? 1 : undefined,
cell: e instanceof HTMLTableCellElement ? e.rowSpan || 1_000 : /^((grid)?cell|(row|column)header)$/.test(e.getAttribute('role') ?? '') ? 1 : undefined,
kind: kindOf(e.getAttribute('role') === 'columnheader' ? 'TH' : tag, e),
};
if (line !== undefined)
lined.push({ place, e, r });
const kind = hidden ? undefined : e.matches(DIALOG) ? 'dialog' : style.position === 'fixed' ? 'fixed' : style.position === 'absolute' ? 'placed' : undefined;
if (kind || (!hidden && style.position !== 'static' && style.zIndex !== 'auto'))
layers.push({ place, end: nodes.length, r, z: e.matches(TOP) ? Infinity : parseInt(style.zIndex) || 0, e, kind });
if ((tag === 'IFRAME' || tag === 'CANVAS') && shown && r.width >= 10 && r.height >= 10)
unseen.push({ id, what: tag === 'IFRAME' ? `iframe ${e.src.split(/[?#]/)[0]}` : 'canvas' });
if (hidden || (alpha < FAINT && outer.alpha >= FAINT))
return NOTHING;
const given = squash(e.getAttribute('aria-label'));
const passed = (t, line) => {
const told = given ? ` ${given} ` : t.told, raw = control ? `\u0001${(line ?? '').replace(/[\u0001-\u0004]/g, '').replace(/\n/g, ' ')}\u0004` : across ? t.raw : '\n';
return across ? { seen: t.seen, said: t.said, told, raw } : { seen: ` ${t.seen} `, said: ` ${t.said} `, told: ` ${told} `, raw };
};
return { ...passed({ seen, said, told, raw }, line), ink, written: code && passed(written ?? { seen, said, told, raw }, code.line) };
};
if (document.body)
visit(document.body, { hidden: false, off: false, label: false, moving: false, alpha: parseFloat(getComputedStyle(document.documentElement).opacity), rich: false, reach: page, dx: 0, dy: 0, spot: 0, kids: new Map() });
if (stopped)
return undefined;
overlaps(nodes, lined, layers);
return { nodes, kinds: [...kinds.keys()], unseen, slots: slotsNow(), address: location.pathname + location.search, born: epoch, revision, width: innerWidth, height: innerHeight };
};
const frame = () => new Promise((r) => requestAnimationFrame(r));
const CALM_MS = 300;
const forever = (a) => a.effect?.getTiming().iterations === Infinity;
const SWAP_MS = 1_000;
const idle = (a) => {
const { effect } = a, t = effect?.getComputedTiming(), now = Number(a.currentTime ?? 0);
if (!(effect instanceof KeyframeEffect) || !t || !effect.target)
return false;
if (now < (t.delay ?? 0) - CALM_MS)
return parseFloat(getComputedStyle(effect.target).opacity) >= FAINT;
const last = effect.getKeyframes().at(-1);
return t.direction === 'normal' && Number(t.endTime) - now > SWAP_MS && !!last && (parseFloat(String(last.opacity)) < FAINT || last.visibility === 'hidden' || /translate\w*\([^)]*[1-9]/.test(String(last.transform)));
};
const moving = (but) => document.getAnimations().some((a) => a.playState === 'running' && !forever(a) && !idle(a) && !but?.(a));
const bar = (a) => {
const { target, pseudoElement: part } = (a.effect ?? {});
if (!target || !part)
return trinket(target);
const s = getComputedStyle(target, part);
return /^(""|none|normal)$/.test(s.content) && Math.min(parseFloat(s.width), parseFloat(s.height)) <= 64;
};
const read = async (settleMs, more) => {
spare = more;
await frame();
let settled = false, calm = false;
if (settleMs > 0) {
const deadline = performance.now() + settleMs;
settling = true;
for (let since = performance.now(), last = loud; !settled && !calm && performance.now() < deadline;) {
const at = revision, values = silent(), quiet = !moving();
await frame();
const same = silent() === values;
settled = quiet && !moving() && revision === at && same;
if (loud !== last || !same || moving(bar)) {
last = loud;
since = performance.now();
}
else
calm = !settled && performance.now() - since >= CALM_MS;
}
settling = false;
}
const page = readOnce(), bare = !page.unseen.length && !page.nodes.some((n) => n.line !== undefined && !n.hidden) && document.body && !draws(document.body);
return JSON.stringify({ ...page, settled, calm: calm || undefined, blank: bare ? (papered() ? 'picture' : true) : undefined });
};
const papered = () => [document.documentElement, document.body].some((e) => [undefined, ...DRAWN].some((which) => {
const s = getComputedStyle(e, which);
return (!which || !/^(none|normal)$/.test(s.content)) && s.display !== 'none' && s.visibility === 'visible' && s.opacity !== '0' && s.backgroundImage.includes('url(');
}));
const draws = (box) => [...kids(box)].some((e) => {
const s = getComputedStyle(e), r = e.getBoundingClientRect(), seen = (color) => !/^transparent$|, 0\)$|\/ 0\)$/.test(color);
if (s.display === 'none' || s.opacity === '0' || e.matches('script, style, template, noscript'))
return false;
const paints = s.visibility === 'visible' && r.width > 0 && r.height > 0 && (e.matches('img, svg, canvas, video, iframe, object, embed, input, textarea, select, button, progress, meter, hr, audio, [contenteditable]')
|| s.backgroundImage !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && seen(s[`border${side}Color`]))
|| (seen(s.backgroundColor) && r.width * r.height < (innerWidth * innerHeight) / 2) || DRAWN.some((which) => !/^(none|normal)$/.test(getComputedStyle(e, which).content)));
return paints || draws(e);
});
const silent = () => [...document.querySelectorAll('input,textarea,select')].map((e) => { const i = e; return `${i.value.length}:${i.type === 'password' ? '' : i.value}:${i.checked}`; }).join('|');
let armed;
const decide = (r) => { if (armed && !armed.seen) {
armed.seen = r;
armed.tell?.(r);
} };
const guard = (ev) => {
if (!armed || !ev.isTrusted)
return;
const hit = ev.composedPath()[0];
decide(belongs(hit, armed.target) ? { kind: 'yes' } : { kind: 'blocked', by: label(hit) });
if (armed.seen.kind === 'blocked') {
ev.preventDefault();
ev.stopImmediatePropagation();
}
};
for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu'])
window.addEventListener(t, guard, { capture: true });
let ran = 0;
for (const type of ['resource', 'longtask'])
try {
new PerformanceObserver((list) => { for (const e of list.getEntries())
if (type === 'longtask' || e.initiatorType === 'script')
ran = Math.max(ran, e.startTime + e.duration); }).observe({ type, buffered: true });
}
catch { }
const PRESSABLE = 'button, a[href], input, select, textarea, summary, label, [role=button], [role=link], [role=tab], [role^=menuitem], [role=option], [role=switch], [role=checkbox], [role=radio], [role=combobox]';
const belongs = (hit, target) => {
for (let e = hit; e; e = e.assignedSlot ?? e.parentNode ?? e.host ?? null)
if (e === target)
return true;
let around = target.matches(PRESSABLE) ? null : outward(target);
while (around && !around.matches(PRESSABLE))
around = outward(around);
if (around === hit)
return true;
if (around && around.contains(hit) && hit.closest(PRESSABLE) === around && !hit.childElementCount && !/\S/.test(hit.textContent ?? '') && !hit.matches('img, svg, svg *, canvas, video, iframe')) {
const over = hit.getBoundingClientRect(), under = target.getBoundingClientRect();
if (over.left <= under.left + 1 && over.top <= under.top + 1 && over.right >= under.right - 1 && over.bottom >= under.bottom - 1)
return true;
}
for (let e = target; e && getComputedStyle(e).pointerEvents === 'none' && !e.matches(PRESSABLE); e = outward(e))
if (outward(e) === hit)
return !!hit.closest(PRESSABLE) || getComputedStyle(hit).cursor === 'pointer';
return hit.closest?.('label, a[href], button')?.matches('label') === true && hit.closest('label').control === target;
};
const sealed = new WeakMap();
const rootOf = (e) => e.shadowRoot ?? sealed.get(e) ?? null;
const slotsNow = () => { shades = shades.filter((s) => s.deref()); return document.getElementsByTagName('slot').length + shades.reduce((n, s) => { const root = s.deref(); return root.isConnected ? n + root.querySelectorAll('slot').length : n; }, 0); };
const slotOf = (n) => { const root = n.assignedSlot ? undefined : n.parentElement && sealed.get(n.parentElement); return root ? [...root.querySelectorAll('slot')].find((s) => s.assignedElements().includes(n)) ?? null : n.assignedSlot; };
const kids = (e) => rootOf(e)?.children ?? (e instanceof HTMLSlotElement && e.assignedElements().length ? e.assignedElements() : e.children);
const outward = (n) => slotOf(n) ?? n.parentElement ?? n.getRootNode().host ?? null;
const within = (e, box) => { for (; e; e = outward(e))
if (e === box)
return true; return false; };
const faint = (e) => {
let alpha = 1;
for (let n = e; n; n = outward(n)) {
alpha *= parseFloat(getComputedStyle(n).opacity);
if (n.matches(TOP))
break;
}
return alpha < FAINT;
};
const hitAt = (at) => {
let hit = document.elementFromPoint(at.x, at.y);
while (hit?.shadowRoot) {
const inner = hit.shadowRoot.elementFromPoint(at.x, at.y);
if (!inner || inner === hit)
break;
hit = inner;
}
return hit;
};
const pile = (root, at, all = new Set(), entered = new Set()) => {
for (const h of root.elementsFromPoint(at.x, at.y))
if (!all.has(h)) {
const inner = rootOf(h);
if (!inner || inner === root)
all.add(h);
else if (!entered.has(inner)) {
entered.add(inner);
pile(inner, at, all, entered);
}
}
return all;
};
const alphaOf = (color) => { const m = color.match(/^rgba\(.*, ([\d.e-]+)\)$/) ?? color.match(/\/ ([\d.e-]+)\)$/); return m ? parseFloat(m[1]) : color === 'none' ? 0 : 1; };
const OPAQUE = 0.99;
const split = (list) => {
const all = [];
let depth = 0, from = 0;
for (let i = 0; i < list.length; i++)
if (list[i] === '(')
depth++;
else if (list[i] === ')')
depth--;
else if (list[i] === ',' && !depth) {
all.push(list.slice(from, i).trim());
from = i + 1;
}
return [...all, list.slice(from).trim()];
};
const COLORS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g;
let afar = false;
const files = new Map(), wanted = new Set();
const washOf = (s) => {
const base = alphaOf(s.backgroundColor), layers = split(s.backgroundImage), nth = (list, i) => { const all = list.split(', '); return all[i % all.length]; };
const whole = (i, file = false) => {
if (/^(repeat|round)$/.test(nth(s.backgroundRepeat, i)))
return nth(s.backgroundOrigin, i) !== 'content-box' && !/(^| )0(px|%)?( |$)|calc/.test(nth(s.backgroundSize, i));
const from = nth(s.backgroundOrigin, i), to = nth(s.backgroundClip, i), rim = ['Top', 'Right', 'Bottom', 'Left'];
return (file ? /^(cover|100% 100%)$/ : /^(auto|cover|100%|auto auto|100% 100%|100% auto)$/).test(nth(s.backgroundSize, i)) && /^[\d.]+% [\d.]+%$/.test(nth(s.backgroundPosition, i))
&& (from === to || (rim.every((side) => !parseFloat(s[`border${side}Width`])) && (from !== 'content-box' || rim.every((side) => !parseFloat(s[`padding${side}`])))));
};
if (s.backgroundImage === 'none')
return [base, base];
let thin = 1 - base, thick = 1 - base;
for (const [i, layer] of layers.entries()) {
const file = layer.match(/^url\("(.*)"\)$/)?.[1], known = file === undefined || !afar ? undefined : files.get(file);
if (file !== undefined && afar && !known)
wanted.add(file);
if (known) {
thin *= whole(i, true) ? 1 - known[0] : 1;
thick *= 1 - known[1];
continue;
}
const colors = layer.match(COLORS);
if (!/^(repeating-)?(linear|radial|conic)-gradient\(/.test(layer) || !colors || /currentcolor|color-mix|light-dark|none/i.test(layer))
return undefined;
const alphas = colors.map(alphaOf);
thin *= whole(i) ? 1 - Math.min(...alphas) : 1;
thick *= 1 - Math.max(...alphas);
}
return [1 - thin, 1 - thick];
};
const solid = (s, alpha = parseFloat(s.opacity)) => (alpha < OPAQUE || s.getPropertyValue('-webkit-background-clip').includes('text') ? false : ((wash) => alphaOf(s.backgroundColor) * alpha >= OPAQUE || (wash && (wash[0] * alpha >= OPAQUE || (wash[1] * alpha < OPAQUE ? false : undefined))))(washOf(s)));
const MEDIA = /^(IMG|VIDEO|CANVAS|IFRAME|OBJECT|EMBED)$/i;
const blocks = (e, s, alpha = parseFloat(s.opacity)) => {
if (alpha < OPAQUE)
return false;
if (e instanceof SVGTextContentElement)
return false;
if (e instanceof SVGGeometryElement)
return Math.max(alphaOf(s.fill) * parseFloat(s.fillOpacity), alphaOf(s.stroke) * parseFloat(s.strokeOpacity)) * alpha < OPAQUE ? false : undefined;
if (afar && e instanceof HTMLImageElement && e.currentSrc) {
const known = files.get(e.currentSrc);
if (!known)
wanted.add(e.currentSrc);
else if (known[1] * alpha < OPAQUE)
return solid(s, alpha);
else if (known[0] * alpha >= OPAQUE && /^(fill|cover)$/.test(s.objectFit) && s.objectPosition.split(' ').every((p) => p === '0px' || (p.endsWith('%') && parseFloat(p) >= 0 && parseFloat(p) <= 100)) && /^(none|)$/.test(s.getPropertyValue('object-view-box')) && ![s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft, s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].some(parseFloat))
return true;
}
return MEDIA.test(e.tagName) || (e instanceof SVGElement && !(e instanceof SVGSVGElement)) ? undefined : solid(s, alpha);
};
const spans = (b, at) => !b || (at.x >= b.l - 1 && at.x <= b.r + 1 && at.y >= b.t - 1 && at.y <= b.b + 1);
let suspected = [];
let cleared = new WeakSet();
const mayHide = (e) => !rootOf(e) && !cleared.has(e) && (e.tagName.includes('-') || /^(ARTICLE|ASIDE|BLOCKQUOTE|BODY|DIV|FOOTER|H[1-6]|HEADER|MAIN|NAV|P|SECTION|SPAN)$/.test(e.tagName));
const DRAWN = ['::before', '::after'];
const baseOf = (e, fixed) => {
const known = area?.bases[fixed ? 1 : 0].get(e);
if (known !== undefined)
return known;
const up = outward(e), base = holds(getComputedStyle(e), fixed) ? e : up && baseOf(up, fixed);
area?.bases[fixed ? 1 : 0].set(e, base);
return base;
};
const drawnBox = (e, q) => {
const turn = q.transform === 'none' ? undefined : new DOMMatrixReadOnly(q.transform);
if (!/absolute|fixed/.test(q.position) || (turn && !turn.is2D) || q.translate !== 'none' || q.scale !== 'none' || q.rotate !== 'none')
return undefined;
const fixed = q.position === 'fixed', base = baseOf(e, fixed);
const px = (v) => parseFloat(v), wide = q.boxSizing === 'border-box' ? 0 : 1;
const w = px(q.width) + wide * (px(q.paddingLeft) + px(q.paddingRight) + px(q.borderLeftWidth) + px(q.borderRightWidth)), h = px(q.height) + wide * (px(q.paddingTop) + px(q.paddingBottom) + px(q.borderTopWidth) + px(q.borderBottomWidth));
if (base && !upright(base))
return undefined;
const r = base?.getBoundingClientRect(), k = r && base instanceof HTMLElement && base.offsetWidth ? r.width / base.offsetWidth : 1, n = r && base instanceof HTMLElement && base.offsetHeight ? r.height / base.offsetHeight : 1;
const [ox, oy] = turn ? q.transformOrigin.split(' ').map(px) : [0, 0], corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => (turn ? [ox + turn.a * (x - ox) + turn.c * (y - oy) + turn.e, oy + turn.b * (x - ox) + turn.d * (y - oy) + turn.f] : [x, y]));
const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
const x = (r && base ? r.left + (base.clientLeft - base.scrollLeft) * k : fixed ? 0 : -scrollX) + (px(q.left) + px(q.marginLeft)) * k, y = (r && base ? r.top + (base.clientTop - base.scrollTop) * n : fixed ? 0 : -scrollY) + (px(q.top) + px(q.marginTop)) * n;
return [x, y, ...xs, ...ys].some(Number.isNaN) ? undefined : { l: x + Math.min(...xs) * k, t: y + Math.min(...ys) * n, r: x + Math.max(...xs) * k, b: y + Math.max(...ys) * n, loose: turn && (turn.b !== 0 || turn.c !== 0) };
};
const floats = (e, q) => q.content !== 'none' && q.content !== 'normal' && q.display !== 'none' && (q.position !== 'static' || /grid/.test(getComputedStyle(e).display) || q.transform !== 'none' || q.translate !== 'none' || [q.marginTop, q.marginBottom, q.marginLeft, q.marginRight].some((m) => parseFloat(m) < 0));
const paintsAt = (e, q, at) => q.visibility === 'visible' && !(parseInt(q.zIndex) < 0) && solid(q) !== false && spans(drawnBox(e, q), at);
const drawsAt = (e, at) => DRAWN.some((which) => { const q = getComputedStyle(e, which); return floats(e, q) && paintsAt(e, q, at); });
const spread = (shadow) => (shadow === 'none' ? 0 : Math.max(0, ...[...shadow.matchAll(/([a-z]+\([^)]*\)) \S+px \S+px \S+px (\S+)px(?! inset)/g)].map((m) => (alphaOf(m[1]) >= OPAQUE && parseFloat(m[2]) >= 50 ? parseFloat(m[2]) : 0))));
let unseen;
const hazeOf = (e, which) => {
const s = getComputedStyle(e, which);
const all = `${s.filter} ${s.backdropFilter}`;
if (all === 'none none')
return 0;
if (all.includes('url('))
return Infinity;
const zoom = e instanceof HTMLElement && e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1;
const reach = [...all.matchAll(/blur\(([\d.e+-]+)px\)/g)].map((m) => parseFloat(m[1]) * 3), cast = [...all.matchAll(/drop-shadow\(.*?([\d.e+-]+)px ([\d.e+-]+)px ([\d.e+-]+)px\)/g)].map((m) => Math.max(Math.abs(parseFloat(m[1])), Math.abs(parseFloat(m[2]))) + parseFloat(m[3]) * 3);
return [...reach, ...cast].reduce((a, b) => a + b, 0) * 1.5 * Math.max(1, zoom);
};
const hazeNow = () => Math.max(0, ...unseenNow().roots.flatMap((root) => [...root.querySelectorAll('*')]).flatMap((e) => [undefined, ...DRAWN.filter((which) => getComputedStyle(e, which).content !== 'none'), ...(e.matches(TOP) ? ['::backdrop'] : [])].map((which) => hazeOf(e, which))));
const unseenNow = () => {
if (unseen)
return unseen;
const found = { ghosts: [], drawn: [], glows: [], roots: [document] };
const walk = (e) => {
const s = getComputedStyle(e);
if (s.display === 'none')
return;
if (s.pointerEvents === 'none')
found.ghosts.push(e);
if (spread(s.boxShadow))
found.glows.push(e);
if (!(e instanceof SVGElement))
for (const which of DRAWN) {
const q = getComputedStyle(e, which);
if (q.pointerEvents === 'none' && floats(e, q))
found.drawn.push({ e, which });
}
const inner = rootOf(e);
if (inner) {
watch(inner);
found.roots.push(inner);
for (const c of inner.children)
walk(c);
}
for (const c of e.children)
walk(c);
};
walk(document.documentElement);
return unseen = found;
};
const light = new CSSStyleSheet();
light.replaceSync(['', '::before', '::after'].map((which) => `:is(*,#q#q#q#q#q)${which}`).join() + '{pointer-events:auto!important}');
let lit = false;
const inLight = (look) => {
const { roots } = unseenNow(), turns = () => document.getAnimations().filter((a) => a instanceof CSSTransition && a.transitionProperty === 'pointer-events'), theirs = new Set(turns());
const still = () => { for (const a of turns())
if (!theirs.has(a)) {
hushed = true;
a.cancel();
} };
for (const root of roots)
root.adoptedStyleSheets = [...root.adoptedStyleSheets, light];
lit = true;
try {
still();
return look();
}
finally {
lit = false;
for (const root of roots)
root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== light);
still();
if (hushed)
requestAnimationFrame(() => requestAnimationFrame(() => { hushed = false; }));
}
};
const sunk = (target, h) => { for (let n = target; n && n !== h; n = outward(n))
if (parseInt(getComputedStyle(n).zIndex) < 0)
return true; return false; };
let turns = new Map();
const PLAIN = new DOMMatrix(), ASKEW = new DOMMatrix('rotate(1deg)');
const turnOf = (e) => {
let turn = turns.get(e);
if (turn)
return turn;
const s = getComputedStyle(e), up = outward(e), outer = up ? turnOf(up) : PLAIN, own = s.offsetPath === 'none' ? twist(s, 0, 0) : ASKEW;
turn = own ? outer.multiply(own) : outer;
turns.set(e, turn);
return turn;
};
const upright = (h) => { const m = turnOf(h); const deep = !m.is2D && [m.m13, m.m14, m.m23, m.m24, m.m31, m.m32, m.m34].some((v) => Math.abs(v) > 1e-9); return m === PLAIN || (!deep && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && m.a > 0 && m.d > 0); };
const facing = (e) => {
const m = turnOf(e), side = Math.abs(m.b) > Math.abs(m.a), zoom = e.currentCSSZoom ?? 1;
return { side, x: (side ? m.b : m.a) < 0 ? -1 : 1, y: (side ? m.c : m.d) < 0 ? -1 : 1, kx: Math.hypot(m.a, m.b) * zoom, ky: Math.hypot(m.c, m.d) * zoom };
};
const contentOf = (e, b, s) => {
const { side, x, y, kx, ky } = facing(e), back = backward(s);
const along = (sign, k, lo, hi, all, now, turned) => {
const size = Math.max(all * k, hi - lo), from = (turned ? hi - lo - size : 0) - now * k;
return sign > 0 ? [lo + from, lo + from + size] : [hi - from - size, hi - from];
};
const wide = along(x, kx, side ? b.t : b.l, side ? b.b : b.r, e.scrollWidth, e.scrollLeft, back.x), tall = along(y, ky, side ? b.l : b.t, side ? b.r : b.b, e.scrollHeight, e.scrollTop, back.y), [[l, r], [t, bottom]] = side ? [tall, wide] : [wide, tall];
return { l, t, r, b: bottom };
};
const fades = (h, s, at, alpha, spot) => {
const args = s.backgroundImage.match(/^linear-gradient\((.*)\)$/)?.[1], r = h.getBoundingClientRect(), size = [h.offsetWidth, h.offsetHeight];
if (!args || !size[0] || !size[1] || h.getClientRects().length !== 1 || s.backgroundSize !== 'auto' || s.backgroundPosition !== '0% 0%' || s.backgroundAttachment !== 'scroll' || /content-box|text/.test(`${s.backgroundOrigin} ${s.backgroundClip}`)
|| ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`])) || !upright(h))
return undefined;
const list = split(args), way = list[0].match(COLORS) ? '' : list.shift(), turn = way.match(/^([\d.e+-]+)deg/)?.[1] ?? { 'to top': '0', 'to right': '90', 'to bottom': '180', 'to left': '270' }[way.replace(/ ?in .*$/, '')] ?? (/^(in .*)?$/.test(way) ? '180' : undefined);
if (turn === undefined)
return undefined;
const rad = parseFloat(turn) * Math.PI / 180, [dx, dy] = [Math.sin(rad), -Math.cos(rad)], long = Math.abs(size[0] * dx) + Math.abs(size[1] * dy);
const stops = [];
for (const one of list) {
const color = one.match(COLORS)?.[0], places = one.replace(COLORS, '').trim().split(/ +/).filter(Boolean).map((p) => (/^-?[\d.e-]+%$/.test(p) ? parseFloat(p) / 100 : /^-?[\d.e-]+px$/.test(p) ? parseFloat(p) / long : NaN));
if (!color || color.includes('none') || places.some(Number.isNaN))
return undefined;
for (const p of places.length ? places : [undefined])
stops.push({ a: alphaOf(color), p });
}
stops[0].p ??= 0;
stops.at(-1).p ??= 1;
let last = -Infinity;
for (const stop of stops)
if (stop.p !== undefined)
last = stop.p = Math.max(last, stop.p);
for (let i = 1; i < stops.length; i++)
if (stops[i].p === undefined) {
let j = i;
while (stops[j].p === undefined)
j++;
const from = stops[i - 1].p;
for (let k = i; k < j; k++)
stops[k].p = from + (stops[j].p - from) * (k - i + 1) / (j - i + 1);
}
const total = (v) => (1 - (1 - v) * (1 - alphaOf(s.backgroundColor))) * alpha, dense = (v) => total(v) >= OPAQUE;
const there = (q) => {
const x = (q.x - r.left) / r.width * size[0] - size[0] / 2, y = (q.y - r.top) / r.height * size[1] - size[1] / 2, t = (x * dx + y * dy) / long + 0.5;
const next = stops.findIndex((stop) => stop.p > t), b = stops[next === -1 ? stops.length - 1 : next], a = next > 0 ? stops[next - 1] : b;
return a === b ? a.a : a.a + (b.a - a.a) * (t - a.p) / (b.p - a.p);
};
const mid = { x: spot.left + spot.width / 2, y: spot.top + spot.height / 2 }, seen = [at, { x: mid.x + (at.x - mid.x) * 0.6, y: mid.y + (at.y - mid.y) * 0.6 }].map(there);
if (seen.every((v) => total(v) < 0.95))
return false;
if (!seen.every(dense))
return undefined;
return stops.filter((stop, i) => dense(stop.a) && (!i || !dense(stops[i - 1].a))).length > 1 ? undefined : true;
};
const washed = (h, s, at) => {
const clips = s.backgroundClip.split(', ');
if (clips.every((c) => c === 'border-box'))
return true;
const px = (v) => parseFloat(v) || 0, deep = clips.includes('content-box') ? 1 : 0, r = h.getBoundingClientRect();
const edge = { l: px(s.borderLeftWidth), t: px(s.borderTopWidth), r: px(s.borderRightWidth), b: px(s.borderBottomWidth) }, gap = { l: edge.l + deep * px(s.paddingLeft), t: edge.t + deep * px(s.paddingTop), r: edge.r + deep * px(s.paddingRight), b: edge.b + deep * px(s.paddingBottom) };
if (!(gap.l + gap.t + gap.r + gap.b))
return true;
if (!(h instanceof HTMLElement) || !h.offsetWidth || !h.offsetHeight || h.getClientRects().length !== 1)
return undefined;
const x = r.width / h.offsetWidth, y = r.height / h.offsetHeight, inside = (d) => at.x >= r.left + d.l * x && at.x < r.right - d.r * x && at.y >= r.top + d.t * y && at.y < r.bottom - d.b * y;
if (!upright(h))
return undefined;
if (inside(gap))
return true;
return inside(edge) || [s.borderLeftColor, s.borderTopColor, s.borderRightColor, s.borderBottomColor].every((c) => alphaOf(c) < OPAQUE) ? false : undefined;
};
const paintedOf = (h) => {
const all = [...h.getClientRects()];
if (all.length < 3 || getComputedStyle(h).display !== 'inline')
return all;
const held = [], line = all.at(-1).height || all[0].height, near = (a, b) => Math.abs(a - b) < 0.5;
const look = (e) => { for (const c of kids(e)) {
const s = getComputedStyle(c);
if (/^(inline|contents)$/.test(s.display))
look(c);
else if (!/^(none|inline-|ruby)/.test(s.display) && s.float === 'none' && !/absolute|fixed/.test(s.position))
held.push(c.getBoundingClientRect());
} };
look(h);
return held.length ? all.filter((r) => near(r.height, line) && !held.some((b) => near(b.top, r.top) && near(b.bottom, r.bottom))) : all;
};
const hides = (h, at, target, spot) => {
const drawn = () => (!mapped && drawsAt(h, at) ? undefined : false);
if (!mapped && within(target, h))
return sunk(target, h) && solid(getComputedStyle(h)) !== false ? undefined : drawn();
let odd = false, alpha = 1;
for (let n = h; n && !within(target, n); n = outward(n)) {
const s = getComputedStyle(n);
alpha *= parseFloat(s.opacity);
odd ||= s.mixBlendMode !== 'normal' || s.maskImage !== 'none' || s.filter !== 'none';
if (n.matches(TOP))
break;
}
if (alpha < OPAQUE)
return false;
if (h.matches(TOP) && solid(getComputedStyle(h, '::backdrop')))
return true;
if (!paintedOf(h).some((r) => spans({ l: r.left, t: r.top, r: r.right, b: r.bottom }, at)))
return drawn();
const s = getComputedStyle(h), own = blocks(h, s, alpha) ?? (afar && h instanceof HTMLElement && !MEDIA.test(h.tagName) ? fades(h, s, at, alpha, spot) : undefined), here = own ? washed(h, s, at) : own;
return here === false ? drawn() : here && odd ? undefined : here;
};
const veil = (h, at, target) => {
const s = getComputedStyle(h), wash = (s.backgroundImage !== 'none' || alphaOf(s.backgroundColor)) && h instanceof HTMLElement && !within(target, h) ? washOf(s) : undefined;
if (!wash?.[0] || s.getPropertyValue('-webkit-background-clip').includes('text'))
return 0;
for (let n = h; n && !within(target, n); n = outward(n)) {
const q = getComputedStyle(n);
if (q.mixBlendMode !== 'normal' || q.maskImage !== 'none' || q.filter !== 'none' || (n !== h && parseFloat(q.opacity) < 1))
return 0;
if (n.matches(TOP))
break;
}
const inside = paintedOf(h).some((r) => spans({ l: r.left, t: r.top, r: r.right, b: r.bottom }, at));
return inside && washed(h, s, at) ? wash[0] * parseFloat(s.opacity) : 0;
};
const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
const strokesOf = (text, owner) => {
const s = getComputedStyle(owner);
if (!pen || owner instanceof SVGElement || s.writingMode !== 'horizontal-tb')
return (r) => r;
let block = owner;
while (/^(inline|contents|ruby)$/.test(getComputedStyle(block).display) && block.parentElement)
block = block.parentElement;
if (['::first-letter', '::first-line'].some((which) => getComputedStyle(block, which).fontSize !== getComputedStyle(block).fontSize))
return (r) => r;
const back = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, turned = back.test(text), mixed = s.unicodeBidi.includes('override') || (turned && /\p{L}/u.test(text.replace(new RegExp(back, 'g'), '')));
const gap = mixed ? 0 : Math.max(0, parseFloat(s.letterSpacing) || 0);
pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
const m = pen.measureText(text.trim().slice(0, 200)), base = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
const zoom = owner instanceof HTMLElement && owner.offsetHeight ? owner.getBoundingClientRect().height / owner.offsetHeight : 1;
return (r) => {
const line = r.top + r.height * base, top = Math.max(r.top, line - m.actualBoundingBoxAscent * zoom), bottom = Math.min(r.bottom, line + m.actualBoundingBoxDescent * zoom);
const tail = r.width > gap * zoom + 2 ? gap * zoom : 0;
return bottom - top > 2 ? new DOMRect(r.left + (turned ? tail : 0), top, r.width - tail, bottom - top) : r;
};
};
const farFrom = (color) => {
if (!pen)
return '#f0f';
pen.clearRect(0, 0, 1, 1);
pen.fillStyle = color;
pen.fillRect(0, 0, 1, 1);
const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
return a < 128 ? '#f0f' : `#${[r, g, b].map((v) => (v < 128 ? 'f' : '0')).join('')}`;
};
const spotsOf = (e) => {
const big = (r) => r.width > 1 && r.height > 1, spots = [];
const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), g = document.createRange();
for (let n = walker.nextNode(); n && spots.length < 40; n = walker.nextNode())
if (/\S/.test(n.nodeValue ?? '')) {
g.selectNodeContents(n);
const owner = n.parentElement ?? e, ink = strokesOf(n.nodeValue, owner);
for (const r of g.getClientRects())
if (big(r))
spots.push({ r: ink(r), owner, ink: n });
}
return [spots, [e, ...labelsOf(e)].flatMap((x) => [...x.getClientRects()]).filter(big).map((r) => ({ r, owner: e }))];
};
const posed = (e) => e instanceof HTMLInputElement && (e.type === 'checkbox' || e.type === 'radio' || faint(e));
const labelsOf = (e) => (posed(e) ? [...e.labels ?? []] : []);
const inView = (r) => r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
const looksOf = (e) => {
const labels = labelsOf(e), near = posed(e) ? [e, ...labels].map((x) => x.getBoundingClientRect()) : [], pad = 40;
const l = Math.min(...near.map((n) => n.left)) - pad, r = Math.max(...near.map((n) => n.right)) + pad, t = Math.min(...near.map((n) => n.top)) - pad, b = Math.max(...near.map((n) => n.bottom)) + pad;
return (h) => {
if (within(h, e) || labels.some((x) => within(h, x)))
return true;
if (!near.length || h === e.parentElement || !within(h, e.parentElement))
return false;
const box = h.getBoundingClientRect();
return box.left >= l && box.right <= r && box.top >= t && box.bottom <= b;
};
};
const inert = (e) => { for (let n = e; n; n = outward(n))
if (n.hasAttribute('inert'))
return true; return false; };
let mapped = false;
let area;
const mover = (f) => { while (f && !f.moves)
f = f.up; return f; };
const lifted = (e, fixed) => { const up = outward(e); return up ? raised(up, fixed) : fixed ? undefined : areaNow().root; };
const raised = (e, fixed) => { const base = baseOf(e, fixed); return base ? homeOf(base).inner : fixed ? undefined : areaNow().root; };
const homeOf = (e) => {
const { homes, root, source, sticky } = areaNow(), known = homes.get(e);
if (known)
return known;
const s = getComputedStyle(e), up = outward(e), outer = up ? homeOf(up) : { inner: root, shapes: [] }, where = s.position, floating = where === 'fixed' || where === 'absolute', top = floating && e.matches(TOP);
let own = top ? (where === 'fixed' ? undefined : root) : floating ? lifted(e, where === 'fixed') : outer.inner;
if (!own && where === 'fixed') {
const from = anchorOf(e, s);
if (from)
own = homeOf(from).own;
}
if (where === 'sticky') {
let hold = up, port = own;
while (hold && /^(inline|contents|table-row.*|table-header-group|table-footer-group)$/.test(getComputedStyle(hold).display))
hold = outward(hold);
while (port && port !== root && !(port.cuts && /auto|scroll|hidden/.test(getComputedStyle(port.e).overflow)))
port = port.up;
const now = boxOf(e.getBoundingClientRect());
sticky.push(own = { e, up: own, cuts: false, moves: true, stick: { now, rest: now, hold, port, level: [[1, 0], [1, 0]] } });
}
const kept = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), clips = (kept || s.overflowX !== 'visible' || s.overflowY !== 'visible') && e !== source && !/^(inline|contents|table-(row|header|footer|column).*)$/.test(s.display);
const home = { own, inner: clips ? { e, up: own, cuts: true, moves: /auto|scroll/.test(s.overflow) } : own, shapes: top ? [] : s.clipPath === 'none' || s.display === 'contents' ? outer.shapes : [...outer.shapes, e] };
homes.set(e, home);
return home;
};
const areaNow = () => {
if (area)
return area;
const root = { e: document.scrollingElement ?? document.documentElement, cuts: false, moves: true }, source = portOf();
const { items, sticky, strangers, stirred } = area = { root, source, items: new Map(), homes: new Map(), sticky: [], strangers: [], stirred: new Map(), steps: new Map(), paths: new Map(), reaches: new Map(), bases: [new Map(), new Map()] };
const add = (group, item) => { const all = items.get(group); if (all)
all.push(item);
else
items.set(group, [item]); };
const drawn = (e) => e.checkVisibility() || getComputedStyle(e).display === 'contents';
const walk = (e, flow) => {
const s = getComputedStyle(e);
if (s.display === 'none')
return;
const where = s.position, r = e.getBoundingClientRect(), box = boxOf(r), sized = r.width > 0 && r.height > 0;
const group = where === 'static' || where === 'relative' ? flow : mover(homeOf(e).own);
if ((where === 'fixed' || where === 'absolute') && e.matches(TOP))
add(group, { e, l: -Infinity, t: -Infinity, r: Infinity, b: Infinity });
else if (sized)
add(group, { e, ...box });
if (e instanceof SVGElement)
return;
const more = sized ? spread(s.boxShadow) : 0;
if (more)
add(group, { e, which: 'glow', l: box.l - more, t: box.t - more, r: box.r + more, b: box.b + more });
for (const which of DRAWN) {
const q = getComputedStyle(e, which);
if (!floats(e, q) || !drawn(e))
continue;
const fixed = q.position === 'fixed', frame = /absolute|fixed/.test(q.position) ? raised(e, fixed) : homeOf(e).inner, at = drawnBox(e, q);
add(mover(frame), { e, which, frame, loose: true, ...(at ? { ...at, loose: at.loose } : around(e, q)) });
}
if ((!e.hasChildNodes() || e.tagName.includes('-')) && mayHide(e) && drawn(e))
strangers.push(e);
const parent = r.width || r.height ? null : e.parentElement;
if (parent && parent.firstElementChild === e && !parent.tagName.includes('-') && !e.getClientRects().length && !/none|contents/.test(s.display) && mayHide(parent) && drawn(parent))
strangers.push(parent);
const shade = rootOf(e), inner = /auto|scroll/.test(s.overflow) ? mover(homeOf(e).inner) : group;
if (shade)
watch(shade);
if (!lazy || !unrolled(e, s))
for (const c of kids(e))
walk(c, inner);
};
walk(document.documentElement, root);
for (const a of [document, ...shades.flatMap((s) => s.deref() ?? [])].flatMap((r) => r.getAnimations()))
if (a.effect instanceof KeyframeEffect && a.effect.target && !a.effect.pseudoElement) {
const { target } = a.effect, all = stirred.get(target) ?? new Set();
stirred.set(target, all);
for (const k of a.effect.getKeyframes())
for (const p in k)
all.add(p);
}
if (sticky.length) {
const free = { top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' }, held = [];
const place = ({ e, stick }) => { const level = levelOf(e, stick.port?.e), { hold } = stick; return { level, own: flat(level, untwisted(e, e.getBoundingClientRect())), hold: hold && flat(level, boxOf(hold.getBoundingClientRect())) }; };
const now = sticky.map(place);
try {
for (const { e } of sticky) {
const a = e.animate([free, free], { duration: 1_000, fill: 'both' });
a.pause();
held.push(a);
}
for (const [i, f] of sticky.entries()) {
const { level, own, hold } = now[i], freed = place(f);
Object.assign(f.stick, { level, now: own, rest: hold && freed.hold ? nudge(freed.own, hold.l - freed.hold.l, hold.t - freed.hold.t) : freed.own });
}
}
finally {
for (const a of held)
a.cancel();
}
}
return area;
};
const twist = (s, w, h) => {
if (/^(inline|contents)$/.test(s.display) || (s.transform === 'none' && s.translate === 'none' && s.rotate === 'none' && s.scale === 'none'))
return undefined;
const size = (v, of) => [...v.matchAll(/([+-] )?(-?[\d.]+(?:e[+-]?\d+)?)(px|%)/g)].reduce((sum, [, sign, n, unit]) => sum + (sign === '- ' ? -1 : 1) * parseFloat(n) * (unit === '%' ? of / 100 : 1), 0);
const [ox = 0, oy = 0] = s.transformOrigin.split(' ').map(parseFloat), [x = '0px', y = '0px'] = s.translate === 'none' ? [] : s.translate.match(/calc\(.*?\)(?= |$)|\S+/g);
const turn = s.rotate === 'none' ? [] : s.rotate.split(' '), axis = turn.length === 1 ? 'rotate(' : turn.length === 2 ? `rotate${turn[0].toUpperCase()}(` : `rotate3d(${turn.slice(0, 3).join()},`, scale = s.scale === 'none' ? '' : `scale3d(${[...s.scale.split(' '), ...(s.scale.includes(' ') ? [] : [s.scale]), '1'].slice(0, 3).join()})`;
return new DOMMatrix(`translate(${ox + size(x, w)}px,${oy + size(y, h)}px) ${turn.length ? `${axis}${turn.at(-1)})` : ''} ${scale} ${s.transform === 'none' ? '' : s.transform} translate(${-ox}px,${-oy}px)`);
};
const untwisted = (e, r) => {
const s = getComputedStyle(e), px = (v) => parseFloat(v) || 0, { offsetWidth, offsetHeight } = e, edges = s.boxSizing === 'border-box' ? 0 : 1;
const exact = (whole, v, ...more) => { const n = px(v) + edges * more.reduce((sum, m) => sum + px(m), 0); return Math.abs(n - whole) <= 0.5 ? n : whole; };
const w = exact(offsetWidth, s.width, s.paddingLeft, s.paddingRight, s.borderLeftWidth, s.borderRightWidth), h = exact(offsetHeight, s.height, s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth), own = twist(s, w, h);
if (!own)
return boxOf(r);
let outer = new DOMMatrix();
for (let n = outward(e); n; n = outward(n)) {
const m = twist(getComputedStyle(n), 0, 0);
if (m)
outer = m.multiply(outer);
}
const zoom = e.currentCSSZoom ?? 1, mid = own.transformPoint(new DOMPoint(w / 2, h / 2)), x = (w / 2 - mid.x / mid.w) * zoom, y = (h / 2 - mid.y / mid.w) * zoom;
const cx = r.left + r.width / 2 + outer.a * x + outer.c * y, cy = r.top + r.height / 2 + outer.b * x + outer.d * y, dx = zoom * (Math.abs(outer.a) * w + Math.abs(outer.c) * h) / 2, dy = zoom * (Math.abs(outer.b) * w + Math.abs(outer.d) * h) / 2;
return { l: cx - dx, t: cy - dy, r: cx + dx, b: cy + dy };
};
const levelOf = (e, port) => {
let [[kx, x], [ky, y]] = [[1, 0], [1, 0]];
for (let n = outward(e); n && n !== port; n = outward(n)) {
const own = twist(getComputedStyle(n), 0, 0);
if (!own)
continue;
const r = n.getBoundingClientRect(), u = untwisted(n, r), mx = r.width ? (u.r - u.l) / r.width : 1, my = r.height ? (u.b - u.t) / r.height : 1;
[kx, x] = own.a < 0 ? [-kx * mx, u.r - (x - r.left) * mx] : [kx * mx, u.l + (x - r.left) * mx];
[ky, y] = own.d < 0 ? [-ky * my, u.b - (y - r.top) * my] : [ky * my, u.t + (y - r.top) * my];
}
return [[kx, x], [ky, y]];
};
const flat = ([[kx, x], [ky, y]], b) => { const xs = [b.l * kx + x, b.r * kx + x], ys = [b.t * ky + y, b.b * ky + y]; return { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) }; };
const nudge = (b, x, y) => ({ l: b.l + x, t: b.t + y, r: b.r + x, b: b.b + y });
const innerOf = (e, pad = false) => {
const b = boxOf(e.getBoundingClientRect()), s = getComputedStyle(e), { side, x, y, kx, ky } = facing(e);
const edge = (name, k) => k * (parseFloat(s[`border${name}Width`]) + (pad ? parseFloat(s[`padding${name}`]) : 0)), wide = [edge('Left', kx), edge('Right', kx)], tall = [edge('Top', ky), edge('Bottom', ky)];
const [l, r] = x > 0 ? wide : [wide[1], wide[0]], [t, bottom] = y > 0 ? tall : [tall[1], tall[0]];
return side ? { l: b.l + t, t: b.t + l, r: b.r - bottom, b: b.b - r } : { l: b.l + l, t: b.t + t, r: b.r - r, b: b.b - bottom };
};
const shifts = (drift) => {
const known = new Map(), at = (f) => {
if (!f)
return [0, 0];
let v = known.get(f);
if (!v) {
const up = at(f.up), d = f.stick ? undefined : drift.get(f.e);
known.set(f, v = f.stick ? stuck(f, up) : d ? [up[0] - d[0], up[1] - d[1]] : up);
}
return v;
};
const levels = new Map(), leveled = (f, port) => { while (f && f !== port && !f.stick)
f = f.up; const screen = at(f); return f && f !== port ? levels.get(f) : screen; };
const stuck = (f, up) => {
const { now, rest, hold, port, level } = f.stick, s = getComputedStyle(f.e), away = port?.up ? at(port.up) : [0, 0], zoomed = (e) => e.currentCSSZoom ?? 1;
const view = port?.cuts ? nudge(innerOf(port.e, true), away[0], away[1]) : { l: 0, t: 0, r: innerWidth, b: innerHeight }, home = hold ? homeOf(hold) : undefined;
const face = port?.cuts ? facing(port.e) : undefined, scale = zoomed(f.e) / (port?.cuts ? zoomed(port.e) : 1), ends = (sign, k, low, high) => ({ low: sign === -1 ? high : low, high: sign === -1 ? low : high, k: scale * (k ?? 1) });
const rows = ends(face?.x, face?.kx, s.left, s.right), columns = ends(face?.y, face?.ky, s.top, s.bottom), [across, down] = face?.side ? [columns, rows] : [rows, columns];
const room = !home ? { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity } : hold === port?.e ? nudge(contentOf(hold, innerOf(hold, true), getComputedStyle(hold)), ...at(home.inner)) : nudge(flat(level, innerOf(hold, true)), ...leveled(home.own, port)), from = leveled(f.up, port);
const one = (from, size, { low, high, k }, sees, fits) => {
const gap = (v) => parseFloat(v) * (v.endsWith('%') ? (sees[1] - sees[0]) / 100 : k);
let to = from;
if (high !== 'auto')
to = Math.min(to, Math.max(sees[1] - gap(high) - size, Math.min(from, fits[0])));
if (low !== 'auto')
to = Math.max(to, Math.min(sees[0] + gap(low), Math.max(from, fits[1] - size)));
return to;
};
const to = [one(rest.l + from[0], rest.r - rest.l, across, [view.l, view.r], [room.l, room.r]) - now.l, one(rest.t + from[1], rest.b - rest.t, down, [view.t, view.b], [room.t, room.b]) - now.t];
levels.set(f, to);
return [up[0] + (to[0] - from[0]) / level[0][0], up[1] + (to[1] - from[1]) / level[1][0]];
};
return at;
};
const inCorner = (e, s, b, at) => {
const k = e instanceof HTMLElement && e.offsetWidth ? (b.r - b.l) / e.offsetWidth : 1, w = b.r - b.l, h = b.b - b.t;
const radius = (v) => { const [x = '0', y = x] = v.split(' '), size = (v, of) => (v.endsWith('%') ? parseFloat(v) / 100 * of : parseFloat(v) * k); return [size(x, w), size(y, h)]; };
const all = [radius(s.borderTopLeftRadius), radius(s.borderTopRightRadius), radius(s.borderBottomRightRadius), radius(s.borderBottomLeftRadius)];
if (!all.some(([x]) => x))
return true;
const fit = Math.min(1, w / (all[0][0] + all[1][0] || 1), w / (all[2][0] + all[3][0] || 1), h / (all[0][1] + all[3][1] || 1), h / (all[1][1] + all[2][1] || 1));
return all.every(([rx, ry], i) => {
const x = (i === 0 || i === 3 ? at.x - b.l : b.r - at.x) / (rx * fit || 1), y = (i < 2 ? at.y - b.t : b.b - at.y) / (ry * fit || 1);
return !rx || !ry || x >= 1 || y >= 1 || (1 - x) ** 2 + (1 - y) ** 2 <= 1;
});
};
const hits = (b, at) => at.x >= b.l && at.x < b.r && at.y >= b.t && at.y < b.b;
const shaped = (shapes, q, at) => {
let sure = true;
for (const e of shapes) {
const [x, y] = at(homeOf(e).own), r = e.getBoundingClientRect(), s = getComputedStyle(e), b = trimmed(s, r, e instanceof HTMLElement && e.offsetWidth ? r.width / e.offsetWidth : 1);
if (b && !hits(b, { x: q.x - x, y: q.y - y }))
return false;
sure &&= b !== undefined && /^inset\([^()]*\)$/.test(s.clipPath) && !s.clipPath.includes('round') && upright(e);
}
return sure || undefined;
};
const rolledOut = (f, q, at) => {
for (; f; f = f.up)
if (f.cuts && f.moves) {
const b = nudge(innerOf(f.e), ...at(f.up));
if (q.r <= b.l || q.l >= b.r || q.b <= b.t || q.t >= b.b)
return true;
}
return false;
};
const uncut = (f, q, at, fixed = false) => {
for (; f; f = f.up)
if (f.cuts && !(fixed && f.moves)) {
const [x, y] = at(f.up), p = { x: q.x - x, y: q.y - y }, s = getComputedStyle(f.e), b = innerOf(f.e), kept = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain);
if ((kept || s.overflowX !== 'visible') && (p.x < b.l || p.x >= b.r))
return false;
if ((kept || s.overflowY !== 'visible') && (p.y < b.t || p.y >= b.b))
return false;
if (!inCorner(f.e, s, b, p))
return false;
}
return true;
};
const onto = (h, at) => {
if (h instanceof SVGGeometryElement) {
const m = h.getScreenCTM(), p = m && new DOMPoint(at.x, at.y).matrixTransform(m.inverse());
return p ? h.isPointInFill(p) || (getComputedStyle(h).stroke !== 'none' && h.isPointInStroke(p)) : undefined;
}
const r = paintedOf(h).map(boxOf).find((b) => hits(b, at));
if (!r)
return false;
return !upright(h) ? undefined : inCorner(h, getComputedStyle(h), r, at);
};
const STACKS = /\b(opacity|filter|clip-path|mask|isolation|mix-blend-mode|position|view-transition-name)\b/, BOXED = /\b(transform|translate|scale|rotate|perspective|contain|offset-path)\b/;
const boxed = (e) => { while (e && getComputedStyle(e).display === 'contents')
e = outward(e); return e; };
const stepOf = (e, which) => {
const { steps } = areaNow(), known = which ? undefined : steps.get(e);
if (known)
return known;
const s = getComputedStyle(e, which), outer = boxed(which ? e : outward(e)), item = !!outer && /flex|grid/.test(getComputedStyle(outer).display) && !/absolute|fixed/.test(s.position), lifted = s.position !== 'static', plain = s.display === 'inline' && !MEDIA.test(e.tagName) && !(e instanceof SVGElement);
const top = !which && e.matches(TOP), z = (lifted || item) && s.zIndex !== 'auto' ? parseInt(s.zIndex) : 0;
const stirs = which ? undefined : areaNow().stirred.get(e), turned = stirs !== undefined && ['opacity', 'filter', 'backdropFilter', ...(plain ? [] : ['transform', 'translate', 'scale', 'rotate', 'perspective'])].some((p) => stirs.has(p));
const stacks = s.display !== 'contents' && (outer === null || top || ((lifted || item) && s.zIndex !== 'auto') || /fixed|sticky/.test(s.position) || s.opacity !== '1' || s.mixBlendMode !== 'normal' || s.filter !== 'none' || s.backdropFilter !== 'none' || s.clipPath !== 'none' || s.maskImage !== 'none' || s.isolation === 'isolate' || STACKS.test(s.willChange) || turned
|| (!plain && (s.transform !== 'none' || s.translate !== 'none' || s.scale !== 'none' || s.rotate !== 'none' || s.perspective !== 'none' || s.offsetPath !== 'none' || s.transformStyle === 'preserve-3d' || BOXED.test(s.willChange) || /paint|layout|strict|content/.test(s.contain) || s.contentVisibility !== 'visible')) || s.viewTransitionName !== 'none');
const inline = /^(inline|ruby)/.test(s.display) || MEDIA.test(e.tagName) || e instanceof SVGElement;
const step = { e, which, top, stacks, lifted: lifted && s.display !== 'contents', z, atom: s.display === 'contents' ? 0 : item || (inline && !plain) ? 2 : s.float !== 'none' && !/absolute|fixed/.test(s.position) ? 1 : 0, phase: inline ? 2 : 0, order: item ? parseInt(s.order) || 0 : 0, plain, bare: s.display === 'contents' };
if (!which)
steps.set(e, step);
return step;
};
const drawing = (e) => { let svg = e instanceof SVGElement ? e.ownerSVGElement ?? e : null; while (svg?.ownerSVGElement)
svg = svg.ownerSVGElement; return svg; };
const pathOf = (e) => {
const { paths } = areaNow(), known = paths.get(e);
if (known)
return known;
const path = [];
for (let n = drawing(e) ?? e; n; n = outward(n)) {
const step = stepOf(n);
path.unshift(step);
if (step.top) {
path.unshift(stepOf(document.documentElement));
break;
}
}
paths.set(e, path);
return path;
};
const follows = (a, b, layers, ink) => {
let k = 0;
while (k < a.length && k < b.length && a[k] === b[k])
k++;
const rank = (p) => { if (!layers)
return p[k]?.order ?? 0; const own = p.slice(k).filter((step) => !step.bare), m = own.findIndex((step) => step.lifted || step.stacks); return m === 0 || m === 1 ? own[0].order : 0; };
if (k === a.length)
return false;
const x = a[k], later = (n) => (x.which ? x.which === '::after' : (n.compareDocumentPosition(x.e) & Node.DOCUMENT_POSITION_FOLLOWING) > 0);
if (k === b.length)
return ink ? later(ink) : true;
const y = b[k];
if (rank(a) !== rank(b))
return rank(a) > rank(b);
return y.which ? y.which === '::before' && x.which !== '::before' : later(y.e);
};
const above = (a, b, ink) => {
let base = 0;
while (base < a.length && base < b.length && a[base] === b[base])
base++;
for (base--; base > 0 && !a[base].stacks;)
base--;
const layer = (p) => { for (let i = base + 1; i < p.length; i++)
if (p[i].stacks)
return i; for (let i = p.length - 1; i > base; i--)
if (p[i].lifted)
return i; return -1; };
const i = layer(a), j = layer(b), x = a[i], y = b[j];
if (base === a.length - 1)
return a[base].plain && y !== undefined && y.z < 0;
if (base === b.length - 1 && !ink)
return !(b[base].plain && x !== undefined && x.z < 0);
if (x?.top || y?.top) {
if (!(x?.top && y?.top))
return x?.top ?? false;
const last = [...document.querySelectorAll(':modal')].at(-1);
return x.e === last ? true : y.e === last ? false : undefined;
}
const za = x ? x.z : -0.5, zb = y ? y.z : -0.5;
if (za !== zb)
return za > zb;
if (x !== y)
return follows(a.slice(0, i + 1), b.slice(0, j + 1), true);
for (let from = x ? i : base;;) {
if (from === a.length - 1)
return false;
if (from === b.length - 1 && !ink)
return true;
const whole = (p) => p.findIndex((step, n) => n > from && step.atom > 0), m = whole(a), n = whole(b);
if (m >= 0 && m === n && a[m] === b[n]) {
from = m;
continue;
}
const pa = m >= 0 ? a[m].atom : a.at(-1).phase, pb = n >= 0 ? b[n].atom : ink ? 2 : b.at(-1).phase;
return pa !== pb ? pa > pb : follows(m >= 0 ? a.slice(0, m + 1) : a, n >= 0 ? b.slice(0, n + 1) : b, false, n >= 0 ? undefined : ink);
}
};
const over = (h, target, ink, which) => {
const svg = drawing(h);
if (svg && svg === drawing(target))
return (target.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING) > 0;
return above(which ? [...pathOf(h), stepOf(h, which)] : pathOf(h), pathOf(target), drawing(target) ? target : ink);
};
const mineOf = (e, part) => { const looks = looksOf(e); return (h, owner, words) => (words && part === 'text' ? h === owner || (rootOf(owner) !== null && within(h, owner)) : looks(h)); };
const probes = (r) => {
const l = Math.max(r.left, 0), t = Math.max(r.top, 0), right = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
return right <= l || b <= t ? [] : [l + 1, (l + right) / 2, right - 1].flatMap((x) => [t + 1, (t + b) / 2, b - 1].map((y) => ({ x, y }))).filter(({ x, y }) => x < innerWidth && y < innerHeight);
};
const inscribed = (e) => { const [words, boxes] = spotsOf(e); return words.filter(({ r }) => !boxes.length || boxes.some(({ r: b }) => r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom)); };
const outside = (e, at) => inscribed(e).some(({ r, owner }) => {
const { inner, shapes } = homeOf(owner), box = nudge(boxOf(r), ...at(inner)), mid = { x: (box.l + box.r) / 2, y: (box.t + box.b) / 2 };
return (box.r <= 0 || box.b <= 0 || box.l >= innerWidth || box.t >= innerHeight || rolledOut(inner, box, at)) && uncut(inner, mid, at, true) && shaped(shapes, mid, at) !== false;
});
const coveredNow = (e, part) => {
const mine = mineOf(e, part);
const covers = new Set(), hosts = new Set(), boxes = new Map();
const boxOf = (h) => { let b = boxes.get(h); if (!b) {
const r = h.getBoundingClientRect();
boxes.set(h, b = { l: r.left, t: r.top, r: r.right, b: r.bottom });
} return b; };
let by, doubt, dark = false;
for (const [i, spots] of spotsOf(e).entries())
if (!by && !doubt && !hosts.size && !dark && !(i && part === 'text' && outside(e, () => [0, 0])))
for (const { r, owner } of spots) {
const own = (h) => mine(h, owner, i === 0), blind = getComputedStyle(owner).pointerEvents === 'none';
for (const at of probes(r)) {
const all = [...pile(document, at)];
if (!blind && !all.some(own))
continue;
let maybe, over;
let left = 1;
const odd = [], veils = [], doubted = (h) => { maybe ??= h; covers.add(h); };
for (const h of all) {
if (own(h)) {
if (part === 'text' && h === owner) {
if (drawsAt(h, at))
doubted(h);
else if (h.tagName.includes('-') && mayHide(h))
odd.push(h);
}
break;
}
const hidden = hides(h, at, owner, r);
if (hidden && !blind) {
over = h;
covers.add(h);
break;
}
if (hidden !== false)
doubted(h);
else {
if (mayHide(h))
odd.push(h);
const more = blind ? 0 : veil(h, at, owner);
if (more) {
left *= 1 - more;
veils.push(h);
if (1 - left >= OPAQUE) {
over = h;
for (const v of veils)
covers.add(v);
break;
}
}
}
}
if (over) {
by ??= over;
continue;
}
const { ghosts, drawn, glows } = unseenNow();
for (const g of glows)
if (!within(e, g)) {
const more = spread(getComputedStyle(g).boxShadow), b = boxOf(g);
if (more && spans({ l: b.l - more, t: b.t - more, r: b.r + more, b: b.b + more }, at))
doubted(g);
}
if (!maybe)
for (const g of ghosts)
if (!own(g) && !within(owner, g)) {
const here = spans(boxOf(g), at), s = here ? getComputedStyle(g) : undefined;
if (s && s.visibility === 'visible' && blocks(g, s) !== false) {
if (!lit)
dark = true;
else if (s.pointerEvents === 'none')
doubted(g);
}
else if (!lit && s?.visibility === 'visible' && (washOf(s)?.[0] ?? 0) * parseFloat(s.opacity) >= 0.5)
dark = true;
else if (!lit && (here || !g.hasChildNodes()) && mayHide(g))
odd.push(g);
}
if (!maybe && !dark)
for (const d of drawn) {
const q = getComputedStyle(d.e, d.which);
if ((!lit || q.pointerEvents === 'none') && paintsAt(d.e, q, at)) {
if (!lit)
dark = true;
else
doubted(d.e);
break;
}
}
if (maybe)
doubt ??= maybe;
else if (odd.length)
for (const h of odd)
hosts.add(h);
else if (!dark)
return { covered: 'no', covers, hosts: new Set() };
}
}
if (dark)
return { covered: 'no', covers, hosts, dark };
if (hosts.size)
return { covered: 'no', covers, hosts };
return doubt ? { covered: 'unsure', by: label(doubt), covers, hosts } : by && { covered: 'yes', by: label(by), covers, hosts };
};
const coveredThere = (e, part, drift) => {
const { items, strangers } = areaNow(), covers = new Set(), hosts = new Set();
const mine = mineOf(e, part), at = shifts(drift), rafts = [];
const strange = () => new Set(strangers.filter(mayHide));
let by, doubt, corner = false, vague = false;
for (const [i, spots] of spotsOf(e).entries())
if (!by && !doubt && !hosts.size && !(i && part === 'text' && outside(e, at)))
for (const { r, owner, ink } of spots) {
const own = (h) => mine(h, owner, i === 0), house = homeOf(owner), home = ink ? house.inner : house.own, [dx, dy] = at(home), box = nudge(boxOf(r), dx, dy);
if (box.r <= 0 || box.b <= 0 || box.l >= innerWidth || box.t >= innerHeight)
continue;
const near = [];
for (const [group, all] of items) {
const [x, y] = at(group), l = box.l - x, t = box.t - y, right = box.r - x, b = box.b - y;
for (const m of all)
if (m.l < right && m.r > l && m.t < b && m.b > t)
for (const h of m.e instanceof SVGSVGElement ? [m.e, ...m.e.querySelectorAll('*')] : [m.e])
near.push({ h, m, q: m.which?.startsWith('::') ? getComputedStyle(h, m.which) : undefined, frame: m.frame ?? homeOf(m.e).own, x, y });
}
const ours = part === 'any' ? near.filter(({ h, m }) => !m.which && own(h) && h !== owner).map(({ h }) => h) : [];
const tops = near.filter(({ h, m, q }) => (q ? solid(q) !== false : m.which ? !within(e, h) : !own(h)) && (q ?? getComputedStyle(h)).visibility === 'visible' && over(h, owner, ink, q && m.which) !== false);
const points = probes(new DOMRect(r.x + dx, r.y + dy, r.width, r.height)), tilted = !upright(owner);
for (const [k, p] of points.entries()) {
if (!uncut(home, p, at) || shaped(house.shapes, p, at) === false)
continue;
let left = 1, cover, maybe;
const odd = [], veils = [], kept = ours.filter((o) => { const [x, y] = at(homeOf(o).own); return onto(o, { x: p.x - x, y: p.y - y }) !== false; });
for (const { h, m, q, frame, x, y } of tops) {
const there = { x: p.x - x, y: p.y - y };
let hidden, placed = true;
if (q) {
if (!spans(m, there))
continue;
placed = !m.loose;
hidden = !m.loose && hits(m, there) && plainly(h, q, owner) ? true : undefined;
}
else if (m.which) {
if (!hits(m, there) || hits(boxOf(h.getBoundingClientRect()), there))
continue;
}
else {
const here = h.matches(TOP) || onto(h, there);
if (here === false)
continue;
placed = here !== undefined;
const spot = new DOMRect(r.left + dx - x, r.top + dy - y, r.width, r.height);
hidden = hides(h, there, owner, spot);
if (hidden && here === undefined)
hidden = undefined;
if (hidden === false) {
if (mayHide(h))
odd.push(h);
const more = here ? veil(h, there, owner) : 0;
if (!more)
continue;
if (!uncut(frame, p, at))
continue;
left *= 1 - more;
veils.push(h);
if (1 - left < OPAQUE)
continue;
hidden = true;
for (const v of veils)
covers.add(v);
}
}
const cutters = homeOf(drawing(h) ?? h).shapes, shape = shaped(q ? cutters : cutters.filter((n) => !house.shapes.includes(n)), p, at);
if (!uncut(frame, p, at) || shape === false)
continue;
if (hidden && !shape)
hidden = undefined;
const order = over(h, owner, ink, q && m.which), sure = order && kept.every((o) => { const up = over(h, o, undefined, q && m.which); return up; });
if (order && !sure && kept.some((o) => over(h, o, undefined, q && m.which) === false))
continue;
covers.add(h);
if (mover(frame) !== mover(home))
rafts.push(nudge(boxOf(h.getBoundingClientRect()), x, y));
if (hidden && sure) {
cover = h;
break;
}
vague ||= !placed || !shape || order === undefined;
maybe ??= h;
}
if (cover)
by ??= cover;
else if (maybe)
doubt ??= maybe;
else if (tilted && k !== points.length >> 1)
corner = true;
else if (odd.length)
for (const h of odd)
hosts.add(h);
else
return { covered: 'no', covers, hosts: strange() };
}
}
if (hosts.size || (corner && !by && !doubt))
return { covered: 'no', covers, hosts: new Set([...hosts, ...strange()]) };
if (corner)
doubt ??= by;
return doubt ? { covered: 'unsure', by: label(doubt), covers, hosts: strange(), rafts, vague } : by && { covered: 'yes', by: label(by), covers, hosts, rafts };
};
const counted = (...all) => { mapped = true; try {
return coveredThere(...all);
}
finally {
mapped = false;
} };
const around = (e, q) => {
const far = (...all) => all.reduce((sum, v) => sum + Math.abs(parseFloat(v) || 0), 0), b = boxOf((boxed(e) ?? document.documentElement).getBoundingClientRect()), size = far(q.width, q.height, q.top, q.left, q.right, q.bottom, q.marginTop, q.marginBottom, q.marginLeft, q.marginRight);
return { l: b.l - size, t: b.t - size, r: b.r + size, b: b.b + size };
};
const plainly = (e, q, target) => {
let alpha = parseFloat(q.opacity);
for (let n = e; n && !within(target, n); n = outward(n)) {
const s = getComputedStyle(n);
if (s.mixBlendMode !== 'normal' || s.maskImage !== 'none' || s.filter !== 'none')
return false;
alpha *= parseFloat(s.opacity);
}
return solid(q, alpha) === true && q.mixBlendMode === 'normal' && q.maskImage === 'none' && q.filter === 'none' && q.clipPath === 'none' && q.backgroundClip === 'border-box' && [q.borderTopLeftRadius, q.borderTopRightRadius, q.borderBottomLeftRadius, q.borderBottomRightRadius].every((v) => v === '0px') && upright(e);
};
const anchorsOf = (e) => {
const words = inscribed(e), last = words.length - 1;
return last < 0 ? spotsOf(e)[1].slice(0, 1) : [...new Set([0, last, last >> 1, last >> 2, last - (last >> 2)])].map((i) => words[i]);
};
const steady = (h, target) => { for (let n = h; n && !within(target, n); n = outward(n)) {
const s = getComputedStyle(n);
if (n.matches(TOP) || (s.position === 'fixed' && !(parseInt(s.zIndex) < 0)))
return n;
} return undefined; };
const PARTS = [0.5, 0.05, 0.95, 0.25, 0.75], PLACES = PARTS.map((k) => ({ y: (b) => b.top + k * b.height }));
const besides = (edges, half, end) => [...new Set(edges.flatMap(([from, to]) => [from - half, to + half]).filter((n) => n > 0 && n < end).map(Math.round))];
const measure = (s) => { if (s === document.scrollingElement)
return [1, 0, 0, 1]; const { a, b, c, d } = turnOf(s), k = s.currentCSSZoom ?? 1; return [a * k, b * k, c * k, d * k]; };
const pushed = (s, x, y) => { const [a, b, c, d] = measure(s); return [a * x + c * y, b * x + d * y]; };
const unpushed = (s, x, y) => { const [a, b, c, d] = measure(s), size = a * d - b * c; return size ? [(d * x - c * y) / size, (a * y - b * x) / size] : [0, 0]; };
const roomOf = (s) => {
const whole = s === document.scrollingElement, back = whole ? backward(getComputedStyle(document.body ?? s), false) : backward(getComputedStyle(s));
const room = (now, all, seen, turned) => { const size = Math.max(0, all - seen); return [(turned ? -size : 0) - now, (turned ? 0 : size) - now]; };
return { whole, b: whole ? new DOMRect(0, 0, innerWidth, innerHeight) : s.getBoundingClientRect(), x: room(s.scrollLeft, s.scrollWidth, s.clientWidth, back.x), y: room(s.scrollTop, s.scrollHeight, s.clientHeight, back.y) };
};
const slide = (spot, moves, place, drift = new Map()) => {
const home = homeOf(spot.owner), frame = spot.ink ? home.inner : home.own, mid = { x: spot.r.left + spot.r.width / 2, y: spot.r.top + spot.r.height / 2 };
for (const s of moves) {
const { whole, b, x: wide, y: tall } = roomOf(s), within = (n, [from, to]) => Math.min(Math.max(n, from), to);
let rolled = [0, 0];
for (let n = 0, push = 1, last = NaN, was = [0, 0]; n < 24; n++) {
const [dx, dy] = shifts(drift)(frame), x = mid.x + dx, y = mid.y + dy;
push = Math.abs(y - last) < 0.5 ? push * 2 : 1;
last = y;
const [px, py] = unpushed(s, place.x ? x - place.x(b) : x < b.left || x > b.right ? x - (b.left + b.width / 2) : 0, (y - place.y(b, !whole)) * push);
rolled = [within(rolled[0] + px, wide), within(rolled[1] + py, tall)];
const next = pushed(s, ...rolled);
drift.set(s, next);
if (alike(was, next))
break;
was = next;
}
}
return drift;
};
const sweep = (spot, moves) => {
const home = homeOf(spot.owner), frame = spot.ink ? home.inner : home.own, y = spot.r.top + spot.r.height / 2, ports = new Set(), found = [], STEPS = 64;
for (let f = frame; f; f = f.up)
if (f.stick)
ports.add(f.stick.port?.e);
for (const s of moves)
if (ports.has(s)) {
const { b, y: [from, to] } = roomOf(s), rolled = (n) => new Map([[s, pushed(s, 0, n)]]), off = (n) => y + shifts(rolled(n))(frame)[1] - (b.top + b.height / 2), place = (i) => from + (to - from) * i / STEPS;
const seen = Array.from({ length: STEPS + 1 }, (_, i) => off(place(i))), near = seen.reduce((best, v, i) => (Math.abs(v) < Math.abs(seen[best]) ? i : best), 0), spots = [];
for (let i = 0; i < STEPS && spots.length < 4; i++)
if (seen[i] < 0 !== seen[i + 1] < 0) {
let [l, r] = [place(i), place(i + 1)];
for (let n = 0; n < 16; n++) {
const mid = (l + r) / 2;
if (off(mid) < 0 === seen[i] < 0)
l = mid;
else
r = mid;
}
spots.push(l);
}
let [l, r] = [place(Math.max(near - 1, 0)), place(Math.min(near + 1, STEPS))];
for (let n = 0; n < 24; n++) {
const p = l + (r - l) / 3, q = r - (r - l) / 3;
if (Math.abs(off(p)) < Math.abs(off(q)))
r = q;
else
l = p;
}
for (const n of [...spots, (l + r) / 2])
found.push(slide(spot, moves.filter((m) => m !== s), PLACES[0], rolled(n)));
}
return found;
};
let modal;
const renew = () => { unseen = area = modal = undefined; turns = new Map(); };
const together = (e, covers) => {
const still = () => [0, 0], spots = spotsOf(e).flat(), group = spots[0] && mover(homeOf(spots[0].owner).inner);
return covers.size > 0 && spots.every(({ r, owner, ink }) => {
const home = homeOf(owner), frame = ink ? home.inner : home.own;
return mover(frame) === group && [r.left, r.right - 0.01].every((x) => [r.top, r.bottom - 0.01].every((y) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && uncut(frame, { x, y }, still)));
}) && [...covers].every((h) => mover(homeOf(h).own) === group && !h.matches(TOP) && !DRAWN.some((which) => { const q = getComputedStyle(h, which); return floats(h, q) && (q.position === 'fixed' || (q.position === 'absolute' && mover(raised(h, false)) !== group)); }));
};
const inspected = (e, part, deep = false) => {
const now = (modal ??= document.querySelector(':modal') !== null) || inert(e) ? counted(e, part, new Map()) : coveredNow(e, part), here = now?.covered === 'unsure';
if (now && (now.covered === 'no' || (here && !deep)))
return { ...now, here, elsewhere: false };
if (now && together(e, now.covers))
return { ...now, here, elsewhere: false };
const near = afar;
let worst = now, elsewhere = false;
afar = !deep;
try {
const tried = new Set();
for (const spot of anchorsOf(e)) {
const tall = spot.r.height / 2 + 2, wide = spot.r.width / 2 + 2, moves = scrollersOf(spot.owner, !!spot.ink), places = moves.length ? [...PLACES, { y: (b) => b.top + tall }, { y: (b) => b.bottom - tall }] : PLACES.slice(0, 1);
for (let i = 0, mixed = moves.length < 2, across = false;; i++) {
if (i === places.length && !mixed) {
mixed = true;
places.push(...places.map(({ y }) => ({ y: (b, inside) => (inside ? b.top + b.height / 2 : y(b, inside)) })));
}
if (i === places.length && !across && moves.some((s) => { const { x: [from, to] } = roomOf(s); return to - from > 0.5; })) {
across = true;
const middle = PLACES[0].y, x = (b) => b.left + b.width / 2;
places.push(...PARTS.map((k) => ({ y: middle, x: (b) => b.left + k * b.width })), { y: middle, x: (b) => b.left + wide }, { y: middle, x: (b) => b.right - wide }, ...PLACES.slice(1).map(({ y }) => ({ y, x })));
}
if (i >= places.length)
break;
const drift = slide(spot, moves, places[i]), key = [...drift.values()].join();
if (tried.has(key) || (now && ![...drift.values()].some(([x, y]) => Math.abs(x) + Math.abs(y) > 0.5)))
continue;
tried.add(key);
const then = counted(e, part, drift);
if (!across) {
for (const y of besides((then?.rafts ?? []).map((b) => [b.t, b.b]), tall, innerHeight))
if (places.length < 15)
places.push({ y: () => y });
}
else
for (const x of besides((then?.rafts ?? []).map((b) => [b.l, b.r]), wide, innerWidth))
if (places.length < 40)
places.push({ y: PLACES[0].y, x: () => x });
if (then?.covered === 'no')
return { ...then, here: false, elsewhere };
if (then && now)
elsewhere ||= [...now.covers].some((h) => !then.covers.has(h)) && ![...now.covers].some((h) => then.covers.has(h) && steady(h, e));
if (then?.vague)
elsewhere = true;
if (then && (!worst || then.covered === 'unsure'))
worst = then;
}
if (worst)
break;
}
if (!worst)
for (const spot of anchorsOf(e))
for (const drift of sweep(spot, scrollersOf(spot.owner, !!spot.ink))) {
const then = counted(e, part, drift);
if (then?.covered === 'no')
return { ...then, here: false, elsewhere };
worst ??= then;
}
worst ??= tried.size ? { covered: 'unsure', unreached: true, covers: new Set(), hosts: new Set() } : undefined;
return worst && { ...worst, here, elsewhere };
}
finally {
afar = near;
}
};
const stageOf = (e, part) => {
const [words, boxes] = spotsOf(e).map((spots) => spots.map((s) => s.r).filter(inView));
const chosen = words.length && (part === 'text' || !boxes.length) ? words : boxes, cut = (n, max) => Math.min(Math.max(n, 0), max);
if (!chosen.length)
return { words: false };
const x = Math.ceil(cut(Math.min(...chosen.map((r) => r.left)) + 1, innerWidth - 1)), y = Math.ceil(cut(Math.min(...chosen.map((r) => r.top)) + 1, innerHeight - 1));
const right = Math.floor(cut(Math.max(...chosen.map((r) => r.right)) - 1, innerWidth)), bottom = Math.floor(cut(Math.max(...chosen.map((r) => r.bottom)) - 1, innerHeight));
return { words: chosen === words, at: { x: x + scrollX, y: y + scrollY, width: Math.max(1, right - x), height: Math.max(1, bottom - y) } };
};
const scrollersOf = (e, inside = false) => {
const list = [], root = document.scrollingElement ?? document.documentElement, port = portOf(), moves = (how) => how === 'auto' || how === 'scroll';
for (let n = inside ? e : outward(e); n; n = outward(n)) {
if (n === port || n === document.documentElement)
continue;
const s = getComputedStyle(n);
if ((moves(s.overflowY) && n.scrollHeight > n.clientHeight) || (moves(s.overflowX) && n.scrollWidth > n.clientWidth))
list.push(n);
}
return /hidden|clip/.test(getComputedStyle(port).overflowY) ? list : [...list, root];
};
const FORMATS = { date: '2026-12-23', time: '09:30', 'datetime-local': '2026-12-23T09:30', month: '2026-12', week: '2026-W52', color: '#1a2b3c', range: '50' };
const LONG = 100;
const FILLED = 'button, [role=button], input, img, svg, picture, video';
const full = (e) => e instanceof HTMLInputElement && e.maxLength > 0 && e.value.length >= e.maxLength;
const twin = (a, b) => a instanceof HTMLInputElement && b instanceof HTMLInputElement && a.type === b.type && !b.value && (a.maxLength === b.maxLength || (a.maxLength > 0 && b.maxLength > 0 && Math.max(a.maxLength, b.maxLength) <= 6 && /^\d+$/.test(a.value)));
const HIDE = { color: 'transparent', '-webkit-text-fill-color': 'transparent', '-webkit-text-stroke': '0', 'text-shadow': 'none', 'text-decoration': 'none', fill: 'transparent', background: '#000', transition: 'none', animation: 'none' };
let wheel, listening = false;
const takers = [];
let tints = [];
const PICTORIAL = /^([\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\p{Co}\u200d\ufe0e\ufe0f\s]|[0-9#*]\ufe0f?\u20e3)+$/u;
let covers = [];
const offered = (e) => [...e.options].filter((o) => !o.hidden && getComputedStyle(o).display !== 'none' && !o.parentElement.hidden);
const locked = (o) => o.disabled || (o.parentElement instanceof HTMLOptGroupElement && o.parentElement.disabled);
let writers = [];
const tidy = (t) => t.replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const textsIn = (content) => [...content.replace(/ \/ "(?:[^"\\]|\\.)*"$/, '').matchAll(/(counters?)\([^)]*\)|[\w-]+\((?:[^"()]|"(?:[^"\\]|\\.)*"|\([^()]*\))*\)|"((?:[^"\\]|\\.)*)"/g)]
.flatMap(([, counter, t]) => (counter ? [null] : t === undefined ? [] : [t.replace(/\\([0-9a-f]{1,6}) ?|\\(.)/gi, (_, code, c) => (code ? String.fromCodePoint(parseInt(code, 16)) : c))]));
const mayWrite = (content, want) => {
if (content === 'none' || content === 'normal' || !/"|counter/.test(content))
return false;
const all = textsIn(content);
if (!all.includes(null))
return tidy(all.join('')).toLowerCase().includes(want);
return /^\W{0,2}[\da-z.]{1,6}\W{0,2}$/.test(want) || all.some((t) => { const w = tidy(t ?? '').toLowerCase(); return w !== '' && (want.includes(w) || w.includes(want)); });
};
let brush;
const wide = (font, t) => { brush ??= new OffscreenCanvas(1, 1).getContext('2d'); if (!brush)
return NaN; brush.font = font; return brush.measureText(t).width; };
const legibly = (e, q, t) => {
let boxed = e, alpha = parseFloat(q.opacity);
while (boxed && getComputedStyle(boxed).display === 'contents')
boxed = outward(boxed);
if (!boxed?.checkVisibility() || q.display === 'none' || q.visibility !== 'visible' || parseFloat(q.fontSize) < 2 || q.maskImage !== 'none' || /opacity\(0/.test(q.filter))
return false;
if (alphaOf(q.webkitTextFillColor || q.color) < FAINT && q.textShadow === 'none' && !q.getPropertyValue('-webkit-background-clip').includes('text'))
return false;
for (let n = e; n; n = outward(n)) {
const s = getComputedStyle(n);
alpha *= parseFloat(s.opacity);
if (erased(s, n.getBoundingClientRect(), /absolute|fixed/.test(s.position)))
return false;
if (n.matches(TOP))
break;
}
return alpha >= FAINT && !/icon|symbol|glyph|awesome/i.test(q.fontFamily) && !(/^[a-z][a-z0-9_]{2,}$/.test(t) && wide(`${q.fontSize} ${q.fontFamily}`, t) < 0.55 * wide(`${q.fontSize} sans-serif`, t));
};
const pinned = (e, q) => { const { inner, shapes } = homeOf(e); return { inner: /absolute|fixed/.test(q.position) ? raised(e, q.position === 'fixed') : inner, shapes }; };
const shapeOf = (e) => { const r = e.getBoundingClientRect(); return trimmed(getComputedStyle(e), r, e instanceof HTMLElement && e.offsetWidth ? r.width / e.offsetWidth : 1); };
const reachOf = (f) => {
const { root, source, reaches } = areaNow(), known = reaches.get(f);
if (known)
return known;
const outer = f && f !== root ? reachOf(f.up) : undefined, reach = !f ? { l: 0, t: 0, r: innerWidth, b: innerHeight } : !outer ? pageBox(source) : f.cuts ? clipOf(f.e, getComputedStyle(f.e), f.e.getBoundingClientRect(), outer, source) ?? outer : outer;
reaches.set(f, reach);
return reach;
};
const linesAt = ({ text, lines }, want) => {
let t = '';
const from = [], found = new Set();
for (let i = 0; i < text.length; i++)
for (const c of /[\u200b-\u200d\u2060\ufeff]/.test(text[i]) || (/\s/.test(text[i]) && t.endsWith(' ')) ? '' : /\s/.test(text[i]) ? ' ' : text[i].toLowerCase()) {
t += c;
from.push(i);
}
for (let i = t.indexOf(want); i >= 0; i = t.indexOf(want, i + 1))
for (const l of lines)
if (l.from <= from[i + want.length - 1] && l.to > from[i])
found.add(l);
return [...found].map(({ at }) => new DOMRect(at.x, at.y, at.width, at.height));
};
const shownOf = (e, q, place, want) => {
const { inner, shapes } = pinned(e, q), own = place.box && new DOMRect(place.box.x, place.box.y, place.box.width, place.box.height);
if (own && erased(q, own, /absolute|fixed/.test(q.position)))
return undefined;
let reach = reachOf(inner);
for (const left of [...shapes.map(shapeOf), own && trimmed(q, own, 1), own && q.display !== 'inline' && { l: q.overflowX === 'visible' ? -Infinity : own.left, t: q.overflowY === 'visible' ? -Infinity : own.top, r: q.overflowX === 'visible' ? Infinity : own.right, b: q.overflowY === 'visible' ? Infinity : own.bottom }])
if (left)
reach = meet(reach, left);
const seen = linesAt(place, want).filter((r) => r.width >= 1 && r.height >= 1 && !missed(r, reach));
if (!seen.length)
return undefined;
const x = Math.min(...seen.map((r) => r.left)), y = Math.min(...seen.map((r) => r.top));
return { x, y, width: Math.max(...seen.map((r) => r.right)) - x, height: Math.max(...seen.map((r) => r.bottom)) - y };
};
const agent = {
read,
waitForChange: (since, timeoutMs) => new Promise((resolve) => {
if (revision !== since)
return resolve(true);
const before = silent();
let over = false;
const finish = (changed) => { if (over)
return; over = true; clearTimeout(limit); resolve(changed); };
const limit = setTimeout(() => finish(false), timeoutMs);
wake.push(() => finish(true));
const tick = () => {
if (over)
return;
if (moving() || silent() !== before)
return finish(true);
requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
}),
lineAt: (id, line) => {
const target = byId.get(id)?.deref(), want = squash(line);
if (!target || !want)
return undefined;
const texts = document.createTreeWalker(target, NodeFilter.SHOW_TEXT), g = document.createRange();
for (let n = texts.nextNode(); n; n = texts.nextNode()) {
const all = n.nodeValue;
for (const [from, to] of [[0, all.length], ...[...all.matchAll(/[^\n]+/g)].map((m) => [m.index, m.index + m[0].length])]) {
if (squash(all.slice(from, to)) !== want)
continue;
g.setStart(n, from);
g.setEnd(n, to);
const r = [...g.getClientRects()].find((q) => q.width > 0 && q.height > 0);
if (r)
return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
}
return undefined;
},
aim: (id, at, exact) => {
const target = byId.get(id)?.deref();
if (!target?.isConnected)
return { kind: 'blocked', cause: 'gone' };
const boxes = [...target.getClientRects()], none = !boxes.some((b) => b.width > 0 && b.height > 0);
const lines = (none ? inkOf(target) : boxes).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }));
const spot = [at, ...(exact || !(none || lines.length > 1) ? [] : lines)].find((p) => { const hit = hitAt(p); return hit && belongs(hit, target); });
if (!spot) {
const hit = hitAt(at);
return hit ? { kind: 'blocked', by: label(hit) } : { kind: 'blocked', cause: 'nothingThere' };
}
armed = { target, at: spot };
return { kind: 'yes', at: spot, faint: faint(target) && !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) };
},
offers: (id, open) => {
const e = byId.get(id)?.deref();
if (!(e instanceof HTMLSelectElement))
return undefined;
if (open)
e.focus({ preventScroll: true });
return offered(e).map((o) => ({ label: squash(o.label), group: o.parentElement instanceof HTMLOptGroupElement ? squash(o.parentElement.label) : undefined, off: locked(o) || undefined, chosen: o.selected || undefined }));
},
choose: (id, at, index, words) => {
const e = byId.get(id)?.deref(), hit = hitAt(at);
if (!(e instanceof HTMLSelectElement) || !e.isConnected)
return { kind: 'blocked', cause: 'gone' };
if (!hit)
return { kind: 'blocked', cause: 'nothingThere' };
if (!belongs(hit, e))
return { kind: 'blocked', by: label(hit) };
const o = offered(e)[index];
if (!o || squash(o.label) !== words || locked(o) || e.matches(':disabled'))
return { kind: 'blocked', cause: 'changed' };
if (e.multiple)
o.selected = true;
else
e.selectedIndex = o.index;
e.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
e.dispatchEvent(new Event('change', { bubbles: true }));
return { kind: 'yes' };
},
hears: (listenersOf, id, at) => {
const load = performance.getEntriesByType('navigation')[0]?.loadEventEnd, calm = load ? performance.now() - Math.max(load, ran) : 0, where = { page: `${location.origin}${location.pathname}?${[...new Set(new URLSearchParams(location.search).keys())].sort().join('&')}`, visit: `${epoch}` };
const target = byId.get(id)?.deref(), hit = hitAt(at), from = target && within(hit, target) ? hit : target;
if (!from)
return { by: 'maybe', calm, ...where };
const sends = (e) => e.matches('button, input') && /^(submit|image)$/.test(e.type) && !!e.form;
const listens = (n, submit = false) => Object.entries(listenersOf(n)).some(([type, all]) => (/^(click|dblclick|auxclick|contextmenu|mouse(down|up)|pointer(down|up)|touch(start|end)|focus(in)?)$/.test(type) || (submit && type === 'submit')) && all.some((l) => l.listener !== guard && l.listener !== felt));
const address = (to) => !/^(#|javascript:\s*(void\b.*|;)?)?$/i.test((to ?? '').trim());
const works = (e) => {
if (e.matches('a, area'))
return (!pressed || alone(e, pressed)) && address(e.getAttribute('href') ?? e.getAttribute('xlink:href'));
if (sends(e))
return e.matches('[formaction], [formmethod]') || listens(e.form, true) || (e.form.method === 'get' ? address(e.form.getAttribute('action')) : !/^\s*javascript:/i.test(e.form.getAttribute('action') ?? ''));
return e.matches('input:not([type=button]), select, textarea, summary, label, option, video[controls], audio[controls], [type=reset], [popovertarget], [commandfor], [contenteditable]');
};
let looks = getComputedStyle(from).cursor === 'pointer', submits = false;
let pressed;
const alone = (link, button) => link.textContent.trim() === button.textContent.trim() && link.querySelectorAll(FILLED).length === button.querySelectorAll(FILLED).length + 1;
let own = false;
const mark = (e, name) => Object.keys(e).find((k) => k.startsWith(name));
const dry = (box) => {
if (!mark(box, '__reactContainer$'))
return false;
let e = from, inner = null;
for (; e && e !== box && !mark(e, '__reactFiber$'); e = outward(e))
inner = e;
if (!e || e === box)
return true;
let depth = 0;
for (let n = inner?.previousSibling; n; n = n.previousSibling)
if (n instanceof Comment) {
if (/^\/[$&]$/.test(n.data))
depth++;
else if (/^(\$[?!~]?|&)$/.test(n.data) && --depth < 0)
return true;
}
return false;
};
const roots = new Set();
for (let e = from; e && e !== document.body && e !== document.documentElement; e = outward(e)) {
const root = e.getRootNode();
if (root instanceof ShadowRoot && !roots.has(root)) {
roots.add(root);
if (listens(root))
return { by: 'yes', calm, ...where };
}
if (works(e))
return { by: 'yes', calm, ...where };
if (listens(e)) {
if (looks && e !== from && dry(e))
return { by: 'no', calm: 0, ...where, ...(own && { own }) };
const meant = e === from || !pressed || e.matches('button, a, [role=button]') || !!mark(from, '__reactFiber$');
return { by: meant ? 'yes' : 'maybe', calm, ...where, ...(!meant && !mark(e, '__reactContainer$') && { outer: true }) };
}
own ||= (sends(e) && e.form.method === 'get' && !/^\s*javascript:/i.test(e.form.getAttribute('action') ?? '')) || (e.matches('a, area') && address(e.getAttribute('href')));
if (e.matches('button, [role=button], input[type=button]'))
pressed ??= e;
looks ||= e.matches('button, a, [role=button], [role=link], [role=tab], [role^=menuitem], [role=option], [role=switch], [role=checkbox], [role=radio], input');
submits ||= sends(e);
}
const page = [document.body, document.documentElement, document, window].filter((n) => n && listens(n, submits));
if (looks && page.some((n) => n instanceof Node && dry(n)))
return { by: 'no', calm: 0, ...where, ...(own && { own }) };
const taken = !!mark(from, '__reactFiber$') || page.some((n) => n instanceof Node && mark(n, '__reactContainer$'));
return { by: !looks || page.length ? 'maybe' : 'no', calm, ...where, ...(own && { own }), ...(looks && page.length && !taken && { outer: true }) };
},
appears: async (id, timeoutMs) => {
const e = byId.get(id)?.deref(), until = performance.now() + timeoutMs;
while (e?.isConnected && faint(e) && performance.now() < until)
await frame();
return !!e?.isConnected && !faint(e);
},
verdict: () => new Promise((resolve) => { if (!armed)
resolve({ kind: 'unknown', cause: 'leftPage' });
else if (armed.seen)
resolve(armed.seen);
else
armed.tell = resolve; }),
release: () => {
const over = armed && !armed.seen && hitAt(armed.at);
if (over && over.tagName === 'IFRAME' && !belongs(over, armed.target))
decide({ kind: 'blocked', by: label(over) });
decide({ kind: 'unknown', cause: 'unheard' });
armed = undefined;
},
inspect: (ids, part, again) => {
renew();
wanted.clear();
if (!again) {
cleared = new WeakSet();
files.clear();
}
const nodes = ids.map((id) => byId.get(id)?.deref()).map((e) => (e?.isConnected ? e : undefined));
const found = nodes.map(() => ({})), asleep = nodes.map((e) => lazy && e !== undefined && unborn(e));
const look = (chosen) => {
const free = nodes.map((e, i) => e && chosen(i) && (!spotsOf(e).flat().some(({ r }) => inView(r)) || ![e, ...spotsOf(e)[0].map((s) => s.owner)].some((x) => getComputedStyle(x).pointerEvents === 'none')));
for (const [i, e] of nodes.entries())
if (e && free[i])
found[i] = { r: inspected(e, part) };
const dark = nodes.map((e, i) => e && chosen(i) && (!free[i] || found[i].r?.dark));
if (dark.some(Boolean))
inLight(() => nodes.forEach((e, i) => { if (e && dark[i])
found[i] = { r: inspected(e, part) }; }));
};
if (asleep.includes(false))
look((i) => !asleep[i]);
if (asleep.includes(true)) {
renew();
afar = true;
try {
opened(() => look((i) => asleep[i]));
}
finally {
afar = false;
}
renew();
}
const several = found.filter((f) => f.r?.covered === 'unsure').length > 1;
suspected = [...new Set(found.flatMap((f) => [...f.r?.hosts ?? []]).concat(several ? areaNow().strangers.filter(mayHide) : []))];
return { hosts: suspected.length, list: nodes.map((e, i) => {
const r = found[i].r, unsure = r?.covered === 'unsure', here = unsure && r.here && !asleep[i];
return { covered: r?.covered ?? 'no', by: r?.by, unreached: r?.unreached, at: e && here ? stageOf(e, part).at : undefined, far: unsure && !here ? true : undefined };
}) };
},
haze: hazeNow,
settle: (shots, part) => {
renew();
const nodes = shots.map(({ id }) => byId.get(id)?.deref()).map((e) => (e?.isConnected ? e : undefined));
const hosts = new Set(), list = inLight(() => nodes.map((e, i) => {
if (!e)
return { covered: 'no' };
const { at } = stageOf(e, part), shot = shots[i].at, r = inspected(e, part, true);
for (const h of r?.hosts ?? [])
hosts.add(h);
if (!at || Math.abs(at.x - shot.x) + Math.abs(at.y - shot.y) > 1)
return { covered: 'unsure', by: r?.by, moving: true };
const covered = r?.covered === 'unsure' && !r.elsewhere ? 'yes' : r?.covered ?? 'no';
return { covered, by: r?.by, far: covered === 'unsure' || undefined };
}));
suspected = [...hosts];
return { hosts: suspected.length, list };
},
pictures: () => [...wanted],
learn: async (url, base64) => {
let seen = [0, 1];
try {
const raw = atob(base64);
let image;
if (raw.startsWith('\xff\xd8'))
seen = [1, 1];
else if (url.startsWith('data:image/svg')) {
if (!/%3canimate|%3cset|<animate|<set|keyframes/i.test(url) && !/<animate|<set|keyframes/i.test(raw)) {
image = document.createElement('img');
image.src = url;
await image.decode();
}
}
else if (!/ANIM|acTL/.test(raw) && !(raw.startsWith('GIF') && raw.split('\x21\xf9\x04').length > 2))
image = await createImageBitmap(new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))]));
const small = image && image.width * image.height <= 4e6 ? new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true }) : undefined;
if (image && small) {
small.drawImage(image, 0, 0);
const { data } = small.getImageData(0, 0, image.width, image.height);
let low = 255, high = 0;
for (let i = 3; i < data.length; i += 4) {
low = Math.min(low, data[i]);
high = Math.max(high, data[i]);
}
seen = [low / 255, high / 255];
}
}
catch { }
files.set(url, seen);
},
suspects: () => suspected,
seal: (root) => { if (root)
sealed.set(root.host, root);
else
for (const e of suspected)
cleared.add(e); },
slotted: () => {
const named = /<slot>/i;
let count = slotsNow();
for (const root of [document, ...shades.flatMap((s) => s.deref() ?? []).filter((r) => r.isConnected)]) {
for (const words = document.createTreeWalker(root === document ? document.documentElement : root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION | NodeFilter.SHOW_COMMENT); words.nextNode();)
if (named.test(words.currentNode.nodeValue))
count++;
for (const e of root.querySelectorAll('*'))
if (e.localName !== 'slot')
for (let i = 0; i < e.attributes.length; i++)
if (named.test(e.attributes[i].value)) {
count++;
break;
}
}
return count;
},
unseal: (found) => {
let news = false;
for (const root of new Set(found.map((n) => n.getRootNode())))
if (root instanceof ShadowRoot) {
if (root.mode === 'closed' && !sealed.has(root.host)) {
sealed.set(root.host, root);
news = true;
}
watch(root);
}
return news;
},
tint: async (ids, part) => {
const nodes = ids.map((id) => byId.get(id)?.deref()), worded = [];
if (nodes.some((e) => !e?.isConnected))
return false;
if (part === '::before' || part === '::after') {
for (const e of nodes) {
const q = getComputedStyle(e, part), was = q.webkitTextFillColor, far = PICTORIAL.test(textsIn(q.content).join('')) ? 'transparent' : farFrom(was);
const change = (to) => { const a = e.animate(to, { duration: 1_000, fill: 'both', pseudoElement: part }); a.pause(); tints.push(() => a.cancel()); };
change({ color: [far, far] });
if (q.webkitTextFillColor === was)
change({ opacity: [0, 0], clipPath: ['inset(100%)', 'inset(100%)'] });
if (q.webkitTextFillColor === was && q.opacity !== '0')
return false;
}
await frame();
return true;
}
for (const e of nodes)
if (stageOf(e, part).words)
worded.push(e);
else
for (const x of [e, ...labelsOf(e)]) {
const a = x.animate({ opacity: [0, 0], clipPath: ['inset(100%)', 'inset(100%)'] }, { duration: 1_000, fill: 'both' });
a.pause();
tints.push(() => a.cancel());
}
if (worded.length) {
const marks = new Map(), roots = new Set(), sheet = new CSSStyleSheet(), picked = getSelection();
for (const e of worded)
for (let walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), n = walker.nextNode(); n; n = walker.nextNode()) {
const g = new Range(), owner = n.parentElement ?? e;
g.selectNodeContents(n);
const css = owner instanceof SVGElement || (picked && !picked.isCollapsed && picked.containsNode(n, true)) ? 'background-color:#0f0'
: PICTORIAL.test(n.nodeValue ?? '') ? 'color:transparent;-webkit-text-fill-color:transparent'
: ((far) => `color:${far};-webkit-text-fill-color:${far}`)(farFrom(getComputedStyle(owner).webkitTextFillColor));
if (!marks.has(css)) {
const mark = new Highlight();
mark.priority = 1e6;
marks.set(css, mark);
}
marks.get(css).add(g);
roots.add(n.getRootNode());
}
const names = [...marks].map(([css, mark], i) => ({ name: `${key}-${i}`, css, mark }));
sheet.replaceSync(names.map(({ name, css }) => `::highlight(${name}){${css}}`).join(''));
for (const root of roots)
root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
for (const { name, mark } of names)
CSS.highlights.set(name, mark);
tints.push(() => { for (const { name } of names)
CSS.highlights.delete(name); for (const root of roots)
root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== sheet); });
}
await frame();
return true;
},
untint: () => { for (const undo of tints.splice(0))
undo(); },
written: (words) => {
const want = tidy(words).toLowerCase();
writers = [];
const all = (root) => {
for (const e of root.querySelectorAll('*')) {
if (!/^(TEXTAREA|SELECT|IMG|VIDEO|AUDIO|CANVAS|IFRAME|EMBED|OBJECT|BR|WBR|SCRIPT|STYLE)$/.test(e.tagName) && !e.matches('input:not([type=checkbox], [type=radio])') && DRAWN.some((which) => mayWrite(getComputedStyle(e, which).content, want)))
writers.push(e);
const shade = rootOf(e);
if (shade)
all(shade);
}
};
if (want)
all(document);
return writers.length;
},
writers: () => writers,
drawn: (words, places, last) => {
renew();
const want = tidy(words).toLowerCase(), found = [];
for (const [i, e] of writers.entries())
for (const [k, which] of DRAWN.entries()) {
const q = getComputedStyle(e, which), place = places[2 * i + k], r = e.getBoundingClientRect();
if (!mayWrite(q.content, want))
continue;
const source = tidy(textsIn(q.content).join('')), text = tidy(place?.text ?? source);
if (!text.toLowerCase().includes(want) || !legibly(e, q, text))
continue;
if (!last && (place ? place.host && Math.abs(place.host.x - r.x) + Math.abs(place.host.y - r.y) > 1 : !unborn(e)))
return null;
const at = place ? shownOf(e, q, place, want) : undefined, floating = /absolute|fixed/.test(q.position), own = [...e.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.nodeValue));
if (place && !at)
continue;
found.push({ host: idOf(e), text, ...(source !== text && source.toLowerCase() === text.toLowerCase() && { written: source }), before: which === '::before', as: own && !floating ? 'beside' : own || e.firstElementChild || rootOf(e) ? 'inside' : 'bare', at });
}
return found;
},
onScreen: ({ host, before, at }) => {
renew();
const e = byId.get(host)?.deref();
if (!e?.isConnected || !at)
return null;
const { inner, shapes } = pinned(e, getComputedStyle(e, before ? '::before' : '::after'));
let box = meet({ l: at.x, t: at.y, r: at.x + at.width, b: at.y + at.height }, { l: 0, t: 0, r: innerWidth, b: innerHeight });
for (let f = inner; f; f = f.up)
if (f.cuts) {
const s = getComputedStyle(f.e), b = innerOf(f.e), all = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), across = all || s.overflowX !== 'visible', down = all || s.overflowY !== 'visible';
box = meet(box, { l: across ? b.l : -Infinity, t: down ? b.t : -Infinity, r: across ? b.r : Infinity, b: down ? b.b : Infinity });
}
for (const left of shapes.map(shapeOf))
if (left)
box = meet(box, left);
const l = Math.ceil(box.l + 1), t = Math.ceil(box.t + 1), width = Math.floor(box.r - 1) - l, height = Math.floor(box.b - 1) - t;
return width < 1 || height < 1 ? null : { x: l + scrollX, y: t + scrollY, width, height };
},
above: (host, at) => {
const e = byId.get(host)?.deref() ?? null, [hit] = inLight(() => pile(document, { x: at.x - scrollX + at.width / 2, y: at.y - scrollY + at.height / 2 }));
return hit && !within(e, hit) ? label(hit) : null;
},
rolls: () => {
if (!listening) {
listening = true;
addEventListener('wheel', (e) => { if (e.isTrusted)
wheel = { e, path: e.composedPath() }; }, { capture: true, passive: true });
}
const port = portOf(), root = scrollersOf(document.documentElement)[0], boxes = root ? [root] : [];
const walk = (e) => { if (e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e !== port && e !== root && !e.matches('textarea, select') && /auto|scroll/.test(getComputedStyle(e).overflowY))
boxes.push(e); for (const c of e.children)
walk(c); for (const c of rootOf(e)?.children ?? [])
walk(c); };
walk(document.documentElement);
const spare = new Map(boxes.map((e) => { const { y: [from, to] } = roomOf(e); return [e, { up: -from, down: to }]; }));
const moves = (at, way) => {
const hit = hitAt(at);
if (!hit || /^(IFRAME|EMBED|OBJECT)$/.test(hit.tagName) || (hit === deepFocus() && hit.matches('input[type=number]')))
return undefined;
for (let e = hit; e; e = getComputedStyle(e).position === 'fixed' ? null : outward(e))
if (e !== root && (spare.get(e)?.[way] ?? 0) > 0.5)
return e;
return root && spare.get(root)[way] > 0.5 ? root : undefined;
};
const SPOTS = [0.5, 0.25, 0.75, 0.05, 0.95];
const near = (p) => Math.max(0, ...takers.map((path) => { for (let e = hitAt(p); e; e = outward(e)) {
const i = path.indexOf(e);
if (i >= 0)
return i ? path.length - i : Infinity;
} return 0; }));
return boxes.flatMap((e) => {
const b = e === root ? new DOMRect(0, 0, innerWidth, innerHeight) : e.getBoundingClientRect(), x = Math.max(b.left, 0), y = Math.max(b.top, 0), width = Math.min(b.right, innerWidth) - x, height = Math.min(b.bottom, innerHeight) - y, { up, down } = spare.get(e);
if (width < 20 || height < 20 || up + down < 1)
return [];
const spots = SPOTS.flatMap((v) => SPOTS.map((h) => ({ x: x + width * h, y: y + height * v }))), at = (way) => (takers.length ? spots.map((p) => [p, near(p)]).filter(([, n]) => n < Infinity).sort((a, b) => a[1] - b[1]).map(([p]) => p) : spots).find((p) => moves(p, way) === e);
const reach = { up: up > 0.5 ? at('up') : undefined, down: down > 0.5 ? at('down') : undefined };
return reach.up || reach.down ? [{ id: idOf(e), box: { x, y, width, height }, up, down, at: reach }] : [];
}).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
},
swallowed: () => {
const taken = wheel;
wheel = undefined;
if (!taken?.e.defaultPrevented)
return undefined;
takers.push(taken.path);
const all = taken.path.filter((e) => e instanceof Element), named = all.find((e) => e.id || e.classList[0]) ?? all[0];
return named && `<${named.tagName.toLowerCase()}${named.id ? ` id="${named.id}"` : ''}${named.classList[0] ? ` class="${named.classList[0]}"` : ''}>`;
},
reveal: (id) => byId.get(id)?.deref()?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }),
write: async (id, text) => {
const e = byId.get(id)?.deref(), focus = deepFocus();
if (!e?.isConnected)
return { kind: 'blocked', cause: 'gone' };
if (e.matches(':disabled') || e.readOnly)
return { kind: 'blocked', cause: 'locked' };
if (focus !== e)
return { kind: 'blocked', cause: 'elsewhere', what: focus ? label(focus) : undefined };
if (e instanceof HTMLInputElement && FORMATS[e.type]) {
const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, before = e.value;
set.call(e, text);
if (e.value !== text) {
set.call(e, before);
return { kind: 'refused', cause: 'format', what: FORMATS[e.type] };
}
for (const t of ['input', 'change'])
e.dispatchEvent(new Event(t, { bubbles: true, composed: true }));
return { kind: 'yes' };
}
if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement)
e.select();
else
getSelection()?.selectAllChildren(e);
if (!text) {
document.execCommand('delete');
return { kind: 'yes' };
}
const chars = [...text], first = chars.length > LONG ? [chars.slice(0, -1).join(''), chars.at(-1)] : chars, used = [e], value = () => used.map((u) => u.value).join('');
let held = '', left = [];
const tags = [];
for (const [i, c] of first.entries()) {
let to = used.at(-1);
if (i && full(to)) {
for (let n = 0; n < 10 && deepFocus() === to; n++)
await frame();
const next = deepFocus();
if (next && next !== to && twin(to, next))
used.push(to = next);
}
const now = deepFocus();
if (now !== to)
return { kind: 'blocked', cause: 'wandered', what: now ? label(now) : undefined };
const key = (type) => to.dispatchEvent(new KeyboardEvent(type, { key: c, keyCode: /^[a-z0-9]$/i.test(c) ? c.toUpperCase().charCodeAt(0) : 229, bubbles: true, cancelable: true, composed: true }));
const keyed = [...c].length === 1 && c !== '\n';
held = value();
if (!keyed || key('keydown'))
document.execCommand('insertText', false, c);
if (keyed)
key('keyup');
await null;
if (/^[\s,;]$/.test(c) && held && !value() && compareTyped(left.join(''), held) !== 'lost') {
tags.push(held.trim());
left = [];
}
else
left.push(c);
}
if (!(e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement))
return { kind: 'yes' };
const got = value(), one = used.length === 1 && e.type !== 'password' && { has: got }, before = left.join('').slice(0, -chars.at(-1).length);
let how = compareTyped(left.join(''), got);
if (how === 'same' && tags.length)
return { kind: 'yes', got, taken: tags, ...one };
if (how === 'same')
return { kind: 'yes', ...one };
if (!got && before && compareTyped(before, held) !== 'lost')
how = 'changed';
return { kind: 'yes', got: e.type === 'password' ? '•'.repeat([...got].length) : got, lost: how === 'lost', ...one };
},
cover: (ids) => {
const add = (e) => {
const h = e;
if (h.style) {
covers.push({ e: h, before: h.getAttribute('style') });
for (const [k, v] of Object.entries(HIDE))
h.style.setProperty(k, v, 'important');
if (/^(IFRAME|CANVAS)$/.test(e.tagName))
h.style.setProperty('filter', 'brightness(0)', 'important');
}
for (const c of children(e))
add(c);
};
for (const id of ids) {
const e = byId.get(id)?.deref();
if (e)
add(e);
}
return agent.covered();
},
covered: () => covers.every(({ e }) => !e.isConnected || getComputedStyle(e).webkitTextFillColor === 'rgba(0, 0, 0, 0)'),
uncover: () => {
const restore = () => { for (const { e, before } of covers)
if (before === null)
e.removeAttribute('style');
else
e.setAttribute('style', before); };
covers.reverse();
restore();
for (const { e } of covers)
e.style.setProperty('transition', 'none', 'important');
for (const { e } of covers)
getComputedStyle(e).color;
restore();
covers = [];
},
};
w[key] = agent;
}

},
(module, exports, require) => {
Object.defineProperty(exports, "__esModule", { value: true });
exports.installTimers = installTimers;
function installTimers(key) {
const w = window, state = { streams: 0, ask }, jobs = new Set(), waiting = new Map(), shadows = [], sounds = new Set();
let all = [], running, drawings = new Set(), drawing, moved = 0;
Object.defineProperty(w, key, { value: state });
const wrap = (f, run) => new Proxy(f, { apply: (_t, _this, args) => run(args) });
const open = new Map(), log = (list) => { list.push(Date.now()); if (list.length > 2_000)
list.splice(0, 1_000); };
const after = (leave) => { let hops = 0; const next = () => { if (++hops < 20)
queueMicrotask(next);
else
leave(); }; queueMicrotask(next); };
const timer = (ms) => {
const t = { first: Date.now(), at: Date.now(), ms: Math.max(0, +ms || 0), fires: [] };
t.root = running?.root ?? t;
all.push(t);
if (all.length > 4_000)
all = all.filter((o) => !o.over || o.at > Date.now() - 60_000);
return t;
};
const add = (f, repeats) => (args) => {
const t = timer(args[1]), run = args[0];
const fired = () => { if (!repeats) {
t.over = true;
open.delete(id);
}
else
t.at = Date.now(); log(t.root.fires); };
const id = Reflect.apply(f, w, [typeof run !== 'function' ? run : function (...a) {
fired();
const mine = running = t;
try {
return Reflect.apply(run, this, a);
}
finally {
after(() => { if (running === mine)
running = undefined; });
}
}, ...args.slice(1)]);
if (typeof run !== 'function' && !repeats)
Reflect.apply(set, w, [fired, args[1]]);
open.set(id, t);
return id;
};
const HMR = /\bvite-(hmr|ping)\b|\/webpack-hmr\b/;
const set = w.setTimeout, frame = w.requestAnimationFrame, unframe = w.cancelAnimationFrame;
w.setTimeout = wrap(set, add(set, false));
w.setInterval = wrap(w.setInterval, add(w.setInterval, true));
for (const n of ['clearTimeout', 'clearInterval']) {
const f = w[n];
w[n] = wrap(f, (args) => { const t = open.get(+args[0]); if (t) {
t.over = true;
open.delete(+args[0]);
} return Reflect.apply(f, w, args); });
}
w.requestAnimationFrame = wrap(frame, (args) => {
const run = args[0];
if (typeof run !== 'function')
return Reflect.apply(frame, w, args);
const d = drawing ?? { first: running?.root.first ?? Date.now(), last: 0, open: 0 };
d.open++;
if (drawings.add(d).size > 1_000)
drawings = new Set([...drawings].filter((o) => o.open || o.last > Date.now() - 60_000));
const id = Reflect.apply(frame, w, [function (...a) {
waiting.delete(id);
d.open--;
d.last = Date.now();
drawing = d;
try {
return Reflect.apply(run, this, a);
}
finally {
after(() => { if (drawing === d)
drawing = undefined; });
}
}]);
waiting.set(id, d);
return id;
});
w.cancelAnimationFrame = wrap(unframe, (args) => { const d = waiting.get(+args[0]); if (d) {
d.open--;
waiting.delete(+args[0]);
} return Reflect.apply(unframe, w, args); });
for (const n of ['WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'WebTransport', 'RTCPeerConnection', 'MediaRecorder'])
if (w[n])
w[n] = new Proxy(w[n], { construct(t, args, nt) { if (!HMR.test(args.slice(0, 2).join(' ')))
state.streams++; return Reflect.construct(t, args, nt); } });
const job = () => { const j = { at: Date.now() }; jobs.add(j); return () => { Reflect.apply(set, w, [() => jobs.delete(j), 100]); }; };
const change = (o, names, run) => { for (const n of names)
if (typeof o?.[n] === 'function')
o[n] = new Proxy(o[n], { apply: run }); };
const follow = (p, end) => p.then((v) => { end(); return v; }, (e) => { end(); throw e; });
const works = (f, self, args) => { const end = job(); return follow(Reflect.apply(f, self, args), end); };
change(w.SubtleCrypto?.prototype, ['deriveBits', 'deriveKey', 'encrypt', 'decrypt', 'sign', 'digest', 'generateKey'], works);
change(w.HTMLImageElement?.prototype, ['decode'], works);
change(w.Blob?.prototype, ['arrayBuffer', 'bytes', 'text'], works);
change(w.Cache?.prototype, ['add', 'addAll', 'put', 'match', 'matchAll', 'delete'], works);
change(w.LockManager?.prototype, ['request'], works);
change(w.OffscreenCanvas?.prototype, ['convertToBlob'], works);
change(w.OfflineAudioContext?.prototype, ['startRendering'], works);
change(w.WebAssembly, ['compile', 'instantiate', 'compileStreaming', 'instantiateStreaming'], works);
change(w, ['createImageBitmap'], works);
change(w.HTMLCanvasElement?.prototype, ['toBlob'], (f, self, [run, ...rest]) => {
if (typeof run !== 'function')
return Reflect.apply(f, self, [run, ...rest]);
const end = job();
return Reflect.apply(f, self, [(...a) => { end(); return run(...a); }, ...rest]);
});
const ends = (o, names) => { const end = job(); for (const n of names)
o.addEventListener(n, end, { once: true }); };
change(w.FileReader?.prototype, ['readAsArrayBuffer', 'readAsBinaryString', 'readAsDataURL', 'readAsText'], (f, self, args) => { Reflect.apply(f, self, args); ends(self, ['loadend']); });
change(w.IDBDatabase?.prototype, ['transaction'], (f, self, args) => { const t = Reflect.apply(f, self, args); ends(t, ['complete', 'abort']); return t; });
change(w.IDBFactory?.prototype, ['open', 'deleteDatabase'], (f, self, args) => { const r = Reflect.apply(f, self, args); ends(r, ['success', 'error']); return r; });
change(w.Geolocation?.prototype, ['getCurrentPosition'], (f, self, [found, failed, ...rest]) => {
if (typeof found !== 'function')
return Reflect.apply(f, self, [found, failed, ...rest]);
const end = job(), then = (run) => (...a) => { end(); if (typeof run === 'function')
run(...a); };
return Reflect.apply(f, self, [then(found), then(failed), ...rest]);
});
change(w.ServiceWorker?.prototype, ['postMessage'], (f, self, args) => { job(); return Reflect.apply(f, self, args); });
change(w.Scheduler?.prototype, ['postTask'], (f, self, args) => { const t = timer(args[1]?.delay); return follow(Reflect.apply(f, self, args), () => { t.over = true; log(t.root.fires); }); });
change(w.HTMLMediaElement?.prototype, ['play'], (f, self, args) => { sounds.add(self); return Reflect.apply(f, self, args); });
change(w.BaseAudioContext?.prototype, ['decodeAudioData'], works);
change(w.AbortSignal, ['timeout'], (f, self, args) => { const t = timer(args[0]), s = Reflect.apply(f, self, args); s.addEventListener('abort', () => { t.over = true; log(t.root.fires); }); return s; });
change(w.Element.prototype, ['attachShadow'], (f, self, args) => { const root = Reflect.apply(f, self, args); shadows.push(new WeakRef(root)); return root; });
function ask(since, heard) {
const old = (t) => t.root.first < since, now = Date.now();
const live = all.filter((t) => !t.over), left = live.filter((t) => !(old(t) && t.root.fires.some((at) => at > heard)));
const moving = [document, ...shadows.map((r) => r.deref())].flatMap((r) => r?.getAnimations() ?? []).filter((a) => a.playState === 'running').flatMap((a) => {
const t = a.effect?.getComputedTiming(), spent = Number(t?.localTime) || 0, end = Number(t?.endTime);
return Number.isFinite(end) ? [now + Math.max(0, end - spent)] : end === Infinity && now - spent >= since - 50 ? [Infinity] : [];
});
if (moving.length)
moved = now;
const playing = [...sounds].flatMap((m) => m.ended ? (sounds.delete(m), []) : m.paused || m.loop ? [] : [Number.isFinite(m.duration) ? now + (m.duration - m.currentTime) * 1_000 / (m.playbackRate || 1) : Infinity]);
const roots = [...new Set(all.map((t) => t.root))], fired = roots.flatMap((r) => r.first < since ? r.fires.filter((at) => at > heard).slice(0, 1) : r.fires.slice(-1));
const drawn = [...drawings].filter((d) => d.first >= since).map((d) => d.open ? now : d.last);
return { due: [...left.map((t) => t.at + t.ms), ...moving, ...playing, ...(now < moved + 100 ? [moved + 100] : [])], last: Math.max(0, ...fired, ...drawn), streams: state.streams, jobs: [...jobs].filter((j) => j.at >= since).length, loops: live.length - left.length + [...drawings].filter((d) => d.first < since && d.open > 0).length };
}
}

}], had = [];
const require = (n) => { if (!had[n]) { had[n] = { exports: {} }; parts[n](had[n], had[n].exports, require); } return had[n].exports; };
require(0);
})();
