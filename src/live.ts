import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { box } from "./box.ts";
import { workos, type Keepers } from "./keeper.ts";
import { agentMail, agentMailInbox } from "./mail.ts";
import type { Inbox } from "./mailbox.ts";
import type { Vault } from "./proof.ts";
import { rescue } from "./rescue.ts";
import { openStore } from "./store.ts";
import { deepgram, deepgramVoice } from "./voice.ts";
import { Refused, type Send } from "./watch.ts";

/** The real store and mailbox. Only the website, as it starts, may bring back the copy: two processes must never swap files. */
export function live(starting = false) {
  const folder = process.env.PADA_DATA ?? new URL("../data", import.meta.url).pathname;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const restored = starting && rescue(`${folder}/pada.db`);
  const address = process.env.PADA_INBOX || undefined;
  const vault: Vault | undefined = address ? box(connector("box")) : undefined; // both exist only on the Sprite
  const hear = address ? deepgram(connector("deepgram")) : undefined;
  const say = address ? deepgramVoice(connector("deepgram")) : undefined;
  const site = process.env.PADA_SITE ?? "http://localhost:8080";
  const client = process.env.PADA_WORKOS;
  const keepers: Keepers | undefined = client
    ? { door: workos({ client, back: `${site}/keeper/back` }), ids: (process.env.PADA_KEEPERS ?? "").split(",").filter(Boolean) }
    : undefined;
  return { address, store: openStore(`${folder}/pada.db`), ...mail(address), vault, hear, say, restored, site, keepers, keeperEmail: process.env.PADA_KEEPER_EMAIL || undefined };
}

/** Asks the Sprite where a connector is, the first time it is needed. */
function connector(name: string): () => string {
  let found: string | undefined;
  return () => {
    if (!found) {
      const answer = JSON.parse(execFileSync("sprite-env", ["connectors", "find", name], { encoding: "utf8", timeout: 20_000 }));
      if (!answer.connector?.gateway_base_url) throw new Error(`The ${name} connector is not available`);
      found = answer.connector.gateway_base_url as string;
    }
    return found;
  };
}

function mail(address: string | undefined): { send: Send; inbox?: Inbox } {
  if (!address) {
    return {
      send: async () => {
        throw new Refused("Pada can't send email from here yet. You can still add the date to your calendar.");
      },
    };
  }
  const gateway = connector("agentmail");
  return {
    send: async (letter) => agentMail(gateway(), address)(letter),
    inbox: { list: async () => agentMailInbox(gateway(), address).list(), remove: async (id) => agentMailInbox(gateway(), address).remove(id) },
  };
}
