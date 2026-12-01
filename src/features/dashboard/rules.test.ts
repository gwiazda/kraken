import { describe, expect, it } from 'vitest';
import { addDays } from '../../core/dates';
import { formatPln } from '../../core/numbers';
import { lineFromFields, saleFromFields } from '../sales';
import { contactsToMake, monthEarnings, unpaidInvoices } from './rules';

const TODAY = '2026-11-29';
let row = 1;
const sale = (o: Record<string, string>) =>
  saleFromFields({ id: `S${++row}`, date: '2026-11-01', kind: 'sale', client_id: 'C1', invoice_status: 'paid', invoice_date: '2026-11-01', ...o }, row);
const line = (saleId: string, o: Record<string, string> = {}) =>
  lineFromFields({ id: `L${++row}`, sale_id: saleId, position: '1', product_id: 'P1', bag_size_g: '250', bags: '2', unit_price_net_pln: '100', free: '', ...o }, row);
const clients = [
  { id: 'C1', name: 'Café Nowa', deleted: false },
  { id: 'C2', name: 'Bistro', deleted: false },
  { id: 'C3', name: 'Stara', deleted: true },
];
const products: Record<string, string> = { P1: 'KENIA' };
/** The rows as who, reasons and days (what most tests check). */
const contacts = (sales: ReturnType<typeof sale>[], lines: ReturnType<typeof line>[] = []) =>
  contactsToMake(sales, lines, clients, (id) => products[id], TODAY).map(({ who, reasons, days }) => ({ who, reasons, days }));

describe('contactsToMake: quiet clients', () => {
  it('flags a client with 1 or 2 orders after 30 days without one', () => {
    expect(contacts([sale({ date: '2026-10-01' }), sale({ date: '2026-10-30' })])).toEqual([
      { who: 'Café Nowa', reasons: ['Brak zamówienia od 30 dni (ostatnie 30.10.2026).'], days: 30 },
    ]);
    expect(contacts([sale({ date: '2026-10-01' }), sale({ date: '2026-10-31' })])).toEqual([]); // 29 days
  });

  it('with 3 or more orders, uses their own rhythm: 1.5 × the usual gap', () => {
    // gaps 17, 17, 26 → usually 17 days → quiet after 26 days
    const mukka = ['2026-09-25', '2026-10-12', '2026-10-29', '2026-11-24'].map((date) => sale({ date }));
    expect(contacts(mukka)).toEqual([]); // 5 days since the last
    const quiet = ['2026-09-15', '2026-10-02', '2026-10-19', '2026-11-03'].map((date) => sale({ date })); // gaps 17, 17, 15 → 17 → 26
    expect(contacts(quiet)).toEqual([{ who: 'Café Nowa', reasons: ['Brak zamówienia od 26 dni (ostatnie 03.11.2026), zwykle zamawia co ok. 17 dni.'], days: 26 }]);
  });

  it('counts sales less than a week apart as one order', () => {
    // five invoices in one week, then one more: two orders, so the 30-day rule (not "every 2 days")
    const split = ['2026-09-21', '2026-09-22', '2026-09-24', '2026-09-25', '2026-09-28', '2026-10-12'].map((date) => sale({ date }));
    expect(contacts(split)).toEqual([{ who: 'Café Nowa', reasons: ['Brak zamówienia od 48 dni (ostatnie 12.10.2026).'], days: 48 }]);
    // two sales in one week, a while ago, are still a first order
    expect(contacts([sale({ date: '2026-11-15' }), sale({ date: '2026-11-18' })])[0]?.reasons).toEqual(['Pierwsze zamówienie 11 dni temu (18.11.2026): zapytaj, jak smakuje kawa.']);
  });

  it('measures an order from its first day, so a client ordering every few days is not one endless order', () => {
    // every 6 days for 2 months: orders start 09-01, 09-13, 09-25, ... (each takes in the sale 6 days later)
    const dates = Array.from({ length: 13 }, (_, i) => addDays('2026-09-01', 6 * i)); // the last on 2026-11-12
    const rows = contacts(dates.map((date) => sale({ date })));
    expect(rows.flatMap((r) => r.reasons).some((t) => t.startsWith('Pierwsze'))).toBe(false);
  });

  it('leaves out a sale whose date cannot be read', () => {
    expect(contacts([sale({ date: '2026-11-25' }), sale({ date: '30.08.2026' })])).toEqual([]); // the readable one is 4 days old
  });

  it('never calls a frequent client quiet before 14 days', () => {
    // orders every ~8 days: usually 8 → 1.5 × 8 = 12, but never before 14
    const often = (last: string) => ['2026-10-20', '2026-10-28', '2026-11-05', last].map((date) => sale({ date }));
    expect(contacts(often('2026-11-16'))).toEqual([]); // 13 days: would be quiet at 12, not yet at 14
    expect(contacts(often('2026-11-15'))).toEqual([
      { who: 'Café Nowa', reasons: ['Brak zamówienia od 14 dni (ostatnie 15.11.2026), zwykle zamawia co ok. 8 dni.'], days: 14 },
    ]);
  });

  it('leaves out deleted sales and clients, samples and own use, and sales dated in the future', () => {
    expect(contacts([sale({ date: '2026-09-01', deleted_at: '2026-11-01T10:00:00.000Z' })])).toEqual([]);
    expect(contacts([sale({ date: '2026-09-01', client_id: 'C3' })])).toEqual([]);
    expect(contacts([sale({ date: '2026-09-01' }), sale({ date: '2026-12-05' })])).toEqual([]); // ordered for next month
    expect(contacts([sale({ date: '2026-09-01', kind: 'own_use', client_id: '', invoice_status: '' })])).toEqual([]);
  });
});

