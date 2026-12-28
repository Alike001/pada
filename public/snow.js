import { isHoliday } from "/rules/bridge.ts";
import { todayIn } from "/rules/check.ts";

/* Falling snow for the holidays. It rests when it is out of sight, and never falls for anyone who asked for less motion. */
const KEY = "pada.snow";
const root = document.documentElement;
const button = document.getElementById("snow");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let on = remembered() ? remembered() === "on" : isHoliday(todayIn("NG", new Date()));

const skies = [...document.querySelectorAll(".snowy")].map((place) => {
  const canvas = document.createElement("canvas");
  canvas.className = "snowfall";
  canvas.setAttribute("aria-hidden", "true");
  place.prepend(canvas);
  return { canvas, pen: canvas.getContext("2d"), flakes: [], wide: 0, high: 0, seen: false };
});

function fit(sky) {
  const { clientWidth: wide, clientHeight: high } = sky.canvas;
  if (wide === sky.wide && high === sky.high) return;
  Object.assign(sky, { wide, high });
  const sharp = Math.min(devicePixelRatio, 1.5);
  sky.canvas.width = wide * sharp;
  sky.canvas.height = high * sharp;
  sky.pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  sky.flakes = Array.from({ length: Math.min(170, Math.round((wide * high) / 7000)) }, () => {
    const near = Math.random() ** 2; // most flakes are far away: small, slow and faint
    return { x: Math.random() * wide, y: Math.random() * high, size: 1.3 + near * 3.8, fall: 16 + near * 38, sway: 5 + near * 16, phase: Math.random() * 6.3, clear: 0.55 + near * 0.45 };
  });
}

let frame = 0;
let last = 0;
function draw(now) {
  const passed = Math.min(50, now - last) / 1000;
  last = now;
  for (const sky of skies) {
    if (!sky.seen) continue;
    sky.pen.clearRect(0, 0, sky.wide, sky.high);
    sky.pen.fillStyle = "#fff";
    for (const f of sky.flakes) {
      f.y = f.y > sky.high + 8 ? -8 : f.y + f.fall * passed;
      sky.pen.globalAlpha = f.clear;
      sky.pen.beginPath();
      sky.pen.arc(f.x + Math.sin(now / 1800 + f.phase) * f.sway, f.y, f.size, 0, 6.3);
      sky.pen.fill();
    }
  }
  frame = requestAnimationFrame(draw);
}

function settle() {
  root.classList.toggle("snowing", on);
  button.setAttribute("aria-checked", on);
  cancelAnimationFrame(frame);
  frame = 0;
  if (on && !calm.matches && skies.some((s) => s.seen)) {
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }
}

const watch = new IntersectionObserver((places) => {
  for (const p of places) skies.find((s) => s.canvas === p.target).seen = p.isIntersecting;
  settle();
});
const size = new ResizeObserver((places) => places.forEach((p) => fit(skies.find((s) => s.canvas === p.target))));
for (const { canvas } of skies) { fit(skies.find((s) => s.canvas === canvas)); watch.observe(canvas); size.observe(canvas); }
calm.addEventListener("change", settle);
button.hidden = false;
button.addEventListener("click", () => {
  on = !on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* the switch still works for this visit */ }
  settle();
});
settle();
