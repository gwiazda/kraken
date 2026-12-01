import { describe, expect, it } from 'vitest';
import { formatKg, formatPln, formatWholePln } from '../../core/numbers';
import { lineFromFields, saleFromFields } from './model';
import { bagsText, clientFacts, clientSales, deletedEntryText, priceView, saleFacts, savedNet, savedTotals, saleRows, whoText } from './present';

const sale = (row: number, o: Record<string, string> = {}) =>
  saleFromFields({ id: `S${row}`, date: '2026-11-19', kind: 'sale', client_id: 'C1', invoice_status: 'to_issue', created_by: 'partner@example.com', ...o }, row);
const line = (row: number, saleId: string, o: Record<string, string> = {}) =>
  lineFromFields({ id: `L${row}`, sale_id: saleId, position: '1', product_id: 'P1', bag_size_g: '1000', bags: '3', unit_price_net_pln: '97.02', free: '', ...o }, row);
const clients: Record<string, string> = { C1: 'Café Nowa' };
const products: Record<string, string> = { P1: 'GWATEMALA', P2: 'KENIA' };

describe('saleRows', () => {
  const sales = [
    sale(2),
    sale(3, { date: '2026-11-18', invoice_status: 'issued', invoice_date: '2026-11-20', invoice_number: 'FV 1/11' }),
    sale(4, { kind: 'sample', client_id: '', place: 'Café X, Kazimierz', invoice_status: '' }),
    sale(5, { kind: 'own_use', client_id: '', reason: 'Tasting at home', invoice_status: '' }),
    sale(6, { deleted_at: '2026-11-19T10:00:00.000Z' }),
  ];
  const lines = [line(2, 'S2'), line(3, 'S2', { position: '2', product_id: 'P2', bag_size_g: '250', bags: '1', free: 'yes' }), line(4, 'S4', { unit_price_net_pln: '' })];

  it('sums up each entry: who, what, how many bags and the invoice status', () => {
    const { rows } = saleRows(sales, lines, 'all', (id) => clients[id], (id) => products[id]);
    expect(rows.map((r) => [r.sale.id, r.kindLabel, r.who, r.items, r.bags, r.invoiceDate])).toEqual([
      ['S5', 'Na własny użytek', 'Tasting at home', '—', '', ''],
      ['S4', 'Próbka', 'Café X, Kazimierz (nie jest klientem)', 'GWATEMALA 1 kg × 3', '3 opakowania', ''],
      ['S2', 'Sprzedaż', 'Café Nowa', 'GWATEMALA 1 kg × 3, KENIA 250 g × 1 (gratis)', '4 torebki (1 gratis)', ''],
      ['S3', 'Sprzedaż', 'Café Nowa', '—', '', '20.11.2026'],
    ]);
  });

  it('lists the products one by one too, for the list', () => {
    const { rows } = saleRows(sales, lines, 'all', (id) => clients[id], (id) => products[id]);
    expect(rows.find((r) => r.sale.id === 'S2')?.itemList).toEqual(['GWATEMALA 1 kg × 3', 'KENIA 250 g × 1 (gratis)']);
    expect(rows.find((r) => r.sale.id === 'S3')?.itemList).toEqual([]);
  });

  it('filters, and counts each filter without deleted entries', () => {
    const { rows, counts } = saleRows(sales, lines, 'to_issue', (id) => clients[id], (id) => products[id]);
    expect(rows.map((r) => r.sale.id)).toEqual(['S2']);
    expect(counts).toEqual({ to_issue: 1, issued: 1, paid: 0, sample: 1, own_use: 1, all: 4 });
  });

  it('counts bags, one or many, and the free ones', () => {
    expect(bagsText([{ bags: 1, free: false }])).toBe('1 torebka');
    expect(bagsText([{ bags: 3, free: false }, { bags: 1, free: true }])).toBe('4 torebki (1 gratis)');
    expect(bagsText([{ bags: 5, free: false }])).toBe('5 torebek');
    expect(bagsText([{ bags: 22, free: false }])).toBe('22 torebki');
    expect(bagsText([{ bags: 8, free: false }], 'sample')).toBe('8 opakowań'); // a sample: any amount, so packs
    expect(bagsText([{ bags: 3, free: true }], 'own_use')).toBe('3 torebki'); // free counts only for a sale
    expect(bagsText([])).toBe('');
  });
});

