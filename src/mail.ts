import { Rejected, type Send } from "./watch.ts";

/** Sends from Pada's own inbox. Fly's connector adds the key, so Pada never holds it. */
export function agentMail(gateway: string, inbox: string): Send {
  const url = `${gateway.replace(/\/$/, "")}/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`;
  return async ({ to, subject, text }) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: [to], subject, text }),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return;
    if (response.status < 500) throw new Rejected(`The mail service refused the message (${response.status})`);
    throw new Error(`The mail service did not say what happened (${response.status})`);
  };
}
