import { bridge } from "/rules/bridge.ts";
import { addDays, daysBetween } from "/rules/calendar.ts";
import { ahead, aloud, headline } from "/rules/check.ts";
import { longDate, shortDate, weekday } from "/rules/explain.ts";
import { explainReply, readReply } from "/rules/reply.ts";

export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** The message, with buttons to copy it or open it in email. */
function letter({ to, subject, body, online }) {
  const copy = el("button", { className: "button quiet dark", type: "button", textContent: "Copy message" });
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(`${subject}\n\n${body}`);
    copy.textContent = "Message copied";
  });
  return [
    el("p", { className: "hint", textContent: `Read it first. ${to ? "" : "Add your bank's support address. "}Fill in the parts in [brackets]. Never add your PIN or password.` }),
    el("p", { className: "letter", textContent: `${subject}\n\n${body}` }),
    el("p", { className: "actions" },
      el("a", { className: "button", textContent: "Open in email", href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` }), copy),
    ...(online ? [el("p", { className: "hint" }, "You can also use the form on ", el("a", { href: online, textContent: online.replace("https://", "") }), ".")] : []),
  ];
}

function calendarLink(day) {
  const date = day.replaceAll("-", "");
  const file = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pada//EN", "BEGIN:VEVENT", `UID:${date}-${crypto.randomUUID()}@pada`, `DTSTAMP:${date}T080000Z`, `DTSTART;VALUE=DATE:${date}`, "SUMMARY:Check Pada: your bank's time is up", `DESCRIPTION:${location.origin}/start`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Check Pada", "TRIGGER:PT9H", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  return el("a", { className: "button quiet dark", textContent: "Add to my calendar", download: "pada.ics", href: `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}` });
}

/** Reads the answer aloud. If Pada's voice can't be reached, the device reads it with its own. */
function listenButton(r, facts = {}) {
  const button = el("button", { className: "listen", type: "button", textContent: "Read it to me" });
  const asked = new URLSearchParams(Object.entries({ country: facts.country, debited: "yes", paid: facts.shop && "shop", sent: facts.sentOn, complained: facts.complainedOn, pushed: facts.pushedOn, escalated: facts.escalatedOn }).filter(([, value]) => value));
  let sound;
  const rest = () => { sound = undefined; button.textContent = "Read it to me"; };
  const ownVoice = () => {
    sound = undefined;
    if (!("speechSynthesis" in window)) return void (button.textContent = "No sound right now");
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(aloud(r)), { lang: "en-NG", rate: 0.95, onend: rest, onerror: rest }));
    button.textContent = "Stop reading";
  };
  button.addEventListener("click", () => {
    if (sound) { sound.onerror = null; sound.pause(); return rest(); }
    if (window.speechSynthesis?.speaking) return speechSynthesis.cancel();
    if (!facts.sentOn || r.action === "done") return ownVoice(); // these words are only on this page
    const mine = sound = new Audio(`/api/voice?${asked}`);
    button.textContent = "Getting the voice";
    let failed = false;
    const fail = () => { if (failed || sound !== mine) return; failed = true; ownVoice(); };
    mine.onplaying = () => { button.textContent = "Stop reading"; };
    mine.onended = rest;
    mine.onerror = fail;
    mine.play().catch(fail);
  });
  return button;
}

const SHORT = [[/^You complained/, "Told bank"], [/^The money came back/, "Back"], [/^Public holiday/, "Holiday"], [/^Weekend/, "Closed"], [/^Bank's day (\d)/, "Day $1"], [/^(?:Transfer|Payment) failed/, "Failed"], [/^You can follow up/, "Follow up"], [/^You could follow up/, "Follow up"], [/^Go to the (\w+)/, "$1"], [/^Complain now/, "Tell bank"], [/^₹100 more owed/, "+₹100"], [/^₹100 more if/, ""], [/^Waiting/, ""], [/^Bank's day to reverse it/, "Bank's day"], [/^Bank not told yet/, ""]];
const brief = (note) => { for (const [from, to] of SHORT) if (from.test(note)) return note.replace(new RegExp(from.source + ".*"), to); return note; };

/** A month calendar of the case. Tap a day to see what it was, and the bus goes there. */
function dayGrid(r, scene) {
  const days = r.days.slice(-35);
  const before = (new Date(`${days[0].day}T00:00:00Z`).getUTCDay() + 6) % 7;
  const about = el("p", { className: "about" });
  about.setAttribute("aria-live", "polite");
  const grid = el("div", { className: "grid" });
  for (const name of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) grid.append(el("b", { textContent: name }));
  for (let i = before; i > 0; i--) grid.append(el("i", { textContent: Number(addDays(days[0].day, -i).slice(8)) }));
  const pick = (button, s, i) => {
    grid.querySelectorAll("[aria-pressed=true]").forEach((b) => b.setAttribute("aria-pressed", "false"));
    button.setAttribute("aria-pressed", "true");
    const today = s.day === r.today ? "Today, " : "";
    about.replaceChildren(el("strong", { textContent: `${today}${shortDate(s.day)}` }), ` ${s.note}`);
    if (scene) moveBus(scene, Math.max(0, i - Math.max(0, days.length - 31)));
  };
  days.forEach((s, i) => {
    const button = el("button", { type: "button" }, el("span", { textContent: Number(s.day.slice(8)) }), el("small", { textContent: brief(s.note) }));
    button.dataset.kind = s.kind;
    if (s.day === r.today) button.dataset.today = "";
    button.setAttribute("aria-label", `${shortDate(s.day)}: ${s.note}`);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => pick(button, s, i));
    grid.append(button);
    if (s.day === r.today) { button.setAttribute("aria-pressed", "true"); about.replaceChildren(el("strong", { textContent: `Today, ${shortDate(s.day)}` }), ` ${s.note}`); }
  });
  return el("div", { className: "month-grid" }, grid, about);
}

const STEP_NAMES = { complain: "Tell your bank", push: "Follow up with your bank" };
/** What comes next, with each message already written. */
function comingUp(facts, r) {
  const steps = ahead(facts, r.today).filter((s) => s.day > r.today);
  if (!steps.length) return [];
  const list = el("ol", { className: "coming" });
  for (const s of steps) {
    const name = STEP_NAMES[s.action] ?? (facts.country === "NG" ? "Go to the Central Bank" : "Go to the RBI Ombudsman");
    list.append(el("li", {}, el("strong", { textContent: name }), el("span", { textContent: shortDate(s.day) }),
      el("details", {}, el("summary", { textContent: "Read the message" }), el("p", { className: "hint", textContent: "Don't send this yet. Pada will bring it back on the day." }), el("p", { className: "letter", textContent: `${s.message.subject}\n\n${s.message.body}` }))));
  }
  return [el("h2", { textContent: "What happens next" }), el("p", { textContent: "Only if the money isn't back by then. Your messages are already written." }), list];
}

/** Shows one answer: what to do, why, every day on a calendar, what comes next and the rule. */
export function renderResult(box, r, facts, scene) {
  box.dataset.act = r.maySendToday;
  box.dataset.action = r.action;
  const title = headline(r);
  const next = r.nextDate ? `Come back on ${shortDate(r.nextDate)}.` : "";
  const banner = el("div", { className: "banner" }, el("h2", { className: "title", textContent: title }));
  if (next) banner.append(el("p", { className: "next", textContent: next }));
  banner.append(el("p", { textContent: r.because }), listenButton(r, facts));
  const parts = [banner];
  if (r.message) parts.push(el("section", {}, el("h2", { textContent: r.message.to ? `Your message to ${r.message.to}` : "Your message to your bank" }), ...letter(r.message)));
  if (r.days.length) {
    const section = el("section", {}, dayGrid(r, scene));
    if (r.dateMayMove) section.append(el("p", { className: "fine", textContent: "The date could move if a new public holiday is announced." }));
    if (r.nextDate && !r.message) section.append(el("p", { className: "actions" }, calendarLink(r.nextDate)));
    parts.push(section);
  }
  const coming = facts ? comingUp(facts, r) : [];
  if (coming.length) parts.push(el("section", {}, ...coming));
  if (r.rule) parts.push(el("section", { className: "the-rule" }, el("h2", { textContent: "The rule" }), ruleText(r.rule)));
  box.replaceChildren(...parts);
}

export function ruleText(rule) {
  return el("p", {}, `${rule.says} `, el("a", { href: rule.url, textContent: rule.source }), el("span", { className: "hint", textContent: `Read by us on ${longDate(rule.checkedOn)}` }));
}

/** A box to paste a bank's reply into. It is read on this device and goes nowhere. */
export function replyBox(box, getCase) {
  const field = el("textarea", { id: "pasted", rows: 3 });
  const button = el("button", { className: "button quiet dark", type: "button", textContent: "What does it mean?" });
  const means = el("p", { className: "means", hidden: true });
  means.setAttribute("aria-live", "polite");
  button.addEventListener("click", () => {
    const { facts, today } = getCase();
    means.hidden = false;
    means.textContent = field.value.trim() ? explainReply(readReply(field.value, facts.amount), facts, today) : "Paste the bank's reply first.";
  });
  box.replaceChildren(
    el("h2", { textContent: "Did your bank reply?" }),
    el("p", { className: "field" }, el("label", { htmlFor: "pasted", textContent: "Paste what they said" }), field),
    button, means,
    el("p", { className: "fine", textContent: "It is read on your own device. Nothing is sent to us." }),
  );
}

export function verdict(node, title, because) {
  node.replaceChildren(el("strong", { textContent: `${title}.` }), ` ${because}`);
}

/** Moves the bus to a day, and colours the pillars it has passed. */
export function moveBus(scene, i) {
  const svg = scene.querySelector("svg");
  const { days, first, step } = svg.dataset;
  scene.style.setProperty("--x", Number(first) + i * Number(step));
  scene.style.setProperty("--along", days > 1 ? i / (days - 1) : 0.5);
  for (const part of [".pillar", ".lights"]) svg.querySelectorAll(part).forEach((one, n) => one.classList.toggle("passed", n <= i));
  scene.classList.toggle("new-year", i === Number(svg.dataset.newYear ?? -1)); // fireworks, for that one day
}

const NARROW = 760;
/** Redraws the bridge when a screen turns or a window changes, so every day stays in view. */
export function fitBridge(scene, days, today, where) {
  let small;
  const draw = () => {
    const now = scene.clientWidth < NARROW;
    if (now === small || !scene.clientWidth) return;
    small = now;
    const picture = document.createElement("div");
    picture.innerHTML = bridge(days, today, small ? NARROW : undefined); // made only of fixed words and numbers, never anything typed in
    const old = scene.querySelector("svg");
    if (old) old.replaceWith(picture.firstChild);
    else scene.prepend(picture.firstChild);
    moveBus(scene, where());
  };
  scene.watching?.disconnect();
  scene.watching = new ResizeObserver(draw);
  scene.watching.observe(scene);
  draw();
}

/** After dark where the bank is, the drawing has a moon and stars. */
function nightAt(country) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: country === "IN" ? "Asia/Kolkata" : "Africa/Lagos" }).format(new Date()));
  return hour >= 19 || hour < 6;
}

/** Draws someone's own days, then drives the bus from the first day to today. */
export function drawBridge(scene, days, today, country) {
  scene.querySelector("svg")?.remove();
  scene.classList.toggle("night", nightAt(country));
  let at = 0;
  fitBridge(scene, days, today, () => at);
  at = Number(scene.querySelector("svg")?.dataset.today ?? 0);
  requestAnimationFrame(() => requestAnimationFrame(() => scene.querySelector("svg") && moveBus(scene, at)));
}

/** A short burst of paper for the day the money comes back. */
export function celebrate() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colours = ["#ffbf2b", "#d3202f", "#0f7a4b", "#3a45b5", "#ffffff"];
  const canvas = el("canvas", { className: "paper", width: innerWidth, height: innerHeight });
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const pen = canvas.getContext("2d");
  const bits = Array.from({ length: 140 }, (_, i) => ({ x: innerWidth * Math.random(), y: -20 - Math.random() * innerHeight * 0.6, spin: Math.random() * 6, fall: 2.5 + Math.random() * 3, drift: Math.random() * 2 - 1, colour: colours[i % colours.length] }));
  const until = performance.now() + 4200;
  const frame = (now) => {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.y += b.fall; b.x += b.drift; b.spin += 0.09;
      pen.save(); pen.translate(b.x, b.y); pen.rotate(b.spin); pen.scale(1, Math.cos(b.spin * 1.7)); pen.fillStyle = b.colour; pen.fillRect(-5, -8, 10, 16); pen.restore();
    }
    if (now < until) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
