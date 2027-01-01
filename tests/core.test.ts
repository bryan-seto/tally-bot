import { describe, expect, it } from 'vitest';
import { Ledger, split } from '../src/ledger';
import { askCard, balanceLine, changeCard, duplicateCard, monthLines, question, savedCard, savedList, splitLabel, sumLine, today, undoneCard } from '../src/messages';
import { inferCategory, parseCents, parseExpense, readLine, readMessage } from '../src/parser';
import { decide as decideOn, isOldDate, type ReceiptReading } from '../src/receipt';

const lunch = { description: 'Corner Cafe', amountCents: 1001, date: '2026-01-05', category: 'Food' };
const reading = (purchase: Partial<ReceiptReading['purchases'][number]> = {}, rest: Partial<ReceiptReading> = {}): ReceiptReading => ({
  kind: 'receipt', complete: true, ...rest,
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
  it.each(['meet at gate 5', 'Dinner at 7?', 'see you at 6', 'good morning', '12.50', 'on my way, 10 min'])('stays quiet for chat: %s', text =>
    expect(readLine(text)).toEqual({ kind: 'chat' }));
  it('reads who paid, and asks when the name is not exact', () => {
    expect(readLine('8 taxi paid by sam')).toMatchObject({ kind: 'save', paidBy: 'Sam', expense: { amountCents: 800, description: 'taxi' } });
    expect(readLine('8 taxi paid by Samm')).toMatchObject({ kind: 'ask', about: 'payer', expense: { amountCents: 800, description: 'taxi' } });
  });
  it('asks when the amount may be a typo or a time', () => {
    expect(readLine('1.5o coffee')).toMatchObject({ kind: 'ask', about: 'amount', expense: { amountCents: 150 } });
    expect(readLine('haircut 12')).toMatchObject({ kind: 'ask', about: 'expense', expense: { amountCents: 1200 } });
    expect(readLine('lunch 12').kind).toBe('save');
    expect(readLine('haircut 12.00').kind).toBe('save');
  });
  it.each(['change to 14', 'Chang to 14', 'change it to $14.00'])('treats %s as a correction, never a new expense', text =>
    expect(readLine(text)).toEqual({ kind: 'change', amountCents: 1400 }));
  it('reads each line on its own, so one unclear line does not hold up the rest', () => {
    expect(readMessage('5 coffee\r\n\ntaxi 10\n1.5o tea\n1,23 lunch').map(({ line }) => line.kind)).toEqual(['save', 'save', 'ask', 'unreadable']);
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
  it.each([['no date', ''], ['only a later visit', '2026-01-20']])('saves a payment screen under today when it shows %s', (_name, date) => {
    expect(decide(reading({ date }, { kind: 'payment_screen' }))).toMatchObject({ action: 'save', expense: { date: '2026-01-06' } });
  });
  it('keeps the payment date a screen shows, and asks about a plain $', () => {
    expect(decide(reading({}, { kind: 'payment_screen' }))).toMatchObject({ action: 'save', expense: { date: '2026-01-05' } });
    expect(decide(reading({ currency: '' }, { kind: 'payment_screen' }))).toMatchObject({ action: 'ask', doubt: 'no_currency' });
  });
  it.each([
    ['not_receipt', reading({}, { kind: 'other' })],
    ['incomplete', reading({}, { complete: false })],
    ['incomplete', { kind: 'receipt', complete: true, purchases: [] }],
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
  it('changes the amount once, and only from the amount shown', () => {
    const ledger = new Ledger();
    ledger.add({ ...lunch, amountCents: 9900 }, 'Sam');
    const { id } = ledger.add({ ...lunch, amountCents: 1000 }, 'Alex');
    expect(ledger.latest('Alex')?.id).toBe(id);
    expect(ledger.changeAmount(id, 1000, 1400)).toMatchObject({ amountCents: 1400, alexShareCents: 700, samShareCents: 700 });
    expect(ledger.changeAmount(id, 1000, 1400)).toBeNull();
    ledger.undo(id);
    expect(ledger.latest('Alex')).toBeNull();
    expect(ledger.changeAmount(id, 1400, 1000)).toBeNull();
  });
  it("adds up each person's own share by month, whoever paid", () => {
    const ledger = new Ledger(75);
    ledger.add({ ...lunch, amountCents: 1001 }, 'Alex');
    const { id } = ledger.add({ ...lunch, amountCents: 2000, date: '2026-01-31' }, 'Sam');
    ledger.add({ ...lunch, amountCents: 500, date: '2026-02-01' }, 'Sam');
    ledger.add({ ...lunch, amountCents: 500, date: '2025-01-05' }, 'Sam');
    expect(ledger.monthSpending('2026-01-15')).toEqual({ alexCents: 2251, samCents: 750 });
    ledger.changeAmount(id, 2000, 1000);
    expect(ledger.monthSpending('2026-01-15')).toEqual({ alexCents: 1501, samCents: 500 });
    ledger.undo(id);
    expect(ledger.monthSpending('2026-01-15')).toEqual({ alexCents: 751, samCents: 250 });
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
  const none = { alexCents: 0, samCents: 0 };
  it('shows the date only when it is not today', () => {
    const saved = new Ledger().add(lunch, 'Alex');
    expect(savedCard(saved, 400, none, '2026-01-05')).not.toContain('📅');
    expect(savedCard(saved, 400, none, '2026-01-06')).toContain('📅 5 Jan 2026');
  });
  it('fits the payer, split, debt, total and sum in one short message', () => {
    const ledger = new Ledger();
    ledger.add({ ...lunch, amountCents: 4000 }, 'Alex');
    const saved = ledger.add({ ...lunch, amountCents: 1500 }, 'Sam');
    expect(savedCard(saved, ledger.balanceCents(), ledger.monthSpending(saved.date), lunch.date)).toBe(
      '✅ Saved\n🍜 Corner Cafe · $15.00\nSam paid · ⚖️ 50/50 → Alex owes $7.50\n\n🗓️ Spent in January\nAlex $27.50 (+$7.50)\nSam $27.50 (+$7.50)\n\n💰 Sam owes Alex $12.50 in total\n$20.00 − $7.50 = $12.50');
    expect([splitLabel(0), splitLabel(50), splitLabel(100)]).toEqual(['100% Sam', '50/50', '100% Alex']);
    expect(undoneCard([saved], 0)).toBe('🗑️ Removed\n🍜 Corner Cafe · $15.00\n\n🎉 All settled!');
    expect(savedList([saved, saved], 0, none)).toMatch(/^✅ Saved 2\n/);
  });
  it('shows a sum that adds up, whoever paid and whichever way the debt goes', () => {
    const cents = (text: string): number => Math.round(Number(text.replace('$', '')) * 100);
    for (const before of [-3000, -500, 0, 500, 3000]) for (const paidBy of ['Alex', 'Sam'] as const) for (const percent of [0, 30, 50, 100]) {
      const expense = new Ledger().add({ ...lunch, amountCents: 1001 }, paidBy, percent);
      const after = before + (paidBy === 'Alex' ? expense.samShareCents : -expense.alexShareCents);
      const sum = sumLine(expense, after);
      if (after === before) { expect(sum).toBeNull(); continue; }
      const [a, sign, b, , total] = sum!.split(' ');
      expect(cents(a) + (sign === '−' ? -1 : 1) * cents(b)).toBe(cents(total));
      expect(cents(total)).toBe(Math.abs(after));
    }
  });
  it("counts an expense in its own month, and adds up several at once", () => {
    const saved = new Ledger().add(lunch, 'Sam');
    const month = { alexCents: 5000, samCents: 4000 };
    expect(monthLines([saved, saved], month, '2026-03-01')).toEqual(['🗓️ Spent in January', 'Alex $50.00 (+$10.02)', 'Sam $40.00 (+$10.00)', '']);
    expect(monthLines([saved], month, '2027-01-02')[0]).toBe('🗓️ Spent in January 2026');
  });
  it('asks one short question that names the expense', () => {
    const taxi = { amountCents: 800, description: 'taxi', category: 'Transport' };
    expect(question('payer', taxi)).toBe('🤔 Who paid?\n🚕 taxi · $8.00\nNot saved yet');
    expect(question('amount', taxi)).toContain('Is that $8.00?');
    expect(changeCard(new Ledger().add(lunch, 'Alex'), 1400)).toContain('Corner Cafe\n$10.01 ➡️ $14.00');
  });
  it('says what is in doubt', () => expect(askCard(lunch, 'Sam', 'handwritten')).toContain('handwritten tip or amount'));
  it('asks about an old date without doubting the amount', () => {
    const card = askCard(lunch, 'Sam', undefined, true);
    expect(card).toContain('The date looks old: 5 Jan 2026. Is it right?');
    expect(card).not.toContain('Not sure about the amount');
    expect(askCard(lunch, 'Sam', 'handwritten')).not.toContain('looks old');
  });
  it('names who owes whom', () => {
    expect(balanceLine(400)).toBe('💰 Sam owes Alex $4.00 in total');
    expect(balanceLine(-400)).toBe('💰 Alex owes Sam $4.00 in total');
  });
  it('uses Singapore dates', () => expect(today(new Date('2026-01-05T17:00:00Z'))).toBe('2026-01-06'));
});
