import { todayIn, view } from "/rules/check.ts";
import { longDate, weekday } from "/rules/explain.ts";
import { $, drawBridge, el, renderResult } from "/result.js";

const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000 };
const real = view(REAL, todayIn("NG", new Date()));
drawBridge($("scene"), real.days, real.today, REAL.country);
renderResult($("real"), real, REAL, $("scene"));

function diaryLine({ day, at, watching, sent, reasons }) {
  const time = new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  const cases = watching === 1 ? "1 case" : `${watching} cases`;
  const wrote = sent === 0 ? "Sent nothing" : sent === 1 ? "Wrote to 1 person" : `Wrote to ${sent} people`;
  const why = Object.entries(reasons).map(([reason, n]) => (n === 1 ? reason : `${reason} (${n})`)).join(". ");
  return el("li", {}, el("strong", { textContent: `${weekday(day)} ${longDate(day).slice(0, -5)}` }), el("span", { textContent: `Woke at ${time} and checked ${cases}. ${wrote}.${why ? ` ${why}.` : ""}` }));
}

fetch("/api/diary").then((r) => r.json()).then(({ mornings }) => {
  $("mornings").replaceChildren(...(mornings.length ? mornings.map(diaryLine) : [el("li", { textContent: "Nothing yet. Pada wakes up at 8:00 every morning, Lagos time." })]));
}).catch(() => {
  $("mornings").replaceChildren(el("li", { textContent: "The diary couldn't be loaded. Reload the page to try again." }));
});
