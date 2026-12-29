# Pada

**Transfer failed. Money gone. The bank says wait.** Pada tells you how long to wait, when to follow up, and shows you the official rule behind it.

![Pada's home page: a pretend bank app beside the words Transfer failed, Money gone, The bank says wait](docs/home.png)

| | |
|---|---|
| Check a transfer, no sign-in | https://pada-cairh.sprites.app/start |
| Watch it read the official rules now, live | https://pada-cairh.sprites.app/live#now |
| Test its answers against ours | https://pada-cairh.sprites.app/proof |
| Judging? One minute is enough | [JUDGES.md](JUDGES.md) |

Pada is a personal agent that lives on a [Fly.io Sprite](https://fly.io/sprites/). It wakes every morning, looks at each case, and writes to you only on the day there is something to do. *Pada* is Yoruba for “come back”. Built for Fly.io Hack-mas 2026.

## The problem

On Christmas Eve 2026, Pada's maker sent ₦5,000. The app said “failed”, but the money left the account. The bank said it was working on it. Then came a public holiday, a weekend and another public holiday.

So when is it fair to follow up? Almost nobody knows:

- **The limits exist, but they are hidden.** The Central Bank of Nigeria (CBN) says a failed transfer should be reversed within 24 hours, and a dispute resolved within 3 working days. Those lines are in sections 11.0 and 10.1.2 of a PDF from 2018.
- **Counting is harder than it looks.** Weekends and public holidays don't count. For that ₦5,000, 3 days became 7.
- **Both mistakes cost you.** Ask too early and you are told to wait. Ask too late and weeks are gone.

**How it ended:** the money came back on 29 December, the bank's first working day. Pada had said “wait” all along and sent nothing. The bank returned it, not Pada, but chasing over the holiday would have been chasing a closed door.

It is not a small thing. The CBN received 23,129 complaints in 2025 and had ₦19.12 billion returned to customers ([Vanguard, quoting the CBN's 2025 report](https://www.vanguardngr.com/2026/07/bank-customers-complaints-rise-11-as-cbn-orders-n19bn-refunds/)). Those are complaints of every kind, not only failed transfers.

## The solution

An agent that knows when **not** to send.

Chasing harder doesn't help. In [one published test](https://tech.yahoo.com/ai/claude/articles/ai-agents-chasing-465-refund-185520435.html), six AI agents chased a refund. None got it, and one sent 187 messages. Pada sends you one message, on the right day, with the rule in it.

1. **Check.** It asks whether money really left. If not, there is nothing to chase.
2. **Wait.** It counts only the days that count, and shows every one on a calendar.
3. **Follow up.** On the right morning it emails you a short message with your dates and the rule. You read it and send it yourself.
4. **Read the reply.** Forward or paste what the bank says. “It will be reversed” is a promise, not a refund. “The beneficiary was credited” is the other account, not yours.
5. **Go higher.** If it is still not solved, it gives you the day, the address and the message for the regulator.

| | Nigeria | India, to a person | India, to a shop |
|---|---|---|---|
| Covers | Bank transfers | UPI and IMPS | UPI |
| The bank has | 24 hours to reverse it, then 3 working days after you complain | Until the day after | 5 days |
| After that | Follow up, once | Complain. The rule adds ₹100 a day | Complain. The rule adds ₹100 a day |
| Then | The CBN, after 2 weeks | The RBI Ombudsman, after 30 days | The RBI Ombudsman, after 30 days |

## Everything it does

- **A private case** that opens from your own browser, with no account. A link in your email opens it anywhere else.
- **A call record.** Type or say what the bank told you on the phone. It is locked before it leaves your device.
- **Proof pictures**, locked on your device and kept in Box.
- **One file to send.** A PDF with your dates, the rules, your pictures and your call notes, made in your browser.
- **Answers read aloud**, for anyone who would rather listen.
- **A calendar entry** for people who don't want to give an email.
- **A pretend bank app** on the home page, so anyone can feel the problem before using it.

## Why you can check it

- **No AI decides when to act.** Fixed rules in [`src/decide.ts`](src/decide.ts) do. Each limit in [`src/rules.ts`](src/rules.ts) links to the official page it was read from.
- **Your browser runs the same rule files as the server.** The proof page compares both answers.
- **It watches its own rules.** Each morning it opens the official pages and checks that the words it relies on are still there. If they change, it holds its reminders until a named keeper signs in with WorkOS, reads that exact page and confirms it. If it changes again, it holds again. People with a case see that it is on hold, and the keeper gets one email. Pada stores no name, email or WorkOS key for them.
- **Nobody can peek at your proof.** The browser locks each picture (AES-256-GCM) before it is sent. Box holds the locked file, Pada holds one half of the key, and the private link is the other half, which Pada never stores. Deleting a case destroys Pada's half, so the copy in Box can never be opened again. Pada keeps its own locked copy until a check on a later day proves Box has the same bytes.
- **Emails are information, not instructions.** Pada reads mail only from the proven address on a case, matches it against fixed patterns, deletes it, and keeps only the result.
- **Nothing is sent twice.** A reminder is recorded before it is sent. If the result is unclear, Pada does not try again, and tells you on your private page.
- **It recovers from a missed alarm.** If 8:30 passes and the morning work is not done, the next visit starts it.
- **It keeps one spare copy of its records.** The copy is made and checked each morning. If the records are damaged or missing at the next start, Pada goes back to it and tells the keeper. Deleting a case, note or picture clears it from the copy at once. The copy is on the same Sprite, so it does not cover losing the whole Sprite.
- **A public diary** shows what Pada did each morning, without names, emails or amounts.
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

## Run it

You need Node 24 or later. There is nothing to install.

```bash
npm test
node src/server.ts
```

Open http://localhost:8080. To publish to your own Sprite, connect AgentMail (and Box, for proof pictures) in Fly, put your inbox in `.env` as `PADA_INBOX=name@agentmail.to`, then run `./deploy.sh your-sprite`. Without an inbox, everything works except the emails. For the keeper’s desk, add `PADA_WORKOS=client_...` `PADA_KEEPERS=user_...` and `PADA_KEEPER_EMAIL=...`, and allow `https://your-site/keeper/back` in WorkOS.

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

## Limits

Pada can't promise a refund, and it isn't legal advice. It is not a bank or a regulator. It does not cover card payments, cash machines or fraud. In India there is no official date between complaining and the Ombudsman, so Pada does not invent one. Its computer voice is British, because Deepgram has no Nigerian one yet. Holidays in Nigeria are announced during the year, so Pada says when a date could still move.

## Licence

The code is free to use under the [MIT License](LICENSE). That does not cover the photos, fonts or partner logos. The photos and fonts have their own licences, listed below, and the logos belong to their owners.

## Credits

Photos are free to use under the [Unsplash License](https://unsplash.com/license). The people in them are not Pada users.

- `waiting.webp`, `guessing.webp` and `asking.webp`: [Maiye Jeremiah](https://unsplash.com/@seyce)
- `happy.webp`: [Nimi Diffa](https://unsplash.com/@1nimidiffa_)

Fonts are under the SIL Open Font License: Atkinson Hyperlegible Next, Big Shoulders, and [Danfo](https://github.com/Afrotype/danfo), drawn from the lettering on Lagos buses.
