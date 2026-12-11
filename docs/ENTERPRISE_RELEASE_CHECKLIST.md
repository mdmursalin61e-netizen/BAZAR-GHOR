# Enterprise Release and Acceptance Checklist

This checklist is the release gate for the BAZAR GHOR enterprise marketplace upgrade. A checked item means evidence exists; it must not be checked based only on source-code inspection.

## Production safety

- [ ] Confirm the active production database and schema using a read-only connection.
- [ ] Create a private full Neon backup with an unpooled connection.
- [ ] Verify the backup archive can be listed and checksummed.
- [ ] Restore the backup into an isolated Neon branch/database (never over production).
- [ ] Compare critical table names, constraints, indexes, row counts, and representative records between source and restored copy.
- [ ] Run additive migrations against the isolated restored copy first.
- [ ] Confirm rollback steps and recovery point before any production migration.
- [ ] Confirm product-image/object-storage inventory and retention; no cleanup/deletion job may run as part of migration.

## Customer acceptance

- [ ] Browse categories, search in Bangla and English, filter, sort, and paginate real products.
- [ ] Product detail, gallery, wishlist, comparison, recently viewed, and store-follow actions persist correctly.
- [ ] Cart totals, discounts, delivery charges, and seller split calculations reconcile to the same parent checkout total.
- [ ] COD checkout succeeds; failed validation leaves the cart/order state consistent.
- [ ] Manual bKash/Nagad reference submission and Admin verification continue to work unchanged until gateway integration is separately enabled.
- [ ] Return request, evidence upload, seller response, Admin decision, and refund/credit state are traceable.

## Seller acceptance

- [ ] Seller onboarding requires Admin approval and does not grant privileges before approval.
- [ ] Seller sees only their own products, sub-orders, return cases, statements, and payout requests.
- [ ] Parent order and seller sub-orders reconcile to the same item quantities and amount snapshots.
- [ ] Commission rules are versioned and the applied rule is snapshotted per order item.
- [ ] Seller tier/badge is derived from verified marketplace metrics, not editable self-reported values.
- [ ] Payout requests enforce available-balance and pending-payout checks under concurrent requests.
- [ ] Seller cannot approve their own refund or payout.

## Admin, financial and fraud controls

- [ ] Permission changes are enforced by server-side API guards, not only hidden navigation.
- [ ] Refunds and payouts require two distinct authorized approvers.
- [ ] Concurrent approval attempts cannot approve the same financial action twice.
- [ ] Every status/permission/financial decision has an immutable actor, timestamp, reason, and before/after audit record.
- [ ] Global search and report exports enforce role-scoped access and bounded pagination.
- [ ] Tax, gross sales, net sales, commission, refunds, delivery, and seller balances reconcile against source transactions.
- [ ] No synthetic reviews, sales, stock, seller metrics, or settlement balances are used.

## Provider integrations

- [ ] Courier adapters remain disabled until verified credentials and a staging account are supplied.
- [ ] Payment adapters remain disabled until merchant credentials, callback URLs, signature verification, and webhook secrets are configured.
- [ ] Webhook signature, replay protection, idempotency, timeout, duplicate delivery, and reconciliation tests pass.
- [ ] Failed/late provider responses do not create duplicate orders, parcels, charges, or refunds.
- [ ] COD reconciliation is performed against courier settlement reports.

## Security, privacy and reliability

- [ ] Authentication, account lock/rate limits, password hashing, session expiry, and role checks pass automated tests.
- [ ] CSRF, XSS, SQL injection, upload content validation, unsafe file paths, and security-header tests pass.
- [ ] Customer data export and account-deletion request workflows are verified without deleting legally retained order records.
- [ ] Background jobs are idempotent, observable, retry boundedly, and have a dead-letter/recovery path.
- [ ] Cache invalidation is verified after product, price, inventory, campaign, and permission changes.
- [ ] Backup schedule, restore drill, health checks, error alerts, and staging deployment are evidenced.

## Browser and device acceptance

Run all critical customer, seller, and Admin workflows at each viewport. Record browser/version, device/emulation, result, and evidence.

| Viewport | Customer | Seller | Admin | Horizontal overflow | Console |
| --- | --- | --- | --- | --- | --- |
| 360 × 800 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| 390 × 844 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| 768 × 1024 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| 1366 × 768 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| 1920 × 1080 | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |

- [ ] Lighthouse mobile before/after report is attached.
- [ ] Real device checks cover Android and iOS where available.
- [ ] Slow network, cold start, offline recovery, keyboard navigation, and reduced-motion behavior are checked.

## Final release rule

Do not merge or deploy while any critical financial, permission, migration, or payment test is failing or unverified. Do not enable any payment/courier provider or new settlement workflow without that provider's credentials and a verified staging test. Do not run a production migration until the production backup has been restored successfully to an isolated database and reviewed.
