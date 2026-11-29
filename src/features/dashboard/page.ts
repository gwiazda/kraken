// The Pulpit (owner, 2026-11-29): the first tab, Kraken opens on it. Two blocks: "Do kontaktu" (who to call or write
// to, and why) and "Do zapłaty" (invoices issued and not paid). It reads Sales, Clients, Products, VAT and Contacts and
// works the rest out (rules.ts). The only thing it writes: "Skontaktowano" and "Odłóż" on a row (Contacts tab,
// modelContacts.ts), each with "Cofnij", plus "Opłacona" read back from Fakturownia (as Sales does).

import { localDate } from '../../core/dates';
import { formatPercent } from '../../domain/percent';
import { formatDate } from '../../core/dates';
import { busy, button, cardTable, el, infoTip, message } from '../../ui/dom';
import { googleErrorNodes, type ErrorDeps } from '../../ui/googleErrors';
import { isClientDeleted, type ClientsRepository } from '../clients';
import { DEFAULT_SETTINGS, readSettings, type CostsRepository } from '../costs';
import type { ProductsRepository } from '../products';
import { paidNote, readBackPaid, type SalesRepository } from '../sales';
import type { Fakturownia } from '../../core/fakturownia';
import { CONTACT_NOTE_MAX, SNOOZE_DAYS, contactFields, contactStates, type ContactKind, type ContactLog } from './modelContacts';
import type { ContactsRepository } from './repo';
import { FIRST_ORDER_FROM_DAYS, PAYMENT_DAYS, QUIET_DAYS, SAMPLE_FROM_DAYS, contactsToMake, dni, unpaidInvoices, type ContactRow } from './rules';

export interface DashboardPageDeps extends ErrorDeps {
  sales: SalesRepository;
  clients: ClientsRepository;
  products: ProductsRepository;
  costs: CostsRepository;
  /** "Skontaktowano" and "Odłóż" (owner, 2026-11-29). */
  contacts: ContactsRepository;
  whoAmI: () => Promise<string>;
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
  /** The last "Skontaktowano" or "Odłóż", shown on top with "Cofnij" until the next action or visit. */
  let undo: { text: string; contacts: ContactLog[] } | null = null;
  const OTHER = { label: 'Odśwież pulpit', action: () => load(true), mayHaveSaved: true };

  function lockPage(): void {
    for (const node of root.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) node.disabled = true;
  }

  /**
   * Writes inside the click (so a sign-in renewal can open Google's window), then reads the Pulpit again. `slot`
   * shows the spinner and, on a failure, Google's error with its buttons.
   */
  function save(action: () => Promise<{ text: string; contacts: ContactLog[] } | null>, slot: HTMLElement, retry: () => void): void {
    lockPage();
    slot.replaceChildren(busy('Zapisuję…'));
    deps.busy(true);
    deps
      .withGoogle(action)
      .finally(() => deps.busy(false))
      .then((done) => {
        undo = done;
        if (root.isConnected) load();
      })
      .catch((error: unknown) => {
        if (!root.isConnected || deps.isIgnorable(error)) return;
        const show = (e: unknown) => slot.replaceChildren(...googleErrorNodes(e, deps, { retry, retryLabel: 'Zaloguj się i zapisz', show, other: OTHER }));
        show(error);
      });
  }

  /** "Skontaktowano" or "Odłóż" for a row. */
  function act(row: ContactRow, kind: ContactKind, today: string, note: string, slot: HTMLElement): void {
    save(
      async () => {
        const stored = await deps.contacts.add(contactFields(row, kind, today, note), await deps.whoAmI(), deps.now());
        const text =
          kind === 'contacted' ? `Zapisano kontakt: ${row.who}.` : kind === 'snoozed' ? `Odłożono: ${row.who}, do ${formatDate(stored.until)}.` : `Bez przypomnień: ${row.who}. Przywrócisz w „Bez przypomnień” na dole listy.`;
        return { text, contacts: [stored] };
      },
      slot,
      () => act(row, kind, today, note, slot),
    );
  }

