import type { Case, Decision } from "./decide.ts";
import { longDate } from "./explain.ts";

/** An empty `to` means the bank's own support address, which the person fills in. */
export type Message = { to: string; subject: string; body: string; /** The regulator's own form, when there is one. */ online?: string };

/** Writes the message for today, or nothing when today is a day to wait. */
export function draft(c: Case & { amount?: number }, d: Decision): Message | null {
  const sign = c.country === "NG" ? "₦" : "₹";
  const locale = c.country === "NG" ? "en-NG" : "en-IN";
  const money = c.amount ? `${sign}${c.amount.toLocaleString(locale)} ` : "";
  const what = `${money}failed ${c.shop ? "UPI payment to a shop" : "transfer"} on ${longDate(c.sentOn)}`;
  const happened = `On ${longDate(c.sentOn)} ${c.shop ? `I paid a shop ${money.trim() || "money"} by UPI. The shop did not get it, but my` : `I made a ${money}transfer. It failed, but my`} account was debited and the money has not come back.`;
  const rbi = `The RBI's Digital Payments – Customer Protection Directions, 2026 (Table 1) set reversal ${c.shop ? "within 5 days of the payment" : "by the day after the transfer"}, with ₹100 for each day of delay after that.`;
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
          ? `${rbi} Please reverse the money, add any compensation due, and send me a complaint number.`
          : "The CBN's Regulation on Instant EFT (2018), section 11, sets 24 hours for reversing a failed transfer. Please reverse the money, and send me a complaint number and the date it will be completed.",
      );
    case "push":
      return write(
        "",
        `Follow-up: ${what}`,
        `${happened} I reported this on ${reported}.`,
        reference,
        "Three working days have now passed. The CBN's Regulation on Instant EFT (2018), section 10.1.2, says these disputes should be resolved within 3 working days, and section 11 sets 24 hours for reversing a failed transfer.",
        "Please reverse the money, or tell me what is holding it up and the date it will be completed.",
      );
    case "escalate":
      return c.country === "NG"
        ? write(
            "cpd@cbn.gov.ng",
            `Unresolved complaint: ${what}`,
            `${happened} I first complained to my bank on ${reported}. Two weeks have passed and it is not resolved.`,
            `My bank: [bank name]\nAccount number: [your account number. Add it in your email, not on Pada]\n${reference}\nComplaint number: [your complaint number, if the bank gave you one]`,
            "I have attached my first complaint and any reply from the bank. Please help me get this resolved.",
            "My details: [your name, address, phone number and email]",
          )
        : {
            ...write(
              "crpc@rbi.org.in",
              `Complaint to the RBI Ombudsman: ${what}`,
              `${happened} I first complained to my bank on ${reported}. More than 30 days have passed and it is not resolved.`,
              `My bank: [bank name and branch]\n${reference}\nComplaint number: [your complaint number from the bank]`,
              `${rbi} I ask for the money to be returned, with any compensation due.`,
              "I have attached my first complaint and any reply from the bank.",
              "My details: [your name, full postal address, mobile number and email]",
            ),
            online: "https://cms.rbi.org.in",
          };
    default:
      return null;
  }
}
