// Reads and writes what was done about "Do kontaktu" (the "Contacts" tab) through the shared record table (IDs,
// times, soft delete). The Pulpit depends on the ContactsRepository interface.

import { sheetRecordTable, type RecordTable } from '../../core/records';
import type { SheetsClient } from '../../core/sheets';
import { CONTACTS_TAB, CONTACT_COLUMNS, contactFromFields, type ContactLog } from './modelContacts';

export interface ContactsRepository {
  /** Every action, deleted ones included, plus rows Kraken could not use. */
  load(): Promise<{ contacts: ContactLog[]; problems: string[] }>;
  /** Adds one; gives it back as stored (for "Cofnij"). */
  add(fields: Readonly<Record<string, string>>, by: string, now: Date): Promise<ContactLog>;
  /** Undo ("Cofnij", "Przywróć teraz"): soft delete, all in one write (all checked first: any conflict writes nothing). */
  removeMany(contacts: readonly ContactLog[], now: Date): Promise<void>;
}

export function contactsRepository(table: RecordTable): ContactsRepository {
  return {
    async load() {
      const { records, problems } = await table.load();
      return { contacts: records.map((r) => contactFromFields(r.fields, r.row)), problems };
    },
    add: async (fields, by, now) => contactFromFields(await table.add(fields, by, now), 0),
    removeMany: async (contacts, now) => {
      if (contacts.length > 0) await table.updateMany(contacts.map((c) => ({ id: c.id, changes: {}, loaded: c.source, deleted: true })), now);
    },
  };
}

export const sheetContactsRepository = (client: SheetsClient, spreadsheetId: string): ContactsRepository =>
  contactsRepository(sheetRecordTable(client, spreadsheetId, CONTACTS_TAB, CONTACT_COLUMNS));
