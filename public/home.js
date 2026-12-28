import { answer, longDate, play, weekday } from "/rules/explain.ts";
import { todayIn } from "/rules/check.ts";
import { explainReply, readReply } from "/rules/reply.ts";
import { $, moveBus, verdict } from "/result.js";

const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24" };
// Pada's real rules, one day every two seconds.
const frames = play(REAL, REAL.sentOn, 15);
let at = 0;
let timer;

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
  $("note").textContent = f.note;
  $("sent").textContent = f.sent === 1 ? "1 message" : `${f.sent} messages`;
  moveBus($("scene"), i);
  $("drive").value = i;
  $("drive").setAttribute("aria-valuetext", `${weekday(f.day)} ${longDate(f.day)}: ${f.note}`);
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
  timer = setInterval(() => {
    show(at + 1, true);
    if (at === frames.length - 1) stop();
  }, 2000);
});

$("drive").addEventListener("input", () => {
  const day = Number($("drive").value);
  if (timer) stop();
  show(day, day > at);
  stop();
});

const bubbles = [...$("bubbles").children];
function readBubble(chosen) {
  bubbles.forEach((b) => b.setAttribute("aria-pressed", b === chosen));
  $("means").textContent = explainReply(readReply(chosen.textContent, 5000), { ...REAL, amount: 5000 }, todayIn("NG", new Date()));
}
bubbles.forEach((b) => b.addEventListener("click", () => readBubble(b)));
readBubble(bubbles[0]);

$("panic").addEventListener("click", () => {
  if (timer) stop();
  const a = sayFor(at);
  const act = frames[at].decision.action !== "wait";
  verdict($("verdict"), act ? "One, not 50" : "No", act ? `${a.because} More emails won't make it faster.` : `${a.because} 50 emails won't make that day come sooner.`);
});
show(0, false);
