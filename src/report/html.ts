import { createHash } from 'node:crypto';
import { PRODUCT, TOOL } from '../brand.ts';
import { say } from '../i18n/index.ts';
import { again, type Picture, type Report, type Status, type StepEntry, type TestEntry } from './data.ts';
import { explain, ledTo, missingEnv, nameOf, placeOf, reason, request, short, simple, time, type Told } from './explain.ts';
import { PLACES, STYLE } from './style.ts';
import { fact, join, Markup, markup, outside, tell, Words } from './words.ts';

/** From this many steps on, the passed ones long before the stop are folded, and the path uses small dots. FEW: this many that did not run are still shown. */
const LONG = 24, NEAR = 5, FEW = 2;
const LOGO = '<path d="M9 53V15M55 53V31" fill="none" stroke="currentColor" stroke-width="7.5" stroke-linecap="round"/><path d="M9 15l19 22L55 11" fill="none" stroke="#12a06a" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>';
const ICON = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#fff"/><g transform="translate(8 8) scale(.75)" color="#121b2d">${LOGO}</g></svg>`)}`;
const SIGN: Record<Status, string> = { failed: '✕', blocked: '!', skipped: '!', healed: '', passed: '✓' };
const COLOR: Record<Status, string> = { failed: 'no', healed: 'he', passed: 'ok', blocked: '', skipped: '' };

const counts = (tests: TestEntry[]) => (['failed', 'blocked', 'skipped', 'healed', 'passed'] as const).flatMap((status) => { const n = tests.filter((t) => t.status === status).length; return n ? [{ status, words: tell(say().report.counts[status], n) }] : []; });
const raw = (code: string): Markup => new Markup(code);
/** Some tests fail because they do not check anything. Those are not problems of the app, so they are counted apart. */
function failedParts(tests: TestEntry[]): Markup | false {
  const failed = tests.filter((t) => t.status === 'failed'), test = failed.filter((t) => !t.stop).length;
  return test > 0 && markup` <small>(${tell(say().report.failedParts, failed.length - test, test)})</small>`;
}

/** What the app has said comes first. A new error must not get lost among notes that are there every day. */
function passedParts(tests: TestEntry[]): Markup | false {
  const r = say().report, all = (['app', 'test'] as const).map((f) => [r.todo[f], tests.filter((t) => t.todo === f).length] as const).filter(([, n]) => n > 0);
  return all.length > 0 && markup` <small>(${all.map(([what, n], i) => markup`${i > 0 && raw(', ')}${tell(what, n)}`)})</small>`;
}

/**
 * One page that needs nothing else: no scripts, no fonts, no addresses. It still has the marks around everything from outside (words.ts), and finished() takes them out.
 */
