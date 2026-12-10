import { describe, expect, it } from 'vitest';
import { formatPln } from '../../core/numbers';
import { addEarnings, costCells, costLookup, costsToSave, costsToShow, earningsNow, earningsText, lineCosts, saleEarnings } from './margin';
import { lineFromFields, saleFromFields } from './model';

// Made-up costs: KENIA 250 g costs 18,42 zł, 1 kg 66,10 zł; BURUNDI 250 g 20 zł.
const costOf = costLookup(new Map([['K', { 250: 1842, 1000: 6610 }], ['B', { 250: 2000 }]]));
const sale = (o: Record<string, string> = {}) => saleFromFields({ id: 'S1', date: '2026-12-01', kind: 'sale', client_id: 'C1', invoice_status: 'issued', ...o }, 2);
let row = 1;
const line = (o: Record<string, string>) =>
  lineFromFields({ id: `L${++row}`, sale_id: 'S1', position: '1', product_id: 'K', bag_size_g: '250', bags: '4', unit_price_net_pln: '41', free: '', ...o }, row);

describe('costLookup', () => {
  it('rounds a cost to the grosz (Products works it out exactly: 24,147 zł → 24,15 zł)', () => {
    const lookup = costLookup(new Map([['K', { 250: 2414.7 }]]));
    expect(lookup('K', 250)).toBe(2415);
    expect(lookup('K', 1000)).toBeUndefined();
    expect(lookup('K', 500)).toBeUndefined(); // not worked out
    expect(costLookup(new Map([['K', { 100: 1055.9 }]]))('K', 100)).toBe(1056); // a free 100 g bag
  });
});

describe('lineCosts', () => {
  const toPrice = [
    { productId: 'K', grams: 250, bags: 4, free: false },
    { productId: 'B', grams: 250, bags: 1, free: true }, // a free bag still costs
    { productId: 'K', grams: 500, bags: 1, free: false }, // no cost for that size
  ];

  it("takes today's cost of one bag for each line", () => {
    expect(lineCosts(toPrice, costOf)).toEqual([1842, 2000, null]);
    expect(costCells([1842, null])).toEqual([{ unit_cost_pln: '18.42' }, { unit_cost_pln: '' }]);
  });

  it('keeps what an issued invoice has saved, nothing included (an estimate stays one); a line added later gets today\'s', () => {
    const stored = { sale: { status: 'issued' as const }, lines: [{ productId: 'K', grams: 250, unitCostGrosze: 1500 }, { productId: 'B', grams: 250, unitCostGrosze: null }] };
    expect(lineCosts(toPrice, costOf, stored)).toEqual([1500, null, null]); // B was saved without a cost: still none
    expect(lineCosts([...toPrice, { productId: 'K', grams: 1000, bags: 1, free: false }], costOf, stored)).toEqual([1500, null, null, 6610]);
    expect(lineCosts(toPrice, costOf, { ...stored, sale: { status: 'to_issue' } })).toEqual([1842, 2000, null]); // not issued: worked out again
  });

  it('keeps the saved costs whatever the status when today\'s could not be read', () => {
    const stored = { sale: { status: 'to_issue' as const }, lines: [{ productId: 'K', grams: 250, unitCostGrosze: 1500 }] };
    expect(costsToSave(toPrice, costOf, stored, false)).toEqual([1500, null, null]);
    expect(costsToSave(toPrice, costOf, stored, true)).toEqual([1842, 2000, null]);
    expect(costsToSave(toPrice, costOf, null, false)).toEqual([null, null, null]);
  });

  it("shows the form's margin with today's cost where none will be saved, as an estimate", () => {
    expect(costsToShow(toPrice, [1500, null, null], costOf)).toEqual({ costs: [1500, 2000, null], estimated: true });
    expect(costsToShow(toPrice, [1500, 2000, null], costOf)).toEqual({ costs: [1500, 2000, null], estimated: false });
  });
});

