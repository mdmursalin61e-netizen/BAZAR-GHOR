# BAZAR GHOR — Phase 1 Foundation

## Implemented in this branch

- Shared validation helpers for email, passwords, identifiers, URLs, and safe object-storage keys.
- Reusable customer, seller, support, and admin permission matrix.
- Feature-flagged password-reset API with single-use hashed tokens and 30-minute expiry.
- Resend-compatible transactional email adapter. No credentials are stored in Git.
- S3-compatible object-storage adapter for Cloudflare R2 and compatible providers.
- Product image, 3D model, and 360-frame upload endpoints use remote object storage when configured; existing local storage remains as a compatibility fallback.
- Additive migration for role assignments, password-reset tokens, and media metadata.
- Built-in Node.js tests and a password-reset page.

## Optional host configuration

- `PASSWORD_RESET_ENABLED=true`
- `APP_BASE_URL=https://bazar-ghor.onrender.com`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (must be a verified provider sender)
- `OBJECT_STORAGE_ENDPOINT`
- `OBJECT_STORAGE_REGION`
- `OBJECT_STORAGE_BUCKET`
- `OBJECT_STORAGE_ACCESS_KEY_ID`
- `OBJECT_STORAGE_SECRET_ACCESS_KEY`
- `OBJECT_STORAGE_PUBLIC_BASE_URL`

Password reset stays disabled until explicitly enabled and email credentials are configured. Object storage stays disabled until all storage settings are supplied. Never commit secrets.

## Production database safety

`database/migrations/009_platform_foundation.sql` is additive. It creates new tables/indexes and inserts role assignments; it does not delete or reset products, orders, customers, suppliers, payments, or image records.

**Do not run this migration against live Neon until a verified backup exists.** The repository backup utility expects a separate direct/unpooled `DATABASE_BACKUP_URL` in the ignored local `.env` file. Do not put that connection string in GitHub or chat.

This PR does not execute the migration.

## Rollback

1. Disable password reset with `PASSWORD_RESET_ENABLED=false`.
2. Remove the object-storage environment variables to stop new remote writes.
3. Roll the application deployment back to the previous release.
4. Keep the additive tables and uploaded media objects; do not drop them as a rollback step.
5. Reconcile media references before retiring the local-upload compatibility path.

No checkout, COD, bKash, Nagad, or payment-verification logic is changed in this phase.

## Mobile performance patch included in Phase 1 PR #38

The mobile storefront now uses a lightweight presentation path on touch devices:

- The Hero is a static compact banner; timed rotation is disabled on phones.
- Decorative Three.js Hero, immersive showcase, and CSS 3D product-card effects load only on desktop-class hover/pointer devices.
- The mobile stylesheet suppresses continuous motion, backdrop blur, filters, large shadows, decorative WebGL layers, and 3D card transforms.
- Main catalog renders 12 products per mobile page and 30 per desktop page. It keeps the existing product data and filtering/sorting flow, while rendering only the current page into the DOM.
- The product area has a skeleton loading state and a retry action when the products API fails.
- Catalog images now have fixed width/height and responsive sizes; the first four items on the first page get eager/high priority, while other images remain lazy.
- The home category directory uses the real product catalog already loaded by the storefront.
- Service-worker cache version was incremented and obsolete mobile-performance/3D shell entries were removed so updated assets are not stuck in an old app cache.

### Verification limits

CI runs source/static validation and Node regression tests. It does NOT simulate a real Android/iPhone device, throttle a physical network/GPU, or measure real scrolling frame rates. Render deployment has been verified: deploy `dep-dcdsc3btqb8s739l7dag` for commit `a3e64baf67ac42367c3c986e3e04d887ee77f84a` reached `live`, and the service startup log reported `Your service is live`. Physical-device testing, mobile Lighthouse profiling, and actual mobile frame-rate measurements remain NOT TESTED.

### Main-branch housekeeping

A single automated-test file was accidentally committed to main in commit 0552153; it contained no production code or data changes. Cleanup PR #39 removes that file from main. The test is now included on the Phase 1 feature branch.

## Final Phase 1 CI result

