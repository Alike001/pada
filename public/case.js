import { daysBetween } from "/rules/calendar.ts";
import { shortDate } from "/rules/explain.ts";
import { $, celebrate, drawBridge, el, renderResult } from "/result.js";
import { drop, keep, mine, pointHome } from "/mine.js";
import { renderNotes } from "/notes.js";
import { renderProofs } from "/proofs.js";

// The key stays after the # in the link, which browsers never send to a server on their own.
const link = new URLSearchParams(location.hash.slice(1));
let key = link.get("case") ?? "";
const SENT = { complain: "complained", push: "pushed", escalate: "escalated" };
let latest;
let last;

async function ask(path, body = {}) {
  $("error").hidden = true;
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    const reply = await response.json();
    if (response.status === 404) { drop(key); pointHome(); }
    if (!response.ok) throw new Error(reply.error);
    return reply;
  } catch (error) {
    $("error").textContent = error instanceof TypeError ? "Pada couldn't be reached. Check your connection and try again." : error.message;
    $("error").hidden = false;
  }
}

function show(c) {
  if (!c) return void ($("loading").hidden = true);
  latest = c;
  $("loading").hidden = true;
  $("case").hidden = false;
  const unclear = c.notices.some((n) => n.state !== "sent");
  const back = Boolean(c.refundedOn);
  const asleep = !back && !c.confirmed;
  $("watching").dataset.resting = back || asleep;
  $("state").textContent = back ? "Pada has stopped watching" : asleep ? "Pada can't email you yet" : "Pada is watching";
  $("status").textContent = back ? "It will forget this case in 30 days, or now if you delete it." : asleep ? "It starts watching once you tap the link in your email." : `It will email ${c.email} when there is something to do.${unclear ? " One email may not have reached you, so check here too." : ""}`;
  $("hold").hidden = !c.onHold || back;
  $("todo").hidden = !asleep;
  $("todo-text").textContent = `Open the email we sent to ${c.email} and tap the link, so Pada can tell you when it's time. Check spam too. If you don't, this case is forgotten in 2 days.`;
  countdown();
  $("scene").hidden = !c.days.length;
  if (c.days.length) drawBridge($("scene"), c.days, c.refundedOn ?? c.today, c.country);
  if (back) {
    const sent = [c.complainedOn, c.pushedOn, c.escalatedOn].filter(Boolean).length;
    const took = daysBetween(c.sentOn, c.refundedOn);
    c = { ...c, because: `It took ${took === 1 ? "1 day" : `${took} days`} and ${sent === 1 ? "1 message" : `${sent} messages`}. There is nothing left to send.` };
  }
  renderResult($("result"), c, c, $("scene"));
  $("sent").hidden = !SENT[c.action];
  $("sent").textContent = c.action === "complain" ? "I told my bank" : "I sent it";
  $("refunded").hidden = back;
  $("undo").hidden = !last;
  $("tell").textContent = back ? "Pressed by mistake?" : "Tell Pada what happened";
  $("tell").parentElement.hidden = back && !last;
  $("notes").hidden = back;
  renderNotes($("notes"), latest, key, show);
  $("proofs").hidden = back;
  renderProofs($("proofs"), latest, key, show);
  $("heard").hidden = !c.forwardTo || back;
  $("forward").replaceChildren("Forward their email to ", el("a", { href: `mailto:${c.forwardTo}`, textContent: c.forwardTo }), ` from ${c.email}. Pada tells you what it means, then deletes it.`);
  $("replies").replaceChildren(...c.heard.toReversed().map((r) => el("li", {}, el("small", { textContent: shortDate(r.day) }), r.means)));
}

/** Pada wakes at 8:00 in Lagos, which is 7:00 UTC all year. */
function countdown() {
  if (!latest || latest.refundedOn || !latest.confirmed) return void ($("look").textContent = "");
  const next = new Date();
  next.setUTCHours(7, 0, 0, 0);
  if (next <= new Date()) next.setUTCDate(next.getUTCDate() + 1);
  const minutes = Math.ceil((next - Date.now()) / 60_000);
  const hours = Math.floor(minutes / 60);
  $("look").textContent = `It looks again in ${hours ? `${hours} h ` : ""}${minutes % 60} min.`;
}
setInterval(countdown, 20_000);

const did = async (what) => {
  const reply = await ask("/api/case/did", { what });
  if (reply) last = what;
  if (reply) show(reply);
};
$("sent").addEventListener("click", () => did(SENT[latest.action]));
$("refunded").addEventListener("click", async () => {
  await did("refunded");
  if (!latest.refundedOn) return;
  scrollTo({ top: 0, behavior: "smooth" });
  celebrate();
});
$("undo").addEventListener("click", async () => {
  const reply = await ask("/api/case/did", { what: last, undo: true });
  if (reply) last = undefined;
  if (reply) show(reply);
});
$("delete").addEventListener("click", async () => {
  if (!(await ask("/api/case/delete"))) return;
  leave("Your case is deleted.");
});

function leave(words) {
  drop(key);
  delete $("notes").dataset.ready;
  key = "";
  pointHome();
  $("case").hidden = true;
  $("loading").textContent = words;
  $("loading").hidden = false;
  scrollTo(0, 0);
}
$("forget").addEventListener("click", () => leave("This device has forgotten your case. The link in your email still opens it."));
$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(`${location.origin}/case#case=${key}`);
  $("copy").textContent = "Copied. Keep it private";
});

async function start() {
  const c = await ask("/api/case/open", { yes: link.get("yes") ?? "" });
  if (c) {
    const kept = keep({ key, country: c.country, sentOn: c.sentOn, amount: c.amount });
    $("again").hidden = !kept;
    if (kept) history.replaceState(null, "", "/case"); // the key doesn't stay in the address bar
    pointHome();
  }
  show(c);
}
addEventListener("hashchange", () => location.reload());

const cases = mine();
if (!key && cases.length === 1) key = cases[0].key;
if (key) await start();
else {
  $("loading").hidden = true;
  $(cases.length ? "which" : "none").hidden = false;
  $("choices").replaceChildren(...cases.map((c) => {
    const button = el("button", { type: "button", textContent: `${c.amount ? `${c.country === "NG" ? "₦" : "₹"}${c.amount.toLocaleString("en")}, ` : ""}${shortDate(c.sentOn)}` });
    button.addEventListener("click", () => { key = c.key; $("which").hidden = true; start(); });
    return button;
  }));
}

/* While the page is open, look for a forwarded reply now and then. Redraw only when one arrives. */
let looks = 0;
async function lookForMail() {
  if (++looks > 40) return;
  if (key && latest && !latest.confirmed && !document.hidden) {
    // The email may be opened in another app, so this page finds out by itself.
    try {
      const response = await fetch("/api/case/open", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: "{}" });
      const c = response.ok && (await response.json());
      if (c?.confirmed) show(c);
    } catch {}
  } else if (key && latest?.forwardTo && !latest.refundedOn && !document.hidden && !$("case").hidden) {
    try {
      const response = await fetch("/api/case/mail", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: "{}" });
      const c = response.ok && (await response.json());
      if (c && c.heard.length !== latest.heard.length) show(c);
    } catch {} // the page still works without it, and the next look may succeed
  }
  setTimeout(lookForMail, 15_000);
}
lookForMail();
