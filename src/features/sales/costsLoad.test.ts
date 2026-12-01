import { describe, expect, it } from 'vitest';
import { createKrakenSpreadsheet } from '../../schema';
import { fakeGoogleDrive } from '../../testing/fakeGoogleDrive';
import { sheetCostsRepository } from '../costs';
import { sheetLotsRepository } from '../lots';
import { sheetProductsRepository } from '../products';
import { sheetRoastsRepository } from '../roasts';
import { loadCostOf, readOnce } from './costsLoad';

// Made-up products and costs.
const now = new Date('2026-12-01T10:00:00.000Z');
const by = 'owner@example.com';

async function setup() {
  const google = fakeGoogleDrive();
  const { id } = await createKrakenSpreadsheet(google, now);
  const products = sheetProductsRepository(google, id);
  const costs = sheetCostsRepository(google, id);
  await costs.addBagCost({ bag_size_id: '250', item: 'Torebka', cost_net_pln: '1.5' }, by, now);
  await products.add({ name: 'KENIA', price_250_gross_pln: '59' }, by, now);
  const [kenia] = (await products.load()).products;
  if (!kenia) throw new Error('setup');
  await products.saveBeans(kenia.id, [{ position: '1', lot_id: '', planned_name: 'Kegwa', planned_price_per_kg_pln: '77', planned_roast_loss_percent: '', share_percent: '100' }], [], async () => by, now);
  const sources = { products, costs, lots: sheetLotsRepository(google, id), roasts: sheetRoastsRepository(google, id), isSignedOut: (e: unknown) => e === 'signed-out', isIgnorable: () => false, describeError: String };
  return { sources, kenia };
}

describe('loadCostOf', () => {
  it("gives today's cost of one bag, to the grosz", async () => {
    const { sources, kenia } = await setup();
    const { costOf, problem } = await loadCostOf(sources);
    expect(problem).toBe('');
    expect(costOf(kenia.id, 250)).toBe(2415); // 77 zł ÷ 0,85 per kg roasted, 250 g, + 1,50 zł packaging = 24,147 zł
    expect(costOf(kenia.id, 1000)).toBeUndefined();
  });

  it('goes on without costs, saying why, when they cannot be read; a sign-out is passed on', async () => {
    const { sources } = await setup();
    const failing = (error: unknown) => ({ ...sources, products: { ...sources.products, load: () => Promise.reject(error) } });
    const result = await loadCostOf(failing('Brak sieci'));
    expect(result.costOf('x', 250)).toBeUndefined();
    expect(result.problem).toBe('Nie udało się wczytać kosztów torebek (Brak sieci), więc marża brutto nie jest pokazana.');
    await expect(loadCostOf(failing('signed-out'))).rejects.toBe('signed-out');
  });
});

describe('readOnce', () => {
  it('reads Products and Packaging & discounts once however often asked', async () => {
    const { sources } = await setup();
    let reads = 0;
    const counted = { ...sources, products: { ...sources.products, load: () => ((reads += 1), sources.products.load()) }, costs: { ...sources.costs, load: () => ((reads += 1), sources.costs.load()) } };
    const once = readOnce(counted);
    await Promise.all([once.products.load(), once.costs.load(), loadCostOf(once)]);
    expect(reads).toBe(2);
  });
});
