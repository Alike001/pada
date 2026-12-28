import { todayIn } from "/rules/check.ts";
import { longDate } from "/rules/explain.ts";
import { seal, toText } from "/rules/seal.ts";
import { cover, notePages } from "/proofs.js";
import { $ } from "/result.js";

// The same lock and the same paper a real case uses. Only the call is made up.
const note = $("try-note");
const link = toText(crypto.getRandomValues(new Uint8Array(32)));
const today = todayIn("NG", new Date());
const REAL = { country: "NG", sentOn: "2026-12-24", complainedOn: "2026-12-24", amount: 5000, today, heard: [] };
const CALLS = "My record of calls, chats and visits";
let turn = 0;
let seen = false;
let waiting;

async function lock() {
  const mine = ++turn;
  const { sealed } = await seal(link, new TextEncoder().encode(note.value));
  if (mine === turn) $("try-locked").textContent = toText(sealed);
}

function draw() {
  const pages = [cover(REAL, [CALLS]), notePages([{ title: `Phone call, ${longDate(REAL.sentOn)} (made-up)`, words: note.value || " " }], `1. ${CALLS}`)[0]];
  ["The first page: what happened, day by day, and the rules", "The second page: the call you typed"].forEach((name, i) => {
    pages[i].setAttribute("role", "img");
    pages[i].setAttribute("aria-label", name);
  });
  $("sheets").replaceChildren(...pages);
}

note.addEventListener("input", () => {
  lock();
  clearTimeout(waiting);
  if (seen) waiting = setTimeout(draw, 250);
});
lock();
new IntersectionObserver(async (entries, watcher) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  watcher.disconnect();
  await Promise.all(["400 38px Atkinson", "700 38px Atkinson", "800 96px Shoulders"].map((f) => document.fonts.load(f, "₦A1"))).catch(() => {});
  seen = true;
  draw();
}, { rootMargin: "600px" }).observe($("sheets"));
