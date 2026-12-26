import type { Person } from './ledger';

/** Reads short typed expenses such as "12.50 lunch" without calling an AI model. */
export interface TypedExpense {
  amountCents: number;
  description: string;
  category: string;
}

const KEYWORDS: Record<string, string[]> = {
  Food: ['coffee', 'tea', 'breakfast', 'lunch', 'dinner', 'food', 'restaurant', 'cafe', 'noodles', 'pizza', 'sushi'],
  Groceries: ['grocery', 'groceries', 'supermarket'],
  Transport: ['taxi', 'bus', 'mrt', 'train', 'petrol', 'parking'],
  Shopping: ['shopping', 'clothes', 'shoes', 'books'],
  Bills: ['bill', 'bills', 'electricity', 'water', 'internet', 'phone', 'utilities'],
  Entertainment: ['movie', 'cinema', 'concert', 'games'],
  Medical: ['medicine', 'pharmacy', 'doctor', 'clinic'],
  Travel: ['hotel', 'flight', 'travel'],
};

export function inferCategory(description: string): string {
  const words = description.toLowerCase().split(/[^a-z]+/);
  return Object.keys(KEYWORDS).find(category => KEYWORDS[category].some(word => words.includes(word))) ?? 'Other';
}

/** Accepts 12, 12.5, 12.50 and 1,250.00. Returns null for anything else, including zero. */
export function parseCents(text: string): number | null {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text.replace(/,/g, '')) * 100);
  return cents > 0 && cents <= 100_000_000 ? cents : null;
}

const MONEY = String.raw`(?:S\$|\$|SGD\s*)?([\d.,]+)`;
const AMOUNT_FIRST = new RegExp(`^${MONEY}\\s+(.+)$`, 'i');
const AMOUNT_LAST = new RegExp(`^(.+?)\\s+${MONEY}$`, 'i');

export function parseExpense(text: string): TypedExpense | null {
  const line = text.trim();
  const first = AMOUNT_FIRST.exec(line);
  const last = AMOUNT_LAST.exec(line);
  const [amount, description] = first ? [first[1], first[2]] : last ? [last[2], last[1]] : ['', ''];
  const amountCents = parseCents(amount);
  // A description needs a letter, so "5 10" is refused instead of guessed.
  if (amountCents === null || !/\p{L}/u.test(description)) return null;
  return { amountCents, description: description.trim(), category: inferCategory(description) };
}

export type Line =
  | { kind: 'save'; expense: TypedExpense; paidBy?: Person }
  /** Nothing is saved until someone taps an answer. */
  | { kind: 'ask'; about: 'payer' | 'amount' | 'expense'; expense: TypedExpense; paidBy?: Person }
  | { kind: 'change'; amountCents: number }
  | { kind: 'unreadable' }
  | { kind: 'chat' };

const PEOPLE: Record<string, Person> = { alex: 'Alex', sam: 'Sam' };
const CHANGE = new RegExp(`^chang(?:e)?\\s+(?:it\\s+)?to\\s+${MONEY}$`, 'i');
const PLANS = /\b(?:meet|gate|see you|call me|on my way)\b/i;
/** A letter o typed for a zero, as in "1.5o". */
const TYPO = /^\d[\d.]*o[\do]*(?=\s)/i;

/** Decides what one typed line is: save it, ask one question, or leave it alone because it is chat. */
export function readLine(raw: string): Line {
  const text = raw.trim();
  if (!/\d/.test(text)) return { kind: 'chat' };
  const change = CHANGE.exec(text);
  if (change) {
    const amountCents = parseCents(change[1]);
    return amountCents === null ? { kind: 'unreadable' } : { kind: 'change', amountCents };
  }
  const exact = /\d\.\d|\$/.test(text);
  if (!/\p{L}/u.test(text) || (!exact && (text.endsWith('?') || PLANS.test(text)))) return { kind: 'chat' };

  const [, body, name] = /^(.*\S)\s+paid\s+by\s+(\S+)$/i.exec(text) ?? [text, text, undefined];
  const paidBy = name && PEOPLE[name.toLowerCase()];
  const typo = TYPO.exec(body);
  const expense = parseExpense(typo ? typo[0].replace(/o/gi, '0') + body.slice(typo[0].length) : body);
  if (!expense) return { kind: 'unreadable' };
  // A name that is almost right is asked about, never guessed.
  if (name && !paidBy) return { kind: 'ask', about: 'payer', expense };
  const known = { expense, ...(paidBy ? { paidBy } : {}) };
  if (typo) return { kind: 'ask', about: 'amount', ...known };
  // "haircut 12" could be $12 or 12 o'clock.
  if (expense.category === 'Other' && /\s\d{1,2}$/.test(body) && expense.amountCents <= 1200) return { kind: 'ask', about: 'expense', ...known };
  return { kind: 'save', ...known };
}

/** One result per line, so clear lines can be saved while an unclear one waits for an answer. */
export function readMessage(text: string): Array<{ text: string; line: Line }> {
  return text.split(/\r?\n/).map(value => value.trim()).filter(Boolean).map(value => ({ text: value, line: readLine(value) }));
}
