// Builds the example in a scratch copy and checks what pages.mjs made.
//   node test.mjs        (needs pandoc and Chrome)

import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tool = join(here, "pages.mjs");
const dir = mkdtempSync(join(tmpdir(), "landing-kit-test-"));
cpSync(join(here, "example"), dir, { recursive: true, filter: s => !s.split("/").pop().startsWith("._") });

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const run = mode => {
  try { return { code: 0, out: execFileSync("node", [tool, mode, dir], { encoding: "utf8" }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) }; }
};
let c, c0;
const read = f => readFileSync(join(dir, "site", f), "utf8");

try {
  const built = run("build");
  ok(built.code === 0, "build runs");
  const manual = read("manual.html");
  ok(/<h1>The Lighthouse Manual<\/h1>/.test(manual), "the first heading becomes the page title");
  ok(manual.includes("<title>The Lighthouse Manual · The Lighthouse</title>"), "the browser tab gets the title");
  ok(!/<h1[^>]*id=/.test(manual), "the heading is not repeated in the text");
  ok(manual.includes('href="notes.html#the-stairs"'), "a link to another rendered file goes to its page");
  ok(manual.includes('href="https://github.com/retroverse-studios/lighthouse/blob/main/src/lamp.asm"'), "a link to code goes to GitHub");
  ok(manual.includes('href="index.html"'), "a link to a file in the site goes to it there");
  ok(manual.includes('src="assets/pages/art-lamp.png"') && existsSync(join(dir, "site/assets/pages/art-lamp.png")), "a picture is copied beside the pages");
  ok(/<table>[\s\S]*Trim the wick/.test(manual), "tables come through");
  ok(manual.includes('<nav class="toc"') && manual.includes('href="#controls"'), "the contents list is made");
  ok(manual.includes('doc-wrap has-toc'), "the page knows it has contents");
  ok(manual.includes('content="Keep the lamp lit until the ships are home.'), "the description is the first sentence");
  ok(manual.includes('<a class="pdf" href="manual.pdf" download>'), "the page offers its PDF");
  const pdf = existsSync(join(dir, "site/manual.pdf")) ? readFileSync(join(dir, "site/manual.pdf")) : Buffer.alloc(0);
  ok(pdf.subarray(0, 5).toString() === "%PDF-" && pdf.length > 5000, "the PDF is made");
  const notes = read("notes.html");
  ok(notes.includes('href="manual.html"') && !notes.includes('class="pdf"'), "a page without a PDF offers none");
  ok(!notes.includes('has-toc'), "a page without contents has no contents column");

  ok(existsSync(join(dir, "site/poster.pdf")), "a page made another way gets its PDF too");
  ok(run("check").code === 0, "check passes on what was built");
  ok(/already up to date/.test(run("build").out), "building twice changes nothing");

  const stamp = readFileSync(join(dir, "site/manual.pdf"));
  writeFileSync(join(dir, "MANUAL.md"), readFileSync(join(dir, "MANUAL.md"), "utf8") + "\nOne more line.\n");
  ok(run("check").code === 1, "check fails when a markdown file has changed");
  run("build");
  ok(!readFileSync(join(dir, "site/manual.pdf")).equals(stamp), "the PDF is made again when the text changes");

  const index = read("index.html");
  const poster = read("poster.html");
  writeFileSync(join(dir, "site/poster.html"), poster.replace("</main>", "<p>More.</p></main>"));
  c0 = run("check");
  ok(c0.code === 1 && /poster.pdf is out of date/.test(c0.out), "check finds a printed page that has changed since its PDF");
  writeFileSync(join(dir, "site/poster.html"), poster);
  writeFileSync(join(dir, "site/index.html"), index.replace("</main>",
    '<a href="https://github.com/retroverse-studios/lighthouse/blob/main/MANUAL.md">x</a></main>'));
  c = run("check");
  ok(c.code === 1 && /links to https:\/\/github.com\/retroverse-studios\/lighthouse\/blob\/main\/MANUAL.md/.test(c.out), "check finds our markdown on GitHub");

  writeFileSync(join(dir, "site/index.html"), index.replace("</main>",
    '<a href="https://github.com/someone-else/thing/blob/main/README.md">x</a></main>'));
  ok(run("check").code === 0, "other people's markdown on GitHub is left alone");

  writeFileSync(join(dir, "site/index.html"), index.replace("</main>", '<a href="missing.html">x</a></main>'));
  c = run("check");
  ok(c.code === 1 && /missing.html, which is not in the site/.test(c.out), "check finds a link to a missing page");

  writeFileSync(join(dir, "site/index.html"), index.replace("</main>", '<a href="manual.html#nowhere">x</a></main>'));
  c = run("check");
  ok(c.code === 1 && /has no #nowhere/.test(c.out), "check finds a link to a missing place on a page");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "all ok");
process.exit(failed ? 1 : 0);
