# Ultimate Marketplace Master Prompt — Acceptance Audit

Audit date: 2026-12-12
Target: `main` production deployment plus the open premium-mobile PR.
Rule: PASS means supported by source, automated checks, or deployment evidence. NOT TESTED is never treated as PASS.

## Phase status

| Phase | Status | Evidence / remaining acceptance work |
|---|---|---|
| 0. Repository audit | DONE (static/repository scope) | Inspected the current main tree, package scripts, PROGRESS history, security/permission code, assistant routes, database migration, open PR #73, GitHub Actions and Render service/deploy configuration. Full live browser and database-row inspection are not available in this audit. |
| 1. Speed and phones | PARTLY DONE | Existing mobile product pagination, loading/retry states, responsive sizing, reduced decorative 3D, performance-budget checks and mobile CSS are present. PR #73 adds a shared low-cost design layer and five-item mobile navigation. Still NOT DONE/NOT TESTED: real phone scrolling and throttled profiles, Lighthouse/Core Web Vitals, full-page bundle splitting, responsive WebP/AVIF srcset conversion of existing uploads, self-hosted WOFF2 binaries/preload, API pagination/cache validation, and end-to-end safe PWA update behavior. |
| 2. Design system, colors and fonts | PARTLY DONE | Shared design tokens and a contrast audit document exist; PR #73 extends the common system and readable mobile sizes. Still NOT DONE/NOT TESTED: actual WOFF2 assets/subsetting/preload and computed contrast across every rendered page, state, banner and theme. System fallback fonts are not equivalent to the requested self-hosted font delivery. |
| 3. Customer storefront | PARTLY DONE | Existing storefront includes real product catalogue, search, product details, cart, checkout and manual COD/bKash/Nagad flows. Existing payment/checkout code is deliberately unchanged in the current design PR. Full address hierarchy, delivery-zone fee rules, verified reviews/Q&A, wishlist/follow-store, price-drop/back-in-stock alerts, recently-viewed/recommendation quality and full customer purchase flow still require route-by-route verification. |
| 4. Orders, tracking, returns | PARTLY DONE | Order management, tracking, return/refund routes and stock-cancellation migration logic exist. Multi-seller sub-order splitting, complete status timeline, courier references, return photos, refund ledger and exactly-once stock behavior require full concurrency and end-to-end verification. |
| 5. Customer account | PARTLY DONE | Customer account, authentication, orders, profile and related pages exist. Every requested tab, export, account-deletion request, password reset and address-book workflow is not yet proven end-to-end. Password reset remains gated by migration and email-provider configuration. |
| 6. Support, chat and notifications | PARTLY DONE | Support messages/tickets and notification-related routes/pages exist; optional web push is configured by environment. Seller/customer chat attachments, unread synchronization, ticket SLAs, push delivery, and email/SMS delivery require real-account/provider tests. |
| 7. Seller center | PARTLY DONE | Marketplace seller pages/routes and seller-scoped access controls exist, alongside legacy supplier modules. The full seller onboarding/approval, variants, earnings, commissions, payouts, campaign, bulk upload and strict tenant-isolation workflows need full verification; do not assume supplier pages satisfy every marketplace seller requirement. |
| 8. Admin panel | PARTLY DONE | Admin roles, route/page guards, team management, dashboard and product/order/payment/support pages exist. Full permission matrix, dashboard data accuracy, CSV/PDF exports, fraud tools, audit history, mobile PWA actions, QR/barcode flows and every setting require end-to-end verification. |
| 9. AI shopping assistant | PARTLY DONE / PROVIDER GATED | Bangla assistant, catalogue/site knowledge fallback, own-order verification, support handoff, voice controls and Admin settings exist. General-purpose public AI is intentionally disabled unless the responsible adult site owner completes required under-18 safeguards and enables the approval gate with a valid server-side provider key. Azure neural speech is also disabled without credentials. Physical microphone, interruption, female voice availability and playback are NOT TESTED on real devices. |
| 10. Light motion | PARTLY DONE | Reduced-motion handling and cart motion code/tests exist. Real device performance, low-end/Save-Data behavior and all requested motion states need browser/device verification. |
| 11. Growth and launch | PARTLY DONE | SEO/PWA foundations and adapter/configuration points exist. Real GA4, Search Console, Pixel/CAPI, catalog feed, referral/loyalty campaigns, courier APIs, payment APIs, SMS and attribution reporting are not verified as connected. Paid/credentialed adapters must remain disabled until configured. |
| 12. Security, reliability and code health | PARTLY DONE | Helmet, input validation, rate limits, role checks, password hashing, additive startup migrations, tests and CI workflows exist. The separate `009_platform_foundation.sql` file is still unapplied and must not be applied without a verified Neon backup. Backup restore has not been proven. Full dependency/security review, CSRF/CSP validation, concurrency tests, restore drill, alerting and role-isolation tests remain incomplete or unverified. |

## Current deployment and branch facts

- Production Render service: `BAZAR-GHOR`, free plan, auto-deploy from `main`.
- Production main commit at audit: `d703044177e70ac60f58f9d4e859f03d75f03ff1`.
- Latest observed production deploy: `dep-dcelcve8bjmc73877nh0`, status `live`; Render logs report database migrations finished and server running on port 10000.
- Open Draft PR #73: `feat/form13-premium-mobile-design`; latest checked head before this addendum was `f77d60108e3bae505210cacc9298f658b3be9730`.
- PR #73's three GitHub Actions workflows succeeded and its recorded suite was 107/107 tests, but full live-browser, Lighthouse and physical-device checks are explicitly NOT TESTED. It remains unmerged and undeployed.
- Current Render service configuration has no healthCheckPath configured. The app already had `/api/health` and `/api/health/db`. This branch adds a lightweight `/healthz` process endpoint for a future Render health-check configuration; changing the Render service health-check setting itself is not available through the connected Render actions in this workspace.
- Production data, product images, orders, customers, payment settings and database schema were not changed by this audit addendum.

## External credentials / owner-controlled configuration

Keep these features disabled until the site owner supplies and verifies the relevant account/configuration:
- OpenAI public assistant: approved adult-owner safeguards and privacy review first, then server-side `PUBLIC_ASSISTANT_AI_APPROVED=true` and `OPENAI_API_KEY`.
- Azure Speech: `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`.
- Email: verified sender and `RESEND_API_KEY` / `RESEND_FROM_EMAIL`.
- Persistent object storage: S3/R2 endpoint, bucket, access key, secret and public base URL.
- Merchant payment integrations, courier providers, SMS, analytics and marketing pixels: official business accounts and provider credentials.
Never paste secrets into GitHub files, chat, screenshots or browser code.

## Explicit acceptance blockers

1. Full browser visual checks at 360, 390, 768, 1366 and 1920 px across storefront, product, cart, checkout, account, seller and Admin pages.
2. Real Android/iPhone testing of scrolling, navigation, cart, voice input/output, mute/end-call and PWA update.
3. Lighthouse mobile before/after reports and measured Core Web Vitals on throttled hardware.
4. Authenticated customer, seller and each Admin-role end-to-end tests, including order/return/refund/chat/notification flows.
5. Last-stock concurrency, duplicate order/payment transaction protection, seller tenant isolation and payment failure tests.
6. Verified Neon backup and restore drill before considering the pending additive migration.
7. Provider credential and compliance checks listed above.

## Latest audit addendum

- Added `GET /healthz`, a non-database process health endpoint with `Cache-Control: no-store`, and a static build-validation assertion.
- The new change is on PR #73's existing feature branch. Its new CI result must be checked before merge.
- This document is an honest acceptance tracker, not a declaration that all phases are complete.
