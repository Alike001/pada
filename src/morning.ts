import { todayIn } from "./check.ts";
import { live } from "./live.ts";
import { readMail } from "./mailbox.ts";
import { tidyProof } from "./proof.ts";
import { download, inspect } from "./rulewatch.ts";
import { morning } from "./watch.ts";

// Fly wakes the Sprite each morning to run this.
const now = new Date();
const { store, send, inbox, vault } = live();
store.noteSources(await inspect(download), todayIn("NG", now));
const changed = new Set(store.sources().filter((s) => s.state === "changed").flatMap((s) => s.rules));
if (inbox) await readMail(store, inbox, send, now).catch((error) => console.error("inbox not read:", error.name));
if (vault) await tidyProof(store, vault, todayIn("NG", now));
const { watching, sent } = await morning(store, send, now, changed);
console.log(`Checked ${watching}, wrote to ${sent}, rule pages changed: ${changed.size}`);
store.close();