export function page(report: Report): string {
  const r = say().report, { tests } = report, look = tests.filter((t) => t.status !== 'passed' && t.status !== 'healed'), passed = tests.filter((t) => t.status === 'passed' || t.status === 'healed');
  const groups = grouped(look), many = groups.length > 1;
  const when = new Words(new Intl.DateTimeFormat(r.lang, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(report.started));
  const total = join([tell(r.tests, tests.length), ...counts(tests).map((c) => c.words)], ', '), apps = [...new Set(tests.flatMap((t) => (t.address ? [`${t.app} (${t.address})`] : [])))];
  const about = join([...apps.slice(0, 3), ...[...new Set(tests.flatMap((t) => (t.platform ? [t.platform] : [])))].map((p) => tell(r.platform[p])), tell(r.took, time(report.ms))], ' · ');
  const policy = `default-src 'none'; img-src data:; style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'; base-uri 'none'; form-action 'none'`;
  const told = groups.map((g) => explain(g[0]!, places(g))), alike = elsewhere(groups), cards = groups.map((g, i) => card(report, g, told[i]!, i + 1, alike(i)));
  return markup`<!doctype html>
<html lang="${raw(r.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${raw(policy)}"><meta name="color-scheme" content="light dark"><meta name="robots" content="noindex">
<title>${tell(r.pageTitle, total, when)}</title><link rel="icon" href="${raw(ICON)}"><style>${raw(STYLE)}</style></head>
<body>${groups.length > 0 && markup`<a class="skip" href="#test-1">${tell(r.skipTo)}</a>`}<div class="page${raw(many ? ' many' : '')}">
<header class="top"><div class="brand"><svg viewBox="0 0 64 64" width="24" height="24" aria-hidden="true">${raw(LOGO)}</svg>${new Words(PRODUCT)}</div><time datetime="${raw(report.started.toISOString())}">${when}</time></header>
<main><h1>${tell(r.tests, tests.length)}: ${counts(tests).map(({ status, words }, i) => markup`${i > 0 && raw(', ')}<span class="${raw(COLOR[status])}">${words}</span>${status === 'failed' ? failedParts(tests) : status === 'passed' && passedParts(tests)}`)}</h1><p class="run">${about}</p>${look.some((t) => t.picture) && markup`<p class="run">${tell(r.privacy)}</p>`}
<div class="split">${many && side(report, look, groups, told)}<div>${cards}${passed.length > 0 && passes(report, passed, !look.length)}</div></div></main>
</div></body></html>
`.code;
}

/** When the app could not be reached, or the password was not set or has changed, every test stops for the same reason. That is one thing to look at, not twelve. */
function grouped(tests: TestEntry[]): TestEntry[][] {
  const groups = new Map<unknown, TestEntry[]>();
  const same = (t: TestEntry) => {
    const { why, status } = t.stop ?? {}, env = missingEnv(t);
    return why === 'environment' ? `${t.platform} ${t.error}` : why === 'server' ? `${t.platform} ${t.address} ${status}` : env !== undefined ? `env ${env}` : t.at ? `${t.at.file}:${t.at.line} ${t.error}` : reason(t) ?? t;
  };
  for (const t of tests) { const key = same(t), g = groups.get(key); if (g) g.push(t); else groups.set(key, [t]); }
  return [...groups.values()];
}

const places = (tests: TestEntry[]): Words => join([...new Map(tests.map((t) => { const at = placeOf(t); return [at.text, at] as const; })).values()], ', ');
/** The tests outside of a group that did the same last and saw the same come up, but then looked for something else. What a test looks for after the login is often different for each of them. */
function elsewhere(groups: TestEntry[][]): (group: number) => Markup | false {
  const r = say().report, all = groups.flatMap((g, group) => g.map((t) => ({ t, group, led: ledTo(t) })));
  return (group) => {
    const own = all.find((a) => a.group === group)!.led, others = own ? all.filter((a) => a.group !== group && a.led?.key === own.key) : [];
    return others.length > 0 && markup`<li>${tell(own!.tapped ? r.sameTap : r.sameStep, others.length, own!.place)} ${others.slice(0, NEAR).map(({ t, group }, i) => markup`${i > 0 && raw(', ')}<a href="#test-${group + 1}">${nameOf(t)}</a>`)}${others.length > NEAR && new Words(say().engine.more(others.length - NEAR))}</li>`;
  };
}

const dot = (status: string, sign = '', more = ''): Markup => markup`<i class="dot ${raw(status)}${raw(more)}" aria-hidden="true">${new Words(sign)}</i>`;
const reached = (t: TestEntry): Words => { const r = say().report; return t.stopped === undefined ? (t.steps.length ? tell(r.allSteps, t.steps.length) : tell(r.state[t.status])) : tell(r.stepOf, t.stopped, t.steps.length); };

function side(report: Report, look: TestEntry[], groups: TestEntry[][], told: Told[]): Markup {
  const r = say().report;
  return markup`<nav class="side" aria-labelledby="overview"><h2 id="overview">${tell(r.overview)}</h2><ul>${groups.map(([t, ...others], i) => markup`<li><a href="#test-${i + 1}">${dot(t!.status, SIGN[t!.status])}<b><span class="hide">${tell(r.state[t!.status])}: </span>${others.length ? tell(r.sameIn, others.length + 1) : nameOf(t!)}</b><small>${join([told[i]!.brief, ...(others.length || !t!.steps.length || t!.stopped === undefined ? [] : [t!.code ? fact(t!.file) : reached(t!)])], ' · ')}</small></a></li>`)}</ul>
<details class="redo"><summary>${tell(r.rerunFailed, look.length)}</summary><code class="cmd">${again(report, look)}</code></details></nav>`;
}

function card(report: Report, [t, ...others]: TestEntry[], told: Told, n: number, alike: Markup | false): Markup {
  const r = say().report, one = t!, bare = !one.picture, place = placeOf(one), together = others.every((o) => placeOf(o).text === place.text), ran = others.length > 0 && one.stop?.why === 'app';
  const about = join([...(others.length ? [tell(r.sameIn, others.length + 1)] : one.status === 'skipped' ? [] : [nameOf(one)]), ...(one.platform ? [tell(r.platform[one.platform])] : []), ...(one.steps.length > 1 && !others.length ? [reached(one)] : []), ...(together ? [place] : [])], ' · ');
  // What is in the headline does not have to be said again.
  const notes = one.notes, flaws = one.stop ? one.flaws : [];
  return markup`<article id="test-${n}" class="${raw(one.status)}" aria-labelledby="what-${n}"><header><div class="state ${raw(COLOR[one.status])}">${tell(r.state[one.status])}</div><h2 id="what-${n}">${told.headline}</h2><p class="about">${about}</p>${one.steps.length > 1 && !others.length && path(one)}</header>
<div class="body${raw(bare ? ' alone' : '')}"><section class="next"><h3>${tell(r.next)}</h3><p>${told.ask}</p>${told.answers.length > 0 && markup`<ul>${told.answers.map(([answer, what, write = []]) => markup`<li><b>${answer}</b><span>${what}${write.map((w) => markup` <code class="cmd">${w}</code>`)}</span></li>`)}</ul>`}${told.commands.length > 0 && markup`<dl>${told.commands.map(([where, what]) => markup`<dt>${where}</dt><dd><code class="cmd">${what}</code></dd>`)}</dl>`}<code class="cmd">${again(report, [one, ...others], told.timeout)}</code></section>
${one.picture && picture(one, one.picture, told, String(n), ran && nameOf(one))}
<div class="rest">${(alike || told.facts.length > 0) && markup`<section class="part"><h3>${tell(r.saw)}</h3><ul class="list">${alike}${told.facts.map((f) => markup`<li>${f}</li>`)}</ul></section>`}
${errors(one)}${unconfirmed([...flaws, ...notes])}${leftOut(report, one)}
${others.length > 0 && markup`<section class="part"><h3>${tell(r.overview)}</h3>${ran ? [one, ...others].map((o, i) => member(report, o, i ? `${n}-${i + 1}` : undefined)) : markup`<ul class="list">${[one, ...others].map((o) => markup`<li>${nameOf(o)}</li>`)}</ul>`}</section>`}
${one.steps.length > 0 && !others.length && steps(one)}
${bare && one.stop?.why === 'app' && markup`<p class="small part">${tell(r.noPicture)}</p>`}</div></div>
${developer(report, one)}</article>
`;
}

/** One of the tests that stopped for the same reason. id: for its picture. The first one has none, since the card shows everything else about it already. */
function member(report: Report, t: TestEntry, id: string | undefined): Markup {
  return markup`<details class="row"><summary>${dot(t.status, SIGN[t.status])}<span>${nameOf(t)} <span class="w">${placeOf(t)}</span></span><span class="t">${time(t.ms)}</span></summary><div class="in">${id !== undefined && markup`${t.picture && picture(t, t.picture, explain(t), id)}${errors(t)}${unconfirmed([...t.flaws, ...t.notes])}${leftOut(report, t)}`}${steps(t)}${id !== undefined && developer(report, t)}</div></details>`;
}

/** The path of the test: one dot for each step, up to where it stopped. */
function path(t: TestEntry): Markup {
  const r = say().report, all = t.steps.length, words = t.stopped === undefined ? tell(r.allSteps, all) : tell(r.stoppedAt, t.stopped, all);
  return markup`<div class="path${raw(all > LONG ? ' long' : '')}" role="img" aria-label="${words}">${t.steps.map((s) => (s.status === 'failed' ? dot(t.status, SIGN[t.status], ' stop') : dot(s.status)))}</div>`;
}

function steps(t: TestEntry): Markup {
  const r = say().report, all = t.steps.length, unrun = t.stopped === undefined ? all : t.stopped, last = all - unrun > FEW ? unrun : all, first = t.steps.length > LONG && t.stopped !== undefined ? Math.max(0, t.stopped - 1 - NEAR) : 0;
  const row = (s: StepEntry, i: number): Markup => {
    const at = s.line === undefined ? undefined : s.file === t.file || !s.file ? tell(r.line, s.line) : tell(r.lineIn, s.line, fact(s.file.split('/').at(-1)!)), stop = s.status === 'failed', no = t.refused.filter((e) => e.step === i + 1);
    return markup`<li class="${raw(stop ? 'stop' : s.status === 'not-run' ? 'off' : '')}"><span class="n">${i + 1}</span>${dot(stop ? t.status : s.status)}<span><span class="${raw(stop ? `state ${COLOR[t.status]}` : 'hide')}">${tell(r.step[s.status])}: </span>${s.title}${at && markup` <span class="w">${at}</span>`}${[...(s.closed ?? []), ...(s.remark ? [s.remark] : [])].map((c) => markup`<small>${c}</small>`)}${no.map((e) => markup`<small>${tell(r.refusedRequest, request(e), e.status!)}</small>`)}</span><span class="t">${s.ms !== undefined && s.ms >= 100 && time(s.ms)}</span></li>`;
  };
  const list = (from: number, to: number) => markup`<ol class="steps">${t.steps.slice(from, to).map((s, i) => row(s, from + i))}</ol>`;
  return markup`<section class="part"><h3>${tell(r.steps)}</h3>${t.code && markup`<p class="small">${tell(r.oneStep)}</p>`}${first > NEAR ? markup`<details><summary class="small">${tell(r.earlier, first)}</summary>${list(0, first)}</details>${list(first, last)}` : list(0, last)}${last < all && markup`<details><summary class="small">${tell(r.later, all - last)}</summary>${list(last, all)}</details>`}</section>`;
}

/** whose: the name of the test, if the picture could be of another one. */
function picture(t: TestEntry, p: Picture, told: Told, n: string, whose?: Words | false): Markup {
  const r = say().report, id = raw(`screen-${n}`), step = t.stopped === undefined ? undefined : t.steps[t.stopped - 1]!.title;
  // Places are given in the units of the page. On a phone, a picture has more points than that.
  const boxes = t.platform === 'web' ? told.boxes.filter((b) => b.width > 0 && b.height > 0 && b.x < p.width && b.y < p.height && b.x + b.width > 0 && b.y + b.height > 0) : [];
  const rects = boxes.map((b) => { const x = Math.max(2, b.x - 3), y = Math.max(2, b.y - 3), at = markup`x="${x}" y="${y}" width="${Math.min(p.width - 2, b.x + b.width + 3) - x}" height="${Math.min(p.height - 2, b.y + b.height + 3) - y}" rx="5"`; return markup`<rect class="halo" ${at}/><rect ${at}/>`; });
  const place = (from: number, size: number, all: number) => Math.min(PLACES, Math.max(0, Math.round(((from + size / 2) / all) * PLACES))), [b] = boxes, at = b ? ` x${place(b.x, b.width, p.width)} y${place(b.y, b.height, p.height)}` : '';
  return markup`<figure><h3>${tell(r.screen)}${whose && markup` <span class="w">${whose}</span>`}</h3><div class="frame${raw(p.height > p.width * 1.2 ? ' tall' : '')}"><svg class="space" viewBox="0 0 ${p.width} ${p.height}" aria-hidden="true"></svg><div class="shot" id="${id}" popover><div><img width="${p.width}" height="${p.height}" alt="${step === undefined ? tell(r.screenEnd) : tell(r.screenAlt, step)}" src="data:image/png;base64,${raw(p.data)}">${rects.length > 0 && markup`<svg viewBox="0 0 ${p.width} ${p.height}" aria-hidden="true">${rects}</svg>`}<i class="at${raw(at)}"></i></div><button type="button" popovertarget="${id}" popovertargetaction="hide">${tell(r.close)}</button></div><button class="zoom" type="button" popovertarget="${id}"><span>${tell(r.enlarge)}</span></button></div>
${rects.length > 0 && markup`<figcaption class="small">${told.what ? tell(r.box, told.what) : tell(r.boxes)}</figcaption>`}</figure>`;
}

function errors(t: TestEntry): Markup | false {
  const r = say().report;
  return t.events.length > 0 && markup`<section class="part"><h3>${tell(r.errors)}</h3><ul class="errors">${t.events.map((e) => { const more = [...(e.step && t.steps.length > 1 ? [tell(r.during, e.step)] : []), ...(e.times > 1 ? [tell(r.times, e.times)] : [])]; return markup`<li><b>${tell(r.source[e.source])}</b>${short(e.message)}${more.length > 0 && markup`<small>${join(more, ' · ')}</small>`}</li>`; })}</ul>${t.moreEvents > 0 && markup`<p class="small">${tell(r.moreErrors, t.moreEvents)}</p>`}</section>`;
}
/** Otherwise nobody can tell whether the app has shown it like that. */
const leftOut = (report: Report, t: TestEntry): Markup | false => t.leftOut === true && markup`<p class="small part">${tell(say().report.leftOut)} <code class="cmd">${again(report, [t])}</code></p>`;
const unconfirmed = (notes: string[]): Markup | false => notes.length > 0 && markup`<section class="part"><h3>${tell(say().report.unconfirmed)}</h3><ul class="list">${notes.map((n) => markup`<li>${simple(n)}</li>`)}</ul></section>`;

/** Everything as the tool wrote it: IDs, places on the screen, and the words of the code. */
function developer(report: Report, t: TestEntry): Markup {
  const r = say().report, at = t.stopped === undefined ? undefined : t.steps[t.stopped - 1], full = [t.error, ...t.flaws].filter(Boolean).join('\n'), changed = t.notes.filter((n) => simple(n).text !== outside(n).text), cut = t.events.map((e) => e.message).filter((s) => short(s) !== s);
  const typed = t.steps.flatMap((s) => (s.typed ? [join([s.title, 'env' in s.typed ? tell(r.fromEnv, fact(s.typed.env)) : outside(short(s.typed.text))], ' ← ')] : []));
  const rows: [string, Markup | false | undefined][] = [
    [r.message, full !== '' && markup`<pre>${full}</pre>`],
    [r.allNews, t.allNews !== undefined && markup`<pre>${t.allNews}</pre>`],
    [r.allNotes, changed.length > 0 && markup`<pre>${changed.join('\n')}</pre>`],
    [r.allErrors, cut.length > 0 && markup`<pre>${cut.join('\n')}</pre>`],
    [r.file, markup`<code>${fact(at?.line ? `${at.file ?? t.file}:${at.line}` : t.file)}</code>`],
    [r.address, t.opened !== undefined && markup`<code>${t.opened}</code>`],
    [r.typed, typed.length > 0 && markup`<pre>${join(typed, '\n')}</pre>`],
    [r.rerun, markup`<code class="cmd">${again(report, [t])}</code>`],
    [r.madeWith, markup`<code>${new Words(TOOL)} ${fact(report.version)}, ${fact(report.system)}</code>`],
  ];
  return markup`<details class="dev"><summary>${tell(r.developer)}</summary><dl>${rows.map(([name, value]) => value && markup`<dt>${tell(name)}</dt><dd>${value}</dd>`)}</dl></details>`;
}

function passes(report: Report, tests: TestEntry[], alone: boolean): Markup {
  const r = say().report;
  return markup`<section class="passes${raw(alone ? ' alone' : '')}" aria-labelledby="passed"><header><h2 id="passed">${tell(r.passedTests)} (${tests.length})</h2><p class="small">${alone && markup`${tell(r.allPassed)} `}${tell(r.meaning)}</p></header>${tests.map((t) => {
    const n = t.notes.length + t.flaws.length, e = t.events.length + t.moreEvents;
    return markup`<details class="row"><summary>${dot(t.status, SIGN[t.status])}<span><span class="hide">${tell(r.state[t.status])}: </span>${nameOf(t)}${n > 0 && markup` <span class="tag">${tell(r.unconfirmedCount, n)}</span>`}${e > 0 && markup` <span class="tag">${tell(r.errorCount, e)}</span>`}</span><span class="t">${time(t.ms)}</span></summary><div class="in">${unconfirmed([...t.flaws, ...t.notes])}${errors(t)}${leftOut(report, t)}${steps(t)}<p class="part small">${join([tell(r.platform[t.platform!]), fact(t.file)], ' · ')}</p></div></details>`;
  })}</section>`;
}
