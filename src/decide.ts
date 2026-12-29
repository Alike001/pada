import { addDays, addMonth, addWorkingDays, daysBetween, isWorkingDay, type Day } from "./calendar.ts";
import { NIGERIA, type RuleId } from "./rules.ts";

export type Case = {
  country: "NG" | "IN";
  sentOn: Day;
  /** India only: a UPI payment to a shop, which has its own limit. */
  shop?: boolean;
  complainedOn?: Day;
  pushedOn?: Day;
  escalatedOn?: Day;
  refundedOn?: Day;
};

export type Decision = {
  action: "wait" | "complain" | "push" | "escalate" | "done";
  /** The first day Pada may act again. */
  until?: Day;
  rule?: RuleId;
  /** False when a holiday could still be announced and move the date. */
  certain: boolean;
  /** The last day the regulator takes the complaint. India only. */
  before?: Day;
  /** Rupees due so far for the delay. India only. */
  owedPerDelay?: number;
};

/** Decides whether to act today. No AI: the same case and date always give the same answer. */
export function decide(c: Case, today: Day): Decision {
  if (c.complainedOn && c.complainedOn < c.sentOn) throw new Error("The complaint is dated before the transfer");
  if (c.refundedOn) return { action: "done", certain: true };
  if (c.escalatedOn) return { action: "wait", certain: true };
  return c.country === "NG" ? nigeria(c, today) : india(c, today);
}

function nigeria(c: Case, today: Day): Decision {
  if (!c.complainedOn) return { action: "complain", rule: "ng-3-working-days", certain: true };

  const { holidays, announcedUntil } = NIGERIA;
  const pushOn = addWorkingDays(c.complainedOn, 4, holidays); // three for the bank, then ours
  const escalateOn = addWorkingDays(addDays(c.complainedOn, 13), 1, holidays); // day 14, or the next working day

  const [action, dueOn, rule] =
    today >= escalateOn || c.pushedOn
      ? (["escalate", escalateOn, "ng-2-weeks"] as const)
      : (["push", pushOn, "ng-3-working-days"] as const);

  if (today >= dueOn && isWorkingDay(today, holidays)) return { action, rule, certain: true };
  const until = today >= dueOn ? addWorkingDays(today, 1, holidays) : dueOn;
  return wait(until, rule, until <= announcedUntil);
}

/** The last day the Indian bank has to reverse it by itself. */
export const reverseBy = (c: Case): Day => addDays(c.sentOn, c.shop ? 5 : 1);

function india(c: Case, today: Day): Decision {
  const limit = reverseBy(c);
  const rule = c.shop ? "in-5-days" : "in-next-day";
  const owedPerDelay = Math.max(0, daysBetween(limit, today)) * 100;
  if (!c.complainedOn) {
    return today > limit
      ? { action: "complain", rule, certain: true, owedPerDelay }
      : { ...wait(addDays(limit, 1), rule, true), owedPerDelay };
  }
  // The directions say one month and the Ombudsman says 30 full days. The later one satisfies both.
  const [month, thirty] = [addMonth(c.complainedOn), addDays(c.complainedOn, 31)];
  const escalateOn = month > thirty ? month : thirty;
  return today >= escalateOn
    ? { action: "escalate", rule: "in-30-days", certain: true, owedPerDelay, before: addDays(c.complainedOn, 30 + 90) }
    : { ...wait(escalateOn, "in-30-days", true), owedPerDelay };
}

const wait = (until: Day, rule: RuleId, certain: boolean): Decision => ({ action: "wait", until, rule, certain });
