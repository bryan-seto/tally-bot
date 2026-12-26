import { Ledger, type Expense, type Person } from '../src/ledger';
import { alreadySaved, askCard, balanceLine, CANCELLED, READING, refusal, savedCard, today, TYPED_HELP, UNDONE, UNDONE_BEFORE } from '../src/messages';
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
  { id: 'older', label: 'Receipt from another day',
    picture: 'HARBOUR BOOKS\n05/01/26\n\nPaperback     29.50\n-------------------\nTOTAL     SGD 29.50',
    reading: receipt({ ...purchase, description: 'Harbour Books', category: 'Shopping', amountCents: 2950, date: '2026-01-05' }) },
  { id: 'hand', label: 'Handwritten total',
    picture: 'OLD QUARTER BISTRO\n\nTotal     SGD 96.00\n\nTip      ~ 10 ~\nTotal   ~ 106 ~',
    reading: receipt({ ...purchase, description: 'Old Quarter Bistro', amountCents: 10600, date: today(), isPrintedFinalTotal: false, doubt: 'handwritten' }) },
  { id: 'cut', label: 'Blurry receipt',
    picture: 'GR__N GROC_R\n\nRice          1_.90\nEggs           _.__\n/ / / / / / / / / /',
    reading: receipt({ ...purchase, description: 'Green Grocer', amountCents: null, date: '' }, false) },
];

function show(node: HTMLElement, text: string, actions: Action[] = []): void {
  node.textContent = text;
  if (actions.length) {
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
  show(node, savedCard(expense, ledger.balanceCents()), [{ label: '↩️ Undo', run: () => { ledger.undo(expense.id); show(node, UNDONE); } }]);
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
    const save = (): void => {
      const expense = decision.action === 'refuse' ? null : decision.expense;
      if (!expense) return;
      const result = ledger.addPhoto(sample.id, expense, person);
      if (result.status === 'saved') showSaved(reply, result.expense);
      else show(reply, result.status === 'already_saved' ? alreadySaved(result.expense.id) : UNDONE_BEFORE);
    };
    const decision = decide(sample.reading);
    if (decision.action === 'refuse') show(reply, refusal(decision.reason));
    else if (decision.action === 'save' || ledger.photo(sample.id)) save();
    else show(reply, askCard(decision.expense, decision.doubt, person), [
      { label: '✅ Confirm', run: save }, { label: 'Cancel', run: () => show(reply, CANCELLED) },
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
show(bubble(), 'Hi! Type an expense like 12.50 lunch, or send a receipt photo. Tip: send the same receipt twice, or undo it and send it again.');
