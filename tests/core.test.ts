import { describe, expect, it } from 'vitest';
import { Ledger, split } from '../src/ledger';
import { askCard, balanceLine, duplicateCard, savedCard, splitLabel, today, undoneCard } from '../src/messages';
import { inferCategory, parseCents, parseExpense, parseExpenses } from '../src/parser';
import { decide as decideOn, isOldDate, type ReceiptReading } from '../src/receipt';

const lunch = { description: 'Corner Cafe', amountCents: 1001, date: '2026-01-05', category: 'Food' };
const reading = (purchase: Partial<ReceiptReading['purchases'][number]> = {}, rest: Partial<ReceiptReading> = {}): ReceiptReading => ({
  isReceipt: true, complete: true, ...rest,
  purchases: [{ ...lunch, currency: 'SGD', isPrintedFinalTotal: true, ...purchase }],
});
const decide = (value: ReceiptReading, today = '2026-01-06') => decideOn(value, today);

describe('typed expenses', () => {
  it.each([
    ['12.50 lunch', 1250, 'lunch'], ['lunch 12.50', 1250, 'lunch'], ['$5 coffee', 500, 'coffee'],
    ['S$1,250.00 hotel', 125000, 'hotel'], ['SGD 8 taxi home', 800, 'taxi home'], ['20 2 movie tickets', 2000, '2 movie tickets'],
    ['swimming 3 lessons 90', 9000, 'swimming 3 lessons'],
  ])('reads %s', (text, amountCents, description) => {
    expect(parseExpense(text)).toMatchObject({ amountCents, description });
  });
  it.each(['', 'lunch', '12.50', '5 10', '0 lunch', '-5 lunch', '1.234 lunch', '1,23 lunch', 'USD 5 lunch extra'])(
    'refuses %j instead of guessing', text => expect(parseExpense(text)).toBeNull());
  it('keeps lines it cannot read', () => {
    expect(parseExpenses('5 coffee\r\n\nno amount\ntaxi 10')).toMatchObject({
      parsed: [{ amountCents: 500 }, { amountCents: 1000 }], failed: ['no amount'],
    });
  });
  it('matches whole words, so steak is not tea', () => {
    expect(inferCategory('steak knife')).toBe('Other');
    expect(inferCategory('iced tea')).toBe('Food');
  });
  it('limits amounts', () => expect(parseCents('1000000.01')).toBeNull());
});

describe('receipts', () => {
  it('saves a clear printed total', () => expect(decide(reading())).toEqual({ action: 'save', expense: lunch }));
  it('asks when the total is not certain', () => {
    expect(decide(reading({ isPrintedFinalTotal: false, doubt: 'cut_off' }))).toMatchObject({ action: 'ask', doubt: 'cut_off' });
    expect(decide(reading({ isPrintedFinalTotal: false }))).toMatchObject({ action: 'ask', doubt: 'unclear' });
  });
  it('never saves when a doubt contradicts a certain total', () => {
    expect(decide(reading({ doubt: 'handwritten' }))).toMatchObject({ action: 'ask', doubt: 'handwritten' });
  });
  it('asks about a clear receipt only when its date is more than 60 days old', () => {
    expect([isOldDate('2026-01-05', '2026-03-06'), isOldDate('2026-01-05', '2026-03-07')]).toEqual([false, true]);
    expect(decide(reading(), '2026-03-06').action).toBe('save');
    expect(decide(reading(), '2026-03-07')).toEqual({ action: 'ask', expense: lunch, doubt: undefined, oldDate: true });
    expect(decide(reading({ doubt: 'cut_off' }), '2026-03-07')).toMatchObject({ doubt: 'cut_off', oldDate: true });
  });
  it.each([
    ['not_receipt', reading({}, { isReceipt: false })],
    ['incomplete', reading({}, { complete: false })],
    ['incomplete', { isReceipt: true, complete: true, purchases: [] }],
    ['several_receipts', { ...reading(), purchases: [...reading().purchases, ...reading().purchases] }],
    ['foreign', reading({ currency: 'USD' })],
    ['missing_details', reading({ currency: '' })],
    ['missing_details', reading({ amountCents: null })],
    ['missing_details', reading({ date: '' })],
  ] as Array<[string, ReceiptReading]>)('refuses: %s', (reason, value) => {
    expect(decide(value)).toEqual({ action: 'refuse', reason });
  });
});