describe('contactsToMake: first order', () => {
  it('asks how it went 7 to 21 days after a first order, then the quiet rule takes over', () => {
    expect(contacts([sale({ date: '2026-11-22' })])).toEqual([
      { who: 'Café Nowa', reasons: ['Pierwsze zamówienie 7 dni temu (22.11.2026): zapytaj, jak smakuje kawa.'], days: 7 },
    ]);
    expect(contacts([sale({ date: '2026-11-23' })])).toEqual([]); // 6 days
    expect(contacts([sale({ date: '2026-11-08' })])[0]?.days).toBe(21);
    expect(contacts([sale({ date: '2026-11-07' })])).toEqual([]); // 22 days: not yet quiet (30)
  });
});

describe('contactsToMake: samples', () => {
  it('flags a sample with no order since, 7 to 60 days after it', () => {
    const s = sale({ kind: 'sample', client_id: 'C2', invoice_status: '', date: '2026-11-20' });
    expect(contacts([s], [line(s.id, { bag_size_g: '150', bags: '1', unit_price_net_pln: '' })])).toEqual([
      { who: 'Bistro', reasons: ['Próbka 9 dni temu (20.11.2026, KENIA 150 g), bez zamówienia od tego czasu.'], days: 9 },
    ]);
    expect(contacts([sale({ kind: 'sample', client_id: 'C2', invoice_status: '', date: '2026-11-23' })])).toEqual([]); // 6 days
    expect(contacts([sale({ kind: 'sample', client_id: 'C2', invoice_status: '', date: '2026-09-29' })])).toEqual([]); // 61 days
  });

  it('drops the sample once the client orders (the same day or later)', () => {
    const s = sale({ kind: 'sample', client_id: 'C2', invoice_status: '', date: '2026-11-10' });
    const samples = (rows: { reasons: readonly string[] }[]) => rows.flatMap((r) => r.reasons).filter((t) => t.startsWith('Próbka'));
    expect(samples(contacts([s, sale({ client_id: 'C2', date: '2026-11-10' })]))).toEqual([]);
    // an order before the sample does not count
    expect(samples(contacts([s, sale({ client_id: 'C2', date: '2026-11-09' })]))).toHaveLength(1);
  });

  it('includes a place that is not a client yet, one row per place, with all its samples', () => {
    const a = sale({ kind: 'sample', client_id: '', place: 'Café X', invoice_status: '', date: '2026-11-10' });
    const b = sale({ kind: 'sample', client_id: '', place: 'café x ', invoice_status: '', date: '2026-11-20' });
    expect(contacts([a, b])).toEqual([
      {
        who: 'Café X (nie jest klientem)',
        reasons: ['Próbka 19 dni temu (10.11.2026), bez zamówienia od tego czasu.', 'Próbka 9 dni temu (20.11.2026), bez zamówienia od tego czasu.'],
        days: 19,
      },
    ]);
  });

  it('gives each row a short line: the longest-waiting reason, and how many more', () => {
    const short = (sales: ReturnType<typeof sale>[]) => contactsToMake(sales, [], clients, (id) => products[id], TODAY).map((r) => r.short);
    expect(short([sale({ date: '2026-10-01' })])).toEqual(['59 dni bez zamówienia']);
    expect(short([sale({ date: '2026-11-20' })])).toEqual(['pierwsze zamówienie 9 dni temu']);
    expect(short([sale({ date: '2026-10-01' }), sale({ kind: 'sample', client_id: 'C1', invoice_status: '', date: '2026-11-15' })])).toEqual(['59 dni bez zamówienia (+1)']);
    expect(short([sale({ kind: 'sample', client_id: 'C2', invoice_status: '', date: '2026-11-22' })])).toEqual(['próbka 7 dni temu, bez zamówienia']);
  });

  it('puts a client\'s reasons in one row, and the longest wait first', () => {
    const rows = contacts([
      sale({ date: '2026-10-01' }),
      sale({ kind: 'sample', client_id: 'C1', invoice_status: '', date: '2026-11-15' }),
      sale({ client_id: 'C2', date: '2026-11-20' }),
    ]);
    expect(rows.map((r) => [r.who, r.reasons.length, r.days])).toEqual([
      ['Café Nowa', 2, 59],
      ['Bistro', 1, 9],
    ]);
  });
});

