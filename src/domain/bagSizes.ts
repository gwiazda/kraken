// Shared business constants: what Kraken knows about Krak's bags, used by several features (Packaging & discounts,
// Products, the Offer). Pure: no Google, no screen.
// Adding or removing a size is more than this list: the Products tab has a price column per size (a new migration),
// and the product form, the Offer's starting sizes and the "suggested retail price" size (250 g) name sizes too.

import { toDecimalText } from '../core/numbers';

/** The bag sizes, fixed (owner, 2026-11-16: always 250 g, 500 g and 1 kg), in grams. */
export const BAG_SIZES_G = [250, 500, 1000] as const;
export type BagSize = (typeof BAG_SIZES_G)[number];

/**
 * Smaller bags given away free with a sale (owner, 2026-12-10: "100g and 150g as well", only when "gratis" is ticked):
 * never sold, so no price column; one costs its coffee plus the 250 g bag's packaging (owner's choice, 2026-12-10).
 */
export const FREE_SMALL_SIZES_G = [100, 150] as const;

/** True for a size only a free bag of a sale can have (100 g, 150 g). */
export const isFreeSmallSize = (grams: number): boolean => (FREE_SMALL_SIZES_G as readonly number[]).includes(grams);

/** True for one of the bag sizes (e.g. a size read from a sheet or a form). */
export const isBagSize = (grams: number): grams is BagSize => (BAG_SIZES_G as readonly number[]).includes(grams);

/** For the screen and the offer: "250 g", "1 kg", "1,5 kg" (whole grams, as all sizes are). */
export function formatBagSize(grams: number): string {
  return grams >= 1000 ? `${toDecimalText(grams, 3).replace('.', ',')} kg` : `${grams} g`;
}