describe('saleFacts', () => {
  it('shows the date of the sale, when it was added and by whom, and when the invoice was issued', () => {
    const s = sale(2, { date: '2026-11-10', created_at: '2026-11-11T10:00:00.000Z', invoice_status: 'paid', invoice_date: '2026-11-12' });
    expect(saleFacts(s)).toEqual([
      { label: 'Data sprzedaży', value: '10.11.2026' },
      { label: 'Dodano do Krakena', value: '11.11.2026 (partner@example.com)' },
      { label: 'Stan faktury', value: 'Opłacona' },
      { label: 'Data wystawienia faktury', value: '12.11.2026' },
    ]);
  });

  it('says "Not yet" before the invoice is issued, and samples have no invoice', () => {
    expect(saleFacts(sale(2, { created_at: '' }))).toEqual([
      { label: 'Data sprzedaży', value: '19.11.2026' },
      { label: 'Dodano do Krakena', value: '—' },
      { label: 'Stan faktury', value: 'Faktura do wystawienia' },
      { label: 'Data wystawienia faktury', value: 'Jeszcze nie' },
    ]);
    expect(saleFacts(sale(3, { kind: 'sample', invoice_status: '', created_at: '2026-11-11T10:00:00.000Z' })).map((f) => f.label)).toEqual(['Data próbki', 'Dodano do Krakena']);
  });
});

describe('clientFacts', () => {
  it("shows the client's name and name in CEIDG (no discount per client since 2026-11-27)", () => {
    expect(clientFacts('C1', { name: 'Café Nowa', registeredName: 'Nowa Kawa Sp. z o.o.', deleted: false })).toEqual([
      { label: 'Klient', value: 'Café Nowa' },
      { label: 'Nazwa w CEIDG', value: 'Nowa Kawa Sp. z o.o.' },
    ]);
  });

  it('a dash for what the client does not have, and a deleted client marked', () => {
    expect(clientFacts('C1', { name: 'Café Nowa', registeredName: '', deleted: true })).toEqual([
      { label: 'Klient', value: 'Café Nowa (usunięty)' },
      { label: 'Nazwa w CEIDG', value: '—' },
    ]);
  });

  it('says so when the client cannot be found, and shows nothing without a client', () => {
    expect(clientFacts('C9', undefined)).toEqual([{ label: 'Klient', value: '? (nie ma takiego klienta)' }]);
    expect(clientFacts('', undefined)).toEqual([]);
  });
});

describe('whoText and deletedEntryText', () => {
  const name = (id: string) => clients[id];

  it('names the client, a place typed in, or the reason an older own-use entry had', () => {
    expect(whoText(sale(1), name)).toBe('Café Nowa');
    expect(whoText(sale(1, { client_id: 'GONE' }), name)).toBe('? (nie ma takiego klienta)');
    expect(whoText(sale(1, { kind: 'sample', client_id: '', place: 'Café X' }), name)).toBe('Café X (nie jest klientem)');
    expect(whoText(sale(1, { kind: 'own_use', client_id: '', reason: 'Tasting at home' }), name)).toBe('Tasting at home');
    expect(whoText(sale(1, { kind: 'own_use', client_id: '' }), name)).toBe('');
  });

  it('writes a deleted entry without a dangling "·" when there is no who', () => {
    expect(deletedEntryText(sale(1), name)).toBe('19.11.2026 · Sprzedaż · Café Nowa');
    expect(deletedEntryText(sale(1, { kind: 'own_use', client_id: '' }), name)).toBe('19.11.2026 · Na własny użytek');
  });
});

