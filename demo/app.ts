import { Ledger, type Expense, type Person } from '../src/ledger';
import { alreadySaved, askCard, balanceLine, CANCELLED, duplicateCard, READING, refusal, savedCard, skipped, splitLabel, today, TYPED_HELP, UNDONE_BEFORE, undoneCard } from '../src/messages';
import { parseExpenses } from '../src/parser';
import { decide, type ReceiptReading } from '../src/receipt';

type Action = { label: string; run: () => void };
interface Sample { id: string; label: string; picture: string; reading: ReceiptReading }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const ledger = new Ledger();
const log = $<HTMLDivElement>('log');
const purchase = { currency: 'SGD', category: 'Food', isPrintedFinalTotal: true };
const receipt = (item: ReceiptReading['purchases'][number], complete = true): ReceiptReading => ({ isReceipt: true, complete, purchases: [item] });

const samples: Sample[] = [
  { id: 'clear', label: 'Clear receipt',
    picture: 'SUNRISE CAFE\n\nLaksa          9.80\nIced tea       3.20\n-------------------\nTOTAL     SGD 13.00',
    reading: receipt({ ...purchase, description: 'Sunrise Cafe', amountCents: 1300, date: today() }) },
  { id: 'clear-2', label: 'Same receipt, new photo',
    picture: ' SUNRISE CAFE\n\n Laksa         9.80\n Iced tea      3.20\n ------------------\n TOTAL    SGD 13.00',
    reading: receipt({ ...purchase, description: 'Sunrise Cafe', amountCents: 1300, date: today() }) },
  { id: 'older', label: 'Receipt with an old date',
    picture: 'HARBOUR BOOKS\n05/01/26\n\nPaperback     29.50\n-------------------\nTOTAL     SGD 29.50',
    reading: receipt({ ...purchase, description: 'Harbour Books', category: 'Shopping', amountCents: 2950, date: '2026-01-05' }) },
  { id: 'hand', label: 'Handwritten total',
    picture: 'OLD QUARTER BISTRO\n\nTotal     SGD 96.00\n\nTip      ~ 10 ~\nTotal   ~ 106 ~',
    reading: receipt({ ...purchase, description: 'Old Quarter Bistro', amountCents: 10600, date: today(), isPrintedFinalTotal: false, doubt: 'handwritten' }) },
  { id: 'cut', label: 'Blurry receipt',
    picture: 'GR__N GROC_R\n\nRice          1_.90\nEggs           _.__\n/ / / / / / / / / /',
    reading: receipt({ ...purchase, description: 'Green Grocer', amountCents: null, date: '' }, false) },
];

function show(node: HTMLElement, text: string, ...rows: Action[][]): void {
  node.textContent = text;
  for (const actions of rows) {
    const row = document.createElement('div');
    row.className = 'actions';
    for (const action of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.onclick = action.run;
      row.append(button);
    }
    node.append(row);
  }
  $('balance').textContent = balanceLine(ledger.balanceCents());
  log.scrollTop = log.scrollHeight;
}

function bubble(mine = false): HTMLElement {
  const node = document.createElement('div');
  node.className = mine ? 'msg me' : 'msg';
  log.append(node);
  return node;
}

function showSaved(node: HTMLElement, expense: Expense): void {
  const change = (wanted: Parameters<Ledger['change']>[1]) => (): void => {
    const changed = ledger.change(expense.id, wanted);
    if (changed) showSaved(node, changed);
  };
  const other: Person = expense.paidBy === 'Alex' ? 'Sam' : 'Alex';
  show(node, savedCard(expense, ledger.balanceCents()),
    [50, 100, 0].map(percent => ({ label: `${percent === expense.alexPercent ? '✓ ' : ''}${splitLabel(percent)}`, run: change({ alexPercent: percent }) })),
    [{ label: `💳 ${other} paid`, run: change({ paidBy: other }) },
      { label: '↩️ Undo', run: () => { ledger.undo(expense.id); show(node, undoneCard(expense.description, ledger.balanceCents())); } }]);
}

function sendText(text: string, person: Person): void {
  show(bubble(true), text);
  const { parsed, failed } = parseExpenses(text);
  for (const item of parsed) showSaved(bubble(), ledger.add({ ...item, date: today() }, person));
  if (failed.length || !parsed.length) show(bubble(), TYPED_HELP);
}

function sendReceipt(sample: Sample, person: Person): void {
  const mine = bubble(true);
  const picture = document.createElement('div');
  picture.className = 'receipt';
  picture.textContent = sample.picture;
  mine.append(picture);
  const reply = bubble();
  show(reply, READING);
  setTimeout(() => {
    const decision = decide(sample.reading, today());
    if (decision.action === 'refuse') return show(reply, refusal(decision.reason));
    const { expense } = decision;
    const { doubt, oldDate } = decision.action === 'ask' ? decision : { doubt: undefined, oldDate: false };
    const save = (): void => {
      const result = ledger.addPhoto(sample.id, expense, person);
      if (result.status === 'saved') showSaved(reply, result.expense);
      else show(reply, result.status === 'already_saved' ? alreadySaved(result.expense.id) : UNDONE_BEFORE);
    };
    /** Asks about a matching expense, unless the person has already said it is a different one. */
    const askIfSame = (seenId?: number): boolean => {
      const match = ledger.photo(sample.id) ? null : ledger.findMatch(expense);
      if (!match || match.id === seenId) return false;
      show(reply, duplicateCard(match, doubt, oldDate), [
        { label: 'Same, skip', run: () => show(reply, ledger.linkPhoto(sample.id, match.id) ? skipped(match.id) : CANCELLED) },
        { label: 'Different, save', run: () => { if (!askIfSame(match.id)) save(); } },
      ]);
      return true;
    };
    if (askIfSame()) return;
    if (decision.action === 'save' || ledger.photo(sample.id)) save();
    else show(reply, askCard(expense, person, doubt, oldDate), [
      { label: '✅ Confirm', run: () => { if (!askIfSame()) save(); } }, { label: 'Cancel', run: () => show(reply, CANCELLED) },
    ]);
  }, 900);
}

const person = (): Person => $<HTMLSelectElement>('person').value as Person;
for (const sample of samples) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = sample.label;
  button.onclick = () => sendReceipt(sample, person());
  $('samples').append(button);
}
$('form').addEventListener('submit', event => {
  event.preventDefault();
  const input = $<HTMLInputElement>('text');
  if (input.value.trim()) sendText(input.value.trim(), person());
  input.value = '';
});
show(bubble(), 'Hi! Type an expense like 12.50 lunch, or send a receipt photo. Try this: send the clear receipt, then the new photo of it.');
