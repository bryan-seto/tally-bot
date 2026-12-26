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

/** One expense per line. Lines that cannot be read are returned, never dropped silently. */
export function parseExpenses(text: string): { parsed: TypedExpense[]; failed: string[] } {
  const parsed: TypedExpense[] = [];
  const failed: string[] = [];
  for (const line of text.split(/\r?\n/).map(value => value.trim()).filter(Boolean)) {
    const expense = parseExpense(line);
    if (expense) parsed.push(expense);
    else failed.push(line);
  }
  return { parsed, failed };
}
