# Status

_Last updated: 2026-11-28_

Snapshot of where work stopped. Rewritten at the end of each session; see `CLAUDE.md` for lasting decisions.

## Done (all merged and live at https://gwiazda.github.io/kraken/)
- Sign-in, choose/create the Kraken sheet, versioned migrations with backup (sheet needs **data version 17**, 18 after the Contacts PR:
  "Special prices" (#36), "Sale notes" tabs, the products' status, the discounts' from_kg, the sales' price and Fakturownia columns; the owner clicks "Aktualizuj teraz" once if Kraken asks).
- Lots, Roasts and Sync with RoasTime (lots and roasts in one step, stock left per lot).
- Products (the one place for prices, beans, cost of one bag), Product planner, Packaging & discounts.
- Clients with special prices; Sales (sale / sample with any grams and follow-up notes / own use, invoice status);
  Offer (A4 preview, Save as PDF, "Use their special prices").
- Every list opens by clicking a row; ⚙ Settings on the right of the menu; Kraken opens on the Pulpit, the first tab (before 2026-11-29: Sales).
- Roasts: search, a filter under every column, pages. Sales works on a phone.
- **Polish screens**: every screen (#41–#44).

- **Phone layout for every tab** (#45), own use without "Po co?" (#46), offer discounts per invoice (#47), the 250 g
  price fills in 500 g and 1 kg (#48), sample sizes and client details in Sales (#49), general offer, product status
  W sprzedaży / Próbne / Wycofane (data version 14; only products on sale on the Offer) and Sales opening on
  "Faktura do wystawienia" (#50), no discount per client and the invoice price rules written down (#52), each
  discount's starting weight "od … kg" (#53), prices in Sales (#54), the Fakturownia middleman (#55).
- **Pulpit** (#63): the first tab and start screen, with "Do kontaktu" and "Do zapłaty".
- A client's page lists its sales and totals (#62). The owner's invoices from Fakturownia (09–11/2026, Krak only)
  imported once into the sheet (2026-11-29), with a backup copy first.
- **Fakturownia** (#56–#61, `docs/FAKTUROWNIA.md`): "Wystaw fakturę w Fakturowni…" (owner only, check screen),
  paid status read back, KSeF status and "nie ma jej w Fakturowni" on a sale's page. First real invoice matched.

## In progress
- **Margin and shipping** (branch `claude/margin-shipping`, data version 19): earned złoty and margin per invoice
  (sale's page, Sales list, client's page, Pulpit); shipping typed on a sale, invoiced as "Przesyłka".
- **Skontaktowano / Odłóż na 14 dni / Nie przypominaj** on the Pulpit (branch `claude/contact-done-snooze`, data version 18: the
  Contacts tab; the owner clicks "Aktualizuj teraz" once after the merge).
- Waiting on the owner: the next real invoice, to check Krak's bank account (secret `FAKTUROWNIA_BANK_ACCOUNT`) and
  the gross rounding with prices in grosze; then remove localhost from the middleman.

## Next steps (owner decides the order)
1. Filters and pages on the other lists (owner wants Roasts first, then the rest once happy).
2. Offer templates (e.g. a Christmas one).
3. Offer PDF straight to Google Drive (needs a PDF library).
4. Hand overrides of a discounted price (requirements section 5): probably not needed any more (special prices
   cover it); owner to decide whether to drop it.
5. Pulpit, later: this month vs last, top clients and coffees (REQUIREMENTS section 8).
6. A product made from the same coffee over several deliveries (FIFO, e.g. the new GWATEMALA): REQUIREMENTS section 6,
   "A product's beans", later (owner, 2026-11-27).

## Open questions for the owners
- Share the Kraken sheet with the partner (owner decides when).

## Reminders
- Both owners must have 2-Step Verification on their Gmail accounts before real data goes in.
- Never commit real roast files or business data (public repo). Use made-up test data.
