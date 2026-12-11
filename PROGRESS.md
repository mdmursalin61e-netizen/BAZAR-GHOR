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


## FORM 1 — mobile performance and storefront cleanup (2026-12-12)
- Work branch: `feature/mobile-performance-root-cause`, created from the production `main` snapshot `7c5c900833815dd52e3ead3234bb62be6a62c33c`.
- Source audit before modification: homepage fetched the entire unpaginated `/api/products` catalogue (including product gallery, public links and 3D/360 metadata), then only limited the DOM to 12/30 items; search filtered all loaded products and rebuilt the product grid and Flash Sale cards on every keypress; the page included extra inline blur/shadow styles and the optional product detail viewer dynamically loaded the third-party 3D viewer and registered 360 pointer handlers.
- Added a separate public `/api/products/feed` endpoint for the home route. It returns 12 products on mobile / 30 on desktop, whitelisted server-side sorting/search/category filtering, lightweight category + Flash Sale summaries, maximum two gallery URLs per item and approved-review-only ratings. It uses a short public cache and product/category changes invalidate feed cache entries. The original `/api/products` contract remains for existing Admin, Supplier and other pages.
- Homepage now loads feed pages with an abortable 18-second timeout, skeleton/error/retry states, debounced server-side search, server-side category/sort paging, lazy async-decoded images, and saved-cart product hydration before checkout stock validation. The previous unbounded in-memory catalogue filter was removed.
- Removed homepage product-detail 3D model-viewer and 360 image-viewer code, their third-party JS loader, page-transition scripts, leftover futuristic inline theme styling and heavy shadows/blur/motion. A lightweight fixed five-item mobile navigation is present with safe-area spacing.
- PWA cache bumped to v64; old transition assets are no longer precached. Homepage, manifest and Admin Settings logo references use versioned logo assets. Contact phone reuses the existing Admin-editable WhatsApp field; address and business hours are added to existing `app_settings` values and remain blank until supplied by the owner. Five existing policy pages are linked in the footer and marked as review drafts.
- No schema migration, backup restore, production database mutation, product/order/customer/payment/image deletion or replacement has been performed. COD/bKash/Nagad order submission logic was left intact.
- Image transport: card images retain width/height, lazy loading and async decoding; the feed limits the returned gallery to two image URLs. Server-side compression/derivative generation is NOT IMPLEMENTED because no verified image transformation/variant pipeline has been established; original image files were intentionally preserved.
- Code scan: no homepage scroll/wheel/touchmove listener or repeating `setInterval` loop found. Source inspection indicates removable data volume, repeated search rendering, optional 3D/360 viewer work and CSS effects were performance overheads. This is a source-level diagnosis, not a verified hardware-level freeze diagnosis.
- NOT TESTED: Chrome DevTools mobile CPU/network throttling, physical Android/iPhone scroll smoothness and frame rate, real phone/PC register/login/search/cart/checkout/tracking/support journeys, and Admin/Supplier end-to-end workflows. CI regression checks are not a substitute for those live tests.
