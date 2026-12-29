import type { Day } from "./calendar.ts";
import type { Step } from "./explain.ts";

const WIDE = 1500;
const EDGE = 90;
const MOST_DAYS = 31;
const SIGNS: Record<string, string> = {
  "Transfer failed": "Failed",
  "Payment failed": "Failed",
  "You complained": "Told bank",
  "Complain now": "Complain",
  "You can follow up": "Follow up",
  "The money came back": "Money back",
  "Go to the CBN": "CBN",
  "Go to the RBI": "RBI",
};

const n = (value: number) => String(Math.round(value * 10) / 10);
const rect = (x: number, y: number, w: number, h: number, name: string) => `<rect class="${name}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/>`;

/** The same skyline every time, without storing a picture. */
function skyline(WIDTH: number, seed: number, base: number, low: number, high: number, name: string, lights: boolean): string {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  let out = "";
  for (let x = -20; x < WIDTH; ) {
    const w = 36 + next() * 44;
    const h = low + next() * (high - low);
    out += rect(x, base - h, w, h, name) + rect(x - 2, base - h - 4, w + 4, 7, "cap").replace("/>", ' rx="3.500"/>');
    if (h > high * 0.8) out += rect(x + w / 2 - 1.5, base - h - 18, 3, 18, name);
    if (lights) {
      for (let y = base - h + 12; y < base - 26; y += 20) for (let wx = x + 8; wx < x + w - 10; wx += 15) if (next() < 0.36) out += rect(wx, y, 6, 9, "lit");
    }
    x += w + (next() < 0.35 ? 10 + next() * 40 : 0);
  }
  return out;
}

const palm = (x: number, y: number, size: number) =>
  `<g class="palm" transform="translate(${x} ${y}) scale(${size})"><path d="M-3 0q5-34 0-66h5q6 32 3 66z"/><path d="M0-66q-22-16-40 2 20-6 40 0zM0-66q22-18 42 0-22-5-42 0zM0-66q-12-24-32-24 18 8 32 24zM0-66q10-24 30-26-16 10-30 26zM0-66q-26 0-30 22 12-16 30-22zM0-66q26 0 32 20-14-14-32-20z"/><path class="cap" d="M0-68q-22-16-40 2 20-10 40 4 22-14 42-4-22-14-42-2z"/></g>`;

/** Everything behind and under the road. A narrow picture shows less city, not a smaller one. */
function scenery(width: number): { behind: string; canoe: string } {
  const sun = width * 0.67;
  const stars = Array.from({ length: Math.round(width / 38) }, (_, i) => `<circle cx="${(i * 97) % width}" cy="${8 + ((i * 53) % 88)}" r="${1 + (i % 3) * 0.5}"/>`).join("");
  const sky = `<defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a3c" stop-opacity="0"/><stop offset="1" stop-color="#ff8a3c" stop-opacity=".75"/></linearGradient></defs>
<g class="stars">${stars}</g><rect class="dawn" y="20" width="${width}" height="210" fill="url(#dawn)"/><circle class="sun" cx="${n(sun)}" cy="128" r="58"/>
<path class="cloud" d="M160 74q14-22 40-14 16-24 46-10 30-6 34 20h34q0 10-14 10H150q-8-4 10-6zM620 44q10-16 30-10 14-18 36-6 22-4 26 14h30q0 8-10 8H612q-6-4 8-6zM1220 66q14-20 36-12 18-22 44-8 26-6 32 18h30q0 8-12 8h-138q-6-4 8-6z"/>`;
  const palms = [[300, 0.9], [338, 0.65], [860, 0.8], [1290, 0.95], [1326, 0.6]].filter(([x]) => x! < width - 30).map(([x, size]) => palm(x!, 232, size!)).join("");
  const waves = [262, 284, 306, 328].map((y, row) => `<path class="wave" d="M${-60 + (row % 2) * 30} ${y}${"q15 -8 30 0t30 0".repeat(Math.ceil(width / 60) + 2)}"/>`).join("");
  const glint = `<path class="glint" transform="translate(${n(sun - 1010)} 0)" d="M965 238h90v4h-90zM980 250h64v4h-64zM955 262h108v4H955zM986 274h48v4h-48zM968 288h84v4h-84z"/>`;
  return {
    behind: sky + skyline(width, 11, 230, 40, 150, "far", false) + skyline(width, 5, 230, 22, 112, "near", true) + palms + rect(0, 230, width, 120, "water") + glint + waves,
    canoe: `<g class="canoe"><path transform="translate(${n(width * 0.41 - 614)} 0)" d="M560 300q46 18 108 0-9 22-28 22h-52q-19 0-28-22zM608 302v-22a6 6 0 1 1 8 0v22zM618 284l22 32"/></g>`,
  };
}

