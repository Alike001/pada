import type { Day } from "./calendar.ts";

/** Every limit Pada relies on, with the official page it was read from. */
export const RULES = {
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
    url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0",
    checkedOn: "2026-12-28",
  },
  "in-1-month": {
    says: "If it's still unresolved after one month, you can go to the RBI Ombudsman.",
    source: "RBI Digital Payments – Customer Protection Directions (2026), 5.4(c)",
    url: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0",
    checkedOn: "2026-12-28",
  },
} as const;

export type RuleId = keyof typeof RULES;

/** Nigerian holidays are announced one season at a time, so later dates can still move. */
export const NIGERIA = {
  holidays: new Set<Day>(["2026-12-25", "2026-12-28", "2027-01-01"]),
  announcedUntil: "2027-01-01",
};
