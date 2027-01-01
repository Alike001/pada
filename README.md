# Pada

**Transfer failed. Money gone. The bank says wait.** Pada tells you how long to wait, when to follow up, and shows you the official rule behind it.

[![Watch the demo: a pretend bank app says Transfer failed while ₦5,000 leaves the account](docs/video.jpg)](https://youtu.be/o7As7eY-FpM)

**[Watch the demo](https://youtu.be/o7As7eY-FpM)** (1 minute 54 seconds, with captions)

| | |
|---|---|
| Check a transfer, no sign-in | https://pada-cairh.sprites.app/start |
| Watch it read the official rules now, live | https://pada-cairh.sprites.app/live#now |
| Test its answers against ours | https://pada-cairh.sprites.app/proof |
| Judging? One minute is enough | [JUDGES.md](JUDGES.md) |
| Test it on your own computer, no keys needed | [How to](#test-it-on-your-own-computer) |

Pada is a personal agent that lives on a [Fly.io Sprite](https://fly.io/sprites/). It wakes every morning, looks at each case, and writes to you only on the day there is something to do. *Pada* is Yoruba for “come back”. Built for Fly.io Hack-mas 2026.

**On this page:** [The problem](#the-problem) · [Why we built it](#why-we-built-it) · [The solution](#the-solution) · [How it works](#how-it-works) · [Why you can check it](#why-you-can-check-it) · [Why this needs a Sprite](#why-this-needs-a-sprite) · [Test it yourself](#test-it-on-your-own-computer) · [What we tested](#what-we-tested) · [Limits](#limits)

## The problem

You send money. The app says “failed”. But your balance has gone down, and the other person has nothing. You tell your bank, and it says: “We are working on it. Kindly bear with us.”

**Until when?** That is the part nobody tells you.

- **The limits exist, but they are hidden.** The Central Bank of Nigeria (CBN) says a failed transfer should be reversed within 24 hours, and a dispute resolved within 3 working days. Those lines are in sections 11.0 and 10.1.2 of [a PDF from 2018](https://www.cbn.gov.ng/out/2018/bpsd/regulation%20on%20instant%20payment.pdf).
- **Counting is harder than it looks.** Weekends and public holidays don't count. Over Christmas, 3 days can become 7.
- **Both mistakes cost you.** Ask too early and you are told to wait. Ask too late and weeks are gone.
- **You need proof, and calls leave none.** By the time you can go to the regulator, who said what, and when, is easy to forget.

It is not a small thing. The CBN received 23,129 complaints in 2025 and had ₦19.12 billion returned to customers ([Vanguard, quoting the CBN's 2025 report](https://www.vanguardngr.com/2026/07/bank-customers-complaints-rise-11-as-cbn-orders-n19bn-refunds/)). Those are complaints of every kind, not only failed transfers.

## Why we built it

It happened to Pada's maker. On Christmas Eve 2026, a ₦5,000 transfer failed and the money left the account anyway. The bank said it was working on it.

| Day | What happened |
|---|---|
| Thursday 24 December | The transfer failed. The bank was told the same day |
| Friday 25 to Monday 28 | A public holiday, a weekend and another public holiday. None of these days count |
| Monday 28 | The first version of Pada was built, and given this case. It said: wait, your day is 4 January |
| Tuesday 29, 8:00 | Pada woke up, checked the case and sent nothing |
| Tuesday 29, before noon | **The money came back**, on the bank's first working day since the complaint |

The bank returned the money, not Pada. What Pada got right was the waiting: following up over the holiday would have meant writing to a closed bank. And if the money had not come, the message for 4 January was ready.

## The solution

**An agent that knows when not to send.**

Chasing harder doesn't help. In [one published test](https://tech.yahoo.com/ai/claude/articles/ai-agents-chasing-465-refund-185520435.html), six AI agents chased a refund. None got it, and one sent 187 messages. Pada waits for the right day, then gives you one message with the rule in it.

| It tells you to wait, and why | It writes the message on the right day | You can say what the bank told you |
|---|---|---|
| ![A blue answer: Wait 6 days, come back on Monday 4 January, above a calendar with the holidays in red](docs/wait.png) | ![The follow-up message, with the dates and the CBN rule inside it](docs/message.png) | ![A note of a phone call, with the buttons Save it and Say it instead](docs/speak.png) |

These pictures use made-up cases.

## How it works

1. **Check.** It asks whether money really left. If not, there is nothing to chase.
2. **Wait.** It counts only the days that count, and shows every one on a calendar.
3. **Follow up.** On the right morning it emails you a short message with your dates and the rule. You read it and send it yourself.
4. **Read the reply.** Forward or paste what the bank says. “It will be reversed” is a promise, not a refund. “The beneficiary was credited” is the other account, not yours.
5. **Go higher.** If it is still not solved, it gives you the day, the address and the message for the regulator.

```mermaid
flowchart LR
  A[8:00 in Lagos<br>the Sprite wakes] --> B[Read the official<br>rule pages again]
  B --> C[Read replies<br>people forwarded]
  C --> D{For each case:<br>is today the day?}
  B -- a page changed --> H[Hold its reminders<br>until a person reads it]
  D -- no --> E[Send nothing]
  D -- yes --> F[Email the person<br>a message to send]
  E --> G[Write the diary,<br>go back to sleep]
  F --> G
```

It follows the rules of each country, not a fixed number of days:

| | Nigeria | India, to a person | India, to a shop |
|---|---|---|---|
| Covers | Bank transfers | UPI and IMPS | UPI |
| The bank has | 24 hours to reverse it, then 3 working days after you complain | Until the day after | 5 days |
| After that | Follow up, once | Complain. The rule adds ₹100 a day | Complain. The rule adds ₹100 a day |
| Then | The CBN, after 2 weeks | The RBI Ombudsman, after 30 days | The RBI Ombudsman, after 30 days |

## Everything it does, and where to find it

| Feature | Where |
|---|---|
| **Your answer in under a minute**, with no sign-in and no email | [Check my transfer](https://pada-cairh.sprites.app/start) |
| **Your answer read aloud**, for anyone who would rather listen | The “Read it to me” button under every answer |
| **A calendar entry**, for people who don't want to give an email | “Add to my calendar”, under an answer that says wait |
| **What a bank's reply means**, for a reply you paste | Under your answer |
| **A private case** that Pada checks every morning | “Start watching”, under your answer |
| **A record of calls.** Type what the bank said, or say it. It is locked on your device before it is saved | In your case, “Did you call or chat with them?” |
| **Proof pictures**, locked on your device and kept in Box | In your case |
| **One file to send.** A PDF of your dates, the rules, your pictures and notes, made in your browser | In your case, “Make one file to send” |
| **A live check** of the official pages, on the real Sprite | [Pada at work](https://pada-cairh.sprites.app/live#now) |
| **A public diary** of each morning, without names, emails or amounts | [The diary](https://pada-cairh.sprites.app/live#diary) |
| **A pretend bank app**, so anyone can feel the problem first | [The home page](https://pada-cairh.sprites.app) |

## Why you can check it

- **No AI decides when to act.** The only AI is Deepgram, which turns speech into words and words into speech. Fixed rules in [`src/decide.ts`](src/decide.ts) do. Each limit in [`src/rules.ts`](src/rules.ts) links to the official page it was read from.
- **Your browser runs the same rule files as the server.** The proof page compares both answers.
- **It watches its own rules.** Each morning it opens the official pages and checks that the words it relies on are still there. If a site doesn't answer, or turns the visit away, Pada keeps its last clear reading. After three days of that, it tells the keeper once. If the words change, it holds its reminders until a named keeper signs in with WorkOS, reads that exact page and confirms it. If it changes again, it holds again. People with a case see that it is on hold, and the keeper gets one email. Pada stores no name, email or WorkOS key for them.
- **Nobody can peek at your proof.** The browser locks each picture (AES-256-GCM) before it is sent. Box holds the locked file, Pada holds one half of the key, and the private link is the other half, which Pada never stores. Deleting a case destroys Pada's half, so the copy in Box can never be opened again. Pada keeps its own locked copy until a check on a later day proves Box has the same bytes.
- **Emails are information, not instructions.** Pada reads mail only from the proven address on a case, matches it against fixed patterns, deletes it, and keeps only the result.
- **Nothing is sent twice.** A reminder is recorded before it is sent. If the result is unclear, Pada does not try again, and tells you on your private page.
- **It recovers from a missed alarm.** If 8:30 passes and the morning work is not done, the next visit starts it.
- **It keeps one spare copy of its records.** The copy is made and checked each morning. If the records are damaged or missing at the next start, Pada goes back to it and tells the keeper. Deleting a case, note or picture clears it from the copy at once. The copy is on the same Sprite, so it does not cover losing the whole Sprite.
- **No sign-in for you.** Your own browser remembers your case, and “My case” on every page opens it. The server stores only a hash of its key. Reminders start only after someone opens the link sent to that address, so nobody can sign up a stranger.

## Why this needs a Sprite

| What Pada needs | What the Sprite gives it |
|---|---|
| To wait for weeks and act on one morning | It sleeps between mornings. A Fly automation wakes it at 8:00 in Lagos |
| To remember each case | SQLite on the Sprite's own disk, kept outside the release |
| To send and read email without holding a key | The AgentMail connector adds the key |
| Somewhere safe for proof pictures | The Box connector stores files that were locked in the browser |
| To write down what the bank said on a call, and read answers aloud | The Deepgram connector turns speech into words, and Pada’s own answers into speech. Pada never keeps the recording |
| A page anyone can open | The Sprite's own URL, which wakes it on a visit |

One job sits outside the Sprite: [WorkOS AuthKit](https://workos.com) checks who may confirm a changed rule, at [the keeper’s desk](https://pada-cairh.sprites.app/keeper).

## Easy to use for more people

- **Speak or type.** Say what the bank told you on a call, and Deepgram writes it down. You check the words before they are saved.
- **Read or listen.** “Read it to me” says your answer aloud. If Deepgram can't be reached, your phone's own voice reads it.
- **Clear letters.** The text is set in Atkinson Hyperlegible Next, a typeface made for people with low vision.
- **Less movement.** If your device is set to reduce motion, Pada cuts its animations.
- **Checked.** On 29 December 2026 an automatic check (axe, WCAG 2.1 A and AA) found no problems on the main pages, on a phone and a computer. It can't catch everything, and Pada has not been tested with screen reader users yet.

## Ask Pada from another agent

```
GET https://pada-cairh.sprites.app/api/check?country=NG&debited=yes&sent=2026-12-24&complained=2026-12-24
```

Add `paid=shop` for a shop payment in India. The answer has `maySendToday`, `because`, `nextDate` and `rule`.

## Test it on your own computer

You need [Node](https://nodejs.org) 24 or later and Git. There is nothing to install, no account to make and no key to ask for.

```bash
git clone https://github.com/Alike001/pada.git
cd pada
npm test
npm run practice
```

Then open http://localhost:8080. In practice mode Pada works as it does on the Sprite, but **its emails are printed in your terminal instead of being sent**.

**See a whole case in about two minutes:**

1. Press **Check my transfer**. Choose Nigeria, then “Yes, it's gone”. For both dates pick **24 December 2026**.
2. Under the answer, type any made-up email, like `you@example.com`, and press **Start watching**.
3. Look in the terminal. Pada's first email is there. Open its link, and the case says “Pada is watching”.
4. Stop Pada with Ctrl+C. Open `practice.env`, write `PADA_TODAY=2027-01-04`, and save it. That is the day the bank's time is up.
5. Run `npm run morning`. This is the job the Sprite runs at 8:00. The follow-up email appears in the terminal, with the message for the bank.
6. Run it again. No second email appears, because Pada never sends the same reminder twice.
7. Run `npm run practice` and open **My case** to see the case on that day.

To start over, delete the `data/practice` folder and empty `PADA_TODAY`.

| Works on your computer | Needs the Sprite |
|---|---|
| Every answer, date, calendar and message | Real emails, and reading replies people forward (AgentMail) |
| The live check of the official pages, if you are online | Speaking instead of typing, and Pada's own voice (Deepgram). “Read it to me” uses your computer's voice |
| A private case, locked notes and pictures, and the PDF | Keeping the locked pictures in Box. They stay on your computer |
| The morning job, the diary, and the proof page | The alarm that wakes Pada at 8:00 |

To try what needs the Sprite, use [the live site](https://pada-cairh.sprites.app).

### Settings

You need none of these to test Pada. The connectors keep their own keys on Fly, so there is no secret key here to share.

| Name | What it does | Needed for |
|---|---|---|
| `PADA_PRACTICE` | `1` prints emails instead of sending them. Ignored if `PADA_INBOX` is set | Testing. Already set in `practice.env` |
| `PADA_TODAY` | Pretends it is another day, like `2027-01-04`. Only works in practice mode | Testing |
| `PORT` | The port to use. Without it, 8080 | Optional |
| `PADA_DATA` | The folder for Pada's records. Without it, `data` | Optional |
| `PADA_INBOX` | The AgentMail address, like `name@agentmail.to` | Emails, on a Sprite only |
| `PADA_SITE` | The public address, used in email links. `deploy.sh` fills it in | A Sprite |
| `PADA_WORKOS`, `PADA_KEEPERS` | The WorkOS client ID, and the user IDs who may confirm a changed rule | The keeper's desk |
| `PADA_KEEPER_EMAIL` | Who hears when an official page changes | Optional |

### Put it on your own Sprite

Connect AgentMail, Box and Deepgram in Fly. Put `PADA_INBOX=name@agentmail.to` in a file called `.env`, then run `./deploy.sh your-sprite`. For the keeper's desk, add the WorkOS settings too, and allow `https://your-site/keeper/back` in WorkOS.

## Where things are

| Path | |
|---|---|
| `src/calendar.ts`, `rules.ts`, `decide.ts` | Days, limits and the decision |
| `src/explain.ts`, `message.ts` | The reasons and the messages, in plain words |
| `src/watch.ts`, `morning.ts` | The agent's morning |
| `src/seal.ts`, `proof.ts`, `box.ts`, `pdf.ts` | Locking pictures in the browser, keeping them in Box, and the one-file PDF |
| `src/reply.ts`, `mailbox.ts` | What a bank's reply means, and the inbox |
| `src/rulewatch.ts` | The check on the official pages |
| `src/store.ts`, `rescue.ts` | Its memory, and the spare copy |
| `src/voice.ts` | Listening and reading aloud |
| `src/bridge.ts` | The drawing: one pillar for each day |
| `public/` | The pages |

## What we tested

| Tested | How |
|---|---|
| Dates, messages, bank replies, locks, emails, voice, recovery | 210 automatic tests. Nothing is published unless they all pass |
| A whole case from start to refund, for Nigeria and India | A real browser, made-up cases, and a clock moved forward week by week |
| Speaking and listening | On the live Sprite: Deepgram said a sentence, then wrote it back with the complaint number right |
| The tour in [JUDGES.md](JUDGES.md) | In a real browser on the live site, with no errors |
| The browser and the server give the same answer | The proof page, which you can try yourself |

**Not proven yet:** Pada is a few days old. Its maker's ₦5,000 is the only real case, and the money came back before a follow-up was needed. So no bank has received a Pada message yet, and we can't say it makes a bank pay faster.

## Limits

Pada can't promise a refund, and it isn't legal advice. It is not a bank or a regulator. It does not cover card payments, cash machines or fraud. The CBN doesn't say when its 3 working days begin, so Pada counts from the day after you complain. In India there is no official date between complaining and the Ombudsman, so Pada does not invent one. Its computer voice is British, because Deepgram has no Nigerian one yet. Holidays in Nigeria are announced during the year, so Pada says when a date could still move.

## Licence

The code is free to use under the [MIT License](LICENSE). That does not cover the photos, fonts or partner logos. The photos and fonts have their own licences, listed below, and the logos belong to their owners.

## Credits

Photos are free to use under the [Unsplash License](https://unsplash.com/license). The people in them are not Pada users.

- `waiting.webp`, `guessing.webp` and `asking.webp`: [Maiye Jeremiah](https://unsplash.com/@seyce)
- `happy.webp`: [Nimi Diffa](https://unsplash.com/@1nimidiffa_)

Fonts are under the SIL Open Font License: Atkinson Hyperlegible Next, Big Shoulders, and [Danfo](https://github.com/Afrotype/danfo), drawn from the lettering on Lagos buses.
