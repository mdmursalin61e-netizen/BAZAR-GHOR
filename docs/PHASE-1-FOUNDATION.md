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
