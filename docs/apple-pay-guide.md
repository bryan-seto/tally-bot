# Make your iPhone ask about each Apple Pay payment

Pay with Apple Pay, and a few seconds later you get a private question: was that shared? This guide shows how to build it with the Shortcuts app and a small server of your own.

Everything here uses made-up people, Alex and Sam, and the placeholder address `https://bot.example.com/wallet`.

**What has been tested:** this way of sending payments works with real Apple Pay payments on one iPhone, with the live bot. The example server here passes its own tests, but it hasn't been used with an iPhone yet. Setting up a second person's phone and paying with the phone locked haven't been confirmed either. Menu names may differ slightly on your phone.

## How it works

1. You pay, and Wallet shows its usual alert.
2. A shortcut on your iPhone sends the alert's text to your server.
3. The server uses the phone's key to tell who paid, and asks only that person.

Nothing is saved until they answer. [Why the bot asks first](product-decisions.md#11-phone-payments-ask-the-payer-first) explains the choice.

## What you need

- An iPhone with **iOS 27 or later** for each person, with Apple Pay set up and Wallet notifications on
- A server that your phone can reach over **HTTPS** wherever you pay
- A way for that server to message each person privately, such as a Telegram bot

This repo has an [example server](../examples/wallet-server.mjs) for testing. It prints the question in the terminal. It doesn't send messages or save expenses, so you need to add those parts.

## 1. Try the example server

You need Node 22 or later. In this repo, make a different key for each phone:

```bash
(umask 077; printf 'ALEX_KEY=%s\nSAM_KEY=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env)
```

This replaces any `.env` file already there. Git ignores the file, so the keys stay on your computer. Start the server:

```bash
node --env-file=.env examples/wallet-server.mjs
```

In a second terminal, pretend to be Alex's phone:

```bash
(. ./.env; curl -s -H "x-phone-key: $ALEX_KEY" -H 'content-type: application/json' -d "{\"title\":\"Example Card\",\"subtitle\":\"Corner Cafe\",\"body\":\"\$12.50\",\"at\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}" http://127.0.0.1:8787/wallet)
```

You should get `ok asked`, and the first terminal should show:

```text
To Alex only:
🤔 Is this shared?
Corner Cafe · $12.50
Not saved yet
```

The example only accepts connections from your own computer. Before a phone can use it, put it on a host that gives it an HTTPS address. Set the two keys there as secrets, and set `HOST` to `0.0.0.0` if the host needs it. Don't send a real key over plain `http://`, because others on the network could read it.

## 2. Build the shortcut

Do this on each person's iPhone. In **Shortcuts**, create a new shortcut, then:

1. **Add the trigger.** Search for `Notification` and choose **When I receive a notification**, under Automation. Don't choose "Show Notification", which is a different action. Set the app to **Wallet**, switch **Automation** on, and choose to run immediately if it asks.
2. **Add the time.** Add **Format Date**, use **Current Date**, set the format to **ISO 8601** and turn on **Include ISO 8601 Time**.
3. **Send it.** Add **Get Contents of URL** and enter your server's address, such as `https://bot.example.com/wallet`. Then set:
   - **Method:** POST
   - **Headers:** `x-phone-key`, with this person's own key as the value
   - **Request Body:** JSON, with these four Text fields

   | Field | Value | What Wallet puts there |
   |---|---|---|
   | `title` | The notification's **Title** | The card |
   | `subtitle` | The notification's **Subtitle** | The shop |
   | `body` | The notification's **Body** | The amount |
   | `at` | The **Formatted Date** from step 2 | |

4. **Say when something is wrong.** Add **If**: when **Contents of URL** begins with `ok`, do nothing. Under **Otherwise**, add **Show Notification** with the text "Check this payment:" followed by **Contents of URL**.
5. **Let it run when locked.** Tap **ⓘ**, open **Privacy** and turn on **Allow Running When Locked**. People often pay without unlocking the phone first.

## 3. Test it

**Without paying:** tap **▶** in the shortcut and allow what it asks for. There's no Wallet alert to send, so an error is the right result:

| You see | It means |
|---|---|
| `unreadable` | It works. The phone reached the server and the key is right |
| `refused` | The key is wrong. Paste it again |
| Anything else | Check the address, and that the server is running |

**With a real payment:** make one small payment with the phone unlocked, then one with it locked. Each should ask once, and ask only the person who paid. If nothing happens, check that the Wallet trigger is there and switched on.

Repeat both tests on the second phone. The question should go to Sam when Sam pays.

## Keep the keys safe

- **Use a different key for each phone.** The key is how the server knows who paid. With the same key on both, Sam's payments would be recorded as Alex's.
- **Never share a shortcut that has a key in it.** That includes sending the file, sharing an iCloud link and posting a screenshot of the header. Anyone with the key can send in made-up payments.
- **To help the other person, build theirs on their phone.** Give them only their own key, in person or through a password manager.
- **If a key gets out, replace it** on the server and on that phone. The other phone isn't affected.

## What your server must accept

If you write your own, this is what the shortcut sends:

```http
POST /wallet
x-phone-key: <this phone's own key>
content-type: application/json

{
  "title": "Example Card",
  "subtitle": "Corner Cafe",
  "body": "$12.50",
  "at": "2027-01-01T20:00:00+08:00"
}
```

The example answers in plain text. Only replies starting with `ok` keep the phone quiet:

| Reply | Status | When |
|---|---|---|
| `ok asked` | 200 | The person who paid was asked |
| `ok duplicate` | 200 | The same phone sent the same card, shop and amount less than a minute ago |
| `ok ignored` | 200 | The alert isn't a payment |
| `refused` | 401 | The key is missing or wrong |
| `too long` | 413 | The message is over 4 KB |
| `unreadable` | 422 | The shop, amount or time is missing or wrong |
| `not asked` | 503 | The question couldn't be sent |

Your server should also:

- check the key before reading the message, and take the payer from the key, never from the message
- keep keys out of the code and the logs
- ask in private, because the payment may be a gift for the other person
- save nothing until the person answers

## Limits

- It depends on the text of Wallet's alert. If Apple changes that, or the alert doesn't arrive, nobody is asked.
- It sees what Wallet shows, so a later refund or a changed amount isn't corrected.
- `$` doesn't say which country's dollar it is. The example shows the amount exactly as Wallet wrote it.
- Two real payments of the same amount at the same shop within a minute count as one.
- The example forgets everything when it stops.
