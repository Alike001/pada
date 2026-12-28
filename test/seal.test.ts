import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { open, seal } from "../src/seal.ts";

const link = randomBytes(32).toString("base64url");
const picture = new Uint8Array(randomBytes(5000));

test("only the same link and the same half key open a picture", async () => {
  const { salt, sealed } = await seal(link, picture);
  assert.deepEqual(await open(link, salt, sealed), picture);
  await assert.rejects(open(randomBytes(32).toString("base64url"), salt, sealed));
  await assert.rejects(open(link, randomBytes(16).toString("base64url"), sealed));
});
test("a changed picture does not open", async () => {
  const { salt, sealed } = await seal(link, picture);
  sealed[200]! ^= 1;
  await assert.rejects(open(link, salt, sealed));
});
test("the same picture never looks the same twice once locked", async () => {
  const [a, b] = [await seal(link, picture), await seal(link, picture)];
  assert.notEqual(a.salt, b.salt);
  assert.notDeepEqual(a.sealed, b.sealed);
});
