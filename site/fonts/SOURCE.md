# Fonts

All of these are licensed under the SIL Open Font License 1.1, which allows bundling them with a website. The license texts are in this folder.

| File | Family | From |
|---|---|---|
| `atkinson-hyperlegible-next-latin-wght-normal.woff2` | Atkinson Hyperlegible Next, variable 200 to 800 | npm `@fontsource-variable/atkinson-hyperlegible-next` 5.3.1 |
| `atkinson-hyperlegible-mono-latin-wght-normal.woff2` | Atkinson Hyperlegible Mono, variable 200 to 800 | npm `@fontsource-variable/atkinson-hyperlegible-mono` 5.3.1 |
| `mimicproof-korean-wght-normal.woff2` | A cut-down copy of Pretendard, variable. It holds only the Korean letters on this page, which are listed in `korean-letters.txt` | npm `pretendard` 1.3.9, cut and renamed by `tools/letters.py` |

The two Atkinson files are unmodified. Pretendard is a reserved name, so the changed copy does not use it.

Original projects: <https://github.com/orioncactus/pretendard>, <https://github.com/googlefonts/atkinson-hyperlegible-next> and <https://github.com/googlefonts/atkinson-hyperlegible-next-mono>.

Why these: MimicProof checks what people can actually see, and this family was drawn so that letters are hard to mistake for one another. Those files hold Latin letters only. Japanese and Chinese use the reader's own system font, because a font with those letters is many times larger.
