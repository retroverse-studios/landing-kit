# How a RetroVerse landing page is built

Each game or tool has its own small website. It should feel like a place in that game's world, from the first page to the last thing a reader opens. This guide says how the sites are put together, so each new one starts the same way.

## The site

- Everything the site serves sits in one folder, `site/`, as plain HTML, CSS and pictures. There is no build step on the server.
- A GitHub Pages workflow publishes `site/` whenever something in it changes on `main`. `site/CNAME` holds the address, such as `twenty-seven-fields.retroverse.studio`.
- The site's look lives in one stylesheet, `site/style.css`, which every page links. The landing page and the document pages share it, so a change of colour reaches them all.
- Every page must work on a phone: no sideways scrolling, and buttons big enough to tap.

## Its own world

Each site picks colours, type and pictures from its own game: the walking map of *Twenty-Seven Fields*, or the night sea of a lighthouse. A reader should be able to tell which game they are in without reading the title.

## Documents stay on the site

Manuals, hint books, stories, comics, journals, design notes and the AI statement are written in markdown in the repository. Readers should not be sent to GitHub to read them. `pages.mjs` turns each one into a page of the site, in the site's own look:

- The markdown stays the source. The page is made from it, so the two cannot drift apart.
- Things people may want to keep or print (a manual, a hint book, a companion book, comics) also get a **Download PDF** button. The PDF is made from the page itself, so it has the same type and colours.
- In a PDF, anything folded away on the page (a hint behind a click) is printed open, since paper cannot be clicked.
- The AI statement and the journal get a page, but no PDF.
- Links to code and folders may still go to GitHub. That is where code belongs.

## The AI statement

Every landing page says, in a short section or in the footer, that the work is made with the help of generative AI models, and links to the project's `ai-use.html` page, made from `AI-USE.md`. The cartridge or app itself does not carry the statement.

## Adding document pages to a project

1. Move the landing page's `<style>` into `site/style.css` and link it, if it is not there already.
2. Copy `example/pages/template.html` to the project's `pages/template.html`. Give it the landing page's own header bar, footer and fonts. Add styles for `.doc-head`, `.doc-wrap`, `.doc`, `.toc` and `.pdf` to `style.css`, with print styles that hide the header bar and buttons. `twenty-seven-fields` is a full example.
   A dark site needs `color-scheme: light` in its print styles, or Chrome paints the PDF's margins dark.

   A printed page is narrower than 800 pixels, so the site's phone styles also apply in a PDF. Give document-only parts class names of their own, so a phone rule meant for the landing page does not reach them.
3. List the documents in `pages/pages.json`:

   ```json
   {
     "repo": "https://github.com/retroverse-studios/the-game",
     "pages": [
       { "from": "AI-USE.md", "to": "ai-use.html" },
       { "from": "MANUAL.md", "to": "manual.html", "toc": 2, "pdf": true }
     ]
   }
   ```

   A page the site makes some other way, such as a manual written in HTML or built by the project's own script, can still get a PDF: add `"print": ["manual.html"]` and put a link to `manual.pdf` on the page yourself.

   `to` defaults to the file's name in lower case. `toc` adds a list of contents (2 for main headings, 3 to include the next level down). `pdf` adds the PDF.
4. From the top of the project, run `node ../landing-kit/pages.mjs`.
5. Change the site's links from GitHub to the new pages.
6. Run `node ../landing-kit/pages.mjs check` before each commit that changes the site.

## What the template can use

| Slot | What goes in it |
| --- | --- |
| `{{title}}` | The document's first heading, which is taken out of the text |
| `{{plainTitle}}` | The same, with no markup, for `<title>` |
| `{{description}}` | The `description` from `pages.json`, or the document's first sentence |
| `{{toc}}`, `{{tocClass}}` | The list of contents, and ` has-toc` when there is one |
| `{{content}}` | The document |
| `{{pdf}}` | The **Download PDF** link, when the page has one |
| `{{from}}`, `{{repo}}` | The markdown file's path, and the repository's address |
| `{{name}}` | The page's file name without `.html`, for a class that styles one page differently |

## What the check looks for

- Every page is up to date with its markdown file, and every PDF with its page.
- No page of the site links to the project's own markdown on GitHub. Other people's projects are theirs to show as they like.
- Every link inside the site reaches a file, and every `#place` on a page exists.

## How links in the markdown are treated

Markdown in the repository is written for GitHub, with links relative to the file. On the site:

- A link to another document that has a page goes to that page.
- A picture is copied to `site/assets/pages/` and shown.
- Anything else, such as code or a folder, goes to the file on GitHub.
- A link to markdown that has no page is reported, so you can add it to `pages.json` or accept the GitHub link.
