import { isHoliday } from "/rules/bridge.ts";
import { todayIn } from "/rules/check.ts";

/* Snow over Lagos in the holidays, blown sideways by the harmattan. Still for anyone who asked for less motion. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const season = isHoliday(todayIn("NG", new Date()));
document.documentElement.classList.toggle("snowing", season);

function blow(place) {
  const canvas = document.createElement("canvas");
  canvas.className = "snowfall";
  canvas.setAttribute("aria-hidden", "true");
  place.prepend(canvas);
  const pen = canvas.getContext("2d");
  let flakes = [];
  let frame = 0;
  let before = 0;
  const size = () => {
    const sharp = Math.min(devicePixelRatio, 1.5);
    canvas.width = canvas.clientWidth * sharp;
    canvas.height = canvas.clientHeight * sharp;
    pen.scale(sharp, sharp);
    const many = Math.min(130, Math.round((canvas.clientWidth * canvas.clientHeight) / 9000));
    flakes = Array.from({ length: many }, () => ({ x: Math.random(), y: Math.random(), near: Math.random() }));
  };
  const step = (now) => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const passed = Math.min(0.05, (now - before) / 1000);
    before = now;
    const wind = 26 + 22 * Math.sin(now / 5200); // gusts, always from the desert side
    pen.clearRect(0, 0, w, h);
    pen.strokeStyle = "#fff";
    pen.lineCap = "round";
    for (const f of flakes) {
      const drop = 18 + f.near * 46;
      const push = wind * (0.4 + f.near);
      f.x = (f.x + (push * passed) / w) % 1;
      f.y = (f.y + (drop * passed) / h) % 1;
      pen.lineWidth = 2 + f.near * 5;
      pen.globalAlpha = 0.6 + f.near * 0.4;
      pen.beginPath();
      pen.moveTo(f.x * w, f.y * h);
      pen.lineTo(f.x * w - push * 0.05, f.y * h - drop * 0.05); // a short streak, so you can see the wind
      pen.stroke();
    }
    frame = requestAnimationFrame(step);
  };
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([p]) => {
    cancelAnimationFrame(frame);
    if (p.isIntersecting) { before = performance.now(); frame = requestAnimationFrame(step); }
  }).observe(canvas);
}
if (season && !still) document.querySelectorAll(".snowy").forEach(blow);
