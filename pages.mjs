#!/usr/bin/env node
// Turns a project's markdown files into pages of its own site, in the site's
// own look, with a PDF to download where the project asks for one.
//
//   node ../landing-kit/pages.mjs            build the pages
//   node ../landing-kit/pages.mjs check      fail if a page is out of date,
//                                            or a site page links to markdown
//                                            on GitHub
//
// Run it from the top of a project. It reads pages/pages.json (see GUIDE.md).
// Needs pandoc. PDFs need Chrome (set CHROME to its path if it is elsewhere).

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync,
  readdirSync, statSync, rmSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, relative, resolve, extname, basename, posix } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

const root = resolve(process.argv[3] || ".");
const mode = process.argv[2] || "build";
if (!["build", "check"].includes(mode)) {
  console.error("usage: pages.mjs [build|check] [project folder]");
  process.exit(2);
}

const confPath = join(root, "pages", "pages.json");
if (!existsSync(confPath)) {
  console.error(`No pages/pages.json in ${root}. GUIDE.md says how to start one.`);
  process.exit(2);
}
const conf = JSON.parse(readFileSync(confPath, "utf8"));
const site = join(root, conf.site || "site");
const repo = (conf.repo || "").replace(/\/$/, "");
const branch = conf.branch || "main";
const template = readFileSync(join(root, "pages", conf.template || "template.html"), "utf8");
const assetDir = conf.assets || "assets/pages";

// Which markdown file becomes which page: "AI-USE.md" -> "ai-use.html".
const pages = (conf.pages || []).map(p => ({
  ...p,
  from: posix.normalize(p.from),
  to: p.to || basename(p.from, ".md").toLowerCase() + ".html",
}));
const pageFor = new Map(pages.map(p => [p.from, p.to]));

const problems = [];
const written = [];

for (const page of pages) {
  const md = readFileSync(join(root, page.from), "utf8");
  let html = execFileSync("pandoc", ["-f", "gfm", "-t", "html5", "--wrap=none"],
    { input: md, encoding: "utf8", maxBuffer: 64 << 20 });

  // The first heading is the page's title; the template places it.
  let title = page.title;
  html = html.replace(/<h1[^>]*>([\s\S]*?)<\/h1>\s*/, (_, inner) => {
    title ||= inner;
    return "";
  });
  title ||= basename(page.from, ".md");
  const plainTitle = title.replace(/<[^>]+>/g, "");

  html = rewriteLinks(html, page);
  const toc = page.toc ? contents(html, page.toc) : "";

  let pdfLink = "";
  if (page.pdf) {
    const pdfName = page.to.replace(/\.html$/, ".pdf");
    pdfLink = `<a class="pdf" href="${pdfName}" download>Download PDF</a>`;
  }

  const filled = fill(template, {
    title, plainTitle,
    description: escapeAttr(page.description || firstSentence(html)),
    toc, tocClass: toc ? " has-toc" : "", content: html, pdf: pdfLink,
    repo, from: page.from, name: page.to.replace(/\.html$/, ""),
  });
  const out = join(site, page.to);
  const old = existsSync(out) ? readFileSync(out, "utf8") : null;
  if (mode === "check") {
    if (old !== filled) problems.push(`${page.to} is out of date with ${page.from}: run pages.mjs`);
  } else if (old !== filled) {
    writeFileSync(out, filled);
    written.push(page.to);
  }

  if (page.pdf) pdfFor(filled, page.to);
}

// A page the site makes some other way can still have a PDF printed from it.
for (const to of conf.print || []) {
  const file = join(site, to);
  if (!existsSync(file)) { problems.push(`"print" names ${to}, which is not in the site`); continue; }
  pdfFor(readFileSync(file, "utf8"), to);
}

function pdfFor(html, to) {
  const pdfOut = join(site, to.replace(/\.html$/, ".pdf"));
  const stamp = hash(html + readAll(site, "css"));
  const stampFile = join(root, "pages", ".pdf-stamps.json");
  const stamps = existsSync(stampFile) ? JSON.parse(readFileSync(stampFile, "utf8")) : {};
  const fresh = existsSync(pdfOut) && stamps[to] === stamp;
  if (mode === "check") {
    if (!fresh) problems.push(`${relative(site, pdfOut)} is out of date: run pages.mjs`);
  } else if (!fresh) {
    // On paper nothing can be unfolded, so everything folded is open.
    const print = join(site, dirname(to), `.print-${basename(to)}`);
    writeFileSync(print, html.replace(/<details(?![^>]*\bopen\b)/g, "<details open"));
    try { printPdf(print, pdfOut); } finally { rmSync(print, { force: true }); }
    stamps[to] = stamp;
    writeFileSync(stampFile, JSON.stringify(stamps, null, 2) + "\n");
    written.push(relative(site, pdfOut));
  }
}

// No page of the site should send a reader to this project's markdown on
// GitHub. Other projects' are for their own sites to show.
const owner = repo;
for (const f of owner ? htmlFiles(site) : []) {
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/href="(https:\/\/github\.com\/[^"]*\/blob\/[^"]*\.md)(#[^"]*)?"/g)) {
    if (!m[1].startsWith(owner + "/")) continue;
    problems.push(`${relative(root, f)} links to ${m[1]}: render it with pages.mjs and link the page`);
  }
}

