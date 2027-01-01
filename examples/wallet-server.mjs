// A small example of the server an iPhone shortcut can send Apple Pay alerts to.
// It asks by printing to the terminal. It saves nothing and sends nothing anywhere else.
// The guide is in docs/apple-pay-guide.md.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 4096;
const MAX_TEXT = 200;
const REPEAT_MS = 60_000;
const OLDEST_MS = 7 * 24 * 60 * 60_000;
const AHEAD_MS = 5 * 60_000;

const AMOUNT = /^(?:[A-Z]{3}|[A-Z]{0,3}\p{Sc})?\s?\d[\d.,]*\s?(?:[A-Z]{3}|\p{Sc})?$/u;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

const hash = text => createHash('sha256').update(text).digest();
const clean = text => (typeof text === 'string' ? text.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim() : '');

/** Each phone has its own key, so the key says who paid. Nothing in the message can change that. */
export function checkKeys(keys) {
  const all = Object.entries(keys);
  for (const [name, key] of all) {
    if (!key || key.length < 32) throw new Error(`${name} needs a key of at least 32 characters.`);
  }
  if (new Set(all.map(([, key]) => key)).size !== all.length) throw new Error('Each phone needs a different key.');
  return all.map(([name, key]) => ({ name, hash: hash(key) }));
}

/** Wallet puts the card in the title, the shop in the subtitle and the amount in the body. */
export function readAlert(alert, now = new Date()) {
  if (!alert || typeof alert !== 'object') return 'unreadable';
  const [card, shop, amount] = [clean(alert.title), clean(alert.subtitle), clean(alert.body)];
  if ([card, shop, amount].some(text => text.length > MAX_TEXT)) return 'unreadable';
  if (typeof alert.at !== 'string' || !ISO_TIME.test(alert.at)) return 'unreadable';
  const at = new Date(alert.at);
  const age = now.getTime() - at.getTime();
  if (!(age <= OLDEST_MS && age >= -AHEAD_MS)) return 'unreadable';
  if (!amount) return 'unreadable';
  // Wallet also sends alerts that aren't payments.
  if (!AMOUNT.test(amount)) return 'ok ignored';
  if (!shop) return 'unreadable';
  return { card, shop, amount, at };
}

/**
 * `keys` is { name: key }. `ask(name, payment)` must reach only the person who paid.
 * Replies starting with "ok" need nothing from the phone. Anything else should show a notification.
 */
export function createWalletServer({ keys, ask, now = () => new Date() }) {
  const phones = checkKeys(keys);
  const recent = new Map();

  async function handle(req) {
    if (req.url !== '/wallet') return [404, 'not found'];
    if (req.method !== 'POST') return [405, 'use POST'];

    // The key is checked before anything in the message is read.
    const sent = hash(String(req.headers['x-phone-key'] ?? ''));
    const phone = phones.find(p => timingSafeEqual(p.hash, sent));
    if (!phone) return [401, 'refused'];

    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BYTES) return [413, 'too long'];
      chunks.push(chunk);
    }
    let alert;
    try { alert = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return [422, 'unreadable']; }

    const payment = readAlert(alert, now());
    if (payment === 'unreadable') return [422, payment];
    if (payment === 'ok ignored') return [200, payment];

    const time = now().getTime();
    for (const [id, seen] of recent) if (time - seen >= REPEAT_MS) recent.delete(id);
    const id = JSON.stringify([phone.name, payment.card, payment.shop, payment.amount]);
    if (recent.has(id)) return [200, 'ok duplicate'];
    recent.set(id, time);
    try {
      await ask(phone.name, payment);
    } catch {
      recent.delete(id); // Nobody was asked, so let the phone try again.
      return [503, 'not asked'];
    }
    return [200, 'ok asked'];
  }

  return createServer(async (req, res) => {
    let status = 400;
    let text = 'unreadable';
    try { [status, text] = await handle(req); } catch { /* The phone hung up, or sent something broken. */ }
    res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...(status === 413 && { connection: 'close' }) });
    res.end(text);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ALEX_KEY, SAM_KEY, HOST = '127.0.0.1', PORT = '8787' } = process.env;
  try {
    createWalletServer({
      keys: { Alex: ALEX_KEY, Sam: SAM_KEY },
      // Replace this with a private message to the person who paid.
      ask: (name, { shop, amount }) => console.log(`\nTo ${name} only:\n🤔 Is this shared?\n${shop} · ${amount}\nNot saved yet`),
    })
      .on('error', error => { console.error(error.message); process.exitCode = 1; })
      .listen(Number(PORT), HOST, () => console.log(`Waiting for payments at http://${HOST}:${PORT}/wallet`));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
