/* The wall calendar. On a big screen it stays put and each page tears off as you scroll. On a phone the pages lie one after another. */
const days = document.getElementById("days");
const leaves = [...days.querySelectorAll(".leaf")];
const stops = [...days.querySelectorAll(".road button")];
const road = days.querySelector(".road");
const wide = matchMedia("(min-width: 64rem) and (min-height: 39.5rem) and (prefers-reduced-motion: no-preference)");
const last = leaves.length - 1;
let at = -1;
let asked = false;

function look() {
  asked = false;
  let now;
  if (wide.matches) {
    const each = (days.offsetHeight - innerHeight) / last;
    const along = Math.min(last, Math.max(0, -days.getBoundingClientRect().top / each));
    leaves.forEach((leaf, i) => {
      const torn = i === last ? 0 : Math.min(1, Math.max(0, (along - i - 0.45) / 0.55)); // hold still to be read, then tear
      leaf.style.setProperty("--torn", torn.toFixed(3));
      leaf.classList.toggle("gone", torn === 1);
    });
    now = Math.round(along);
  } else {
    now = Math.max(0, leaves.findLastIndex((leaf) => leaf.getBoundingClientRect().top < innerHeight * 0.55));
  }
  if (now === at) return;
  at = now;
  const stop = stops[at];
  road.style.setProperty("--x", `${stop.offsetLeft + stop.offsetWidth / 2}px`);
  stops.forEach((s, i) => { s.classList.toggle("passed", i <= at); s.toggleAttribute("aria-current", i === at); });
  days.classList.toggle("new-year", leaves[at].dataset.day.endsWith("-01-01"));
}
const soon = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };

function show(i, smooth = true) {
  const behavior = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto";
  if (wide.matches) scrollTo({ top: days.getBoundingClientRect().top + scrollY + (i * (days.offsetHeight - innerHeight)) / last, behavior });
  else leaves[i].scrollIntoView({ block: "start", behavior });
}
stops.forEach((stop, i) => stop.addEventListener("click", () => show(i)));
// Someone moving by keyboard always sees the page their focus is on.
leaves.forEach((leaf, i) => leaf.addEventListener("focusin", () => { if (wide.matches && i !== at) show(i, false); }));

function lay() {
  days.classList.toggle("pinned", wide.matches);
  if (!wide.matches) leaves.forEach((leaf) => { leaf.style.removeProperty("--torn"); leaf.classList.remove("gone"); });
  at = -1;
  look();
}
addEventListener("scroll", soon, { passive: true });
addEventListener("resize", lay);
wide.addEventListener("change", lay);
lay();