// Every link inside the site must reach a file, and a #place on it.
const ids = new Map();
const idsOf = f => {
  if (!ids.has(f)) {
    const text = existsSync(f) ? readFileSync(f, "utf8") : "";
    ids.set(f, new Set([...text.matchAll(/\b(?:id|name)="([^"]+)"/g)].map(m => m[1])));
  }
  return ids.get(f);
};
for (const f of htmlFiles(site)) {
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const url = m[1];
    if (/^([a-z]+:|\/\/|data:)/i.test(url) || url === "" || url.includes("{{")) continue;
    const [path, frag] = url.split("#");
    const target = path ? resolve(dirname(f), decodeURI(path.split("?")[0])) : f;
    const file = existsSync(target) && statSync(target).isDirectory() ? join(target, "index.html") : target;
    if (!existsSync(file)) {
      problems.push(`${relative(root, f)} links to ${url}, which is not in the site`);
    } else if (frag && file.endsWith(".html") && !idsOf(file).has(decodeURIComponent(frag))) {
      problems.push(`${relative(root, f)} links to ${url}, but that page has no #${frag}`);
    }
  }
}

if (mode === "build") {
  console.log(written.length ? `Wrote ${written.join(", ")}` : "Pages already up to date.");
}
if (problems.length) {
  console.log(problems.map(p => "  " + p).join("\n"));
  if (mode === "check") process.exit(1);
} else if (mode === "check") {
  console.log(`ok: ${pages.length} pages up to date, no links to markdown on GitHub`);
}

// ---------------------------------------------------------------------------

// Links in a markdown file are written for GitHub, relative to the file.
// On the site: another rendered file becomes its page, a picture is copied
// next to the pages, and anything else (code, folders) goes to GitHub.
function rewriteLinks(html, page) {
  const here = posix.dirname(page.from);
  return html.replace(/(href|src)="([^"]*)"/g, (whole, attr, url) => {
    if (/^([a-z]+:|#|\/\/|mailto:)/i.test(url)) return whole;
    const [path, hash = ""] = url.split(/(?=#)/);
    const target = posix.normalize(posix.join(here, decodeURI(path)));
    if (pageFor.has(target)) return `${attr}="${pageFor.get(target)}${hash}"`;
    const abs = join(root, target);
    const siteDir = (conf.site || "site") + "/";
    if (target.startsWith(siteDir) && existsSync(abs) && statSync(abs).isFile()) {
      return `${attr}="${posix.relative(siteDir, target)}${hash}"`;
    }
    if (attr === "src" && existsSync(abs) && statSync(abs).isFile()) {
      const name = target.replace(/\//g, "-");
      mkdirSync(join(site, assetDir), { recursive: true });
      copyFileSync(abs, join(site, assetDir, name));
      return `${attr}="${assetDir}/${name}"`;
    }
    if (!repo) {
      problems.push(`${page.from} links to ${url}, which is not on the site; set "repo" in pages.json`);
      return whole;
    }
    const kind = existsSync(abs) && statSync(abs).isDirectory() ? "tree" : "blob";
    if (!existsSync(abs)) problems.push(`${page.from} links to ${url}, which does not exist`);
    if (target.endsWith(".md")) {
      problems.push(`${page.from} links to ${target}, which has no page: add it to pages.json, or accept the GitHub link`);
    }
    return `${attr}="${repo}/${kind}/${branch}/${target.replace(/\/$/, "")}${hash}"`;
  });
}

function contents(html, depth) {
  const levels = depth === true ? 2 : Number(depth);
  const items = [];
  for (const m of html.matchAll(/<h([2-6])[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g)) {
    if (Number(m[1]) > levels) continue;
    items.push(`<li class="l${m[1]}"><a href="#${m[2]}">${m[3].replace(/<(?!\/?(em|code|i|b)\b)[^>]+>/g, "")}</a></li>`);
  }
  return items.length ? `<nav class="toc" aria-label="Contents"><ol>${items.join("")}</ol></nav>` : "";
}

function fill(t, values) {
  return t.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in values ? values[k] : `{{${k}}}`));
}

function firstSentence(html) {
  const p = html.match(/<p>([\s\S]*?)<\/p>/);
  if (!p) return "";
  const text = p[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return text.length > 200 ? text.slice(0, 197).replace(/\s\S*$/, "") + "…" : text;
}

function escapeAttr(s) {
  return s.replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, "&amp;").replace(/"/g, "&quot;");
}

function hash(s) { return createHash("sha256").update(s).digest("hex").slice(0, 16); }

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith("._") || name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...htmlFiles(p));
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

function readAll(dir, ext) {
  return listFiles(dir).filter(f => extname(f) === "." + ext).sort()
    .map(f => readFileSync(f, "utf8")).join("");
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith("._")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

function printPdf(htmlPath, pdfPath) {
  const chrome = process.env.CHROME || [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome", "/usr/bin/chromium",
  ].find(existsSync);
  if (!chrome) throw new Error("PDFs need Chrome: set CHROME to its path");
  const profile = mkdtempSync(join(tmpdir(), "pages-chrome-"));
  try {
    execFileSync(chrome, [
      "--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`,
      "--no-pdf-header-footer", "--virtual-time-budget=10000",
      `--print-to-pdf=${pdfPath}`, "file://" + htmlPath,
    ], { stdio: "ignore", timeout: 120000 });
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
  if (!existsSync(pdfPath)) throw new Error(`Chrome made no PDF for ${htmlPath}`);
}
