import { randomBytes } from "node:crypto";
import { daysBetween } from "./calendar.ts";
import { check, todayIn, type Input } from "./check.ts";
import { decide } from "./decide.ts";
import { answer, longDate } from "./explain.ts";
import { draft } from "./message.ts";
import { RULES, type RuleId } from "./rules.ts";
import type { Store, Watched } from "./store.ts";

export type Mail = { to: string; subject: string; text: string };
export type Send = (mail: Mail) => Promise<void>;

/** The mail service clearly said no, so nothing went out and it is safe to try again. */
export class Rejected extends Error {}
/** The person asked for something Pada won't do. The message is written for them. */
export class Refused extends Error {}

const LINKS_PER_ADDRESS = 3;
const LINKS_PER_DAY = 50;
const HOLD_DAYS = 2; // time to check a balance before Pada suggests a follow-up
export const FOOTER = "Pada will never ask for your PIN, password or account number.";

const caseLink = (site: string, key: string) => `${site}/case#case=${key}`;

function readEmail(value: string | undefined): string {
  const email = (value ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[a-z]{2,}$/.test(email)) throw new Refused("Enter a valid email address.");
  return email;
}

/** Starts a case and gives back its key. Pada only writes to an address once its owner opens the link sent there. */
export async function invite(store: Store, send: Send, input: Input, now: Date, site: string): Promise<string> {
  const email = readEmail(input.email);
  const today = todayIn(input.country ?? "", now);
  check(input, today); // refuses bad dates and amounts, with a reason
  if (input.debited !== "yes") throw new Refused("Nothing to watch until money has left your account.");

  const { toAddress, toAnyone } = store.invited(email, now);
  if (toAddress >= LINKS_PER_ADDRESS) throw new Refused("We already sent 3 links to this address today. Check your spam folder.");
  if (toAnyone >= LINKS_PER_DAY) throw new Refused("Pada has reached its limit for new cases today. Try again tomorrow, or add the date to your calendar.");
  store.noteInvite(email, now);

  const code = randomBytes(16).toString("base64url");
  const key = store.create(
    {
      country: input.country as Watched["country"],
      sentOn: input.sent!,
      shop: input.paid === "shop" || undefined,
      complainedOn: input.complained || undefined,
      amount: input.amount ? Number(input.amount) : undefined,
      email,
    },
    now,
    code,
  );
  const text = [
    "Hello,",
    "Open this link so Pada can email you on the right day about your failed transfer:",
    `${caseLink(site, key)}&yes=${code}`,
    "Pada will check it every morning and email you only on the day there is something to do.",
    "Keep this email. The link also opens your case on any other phone or computer, so don't share it. If you didn't ask for this, ignore it. Pada will forget it within three days.",
    FOOTER,
  ].join("\n\n");
  try {
    await send({ to: email, subject: "Pada: open this to turn on your reminders", text });
  } catch (error) {
    store.remove(key);
    throw error;
  }
  return key;
}

function notice(c: Watched, today: string): Mail | null {
  const decision = decide(c, today);
  const message = draft(c, decision);
  if (!message) return null;
  const { because } = answer(c, today);
  const subject = {
    complain: "Today is the day to tell your bank",
    push: "Today is the day to follow up with your bank",
    escalate: "You can now take your case higher",
    wait: "",
    done: "",
  }[decision.action];
  const rule = decision.rule && RULES[decision.rule];
  const text = [
    "Hello,",
    because,
    rule ? `The rule: ${rule.says}\n${rule.source}\n${rule.url}` : "",
    `Here is a message you can send${message.to ? ` to ${message.to}` : " to your bank's support address"}. Send it from your own email, so they know it is you.${message.online ? ` You can also fill in the form at ${message.online}` : ""}`,
    `----------\nSubject: ${message.subject}\n\n${message.body}\n----------`,
    "After you send it, open Pada, tap “My case” and then “I sent it”. On a new phone, use the link in your first email from Pada. If the money is already back, tap “The money is back” and Pada will stop.",
    FOOTER,
  ];
  return { to: c.email, subject, text: text.filter(Boolean).join("\n\n") };
}

/** What Pada does each morning: look at every case, and write only to people who can act today. */
export async function morning(store: Store, send: Send, now: Date, changed: ReadonlySet<RuleId> = new Set()): Promise<{ watching: number; sent: number }> {
  const day = todayIn("NG", now);
  store.forget(now, day);
  const cases = store.open();
  const reasons: Record<string, number> = {};
  let sent = 0;

  for (const c of cases) {
    const today = todayIn(c.country, now);
    let reason: string;
    try {
      reason = await look(store, send, c, today, changed);
    } catch {
      reason = "Could not be checked"; // one broken case must not stop the others
    }
    if (reason === "Wrote to the person") sent++;
    reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  store.write({ day, at: now.toISOString(), watching: cases.length, sent, reasons });
  return { watching: cases.length, sent };
}

async function look(store: Store, send: Send, c: Watched, today: string, changed: ReadonlySet<RuleId>): Promise<string> {
  const { action, until, rule } = decide(c, today);
  const mail = notice(c, today);
  if (!mail) return until ? `Too early. Next date: ${longDate(until)}` : "With the regulator";
  if (rule && changed.has(rule)) return "The official rule page changed. Holding until a person reads it";
  const maybeBack = store.maybeBackOn(c.id);
  if (maybeBack && daysBetween(maybeBack, today) <= HOLD_DAYS) return "The money may be back. Waiting for the person to check";
  if (!store.claim(c.id, action, today)) return "Already wrote. Waiting for the person";
  try {
    await send(mail);
  } catch (error) {
    if (error instanceof Rejected) {
      store.release(c.id, action);
      return "The email was refused. Trying again tomorrow";
    }
    // It may have gone out. Sending twice is worse than asking the person to look.
    store.settle(c.id, action, "unclear");
    return "The email may not have arrived. Not sending twice";
  }
  store.settle(c.id, action, "sent");
  return "Wrote to the person";
}