  /** Removes actions (soft delete): "Cofnij", and "Przywróć teraz" for a snoozed row. */
  function removeAll(list: readonly ContactLog[], slot: HTMLElement): void {
    save(
      async () => {
        for (const c of list) await deps.contacts.remove(c, deps.now());
        return null;
      },
      slot,
      () => removeAll(list, slot),
    );
  }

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
    const all = () => Promise.all([deps.sales.load(), deps.clients.load(), deps.products.load(), vat(), deps.contacts.load()]);
    (fromClick ? deps.withGoogle(all) : all())
      .then(([s, c, p, { vatTenths, problems }, k]) => {
        if (!root.isConnected) return;
        const today = localDate(deps.now());
        const clients = c.clients.map((x) => ({ id: x.id, name: x.name, deleted: isClientDeleted(x) }));
        const productName = (id: string) => p.products.find((x) => x.id === id)?.name;
        const clientName = (id: string) => c.clients.find((x) => x.id === id)?.name;
        const states = contactStates(k.contacts, today);
        const all = contactsToMake(s.sales, s.lines, clients, productName, today, states);
        const contacts = all.filter((r) => r.snoozedUntil === '' && !r.ignored);
        const snoozed = all.filter((r) => r.snoozedUntil !== '' && !r.ignored);
        // "Nie przypominaj": every such client or place, with or without a reason today (so it can always be brought back).
        const ignored = [...states.values()]
          .flatMap((st) => (st.ignored[0] ? [{ log: st.ignored[0], all: st.ignored }] : []))
          .map(({ log, all: logs }) => ({ who: log.clientId ? (clientName(log.clientId) ?? '? (nie ma takiego klienta)') : `${log.place} (nie jest klientem)`, logs }))
          .sort((a, b) => a.who.localeCompare(b.who, 'pl'));
        const unpaid = unpaidInvoices(s.sales, s.lines, clientName, vatTenths, today);
        const unreadable = s.problems.length + c.problems.length + k.problems.length > 0;

        const contactItem = (r: ContactRow) => {
          const actions = el('div', { class: 'contact-actions' });
          const normal = () =>
            actions.replaceChildren(
              button('Skontaktowano', ask, 'secondary'),
              button(`Odłóż na ${SNOOZE_DAYS} dni`, () => act(r, 'snoozed', today, '', actions), 'link'),
              button('Nie przypominaj', ignore, 'link'),
            );
          // For good, so asked once more (it can be undone in "Bez przypomnień").
          const ignore = () => {
            const no = button('Nie', normal, 'secondary');
            actions.replaceChildren(el('span', {}, `Nie przypominać o ${r.who}, dopóki nie przywrócisz? `), button('Tak, nie przypominaj', () => act(r, 'ignored', today, '', actions), 'primary'), no);
            no.focus();
          };
          // "Skontaktowano" asks for an optional note first (e.g. "zamówią w piątek").
          const ask = () => {
            const input = el('input', { type: 'text', maxlength: String(CONTACT_NOTE_MAX), placeholder: 'Notatka (nieobowiązkowa), np. zamówią w piątek', 'aria-label': `Notatka o kontakcie: ${r.who}` });
            const form = el('form', { class: 'contact-note' }, input, el('button', { type: 'submit', class: 'btn btn-primary' }, 'Zapisz'), button('Anuluj', normal, 'secondary'));
            form.addEventListener('submit', (event) => {
              event.preventDefault();
              act(r, 'contacted', today, input.value, actions);
            });
            actions.replaceChildren(form);
            input.focus();
          };
          normal();
          const last = r.lastContact;
          return el(
            'li',
            {},
            el('strong', {}, r.who),
            el('ul', {}, ...r.reasons.map((t) => el('li', {}, t))),
            ...(last ? [el('p', { class: 'muted small contact-last' }, `Ostatni kontakt: ${formatDate(last.date)}${last.note.trim() ? ` – ${last.note.trim()}` : ''}`)] : []),
            actions,
          );
        };

        const ignoredItem = (x: { who: string; logs: readonly ContactLog[] }) => {
          const slot = el('span', {}, button('Przywróć teraz', () => removeAll(x.logs, slot), 'link'));
          return el('li', {}, el('strong', {}, x.who), ' ', slot);
        };

        const snoozedItem = (r: ContactRow) => {
          const slot = el('span', {}, button('Przywróć teraz', () => removeAll(states.get(r.key)?.snoozes ?? [], slot), 'link'));
          return el('li', {}, el('strong', {}, r.who), ` – odłożony do ${formatDate(r.snoozedUntil)} `, slot);
        };

        const contactBlock = el(
          'section',
          { class: 'form-section dashboard-block' },
          el('h3', {}, `Do kontaktu${contacts.length > 0 ? ` (${contacts.length})` : ''}`),
          el(
            'p',
            { class: 'muted small' },
            `Klienci bez zamówienia od ${QUIET_DAYS} dni (albo dłużej niż zwykle), próbki bez zamówienia po ${SAMPLE_FROM_DAYS} dniach i pierwsze zamówienia sprzed ${FIRST_ORDER_FROM_DAYS} dni.`,
          ),
          // What the two buttons do (owner, 2026-11-29: "add some explanation what Odłóż does").
          el(
            'ul',
            { class: 'muted small contact-help' },
            el('li', {}, el('strong', {}, 'Skontaktowano'), ': zapisz, że kontakt był (z notatką, jeśli chcesz). Klient znika z listy i wraca dopiero wtedy, gdy powód znów będzie aktualny, licząc od dnia kontaktu (np. kolejne 30 dni bez zamówienia).'),
            el(
              'li',
              {},
              el('strong', {}, `Odłóż na ${SNOOZE_DAYS} dni`),
              `: ukryj klienta na 2 tygodnie, nie zapisując kontaktu, np. gdy jest na urlopie albo sam ma się odezwać. Po ${SNOOZE_DAYS} dniach wraca na listę, jeśli powód nadal jest aktualny. `,
              infoTip(`„Odłóż” niczego nie zapisuje o rozmowie: tylko chowa wiersz do wybranego dnia. Odłożonych klientów widać niżej, w „Odłożone”, i można ich przywrócić wcześniej.`),
            ),
            el('li', {}, el('strong', {}, 'Nie przypominaj'), ': klient nie pojawi się tu więcej, dopóki go nie przywrócisz, np. gdy zamknął lokal albo nie chce współpracy. Znajdziesz go niżej w „Bez przypomnień”, z przyciskiem „Przywróć teraz”.'),
          ),
          contacts.length === 0
            ? el('p', {}, 'Nikogo dziś: wszyscy klienci zamawiają na bieżąco.')
            : el('ul', { class: 'contact-list' }, ...contacts.map(contactItem)),
          ...(snoozed.length > 0
            ? [el('details', { class: 'small contact-snoozed' }, el('summary', {}, `Odłożone (${snoozed.length})`), el('ul', {}, ...snoozed.map(snoozedItem)))]
            : []),
          ...(ignored.length > 0
            ? [el('details', { class: 'small contact-snoozed' }, el('summary', {}, `Bez przypomnień (${ignored.length})`), el('ul', {}, ...ignored.map(ignoredItem)))]
            : []),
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

        const undoSlot = el('span', {});
        const undone = undo;
        if (undone) undoSlot.append(button('Cofnij', () => removeAll(undone.contacts, undoSlot), 'link'));
        render(
          el('h2', {}, 'Pulpit'),
          ...(note ? [message(note)] : []),
          ...(undone ? [el('p', { class: 'message muted', role: 'status' }, `${undone.text} `, undoSlot)] : []),
          ...problems.map((t) => message(t, 'error')),
          ...(unreadable ? [message('Kraken nie umie odczytać niektórych wierszy sprzedaży lub klientów, więc pulpit może być niepełny: szczegóły w zakładkach Sprzedaż i Klienci.', 'error')] : []),
          contactBlock,
          payBlock,
        );
        note = undefined; // shown once
        undo = null;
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
