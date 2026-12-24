# The MimicProof homepage

Double-click `index.html`. There is nothing to build, install or start, and the page loads nothing from outside this folder.

| File | What it is |
|---|---|
| `index.html` | The page and **every English word on it** |
| `words/` | The same words in Korean, Japanese and Chinese |
| `style.css`, `page.js` | How it looks, and how the recorded runs are played back. No words in here |
| `runs.js`, `shots/` | What the real tool printed and what the screen showed. Written by `tools/record.ts`, which films `examples/shop-web`; never edited by hand |
| `fonts/` | Three fonts, with their [source and licenses](fonts/SOURCE.md) |
| `tests/` | The homepage tested with MimicProof itself |
| `tools/` | For people who change the page. Visitors do not need it |

## After changing something

Run these from the top folder of the repository, after `npm install`.

```sh
node site/tools/check.ts    # opens the page in Chrome at 320, 375, 768 and 1440 pixels, light and dark
node site/tools/follow.ts   # does what the page says in an empty folder: installs from npm, runs the first test and the TypeScript example
node site/tests/run.ts      # tests the page with MimicProof
```

`check.ts` looks at sideways overflow, contrast (WCAG AA), the keyboard, reduced motion, requests to the outside, console errors, and whether every quoted message is really in a recorded run. It saves pictures to `site/preview/`, which is not committed.

When the messages of the tool change, or the example shop does, record again:

```sh
node site/tools/record.ts   # runs the real command 17 times, about a minute
```

Then run `check.ts`. It names every quote in `index.html` that no longer matches.

## Languages

English is in `index.html`. Korean, Japanese and Simplified Chinese are in `words/ko.js`, `words/ja.js` and `words/zh.js`, and open with `index.html?lang=ko` or from the menu. The keys are the `data-t` values in `index.html`.

- After changing an English text, change it in the three files too. `check.ts` finds missing texts, and code, links and quotes that differ from the English. It cannot tell whether a translation still says the same thing.
- After changing the Korean, run `python site/tools/letters.py <PretendardVariable.ttf>`. The page carries only the Korean letters it uses. `check.ts` says so when one is missing.
- To add a language, add a file to `words/`, a link to the menu in `index.html`, a line for its letters in `style.css`, and its name to `LANGS` in `check.ts`.

Test files and terminal output stay in English in every language, because they are recordings.

## Publishing

The page is at https://mimicproof.vercel.app (Vercel project `mimicproof`). The old address, https://questproof.vercel.app, only sends people there (Vercel project `questproof`). Keep that project: without it, old links stop working.

Nothing is published automatically. To publish a change, run the checks above, then:

```sh
node site/tools/gather.ts <new folder>            # copies only what visitors need
cd <new folder>
vercel deploy --prod --yes --project mimicproof
```

Back in the repository, check the published page the same way as the file:

```sh
node site/tools/check.ts https://mimicproof.vercel.app/
```

`gather.ts` also writes the rules that make the browser refuse anything from outside the site. Publish from the gathered folder, not from `site/`: it has no Git history, so the names and addresses in it are not uploaded.

## Before this version goes online

This branch describes the page for the day `mimicproof@alpha` is on npm and the repository is public. Publish it only after both are true, and after trying the steps under "On your own site" with the package from npm.

- The page says the code is under the Apache License 2.0. Check that `LICENSE` is in the top folder and that `package.json` says `"license": "Apache-2.0"`.
- Check the Node.js version in `start.need` against `engines` in `package.json`.

## Still to change on the page

- Update the list under `status` when something on it changes. The README in the top folder is the reference.
- Once the page has its own domain, add `<link rel="canonical">` and a picture for link previews (`og:image`). Both need the full address.
