// The Sales section on a client's page (owner, 2026-11-28: "when I open a client's details I would like to know how
// much I sold to them, the list of invoices"): the totals, and each sale with its invoice, kg and amounts. It loads on
// its own (sales, and VAT from Packaging & discounts), so the client form never waits for it. Read only.

import { count } from '../../core/polish';
import { busy, cardTable, el, message } from '../../ui/dom';
import { readSettings, type CostsRepository } from '../costs';
import { clientSales } from './present';
import type { SalesRepository } from './repo';

export interface ClientSalesDeps {
  repo: SalesRepository;
  costs: CostsRepository;
  withGoogle: <T>(action: () => Promise<T>) => Promise<T>;
  isIgnorable: (error: unknown) => boolean;
  /** Google's error with its buttons (sign in again, try again), as on the rest of the client's page. */
  errorNodes: (error: unknown, retry: () => void, retryLabel: string, show: (e: unknown) => void, mayHaveSaved: boolean) => Node[];
}

/** Until Packaging & discounts says otherwise (as on the Sales page). */
const DEFAULT_VAT_TENTHS = 230;

export function clientSalesSection(client: { id: string; name: string }, deps: ClientSalesDeps): HTMLElement {
  const body = el('div', {}, busy('Wczytuję sprzedaż…'));
  const section = el('section', { class: 'form-section client-sales' }, el('h3', {}, 'Sprzedaż'), body);
  const show = (...children: (Node | string)[]) => body.replaceChildren(...children);

  function load(fromClick = false): void {
    show(busy('Wczytuję sprzedaż…'));
    const all = () => Promise.all([deps.repo.load(), deps.costs.load()]);
    (fromClick ? deps.withGoogle(all) : all())
      .then(([stored, costs]) => {
        if (!section.isConnected) return; // the client's page was left meanwhile
        const vatTenths = readSettings(costs.settings).settings.vatTenths ?? DEFAULT_VAT_TENTHS;
        const { rows, summary, unpriced } = clientSales(stored.sales, stored.lines, client.id, vatTenths);
        if (rows.length === 0) return show(el('p', { class: 'muted small' }, `Nie ma jeszcze sprzedaży dla ${client.name}.`));
        const amount = (text: string) => el('td', { class: 'num nowrap' }, text || el('span', { class: 'muted' }, '—'));
        show(
          el('p', { class: 'client-sales-total' }, el('strong', {}, summary)),
          ...(unpriced > 0 ? [message(`Bez zapisanych cen, więc poza kwotami: ${count(unpriced, 'sprzedaż', 'sprzedaże', 'sprzedaży')}. Otwórz w Sprzedaży i kliknij Zapisz.`)] : []),
          el(
            'div',
            { class: 'table-wrap' },
            cardTable(
              el(
                'table',
                { class: 'data-table' },
                el('thead', {}, el('tr', {}, ...['Data', 'Faktura', 'Stan', 'Kawa', 'Netto', 'Brutto'].map((h, i) => el('th', { scope: 'col', ...(i >= 3 ? { class: 'num' } : {}) }, h)))),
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
