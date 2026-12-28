import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { check, todayIn, view, type Input } from "./check.ts";
import { live } from "./live.ts";
import { readMail, type Inbox } from "./mailbox.ts";
import { PAGES, renderPage } from "./pages.ts";
import { keepProof, PROOFS, readProof, type Proof, type Vault } from "./proof.ts";
import { explainReply } from "./reply.ts";
import type { Milestone, Store, Watched } from "./store.ts";
import { invite, Refused, type Send } from "./watch.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const JS = "text/javascript; charset=utf-8";

/** Every file the site can serve. Anything not listed here does not exist. */
function loadSite(): Map<string, { type: string; body: Buffer | string }> {
  const site = new Map<string, { type: string; body: Buffer | string }>();
  for (const path of Object.keys(PAGES)) site.set(path, { type: "text/html; charset=utf-8", body: renderPage(path) });
  site.set("/style.css", { type: "text/css; charset=utf-8", body: read("../public/style.css") });
  for (const script of ["home", "start", "live", "proof", "case", "result", "proofs", "mine", "snow"]) site.set(`/${script}.js`, { type: JS, body: read(`../public/${script}.js`) });
  for (const photo of ["waiting", "guessing", "asking", "happy"]) site.set(`/photos/${photo}.webp`, { type: "image/webp", body: read(`../public/photos/${photo}.webp`) });
  site.set("/icon.svg", { type: "image/svg+xml", body: read("../public/icon.svg") });
  for (const font of ["body", "body-bold", "body-ext", "body-ext-bold", "head", "head-ext", "danfo"]) {
    site.set(`/fonts/${font}.woff2`, { type: "font/woff2", body: read(`../public/fonts/${font}.woff2`) });
  }
  // The browser runs the same rule files the server does, so anyone can check them.
  for (const file of ["calendar", "rules", "decide", "explain", "message", "check", "bridge", "reply", "seal", "pdf"]) {
    site.set(`/rules/${file}.ts`, { type: JS, body: stripTypeScriptTypes(read(`./${file}.ts`).toString()) });
  }
  return site;
}

const HEADERS = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

/** Without an `address`, Pada has no mailbox and offers no email. */
type App = { now: () => Date; store: Store; send: Send; site: string; address?: string; inbox?: Inbox; vault?: Vault };
const MAIL_EVERY_MS = 10_000;
const MILESTONES: Milestone[] = ["complained", "pushed", "escalated", "refunded"];
const MAX_BODY = 10_000;
const MAX_PICTURE = 3_000_000;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Send JSON.");
  let text = "";
  for await (const part of req.setEncoding("utf8")) {
    text += part;
    if (text.length > MAX_BODY) throw new HttpError(413, "That is too much text.");
  }
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new HttpError(400, "Send a JSON object.");
}

async function readBytes(req: IncomingMessage): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(req.headers["content-length"]) > MAX_PICTURE) throw new HttpError(413, "That picture is too big.");
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_PICTURE) throw new HttpError(413, "That picture is too big.");
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts));
}

const readKind = (value: unknown): Proof => {
  if (!PROOFS.includes(value as Proof)) throw new HttpError(400, `kind must be one of: ${PROOFS.join(", ")}`);
  return value as Proof;
};

const onlyText = (body: Record<string, unknown>): Input =>
  Object.fromEntries(Object.entries(body).filter((entry): entry is [string, string] => typeof entry[1] === "string"));

const hideEmail = (email: string) => `${email[0]}••${email.slice(email.indexOf("@"))}`;

