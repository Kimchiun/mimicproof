/** How finely a place on a picture is told to the style sheet. */
export const PLACES = 20;

/**
 * The look of the report. Color is only used for results: green passed, orange recovered, red failed. Everything else is dark blue and white.
 * No style may be written on an element itself, since the security policy of the page only allows this one sheet.
 */
export const STYLE = `
:root { color-scheme:light dark; --bg:#eceff3; --card:#fff; --soft:#f3f6f9; --ink:#121b2d; --sub:#535e75; --line:#d8dee8; --edge:#78839a; --rail:#c3cbd8; --ok:#0f6b4a; --fix:#8a5000; --bad:#b3241a; --okdot:#14805a; --fixdot:#ad6500; --baddot:#c9342a; --offdot:#4a566e; --badbg:#fcefed; --fixbg:#fdf4e4; --offbg:#e9edf4; --focus:#1f5fd0; --shade:0 1px 2px #121b2d0d,0 6px 20px #121b2d0a }
@media (prefers-color-scheme:dark) { :root { --bg:#0d1320; --card:#161e2e; --soft:#1d2739; --ink:#e9eef7; --sub:#a5b0c5; --line:#2b374d; --edge:#7b88a2; --rail:#3b4963; --ok:#5fd3a6; --fix:#f1b457; --bad:#ff9087; --okdot:#18805b; --fixdot:#b87414; --baddot:#cf4037; --offdot:#5d6b87; --badbg:#2e1b21; --fixbg:#2a2317; --offbg:#1f2a3e; --focus:#8db8ff; --shade:none } }
* { box-sizing:border-box }
html { scroll-behavior:smooth; -webkit-text-size-adjust:100% }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.55 "Pretendard Variable",Pretendard,"Segoe UI",system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",Roboto,sans-serif; word-break:keep-all; overflow-wrap:anywhere }
h1,h2,h3,p,ul,ol,dl,dd,figure,pre { margin:0; padding:0 } ul,ol { list-style:none }
a { color:inherit } button { font:inherit; color:inherit }
:focus-visible { outline:3px solid var(--focus); outline-offset:2px; border-radius:6px }
.hide { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
.skip { position:absolute; left:16px; top:-60px; z-index:2; padding:8px 14px; background:var(--ink); color:var(--card); border-radius:8px } .skip:focus { top:12px }
.no { color:var(--bad) } .he { color:var(--fix) } .ok { color:var(--ok) }
code,pre,kbd { font-family:ui-monospace,"Cascadia Mono",Consolas,Menlo,"D2Coding",monospace }

.page { max-width:1080px; margin:0 auto; padding:18px 20px 64px } .page.many { max-width:1280px }
.top { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:10px; font-size:14px; color:var(--sub) }
.brand { display:flex; align-items:center; gap:9px; font-size:16px; font-weight:700; color:var(--ink) }
h1 { font-size:29px; line-height:1.25; letter-spacing:-.02em } h1 span { white-space:nowrap }
h1 small { font-size:17px; font-weight:400; letter-spacing:0 }
.run { margin:3px 0 16px; color:var(--sub); font-size:15px } .run + .run { margin-top:-12px }

.many .split { display:grid; grid-template-columns:276px minmax(0,1fr); gap:20px; align-items:start }
.side { position:sticky; top:16px; max-height:calc(100vh - 32px); overflow:auto; background:var(--card); border:1px solid var(--line); border-radius:12px; box-shadow:var(--shade) }
.side h2 { padding:13px 16px 9px; font-size:14px; color:var(--sub); letter-spacing:0 }
.side a { display:grid; grid-template-columns:18px minmax(0,1fr); gap:0 10px; padding:9px 16px; border-top:1px solid var(--line); text-decoration:none }
.side a:hover { background:var(--soft) } .side a:hover b { text-decoration:underline } .side a:focus-visible { outline-offset:-3px }
.side b { font-weight:600; line-height:1.4; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden } .side small { grid-column:2 }
.side .dot { margin-top:2px }
small,.small { font-size:14px; color:var(--sub) }

.dot { position:relative; flex:none; display:inline-block; width:18px; height:18px; border-radius:50%; background:var(--okdot); color:#fff; font:700 12px/18px system-ui,sans-serif; text-align:center }
.dot.failed { background:var(--baddot) } .dot.blocked,.dot.skipped { background:var(--offdot) } .dot.healed { background:var(--fixdot); border-radius:4px } .dot.not-run { background:none; border:2px solid var(--edge) }

article,.passes { background:var(--card); border:1px solid var(--line); border-radius:14px; box-shadow:var(--shade); overflow:hidden; margin-bottom:22px; scroll-margin-top:16px }
article:target { border-color:var(--edge) }
article > header { padding:16px 24px 17px; background:var(--badbg) } article.blocked > header,article.skipped > header { background:var(--offbg) }
.state { font-weight:700; font-size:15px }
h2 { font-size:23px; line-height:1.38; letter-spacing:-.012em; margin:1px 0 5px }
.about { color:var(--sub); font-size:15px }
.path { display:flex; flex-wrap:wrap; row-gap:8px; margin-top:13px } .path .dot { margin-right:9px } .path .dot + .dot::before { content:""; position:absolute; right:100%; top:8px; width:9px; height:2px; background:var(--rail) } .path .not-run + .dot::before { right:calc(100% + 2px); top:6px } .path .not-run.dot::before { right:calc(100% + 2px); top:6px }
.path .stop { box-shadow:0 0 0 2px var(--badbg),0 0 0 4px var(--baddot); margin:0 15px 0 6px } .blocked .path .stop { box-shadow:0 0 0 2px var(--offbg),0 0 0 4px var(--offdot) } .path .dot.stop::before,.path .stop + .dot::before { display:none }
.path.long .dot { width:10px; height:10px; margin-right:5px; font-size:0; line-height:10px } .path.long .dot + .dot::before { width:5px; top:4px } .path.long .not-run.dot::before { top:2px } .path.long .stop { width:14px; height:14px; margin:-2px 11px -2px 5px }

.body { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,43%); grid-template-rows:auto 1fr; gap:22px 30px; padding:20px 24px 24px } .body.alone { grid-template-columns:minmax(0,1fr) } figure { grid-column:2; grid-row:1/3 } .rest { grid-column:1; min-width:0 } .rest:empty { display:none } .rest > .part:first-child { margin-top:0 }
h3 { font-size:16px; line-height:1.4; margin-bottom:7px } .part { margin-top:24px } h3 .w,.row > summary .w { color:var(--sub); font-size:14px; font-weight:400 } h3 .w::before,.row > summary .w::before { content:"· " }
.next { background:var(--soft); border-radius:11px; padding:14px 18px 15px } .next ul { display:grid; grid-template-columns:fit-content(45%) minmax(0,1fr); gap:6px 14px; margin-top:9px } .next li { grid-column:1/-1; display:grid; grid-template-columns:auto minmax(0,1fr); grid-template-columns:subgrid }
.next dl { margin-top:9px } .next dt { color:var(--sub); font-size:14px } .next dd { margin-bottom:8px } .next dd .cmd { margin-top:3px }
.cmd { display:block; width:fit-content; max-width:100%; margin-top:10px; padding:5px 11px; background:var(--card); border:1px solid var(--line); border-radius:7px; font-size:13px; line-height:1.6; -webkit-user-select:all; user-select:all }
.list li { position:relative; padding:2px 0 2px 17px; white-space:pre-line } .list li::before { content:""; position:absolute; left:2px; top:12px; width:5px; height:5px; border-radius:50%; background:var(--edge) }
.errors li { padding:7px 0; border-top:1px solid var(--line); white-space:pre-line } .errors li:first-child { border:0; padding-top:0 } .errors b { margin-right:7px; font-size:14px } .errors small { display:block }

.steps li { position:relative; display:grid; grid-template-columns:24px 18px minmax(0,1fr) auto; gap:0 11px; padding:5px 0; line-height:1.45 }
.steps small { display:block; font-weight:400 } .steps .n { text-align:right; color:var(--sub); font-size:14px; line-height:23px; font-variant-numeric:tabular-nums } .steps .dot { width:12px; height:12px; margin:6px 3px 0; font-size:0 }
.steps li::before { content:""; position:absolute; left:43px; top:23px; bottom:-6px; width:2px; background:var(--rail) } .steps li:last-child::before { display:none } .steps .not-run .dot,.steps .dot.not-run { width:12px; height:12px }
.steps .t { color:var(--sub); font-size:14px; line-height:23px; white-space:nowrap; font-variant-numeric:tabular-nums } .steps .w { color:var(--sub); font-size:14px; white-space:nowrap } .steps .w::before { content:"· " }
.steps li.off { color:var(--sub) } .steps li.stop { margin:3px -10px 3px 0; padding:8px 10px 8px 0; font-weight:600; background:var(--badbg); border-radius:9px } .blocked .steps li.stop { background:var(--offbg) } .steps li.stop::before { left:43px; top:28px; bottom:-9px } .steps li.stop .t,.steps li.stop .w,.steps li.stop .n { font-weight:400; color:inherit }
.steps .stop .dot { box-shadow:0 0 0 2px var(--badbg),0 0 0 4px var(--baddot) } .blocked .steps .stop .dot { box-shadow:0 0 0 2px var(--offbg),0 0 0 4px var(--offdot) } .steps .stop em { font-style:normal; margin-right:4px } 

.frame { position:relative; display:grid; border:1px solid var(--line); border-radius:9px; background:var(--soft); overflow:hidden } .frame > * { grid-area:1/1; min-width:0 } .space { width:100%; height:auto; display:block; visibility:hidden } .frame.tall { max-width:300px }
.shot { display:block; position:static; inset:auto; width:auto; height:auto; margin:0; padding:0; border:0; overflow:visible; background:none; color:inherit } .shot div { position:relative } .shot img { display:block; width:100%; height:auto } .shot svg { position:absolute; inset:0; width:100%; height:100% } .shot button { display:none }
.shot rect { fill:none; vector-effect:non-scaling-stroke; stroke:#e5251b; stroke-width:3 } .shot rect.halo { stroke:#fff; stroke-width:7 }
.zoom { z-index:1; border:0; padding:0; background:none; cursor:zoom-in; display:flex; align-items:flex-end; justify-content:flex-end } .zoom span { margin:9px; padding:4px 11px; border-radius:7px; background:#121b2de0; color:#fff; font-size:13.5px } .zoom:focus-visible { outline-offset:-4px }
.shot:popover-open { display:grid; grid-template-columns:max-content; position:fixed; inset:0; margin:auto; width:fit-content; height:fit-content; max-width:98vw; max-height:98vh; overflow:auto; border-radius:10px; background:var(--card) } .shot:popover-open img { width:auto; max-width:96vw; max-height:92vh } .shot:popover-open div { width:fit-content; margin:0 auto } .shot:popover-open button { display:block; justify-self:start; position:sticky; left:50%; bottom:8px; translate:-50%; margin:8px 0; padding:5px 20px; border:1px solid var(--edge); border-radius:8px; background:var(--card); cursor:pointer } .shot::backdrop { background:#060a12c9 }
/* A picture that is larger than the window opens at the place that it is about. It is only held there for a moment, so that people can move it. */
.at { position:absolute; width:1px; height:1px; left:50%; top:0; pointer-events:none } ${Array.from({ length: PLACES + 1 }, (_, i) => `.x${i} { left:${(i * 100) / PLACES}% } .y${i} { top:${(i * 100) / PLACES}% }`).join(' ')}
figcaption { margin-top:8px } figcaption p + p { margin-top:3px }

details > summary { cursor:pointer } .dev { border-top:1px solid var(--line); padding:12px 24px } .dev summary { color:var(--sub); width:fit-content } .dev dl { display:grid; grid-template-columns:max-content minmax(0,1fr); gap:9px 20px; margin:13px 0 7px; font-size:14px } .dev dt { color:var(--sub) } .dev dd { min-width:0 } .dev code,.dev pre { font-size:13px; line-height:1.6 } .dev pre { white-space:pre-wrap } .dev .cmd { margin:0; background:var(--soft) }
.redo { border-top:1px solid var(--line); padding:11px 16px 13px; font-size:14px } .redo summary { color:var(--sub) } .redo .cmd { font-size:12.5px }

.passes > header { padding:16px 24px 13px } .passes h2 { font-size:19px } .passes.alone > header { padding-top:20px }
.row { border-top:1px solid var(--line) } .row > summary { display:grid; grid-template-columns:18px minmax(0,1fr) auto; gap:2px 12px; align-items:start; padding:10px 24px; list-style:none } .row > summary::-webkit-details-marker { display:none } .row > summary:hover { background:var(--soft) } .row > summary:focus-visible { outline-offset:-3px } .row > summary .dot { margin-top:3px } .row .t { color:var(--sub); font-size:14px; line-height:25px; white-space:nowrap; font-variant-numeric:tabular-nums } .row .tag { display:inline-block; margin-left:8px; padding:0 9px; border:1px solid var(--edge); border-radius:20px; font-size:13px; line-height:21px; color:var(--sub) }
.row > summary .t::after { content:""; display:inline-block; width:7px; height:7px; margin:0 2px 3px 12px; border:solid var(--sub); border-width:0 2px 2px 0; transform:rotate(45deg) } .row[open] > summary .t::after { transform:rotate(-135deg); margin-bottom:-1px } .row .in { padding:4px 24px 20px 54px } .row .in > .part:first-child { margin-top:8px }
.foot { color:var(--sub); font-size:14px }

@media (max-width:980px) { .many .split { grid-template-columns:minmax(0,1fr) } .side { position:static; max-height:none } }
@media (max-width:760px) {
  .page { padding:14px 12px 44px } h1 { font-size:24px } h2 { font-size:20px } .run { font-size:14px; margin-bottom:13px } .top { font-size:13px }
  .body { display:block; padding:16px } figure,.rest { margin-top:20px } article > header { padding:14px 16px 15px } .dev { padding:12px 16px } .dev dl { grid-template-columns:minmax(0,1fr); gap:2px } .dev dd { margin-bottom:10px }
  .next { padding:13px 14px } .passes > header { padding:14px 16px 11px } .row > summary { padding:10px 16px } .row .in { padding:2px 16px 18px } .path .dot { width:15px; height:15px; line-height:15px; font-size:10px; margin-right:7px } .path .dot + .dot::before { width:7px; top:6px } .path .not-run.dot::before { top:4px }
  .steps li { grid-template-columns:18px 18px minmax(0,1fr) auto; gap:0 8px } .steps li::before,.steps li.stop::before { left:34px } .steps .w { display:block } .steps .w::before { content:"" }
  .row .tag { display:block; width:fit-content; margin:3px 0 0 } .shot:popover-open img { max-width:none; max-height:none }
  .shot:popover-open { animation:start .1s } .at { scroll-snap-align:center }
}
@keyframes start { from,to { scroll-snap-type:both mandatory } }
@media (prefers-reduced-motion:reduce) { html { scroll-behavior:auto } }
@media (forced-colors:active) { .dot { border:2px solid CanvasText } .path .dot::before,.steps li::before { background:CanvasText } }
@media print { body { background:#fff } .page,.page.many { max-width:none; padding:0 } .side { position:static; max-height:none } .many .split { display:block } .zoom,.skip,.redo { display:none } article,.passes,.side { box-shadow:none; margin-bottom:16px } article > header,.next,.steps li { break-inside:avoid } details:not([open])::details-content { content-visibility:visible; display:block } * { print-color-adjust:exact; -webkit-print-color-adjust:exact } }
`;
