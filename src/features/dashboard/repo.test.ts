import { describe, expect, it } from 'vitest';
import { createKrakenSpreadsheet } from '../../schema';
import { fakeGoogleDrive } from '../../testing/fakeGoogleDrive';
import { contactFields, contactStates } from './modelContacts';
import { sheetContactsRepository } from './repo';

const now = new Date('2026-11-29T10:00:00.000Z');

describe('sheetContactsRepository (in-memory Google)', () => {
  it('adds a contact and a snooze, and undoes one (soft delete)', async () => {
    const google = fakeGoogleDrive();
    const info = await createKrakenSpreadsheet(google, now);
    const repo = sheetContactsRepository(google, info.id);
    expect(await repo.load()).toEqual({ contacts: [], problems: [] });
    const contact = await repo.add(contactFields({ clientId: 'C1', place: '' }, 'contacted', '2026-11-29', 'Zamówią w piątek'), 'owner@example.com', now);
    expect(contact).toMatchObject({ clientId: 'C1', kind: 'contacted', date: '2026-11-29', note: 'Zamówią w piątek', createdBy: 'owner@example.com' });
    const snooze = await repo.add(contactFields({ clientId: 'C1', place: '' }, 'snoozed', '2026-11-29'), 'owner@example.com', now);
    let state = contactStates((await repo.load()).contacts, '2026-11-29').get('C1');
    expect(state?.snoozedUntil).toBe('2026-12-13');
    await repo.removeMany([snooze], now); // "Cofnij" straight after: the stored copy is what add gave back
    state = contactStates((await repo.load()).contacts, '2026-11-29').get('C1');
    expect(state?.snoozedUntil).toBe('');
    expect(state?.lastContact?.note).toBe('Zamówią w piątek');
  });

  it('removes several in one write, and nothing when one of them changed meanwhile', async () => {
    const google = fakeGoogleDrive();
    const info = await createKrakenSpreadsheet(google, now);
    const repo = sheetContactsRepository(google, info.id);
    const a = await repo.add(contactFields({ clientId: 'C1', place: '' }, 'snoozed', '2026-11-29'), 'owner@example.com', now);
    const b = await repo.add(contactFields({ clientId: 'C1', place: '' }, 'snoozed', '2026-11-29'), 'owner@example.com', now);
    await repo.removeMany([a], now);
    await expect(repo.removeMany([a, b], now)).rejects.toThrow(); // a is already removed: its loaded copy is stale
    expect((await repo.load()).contacts.filter((c) => c.deletedAt === '').map((c) => c.id)).toEqual([b.id]); // b untouched
    await repo.removeMany([b], now);
    expect((await repo.load()).contacts.filter((c) => c.deletedAt === '')).toEqual([]);
  });
});
