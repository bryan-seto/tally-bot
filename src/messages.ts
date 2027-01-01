import type { Expense, Spending } from './ledger';
import type { TypedExpense } from './parser';
import type { Doubt, ReceiptExpense, Refusal } from './receipt';

export const READING = '👀 Reading your receipt...';
export const TYPED_HELP = '🤔 I need an amount and what it was for, e.g. 12.50 lunch. Nothing saved.';
export const CANCELLED = '❌ Cancelled. Nothing saved.';
export const UNDONE_BEFORE =
  "This receipt was saved before and then undone, so it won't be saved again.\nTo add it, type it in, e.g. 12.50 lunch.";

const TYPE_IT = 'Send a clearer photo, or type it in, e.g. 12.50 lunch.';

const DOUBTS: Record<Doubt, string> = {
  no_currency: "it doesn't say which currency, so I took it as SGD.",
  no_total_label: "I can't see a printed final total, so this may be a subtotal.",
  cut_off: 'the total is cut off or covered.',
  several_totals: 'more than one amount could be the final total.',
  handwritten: "there's a handwritten tip or amount.",
  unclear: "I can't tell for sure that it's the final total.",
};

const REFUSALS: Record<Refusal, string> = {
  not_receipt: `❌ I can't find a purchase with a total in this photo. Nothing saved.\n${TYPE_IT}`,
  several_receipts: '❌ I can see more than one receipt. Nothing saved.\nSend one photo for each receipt.',
  foreign: "❌ This receipt isn't in SGD. Nothing saved.\nType in the SGD amount you were charged, e.g. 12.50 lunch.",
  incomplete: `❌ Part of this receipt is cut off or blurry. Nothing saved.\n${TYPE_IT}`,
  missing_details: `❌ I couldn't read the amount, currency, date or shop. Nothing saved.\n${TYPE_IT}`,
};

export const money = (cents: number): string => `SGD ${(cents / 100).toFixed(2)}`;
const short = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function day(date: string): string {
  return new Intl.DateTimeFormat('en-SG', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(`${date}T00:00:00Z`));
}

export function balanceLine(cents: number): string {
  if (cents === 0) return '🎉 All settled!';
  return cents > 0 ? `💰 Sam owes Alex ${short(cents)} in total` : `💰 Alex owes Sam ${short(-cents)} in total`;
}

/** Whose cost it is, Alex first: "50/50", or "100% Sam" when one person bears all of it. */
export function splitLabel(alexPercent: number): string {
  if (alexPercent === 0) return '100% Sam';
  if (alexPercent === 100) return '100% Alex';
  return `${alexPercent}/${100 - alexPercent}`;
}

const EMOJI: Record<string, string> = {
  Food: '🍜', Groceries: '🛒', Transport: '🚕', Shopping: '🛍️', Bills: '💡', Entertainment: '🎬', Medical: '💊', Travel: '✈️',
};
const title = (e: Pick<TypedExpense, 'amountCents' | 'category' | 'description'>): string =>
  `${EMOJI[e.category] ?? '📦'} ${e.description} · ${short(e.amountCents)}`;

/** Shows how this expense led to the new total, e.g. "$20.00 − $7.50 = $12.50". */
export function sumLine(expense: Expense, balanceCents: number): string | null {
  const added = expense.paidBy === 'Alex' ? expense.samShareCents : -expense.alexShareCents;
  if (added === 0) return null;
  const before = balanceCents - added;
  // Read from the side of whoever is owed now, so the result is never negative.
  const side = Math.sign(balanceCents || before) || 1;
  const [first, second] = before * side >= 0 ? [before * side, added * side] : [added * side, before * side];
  return `${short(first)} ${second < 0 ? '−' : '+'} ${short(Math.abs(second))} = ${short(Math.abs(balanceCents))}`;
}

/** What each person has spent in the expense's own month, and how much of it was just added. */
export function monthLines(expenses: Expense[], month: Spending, todayDate = today()): string[] {
  const { date } = expenses[0];
  const name = new Intl.DateTimeFormat('en-SG', {
    timeZone: 'UTC', month: 'long', ...(date.slice(0, 4) === todayDate.slice(0, 4) ? {} : { year: 'numeric' }),
  }).format(new Date(`${date}T00:00:00Z`));
  const added = (key: 'alexShareCents' | 'samShareCents'): string => short(expenses.reduce((sum, e) => sum + e[key], 0));
  return [
    `🗓️ Spent in ${name}`,
    `Alex ${short(month.alexCents)} (+${added('alexShareCents')})`,
    `Sam ${short(month.samCents)} (+${added('samShareCents')})`,
    '',
  ];
}

