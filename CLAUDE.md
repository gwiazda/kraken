# Kraken

Internal management system for **Krak Coffee Roastery**. Kraken is the app name.

## Purpose
Track the roastery's operations: green coffee inventory, roasting log (manual entry and import from the
Aillio Bullet R2 PRO), invoice requests, contractor price lists and the cost calculation
that sets retail prices.

**Full requirements: `docs/REQUIREMENTS.md`.** Read it before building any feature. When the owners add or
change a requirement, update that file in the same PR. Items marked [P] are proposals and [Q] are open questions:
do not treat them as decided until the owner confirms.

## Language
- **The screens are in Polish** (owner, 2026-11-20: Polish only, no language switch): every label, button, tooltip
  and message. Use the words in `docs/GLOSSARY-PL.md` (e.g. the Lots tab = Zielone ziarno, a lot = dostawa, Roasts = Wypały, Own use = Na własny
  użytek). Dates on screen as 20.11.2026 (`formatDate` in `core/dates.ts`); the sheet keeps storing 2026-11-20.
  Numbers that change a word use `core/polish.ts` (1 wypał, 2 wypały, 5 wypałów).
- **Code, sheet column names, tab names, code comments and the docs stay in English** (the data never changes
  because of the translation). When the owners write Polish, the requirements are still written in English.
- Translated in 4 steps (2026-11-20, PRs #41–#44): every screen is Polish. New screens are written in Polish from the start.

## Users
Internal only. Exactly two users: the owner and their business partner, both on Gmail accounts.
No public access. Sign-in is with Google. Access is enforced by Google: the spreadsheet is shared only with the two Gmail accounts.

## Architecture (decided so far)
- Front-end: a static site hosted on **GitHub Pages**
- Database: **Google Sheets**
- Authentication: **Google Identity Services (OAuth 2.0) in the browser**. The page calls the Google Sheets API
  directly with the signed-in user's access token. No backend and no Apps Script.
  Reason: Google enforces access through sheet sharing, there are no secrets to store, and there is nothing to host.
  **One exception (decided 2026-11-27; full plan `docs/FAKTUROWNIA.md`):** Fakturownia. A small TypeScript
  middleman on Cloudflare Workers (free plan), `worker/src/index.ts` (built 2026-11-28, tested with the app), keeps
  the Fakturownia API token as a secret, accepts only Kraken's own Google sign-in of the two owners and only listed
  actions (issuing: the owner only; never KSeF). Reason: that token gives full access to the account and a browser
  can never keep a secret. Published by `.github/workflows/worker.yml` (main only) with Cloudflare's `wrangler`,
  locked in `worker/package-lock.json` and used only by that workflow, so it is not an app dependency (owner informed 2026-11-28). Invoices carry Krak's own bank account when the optional secret `FAKTUROWNIA_BANK_ACCOUNT` is set (owner 2026-11-28: the account's default is not Krak's). Kraken talks to it through `core/fakturownia.ts` (`FAKTUROWNIA_PROXY_URL` in `config.ts`, in `connect-src`); Sales issues invoices (`features/sales/invoice.ts`, migration 17) and, once per visit, reads back which are paid and where each is with KSeF (owner 2026-11-28: shown only on a sale's page, not stored; the middleman reads invoices one by one, 4 at a time, at most 40 per request, as KSeF.md documents the KSeF fields only for one invoice); an invoice Fakturownia no longer has (404, the middleman's `missing`) shows "nie ma jej w Fakturowni" there, nothing changed automatically.
- **Second exception, Nuty** (owner, 2026-12-15; REQUIREMENTS section 9; **being built, not released**): `nuty.krakcoffee.pl`,
  a public page per product where customers mark what they taste, on Cloudflare with its own database (D1), never the
  sheet. Reason: strangers must never touch the owners' sheet. Kraken is its only admin (publish, QR codes, approving
  typed tastes); the site accepts admin requests only with the two owners' Google sign-in, checked on the server as
  the Fakturownia middleman does. **Built locally, released at once** (owner, 2026-12-18; REQUIREMENTS section 9):
  the site is `nuty/` (a Cloudflare Worker, `nuty/src/index.ts` with only the handler exported, pages in `page.ts`;
  tested and type checked with the app; run with `npm run dev --prefix nuty`, Cloudflare's `wrangler` locked in
  `nuty/package-lock.json`, a tool and not an app dependency, like `worker/`; nothing publishes it). Its parts in
  Kraken (`features/nuty`, loaded with `import()`) are used only behind `__NUTY_ENABLED__` (`vite.config.ts` `define`,
  declared in `src/release.d.ts`; true in `npm run dev` and the tests, false in the live build, so the code is left out).
  Always test the flag where it is used (`if (__NUTY_ENABLED__)`): a constant exported from a module did not drop the
  code (checked 2026-12-18). `npm run build` ends with `scripts/check-release.mjs`, which fails if Nuty's page mark
  (`NUTY_RELEASE_MARK`) is in `dist/`. No sheet migration for Nuty before release without the owner's yes.
