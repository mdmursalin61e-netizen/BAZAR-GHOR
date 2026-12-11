# BAZAR GHOR Project Progress

## Phase 0 — Audit
- Status: Completed.
- Audited the repository tree (178 tracked files), core backend, database migrations, authentication, seller modules, key storefront pages, deployment workflows, and recent GitHub Actions runs.
- Reported findings in chat.
- No production data or main-branch files were modified.

## Phase 1 — Foundation
- Status: Merged through PR #38 and deployed to Render. Live deployment commit: a3e64baf67ac42367c3c986e3e04d887ee77f84a.
- Added shared validation and role/permission modules.
- Added a feature-flagged password-reset API with single-use hashed tokens.
- Added a Resend-compatible email adapter and customer-facing forgot/reset password pages; the reset flow is feature-flagged and disabled until configured.
- Added an S3-compatible persistent object-storage adapter and connected Admin product-image, seller-image, 3D-model, and 360-frame upload endpoints. A real bucket has not been configured or verified.
- Added additive role, reset-token, and media-metadata migration.
- Added Node.js tests, a forgot-password request page, and a password-reset page.
- Restricted full Admin APIs/pages to full Admin roles and scoped Seller order visibility to the seller's own items. Shared order-level progress is restricted to single-seller orders.
- The new Phase 1 migration `009_platform_foundation.sql` has NOT been applied. Render's startup log confirms its existing migration sequence completed, but this additive Phase 1 SQL file was not executed.
- Password reset remains disabled until a verified email sender is configured.
- Persistent object storage has NOT been verified against a real bucket because no provider credentials were supplied.
- Existing payment and checkout logic has not been changed.

## Mobile Performance Patch — included in Phase 1 PR #38
- Added a touch-device lite rendering stylesheet: hides decorative 3D/WebGL layers, removes continuous animation, blur, filters, heavy shadows, and card tilt on phones.
- The homepage no longer loads Hero WebGL, the immersive Three.js showcase, 3D card tilt, pointer cursor/ripple, scroll-reveal motion, or the heavy 3D theme styles on either desktop or phone.
- The homepage uses a single static illustrated banner; if Admin custom banners are enabled, only the first configured image is displayed. Banner records are not deleted.
- The fixed five-button mobile bottom navigation, product-detail bottom dock, and lower blue assurance strip are removed; account, cart and language controls remain in the top appbar, while search stays directly below the brand.
- Product list renders 12 cards per mobile page and 30 per desktop page, with previous/next controls, responsive image dimensions, lazy loading, skeleton state, and retry after API failure.
- Added a live category directory after Flash Sale, sourced from the already-loaded real product data.
- Updated the PWA cache to v63 and removed stale 3D theme/motion assets from its app shell.
- Automated regression tests cover the mobile-lite CSS, pagination/retry, desktop-only 3D loading/styles, home-section order, and PWA version/cache policy.
- VERIFIED: Render deployment `dep-dcdsc3btqb8s739l7dag` is `live`; service startup completed and Render reported `Your service is live`.
- NOT TESTED: physical Android/iPhone devices, throttled mobile profiling, Lighthouse/mobile lab scores, and actual scroll frame rates. CI and a healthy server do not prove smooth performance on a specific phone.
- Latest exact-head CI (9cb932e): BAZAR GHOR CI, Validate BAZAR GHOR, and BAZAR GHOR Futuristic CI all passed; npm test, build validation, static/PWA checks, and git diff --check passed.

## Clean Homepage / No-3D Patch — current feature branch
- Branch: `feature/mobile-clean-header-single-hero` (branched from the deployed main commit).
- Replaced the carousel with one static illustrated hero banner on PC and phones; admin banner API remains read-only and shows only the first configured image when custom banners are enabled.
- Moved mobile account/cart/language controls into the top appbar; removed the fixed five-item bottom app navigation and lower payment/delivery/returns strip.
- Kept the existing real-data product catalogue, 12-item mobile pagination, 30-item desktop pagination, Flash Sale, home categories, image loading states, retry handling, wishlist/cart/checkout handlers.
- Removed homepage loads of Three.js hero/showcase/card tilt, scroll-motion script, 3D theme/full-immersive CSS, and the animated bag-to-cart overlay. Add-to-cart business logic remains; its decorative animation hook is a no-op.
- Simplified the shared interaction engine to the bilingual language toggle only; no WebGL renderer, requestAnimationFrame loop, cursor, tilt, ripple, or decorative scroll observer is started by it.
- PWA shell now uses `bazar-ghor-pwa-v63-clean-home` and precaches the new clean-home stylesheet.
- No production database migration or data mutation is part of this patch. COD/bKash/Nagad checkout and order processing code are untouched.
- All three GitHub Actions workflows passed on the feature branch and again on the final main commit 5b9655f.
- Render reports deploy dep-dcdt12c9v7es73agicc0 as `live`; startup log reports the existing runtime migrations finished and server running on port 10000.
- NOT TESTED: physical Android/iPhone verification, network/GPU throttling, Lighthouse mobile metrics and measured scroll frame rate.
- Status: merged through PR #41 and deployed to Render. Main commit: 5b9655f337599306abac518bfb7f80a1b6922507; Render deploy: dep-dcdt12c9v7es73agicc0.

