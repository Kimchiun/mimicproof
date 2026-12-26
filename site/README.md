# The MimicProof homepage

Double-click `index.html`. There is nothing to build, install or start, and the page loads nothing from outside this folder. Opened this way it plays recorded runs. The bench, where people break the shop and the engine tests it in the browser, needs a web address: `node site/tools/serve.ts`.

| File | What it is |
|---|---|
| `index.html` | The page and **every English word on it** |
| `words/` | The same words in Korean, Japanese and Chinese |
| `style.css`, `page.js` | How it looks, and how the recorded runs are played back. No words in here |
| `lab.js` | The bench, and the test that the page runs on itself. No words in here either |
| `live/` | The engine of MimicProof and the example shop, for the bench. Made by `tools/live.ts`; never edited by hand |
| `runs.js`, `shots/` | What the real tool printed, what the screen showed, and the report of one run. Written by `tools/record.ts`, which films `examples/shop-web`; never edited by hand |
| `share.png` | The picture next to a link to the page in chat apps. Drawn by `tools/share.ts` from the words and colors of the page |
| `fonts/` | Three fonts, with their [source and licenses](fonts/SOURCE.md) |
| `tests/` | The homepage tested with MimicProof itself |
| `tools/` | For people who change the page. Visitors do not need it |

## After changing something

Run these from the top folder of the repository, after `npm install`.

```sh
node site/tools/check.ts    # opens the page in Chrome at 320, 375, 768 and 1440 pixels, light and dark, as a file and live
node site/tools/follow.ts   # does what the page says in an empty folder: installs from npm, looks at the page, runs the first test and the TypeScript example
node site/tests/run.ts      # tests the page with MimicProof
```

`check.ts` looks at sideways overflow, contrast (WCAG AA), the keyboard, reduced motion, requests to the outside, console errors, whether every quoted message is really in a recorded run, and whether the engine in the browser gives the same reason as the installed tool for seven bugs. It saves pictures to `site/preview/`, which is not committed.

When the messages of the tool change, or the example shop does, record again:

```sh
node site/tools/record.ts   # runs the real command 18 times, about a minute
```

The bench runs the engine that people get from npm, so make it again when a new version is published, from the source of that version:

```sh
node site/tools/live.ts <folder with the source of that version>
```

Only the driver is written for the page (`tools/live/`). It opens the shop in a frame and sends the clicks and keys itself, where the installed tool uses the mouse and keyboard of Chrome. It cannot take pictures of the screen. The page says so.

The fruit in the shop is drawn by a program, so there is no photo to license. To draw it again, on a computer with a graphics card:

```sh
node site/tools/fruit.ts <new folder>
node site/tools/fruit.ts <that folder> into examples/shop-web/index.html
```

Then run `check.ts`. It names every quote in `index.html` that no longer matches.

## Languages

English is in `index.html`. Korean, Japanese and Simplified Chinese are in `words/ko.js`, `words/ja.js` and `words/zh.js`, and open with `index.html?lang=ko` or from the menu. The keys are the `data-t` values in `index.html`.

- After changing an English text, change it in the three files too. `check.ts` finds missing texts, and code, links and quotes that differ from the English. It cannot tell whether a translation still says the same thing.
- After changing the Korean, run `python site/tools/letters.py <PretendardVariable.ttf>`. The page carries only the Korean letters it uses. `check.ts` says so when one is missing.
- To add a language, add a file to `words/`, a link to the menu in `index.html`, a line for its letters in `style.css`, and its name to `LANGS` in `check.ts`.

Test files and terminal output stay in English in every language, because they are recordings.

## Publishing

The page is at https://mimicproof.js.org (Vercel project `mimicproof`). The name comes from [js.org](https://js.org), in the line `mimicproof` of its `cnames_active.js`. Keep `// noCF` in that line: through Cloudflare, browsers stop with `ERR_TOO_MANY_REDIRECTS`. js.org does not allow sending people from there to another address.

https://mimicproof.vercel.app sends people to the page, by a rule that `gather.ts` writes. The npm package links to it, so keep it. The first address, https://questproof.vercel.app, also only sends people on (Vercel project `questproof`). Keep that project: without it, old links stop working.

Nothing is published automatically. To publish a change, run the checks above, then:

```sh
node site/tools/gather.ts <new folder>            # copies only what visitors need
cd <new folder>
vercel deploy --prod --yes --project mimicproof
```

Back in the repository, check the published page the same way as the file:

```sh
node site/tools/check.ts https://mimicproof.js.org/
```

`gather.ts` also writes the rules that make the browser refuse anything from outside the site. They come from `policy.ts`, and `serve.ts` sends the same ones, so the checks notice when a rule stops the page. Publish from the gathered folder, not from `site/`: it has no Git history, so the names and addresses in it are not uploaded.

## Before publishing a new version

- The page describes the version on npm, not the code on `main`. Change it when that version is published.
- Make the engine of the bench again, as above.
- Check the Node.js version in `start.need` against `engines` in `package.json`.

## Still to change on the page

- Update the list under `status` when something on it changes. The README in the top folder is the reference.
