# Velora Changelog

## v2.1.0 (2027-01-02) — MINOR
- Migrated production hosting to Cloudflare Workers Static Assets at `https://velorafinance.xyz` with 308 redirect from Vercel (preserving `/api/*`).
- Added public `/guides` (6 original Indian personal finance articles), `/about`, `/contact`, static HTML fallback, `robots.txt`, and `sitemap.xml` for AdSense readiness.
- Redesigned Overview around a calm two-color dark/light system (neutral slate + `#34d399` mint accent, `24px` rhythm, semi-circular savings arc, rings, interactive 6-month bar chart, 7-day dot matrix, and thumb-zone CTA).
- Unified all app screens, modals, and `<select>` dropdown menus onto the same design system with `tabular-nums`, `text-wrap: balance`, `44px` mobile touch targets, and `16px` mobile inputs.
- Redesigned mobile Add Transaction modal as a bottom sheet with hero `₹` amount input, quick `Today`/`Yesterday` chips, and sticky thumb-zone Save bar.
- Added Pro-only recent transaction defaults (remembers last bank account, payment method, and UPI app).
- Added date-wise Transactions navigator (`By date | All entries`, date picker, scrollable day pills, daily summary bar, and Overview `?date=` deep links).
- Added automated Semantic Versioning script (`scripts/bump-version.mjs`) and `CHANGELOG.md` tracking.

## v2.0.0 (2026-12-29) — MAJOR
- Sprint 1: Frosted sticky topbar, grouped sidebar sections, `Ctrl+K` / `⌘K` Command Palette, Error Boundary, `vendor-supabase` chunk split.
- Sprint 2: Credit card billing cycles & due dates on Calendar, Quick-Add payment app parsing, Friends' savings return detector, UPI Pay links.
- Sprint 3: Delta sync with soft-delete tombstones & Supabase Realtime, clear-cache-on-logout prompt, visible Sync Status popover, CSV bank statement import with duplicate detection.
- Sprint 4: 30-day Safe-to-Spend cash-flow forecast, printable/PDF monthly statement export, optional Investments tracker (`/investments`), Capacitor Android setup.

## v1.0.0 (2026-12-28) — MAJOR
- Initial offline-first personal finance tracker with IndexedDB ledger, Supabase Auth + Cloud Sync, Razorpay Pro billing, and Google AdSense support.
