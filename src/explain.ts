import { addDays, addWorkingDays, daysBetween, isWorkingDay, type Day } from "./calendar.ts";
import { decide, reverseBy, type Case, type Decision } from "./decide.ts";
import { NIGERIA } from "./rules.ts";

export type Step = { day: Day; kind: "event" | "off" | "bank" | "late" | "wait" | "act"; note: string };
export type Frame = Step & { decision: Decision; sent: number };

const MONTHS = "January February March April May June July August September October November December".split(" ");
const WEEKDAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");

export const longDate = (day: Day): string => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
export const weekday = (day: Day): string => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]!;
export const shortDate = (day: Day): string => `${weekday(day)} ${longDate(day).slice(0, -5)}`;

const actNote = (c: Case, action: "complain" | "push" | "escalate"): string =>
  ({ complain: "Complain now", push: "You can follow up", escalate: c.country === "NG" ? "Go to the CBN" : "Go to the RBI" })[action];

/** Which of the bank's three working days `day` is, or 0 when it is none of them. */
function bankDay(c: Case, day: Day): number {
  if (c.country !== "NG" || !c.complainedOn || !isWorkingDay(day, NIGERIA.holidays)) return 0;
  return [1, 2, 3].find((n) => addWorkingDays(c.complainedOn!, n, NIGERIA.holidays) === day) ?? 0;
}

function dayOff(c: Case, day: Day): string {
  if (c.country !== "NG") return "";
  if (NIGERIA.holidays.has(day)) return "Public holiday";
  return isWorkingDay(day, NIGERIA.holidays) ? "" : "Weekend";
}

/** What one day was, or is. Only today, or a day still to come, tells the person to act. */
function step(c: Case, day: Day, today: Day): Step {
  const { action } = decide(c, day);
  const canAct = action !== "wait" && action !== "done";
  if (day === c.refundedOn) return { day, kind: "act", note: "The money came back" };
  if (day === c.complainedOn) return { day, kind: "event", note: "You complained" };
  if (canAct && day >= today) return { day, kind: "act", note: actNote(c, action) };
  if (day === c.sentOn) return { day, kind: "event", note: c.shop ? "Payment failed" : "Transfer failed" };
  if (c.country === "IN") {
    const late = day > reverseBy(c);
    return { day, kind: late ? "late" : "bank", note: late ? (day > today ? "₹100 more if it isn't back" : "₹100 more owed") : "Bank's day to reverse it" };
  }
  const off = dayOff(c, day);
  if (off) return { day, kind: "off", note: off };
  if (action === "complain") return { day, kind: "wait", note: "Bank not told yet" };
  if (canAct) return { day, kind: "wait", note: action === "push" ? "You could follow up" : "You could go higher" };
  const n = bankDay(c, day);
  return n ? { day, kind: "bank", note: `Bank's day ${n} of 3` } : { day, kind: "wait", note: "Waiting" };
}

/** Every day from the start of the count to the day Pada may next act, or the day the money came back. */
export function countedDays(c: Case, today: Day): Step[] {
  const start = c.complainedOn ?? c.sentOn;
  const decision = decide(c, today);
  const end = c.refundedOn ?? decision.until ?? today;
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => step(c, addDays(start, i), today));
}

/** Runs the real rules one day at a time, doing what Pada suggests when it suggests it. */
export function play(start: Case, from: Day, days: number): Frame[] {
  const c = { ...start };
  let sent = 0;
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    const frame = { ...step(c, day, day), decision: decide(c, day) };
    const { action } = frame.decision;
    if (action === "complain") c.complainedOn = day;
    if (action === "push") c.pushedOn = day;
    if (action === "escalate") c.escalatedOn = day;
    if (action !== "wait" && action !== "done") sent++;
    return { ...frame, sent };
  });
}

/** The answer in one word, and the reason in plain words. */
export function answer(c: Case, today: Day): { title: string; because: string } {
  const d = decide(c, today);
  const late = d.owedPerDelay
    ? `The bank had until ${shortDate(reverseBy(c))}. The rule adds ₹100 for each day after that: ₹${d.owedPerDelay} so far.`
    : "";
  switch (d.action) {
    case "done":
      return { title: "Done", because: "The money is back. There is nothing left to send." };
    case "complain":
      return { title: "Complain", because: late || "A failed transfer should be reversed within 24 hours. The bank's 3 working days start when you complain, so send one clear message today." };
    case "push":
      return { title: "Follow up", because: "The bank's 3 working days have passed. Send one polite message today." };
    case "escalate":
      return c.country === "NG"
        ? { title: "Go higher", because: "Two weeks have passed since you complained. You can now take it to the Central Bank of Nigeria." }
        : { title: "Go higher", because: today <= d.before!
            ? `One month has passed since you complained. You can now go to the RBI Ombudsman, until ${shortDate(d.before!)}.`
            : `The Ombudsman takes complaints until ${longDate(d.before!)}, or 90 days after your bank's last message. It may be too late. Call the RBI free on 14448 and ask first.` };
    case "wait":
      return { title: "Wait", because: whyWait(c, today, d, late) };
  }
}

function whyWait(c: Case, today: Day, d: Decision, late: string): string {
  if (!d.until) return "Your case is with the regulator. Pada will not send anything more to the bank.";
  if (c.country === "IN") {
    const until = `The bank has until ${shortDate(reverseBy(c))} to reverse it.`;
    return c.complainedOn
      ? `${late || until} If it is still not solved, you can go to the RBI Ombudsman on ${shortDate(d.until)}.`.trim()
      : until;
  }
  const off = dayOff(c, today);
  const today_ = off === "Weekend" ? "Banks are closed at the weekend." : off ? "Today is a public holiday." : "";
  if (d.rule === "ng-2-weeks") return `${today_} If it is still not solved, you can go to the Central Bank of Nigeria on ${shortDate(d.until)}.`.trim();
  const lastDay = addWorkingDays(c.complainedOn!, 3, NIGERIA.holidays);
  if (today > lastDay) return `${today_} The bank's 3 working days have passed, so you can follow up on ${shortDate(d.until)}.`.trim();
  const n = bankDay(c, today);
  return n
    ? `This is day ${n} of the bank's 3 working days, which end on ${shortDate(lastDay)}.`
    : `${today_} The bank's 3 working days end on ${shortDate(lastDay)}.`.trim();
}
