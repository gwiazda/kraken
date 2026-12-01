// The Pulpit's rules (owner, 2026-11-29: "a one stop shop to see the most important information"; REQUIREMENTS
// section 8). Two blocks, both worked out from the sales as saved, nothing stored:
// - "Do kontaktu": clients worth a call or a message, each with its reasons: no order for a while, a sample with no
//   order since, a first order a week ago. Plain rules from dates (owner, 2026-11-28: few orders yet, so no guessing);
// - "Do zapłaty": invoices issued and not paid, the oldest past due first.
// Pure: no Google, no screen.

import { addDays, daysBetween, formatDate, isValidDate } from '../../core/dates';
import { formatPln } from '../../core/numbers';
import { count } from '../../core/polish';
import { formatBagSize } from '../../domain/bagSizes';
import { addEarnings, earningsText, isSaleDeleted, linesOf, saleEarnings, savedTotals, type CostOf, type Sale, type SaleLine } from '../sales';
import { contactKey, type ContactLog, type ContactState } from './modelContacts';

/** No order for this many days: worth a call (a client with fewer than 3 orders). */
export const QUIET_DAYS = 30;
/** With 3 or more orders, the client's own rhythm: quiet after 1.5 × their usual gap, but never before 14 days. */
const RHYTHM_FACTOR = 1.5;
const RHYTHM_MIN_DAYS = 14;
/**
 * Sales within a week of an order's first day count as that one order (owner's data, 2026-11-29: one order was
 * invoiced in five invoices over a week), so "usually orders every 2 days" never comes from that.
 */
export const SAME_ORDER_DAYS = 7;
/** A sample with no order since: shown from 7 days after it was left until 60 days (then it is old news). */
export const SAMPLE_FROM_DAYS = 7;
export const SAMPLE_UNTIL_DAYS = 60;
/** A first order: ask how the coffee is going, from 7 to 21 days after it (later, the quiet rule takes over). */
export const FIRST_ORDER_FROM_DAYS = 7;
export const FIRST_ORDER_UNTIL_DAYS = 21;
/** Days to pay an invoice (as Kraken issues them; docs/FAKTUROWNIA.md). */
export const PAYMENT_DAYS = 14;

export interface ClientRef {
  readonly id: string;
  readonly name: string;
  readonly deleted: boolean;
}

export interface ContactRow {
  /** Who it is about, for "Skontaktowano" and "Odłóż": a client (`clientId`), or a place that is not a client. */
  readonly key: string;
  readonly clientId: string;
  readonly place: string;
  /** The client's name, or a place typed in for a sample ("Café X (nie jest klientem)"). */
  readonly who: string;
  /** One sentence each, e.g. "Brak zamówienia od 48 dni (ostatnie 12.10.2026)". */
  readonly reasons: readonly string[];
  /** The longest wait among the reasons, in days: the list shows the longest first. */
  readonly days: number;
  /** That reason in a few words, for the row's one line: "48 dni bez zamówienia", "próbka 11 dni temu" (+ "+1"). */
  readonly short: string;
  /** The last contact made with them ("Skontaktowano"), shown on the row; null when none. */
  readonly lastContact: ContactLog | null;
  /** Hidden from the list until this day ("Odłóż"); '' when not snoozed. */
  readonly snoozedUntil: string;
  /** "Nie przypominaj": never on the list until brought back. */
  readonly ignored: boolean;
}

/** "1 dzień", "5 dni". */
export const dni = (n: number) => count(n, 'dzień', 'dni', 'dni');

/** The middle value (for an even count, the lower of the two middle ones, rounded down: a cautious rhythm). */
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ?? 0;

/**
 * Who to contact today, longest wait first. `clients`: Klienci (a deleted client is left out); `productName` for
 * a sample's coffee; `today` YYYY-MM-DD; `contacts`: what was done about each (modelContacts.ts): a contact made
 * counts like an order for the quiet rule (the days start again from it) and settles the samples and the first order
 * before it; a snoozed or ignored row is still given, with `snoozedUntil` / `ignored` (the Pulpit leaves it out).
 */
