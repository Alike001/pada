import { check, todayIn } from "/rules/check.ts";
import { answer, longDate, play, weekday } from "/rules/explain.ts";
import { RULES } from "/rules/rules.ts";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/* The simulation: Pada's real rules, one day every two seconds. */
const REAL = { country: "NG", sentOn: "2026-12-25", complainedOn: "2026-12-25" };
const frames = play(REAL, "2026-12-25", 15);
let at = 0;
let timer;

$("strip").append(...frames.map((f) => { const li = el("li"); li.dataset.kind = f.kind; return li; }));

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
  [...$("strip").children].forEach((li, n) => li.classList.toggle("seen", n <= i));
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

function renderResult(input) {
  let r;
  try {
    r = check(input, now());
  } catch (error) {
    $("error").textContent = FRIENDLY.find(([pattern]) => pattern.test(error.message))?.[1] ?? error.message;
    $("error").hidden = false;
    return false;
  }
  $("error").hidden = true;
  const box = $("result");
  box.dataset.act = r.maySendToday;
  const parts = [el("p", { className: "title", textContent: r.title }), el("p", { textContent: r.because })];
  if (r.nextDate) parts.push(el("p", { className: "next", textContent: `Come back on ${weekday(r.nextDate)} ${longDate(r.nextDate).slice(0, -5)}.` }));
  if (r.dateMayMove) parts.push(el("p", { className: "fine", textContent: "This date could move if a new public holiday is announced. Check again before you send." }));

  if (r.message) {
    const { to, subject, body } = r.message;
    const copy = el("button", { className: "button quiet", type: "button", textContent: "Copy message" });
    copy.addEventListener("click", async () => {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      copy.textContent = "Message copied";
    });
    parts.push(
      el("h3", { textContent: to ? `Your message to ${to}` : "Your message to your bank" }),
      el("p", { className: "hint", textContent: `Read it first. ${to ? "" : "Add your bank's support address. "}Fill in the parts in [brackets]. Never add your PIN or password.` }),
      el("p", { className: "letter", textContent: `${subject}\n\n${body}` }),
      el("p", { className: "actions" },
        el("a", { className: "button", textContent: "Open in email", href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` }), copy),
    );
  } else if (r.nextDate) {
    const date = r.nextDate.replaceAll("-", "");
    const file = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pada//EN", "BEGIN:VEVENT", `UID:${date}-${crypto.randomUUID()}@pada`, `DTSTAMP:${date}T080000Z`, `DTSTART;VALUE=DATE:${date}`, "SUMMARY:Check Pada: your bank's time is up", `DESCRIPTION:${location.origin}/#check`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Check Pada", "TRIGGER:PT9H", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    parts.push(el("p", { className: "actions" }, el("a", { className: "button", textContent: "Add the date to my calendar", download: "pada.ics", href: `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}` })));
  }

  if (r.days.length) {
    const list = el("ol", { className: "days" });
    for (const s of r.days) {
      const li = el("li", {}, el("span", { textContent: `${weekday(s.day).slice(0, 3)} ${longDate(s.day).slice(0, -5).replace(/( \w{3})\w*/, "$1")}` }), el("span", { textContent: s.note }));
      li.dataset.kind = s.kind;
      list.append(li);
    }
    parts.push(el("h3", { textContent: "Every day counted" }), list);
  }
  if (r.rule) parts.push(el("h3", { textContent: "The rule" }), ruleText(r.rule));
  box.replaceChildren(...parts);
  return true;
}

function ruleText(rule) {
  return el("p", {}, `${rule.says} `, el("a", { href: rule.url, textContent: rule.source }), el("span", { className: "hint", textContent: `Read by us on ${longDate(rule.checkedOn)}` }));
}

form.addEventListener("change", () => {
  $("dates").hidden = form.elements.debited.value !== "yes";
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (renderResult(readForm()) && matchMedia("(max-width: 56rem)").matches) $("result").scrollIntoView();
});

/* The real case, answered for today. */
const today = answer(REAL, todayIn("NG", new Date()));
verdict($("real"), today.title, today.because);

$("rules").append(...Object.values(RULES).map((rule) => el("li", {}, ruleText(rule))));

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
