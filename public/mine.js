// The cases this device remembers, so nobody has to search their email for a link.
const PLACE = "pada.cases";

export function mine() {
  try {
    return JSON.parse(localStorage.getItem(PLACE)) ?? [];
  } catch {
    return []; // storage is blocked, so the link in the email is the way back
  }
}

function save(cases) {
  try {
    localStorage.setItem(PLACE, JSON.stringify(cases));
    return true;
  } catch {
    return false;
  }
}

/** Remembers a case here. False means this browser doesn't allow it. */
export const keep = ({ key, country, sentOn, amount }) => save([{ key, country, sentOn, amount }, ...mine().filter((c) => c.key !== key)]);
export const drop = (key) => save(mine().filter((c) => c.key !== key));

/** The button at the top of every page leads back to the case, once there is one. */
export function pointHome() {
  const button = document.getElementById("my-case");
  const count = mine().length;
  const here = location.pathname === "/case" && count < 2;
  button.textContent = !count || here ? "Check my transfer" : count === 1 ? "My case" : "My cases";
  button.href = !count || here ? "/start" : "/case";
}
pointHome();
addEventListener("storage", pointHome);
