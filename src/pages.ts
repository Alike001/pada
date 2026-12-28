import { readFileSync } from "node:fs";
import { bridge } from "./bridge.ts";
import { play } from "./explain.ts";

type Page = { title: string; description: string; file: string; script?: string; private?: true };

export const PAGES: Record<string, Page> = {
  "/": {
    title: "Pada: know when to follow up with your bank",
    description: "Transfer failed and the money is gone? Pada counts the bank's days, tells you when to wait and when to follow up, and proves why.",
    file: "home",
    script: "home",
  },
  "/start": { title: "Check my transfer: Pada", description: "Answer a few short questions and find out what to do today.", file: "start", script: "start" },
  "/live": { title: "Pada at work", description: "What Pada did each morning, and one real case.", file: "live", script: "live" },
  "/proof": { title: "Check Pada yourself", description: "The official rules behind every answer, and a way to test them.", file: "proof", script: "proof" },
  "/questions": { title: "Questions about Pada", description: "Privacy, limits and what Pada can and can't do.", file: "questions" },
  "/case": { title: "Your case: Pada", description: "Your private Pada case.", file: "case", script: "case", private: true },
};

const MENU = [["/live", "At work"], ["/proof", "Proof"], ["/questions", "Questions"]] as const;

/** The maker's own case. The home page plays these two weeks. */
export const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24" } as const;

/** Pada's name, standing where the city was, with snow on every ledge. */
const NAME = ["snow-cap", "letters"].map((part) => `<text class="${part}" x="750" y="${part === "letters" ? 212 : 198}" textLength="1240" lengthAdjust="spacingAndGlyphs">PADA</text>`).join("");

/** The page ends where the journey does: the new year, and the bus across the bridge. */
const ENDING = `<section class="last snowy">
  <h2>Money gone? Start here.</h2>
  <a class="button" href="/start">Check my transfer</a>
  <div class="scene arrived night">${bridge(play(REAL, REAL.sentOn, 15), REAL.sentOn)
    .replaceAll('id="dawn"', 'id="morning"').replaceAll("#dawn", "#morning")
    .replace('viewBox="0 0 1500 350"', 'viewBox="0 -300 1500 650"')
    .replace('<g class="pillars">', `<g class="wordmark">${NAME}</g><g class="pillars">`)}</div>
</section>
`;

export function renderPage(path: string): string {
  const page = PAGES[path]!;
  const body = readFileSync(new URL(`../public/pages/${page.file}.html`, import.meta.url), "utf8")
    .replace("<!--bridge-->", () => bridge(play(REAL, REAL.sentOn, 15), REAL.sentOn))
    .replace("<!--ending-->", () => ENDING);
  const menu = MENU.map(([href, name]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ""}>${name}</a>`).join("\n      ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<meta name="description" content="${page.description}">${page.private ? '\n<meta name="robots" content="noindex">' : ""}
<meta name="theme-color" content="#c3d6ff">
<link rel="icon" href="/icon.svg">
<link rel="preload" href="/fonts/head.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
</head>
<body class="page-${page.file}">
<a class="skip" href="#main">Skip to the page</a>
<header class="bar">
  <a class="name" href="/"><img src="/icon.svg" alt="" width="38" height="38">Pada</a>
  <nav aria-label="Main">
      ${menu}
  </nav>
  <button class="snow-switch" id="snow" type="button" role="switch" aria-checked="false" hidden><span>Let it snow</span><i></i></button>
  <a class="button small" id="my-case" href="/start">Check my transfer</a>
</header>
<main id="main"${path === "/start" ? ' class="snowy"' : ""}>
${body}</main>
<footer>
  <nav aria-label="More pages"><a href="/">Home</a> ${menu}</nav>
  <p><strong>Pada</strong> is Yoruba for “come back”. It is independent, and not a bank or a regulator.</p>
  <p>Runs on a Fly.io Sprite. Built for Hack-mas 2026.</p>
</footer>
<script type="module" src="/mine.js"></script>
<script type="module" src="/snow.js"></script>
${page.script ? `<script type="module" src="/${page.script}.js"></script>\n` : ""}</body>
</html>
`;
}