- The repo is **public**, because GitHub Pages on the Free plan requires it. The code is public; the data is not.
  Owner, 2026-12-15: stays public for now (the docs show pricing rules and plans); may move to GitHub Pro (private repo, Pages unchanged) later.
- Front-end stack (decided 2026-11-06): **TypeScript + Vite, no UI framework** (no React).
  Reason: TypeScript is readable and catches bugs; Vite is mainstream and outputs static files. A framework can be added later if screens get complex.
  Strict `tsconfig.json`; keep dependencies minimal (only `vite`, `typescript` and `vitest`, exact versions; plus, when
  Nuty is built, one small QR library without dependencies, owner 2026-12-15).
- OAuth scope (decided 2026-11-06): **`drive.file`**. Reason: least access, Kraken sees only its own sheet.
  Each user opens the shared sheet once through the Google Picker (needs a Picker API key restricted to the Picker API
  and the site's origins; such a key is public by design and may be committed).
- Published at `https://gwiazda.github.io/kraken/` (the address follows the repo name, `gwiazda/kraken`). Vite `base: './'` (relative links).
- CSP is a `<meta>` tag in `index.html`. Scripts: only self, `accounts.google.com` (sign-in) and `apis.google.com` (Picker).
  Inline styles are allowed because the Google Picker injects its own (checked in Chrome); inline scripts are not.
  `connect-src`: `sheets.googleapis.com`, `www.googleapis.com` (Drive copy for backups), `accounts.google.com` and the
  Fakturownia middleman `kraken-fakturownia.krakcoffee.workers.dev`.
- Google Cloud project `kraken` (owner's account, no billing): Sheets, Drive and Picker APIs enabled; OAuth consent screen
  External, in **Testing** with both owners as test users; Client ID, Picker key and project number are in `src/config.ts`.
  Picker key website restrictions must be `http://localhost:5173/*` and `https://gwiazda.github.io/*` (no `/kraken/` path):
  Chrome sends only the origin as referrer to Google, so a path rule fails with "The API developer key is invalid".
- Sign-in: GIS token client, popup style. The token (about 1 hour) lives only in memory. **Renew on the next click**
  (owner's choice B, 2026-11-09): every button that talks to Google is wrapped in `withFreshToken`; with under 5 minutes left
  it opens Google's popup first (closes by itself after the first consent), then runs the action. Popups need a click,
  so silent background renewal is impossible without a server. Nothing new is stored (no email hint).
  If renewal fails while the old token still has minutes left, the action runs with the old token.
  A page reload asks for one "Sign in with Google" click: the owner chose to keep the token in memory only, not in
  sessionStorage (2026-11-15, option A).
  "Sign out" only forgets the token in the tab; it does not revoke at Google (revoking removes the consent and the
  drive.file grant for picked sheets). Full removal: myaccount.google.com/connections.
- Known Google issue (diagnosed 2026-11-09): on a person's **first** sign-in, GIS reports `popup_closed` during the
  "unverified app" / allow screens and never delivers the token; the consent is still saved, so the second click works.
  Owner chose to handle it with a clear "click again" message (option A), not a redirect flow or publishing the app.
  The dev-only sign-in log used for that diagnosis was removed (owner, 2026-11-20).

## Code structure (owner agreed 2026-11-15)
Modules with small public interfaces, like Java packages. Enforced by `src/architecture.test.ts` (an ArchUnit-style
test that reads every import line), so CI fails if a rule is broken.
- `core/`: shared toolbox, knows nothing about Kraken's tabs. `sheets.ts` Sheets API calls, `storage.ts` remembered sheet ID,
  `picker.ts` file picker, `loadScript.ts`. `dates.ts` local date. `numbers.ts` exact money (grosze) and weight (grams),
  `drive.ts` backup copy and `whoAmI` (signed-in email for `created_by`; works with `drive.file`, checked live 2026-11-15),
  `records.ts` a tab as a table of records (by header name; IDs, times, soft delete; an edit writes only the changed cells
  and is refused if someone changed the record or those cells meanwhile; `saveChildren` saves a record's children by position, e.g. a product's beans and a sale's lines).
- `domain/`: shared business rules used by several features, pure (no Google, no screen): `bagSizes.ts` the fixed
  bag sizes (250 g, 500 g, 1 kg), the free 100/150 g of a sale (`FREE_SMALL_SIZES_G`) and how a size is written; `prices.ts` VAT, rounding (grosz, whole złoty), the
  wholesale price (net, whole złoty) and the gross margin (shown next to every earning, owner 2026-11-19); `percent.ts` how a percentage is read, stored and shown (VAT, roast loss, discounts); `blend.ts` a product's beans: roasted price per kg, blend by share, cost of
  one bag (a free 100/150 g: `smallBagCost`), suggestions at the fixed multipliers, earnings, share sliders. Each rule is in one place.
- `auth/`: sign-in. `auth.ts` Google glue, `token.ts`, `signInFlow.ts` (keeps a token Google delivers late), `session.ts` renew-on-click.
- `schema/`: the sheet's structure. `meta.ts` schema version check, `connect.ts` create, open, check and update a sheet, `migrate.ts` backup and migrations.
- `features/<name>/` (built: `lots`: list, add, edit, delete, show deleted, restore, stock left, price (coffee +
  delivery, price per kg) and roast loss (average of its roasts or the owner's own, via `LotsPageDeps.loadLosses/saveLoss`); `present.ts` = pure text for the screen;
  `roasts`: roasting log, `allocation.ts` which lot each roast used and stock left (pure, oldest delivery first), Roasts page;
  `roastime`: "Sync with RoasTime" (lots and roasts in one step; roasts with no coffee, or a coffee with no delivery, are samples, not tracked), `model.ts` reads the files, `plan.ts` / `roastPlan.ts` the
  preview (pure), `apply.ts` saves (at most 4 requests: lot adds, lot updates, roast adds, roast edits incl. removals and restores);
  `costs`: the **Packaging & discounts** page (owner, 2026-11-18; the Costs & prices page was removed): packaging
  items per bag size, wholesale discounts with a name for the offer and the invoice weight they start from ("od … kg", `from_kg`, migration 15, owner 2026-11-27; `discountForWeight` picks an invoice's discount) (`modelDiscounts.ts`, "Discounts" tab; while
  the tab is empty the template's 15 / 25 / 30 % are used and the first change writes them), VAT and the usual roast
  loss; multipliers fixed at 2×, 2,5×, 3× (`MARKUPS`). Also the cost calculation (`modelCalc.ts`, pure, exact until
  rounded), `pricingFor` (Products: settings, discounts, every lot as a bean with its green price per kg and roast loss, packaging per size) and `lotLosses` (Lots page);
  `products`: Products page (sections W sprzedaży / Próbne / Wycofane, `status` column, migration 14, owner 2026-11-26: only products on sale go on the Offer; products in the owner's order, dragged by a ⠿ grip inside their section, `position` column, migration 11; saved in the background by `orderSaves.ts`, one save after another; the Offer and other lists use the same order), **the one place for prices** (owner, 2026-11-18; the Price list page was merged into it):
  list → click a product → its main gross prices and wholesale at each discount (one column per discount from Packaging & discounts), and its
  offer details, and **Cost and earnings** (cost of one bag and what the retail price earns). A product is **made of
  up to 3 beans** ("Product beans" tab, `modelBeans.ts`): a lot, or a planned bean (name, price per kg, optional
  roast loss), each with a share of the bag set on one bar (drag a divider or type a %; always 100 %); the form shows live the cost of one bag,
  suggested prices to click with what each earns (250 g: 2×, 2,5×, 3× its cost with VAT, whole złoty; 500 g and 1 kg
  follow the 250 g price with one big bag's packaging; typing 250 g fills them in, never the other way), what the typed price earns, and every step explained.
  The blend rules are in `domain/blend.ts`. Only the current price is kept. The beans-and-prices part is **one
  piece, `planner.ts`**, used by both the product form and the **Product planner** tab (`plannerPage.ts`: a
  scratchpad, nothing saved; "Try in Product planner" on a product copies it there, "Create product from this"
  opens Add product filled in), so a change to the planner changes both (owner, 2026-11-19). The Product planner
  also shows the wholesale prices and a comparison with the products; the prices table and the comparison table
  are shared in `priceTable.ts` (also used by a product's page);
  `clients`: Clients page (owner, 2026-11-19): short name, NIP (check digit validated), email, registered name
  (CEIDG); a client's page lists its sales with the totals (owner 2026-11-28; `sales/clientSection.ts`, passed in by `main.ts` because Sales reads Clients); no discount per client (owner 2026-11-27: the discount depends on the invoice's weight; the `discount_percent` column stays, unused); a name or NIP only once; **special prices**
  (owner, 2026-11-20; "Special prices" tab, migration 12): net price per client, product and size, set on the client's
  page (`pricesSection.ts`, costs from `loadProductsWithCosts` in products), used by the Offer;
  `dashboard`: the Pulpit (owner, 2026-11-29; REQUIREMENTS section 8), the first tab: "Do kontaktu" (quiet clients, samples with no order since, first orders; rules in `rules.ts`) with "Skontaktowano" (contact + note), "Odłóż na 14 dni" and "Nie przypominaj" (until "Przywróć teraz") per row ("Contacts" tab, migration 18, `modelContacts.ts`, `repo.ts`; undo = soft delete), and "Do zapłaty" (issued, unpaid invoices; paid status read back from Fakturownia via `sales/paidSync.ts`, shared with Sales).
  A product's highest discount (owner, 2026-12-04; migration 21, `max_discount_percent`): `cappedDiscount` in `domain/prices.ts`, applied in Sales pricing, the Offer, Products' price table and Planner comparison, and Clients' "zamiast"; a cap, the product's kilograms still count for the weight.
  Margin and shipping (owner, 2026-12-01; migration 19): `sales/margin.ts` (each line's cost of one bag saved with the sale, kept once issued; earned and margin, free bags' cost included, shipping not; "≈" for today's cost), `sales/costsLoad.ts` (today's bag costs via Products, shared by Sales, a client's page and the Pulpit); shipping typed gross, saved net (`shipping_net_pln`), invoiced as one more line named "Przesyłka" or as changed (`shipping_name`).
  `sales`: Sales page (owner, 2026-11-19): sale / sample / own use, lines (product, size, bags, free; prices (owner 2026-11-27, `pricing.ts`: special price, else wholesale at the discount for the sale's weight; shown live, saved with the sale, migration 16; kept once the invoice is issued; the partner may see them; issuing an invoice is for the owner only); a sample 100/150/250 g, 150 g first, or any grams; a sale's free bag also 100 or 150 g, only when "gratis" is ticked, owner 2026-12-10, `FREE_SMALL_SIZES_G`, cost = coffee + 250 g packaging), the entry's page shows its client's name and CEIDG name read from Clients (owner 2026-11-24), follow-up notes on samples (`notesSection.ts`, "Sale notes" tab, migration 13),
  always opens on "Faktura do wystawienia" (owner 2026-11-26); invoice status to be issued → issued (date) → paid from one dropdown (Issued asks the issue date, today unless changed; paid has no date; then the list shows All), filters; no stock change;
  `offers`: Offer page in Polish (customer typed or picked from Clients, or none: a general offer without "Dla:", owner 2026-11-26, date, valid 14 days, ticked products / sizes / discounts,
  "Use their special prices": a size with a deal shows only that price, no label; live preview of
  the owner's A4 template in `document.ts`, measured pagination; "Save as PDF" = Chrome's print window with the file
  name "KRAK Oferta dla … DD.MM.YYYY", or "KRAK Oferta DD.MM.YYYY" for a general offer; nothing stored; offer styles in style.css all start with `offer-`);
  lots get stock through `LotsPageDeps.loadStock`, so `lots` never imports `roasts`; see `ui/` below): `model.ts` types, validation and calculations (pure: no Google, no screen),
  `repo.ts` reads/writes its tab behind an interface (fake in tests), `page.ts` the screen, `index.ts` the public interface.
- `ui/`: shared screen helpers (`listView.ts` a list with a search bar, a filter under every column and pages, rules in `core/listFilter.ts` (owner 2026-11-20; Roasts first); `dom.ts` el/button/message/ⓘ tooltip (one floating bubble, so tables never cut it off)/busy spinner/`clickableRow` (every list: click a row to open it, no Edit or Details buttons, owner 2026-11-20), `cardTable` / `cardLabels` (every list is cards on a phone: labels and ⓘ tips from the column headings; Wypały's filters behind "Filtry"; Sales keeps its own cards; owner 2026-11-20), `googleErrors.ts` explains Google errors
  the same way on every screen, `history.ts` browser Back/Forward between Lots, Roasts, their forms, Sync, Products (a product and its form), Product planner, Sales and Clients (and their forms), Offer and Settings (owner's
  request 2026-11-15; while saving, Back and the menu wait)).
  Pages get what they need through a small deps interface (e.g. `LotsPageDeps`), filled in by `main.ts`. After connecting,
  the app shows the Pulpit (owner, 2026-11-29; before, Sales) with a menu (Pulpit, Sales, Lots, Roasts, Products, Product planner, Offer, Clients, Packaging & discounts; and on the right ⚙ Settings, "Kraken settings", technical: Sync with RoasTime, sheet, sign-out; owner 2026-11-20); Change sheet and Sign out are under Settings. On a phone the menu is a ☰ button in the logo bar that drops down the tabs (`ui/menu.ts`, owner 2026-11-20). `main.ts`: start file and wiring; `config.ts`: public IDs. New sheets are named "Kraken YYYY-MM-DD" (Drive allows duplicate names; owner, 2026-11-15).
  "Create Kraken sheet" is hidden (owner, 2026-11-15: the partner should only see "Choose existing sheet"); it shows only
  when the address has the `new-sheet` parameter, e.g. `https://gwiazda.github.io/kraken/?new-sheet` (then Kraken also
  skips the remembered sheet and goes straight to that screen). The file picker has
  "All spreadsheets" and "Shared with me" tabs.
- Rules: imports only point down (feature → ui/schema/auth/domain → core → config); pure files (`features/*/model*.ts`
  and all of `domain/`) may use only their own model files, `core/numbers`, `core/dates`, `core/polish` and `domain/`; `auth`, `schema` and each feature are imported
  only through their `index.ts`; nothing imports `main.ts`; app code imports no npm packages; test helpers (`src/testing/`) only in tests.

- RoasTime files are read with the classic folder chooser (`<input webkitdirectory>`): Chrome's File System Access
  picker refuses folders inside `~/Library` ("contains system files", checked 2026-11-15), so a folder cannot be
  remembered; the import screen shows the path with a Copy button instead.

## Commands
- `npm install`: once after cloning, and after `package.json` changes.
- `npm run dev`: local test server at **http://localhost:5173/** (fixed port; it is an OAuth origin). The Live Server extension is not used.
- `npm test`: run the automated tests once (`npm run test:watch` re-runs on every save).
- `npm run build`: type check (`tsc`), build to `dist/`, then `scripts/check-release.mjs` (fails if Nuty, not released
  yet, is in `dist/`). `npm run typecheck`: type check only.
- Nuty site (not released): `npm ci --prefix nuty` once (and after `nuty/package.json` changes), then
  `npm run dev --prefix nuty` → **http://localhost:8787/**; Ctrl+C stops it.

## Working process
Branch `claude/<topic>` → PR → CI (`.github/workflows/ci.yml`: tests + type check + build) must pass →
**Claude runs the `code-review` skill on the PR (level high: reviewer subagents; owner's choice 2026-11-09),
fixes real findings with tests and tells the owner which findings were skipped and why,** before asking the owner → owner tests locally if the PR says so, then merges →
`.github/workflows/deploy.yml` publishes `main` to GitHub Pages.

## Testing (owner's rule, 2026-11-06)
**Every calculation and every data operation must have automated tests**, so later changes can't silently break them.
- Covered: all calculations (stock, roast loss, costs, prices, discounts, VAT, totals), and adding, editing,
  deleting (soft-delete) and importing records (RoasTime import, CSV), including reading and writing rows by header name and migrations.
- Tool: **Vitest** (made for Vite). Tests sit next to the code as `*.test.ts`; `src/testing/fakeGoogle.ts` fakes single Sheets replies; `src/testing/fakeGoogleDrive.ts` is an in-memory Sheets + Drive for whole flows.
  CI and the deploy workflow run them, so failing tests block a PR and are never published.
- Keep logic in plain functions separate from the UI and from the Google API, so it can be tested without a browser or network
  (Sheets calls are faked in tests). Use made-up test data only.
- A bug fix comes with a test that would have caught it. Never delete or weaken a test to make it pass without the owner's OK.

## Data safety (owner's rule, 2026-11-09)
Everything must be **migration-proof**; full rules in `docs/REQUIREMENTS.md` section 7. In short:
- Structure changes only through versioned migrations: full backup copy of the spreadsheet first, then migrate, then check
  no rows were lost, and only then raise `schema_version` in `_meta`. Only add or rename; never drop columns without the owner's OK.
- Everyday edits: soft delete only, row IDs, `created_at` / `updated_at` / `created_by`; read columns by header name.
- Migrations run in the browser when a user clicks "Update now" (never on merge; GitHub has no access to the sheet).
  One file per migration in `src/schema/migrations/` (`NNN-what.ts`, listed in `index.ts`); steps are data
  (`migrationTypes.ts`: `add-tab`, and `add-columns` which writes only new header cells after the last one, skipping columns already there; no delete step exists). The runner is `src/schema/migrate.ts`. Never edit a
  released migration: add a new one. New sheets are built from the same migration steps in one request (`initialTabs`).
- Raise `APP_SCHEMA_VERSION` in `src/schema/meta.ts` only together with a migration and its tests (a test checks they match).
- A migration counts as released as soon as it has run on the owners' sheet, including from a local copy (`npm run dev` uses the real sheet): after that it is never changed, a new one is added (2026-12-01: version 19 ran locally before `shipping_name` was added to it, so that became version 20).
  An app that sees a newer schema version than it knows must not write.

## Security rules
- Never commit secrets, API keys with write power, or OAuth client secrets. The OAuth Client ID is public by design and is fine.
- Never commit real business data, Gmail addresses or the spreadsheet ID. Test and sample data must be made up.
  The spreadsheet ID is entered in the app and stored in the browser (localStorage).
- Keep access tokens in memory only, never in localStorage.
- Keep third-party scripts to a minimum and use a strict Content Security Policy (XSS is the main risk).

## Branding
Brand assets are in **`assets/brand/`**. Read `assets/brand/README.md` before any UI work: it lists the logos,
colours (lime `#CAD401`, yellow `#F3E838`, black) and fonts. Use the provided logos as they are; never redraw them.
The label font (Erbaum) is commercial: never commit its font files without a web licence.

## Working with the owner
- The owner is not a developer. Give step-by-step instructions with exact clicks and commands, and explain
  what each PR changes in plain language.
- **One step at a time:** give one action per message and wait for the owner's "done" before the next. Answer only what
  was asked; if you spot a problem, explain it and ask before fixing it. Never push or open a PR the owner didn't agree to.
- The owner prefers accuracy over speed: check things rather than guess, and say clearly when something is unverified.
- The owner reviews and merges PRs in VS Code (GitHub Pull Requests extension) or GitHub Mobile.
- Setup: MacBook, Chrome, VS Code with the official Claude Code extension, repo cloned at `~/IdeaProjects/Kraken/kraken`.
  Homebrew, Node.js and the GitHub CLI (`gh`, signed in) are installed.
  The business partner also uses Chrome and does the roasting (RoasTime on his computer).
- Cloud sessions (from the Claude iPhone app) can't use `gh pr create` (GitHub GraphQL is blocked there);
  open PRs with the REST API instead: `gh api -X POST repos/gwiazda/kraken/pulls -f title=... -f head=... -f base=main -f body=...`.

## Open decisions
- The list of tabs and their columns (`docs/REQUIREMENTS.md` section 7, [P]): confirmed per feature as each one is built

## Rules for Claude
- **Keep this file up to date yourself, without being asked.** After any change that affects
  architecture, data model, commands, conventions, decisions or project status, update the
  relevant section of this file in the same commit. The user should never have to remind you.
- Record decisions in this file when they are made, with a one-line reason.
- Keep this file concise. Replace outdated information instead of appending to it.
- Ask before changing how data is read from or written to Google Sheets, or how authentication works.
- Commit and push work regularly. Sessions are temporary and unpushed work is lost.
- `main` is protected: never push to it. Every change goes on a branch and through a pull request
  that the user reviews and merges.

## Session status: `STATUS.md`
This file holds only lasting project knowledge. The current state of work (what was done last,
what is in progress, next steps, open questions) lives in **`STATUS.md`**.
- At the start of every session, read `STATUS.md` to pick up where the last session stopped.
- When the user ends a session ("Let's call it a day", "that's all for today", "koniec na dziś"
  or similar), rewrite `STATUS.md` with the current situation, commit it and open (or update) a PR.
  Tell the user it was saved and give the PR link.
- `STATUS.md` is a snapshot: rewrite it each time instead of appending a log. Git history keeps old versions.
- Lasting decisions still go in this file, not in `STATUS.md`.
