// Changes the language, plays the recorded runs in runs.js, and copies commands. There are no words in this file; they are in index.html and words/.
(async () => {
  const $ = (s, from = document) => from.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const { runs, others } = window.MIMICPROOF_RUNS;

  /* ---- Another language ---- */
  // index.html?lang=ko loads words/ko.js. Anything it leaves out stays in English. The languages are the links in the menu.
  const menu = $('.langs'), lang = new URLSearchParams(location.search).get('lang') ?? 'en', chosenLink = [...menu.querySelectorAll('a')].find((a) => a.getAttribute('href') === `?lang=${lang}`);
  if (chosenLink && lang !== 'en') await new Promise((done) => { const s = document.createElement('script'); s.src = `words/${lang}.js`; s.onload = s.onerror = done; document.head.append(s); });
  const words = window.MIMICPROOF_WORDS?.[lang];
  if (words) {
    document.documentElement.lang = chosenLink?.lang ?? lang;
    if (chosenLink) { $('[aria-current]', menu).removeAttribute('aria-current'); chosenLink.setAttribute('aria-current', 'true'); $('.now', menu).textContent = chosenLink.textContent; }
    for (const el of $$('[data-t]')) {
      const said = words[el.dataset.t];
      if (said === undefined) continue;
      if (el.tagName === 'META') el.content = said; else if (el.tagName === 'IMG') el.alt = said; else el.innerHTML = said;
    }
  }
  const address = $(`link[hreflang="${document.documentElement.lang}"]`) ?? $('link[hreflang=x-default]');
  document.head.append(Object.assign(document.createElement('link'), { rel: 'canonical', href: address.href }));
  document.documentElement.classList.remove('foreign');
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });
  menu.addEventListener('focusout', (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false; });
  const safe = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  const say = (key, fill = {}) => $(`#words [data-t="say.${key}"]`).innerHTML.replace(/\{(\w+)\}/g, (_, k) => safe(fill[k]));
  const plain = (key, fill) => { const t = document.createElement('p'); t.innerHTML = say(key, fill); return t.textContent; };
  const time = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

  /* ---- The board ---- */
  const field = $('.field'), stops = $$('.route li'), finish = $('.finish'), ring = $('#ring'), shot = $('#shot');
  for (const li of stops) { li.append(document.createElement('small')); const state = document.createElement('span'); state.className = 'unseen'; li.append(state); }
  const why = document.createElement('li'); why.className = 'why'; why.append(document.createElement('pre'));
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), calm = matchMedia('(prefers-reduced-motion: reduce)');

  function look(step) {
    shot.src = `shots/${step.shot}`; shot.alt = plain('alt', { step: step.title });
    $('#moment').innerHTML = say('moment', { step: step.title });
    ring.hidden = !step.ring;
    if (step.ring) ['left', 'top', 'width', 'height'].forEach((side, i) => { ring.style[side] = `calc(${step.ring[i]}% ${i < 2 ? '-' : '+'} ${i < 2 ? 6 : 12}px)`; });
  }
  function mark(li, state, ms) {
    li.dataset.state = state;
    $('small', li).textContent = ms === undefined ? '' : time(ms);
    $('.unseen', li).textContent = { pass: plain('passed'), fail: plain('failed'), skip: plain('skipped') }[state] ?? '';
  }

  let turn = 0;
  const kept = new Map(); // a picture nobody holds on to can be dropped by the browser while it is still loading
  const load = (name) => { if (!kept.has(name)) { const i = new Image(); i.src = `shots/${name}`; kept.set(name, i); } return kept.get(name).decode().catch(() => {}); };
  async function play(name) {
    const mine = ++turn, run = runs[name], summary = run.out.split('\n').at(-1), last = run.stops.length - 1;
    field.dataset.state = 'idle'; document.documentElement.classList.remove('wait');
    why.remove(); finish.dataset.state = 'idle'; $('#summary').textContent = ''; $('#result').textContent = '';
    $('#switch').textContent = name === 'ok' ? '' : `, params: { bug: ${name} }`;
    $('#terminal').textContent = run.out;
    stops.forEach((li) => mark(li, 'idle'));
    if (!calm.matches) {
      // Pictures first, so that they do not flicker. Do not wait long for them.
      const pictures = [...new Set(run.stops.map((s) => s.shot))].map(load);
      await Promise.race([Promise.all(pictures), wait(500)]);
    }
    for (const [i, step] of run.stops.entries()) {
      if (!calm.matches) { mark(stops[i], 'now'); look(step); await wait(i === last ? 420 : name === 'ok' ? 210 : 90); }
      if (mine !== turn) return;
      mark(stops[i], i === last && run.why ? 'fail' : 'pass', step.ms);
    }
    look(run.stops[last]);
    if (run.why) { $('pre', why).innerHTML = safe(run.why).replace(/^.*/, '<b>$&</b>'); stops[last].after(why); stops.slice(last + 1).forEach((li) => mark(li, 'skip')); }
    finish.dataset.state = run.why ? 'fail' : 'pass'; $('#summary').textContent = summary;
    // The colour spreads from the place that decided the result.
    const from = (run.why ? stops[last] : finish).getBoundingClientRect(), all = field.getBoundingClientRect();
    field.style.setProperty('--x', `${from.left - all.left + 12}px`); field.style.setProperty('--y', `${from.top - all.top + 16}px`);
    void field.offsetWidth;
    field.dataset.state = run.why ? 'fail' : 'pass';
    $('#result').textContent = run.why ? run.why.split('\n')[0] : plain('all', { n: String(run.out.match(/^ {2}PASS/gm).length) });
  }
  const chosen = () => $('[name=bug]:checked').value;
  $('.switches').addEventListener('change', () => play(chosen()));
  $('#again').addEventListener('click', () => play(chosen()));
  play(chosen());

  /* ---- The slow shop ---- */
  const steps = (out) => [...out.matchAll(/^ {2}PASS {2}(.*) \((\d+)ms\)$/gm)].map((m) => [m[1], Number(m[2])]);
  const slow = steps(others.slow.out), usual = steps(runs.ok.out), most = Math.max(...slow.map(([, ms]) => ms));
  $('#slow').innerHTML = slow.map(([title, ms], i) => `<tr><th scope="row">${safe(title)}</th><td>${time(usual[i][1])}</td><td><i style="width:${(ms / most) * 55}%"></i>${time(ms)}</td></tr>`).join('');

  /* ---- Copy ---- */
  for (const box of $$('.copyable')) {
    const b = document.createElement('button'), code = $('code', box);
    b.type = 'button'; b.className = 'quiet'; b.innerHTML = say('copy');
    b.addEventListener('click', async () => {
      const done = await navigator.clipboard?.writeText(code.textContent).then(() => true, () => false);
      if (!done) getSelection().selectAllChildren(code);
      b.innerHTML = $('#live').innerHTML = say(done ? 'copied' : 'select');
      setTimeout(() => { b.innerHTML = say('copy'); }, 2500);
    });
    box.append(b);
  }
})();
