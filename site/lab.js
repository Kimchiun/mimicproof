// The bench on the first page: people break the example shop, and the engine of MimicProof tests it right here.
// The engine is live/engine.js and the shop is live/shop.html, both made by tools/live.ts. There are no words in this file; they are in index.html and words/.
window.MIMICPROOF_LAB = ({ say, plain, safe, lang, field, hush }) => {
  const lab = document.querySelector('.lab'), $ = (s) => lab.querySelector(s), $$ = (s) => [...lab.querySelectorAll(s)], root = document.documentElement;
  if (!root.classList.contains('live')) return;
  const frame = $('iframe'), halo = $('.halo'), hand = $('.hand'), spots = $('.spots'), start = $('#run'), test = $('#test'), paint = $('.paint'), answer = $('#answer'), reason = $('#reason'), hint = $('#hint');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ENV = { SHOP_PASSWORD: 'shop-pass-1' }, SLOW = 1600, WAITS = 3000, first = test.value, ready = answer.textContent;

  /* ---- The shop, and what people have done to it ---- */
  let rules = [], bug = '', slow = false, moved = false, tool = '', running, engine;
  const BANANA = ['banana', 'Banana', 4.5, 'Organic, bunch of 4', 'Tropical', 'Ecuador'];
  const screens = [['#email', (w) => w.login()], ['.shelf', (w) => w.list()], ['#product_name', (w) => w.detail(BANANA)], ['#recipient', (w) => w.order(BANANA)], ['#done', (w) => w.done(BANANA, 'Alex Kim', '1 Main Street', true)]], tabs = $$('.screens button');
  const doc = () => frame.contentDocument, where = () => screens.findIndex(([mark]) => doc()?.querySelector(mark));
  const address = () => { const q = new URLSearchParams(); if (bug) q.set('bug', bug); if (slow) q.set('delay', SLOW); if (moved) q.set('change', 'layout'); return `live/shop.html${q.size ? `?${q}` : ''}`; };
  const PICK = {
    rename: 'main h1, main .main, main label, main .card b:first-of-type, main .chips button, #price, #total span',
    hide: 'main h1, main .main, main label, main .card, #price, #total, main .line',
    cover: 'main h1, main .main, main label, main .card, #price, #total, main .line',
    off: 'main .main, main .card, main .chips button, main label input',
    dead: 'main .main, main .card, main .chips button, main label.row',
  };
  const textOf = (e) => [...e.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
  const nameOf = (e) => (e.matches('input') ? nameOf(e.closest('label')) : e.matches('.card, .line') ? e.querySelector('b').textContent : (textOf(e)?.nodeValue ?? e.textContent)).trim();
  /** Finds the same thing again after the shop has drawn its screen anew. */
  const pathOf = (e) => { if (e.id) return [`#${e.id}`, 0]; const near = e.parentElement.closest('[id]'), css = `${near ? `#${near.id} ` : ''}${e.tagName.toLowerCase()}`; return [css, [...doc().querySelectorAll(css)].indexOf(e)]; };
  const done = new WeakMap();
  const deeds = {
    rename(e, { to }) { const t = textOf(e); if (t) t.nodeValue = to; else e.textContent = to; },
    hide(e) { e.style.opacity = '0'; },
    off(e) { e.disabled = true; },
    dead(e) { doc().addEventListener('click', (ev) => { if (e.contains(ev.target)) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true); },
    cover(e) {
      const r = e.getBoundingClientRect(), page = doc(), view = page.defaultView, s = page.createElement('div');
      s.textContent = 'Big sale: 20% off'; s.style.cssText = `position:absolute;left:${r.left + view.scrollX - 4}px;top:${r.top + view.scrollY - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;display:grid;place-items:center;border-radius:12px;background:#f3b51f;color:#1b1c1e;font-weight:700;text-align:center;overflow:hidden`;
      page.body.append(s);
    },
  };
  function apply() {
    const at = where();
    for (const rule of rules) {
      if (rule.screen !== at) continue;
      const e = doc().querySelectorAll(rule.css)[rule.nth];
      if (!e || done.get(e)?.has(rule)) continue;
      done.set(e, (done.get(e) ?? new Set()).add(rule)); deeds[rule.kind](e, rule);
    }
    tabs.forEach((b, i) => { if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  }
  // live/frame.js calls this before the shop runs, so a broken shop is never seen whole.
  window.MIMICPROOF_FRAME = (w) => {
    new MutationObserver(() => { apply(); if (tool) offer(); }).observe(w.document, { childList: true, subtree: true });
    w.addEventListener('scroll', () => { if (tool) offer(); });
    w.document.addEventListener('focusin', (e) => { if (running && e.target.matches('input')) e.target.inputMode = 'none'; }); // no keyboard over the shop on a phone
  };
  /** The shop itself, or undefined while there is none: before the first load, and when the connection fails. */
  const shop = () => { try { return frame.contentWindow.login ? frame.contentWindow : undefined; } catch { return undefined; } };
  // One load at a time, in the order they were asked for. A load that is replaced halfway would end the wait of the next one too early.
  let loading = Promise.resolve(), turn = 0;
  const travel = (to) => loading = loading.then(() => new Promise((ok) => { frame.addEventListener('load', () => ok(), { once: true }); setTimeout(ok, 15000); if (frame.src) frame.contentWindow.location.replace(to()); else frame.src = to(); }));
  const reload = () => travel(() => new URL(address(), location.href).href);
  function visit(n) { const w = shop(); if (w) screens[n][1](w); }
  /** Loads the shop again as it is now, and goes back to screen n. If something else was pressed meanwhile, that one decides. */
  async function renew(n) { const mine = ++turn; await reload(); if (mine === turn) visit(Math.max(0, n)); }

  /* ---- Breaking it ---- */
  /** A button on top of everything in the shop that this tool can be used on, so a mouse, a finger and the Tab key all work. */
  function offer() {
    if (!tool || running) { spots.replaceChildren(); return; }
    const high = frame.clientHeight;
    spots.replaceChildren(...[...doc().querySelectorAll(PICK[tool])].flatMap((e) => {
      const r = e.getBoundingClientRect(); if (!r.width || r.bottom < 12 || r.top > high - 12) return [];
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', nameOf(e)); b.translate = false;
      b.style.cssText = `left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`; b.onclick = () => (tool === 'rename' ? rename(e, r) : breakIt(e));
      return [b];
    }));
  }
  function rename(e, r) {
    const f = document.createElement('form'), i = document.createElement('input'), was = nameOf(e);
    f.style.cssText = `left:${Math.min(r.left, frame.clientWidth - 250)}px;top:${r.top + r.height / 2 - 24}px`;
    i.value = was; i.setAttribute('aria-label', plain('newname')); i.maxLength = 40; f.append(i, Object.assign(document.createElement('button'), { textContent: 'OK' }));
    f.onsubmit = (ev) => { ev.preventDefault(); const to = i.value.trim(); if (to && to !== was) breakIt(e, { to }); else offer(); };
    f.onkeydown = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); offer(); } };
    spots.replaceChildren(f); i.select();
  }
  function breakIt(e, more = {}) {
    const [css, nth] = pathOf(e), kind = tool;
    rules = rules.filter((r) => !(r.kind === kind && r.css === css && r.nth === nth)); rules.push({ kind, css, nth, screen: where(), what: nameOf(e), ...more });
    apply(); hold(''); changed();
    if (!calm.matches) frame.parentElement.animate([{ transform: 'none' }, { transform: 'translateX(-6px) rotate(-.4deg)' }, { transform: 'translateX(5px) rotate(.3deg)' }, { transform: 'none' }], 260);
  }
  /** Where the shop is under the tools and not beside them, go down to it. */
  const follow = () => { if (matchMedia('(max-width: 980px)').matches) $('.said').scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); };
  function hold(next) {
    tool = next; lab.dataset.tool = tool;
    for (const b of $$('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    if (tool) { stop(); say2('idle', plain('pick')); follow(); }
    offer();
  }
  /** The list of what is broken, each with a button that repairs it. */
  function list() {
    const all = [...rules.map((r) => [`did.${r.kind}`, r, () => { rules = rules.filter((o) => o !== r); }]), ...(slow ? [['did.slow', {}, () => { slow = false; }]] : []), ...(moved ? [['did.layout', {}, () => { moved = false; }]] : [])];
    $('.did').replaceChildren(...all.map(([key, fill, undo]) => {
      const li = document.createElement('li'), b = document.createElement('button'); li.innerHTML = `<span>${say(key, fill)}</span>`;
      b.type = 'button'; b.setAttribute('aria-label', `${plain('back')}: ${li.textContent}`); b.onclick = () => { undo(); stop(); renew(where()); changed(); start.focus({ preventScroll: true }); };
      li.append(b); return li;
    }));
    for (const b of $$('[data-flip]')) b.setAttribute('aria-pressed', String(b.dataset.flip === 'slow' ? slow : moved));
    for (const b of $$('.made button')) b.setAttribute('aria-pressed', String(b.value === (bug || 'ok') && (bug !== '' || !all.length)));
  }
  const broken = () => rules.length > 0 || slow || moved || bug !== '';
  function changed() { list(); marks({}); field.dataset.state = 'idle'; say2('idle', broken() || test.value !== first ? plain('now') : ready); lab.classList.toggle('due', broken()); }

  /* ---- The test file ---- */
  let states = {};
  function marks(next) { states = next; draw(); }
  function draw() {
    paint.innerHTML = test.value.split('\n').map((l, i) => `<span data-state="${states[i + 1] ?? ''}">${safe(l).replace(/^(\s*(?:- )?)([\w ]+)(:)/, '$1<b>$2</b>$3').replace(/(\s|^)(#.*)$/, '$1<em>$2</em>')}\n</span>`).join('');
    test.style.height = `${paint.offsetHeight}px`; test.style.width = `max(100%, ${paint.scrollWidth}px)`;
  }
  let typing;
  test.addEventListener('input', () => {
    stop(); hold(''); marks({}); clearTimeout(typing);
    typing = setTimeout(async () => { try { (await load()).read({ source: test.value, env: ENV, lang: speaks }); changed(); lab.classList.add('due'); } catch (e) { wrong(e); } }, 500);
  });
  /** The test file itself is wrong. The tool says so, with the line, before it opens anything. */
  function wrong(e) { const [, line, words] = e.message.match(/^order\.yaml(?::(\d+))?: ([\s\S]*)$/) ?? [, , e.message]; marks(line ? { [line]: 'fail' } : {}); say2('idle', words.split('\n')[0], [words.split('\n').slice(1).join('\n'), line ? `order.yaml:${line}` : ''].filter(Boolean).join('\n')); }

  /* ---- Running it ---- */
  const speaks = lang === 'ko' ? 'ko' : 'en'; // the languages of the tool
  const load = () => engine ??= new Promise((ok, no) => { script('live/engine.js').then(() => { $('.version').textContent = `MimicProof ${MIMICPROOF_ENGINE.version}`; ok(MIMICPROOF_ENGINE); }, no); });
  const script = (src) => new Promise((ok, no) => { document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })); });
  function say2(state, words, more = '', tip = '') { answer.parentElement.setAttribute('aria-busy', String(state === 'running')); lab.dataset.state = state; answer.textContent = words; reason.textContent = more; hint.innerHTML = tip; hint.hidden = !tip; }
  function stop() { running?.abort(); running = undefined; lab.classList.remove('running'); halo.hidden = true; lab.dataset.hand = 'away'; }
  function point([x, y, w, h]) { Object.assign(halo.style, { left: `${x - 6}px`, top: `${y - 6}px`, width: `${w + 12}px`, height: `${h + 12}px` }); halo.hidden = false; }
  async function go() {
    turn++; hold(''); stop(); hush(); clearTimeout(typing);
    const mine = running = new AbortController(), { signal } = mine, state = {}, lineOf = []; let looked = -1, n = 0, title = '';
    lab.classList.add('running'); lab.classList.remove('due'); field.dataset.state = 'idle'; marks({}); say2('running', plain('load')); follow();
    try {
      const tool = await load(), { steps } = tool.read({ source: test.value, env: ENV, lang: speaks });
      await loading; if (!shop() && !signal.aborted) await reload();
      if (signal.aborted) return;
      const result = await tool.run({
        source: test.value, env: ENV, lang: speaks, frame, travel: (url) => travel(() => url), url: address(), timeoutMs: WAITS, signal,
        onStart(i, line) { if (signal.aborted) return; n = i; lineOf[i] = line; state[line] = 'now'; marks(state); title = steps[i].title; say2('running', plain('running', { step: title })); },
        onStep(i, step) { if (signal.aborted) return; state[lineOf[i]] = step.error === undefined ? 'pass' : 'fail'; marks(state); },
        // Slow enough to follow. Only the first look of each step waits.
        async onLook(what, box, at) {
          if (signal.aborted || calm.matches || looked === n) return;
          looked = n; point([box.x, box.y, box.width, box.height]); Object.assign(hand.style, { left: `${at.x}px`, top: `${at.y}px` }); lab.dataset.hand = what === 'look' ? 'point' : 'press';
          await wait(what === 'look' ? 260 : 340);
        },
      });
      if (!result || signal.aborted) return;
      ended(result, state);
    } catch (e) { if (signal.aborted) return; if (/^order\.yaml/.test(e.message)) wrong(e); else if (!window.MIMICPROOF_ENGINE || !shop()) root.classList.remove('live'); else throw e; }
    finally {
      if (running === mine) { running = undefined; lab.classList.remove('running'); if (document.activeElement === frame) start.focus({ preventScroll: true }); }
    }
  }
  function ended(result, state) {
    const last = result.steps.at(-1), { words: m } = result, more = [...result.flaws.map((f) => f), ...result.notes.map((t) => `${m.note}  ${t}`), ...(result.status === 'passed' && result.events.length ? [`${m.note}  ${m.passedWithErrors}`] : []), ...result.events.slice(-5).map((e) => `${m.log}  [${e.source}] ${e.message}`)], bad = result.status !== 'passed';
    const [first, ...rest] = (last?.error ?? '').split('\n'), dent = rest.map((l) => l.replace(/^ {2}/, ''));
    if (last?.error) say2('fail', first, [...dent, m.stepAt(`order.yaml:${last.line}`), ...more].join('\n')); else say2(bad ? 'fail' : 'pass', bad ? more.shift() : plain('all', { n: String(result.steps.length) }), more.join('\n'), broken() ? `${say('still')}<br>${say('fooled')}` : '');
    marks(state); lab.dataset.hand = 'away';
    // The tool says where on the screen it means: in the first line, or in the list of similar things. Show the place.
    const place = [first, ...dent.filter((l) => /^ *- /.test(l))].join('\n').match(/\((-?\d+),(-?\d+) (\d+)x(\d+)\)/); if (place) point(place.slice(1).map(Number)); else halo.hidden = bad || halo.hidden;
    // The colour spreads from the answer.
    const from = answer.getBoundingClientRect(), all = field.getBoundingClientRect();
    field.style.setProperty('--x', `${from.left - all.left}px`); field.style.setProperty('--y', `${from.top - all.top + 12}px`); void field.offsetWidth;
    field.dataset.state = bad ? 'fail' : 'pass';
  }

  /* ---- Buttons ---- */
  for (const b of $$('[data-tool]')) b.onclick = async () => { hush(); const next = tool === b.dataset.tool ? '' : b.dataset.tool; if (next) stop(); const mine = turn; await loading; if (next && where() < 0) await reload(); if (mine !== turn) return; hold(next); if (!next) changed(); };
  for (const b of $$('[data-flip]')) b.onclick = () => { hush(); stop(); hold(''); if (b.dataset.flip === 'slow') slow = !slow; else moved = !moved; renew(slow ? 0 : where()); changed(); };
  tabs.forEach((b, i) => { b.onclick = async () => { hush(); stop(); const mine = ++turn; await loading; if (!shop()) await reload(); if (mine !== turn) return; visit(i); if (tool) offer(); }; });
  start.onclick = () => { if (running) { stop(); changed(); } else go(); };
  $('.over').addEventListener('wheel', (e) => { if (tool) { e.preventDefault(); frame.contentWindow.scrollBy(0, e.deltaY); } }, { passive: false });
  lab.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tool) { const b = $(`[data-tool="${tool}"]`); hold(''); changed(); b.focus(); } });
  $('.made div').append(...[...document.querySelectorAll('.switches label')].map((l) => {
    const b = document.createElement('button'), value = l.querySelector('input').value; b.type = 'button'; b.value = value; b.innerHTML = l.querySelector('span').innerHTML;
    b.onclick = () => { bug = value === 'ok' ? '' : value; rules = []; slow = moved = false; if (value === 'ok') test.value = first; list(); go(); };
    return b;
  }));
  list(); draw(); addEventListener('resize', () => { draw(); if (tool) offer(); }); document.fonts.ready.then(draw);
  // The buttons beside the three problems break the shop in one way and run the test at once.
  const TRY = { hide: { css: '#done', screen: 4, what: 'Your order is complete' }, rename: { css: '#pay', screen: 3, what: 'Pay', to: 'Pay later' } };
  for (const b of document.querySelectorAll('[data-try]')) b.onclick = () => {
    const kind = b.dataset.try; bug = ''; moved = false; slow = kind === 'slow'; rules = TRY[kind] ? [{ kind, nth: 0, ...TRY[kind] }] : []; test.value = first;
    list(); start.focus({ preventScroll: true }); go(); if (!matchMedia('(max-width: 980px)').matches) lab.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' });
  };

  /* ---- The test of this page, on this page ---- */
  const itself = document.querySelector('#itself'), press = itself.querySelector('button'), told = itself.querySelector('#itself-said'), sheet = itself.querySelector('pre');
  const words = (s) => document.querySelector(s).textContent.trim(), other = [...document.querySelectorAll('.langs a:not([aria-current])')].at(-1).textContent;
  const own = `name: This page works\napp: homepage\nsteps:\n  - open\n  - expect: { visible: "${words('.says-go')}" }\n  - tap: { id: language }\n  - expect: { visible: ${other} }\n  - press: escape\n  - expect: { notVisible: ${other} }\n  - scrollTo: { role: heading, name: "${words('#status h2')}" }\n  - expect: { visible: Windows 10 }\n  - scrollTo: { role: heading, name: "${words('#questions h2')}" }\n  - expect: { visible: "${words('#questions dt')}" }`;
  const colours = (text, marks = {}) => text.split('\n').map((l, i) => `<span data-state="${marks[i + 1] ?? ''}">${safe(l).replace(/^(\s*(?:- )?)([\w ]+)(:|$)/, '$1<b>$2</b>$3')}\n</span>`).join('');
  sheet.innerHTML = colours(own);
  press.onclick = async () => {
    hush(); stop(); hold(''); press.disabled = true; told.textContent = plain('load'); told.dataset.state = '';
    // The pointer and the subtitle are in a closed shadow root, so that the tool does not take them for a part of the page.
    const host = document.createElement('div'), mine = new AbortController(), state = {}, lineOf = []; host.setAttribute('aria-hidden', 'true'); host.style.cssText = 'position:fixed;inset:0;width:0;height:0;pointer-events:none;z-index:9';
    const show = host.attachShadow({ mode: 'closed' }); show.innerHTML = `<style>
      * { box-sizing: border-box } i { position: fixed; border: 5px solid #35d399; border-radius: 13px; box-shadow: 0 0 0 200vmax #0b1a2559; transition: .32s cubic-bezier(.3,0,.2,1), opacity .2s } svg { position: fixed; width: 44px; height: 44px; left: 80%; top: 90%; transition: left .32s cubic-bezier(.3,0,.2,1), top .32s cubic-bezier(.3,0,.2,1) }
      p { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; width: max-content; max-width: calc(100vw - 32px); margin: 0; padding: 14px 22px; border-radius: 14px; background: #0f1d28; color: #fff; font: 700 20px/1.4 Atkinson, Korean, system-ui, sans-serif; box-shadow: 0 12px 40px #0b1a2599 } p.pass { background: #35d399; color: #0b1f17 } p.fail { background: #bd362d }</style><i hidden></i>${hand.outerHTML.replace('class="hand"', '')}<p></p>`;
    const box = show.querySelector('i'), arrow = show.querySelector('svg'), line = show.querySelector('p'); let n = -1, seen = -1; line.textContent = plain('load'); document.body.append(host);
    const quit = (e) => { if (e.isTrusted && (e.type === 'pointerdown' || e.key === 'Escape')) mine.abort(); }; for (const t of ['pointerdown', 'keydown']) addEventListener(t, quit, true);
    try {
      const tool = await load(); if (!window.__mimicproofLive) await script('live/frame.js');
      const { steps } = tool.read({ source: own, lang: speaks });
      const result = await tool.run({
        source: own, lang: speaks, url: location.href, timeoutMs: 6000, signal: mine.signal,
        onStart(i, l) { n = i; lineOf[i] = l; state[l] = 'now'; sheet.innerHTML = colours(own, state); line.textContent = steps[i].title; told.textContent = plain('running', { step: steps[i].title }); if (/notVisible|scrollTo|open|press/.test(own.split('\n')[l - 1])) box.style.opacity = 0; },
        onStep(i, s) { state[lineOf[i]] = s.error === undefined ? 'pass' : 'fail'; sheet.innerHTML = colours(own, state); },
        async onLook(what, r, at) {
          if (seen === n) return; seen = n;
          Object.assign(box.style, { left: `${r.x - 9}px`, top: `${r.y - 9}px`, width: `${r.width + 18}px`, height: `${r.height + 18}px`, opacity: 1 }); box.hidden = r.y + r.height < 0 || r.y > innerHeight; Object.assign(arrow.style, { left: `${at.x}px`, top: `${at.y}px` });
          if (!calm.matches) await wait(700);
        },
      });
      if (!result || mine.signal.aborted) { told.textContent = ''; sheet.innerHTML = colours(own); return; }
      const good = result.status === 'passed', end = good ? plain('all', { n: String(result.steps.length) }) : result.steps.at(-1).error;
      line.textContent = end.split('\n')[0]; line.className = good ? 'pass' : 'fail'; box.hidden = true; arrow.remove(); if (!calm.matches) await wait(1500);
      told.textContent = end; told.dataset.state = good ? 'pass' : 'fail'; itself.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth', block: 'center' }); await wait(500);
    } catch (e) { if (!window.MIMICPROOF_ENGINE) root.classList.remove('live'); else if (!mine.signal.aborted) throw e; }
    finally { host.remove(); press.disabled = false; for (const t of ['pointerdown', 'keydown']) removeEventListener(t, quit, true); }
  };

  // The engine and the shop come when somebody gets near them.
  new IntersectionObserver((seen, o) => { if (seen.some((s) => s.isIntersecting)) { o.disconnect(); if (!frame.src) reload(); load().catch(() => root.classList.remove('live')); } }, { rootMargin: '500px' }).observe(lab);
};
