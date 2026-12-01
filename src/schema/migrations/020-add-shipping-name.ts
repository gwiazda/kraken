// Version 20 (owner, 2026-12-01): the name of a sale's extra invoice line ("shipping_name"; "Przesyłka" unless changed,
// e.g. "Przesyłka kurier"). Its own version because version 19 had already run on the owner's sheet (from a local
// copy) before this column was added: a migration that has run is never changed. Never edit a migration after it has
// been released: add a new one instead.

import type { Migration } from '../migrationTypes';

export const addShippingName: Migration = {
  toVersion: 20,
  description: "adds the name of a sale's extra invoice line (e.g. Przesyłka kurier)",
  steps: [{ kind: 'add-columns', tab: 'Sales', columns: ['shipping_name'] }],
};
