/**
 * Runs in every frame before the app. Remembers the timers the app sets and which timer set which, and whether something else can wake it up.
 * A browser has more ways to wake an app than anyone can list, so nothing here proves that the app is done. The engine also looks at what the screen says.
 */
export function installTimers(key: string): void {
  /** first: when it was set. at: when it was set or last fired. root: the first timer of a chain in which each timer sets the next one. fires: when the timers of the chain fired. */
  type T = { first: number; at: number; ms: number; root: T; fires: number[]; over?: boolean };
  /** A chain in which each drawn frame asks for the next one. first: when it began. last: when it last drew. open: how many frames it has asked for. */
  type Drawing = { first: number; last: number; open: number };
  const w = window as any, state = { streams: 0, ask }, jobs = new Set<{ at: number }>(), waiting = new Map<number, Drawing>(), shadows: WeakRef<ShadowRoot>[] = [], sounds = new Set<HTMLMediaElement>();
  let all: T[] = [], running: T | undefined, drawings = new Set<Drawing>(), drawing: Drawing | undefined, moved = 0;
  Object.defineProperty(w, key, { value: state });
  const wrap = (f: any, run: (args: any[]) => any) => new Proxy(f, { apply: (_t, _this, args) => run(args) });
  const open = new Map<number, T>(), log = (list: number[]) => { list.push(Date.now()); if (list.length > 2_000) list.splice(0, 1_000); };
  /** What the app awaits goes on in microtasks right after the callback. No tap can come in between. */
  const after = (leave: () => void) => { let hops = 0; const next = () => { if (++hops < 20) queueMicrotask(next); else leave(); }; queueMicrotask(next); };
  const timer = (ms: unknown) => {
    const t = { first: Date.now(), at: Date.now(), ms: Math.max(0, +(ms as number) || 0), fires: [] } as unknown as T;
    t.root = running?.root ?? t;
    all.push(t);
    if (all.length > 4_000) all = all.filter((o) => !o.over || o.at > Date.now() - 60_000);
    return t;
  };
  const add = (f: any, repeats: boolean) => (args: any[]) => {
    const t = timer(args[1]), run = args[0];
    const fired = () => { if (!repeats) { t.over = true; open.delete(id); } else t.at = Date.now(); log(t.root.fires); };
    const id: number = Reflect.apply(f, w, [typeof run !== 'function' ? run : function (this: unknown, ...a: unknown[]) {
      fired();
      const mine = running = t;
      try { return Reflect.apply(run, this, a); } finally { after(() => { if (running === mine) running = undefined; }); }
    }, ...args.slice(1)]);
    // Code given as text cannot be wrapped.
    if (typeof run !== 'function' && !repeats) Reflect.apply(set, w, [fired, args[1]]);
    open.set(id, t);
    return id;
  };
  /** Vite and Next.js keep one open during development to load changed code. It has nothing to do with a tap. */
  const HMR = /\bvite-(hmr|ping)\b|\/webpack-hmr\b/;
  const set = w.setTimeout, frame = w.requestAnimationFrame, unframe = w.cancelAnimationFrame;
  w.setTimeout = wrap(set, add(set, false));
  w.setInterval = wrap(w.setInterval, add(w.setInterval, true));
  for (const n of ['clearTimeout', 'clearInterval']) { const f = w[n]; w[n] = wrap(f, (args) => { const t = open.get(+args[0]); if (t) { t.over = true; open.delete(+args[0]); } return Reflect.apply(f, w, args); }); }
  w.requestAnimationFrame = wrap(frame, (args) => {
    const run = args[0];
    if (typeof run !== 'function') return Reflect.apply(frame, w, args);
    const d = drawing ?? { first: running?.root.first ?? Date.now(), last: 0, open: 0 };
    d.open++;
    if (drawings.add(d).size > 1_000) drawings = new Set([...drawings].filter((o) => o.open || o.last > Date.now() - 60_000));
    const id: number = Reflect.apply(frame, w, [function (this: unknown, ...a: unknown[]) {
      waiting.delete(id); d.open--; d.last = Date.now(); drawing = d;
      try { return Reflect.apply(run, this, a); } finally { after(() => { if (drawing === d) drawing = undefined; }); }
    }]);
    waiting.set(id, d);
    return id;
  });
  w.cancelAnimationFrame = wrap(unframe, (args) => { const d = waiting.get(+args[0]); if (d) { d.open--; waiting.delete(+args[0]); } return Reflect.apply(unframe, w, args); });
  for (const n of ['WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'WebTransport', 'RTCPeerConnection', 'MediaRecorder']) if (w[n]) w[n] = new Proxy(w[n], { construct(t, args, nt) { if (!HMR.test(args.slice(0, 2).join(' '))) state.streams++; return Reflect.construct(t, args, nt); } });

  /** Something that the browser does for the app. Nothing is sent and no timer is set until it is done. What the app does with the result comes right after it. */
  const job = () => { const j = { at: Date.now() }; jobs.add(j); return () => { Reflect.apply(set, w, [() => jobs.delete(j), 100]); }; };
  const change = (o: any, names: string[], run: (f: any, self: unknown, args: any[]) => unknown) => { for (const n of names) if (typeof o?.[n] === 'function') o[n] = new Proxy(o[n], { apply: run }); };
  // The app gets the promise that follows, so that an error it does not handle is still reported.
  const follow = (p: Promise<unknown>, end: () => void) => p.then((v) => { end(); return v; }, (e) => { end(); throw e; });
  const works = (f: any, self: unknown, args: any[]) => { const end = job(); return follow(Reflect.apply(f, self, args), end); };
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
    if (typeof run !== 'function') return Reflect.apply(f, self, [run, ...rest]);
    const end = job();
    return Reflect.apply(f, self, [(...a: unknown[]) => { end(); return run(...a); }, ...rest]);
  });
  const ends = (o: EventTarget, names: string[]) => { const end = job(); for (const n of names) o.addEventListener(n, end, { once: true }); };
  change(w.FileReader?.prototype, ['readAsArrayBuffer', 'readAsBinaryString', 'readAsDataURL', 'readAsText'], (f, self, args) => { Reflect.apply(f, self, args); ends(self as FileReader, ['loadend']); });
  change(w.IDBDatabase?.prototype, ['transaction'], (f, self, args) => { const t: IDBTransaction = Reflect.apply(f, self, args); ends(t, ['complete', 'abort']); return t; });
  change(w.IDBFactory?.prototype, ['open', 'deleteDatabase'], (f, self, args) => { const r: IDBRequest = Reflect.apply(f, self, args); ends(r, ['success', 'error']); return r; });
  change(w.Geolocation?.prototype, ['getCurrentPosition'], (f, self, [found, failed, ...rest]) => {
    if (typeof found !== 'function') return Reflect.apply(f, self, [found, failed, ...rest]);
    const end = job(), then = (run: unknown) => (...a: unknown[]) => { end(); if (typeof run === 'function') run(...a); };
    return Reflect.apply(f, self, [then(found), then(failed), ...rest]);
  });
  // Nobody can tell from here when a service worker will answer.
  change(w.ServiceWorker?.prototype, ['postMessage'], (f, self, args) => { job(); return Reflect.apply(f, self, args); });
  change(w.Scheduler?.prototype, ['postTask'], (f, self, args) => { const t = timer(args[1]?.delay); return follow(Reflect.apply(f, self, args), () => { t.over = true; log(t.root.fires); }); });
  change(w.HTMLMediaElement?.prototype, ['play'], (f, self, args) => { sounds.add(self as HTMLMediaElement); return Reflect.apply(f, self, args); });
  change(w.BaseAudioContext?.prototype, ['decodeAudioData'], works);
  change(w.AbortSignal, ['timeout'], (f, self, args) => { const t = timer(args[0]), s: AbortSignal = Reflect.apply(f, self, args); s.addEventListener('abort', () => { t.over = true; log(t.root.fires); }); return s; });
  // The document does not list the animations inside shadow roots.
  change(w.Element.prototype, ['attachShadow'], (f, self, args) => { const root: ShadowRoot = Reflect.apply(f, self, args); shadows.push(new WeakRef(root)); return root; });

  /** A clock or a banner that was already running at the tap also asks whether the work is done in some apps. If it fired after the last answer and nothing was sent, it most likely does not. loops: how many of those are still running, with the drawings that never end. */
  function ask(since: number, heard: number): { due: number[]; last: number; streams: number; jobs: number; loops: number } {
    const old = (t: T) => t.root.first < since, now = Date.now();
    const live = all.filter((t) => !t.over), left = live.filter((t) => !(old(t) && t.root.fires.some((at) => at > heard)));
    // An animation that waits for its delay is running, too.
    const moving = [document, ...shadows.map((r) => r.deref())].flatMap((r) => r?.getAnimations() ?? []).filter((a) => a.playState === 'running').flatMap((a) => {
      const t = a.effect?.getComputedTiming(), spent = Number(t?.localTime) || 0, end = Number(t?.endTime);
      // Something that began to turn at the tap and never ends shows that the app is still working.
      return Number.isFinite(end) ? [now + Math.max(0, end - spent)] : end === Infinity && now - spent >= since - 50 ? [Infinity] : [];
    });
    if (moving.length) moved = now;
    const playing = [...sounds].flatMap((m) => m.ended ? (sounds.delete(m), []) : m.paused || m.loop ? [] : [Number.isFinite(m.duration) ? now + (m.duration - m.currentTime) * 1_000 / (m.playbackRate || 1) : Infinity]);
    const roots = [...new Set(all.map((t) => t.root))], fired = roots.flatMap((r) => r.first < since ? r.fires.filter((at) => at > heard).slice(0, 1) : r.fires.slice(-1));
    const drawn = [...drawings].filter((d) => d.first >= since).map((d) => d.open ? now : d.last);
    // The app hears of the end of an animation a moment later.
    return { due: [...left.map((t) => t.at + t.ms), ...moving, ...playing, ...(now < moved + 100 ? [moved + 100] : [])], last: Math.max(0, ...fired, ...drawn), streams: state.streams, jobs: [...jobs].filter((j) => j.at >= since).length, loops: live.length - left.length + [...drawings].filter((d) => d.first < since && d.open > 0).length };
  }
}
