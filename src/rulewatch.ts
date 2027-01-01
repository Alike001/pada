import { createHash } from "node:crypto";
import { RULES, type RuleId } from "./rules.ts";

export type Source = { url: string; rules: RuleId[]; sentences?: string[]; sha256?: string };
export type Seen = { url: string; rules: RuleId[]; state: "same" | "changed" | "unreachable"; mark?: string };
/** `mark` is a fingerprint of the page that was read, so a person confirms one exact page. */
export type Get = (url: string) => Promise<Uint8Array>;

/** The exact official words each rule rests on. A PDF is compared whole. */
export const SOURCES: Source[] = [
  { url: RULES["ng-3-working-days"].url, rules: ["ng-24-hours", "ng-3-working-days"], sha256: "91facc19fb31259fa070a01fdc5c741aacd009f898e399f10862c03df871b364" },
  { url: RULES["ng-2-weeks"].url, rules: ["ng-2-weeks"], sentences: ["resolve the complaint within 2 weeks"] },
  {
    url: RULES["in-next-day"].url,
    rules: ["in-next-day", "in-5-days"],
    sentences: [
      "Account debited but transaction confirmation not received at merchant location (payment to merchant). Auto-reversal within T + 5 days. ₹100/- per day if delay is beyond T + 5 days",
      "auto reversal (R) by the Beneficiary bank latest on T + 1 day. ₹100/- per day if delay is beyond T + 1 day",
    ],
  },
  {
    url: RULES["in-30-days"].url,
    rules: ["in-30-days"],
    sentences: [
      "if the complainant has not received any reply within 30 days",
      "The complaint must be made to the RBI Ombudsman within 90 days",
      "crpc@rbi.org.in",
    ],
  },
];

const ENTITIES: Record<string, string> = { "&nbsp;": " ", "&#160;": " ", "&amp;": "&", "&#8377;": "₹", "&rsquo;": "’" };
const plain = (page: Uint8Array) =>
  Buffer.from(page).toString("utf8")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[#\w]+;/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ");

const print = (page: Uint8Array | string) => createHash("sha256").update(page).digest("hex");

/** Some sites turn automatic visits away with a short notice and status 200. That says nothing about the rule. */
const refused = (page: Uint8Array) => page.length < 5_000 && /request rejected[\s\S]*support id/i.test(plain(page));

function read(source: Source, page: Uint8Array): Pick<Seen, "state" | "mark"> {
  const text = source.sha256 ? "" : plain(page);
  const mark = print(source.sha256 ? page : text);
  const same = source.sha256 ? mark === source.sha256 : source.sentences!.every((sentence) => text.includes(sentence));
  return { state: same ? "same" : "changed", mark };
}

/** Opens one official page and checks that the words Pada relies on are still there. */
export async function inspectOne(source: Source, get: Get): Promise<Seen> {
  const { url, rules } = source;
  try {
    const page = await get(url);
    return refused(page) ? { url, rules, state: "unreachable" } : { url, rules, ...read(source, page) };
  } catch {
    return { url, rules, state: "unreachable" };
  }
}
export const inspect = (get: Get): Promise<Seen[]> => Promise.all(SOURCES.map((source) => inspectOne(source, get)));

/** Connections drop. Try once more before calling a page unreachable. */
export const twice = (get: Get): Get => (url) => get(url).catch(() => get(url));

export const download = twice(async (url) => {
  const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; RuleWatch/1.0)" }, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
});
