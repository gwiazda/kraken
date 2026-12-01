// The Pulpit (owner, 2026-11-29): the first tab, Kraken opens on it. Two blocks: "Do kontaktu" (who to call or write
// to, and why) and "Do zapłaty" (invoices issued and not paid). It reads Sales, Clients, Products, VAT and Contacts and
// works the rest out (rules.ts). What it writes: "Skontaktowano", "Odłóż" and "Nie przypominaj" on a row (Contacts
// tab, modelContacts.ts), each undone by a soft delete, plus "Opłacona" read back from Fakturownia (as Sales does).

import { formatDate, localDate } from '../../core/dates';
import { formatPercent } from '../../domain/percent';
import { busy, button, cardTable, el, infoTip, message } from '../../ui/dom';
import { googleErrorNodes, type ErrorDeps } from '../../ui/googleErrors';
import { isClientDeleted, type ClientsRepository } from '../clients';
import { DEFAULT_SETTINGS, readSettings, type CostsRepository } from '../costs';
import type { ProductsRepository } from '../products';
import { loadCostOf, paidNote, readBackPaid, readOnce, type CostSources, type SalesRepository } from '../sales';
import type { Fakturownia } from '../../core/fakturownia';
import { CONTACT_NOTE_MAX, SNOOZE_DAYS, contactFields, contactStates, type ContactKind, type ContactLog } from './modelContacts';
import type { ContactsRepository } from './repo';
import { FIRST_ORDER_FROM_DAYS, PAYMENT_DAYS, QUIET_DAYS, SAMPLE_FROM_DAYS, contactsToMake, dni, monthEarnings, unpaidInvoices, type ContactRow } from './rules';

export interface DashboardPageDeps extends ErrorDeps, CostSources {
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
  /** A save is running: the Pulpit is not redrawn under it (the save redraws it when done). */
  let saving = false;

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
    saving = true;
    deps.busy(true);
    deps
      .withGoogle(action)
      .finally(() => {
        saving = false;
        deps.busy(false);
      })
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

  /** "Skontaktowano", "Odłóż" or "Nie przypominaj" for a row, dated the day of the click. */
  function act(row: ContactRow, kind: ContactKind, note: string, slot: HTMLElement): void {
    save(
      async () => {
        const stored = await deps.contacts.add(contactFields(row, kind, localDate(deps.now()), note), await deps.whoAmI(), deps.now());
        const text =
          kind === 'contacted' ? `Zapisano kontakt: ${row.who}.` : kind === 'snoozed' ? `Odłożono: ${row.who}, do ${formatDate(stored.until)}.` : `Nie przypominam: ${row.who}.`;
        return { text, contacts: [stored] };
      },
      slot,
      () => act(row, kind, note, slot),
    );
  }

  /** Removes actions (soft delete): "Cofnij", and "Przywróć teraz" for a snoozed row. */
  function removeAll(list: readonly ContactLog[], slot: HTMLElement): void {
    save(
      async () => {
        await deps.contacts.removeMany(list, deps.now());
        return null;
      },
      slot,
      () => removeAll(list, slot),
    );
  }

