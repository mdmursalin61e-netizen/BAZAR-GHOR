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

## Desktop Homepage / Header Layout Polish — PR preparation (2026-12-11)
- Branch: `feature/homepage-header-layout-polish`, created from deployed main commit `b635cb946e36d5e62857116daa2d2f04d5dc4bb4`.
- Updated the homepage header to use one centered 1280px desktop container, a full-width search row, account, notifications and cart controls, plus a single compact navigation row. The language switch is inserted into the existing header actions before account controls; it is no longer appended to `document.body` on pages without a header.
- Removed the duplicate header category and Help & Service links, and removed product-search/customer-care links from the primary menu. Categories are presented once as a compact, data-driven shortcut row; customer support remains in the footer.
- Search clear control is hidden while the search input is empty and shown only when the input has content. Native browser search-clear decoration is suppressed to avoid a duplicate clear icon.
- Moved the existing live-data category shortcut section directly below the hero and before product listings. Category names/icons/counts still come from the current product catalogue.
- Shortened the static homepage banner and simplified its text/art sizing at mobile, tablet and desktop widths. Kept the banner static and did not add heavy animation.
- Product cards retain square lazy-loaded catalogue images and existing real prices/discounts. Cards now show ratings only when the live product data has at least one review, remove duplicate old-price/savings rows, and use one clear add-to-cart button. Product detail remains accessible by clicking the image or name.
- Added a shared design-token stylesheet and load it through the existing universal UI script on pages that include that script. Verified the script is present in the homepage, account page, advanced product search, privacy policy and terms pages. Seller/Admin route coverage still needs a live browser audit.
- Added Privacy Policy and Terms links to the homepage footer. Existing footer contact details continue to be rendered from the existing settings data; no settings or API behavior was changed.
- No database schema, records, product images, uploads, checkout APIs, COD/bKash/Nagad payment logic or order flows were modified.
- PASS (source review): header duplicate links removed; language toggle no longer falls back to appending to body; category shortcuts use live data; product rating display is conditional on real review count; product images remain lazy-loaded except priority images; desktop grid is 5 columns and expands to 6 at 1600px; phone grid is 2 columns.
- NOT TESTED: visual browser checks at 360, 390, 768, 1366 and 1920px; horizontal-scroll and scroll-freeze checks; before/after browser screenshots; physical Android/iPhone checks; Lighthouse; seller/Admin page visual consistency. Chromium exists in the execution container, but the private PR branch could not be loaded into a faithful local storefront because GitHub/DNS network access is unavailable and Render PR preview is not enabled. Do not treat static CSS inspection or CI as proof of these visual checks.
- Image compression pipeline was not changed; current catalogue images continue to use existing image URLs, dimensions, responsive `sizes`, async decoding and lazy loading.
- On functional PR head `6f0fb195660fb90d591ad081d817c00519ce6596`, `Validate BAZAR GHOR` and `BAZAR GHOR Futuristic CI` completed successfully; `BAZAR GHOR CI` was later cancelled by GitHub Actions concurrency. The latest documentation-only head has no new workflow run reported. CI is not visual-browser validation. Production main and Render deployment were not changed.

- Follow-up code review fix: the shared CSS had an escaped newline before the native search-clear suppression rule; corrected it so the rule is parsed as its own selector.
- Follow-up mobile header fix: explicitly keep the notifications action visible through 760px, overriding the older clean-home rule that hid it on phones.
- Search clear visibility is now synchronized by the existing homepage input handler and every in-page programmatic search-value change, not only by CSS placeholder state.
- Language switch now updates the document `lang` attribute and also translates the homepage search placeholder between Bangla and English; the language control remains inside existing header controls.
- PASS (source review): corrected CSS newline is absent; mobile notification visibility override is present; clear-button synchronization and placeholder language mapping are present.
- NOT TESTED: rendered browser behavior at requested widths and before/after screenshots remain outstanding; Chromium is available in the execution container, but this session cannot load the private PR branch into a faithful local storefront because GitHub/DNS network access is unavailable and no Render PR preview is enabled. Do not treat a synthetic layout fixture as the actual storefront screenshot.

- CI follow-up: the initial `BAZAR GHOR CI` run exposed a stale source assertion that required category shortcuts to appear after Flash Sale. The requested design moves the live category row above the product grid; updated `backend/security/mobile-performance.test.js` to assert the intended order (category shortcuts → products → flash sale), and added coverage for the mobile notification action and synchronized search-clear control.
- The test update is committed. On the latest test-adjusted PR commit `4d7f1871d81f269d7ef16bd1ea59c1248bc869d4`, all three GitHub Actions workflows completed successfully: `Validate BAZAR GHOR`, `BAZAR GHOR CI` and `BAZAR GHOR Futuristic CI`. This includes static validation, `npm test` (27 cases), production build checks, PWA manifest validation and patch formatting. The earlier CI failure was resolved by correcting the outdated DOM-order assertion.
