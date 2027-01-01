import { view } from "/rules/check.ts";
import { longDate, weekday } from "/rules/explain.ts";
import { RULES } from "/rules/rules.ts";
import { $, drawBridge, el, renderResult } from "/result.js";

const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000 };
const BACK = "2026-12-29";
const real = { ...view({ ...REAL, refundedOn: BACK }, BACK), because: "It took 5 days and 1 message. Pada started on 28 December, said wait, and sent nothing." };
drawBridge($("scene"), real.days, real.today, REAL.country);
renderResult($("real"), { ...real, today: "" }, { ...REAL, refundedOn: BACK }, $("scene"));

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

const NAMES = Object.fromEntries(Object.values(RULES).map((r) => [r.url, r.source.replace(/,? (Table 1|10\.1\.2|11\.0|questions 9 and 17)$/, "")]));
const SAW = { same: "Same words. The rule still stands.", changed: "The page changed. Reminders wait for a person.", unreachable: "Pada couldn’t read the page this time: the site didn’t answer, or turned the visit away. Pada keeps its last clear reading." };

function step(line) {
  if (line.at) return el("li", {}, el("strong", { textContent: "Awake" }), el("span", { textContent: `Checked at ${new Date(line.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Lagos" })}, Lagos time.` }));
  if (line.url) return el("li", { className: line.state }, el("strong", {}, el("a", { href: line.url, textContent: NAMES[line.url] })), el("span", { textContent: `${SAW[line.state]} ${(line.ms / 1000).toFixed(1)} seconds.` }));
  return el("li", { className: "decided" }, el("strong", { textContent: line.maySendToday ? "Decision: time to follow up" : "Decision: send nothing today" }), el("span", { textContent: line.back ? `The maker’s real ₦5,000 came back on ${longDate(line.back)}, so there is nothing to chase. If it hadn’t, Pada would say: ${line.because}` : `The real ₦5,000 case. ${line.because}` }));
}

$("wake").addEventListener("click", async () => {
  const button = $("wake");
  button.disabled = true;
  button.textContent = "Checking";
  $("steps").replaceChildren();
  try {
    const response = await fetch("/api/wake", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (!response.ok) throw new Error();
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const lines = (rest + part.value).split("\n");
      rest = lines.pop();
      $("steps").append(...lines.map((l) => step(JSON.parse(l))));
    }
  } catch {
    $("steps").append(el("li", { className: "error", textContent: "The check was cut off. Try again." }));
  }
  button.disabled = false;
  button.textContent = "Check again";
});
