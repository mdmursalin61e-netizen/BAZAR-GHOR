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
