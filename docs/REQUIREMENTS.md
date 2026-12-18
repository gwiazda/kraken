# Kraken – Requirements

Functional requirements for Kraken, the internal inventory system of Krak Coffee Roastery.
Source: the owner's brief of 2026-11-06 (originally partly in Polish, translated here).
Polish column names from the brief are kept in brackets so they can be matched to the
spreadsheets the owners use today.

Status legend: **[R]** stated requirement · **[P]** Claude's proposal, awaiting confirmation · **[Q]** open question.

---

## 0. General

- **[R] Language (owner, 2026-11-20):** the **screens are in Polish only** (no language switch), with the words in
  `docs/GLOSSARY-PL.md`; dates on screen as 20.11.2026. The code, the sheet's tab and column names and these docs stay
  in **English**, so the data never changes because of the language. Polish proper names stay as they are (for
  example coffee names on the labels, such as "Gwatemala Espresso"). Translated in four steps, starting 2026-11-20.
- **[R] Users:** two owners, signing in with Google (see `CLAUDE.md`).
- **[R] Storage:** all data lives in one Google Sheet (see section 7).

---

## 1. Green coffee inventory

Record every delivery of green (unroasted) coffee and know how much is left.

**[R] Lots tab (confirmed by the owner, 2026-11-15).** One row = one delivery = one RoasTime container.

| Column (shown as) | Stored header | Filled by | Notes |
|---|---|---|---|
| Code | `code` | Kraken suggests | `COUNTRY-YY-MM` in capitals, e.g. `KENYA-26-11`; a second lot in the same month gets `-B`; spaces become dashes. Editable, unique |
| Name | `name` | RoasTime / owner | e.g. Kenya Kegwa |
| Country | `country` | RoasTime / owner | |
| Region | `region` | RoasTime / owner | optional |
| Altitude | `altitude` | owner | optional, text (a range like "1600–1800" works) |
| Process | `process` | RoasTime / owner | optional |
| Variety | `variety` | owner | optional (RoasTime has only codes) |
| Supplier | `supplier` | owner | optional; filled in automatically for lots with a RoasTime supplier code already named once |
| Delivery date | `delivery_date` | RoasTime suggests / owner | suggested from when the container was created |
| Quantity delivered (kg) | `quantity_kg` | RoasTime / owner | the container's starting amount |
| Coffee price, net (PLN) ⓘ | `coffee_price_net_pln` | owner only | whole delivery. Tooltip: "Entered by hand. Not imported from RoasTime." |
| Delivery cost, net (PLN) ⓘ | `delivery_cost_net_pln` | owner only | whole delivery; 0 if none. Same tooltip |
| Notes | `notes` | owner | optional |

Background columns (not shown as normal columns): `id`, `roastime_container_id`, `roastime_bean_id`, `roastime_supplier_code`,
`created_at`, `updated_at`, `created_by`, `deleted_at` (empty = active; a date = deleted then).

