# How AI was used to make the landing kit

Some people in the Atari 2600 scene would rather not use tools made with AI, or build on them. This page is here so they can decide with the facts in front of them.

## What generative AI models did

- Wrote the tool, [`pages.mjs`](pages.mjs), and its test, [`test.mjs`](test.mjs).
- Wrote the made-up example project in [`example/`](example/), with its text, its little picture and its look.
- Wrote [`GUIDE.md`](GUIDE.md), from how the studio's sites were already being built, and this README.

## What I did

I asked for the kit: I wanted readers to stay in each game's world instead of being sent to GitHub to read a manual or a story, with a PDF to keep where it makes sense. I decide what goes into it. I am a long-time watcher of the 2600 scene who makes things with AI, not an expert.

## What AI did not make

- [pandoc](https://pandoc.org/), by John MacFarlane and contributors, which reads the markdown.
- Chrome, which prints the PDFs.
- Node.js, which runs the tool.

## How the work is checked

I check the kit by looking at the pages it makes on the game sites, in the browser. I do not review the code line by line; the automated checks below do that job.

`node test.mjs` builds the example in a scratch folder and checks that the title, contents, links, pictures, tables and PDF come out right; that building twice changes nothing; and that the check catches a page out of date, a link to our own markdown on GitHub, a link to a missing page and a link to a missing place on a page.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/landing-kit/issues) or send a pull request.

## The project history

Every commit carries a co-author line that names the model which helped.