export function contactsToMake(
  sales: readonly Sale[],
  lines: readonly SaleLine[],
  clients: readonly ClientRef[],
  productName: (id: string) => string | undefined,
  today: string,
  contacts: ReadonlyMap<string, ContactState> = new Map(),
): ContactRow[] {
  // A sale dated later than today (an order for next week) still counts as ordered: no reason then. A date Kraken
  // cannot read is left out (Sales lists it as a problem).
  const active = sales.filter((s) => !isSaleDeleted(s) && isValidDate(s.date));
  const rows = new Map<string, { key: string; clientId: string; place: string; who: string; reasons: string[]; days: number; short: string }>();
  const add = (who: { clientId: string; place: string; name: string }, reason: string, short: string, days: number) => {
    const key = contactKey(who.clientId, who.place);
    const row = rows.get(key) ?? { key, clientId: who.clientId, place: who.place, who: who.name, reasons: [], days: -1, short: '' };
    row.reasons.push(reason);
    if (days > row.days) {
      row.days = days;
      row.short = short;
    }
    rows.set(key, row);
  };
  /** The day of the last contact made with them, or ''. */
  const contactedOn = (key: string) => contacts.get(key)?.lastContact?.date ?? '';

  for (const client of clients) {
    if (client.deleted) continue;
    const dates = active.filter((s) => s.kind === 'sale' && s.clientId === client.id).map((s) => s.date).sort();
    const last = dates[dates.length - 1];
    if (last === undefined) continue;
    // The orders: the day each began. A sale within SAME_ORDER_DAYS of that day belongs to the same order (measured
    // from the order's first day, so a client ordering every few days is never one endless order).
    const orders: string[] = [];
    for (const d of dates) {
      const started = orders[orders.length - 1];
      if (started === undefined || daysBetween(started, d) > SAME_ORDER_DAYS) orders.push(d);
    }
    const who = { clientId: client.id, place: '', name: client.name };
    const contacted = contactedOn(client.id);
    const days = daysBetween(last, today);
    if (orders.length === 1 && days >= FIRST_ORDER_FROM_DAYS && days <= FIRST_ORDER_UNTIL_DAYS) {
      if (contacted < last) add(who, `Pierwsze zamówienie ${dni(days)} temu (${formatDate(last)}): zapytaj, jak smakuje kawa.`, `pierwsze zamówienie ${dni(days)} temu`, days);
      continue;
    }
    const gaps = orders.slice(1).map((d, i) => daysBetween(orders[i] ?? d, d));
    const usual = orders.length >= 3 ? median(gaps) : null;
    const quietAfter = usual === null ? QUIET_DAYS : Math.max(RHYTHM_MIN_DAYS, Math.round(usual * RHYTHM_FACTOR));
    // A contact made after the last order starts the days again: the row comes back when it is quiet since then too.
    const since = contacted > last ? contacted : last;
    if (daysBetween(since, today) >= quietAfter) {
      add(who, `Brak zamówienia od ${dni(days)} (ostatnie ${formatDate(last)})${usual === null ? '' : `, zwykle zamawia co ok. ${dni(usual)}`}.`, `${dni(days)} bez zamówienia`, days);
    }
  }

  const clientById = new Map(clients.map((c) => [c.id, c]));
  for (const sample of active) {
    if (sample.kind !== 'sample') continue;
    const days = daysBetween(sample.date, today);
    if (days < SAMPLE_FROM_DAYS || days > SAMPLE_UNTIL_DAYS) continue;
    const what = linesOf(lines, sample.id)
      .map((l) => `${productName(l.productId) ?? '?'}${l.grams === null ? '' : ` ${formatBagSize(l.grams)}`}`)
      .join(', ');
    const reason = `Próbka ${dni(days)} temu (${formatDate(sample.date)}${what ? `, ${what}` : ''}), bez zamówienia od tego czasu.`;
    const short = `próbka ${dni(days)} temu, bez zamówienia`;
    if (sample.clientId) {
      const client = clientById.get(sample.clientId);
      if (!client || client.deleted) continue;
      const orderedSince = active.some((s) => s.kind === 'sale' && s.clientId === client.id && s.date >= sample.date);
      if (!orderedSince && contactedOn(client.id) < sample.date) add({ clientId: client.id, place: '', name: client.name }, reason, short, days);
    } else if (sample.place.trim() !== '') {
      const place = sample.place.trim();
      if (contactedOn(contactKey('', place)) < sample.date) add({ clientId: '', place, name: `${place} (nie jest klientem)` }, reason, short, days);
    }
  }

  return [...rows.values()]
    .map((r) => {
      const state = contacts.get(r.key);
      const more = r.reasons.length > 1 ? ` (+${r.reasons.length - 1})` : '';
      return { ...r, short: `${r.short}${more}`, lastContact: state?.lastContact ?? null, snoozedUntil: state?.snoozedUntil ?? '', ignored: (state?.ignored.length ?? 0) > 0 };
    })
    .sort((a, b) => b.days - a.days || a.who.localeCompare(b.who, 'pl'));
}

