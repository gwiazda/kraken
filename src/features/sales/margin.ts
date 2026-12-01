// What an invoice earns (owner, 2026-12-01: "how much margin we have on it and how much złoty we earned").
// - Each line's cost of one bag is worked out from Products (beans with the roast loss, and packaging; the same cost a
//   product's page shows) and saved with the sale ("unit_cost_pln"), like the prices; once the invoice is issued the
//   saved costs stay, so a later, pricier delivery never changes an invoice already made.
// - Free bags cost coffee and earn nothing: their cost counts.
// - Shipping is passed on to the client: not in the earnings or the margin.
// - A sale saved before costs were saved (and the imported invoices) uses today's cost, marked as an estimate.
// No Google, no screen.

import { formatPln, moneyText } from '../../core/numbers';
import { marginText } from '../../domain/percent';
import { isBagSize } from '../../domain/bagSizes';
import { grossMarginPercent, roundGrosze } from '../../domain/prices';
import type { Sale, SaleLine } from './model';
import type { LineToPrice, SalePricing } from './pricing';

/** Today's cost of one bag of a product's size (grosze); undefined when it cannot be worked out. */
export type CostOf = (productId: string, grams: number) => number | undefined;

/** Builds a CostOf from Products' bag costs (per product id, per bag size), rounded to the grosz (as saved). */
export function costLookup(bagCosts: ReadonlyMap<string, Partial<Record<number, number>>>): CostOf {
  return (productId, grams) => {
    const cost = isBagSize(grams) ? bagCosts.get(productId)?.[grams] : undefined;
    return cost === undefined ? undefined : roundGrosze(cost);
  };
}

/** What a saved sale already has: whether its invoice is issued, and its lines' saved costs. */
export interface StoredCosts {
  readonly sale: Pick<Sale, 'status'>;
  readonly lines: readonly Pick<SaleLine, 'productId' | 'grams' | 'unitCostGrosze'>[];
}

/**
 * The cost of one bag to save with each line (null: cannot be worked out). Once the invoice is issued (or paid), a
 * line with the same product and size as a saved line with a cost keeps that cost (each saved line used once).
 */
export function lineCosts(lines: readonly LineToPrice[], costOf: CostOf, stored: StoredCosts | null = null): (number | null)[] {
  const issued = stored !== null && (stored.sale.status === 'issued' || stored.sale.status === 'paid');
  const kept = issued ? stored.lines.filter((l) => l.unitCostGrosze !== null) : [];
  const used = new Set<number>();
  return lines.map((line) => {
    if (line.grams === null || line.productId === '') return null;
    const k = kept.findIndex((saved, i) => !used.has(i) && saved.productId === line.productId && saved.grams === line.grams);
    const saved = kept[k];
    if (saved && saved.unitCostGrosze !== null) {
      used.add(k);
      return saved.unitCostGrosze;
    }
    return costOf(line.productId, line.grams) ?? null;
  });
}

/** The cells to save: each line's cost of one bag ('' when it cannot be worked out). */
export const costCells = (costs: readonly (number | null)[]): { unit_cost_pln: string }[] => costs.map((c) => ({ unit_cost_pln: c === null ? '' : moneyText(c) }));

export interface Earnings {
  /** The coffee sold, net (grosze; shipping not included). */
  readonly net: number;
  /** What the bags cost, free ones included (grosze). */
  readonly cost: number;
  /** net − cost (grosze; below 0 is a loss). */
  readonly earned: number;
  /** Gross margin in whole percent; null when nothing was sold (net 0). */
  readonly margin: number | null;
  /** True when a line had no saved cost and today's was used. */
  readonly estimated: boolean;
}

/**
 * What a sale earns, from its saved lines: null for a sample or own use, a sale with a line (not free) without a saved
 * price, or a line whose cost cannot be worked out even today. `costOf`: today's costs, for lines without a saved one.
 */
export function saleEarnings(sale: Pick<Sale, 'kind'>, lines: readonly SaleLine[], costOf: CostOf): Earnings | null {
  if (sale.kind !== 'sale' || lines.length === 0) return null;
  let net = 0;
  let cost = 0;
  let estimated = false;
  for (const l of lines) {
    if (l.bags === null || l.grams === null) return null;
    if (!l.free) {
      if (l.unitNetGrosze === null) return null;
      net += l.unitNetGrosze * l.bags;
    }
    let unit = l.unitCostGrosze;
    if (unit === null) {
      const today = costOf(l.productId, l.grams);
      if (today === undefined) return null;
      unit = today;
      estimated = true;
    }
    cost += unit * l.bags;
  }
  return { net, cost, earned: net - cost, margin: grossMarginPercent(net, cost), estimated };
}

/**
 * What the sale in the form earns now (its prices as they will be saved, and each line's cost as it will be saved):
 * null when a price or a cost is missing.
 */
export function earningsNow(lines: readonly LineToPrice[], pricing: SalePricing, costs: readonly (number | null)[]): Earnings | null {
  if (!pricing.complete || lines.length === 0) return null;
  let cost = 0;
  for (const [i, l] of lines.entries()) {
    const unit = costs[i];
    if (l.bags === null || unit === null || unit === undefined) return null;
    cost += unit * l.bags;
  }
  const net = pricing.totalNet;
  return { net, cost, earned: net - cost, margin: grossMarginPercent(net, cost), estimated: false };
}

/** "70,32 zł · 43 %", with "≈ " before an estimate (today's costs); '' for none. */
export function earningsText(e: Earnings | null): string {
  if (!e) return '';
  const margin = marginText(e.margin);
  return `${e.estimated ? '≈ ' : ''}${e.earned < 0 ? '−' : ''}${formatPln(Math.abs(e.earned))}${margin ? ` · ${margin}` : ''}`;
}

/** Several sales' earnings added up (the margin of the whole); null when there is none. */
export function addEarnings(list: readonly Earnings[]): Earnings | null {
  if (list.length === 0) return null;
  const net = list.reduce((s, e) => s + e.net, 0);
  const cost = list.reduce((s, e) => s + e.cost, 0);
  return { net, cost, earned: net - cost, margin: grossMarginPercent(net, cost), estimated: list.some((e) => e.estimated) };
}
