import { describe, expect, it } from 'vitest';
import {
  changedSaleFields,
  defaultGrams,
  emptyLine,
  isSampleSize,
  fitSize,
  linesForKind,
  sizesFor,
  emptySaleForm,
  formFromSale,
  lineSizeProblems,
  lineFromFields,
  linesOf,
  saleFromFields,
  bagCount,
  sortSales,
  choosableIds,
  saleEditFields,
  startingInvoice,
  statusChange,
  needsInvoiceDate,
  suggestedInvoiceDate,
  shippingFromGross,
  validateSale,
  type SaleForm,
} from './model';

// Made-up sales only.
const sale = (row: number, o: Record<string, string> = {}) =>
  saleFromFields({ id: `S${row}`, date: '2026-11-19', kind: 'sale', client_id: 'C1', place: '', reason: '', invoice_status: 'to_issue', notes: '', ...o }, row);
const line = (row: number, o: Record<string, string> = {}) =>
  lineFromFields({ id: `L${row}`, sale_id: 'S2', position: '1', product_id: 'P1', bag_size_g: '1000', bags: '3', unit_price_net_pln: '97.02', free: '', ...o }, row);
const form = (o: Partial<SaleForm> = {}): SaleForm => ({
  ...emptySaleForm('2026-11-19'),
  clientId: 'C1',
  lines: [{ productId: 'P1', grams: '1000', bags: '3', free: false }],
  ...o,
});

describe('reading sales and lines', () => {
  it('reads a sale and its lines', () => {
    expect(sale(2)).toMatchObject({ kind: 'sale', clientId: 'C1', status: 'to_issue', problems: [] });
    expect(line(3)).toMatchObject({ grams: 1000, bags: 3, free: false });
    expect(line(4, { free: 'yes' })).toMatchObject({ free: true, problems: [] });
    expect(line(6, { bag_size_g: '150' })).toMatchObject({ grams: 150, problems: [] }); // a sample of 150 g
    expect(line(5, { bags: '2.5', bag_size_g: '0.5' }).problems).toEqual([
      'Wiersz 5 zakładki „Sale lines” ma gramaturę „0.5”, która nie jest wagą w gramach (od 1 do 5000).',
      'Wiersz 5 zakładki „Sale lines” ma liczbę torebek „2.5”, która nie jest liczbą całkowitą; nie jest liczona.',
    ]);
  });

  it('has no invoice status for a sample or own use', () => {
    expect(sale(2, { kind: 'sample', invoice_status: '' }).status).toBeNull();
    expect(sale(2, { kind: 'own_use', invoice_status: 'to_issue' }).status).toBeNull();
  });

  it('says which cells it cannot read', () => {
    expect(sale(5, { kind: 'gift', date: '19.11.2026' }).problems).toEqual([
      'Wiersz 5 zakładki „Sales” ma rodzaj „gift”, a powinien być sale, sample albo own_use.',
      'Wiersz 5 zakładki „Sales” ma datę „19.11.2026”, która nie jest datą (RRRR-MM-DD).',
    ]);
    expect(sale(6, { invoice_status: 'done' }).problems).toEqual(['Wiersz 6 zakładki „Sales” ma stan faktury „done”, którego Kraken nie umie odczytać.']);
  });

  it("lists a sale's active lines in order, and sales newest first", () => {
    const lines = [line(3, { position: '2' }), line(4, { position: '1' }), line(5, { deleted_at: '2026-11-19T10:00:00.000Z' }), line(6, { sale_id: 'S9' })];
    expect(linesOf(lines, 'S2').map((l) => l.id)).toEqual(['L4', 'L3']);
    expect(sortSales([sale(2, { date: '2026-11-01' }), sale(3), sale(4)]).map((s) => s.id)).toEqual(['S4', 'S3', 'S2']);
  });
});

describe('bag counts', () => {
  it('counts the bags and the free ones (the owner example: 3 kg + 1 kg free)', () => {
    expect(bagCount([line(3), line(4, { bags: '1', free: 'yes' })])).toEqual({ bags: 4, free: 1 });
  });
});

