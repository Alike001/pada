import type { Case, Decision } from "./decide.ts";
import { longDate } from "./explain.ts";

/** An empty `to` means the bank's own support address, which the person fills in. */
export type Message = { to: string; subject: string; body: string };

/** Writes the message for today, or nothing when today is a day to wait. */
export function draft(c: Case & { amount?: number }, d: Decision): Message | null {
  const sign = c.country === "NG" ? "₦" : "₹";
  const locale = c.country === "NG" ? "en-NG" : "en-IN";
  const money = c.amount ? `${sign}${c.amount.toLocaleString(locale)} ` : "";
  const what = `${money}failed transfer on ${longDate(c.sentOn)}`;
  const happened = `On ${longDate(c.sentOn)} I made a ${money}transfer. It failed, but my account was debited and the money has not come back.`;
  const reference = "Transaction reference: [add your transaction reference]";
  const reported = c.complainedOn ? longDate(c.complainedOn) : "";
  const write = (to: string, subject: string, ...parts: string[]): Message => ({
    to,
    subject,
    body: ["Hello,", ...parts, "Thank you,\n[your name and phone number]"].join("\n\n"),
  });

  switch (d.action) {
    case "complain":
      return write(
        "",
        `Not reversed: ${what}`,
        happened,
        reference,
        c.country === "IN"
          ? "The RBI's Digital Payments – Customer Protection Directions, 2026 (Table 1) set reversal by the day after the transfer, with ₹100 for each day of delay after that. Please reverse the money, add any compensation due, and send me a complaint number."
          : "Please reverse the money, and send me a complaint number and the date it will be completed.",
      );
    case "push":
      return write(
        "",
        `Follow-up: ${what}`,
        `${happened} I reported this on ${reported}.`,
        reference,
        "Three working days have now passed. The CBN's Regulation on Instant EFT (2018), section 10.1.2, says these disputes should be resolved within 3 working days.",
        "Please reverse the money, or tell me what is holding it up and the date it will be completed.",
      );
    case "escalate":
      return c.country === "NG"
        ? write(
            "cpd@cbn.gov.ng",
            `Unresolved complaint: ${what}`,
            `${happened} I first complained to my bank on ${reported}. Two weeks have passed and it is not resolved.`,
            `My bank: [bank name]\nAccount number: [your account number. Add it in your email, not on Pada]\n${reference}\nComplaint number: [your complaint number, if the bank gave you one]`,
            "I have attached my first complaint and the bank's reply. Please help me get this resolved.",
            "My details: [your name, address, phone number and email]",
          )
        : write(
            "",
            `Unresolved complaint: ${what}`,
            `${happened} I first complained to my bank on ${reported}. One month has passed and it is not resolved.`,
            `My bank: [bank name]\n${reference}`,
            "Please help me get this resolved.",
          );
    default:
      return null;
  }
}
