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

## Final Polish and Professional Upgrade — Form 4 (2026-12-11)
- Branch: `feature/final-polish-professional-upgrade` from main commit `b635cb946e36d5e62857116daa2d2f04d5dc4bb4`.
- Added a shared storefront polish stylesheet and applied it to the homepage, cart, product search/shop, seller store, tracking, invoice, shipping/returns, and review pages. It standardizes the warm orange palette, focus states, controls, cards, policy links, responsive table overflow, and reduced-motion/mobile styling.
- Removed the obsolete homepage Neo-Futuristic CSS override that reintroduced a blue/navy palette and glass blur over the current orange marketplace design.
- Added Organization JSON-LD to the homepage. Existing canonical, social metadata, robots policy, `robots.txt`, and `sitemap.xml` remain in place.
- Added delivery and return-policy links to product details and checkout. Checkout continues to show configured delivery charge and its existing COD fee separately; payment/order API logic was not changed.
- Clarified the returns page: the store has not published a specific return window or refund timeline, so customers are directed to Support to confirm current terms before ordering. No return promise or delivery threshold was invented.
- Added an order confirmation page and a link to it after the server confirms an order. Invoice link is shown only when a customer session exists; guest customers are directed to order tracking.
- Connected the standalone product-review page to the existing approved-review, customer-eligibility, and review-submission APIs. It shows approved reviews only; submissions remain pending Admin approval and require an eligible delivered/paid order.
- Added a shared public footer contact loader for customer-facing pages. It reads only public settings from `/api/settings/public` and displays configured WhatsApp/phone, email, Facebook, business address, and business hours when available. The homepage retains its existing settings-driven footer.
- Existing related-products section, real product rating summaries, search autocomplete, category filters/sorting, product skeletons, retry states, checkout price breakdown, invoice data, and homepage contact settings were retained rather than duplicated.
- Added a recently viewed products section on the homepage. It records only product IDs in browser local storage (up to 8), resolves them against the current live product catalog, and never stores customer or order data.
- Safety: no database migration, data reset, product/order mutation, image deletion, payment-provider change, secret addition, or production deployment was performed in this branch.
- Audit status (based on repository and server-side/CI evidence; browser execution is not available in this workflow):
  - DONE: branch isolation; shared storefront polish layer; removal of conflicting homepage palette override; policy links at product detail/checkout; public-settings footer integration; order confirmation page; verified-review page API integration; Organization JSON-LD; recently viewed products.
  - PARTLY DONE: product card presentation (homepage uses real catalog images/prices/discounts and API-backed ratings; all secondary catalogs are not visually verified); empty/loading/error/success feedback; delivery/returns trust content (delivery charge is configured and displayed, but return window/refund timeline are unpublished); search/navigation (autocomplete, category filtering/sorting, related products exist, but full scroll restoration/breadcrumb audit is incomplete); Admin polish (role-aware dashboard and admin theme already exist, but bulk-action/table review is incomplete); image optimization (responsive/lazy loading exists, but no fresh image pipeline audit was run).
  - NOT DONE / NOT TESTED: free-delivery progress bar (no verified free-delivery threshold setting exists); full checkout step reduction; Lighthouse mobile before/after; physical Android/iPhone and desktop browser QA; customer/seller/Admin role-by-role live flows; COD/bKash/Nagad end-to-end payment regression; full browser console and all-link crawl; production data review.
- Required before production promotion: GitHub Actions must pass on this branch. Render production deploy is intentionally not triggered by this feature branch. Manual browser/device/payment checks remain NOT TESTED and must not be represented as passed.
- VERIFIED on PR head `e384aaebc0fc6db13c6a13e8b2d9e42b5e09e4d8`: all three GitHub Actions workflows passed — BAZAR GHOR CI run `48814709940`, Validate BAZAR GHOR run `48814709759`, and BAZAR GHOR Futuristic CI run `48814710055`. Install, tests, project validation/build, PWA validation, and patch-format checks completed successfully.

- VERIFIED on latest code commit `4d04afee78fed2649b3abf7f6d8747f732c8eaf8`: recently viewed products stores only up to eight product IDs in local storage and displays only products still returned by the live catalog. Automated workflows are being rerun for this update.
- VERIFIED on latest PR head `0b3552e1fcdf1b6c136b490d39b479ac8e36f228`: all three GitHub Actions passed after the recently-viewed update — BAZAR GHOR CI run `48815447849`, BAZAR GHOR Futuristic CI run `48815447868`, and Validate BAZAR GHOR run `48815447832`.