describe('validateSale', () => {
  it('stores a sale with its lines', () => {
    expect(validateSale(form(), ['C1'], ['P1'])).toEqual({
      ok: true,
      fields: { date: '2026-11-19', kind: 'sale', client_id: 'C1', place: '', notes: '', shipping_net_pln: '', shipping_name: '' },
      lines: [{ position: '1', product_id: 'P1', bag_size_g: '1000', bags: '3', unit_price_net_pln: '', free: '' }],
    });
  });

  it('stores free bags (no prices in Sales: the owner takes them from the offer)', () => {
    const result = validateSale(form({ lines: [{ productId: 'P1', grams: '1000', bags: '1', free: true }] }), ['C1'], ['P1']);
    expect(result).toMatchObject({ ok: true, lines: [{ free: 'yes', unit_price_net_pln: '' }] });
  });

  it('stores own use with no reason: Kraken no longer writes the reason column (owner, 2026-11-21)', () => {
    const own = validateSale(form({ kind: 'own_use' }), ['C1'], ['P1']);
    expect(own).toMatchObject({ ok: true, fields: { kind: 'own_use', client_id: '' } });
    expect(own.ok && 'reason' in own.fields).toBe(false);
  });

  it('never changes or blocks the reason of an older own-use entry when it is edited', () => {
    // Spaces, a line break and more than 200 characters: shown in the list, never rewritten, never an error.
    for (const reason of ['Tasting at home', 'Tasting  at\nhome', 'x'.repeat(250)]) {
      const old = sale(9, { kind: 'own_use', client_id: '', reason, invoice_status: '', notes: 'old' });
      const edited = { ...formFromSale(old, [line(2, { sale_id: 'S9' })]), notes: 'new' };
      const result = validateSale(edited, ['C1'], ['P1']);
      expect(result.ok && changedSaleFields(old, result.fields)).toEqual({ notes: 'new' });
    }
  });

  it('stores a sample at a place that is not a client, without prices', () => {
    const sample = validateSale(form({ kind: 'sample', clientId: '', place: '  Café  Nowa, Kazimierz ' }), ['C1'], ['P1']);
    expect(sample).toMatchObject({ ok: true, fields: { kind: 'sample', client_id: '', place: 'Café Nowa, Kazimierz' }, lines: [{ unit_price_net_pln: '', free: '' }] });
  });

  it('explains what is missing', () => {
    const result = validateSale(
      form({ date: '', clientId: '', lines: [{ productId: '', grams: '300', bags: '0', free: false }, emptyLine()] }),
      ['C1'],
      ['P1'],
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        date: 'Wybierz datę.',
        client: 'Wybierz klienta (nowych dodasz w zakładce Klienci).',
        line: [
          'Pozycja 1: wybierz produkt, wybierz wielkość torebki, wpisz liczbę torebek (od 1 do 999).',
          'Pozycja 2: wybierz produkt.',
        ],
      },
    });
    expect(validateSale(form({ kind: 'sample', clientId: '' }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { place: 'Wybierz klienta albo wpisz, gdzie została próbka, np. Café Nowa, Kazimierz.' } });
    expect(validateSale(form({ lines: [] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { lines: 'Dodaj co najmniej jeden produkt.' } });
  });

  it('names lines of a sale or own use that are not a bag size (only samples can be any amount)', () => {
    const sales = [sale(2), sale(3, { kind: 'sample', invoice_status: '' })];
    const lines = [line(4, { sale_id: 'S2', bag_size_g: '300' }), line(5, { sale_id: 'S3', bag_size_g: '150' }), line(6, { sale_id: 'S2', bag_size_g: '250' }), line(7, { sale_id: 'S9', bag_size_g: '300' })];
    expect(lineSizeProblems(sales, lines)).toEqual(['Wiersz 4 zakładki „Sale lines” ma 300 g, a dowolną gramaturę mogą mieć tylko próbki (a 100 i 150 g gratisy sprzedaży): otwórz wpis i wybierz wielkość torebki.']);
  });

  it('takes a free bag of a sale in 100 g or 150 g too (owner, 2026-12-10), but no other amount, and not for own use', () => {
    const free = (grams: string) => ({ productId: 'P1', grams, bags: '2', free: true });
    expect(validateSale(form({ kind: 'sale', lines: [free('100')] }), ['C1'], ['P1'])).toMatchObject({ ok: true, lines: [{ bag_size_g: '100', bags: '2', free: 'yes' }] });
    expect(validateSale(form({ kind: 'sale', lines: [free('150')] }), ['C1'], ['P1'])).toMatchObject({ ok: true, lines: [{ bag_size_g: '150', free: 'yes' }] });
    expect(validateSale(form({ kind: 'sale', lines: [free('120')] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wybierz wielkość torebki.'] } });
    expect(validateSale(form({ kind: 'own_use', lines: [free('100')] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wybierz wielkość torebki.'] } });
    const sales = [sale(2), sale(3, { kind: 'own_use', invoice_status: '' })];
    const lines = [line(4, { sale_id: 'S2', bag_size_g: '100', free: 'yes' }), line(5, { sale_id: 'S2', bag_size_g: '150' }), line(6, { sale_id: 'S3', bag_size_g: '100', free: 'yes' })];
    expect(lineSizeProblems(sales, lines)).toEqual([
      'Wiersz 5 zakładki „Sale lines” ma 150 g, a dowolną gramaturę mogą mieć tylko próbki (a 100 i 150 g gratisy sprzedaży): otwórz wpis i wybierz wielkość torebki.',
      'Wiersz 6 zakładki „Sale lines” ma 100 g, a dowolną gramaturę mogą mieć tylko próbki: otwórz wpis i wybierz wielkość torebki.', // own use: no gratis note
    ]);
  });

  it('takes any amount in grams for a sample (e.g. 150 g), but only the bag sizes for a sale or own use', () => {
    const lines = [{ productId: 'P1', grams: '150', bags: '1', free: false }];
    expect(validateSale(form({ kind: 'sample', lines }), ['C1'], ['P1'])).toMatchObject({ ok: true, lines: [{ bag_size_g: '150', bags: '1' }] });
    expect(validateSale(form({ kind: 'sale', lines }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wybierz wielkość torebki (100 i 150 g tylko dla gratisu).'] } });
    expect(validateSale(form({ kind: 'own_use', lines }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wybierz wielkość torebki.'] } });
    expect(validateSale(form({ kind: 'sale', lines: [{ ...lines[0]!, grams: '300' }] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wybierz wielkość torebki.'] } });
    for (const grams of ['0', '12.5', '6000', '']) {
      expect(validateSale(form({ kind: 'sample', lines: [{ ...lines[0]!, grams }] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wpisz gramaturę w gramach (od 1 do 5000).'] } });
    }
    expect(validateSale(form({ kind: 'sample', lines: [{ ...lines[0]!, bags: '' }] }), ['C1'], ['P1'])).toMatchObject({ ok: false, errors: { line: ['Pozycja 1: wpisz liczbę opakowań (od 1 do 999).'] } });
  });
});

describe('the invoice status', () => {
  it('starts as to be issued for a sale, and has none for samples and own use', () => {
    expect(startingInvoice('sale')).toEqual({ invoice_status: 'to_issue', fakturownia_id: '', fakturownia_url: '' });
    expect(startingInvoice('sample')).toEqual({ invoice_status: '', invoice_number: '', invoice_date: '', paid_date: '', fakturownia_id: '', fakturownia_url: '' });
  });

  const issued = sale(2, { invoice_status: 'issued', invoice_date: '2026-11-12' });
  const paid = sale(3, { invoice_status: 'paid', invoice_date: '2026-11-12', paid_date: '2026-11-15' });
  const toIssue = sale(4);

  it('offers the issue date the sale already has, else today', () => {
    expect(suggestedInvoiceDate(toIssue, '2026-11-19')).toBe('2026-11-19');
    expect(suggestedInvoiceDate(issued, '2026-11-19')).toBe('2026-11-12');
    expect(suggestedInvoiceDate(paid, '2026-11-19')).toBe('2026-11-12');
    // a stale date in a "to be issued" sale, or one that cannot be read, is not offered
    expect(suggestedInvoiceDate(sale(5, { invoice_date: '2026-10-01' }), '2026-11-19')).toBe('2026-11-19');
    expect(suggestedInvoiceDate(sale(6, { invoice_status: 'issued', invoice_date: 'soon' }), '2026-11-19')).toBe('2026-11-19');
  });

  it('asks for the issue date for Issued, and for Paid only when none is known; never for "to be issued"', () => {
    expect(needsInvoiceDate(toIssue, 'issued')).toBe(true);
    expect(needsInvoiceDate(paid, 'issued')).toBe(true);
    expect(needsInvoiceDate(toIssue, 'paid')).toBe(true);
    expect(needsInvoiceDate(issued, 'paid')).toBe(false);
    expect(needsInvoiceDate(issued, 'to_issue')).toBe(false);
  });

  it('saves the issue date typed', () => {
    expect(statusChange(toIssue, 'issued', '2026-11-18')).toEqual({ ok: true, fields: { invoice_status: 'issued', invoice_date: '2026-11-18' } });
    expect(statusChange(paid, 'issued', '2026-11-13')).toEqual({ ok: true, fields: { invoice_status: 'issued', invoice_date: '2026-11-13' } });
    expect(statusChange(toIssue, 'paid', '2026-11-18')).toEqual({ ok: true, fields: { invoice_status: 'paid', invoice_date: '2026-11-18' } });
  });

  it('paid keeps the issue date already known, and has no date of its own', () => {
    expect(statusChange(issued, 'paid', '')).toEqual({ ok: true, fields: { invoice_status: 'paid', invoice_date: '2026-11-12' } });
  });

  it('refuses an empty or wrong issue date', () => {
    expect(statusChange(toIssue, 'issued', '')).toEqual({ ok: false, error: 'Wpisz datę wystawienia faktury.' });
    expect(statusChange(toIssue, 'paid', '2026-02-30')).toEqual({ ok: false, error: 'Wpisz datę wystawienia faktury.' });
  });

  it('going back to "to be issued" clears the issue date (a mistake can be undone)', () => {
    // Back to "to be issued" also forgets the Fakturownia invoice (owner deleted it to correct it): it can be issued again.
    expect(statusChange(paid, 'to_issue', '')).toEqual({ ok: true, fields: { invoice_status: 'to_issue', invoice_date: '', invoice_number: '', fakturownia_id: '', fakturownia_url: '' } });
  });
});

describe('editing', () => {
  it('fills the form from a sale and its lines', () => {
    expect(formFromSale(sale(2), [line(3)])).toMatchObject({ kind: 'sale', clientId: 'C1', lines: [{ productId: 'P1', grams: '1000', bags: '3', free: false }] });
  });

  it('a changed kind starts the invoice again; an unreadable kind with a readable status keeps it', () => {
    const fields = { date: '2026-11-19', kind: 'sale', client_id: 'C1', place: '', reason: '', notes: '' };
    expect(saleEditFields(sale(2, { invoice_status: 'paid' }), 'sale', fields)).toEqual(fields);
    expect(saleEditFields(sale(2, { kind: 'sample', invoice_status: '' }), 'sale', fields)).toEqual({ ...fields, invoice_status: 'to_issue', fakturownia_id: '', fakturownia_url: '' });
    expect(saleEditFields(sale(2), 'own_use', fields)).toEqual({ ...fields, invoice_status: '', invoice_number: '', invoice_date: '', paid_date: '', fakturownia_id: '', fakturownia_url: '' });
    const typo = sale(2, { kind: 'Sale', invoice_status: 'paid' });
    expect(changedSaleFields(typo, saleEditFields(typo, 'sale', fields))).toEqual({ kind: 'sale' });
    expect(saleEditFields(sale(2, { kind: 'Sale', invoice_status: 'whatever' }), 'sale', fields)).toMatchObject({ invoice_status: 'to_issue' });
  });

  it('accepts the client and products the entry already has, even when deleted since', () => {
    expect(choosableIds(['C1'], ['P1'], sale(2, { client_id: 'C9' }), [line(3, { product_id: 'P9' })])).toEqual({ clientIds: ['C1', 'C9'], productIds: ['P1', 'P9'] });
    expect(choosableIds(['C1'], ['P1'], null, [])).toEqual({ clientIds: ['C1'], productIds: ['P1'] });
    const old = sale(2, { client_id: 'C9' });
    const { clientIds, productIds } = choosableIds(['C1'], ['P1'], old, [line(3, { product_id: 'P9' })]);
    expect(validateSale(form({ clientId: 'C9', lines: [{ productId: 'P9', grams: '1000', bags: '2', free: false }] }), clientIds, productIds)).toMatchObject({ ok: true });
  });

  it('writes only the sale cells that changed', () => {
    const s = sale(2);
    expect(changedSaleFields(s, { date: '2026-11-19', kind: 'sale', client_id: 'C2', place: '', reason: '', notes: '' })).toEqual({ client_id: 'C2' });
  });
});

describe('sample sizes (owner, 2026-11-24)', () => {
  it('starts a sample line on 150 g and a sale or own use on 250 g', () => {
    expect(emptyLine('sample').grams).toBe('150');
    expect(emptyLine('sale').grams).toBe('250');
    expect(emptyLine('own_use').grams).toBe('250');
    expect(emptyLine().grams).toBe('250');
    expect(defaultGrams('sample')).toBe(150);
  });

  it('offers 100, 150 and 250 g; anything else is typed in', () => {
    expect(['100', '150', '250', ' 150 '].map(isSampleSize)).toEqual([true, true, true, true]);
    expect(['', '120', '500', '1000', 'abc'].map(isSampleSize)).toEqual([false, false, false, false, false]);
  });

  it('switching a new entry moves lines still on the starting size, and keeps the rest', () => {
    const lines = [emptyLine('sale'), { ...emptyLine('sale'), grams: '1000', productId: 'P1' }];
    const sample = linesForKind(lines, 'sale', 'sample');
    expect(sample.map((l) => l.grams)).toEqual(['150', '1000']);
    expect(sample[1]).toBe(lines[1]); // unchanged lines stay the same
    expect(linesForKind(sample, 'sample', 'own_use').map((l) => l.grams)).toEqual(['250', '1000']);
    expect(linesForKind(lines, 'sale', 'own_use').map((l) => l.grams)).toEqual(['250', '1000']);
    expect(lines[0]?.grams).toBe('250'); // the old lines are not changed
    expect(linesForKind(sample, 'sample', 'sample')).toBe(sample);
  });

  it('a free 100 g or 150 g bag keeps its size from sale to sample and back; for own use it becomes 250 g', () => {
    const lines = ['100', '150', '250'].map((grams) => ({ ...emptyLine('sale'), grams, free: true }));
    const sample = linesForKind(lines, 'sale', 'sample');
    expect(sample.map((l) => l.grams)).toEqual(['100', '150', '250']);
    expect(linesForKind(sample, 'sample', 'sale').map((l) => l.grams)).toEqual(['100', '150', '250']);
    expect(linesForKind(lines, 'sale', 'own_use').map((l) => l.grams)).toEqual(['250', '250', '250']);
  });

  it('offers 100 g and 150 g only for a free bag of a sale, and moves a line its entry cannot have to 250 g', () => {
    expect(sizesFor('sale', true)).toEqual([100, 150, 250, 500, 1000]);
    expect(sizesFor('sale', false)).toEqual([250, 500, 1000]);
    expect(sizesFor('own_use', true)).toEqual([250, 500, 1000]);
    const small = { ...emptyLine('sale'), grams: '100', free: true };
    expect(fitSize(small, 'sale')).toBe(small);
    expect(fitSize({ ...small, free: false }, 'sale').grams).toBe('250'); // "gratis" unticked
    expect(fitSize(small, 'own_use').grams).toBe('250'); // a saved sale becoming own use
    expect(fitSize(small, 'sample')).toBe(small);
    const big = { ...small, grams: '1000', free: false };
    expect(fitSize(big, 'own_use')).toBe(big);
  });

  it('a sample amount that is no bag size becomes 250 g for a sale (never a blank size)', () => {
    const sample = ['100', '120', '', '500'].map((grams) => ({ ...emptyLine('sample'), grams }));
    expect(linesForKind(sample, 'sample', 'sale').map((l) => l.grams)).toEqual(['250', '250', '250', '500']);
  });

  it('a typed-in amount of a sample is still saved', () => {
    const result = validateSale(form({ kind: 'sample', lines: [{ productId: 'P1', grams: '120', bags: '2', free: false }] }), ['C1'], ['P1']);
    expect(result.ok && result.lines[0]?.bag_size_g).toBe('120');
  });
});

describe('saved prices (owner, 2026-11-27)', () => {
  it("reads a line's saved net price and how it was reached, and the sale's discount", () => {
    expect(line(2, { unit_price_net_pln: '112.5', price_kind: 'special' })).toMatchObject({ unitNetGrosze: 11250, priceKind: 'special' });
    expect(line(2, { unit_price_net_pln: '', price_kind: '' })).toMatchObject({ unitNetGrosze: null, priceKind: null });
    expect(line(2, { unit_price_net_pln: 'abc', price_kind: 'odd' })).toMatchObject({ unitNetGrosze: null, priceKind: null });
    expect(sale(2, { discount_percent: '25' }).discountTenths).toBe(250);
    expect(sale(2, { discount_percent: '' }).discountTenths).toBeNull();
  });
});

describe('shipping (owner, 2026-12-01)', () => {
  it('turns the gross typed into the net invoiced, and the gross the invoice then shows', () => {
    expect(shippingFromGross('15', 230)).toEqual({ net: 1220, gross: 1501 }); // 12,195 → 12,20 net → 15,01 gross
    expect(shippingFromGross('15,01', 230)).toEqual({ net: 1220, gross: 1501 });
    expect(shippingFromGross(' 12,30 ', 230)).toEqual({ net: 1000, gross: 1230 });
    expect(shippingFromGross('', 230)).toBeNull();
    expect(shippingFromGross('0', 230)).toBeNull();
    expect(shippingFromGross('abc', 230)).toBeUndefined();
    expect(shippingFromGross('1000,01', 230)).toBeUndefined(); // more than 1000 zł: a typo
  });

  it('saves it with a sale only, and shows it back as the invoice gross', () => {
    const form = { date: '2026-12-01', kind: 'sale' as const, clientId: 'C1', place: '', notes: '', shipping: '15', shippingName: 'Przesyłka', lines: [{ productId: 'P1', grams: '250', bags: '2', free: false }] };
    const ok = validateSale(form, ['C1'], ['P1'], 230);
    expect(ok.ok && ok.fields['shipping_net_pln']).toBe('12.2');
    const sample = validateSale({ ...form, kind: 'sample' }, ['C1'], ['P1'], 230);
    expect(sample.ok && sample.fields['shipping_net_pln']).toBe('');
    const bad = validateSale({ ...form, shipping: '15 zł' }, ['C1'], ['P1'], 230);
    expect(bad.ok ? '' : bad.errors.shipping).toContain('Przesyłka');
    const saved = sale(2, { shipping_net_pln: '12.2' });
    expect(saved.shippingNetGrosze).toBe(1220);
    expect(formFromSale(saved, [], 230).shipping).toBe('15,01');
    expect(formFromSale(sale(3), [], 230).shipping).toBe('');
  });

  it('keeps the line\'s name: the usual "Przesyłka" is not stored, another one is', () => {
    const form = { date: '2026-12-01', kind: 'sale' as const, clientId: 'C1', place: '', notes: '', shipping: '15', shippingName: '  Przesyłka   kurier ', lines: [{ productId: 'P1', grams: '250', bags: '2', free: false }] };
    const custom = validateSale(form, ['C1'], ['P1'], 230);
    expect(custom.ok && custom.fields['shipping_name']).toBe('Przesyłka kurier');
    const usual = validateSale({ ...form, shippingName: '' }, ['C1'], ['P1'], 230);
    expect(usual.ok && usual.fields['shipping_name']).toBe(''); // "Przesyłka"
    const none = validateSale({ ...form, shipping: '' }, ['C1'], ['P1'], 230);
    expect(none.ok && none.fields['shipping_name']).toBe(''); // no shipping, no name
    const long = validateSale({ ...form, shippingName: 'x'.repeat(101) }, ['C1'], ['P1'], 230);
    expect(long.ok ? '' : long.errors.shippingName).toContain('100');
    expect(formFromSale(sale(4, { shipping_net_pln: '12.2', shipping_name: 'Przesyłka kurier' }), [], 230).shippingName).toBe('Przesyłka kurier');
    expect(formFromSale(sale(5), [], 230).shippingName).toBe('Przesyłka');
  });

  it('reads a line\'s saved cost of one bag', () => {
    expect(line(2, { unit_cost_pln: '18.42' }).unitCostGrosze).toBe(1842);
    expect(line(3).unitCostGrosze).toBeNull();
  });
});
