import type { ReceiptExpense } from './receipt';

export type Person = 'Alex' | 'Sam';

export interface Expense extends ReceiptExpense {
  id: number;
  paidBy: Person;
  alexPercent: number;
  alexShareCents: number;
  samShareCents: number;
}

export interface Spending { alexCents: number; samCents: number }

export type PhotoResult =
  | { status: 'saved' | 'already_saved'; expense: Expense }
  | { status: 'undone_before' };

/** Shares are whole cents and always add up to the exact total. Sam takes the remainder. */
export function split(amountCents: number, alexPercent: number): { alexShareCents: number; samShareCents: number } {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error('Amount must be a positive number of cents.');
  if (!Number.isInteger(alexPercent) || alexPercent < 0 || alexPercent > 100) throw new Error('Percent must be a whole number from 0 to 100.');
  const alexShareCents = Math.floor((amountCents * alexPercent + 50) / 100);
  return { alexShareCents, samShareCents: amountCents - alexShareCents };
}

/** In-memory ledger. The real bot keeps the same facts in PostgreSQL. */
export class Ledger {
  private expenses = new Map<number, Expense>();
  /** Which expense each photo became. Entries outlive Undo, so a resent photo cannot come back. */
  private photos = new Map<string, number>();
  private nextId = 1;

  constructor(private defaultAlexPercent = 50) {}

  add(expense: ReceiptExpense, paidBy: Person, alexPercent = this.defaultAlexPercent): Expense {
    const saved = { ...expense, id: this.nextId, paidBy, alexPercent, ...split(expense.amountCents, alexPercent) };
    this.nextId += 1;
    this.expenses.set(saved.id, saved);
    return saved;
  }

  /** Saves a receipt photo at most once, however many times it is sent. */
  addPhoto(photoId: string, expense: ReceiptExpense, paidBy: Person): PhotoResult {
    const earlier = this.photo(photoId);
    if (earlier) return earlier;
    const saved = this.add(expense, paidBy);
    this.photos.set(photoId, saved.id);
    return { status: 'saved', expense: saved };
  }

  photo(photoId: string): PhotoResult | null {
    const id = this.photos.get(photoId);
    if (id === undefined) return null;
    const expense = this.expenses.get(id);
    return expense ? { status: 'already_saved', expense } : { status: 'undone_before' };
  }

  /** The newest saved expense with the same amount and date, typed or from a photo. */
  findMatch({ amountCents, date }: ReceiptExpense): Expense | null {
    return [...this.expenses.values()].reverse().find(e => e.amountCents === amountCents && e.date === date) ?? null;
  }

  /** Remembers a second photo of a saved expense. Returns false if that expense was undone meanwhile. */
  linkPhoto(photoId: string, id: number): boolean {
    if (!this.expenses.has(id)) return false;
    this.photos.set(photoId, id);
    return true;
  }

  /** The person's newest expense, which is what "change to 14" means. */
  latest(paidBy: Person): Expense | null {
    return [...this.expenses.values()].reverse().find(e => e.paidBy === paidBy) ?? null;
  }

  /** Changes the amount only if it is still the one the person was shown. */
  changeAmount(id: number, fromCents: number, toCents: number): Expense | null {
    const expense = this.expenses.get(id);
    if (!expense || expense.amountCents !== fromCents) return null;
    const changed = { ...expense, amountCents: toCents, ...split(toCents, expense.alexPercent) };
    this.expenses.set(id, changed);
    return changed;
  }

  undo(id: number): boolean {
    return this.expenses.delete(id);
  }

  /** Each person's own share of a month's expenses, whoever paid. Takes any date in that month. */
  monthSpending(date: string): Spending {
    const total: Spending = { alexCents: 0, samCents: 0 };
    for (const expense of this.expenses.values()) {
      if (expense.date.slice(0, 7) !== date.slice(0, 7)) continue;
      total.alexCents += expense.alexShareCents;
      total.samCents += expense.samShareCents;
    }
    return total;
  }

  /** Positive: Sam owes Alex. Negative: Alex owes Sam. */
  balanceCents(): number {
    let balance = 0;
    for (const expense of this.expenses.values()) {
      balance += expense.paidBy === 'Alex' ? expense.samShareCents : -expense.alexShareCents;
    }
    return balance;
  }
}
