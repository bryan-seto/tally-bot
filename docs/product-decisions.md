# Product decisions

**Who it's for:** couples who live together and split their bills. It isn't meant for groups. With only two people, the bot never has to ask who shared an expense, and there is only ever one balance to show.

## 1. Receipts: save, ask or refuse

**Choice:** a receipt saves itself only when its final total is printed, labelled and readable, and its date is recent. If the total or date is in doubt, the bot asks. If key details are missing, it refuses.

| Option | Why not |
|---|---|
| Always ask | Every photo needs extra taps, so typing is faster |
| Always save | A wrong amount changes the balance without anyone noticing |
| **Save when clear, ask when unsure** | Chosen: one step for most receipts, and a check where mistakes are likely |

**Trade-off:** the bot sometimes asks about a receipt it read correctly. One extra tap costs less than a wrong balance.

**Later change:** at first, anything that wasn't a receipt was refused, even a booking page with a clear total. People pay in apps too, so the test is now whether the picture shows one purchase with a clear total. Menus, bank balances, cancelled bookings and transfers to a person are still refused.

A booking page often shows only the day of the visit, which may be weeks away. The expense then counts as today, when it was sent. A plain $ could be several currencies, so the bot asks before treating it as SGD.

**Trade-off:** if the invoice comes on a later day and is sent too, the bot doesn't recognise it as the same expense.

## 2. Explain the doubt

The first review card only said to check the receipt. That left the person to find the problem. The card now names it: no printed total, a covered total, several possible totals, or handwriting. It also says what to do if the amount is wrong.

Dates get the same treatment. A receipt dated more than 60 days ago is more likely a misread year than a real old receipt, so the bot shows the date and asks.

**Trade-off:** a genuinely old receipt needs one extra tap.

## 3. The same photo never counts twice

People resend photos when a chat is slow. The bot remembers each photo it has saved, so resending it adds nothing. It keeps remembering after Undo, so a removed expense can't quietly return.

**Trade-off:** adding an undone receipt again means typing it. The bot says so.

## 4. Ask when it may be the same expense

Two people can each send a photo of the same receipt, or one can type it and the other send the photo. If the amount and date match a saved expense, the bot shows that expense and asks. The choices are "Same, skip" and "Different, save".

| Option | Why not |
|---|---|
| Save both | The balance is wrong until someone notices |
| Skip the second one | Two real purchases can cost the same on the same day |
| Match the shop name too | The same purchase can be named differently, such as "lunch" and the shop's name |
| **Ask when amount and date match** | Chosen: it catches the common cases, and a person decides |

**Trade-off:** two real purchases with the same amount and date need one extra tap.

## 5. Release in two steps

Auto-save first went live switched off, to check that nothing else had changed. It was then switched on and tested with made-up receipts: save, resend, undo. Each test was removed afterwards.

## 6. Don't depend on one AI

If one AI model fails, the bot tries the next. If a model answers "I'm not sure", the bot asks the person instead.

| Option | Why not |
|---|---|
| One model only | When it is down or out of quota, nothing works |
| Keep asking models until one sounds sure | A confident wrong answer would then save itself |
| **Next model on failure, a person on doubt** | Chosen: it keeps working without hiding uncertainty |

Models also get replaced often. Every month the bot tests its models on made-up receipts, including two that should never save without asking. It suggests a newer model only if every answer is right, and never switches by itself.

**Trade-off:** more than one AI company may see a receipt.

## 7. Monthly bills record themselves

A bill that is the same every month is easy to forget, so it is added once and recorded on its day.

| Option | Why not |
|---|---|
| Send a reminder | Someone still has to type it in |
| Skip a bill if the bot was down that day | The balance is wrong, and nobody is told |
| **Record it on its day, or late with the right date** | Chosen: a short outage doesn't lose a bill |

Either person can cancel a bill, and the bot warns once if one can't be recorded.

**Trade-off:** it suits fixed amounts. A bill that changes each month still has to be typed in.

## 8. Typed messages: save, ask or stay quiet

The bot shares a chat with real conversation, so most of the work is telling the two apart.

| Option | Why not |
|---|---|
| Reply to everything | Error messages in the middle of a conversation are annoying |
| Guess from any number | "Meet at gate 5" becomes a $5 expense |
| Let an AI decide | It can be wrong in ways that are hard to predict or test |
| **Fixed rules, and one question when unsure** | Chosen: the same message always gets the same answer |

A question names the expense and offers buttons. Nothing unclear is saved until someone taps. In a list, the clear lines are saved first. Unclear messages are kept for one week, to improve the rules.

The rules were checked against past messages before release: none was saved wrongly.

**Trade-off:** a small number with an unfamiliar word, such as "haircut 12", gets a question, because it could be a price or a time.