  function load(fromClick = false): void {
    render(el('h2', {}, 'Pulpit'), el('p', {}, busy('Wczytuję…')));
    // Only VAT comes from Packaging & discounts: if it cannot be read, the Pulpit still shows (gross at the default).
    const src = readOnce(deps); // Products and Packaging & discounts read once for the page and the costs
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
    // If the Contacts tab cannot be read, the Pulpit still shows (without what was done about contacts), with a note.
    const contactLog = () =>
      deps.contacts.load().catch((error: unknown) => {
        if (deps.isSignedOut(error) || deps.isIgnorable(error)) throw error;
        return { contacts: [], problems: [`Nie udało się wczytać zakładki „Contacts” (${deps.describeError(error)}), więc nie widać, z kim już był kontakt ani kogo odłożono.`] };
      });
    const all = () => Promise.all([deps.sales.load(), deps.clients.load(), src.products.load(), vat(), contactLog(), loadCostOf(src)]);
    (fromClick ? deps.withGoogle(all) : all())
      .then(([s, c, p, { vatTenths, problems }, k, costed]) => {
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
          .flatMap((st) => {
            const newest = [...st.ignored].sort((x, y) => y.date.localeCompare(x.date) || y.row - x.row)[0];
            return newest ? [{ log: newest, all: st.ignored }] : [];
          })
          .map(({ log, all: logs }) => ({ who: log.clientId ? (clientName(log.clientId) ?? '? (nie ma takiego klienta)') : `${log.place} (nie jest klientem)`, logs }))
          .sort((a, b) => a.who.localeCompare(b.who, 'pl'));
        const unpaid = unpaidInvoices(s.sales, s.lines, clientName, vatTenths, today);
        const unreadable = s.problems.length + c.problems.length > 0;

        const noteLine = (log: ContactLog | null, label: string) =>
          log ? `${label}: ${formatDate(log.date)}${log.note.trim() ? ` – ${log.note.trim()}` : ''}` : '';

        // One line per client (owner, 2026-11-29: "more compact"): click it for the reasons, the last contact and the
        // three buttons. Each button first opens a note (owner: "clicking each button should open the notes").
        const contactItem = (r: ContactRow) => {
          const actions = el('div', { class: 'contact-actions' });
          const ACTIONS: readonly { kind: ContactKind; label: string; save: string; hint: string }[] = [
            { kind: 'contacted', label: 'Skontaktowano', save: 'Zapisz kontakt', hint: 'np. zamówią w piątek' },
            { kind: 'snoozed', label: `Odłóż na ${SNOOZE_DAYS} dni`, save: `Odłóż na ${SNOOZE_DAYS} dni`, hint: 'np. urlop do 10.12' },
            { kind: 'ignored', label: 'Nie przypominaj', save: 'Tak, nie przypominaj', hint: 'np. zamknęli lokal' },
          ];
          const normal = () => actions.replaceChildren(...ACTIONS.map((a, i) => button(a.label, () => withNote(a), i === 0 ? 'secondary' : 'link')));
          const withNote = (a: (typeof ACTIONS)[number]) => {
            const input = el('input', { type: 'text', maxlength: String(CONTACT_NOTE_MAX), placeholder: `Notatka (nieobowiązkowa), ${a.hint}`, 'aria-label': `Notatka: ${a.label}, ${r.who}` });
            const form = el('form', { class: 'contact-note' }, input, el('button', { type: 'submit', class: 'btn btn-primary' }, a.save), button('Anuluj', normal, 'secondary'));
            form.addEventListener('submit', (event) => {
              event.preventDefault();
              act(r, a.kind, input.value, actions);
            });
            actions.replaceChildren(...(a.kind === 'ignored' ? [el('p', { class: 'small' }, `${r.who} nie pojawi się tu więcej, dopóki nie przywrócisz.`)] : []), form);
            input.focus();
          };
          normal();
          const last = noteLine(r.lastContact, 'Ostatni kontakt');
          return el(
            'li',
            {},
            el(
              'details',
              { class: 'contact-row' },
              el('summary', {}, el('strong', {}, r.who), el('span', { class: 'contact-short' }, r.short)),
              el('div', { class: 'contact-body' }, el('ul', { class: 'small' }, ...r.reasons.map((t) => el('li', {}, t))), ...(last ? [el('p', { class: 'muted small' }, last)] : []), actions),
            ),
          );
        };

        const putBack = (logs: readonly ContactLog[]) => {
          const slot = el('span', {}, button('Przywróć teraz', () => removeAll(logs, slot), 'link'));
          return slot;
        };
        const ignoredItem = (x: { who: string; logs: readonly ContactLog[] }) => {
          const note = x.logs[0]?.note.trim() ?? '';
          return el('li', {}, el('strong', {}, x.who), note ? ` – ${note} ` : ' ', putBack(x.logs));
        };
        const snoozedItem = (r: ContactRow) => {
          const logs = states.get(r.key)?.snoozes ?? [];
          const note = logs.find((l) => l.until === r.snoozedUntil)?.note.trim() ?? '';
          return el('li', {}, el('strong', {}, r.who), ` – do ${formatDate(r.snoozedUntil)}${note ? `: ${note}` : ''} `, putBack(logs));
        };

        // The explanation behind an ⓘ (owner, 2026-11-29: "the instruction is not the most important").
        const contactHelp = infoTip(
          `Na liście: klienci bez zamówienia od ${QUIET_DAYS} dni (albo dłużej niż zwykle), próbki bez zamówienia po ${SAMPLE_FROM_DAYS} dniach i pierwsze zamówienia sprzed ${FIRST_ORDER_FROM_DAYS} dni. Kliknij klienta, aby zobaczyć szczegóły. ` +
            `Skontaktowano: zapisuje kontakt (z notatką); klient wraca dopiero, gdy powód znów będzie aktualny, licząc od dnia kontaktu. ` +
            `Odłóż na ${SNOOZE_DAYS} dni: chowa klienta na 2 tygodnie bez zapisywania kontaktu (np. urlop); potem wraca, jeśli powód nadal jest aktualny. ` +
            `Nie przypominaj: klient nie pojawi się tu więcej, dopóki go nie przywrócisz w „Bez przypomnień”.`,
        );

        const hidden = [
          ...(snoozed.length > 0 ? [el('details', { class: 'contact-hidden' }, el('summary', {}, `Odłożone (${snoozed.length})`), el('ul', {}, ...snoozed.map(snoozedItem)))] : []),
          ...(ignored.length > 0 ? [el('details', { class: 'contact-hidden' }, el('summary', {}, `Bez przypomnień (${ignored.length})`), el('ul', {}, ...ignored.map(ignoredItem)))] : []),
        ];
        const contactBlock = el(
          'section',
          { class: 'form-section dashboard-block' },
          el('h3', {}, `Do kontaktu${contacts.length > 0 ? ` (${contacts.length})` : ''} `, contactHelp),
          contacts.length === 0 ? el('p', {}, 'Nikogo dziś: wszyscy klienci zamawiają na bieżąco.') : el('ul', { class: 'contact-list' }, ...contacts.map(contactItem)),
          ...(hidden.length > 0 ? [el('div', { class: 'small contact-hidden-row' }, ...hidden)] : []),
        );

        // One line; the invoices open on a click.
        const payBlock = el(
          'section',
          { class: 'form-section dashboard-block' },
          el('h3', {}, 'Do zapłaty ', infoTip(`Faktury wystawione i jeszcze nieopłacone. Termin: ${PAYMENT_DAYS} dni od wystawienia (faktura wystawiona ręcznie w Fakturowni mogła mieć inny). Opłacenie Kraken sprawdza w Fakturowni przy każdym otwarciu.`)),
          unpaid.rows.length === 0
            ? el('p', {}, 'Wszystkie faktury są opłacone.')
            : el(
                'details',
                { class: 'pay-details' },
                el('summary', {}, el('strong', {}, unpaid.summary)),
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

        // This month's and last month's earnings (owner, 2026-12-01), one short line.
        // A block like the others (owner, 2026-12-01: "the same colour as the other headers").
        const earnedLine = el(
          'section',
          { class: 'form-section dashboard-block' },
          el(
            'h3',
            {},
            'Marża brutto ',
            infoTip('Marża brutto ze sprzedaży w danym miesiącu (według daty sprzedaży), jak w zakładce Produkty: cena netto minus koszt torebek (kawa z ubytkiem przy paleniu i opakowanie), także gratisów, w złotych, i jaka to część ceny netto (%). Przed innymi kosztami, np. energii czy czasu. Przesyłka się nie liczy. „≈”: wśród nich są sprzedaże sprzed zapisywania kosztów, liczone dzisiejszym kosztem.'),
          ),
          el(
            'p',
            { class: 'dashboard-earned' },
            ...(costed.problem
              ? [el('span', { class: 'muted' }, 'nie da się policzyć (koszty torebek się nie wczytały)')]
              : monthEarnings(s.sales, s.lines, costed.costOf, today).map((t) => el('strong', {}, t))),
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
          ...k.problems.map((t) => message(t, 'error')),
          contactBlock,
          payBlock,
          // At the bottom (owner, 2026-12-01): who to contact comes first.
          earnedLine,
        );
        note = undefined; // shown once
        undo = null;
        if (!paidAsked) {
          paidAsked = true;
          void readBackPaid(s.sales, today, { ...deps, repo: deps.sales }).then((written) => {
            if (written === 0 || !root.isConnected) return;
            note = paidNote(written);
            if (!saving) load(); // otherwise the save's own redraw shows it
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
