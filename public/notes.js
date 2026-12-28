import { longDate, shortDate } from "/rules/explain.ts";
import { open, seal, toBytes, toText } from "/rules/seal.ts";
import { el } from "/result.js";

const WAYS = [["call", "Phone call"], ["chat", "Chat"], ["visit", "Visit"]];
const ON_PAPER = { call: "I called my bank", chat: "I chatted with my bank", visit: "I visited my bank" };
const LONGEST_MS = 60_000;

async function call(path, key, type, body) {
  let response;
  try {
    response = await fetch(path, { method: "POST", headers: { "content-type": type, authorization: `Bearer ${key}` }, body });
  } catch {
    throw new Error("Pada couldn't be reached. Check your connection and try again.");
  }
  const reply = await response.json();
  if (!response.ok) throw new Error(reply.error);
  return reply;
}
const post = (path, key, body) => call(path, key, "application/json", JSON.stringify(body));

/** Opens every note on this device. A note that doesn't open says so instead of hiding. */
export const readNotes = (c, key) => Promise.all(c.notes.map(async (n) => ({
  ...n,
  title: `${ON_PAPER[n.how]}, ${longDate(n.day)}`,
  words: await open(key, n.salt, toBytes(n.sealed)).then((b) => new TextDecoder().decode(b), () => "This note didn't open."),
})));

/** Records until the button is pressed again, or for a minute. */
async function record(button) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error("Pada can't use the microphone. Allow it in your browser, or type instead."); });
  const recorder = new MediaRecorder(stream);
  const parts = [];
  recorder.addEventListener("dataavailable", (e) => parts.push(e.data));
  const began = Date.now();
  const tell = () => { button.textContent = `Stop, I'm done (${Math.floor((Date.now() - began) / 1000)}s)`; };
  tell();
  button.classList.add("recording");
  const clock = setInterval(tell, 500);
  const stop = () => recorder.state === "recording" && recorder.stop();
  const limit = setTimeout(stop, LONGEST_MS);
  button.addEventListener("click", stop);
  try {
    await new Promise((ok, no) => { recorder.addEventListener("stop", ok); recorder.addEventListener("error", () => no(new Error("The recording stopped. Try again, or type instead."))); recorder.start(); });
  } finally {
    clearInterval(clock);
    clearTimeout(limit);
    button.removeEventListener("click", stop);
    button.classList.remove("recording");
    stream.getTracks().forEach((t) => t.stop());
  }
  return new Blob(parts, { type: recorder.mimeType });
}

function build(box, key, changed) {
  const said = el("p", { className: "said", role: "status" });
  const list = el("ol", { className: "notes" });
  const field = el("textarea", { id: "what-they-said", rows: 4, maxLength: 1000 });
  const day = el("input", { type: "date", id: "note-day" });
  const save = el("button", { className: "button", type: "submit", textContent: "Save it" });
  const speak = el("button", { className: "button quiet dark", type: "button", textContent: "Say it instead" });
  const ways = el("div", { className: "ways", role: "radiogroup" }, ...WAYS.map(([value, name], i) => el("label", {}, el("input", { type: "radio", name: "way", value, checked: i === 0 }), name)));
  ways.setAttribute("aria-label", "How did you talk to them?");
  const form = el("form", { noValidate: true },
    ways,
    el("p", { className: "field" }, el("label", { htmlFor: "note-day", textContent: "Which day?" }), day),
    el("p", { className: "field" }, el("label", { htmlFor: "what-they-said", textContent: "What did they say?" }), el("span", { className: "hint", textContent: "Add the person's name and any complaint number." }), field),
    el("div", { className: "actions" }, save, speak));

  const attempt = async (work) => {
    said.textContent = "";
    try { await work(); } catch (error) { said.textContent = error.message; }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    attempt(async () => {
      const words = field.value.trim();
      if (!words) throw new Error("Write what they said first.");
      save.disabled = true;
      try {
        const { salt, sealed } = await seal(key, new TextEncoder().encode(words));
        const c = await post("/api/case/note/add", key, { day: day.value, how: form.elements.way.value, salt, sealed: toText(sealed) });
        field.value = "";
        changed(c);
        said.textContent = "Saved. It will be in your file.";
      } finally {
        save.disabled = false;
      }
    });
  });
  let busy = false;
  speak.addEventListener("click", () => {
    if (busy) return; // while recording, this press only stops it
    busy = true;
    save.disabled = true;
    attempt(async () => {
      const sound = await record(speak);
      speak.textContent = "Writing it down";
      speak.disabled = true;
      const { words } = await call("/api/case/hear", key, sound.type || "audio/webm", sound);
      if (!words) throw new Error("Pada didn't catch any words. Try again closer to the phone.");
      field.value = `${field.value.trim()} ${words}`.trim().slice(0, 1000);
      field.focus();
      said.textContent = "Check the words, then save.";
    }).finally(() => {
      busy = false;
      save.disabled = false;
      speak.disabled = false;
      speak.textContent = "Say it instead";
    });
  });

  box.replaceChildren(el("h2", { textContent: "Did you call or chat with them?" }), el("p", { textContent: "Calls leave no proof, so write down what they said." }), list, form, said, el("p", { className: "fine" }));
  box.show = async (c) => {
    day.max = c.today;
    day.min = c.sentOn;
    day.value ||= c.today;
    speak.hidden = !(c.canSpeak && window.MediaRecorder && navigator.mediaDevices);
    box.querySelector(".fine").textContent = `Notes are locked on your device. Only your private link opens them.${speak.hidden ? "" : " If you speak, Deepgram turns the recording into words. Pada doesn't keep the recording."}`;
    const notes = await readNotes(c, key);
    list.replaceChildren(...notes.map((n) => {
      const remove = el("button", { className: "link", type: "button", textContent: "Remove" });
      remove.setAttribute("aria-label", `Remove the note from ${shortDate(n.day)}`);
      remove.addEventListener("click", () => attempt(async () => changed(await post("/api/case/note/remove", key, { id: n.id }))));
      return el("li", {}, el("strong", { textContent: `${WAYS.find(([w]) => w === n.how)[1]}, ${shortDate(n.day)}` }), el("p", { textContent: n.words }), remove);
    }));
  };
  box.dataset.ready = "true";
}

/** The form is made once, so a half-written note survives when the rest of the page updates. */
export function renderNotes(box, c, key, changed) {
  if (!box.dataset.ready) build(box, key, changed);
  box.show(c);
}