export function app({ now, store, send, site: home, address, inbox, vault }: App) {
  const site = loadSite();
  let readAt = 0;
  let reading: Promise<void> | undefined;
  /** Looks for forwarded replies, at most once every few seconds however many pages ask. */
  const checkMail = () => {
    if (!inbox || reading || Date.now() - readAt < MAIL_EVERY_MS) return reading;
    readAt = Date.now();
    reading = readMail(store, inbox, send, now())
      .catch((error) => console.error("inbox not read:", error.name))
      .finally(() => { reading = undefined; });
    return reading;
  };
  const json = (res: ServerResponse, status: number, body: unknown, anyone = false) => {
    res.writeHead(status, {
      ...HEADERS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(anyone ? { "access-control-allow-origin": "*" } : {}),
    });
    res.end(JSON.stringify(body, null, 2));
  };

  /** What the person sees about their own case. */
  const show = (key: string, c: Watched) => {
    const { id, email, ...facts } = c;
    const heard = store.events(key).map(({ day, what }) => ({ day, what, means: explainReply(what, c, todayIn(c.country, now())) }));
    return { ...view(c, todayIn(c.country, now())), ...facts, email: hideEmail(email), notices: store.notices(key), proofs: store.proofs(key), heard, forwardTo: address };
  };

  const findCase = (req: IncomingMessage) => {
    const key = req.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const found = store.find(key);
    if (!found) throw new HttpError(404, "There is no case here. It may have been deleted.");
    return { key, found };
  };

  /** A picture arrives already locked by the browser. Pada can't open it from what it stores. */
  async function addPicture(query: string, req: IncomingMessage, res: ServerResponse) {
    const { key, found } = findCase(req);
    const kind = readKind(new URLSearchParams(query).get("kind"));
    const salt = String(req.headers["x-half-key"] ?? "");
    if (!/^[\w-]{22}$/.test(salt)) throw new HttpError(400, "The half key is missing.");
    const sealed = await readBytes(req);
    if (sealed.length < 29) throw new HttpError(400, "The picture is empty.");
    try {
      await keepProof(store, vault, key, kind, salt, sealed, todayIn(found.country, now()));
    } catch (error) {
      if (error instanceof Refused) throw new HttpError(400, error.message);
      throw error;
    }
    json(res, 200, show(key, store.find(key)!));
  }

  async function change(path: string, req: IncomingMessage, res: ServerResponse) {
    const body = await readJson(req);
    if (path === "/api/cases") {
      let key: string;
      try {
        key = await invite(store, send, onlyText(body), now(), home);
      } catch (error) {
        const { message, name } = error as Error;
        // Reasons about the person's own answers are safe to show. Mail trouble is not theirs to fix.
        if (error instanceof Refused || /^(country|debited|sent|complained|amount) |is not a real date$|^The complaint/.test(message)) throw new HttpError(400, message);
        console.error("invite failed:", name);
        throw new HttpError(502, "The email could not be sent. Try again in a few minutes.");
      }
      return json(res, 202, { key });
    }

    const { key, found } = findCase(req);
    if (path === "/api/case/open") {
      if (store.proves(key, typeof body.yes === "string" ? body.yes : "")) store.confirm(key, now());
    }
    else if (path === "/api/case/mail") await checkMail();
    else if (path === "/api/case/did") {
      const what = body.what as Milestone;
      if (!MILESTONES.includes(what)) throw new HttpError(400, `what must be one of: ${MILESTONES.join(", ")}`);
      store.record(key, what, body.undo === true ? null : todayIn(found.country, now()));
    } else if (path === "/api/case/proof/open") {
      const got = await readProof(store, vault, key, readKind(body.kind)).catch(() => {
        throw new HttpError(503, "Your picture is safe in Box, but Box can't be reached right now. Try again later.");
      });
      if (!got) throw new HttpError(404, "There is no picture here.");
      res.writeHead(200, { ...HEADERS, "content-type": "application/octet-stream", "cache-control": "no-store", "x-half-key": got.salt });
      return res.end(got.sealed);
    } else if (path === "/api/case/proof/remove") {
      store.dropProof(key, readKind(body.kind));
    } else if (path === "/api/case/delete") {
      store.remove(key);
      return json(res, 200, { deleted: true });
    } else throw new HttpError(404, "not found");
    json(res, 200, show(key, store.find(key)!));
  }

  function look(path: string, query: string, res: ServerResponse) {
    if (path === "/api/check") {
      const input = Object.fromEntries(new URLSearchParams(query));
      try {
        return json(res, 200, check(input, todayIn(input.country ?? "", now())), true);
      } catch (error) {
        return json(res, 400, { error: (error as Error).message }, true);
      }
    }
    if (path === "/api/diary") return json(res, 200, { canWatch: Boolean(address), mornings: store.diary(), sources: store.sources() }, true);
    const file = site.get(path);
    if (!file) return json(res, 404, { error: "not found" });
    res.writeHead(200, { ...HEADERS, "content-type": file.type, "cache-control": /^\/(fonts|photos)\//.test(path) ? "public, max-age=604800" : "no-cache" });
    res.end(file.body);
  }

  return createServer(async (req, res) => {
    const [path = "/", query = ""] = (req.url ?? "/").split(/\?(.*)/s);
    try {
      if (req.method === "GET" || req.method === "HEAD") look(path, query, res);
      else if (req.method === "POST" && path === "/api/case/proof/add") await addPicture(query, req, res);
      else if (req.method === "POST") await change(path, req, res);
      else throw new HttpError(405, "Use GET or POST.");
    } catch (error) {
      if (error instanceof HttpError) return json(res, error.status, { error: error.message });
      console.error("request failed:", (error as Error).name);
      if (!res.headersSent) json(res, 500, { error: "Something went wrong. Try again." });
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 8080);
  app({ now: () => new Date(), ...live() }).listen(port, () => console.log(`Pada is listening on ${port}`));
}
