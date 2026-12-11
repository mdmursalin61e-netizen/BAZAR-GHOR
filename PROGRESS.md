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

## FORM 6 — Next-Level Growth Master (2026-12-11)
- New branch: `feature/next-level-growth-master`, branched from deployed `main` commit `b635cb946e36d5e62857116daa2d2f04d5dc4bb4`. Reviewed `PROGRESS.md` first and merged PR history #1–#45. Open PRs #46–#48 are not merged and are not counted as production features.
- Part A audit: see `docs/FORM6_GROWTH_AUDIT.md`. Render confirms the current production `main` deploy is `live`; app logs show database migrations finished/server started, with no error-level app logs or 5xx request logs in the inspected 2026-12-11 14:45–16:43 UTC window. Live browser UI verification is NOT TESTED because the public host could not be opened from the execution environment.
- Part B partial implementation: added `assets/personalization.js` for browser-local recently viewed items and category-weighted recommendations based only on current `/api/products` records. Recommendations exclude viewed/out-of-stock items and do not invent trends, local popularity, stock, or purchase history.
- Added `personalization_enabled` Admin master setting using existing `app_settings` key/value storage; default is false. Public settings return only the boolean flag. No schema migration was required or applied.
- Added customer controls to turn personalization off (which clears local history) or clear history while leaving it enabled. Browser storage contains product IDs and view timestamps only; no account identity or browsing history is sent to the server. Updated the Privacy Policy accordingly.
- Added responsive styles and 8 unit tests for feature gating, view tracking, duplicate ordering, opt-out, clear/fresh opt-in, expiry/invalid records, category-based recommendations, stock filtering and history bounds. Added the suite to `npm test`.
- Updated all three GitHub Actions workflow push filters to run on `feature/**` branches.

- VERIFIED on functional branch head `e49df93c1552a9763c8b58e55959d80f1deb88c1`: all three GitHub Actions workflows passed. `npm ci`, `npm test` (including the 8 personalization tests), `npm audit` as part of the CI workflow, project/build checks, PWA/static validation, and patch formatting completed successfully. The first test run exposed an incorrect test-only import path; it was corrected and the rerun passed. Browser/device/Lighthouse and provider/database flows remain NOT TESTED.
- Parts C–J remain NOT DONE or PARTLY DONE as detailed in `docs/FORM6_GROWTH_AUDIT.md`. AI assistant, video/live selling, area/slot delivery promises, full campaign engine, pay-later/wallet, live loyalty/referral, event funnel and A/B testing require new backed workflows and/or credentials; browser widths and Lighthouse have not been tested.
- Production safety: no database writes/migrations, no image/media deletion, no order/customer data changes, no checkout/COD/bKash/Nagad changes and no Render deploy. The feature is branch-only and disabled by default.

