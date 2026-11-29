// The Pulpit (owner, 2026-11-29): the first tab, Kraken opens on it. Two blocks: "Do kontaktu" (who to call or write
// to, and why) and "Do zapłaty" (invoices issued and not paid). Read only: it reads Sales, Clients, Products and VAT,
// works the rest out (rules.ts) and stores nothing.

import { localDate } from '../../core/dates';
import { formatPercent } from '../../domain/percent';
import { busy, cardTable, el, message } from '../../ui/dom';
import { googleErrorNodes, type ErrorDeps } from '../../ui/googleErrors';
import { isClientDeleted, type ClientsRepository } from '../clients';
import { DEFAULT_SETTINGS, readSettings, type CostsRepository } from '../costs';
import type { ProductsRepository } from '../products';
import { paidNote, readBackPaid, type SalesRepository } from '../sales';
import type { Fakturownia } from '../../core/fakturownia';
import { FIRST_ORDER_FROM_DAYS, PAYMENT_DAYS, QUIET_DAYS, SAMPLE_FROM_DAYS, contactsToMake, dni, unpaidInvoices } from './rules';

export interface DashboardPageDeps extends ErrorDeps {
  sales: SalesRepository;
  clients: ClientsRepository;
  products: ProductsRepository;
  costs: CostsRepository;
  /** To read back which invoices are paid (as Sales does), so "Do zapłaty" never lists a paid one. */
  fakturownia: Pick<Fakturownia, 'readInvoices'>;
  busy: (on: boolean) => void;
  withGoogle: <T>(action: () => Promise<T>) => Promise<T>;
  now: () => Date;
}

export function showDashboardPage(root: HTMLElement, deps: DashboardPageDeps, note?: string, fromClick = false): void {
  const render = (...children: (Node | string)[]) => root.replaceChildren(...children);
  /** Fakturownia is asked once per visit, in the background; the Pulpit is read again if a sale became paid. */
  let paidAsked = false;

  function load(fromClick = false): void {
    render(el('h2', {}, 'Pulpit'), el('p', {}, busy('Wczytuję…')));
    // Only VAT comes from Packaging & discounts: if it cannot be read, the Pulpit still shows (gross at the default).
    const vat = () =>
      deps.costs.load().then(
        (costs) => {
          const read = readSettings(costs.settings);
          return { vatTenths: read.settings.vatTenths, problems: read.problems };
        },
        (error: unknown) => {
          if (deps.isSignedOut(error) || deps.isIgnorable(error)) throw error;
          return { vatTenths: DEFAULT_SETTINGS.vatTenths, problems: [`Nie udało się wczytać stawki VAT (${deps.describeError(error)}), więc brutto liczone jest z ${formatPercent(DEFAULT_SETTINGS.vatTenths)}.`] };
        },
      );
    const all = () => Promise.all([deps.sales.load(), deps.clients.load(), deps.products.load(), vat()]);
    (fromClick ? deps.withGoogle(all) : all())
      .then(([s, c, p, { vatTenths, problems }]) => {
        if (!root.isConnected) return;
        const today = localDate(deps.now());
        const clients = c.clients.map((x) => ({ id: x.id, name: x.name, deleted: isClientDeleted(x) }));
        const productName = (id: string) => p.products.find((x) => x.id === id)?.name;
        const clientName = (id: string) => c.clients.find((x) => x.id === id)?.name;
        const contacts = contactsToMake(s.sales, s.lines, clients, productName, today);
        const unpaid = unpaidInvoices(s.sales, s.lines, clientName, vatTenths, today);
        const unreadable = s.problems.length + c.problems.length > 0;

        const contactBlock = el(
          'section',
          { class: 'form-section dashboard-block' },
          el('h3', {}, `Do kontaktu${contacts.length > 0 ? ` (${contacts.length})` : ''}`),
          el(
            'p',
            { class: 'muted small' },
            `Klienci bez zamówienia od ${QUIET_DAYS} dni (albo dłużej niż zwykle), próbki bez zamówienia po ${SAMPLE_FROM_DAYS} dniach i pierwsze zamówienia sprzed ${FIRST_ORDER_FROM_DAYS} dni.`,
          ),
          contacts.length === 0
            ? el('p', {}, 'Nikogo dziś: wszyscy klienci zamawiają na bieżąco.')
            : el(
                'ul',
                { class: 'contact-list' },
                ...contacts.map((r) => el('li', {}, el('strong', {}, r.who), el('ul', {}, ...r.reasons.map((t) => el('li', {}, t))))),
              ),
        );

        const payBlock = el(
          'section',
          { class: 'form-section dashboard-block' },
          el('h3', {}, 'Do zapłaty'),
          el('p', { class: 'muted small' }, `Faktury wystawione i jeszcze nieopłacone. Termin: ${PAYMENT_DAYS} dni od wystawienia.`),
          unpaid.rows.length === 0
            ? el('p', {}, 'Wszystkie faktury są opłacone.')
            : el(
                'div',
                {},
                el('p', {}, el('strong', {}, unpaid.summary)),
                el(
                  'div',
                  { class: 'table-wrap' },
                  cardTable(
                    el(
                      'table',
                      { class: 'data-table' },
                      el('thead', {}, el('tr', {}, ...['Faktura', 'Klient', 'Brutto', 'Termin'].map((h, i) => el('th', { scope: 'col', ...(i === 2 ? { class: 'num' } : {}) }, h)))),
                      el(
                        'tbody',
                        {},
                        ...unpaid.rows.map((r) =>
                          el(
                            'tr',
                            {},
                            el('td', { class: 'nowrap' }, r.sale.fakturowniaUrl ? el('a', { href: r.sale.fakturowniaUrl, target: '_blank', rel: 'noopener noreferrer' }, r.invoice) : r.invoice || '—'),
                            el('td', {}, r.who),
                            el('td', { class: 'num nowrap' }, r.gross || el('span', { class: 'muted' }, '—')),
                            el(
                              'td',
                              { class: 'nowrap' },
                              r.due || '—',
                              ...(r.overdueDays > 0 ? [' ', el('span', { class: 'badge badge-warn' }, `${dni(r.overdueDays)} po terminie`)] : []),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
        );

        render(
          el('h2', {}, 'Pulpit'),
          ...(note ? [message(note)] : []),
          ...problems.map((t) => message(t, 'error')),
          ...(unreadable ? [message('Kraken nie umie odczytać niektórych wierszy sprzedaży lub klientów, więc pulpit może być niepełny: szczegóły w zakładkach Sprzedaż i Klienci.', 'error')] : []),
          contactBlock,
          payBlock,
        );
        note = undefined; // shown once
        if (!paidAsked) {
          paidAsked = true;
          void readBackPaid(s.sales, today, { ...deps, repo: deps.sales }).then((written) => {
            if (written === 0 || !root.isConnected) return;
            note = paidNote(written);
            load();
          });
        }
      })
      .catch((error: unknown) => {
        if (!root.isConnected || deps.isIgnorable(error)) return;
        const show = (e: unknown) =>
          render(
            el('h2', {}, 'Pulpit'),
            ...googleErrorNodes(e, deps, { retry: () => load(), retryLabel: 'Zaloguj się i pokaż pulpit', show, signedOutNote: 'Nic nie zostało utracone.', other: { label: 'Spróbuj ponownie', action: () => load(true), mayHaveSaved: false } }),
          );
        show(error);
      });
  }

  load(fromClick);
}
