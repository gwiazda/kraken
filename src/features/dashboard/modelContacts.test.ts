import { describe, expect, it } from 'vitest';
import { saleFromFields } from '../sales';
import { contactFields, contactFromFields, contactKey, contactStates } from './modelContacts';
import { contactsToMake } from './rules';

const TODAY = '2026-11-29';
let row = 1;
const log = (o: Record<string, string>) => contactFromFields({ id: `K${++row}`, client_id: 'C1', place: '', kind: 'contacted', date: '2026-11-20', until: '', note: '', ...o }, row);
const sale = (o: Record<string, string>) => saleFromFields({ id: `S${++row}`, date: '2026-10-01', kind: 'sale', client_id: 'C1', invoice_status: 'paid', ...o }, row);
const clients = [{ id: 'C1', name: 'Café Nowa', deleted: false }];
const rows = (sales: ReturnType<typeof sale>[], logs: ReturnType<typeof log>[]) =>
  contactsToMake(sales, [], clients, () => 'KENIA', TODAY, contactStates(logs, TODAY)).map((r) => ({ who: r.who, reasons: r.reasons.length, snoozedUntil: r.snoozedUntil, note: r.lastContact?.note ?? '', ...(r.ignored ? { ignored: true } : {}) }));

describe('contactFields', () => {
  it('records "Nie przypominaj" with no end date, with its note', () => {
    expect(contactFields({ clientId: 'C1', place: '' }, 'ignored', TODAY, ' Zamknęli lokal ')).toEqual({ client_id: 'C1', place: '', kind: 'ignored', date: TODAY, until: '', note: 'Zamknęli lokal' });
  });

  it('records a contact with its note, or a 14-day snooze, for a client or a place', () => {
    expect(contactFields({ clientId: 'C1', place: '' }, 'contacted', TODAY, '  Zamówią w piątek ')).toEqual({ client_id: 'C1', place: '', kind: 'contacted', date: TODAY, until: '', note: 'Zamówią w piątek' });
    expect(contactFields({ clientId: '', place: ' Café X ' }, 'snoozed', TODAY, 'Urlop do 10.12')).toEqual({ client_id: '', place: 'Café X', kind: 'snoozed', date: TODAY, until: '2026-12-13', note: 'Urlop do 10.12' });
    expect(contactKey('', ' Café X ')).toBe('place:café x');
    expect(contactKey('C1', 'anything')).toBe('C1');
  });
});

describe('contactStates', () => {
  it('keeps the newest contact and the latest snooze still running; ignores deleted, unreadable and future contacts', () => {
    const states = contactStates(
      [
        log({ date: '2026-11-10', note: 'old' }),
        log({ date: '2026-11-20', note: 'newest' }),
        log({ date: '2026-12-01', note: 'future' }),
        log({ date: '2026-11-25', note: 'deleted', deleted_at: '2026-11-26T10:00:00.000Z' }),
        log({ kind: 'snoozed', date: '2026-11-20', until: '2026-12-04' }),
        log({ kind: 'snoozed', date: '2026-11-10', until: '2026-11-24' }), // over
        log({ kind: 'weird' }),
        log({ kind: 'ignored', date: '2026-11-01' }),
        log({ kind: 'ignored', date: '2026-11-02', deleted_at: '2026-11-03T10:00:00.000Z' }), // brought back once
      ],
      TODAY,
    );
    expect(states.get('C1')?.lastContact?.note).toBe('newest');
    expect(states.get('C1')?.snoozedUntil).toBe('2026-12-04');
    expect(states.get('C1')?.snoozes).toHaveLength(1);
    expect(states.get('C1')?.ignored).toHaveLength(1);
  });
});

describe('contactsToMake with contacts', () => {
  it('a contact restarts the quiet days: the client comes back 30 days after the contact', () => {
    const quiet = [sale({ date: '2026-09-15' }), sale({ date: '2026-10-01' })]; // 59 days without an order
    expect(rows(quiet, [])).toHaveLength(1);
    expect(rows(quiet, [log({ date: '2026-11-20', note: 'Zamówią w grudniu' })])).toEqual([]); // 9 days since the contact
    expect(rows(quiet, [log({ date: '2026-10-30', note: 'Dzwoniłem' })])).toEqual([{ who: 'Café Nowa', reasons: 1, snoozedUntil: '', note: 'Dzwoniłem' }]); // 30 days since
  });

  it('a contact settles the samples and the first order before it, not a later sample', () => {
    const sample = sale({ kind: 'sample', invoice_status: '', date: '2026-11-15', client_id: 'C1' });
    expect(rows([sample], [log({ date: '2026-11-15' })])).toEqual([]);
    expect(rows([sample], [log({ date: '2026-11-14' })])).toHaveLength(1);
    expect(rows([sale({ date: '2026-11-20' })], [log({ date: '2026-11-21' })])).toEqual([]); // first order, asked
  });

  it('a place that is not a client is settled by its own contact', () => {
    const sample = sale({ kind: 'sample', invoice_status: '', date: '2026-11-15', client_id: '', place: 'Café X' });
    expect(rows([sample], [log({ client_id: '', place: 'café x', date: '2026-11-20' })])).toEqual([]);
    expect(rows([sample], [log({ date: '2026-11-20' })])).toHaveLength(1); // a contact with another client
  });

  it('an ignored row is still given, marked, however old the "Nie przypominaj" (the Pulpit leaves it out)', () => {
    const quiet = [sale({ date: '2026-10-01' })];
    expect(rows(quiet, [log({ kind: 'ignored', date: '2026-01-01' })])).toEqual([{ who: 'Café Nowa', reasons: 1, snoozedUntil: '', note: '', ignored: true }]);
    expect(rows(quiet, [log({ kind: 'ignored', date: '2026-01-01', deleted_at: '2026-02-01T10:00:00.000Z' })])).toEqual([{ who: 'Café Nowa', reasons: 1, snoozedUntil: '', note: '' }]); // brought back
  });

  it('a snoozed row is still given, with the day it comes back (the Pulpit lists it apart)', () => {
    const quiet = [sale({ date: '2026-10-01' })];
    expect(rows(quiet, [log({ kind: 'snoozed', date: '2026-11-25', until: '2026-12-09' })])).toEqual([{ who: 'Café Nowa', reasons: 1, snoozedUntil: '2026-12-09', note: '' }]);
    expect(rows(quiet, [log({ kind: 'snoozed', date: '2026-11-10', until: '2026-11-24' })])[0]?.snoozedUntil).toBe(''); // over: back on the list
  });
});