## 9. Show the sum, not just the total

After each expense the total changed, and checking it meant scrolling up to the last one. The message now shows the sum, such as "$20.00 − $7.50 = $12.50".

To keep the message short, the buttons for changing the split and payer were replaced by a single Edit button. This demo leaves Edit out.

**Trade-off:** changing a split takes more steps than before.

## 10. Show what each person has spent, not only who owes whom

"Sam owes Alex $12.50" says nothing about how much either of them is spending. Four versions of the message were mocked up and compared before anything was built.

| Option | Shows |
|---|---|
| Each person's part of this expense | What this one cost me |
| What each person has paid at the shop | Who has been paying |
| Each person's own share this month | How much I have spent so far |
| **This expense and the month together** | Chosen: "Alex $27.50 (+$7.50)" answers both on one line |

It counts each person's own share, because paying the bill for two people isn't the same as spending it all. An older receipt counts in its own month. If the month can't be worked out, the live bot still confirms the expense and leaves these lines out.

**Trade-off:** the message is three lines longer.

The same shares feed a summary sent on the 1st of each month. The first version listed every category with each person's part. It was accurate and nobody read it: it looked like a report, and the biggest category was Other.

Two things changed. The category of a typed expense now comes from what the same name was saved as last time, then from a list of known shops and whole words, and only then from one short question to an AI model. And the summary now names things: two opening sentences, each category with the shops behind it ("Travel · $470.00" then "Ferry $300.00 · Harbour Hotel $100.00"), the three biggest buys and the most visited places. On 1 January the same is sent for the whole year.

| Option | Result |
|---|---|
| Let an AI model write the whole summary | Reads well, but it can state an amount that is wrong |
| Fixed text only | Always right, reads like a form |
| **The bot works out every amount; an AI model words two sentences** | Chosen: if those sentences contain any number the bot didn't give it, they are replaced by a plain one |

If the spending can't be read, the live bot sends nothing, because a wrong summary is worse than a missing one.

**Trade-off:** each person's part of every category is gone from the message. The totals per person stay. The summary isn't in this demo or the sample code.

## 11. Phone payments: ask the payer first

The first version saved every phone wallet payment as shared. It worked, but personal purchases also landed in the shared chat: a gift for the other person would have announced itself.

| Option | Why not |
|---|---|
| Save all, undo the personal ones | The other person has already seen it |
| Guess from the shop | The same shop sells the couple's groceries and a surprise |
| **Ask only the person who paid** | Chosen: private by default, and one tap either way |

Several waiting payments share one list, three at a time, with one button for all of them. There is one reminder in the evening. After a week without an answer, the payment is forgotten.

**Trade-off:** every payment needs one tap, and a shared one that nobody answers is never recorded.

This isn't in the demo or the sample code.

## 12. Categories: guess first, then ask

Most shops are easy: the bot has seen them before, or a rule knows them. The rest went to an AI model. On a small check it was right about half the time, and it never said when it wasn't sure.

| Option | Why not |
|---|---|
| Let the AI decide quietly | Wrong too often on shops the rules don't know, and nobody notices |
| Ask before saving | The expense waits for a detail that doesn't change who owes what |
| **Save the guess, ask in the same message** | Chosen: nothing waits, and one tap fixes it |

- A guess that nobody confirmed teaches the bot nothing. Only an answer does, so one wrong guess can't spread to the next visit.
- A marketplace sells everything, so its name alone is asked about every time.
- On a photo of an order, the items can decide instead of the shop's name. If they don't agree, the bot asks.
- On a trip, a ride is travel, but the same ride next week isn't. So a trip is switched on for a set number of days, ends by itself, and teaches nothing.

**Trade-off:** a new shop brings one more question, and a question nobody answers leaves the guess in place.

This isn't in the demo or the sample code.

## 13. What testing changed

| Seen in testing | Change |
|---|---|
| Receipt replies looked different from typed ones | Both now use the same card |
| No sign that the bot was working on a photo | A "Reading your receipt" message, which turns into the result |
| Expenses named after an item bought | Named after the shop instead |
| Normal chat with a number in it got an error reply | The bot stays quiet when a message is clearly chat |
| A list ending with its own total could be counted twice | A total that matches the list is left out, and one that doesn't is asked about |
| A handwritten total could be missed | Any handwritten amount now means asking first |

## Known gaps

- A booking and its later invoice can both be saved, because the duplicate check compares the amount and date.
- Only the message you tap is updated. An older message about the same expense can still show the previous amount.
- The duplicate question is only for photos. Typing an expense that is already saved adds it again.
- Receipts in other currencies are refused. You type the SGD amount instead.
- Receipts are sent one photo at a time. Albums are refused.
