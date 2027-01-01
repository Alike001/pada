import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Day } from "./calendar.ts";
import type { Case, Decision } from "./decide.ts";
import type { Proof } from "./proof.ts";
import type { ReplyKind } from "./reply.ts";
import { RULES, type RuleId } from "./rules.ts";
import type { Seen } from "./rulewatch.ts";

export type Watched = Case & { id: string; email: string; amount?: number; confirmed: boolean };
export type NewCase = Case & { email: string; amount?: number };
export type Milestone = "complained" | "pushed" | "escalated" | "refunded";
export const WAYS = ["call", "chat", "visit"] as const;
/** A call, chat or visit. The words are locked in the browser. */
export type Note = { id: number; day: Day; how: (typeof WAYS)[number]; salt: string; sealed: string };
export type NoticeState = "sending" | "sent" | "unclear";
export type DiaryEntry = { day: Day; at: string; watching: number; sent: number; reasons: Record<string, number> };

const DAY_MS = 86_400_000;
const COLUMN = { complained: "complained_on", pushed: "pushed_on", escalated: "escalated_on", refunded: "refunded_on" } as const;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS cases (
    id TEXT PRIMARY KEY, country TEXT NOT NULL, sent_on TEXT NOT NULL, amount REAL, email TEXT NOT NULL,
    complained_on TEXT, pushed_on TEXT, escalated_on TEXT, refunded_on TEXT,
    created_at INTEGER NOT NULL, confirmed_at INTEGER, code_hash TEXT, shop INTEGER
  ) STRICT;
  CREATE TABLE IF NOT EXISTS notices (
    case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    action TEXT NOT NULL, day TEXT NOT NULL, state TEXT NOT NULL,
    PRIMARY KEY (case_id, action)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS invites (email_hash TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS diary (
    day TEXT PRIMARY KEY, at TEXT NOT NULL, watching INTEGER NOT NULL, sent INTEGER NOT NULL, reasons TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS replies (
    letter TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    day TEXT NOT NULL, what TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS proofs (
    id INTEGER PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, day TEXT NOT NULL, salt TEXT, sealed BLOB, box_id TEXT
  ) STRICT;
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    day TEXT NOT NULL, how TEXT NOT NULL, salt TEXT NOT NULL, sealed TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sources (url TEXT PRIMARY KEY, rules TEXT NOT NULL, state TEXT NOT NULL, day TEXT NOT NULL, mark TEXT) STRICT;
  CREATE TABLE IF NOT EXISTS confirmed (url TEXT NOT NULL, mark TEXT NOT NULL, day TEXT NOT NULL, keeper TEXT NOT NULL, PRIMARY KEY (url, mark)) STRICT;
  CREATE TABLE IF NOT EXISTS warnings (what TEXT PRIMARY KEY, day TEXT NOT NULL) STRICT;
`;

/** The pages in use now. A page that moved leaves an old record behind, and that record decides nothing. */
const OFFICIAL = new Set<string>(Object.values(RULES).map((rule) => rule.url));

/** Pada's memory. The private link is the only key to a case, and only its hash is kept. */
export function openStore(path: string) {
  const db = new DatabaseSync(path);
  // The website and the morning run are separate processes that share this file.
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;");
  db.exec(SCHEMA);
  // Files made before email codes don't have this column yet.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('cases') WHERE name = 'code_hash'").get()) db.exec("ALTER TABLE cases ADD COLUMN code_hash TEXT");
  if (!db.prepare("SELECT 1 FROM pragma_table_info('cases') WHERE name = 'shop'").get()) db.exec("ALTER TABLE cases ADD COLUMN shop INTEGER");
  if (!db.prepare("SELECT 1 FROM pragma_table_info('sources') WHERE name = 'mark'").get()) db.exec("ALTER TABLE sources ADD COLUMN mark TEXT");

  const copyPath = path === ":memory:" ? undefined : `${path}.copy`;
  /** Replaces the one spare copy. It is checked before it takes the old one's place. */
  const copy = () => {
    if (!copyPath) return;
    const fresh = `${copyPath}.${process.pid}`;
    try {
      rmSync(fresh, { force: true });
      db.prepare("VACUUM INTO ?").run(fresh);
      chmodSync(fresh, 0o600);
      const look = new DatabaseSync(fresh, { readOnly: true });
      const state = look.prepare("PRAGMA quick_check").get()?.quick_check;
      look.close();
      if (state !== "ok") throw new Error("the new copy is not good");
      renameSync(fresh, copyPath);
    } finally {
      rmSync(fresh, { force: true });
    }
  };
  /** Deleted means deleted: the spare copy and SQLite's log must not remember it either. */
  const forgot = () => {
    if (!copyPath) return;
    try {
      if (existsSync(copyPath)) copy();
    } catch (error) {
      rmSync(copyPath, { force: true }); // no copy is better than one that keeps what someone deleted
      console.error("copy dropped:", (error as Error).message);
    }
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  };

  const watched = (row: any): Watched => ({
    id: row.id,
    country: row.country,
    sentOn: row.sent_on,
    ...(row.shop ? { shop: true } : {}),
    email: row.email,
    amount: row.amount ?? undefined,
    complainedOn: row.complained_on ?? undefined,
    pushedOn: row.pushed_on ?? undefined,
    escalatedOn: row.escalated_on ?? undefined,
    refundedOn: row.refunded_on ?? undefined,
    confirmed: row.confirmed_at !== null,
  });

  return {
    /** Saves a case and returns its private key, which is never stored. The code goes only to the email address. */
    create(c: NewCase, now: Date, code?: string): string {
      const key = randomBytes(32).toString("base64url");
      db.prepare("INSERT INTO cases (id, country, sent_on, amount, email, complained_on, created_at, code_hash, shop) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(hash(key), c.country, c.sentOn, c.amount ?? null, c.email, c.complainedOn ?? null, now.getTime(), code ? hash(code) : null, c.shop ? 1 : null);
      return key;
    },
    /** Did this come from the link in the email? Links sent before there were codes count. */
    proves(key: string, code: string): boolean {
      const row = db.prepare("SELECT code_hash FROM cases WHERE id = ?").get(hash(key));
      return Boolean(row) && (row!.code_hash === null || row!.code_hash === hash(code));
    },
    confirm(key: string, now: Date): boolean {
      return db.prepare("UPDATE cases SET confirmed_at = coalesce(confirmed_at, ?) WHERE id = ?").run(now.getTime(), hash(key)).changes === 1;
    },
    find(key: string): Watched | undefined {
      const row = db.prepare("SELECT * FROM cases WHERE id = ?").get(hash(key));
      return row && watched(row);
    },
    record(key: string, did: Milestone, day: Day | null): void {
      db.prepare(`UPDATE cases SET ${COLUMN[did]} = ? WHERE id = ?`).run(day, hash(key));
    },
    remove(key: string): void {
      if (db.prepare("DELETE FROM cases WHERE id = ?").run(hash(key)).changes) forgot();
    },
    open(): Watched[] {
      return db.prepare("SELECT * FROM cases WHERE confirmed_at IS NOT NULL AND refunded_on IS NULL ORDER BY created_at").all().map(watched);
    },
    count: (): number => Number(db.prepare("SELECT count(*) AS n FROM cases").get()!.n),

    /** Reserves this message before it is sent. False means it was already sent, or may have been. */
    claim(id: string, action: Decision["action"], day: Day): boolean {
      return db.prepare("INSERT OR IGNORE INTO notices VALUES (?, ?, ?, 'sending')").run(id, action, day).changes === 1;
    },
    settle(id: string, action: Decision["action"], state: NoticeState): void {
      db.prepare("UPDATE notices SET state = ? WHERE case_id = ? AND action = ?").run(state, id, action);
    },
    release(id: string, action: Decision["action"]): void {
      db.prepare("DELETE FROM notices WHERE case_id = ? AND action = ?").run(id, action);
    },
    notices(key: string): { action: string; day: Day; state: NoticeState }[] {
      return db.prepare("SELECT action, day, state FROM notices WHERE case_id = ? ORDER BY day").all(hash(key)).map((row) => ({ ...row })) as any;
    },

    /** Notes what kind of reply came, never its words. False means it was already read. */
    hear(id: string, letter: string, day: Day, what: ReplyKind): boolean {
      return db.prepare("INSERT OR IGNORE INTO replies VALUES (?, ?, ?, ?)").run(hash(letter), id, day, what).changes === 1;
    },
    unhear(letter: string): void {
      db.prepare("DELETE FROM replies WHERE letter = ?").run(hash(letter));
    },
    heardOn: (id: string, day: Day): number => Number(db.prepare("SELECT count(*) AS n FROM replies WHERE case_id = ? AND day = ?").get(id, day)!.n),
    /** The last day a reply suggested the money may be back. */
    maybeBackOn(id: string): Day | undefined {
      return (db.prepare("SELECT max(day) AS day FROM replies WHERE case_id = ? AND what IN ('credit', 'says-back')").get(id)!.day as Day | null) ?? undefined;
    },
    events(key: string): { day: Day; what: ReplyKind }[] {
      return db.prepare("SELECT day, what FROM replies WHERE case_id = ? ORDER BY day, rowid").all(hash(key)).map((row) => ({ ...row })) as any;
    },

    /** Saves a locked picture with Pada's half of its key. One of each kind; an older one is forgotten. */
    addProof(key: string, kind: Proof, salt: string, sealed: Uint8Array<ArrayBuffer>, day: Day): number {
      this.dropProof(key, kind);
      return Number(db.prepare("INSERT INTO proofs (case_id, kind, day, salt, sealed) VALUES (?, ?, ?, ?, ?)").run(hash(key), kind, day, salt, sealed).lastInsertRowid);
    },
    /** Without the half key, the copy in Box can never be opened again, not even with the link. */
    dropProof(key: string, kind: Proof): void {
      if (db.prepare("UPDATE proofs SET salt = NULL, sealed = NULL, box_id = NULL WHERE case_id = ? AND kind = ? AND salt IS NOT NULL").run(hash(key), kind).changes) forgot();
    },
    proofSaves: (key: string): number => Number(db.prepare("SELECT count(*) AS n FROM proofs WHERE case_id = ?").get(hash(key))!.n),
    proofs(key: string): { kind: Proof; day: Day; inBox: boolean }[] {
      return db.prepare("SELECT kind, day, box_id FROM proofs WHERE case_id = ? AND salt IS NOT NULL ORDER BY id").all(hash(key))
        .map((row: any) => ({ kind: row.kind, day: row.day, inBox: row.box_id !== null }));
    },
    proof(key: string, kind: Proof): { salt: string; sealed?: Uint8Array<ArrayBuffer>; boxId?: string } | undefined {
      const row: any = db.prepare("SELECT salt, sealed, box_id FROM proofs WHERE case_id = ? AND kind = ? AND salt IS NOT NULL").get(hash(key), kind);
      return row && { salt: row.salt, sealed: row.sealed ?? undefined, boxId: row.box_id ?? undefined };
    },
    boxed(id: number, boxId: string): void {
      db.prepare("UPDATE proofs SET box_id = ? WHERE id = ? AND salt IS NOT NULL").run(boxId, id);
    },
    localProofs(): { id: number; day: Day; boxId?: string; sealed: Uint8Array<ArrayBuffer> }[] {
      return db.prepare("SELECT id, day, box_id, sealed FROM proofs WHERE sealed IS NOT NULL ORDER BY id").all()
        .map((row: any) => ({ id: row.id, day: row.day, boxId: row.box_id ?? undefined, sealed: row.sealed }));
    },
    dropLocal(id: number): void {
      db.prepare("UPDATE proofs SET sealed = NULL WHERE id = ?").run(id);
    },

    addNote(key: string, { day, how, salt, sealed }: Omit<Note, "id">): void {
      db.prepare("INSERT INTO notes (case_id, day, how, salt, sealed) VALUES (?, ?, ?, ?, ?)").run(hash(key), day, how, salt, sealed);
    },
    dropNote(key: string, id: number): void {
      if (db.prepare("DELETE FROM notes WHERE case_id = ? AND id = ?").run(hash(key), id).changes) forgot();
    },
    notes(key: string): Note[] {
      return db.prepare("SELECT id, day, how, salt, sealed FROM notes WHERE case_id = ? ORDER BY day, id").all(hash(key)).map((row) => ({ ...row })) as any;
    },

    /** Remembers the last clear look at each official page. A page that is down changes nothing. */
    noteSources(seen: Seen[], day: Day): void {
      for (const { url, rules, state, mark } of seen) {
        if (state !== "unreachable") db.prepare("INSERT OR REPLACE INTO sources (url, rules, state, day, mark) VALUES (?, ?, ?, ?, ?)").run(url, JSON.stringify(rules), state, day, mark ?? null);
      }
    },
    /** `confirmedOn` is the day a keeper read this exact changed page. Who it was stays private. */
    sources(): { url: string; rules: RuleId[]; state: "same" | "changed"; day: Day; mark: string | null; confirmedOn: Day | null }[] {
      return db.prepare("SELECT s.*, c.day AS confirmedOn FROM sources s LEFT JOIN confirmed c ON c.url = s.url AND c.mark = s.mark ORDER BY s.url")
        .all().filter((row: any) => OFFICIAL.has(row.url)).map((row: any) => ({ ...row, rules: JSON.parse(row.rules) }));
    },
    /** Rules on a changed page that no keeper has confirmed. Pada sends nothing that rests on them. */
    held(): Set<RuleId> {
      return new Set(this.sources().filter((s) => s.state === "changed" && !s.confirmedOn).flatMap((s) => s.rules));
    },
    /** False means the keeper was already told about this. */
    claimWarning: (what: string, day: Day): boolean => db.prepare("INSERT OR IGNORE INTO warnings VALUES (?, ?)").run(what, day).changes === 1,
    dropWarning: (what: string): void => void db.prepare("DELETE FROM warnings WHERE what = ?").run(what),
    /** False means the page is not the one Pada saw last, or it needs no confirming. */
    confirmPage(url: string, mark: string, keeper: string, day: Day): boolean {
      return db.prepare("INSERT OR IGNORE INTO confirmed SELECT url, mark, ?, ? FROM sources WHERE url = ? AND mark = ? AND state = 'changed'").run(day, keeper, url, mark).changes === 1;
    },

    /** Counts a link about to be sent. Only a hash of the address is kept, for one day. */
    invited(email: string, now: Date): { toAddress: number; toAnyone: number } {
      const since = now.getTime() - DAY_MS;
      db.prepare("DELETE FROM invites WHERE at <= ?").run(since);
      const toAddress = Number(db.prepare("SELECT count(*) AS n FROM invites WHERE email_hash = ?").get(hash(email))!.n);
      const toAnyone = Number(db.prepare("SELECT count(*) AS n FROM invites").get()!.n);
      return { toAddress, toAnyone };
    },
    noteInvite(email: string, now: Date): void {
      db.prepare("INSERT INTO invites VALUES (?, ?)").run(hash(email), now.getTime());
    },

    /** Forgets invitations nobody opened, and finished cases after 30 days. */
    forget(now: Date, today: Day): void {
      const late = db.prepare("DELETE FROM cases WHERE confirmed_at IS NULL AND created_at < ?").run(now.getTime() - 2 * DAY_MS).changes;
      const old = db.prepare("DELETE FROM cases WHERE refunded_on IS NOT NULL AND julianday(?) - julianday(refunded_on) > 30").run(today).changes;
      if (late || old) forgot();
    },

    /** One line for each morning Pada woke. It holds counts and reasons, never people. */
    write(entry: DiaryEntry): void {
      db.prepare(
        "INSERT INTO diary VALUES (?, ?, ?, ?, ?) ON CONFLICT (day) DO UPDATE SET at = excluded.at, watching = excluded.watching, sent = sent + excluded.sent, reasons = excluded.reasons",
      ).run(entry.day, entry.at, entry.watching, entry.sent, JSON.stringify(entry.reasons));
    },
    diary(limit = 14): DiaryEntry[] {
      return db.prepare("SELECT * FROM diary ORDER BY day DESC LIMIT ?").all(limit).map((row: any) => ({ ...row, reasons: JSON.parse(row.reasons) }));
    },
    /** Everything on disk, for the test that proves private links are not there. */
    dump: () => ["cases", "notices", "invites", "diary", "replies", "proofs", "notes", "sources", "confirmed", "warnings"].map((table) => db.prepare(`SELECT * FROM ${table}`).all()),
    copy,
    close: () => db.close(),
  };
}

export type Store = ReturnType<typeof openStore>;
