import { describe, expect, it } from 'vitest';
import { saleFromFields } from './model';
import { paidNote, readBackPaid } from './paidSync';

const sale = (row: number, o: Record<string, string> = {}) =>
  saleFromFields({ id: `S${row}`, date: '2026-11-10', kind: 'sale', client_id: 'C1', invoice_status: 'issued', invoice_date: '2026-11-10', fakturownia_id: String(100 + row), ...o }, row);
const state = (id: number, status: string) => ({ id, number: `${id}/11/2026`, status, paidDate: null, ksefStatus: null, ksefNumber: null });

describe('readBackPaid', () => {
  it('asks about Kraken\'s invoices and writes "Opłacona" to those paid, saying how many', async () => {
    const asked: number[][] = [];
    const written: string[] = [];
    const busy: boolean[] = [];
    const sales = [sale(2), sale(3), sale(4, { fakturownia_id: '' })]; // the third was not issued by Kraken
    const n = await readBackPaid(sales, '2026-11-29', {
      fakturownia: { readInvoices: async (ids) => (asked.push([...ids]), { states: [state(102, 'paid'), state(103, 'issued')], missing: [] }) },
      repo: { update: async (s, fields) => void written.push(`${s.id}:${fields['invoice_status']}`) },
      now: () => new Date('2026-11-29T12:00:00Z'),
      busy: (on) => void busy.push(on),
    });
    expect(asked).toEqual([[102, 103]]);
    expect(written).toEqual(['S2:paid']);
    expect(busy).toEqual([true, false]);
    expect(n).toBe(1);
    expect(paidNote(n)).toBe('Fakturownia: 1 sprzedaż opłacona (zmieniono na „Opłacona”).');
  });

  it('changes nothing and never throws when Fakturownia cannot be reached; asks nothing when there is nothing to ask', async () => {
    let asked = 0;
    const deps = {
      fakturownia: { readInvoices: async () => ((asked += 1), Promise.reject(new Error('offline'))) },
      repo: { update: async () => {} },
      now: () => new Date(),
      busy: () => {},
    };
    expect(await readBackPaid([sale(2)], '2026-11-29', deps)).toBe(0);
    expect(await readBackPaid([sale(3, { fakturownia_id: '' })], '2026-11-29', deps)).toBe(0);
    expect(asked).toBe(1);
  });
});
