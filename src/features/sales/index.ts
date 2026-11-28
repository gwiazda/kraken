// Public interface of the Sales feature. Code outside `features/sales/` imports only this file.

export { sheetSalesRepository } from './repo';
export { showSalesPage } from './page';
export { sheetSaleNotesRepository, type SaleNotesRepository } from './repoNotes';
export { clientSalesSection, type ClientSalesDeps } from './clientSection';
