import { Ledger, type Expense, type Person } from '../src/ledger';
import {
  alreadySaved, askCard, balanceLine, CANCELLED, changeCard, duplicateCard, NOT_CHANGED, NOTHING_SAVED, NOTHING_TO_CHANGE, question, READING, refusal,
  savedCard, savedList, skipped, today, TYPED_HELP, UNDONE_BEFORE, undoneCard,
} from '../src/messages';
import { readMessage, type Line, type TypedExpense } from '../src/parser';
import { decide, type ReceiptReading } from '../src/receipt';

type Action = { label: string; run: () => void };
interface Sample { id: string; label: string; picture: string; reading: ReceiptReading }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const ledger = new Ledger();
const log = $<HTMLDivElement>('log');
const purchase = { currency: 'SGD', category: 'Food', isPrintedFinalTotal: true };
const receipt = (item: ReceiptReading['purchases'][number], complete = true): ReceiptReading => ({ kind: 'receipt', complete, purchases: [item] });

const nextWeek = today(new Date(Date.now() + 7 * 86_400_000));

const samples: Sample[] = [
  { id: 'clear', label: 'Clear receipt',
    picture: 'SUNRISE CAFE\n\nLaksa          9.80\nIced tea       3.20\n-------------------\nTOTAL     SGD 13.00',
    reading: receipt({ ...purchase, description: 'Sunrise Cafe', amountCents: 1300, date: today() }) },
  { id: 'booking', label: 'Booking screenshot',
    picture: `< Booking confirmed\n\nHome Cleaning\nVisit on ${nextWeek}\n-------------------\nCleaning     72.00\nGST (9%)      6.48\nTOTAL    SGD 78.48`,
    reading: { ...receipt({ ...purchase, category: 'Bills', description: 'Home Cleaning', amountCents: 7848, date: nextWeek }), kind: 'payment_screen' } },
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

function react(mine: HTMLElement, emoji: string): void {
  mine.querySelector('.reaction')?.remove();
  const node = document.createElement('div');
  node.className = 'reaction';
  node.textContent = emoji;
  mine.append(node);
  log.scrollTop = log.scrollHeight;
}

function showSaved(node: HTMLElement, expenses: Expense[], heading?: string): void {
  const month = ledger.monthSpending(expenses[0].date);
  const text = expenses.length === 1
    ? savedCard(expenses[0], ledger.balanceCents(), month, today(), heading)
    : savedList(expenses, ledger.balanceCents(), month);
  show(node, text, [{ label: expenses.length > 1 ? '↩️ Undo all' : '↩️ Undo', run: () => {
    const removed = expenses.filter(({ id }) => ledger.undo(id));
    show(node, undoneCard(removed.length ? removed : expenses, ledger.balanceCents()));
  } }]);
}

function ask(node: HTMLElement, { about, expense, paidBy }: Extract<Line, { kind: 'ask' }>, sender: Person, done: () => void): void {
  const save = (payer: Person) => (): void => { showSaved(node, [ledger.add({ ...expense, date: today() }, payer)]); done(); };
  const skip = { label: '🙅 Not an expense', run: (): void => { show(node, NOTHING_SAVED); done(); } };
  show(node, question(about, expense), ...(about === 'payer'
    ? [[{ label: 'Alex', run: save('Alex') }, { label: 'Sam', run: save('Sam') }], [skip]]
    : [[{ label: '✅ Yes', run: save(paidBy ?? sender) }, skip]]));
}

function askChange(node: HTMLElement, amountCents: number, sender: Person, done: () => void): void {
  const expense = ledger.latest(sender);
  if (!expense) return show(node, NOTHING_TO_CHANGE);
  show(node, changeCard(expense, amountCents), [
    { label: '✅ Change it', run: () => {
      const changed = ledger.changeAmount(expense.id, expense.amountCents, amountCents);
      if (changed) showSaved(node, [changed], '✏️ Updated');
      else show(node, NOTHING_TO_CHANGE);
      done();
    } },
    { label: '🙅 Leave it', run: () => { show(node, NOT_CHANGED); done(); } },
  ]);
}

function sendText(text: string, sender: Person): void {
  const mine = bubble(true);
  show(mine, text);
  const lines = readMessage(text).map(({ line }) => line);
  const add = (expense: TypedExpense, payer: Person): Expense => ledger.add({ ...expense, date: today() }, payer);
  // Clear lines are saved first, so one unclear line never holds up the rest.
  const saved = lines.flatMap(line => (line.kind === 'save' ? [add(line.expense, line.paidBy ?? sender)] : []));
  if (saved.length) showSaved(bubble(), saved);
  let open = 0;
  const done = (): void => { open -= 1; if (!open) react(mine, '👍'); };
  for (const line of lines) {
    if (line.kind === 'ask') { open += 1; ask(bubble(), line, sender, done); }
    else if (line.kind === 'change') { open += 1; askChange(bubble(), line.amountCents, sender, done); }
    else if (line.kind === 'unreadable') show(bubble(), TYPED_HELP);
  }
  // Chat gets no reaction and no reply.
  if (open || lines.some(line => line.kind === 'unreadable')) react(mine, '🤔');
  else if (saved.length) react(mine, '👍');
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
      if (result.status === 'saved') showSaved(reply, [result.expense]);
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
for (const text of ['12.50 lunch', '8 taxi paid by Samm', 'Dinner at 7?', 'change to 14']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.onclick = () => sendText(text, person());
  $('messages').append(button);
}
$('form').addEventListener('submit', event => {
  event.preventDefault();
  const input = $<HTMLInputElement>('text');
  if (input.value.trim()) sendText(input.value.trim(), person());
  input.value = '';
});
show(bubble(), 'Hi! Type an expense like 12.50 lunch, or send a receipt photo. I stay quiet when you are just chatting.');