export interface UnpaidRow {
  readonly sale: Sale;
  readonly who: string;
  readonly invoice: string;
  /** "430,97 zł"; '' when the sale has no saved prices. */
  readonly gross: string;
  /** "08.12.2026"; '' without an invoice date. */
  readonly due: string;
  /** Days past the due date (0 when not yet due or unknown). */
  readonly overdueDays: number;
}

/**
 * Invoices issued and not yet paid (owner, 2026-11-29: "Do zapłaty"), the longest past due first, then the soonest
 * due. Due = invoice date + 14 days (Kraken's rule; an invoice made by hand in Fakturownia may have had another); none
 * when the invoice date cannot be read. The gross total leaves out invoices without saved prices, and says so.
 */
export function unpaidInvoices(
  sales: readonly Sale[],
  lines: readonly SaleLine[],
  clientName: (id: string) => string | undefined,
  vatTenths: number,
  today: string,
): { rows: UnpaidRow[]; summary: string } {
  let gross = 0;
  let overdue = 0;
  let unpriced = 0;
  const rows = sales
    .filter((s) => !isSaleDeleted(s) && s.kind === 'sale' && s.status === 'issued')
    .map((sale): UnpaidRow => {
      const totals = savedTotals(sale, linesOf(lines, sale.id), vatTenths);
      gross += totals?.gross ?? 0;
      if (!totals) unpriced += 1;
      const due = isValidDate(sale.invoiceDate) ? addDays(sale.invoiceDate, PAYMENT_DAYS) : '';
      const overdueDays = due ? Math.max(0, daysBetween(due, today)) : 0;
      if (overdueDays > 0) overdue += 1;
      return {
        sale,
        who: clientName(sale.clientId) ?? '?',
        invoice: sale.invoiceNumber,
        gross: totals ? formatPln(totals.gross) : '',
        due: formatDate(due),
        overdueDays,
      };
    })
    .sort((a, b) => b.overdueDays - a.overdueDays || a.sale.invoiceDate.localeCompare(b.sale.invoiceDate));
  const summary =
    rows.length === 0
      ? ''
      : `${count(rows.length, 'faktura', 'faktury', 'faktur')} · ${formatPln(gross)} brutto${unpriced > 0 ? ` (${count(unpriced, 'faktura', 'faktury', 'faktur')} bez zapisanych cen poza kwotą)` : ''}${overdue > 0 ? ` · ${overdue} po terminie` : ''}`;
  return { rows, summary };
}

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

/** The month before a YYYY-MM-DD date's month, as "YYYY-MM". */
const monthBefore = (date: string) => {
  const [y, m] = date.split('-').map(Number);
  return (m ?? 1) === 1 ? `${(y ?? 0) - 1}-12` : `${y}-${String((m ?? 1) - 1).padStart(2, '0')}`;
};

/**
 * What this month's and last month's sales earned (owner, 2026-12-01: on the Pulpit, e.g. "listopad: 3 210 zł ·
 * 48 %"), by the sale's date: "grudzień: 70,32 zł · 43 %" ("≈" when today's costs were used), "grudzień: brak
 * sprzedaży" when there was none, and how many sales are left out because their earnings cannot be worked out.
 */
export function monthEarnings(sales: readonly Sale[], lines: readonly SaleLine[], costOf: CostOf, today: string): string[] {
  return [today.slice(0, 7), monthBefore(today)].map((month) => {
    const inMonth = sales.filter((s) => !isSaleDeleted(s) && s.kind === 'sale' && s.date.startsWith(`${month}-`));
    const name = MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
    if (inMonth.length === 0) return `${name}: brak sprzedaży`;
    const earnings = inMonth.flatMap((s) => saleEarnings(s, linesOf(lines, s.id), costOf) ?? []);
    const all = addEarnings(earnings);
    const missing = inMonth.length - earnings.length;
    const left = missing > 0 ? ` (bez ${count(missing, 'sprzedaży', 'sprzedaży', 'sprzedaży')})` : '';
    return all ? `${name}: ${earningsText(all)}${left}` : `${name}: nie da się policzyć${left}`;
  });
}
