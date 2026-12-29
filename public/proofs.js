import { longDate, shortDate } from "/rules/explain.ts";
import { pdf } from "/rules/pdf.ts";
import { RULES } from "/rules/rules.ts";
import { open, seal } from "/rules/seal.ts";
import { readNotes } from "/notes.js";
import { $, el } from "/result.js";

const KINDS = [
  { kind: "debit", name: "The money leaving", onPaper: "The money leaving my account", hint: "Your debit alert or statement" },
  { kind: "complaint", name: "Your message to the bank", onPaper: "My message to the bank", hint: "The email or chat you sent" },
  { kind: "reply", name: "What the bank said", onPaper: "What the bank said", hint: "Their reply, if you got one" },
];
const LONGEST = 2000;
const A4 = { width: 1654, height: 2339 }; // 200 dots per inch

const toJpeg = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), no) : no(new Error("This browser couldn't save the picture."))), "image/jpeg", 0.86));

/** Redraws a picture smaller. This also drops hidden details, like where a photo was taken. */
async function shrink(file) {
  const picture = await createImageBitmap(file).catch(() => { throw new Error("Pada can't open that file. Take a screenshot of it and add that instead."); });
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
  const canvas = el("canvas", { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return toJpeg(canvas);
}

async function call(path, key, type, body, more = {}) {
  let response;
  try {
    response = await fetch(path, { method: "POST", headers: { "content-type": type, authorization: `Bearer ${key}`, ...more }, body });
  } catch {
    throw new Error("Pada couldn't be reached. Check your connection and try again.");
  }
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

async function fetchPicture(key, kind) {
  const response = await call("/api/case/proof/open", key, "application/json", JSON.stringify({ kind }));
  const jpeg = await open(key, response.headers.get("x-half-key"), new Uint8Array(await response.arrayBuffer()));
  return createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }));
}

/** One sheet of paper with a pen that wraps long lines. */
function sheet() {
  const canvas = el("canvas", A4);
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, A4.width, A4.height);
  let y = 150;
  const write = (text, { size = 38, bold = false, face = "Atkinson", colour = "#181c3f", x = 130, after = 18 } = {}) => {
    pen.font = `${bold ? (face === "Shoulders" ? 800 : 700) : 400} ${size}px ${face}, sans-serif`;
    pen.fillStyle = colour;
    let line = "";
    const put = () => { y += size * 1.35; pen.fillText(line, x, y); };
    for (const word of text.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && pen.measureText(longer).width > A4.width - 130 - x) { put(); line = word; } else line = longer;
    }
    put();
    y += after;
  };
  return { canvas, pen, write, gap: (n) => { y += n; }, at: () => y };
}

