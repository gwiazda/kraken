// The products with what one bag of each size costs (from their beans, the lots, the packaging and the roast loss),
// for other pages that show what a price earns (Clients: special prices). The same calculation as a product's page.

import { FREE_SMALL_SIZES_G } from '../../domain/bagSizes';
import { smallBagCost } from '../../domain/blend';
import type { CostsRepository, Discount } from '../costs';
import type { LotsRepository } from '../lots';
import type { RoastsRepository } from '../roasts';
import type { Product } from './model';
import { beansOf, formFromBean } from './modelBeans';
import { loadPlannerData } from './planner';
import { costing } from './present';
import { costsBySize } from './priceTable';
import type { ProductsRepository } from './repo';

export interface ProductsWithCosts {
  readonly products: Product[];
  /**
   * Per product id (not deleted ones): the cost of one bag per size, in grosze (a size missing: it cannot be worked
   * out); also the smaller free bags (100 g, 150 g: the coffee plus the 250 g packaging, `smallBagCost`).
   */
  readonly bagCosts: ReadonlyMap<string, Partial<Record<number, number>>>;
  readonly vatTenths: number;
  readonly discounts: Discount[];
  /** Why something could not be read (the products are still given, without costs then). */
  readonly problems: string[];
}

export async function loadProductsWithCosts(sources: {
  products: ProductsRepository;
  costs: CostsRepository;
  lots: LotsRepository;
  roasts: RoastsRepository;
  isSignedOut: (error: unknown) => boolean;
  isIgnorable: (error: unknown) => boolean;
  describeError: (error: unknown) => string;
}): Promise<ProductsWithCosts> {
  const [stored, data] = await Promise.all([sources.products.load(), loadPlannerData(sources)]);
  const bagCosts = new Map(
    stored.products.filter((p) => p.deletedAt === '').map((p) => {
      const made = costing(beansOf(stored.beans, p.id).map(formFromBean), data.beanLots, data.packaging, data.settings.vatTenths, data.settings.defaultLossTenths, p.prices);
      const sizes: Partial<Record<number, number>> = costsBySize(made.rows);
      const cost250 = sizes[250];
      const pack250 = data.packaging.get(250) ?? null;
      if (cost250 !== undefined && pack250 !== null) for (const g of FREE_SMALL_SIZES_G) sizes[g] = smallBagCost(cost250, pack250, g);
      return [p.id, sizes] as const;
    }),
  );
  return { products: stored.products, bagCosts, vatTenths: data.settings.vatTenths, discounts: data.discounts, problems: [...stored.problems, ...data.problems] };
}