describe('ledger', () => {
  it('never loses or creates a cent', () => {
    for (let cents = 1; cents <= 500; cents += 1) {
      for (let percent = 0; percent <= 100; percent += 1) {
        const shares = split(cents, percent);
        if (shares.alexShareCents + shares.samShareCents !== cents || shares.alexShareCents < 0 || shares.samShareCents < 0) {
          throw new Error(`${cents} cents at ${percent}% does not add up`);
        }
      }
    }
    expect(split(1001, 75)).toEqual({ alexShareCents: 751, samShareCents: 250 });
  });
  it('tracks who owes whom, and Undo restores the balance', () => {
    const ledger = new Ledger();
    ledger.add({ ...lunch, amountCents: 10000 }, 'Alex');
    expect(ledger.balanceCents()).toBe(5000);
    const second = ledger.add({ ...lunch, amountCents: 5000 }, 'Sam');
    expect(ledger.balanceCents()).toBe(2500);
    expect(ledger.undo(second.id)).toBe(true);
    expect(ledger.undo(second.id)).toBe(false);
    expect(ledger.balanceCents()).toBe(5000);
  });
  it('changes the split or who paid, and a double tap changes nothing more', () => {
    const ledger = new Ledger();
    const { id } = ledger.add({ ...lunch, amountCents: 1000 }, 'Alex');
    expect(ledger.change(id, { alexPercent: 0 })).toMatchObject({ paidBy: 'Alex', alexShareCents: 0, samShareCents: 1000 });
    ledger.change(id, { alexPercent: 0 });
    expect(ledger.balanceCents()).toBe(1000);
    expect(ledger.change(id, { paidBy: 'Sam' })).toMatchObject({ paidBy: 'Sam', alexPercent: 0 });
    expect(ledger.balanceCents()).toBe(0);
    ledger.undo(id);
    expect(ledger.change(id, { alexPercent: 50 })).toBeNull();
    expect(ledger.balanceCents()).toBe(0);
  });
  it('saves a photo once, even after Undo', () => {
    const ledger = new Ledger();
    const first = ledger.addPhoto('photo-1', lunch, 'Alex');
    expect(first.status).toBe('saved');
    expect(ledger.addPhoto('photo-1', lunch, 'Sam').status).toBe('already_saved');
    expect(ledger.balanceCents()).toBe(500);
    if (first.status === 'saved') ledger.undo(first.expense.id);
    expect(ledger.addPhoto('photo-1', lunch, 'Alex').status).toBe('undone_before');
    expect(ledger.balanceCents()).toBe(0);
  });
});

describe('possible duplicates', () => {
  it('matches the same amount and date, whatever the name', () => {
    const ledger = new Ledger();
    const typed = ledger.add({ ...lunch, description: 'lunch' }, 'Sam');
    expect(ledger.findMatch(lunch)).toBe(typed);
    expect(ledger.findMatch({ ...lunch, amountCents: 1002 })).toBeNull();
    expect(ledger.findMatch({ ...lunch, date: '2026-01-06' })).toBeNull();
  });
  it('shows the newest match, and none once they are undone', () => {
    const ledger = new Ledger();
    const [first, second] = [ledger.add(lunch, 'Alex'), ledger.add(lunch, 'Sam')];
    expect(ledger.findMatch(lunch)).toBe(second);
    ledger.undo(second.id);
    expect(ledger.findMatch(lunch)).toBe(first);
    ledger.undo(first.id);
    expect(ledger.findMatch(lunch)).toBeNull();
    expect(ledger.linkPhoto('photo-2', first.id)).toBe(false);
  });
  it('remembers a skipped photo without changing the balance', () => {
    const ledger = new Ledger();
    const saved = ledger.add(lunch, 'Alex');
    expect(ledger.linkPhoto('photo-2', saved.id)).toBe(true);
    expect(ledger.addPhoto('photo-2', lunch, 'Sam').status).toBe('already_saved');
    expect(ledger.balanceCents()).toBe(500);
  });
  it('shows the earlier expense, and any doubt about the amount', () => {
    const saved = new Ledger().add(lunch, 'Alex');
    expect(duplicateCard(saved)).toContain('/1 Corner Cafe, SGD 10.01, 5 Jan 2026, paid by Alex');
    expect(duplicateCard(saved)).not.toContain('not sure');
    expect(duplicateCard(saved, 'handwritten')).toContain('handwritten tip or amount');
  });
});

describe('messages', () => {
  it('shows the date only when it is not today', () => {
    const saved = new Ledger().add(lunch, 'Alex');
    expect(savedCard(saved, 400, '2026-01-05')).not.toContain('📅');
    expect(savedCard(saved, 400, '2026-01-06')).toContain('📅 5 Jan 2026');
  });
  it('fits the payer, split, debt and total in one short message', () => {
    const saved = new Ledger().add({ ...lunch, amountCents: 1000 }, 'Alex');
    expect(savedCard(saved, 500, lunch.date)).toBe(
      '✅ Corner Cafe · SGD 10.00\n💳 Alex paid\n⚖️ 50/50 → Sam owes SGD 5.00\n\n💰 Overall balance: Sam owes Alex SGD 5.00.\n/1');
    expect([splitLabel(0), splitLabel(50), splitLabel(100)]).toEqual(['100% Sam', '50/50', '100% Alex']);
    expect(undoneCard('Corner Cafe', 0)).toContain('Nothing recorded');
  });
  it('says what is in doubt', () => expect(askCard(lunch, 'Sam', 'handwritten')).toContain('handwritten tip or amount'));
  it('asks about an old date without doubting the amount', () => {
    const card = askCard(lunch, 'Sam', undefined, true);
    expect(card).toContain('The date looks old: 5 Jan 2026. Is it right?');
    expect(card).not.toContain('Not sure about the amount');
    expect(askCard(lunch, 'Sam', 'handwritten')).not.toContain('looks old');
  });
  it('names who owes whom', () => {
    expect(balanceLine(400)).toBe('Overall balance: Sam owes Alex SGD 4.00.');
    expect(balanceLine(-400)).toBe('Overall balance: Alex owes Sam SGD 4.00.');
  });
  it('uses Singapore dates', () => expect(today(new Date('2026-01-05T17:00:00Z'))).toBe('2026-01-06'));
});
