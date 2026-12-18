# Landing kit

How the RetroVerse Studios game sites are built, and a small tool that turns a project's markdown (manuals, hint books, stories, journals, the AI statement) into pages of its own site, in its own look, with a PDF to download where one is wanted. Readers stay on the game's site instead of landing on GitHub.

[`GUIDE.md`](GUIDE.md) says how a landing page is built and how to add document pages to a project. [`example/`](example/) is a small made-up project to copy from.

## Use

From the top of a project that has a `pages/pages.json`:

```sh
node ../landing-kit/pages.mjs          # build the pages
node ../landing-kit/pages.mjs check    # before a commit
```

It needs Node, [pandoc](https://pandoc.org/), and Chrome or Chromium for the PDFs (set `CHROME` if it is not in the usual place). It has no npm packages.

`node test.mjs` builds the example and checks the result.

## Who made this, and how

The kit was made with the help of generative AI models, under the direction of Michael Borck. [`AI-USE.md`](AI-USE.md) says which parts and how they are checked. More of the studio's work is at [2600.retroverse.studio](https://2600.retroverse.studio/).

## Licence

MIT. See [`LICENSE`](LICENSE).