/** The danfo by itself, for anywhere else it drives. */
export const DANFO = `<path class="yellow" d="M22 158h92q12 0 17 12l9 20q3 6 3 12v8H12v-40q0-12 10-12z"/><path class="cap" d="M20 160q-2-9 9-9 8-6 18-2 12-6 24-1 12-5 22 0 12-3 18 3 8 1 10 9z"/><path class="stripe" d="M12 190h130l1 8H12zM12 202h131v3H12z"/><path class="glass" d="M22 165h20v18H20v-13q0-5 2-5zM47 165h22v18H47zM74 165h22v18H74zM101 165h12q7 0 10 7l5 11h-27z"/><circle class="lamp" cx="139" cy="200" r="4"/><g class="wheel"><circle cx="40" cy="210" r="10"/><circle cx="114" cy="210" r="10"/></g><g class="hub"><circle cx="40" cy="210" r="4"/><circle cx="114" cy="210" r="4"/></g>`;
const BUS = `<g class="bus"><g transform="translate(-76 0)">${DANFO}</g></g>`;

export const isHoliday = (day: Day) => day.slice(5) >= "12-15" || day.slice(5) <= "01-06";

/** Bulbs hung between two lamp posts. Each day that passes switches on its own string. */
function lights(x: number, gap: number): string {
  const bulbs = Math.max(2, Math.round(gap / 24));
  const drop = (t: number) => 160 + 4 * 16 * t * (1 - t);
  const dots = Array.from({ length: bulbs }, (_, b) => (b + 0.5) / bulbs).map((t) => `<circle cx="${n(x + gap * t)}" cy="${n(drop(t) + 5)}" r="4"/>`).join("");
  return `<g class="lights">${rect(x - 1.5, 156, 3, 42, "post")}<path d="M${n(x)} 160q${n(gap / 2)} 32 ${n(gap)} 0"/>${dots}</g>`;
}

/** Three bursts over the city, for the night the year turns. */
function fireworks(width: number): string {
  const burst = (x: number, y: number, size: number) =>
    `<g transform="translate(${n(x)} ${y})"><g class="burst">${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30})" d="M0 ${-size * 0.35}V${-size}"/>`).join("")}</g></g>`;
  return `<g class="fireworks">${burst(width * 0.3, 70, 64)}${burst(width * 0.47, 52, 46)}${burst(width * 0.83, 64, 58)}</g>`;
}

/** Draws a case as a road over water: one pillar for each day, and the bus on today. */
export function bridge(allDays: Step[], today: Day, width = WIDE): string {
  const days = allDays.slice(-MOST_DAYS);
  const step = days.length > 1 ? (width - 2 * EDGE) / (days.length - 1) : 0;
  const x = (i: number) => (days.length > 1 ? EDGE + i * step : width / 2);
  const half = Math.min(12, Math.max(6, step / 6 || 12));

  const pillars = days
    .map((d, i) => `<g class="pillar" data-kind="${d.kind}"><path d="M${n(x(i) - half)} 236h${n(half * 2)}l${n(half / 2)} 114h${n(-half * 3)}z"/></g>`)
    .join("");

  // The next date matters most, so signs are placed from the end and skipped when they would touch.
  const letter = width < WIDE ? 17 : 13; // bigger words on a small screen
  let edge = Infinity;
  const signs: string[] = [];
  for (let i = days.length - 1; i >= 0; i--) {
    const text = SIGNS[days[i]!.note];
    if (!text) continue;
    const w = text.length * letter + 30;
    const middle = Math.max(4, Math.min(width - w - 4, x(i) - w / 2));
    const left = Math.min(middle, edge - w); // make room for the sign after it
    if (left < 4 || left + w < x(i) + 6) continue; // too far from its own post
    edge = left - 8;
    signs.push(`<g class="sign">${rect(x(i) - 2, 138, 4, 72, "post")}<rect class="board" x="${n(left)}" y="${width < WIDE ? 96 : 104}" width="${w}" height="${width < WIDE ? 46 : 38}" rx="5"/><text x="${n(left + w / 2)}" y="${width < WIDE ? 130 : 131}">${text}</text></g>`);
  }

  const rails = Array.from({ length: Math.ceil(width / 24.1) }, (_, i) => rect(i * 24.1 + 3, 197, 3, 14, "rail")).join("");
  const at = Math.max(0, days.findIndex((d) => d.day === today));
  const { behind, canoe } = scenery(width);
  const festive = days.some((d) => isHoliday(d.day));
  const gap = step || width / 3;
  const strings = festive ? days.map((_, i) => lights(x(i), gap)).join("") : "";
  const newYear = days.findIndex((d) => d.day.endsWith("-01-01"));
  return `<svg viewBox="0 0 ${width} 350" data-size="${width < WIDE ? "small" : "wide"}" data-today="${at}" data-days="${days.length}" data-first="${n(x(0))}" data-step="${n(step)}"${newYear < 0 ? "" : ` data-new-year="${newYear}"`} aria-hidden="true">${behind}${newYear < 0 ? "" : fireworks(width)}<g class="pillars">${pillars}</g>${canoe}${strings}${signs.join("")}${rect(0, 211, width, 26, "deck")}${rect(0, 195, width, 4, "rail")}${rails}${BUS}</svg>`;
}
