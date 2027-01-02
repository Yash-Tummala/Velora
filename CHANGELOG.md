# Velora Changelog

## v2.9.1 (2027-01-02) — PATCH
- Simplify logout modal to remove technical jargon and match pill button styling

## v2.9.0 (2027-01-02) — MINOR
- Rectify ui-design-mastery audit: animated hero counter, menu icon morph, landing hero preview, lazy route code-splitting & legacy white-text cleanup

## v2.8.2 (2027-01-02) — PATCH
- Fix invisible white text on Velora Pro billing card in light mode

## v2.8.1 (2027-01-02) — PATCH
- Fix Razorpay billing on velorafinance.xyz by routing API calls to Vercel backend with CORS

## v2.8.0 (2027-01-02) — MINOR
- Added Semantic Versioning script (`scripts/bump-version.mjs`) and `CHANGELOG.md` tracking; reconciled version number across full Git history.

## v2.7.0 (2027-01-02) — MINOR
- Added date-wise Transactions navigator (`By date | All entries`, date picker, scrollable day pills, daily summary bar, and Overview `?date=` deep links).

## v2.6.0 (2027-01-02) — MINOR
- Added Pro-only recent transaction defaults (remembers last bank account, payment method, and UPI app).

## v2.5.1 (2027-01-02) — PATCH
- Styled all `<select>` dropdown menus to match Velora's dark/light frosted-glass UI (including modern `appearance: base-select` glass menus).

## v2.5.0 (2027-01-02) — MINOR
- Redesigned mobile Add Transaction modal as a bottom sheet with hero `₹` amount input, quick `Today`/`Yesterday` chips, sticky thumb-zone Save bar, and strict `44px` mobile touch targets.

## v2.4.1 (2027-01-02) — PATCH
- Fixed missing month labels on Overview's 6-month bar chart and added interactive hover tooltips & click links on both charts.

## v2.4.0 (2027-01-02) — MINOR
- Unified every screen in Velora onto the synchronized two-color dark/light design system (`variables.css` + `unified-theme.css`) following `ui-design-mastery`.

## v2.3.0 (2027-01-02) — MINOR
- Redesigned Overview around 6 UI/UX rules (one job, `24px` spacing rhythm, two-color slate + `#34d399` mint accent, semi-circular savings arc, rings, 6-month bars, 7-day dot matrix, and thumb-zone CTA).

## v2.2.3 (2027-01-02) — PATCH
- Applied UI engineering polish (`tabular-nums`, `text-wrap: balance`, `44px` touch targets, `16px` mobile inputs, tactile `:active` press transitions).

## v2.2.2 (2027-01-02) — PATCH
- Configured 308 permanent redirect from Vercel to `https://velorafinance.xyz` (preserving `/api/*` Razorpay endpoints).

## v2.2.1 (2027-01-02) — PATCH
- Added `google-adsense-account` meta verification tag to `index.html`.

## v2.2.0 (2027-01-02) — MINOR
- Added public `/guides` (6 original Indian personal finance articles), `/about`, `/contact`, static HTML fallback, `robots.txt`, and `sitemap.xml` for AdSense readiness.

## v2.1.3 (2027-01-01) — PATCH
- Removed conflicting `public/_redirects` (SPA fallback handled by `wrangler.jsonc`).

## v2.1.2 (2027-01-01) — PATCH
- Added `wrangler.jsonc` for Cloudflare Workers Static Assets deployment.

## v2.1.1 (2027-01-01) — PATCH
- Added Cloudflare `_redirects` and `_headers` config.

## v2.1.0 (2026-12-31) — MINOR
- Removed eager AdSense script from `index.html` and added public Velora v2.0 landing content & FAQ to `AuthPage`.

## v2.0.2 (2026-12-29) — PATCH
- Removed duplicate desktop brand icon and collapse button in Header.

## v2.0.1 (2026-12-29) — PATCH
- Made Velora brand icon link to Overview (`/`).

## v2.0.0 (2026-12-29) — MAJOR
- Sprint 1: Frosted sticky topbar, grouped sidebar sections, `Ctrl+K` / `⌘K` Command Palette, Error Boundary, `vendor-supabase` chunk split.
- Sprint 2: Credit card billing cycles & due dates on Calendar, Quick-Add payment app parsing, Friends' savings return detector, UPI Pay links.
- Sprint 3: Delta sync with soft-delete tombstones & Supabase Realtime, clear-cache-on-logout prompt, visible Sync Status popover, CSV bank statement import with duplicate detection.
- Sprint 4: 30-day Safe-to-Spend cash-flow forecast, printable/PDF monthly statement export, optional Investments tracker (`/investments`), Capacitor Android setup.

## v1.5.0 (2026-12-29) — MINOR
- Dedicated Credit Cards page with limits, utilization bars, and one-click bill pay.

## v1.4.1 (2026-12-28) — PATCH
- Fixed multi-device cloud sync with auto-pull on focus and safe timestamp merge.

## v1.4.0 (2026-12-29) — MINOR
- Added contextual payment detail dropdown beside Payment method (UPI app, card, cheque/transfer type).

## v1.3.3 (2026-12-29) — PATCH
- Fixed inflow/outflow arrow icon directions across Transactions and Dashboard.

## v1.3.0 (2026-12-28) — MINOR
- Added Google AdSense verification, `ads.txt`, and ad-free Pro banner.

## v1.2.0 (2026-12-28) — MINOR
- Added Razorpay ₹99/mo subscriptions with Pro-gated cloud sync.

## v1.1.0 (2026-12-28) — MINOR
- Added public Privacy Policy and Terms of Service pages.

## v1.0.0 (2026-12-28) — MAJOR
- Initial offline-first personal finance tracker with IndexedDB ledger, Supabase Auth + Cloud Sync, and responsive UI.