## FORM 6 — Additional safe commerce and retention work (2026-12-11)
- Added customer "Order Again" from the customer's own order history. It reuses the existing authenticated `/api/customer/orders` result and current public product catalogue; only current product IDs/current stock are considered. Historical price and stock are ignored. Added quantities are capped against current stock minus quantities already in the cart; unavailable/out-of-stock lines are skipped with an explanation. The action only adds items to the cart; it never creates a new order or submits checkout.
- Added 6 unit tests for current catalogue matching, unavailable/out-of-stock products, stock remaining after existing cart quantity, duplicate historical order lines, invalid identifiers/quantities, and cart-at-stock-limit behavior.
- Added safe product video playback for public product links containing approved HTTPS YouTube or Vimeo URLs. The product detail view offers click-to-play embeds; third-party iframe requests are not made until the customer presses Play. Embeds are reconstructed from validated provider IDs, not arbitrary URLs. Admin product-link guidance and Privacy Policy were updated. Seller-created links already use the existing public product-links model, so no schema change is required.
- Added 5 security-focused unit tests for YouTube/Vimeo URL forms, protocol/host/ID validation, embed URL reconstruction, deduplication and video limit.
- Updated `npm test` to include the order-again and product-video suites.
- VERIFIED on functional branch head `8d556aae70f043f1265d3ffce012ec4260cc5902`: all three GitHub Actions workflows passed. `npm test` passed 46/46 tests (0 failed), including the new Order Again and Product Video suites; `npm ci` reported 0 vulnerabilities. Project/build validation, static/PWA validation, lint/typecheck (where configured), and patch formatting completed successfully.
- Part D is now PARTLY DONE (existing product video links can play on product detail pages); scheduled live-selling events, event scheduling UI, product pins for live events, live-only vouchers and reminders remain NOT DONE.
- Part H is now PARTLY DONE (Order Again added using verified current products/stock); real loyalty/referral rewards, birthday/win-back vouchers, back-in-stock/price-drop alert automation, SMS/email preferences and review rewards remain NOT DONE.
- No database schema migration or production data operation was performed. Product links reuse the existing table. Order creation, payment, COD, manual bKash/Nagad and order status logic were not changed.
## FORM 6 — Provider-gated Shopping Assistant (2026-12-11)
- Added a read-only Shopping Assistant service and storefront chat widget on the FORM 6 branch. The widget appears only when a server-side provider is explicitly enabled and fully configured.
- The backend uses current active product catalogue rows (including current price/discount/stock) and reads the current FAQ, Shipping Policy and Return & Refund Policy page text as policy context.
- The assistant cannot place or modify orders, change payment/refund/stock status, or promise delivery. It is instructed to disclose unclear policy terms and hand off to Support.
- Customer order context is OFF by default. A signed-in customer must explicitly check the “আমার নিজের অর্ডারের তথ্য ব্যবহার করুন” checkbox. If checked, only that customer's latest five order summaries and up to ten product names/quantities per order are sent. Customer name, phone, email, address, tracking number, payment reference and other customers' records are excluded.
- Added rate limiting, question size limits, HTTPS-only provider endpoint validation, bounded product/order/policy context, provider timeout handling, generic upstream errors and no-store responses.
- Added Privacy Policy disclosure and `docs/SHOPPING_ASSISTANT_SETUP.md` with environment setup and test steps. Provider configuration uses `SHOPPING_ASSISTANT_ENABLED`, `SHOPPING_ASSISTANT_API_KEY`, `SHOPPING_ASSISTANT_API_URL` and `SHOPPING_ASSISTANT_MODEL`; no secret is stored in Git.
- Provider stays DISABLED by default. No provider key/model was supplied, so the live assistant response is NOT TESTED and the widget will remain hidden until the owner configures and tests the provider.
- Added 10 focused unit tests for enablement gates, HTTPS URL checks, catalogue ranking, unmatched products, generic discovery, order-data minimization, provider request, disabled-provider behavior, upstream failure handling and question limits.
- No database schema changes/migrations, customer/order writes, product-image changes, payment/checkout changes or Render deployment were made.
## FORM 6 — Shopping Assistant CI verification (2026-12-11)
- Fixed the initial generic-search regression caused by Bengali Unicode mark tokenization: the assistant tokenizer now normalizes NFC text and removes Unicode format controls before matching tokens.
- Added regression assertions for generic Bangla and English shopping questions.
- VERIFIED on branch commit `0822f47971170cf3f1f09d3f5b2d71664cbd26dd`: all three GitHub Actions workflows passed (`BAZAR GHOR CI`, `BAZAR GHOR Futuristic CI`, and `Validate BAZAR GHOR`).
- `npm test`: 56 tests passed, 0 failed. `npm ci`: 0 vulnerabilities. Production build/project validation, static/PWA checks and lint/typecheck checks passed.
- Provider remains disabled because no API key/model was supplied. The assistant has not been tested against a live provider. All live browser/device/Lighthouse and role-based E2E checks remain NOT TESTED.
- The feature branch is still draft PR #49; it has not been merged or deployed. Production remains on `main`.
## FORM 6 — Remaining-work handoff (2026-12-11)
- Added `docs/FORM6_REMAINING_WORK_CHECKLIST.md` with exact remaining data/provider/manual QA gates and production safety position.
- Read-only Render service-level environment key listing showed only `DATABASE_URL`, `JWT_SECRET`, `NODE_VERSION` and VAPID keys. Linked Environment Group keys are not included, so provider setup through those groups remains unverified. No secret values were accessed.
- No direct Neon database query, private backup, isolated restore, or production migration was possible in this session. No financial schema was changed or applied.
- Attempted public Render URL access from the execution environment; DNS resolution failed. Manual browser/device acceptance therefore remains NOT TESTED.
- Keep PR #49 draft and branch-only. Do not merge/deploy until the owner-side data/provider gates and manual acceptance requirements in the checklist are addressed.
