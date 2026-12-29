import { check, todayIn } from "./check.ts";
import { REAL, REAL_BACK } from "./pages.ts";
import { inspectOne, SOURCES, type Get } from "./rulewatch.ts";

type Run = { at: number; lines: string[]; done: boolean; tell: Set<(line: string) => void>; end: Promise<void> };
const SHARE_MS = 5 * 60_000;

/** One real check that anyone can watch. Visitors share it for five minutes, so official sites are not flooded. It sends nothing. */
export function waker(open: Get, now: () => Date) {
  let run: Run | undefined;
  const start = (): Run => {
    const at = now();
    const r: Run = { at: at.getTime(), lines: [], done: false, tell: new Set(), end: Promise.resolve() };
    const say = (fact: object) => { const line = JSON.stringify(fact); r.lines.push(line); for (const tell of r.tell) tell(line); };
    say({ at: at.toISOString() });
    r.end = Promise.all(SOURCES.map(async (source) => {
      const began = performance.now();
      const { url, state } = await inspectOne(source, open);
      say({ url, state, ms: Math.round(performance.now() - began) });
    })).then(() => {
      const { country, sentOn, complainedOn, amount } = REAL;
      const would = check({ country, debited: "yes", sent: sentOn, complained: complainedOn, amount: String(amount) }, todayIn(country, at));
      const { today, title, because, nextDate } = would;
      const back = today >= REAL_BACK ? REAL_BACK : undefined; // `because` still says what the rules would decide without it
      say({ today, title, maySendToday: !back && would.maySendToday, because, nextDate, back });
      r.done = true;
    });
    return r;
  };
  return async (tell: (line: string) => void) => {
    if (!run || (run.done && now().getTime() - run.at >= SHARE_MS)) run = start();
    const mine = run;
    mine.lines.forEach(tell);
    if (mine.done) return;
    mine.tell.add(tell);
    await mine.end.finally(() => mine.tell.delete(tell));
  };
}
