/** Decides what to do with a receipt or payment screen after an image model has read it. */
export type Doubt = 'no_currency' | 'no_total_label' | 'cut_off' | 'several_totals' | 'handwritten' | 'unclear';

export interface ReceiptReading {
  /** A payment screen is a booking, order, bill or payment to a business, shown in an app, web page or message. */
  kind: 'receipt' | 'payment_screen' | 'other';
  /** False when part of the receipt cannot be read. */
  complete: boolean;
  purchases: Array<{
    description: string;
    amountCents: number | null;
    currency: string;
    /** YYYY-MM-DD, or an empty string when no payment date is shown. */
    date: string;
    category: string;
    /** True only when this exact amount is printed and labelled as the final total. */
    isPrintedFinalTotal: boolean;
    doubt?: Doubt;
  }>;
}

type Purchase = ReceiptReading['purchases'][number];

export interface ReceiptExpense {
  description: string;
  amountCents: number;
  date: string;
  category: string;
}

export type Refusal = 'not_receipt' | 'several_receipts' | 'foreign' | 'incomplete' | 'missing_details';

export type Decision =
  | { action: 'save'; expense: ReceiptExpense }
  | { action: 'ask'; expense: ReceiptExpense; doubt?: Doubt; oldDate: boolean }
  | { action: 'refuse'; reason: Refusal };

const OLD_AFTER_DAYS = 60;

/** An old date is usually a misread year, so the person is asked before it is saved. Dates are YYYY-MM-DD. */
export function isOldDate(date: string, today: string): boolean {
  return (Date.parse(today) - Date.parse(date)) / 86_400_000 > OLD_AFTER_DAYS;
}

/**
 * A payment screen often shows no payment date, or only the day of a later visit, so it then counts as today.
 * A plain $ is taken as SGD, but the person is asked first.
 */
function fillScreen(purchase: Purchase, today: string): Purchase {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(purchase.date) && purchase.date <= today ? purchase.date : today;
  return purchase.currency ? { ...purchase, date } : { ...purchase, date, currency: 'SGD', doubt: 'no_currency' };
}

/**
 * Save only what is clear, ask when the total or date is in doubt, refuse the rest.
 * A wrong expense that saves itself is worse than one extra tap.
 */
export function decide(reading: ReceiptReading, today: string): Decision {
  if (reading.kind === 'other') return { action: 'refuse', reason: 'not_receipt' };
  if (reading.purchases.length > 1) return { action: 'refuse', reason: 'several_receipts' };
  const found = reading.purchases[0];
  if (!reading.complete || !found) return { action: 'refuse', reason: 'incomplete' };
  const purchase = reading.kind === 'payment_screen' ? fillScreen(found, today) : found;
  if (purchase.currency && purchase.currency !== 'SGD') return { action: 'refuse', reason: 'foreign' };
  const { description, amountCents, date, category } = purchase;
  if (!purchase.currency || amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !description.trim()) {
    return { action: 'refuse', reason: 'missing_details' };
  }
  const expense = { description, amountCents, date, category };
  const doubt = purchase.doubt ?? (purchase.isPrintedFinalTotal ? undefined : 'unclear');
  const oldDate = isOldDate(date, today);
  return doubt || oldDate ? { action: 'ask', expense, doubt, oldDate } : { action: 'save', expense };
}
