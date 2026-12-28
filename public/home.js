import { ahead, todayIn } from "/rules/check.ts";
import { answer, longDate, play, weekday } from "/rules/explain.ts";
import { explainReply, readReply } from "/rules/reply.ts";
import "/days.js";
import "/file.js";
import { $, el, fitBridge, moveBus, verdict } from "/result.js";

const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000 };
// Pada's real rules, one day at a time. Only the phone is pretend.
const frames = play(REAL, REAL.sentOn, 15);
const steps = ahead(REAL, REAL.sentOn);
const pushDay = frames.findIndex((f) => f.day === steps[0].day);
const START = 48200;
const phone = $("phone");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let at = 0;
let timers = [];

const later = (ms, run) => timers.push(setTimeout(run, ms));
const quiet = () => { timers.forEach(clearTimeout); timers = []; };
const screen = (name) => { phone.dataset.screen = name; };
const buzz = (pattern) => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
  if (!calm) phone.animate([0, -5, 5, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
};

function sayFor(i) {
  const before = { ...REAL };
  for (const s of steps) if (s.day < frames[i].day) before[s.action === "push" ? "pushedOn" : "escalatedOn"] = s.day;
  return answer(before, frames[i].day);
}

function alert(who, title, text, open) {
  const card = el(open ? "button" : "div", { className: `alert ${who === "Pada" ? "from-pada" : ""}` },
    who === "Pada" ? el("img", { src: "/icon.svg", alt: "", width: 34, height: 34 }) : el("i", { className: "bank-icon" }),
    el("span", {}, el("small", { textContent: who }), el("strong", { textContent: title }), text));
  if (open) { card.type = "button"; card.addEventListener("click", open); }
  return card;
}

function readMail(step) {
  quiet();
  ready();
  $("mail-subject").textContent = step.action === "push" ? "Today is the day to follow up with your bank" : "You can now take your case higher";
  $("mail-because").textContent = "Your message is ready. Read it, then send it yourself.";
  $("mail-draft").textContent = step.message.body;
  screen("mail");
  $("close").focus({ preventScroll: true });
}
$("close").addEventListener("click", () => screen("lock"));

/** Shows one day on the phone and moves the bus to it. */
function show(i, tear) {
  const f = frames[i];
  const sheet = $("sheet");
  if (tear && !calm) {
    const old = sheet.cloneNode(true);
    [old, ...old.querySelectorAll("[id]")].forEach((node) => node.removeAttribute("id"));
    old.setAttribute("aria-hidden", "true");
    old.classList.add("torn");
    $("calendar").append(old);
    setTimeout(() => old.remove(), 750);
  }
  at = i;
  sheet.dataset.kind = f.kind;
  $("clock").textContent = "8:00";
  $("month").textContent = longDate(f.day).replace(/^\d+ /, "");
  $("number").textContent = Number(f.day.slice(8));
  $("weekday").textContent = weekday(f.day);
  $("note").textContent = f.note;
  $("sent").textContent = f.sent === 1 ? "1 message" : `${f.sent} messages`;
  $("tally").hidden = false;
  moveBus($("scene"), i);
  $("drive").value = i;
  $("drive").setAttribute("aria-valuetext", `${weekday(f.day)} ${longDate(f.day)}: ${f.note}`);
  const a = sayFor(i);
  verdict($("verdict"), a.title, a.because);

  const step = steps.find((s) => s.day === f.day);
  if (step) {
    $("alerts").replaceChildren(alert("Pada", step.action === "push" ? "Today is the day to follow up" : "You can go higher now", "Your message is ready. Tap to read it.", () => readMail(step)));
    buzz([80, 60, 80]);
  } else if (i === 0) $("alerts").replaceChildren(alert("My bank", "We are working on it", "Kindly bear with us."));
  else $("alerts").replaceChildren();
  screen("lock");
}

function ready() {
  $("play").textContent = at === frames.length - 1 ? "Start again" : phone.dataset.screen === "bank" ? "Try it: send ₦5,000" : "Keep going";
}

/** Lets the days pass, stopping whenever Pada has something to say. */
function run() {
  quiet();
  if (at >= frames.length - 1) return ready();
  $("play").textContent = "Pause";
  const tick = () => {
    show(at + 1, true);
    if (steps.some((s) => s.day === frames[at].day) || at === frames.length - 1) return ready();
    later(frames[at].day.endsWith("-01-01") ? 4200 : frames[at].kind === "off" ? 1100 : 1500, tick); // time to see the new year in
  };
  later(900, tick);
}

function reset() {
  quiet();
  at = 0;
  $("clock").textContent = "14:02";
  $("balance").textContent = "₦48,200.00";
  $("taken").hidden = true;
  $("failed").hidden = true;
  $("send").disabled = false;
  $("send-text").textContent = "Send ₦5,000";
  $("tally").hidden = true;
  moveBus($("scene"), 0);
  screen("bank");
  ready();
}

/** The problem, felt in five seconds: the app says failed, and the money goes anyway. */
function send() {
  reset();
  $("play").textContent = "Pause";
  $("send").disabled = true;
  $("send-text").textContent = "Sending";
  later(1200, () => {
    $("failed").hidden = false;
    $("send-text").textContent = "Send ₦5,000";
    verdict($("verdict"), "Failed", "So the money should still be there.");
    buzz(60);
  });
  later(2500, () => {
    $("taken").hidden = false;
    const from = performance.now();
    const drop = (now) => {
      const done = calm ? 1 : Math.min(1, Math.max(0, (now - from) / 900));
      $("balance").textContent = `₦${Math.round(START - 5000 * done).toLocaleString("en-NG")}.00`;
      if (done < 1) requestAnimationFrame(drop);
    };
    requestAnimationFrame(drop);
    verdict($("verdict"), "But look at the balance", "₦5,000 is gone. So you tell your bank, and you wait. How long?");
  });
  later(6000, () => { show(0, false); later(1600, run); });
}

$("send").addEventListener("click", send);

/* The story starts by itself once the phone is in view, unless the visitor has already touched something. */
if (!calm) {
  let waiting;
  const watcher = new IntersectionObserver(([seen]) => {
    clearTimeout(waiting);
    if (seen.isIntersecting) waiting = setTimeout(() => { stop(); send(); }, 3000);
  }, { threshold: 0.7 });
  const stop = () => { clearTimeout(waiting); watcher.disconnect(); ["pointerdown", "keydown"].forEach((e) => removeEventListener(e, touched)); };
  const touched = (event) => { if (event.target.closest?.(".hero, #scene, a, button")) stop(); };
  ["pointerdown", "keydown"].forEach((e) => addEventListener(e, touched));
  watcher.observe(phone);
}
$("play").addEventListener("click", () => {
  if (timers.length && $("play").textContent === "Pause") {
    quiet();
    return phone.dataset.screen === "bank" ? reset() : ready();
  }
  const box = phone.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight + 80) phone.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  if (at === frames.length - 1) reset();
  if (phone.dataset.screen === "bank") send();
  else run();
});

