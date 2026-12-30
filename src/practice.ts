import { addDays } from "./calendar.ts";
import type { Send } from "./watch.ts";

export type Practice = { now: () => Date; send: Send; address: string };

/** For trying Pada on your own computer: emails are printed instead of sent, and the date can be moved. */
export function practice(env: Record<string, string | undefined>, print: (text: string) => void = console.log): Practice | undefined {
  if (env.PADA_PRACTICE !== "1" || env.PADA_INBOX) return; // a real mailbox always wins
  const day = env.PADA_TODAY;
  if (day) {
    try {
      addDays(day, 0);
    } catch {
      throw new Error(`PADA_TODAY is "${day}". Write a real date like 2027-01-04.`);
    }
  }
  const line = "=".repeat(64);
  return {
    now: () => (day ? new Date(`${day}T07:00:00Z`) : new Date()), // 8:00 in Lagos
    send: async ({ to, subject, text }) => print([line, "PRACTICE EMAIL. Nothing was sent.", `To: ${to}`, `Subject: ${subject}`, "", text, line].join("\n")),
    address: "practice@localhost",
  };
}
