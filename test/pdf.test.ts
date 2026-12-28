import { test } from "node:test";
import assert from "node:assert/strict";
import { pdf } from "../src/pdf.ts";

const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
const text = (b: Uint8Array) => Buffer.from(b).toString("latin1");

test("every picture gets its own A4 page, and the index points at each part", () => {
  const file = text(pdf([{ jpeg, width: 1000, height: 1400 }, { jpeg, width: 900, height: 300 }]));
  assert.match(file, /^%PDF-1\.4/);
  assert.match(file, /\/Count 2/);
  assert.equal(file.match(/\/MediaBox \[0 0 595 842\]/g)?.length, 2);
  assert.equal(file.split(text(jpeg)).length - 1, 2);
  const start = Number(file.match(/startxref\n(\d+)/)![1]);
  assert.equal(file.slice(start, start + 4), "xref");
  const offsets = [...file.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  offsets.forEach((at, i) => assert.ok(file.startsWith(`${i + 1} 0 obj`, at), `object ${i + 1}`));
});
test("a picture keeps its shape and stays inside the page", () => {
  for (const [width, height] of [[1000, 4000], [4000, 500]] as const) {
    const [, w, h, x, y] = text(pdf([{ jpeg, width, height }])).match(/([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/)!.map(Number);
    assert.ok(Math.abs(w! / h! - width / height) < 0.01);
    assert.ok(x! >= 0 && y! >= 0 && x! + w! <= 595 && y! + h! <= 842);
  }
});
