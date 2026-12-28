import { longDate } from "/rules/explain.ts";
import { RULES } from "/rules/rules.ts";
import { $, el, ruleText } from "/result.js";

const post = async (path, body = {}) => {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json()).error);
};

function state(source) {
  if (!source) return ["", "Pada reads this page at 8:00 each morning."];
  if (source.state === "same") return ["same", `Read on ${longDate(source.day)}: same words. Nothing to confirm.`];
  if (source.confirmedOn) return ["same", `The page changed. A keeper read it on ${longDate(source.confirmedOn)} and confirmed the rule.`];
  return ["error", `The page changed on ${longDate(source.day)}. Reminders that use this rule are on hold.`];
}

function page(url, source, me) {
  const [className, textContent] = state(source);
  const row = el("li", {}, ...Object.values(RULES).filter((r) => r.url === url).map((r) => ruleText(r)), el("p", { className, textContent }));
  if (me.keeper && source?.state === "changed" && !source.confirmedOn) {
    const yes = el("button", { type: "button", className: "button", textContent: "I read it. The rule is the same" });
    const said = el("p", { className: "fine", textContent: "If the rule itself is different, don't press this. Pada stays quiet until its rulebook is corrected." });
    yes.addEventListener("click", async () => {
      yes.disabled = true;
      try { await post("/api/keeper/confirm", { url, mark: source.mark }); await draw(); }
      catch (error) { said.className = "error"; said.textContent = error.message; yes.disabled = false; }
    });
    row.append(yes, said);
  }
  return row;
}

function gate(me, held) {
  if (!me.canSignIn) return [el("p", { textContent: "Signing in is not set up on this copy of Pada." })];
  if (!me.signedIn) {
    const again = location.hash === "#again" ? [el("p", { className: "error", textContent: "That sign-in didn't finish. Please try again." })] : [];
    return [...again, el("a", { className: "button", href: "/keeper/in", textContent: "Sign in with WorkOS" })];
  }
  const out = el("button", { type: "button", className: "button quiet", textContent: "Sign out" });
  out.addEventListener("click", async () => { await post("/api/keeper/out"); await draw(); });
  const said = me.keeper
    ? [el("p", {}, el("strong", { textContent: "You are a keeper." }), held ? " Read the changed page above, then confirm it." : " Nothing needs you today.")]
    : [el("p", {}, el("strong", { textContent: "You are signed in, but you are not a keeper." }), " So you can look, and you can't confirm. That is how it should be."), el("p", { className: "fine", textContent: `Your WorkOS number: ${me.id}` })];
  return [...said, out];
}

async function draw() {
  const [{ sources }, me] = await Promise.all(["/api/diary", "/api/keeper"].map((path) => fetch(path).then((r) => r.json())));
  if (me.signedIn && location.hash) history.replaceState(null, "", "/keeper");
  const urls = [...new Set(Object.values(RULES).map((r) => r.url))];
  $("pages").replaceChildren(...urls.map((url) => page(url, sources.find((s) => s.url === url), me)));
  $("gate").replaceChildren(...gate(me, sources.some((s) => s.state === "changed" && !s.confirmedOn)));
}
draw().catch(() => $("pages").replaceChildren(el("li", { textContent: "The pages couldn't be loaded. Reload to try again." })));
