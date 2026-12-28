import { live } from "./live.ts";
import { morning } from "./watch.ts";

// Fly wakes the Sprite each morning to run this.
const { store, send } = live();
const { watching, sent } = await morning(store, send, new Date());
console.log(`Checked ${watching}, wrote to ${sent}`);
store.close();
