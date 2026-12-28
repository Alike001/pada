import { randomUUID } from "node:crypto";
import type { Day } from "./calendar.ts";
import type { Store } from "./store.ts";
import { Refused } from "./watch.ts";

/** What a regulator asks to see: money left, you told the bank, and what the bank said. */
export const PROOFS = ["debit", "complaint", "reply"] as const;
export type Proof = (typeof PROOFS)[number];
type Bytes = Uint8Array<ArrayBuffer>;

/** Where locked files live. It only ever sees bytes it can't open. */
export type Vault = { save(name: string, bytes: Bytes): Promise<string>; read(id: string): Promise<Bytes> };

const MOST_SAVES = 12; // Box files can't be deleted through the connector, so one case can't add them forever

async function toBox(store: Store, vault: Vault, id: number, sealed: Bytes): Promise<void> {
  store.boxed(id, await vault.save(`${randomUUID()}.sealed`, sealed));
}

/** Keeps a locked picture here first, then in Box. If Box is down it goes on a later morning. */
export async function keepProof(store: Store, vault: Vault | undefined, key: string, kind: Proof, salt: string, sealed: Bytes, day: Day): Promise<void> {
  if (store.proofSaves(key) >= MOST_SAVES) throw new Refused("You have already added 12 pictures to this case. That is the most Pada can keep.");
  const id = store.addProof(key, kind, salt, sealed, day);
  if (vault) await toBox(store, vault, id, sealed).catch((error) => console.error("not in Box yet:", error.message));
}

export async function readProof(store: Store, vault: Vault | undefined, key: string, kind: Proof): Promise<{ salt: string; sealed: Bytes } | undefined> {
  const found = store.proof(key, kind);
  if (!found) return undefined;
  if (found.sealed) return { salt: found.salt, sealed: found.sealed };
  if (!vault || !found.boxId) throw new Error("The picture is in Box, and Box can't be reached");
  return { salt: found.salt, sealed: await vault.read(found.boxId) };
}

/** Each morning: send Box what it missed, and drop Pada's copy once a later look proves Box has the same file. */
export async function tidyProof(store: Store, vault: Vault, today: Day): Promise<void> {
  for (const { id, day, boxId, sealed } of store.localProofs()) {
    try {
      if (!boxId) await toBox(store, vault, id, sealed);
      else if (day < today && Buffer.from(await vault.read(boxId)).equals(sealed)) store.dropLocal(id);
    } catch (error) {
      console.error("Box not reached:", (error as Error).message);
    }
  }
}
