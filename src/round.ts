import { daysBetween } from "./calendar.ts";
import { todayIn } from "./check.ts";
import { longDate } from "./explain.ts";
import { readMail, type Inbox } from "./mailbox.ts";
import { tidyProof, type Vault } from "./proof.ts";
import { download, inspect, type Get } from "./rulewatch.ts";
import type { Store } from "./store.ts";
import { morning, type Send } from "./watch.ts";

export type Kit = { store: Store; send: Send; site: string; inbox?: Inbox; vault?: Vault; open?: Get; keeperEmail?: string };

const UNREAD_DAYS = 3;

/** Everything Pada does each morning. `late` means the alarm failed and a visit started it instead. */
export async function round(kit: Kit, now: Date, late = false): Promise<{ watching: number; sent: number; held: number }> {
  const { store, send, inbox, vault, open = download } = kit;
  const day = todayIn("NG", now);
  store.noteSources(await inspect(open), day);
  if (inbox) await readMail(store, inbox, send, now).catch((error) => console.error("inbox not read:", error.name));
  if (vault) await tidyProof(store, vault, day);
  const held = store.held();
  const done = await morning(store, send, now, held);
  try {
    store.copy();
  } catch (error) {
    console.error("no copy made:", (error as Error).message);
  }
  await warnKeeper(kit, day, late);
  return { ...done, held: held.size };
}

/** Tells the keeper that Pada started from its morning copy. */
export async function tellRestored({ send, site, keeperEmail }: Kit): Promise<void> {
  if (!keeperEmail) return;
  await send({
    to: keeperEmail,
    subject: "Pada restored its records from a copy",
    text: ["Pada's records were damaged or missing when it started, so it went back to its last copy.", "Anything people added after that copy may be gone. The damaged file, if there was one, is kept beside the new one as pada.db.broken.", `See the diary: ${site}/live#diary`].join("\n\n"),
  });
}

/** Writes to the keeper only when a person is needed, and once for each reason. */
async function warnKeeper({ store, send, site, keeperEmail }: Kit, day: string, late: boolean): Promise<void> {
  if (!keeperEmail) return;
  const warn = async (what: string, subject: string, lines: string[]) => {
    if (!store.claimWarning(what, day)) return;
    try {
      await send({ to: keeperEmail, subject, text: lines.join("\n\n") });
    } catch (error) {
      store.dropWarning(what); // a second copy does the keeper no harm, a lost one does
      console.error("keeper not warned:", (error as Error).name);
    }
  };
  for (const s of store.sources()) {
    if (daysBetween(s.day, day) >= UNREAD_DAYS) await warn(`unread ${s.url} ${s.day}`, "Pada can't read an official rule page", [
      `Pada has not been able to read this page since ${longDate(s.day)}:`, s.url,
      "Until it can, it relies on that reading. Open the page yourself. It may have moved, and then Pada's rulebook needs the new address.",
    ]);
    if (s.state !== "changed" || s.confirmedOn) continue;
    await warn(`${s.url} ${s.mark}`, "Pada: an official rule page changed", [
      "Pada is holding every reminder that uses this page:", s.url,
      "Read it first. If the rule is still the same, sign in and confirm it here:", `${site}/keeper`,
      "If the rule itself is different, don't confirm it. Correct Pada's rulebook instead.",
    ]);
  }
  if (late) await warn(`late ${day}`, "Pada missed its 8:00 alarm today", ["The alarm didn't run, so Pada did this morning's work when someone visited. Nobody lost a reminder.", `See the diary: ${site}/live#diary`, "Check the alarm on Fly before tomorrow morning."]);
}
