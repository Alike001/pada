import { live } from "./live.ts";
import { round } from "./round.ts";

// Fly wakes the Sprite each morning to run this.
const kit = live();
const { watching, sent, held } = await round(kit, new Date());
console.log(`Checked ${watching}, wrote to ${sent}, rules on hold: ${held}`);
kit.store.close();
