import type { Inbox } from "./mailbox.ts";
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

/** Reads Pada's own inbox: mail from the last week that the service let through. */
export function agentMailInbox(gateway: string, inbox: string): Inbox {
  const base = `${gateway.replace(/\/$/, "")}/v0/inboxes/${encodeURIComponent(inbox)}/messages`;
  const call = async (path: string, method = "GET") => {
    const response = await fetch(base + path, { method, signal: AbortSignal.timeout(20_000) });
    if (!response.ok && !(method === "DELETE" && response.status === 404)) throw new Error(`The mail service answered ${response.status}`);
    return method === "GET" ? await response.json() : undefined;
  };
  return {
    async list() {
      const after = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const { messages } = await call(`?limit=100&after=${encodeURIComponent(after)}`);
      return messages
        .filter((m: any) => m.labels.includes("received"))
        .map((m: any) => ({
          id: m.message_id,
          from: m.from,
          trusted: /^pass$/i.test(m.authentication_results?.dmarc ?? ""),
          text: async () => {
            const { text, html } = await call(`/${encodeURIComponent(m.message_id)}`);
            return text ?? (html ?? "").replace(/<[^>]+>/g, " ");
          },
        }));
    },
    async remove(id) {
      await call(`/${encodeURIComponent(id)}`, "DELETE");
    },
  };
}
