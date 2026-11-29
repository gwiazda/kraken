// Reading back from Fakturownia which invoices Kraken issued are now paid, and setting those sales to "Opłacona"
// (owner, 2026-11-28). Shared by Sales and the Pulpit (owner, 2026-11-29: Kraken opens on the Pulpit, whose "Do
// zapłaty" must not list invoices already paid). If Fakturownia cannot be reached nothing changes: it is tried again
// the next time either page opens.

import type { Fakturownia } from '../../core/fakturownia';
import { count } from '../../core/polish';
import { invoiceIdsToAsk, paidUpdates } from './invoice';
import type { Sale } from './model';
import type { SalesRepository } from './repo';

export interface PaidSyncDeps {
  fakturownia: Pick<Fakturownia, 'readInvoices'>;
  repo: Pick<SalesRepository, 'update'>;
  now: () => Date;
  /** Kraken is writing to Google (true) or done (false). */
  busy: (on: boolean) => void;
}

/**
 * Asks Fakturownia about the invoices Kraken issued (batch after batch, gentle on Fakturownia), then writes "Opłacona"
 * to the sales whose invoice is paid. `onBatch`: each batch's answer as it arrives (Sales shows KSeF states from it).
 * Gives how many sales were written (also after a failure partway); never throws.
 */
export async function readBackPaid(
  sales: readonly Sale[],
  today: string,
  deps: PaidSyncDeps,
  onBatch?: (answer: Awaited<ReturnType<Fakturownia['readInvoices']>>) => void,
): Promise<number> {
  const chunks = invoiceIdsToAsk(sales, today);
  let written = 0;
  if (chunks.length === 0) return written;
  try {
    // Each batch is kept as it arrives, so a later one failing never hides what the earlier ones said.
    const states = [];
    for (const ids of chunks) {
      const answer = await deps.fakturownia.readInvoices(ids);
      states.push(...answer.states);
      onBatch?.(answer);
    }
    const updates = paidUpdates(sales, states);
    if (updates.length === 0) return written;
    deps.busy(true);
    try {
      for (const u of updates) {
        await deps.repo.update(u.sale, u.fields, deps.now());
        written += 1;
      }
    } finally {
      deps.busy(false);
    }
  } catch {
    // The rest is tried again the next time Sales or the Pulpit opens.
  }
  return written;
}

/** The note after sales were set to "Opłacona" from Fakturownia. */
export const paidNote = (written: number) => `Fakturownia: ${count(written, 'sprzedaż opłacona', 'sprzedaże opłacone', 'sprzedaży opłaconych')} (zmieniono na „Opłacona”).`;
