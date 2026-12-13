# BAZAR GHOR — Bangladesh Launch Readiness Guide

এই নথি code readiness ও owner-dependent launch tasks আলাদা করে। এটি legal advice বা production launch approval নয়।

## 1. Implemented in the current main branch
- Public product detail route `/product/:id` serves server-rendered title, description, canonical URL, Open Graph/Twitter metadata and Product/Offer JSON-LD from the actual active product row.
- Product route rejects invalid IDs and does not expose archived, inactive or products belonging to unapproved/inactive marketplace sellers.
- Dynamic `/sitemap.xml` includes public information pages and active catalogue products. Product rows without a usable image may still appear in the sitemap.
- Dynamic `/robots.txt` points crawlers to the sitemap and disallows the Admin launch checklist and other private page/API paths. Robots rules do not replace the server-side authorization checks.
- `/feeds/google-products.xml` and `/feeds/facebook-products.csv` use the current active public catalogue, discounted final price and current stock. Rows with no safe public image URL are omitted from Merchant feeds; unknown brand, condition, rating and review values are not invented.
- Product share controls provide Facebook sharing and native share/copy. A WhatsApp product inquiry appears only when a valid Admin Settings WhatsApp number exists; no default business number is fabricated.
- `/healthz` is a lightweight process-liveness endpoint and deliberately does not query Neon.
- Admin → Launch Readiness is a protected, noindex checklist. Seller Policy is a noindex draft and is not a binding agreement.
- Form 15 responsive navigation/motion and Form 16 semantic colors/contrast registry are part of main, but full real-browser/device QA remains separately recorded as NOT TESTED.

## 2. Render deployment and health check
- Service: `BAZAR-GHOR`, web service, branch `main`, automatic deploy on commit.
- Production URL currently defaults to `https://bazar-ghor.onrender.com`.
- The code fallback for the public origin uses that Render URL. If a verified custom domain is later added, configure `APP_BASE_URL` to that exact HTTPS origin. Do not add a speculative domain.
- Render Health Check Path should be set to `/healthz` in the service settings. The application endpoint is implemented, but the service setting is not changed by this repository patch.
- A successful Render deploy status means the platform reports the workload live; it does not prove checkout, Admin roles, external feeds or physical-device UX.

## 3. Domain, SEO and catalogue feeds
- Register a domain through the responsible business owner. Configure DNS, HTTPS, canonical hostname and www/root redirects using the domain provider's verified instructions.
- After DNS and certificate are working, set `APP_BASE_URL=https://<verified-domain>` in Render. Do not set it to a placeholder.
- Submit `/sitemap.xml` to the appropriate search console after confirming canonical URLs and public page responses.
- Google XML feed: `/feeds/google-products.xml`.
- Facebook CSV feed: `/feeds/facebook-products.csv`.
- Feed endpoints are code implementations only. They have not been accepted or validated in a Merchant/Catalog account. Account creation, product policy compliance, shipping/tax setup and merchant review remain external owner tasks.
- Product feeds use current catalogue data; no fake reviews, brand values, discounts or stock numbers are inserted.

## 4. Analytics and advertising
- GA4, Meta Pixel/Conversions API and consent behavior are not enabled by this patch.
- Add tracking only after the responsible owner supplies approved measurement IDs and reviews the privacy/consent implications. Never commit IDs that are secret or server credentials; use Render environment variables or an approved settings store.
- Validate consent state and event deduplication before collecting production customer events.

## 5. Bangladesh checkout and delivery
- Existing COD and manual bKash/Nagad verification paths are preserved; this launch-readiness change does not change checkout/payment business logic.
- Official Merchant account credentials, merchant destination numbers, payment-provider test/sandbox status, courier accounts, SMS sender IDs, delivery-zone tariffs and refund/dispute procedures remain unconfigured or unverified.
- Do not enable a payment destination or claim a verified merchant account without owner-supplied evidence and provider approval.
- Test payment failures and refunds only with official sandbox/test accounts, never with live customer money.

