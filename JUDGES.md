# Pada in one minute

**The problem:** a transfer fails, the money leaves anyway, and the bank says “wait”. Nobody knows until when.

**The answer:** an agent that counts the bank's official days, stays quiet until the right one, then hands you the message.

**Prefer to watch?** [The demo video](https://youtu.be/o7As7eY-FpM) is 1 minute 54 seconds, with captions.

No sign-in is needed for any of this.

| Time | Do this | You will see |
|---|---|---|
| 0:00 | Open [the home page](https://pada-cairh.sprites.app) and press **Try it** | ₦5,000 leaves a pretend bank account and never arrives |
| 0:15 | Drag the yellow bus along the bridge | What Pada would do each day if the money stayed away, and the holidays that don't count |
| 0:25 | Press [**Check now**](https://pada-cairh.sprites.app/live#now) | The real Sprite tries four official pages, checks the rules are still there, says so if a site turns it away (the RBI's began to on 1 January), and shows what they decide for the maker's ₦5,000 |
| 0:40 | Read [the diary](https://pada-cairh.sprites.app/live#diary) | What Pada did on its own at 8:00 each morning, and why |
| 0:50 | Press **Try a made-up case** on [the proof page](https://pada-cairh.sprites.app/proof) | Your browser and our server work out the same answer |

## What Hack-mas asked for

| Asked | Pada |
|---|---|
| A personal agent | It keeps one person's case for weeks and acts on the right day, without being asked |
| Runs on a Sprite | Website, memory and morning alarm are all on one Sprite, which sleeps in between |
| At least one connector | Three: AgentMail, Box and Deepgram. No key for them is on the Sprite |
| Built during Hack-mas | The first commit is from 28 December 2026 |

## The partners' work, and where to look

| Partner | Its job in Pada | Code |
|---|---|---|
| **Fly.io Sprites** | Sleeps, wakes at 8:00 in Lagos, remembers every case | [`round.ts`](src/round.ts), [`deploy.sh`](deploy.sh) |
| **AgentMail** (connector) | Sends reminders and reads the bank replies people forward | [`mail.ts`](src/mail.ts), [`mailbox.ts`](src/mailbox.ts) |
| **Box** (connector) | Keeps proof pictures that were locked on the phone, so Box can't open them | [`box.ts`](src/box.ts), [`proof.ts`](src/proof.ts), [`seal.ts`](src/seal.ts) |
| **Deepgram** (connector) | Lets people speak instead of type, and listen instead of read: it writes down what the bank said on a call, and says the answer aloud | [`voice.ts`](src/voice.ts) |
| **WorkOS** AuthKit | Lets only a named keeper confirm an official rule that changed. Users never sign in | [`keeper.ts`](src/keeper.ts) |

## Who decides what

- **Fixed rules decide the day.** No AI. The same case always gets the same answer: [`decide.ts`](src/decide.ts).
- **The person sends the message.** Pada never writes to a bank.
- **If an official page changes, Pada stops** until a person has read it.

## What is real, and what is not

- **Real:** the ₦5,000 case, which ended on 29 December when the bank returned the money on its first working day. Pada had said “wait”, and sent nothing. Also real: the diary, the live check, the emails, the official pages.
- **Pretend, and labelled:** the bank app on the home page and the made-up call you can lock.
- **Not proven:** that Pada makes a bank pay faster. The bank returned the ₦5,000 by itself. Pada's follow-up day was never needed.

## Test it on your own computer

With Node 24 or later:

```bash
git clone https://github.com/Alike001/pada.git
cd pada
npm test
npm run practice
```

Open http://localhost:8080. There is nothing to install and no key to ask for. Emails are printed in your terminal instead of being sent. The [README](README.md#test-it-on-your-own-computer) shows how to move the date forward and see the follow-up arrive.