## GitHub housekeeping
- One isolated test file was inadvertently committed to main (commit 0552153); it contained only automated test code and did not alter storefront code or database data.
- Cleanup PR #39 was merged as commit c80c0b9, removing that test file from main and restoring the prior application tree. All three Actions workflows passed on the cleanup merge commit.
- The same regression tests were included in Phase 1 PR #38.
- PR #41 added focused regression tests for no bottom bar/promise strip, a single static hero, admin-banner fallback, no 3D/motion loading, retained product pagination, and PWA v63.
- Phase 1 PR #38 was merged as a3e64baf67ac42367c3c986e3e04d887ee77f84a and deployed successfully to Render.
- All three GitHub Actions workflows passed on the final pre-merge feature commit and again on the production main merge commit.

## Next
- Before applying `009_platform_foundation.sql`, create and verify a Neon backup using the repository's backup utility.
- Configure host-only email credentials to enable password reset.
- Configure and verify S3-compatible object storage before removing local upload fallback.
- Continue with the remaining marketplace phases after this mobile release.
- Verify on a real phone when available; do not infer actual frame rate from CI or server status.

## Admin Panel + Website Sync — PR #45 (2026-12-11)
- Status: Merged and deployed to the BAZAR-GHOR Render web service.
- PR #45: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/pull/45
- Merge commit: `3e0df1cab14cb7a120cd967d064be2f03c97e048`.
- Render deploy: `dep-dce0ps0ae00c73fr7dcg`; Render reports status `live`.
- Implemented: date-range Admin dashboard with database-backed aggregates; role matrix for Super Admin, Manager, Order Staff, and Support Agent; default-deny handling for unknown Admin API routes; server-side Admin page access; Admin team management; role-aware navigation; Support Management now directs staff to the real Messages Inbox.
- Added regression tests for role normalization, route/page permissions, unknown routes, destructive operations, and marketplace paths.
- VERIFIED on PR head `4e2408a424feee9f1ad5961d237b153c6ffaebfd`: all three GitHub Actions workflows passed. `npm ci` reported 0 vulnerabilities; `npm test` passed 27/27; build/static validation, PWA validation, optional lint/typecheck steps, and `git diff --check` passed.
- VERIFIED on merge commit `3e0df1cab14cb7a120cd967d064be2f03c97e048`: all three GitHub Actions workflows passed.
- Render build succeeded; runtime logs report `Database migrations finished.`, `BAZAR GHOR server running on port 10000`, and `Your service is live`.
- The existing `admins` table already contains the `role` and `is_active` columns used by this feature. No new production schema migration was required for PR #45.
- Migration `009_platform_foundation.sql` remains unapplied and must not be applied to production without a verified Neon backup.
- NOT TESTED: browser/mobile manual role-by-role flows, real-world Admin dashboard data review, and COD/bKash/Nagad end-to-end checkout regression. The PR did not modify the existing checkout implementation; CI is not a payment-provider test.
- No production data was deleted or reset.