- **[R]** No product name on lots: one product can be a blend of several lots (designed with section 6).
- **[R]** Deleted lots are hidden behind a "Show deleted" switch, greyed out, with "Restore".
- **[R]** An imported lot without a price shows a small "Price missing" marker; the Costs & prices page shows "missing" instead of numbers.
- **[R] Import from RoasTime (built 2026-11-15).** Button "Import from RoasTime" on the Lots page. The owner chooses the
  `roast-time` folder each time (Chrome refuses to remember folders inside `~/Library`, "system files"); the screen
  shows the path with a Copy button and the steps. Kraken reads only `containers/` (deliveries) and `beans/` (coffees).
  A **preview** comes first; nothing is saved until "Import selected":
  - deliveries not imported yet: "Add as a new lot" (suggested code, no prices, so "Price missing") or "Skip";
  - lots imported before (matched by RoasTime's delivery ID): differences in name, country, region, process and kg
    are shown as tick boxes (RoasTime is the source of truth, but nothing changes unticked; an empty RoasTime value never
    empties a Kraken field);
  - deleted in RoasTime: only a note, Kraken deletes nothing; lots deleted in Kraken are left alone.
- **[R] (owner, 2026-11-15)** Lots entered by hand are never matched with or changed by an import. Every lot shows its
  **Source**: "RoasTime" or "By hand".
- **[R]** Prices, delivery cost, supplier, notes, code, altitude, variety and an existing lot's delivery date are never
  changed by an import. A new lot gets the supplier already known for the same RoasTime supplier code.
- **[R] Built (2026-11-15):** the Lots tab (migration to data version 2) and the Lots screen: list (newest delivery first,
  green price per kg, "Price missing", a "Check" marker for unreadable cells), add and edit. The form has sections Coffee,
  Delivery, Price (with the calculated green price per kg) and Notes (owner's request). Delete asks once on a full-width
  line under the lot; "Show deleted (N)" lists deleted lots greyed out with Restore; a spinner shows while Google works.
  The RoasTime import is described below.
- **[R] Prices moved (owner, 2026-11-16):** the Lots page shows the lot itself (description, delivery, stock left);
  the coffee price and delivery cost are edited on the lot's card under **Costs & prices** ("Edit price", with the
  green price per kg shown while typing). The data stays in the same Lots columns.

**[R] Computed by the app (never stored)**
- Green price per kg = (coffee price + delivery cost) ÷ quantity delivered.
- Green stock left (kg) = delivered − green weight of the roasts of that lot. Roasts are allocated to lots **oldest lot
  first** (FIFO), splitting a roast when a lot runs out, because RoasTime records only the bean, not the container.
  The owner can override the allocation, and assign or mark roasts that have no bean (comes with the roasting log).
- No low-stock warning (owner, 2026-11-15: would not be used).

---

## 2. Bag sizes (bag stock deferred)

**[R] Bag sizes are fixed (owner, 2026-11-16): 250 g, 500 g and 1 kg.** They are set in the code (no editor), and
used by the cost calculation (section 6), and later by invoice requests (section 4) and price lists (section 5).

**[R] Out of scope:** web shop sales (krakshop.pl) and cash register sales are **not** recorded in Kraken.
Only invoice requests are (section 4).

**[R] Decision (2026-11-06): no bag stock in the first version.** Kraken does not track how many packed
bags are on the shelf, because most sales are not recorded in it and the number would be wrong.
It tracks green coffee, roasts, invoice requests and prices.

**Possible later:** a stock count (enter the current number of bags per coffee and size when you count;
Kraken shows that count plus bags invoiced since), or quick "−N bags" stock-out entries.
Keep the data design open for this: the Bag sizes list and invoice lines already give what it would need.

---

## 3. Roasting log

**[R] Fields** (from the brief):
| English | Polish (original) |
|---|---|
| Coffee (green lot used) | Ziarna |
| Roast date | Data |
| Weight before roasting (g) | Masa przed wypałem (gramy) |
| Weight after roasting (g) | Masa po wypale (gramy) |
| Notes | Uwagi |

**[P] Computed:** roast loss % = (before − after) / before. The average loss per lot feeds the cost calculation (section 6).

**[R] Input:** manual entry **and** import from a file.

**[R] Built (2026-11-15): Roasts tab (data version 3), "Sync with RoasTime", stock left, Roasts page.**
- **Roasts tab** stores what RoasTime gives (`roasted_at`, `roast_name`, `green_g`, `roasted_g`, `roastime_roast_id`,
  `roastime_bean_id`) plus the owner's own fields: `lot_id` (only to override the automatic choice), `sample`, `notes`.
  Weights in grams (green whole grams; roasted may have one decimal, e.g. 132.5).
- **One "Sync with RoasTime"** (owner, 2026-11-15: lots and roasts in one place, one step), on the Lots and Roasts pages:
  choose the folder once, one preview, one "Sync". Roasts: new ones are added (no choice per roast); roasts with no
  green weight (or no time) are skipped and listed; roasts changed in RoasTime (time, name, coffee, weights) are listed
  and updated with one tick box; a roast no longer in RoasTime stays in Kraken (only a note). A sync never changes the
  lot, sample mark or notes, and never empties a value. RoasTime's comment becomes the notes of a new roast.
- **Which lot a roast used (calculated, never stored):** a lot chosen by the owner wins (reserved first); otherwise the
  lots of the roast's RoasTime coffee, **oldest delivery first**, splitting a roast when a lot runs out. If all lots of a
  coffee run out, the rest goes on the newest lot, which then shows below zero. Deleted lots are skipped. Lots entered by
  hand are only used when chosen. A roast without a coffee and without a chosen lot is not counted.
- **Samples (owner, 2026-11-15):** a sample with a coffee or a chosen lot counts in stock; without one it does not.
  RoasTime has no sample mark that Kraken can read, so samples are marked in Kraken.
- **Roasts with no coffee chosen in RoasTime, or whose coffee has no delivery in RoasTime, are samples and are not
  tracked** (owner, 2026-11-15): the sync does not import them (listed in the preview with the reason). One imported
  earlier is soft-deleted by the sync unless the owner gave it something in Kraken (a chosen lot, a sample mark or own
  notes; those are listed as kept). When a deleted one becomes a real roast (a coffee chosen, or its coffee's first
  delivery comes in the same sync), the preview offers to bring it back (own tick box, ticked; untick it if the roast
  was deleted on purpose). Risk accepted: a real roast saved without a coffee, or roasted before its delivery is entered
  in RoasTime, is left out of stock until that is fixed in RoasTime.
- **Stock left** per lot = delivered − green used, shown on the Lots page (below zero in yellow, with a note). A roast
  dated before the delivery of a lot it uses is marked "Before delivery".
- **Later (owner, 2026-11-16):** filters on the Roasts page (e.g. by coffee, lot, date, samples) and paging, so
  long lists are easy to sort out. Not urgent; after Costs & prices.
- **Roasts page:** newest first, roast loss %, the lot(s) used, marks (Sample, Needs a lot, Chosen, Before delivery);
  "Only roasts that need a lot"; Edit (lot, sample, notes; date and weights only for roasts entered by hand);
  Add roast by hand; Delete / Show deleted / Restore.
- Checked on the owner's real RoasTime data (2026-11-15): stock left matches the owner's estimate (21,5 / 31,2 / 30,4 kg).
- Not yet: "last sync" record in the sheet, CSV import of older roasts.

### Import from the Aillio Bullet R2 PRO (research, 2026-11-06)
The Bullet is used with Aillio's **RoasTime** software, which stores one **JSON file per roast**.
Locally they are in `~/Library/Application Support/roast-time/roasts/` (macOS) or
`%APPDATA%\roast-time\roasts\` (Windows). Roasts can also be exported as JSON from Roast World.

**Confirmed from two real roast files (RoasTime 4, Bullet R2 PRO, 2026-11-06).** Each file in
`roast-time/roasts/` is JSON with no file extension, named by the roast's `uid`, about 100–130 KB
(mostly per-second temperature curves). Fields Kraken uses:
| Kraken field | RoasTime JSON field | Notes |
|---|---|---|
| Roast date and time | `dateTime` | Unix time in **milliseconds**, UTC. Show in local time (Europe/Warsaw); a late-night roast can fall on the next calendar day |
| Coffee | `beanId` (+ `roastName`) | `beanId` points to a file in `roast-time/beans/`. `roastName` looks like `"<Coffee> <DD.MM.YYYY>-<batch>"`, for example `"Kenia 01.01.2026-3"` |
| Weight before (g) | `weightGreen` | grams, for example `1200` |
| Weight after (g) | `weightRoasted` | grams, for example `1026` |
| Notes | **not in the samples** | The partner (who roasts) sometimes writes notes in RoasTime; field name to be confirmed from a roast that has one |
| Duplicate check | `uid` | unique per roast |
| Change check | `updatedAt` | ms timestamp; changes when the roast is edited in RoasTime |
| Optional extras | `roastNumber`, `totalRoastTime` (s), `beanChargeTemperature`, `beanDropTemperature`, `indexFirstCrackStart`, `sampleRate` | stored only if useful later |

Kraken stores only these summary fields, never the temperature curves.
`roast-time/db.sqlite3` also exists, but its structure is undocumented and reading it in the browser
would need a large extra library, so Kraken reads the JSON files instead (same data).

**Ways to get the data out** (from forum posts, some years old; menus may have changed):
- **Roast World web (roast.world), single roast:** the roast's actions menu offers an export as **JSON**,
  and later posts also mention a **CSV** option.
- **The Roast World CSV** has a header block (bean name, green weight, date) and then a per-second
  temperature log. It does not appear to contain the roasted weight, so JSON is the better source.
- **The RoasTime desktop app** keeps every roast as a JSON file in the folder above. That gives
  **all roasts in bulk** without exporting one by one.
- No official bulk "roast history to CSV" export was found; it is a long-standing feature request.

**[P] Import design: "Sync roasts" button**
- **[R] Both owners use it the same way**, each on their own computer, with **Chrome**.
- **[R] Each person sets up their folder once**; after that, syncing needs no picking.
  - The first time, you pick the `roast-time/roasts` folder. Chrome remembers it in that browser.
  - Chrome can grant "allow on every visit"; then Kraken **syncs automatically when opened**.
    Otherwise Chrome asks "allow viewing files?" once per visit and **Sync roasts** is one click.
  - Browsers do not let a web page open a folder from a typed path, so the folder cannot be stored in the
    Google Sheet and reused on another computer. Each person picks it once on their own computer.
  - **[P]** The sheet records **when each person last synced** and how many roasts were found, so both can
    see whether Kraken is up to date (for example, "Last sync: partner, 2 hours ago, 3 new roasts").
- Safari and Firefox are not supported for syncing (they cannot remember folders). Manual entry works in any browser.
- Each sync reads **all** roast files and then:
  - adds roasts whose `uid` is not in Kraken yet;
  - updates roasts whose `updatedAt` changed (for example, roasted weight entered later), after showing what changes;
  - never deletes roasts from Kraken, even if a file is gone from the folder;
  - leaves Kraken-only fields (notes, lot link) untouched.
- **Coffee matching:** the first time a RoasTime `beanId` appears, you pick which green lot it is.
  Kraken remembers that, so later syncs match automatically. Unmatched roasts are listed for you to assign.
- Show a summary before saving: N new, N updated, N unchanged, N needing a lot, N missing roasted weight.
- Also accept a simple CSV with our five columns, for older roast history kept elsewhere.
- Files are read in the browser only; nothing is uploaded anywhere except the summary rows written to the Google Sheet.
- **[R] Notes:** keep a Notes column. Import RoasTime notes when present, and allow adding or editing notes in Kraken.
- **[Q]** Send one roast file that has a note written in RoasTime, so its field name is known. Not urgent.

---

## 4. Invoice requests

**[R]** A place where the partner records which invoices the owner needs to issue.

**[R] Fields:** number of bags, sizes, coffees, discount (if relevant), date, and a status showing whether the invoice has been issued.

**[P] Structure**
- One invoice request = header + one or more line items (an order often has several coffees and sizes).
  - Header: date, customer (from the contractor list, section 5), discount, status, notes, created by.
  - Line: coffee, bag size, number of bags, unit price (pre-filled from the price list, editable).
- **[R] Status:** `To issue` → `Issued` (with the invoice number and date issued) → `Paid`.
  Payment is tracked in Fakturownia today, so `Paid` is optional to use; it becomes useful once Kraken connects to the Fakturownia API.
- Totals net / VAT / gross calculated by the app.
- **[R]** Invoices are issued in **Fakturownia.pl**. Kraken only tracks the request and its status.
- **[R] Later (owner, 2026-11-27: decided how, not built yet):** Kraken connects to the Fakturownia API through a
  small middleman on Cloudflare Workers that keeps the API token secret, so nobody can see it. The full plan is
  in `docs/FAKTUROWNIA.md`; build exactly that when the owner asks for it. The idea of what it does (to be
  confirmed then): create a **draft** invoice in Fakturownia from a sale with one click, and fill in the invoice
  number in Kraken automatically.

**[R] Decided with the owner (2026-11-19):**
- **Clients** tab (built first): short name, NIP (checked: 10 digits with a valid check digit), email, registered
  name (CEIDG). A name or NIP can be there only once. The owner adds the existing clients by hand (real client data
  never goes into the code or tests). **No discount per client** (owner, 2026-11-27; it was there until then): the
  discount depends on each invoice's weight (see "Prices on an invoice" below), and a client's own prices are its
  special prices (section 5). Kraken no longer reads or writes the `discount_percent` column; it stays in the sheet.
- **Prices on an invoice (owner, 2026-11-27; built in Sales, `features/sales/pricing.ts`).** A sale's prices, and later
  the invoices made in Fakturownia (`docs/FAKTUROWNIA.md`), follow these rules, for each line:
  1. The client has a **special price** for this product and size (their page in Clients): that price, final. No
     weight discount on top of it.
  2. Otherwise the **wholesale price** (as on a product's page): the main gross price without VAT, minus the discount
     for the invoice's **total weight**, rounded to whole złoty. The discount levels are the ones set in **Packaging
     & discounts** (the owner may change them; the tab decides, not this text). A level applies **from** its
     starting weight: with today's levels, below 10 kg −15 %, **10 kg** to below 20 kg −25 %, 20 kg and more −30 %
     (10 kg exactly is already −25 %).
  - The total weight counts **every bag on the invoice, special prices included** (e.g. 8 kg at special prices +
    4 kg = 12 kg, so the others get −25 %), all sizes (250 g, 500 g, 1 kg), but **not free (gratis) bags**.
  - **Where each discount starts (owner, 2026-11-27; built, data version 15):** each discount in Packaging &
    discounts has an "od … kg" (`from_kg` column of the Discounts tab), the weight on one invoice from which it
    applies; the lowest starts at 0. An invoice gets the discount with the highest start not above its weight (10 kg
    exactly gets "from 10 kg"); below the lowest start, or while no start is typed, no discount. After the update
    the owner types it once for each saved discount (Kraken asks); while the tab is empty the defaults start at
    0 / 10 / 20 kg. A start can be used by one discount only.
- **Sales** tab (built, data version 10: "Sales" and "Sale lines" tabs): one record per entry, added by either owner: a **sale** to a client (lines: product, size,
  number of bags; a line can be free),
  a **sample** left somewhere (a client, or a place typed in), or **own use** (one of us took a bag; no reason asked, owner 2026-11-21; a reason saved earlier stays).
  Invoice status for sales: **To be issued → Issued (date) → Paid**; both owners can change
  it. Sales do not change stock (not now). The old sales stay in the old sheet as history.
  The list always opens on **Invoice to be issued** (owner, 2026-11-26; also when there is none) (filters: all first, then to be issued, issued, paid, samples, own use, with counts). The status
  is changed with **one dropdown** in the Invoice column, any status to any other (owner, 2026-11-19: simpler than
  separate buttons). **Two dates** (owner, 2026-11-19): the entry's date and the date the invoice was issued
  ("Issued on" column). Choosing Issued opens a small date box (today, or the date it already has); Paid has no date
  of its own and keeps the issue date (it asks for it only when there is none yet). Opening an entry shows these dates in a box
  at the top (owner, 2026-11-19): date of the sale, added to Kraken (day and by whom), invoice status, invoice issued on; for an entry with a client
  also the client's **name and name in CEIDG** (the discount too until 2026-11-27), read from Clients each time (never copied into the sale, so
  a change in Clients shows there; owner, 2026-11-24). It follows the client chosen in the form. Switching a new
  sample to a sale turns a size that is no bag size (100 g) into 250 g. The list then switches to **All** so the entry stays in view. No invoice number (owner, 2026-11-19): the
  `invoice_number` and `paid_date` columns stay in the sheet, unused.
- **Samples (owner, 2026-11-20):** a sample's line takes **any amount in grams** (e.g. 100 g, 150 g; 1 to 5000 g),
  not only the bag sizes; sales and own use stay on 250 g / 500 g / 1 kg. The size is chosen from **100 g, 150 g,
  250 g** (a new sample line starts on **150 g**), or **"Inna…"** to type any amount (owner, 2026-11-24). Each sample has **Follow-up notes**: a dated
  log ("2026-11-25: called, they liked the Kenia") under its form; add a note, delete an old one (can be restored);
  the newest one shows under the sample in the Sales list. Sheet: "Sale notes" tab (data version 13).
- **Prices in Sales (owner, 2026-11-27; built, data version 16; until then "no prices in Sales", 2026-11-19):** the
  partner may see them. A sale's form shows its prices live ("Ceny", per bag, owner 2026-11-27: the starting
  price, i.e. the product's main price, net / gross; the discount, or "cena specjalna"; the client's price, net /
  gross, to the grosz; no line totals, so nothing repeats; then the weight and discount, and the net and gross totals,
  the gross total being the net total with VAT), and the list a "Netto" column. **Saved with
  the sale** (owner's choice, so what Kraken shows matches what was invoiced): each line's net price in
  `unit_price_net_pln` (migration 10) and `price_kind` (special / discount), the sale's discount in
  `discount_percent` (migration 16). While the invoice is "to be issued", every save works them out again; **once
  issued (or paid), the saved prices and discount stay** (even "no discount"), and only a changed or added line is
  worked out; a saved line is matched by product and size, not by its place (removing a line changes no other), and
  only for the same client. A kept line shows no starting price (today's main price may not be the invoice's start).
  A sale lighter than the lowest discount's start (or with no discounts) gets no discount: the main price without
  VAT, in whole złoty. If special prices or Packaging & discounts cannot be read, the list still shows but a sale
  cannot be saved (no wrong price is shown or saved). Free bags,
  samples and own use have no price. A line that cannot be priced (no retail price for that size, discounts not set
  up) is saved without one and says why. A sale saved before prices existed shows no "Netto" until it is saved again.
  **Issuing the invoice in Fakturownia is for the owner only** (`docs/FAKTUROWNIA.md`; built 2026-11-28, data
  version 17: "Wystaw fakturę w Fakturowni…" on a saved sale, a check screen, then the VAT invoice; Kraken saves its
  number and link and reads back which invoices are paid; KSeF stays manual in Fakturownia). The invoice carries Krak's own
  bank account (owner, 2026-11-28: the Fakturownia account's default account is another one), set once as a
  Cloudflare secret, never in the code. A sale's page shows where its invoice is with KSeF (owner,
  2026-11-28: only there, not in the list; read from Fakturownia each visit, not stored), and says when Fakturownia no
  longer has it ("nie ma jej w Fakturowni", e.g. deleted there), leaving the owner to set the sale back to "Faktura do
  wystawienia" or delete it.
- **Smaller free bags (owner, 2026-12-10):** a free (gratis) bag of a sale may also be **100 g or 150 g**; those sizes
  appear in a line's size list only once "gratis" is ticked (unticking puts the line back on 250 g). Never sold, so
  no price; not on the invoice and not in the invoice's weight, like every free bag. Own use stays in the bag sizes.
- **Margin on each invoice** (labelled "Marża brutto" everywhere, owner 2026-12-01: zł and %; owner, 2026-12-01: "how much margin we have on it and how much złoty we earned"; data
  version 19, `unit_cost_pln` on Sale lines): each line's cost of one bag (Products' cost: beans with the roast loss,
  and packaging) is worked out and saved with the sale, like the prices, and kept once the invoice is issued (a later,
  pricier delivery never changes an invoice already made). Earned = net price − cost of every bag, free bags included
  (they cost coffee and earn nothing; a free 100 g or 150 g bag costs its coffee plus the 250 g packaging, owner
  2026-12-10); margin = earned ÷ net, whole percent (the gross margin, "marża brutto", as in
  Products: before other costs such as roasting energy or time; all amounts net of VAT); shipping is not counted. A sale saved
  before costs were saved (and the imported invoices) uses today's cost, shown with "≈". Shown on a sale's page (live,
  with an ⓘ), on the invoice check screen, in a "Marża brutto" column of the Sales list, on a client's page (per sale and in
  the totals) and on the Pulpit (this month and last month, by the sale's date; at the bottom, owner 2026-12-01). Without the costs (they could not
  be read) the margin is not shown and saving keeps the saved costs.
- **Shipping on the invoice** (owner, 2026-12-01: so the invoice never needs editing in Fakturownia; data versions 19
  and 20, `shipping_net_pln` and `shipping_name` on Sales): under a sale's prices, "Dodatkowa pozycja na fakturze": a name,
  "Przesyłka" unless changed (owner: e.g. "Przesyłka kurier"; only a changed name is stored), and the gross the client
  pays. Invoices are worked out from net prices, so it is saved as the net to the grosz, and the form shows exactly
  what the invoice will have (15,00 zł → 12,20 zł net + 23 % = 15,01 zł gross). It goes on the invoice as one more
  line with that name, 1 szt., is in the sale's totals (and in "Do zapłaty"), but not in the earnings or margin; the
  totals and "Zysk" are below it, at the bottom. Fixed once the invoice is issued.
- **Sales list** (owner, 2026-12-01: "the view is broken… do we need Ilość"): no "Ilość" column any more; "Zysk" shows
  ("Marża brutto") the złoty with the percent under it, so the row fits; "Produkty" lists one product under another. On the
  Pulpit, "Marża brutto" is a block with its heading like the others, at the bottom.
- **A client's sales** (owner, 2026-11-28: "when I open a client's details I would like to know how much I sold to
  them, the list of invoices"): the client's page (Clients → click the client) has a **Sprzedaż** section, read only:
  the totals ("3 sprzedaże · 4 kg · 324 zł netto · 398,52 zł brutto") and each sale, newest first, with its date,
  invoice number (a link to the invoice in Fakturownia when Kraken issued it), status, kg of coffee (free bags left
  out), net and gross (each line's gross to the grosz, as on the invoice). Samples and own use are not sales, and
  deleted sales are left out. A sale without saved prices counts in the kg but not in the amounts, and the section
  says so.
- **Which clients to contact**: on the Pulpit (section 8).

---

## 5. Price lists for contractors

**[R]** Per coffee: retail price, and prices with a discount, easy to look up when issuing an invoice.
Flexible enough to generate prices for any discount.

**[P] Proposal**
- **Retail price list:** one row per coffee × bag size, with net and gross price and a
  "valid from" date. The final prices come from the cost calculation (section 6) or are entered by hand.
- **Contractors:** name, tax ID (NIP), contact, and **default discount %**.
- **Price list view (computed, not stored):** pick a contractor (or type any discount %) and see
  the full price list with discounted net and gross prices, ready to copy or print.
- **Discount presets:** a short list (for example 10%, 15%, 20%) as quick buttons. B2B 15% is the current standard.
- **Special prices (optional):** replaced by "Special prices per client" below (2026-11-20).
- **Price history:** when prices change, the old ones are kept, so past invoice requests still show the price that applied then.
- **[R]** Discounts are taken off the **retail price**.
  (A percentage discount gives the same result whether it is applied to net or gross; only rounding can differ.)
- **[R]** No rounding: discounted prices are shown to the grosz (0.01 PLN).
- **[R]** Every discounted price can be **overridden by hand**. An overridden price is clearly marked,
  and can be reset to the calculated value.

**[R] Merged into Products (owner, 2026-11-18):** the Price list page is gone; **Products** is the one place for
prices (section 6, "Products and offers"). The rules below about wholesale rounding and discounts still apply; the
per-coffee prices and their history do not (a product keeps only its current price). The "Price list" sheet tab is no
longer read; the owner may delete it by hand (Kraken never deletes tabs). New sheets still get it, empty, because
migration 005 cannot be changed.

**[R] Decided with the owner (2026-11-16), Price list part 1 (replaced 2026-11-18, see above):**
- A **Price list** menu tab and sheet tab. It holds the **main price** per coffee and bag size: **gross**, set by
  clicking one of the suggested prices from Costs & prices or by typing one. Retail customers pay it.
  Each price is saved as a new row with a **valid from** date (today); old prices stay in the tab (price history);
  the newest row wins, also when a price is changed twice on one day.
- **Per coffee, not per lot:** lots with the same country and coffee name (e.g. "Kenya · Kegwa") are the same coffee,
  so a new delivery keeps the price. The suggestions come from the newest lot of that coffee.
- **Wholesale** prices are **net**, rounded to **whole złoty** (half up): main gross ÷ (1 + VAT), minus the
  discount, rounded (74 zł gross → 60,16 net → −15 % = 51,14 → **51 zł net**; gross for the invoice = 51 × 1,23).
  This replaces the "no rounding" rule above for wholesale.
- **Discounts:** 15 %, 25 % and 30 % from the start (a setting the owner can extend), plus any % typed once.
- Later (2026-11-20: customers are built as Clients, the offer PDF as the Offer page): special prices (below),
  hand overrides of a discounted price.

**[R] Special prices per client (owner, 2026-11-20).** A deal agreed with one client: a fixed **net** price (the
offers are wholesale) for one product and one bag size, e.g. "Café Nowa pays 38 zł for KENIA 250 g". Kraken
remembers it and uses it on that client's offers.
- **Where it is set: the client's page** (Clients → click the client). A **Special prices** section, one row per deal: product,
  size, their net price, and next to it what they would pay otherwise: the wholesale price at each discount ("instead
  of 41 zł (Do 10 kg) / 36 zł (10–20 kg) / 34 zł (20+ kg)", each discount's name from Packaging & discounts, since 2026-11-27 the discount depends on the invoice's weight;
  with no discounts set: "instead of 48 zł", the retail price without VAT) and what you
  earn on one bag with the gross margin, so the cost of the deal is visible. Add a row by choosing the product and
  size and typing the price; change or delete a row there. **No end date**: a deal stays until changed or deleted.
- **One deal per client, product and size.** Adding a second one is refused ("Café Nowa already has a price for
  KENIA 250 g: change that one"); so is restoring a deleted deal while another one exists.
- **Where it is used: the Offer.** The customer can be **picked from Clients**; typing a name stays possible (an
  offer for a café that is not a client yet). The standard discounts are still **ticked by hand**, as before. For a
  picked client with deals, a tick box **"Use their special prices"**: then a product and size with a deal shows
  **only the deal price**, net, with no label (no "Cena specjalna"), instead of the discount lines; a size without a
  deal shows the ticked discount lines as usual ("next to"). The owner may untick every discount and keep only the
  special prices ("instead"): sizes without a deal then show no wholesale price, and the owner unticks the products
  without a deal by hand. The offer keeps its "valid until" date (14 days).
- **Safety:**
  - A special price **does not change** when the product's retail price changes (it is an agreed deal). Each deal
    stores the retail price of that product and size **at the time it was set**; when today's retail price differs,
    the client's page marks the deal ("retail was 59 zł when this deal was set, now 64 zł") so the owner can decide
    to update it.
  - A deal that loses money is shown in red (as everywhere: below 0 % gross margin).
  - A deal whose product is deleted, or no longer has a price for that size, is **not used** on offers; the client's
    page shows it greyed with the reason. It comes back into use when the product (or the size's price) comes back.
  - Deleting a deal is a soft delete (can be restored), as everywhere.
- **Sheet:** a **Special prices** tab (data version 12): `client_id`, `product_id`, `bag_size_g`, `price_net_pln`,
  `retail_gross_pln_at_deal` (the retail price when the deal was set), plus the usual id / times / deleted.

- **Fitting the page** (owner, 2026-12-04: "dynamically fit the offer into the page… big gap at the bottom"): before a
  second page is started, the offer is tried on one page set tighter, in two steps (less space around and between the
  cards; then slightly smaller text). Only when even the tightest does not fit, the products flow onto more pages at the
  template's size, as before. The PDF is exactly the preview.

---

## 6. Cost calculation and pricing

**[R] A product's highest discount** (owner, 2026-12-04: "in one product offer only 15 % instead of 25 and 30 %";
data version 21, `max_discount_percent` on Products): "Najwyższy rabat (%)" in a product's form, empty for no limit.
The product gets the discount for the invoice's weight as any other, but never more than that (a cap, not a fixed
discount: a small invoice still gets the lower tiers' discount or none). Its kilograms still count for the weight
that sets the other products' discount. Applied everywhere a discount is: a sale's prices (the line shows "−15 %
(najwyższy dla produktu)"), the Offer (its banner's small print adds a line, owner 2026-12-04, unless the owner wrote the banner: "* INDONEZJA:
najwyżej -15%.", products with the same highest together; every tier at most that; tiers that end up the same are one row, owner 2026-12-04: no "triplicated
values": all the same → "Rabat -15%", some → their names together, e.g. "10–20 kg, 20+ kg (-25%)"), a
product's price table and the Planner's comparison (a column above it at the capped price, "maks. −15 %"), and the
"zamiast …" of a client's special prices. An issued invoice keeps its saved prices as always.

**[R]** Calculate what one bag of coffee costs to make, to set the retail price.

**[R] Columns from the brief** (one row per green-coffee delivery or lot):
| # | English | Polish (original) | Input or computed |
|---|---|---|---|
| 1 | Coffee | Ziarna | input (lot) |
| 2 | Delivery date | Data dostawy | input (lot) |
| 3 | Price per sack incl. proportional delivery cost | Cena ziarna za worek + dostawa proporcjonalnie | input |
| 4 | Quantity (kg) | Ilość kg | input |
| 5 | Unit price (per kg green) | Cena jednostkowa | = 3 ÷ 4 |
| 6 | Roast loss (%) | Strata na wypale | input, or average from the roasting log |
| 7 | Roasted weight from 1 kg green | Masa po wypale 1kg | = 1 kg × (1 − 6) |
| 8 | Cost of 1 kg roasted coffee | Koszt 1kg wypalonego ziarna | = 5 ÷ 7 |
| 9 | Cost of 250 g roasted coffee | Koszt wypalenia 250g ziarna | = 8 × 0.25 |
| 10 | 250 g bag (packaging) unit cost | Cena jednostkowa opakowania 250g | input (setting) |
| 11 | Label cost per 250 g bag | Koszt naklejek na opak 250g | input (setting) |
| 12 | Total cost of one 250 g pack | Koszt jednej paczki 250g | = 9 + 10 + 11 |
| 13–18 | Net and gross price at markup 2×, 2.5×, 3× | Cena netto/brutto (2x, 2.5x, 3x) | = 12 × markup; gross = net × (1 + VAT) |
| 19–20 | Final gross price (250 g / 1 kg) | Cena brutto końcowa (250g / 1kg) | input: the price you decide |
| 21–22 | Final net price (250 g / 1 kg) | Cena netto końcowa (250g / 1kg) | = gross ÷ (1 + VAT) |
| 23–24 | B2B 15% price (250 g / 1 kg) | B2b 15% (250g / 1kg) | = final price × 0.85 |

**[P] Make it flexible**
- **[R]** VAT rate is **23%** (default setting, editable).
- Packaging, labels, VAT rate and markups (2×, 2.5×, 3×) are **settings**, not fixed columns, so they can change.
- **[R]** Packaging and label costs must be **easy to add and change** in the app, per bag size.
  The 1 kg costs are not known yet; until they are entered, the 1 kg calculation shows "missing cost" instead of a wrong number.
- Calculate for **every bag size** in the size list, not only 250 g and 1 kg (packaging and label cost per size).
- **[R]** The cost of a bag must include **all costs that make up the bag** (beans after roast loss,
  packaging, labels, and any other per-bag item such as a valve or stamp). Other per-bag costs can be
  added as extra lines per bag size.
- **[R]** Energy is **not** included as a separate cost (too hard to measure).
- Final prices chosen here become the **retail price list** in section 5 (one source of truth).

**[R] Decided with the owner (2026-11-16)**
- The retail price is set **per lot** (delivery), as in the original sheet; the price list later uses the newest lot of each coffee.
- **Roast loss** = the average of the lot's roasts (weighted by the green coffee each took from the lot; a roast
  split over two lots counts with its part), unless the owner types their own % for the lot. A lot with no roasts
  with both weights yet uses the **default 15 %** (a setting).
- **All costs are net** (lot prices, delivery, bag items). Markup × cost of one bag = net price; gross = net × (1 + VAT).
- Amounts are exact during the calculation and rounded to the grosz (half up) only on the screen.

**Built (part 1, 2026-11-16):** a "Costs & prices" menu tab with two parts:
- **Prices per lot:** one card per lot: its price ("Edit price"), green price per kg, roast loss with its source and
  "Change", roasted from 1 kg, cost of 1 kg roasted, and for 250 g, 500 g and 1 kg: coffee, items, cost of one bag,
  net and gross price at each markup.
- **Bag costs & settings:** the cost items of each bag size (add, edit, delete); VAT, markups, default loss.
- **Made simpler (2026-11-16):** a card shows only the lot price, the cost of one bag and the suggested prices
  (gross in whole złoty, with their net) per size; the rest folds away under "Show calculation".
Tabs (data version 4): `Cost settings` (name, value), `Bag costs` (bag_size_id = the size in grams, item,
cost_net_pln), `Lot costs` (lot_id, roast_loss_percent). (A first test of version 4 on the owner's sheet also made a
"Bag sizes" tab; the owner deleted it, and Kraken never reads it.)
**Next (part 2):** the final gross price per lot and bag size (typed), with the net price and B2B −15 %; old prices kept.

**[R] Goal of Costs & prices (owner, 2026-11-16):** an easy way to check roughly what the price for the customer
should be. It must stay **simple**: the owner finds it already crowded ("too much data will kill us").
**[R] Two kinds of customers:** **retail** customers pay the retail price; **wholesale** customers get a discount
in percent off the retail price (see section 5).
**[P] Where it goes (Claude's advice, not decided yet):**
- *Costs & prices* answers only "what does a bag cost us, and what retail price makes sense". Each lot card shows the
  short answer (cost of one bag and the suggested prices); the step-by-step calculation folds away under
  "Show calculation".
- The **chosen retail prices** and the **wholesale view** (pick or type a discount %, see every coffee and size at
  that price) go to one separate **Price list** tab (section 5). That tab is what the partner uses day to day, and
  what an offer is made from.

**[R] Rounding of suggested prices (owner, 2026-11-16):** the suggested **gross** price is rounded to **whole
złoty** by the usual rule (half up: 74,50 → 75 zł); the net price is calculated from the rounded gross. The exact
amounts stay visible in the step-by-step calculation. (Built 2026-11-16.)

**[R] Costs & prices removed (owner, 2026-11-18):** the page is gone; what it held moved to where it is looked for:
- **Lots:** the lot's price and delivery cost are in the lot form again (section "Price (what you paid, without VAT)",
  with "= 77,00 zł for 1 kg of green coffee" while typing), plus an optional roast loss % (empty: the average of the
  lot's roasts, else the usual loss). The list shows **Price / kg** and **Roast loss**.
- **Packaging & discounts** (new menu tab; Settings stays technical): packaging items per bag size (net, the same for
  every product), **wholesale discounts with a short name** for the offer (at most 12 characters; add or remove any;
  "Discounts" tab, data version 7; the template's 15 / 25 / 30 % until the first change), VAT and the usual roast loss.
- The **multipliers are fixed** at 2×, 2,5× and 3× (no setting).
- **Offer:** tick which discounts to include, **at most 4 per offer** (each adds a price line to every card); names
  come from Packaging & discounts. If the banner does not fit under the last products, the last product moves to the
  next page with it, so no page holds only the banner. Checked with 4 discounts, 12-character names and 3 sizes.
- Short plain-language tooltips next to every number, in normal letters, floating above the page (owner, 2026-11-18).
- **Sync with RoasTime** is under Settings (owner, 2026-11-18), not on the Lots or Roasts page.
- The product page shows a column per discount from Packaging & discounts (no "Another discount" box).

**[R] A product's beans (owner, 2026-11-18; built, data version 8):** goal: "when I think about buying some beans I
need to know what price to put on my product".
- A product is made of **up to 3 beans**: a **lot** (its price per kg from Lots, its roast loss) or a **planned
  bean** not bought yet (a name, the quoted price per kg with delivery and without VAT, an optional roast loss;
  empty: the usual loss). Saved with the product ("Product beans" tab).
- Each bean has a **share of the bag** (whole percent), set on **one bar** (owner, 2026-11-19): drag the white divider
  between two colours, or type the percentage; the total is always 100 % (each at least 1 %). The colours are easy
  to tell apart (lime, orange, sky blue).
- In the form, the beans are on the left and the prices on the right (staying in view while the shares change);
  stacked on a narrow screen.
- Live under the beans, per size: **cost of one bag** (coffee + packaging), **suggested prices** at 2×, 2,5×, 3×
  (with VAT, whole złoty) as buttons with **what each earns per bag**, and what the typed price earns ("You earn" /
  "You lose" in red when it does not cover the cost). Earnings = the price without VAT minus the cost of one bag.
- Rule: roasted price per kg of a bean = green price per kg ÷ (1 − roast loss); the blend's = each bean's, weighted
  by its share of the coffee in the bag.
- The product page shows **Cost and earnings** (made of …, cost of one bag, what the retail price earns).
- **Suggestions (owner, 2026-11-19):** only the **250 g** bag gets 2× / 2,5× / 3× its cost (with VAT, whole złoty).
  **500 g and 1 kg follow the 250 g price** the owner set: as many 250 g bags as fit (2 or 4), without their
  packaging, plus the packaging of the one big bag (packaging with VAT), rounded to whole złoty. Example: 250 g at
  45 zł, packaging 6,48 zł with VAT: 1 kg = 180 − 25,93 + 6,48 = 160,55 → 161 zł. Without a 250 g price the bigger
  sizes say "Set the 250 g price first".
- **Typing the 250 g price fills in 500 g and 1 kg** (owner, 2026-11-23), in the Product planner and in a product's
  form, always (also over prices typed before, and in a product that so far sold only 250 g). Never the other way:
  changing 500 g or 1 kg does not change 250 g. Clearing 250 g leaves the others; 0 zł for 250 g gives 0 zł for the
  others (a filled-in price is never below 0 zł). A size whose packaging is not
  entered is not filled in.
- **Product planner** (owner, 2026-11-19; was "Planner"). Below the beans and prices it also shows the **wholesale
  prices** of the typed prices (the same table as a product's page, with what each price earns per bag; red when it
  loses money) and **Compare with your products**: the plan next to every product for one bag size (cost of a bag,
  retail price, what it earns, and what it earns at **each wholesale discount** set under Packaging & discounts,
  one column each with its name), sorted by what they earn. The product form
  stays without these. A product's page shows the earnings under its prices too (same table).
- **Gross margin next to every earning** (owner, 2026-11-19): wherever Kraken says what a bag earns (a product's
  Cost and earnings and its prices table, the Product planner's prices, suggestions, wholesale prices and comparison)
  it also shows the gross margin: the part of the price without VAT left after the cost of the bag, in whole
  percent (rule in `domain/prices.ts`). Every place has the same plain-words tooltip, and "How is this worked out?"
  explains it with the real numbers. Red below 0 %.
- **Product planner tab** (owner, 2026-11-19): the same beans-and-prices tool as in the product form, as a scratchpad:
  try beans (lots or planned), shares and prices, nothing saved. "Try in Product planner" on a product's page copies its
  beans and prices there (the product is not changed); "Create product from this" opens Add product with them
  filled in. One shared piece of code for both places, so they never differ.
- **Every number is explained** (owner, 2026-11-19): "Why … per kg?" (each bean's green price, how roasting makes
  it lighter, how the beans are mixed) and, per size, "How is this worked out?" (coffee, packaging, cost of one bag,
  what your price earns after VAT, how each suggested price is reached), in plain sentences with the real numbers.
  Folded by default; they stay open while the shares or prices change.
- **[R] Later (owner, 2026-11-27; not built): a product made from the same coffee over several deliveries.** E.g. a
  new GWATEMALA delivery for the same product, GWATEMALA espresso. Roasting is **FIFO**: the oldest delivery is used
  first, the next one when it is gone. Roasts and stock already work this way (section 3: a roast takes its RoasTime
  coffee's oldest delivery first). What is missing: a product's bean points to **one** delivery (`lot_id`), so its
  cost stays on that delivery's price after it runs out. To build: a bean can point to **the coffee** (all its
  deliveries), and the cost of a bag uses the delivery being roasted now (the oldest one with stock left). To decide
  then: what "the same coffee" means (the RoasTime coffee, as for roasts, seems natural), and whether the cost
  should switch only when the old delivery is used up.

**[R] Blend calculator (owner, 2026-11-17, later):** an easy way to see what a blend costs: pick coffees from the
lots, set each one's share with a slider, and see the cost of one bag of the blend (250 g, 500 g, 1 kg) and the
prices and earnings at the markups (2×, 2,5×, 3×, …). Nothing is saved, for now.

**[R] Products and offers (owner, 2026-11-17; built):**
- A **Products** page and tab: products named however the owner likes (e.g. "Kenia", "Gwatemala Espresso"),
  **not linked to lots**. Each has the details shown on the offer (country, region, altitude, processing, variety,
  flavour profile, brew method such as Espresso / Filtr) and its own **main gross price** per bag size (250 g, 500 g,
  1 kg; empty = not offered in that size). Only the current price is kept (owner, 2026-11-18).
- **Products is the one place for prices** (owner, 2026-11-18): the list stays simple (name, brew method, origin,
  main prices); clicking a product shows its main gross prices and its **wholesale prices at each discount** (net,
  whole złoty, with the gross), plus "Another discount" for any %. The offer uses the same prices.
- In the product form, suggested prices from a chosen lot (Costs & prices: cost of one bag × markup + VAT, whole
  złoty) are buttons that fill the price in; a price can also be typed. Only the price is saved, not the lot.
- An **Offer** page, in **Polish** (for Polish customers): customer name (optional: left empty it is a **general offer**, without "Dla:", file
  "KRAK Oferta DD.MM.YYYY"; owner, 2026-11-26), date, **valid for 14 days** (the "valid
  until" date is on the offer), ticked products, ticked bag sizes and ticked discounts (from the discount setting),
  each with a name such as "Do 10 kg" (default names for 15 / 25 / 30 %: "Do 10 kg", "10–20 kg", "20+ kg").
  Prices on the offer: wholesale **net**, rounded to whole złoty (as on the product page), one block per size;
  "Sugerowana cena detaliczna brutto" (the main gross price) under **250 g only**.
- The owner sets the **order** of the products on the offer (↑ ↓). Empty product details are left out.
- **Product order** (owner, 2026-11-19): drag and drop on the Products page (a ⠿ grip on each row; mouse or finger;
  the arrow keys on a focused grip; owner found ↑ ↓ buttons clumsy) saves the order in the sheet in the background
  (owner, 2026-11-20: no reload, page not locked; the new order shows at once, saves run one after another) (`position` column of
  the Products tab, data version 11). The Offer page starts in that order, and ↑ ↓ there still changes it for that
  one offer only (not saved). Other lists of products (Product planner, Sales) use the same order. Products without
  a position (new ones) come last, by name.
- **Product status** (owner, 2026-11-26; data version 14, `status` column of the Products tab): **W sprzedaży** (on
  sale; empty cell, so every product from before stays on sale), **Próbne** (trial, `trial`) or **Wycofane**
  (withdrawn, `retired`), chosen in the product's form. The Products list is in three sections in that order (Próbne
  and Wycofane only when they have products); dragging moves a product inside its section. **Only products on sale
  go on the Offer.** Sales still lists every product. A status Kraken cannot read is named as a problem, the
  product shows with those on sale but never goes on an offer, and editing it keeps the cell until a status is chosen.
- **The Products list's columns** (owner, 2026-12-15: "Profil smakowy" added): Produkt, Pochodzenie, Profil smakowy
  (the product's own field, as typed in its form; not in a narrow window between phone and computer width, nor
  among the deleted products, so the names keep their room) and the gross price of each bag size.
- The **yellow banner** text is made from the ticked discounts and sizes, and can be changed per offer (title, main
  line, small print; "Back to the standard text"). "Sugerowana cena…" stays on one line.
  **Discounts count per invoice** (owner, 2026-11-21; was per month): the main line has no "/ mies." and the small
  print says the discount depends on the total weight of coffee on one invoice, any coffees and bag sizes combined on
  that invoice (the sizes are named only when two or more are on the offer).
- **Prices never move under a product name** (owner, 2026-11-17): a long name gets smaller (22 → 16 pt) on one line,
  then wraps onto two lines (18 → 16 pt), and only a very long one takes more. With all three bag sizes ticked there
  is no room beside any name, so every card on that offer puts its prices under the name (one layout for the offer).
- The design is the owner's HTML template (logo, crack, lime bean icon, cards, yellow banner), A4; products flow onto
  more pages as needed. The page background is pure black (#000, template #0a0a0a) so the logo's black background
  does not show as a box.
- **PDF:** "Save as PDF" opens Chrome's print window with the file name filled in, e.g. "KRAK Oferta dla Kawiarnia
  Pod Lipą 16.11.2026" ("KRAK" in front: owner, 2026-12-15). No new library. Offers are **not stored** in Kraken (owner: keep it simple; the PDF is the record).
- **Later: more offer templates** (owner, 2026-11-17), e.g. a Christmas one (with Santa), chosen per offer.
- **Later:** Kraken makes the PDF itself and puts it on Google Drive (shared "Kraken offers" folder) — needs a PDF
  library (a picture of the page, or the design redrawn in code). Until then, Google Drive for desktop can make the
  saved PDF appear on Drive.

---

**[R] Start page (owner, 2026-11-20):** Kraken opens on **Sales**, and Sales is the first tab in the menu (Sales,
Lots, Roasts, Products, Product planner, Offer, Clients, Packaging & discounts; ⚙ Settings on the right). An unknown
browser-history entry also leads to Sales.

**[R] Phones (owner, 2026-11-20: "the partner uses Sales at the cafés"):** on a phone (up to 640 px wide) the Sales
list shows one card per entry (date and kind, client or place, products, bags, the invoice status and Delete; tap
the card to open it), the form's product lines stack (product on its own line, then size, bags and free), a round
"+ Add" button stays in the corner, buttons are at least 44 px tall and fields use 16 px text (so the iPhone does
not zoom in). On a computer nothing changes. Other tabs: phone layout to follow.

**[R] Search, filters and pages (owner, 2026-11-20):** a list has a **search bar** (looks in every column; capitals,
accents and the Polish ł ignored) and a **filter under every column heading**: a list of the values (e.g. coffee,
lot), a month list for dates, a "contains" box for names, "from – to" boxes for numbers (kg, %). **25 per page**
with Previous / Next and "Showing 1–25 of 89", changeable to 50 / 100 / All. What is typed or chosen is
**remembered until the page is reloaded**; "Clear filters" resets it. One shared piece (`core/listFilter.ts`,
`ui/listView.ts`). Built on Roasts first; the other tabs follow once the owner is happy with it.

**[R] Lists (owner, 2026-11-20):** on every tab a row opens its page (or its edit form) when clicked anywhere; there
are no Edit or Details buttons. Buttons in the row (Delete, Restore), the status dropdown and the drag grip keep
their own click. With the keyboard: Tab to a row, Enter opens it.

## 7. Data storage and schema changes (Google Sheets)

**[R]** Everything is stored in a Google Sheet. Requirements will change over time, and **no data may ever be lost** during a schema change.

**[R] Data safety rules (confirmed by the owner, 2026-11-09).** Everything Kraken builds must be migration-proof:
- **Structure changes** (new tab, new or renamed column) go through **versioned migrations**. A `_meta` tab holds the
  schema version. Before a migration the app (1) makes a **full copy of the spreadsheet** in Google Drive as a backup,
  (2) runs the migration, (3) checks that all data is still there (row counts match), and only then (4) updates the version.
  If any step fails, the version stays as it was and the backup copy remains.
- Migrations only **add or rename** columns and tabs. Old columns are kept until the owner confirms they can go.
- **Everyday edits** (add, change, delete a record) do not make a full copy each time. They are protected by:
  **no hard deletes** (rows get a `deleted` flag, so a mistake can be undone), `created_at`, `updated_at` and
  `created_by` on every row, and Google Sheets' own **version history**.
- **The app reads columns by header name, not by position**, so adding or reordering columns never breaks anything.
- **Every row has a permanent ID.**
- **Only inputs are stored.** Stock levels, costs and discounted prices are calculated by the app,
  so changing a formula needs no data migration.
- An app version that finds a sheet with a **newer** schema version than it knows refuses to write to it
  (an old open browser tab must not damage data written by a newer Kraken).
- **Every migration has automated tests** that prove no data is lost.
- **Why not a new file for each version:** a new file gets a new ID and needs re-sharing, and data
  could be split across files. Updating in place with a backup copy first is safer.

**[R] Built (2026-11-09):** Kraken creates the spreadsheet with a `_meta` tab (`app` = `Kraken`, `schema_version`,
`created_at`) and checks it every time it opens a sheet.

**[R] (owner, 2026-11-15)** Creating a sheet is owner-only and rare: the button "Create Kraken sheet" appears only on
`https://gwiazda.github.io/kraken/?new-sheet`. Everyone else sees only "Choose existing sheet"; Google's file window has
"All spreadsheets" and "Shared with me" tabs. New sheets are named "Kraken YYYY-MM-DD" (Drive allows duplicate names).

**[R] Built (2026-11-15): migrations.** When Kraken opens a sheet with an older data version, it shows what will change
and the backup's name, and does nothing until someone clicks **Update now**. Then, in the browser: (1) a full copy named
"Kopia zapasowa Krakena YYYY-MM-DD (przed vN)" is made in Google Drive and checked against the sheet (same tabs, same number of rows, same header rows; not
every cell, because formulas like `=TODAY()` can show a different value in the copy); (2) the
migration runs; (3) Kraken checks every old tab has the same number of rows and the new headers are there; (4) only then
`schema_version` is raised. A failure at any point leaves the version as it was; clicking Update now again is safe (steps
already done are recognised). A tab with the same name that Kraken did not make is never touched. Old backups stay in
Drive until the owner deletes them. A brand-new sheet is created in one all-or-nothing request with every tab the
migrations describe (a test checks it equals an updated old sheet).

**[R] Tabs:** one tab per kind of record, with row 1 as column headers, each added by a migration when its feature
is built. Today (data version 21): `_meta`, Lots, Roasts, Cost settings, Bag costs, Lot costs, Price list (no longer
read), Products, Discounts, Product beans, Clients, Sales, Sale lines, Special prices (section 5, version 12), Sale
notes (follow-up notes on samples, section 4, version 13); version 14 adds the products' `status` column, version 15 the discounts' `from_kg`, version 16 a sale's `discount_percent` and its lines' `price_kind`, version 17 a sale's `fakturownia_id` and `fakturownia_url`, version 18 the Contacts tab (section 8), version 19 each sale line's `unit_cost_pln` and a sale's `shipping_net_pln`, version 20 a sale's `shipping_name`, version 21 a product's `max_discount_percent` (section 6).
- **[P]** You can still open and read the sheet directly. Editing it by hand is possible, but the app is the preferred way.

---

## 8. Pulpit (dashboard)

Owner, 2026-11-29: "a one stop shop to see the most important information"; the clients worth contacting (asked
2026-11-28). **[R]** A **Pulpit** tab, first in the menu; Kraken opens on it (before: Sales). Worked out from the sales each
time; only what was done about a contact is stored (below). Both owners see it. First version, two blocks (owner's choice):

- **Do kontaktu**: one row per client (or place, for a sample left at a café that is not a client yet), with its
  reasons, the longest wait first. Plain rules from dates (owner, 2026-11-28: few orders so far, so no guessing):
  - **no order for a while**: 30 days or more since the last sale; a client with 3 or more sales gets its own
    rhythm instead: 1.5 × its usual gap between orders (the median), never less than 14 days. Sales within a week
    of an order's first day count as that one order (one order was once invoiced in five invoices over a week);
  - **a sample with no order since**: from 7 to 60 days after the sample, while that client has no sale dated the
    same day or later (a place that is not a client: always, in that window);
  - **a first order**: 7 to 21 days after a client's only sale: ask how the coffee is going.
  A sale dated in the future counts as ordered. Deleted clients and entries are left out.
- **Do zapłaty**: invoices issued and not paid ("Faktura wystawiona"): number (linked to Fakturownia when Kraken
  issued it), client, gross (each line's gross to the grosz, as on the invoice), due date = invoice date + 14 days,
  and how many days past due; the longest past due first; on top how many, the gross total and how many past due
  (an invoice without saved prices is left out of the total, and the summary says so). When the Pulpit opens it asks
  Fakturownia which of Kraken's invoices are now paid, as Sales does (one shared step, `sales/paidSync.ts`), so a
  paid invoice never shows here as overdue.
  An invoice made by hand in Fakturownia may have had another payment term.
- **Compact** (owner, 2026-11-29: "at first sight who is not ordering… the instruction hidden somewhere"): Do
  kontaktu is one line per client, name and the longest-waiting reason in a few words ("48 dni bez zamówienia",
  "próbka 11 dni temu, bez zamówienia", "(+1)" for more); a click opens the full reasons, the last contact and the
  buttons. The explanations are behind an ⓘ next to each heading. Do zapłaty is one summary line; a click opens the
  invoices.
- **Skontaktowano / Odłóż / Nie przypominaj** (owner, 2026-11-29; "Contacts" tab, data version 18), in each opened
  row. Each button first opens an optional note (at most 500 characters), then saves:
  - **Skontaktowano**: records the contact. The row goes away and
    comes back only when its reason is true again counting from that day: the quiet rule's days start from the
    contact (if later than the last order); a sample or a first order dated on or before the contact is settled. The
    row shows "Ostatni kontakt: date – note" when it is back.
  - **Odłóż na 14 dni**: hides the row for 14 days without recording a contact (e.g. on holiday, or they will call).
    After that it is back if the reason still holds. Snoozed rows are listed under "Odłożone" with "Przywróć teraz".
  - **Nie przypominaj** (owner, 2026-11-29: "ignore forever, with Przywróć teraz"), after a "Tak, nie przypominaj"
    confirmation: the client (or place) never shows on the list again, e.g. the café closed or does not want to work
    with Krak. All such are listed under "Bez przypomnień" (also when they have no reason today) with "Przywróć teraz".
  - After any of them, "Cofnij" on top undoes it (soft delete). For a place that is not a client, the action is stored
    with the place's name (matched without capitals and spaces around).
- Later, if wanted: sales this month vs last, sales waiting for an invoice, top clients and coffees.

---

## 9. Nuty: what customers taste (public pages, being built locally, not released)

Owner, 2026-12-15: a QR code on every bag opens the coffee's page, where a customer marks (or types) what they taste;
everyone who opens the page sees what others tasted, shown attractively; the owners screenshot it for Instagram.
Planned with the owner 2026-12-15; build in the steps at the end, each its own PR, only when the owner asks.

**[R] Decided (owner, 2026-12-15):**
- **Address:** `nuty.krakcoffee.pl` (the owner's domain, DNS at OVH: one record pointing the subdomain to Cloudflare;
  the main site and e-mail untouched). One readable address per coffee, e.g. `nuty.krakcoffee.pl/kenia-kegwa`.
- **Every bag carries it, the 1 kg bags for cafés too** (owner, 2026-12-15): the same QR and page as the coffee's
  other bags.
- **One QR code per coffee** (not per roast: the partner must not have to remember dates). A coffee is a **Kraken
  product** (its id never changes): a new delivery of the same coffee stays the same product, same QR, same page; a
  different coffee with a similar name (another Kenia later) is a new product, new QR, new page; the old page stays.
- **The address is chosen once:** "Publish" on a product suggests it from the name, the owner may change it, Kraken
  checks it was never published before (any product, deleted and Wycofane ones too, and the public site's own list),
  so an old bag never opens a new coffee; after publishing it never changes (it is printed), also if the product is renamed.
  Stored in a new Products column (a migration, with the usual backup).
- **Everything in Polish** (Polish customers).
- **Tastes:** the SCA flavour list in Polish, in two steps (a group such as Owocowe, Kwiatowe, Słodkie, Orzechowe i
  kakaowe, Przyprawy, then a taste), **and an equally visible field to type one's own words**. Typed words are shown
  only after the owner approves them in Kraken (and may be merged into a list taste). The SCA words are used; the SCA
  wheel picture is not (own design in Krak colours). **[Q]** Check SCA's terms for the words before building.
- **Kraken is the only admin** (no second login on the public site): publish a product, the QR code, approve typed
  tastes, later the discount codes. Kraken sends only the published fields (name, origin, the owners' tasting notes)
  to the public site; the public site never reads the sheet or anything else from Kraken. The public site accepts
  these admin requests only with the two owners' Google sign-in, checked on its server as the Fakturownia middleman
  does (Kraken is a public page and cannot keep a secret; the repo is public).
- **QR code made by Kraken** on the product's page, "Pobierz kod QR", an SVG file for the label; made once (the
  address never changes). A small, well-known QR library without dependencies may be added for it (owner, 2026-12-15).
  Never an online "dynamic QR" service (subscription; codes die when it stops). Print at least about 2 × 2 cm with a
  white margin; test-scan a printed label on a few phones before a batch.

**[P] How it works (Claude's plan, agreed in outline 2026-12-15):**
- **The public site:** Cloudflare (as the Fakturownia middleman, free plan), its own small database (Cloudflare D1)
  for the answers (free plan, limits as of mid-2026, to check when building: 5 GB, 5 million rows read and 100 000
  written a day; Turnstile free too), never Google Sheets: strangers never touch the owners' sheet, and an attack on the public site
  reaches no business data.
- **The page:** the coffee's name, origin and the owners' notes; "Wpisz, co czujesz" and the list; optional brew
  method (espresso, przelew, AeroPress…). After sending, the results at once with the person's answer included.
  Results shown only from about 5 answers: below that, everyone (also right after sending) sees a thank-you and
  "Bądź jednym z pierwszych", without how many have answered (owner, 2026-12-15).
- **Against bots and floods, without e-mails or names:** Cloudflare Turnstile (invisible check);
  one answer per phone per coffee (a small note in that phone's browser: "already answered"; private mode or another
  browser gets round it, accepted for taste notes); at most a few answers per internet connection per hour (the
  only a salted hash of the address is kept, for at most an hour, then deleted; nothing else about the person). Only list tastes count automatically; typed words wait for approval.
- **Instagram card:** a 1080 × 1350 view of a coffee's results in Krak colours (top tastes as bars or a word cloud,
  "na podstawie 48 osób"), ready to screenshot.
- **Steps:** (1) the public page and results; (2) saving answers with the protection; (3) in Kraken: Publish, the
  address, the QR code, approving typed tastes; (4) the Instagram card. The subdomain (OVH and Cloudflare,
  step-by-step for the owner) is set up on release day, not before.

**[R] Built locally, released at once (owner, 2026-12-18):** Nuty is built in small reviewed PRs merged to `main`
like any other work, so normal Kraken improvements go on in between, but nobody sees it until the owner says
"release":
- **The site** (`nuty/`) runs only on the owner's computer (once `npm ci --prefix nuty`, then `npm run dev --prefix nuty`, http://localhost:8787, with a
  local database). Nothing publishes it: no workflow, no address.
- **Its parts in Kraken** (the Nuty tab, later Publish and the QR codes) are behind one switch, `__NUTY_ENABLED__`
  (`vite.config.ts`): on in `npm run dev`, off in the live build, where the code is left out of the published files
  entirely (not just hidden). `npm run build` fails if it is there anyway (`scripts/check-release.mjs`), so on every PR.
- **The sheet is not changed while building.** The local Kraken uses the real sheet, so a Nuty migration run locally
  would update the sheet for the live Kraken too, which does not know that version yet. Nuty's data stays in its own
  database until release; the Products column for the address comes with the release (or earlier, as an ordinary
  harmless migration, only if the owner agrees).
- **Release day, one PR:** the switch to `true`, the build check removed, a publish workflow for `nuty/`, the
  subdomain, then the QR codes printed. The name (Nuty) can still change until then: in Kraken and the site it is in one place each.

**Later (owner, 2026-12-15: no access to the shop's codes yet):**
- **A −10 % code for sharing tastes**, for the shop at krakshop.pl (built by someone else; the owners have only its
  admin panel). Plan: a pool of single-use codes generated in the shop's admin (each once, e.g. 30 days), pasted
  into Kraken, one shown after sending ("Kopiuj" and a link to the shop); Kraken shows how many are left. Not one
  shared code (it spreads to coupon sites). With a reward some answers will be careless; the many real ones still
  lead. The page should say so plainly (Polish consumer rules on published opinions, Omnibus; Claude's reading, not
  legal advice): "Za podzielenie się smakiem dostajesz kod −10 %. Nie sprawdzamy, czy kawa była kupiona w naszym
  sklepie." **[Q]** Which platform the shop runs on, and whether it can generate many single-use codes at once.
