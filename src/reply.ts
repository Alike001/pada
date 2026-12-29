import type { Day } from "./calendar.ts";
import { decide, type Case } from "./decide.ts";
import { shortDate } from "./explain.ts";

/** What a bank's words amount to. No AI: unsure means "other", and nothing changes. */
export type ReplyKind = "credit" | "says-back" | "promised" | "working" | "arrived" | "other";

const MONEY = String.raw`(?:NGN|INR|Rs\.?|₦|₹|N)\s*([\d,]+(?:\.\d+)?)`;
const ALERT = new RegExp(String.raw`\bcredit(?:\s*(?:alert|amount|amt))?\s*[:\-]\s*${MONEY}`, "i");
/** Alerts laid out as a form: "Account Credited", then "Transaction Amount : NGN5,000.00". */
const CREDIT_FORM = /^\s*(?:account\s+credited|credit\s+(?:alert|notification))\b|\btransaction\s+type\s*[:\-]\s*cr(?:edit)?\b/im;
const FORM_AMOUNT = new RegExp(String.raw`\bamount\s*[:\-]\s*${MONEY}`, "i");
const CREDITED = [new RegExp(String.raw`\bcredited\s+(?:with|by|for)\s+${MONEY}`, "i"), new RegExp(String.raw`${MONEY}[^.!?\n]{0,30}\bcredited\b`, "i")];
const RETURNED = String.raw`(?:revers|refund|credit|resolv)`;
const PROMISE = new RegExp(String.raw`\b(?:will|shall)\s+(?:now\s+)?be\s+(?:\w+ly\s+)?(?:reversed|refunded|credited)\b`, "i");
const DOUBT = /\b(?:not|cannot|unable|once|until|when|if)\b/i;
/** "Has not been reversed" and "once it is resolved" are delays, not refunds. */
const NOT_YET = new RegExp(String.raw`\b(?:will|shall|would|should|may|not|cannot|unable|once|until|when|if|before|being|to be)\b[^.!?\n]{0,40}\b${RETURNED}`, "i");
const RETURNED_NOW = new RegExp(String.raw`\b(?:has|have|had|was|were|been|successfully)\b[^.!?\n]{0,30}\b(?:reversed|refunded|credited|resolved)\b`, "i");
const WORKING = /working on|look(?:ing)? into|investigat|in progress|process(?:ing|ed)\b|bear with us|kindly wait|be patient|under review|escalated to|forwarded to/i;

/** "The beneficiary was credited" means the other account, not the person's own. */
const THERE = /\b(?:beneficiary|recipient|receiver|receiving bank)\b[^.!?\n]{0,60}\b(?:credited|received)\b|\bcredited\b[^.!?\n]{0,40}\b(?:beneficiary|recipient|receiver)\b|\b(?:transaction|transfer|payment)\b[^.!?\n]{0,40}\b(?:successful|completed)\b/i;
const NOT_THERE = /\b(?:not|never|unable|cannot|could|will|shall|once|until|when|if|before)\b|revers|refund/i;

/** Drops quoted lines and subjects, which often repeat the person's own message. */
const ownWords = (text: string) =>
  text.slice(0, 8000).split(/^On .{5,200}wrote:\s*$/m)[0]!.split("\n").filter((line) => !/^\s*(?:>|subject:)/i.test(line)).join("\n");

export function readReply(text: string, amount?: number): ReplyKind {
  const words = ownWords(text);
  const matches = (found: RegExpMatchArray | null) =>
    found !== null && (amount === undefined ? /revers|refund|\brvsl\b/i.test(words) : Number(found[1]!.replaceAll(",", "")) === amount);
  if (matches(words.match(ALERT))) return "credit";
  if (CREDIT_FORM.test(words) && FORM_AMOUNT.test(words)) return matches(words.match(FORM_AMOUNT)) ? "credit" : "other";
  if (words.split(/[!?\n]|\.(?!\d)/).some((s) => THERE.test(s) && !NOT_THERE.test(s))) return "arrived";
  if (words.split(/[.!?\n]/).some((s) => PROMISE.test(s) && !DOUBT.test(s))) return "promised";
  if (NOT_YET.test(words)) return "working";
  if (CREDITED.some((pattern) => matches(words.match(pattern)))) return "credit";
  if (CREDITED.some((pattern) => pattern.test(words))) return "other"; // money came in, but not this money
  if (RETURNED_NOW.test(words)) return "says-back";
  return WORKING.test(words) ? "working" : "other";
}

const NEXT = { complain: "tell your bank", push: "follow up", escalate: "go to the regulator" } as const;

/** What the reply means for the person's date. It never says the money is back; only they can see that. */
export function explainReply(kind: ReplyKind, c: Case, today: Day): string {
  const d = decide(c, today);
  if (d.action === "done") return "You told Pada the money is back, so there is nothing left to do.";
  if (kind === "credit") return "This looks like the same amount coming in. Check your balance. If the money is there, tell Pada and it will stop.";
  if (kind === "says-back") return "Your bank says it is settled. Check your balance before you believe it. If the money is there, tell Pada and it will stop.";

  if (kind === "promised" && d.action === "wait" && d.until) {
    const next = decide(c, d.until).action;
    return `That is a promise, not a refund. Keep the message, and check your balance. If the money hasn't come by ${shortDate(d.until)}, you can ${next === "wait" || next === "done" ? "check again" : NEXT[next]}.`;
  }
  const start = kind === "promised" ? "Your bank promised to return it, but a promise is not a refund." : kind === "arrived" ? "Your bank says the money reached the other account. " + (c.shop ? "Ask the shop to check first. If they got it, ask them for a refund. If they didn't" : "Check there first. If it isn't there") + ", ask your bank for proof that it was credited." : kind === "working" ? "Your bank says it is still working on it." : "Pada couldn't tell what this reply means, so nothing has changed.";
  if (d.action !== "wait") return `${start} Today is the day to ${NEXT[d.action]}, and your message is ready.`;
  if (!d.until) return `${start} Your case is with the regulator.`;
  const next = decide(c, d.until).action;
  const act = next === "wait" || next === "done" ? "check again" : NEXT[next];
  if (kind === "arrived") return `${start} Your date stays the same: you can ${act} on ${shortDate(d.until)}.`;
  return kind === "working"
    ? `${start} That doesn't change your date: you can ${act} on ${shortDate(d.until)}. You don't need to answer them today.`
    : `${start} You can ${act} on ${shortDate(d.until)}.`;
}
