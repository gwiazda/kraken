// Today's cost of one bag of each product and size (beans with the roast loss, and packaging; the same calculation as
// Products), for the margin (owner, 2026-12-01). Shared by Sales, a client's page and the Pulpit. If it cannot be read,
// the page still works, without the margin, and says why.

import type { CostsRepository } from '../costs';
import type { LotsRepository } from '../lots';
import { loadProductsWithCosts, type ProductsRepository } from '../products';
import type { RoastsRepository } from '../roasts';
import { costLookup, type CostOf } from './margin';

export interface CostSources {
  products: ProductsRepository;
  costs: CostsRepository;
  lots: LotsRepository;
  roasts: RoastsRepository;
  isSignedOut: (error: unknown) => boolean;
  isIgnorable: (error: unknown) => boolean;
  describeError: (error: unknown) => string;
}

/** Today's costs, or none with the sentence to show ('' when they were read). A sign-out is passed on. */
export function loadCostOf(sources: CostSources): Promise<{ costOf: CostOf; problem: string }> {
  return loadProductsWithCosts(sources).then(
    (found) => ({ costOf: costLookup(found.bagCosts), problem: '' }),
    (error: unknown) => {
      if (sources.isSignedOut(error) || sources.isIgnorable(error)) throw error;
      return { costOf: () => undefined, problem: `Nie udało się wczytać kosztów torebek (${sources.describeError(error)}), więc marża brutto nie jest pokazana.` };
    },
  );
}
