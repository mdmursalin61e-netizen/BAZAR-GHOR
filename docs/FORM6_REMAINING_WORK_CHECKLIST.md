# FORM 6 — Remaining Work and Safe Handoff

Updated: 2026-12-11
Branch: `feature/next-level-growth-master`
PR: #49 (draft; not merged or deployed)

## What is implemented on this branch

- Browser-local personalization and its Admin/customer controls.
- Stock-aware Order Again from the signed-in customer's own order history.
- Validated click-to-play YouTube/Vimeo product videos.
- A server-side, provider-gated, read-only Shopping Assistant using current active products and published store policies. Order context is excluded unless the signed-in customer explicitly opts in.
- Regression coverage and setup/privacy documentation for these changes.

## Why the remaining FORM 6 scope cannot safely be activated yet

### Neon database access and financial data safety

`DATABASE_URL` exists as a Render service-level environment variable, but its secret value is not readable through the available read-only environment listing. No Neon connection/query/backup/restore connector is connected in this session. Do not add or run financial schema changes until all of the following are completed:

1. Obtain a private direct/unpooled Neon connection from the owner-managed secret store. Do not paste it into Git or chat.
2. Create a private production backup with the repository backup utility and verify the archive can be read.
3. Restore that backup into a separate isolated database and verify the restored schema/data.
4. Review additive migrations and test them against the isolated restore.
5. Only then schedule an owner-approved production migration with a rollback plan.

Until this gate is met, do not create live wallet/store-credit balances, referral commissions, seller settlements, refund ledgers, campaign redemption/usage ledgers, order sub-orders, or persistent analytics event tables. Do not apply `009_platform_foundation.sql`.

### Provider credentials and sandbox accounts

Render's service-level environment-variable name listing returned `DATABASE_URL`, `JWT_SECRET`, `NODE_VERSION`, `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, and `VAPID_SUBJECT`. The listing omits variables inherited from linked Render Environment Groups, so it cannot prove those group variables are absent. No secret values were read.

Use Render's private Environment settings (or a linked secret Environment Group) for the appropriate credentials:

- Shopping Assistant: `SHOPPING_ASSISTANT_ENABLED`, `SHOPPING_ASSISTANT_API_KEY`, `SHOPPING_ASSISTANT_API_URL`, `SHOPPING_ASSISTANT_MODEL`. Keep disabled until a real provider answer/privacy test succeeds.
- Courier: the selected provider's account/API credentials, callback authentication and a sandbox/staging account. Do not claim ETA, COD settlement or live tracking without provider verification.
- Email/SMS: verified sender/domain and provider credentials. Keep password reset and transactional messages disabled until tested.
- Object Storage: endpoint, bucket, region, access key, secret key and public base URL; verify upload/read/delete behavior on non-production test objects before changing production media handling.
- Payment/pay-later: approved merchant/partner sandbox, webhook secret, callback allowlist and failure/refund test accounts. Existing COD and manual bKash/Nagad verification must remain unchanged until a separately approved payment integration is tested.
- Live video: owner-approved stream channel and allowed embed URL; never accept arbitrary iframe URLs.

Never commit these values to the repository or put them in browser JavaScript.

### Manual acceptance still required

- Open the deployed site in real browsers at 360, 390, 768, 1366 and 1920 CSS-pixel widths.
- Test customer, seller and each Admin role with separate test accounts and verify data isolation.
- Test last-stock concurrency, payment failure, refund review and existing COD/manual bKash/Nagad flows in an isolated staging environment.
- Run Lighthouse before/after on the same target device/network and record actual results. CI validation does not prove device performance.
- Open the public Render URL from an external browser. The execution environment used for this work could not resolve the public host, so it could not perform the browser checks.

## Current production safety

- Production Render service remains attached to `main`; PR #49 is not merged or deployed.
- No production database write, schema migration, backup, or restore was run.
- No order/customer records or product images/media were deleted or reset.
- Order creation, checkout, COD, manual bKash/Nagad and payment verification were not modified by the growth work.
- Provider-gated Shopping Assistant remains disabled unless all server-side provider settings are configured; a live provider test has not been performed.