## 6. Storage, backup and recovery
- A Render Free local filesystem should not be treated as durable storage for customer uploads. Configure an approved persistent object-storage service before relying on new uploads surviving deploys/restarts.
- The existing backup script requires a separately supplied direct/unpooled database backup URL and PostgreSQL client tools. A six-hour database health monitor is not a backup.
- Configure encrypted off-site backups through the responsible owner. Perform restore rehearsals only into a separate disposable test database, never over production.
- No production database schema, product/order/customer records or images were changed by the SEO/feed/launch-checklist code.

## 7. Seller policy and business identity
- `/pages/seller-policy.html` is a noindex draft. It contains explicit placeholders for verified legal business identity, licence, address, support contact, seller verification, commission, payout, delivery and dispute terms.
- The draft must not be represented as a binding agreement. A responsible adult business owner and qualified legal reviewer should approve the final terms before any binding use.
- Do not infer or invent a licence number, business address, payout rate, commission or delivery tariff.

## 8. Verification boundaries
Automated CI checks syntax, regression assertions, source validation and configured build budgets. Those checks do not prove:
- Real customer/seller/admin login and role behavior in a live browser.
- Payment sandbox/failure/refund, courier/SMS handoff, last-stock concurrency or backup restore.
- Search engine or Merchant platform acceptance.
- Full screenshots and browser-computed contrast at all requested viewport sizes.
- Android/iPhone, Safari/Chrome, keyboard/screen reader, Lighthouse mobile, Core Web Vitals or load behavior.

Record each such test as PASS only after running it against the correct environment. Otherwise use NOT TESTED.

## 9. Pre-launch owner checklist
1. Confirm the real business identity and policy terms through the responsible adult owner/legal reviewer.
2. Supply the verified domain and configure DNS/HTTPS plus `APP_BASE_URL`.
3. Set Render Health Check Path to `/healthz`.
4. Provide official provider accounts and sandbox credentials before enabling integrations.
5. Configure durable object storage and encrypted off-site database backups; verify restore in a separate test database.
6. Complete browser/device and customer/seller/Admin end-to-end smoke tests.
7. Submit sitemap/feeds and wait for external platform validation; do not claim account acceptance before it is shown in those accounts.

## 10. Rollback
- Revert the code PR/merge commit or redeploy the prior known-good Render deployment through the Render Dashboard.
- This launch-readiness patch is additive and does not require a schema migration or database rollback.
- Render rollback may alter auto-deploy settings; inspect and restore the intended auto-deploy behavior after recovery.


## CI verification for the current-main port
- Implementation/test commit `60b354fd3c2b6cab991f905ddc1c414bcfb99ded`: BAZAR GHOR CI and BAZAR GHOR Futuristic CI both PASS.
- Automated suite: 122 passed, 0 failed.
- Contrast registry: 35/35; gradient stops: 7/7; seasonal preview pairs: 15/15.
- Static project validation and production build passed.
- Build budgets: homepage HTML 248.2 / 260 KB; critical CSS 128.1 / 140 KB; initial JavaScript 92.7 / 110 KB; combined gzip 107.5 / 180 KB.
- These CI results are source/build checks, not a manual live-browser, payment, physical device or Lighthouse certification.


## Current production deployment — verified 2026-12-13
- PR #78 merged into `main`: merge commit `c3399a550813e0e8541632c9604f863bd549cfcf`.
- Render service `BAZAR-GHOR` checked out that exact `main` commit and deployed it as `dep-dcf7mkek1f9s73ai7teg`; Render reports status `live`, finished `2026-12-13T11:03:56Z`. The Render logs state `Your service is live` and list `https://bazar-ghor.onrender.com` as the primary URL.
- GitHub checks on the final PR branch commit `2017ff722c4a18b51d35f573e84e5e628b516282`: BAZAR GHOR CI, BAZAR GHOR Futuristic CI and Validate BAZAR GHOR all PASS; 122/122 tests pass.
- The Render service still has an empty `healthCheckPath` setting. The app's `/healthz` route exists; a workspace owner must set the Render Dashboard Health Check Path to `/healthz` manually. This setting was not modified by the deploy.
- Direct public browser response, individual Product/Feed endpoint content, Admin login and on-device behavior remain NOT TESTED here. Platform `live` status does not replace those checks.