describe('unpaidInvoices', () => {
  it('lists issued invoices, the longest past due first, with gross and due date', () => {
    const late = sale({ status: 'x', invoice_status: 'issued', invoice_number: '6/10/2026', invoice_date: '2026-10-17' });
    const soon = sale({ invoice_status: 'issued', invoice_number: '8/11/2026', invoice_date: '2026-11-27', client_id: 'C2' });
    const unpriced = sale({ invoice_status: 'issued', invoice_number: '5/11/2026', invoice_date: '2026-11-17' });
    const paid = sale({ invoice_status: 'paid', invoice_number: '1/11/2026' });
    const toIssue = sale({ invoice_status: 'to_issue' });
    const lines = [line(late.id), line(soon.id, { unit_price_net_pln: '31.1', bags: '3' }), line(unpriced.id, { unit_price_net_pln: '' }), line(paid.id)];
    const name = (id: string) => clients.find((c) => c.id === id)?.name;
    const { rows, summary } = unpaidInvoices([soon, late, unpriced, paid, toIssue], lines, name, 230, TODAY);
    expect(rows.map((r) => [r.invoice, r.who, r.gross, r.due, r.overdueDays])).toEqual([
      ['6/10/2026', 'Café Nowa', formatPln(24600), '31.10.2026', 29],
      ['5/11/2026', 'Café Nowa', '', '01.12.2026', 0],
      ['8/11/2026', 'Bistro', formatPln(11476), '11.12.2026', 0], // 3 × 31,10 = 93,30 net → 114,76 gross
    ]);
    expect(summary).toBe(`3 faktury · ${formatPln(24600 + 11476)} brutto (1 faktura bez zapisanych cen poza kwotą) · 1 po terminie`);
  });

  it('says when invoices without prices are left out of the total, and has no due date for an unreadable invoice date', () => {
    const noPrice = sale({ invoice_status: 'issued', invoice_number: '1/11/2026', invoice_date: '05.11.2026' });
    const { rows, summary } = unpaidInvoices([noPrice], [], () => 'Café Nowa', 230, TODAY);
    expect(rows.map((r) => [r.due, r.overdueDays, r.gross])).toEqual([['', 0, '']]);
    expect(summary).toBe(`1 faktura · ${formatPln(0)} brutto (1 faktura bez zapisanych cen poza kwotą)`);
  });

  it('is empty when everything is paid', () => {
    expect(unpaidInvoices([sale({})], [], () => 'x', 230, TODAY)).toEqual({ rows: [], summary: '' });
  });
});

describe('monthEarnings (owner, 2026-12-01)', () => {
  const costOf = () => 5000; // 50 zł a bag, made up
  it("this month's and last month's earnings and margin, by the sale's date", () => {
    const sales = [sale({ date: '2026-11-03' }), sale({ date: '2026-11-20' }), sale({ date: '2026-10-31' }), sale({ date: '2026-11-25', kind: 'sample', invoice_status: '' })];
    const lines = sales.map((s) => line(s.id, { unit_cost_pln: '40' })); // 2 bags × 100 zł, cost 2 × 40 zł: 120 zł, 60 %
    expect(monthEarnings(sales, lines, costOf, TODAY).map((t) => t.replace(/\s/g, ' '))).toEqual(['listopad: 240,00 zł · 60 %', 'październik: 120,00 zł · 60 %']);
  });

  it('says when a month had no sales, uses ≈ for today\'s costs, and counts what is left out', () => {
    const sales = [sale({ date: '2026-11-03' }), sale({ date: '2026-11-04' })];
    const lines = [line(sales[0]!.id), line(sales[1]!.id, { unit_price_net_pln: '' })]; // the first without a saved cost, the second unpriced
    expect(monthEarnings(sales, lines, costOf, TODAY).map((t) => t.replace(/\s/g, ' '))).toEqual(['listopad: ≈ 100,00 zł · 50 % (bez 1 sprzedaży)', 'październik: brak sprzedaży']);
    expect(monthEarnings([], [], costOf, '2027-01-15')).toEqual(['styczeń: brak sprzedaży', 'grudzień: brak sprzedaży']);
  });
});