/** Typed expenses and receipts share this card. The date appears only when it is not today. */
export function savedCard(expense: Expense, balanceCents: number, month: Spending, todayDate = today(), heading = '✅ Saved'): string {
  const owed = expense.paidBy === 'Alex' ? expense.samShareCents : expense.alexShareCents;
  const other = expense.paidBy === 'Alex' ? 'Sam' : 'Alex';
  const sum = sumLine(expense, balanceCents);
  return [
    heading,
    title(expense),
    ...(expense.date === todayDate ? [] : [`📅 ${day(expense.date)}`]),
    `${expense.paidBy} paid · ⚖️ ${splitLabel(expense.alexPercent)} → ${owed > 0 ? `${other} owes ${short(owed)}` : 'nothing owed'}`,
    '',
    ...monthLines([expense], month, todayDate),
    balanceLine(balanceCents),
    ...(sum ? [sum] : []),
  ].join('\n');
}

/** Several expenses from one message share one card. They all have the same date. */
export const savedList = (expenses: Expense[], balanceCents: number, month: Spending): string =>
  [`✅ Saved ${expenses.length}`, ...expenses.map(title), '', ...monthLines(expenses, month), balanceLine(balanceCents)].join('\n');

export const undoneCard = (expenses: Expense[], balanceCents: number): string =>
  [`🗑️ Removed${expenses.length > 1 ? ` ${expenses.length}` : ''}`, ...expenses.map(title), '', balanceLine(balanceCents)].join('\n');

/** One short question that names the expense it is about. */
export function question(about: 'payer' | 'amount' | 'expense', expense: TypedExpense): string {
  const ask = { payer: 'Who paid?', amount: `Is that ${short(expense.amountCents)}?`, expense: `Is this an expense of ${short(expense.amountCents)}?` }[about];
  return `🤔 ${ask}\n${title(expense)}\nNot saved yet`;
}

export const changeCard = (expense: Expense, toCents: number): string =>
  `🤔 Change your last expense?\n${EMOJI[expense.category] ?? '📦'} ${expense.description}\n${short(expense.amountCents)} ➡️ ${short(toCents)}\nNot changed yet`;

export const NOTHING_SAVED = '👌 Okay, skipped\nNothing saved.';
export const NOT_CHANGED = '👌 Okay, nothing changed.';
export const NOTHING_TO_CHANGE = "🤔 I can't find an expense of yours to change.";

const oldDateLine = (date: string): string => `❓ The date looks old: ${day(date)}. Is it right?`;

/** Says exactly what is in doubt, so the person knows what to check. */
export function askCard(expense: ReceiptExpense, paidBy: string, doubt?: Doubt, oldDate = false): string {
  return [
    '🤔 Please check this receipt. Nothing saved yet.',
    ...(doubt ? [`❓ Not sure about the amount: ${DOUBTS[doubt]}`] : []),
    ...(oldDate ? [oldDateLine(expense.date)] : []),
    '',
    expense.description,
    `Amount: ${money(expense.amountCents)}`,
    `Date: ${day(expense.date)}`,
    `Paid by: ${paidBy}`,
    '',
    'If it matches the receipt, tap Confirm.',
    `If not, tap Cancel and type it in, e.g. 12.50 lunch.${oldDate ? " It will be saved with today's date." : ''}`,
  ].join('\n');
}

/** Shows the earlier expense, so the person can compare the two before choosing. */
export function duplicateCard(match: Expense, doubt?: Doubt, oldDate = false): string {
  return [
    '🤔 This may already be saved. Nothing added yet.',
    `/${match.id} ${match.description}, ${money(match.amountCents)}, ${day(match.date)}, paid by ${match.paidBy}`,
    ...(doubt ? [`❓ Also not sure about the amount: ${DOUBTS[doubt]}`] : []),
    ...(oldDate ? [oldDateLine(match.date)] : []),
    'Is this the same one?',
  ].join('\n');
}

export const refusal = (reason: Refusal): string => REFUSALS[reason];
export const skipped = (id: number): string => `👍 Skipped. Already saved as /${id}, so nothing was added.`;
export const alreadySaved = (id: number): string => `Already saved as /${id}. Nothing was added.`;
