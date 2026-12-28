import { readFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { check, todayIn } from "./check.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const JS = "text/javascript; charset=utf-8";

/** Every file the site can serve. Anything not listed here does not exist. */
function loadSite(): Map<string, { type: string; body: Buffer | string }> {
  const site = new Map<string, { type: string; body: Buffer | string }>();
  site.set("/", { type: "text/html; charset=utf-8", body: read("../public/index.html") });
  site.set("/style.css", { type: "text/css; charset=utf-8", body: read("../public/style.css") });
  site.set("/page.js", { type: JS, body: read("../public/page.js") });
  site.set("/icon.svg", { type: "image/svg+xml", body: read("../public/icon.svg") });
  for (const font of ["body", "body-bold", "body-ext", "body-ext-bold", "numerals"]) {
    site.set(`/fonts/${font}.woff2`, { type: "font/woff2", body: read(`../public/fonts/${font}.woff2`) });
  }
  // The browser runs the same rule files the server does, so anyone can check them.
  for (const file of ["calendar", "rules", "decide", "explain", "message", "check"]) {
    site.set(`/rules/${file}.ts`, { type: JS, body: stripTypeScriptTypes(read(`./${file}.ts`).toString()) });
  }
  return site;
}

const HEADERS = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

export function app(now: () => Date) {
  const site = loadSite();
  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { ...HEADERS, "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-store" });
    res.end(JSON.stringify(body, null, 2));
  };

  return createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "only GET is supported" });
    const query = (req.url ?? "/").indexOf("?");
    const path = query < 0 ? req.url! : req.url!.slice(0, query);

    if (path === "/api/check") {
      const input = Object.fromEntries(new URLSearchParams(query < 0 ? "" : req.url!.slice(query)));
      try {
        return json(res, 200, check(input, todayIn(input.country ?? "", now())));
      } catch (error) {
        return json(res, 400, { error: (error as Error).message });
      }
    }

    const file = site.get(path);
    if (!file) return json(res, 404, { error: "not found" });
    res.writeHead(200, { ...HEADERS, "content-type": file.type, "cache-control": path.startsWith("/fonts/") ? "public, max-age=604800" : "no-cache" });
    res.end(file.body);
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 8080);
  app(() => new Date()).listen(port, () => console.log(`Pada is listening on ${port}`));
}
