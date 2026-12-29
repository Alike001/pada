import { copyFileSync, existsSync, renameSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const DAMAGED = [11, 26]; // SQLite's "corrupt" and "not a database"

/** True when the file opens, passes SQLite's own check and holds Pada's tables. */
function good(path: string): boolean {
  if (!existsSync(path)) return false;
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(path);
    db.exec("PRAGMA busy_timeout = 5000");
    return db.prepare("PRAGMA quick_check").get()?.quick_check === "ok" && Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'cases'").get());
  } catch (error) {
    if (DAMAGED.includes((error as { errcode?: number }).errcode ?? 0)) return false;
    throw error; // busy or no permission is not damage, so nothing may be replaced
  } finally {
    db?.close();
  }
}

/** Before Pada starts: if its records are damaged or gone, bring back the morning copy. True means it did. */
export function rescue(path: string): boolean {
  const copy = `${path}.copy`;
  const there = existsSync(path);
  if (!there && !existsSync(copy)) return false; // the first run
  if (good(path)) return false;
  if (!good(copy)) throw new Error("Pada's records are damaged and there is no good copy. Nothing was changed.");
  if (there) renameSync(path, `${path}.broken`);
  for (const end of ["-wal", "-shm"]) rmSync(path + end, { force: true });
  copyFileSync(copy, path);
  return true;
}