const HEARD = { working: "The bank replied that it was still working on it", promised: "The bank replied with a promise to return it", arrived: "The bank replied that the money reached the other account", "says-back": "The bank replied that the money was returned", other: "The bank replied" };
function timeline(c) {
  return [
    [c.sentOn, c.shop ? "I paid a shop by UPI. The shop did not get it, but the money left my account" : "The transfer failed, but the money left my account"],
    [c.complainedOn, "I told my bank"],
    ...c.heard.map((h) => [HEARD[h.what] && h.day, HEARD[h.what]]),
    [c.pushedOn, "I followed up with my bank"],
    [c.escalatedOn, "I took it to the regulator"],
  ].filter(([day]) => day).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

export function cover(c, attached) {
  const { canvas, pen, write, gap, at } = sheet();
  const amount = c.amount ? `${c.country === "NG" ? "₦" : "₹"}${c.amount.toLocaleString(c.country === "NG" ? "en-NG" : "en-IN")}` : "";
  const what = c.shop ? "Failed UPI payment" : "Failed transfer";
  write(amount ? `${what} of ${amount}` : what, { size: 96, bold: true, face: "Shoulders", colour: "#232c86", after: 10 });
  write(`Record made on ${longDate(c.today)}`, { colour: "#535a86", after: 60 });
  write("What happened", { size: 50, bold: true, after: 14 });
  for (const [day, what] of timeline(c)) {
    write(longDate(day), { bold: true, after: -4 });
    write(what, { after: 26 });
  }
  gap(40);
  write("The rules", { size: 50, bold: true, after: 14 });
  for (const rule of Object.entries(RULES).filter(([id]) => id.startsWith(c.country.toLowerCase()) && id !== (c.shop ? "in-next-day" : "in-5-days")).map(([, r]) => r)) {
    write(rule.says, { after: -4 });
    write(rule.source, { size: 32, colour: "#535a86", after: 26 });
  }
  gap(40);
  write("Attached", { size: 50, bold: true, after: 14 });
  attached.forEach((name, i) => write(`${i + 1}. ${name}`, { after: 6 }));
  pen.fillStyle = "#c3c9ea";
  pen.fillRect(130, Math.max(at() + 50, 2130), A4.width - 260, 3);
  gap(Math.max(60, 2145 - at()));
  write("The dates and notes were recorded by the account holder. Prepared with Pada, which is not a bank or a regulator.", { size: 30, colour: "#535a86" });
  return canvas;
}

function picturePage(picture, title) {
  const { canvas, pen, write, at } = sheet();
  write(title, { size: 60, bold: true, face: "Shoulders", colour: "#232c86", after: 40 });
  const room = { width: A4.width - 260, height: A4.height - at() - 100 };
  const scale = Math.min(room.width / picture.width, room.height / picture.height, 2);
  pen.drawImage(picture, 130, at(), picture.width * scale, picture.height * scale);
  return canvas;
}

/** Calls and chats, on as many pages as they need. */
export function notePages(notes, title) {
  const pages = [];
  let page;
  const turn = (heading) => {
    page = sheet();
    pages.push(page.canvas);
    page.write(heading, { size: 60, bold: true, face: "Shoulders", colour: "#232c86", after: 40 });
  };
  for (const n of notes) {
    const lines = Math.ceil(n.words.length / 55) + n.words.split("\n").length + 2;
    if (!page || page.at() + lines * 52 > A4.height - 120) turn(page ? `${title}, continued` : title);
    page.write(n.title, { bold: true, after: 0 });
    for (const line of n.words.split("\n")) page.write(line, { after: 6 });
    page.gap(36);
  }
  return pages;
}

async function makeFile(c, key) {
  const added = KINDS.filter((k) => c.proofs.some((p) => p.kind === k.kind));
  await Promise.all(["400 38px Atkinson", "700 38px Atkinson", "800 96px Shoulders"].map((f) => document.fonts.load(f, "₦A1")));
  const pictures = await Promise.all(added.map((k) => fetchPicture(key, k.kind)));
  const attached = added.map((k) => k.onPaper);
  if (c.notes.length) attached.push("My record of calls, chats and visits");
  const canvases = [cover(c, attached), ...pictures.map((p, i) => picturePage(p, `${i + 1}. ${attached[i]}`)), ...notePages(await readNotes(c, key), `${attached.length}. ${attached.at(-1)}`)];
  const pages = [];
  for (const canvas of canvases) pages.push({ jpeg: await toJpeg(canvas), ...A4 });
  const link = el("a", { href: URL.createObjectURL(new Blob([pdf(pages)], { type: "application/pdf" })), download: `failed-transfer-${c.sentOn}.pdf` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Pictures that show what happened, and one button that turns them into a file for the regulator. */
export function renderProofs(box, c, key, changed) {
  const said = el("p", { className: "said", role: "status" });
  const busy = async (button, words, work) => {
    const before = button.textContent;
    button.textContent = words;
    box.toggleAttribute("inert", true);
    said.textContent = "";
    try {
      await work();
    } catch (error) {
      said.textContent = error.name === "OperationError" ? "That picture didn't open. It may have been changed." : error.message;
    }
    box.toggleAttribute("inert", false);
    button.textContent = before;
  };

  const rows = KINDS.map(({ kind, name, hint }) => {
    const saved = c.proofs.find((p) => p.kind === kind);
    const words = el("div", {}, el("strong", { textContent: name }), el("small", { textContent: saved ? `Locked and saved, ${shortDate(saved.day)}${saved.inBox ? ", in Box" : ""}` : hint }));
    if (saved) {
      const see = el("button", { className: "link", type: "button", textContent: "See it" });
      see.setAttribute("aria-label", `See it: ${name}`);
      see.addEventListener("click", () => busy(see, "Opening", async () => {
        const picture = await fetchPicture(key, kind);
        const canvas = el("canvas", { width: picture.width, height: picture.height });
        canvas.getContext("2d").drawImage(picture, 0, 0);
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", name);
        $("picture").replaceChildren(canvas);
        $("viewer").showModal();
      }));
      const remove = el("button", { className: "link", type: "button", textContent: "Remove" });
      remove.setAttribute("aria-label", `Remove: ${name}`);
      remove.addEventListener("click", () => busy(remove, "Removing", async () => changed(await (await call("/api/case/proof/remove", key, "application/json", JSON.stringify({ kind }))).json())));
      return el("li", { className: "saved" }, words, el("div", { className: "acts" }, see, remove));
    }
    const pick = el("input", { type: "file", accept: "image/*", id: `add-${kind}`, className: "unseen" });
    const label = el("label", { className: "button quiet dark", htmlFor: `add-${kind}`, textContent: "Add" });
    pick.setAttribute("aria-label", `Add a picture: ${name}`);
    pick.addEventListener("change", () => pick.files[0] && busy(label, "Locking", async () => {
      const { salt, sealed } = await seal(key, await shrink(pick.files[0]));
      changed(await (await call(`/api/case/proof/add?kind=${kind}`, key, "application/octet-stream", sealed, { "x-half-key": salt })).json());
    }));
    return el("li", {}, words, el("div", { className: "acts" }, pick, label));
  });

  const to = c.country === "NG" ? "the CBN" : "the RBI Ombudsman";
  const parts = [
    el("h2", { textContent: "Your proof" }),
    el("p", { textContent: `If this goes to ${to}, you'll need to show what happened. Add a screenshot of each.` }),
    el("ul", { className: "proofs" }, ...rows),
  ];
  if (c.proofs.length || c.notes.length) {
    const make = el("button", { className: "button", type: "button", textContent: "Make one file to send" });
    make.addEventListener("click", () => busy(make, "Making your file", async () => {
      await makeFile(c, key);
      said.textContent = `Your PDF is saved. Attach it when you write to ${to}.`;
    }));
    parts.push(make);
  }
  parts.push(said, el("p", { className: "fine", textContent: "Pictures are locked on your device first. Only your private link opens them." }));
  box.replaceChildren(...parts);
}