## Enterprise Marketplace Master Audit — FORM 5 (2026-12-11)
- Working branch: `feature/enterprise-marketplace-master`, created from deployed `main` commit `b635cb946e36d5e62857116daa2d2f04d5dc4bb4`.
- Audit order: read this progress file first, reviewed the merged PR history (#1–#45), inspected the current backend routes, seller router, schema/migration files, package scripts, security modules, and current Render service configuration.
- Production safety: no database writes, migrations, image changes, deployments, or changes to the live service were made during this audit.
- Live Render: service `BAZAR-GHOR` is configured to deploy from `main`; latest deploy for `b635cb946e36d5e62857116daa2d2f04d5dc4bb4` is reported `live`. PR previews are disabled. The last 7-day Render log query returned no error-level or 5xx entries; HTTP latency/request metrics were unavailable in the returned metrics window. Direct external HTTP checks could not run from this execution environment because DNS resolution to the live host failed. Therefore app/browser behavior is NOT TESTED here.
- Current open work: PR #46 (`feature/final-polish-professional-upgrade`) and PR #47 (`feature/homepage-header-layout-polish`) remain open and unmerged. They are not part of deployed `main`; do not count their code as production features or merge them implicitly.
- Existing merged foundations (source/history verified): mobile product pagination and loading/retry; clean single-banner homepage and reduced mobile rendering; customer/supplier authentication and seller business profiles; seller public pages and customer store-follow records; customer wishlist/addresses; atomic stock deduction inside order creation; supplier order-item handoffs; order tracking/status; manual COD/bKash/Nagad reference submission and Admin verification; basic return requests and Admin status workflow; in-app and Web Push notifications; product reviews with eligibility/moderation; Admin team roles/static permission matrix; dashboard aggregates; Admin activity/audit logs; customer CSV export; SEO sitemap/manifest/PWA; basic security headers, bcrypt password hashing, JWT cookies, request rate limits, upload MIME validation and object-storage adapter code.
- Part A detailed status (source audit only; runtime role flows not exercised):
  - Storefront catalogue/search/categories/cart/wishlist/compare: PARTLY DONE. Live catalogue and several customer actions exist; bilingual search tolerance, global link/console audit, complete browser verification and some convenience features are not established.
  - Mobile speed/PWA: PARTLY DONE. Mobile product pagination, lazy loading, reduced motion/rendering and PWA assets exist; physical-device tests, Lighthouse before/after and measured Core Web Vitals are NOT TESTED.
  - Admin: PARTLY DONE. Static role-based access, Admin team, dashboard, customer/product/order/payment/return/inventory management and audit records exist; dynamic permission editor, two-person financial approvals, global search and enterprise reporting are NOT DONE.
  - Seller/marketplace: PARTLY DONE. Seller profile/store pages, follows, product approval and supplier handoffs exist; seller sub-orders, seller performance tiers, commissions, payout ledger/cycles and store-specific campaign/review controls are NOT DONE.
  - Returns/disputes: PARTLY DONE. Customer return request and Admin status transitions exist; photo evidence, seller response workflow, dispute center, original-method refund integration and wallet credit are NOT DONE.
  - Campaigns/vouchers: PARTLY DONE. A coupon schema and Admin-facing coupon page exist in the repository, but no active coupon/campaign API route was found in the production server route audit. Voucher stacking, seller campaign enrollment/approval and campaign slot management are NOT DONE.
  - Delivery: PARTLY DONE. Manual order tracking, delivery status and supplier handoffs exist. Courier API adapters, live tracking sync, labels, COD reconciliation, delivery zones and weight-based rules are NOT DONE; a separate shipping migration file is not proof that its tables are installed.
  - Payments: PARTLY DONE. Current checkout supports COD and manual bKash/Nagad transaction-reference verification. SSLCommerz/bKash/Nagad gateway APIs, signed webhooks, automated reconciliation and refund APIs are NOT DONE.
  - Scale/reliability: PARTLY DONE. Some indexes, bounded lists, health endpoints, static caching, PWA caching and a Neon backup utility exist. No background job queue/worker or shared cache was found in the repository tree; gzip/Brotli, structured centralized logs/error tracking, uptime alerts, scheduled daily backups plus a tested restore, and staging are NOT DONE or NOT VERIFIED.
  - Security/privacy: PARTLY DONE. bcrypt, JWT cookie sessions, Helmet headers, rate limits, parameterized Neon queries, upload file-type checks and role guards exist. CSP is explicitly disabled in Helmet configuration; CSRF protection, Admin 2FA, a dynamic permission editor, customer self-export and account-deletion request flow are NOT DONE/NOT VERIFIED.
  - Customer growth/experience: PARTLY DONE. Wishlist, store follows, product comparison, reviews, in-app/push notifications, search filters, referral/loyalty demo assets and recently-viewed code on open PR #46 exist. Recently viewed is NOT merged; SMS/email order adapters, abandoned-cart reminders, back-in-stock/price-drop alerts, live loyalty/referral/gift-card/bundle workflows are NOT DONE.
  - SEO/accessibility: PARTLY DONE. Sitemap, PWA manifest, metadata and some focus/reduced-motion styles exist; complete structured-data coverage, accessibility audit and install/update browser QA are NOT TESTED. Organization JSON-LD and some storefront polish are only on open PR #46.
  - Final acceptance: NOT TESTED. Widths 360/390/768/1366/1920, customer/seller/Admin end-to-end, two-buyer last-item concurrency, payment failure/refund/return/cancel, browser console/link crawl, screenshots and Lighthouse mobile before/after have not been executed in a faithful browser environment.
- Migration safety finding: `database/migrations/009_platform_foundation.sql` is additive but documented as unapplied; standalone inventory, tracking, coupon, notification and shipping SQL files are also separate from the server's inline startup migrations. Do not apply any standalone migration until a Neon backup is created and restore-verified, the actual production schema is checked, and migration idempotency/compatibility is tested. The repository's `backend/setup-database.js` only applies `database/schema.sql`; it does not execute the standalone migration directory.
- Multi-seller architecture finding: current order creation makes one parent order, snapshots order items, atomically locks/deducts product stock and creates per-item supplier handoffs. It does not create separate seller sub-orders or seller-specific order tracking/settlement ledgers. Any conversion must preserve the existing parent order, item history and payment totals and be additive.
- Credential gates for later parts: production Neon backup/restore access before migrations; verified object-storage credentials for durable uploads; email/SMS provider credentials; courier credentials; gateway merchant/API credentials and webhook secrets. Adapters must remain disabled until each provider is configured and verified.
- Next implementation sequence: complete a reviewed additive schema design and test suite for seller sub-orders/settlement ledger first; keep all new financial/provider capabilities feature-disabled until backup, credentials and acceptance tests are available. This branch is intended to hold one consolidated enterprise PR; no PR or production deploy has been created by this audit commit.

## Enterprise Release Hardening — FORM 5 safe work (2026-12-11)
- Added a production dependency security audit (npm audit --omit=dev --audit-level=high) to the main CI validation workflow. This is a CI gate only; it does not change the live service.
- Added docs/ENTERPRISE_RELEASE_CHECKLIST.md with evidence-based release gates for customer/seller/Admin flows, financial reconciliation, courier/payment webhooks, privacy/security, backups, and the requested 360/390/768/1366/1920 viewport checks.
- All checklist browser/device and operational test rows intentionally remain NOT RUN until a faithful staging environment and credentials are available. A checklist is not evidence of a successful test.
- Commits on feature/enterprise-marketplace-master: bd418ee6fb4c28e4fa29d8784c1397606bdf583d (CI dependency audit), 0855af4e968a0489f0bee998abde99336d4e1d39 (acceptance checklist).
- Validation status for these additions: source changes were committed through GitHub; workflow execution and npm audit result are NOT VERIFIED because this branch does not yet have the consolidated PR run. No CI pass is claimed for these new commits.
- Still blocked: production schema inspection, verified backup and isolated restore, and implementation/activation of seller sub-orders, commissions, payouts, wallet/refund accounting, dynamic permissions, provider APIs, and migration-dependent features. Neon production access is not connected in this session.
- Safety: no production database writes, migrations, product-image operations, checkout/payment code changes, or Render deployments were made. The branch remains unmerged and no partial PR was opened.

## FORM 5 additional safe implementation — 2026-12-11
- Added `backend/services/bounded-ttl-cache.js`, an in-process LRU cache with configurable per-entry TTL and a hard 500-entry cap for public response data. Replaced the unbounded public response Map in `backend/server.js`; it is not used for sessions, orders, payments, inventory, wallet or settlement state.
- Added `backend/security/bounded-cache.test.js` covering expiry, LRU eviction, replacement/recency, clearing/deleting, and invalid limits. Added the file to the `npm test` command.
- Updated all three GitHub Actions workflows so pushes to `feature/**` branches run validation; the enterprise branch previously did not match the `feat/**` push filter.
- Added the production dependency audit gate and enterprise acceptance checklist recorded above.
- Commits include bounded cache utility/tests/integration and branch CI triggers. The branch is ahead of deployed main; no production deploy was triggered.
- VERIFIED on commit `b6b8fc1421d449fc17d3ca5ef47ab045c73a50ad`: all three GitHub Actions workflows passed. `npm ci`, the production dependency audit (`npm audit --omit=dev --audit-level=high`), `npm test` (including the bounded-cache regressions), project/build validation, PWA/static validation, and patch formatting all completed successfully. The duplicate PR-triggered set of the same three workflows also completed successfully.
- Still not implemented: seller sub-order financial ledger, commission/payout/wallet/refund accounting, two-person financial approvals, dynamic permission editor, courier/payment gateway integrations, background queue/cache infrastructure, customer lifecycle automations, and full device/browser/Lighthouse acceptance.
- Neon connection is not available to this session, so production schema read/backup/isolated restore and all migration-dependent financial work remain blocked. No schema migration was applied and checkout/payment behavior remains unchanged.
