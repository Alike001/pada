import { bridge } from "/rules/bridge.ts";
import { longDate, weekday } from "/rules/explain.ts";
import { explainReply, readReply } from "/rules/reply.ts";

export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** Shows one answer: what to do, why, the message, every day counted and the rule. */
export function renderResult(box, r) {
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
    const file = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pada//EN", "BEGIN:VEVENT", `UID:${date}-${crypto.randomUUID()}@pada`, `DTSTAMP:${date}T080000Z`, `DTSTART;VALUE=DATE:${date}`, "SUMMARY:Check Pada: your bank's time is up", `DESCRIPTION:${location.origin}/start`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Check Pada", "TRIGGER:PT9H", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    parts.push(el("p", { className: "actions" }, el("a", { className: "button", textContent: "Add the date to my calendar", download: "pada.ics", href: `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}` })));
  }

  if (r.days.length) {
    const list = el("ol", { className: "days" });
    for (const s of r.days) {
      const li = el("li", {}, el("span", { textContent: `${weekday(s.day).slice(0, 3)} ${longDate(s.day).slice(0, -5).replace(/( \w{3})\w*/, "$1")}` }), el("span", { textContent: s.note }));
      li.dataset.kind = s.kind;
      list.append(li);
    }
    parts.push(el("details", { open: r.days.length <= 14 }, el("summary", { textContent: "Every day counted" }), list));
  }
  if (r.rule) parts.push(el("h3", { textContent: "The rule" }), ruleText(r.rule));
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
  svg.querySelectorAll(".pillar").forEach((pillar, n) => pillar.classList.toggle("passed", n <= i));
}

/** Draws someone's own days, then drives the bus from the first day to today. */
export function drawBridge(scene, days, today) {
  scene.innerHTML = bridge(days, today); // made only of fixed words and numbers, never anything typed in
  moveBus(scene, 0);
  const at = Number(scene.querySelector("svg").dataset.today);
  requestAnimationFrame(() => requestAnimationFrame(() => moveBus(scene, at)));
}
