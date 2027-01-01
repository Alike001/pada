import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { addDays } from "./calendar.ts";
import { aloud, check, date, todayIn, view, type Input } from "./check.ts";
import { readCookie, sessions, type Keepers } from "./keeper.ts";
import { live } from "./live.ts";
import { readMail, type Inbox } from "./mailbox.ts";
import { PAGES, renderPage } from "./pages.ts";
import { keepProof, PROOFS, readProof, type Proof, type Vault } from "./proof.ts";
import { explainReply } from "./reply.ts";
import { WAYS, type Milestone, type Note, type Store, type Watched } from "./store.ts";
import { round, tellRestored } from "./round.ts";
import type { Hear, Say } from "./voice.ts";
import { waker } from "./wake.ts";
import { download, type Get } from "./rulewatch.ts";
import { invite, Refused, type Send } from "./watch.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
const JS = "text/javascript; charset=utf-8";

/** Every file the site can serve. Anything not listed here does not exist. */
function loadSite(): Map<string, { type: string; body: Buffer | string }> {
  const site = new Map<string, { type: string; body: Buffer | string }>();
  site.set("/style.css", { type: "text/css; charset=utf-8", body: read("../public/style.css") });
  for (const script of ["home", "start", "live", "proof", "case", "result", "proofs", "mine", "snow", "notes", "days", "keeper", "file"]) site.set(`/${script}.js`, { type: JS, body: read(`../public/${script}.js`) });
  for (const photo of ["waiting", "guessing", "asking", "happy"]) site.set(`/photos/${photo}.webp`, { type: "image/webp", body: read(`../public/photos/${photo}.webp`) });
  for (const logo of ["fly", "agentmail", "box", "deepgram", "workos"]) site.set(`/logos/${logo}.svg`, { type: "image/svg+xml", body: read(`../public/logos/${logo}.svg`) });
  site.set("/icon.svg", { type: "image/svg+xml", body: read("../public/icon.svg") });
  for (const font of ["body", "body-bold", "body-ext", "body-ext-bold", "sign", "danfo"]) {
    site.set(`/fonts/${font}.woff2`, { type: "font/woff2", body: read(`../public/fonts/${font}.woff2`) });
  }
  // The browser runs the same rule files the server does, so anyone can check them.
  for (const file of ["calendar", "rules", "decide", "explain", "message", "check", "bridge", "reply", "seal", "pdf"]) {
    site.set(`/rules/${file}.ts`, { type: JS, body: stripTypeScriptTypes(read(`./${file}.ts`).toString()) });
  }
  for (const path of Object.keys(PAGES)) site.set(path, { type: "text/html; charset=utf-8", body: withScripts(renderPage(path), site) });
  return site;
}

/** Names every script a page needs at the top, so a slow phone fetches them together and not one after another. */
function withScripts(html: string, site: Map<string, { body: Buffer | string }>): string {
  const needed = new Set([...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((m) => m[1]!));
  for (const file of needed) {
    for (const [, from] of String(site.get(file)!.body).matchAll(/^(?:import|export)\b[^;]*?"(\.?\/[^"]+)";/gm)) needed.add(from!.startsWith("./") ? `/rules/${from!.slice(2)}` : from!);
  }
  return html.replace('<link rel="stylesheet"', `${[...needed].map((file) => `<link rel="modulepreload" href="${file}">\n`).join("")}<link rel="stylesheet"`);
}

type Packed = { body: Buffer; etag: string; encoding?: "br" | "gzip" };
/** Packs each file the first time someone asks for it that way, and keeps the result. */
function packer() {
  const done = new Map<string, Packed>();
  return (path: string, file: { type: string; body: Buffer | string }, accept: string): Packed => {
    const encoding = !/^text|svg/.test(file.type) ? undefined : /\bbr\b/.test(accept) ? "br" : /\bgzip\b/.test(accept) ? "gzip" : undefined;
    const name = `${encoding} ${path}`;
    let packed = done.get(name);
    if (!packed) {
      const raw = Buffer.from(file.body);
      const body = encoding === "br" ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : encoding ? gzipSync(raw) : raw;
      packed = { body, encoding, etag: `"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"` };
      done.set(name, packed);
    }
    return packed;
  };
}

const HEADERS = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

/** Without an `address`, Pada has no mailbox and offers no email. */
type App = { now: () => Date; store: Store; send: Send; site: string; address?: string; inbox?: Inbox; vault?: Vault; hear?: Hear; say?: Say; keepers?: Keepers; open?: Get; catchUp?: (now: Date) => Promise<unknown> };
const ALARM_HAS_UNTIL = "08:30"; // in Lagos, where the alarm is set for 8:00
const lagosTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" });
const MAIL_EVERY_MS = 10_000;
const MILESTONES: Milestone[] = ["complained", "pushed", "escalated", "refunded"];
const MAX_BODY = 10_000;
const MAX_PICTURE = 3_000_000;
const MAX_NOTES = 30;
const MAX_LOCKED_NOTE = 6_000; // about 1,000 characters, locked
const VOICES_A_DAY = 200;
const SPOKEN_A_DAY = { oneCase: 20, everyone: 300 };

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
  if (Number(req.headers["content-length"]) > MAX_PICTURE) throw new HttpError(413, "That file is too big.");
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_PICTURE) throw new HttpError(413, "That file is too big.");
    parts.push(part);
  }
  return new Uint8Array(Buffer.concat(parts));
}

