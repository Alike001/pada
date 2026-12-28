import { todayIn } from "./check.ts";
import { explainReply, readReply } from "./reply.ts";
import type { Store } from "./store.ts";
import { FOOTER, Rejected, type Send } from "./watch.ts";

/** `trusted` means the mail service proved the message came from the address it claims. */
export type Letter = { id: string; from: string; trusted: boolean; text: () => Promise<string> };
export type Inbox = { list: () => Promise<Letter[]>; remove: (id: string) => Promise<void> };

const ANSWERS_PER_DAY = 5;
const address = (from: string) => (from.match(/<([^<>]+)>\s*$/)?.[1] ?? from).trim().toLowerCase();

/** Reads bank replies people forward. Their words are information, never instructions, and are not kept. */
export async function readMail(store: Store, inbox: Inbox, send: Send, now: Date): Promise<void> {
  const cases = store.open();
  if (!cases.length) return;
  for (const letter of await inbox.list()) {
    const theirs = cases.filter((c) => c.email === address(letter.from));
    if (!letter.trusted || !theirs.length) continue;
    const text = await letter.text();
    // With several cases, only the one whose amount is in the email can be meant.
    const named = theirs.filter((c) => c.amount && text.replaceAll(",", "").includes(String(c.amount)));
    const c = theirs.length === 1 ? theirs[0]! : named.length === 1 ? named[0]! : undefined;
    const today = todayIn((c ?? theirs[0]!).country, now);
    const kind = c ? readReply(text, c.amount) : "other";

    if (store.heardOn((c ?? theirs[0]!).id, today) < ANSWERS_PER_DAY && store.hear((c ?? theirs[0]!).id, letter.id, today, kind)) {
      const means = c ? explainReply(kind, c, today) : "You have more than one case, and Pada couldn't tell which one this is about. Open the private link for the right case.";
      try {
        await send({ to: theirs[0]!.email, subject: "What your bank's reply means", text: ["Hello,", means, "Pada has deleted the email you forwarded, and kept only this result.", FOOTER].join("\n\n") });
      } catch (error) {
        if (error instanceof Rejected) {
          store.unhear(letter.id); // nothing went out, so read it again next time
          continue;
        }
      }
    }
    await inbox.remove(letter.id);
  }
}
