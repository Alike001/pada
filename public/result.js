import { longDate, weekday } from "/rules/explain.ts";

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
}


export function ruleText(rule) {
  return el("p", {}, `${rule.says} `, el("a", { href: rule.url, textContent: rule.source }), el("span", { className: "hint", textContent: `Read by us on ${longDate(rule.checkedOn)}` }));
}
