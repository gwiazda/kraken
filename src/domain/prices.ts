// Shared price rules (owner, 2026-11-16/17; docs/REQUIREMENTS.md sections 5 and 6), used by the cost calculation,
// Products and the Offer, so every page calculates a price the same way. Pure: no Google, no screen.
// Amounts are in grosze; calculations stay exact and are rounded only where a rule says so.
//
//   gross             = net × (1 + VAT)
//   suggested price   = a calculated gross rounded to whole złoty (half up)
//   wholesale net     = main gross ÷ (1 + VAT) × (1 − discount), rounded to whole złoty (half up)
//   wholesale gross   = wholesale net × (1 + VAT) (for the invoice)
//   gross margin      = (net price − cost) ÷ net price, in whole percent

/** Gross from net: net × (1 + VAT). VAT in tenths of a percent (230 = 23 %). */
export const grossOf = (net: number, vatTenths: number) => (net * (1000 + vatTenths)) / 1000;

/** Net from gross: gross ÷ (1 + VAT). */
export const netOf = (gross: number, vatTenths: number) => (gross * 1000) / (1000 + vatTenths);

/** A calculated amount rounded to the grosz, half up (for the screen). */
export const roundGrosze = (amount: number) => Math.round(amount + 1e-9);

/**
 * An invoice line's gross: its net total × (1 + VAT), rounded to the grosz, each line on its own (an invoice's gross
 * total is its lines' gross added up, as Fakturownia shows it).
 */
export const lineGross = (net: number, vatTenths: number) => roundGrosze(grossOf(net, vatTenths));

/**
 * An amount in grosze rounded to whole złoty, half up (74,50 → 75 zł; 74,49 → 74 zł). Gives grosze. It first rounds to
 * the grosz, as the screen shows it, so an amount shown as 74,50 zł always becomes 75 zł.
 */
export const roundToZloty = (amount: number) => roundGrosze(roundGrosze(amount) / 100) * 100;

/**
 * A product's discount with its cap (owner, 2026-12-04: one product should get at most 15 %, not 25 or 30 %): the
 * weight's discount, but never more than the product's maximum; no maximum (null) leaves it as it is.
 */
export const cappedDiscount = (tenths: number, maxTenths: number | null): number => (maxTenths === null ? tenths : Math.min(tenths, maxTenths));

/**
 * Discount tiers for a product with a highest discount: each at most that, and tiers that end up the same merged into
 * one (owner, 2026-12-04: no "triplicated values"). All the same: one tier without a name; some: their names joined
 * ("10–20 kg, 20+ kg"). `tiers` lowest first; `capped` says the tier's discount is lower than its own.
 */
export function cappedTiers(tiers: readonly { tenths: number; label: string }[], maxTenths: number | null): { tenths: number; label: string; capped: boolean }[] {
  if (maxTenths === null) return tiers.map((t) => ({ ...t, capped: false }));
  const runs: { tenths: number; labels: string[]; capped: boolean }[] = [];
  for (const tier of tiers) {
    const tenths = Math.min(tier.tenths, maxTenths);
    const last = runs[runs.length - 1];
    if (last && last.tenths === tenths) {
      last.labels.push(tier.label);
      last.capped = true;
    } else runs.push({ tenths, labels: [tier.label], capped: tenths < tier.tenths });
  }
  if (runs.length === 1 && tiers.length > 1) return [{ tenths: runs[0]?.tenths ?? 0, label: '', capped: true }];
  return runs.map((r) => ({ tenths: r.tenths, label: r.labels.filter((l) => l !== '').join(', '), capped: r.capped }));
}

/** A wholesale price: net rounded to whole złoty (what the customer is offered), and its gross for the invoice. */
export interface WholesalePrice {
  /** Grosze, a multiple of 100. */
  readonly net: number;
  /** Grosze, not rounded. */
  readonly gross: number;
}

/** The wholesale price from a main (retail) gross price, a discount and VAT (both in tenths of a percent). */
export function wholesalePrice(mainGrossGrosze: number, discountTenths: number, vatTenths: number): WholesalePrice {
  // Rounded once, from the exact amount (no amount before rounding is shown, so none to agree with).
  const net = roundGrosze((netOf(mainGrossGrosze, vatTenths) * (1000 - discountTenths)) / 100000) * 100;
  return { net, gross: grossOf(net, vatTenths) };
}

/**
 * Gross margin in whole percent (owner, 2026-11-19): the part of the price without VAT that is left for you after
 * the cost of the bag. 56 means: of every 100 zł without VAT, 56 zł is yours. Below 0 when the price does not cover
 * the cost. null when the price without VAT is 0 (no margin can be worked out).
 */
export function grossMarginPercent(netGrosze: number, costGrosze: number): number | null {
  if (!(netGrosze > 0)) return null;
  const exact = ((netGrosze - costGrosze) * 100) / netGrosze;
  // Half away from zero (42,5 → 43, −42,5 → −43), nudged like roundGrosze against float error; "|| 0": never "−0 %".
  return Math.sign(exact) * Math.round(Math.abs(exact) + 1e-9) || 0;
}
