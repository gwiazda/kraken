// Public interface of the Sales feature. Code outside `features/sales/` imports only this file.

export { sheetSalesRepository, type SalesRepository } from './repo';
export { showSalesPage } from './page';
export { sheetSaleNotesRepository, type SaleNotesRepository } from './repoNotes';
export { clientSalesSection, type ClientSalesDeps } from './clientSection';
export { isDeleted as isSaleDeleted, lineFromFields, linesOf, saleFromFields, type Sale, type SaleLine } from './model';
export { savedTotals } from './present';
export { paidNote, readBackPaid } from './paidSync';
export { addEarnings, earningsText, saleEarnings, type CostOf, type Earnings } from './margin';
export { loadCostOf, readOnce, type CostSources } from './costsLoad';