const readKind = (value: unknown): Proof => {
  if (!PROOFS.includes(value as Proof)) throw new HttpError(400, `kind must be one of: ${PROOFS.join(", ")}`);
  return value as Proof;
};

function readNote(body: Record<string, unknown>, sentOn: string, today: string): Omit<Note, "id"> {
  const { day, how, salt, sealed } = body;
  try {
    if (typeof day !== "string" || addDays(day, 0) !== day) throw new Error();
  } catch {
    throw new HttpError(400, "Pick the day it happened.");
  }
  if (day > today) throw new HttpError(400, "That day hasn't come yet.");
  if (day < sentOn) throw new HttpError(400, "That day is before the transfer.");
  if (!WAYS.includes(how as Note["how"])) throw new HttpError(400, `how must be one of: ${WAYS.join(", ")}`);
  if (typeof salt !== "string" || !/^[\w-]{22}$/.test(salt)) throw new HttpError(400, "The half key is missing.");
  if (typeof sealed !== "string" || !/^[\w-]{39,}$/.test(sealed)) throw new HttpError(400, "Write what they said first.");
  if (sealed.length > MAX_LOCKED_NOTE) throw new HttpError(400, "That note is too long. Keep it short.");
  return { day, how: how as Note["how"], salt, sealed };
}

const onlyText = (body: Record<string, unknown>): Input =>
  Object.fromEntries(Object.entries(body).filter((entry): entry is [string, string] => typeof entry[1] === "string"));

const hideEmail = (email: string) => `${email[0]}••${email.slice(email.indexOf("@"))}`;