$("drive").addEventListener("input", () => {
  const day = Number($("drive").value);
  quiet();
  if (day !== at || phone.dataset.screen === "bank") show(day, day > at);
  ready();
});

$("panic").addEventListener("click", () => {
  quiet();
  screen("lock");
  const act = frames[at].decision.action !== "wait";
  const a = sayFor(at);
  const kept = [...$("alerts").children];
  const burst = calm ? 0 : 14;
  if (burst) $("alerts").replaceChildren();
  for (let i = 0; i < burst; i++) later(i * 90, () => {
    if ($("alerts").children.length > 5) $("alerts").firstChild.remove();
    $("alerts").append(el("div", { className: "alert spam" }, el("i", { className: "out" }), el("span", {}, el("strong", { textContent: `Email ${Math.round((i + 1) * 50 / burst)} of 50` }), "Where is my money?")));
  });
  later(burst * 90 + 400, () => {
    $("alerts").replaceChildren(...kept);
    buzz(120);
    verdict($("verdict"), act ? "One, not 50" : "Pada says no", act ? `${a.because} More emails won't make it faster.` : `${a.because} 50 emails won't make that day come sooner.`);
    ready();
  });
});

const bubbles = [...$("bubbles").children];
function readBubble(chosen) {
  bubbles.forEach((b, i) => { b.setAttribute("aria-pressed", b === chosen); $("faces").children[i].hidden = b !== chosen; });
  $("means").textContent = explainReply(readReply(chosen.textContent, 5000), REAL, todayIn("NG", new Date()));
}
bubbles.forEach((b) => b.addEventListener("click", () => readBubble(b)));
readBubble(bubbles[0]);

// A phone gets a shorter bridge, so every day stays in view.
fitBridge($("scene"), frames, frames[0].day, () => at);

fetch("/api/diary").then((r) => r.json()).then(({ sources }) => {
  if (!sources.length) return;
  const day = longDate(sources.map((s) => s.day).sort()[0]).slice(0, -5);
  if (sources.every((s) => s.state === "same" || s.confirmedOn)) $("checked").textContent = `Last read on ${day}: same words. If a page changes, Pada holds its reminders until a person has read it.`;
}).catch(() => {}); // the sentence already there is still true
