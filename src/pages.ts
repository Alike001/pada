import { readFileSync } from "node:fs";
import { bridge, DANFO } from "./bridge.ts";
import { RULES } from "./rules.ts";
import { ahead } from "./check.ts";
import { longDate, play } from "./explain.ts";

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
  "/keeper": { title: "The rule keeper: Pada", description: "When an official rule page changes, a named person must read it before Pada writes to anyone.", file: "keeper", script: "keeper" },
  "/questions": { title: "Questions about Pada", description: "Privacy, limits and what Pada can and can't do.", file: "questions" },
  "/case": { title: "Your case: Pada", description: "Your private Pada case.", file: "case", script: "case", private: true },
};

const MENU = [["/live", "At work"], ["/proof", "Proof"], ["/questions", "Questions"]] as const;

/** The maker's own case. The home page plays these two weeks as if the money had stayed away. */
export const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000 } as const;
/** What really happened: it came back on the bank's first working day. */
export const REAL_BACK = "2026-12-29";

const plain = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** The message Pada really writes on the last calendar page. */
function letter(): string {
  const { subject, body } = ahead(REAL, REAL.sentOn).find((s) => s.action === "push")!.message;
  return plain(`${subject}\n\n${body}`);
}

/** The rules Pada reads again each morning, in its own rulebook's words. */
const rulebook = () => Object.entries(RULES).filter(([id]) => id.startsWith("ng"))
  .map(([, r]) => `<p><strong>${plain(r.says)}</strong><small>${plain(r.source)}. Read by us on ${longDate(r.checkedOn)}.</small></p>`).join("");

/** The same bridge at midnight on New Year's Eve. */
const midnight = () => bridge(play(REAL, REAL.sentOn, 15), "2027-01-01", 760)
  .replace("<svg ", '<svg preserveAspectRatio="xMidYMid slice" ').replaceAll('id="dawn"', 'id="late"').replaceAll("#dawn", "#late");

export function renderPage(path: string): string {
  const page = PAGES[path]!;
  const body = readFileSync(new URL(`../public/pages/${page.file}.html`, import.meta.url), "utf8")
    .replace("<!--bridge-->", () => bridge(play(REAL, REAL.sentOn, 15), REAL.sentOn))
    .replace("<!--bus-->", DANFO)
    .replace("<!--rules-->", rulebook)
    .replace("<!--midnight-->", midnight)
    .replace("<!--letter-->", letter);
  const menu = MENU.map(([href, name]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ""}>${name}</a>`).join("\n      ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<meta name="description" content="${page.description}">${page.private ? '\n<meta name="robots" content="noindex">' : ""}
<meta name="theme-color" content="#ffc52e">
<link rel="icon" href="/icon.svg">
<link rel="preload" href="/fonts/sign.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
</head>
<body class="page-${page.file}">
<a class="skip" href="#main">Skip to the page</a>
<header class="bar">
  <a class="name" href="/">Pada</a>
  <nav aria-label="Main">
      ${menu}
  </nav>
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
