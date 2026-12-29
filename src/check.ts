import { addDays, daysBetween, type Day } from "./calendar.ts";
import { decide, type Case, type Decision } from "./decide.ts";
import { answer, countedDays, shortDate, type Step } from "./explain.ts";
import { draft, type Message } from "./message.ts";
import { RULES, type RuleId } from "./rules.ts";

export type Input = Record<string, string | undefined>;

export type Check = {
  today: Day;
  title: string;
  because: string;
  maySendToday: boolean;
  action: Decision["action"] | "none";
  nextDate?: Day;
  /** True when a holiday could still be announced and move nextDate. */
  dateMayMove: boolean;
  rule?: (typeof RULES)[RuleId];
  days: Step[];
  message: Message | null;
};

const ZONES = { NG: "Africa/Lagos", IN: "Asia/Kolkata" } as const;

/** Today's date where the bank is. */
export function todayIn(country: string, now: Date): Day {
  const zone = ZONES[country as keyof typeof ZONES] ?? "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(now);
}

/** Answers one question: may this person message their bank today, and why? */
export function check(input: Input, today: Day): Check {
  const { country, debited } = input;
  if (country !== "NG" && country !== "IN") throw new Error("country must be NG or IN");
  if (debited !== "yes" && debited !== "no" && debited !== "unsure") throw new Error("debited must be yes, no or unsure");

  const paid = input.paid || "person";
  if (paid !== "person" && paid !== "shop") throw new Error("paid must be person or shop");
  if (paid === "shop" && country !== "IN") throw new Error("paid can only be shop for India");

  const nothingToSend = { today, maySendToday: false, action: "none" as const, dateMayMove: false, days: [], message: null } satisfies Partial<Check>;
  if (debited === "no") {
    return {
      ...nothingToSend,
      title: "Nothing to chase",
      because: "No money left your account, so there is nothing for the bank to return. Bank networks can be slow at busy times. Check your balance again before you retry.",
    };
  }
  if (debited === "unsure") {
    return {
      ...nothingToSend,
      title: "Check your balance first",
      because: "A screen that says failed does not always mean no money was taken. Look at your balance or statement, then come back. Do not send the money again until you know.",
    };
  }

  const sentOn = date("sent", input.sent, today);
  const complainedOn = input.complained ? date("complained", input.complained, today) : undefined;
  const amount = input.amount ? Number(input.amount) : undefined;
  if (amount !== undefined && !(amount > 0 && Number.isFinite(amount))) throw new Error("amount must be a number above 0");

  return view({ country, sentOn, complainedOn, amount, ...(paid === "shop" ? { shop: true } : {}) }, today);
}

/** Everything a person needs to see about a case today. */
export function view(c: Case & { amount?: number }, today: Day): Check {
  const decision = decide(c, today);
  return {
    today,
    ...answer(c, today),
    maySendToday: decision.action !== "wait" && decision.action !== "done",
    action: decision.action,
    nextDate: decision.until,
    dateMayMove: !decision.certain,
    rule: decision.rule && RULES[decision.rule],
    days: countedDays(c, today),
    message: draft(c, decision),
  };
}

export function date(name: string, value: string | undefined, today: Day): Day {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} must be a date like 2026-12-28`);
  addDays(value, 0); // throws when the date does not exist
  if (value > today) throw new Error(`${name} cannot be in the future`);
  if (daysBetween(value, today) > 365) throw new Error(`${name} is more than a year ago, which Pada does not cover`);
  return value;
}

const HEADLINES: Partial<Record<Check["action"], string>> = { push: "Follow up today", complain: "Tell your bank today", escalate: "Go higher today", done: "The money is back" };

/** The big words at the top of an answer. */
export function headline(r: Check): string {
  if (r.action !== "wait" || !r.nextDate) return HEADLINES[r.action] ?? r.title;
  const left = daysBetween(r.today, r.nextDate);
  return left === 1 ? "Wait 1 day" : `Wait ${left} days`;
}

/** The same answer, as it is read out. */
export const aloud = (r: Check): string =>
  `${headline(r)}. ${r.because}${r.nextDate ? ` Come back on ${shortDate(r.nextDate)}.` : ""}`.replace(/₹(\d+)/g, "$1 rupees");

export type Ahead = { day: Day; action: "complain" | "push" | "escalate"; message: Message };

/** Every step still to come if nothing changes, each with its message already written. */
export function ahead(start: Case & { amount?: number }, today: Day): Ahead[] {
  const c = { ...start };
  const steps: Ahead[] = [];
  let day = today;
  while (steps.length < 3) {
    const d = decide(c, day);
    if (d.action === "done") break;
    if (d.action === "wait") {
      if (!d.until) break;
      day = d.until;
      continue;
    }
    steps.push({ day, action: d.action, message: draft(c, d)! });
    c[({ complain: "complainedOn", push: "pushedOn", escalate: "escalatedOn" } as const)[d.action]] = day;
  }
  return steps;
}
