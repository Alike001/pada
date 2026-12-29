import { check, todayIn } from "/rules/check.ts";
import { addDays } from "/rules/calendar.ts";
import { longDate, weekday } from "/rules/explain.ts";
import { $, drawBridge, el, renderResult, replyBox } from "/result.js";
import { keep } from "/mine.js";

const form = $("form");
const steps = [...form.querySelectorAll("[data-step]")];
const now = () => todayIn(form.elements.country.value || "NG", new Date());
let at = 0;

const FRIENDLY = [
  [/^sent must/, "Add the date you made the transfer."],
  [/^sent cannot/, "The transfer date is in the future. Check it and try again."],
  [/^complained cannot/, "The date you told your bank is in the future. Check it and try again."],
  [/^amount/, "Enter the amount as a number, like 5000."],
  [/before the transfer/, "The date you told your bank is before the transfer. Check both dates."],
  [/more than a year/, "That was more than a year ago. Pada only covers the last 12 months."],
];

/** Who was paid only matters in India. */
const skips = (i) => steps[i].dataset.step === "paid" && form.elements.country.value !== "IN";

/** One question at a time. Yes-or-no questions move on as soon as they are answered. */
function show(i, focus = true) {
  at = i;
  steps.forEach((step, n) => { step.hidden = n !== i; });
  $("back").hidden = i === 0;
  $("error").hidden = true;
  fillDays(steps[i]);
  const shop = readForm().paid === "shop";
  $("to-shop").hidden = !shop;
  $("when").textContent = shop ? "When did you pay?" : "When did you make the transfer?";
  if (focus) (steps[i].querySelector("input:checked") ?? steps[i].querySelector("input, button")).focus();
}

const dayName = (day, today) =>
  day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : `${weekday(day)} ${longDate(day).slice(0, -5)}`;

/** The last few days as buttons, so most people never open a date picker. */
function fillDays(step) {
  const box = step.querySelector("[data-days]");
  if (!box) return;
  const name = box.dataset.days;
  const today = now();
  const field = form.elements[name];
  const earliest = name === "complained" ? form.elements.sent.value : "";
  field.max = today;
  field.min = earliest;
  const days = Array.from({ length: 5 }, (_, i) => addDays(today, -i)).filter((day) => day >= earliest);
  const choose = (value) => () => { field.value = value; next(); };
  const buttons = days.map((day) => {
    const button = el("button", { type: "button", textContent: dayName(day, today) });
    button.addEventListener("click", choose(day));
    return button;
  });
  if (name === "complained") {
    const notYet = el("button", { type: "button", textContent: "I haven't told them yet" });
    notYet.addEventListener("click", choose(""));
    buttons.unshift(notYet);
  }
  box.replaceChildren(...buttons);
}

function readForm() {
  const data = Object.fromEntries(new FormData(form));
  if (data.country !== "IN") delete data.paid; // only India has a second limit
  data.amount = (data.amount ?? "").replace(/[₦₹,\s]/g, "");
  return data;
}

function fail(message) {
  $("error").textContent = FRIENDLY.find(([pattern]) => pattern.test(message))?.[1] ?? message;
  $("error").hidden = false;
}

/** Checks what has been answered so far, so mistakes are caught on the question they belong to. */
function next() {
  const { step } = steps[at].dataset;
  const input = readForm();
  try {
    if (step === "debited" && input.debited !== "yes") return finish(input);
    if (step === "sent" || step === "complained") check({ ...input, amount: "", ...(step === "sent" ? { complained: "" } : {}) }, now());
  } catch (error) {
    return fail(error.message);
  }
  show(at + (skips(at + 1) ? 2 : 1));
}

function finish(input) {
  let result;
  try {
    result = check(input, now());
  } catch (error) {
    return fail(error.message);
  }
  document.querySelector(".flow").hidden = true;
  $("answer").hidden = false;
  const facts = { country: input.country, sentOn: input.sent, shop: input.paid === "shop", complainedOn: input.complained || undefined, amount: input.amount ? Number(input.amount) : undefined };
  $("scene").hidden = !result.days.length;
  if (result.days.length) drawBridge($("scene"), result.days, result.today, input.country);
  renderResult($("result"), result, result.action === "none" ? undefined : facts, $("scene"));
  offerWatch(input, result);
  $("reply").hidden = !input.complained || result.action === "none";
  replyBox($("reply"), () => ({ today: result.today, facts }));
  scrollTo(0, 0);
  $("answer").focus({ preventScroll: true });
}

form.addEventListener("click", (event) => {
  // Arrow keys change a choice without a click position, so they don't jump ahead.
  if (event.target.matches("input[type=radio]") && event.detail > 0) next();
  if (event.target.matches("[data-next]")) {
    if (steps[at].querySelector("input[type=date]").value) next();
    else fail("Pick a day first.");
  }
});
form.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.matches("input") || at === steps.length - 1) return;
  event.preventDefault();
  if (event.target.type !== "radio" || form.elements[event.target.name].value) next();
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  finish(readForm());
});
$("back").addEventListener("click", () => show(at - (skips(at - 1) ? 2 : 1)));
$("again").addEventListener("click", () => {
  form.reset();
  $("answer").hidden = true;
  document.querySelector(".flow").hidden = false;
  show(0);
});

/* Handing the case to the agent. This is the first time anything leaves the device. */
let handing;
let canWatch = false; // until the server says Pada can send email
function offerWatch(input, r) {
  handing = input;
  const useful = canWatch && r.action !== "none";
  $("watch").hidden = !useful;
  $("watch-form").hidden = false;
  $("watch-error").hidden = true;
}
$("watch-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("watch-form").querySelector("button");
  const fail = (text) => { $("watch-error").textContent = text; $("watch-error").hidden = false; };
  button.disabled = true;
  button.textContent = "Opening your case";
  $("watch-error").hidden = true;
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...handing, email: $("email").value }),
    });
    const reply = await response.json();
    if (response.ok) {
      const kept = keep({ key: reply.key, country: handing.country, sentOn: handing.sent, amount: Number(handing.amount) || undefined });
      return void location.assign(kept ? "/case" : `/case#case=${reply.key}`);
    }
    fail(reply.error);
  } catch {
    fail("Pada couldn't be reached. Check your connection and try again.");
  }
  button.disabled = false;
  button.textContent = "Start watching";
});
fetch("/api/diary").then((r) => r.json()).then((reply) => { canWatch = reply.canWatch; }).catch(() => {});
show(0, false);