describe('prices on the screen (owner, 2026-11-27)', () => {
  it('shows the saved net total of a fully priced sale, and nothing otherwise', () => {
    const priced = [line(2, 'S2', { unit_price_net_pln: '112', bags: '8', price_kind: 'special' }), line(3, 'S2', { unit_price_net_pln: '30', bags: '16', price_kind: 'discount' }), line(4, 'S2', { unit_price_net_pln: '', free: 'yes' })];
    expect(savedNet(sale(2), priced)).toBe(formatWholePln(137600)); // 8 × 112 + 16 × 30 = 1376 zł; the free bag is not counted
    expect(savedNet(sale(2), [line(2, 'S2', { unit_price_net_pln: '' })])).toBe(''); // saved before prices existed
    expect(savedNet(sale(3, { kind: 'sample', invoice_status: '' }), priced)).toBe('');
    expect(savedNet(sale(2), [])).toBe('');
  });

  it("explains each line's price, the weight and the discount, and the total", () => {
    const view = priceView(
      [
        { productId: 'P1', grams: 1000, bags: 8, free: false },
        { productId: 'P2', grams: 250, bags: 16, free: false },
        { productId: 'P2', grams: 250, bags: 1, free: true },
        { productId: 'P1', grams: 500, bags: 1, free: false },
      ],
      {
        weightGrams: 12_500,
        discountTenths: 250,
        discountKept: false,
        lines: [
          { kind: 'special', unitNet: 11200, totalNet: 89600, kept: false, retailGross: 22000 },
          { kind: 'discount', unitNet: 3000, totalNet: 48000, kept: true, retailGross: undefined },
          { kind: 'free' },
          { kind: 'missing', reason: 'produkt nie ma ceny za tę wielkość (zakładka Produkty)' },
        ],
        totalNet: 137600,
        complete: false,
      },
      (id) => products[id],
      (tenths) => (tenths === 250 ? '10–20 kg' : ''),
      230,
    );
    // One bag: the starting price (main price, net / gross), the discount or special price, the client's price (net /
    // gross, VAT 23 %, to the grosz): 220 zł is 178,86 zł net; 112 → 137,76 zł; 30 → 36,90 zł.
    expect(view.rows.map((r) => [r.item, r.bags, r.base, r.why, r.price, r.missing])).toEqual([
      ['GWATEMALA 1 kg', '8', `${formatPln(17886)} / ${formatWholePln(22000)}`, 'cena specjalna', `${formatWholePln(11200)} / ${formatPln(13776)}`, false],
      ['KENIA 250 g', '16', '', '−25\u00a0%, jak na fakturze', `${formatWholePln(3000)} / ${formatPln(3690)}`, false], // no main price now: no start shown
      ['KENIA 250 g', '1', '', 'gratis', '', false],
      ['GWATEMALA 500 g', '1', '', 'produkt nie ma ceny za tę wielkość (zakładka Produkty)', '', true],
    ]);
    // The gross total is the net total with VAT, rounded once: 1376 → 1692,48 zł.
    expect(view.totalGross).toBe(formatPln(169248));
    expect(view.summary).toBe('12,5 kg kawy na fakturze (bez gratisów) · rabat −25 % (10–20 kg)');
    expect(view.total).toBe(formatWholePln(137600));
  });

  it('says "bez rabatu" for a line priced without a discount', () => {
    const view = priceView([{ productId: 'P2', grams: 250, bags: 4, free: false }], { weightGrams: 1_000, discountTenths: null, discountKept: false, lines: [{ kind: 'discount', unitNet: 4800, totalNet: 19200, kept: false, retailGross: 5900 }], totalNet: 19200, complete: true }, (id) => products[id], () => '', 230);
    expect(view.rows[0]?.why).toBe('bez rabatu');
    expect(view.summary).toContain('· bez rabatu');
  });

  it('says when the discount is the one on the issued invoice', () => {
    const view = priceView([], { weightGrams: 25_000, discountTenths: 150, discountKept: true, lines: [], totalNet: 0, complete: true }, () => 'X', () => 'Do 10 kg', 230);
    expect(view.summary).toBe('25\u00a0kg kawy na fakturze (bez gratisów) · rabat −15\u00a0% (jak na fakturze)');
  });
});

describe('savedTotals', () => {
  it('counts the shipping of a sale whose lines were all removed', () => {
    expect(savedTotals(sale(2, { shipping_net_pln: '12.2' }), [], 230)).toEqual({ net: 1220, gross: 1501 });
    expect(savedTotals(sale(2), [], 230)).toBeNull();
  });

  it('includes the shipping (it is on the invoice)', () => {
    expect(savedTotals(sale(2, { shipping_net_pln: '12.2' }), [line(2, 'S2', { unit_price_net_pln: '10', bags: '1' })], 230)).toEqual({ net: 2220, gross: 1230 + 1501 });
  });

  it('adds each line\'s gross to the grosz, as the invoice does, and leaves free bags out', () => {
    // 3 × 10,01 zł = 30,03 zł net → 36,94 zł gross (36,9369); 1 × 0,99 zł → 1,22 zł (1,2177); free bag ignored
    const lines = [line(2, 'S2', { unit_price_net_pln: '10.01' }), line(3, 'S2', { bags: '1', unit_price_net_pln: '0.99' }), line(4, 'S2', { free: 'yes', unit_price_net_pln: '' })];
    expect(savedTotals(sale(2), lines, 230)).toEqual({ net: 3102, gross: 3694 + 122 });
    expect(savedTotals(sale(2), [line(2, 'S2', { unit_price_net_pln: '' })], 230)).toBeNull();
    expect(savedTotals(sale(3, { kind: 'sample', invoice_status: '' }), lines, 230)).toBeNull();
  });
});

