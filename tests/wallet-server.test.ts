import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error The example is plain JavaScript, so it runs with no build step.
import { checkKeys, createWalletServer } from '../examples/wallet-server.mjs';

const ALEX = 'alex-made-up-key-for-tests-only-0001';
const SAM = 'sam-made-up-key-for-tests-only-00002';
const START = new Date('2027-01-01T12:00:00Z');
const alert = { title: 'Example Card', subtitle: 'Corner Cafe', body: '$12.50', at: '2027-01-01T20:00:00+08:00' };

let server: ReturnType<typeof createWalletServer> | undefined;
afterEach(() => new Promise<void>(done => { if (server) server.close(() => done()); else done(); server = undefined; }));

async function start(fail = false) {
  const asked: string[] = [];
  const clock = { now: START, fail };
  server = createWalletServer({
    keys: { Alex: ALEX, Sam: SAM },
    now: () => clock.now,
    ask: (name: string, p: { shop: string; amount: string }) => {
      if (clock.fail) throw new Error('offline');
      asked.push(`${name}: ${p.shop} ${p.amount}`);
    },
  });
  await new Promise<void>(done => server!.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server!.address().port}`;
  const post = async (body: unknown = alert, key = ALEX, path = '/wallet', method = 'POST') => {
    const res = await fetch(url + path, {
      method, headers: { 'x-phone-key': key, 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return `${res.status} ${await res.text()}`;
  };
  return { asked, clock, post };
}

describe('example wallet server', () => {
  it('asks the person whose key was used, whatever the message says', async () => {
    const { asked, post } = await start();
    expect(await post({ ...alert, name: 'Alex' }, SAM)).toBe('200 ok asked');
    expect(asked).toEqual(['Sam: Corner Cafe $12.50']);
  });

  it('refuses a wrong or missing key', async () => {
    const { asked, post } = await start();
    expect(await post(alert, 'wrong')).toBe('401 refused');
    expect(await post(alert, '')).toBe('401 refused');
    expect(asked).toEqual([]);
  });

  it('only accepts POST to /wallet', async () => {
    const { post } = await start();
    expect(await post(alert, ALEX, '/')).toBe('404 not found');
    expect(await post(alert, ALEX, '/wallet', 'GET')).toBe('405 use POST');
  });

  it.each([
    ['a test run with nothing in it', { title: '', subtitle: '', body: '', at: alert.at }],
    ['no shop', { ...alert, subtitle: '' }],
    ['a date with no time', { ...alert, at: '2027-01-01' }],
    ['a time with no time zone', { ...alert, at: '2027-01-01T20:00:00' }],
    ['an impossible date', { ...alert, at: '2027-13-41T20:00:00Z' }],
    ['a very old payment', { ...alert, at: '2026-12-01T20:00:00Z' }],
    ['a payment from the future', { ...alert, at: '2027-01-02T20:00:00Z' }],
    ['a very long shop name', { ...alert, subtitle: 'x'.repeat(201) }],
    ['an amount that is not text', { ...alert, body: 12.5 }],
    ['broken JSON', '{'],
    ['null', 'null'],
  ])('calls %s unreadable', async (_, body) => {
    const { asked, post } = await start();
    expect(await post(body)).toBe('422 unreadable');
    expect(asked).toEqual([]);
  });

  it.each(['$12.50', 'S$1,234.50', '12,50 €', 'SGD 12.50', '¥1200'])('accepts the amount %s', async body => {
    const { post } = await start();
    expect(await post({ ...alert, body })).toBe('200 ok asked');
  });

  it('ignores alerts that are not payments', async () => {
    const { asked, post } = await start();
    expect(await post({ ...alert, body: 'Your card is ready to use' })).toBe('200 ok ignored');
    expect(asked).toEqual([]);
  });

  it('asks once about a repeat within a minute, and again after that', async () => {
    const { asked, clock, post } = await start();
    await post();
    expect(await post()).toBe('200 ok duplicate');
    expect(await post(alert, SAM)).toBe('200 ok asked');
    clock.now = new Date(START.getTime() + 60_000);
    expect(await post()).toBe('200 ok asked');
    expect(asked).toHaveLength(3);
  });

  it('tells the phone when nobody was asked, and lets it try again', async () => {
    const { clock, post } = await start(true);
    expect(await post()).toBe('503 not asked');
    clock.fail = false;
    expect(await post()).toBe('200 ok asked');
  });

  it('refuses a message that is too long', async () => {
    const { post } = await start();
    expect(await post({ ...alert, title: 'x'.repeat(5000) })).toBe('413 too long');
  });

  it('removes hidden control characters from names', async () => {
    const { asked, post } = await start();
    await post({ ...alert, subtitle: 'Corner\u001b\nCafe' });
    expect(asked).toEqual(['Alex: Corner Cafe $12.50']);
  });

  it('will not start with missing, short or shared keys', () => {
    expect(() => checkKeys({ Alex: ALEX, Sam: undefined })).toThrow('Sam needs a key');
    expect(() => checkKeys({ Alex: ALEX, Sam: 'short' })).toThrow('Sam needs a key');
    expect(() => checkKeys({ Alex: ALEX, Sam: ALEX })).toThrow('different key');
  });
});
