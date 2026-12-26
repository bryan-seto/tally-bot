/** Decides what to do with a receipt after an image model has read it. */
export type Doubt = 'no_total_label' | 'cut_off' | 'several_totals' | 'handwritten' | 'unclear';

export interface ReceiptReading {
  isReceipt: boolean;
  /** False when part of the receipt cannot be read. */
  complete: boolean;
  purchases: Array<{
    description: string;
    amountCents: number | null;
    currency: string;
    /** YYYY-MM-DD, or an empty string when no date is printed. */
    date: string;
    category: string;
    /** True only when this exact amount is printed and labelled as the final total. */
    isPrintedFinalTotal: boolean;
    doubt?: Doubt;
  }>;
}

export interface ReceiptExpense {
  description: string;
  amountCents: number;
  date: string;
  category: string;
}

export type Refusal = 'not_receipt' | 'several_receipts' | 'foreign' | 'incomplete' | 'missing_details';

export type Decision =
  | { action: 'save'; expense: ReceiptExpense }
  | { action: 'ask'; expense: ReceiptExpense; doubt: Doubt }
  | { action: 'refuse'; reason: Refusal };

/**
 * Save only what is clear, ask when the total is in doubt, refuse the rest.
 * A wrong expense that saves itself is worse than one extra tap.
 */
export function decide(reading: ReceiptReading): Decision {
  if (!reading.isReceipt) return { action: 'refuse', reason: 'not_receipt' };
  if (reading.purchases.length > 1) return { action: 'refuse', reason: 'several_receipts' };
  const purchase = reading.purchases[0];
  if (!reading.complete || !purchase) return { action: 'refuse', reason: 'incomplete' };
  if (purchase.currency && purchase.currency !== 'SGD') return { action: 'refuse', reason: 'foreign' };
  const { description, amountCents, date, category } = purchase;
  if (!purchase.currency || amountCents === null || !Number.isSafeInteger(amountCents) || amountCents <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !description.trim()) {
    return { action: 'refuse', reason: 'missing_details' };
  }
  const expense = { description, amountCents, date, category };
  return purchase.isPrintedFinalTotal && !purchase.doubt
    ? { action: 'save', expense }
    : { action: 'ask', expense, doubt: purchase.doubt ?? 'unclear' };
}
