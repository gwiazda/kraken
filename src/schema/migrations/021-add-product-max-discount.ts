// Version 21 (owner, 2026-12-04): a product's highest discount ("max_discount_percent", e.g. 15: the weight's
// discount, never more than that); empty for no limit. Never edit a migration after it has been released: add a new
// one instead.

import type { Migration } from '../migrationTypes';

export const addProductMaxDiscount: Migration = {
  toVersion: 21,
  description: "adds a product's highest discount",
  steps: [{ kind: 'add-columns', tab: 'Products', columns: ['max_discount_percent'] }],
};
