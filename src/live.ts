import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { agentMail } from "./mail.ts";
import { openStore } from "./store.ts";
import { Refused, type Send } from "./watch.ts";

/** The real store and mail sender, for the website and the morning run. */
export function live() {
  const folder = process.env.PADA_DATA ?? new URL("../data", import.meta.url).pathname;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const inbox = process.env.PADA_INBOX;
  return { canWatch: Boolean(inbox), store: openStore(`${folder}/pada.db`), send: mailer(inbox), site: process.env.PADA_SITE ?? "http://localhost:8080" };
}

function mailer(inbox: string | undefined): Send {
  if (!inbox) {
    return async () => {
      throw new Refused("Pada can't send email from here yet. You can still add the date to your calendar.");
    };
  }
  let send: Send | undefined;
  return (mail) => {
    if (!send) {
      const found = JSON.parse(execFileSync("sprite-env", ["connectors", "find", "agentmail"], { encoding: "utf8", timeout: 20_000 }));
      if (!found.connector?.gateway_base_url) throw new Error("The AgentMail connector is not available");
      send = agentMail(found.connector.gateway_base_url, inbox);
    }
    return send(mail);
  };
}
