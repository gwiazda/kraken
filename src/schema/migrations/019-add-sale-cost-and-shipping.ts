// Version 19 (owner, 2026-12-01): each sale line's cost of one bag ("unit_cost_pln", for the margin on an invoice),
// and a sale's shipping charge ("shipping_net_pln") with its line's name on the invoice ("shipping_name", "Przesyłka"
// unless changed, e.g. "Przesyłka kurier"). Never edit a migration after it
// has been released: add a new one instead.

import type { Migration } from '../migrationTypes';

export const addSaleCostAndShipping: Migration = {
  toVersion: 19,
  description: "adds each sale line's cost (for the margin) and a sale's shipping",
  steps: [
    { kind: 'add-columns', tab: 'Sale lines', columns: ['unit_cost_pln'] },
    { kind: 'add-columns', tab: 'Sales', columns: ['shipping_net_pln', 'shipping_name'] },
  ],
};
