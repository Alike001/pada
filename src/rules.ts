import type { Day } from "./calendar.ts";

/** Every limit Pada relies on, with the official page it was read from. */
export const RULES = {
  "ng-24-hours": {
    says: "A failed transfer should be reversed within 24 hours. If it isn't and a customer complains, the CBN can fine the bank ₦10,000.",
    source: "CBN Regulation on Instant EFT (2018), 11.0",
    url: "https://www.cbn.gov.ng/out/2018/bpsd/regulation%20on%20instant%20payment.pdf",
    checkedOn: "2026-12-29",
  },
  "ng-3-working-days": {
    says: "Instant transfer disputes should be resolved within 3 working days.",
    source: "CBN Regulation on Instant EFT (2018), 10.1.2",
    url: "https://www.cbn.gov.ng/out/2018/bpsd/regulation%20on%20instant%20payment.pdf",
    checkedOn: "2026-12-28",
  },
  "ng-2-weeks": {
    says: "Complain to your bank first. If it isn't resolved in 2 weeks, you can take it to the CBN.",
    source: "CBN, Complaints Management",
    url: "https://www.cbn.gov.ng/supervision/cpdcomgt.html",
    checkedOn: "2026-12-28",
  },
  "in-next-day": {
    says: "If the money didn't arrive, it should be reversed by the day after the transfer, with ₹100 for each day after that.",
    source: "RBI Digital Payments – Customer Protection Directions (2026), Table 1",
    url: "https://www.rbi.org.in/notifications/reserve-bank-india-digital-payments-customer-protection-directions-2026-645397",
    checkedOn: "2027-01-01",
  },
  "in-5-days": {
    says: "If you paid a shop by UPI and the shop got no confirmation, it should be reversed within 5 days, with ₹100 for each day after that.",
    source: "RBI Digital Payments – Customer Protection Directions (2026), Table 1",
    url: "https://www.rbi.org.in/notifications/reserve-bank-india-digital-payments-customer-protection-directions-2026-645397",
    checkedOn: "2027-01-01",
  },
  "in-30-days": {
    says: "Complain to your bank first. If it isn't solved in 30 days, you can go to the RBI Ombudsman, within 90 days after that.",
    source: "RBI, Integrated Ombudsman Scheme (2026), questions 9 and 17",
    url: "https://www.rbi.org.in/faqs/reserve-bank-integrated-ombudsman-scheme-2026-153",
    checkedOn: "2027-01-01",
  },
} as const;

export type RuleId = keyof typeof RULES;

/** Nigerian holidays are announced one season at a time, so later dates can still move. */
export const NIGERIA = {
  holidays: new Set<Day>(["2026-12-25", "2026-12-28", "2027-01-01"]),
  announcedUntil: "2027-01-01",
};
