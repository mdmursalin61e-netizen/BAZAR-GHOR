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



## FORM 9 — Mobile Navigation + Readable Color System
- Branch: feature/mobile-nav-readable-theme-form9.
- PR #52: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/pull/52 (open draft; not merged).
- Implemented one four-destination navigation DOM (Home, Notifications, Cart, Account): inline in desktop header above 768px and fixed four-column bottom bar at 768px and below. Removed the duplicate mobile Account control and duplicate header Account/Notifications/Cart controls.
- Customer pages use the same responsive navigation through the existing HTML middleware. Active route uses aria-current; cart count reads existing local cart state; unread count comes from the authenticated customer notification-count API.
- Added assets/css/brand-system.css using the actual orange/blue logo as source, refined into deep teal + contrast-safe dark orange with heading/body/muted/placeholder tokens and success/warning/error/info badge pairs. Shared theme is integrated into storefront, customer Account/Notifications, seller and Admin entry points.
- Mobile readability baseline: 14px content text and 16px form inputs; bottom-nav labels are 12–13px.
- Added a WCAG contrast calculator regression test and docs/FORM9_COLOR_CONTRAST_AUDIT.md with representative before/after ratios and token-level limitations.
- PWA app-shell cache is v64 and precaches responsive nav/theme assets.
- VERIFIED on application-code head 67ac755e5a340c3a14499ae9a3e6325d29d1ecaf and again on documentation head 42ff2cb2aa95bc4e54138b5b52a61fb8a56df9bd: all three GitHub Actions workflows passed. npm ci found 0 vulnerabilities; npm test passed 32/32 (0 failures); static validation and build checks passed.
  - BAZAR GHOR CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928696505
  - BAZAR GHOR Futuristic CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928696332
  - Validate BAZAR GHOR: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928696406
- NOT TESTED: browser screenshots of home/product/cart/account/Admin/mobile navigation; physical/emulated viewport sweeps at 360/390/768/1366/1920; full computed-style contrast audit of every inherited inline/dynamic state; authenticated unread badge browser rendering.
- No database migrations, records, product images, uploads or COD/bKash/Nagad checkout/payment handlers were changed. No production deployment was made.
- Keep PR unmerged and in draft until manual browser/device viewport, clipping, badge and full rendered-contrast checks pass.


### FORM 9 final verification — 2026-12-12
- Final code/documentation head before this progress note: 590d115c84c53bfc8cd6de4deedfd07fc03609be.
- Final follow-up keeps the homepage Cart count visible at zero and synchronized with the existing same-tab updateCartCount() behavior; no cart data logic changed.
- VERIFIED: BAZAR GHOR CI, BAZAR GHOR Futuristic CI, and Validate BAZAR GHOR all passed on that exact head.
- VERIFIED: npm ci reported 0 vulnerabilities; npm test reported 32 tests, 32 passed, 0 failed; static validation and build checks passed.
- Workflow runs: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928998231 ; https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928998233 ; https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48928998199 .
- Manual browser screenshots and five target viewport checks remain NOT TESTED; PR #52 stays draft/unmerged.
