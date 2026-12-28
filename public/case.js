import { $, drawBridge, renderResult } from "/result.js";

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
  $("status").textContent = c.refundedOn
    ? "Pada has stopped watching this case."
    : `Pada is watching this case and will write to ${c.email}.${unclear ? " One email may not have reached you, so check here for what to do." : ""}`;
  $("scene").hidden = !c.days.length;
  if (c.days.length) drawBridge($("scene"), c.days, c.today);
  renderResult($("result"), c);
  $("sent").hidden = !SENT[c.action];
  $("sent").textContent = c.action === "complain" ? "I told my bank" : "I sent it";
  $("refunded").hidden = Boolean(c.refundedOn);
  $("undo").hidden = !last;
}

const did = async (what) => {
  const reply = await ask("/api/case/did", { what });
  if (reply) last = what;
  if (reply) show(reply);
};
$("sent").addEventListener("click", () => did(SENT[latest.action]));
$("refunded").addEventListener("click", () => did("refunded"));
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