All three GitHub Actions workflows passed on the final mobile-performance feature commit `9cb932e`: foundation Node regression tests, production build/source validation, PWA manifest validation, and patch-format validation all passed. This remains source/CI verification only; physical Android/iPhone tests, throttled-device profiling, real Render deployment, and measured mobile frame rates remain NOT TESTED.


## Production deployment

Phase 1 PR #38 was merged into `main` as commit `a3e64baf67ac42367c3c986e3e04d887ee77f84a`. Render deployment `dep-dcdsc3btqb8s739l7dag` reached `live`; startup logs showed the server listening on port 10000, the existing runtime migrations completed, and Render announced that the service was live. The new additive migration `009_platform_foundation.sql` was not applied. The password-reset feature remains disabled until a verified sender is configured; persistent object storage is not configured. No production product/order/customer/payment rows were intentionally deleted or reset.

## Clean single-banner homepage / no-3D patch

The current feature branch simplifies the homepage and removes decorative 3D workloads:

- Only one hero banner is shown on desktop and mobile. The default banner is static SVG artwork; when the existing Admin banner service is enabled, the first configured banner image replaces it. Other saved banner records remain untouched.
- The five-button fixed mobile bottom navigation and the lower assurance strip (safe payment / delivery / returns) are removed.
- Account, cart, search, and English/Bangla controls are kept in the top appbar or normal page sections. The filter control appears at the top during search results, not as another fixed bottom button.
- The product catalogue remains directly below the hero. Real product data, mobile pagination (12 items), desktop pagination (30), Flash Sale, categories, skeleton/loading/retry states, cart and checkout handlers are retained.
- Homepage 3D/WebGL hero/showcase, card depth/tilt, animated bag-to-cart overlay, scroll-reveal engine and other decorative pointer effects are removed. Product add-to-cart still uses the same business handler; only its visual packing animation is disabled.
- The shared visual engine is reduced to the language switch only; it no longer creates WebGL, requestAnimationFrame loops, cursor/ripple effects or motion observers.
- PWA cache version is v63 and now includes the clean-home stylesheet instead of the old 3D/motion preloads.

### Safety and verification

No database migration, product/order/payment record mutation, or checkout logic change is included. COD, bKash, Nagad and order processing remain untouched. CI and Render deployment for this feature branch are pending. Physical Android/iPhone performance profiling and actual scrolling frame-rate measurement remain NOT TESTED until a real device can be exercised.
## Latest homepage cleanup — PR #41

PR #41 was merged to main as commit `5b9655f337599306abac518bfb7f80a1b6922507` and Render deployment `dep-dcdt12c9v7es73agicc0` reached `live`.

- The homepage now shows one static hero. The admin banner API is still used; only the first configured banner image is displayed. Existing banner records are not deleted.
- The fixed five-item mobile app navigation, product-detail bottom navigation dock, and lower payment/delivery/returns assurance strip are removed.
- Account, cart and language controls are in the top appbar; the search field remains immediately below. Search filters are kept near the top rather than as a floating bottom button.
- Product catalogue is immediately below the hero. Real products, pagination, skeleton/retry, Flash Sale, categories, and normal add-to-cart/checkout handlers remain.
- Homepage three.js hero/showcase, 3D theme styles, depth/tilt effects, scroll-motion script, ripple/cursor effects and bag-flight animation have been removed from the homepage path.
- Add-to-cart still calls the original cart handler; only the decorative bag animation is disabled.
- The shared 3D interaction script was reduced to the bilingual language toggle. PWA cache moved to v63 clean-home and stopped precaching the unused 3D/motion styles.

### Verification

All three GitHub Actions workflows passed on the latest feature branch and the final main commit. Render deploy `dep-dcdt12c9v7es73agicc0` is `live`; logs show the server running on port 10000 and Render reported the service live. No production database migration or data mutation was part of PR #41. COD, bKash, Nagad and checkout code were not changed.

Physical Android/iPhone testing, throttled network/GPU profiling, Lighthouse measurements and actual scroll frame-rate checks remain NOT TESTED. CI success and a live server do not guarantee a specific phone's observed smoothness.