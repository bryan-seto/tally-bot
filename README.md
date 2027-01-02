# Tally Bot

**A Telegram bot for couples who live together and split their bills. Type `12.50 lunch` or send a receipt photo, and it works out who owes whom.**

**[Try the demo](https://bryan-seto.github.io/tally-bot/demo/)**

![The bot saves a lunch, shows what each person has spent this month and the new total, stays quiet when asked about dinner at 7, and asks who paid when a name is misspelt](docs/images/demo.png)

This repo is a public showcase: the product thinking, a demo to try, and a small, cleaned-up version of the core rules. The live bot is in a private repo because it handles real expenses. Everything here uses made-up people and data.

## What's new

- **2 January 2027:** When the bot doesn't know a shop, it now saves its best guess for the category and asks in the same message. One tap answers, and it remembers the shop. Photos can now be sorted by what was bought, not only by the shop's name, and `/trip` counts food, rides and shopping as travel until the trip ends.
- **1 January 2027:** The monthly summary now reads like a short note, not a report. It opens with two plain sentences on where the money went, then lists each category with the shops behind it, the three biggest buys and the places you went most. On 1 January it also sends a review of the whole year. The bot now remembers what a shop was saved as last time, so far fewer expenses end up under Other.
- **1 January 2027:** You can now send a screenshot of a booking, order or payment, not just a receipt. If it shows one clear total, the bot saves it. If it shows no payment date, or only the day of a later visit, the expense counts as today.
- **1 January 2027:** There's now a [guide](docs/apple-pay-guide.md) to making your own iPhone ask about each Apple Pay payment, with a small example server to try it with.
- **1 January 2027:** When the bot privately asks whether a phone payment was shared, you can now pick how: the usual split, or the other person covers all of it. Each choice shows what they would owe. If you tap the wrong one, Change corrects the same expense, so nothing is counted twice.
- **27 December 2026:** Paying with your phone's wallet can now start an expense by itself. The bot privately asks whoever paid if it was shared, and one tap answers. Nothing is saved or shown to the other person unless you say it was.
- **27 December 2026:** On the 1st of every month, the bot now sends a summary of the month before: what each person spent, how that compares with the month before it, and the categories it went on.
- **26 December 2026:** Every saved expense now also shows what each person has spent this month, and how much this expense added. It counts each person's own share, whoever paid.
- **26 December 2026:** The bot now knows when to stay quiet. A clear expense saves straight away with one short message that shows how the total was worked out. If something is unclear, such as a misspelt name, it asks one question before saving. Chat like "Dinner at 7?" gets no reply, and "change to 14" offers to fix your last expense.
- **26 December 2026:** Each saved expense now has buttons to change the split or who paid, and a tap updates the same message. The message is shorter and includes the new total, so the bot no longer sends a second one with the balance.
- **26 December 2026:** Bills that repeat every month can now be added once, in the chat, and the bot records them on the day you choose. It also asks before saving a receipt with an old date, which is usually a misread year, and stays quiet when a message is just chat that happens to have a number in it.
- **26 December 2026:** If one AI model is down or out of quota, the bot now moves to the next one, so receipts still get read. It also tests its AI models every month and suggests newer ones, but a person decides whether to switch.
- **26 December 2026:** Typing several expenses in one message now works the way people write lists. Dates such as `12/12` stay in the description, bullet points are fine, and if one line is unclear the bot says which one.
- **26 December 2026:** The bot now asks before saving a receipt that may already be saved, such as when both people send a photo of the same one.
- **December 2026:** Clear receipts now save themselves, with Undo. If the bot isn't sure, it tells you why and asks first.

## The problem

My wife and I split expenses often, but we kept forgetting to record them until days later. We tried Splitwise, but found it hard to record expenses there too.

So I built a bot for the chat we already use. Most expenses take one message: type `12.50 lunch`, or send a photo of the receipt.

It's only for the two of you. It isn't meant for groups, such as friends on a trip or a shared house.

## How it works

| You send | The bot does |
|---|---|
| `12.50 lunch` | Saves it, splits it, and shows what each person has spent this month and the new total |
| `18.50 maple loft`, a shop it doesn't know | Saves it with a guessed category, asks what it was for, and remembers the answer |
| `/trip` | Counts food, rides and shopping as travel for the days you choose |
| `8 taxi paid by Samm` | Asks who paid, and saves nothing until you tap |
| `Dinner at 7?` | Nothing. It's chat |
| `change to 14` | Offers to change your last expense, and names it |
| Several expenses, one unclear | Saves the clear ones and asks about the other |
| A clear receipt photo | Saves it and offers **Undo** |
| A booking, order or payment screenshot with a clear total | Saves it like a receipt, under today if no payment date is shown |
| A menu, bank balance or transfer to a person | Saves nothing |
| A receipt with an uncertain total | Says what it isn't sure about, and waits for **Confirm** |
| A receipt dated more than 60 days ago | Asks if the date is right |
| A monthly bill, added once | Records it on its day every month |
| A phone wallet payment | Asks only the person who paid: the usual split, all of it for the other person, or **Not shared**. Saves nothing until they tap |
| Nothing, on the 1st of the month | Sends last month's summary: two sentences on where the money went, each person's spending against the month before, each category with its main shops, and the biggest buys |
| Nothing, on 1 January | Sends a review of the year: each person's spending, every category's share, the biggest months and buys, and the most visited shops |
| An unreadable receipt | Saves nothing, and says what to do next |
| The same photo twice | Recognises it and adds nothing |
| A receipt that matches a saved expense | Shows the earlier one and asks if it's the same |

## Product decisions

1. **Save when clear, ask when unsure.** Asking every time makes a photo slower than typing. Never asking puts wrong amounts in the balance.
2. **Say what is uncertain.** "Please check" isn't enough. "There's a handwritten tip or amount" tells you where to look.
3. **Stay out of the way.** The bot lives in a chat people use to talk. It only speaks up when a message looks like an expense.
4. **Make mistakes cheap.** Auto-save is only acceptable because Undo is one tap away.
5. **One look for every expense.** Receipts first had their own message style. Using it showed that the difference was distracting, so both now share one card.

The trade-offs, what changed after real use, and known gaps are in [Product decisions](docs/product-decisions.md).

## Try it

[Open the demo](https://bryan-seto.github.io/tally-bot/demo/) in your browser. There's nothing to install. Receipt readings in the demo are pre-written, so no AI model is called.

To run the tests (Node 22 or later):

```bash
npm install
npm test
```

## What's in the code

| File | What it does |
|---|---|
| [`src/parser.ts`](src/parser.ts) | Reads typed messages, and decides whether to save, ask or stay quiet |
| [`src/receipt.ts`](src/receipt.ts) | Decides whether to save, ask or refuse |
| [`src/ledger.ts`](src/ledger.ts) | Splits to the exact cent, tracks the balance, handles changes, Undo and repeat photos, and finds possible duplicates |
| [`src/messages.ts`](src/messages.ts) | Every message the bot sends |

The live bot uses TypeScript, Telegram, PostgreSQL and several AI models that back each other up. Its hosting, database and AI connection aren't included here.

There's also an [example server](examples/wallet-server.mjs) for the [Apple Pay guide](docs/apple-pay-guide.md). It isn't part of the live bot.

## My role

I'm a product manager, and I vibe coded this with AI. I decided what to build, set the requirements, made the product decisions and tested it in real use. AI tools wrote most of the code.

[LinkedIn](https://www.linkedin.com/in/bryansetozhanyuan/)
