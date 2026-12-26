import type { Expense } from './ledger';
import type { Doubt, ReceiptExpense, Refusal } from './receipt';

export const READING = '👀 Reading your receipt...';
export const TYPED_HELP = '🤔 I need an amount and what it was for, e.g. 12.50 lunch. Nothing saved.';
export const CANCELLED = '❌ Cancelled. Nothing saved.';
export const UNDONE_BEFORE =
  "This receipt was saved before and then undone, so it won't be saved again.\nTo add it, type it in, e.g. 12.50 lunch.";

const TYPE_IT = 'Send a clearer photo, or type it in, e.g. 12.50 lunch.';

const DOUBTS: Record<Doubt, string> = {
  no_total_label: "I can't see a printed final total, so this may be a subtotal.",
  cut_off: 'the total is cut off or covered.',
  several_totals: 'more than one amount could be the final total.',
  handwritten: "there's a handwritten tip or amount.",
  unclear: "I can't tell for sure that it's the final total.",
};

const REFUSALS: Record<Refusal, string> = {
  not_receipt: `❌ This doesn't look like a receipt. Nothing saved.\n${TYPE_IT}`,
  several_receipts: '❌ I can see more than one receipt. Nothing saved.\nSend one photo for each receipt.',
  foreign: "❌ This receipt isn't in SGD. Nothing saved.\nType in the SGD amount you were charged, e.g. 12.50 lunch.",
  incomplete: `❌ Part of this receipt is cut off or blurry. Nothing saved.\n${TYPE_IT}`,
  missing_details: `❌ I couldn't read the amount, currency, date or shop. Nothing saved.\n${TYPE_IT}`,
};

export const money = (cents: number): string => `SGD ${(cents / 100).toFixed(2)}`;

export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function day(date: string): string {
  return new Intl.DateTimeFormat('en-SG', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(`${date}T00:00:00Z`));
}

export function balanceLine(cents: number): string {
  if (cents === 0) return 'Overall balance: all even.';
  return cents > 0 ? `Overall balance: Sam owes Alex ${money(cents)}.` : `Overall balance: Alex owes Sam ${money(-cents)}.`;
}

/** Whose cost it is, Alex first: "50/50", or "100% Sam" when one person bears all of it. */
export function splitLabel(alexPercent: number): string {
  if (alexPercent === 0) return '100% Sam';
  if (alexPercent === 100) return '100% Alex';
  return `${alexPercent}/${100 - alexPercent}`;
}

/** Typed expenses and receipts share this card. The date appears only when it is not today. */
export function savedCard(expense: Expense, balanceCents: number, todayDate = today()): string {
  const owed = expense.paidBy === 'Alex' ? expense.samShareCents : expense.alexShareCents;
  const other = expense.paidBy === 'Alex' ? 'Sam' : 'Alex';
  return [
    `✅ ${expense.description} · ${money(expense.amountCents)}`,
    ...(expense.date === todayDate ? [] : [`📅 ${day(expense.date)}`]),
    `💳 ${expense.paidBy} paid`,
    `⚖️ ${splitLabel(expense.alexPercent)} → ${owed > 0 ? `${other} owes ${money(owed)}` : 'nothing owed'}`,
    '',
    `💰 ${balanceLine(balanceCents)}`,
    `/${expense.id}`,
  ].join('\n');
}

export const undoneCard = (description: string, balanceCents: number): string =>
  `❌ Cancelled: ${description}\nNothing recorded\n\n💰 ${balanceLine(balanceCents)}`;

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
