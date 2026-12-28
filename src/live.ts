import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { agentMail, agentMailInbox } from "./mail.ts";
import type { Inbox } from "./mailbox.ts";
import { openStore } from "./store.ts";
import { Refused, type Send } from "./watch.ts";

/** The real store and mailbox, for the website and the morning run. */
export function live() {
  const folder = process.env.PADA_DATA ?? new URL("../data", import.meta.url).pathname;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const address = process.env.PADA_INBOX || undefined;
  return { address, store: openStore(`${folder}/pada.db`), ...mail(address), site: process.env.PADA_SITE ?? "http://localhost:8080" };
}

function mail(address: string | undefined): { send: Send; inbox?: Inbox } {
  if (!address) {
    return {
      send: async () => {
        throw new Refused("Pada can't send email from here yet. You can still add the date to your calendar.");
      },
    };
  }
  let found: string | undefined;
  const gateway = () => {
    if (!found) {
      const { connector } = JSON.parse(execFileSync("sprite-env", ["connectors", "find", "agentmail"], { encoding: "utf8", timeout: 20_000 }));
      if (!connector?.gateway_base_url) throw new Error("The AgentMail connector is not available");
      found = connector.gateway_base_url as string;
    }
    return found;
  };
  return {
    send: async (letter) => agentMail(gateway(), address)(letter),
    inbox: { list: async () => agentMailInbox(gateway(), address).list(), remove: async (id) => agentMailInbox(gateway(), address).remove(id) },
  };
}
