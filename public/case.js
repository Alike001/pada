import { daysBetween } from "/rules/calendar.ts";
import { shortDate } from "/rules/explain.ts";
import { $, celebrate, drawBridge, el, renderResult } from "/result.js";
import { renderProofs } from "/proofs.js";

// The key stays after the # in the link, which browsers never send to a server on their own.
const key = new URLSearchParams(location.hash.slice(1)).get("case") ?? "";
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
  $("watching").dataset.resting = back;
  $("state").textContent = back ? "Pada has stopped watching" : "Pada is watching";
  $("status").textContent = back ? "It will forget this case in 30 days, or now if you delete it." : `It will email ${c.email} when there is something to do.${unclear ? " One email may not have reached you, so check here too." : ""}`;
  countdown();
  $("scene").hidden = !c.days.length;
  if (c.days.length) drawBridge($("scene"), c.days, c.today, c.country);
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
  $("proofs").hidden = back;
  renderProofs($("proofs"), latest, key, show);
  $("heard").hidden = !c.forwardTo || back;
  $("forward").replaceChildren("Forward their email to ", el("a", { href: `mailto:${c.forwardTo}`, textContent: c.forwardTo }), ` from ${c.email}. Pada tells you what it means, then deletes it.`);
  $("replies").replaceChildren(...c.heard.toReversed().map((r) => el("li", {}, el("small", { textContent: shortDate(r.day) }), r.means)));
}

/** Pada wakes at 8:00 in Lagos, which is 7:00 UTC all year. */
function countdown() {
  if (!latest || latest.refundedOn) return void ($("look").textContent = "");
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
  $("case").hidden = true;
  $("loading").textContent = "Your case is deleted.";
  $("loading").hidden = false;
});

show(await ask("/api/case/open"));

/* While the page is open, look for a forwarded reply now and then. Redraw only when one arrives. */
let looks = 0;
async function lookForMail() {
  if (++looks > 40) return;
  if (latest?.forwardTo && !latest.refundedOn && !document.hidden && !$("case").hidden) {
    try {
      const response = await fetch("/api/case/mail", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: "{}" });
      const c = response.ok && (await response.json());
      if (c && c.heard.length !== latest.heard.length) show(c);
    } catch {} // the page still works without it, and the next look may succeed
  }
  setTimeout(lookForMail, 15_000);
}
lookForMail();
