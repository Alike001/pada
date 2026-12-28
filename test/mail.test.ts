import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { agentMail, agentMailInbox } from "../src/mail.ts";
import { Rejected } from "../src/watch.ts";

async function service(status: number, run: (url: string, seen: any[]) => Promise<void>) {
  const seen: any[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    seen.push({ path: req.url, body: JSON.parse(body) });
    if (status === 0) return req.socket.destroy();
    res.writeHead(status).end("{}");
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen); } finally { server.close(); }
}
const mail = { to: "ada@example.com", subject: "Hi", text: "Hello" };

test("sends through the connector from Pada's own inbox", () =>
  service(200, async (url, seen) => {
    await agentMail(url, "pada@agentmail.to")(mail);
    assert.equal(seen[0].path, "/v0/inboxes/pada%40agentmail.to/messages/send");
    assert.deepEqual(seen[0].body, { to: ["ada@example.com"], subject: "Hi", text: "Hello" });
  }));
for (const status of [400, 403, 429])
  test(`a ${status} means nothing was sent`, () => service(status, (url) => assert.rejects(agentMail(url, "p")(mail), Rejected)));
for (const status of [500, 504, 0])
  test(`${status || "a dropped connection"} means it may have been sent`, () =>
    service(status, (url) => assert.rejects(agentMail(url, "p")(mail), (e: Error) => !(e instanceof Rejected))));

test("trusts only received mail whose sender was proven, and reads and deletes it by id", async () => {
  const calls: string[] = [];
  const item = (id: string, labels: string[], dmarc?: string) => ({ message_id: id, from: "a@b.co", labels, authentication_results: dmarc ? { dmarc } : {} });
  const server = createServer((req, res) => {
    calls.push(`${req.method} ${req.url!.split("?")[0]}`);
    if (req.method === "DELETE") return void res.writeHead(204).end();
    const one = req.url!.includes("%3Cx%40y%3E");
    res.end(JSON.stringify(one ? { text: "We are working on it" } : { messages: [item("<x@y>", ["received"], "PASS"), item("2", ["received"], "FAIL"), item("3", ["received"]), item("4", ["sent"], "PASS")] }));
  });
  await new Promise<void>((ok) => server.listen(0, ok));
  try {
    const inbox = agentMailInbox(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, "p@agentmail.to");
    const letters = await inbox.list();
    assert.deepEqual(letters.map((l) => l.trusted), [true, false, false]);
    assert.equal(await letters[0]!.text(), "We are working on it");
    await inbox.remove("<x@y>");
    assert.equal(calls.at(-1), "DELETE /v0/inboxes/p%40agentmail.to/messages/%3Cx%40y%3E");
  } finally { server.close(); }
});
