// The Sales section on a client's page (owner, 2026-11-28: "when I open a client's details I would like to know how
// much I sold to them, the list of invoices"): the totals, and each sale with its invoice, kg, amounts and what it
// earned (owner, 2026-12-01). It loads on its own (sales, VAT, today's bag costs), so the client form never waits for
// it. Read only.

import { count } from '../../core/polish';
import { formatPercent } from '../../domain/percent';
import { busy, cardTable, el, message } from '../../ui/dom';
import { DEFAULT_SETTINGS, readSettings, type CostsRepository } from '../costs';
import { clientSales } from './present';
import type { SalesRepository } from './repo';
import { loadCostOf, readOnce, type CostSources } from './costsLoad';

export interface ClientSalesDeps extends CostSources {
  repo: SalesRepository;
  costs: CostsRepository;
  withGoogle: <T>(action: () => Promise<T>) => Promise<T>;
  isSignedOut: (error: unknown) => boolean;
  isIgnorable: (error: unknown) => boolean;
  describeError: (error: unknown) => string;
  /** Google's error with its buttons (sign in again, try again), as on the rest of the client's page. */
  errorNodes: (error: unknown, retry: () => void, retryLabel: string, show: (e: unknown) => void, mayHaveSaved: boolean) => Node[];
}

export function clientSalesSection(client: { id: string; name: string }, deps: ClientSalesDeps): HTMLElement {
  const body = el('div', {}, busy('Wczytuję sprzedaż…'));
  const section = el('section', { class: 'form-section client-sales' }, el('h3', {}, 'Sprzedaż'), body);
  const show = (...children: (Node | string)[]) => body.replaceChildren(...children);

  function load(fromClick = false): void {
    show(busy('Wczytuję sprzedaż…'));
    // Only VAT comes from Packaging & discounts: if it cannot be read, the sales still show, with the default VAT (and
    // a note), as on the Sales page.
    const src = readOnce(deps); // Packaging & discounts read once for VAT and the costs
    const vat = () =>
      src.costs.load().then(
        (costs) => {
          const read = readSettings(costs.settings);
          return { vatTenths: read.settings.vatTenths, problems: read.problems };
        },
        (error: unknown) => {
          if (deps.isSignedOut(error) || deps.isIgnorable(error)) throw error;
          return { vatTenths: DEFAULT_SETTINGS.vatTenths, problems: [`Nie udało się wczytać stawki VAT (${deps.describeError(error)}), więc brutto liczone jest z ${formatPercent(DEFAULT_SETTINGS.vatTenths)}.`] };
        },
      );
    const all = () => Promise.all([deps.repo.load(), vat(), loadCostOf(src)]);
    (fromClick ? deps.withGoogle(all) : all())
      .then(([stored, { vatTenths, problems: vatProblems }, costed]) => {
        if (!section.isConnected) return; // the client's page was left meanwhile
        const problems = [...vatProblems, ...(costed.problem ? [costed.problem] : [])];
        const { rows, summary, incomplete } = clientSales(stored.sales, stored.lines, client.id, vatTenths, costed.costOf);
        // Rows of the Sales tabs Kraken could not read may belong to this client: the totals may then be too low.
        const notes = [
          ...problems.map((text) => message(text, 'error')),
          ...(stored.problems.length > 0 ? [message('Kraken nie umie odczytać niektórych wierszy sprzedaży, więc sumy mogą być niepełne: szczegóły w zakładce Sprzedaż.', 'error')] : []),
        ];
        if (rows.length === 0) return show(...notes, el('p', { class: 'muted small' }, `Nie ma jeszcze sprzedaży dla ${client.name}.`));
        const amount = (text: string) => el('td', { class: 'num nowrap' }, text || el('span', { class: 'muted' }, '—'));
        show(
          ...notes,
          el('p', { class: 'client-sales-total' }, el('strong', {}, summary)),
          ...(incomplete > 0 ? [message(`Nie w pełni wliczone do sum (brak zapisanych cen albo wiersz, którego Kraken nie umie odczytać): ${count(incomplete, 'sprzedaż', 'sprzedaże', 'sprzedaży')}, w tabeli z „—”. Otwórz w Sprzedaży, sprawdź i kliknij Zapisz.`)] : []),
          el(
            'div',
            { class: 'table-wrap' },
            cardTable(
              el(
                'table',
                { class: 'data-table' },
                el('thead', {}, el('tr', {}, ...['Data', 'Faktura', 'Stan', 'Kawa', 'Netto', 'Brutto', 'Marża brutto'].map((h, i) => el('th', { scope: 'col', ...(i >= 3 ? { class: 'num' } : {}) }, h)))),
                el(
                  'tbody',
                  {},
                  ...rows.map((r) =>
                    el(
                      'tr',
                      {},
                      el('td', { class: 'nowrap' }, r.date),
                      el(
                        'td',
                        { class: 'nowrap' },
                        r.invoice === ''
                          ? el('span', { class: 'muted' }, '—')
                          : r.sale.fakturowniaUrl
                            ? el('a', { href: r.sale.fakturowniaUrl, target: '_blank', rel: 'noopener noreferrer' }, r.invoice)
                            : r.invoice,
                      ),
                      el('td', {}, r.status),
                      amount(r.kg),
                      amount(r.net),
                      amount(r.gross),
                      amount(r.earned),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
      })
      .catch((error: unknown) => {
        if (deps.isIgnorable(error)) return;
        const again = (e: unknown) => show(...deps.errorNodes(e, () => load(true), 'Zaloguj się i pokaż sprzedaż', again, false));
        again(error);
      });
  }

  load();
  return section;
}