describe('clientSales', () => {
  const sales = [
    sale(2, { date: '2026-11-10', invoice_status: 'paid', invoice_number: 'FV 1/11/2026', invoice_date: '2026-11-11' }),
    sale(3, { date: '2026-11-20', invoice_status: 'issued', invoice_number: 'FV 2/11/2026', invoice_date: '2026-11-21' }),
    sale(4, { date: '2026-11-25' }), // to issue, not priced yet
    sale(8, { date: '2026-11-01' }), // no lines left: sold nothing, not incomplete
    sale(5, { kind: 'sample', invoice_status: '' }), // a sample: not a sale
    sale(6, { client_id: 'C2' }), // another client
    sale(7, { deleted_at: '2026-11-19T10:00:00.000Z' }),
  ];
  const lines = [
    line(2, 'S2', { bags: '2', unit_price_net_pln: '100' }), // 2 kg, 200 zł net, 246 zł gross
    line(3, 'S3', { bag_size_g: '250', bags: '4', unit_price_net_pln: '31' }), // 1 kg, 124 zł net, 152,52 zł gross
    line(4, 'S3', { position: '2', bags: '1', free: 'yes', unit_price_net_pln: '' }), // free: not counted
    line(5, 'S4', { bags: '1', unit_price_net_pln: '' }), // 1 kg, no price
    line(6, 'S5'),
    line(7, 'S6'),
    line(8, 'S7'),
  ];

  it('lists the client\'s sales, newest first, with the invoice, kg and amounts', () => {
    const { rows } = clientSales(sales, lines, 'C1', 230);
    expect(rows.map((r) => [r.sale.id, r.date, r.invoice, r.status, r.kg, r.net, r.gross])).toEqual([
      ['S4', '25.11.2026', '', 'Faktura do wystawienia', formatKg(1000), '', ''],
      ['S3', '20.11.2026', 'FV 2/11/2026', 'Faktura wystawiona', formatKg(1000), formatWholePln(12400), formatPln(15252)],
      ['S2', '10.11.2026', 'FV 1/11/2026', 'Opłacona', formatKg(2000), formatWholePln(20000), formatPln(24600)],
      ['S8', '01.11.2026', '', 'Faktura do wystawienia', formatKg(0), formatWholePln(0), formatPln(0)],
    ]);
  });

  it('adds them up, counting the unpriced sale only in kg', () => {
    const { summary, incomplete } = clientSales(sales, lines, 'C1', 230);
    expect(summary).toBe(`4 sprzedaże · ${formatKg(4000)} · ${formatWholePln(32400)} netto · ${formatPln(39852)} brutto`);
    expect(incomplete).toBe(1);
  });

  it('counts a sale whose weight cannot be read as incomplete, its price still counted', () => {
    const { rows, summary, incomplete } = clientSales([sale(2)], [line(2, 'S2', { bag_size_g: 'abc', bags: '1', unit_price_net_pln: '50' })], 'C1', 230);
    expect(rows.map((r) => [r.kg, r.net])).toEqual([['', formatWholePln(5000)]]);
    expect(summary).toBe(`1 sprzedaż · ${formatKg(0)} · ${formatWholePln(5000)} netto · ${formatPln(6150)} brutto`);
    expect(incomplete).toBe(1);
  });

  it('has nothing for a client without sales', () => {
    expect(clientSales(sales, lines, 'C9', 230)).toEqual({ rows: [], summary: `0 sprzedaży · ${formatKg(0)} · ${formatWholePln(0)} netto · ${formatPln(0)} brutto`, incomplete: 0 });
  });
});

describe('clientSales: earnings (owner, 2026-12-01)', () => {
  it('shows each sale\'s earnings and margin, and the whole in the summary; ≈ with today\'s costs', () => {
    const costOf = (productId: string, grams: number) => (productId === 'P1' && grams === 1000 ? 5000 : undefined);
    const sales = [sale(2, { invoice_status: 'paid' }), sale(3, { date: '2026-11-20' })];
    const lines = [line(2, 'S2', { bags: '2', unit_price_net_pln: '100', unit_cost_pln: '40' }), line(3, 'S3', { bags: '1', unit_price_net_pln: '100' })];
    const { rows, summary } = clientSales(sales, lines, 'C1', 230, costOf);
    expect(rows.map((r) => r.earned.replace(/\s/g, ' '))).toEqual(['≈ 50,00 zł · 50 %', '120,00 zł · 60 %']);
    // 300 zł net, cost 80 + 50 = 130 zł: 170 zł earned, 57 % (an estimate in it: ≈)
    expect(summary.replace(/\s/g, ' ')).toContain('marża brutto ≈ 170,00 zł · 57 %');
  });

  it('says how many sales are left out of the earnings', () => {
    const { summary } = clientSales([sale(2), sale(3)], [line(2, 'S2', { unit_cost_pln: '40' }), line(3, 'S3', { bag_size_g: '250' })], 'C1', 230, () => undefined);
    expect(summary).toContain('(bez 1 sprzedaży)');
  });
});
