import type { Day } from "./calendar.ts";
import type { Step } from "./explain.ts";

const WIDTH = 1500;
const EDGE = 90;
const MOST_DAYS = 31;
const SIGNS: Record<string, string> = {
  "Transfer failed": "Failed",
  "You complained": "Told bank",
  "Complain now": "Complain",
  "You can push": "Push",
  "Go to the CBN": "CBN",
  "Go to the RBI": "RBI",
};

const n = (value: number) => String(Math.round(value * 10) / 10);
const rect = (x: number, y: number, w: number, h: number, name: string) => `<rect class="${name}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/>`;

/** The same skyline every time, without storing a picture. */
function skyline(seed: number, base: number, low: number, high: number, name: string, lights: boolean): string {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  let out = "";
  for (let x = -20; x < WIDTH; ) {
    const w = 36 + next() * 44;
    const h = low + next() * (high - low);
    out += rect(x, base - h, w, h, name);
    if (h > high * 0.8) out += rect(x + w / 2 - 1.5, base - h - 18, 3, 18, name);
    if (lights) {
      for (let y = base - h + 12; y < base - 26; y += 20) for (let wx = x + 8; wx < x + w - 10; wx += 15) if (next() < 0.36) out += rect(wx, y, 6, 9, "lit");
    }
    x += w + (next() < 0.35 ? 10 + next() * 40 : 0);
  }
  return out;
}

const palm = (x: number, y: number, size: number) =>
  `<g class="palm" transform="translate(${x} ${y}) scale(${size})"><path d="M-3 0q5-34 0-66h5q6 32 3 66z"/><path d="M0-66q-22-16-40 2 20-6 40 0zM0-66q22-18 42 0-22-5-42 0zM0-66q-12-24-32-24 18 8 32 24zM0-66q10-24 30-26-16 10-30 26zM0-66q-26 0-30 22 12-16 30-22zM0-66q26 0 32 20-14-14-32-20z"/></g>`;

const SKY = `<defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a3c" stop-opacity="0"/><stop offset="1" stop-color="#ff8a3c" stop-opacity=".75"/></linearGradient></defs>
<rect class="dawn" y="20" width="${WIDTH}" height="210" fill="url(#dawn)"/><circle class="sun" cx="1010" cy="128" r="58"/>
<path class="cloud" d="M160 74q14-22 40-14 16-24 46-10 30-6 34 20h34q0 10-14 10H150q-8-4 10-6zM620 44q10-16 30-10 14-18 36-6 22-4 26 14h30q0 8-10 8H612q-6-4 8-6zM1220 66q14-20 36-12 18-22 44-8 26-6 32 18h30q0 8-12 8h-138q-6-4 8-6z"/>`;

const FAR = skyline(11, 230, 40, 150, "far", false);
const NEAR = skyline(5, 230, 22, 112, "near", true) + palm(300, 232, 0.9) + palm(338, 232, 0.65) + palm(860, 232, 0.8) + palm(1290, 232, 0.95) + palm(1326, 232, 0.6);
const WATER =
  rect(0, 230, WIDTH, 120, "water") +
  `<path class="glint" d="M965 238h90v4h-90zM980 250h64v4h-64zM955 262h108v4H955zM986 274h48v4h-48zM968 288h84v4h-84z"/>` +
  [262, 284, 306, 328].map((y, row) => `<path class="wave" d="M${-60 + (row % 2) * 30} ${y}${"q15 -8 30 0t30 0".repeat(27)}"/>`).join("");

const CANOE = `<path class="canoe" d="M560 300q46 18 108 0-9 22-28 22h-52q-19 0-28-22zM608 302v-22a6 6 0 1 1 8 0v22zM618 284l22 32"/>`;

const BUS = `<g class="bus"><g transform="translate(-76 0)"><path class="yellow" d="M22 158h92q12 0 17 12l9 20q3 6 3 12v8H12v-40q0-12 10-12z"/><path class="stripe" d="M12 190h130l1 8H12zM12 202h131v3H12z"/><path class="glass" d="M22 165h20v18H20v-13q0-5 2-5zM47 165h22v18H47zM74 165h22v18H74zM101 165h12q7 0 10 7l5 11h-27z"/><circle class="lamp" cx="139" cy="200" r="4"/><g class="wheel"><circle cx="40" cy="210" r="10"/><circle cx="114" cy="210" r="10"/></g><g class="hub"><circle cx="40" cy="210" r="4"/><circle cx="114" cy="210" r="4"/></g></g></g>`;

/** Draws a case as a road over water: one pillar for each day, and the bus on today. */
export function bridge(allDays: Step[], today: Day): string {
  const days = allDays.slice(-MOST_DAYS);
  const step = days.length > 1 ? (WIDTH - 2 * EDGE) / (days.length - 1) : 0;
  const x = (i: number) => (days.length > 1 ? EDGE + i * step : WIDTH / 2);
  const half = Math.min(12, Math.max(6, step / 6 || 12));

  const pillars = days
    .map((d, i) => `<g class="pillar" data-kind="${d.kind}"><path d="M${n(x(i) - half)} 236h${n(half * 2)}l${n(half / 2)} 114h${n(-half * 3)}z"/></g>`)
    .join("");

  // The next date matters most, so signs are placed from the end and skipped when they would touch.
  let edge = Infinity;
  const signs: string[] = [];
  for (let i = days.length - 1; i >= 0; i--) {
    const text = SIGNS[days[i]!.note];
    if (!text) continue;
    const w = text.length * 13 + 30;
    if (x(i) + w / 2 > edge) continue;
    edge = x(i) - w / 2 - 8;
    signs.push(`<g class="sign">${rect(x(i) - 2, 138, 4, 72, "post")}<rect class="board" x="${n(x(i) - w / 2)}" y="104" width="${w}" height="38" rx="5"/><text x="${n(x(i))}" y="131">${text}</text></g>`);
  }

  const rails = Array.from({ length: 63 }, (_, i) => rect(i * 24.1 + 3, 197, 3, 14, "rail")).join("");
  const at = Math.max(0, days.findIndex((d) => d.day === today));
  return `<svg viewBox="0 0 ${WIDTH} 350" data-today="${at}" data-days="${days.length}" data-first="${n(x(0))}" data-step="${n(step)}" aria-hidden="true">${SKY}${FAR}${NEAR}${WATER}<g class="pillars">${pillars}</g>${CANOE}${signs.join("")}${rect(0, 211, WIDTH, 26, "deck")}${rect(0, 195, WIDTH, 4, "rail")}${rails}${BUS}</svg>`;
}