describe('saleEarnings', () => {
  it('earns the net price minus the cost of every bag, free ones included; shipping is not counted', () => {
    const lines = [line({ unit_cost_pln: '18.42' }), line({ product_id: 'B', bags: '1', free: 'yes', unit_price_net_pln: '', unit_cost_pln: '20' })];
    // 4 × 41 = 164 zł net; cost 4 × 18,42 + 20 = 93,68 zł; earned 70,32 zł; margin 70,32 / 164 = 42,9 % → 43 %
    expect(saleEarnings(sale({ shipping_net_pln: '12.2' }), lines, costOf)).toEqual({ net: 16400, cost: 9368, earned: 7032, margin: 43, estimated: false });
  });

  it('counts a free 100 g bag at its cost (owner, 2026-12-10)', () => {
    const small = costLookup(new Map([['K', { 250: 1842, 100: 900 }]]));
    const lines = [line({ unit_cost_pln: '18.42' }), line({ bag_size_g: '100', bags: '2', free: 'yes', unit_price_net_pln: '', unit_cost_pln: '' })];
    // 164 zł net; cost 4 × 18,42 + 2 × 9,00 = 91,68 zł; estimated (the free bag had no saved cost).
    expect(saleEarnings(sale(), lines, small)).toEqual({ net: 16400, cost: 9168, earned: 7232, margin: 44, estimated: true });
  });

  it("uses today's cost for a line saved without one, and says it is an estimate", () => {
    expect(saleEarnings(sale(), [line({})], costOf)).toEqual({ net: 16400, cost: 7368, earned: 9032, margin: 55, estimated: true });
  });

  it('has none for a sample, an unpriced line, or a cost that cannot be worked out', () => {
    expect(saleEarnings(sale({ kind: 'sample', invoice_status: '' }), [line({})], costOf)).toBeNull();
    expect(saleEarnings(sale(), [line({ unit_price_net_pln: '' })], costOf)).toBeNull();
    expect(saleEarnings(sale(), [line({ bag_size_g: '500' })], costOf)).toBeNull();
    expect(saleEarnings(sale(), [], costOf)).toBeNull();
  });

  it('shows a loss as a negative margin', () => {
    expect(saleEarnings(sale(), [line({ unit_price_net_pln: '15', unit_cost_pln: '18.42' })], costOf)).toMatchObject({ earned: -1368, margin: -23 });
  });
});

describe('addEarnings', () => {
  it('adds sales up, the margin of the whole (not the average of margins)', () => {
    const a = { net: 10000, cost: 5000, earned: 5000, margin: 50, estimated: false };
    const b = { net: 30000, cost: 24000, earned: 6000, margin: 20, estimated: true };
    expect(addEarnings([a, b])).toEqual({ net: 40000, cost: 29000, earned: 11000, margin: 28, estimated: true }); // 11 000 / 40 000 = 27,5 → 28
    expect(addEarnings([])).toBeNull();
  });
});

describe('earningsNow and earningsText', () => {
  const toPrice = [{ productId: 'K', grams: 250, bags: 4, free: false }, { productId: 'B', grams: 250, bags: 1, free: true }];
  const pricing = { weightGrams: 1000, discountTenths: null, discountKept: false, totalNet: 16400, complete: true, lines: [] };

  it('works the form out with the costs that will be saved', () => {
    expect(earningsNow(toPrice, pricing, [1842, 2000])).toEqual({ net: 16400, cost: 9368, earned: 7032, margin: 43, estimated: false });
    expect(earningsNow(toPrice, pricing, [1842, null])).toBeNull();
    expect(earningsNow(toPrice, { ...pricing, complete: false }, [1842, 2000])).toBeNull();
  });

  it('writes earnings and margin, an estimate with ≈ and a loss with −', () => {
    expect(earningsText({ net: 16400, cost: 9368, earned: 7032, margin: 43, estimated: false })).toBe(`${formatPln(7032)} · 43 %`.replace(' %', '\u00a0%'));
    expect(earningsText({ net: 1500, cost: 1842, earned: -342, margin: -23, estimated: true })).toMatch(/^≈ −3,42\szł · −23\s%$/);
    expect(earningsText(null)).toBe('');
  });
});