export function app({ now, store, send, site: home, address, inbox, vault, hear, say, keepers, open = download, catchUp }: App) {
  const site = loadSite();
  const pack = packer();
  const wake = waker(open, now);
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
  let caughtUpAt = 0;
  /** If the morning alarm failed, a visit does its work. A failed try waits ten minutes. */
  const noticeMissedMorning = () => {
    const at = now();
    if (!catchUp || lagosTime.format(at) < ALARM_HAS_UNTIL || at.getTime() - caughtUpAt < 600_000) return;
    if (store.diary(1)[0]?.day === todayIn("NG", at)) return;
    caughtUpAt = at.getTime();
    catchUp(at).catch((error) => console.error("could not catch up:", error.name));
  };
  /** Counts recordings for one day, so nobody can run up the bill. It lives in memory only. */
  let spoken = { day: "", all: 0, by: new Map<string, number>() };
  const maySpeak = (id: string) => {
    const day = now().toISOString().slice(0, 10);
    if (spoken.day !== day) spoken = { day, all: 0, by: new Map() };
    const mine = (spoken.by.get(id) ?? 0) + 1;
    if (mine > SPOKEN_A_DAY.oneCase || spoken.all >= SPOKEN_A_DAY.everyone) return false;
    spoken.by.set(id, mine);
    spoken.all++;
    return true;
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
    return { ...view(c, todayIn(c.country, now())), ...facts, email: hideEmail(email), notices: store.notices(key), proofs: store.proofs(key), notes: store.notes(key), canSpeak: Boolean(hear), heard, forwardTo: inbox && address, onHold: [...store.held()].some((rule) => rule.startsWith(c.country.toLowerCase())) };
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

  /** A recording comes in, words go out. Pada keeps neither. */
  async function listen(req: IncomingMessage, res: ServerResponse) {
    const { found } = findCase(req);
    const type = (req.headers["content-type"] ?? "").split(";")[0]!.trim();
    if (!/^(audio|video)\/(webm|mp4|ogg|mpeg|wav|x-m4a|aac)$/.test(type)) throw new HttpError(415, "Send a recording.");
    const sound = await readBytes(req);
    if (sound.length < 100) throw new HttpError(400, "Pada didn't hear anything. Try again.");
    if (!hear) throw new HttpError(503, "Pada can't listen from here. You can type it instead.");
    if (!maySpeak(found.id)) throw new HttpError(429, "That is enough recordings for today. You can type it instead.");
    const words = await hear(sound, type).catch((error) => {
      console.error("not heard:", error.message);
      throw new HttpError(503, "Pada couldn't turn that into words just now. You can type it instead.");
    });
    json(res, 200, { words });
  }

  /** Sounds made today, by their words. The same answer is only made once. */
  let voices = { day: "", made: new Map<string, Promise<Uint8Array<ArrayBuffer>>>() };
  /** Reads out Pada's own answer to these dates. It never reads words that someone sends. */
  async function speak(query: string, req: IncomingMessage, res: ServerResponse) {
    const input = Object.fromEntries(new URLSearchParams(query));
    const today = todayIn(input.country ?? "", now());
    let text: string;
    try {
      const first = check(input, today);
      const did = (name: "pushed" | "escalated") => (input[name] ? date(name, input[name], today) : undefined);
      const [pushedOn, escalatedOn] = [did("pushed"), did("escalated")];
      text = aloud(first.action === "none" || !(pushedOn || escalatedOn) ? first
        : view({ country: input.country as Watched["country"], sentOn: input.sent!, shop: input.paid === "shop", complainedOn: input.complained || undefined, pushedOn, escalatedOn }, today));
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    if (!say) throw new HttpError(503, "Pada has no voice here. Your phone can read it instead.");
    const day = now().toISOString().slice(0, 10);
    if (voices.day !== day) voices = { day, made: new Map() };
    const { made } = voices;
    let sound = made.get(text);
    if (!sound) {
      if (made.size >= VOICES_A_DAY) throw new HttpError(429, "Pada has read enough for today. Your phone can read it instead.");
      sound = say(text);
      made.set(text, sound);
      sound.catch(() => made.delete(text)); // so the next person can try again
    }
    const bytes = await sound.catch((error) => {
      console.error("not read out:", error.message);
      throw new HttpError(503, "The voice can't be reached. Your phone can read it instead.");
    });
    const headers = { ...HEADERS, "content-type": "audio/mpeg", "cache-control": "private, max-age=3600", "accept-ranges": "bytes" };
    // iPhones ask for sound in pieces and refuse to play without them.
    const piece = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (!piece) return void res.writeHead(200, { ...headers, "content-length": bytes.length }).end(bytes);
    const from = Number(piece[1]);
    const to = Math.min(piece[2] ? Number(piece[2]) : Infinity, bytes.length - 1);
    if (from > to) return void res.writeHead(416, { ...HEADERS, "content-range": `bytes */${bytes.length}` }).end();
    res.writeHead(206, { ...headers, "content-range": `bytes ${from}-${to}/${bytes.length}`, "content-length": to - from + 1 }).end(bytes.subarray(from, to + 1));
  }

  const signedIn = sessions(now);
  const keeperOf = (req: IncomingMessage) => signedIn.find(readCookie(req.headers.cookie, "pada_keeper"));
  const cookie = (name: string, value: string, seconds: number, path: string) =>
    `${name}=${value}; HttpOnly; ${home.startsWith("https:") ? "Secure; " : ""}SameSite=Lax; Path=${path}; Max-Age=${seconds}`;
  const goTo = (res: ServerResponse, to: string, cookies: string[]) => {
    res.writeHead(302, { ...HEADERS, location: to, "cache-control": "no-store", "set-cookie": cookies });
    res.end();
  };

  /** The way in for keepers. WorkOS sends them back here with a code that works once. */
  async function enter(path: string, query: string, req: IncomingMessage, res: ServerResponse) {
    if (!keepers) throw new HttpError(404, "not found");
    if (path === "/keeper/in") {
      const { to, state, verifier } = keepers.door.start();
      return goTo(res, to, [cookie("pada_door", `${state}.${verifier}`, 600, "/keeper")]);
    }
    const shut = cookie("pada_door", "", 0, "/keeper");
    const given = new URLSearchParams(query);
    const [state, verifier] = (readCookie(req.headers.cookie, "pada_door") ?? "").split(".");
    const code = given.get("code");
    if (!state || !verifier || !code || given.get("state") !== state) return goTo(res, "/keeper#again", [shut]);
    try {
      const token = signedIn.begin(await keepers.door.who(code, verifier));
      return goTo(res, "/keeper", [shut, cookie("pada_keeper", token, 3600, "/")]);
    } catch (error) {
      console.error("keeper not let in:", (error as Error).message);
      return goTo(res, "/keeper#again", [shut]);
    }
  }

  /** A keeper read a changed page and says the rule is the same. */
  async function keep(path: string, req: IncomingMessage, res: ServerResponse) {
    const body = await readJson(req);
    if (path === "/api/keeper/out") {
      signedIn.end(readCookie(req.headers.cookie, "pada_keeper"));
      return json(res, 200, { signedIn: false });
    }
    if (path !== "/api/keeper/confirm") throw new HttpError(404, "not found");
    const id = keeperOf(req);
    if (!id) throw new HttpError(401, "Sign in first.");
    if (!keepers?.ids.includes(id)) throw new HttpError(403, "You are signed in, but you are not one of Pada's keepers.");
    if (!store.confirmPage(String(body.url), String(body.mark), id, todayIn("NG", now()))) throw new HttpError(409, "The page has changed again, or is already confirmed. Reload and read it once more.");
    json(res, 200, { confirmed: true });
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
        if (error instanceof Refused || /^(country|debited|paid|sent|complained|amount) |is not a real date$|^The complaint/.test(message)) throw new HttpError(400, message);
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
    } else if (path === "/api/case/note/add") {
      const note = readNote(body, found.sentOn, todayIn(found.country, now()));
      if (store.notes(key).length >= MAX_NOTES) throw new HttpError(400, `You have ${MAX_NOTES} notes already. Remove one first.`);
      store.addNote(key, note);
    } else if (path === "/api/case/note/remove") {
      store.dropNote(key, Number(body.id) || 0);
    } else if (path === "/api/case/delete") {
      store.remove(key);
      return json(res, 200, { deleted: true });
    } else throw new HttpError(404, "not found");
    json(res, 200, show(key, store.find(key)!));
  }

  function look(path: string, query: string, req: IncomingMessage, res: ServerResponse) {
    if (path === "/api/keeper") {
      const id = keeperOf(req);
      return json(res, 200, { canSignIn: Boolean(keepers), signedIn: Boolean(id), ...(id ? { keeper: keepers!.ids.includes(id), id } : {}) });
    }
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
    const packed = pack(path, file, String(req.headers["accept-encoding"] ?? ""));
    const kept = { etag: packed.etag, vary: "accept-encoding", "cache-control": /^\/(fonts|photos|logos)\//.test(path) ? "public, max-age=604800" : "no-cache" };
    if (String(req.headers["if-none-match"] ?? "").replaceAll("W/", "").includes(packed.etag)) return void res.writeHead(304, { ...HEADERS, ...kept }).end();
    res.writeHead(200, { ...HEADERS, "content-type": file.type, ...(packed.encoding ? { "content-encoding": packed.encoding } : {}), ...kept });
    res.end(packed.body);
  }

  return createServer(async (req, res) => {
    const [path = "/", query = ""] = (req.url ?? "/").split(/\?(.*)/s);
    noticeMissedMorning();
    try {
      if (req.method === "GET" && (path === "/keeper/in" || path === "/keeper/back")) await enter(path, query, req, res);
      else if (req.method === "GET" && path === "/api/voice") await speak(query, req, res);
      else if (req.method === "GET" || req.method === "HEAD") look(path, query, req, res);
      else if (req.method === "POST" && path === "/api/case/proof/add") await addPicture(query, req, res);
      else if (req.method === "POST" && path === "/api/wake") {
        await readJson(req);
        res.writeHead(200, { ...HEADERS, "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
        await wake((line) => void res.write(line + "\n"));
        res.end();
      }
      else if (req.method === "POST" && path === "/api/case/hear") await listen(req, res);
      else if (req.method === "POST" && path.startsWith("/api/keeper/")) await keep(path, req, res);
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
  const kit = live(true);
  if (kit.restored) tellRestored(kit).catch((error) => console.error("keeper not told:", error.name));
  app({ ...kit, catchUp: (now) => round(kit, now, true) }).listen(port, () => console.log(`Pada is listening on ${port}`));
}
