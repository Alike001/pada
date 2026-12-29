import { check, todayIn } from "/rules/check.ts";
import { addDays } from "/rules/calendar.ts";
import { longDate } from "/rules/explain.ts";
import { RULES } from "/rules/rules.ts";
import { $, el, ruleText } from "/result.js";

const pick = (n) => Math.floor(Math.random() * n);

/** Makes up a case, answers it here, asks the server too, and shows both. */
async function compare() {
  const country = pick(2) ? "NG" : "IN";
  const today = todayIn(country, new Date());
  const sent = addDays(today, -pick(25));
  const complained = pick(4) ? addDays(sent, pick(4)) : "";
  const paid = country === "IN" && pick(2) ? "shop" : "person";
  const input = { country, debited: "yes", paid, sent, complained: complained > today ? "" : complained };
  const mine = check(input, today);
  const box = $("compared");
  let theirs;
  try {
    theirs = await (await fetch(`/api/check?${new URLSearchParams(input)}`)).json();
  } catch {
    return box.replaceChildren(el("p", { className: "error", textContent: "The server couldn't be reached. Check your connection and try again." }));
  }
  const same = JSON.stringify(mine) === JSON.stringify(theirs);
  const told = input.complained ? `bank told on ${longDate(input.complained)}` : "bank not told yet";
  const side = (who, r) => el("div", {}, el("h3", { textContent: who }), el("p", { className: "title", textContent: r.title }), el("p", { textContent: r.because }));
  box.replaceChildren(
    el("p", { textContent: `${country === "NG" ? "Nigeria" : "India"}: ${paid === "shop" ? "shop payment" : "transfer"} on ${longDate(sent)}, ${told}.` }),
    el("div", { className: "sides" }, side("Your browser says", mine), side("Our server says", theirs)),
    el("p", { className: same ? "same" : "error", textContent: same ? "They match, word for word." : "They don't match. Please don't rely on Pada until this is fixed." }),
  );
}
$("compare").addEventListener("click", compare);

const rows = Object.values(RULES).map((rule) => ({ rule, row: el("li", {}, ruleText(rule)) }));
$("rules").append(...rows.map(({ row }) => row));
fetch("/api/diary").then((r) => r.json()).then(({ sources }) => {
  for (const { rule, row } of rows) {
    const seen = sources.find((s) => s.url === rule.url);
    if (!seen) continue;
    const same = seen.state === "same";
    const read = !same && seen.confirmedOn;
    row.append(el("p", { className: same || read ? "same" : "error", textContent: same ? `Pada checked again on ${longDate(seen.day)}: same words` : read ? `The page changed. A person read it on ${longDate(read)} and confirmed the rule.` : `The page changed on ${longDate(seen.day)}. Reminders are on hold.` }));
  }
}).catch(() => {}); // the rules above still stand with the date we read them

const url = `${location.origin}/api/check?country=NG&debited=yes&sent=2026-12-24&complained=2026-12-24`;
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
