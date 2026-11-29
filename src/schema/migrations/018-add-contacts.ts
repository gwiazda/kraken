// Version 18: adds the "Contacts" tab (owner, 2026-11-29): on the Pulpit, "Skontaktowano" (a contact made), "Odłóż na
// 14 dni" (hide a client from "Do kontaktu" for a while) and "Nie przypominaj" (hide until brought back), each with
// an optional note. One row each, for a client
// (`client_id`) or for a place that is not a client yet (`place`). Never edit a migration after it has been released:
// add a new one instead.

import type { Migration } from '../migrationTypes';

const SAFETY = ['created_at', 'updated_at', 'created_by', 'deleted_at'];

export const addContacts: Migration = {
  toVersion: 18,
  description: 'adds the Contacts tab (contacts made, snoozed and not to be reminded of, on the Pulpit)',
  steps: [{ kind: 'add-tab', tab: 'Contacts', headers: ['id', 'client_id', 'place', 'kind', 'date', 'until', 'note', ...SAFETY] }],
};
