import { check, todayIn } from "/rules/check.ts";
import { answer, longDate, play, weekday } from "/rules/explain.ts";
import { RULES } from "/rules/rules.ts";
import { $, el, renderResult, ruleText } from "/result.js";

/* The simulation: Pada's real rules, one day every two seconds. */
const REAL = { country: "NG", sentOn: "2026-12-25", complainedOn: "2026-12-25" };
const frames = play(REAL, "2026-12-25", 15);
let at = 0;
let timer;

const pillars = [...$("pillars").children];
pillars.forEach((pillar, i) => { pillar.dataset.kind = frames[i].kind; });

function verdict(node, title, because) {
  node.replaceChildren(el("strong", { textContent: `${title}.` }), ` ${because}`);
}

function sayFor(i) {
  const before = { ...REAL };
  for (const f of frames.slice(0, i)) {
    if (f.decision.action === "push") before.pushedOn = f.day;
    if (f.decision.action === "escalate") before.escalatedOn = f.day;
  }
  return answer(before, frames[i].day);
}

function show(i, tear) {
  const f = frames[i];
  const sheet = $("sheet");
  if (tear) {
    const old = sheet.cloneNode(true);
    old.removeAttribute("id");
    old.setAttribute("aria-hidden", "true");
    old.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    old.classList.add("torn");
    old.addEventListener("animationend", () => old.remove());
    $("calendar").append(old);
    setTimeout(() => old.remove(), 900);
  }
  at = i;
  sheet.dataset.kind = f.kind;
  $("month").textContent = longDate(f.day).replace(/^\d+ /, "");
  $("number").textContent = Number(f.day.slice(8));
  $("weekday").textContent = weekday(f.day);
  $("note").textContent = f.decision.action === "escalate" ? "You can go to the CBN" : f.note;
  $("sent").textContent = f.sent;
  pillars.forEach((pillar, n) => pillar.classList.toggle("passed", n <= i));
  $("scene").style.setProperty("--at", i);
  $("scene").dataset.kind = f.kind;
  const a = sayFor(i);
  verdict($("verdict"), a.title, a.because);
}

function stop() {
  clearInterval(timer);
  timer = undefined;
  $("play").textContent = at === frames.length - 1 ? "Watch again" : "Keep watching";
}

$("play").addEventListener("click", () => {
  if (timer) return stop();
  show(at === frames.length - 1 ? 0 : at, false);
  $("play").textContent = "Pause";
  $("calendar").scrollIntoView({ block: "nearest" });
  timer = setInterval(() => {
    show(at + 1, true);
    if (at === frames.length - 1) stop();
  }, 2000);
});

$("panic").addEventListener("click", () => {
  if (timer) stop();
  const a = sayFor(at);
  const act = frames[at].decision.action !== "wait";
  verdict($("verdict"), act ? "One, not 50" : "No", act ? `${a.because} More emails won't make it faster.` : `${a.because} 50 emails won't make that day come sooner.`);
});
show(0, false);

/* The check. Everything here runs on the visitor's device. */
const form = $("form");
const now = () => todayIn(form.elements.country.value, new Date());

function readForm() {
  const data = Object.fromEntries(new FormData(form));
  data.amount = (data.amount ?? "").replace(/[₦₹,\s]/g, "");
  return data;
}

const FRIENDLY = [
  [/^sent must/, "Add the date you made the transfer."],
  [/^sent cannot/, "The transfer date is in the future. Check it and try again."],
  [/^complained cannot/, "The date you told your bank is in the future. Check it and try again."],
  [/^amount/, "Enter the amount as a number, like 5000."],
  [/before the transfer/, "The date you told your bank is before the transfer. Check both dates."],
  [/more than a year/, "That was more than a year ago. Pada only covers the last 12 months."],
];

function answerForm(input) {
  let r;
  try {
    r = check(input, now());
  } catch (error) {
    $("error").textContent = FRIENDLY.find(([pattern]) => pattern.test(error.message))?.[1] ?? error.message;
    $("error").hidden = false;
    return false;
  }
  $("error").hidden = true;
  renderResult($("result"), r);
  offerWatch(input, r);
  return true;
}

/* Handing the case to the agent. This is the first time anything leaves the device. */
let handing;
let canWatch = false; // until the server says Pada can send email
function offerWatch(input, r) {
  handing = input;
  const useful = canWatch && r.action !== "none";
  $("watch").hidden = !useful;
  $("watch-form").hidden = false;
  $("watch-done").hidden = true;
  $("watch-error").hidden = true;
}
$("watch-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("watch-form").querySelector("button");
  const fail = (text) => { $("watch-error").textContent = text; $("watch-error").hidden = false; };
  button.disabled = true;
  button.textContent = "Sending the link";
  $("watch-error").hidden = true;
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...handing, email: $("email").value }),
    });
    if (response.ok) {
      $("watch-form").hidden = true;
      $("watch-done").hidden = false;
    } else fail((await response.json()).error);
  } catch {
    fail("Pada couldn't be reached. Check your connection and try again.");
  }
  button.disabled = false;
  button.textContent = "Email me my link";
});

form.addEventListener("change", () => {
  $("dates").hidden = form.elements.debited.value !== "yes";
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (answerForm(readForm()) && matchMedia("(max-width: 56rem)").matches) $("result").scrollIntoView();
});

/* The real case, answered for today. */
const today = answer(REAL, todayIn("NG", new Date()));
verdict($("real"), today.title, today.because);

$("rules").append(...Object.values(RULES).map((rule) => el("li", {}, ruleText(rule))));

/* What the agent really did, morning by morning. */
function diaryLine({ day, at, watching, sent, reasons }) {
  const time = new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const cases = watching === 1 ? "1 case" : `${watching} cases`;
  const wrote = sent === 0 ? "Sent nothing" : sent === 1 ? "Wrote to 1 person" : `Wrote to ${sent} people`;
  const why = Object.entries(reasons).map(([reason, n]) => (n === 1 ? reason : `${reason} (${n})`)).join(". ");
  return el("li", {}, el("strong", { textContent: `${weekday(day)} ${longDate(day).slice(0, -5)}` }), el("span", { textContent: `Woke at ${time} and checked ${cases}. ${wrote}.${why ? ` ${why}.` : ""}` }));
}
fetch("/api/diary").then((r) => r.json()).then(({ canWatch: can, mornings }) => {
  canWatch = can;
  $("mornings").replaceChildren(...(mornings.length ? mornings.map(diaryLine) : [el("li", { textContent: "Nothing yet. Pada wakes up at 8:00 every morning, Lagos time." })]));
}).catch(() => {
  $("mornings").replaceChildren(el("li", { textContent: "The diary couldn't be loaded. Reload the page to try again." }));
});

/* The same answer, for other agents. */
const url = `${location.origin}/api/check?country=NG&debited=yes&sent=2026-12-25&complained=2026-12-25`;
$("call").textContent = `GET ${url}`;
$("ask").addEventListener("click", async () => {
  const reply = $("reply");
  try {
    const { today, title, maySendToday, because, nextDate, rule } = await (await fetch(url)).json();
    reply.textContent = JSON.stringify({ today, title, maySendToday, because, nextDate, rule }, null, 2);
  } catch {
    reply.textContent = "Pada couldn't be reached. Check your connection and ask again.";
  }
  reply.hidden = false;
});
