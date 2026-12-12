# BAZAR GHOR — Bangladesh Launch Readiness & Growth Guide

**Audit date:** 2026-12-12  
**Audited production main commit:** d703044177e70ac60f58f9d4e859f03d75f03ff1  
**Production service:** BAZAR-GHOR (Render, Free plan, Ohio)  
**Production URL:** https://bazar-ghor.onrender.com  
**Scope:** source, merged PR history, CI configuration and Render service configuration. No production data or payment was changed.

> This report is not legal, tax, payment-provider or security certification. A responsible adult business owner should review contracts, customer-data processing, payments, legal pages and public marketing before launch.

## A. Final verification: status of earlier work

Statuses distinguish implemented source from real-device/live-flow verification.

| Area | Status | Evidence / remaining work |
|---|---|---|
| Storefront, catalogue, category browsing, cart and account | **PARTLY DONE** | Code and prior regression tests cover real catalogue loading, pagination, retry, cart and checkout handlers. This audit did not run a full live customer purchase or verify every public link in a browser. |
| Phone performance | **PARTLY DONE** | Mobile-lite rendering, pagination and responsive image rules exist. No before/after Lighthouse, Core Web Vitals or physical-device profiling is available. |
| Admin panel | **PARTLY DONE** | Role matrix and server-side Admin page/API protections exist. Real sessions for every role and permission matrix have not been re-tested in production. |
| Design system | **PARTLY DONE** | Shared typography, brand system and readability work are merged. Full-page screenshots at all requested widths were not captured in this audit. |
| Animations | **PARTLY DONE** | Centre-stage cart/bag motion has regression coverage. Homepage 3D/WebGL hero was intentionally disabled in earlier mobile/performance releases. Visual/touch/reduced-motion checks on real browsers remain. |
| Alexa assistant | **PARTLY DONE** | Bangla/English assistant, published-site knowledge fallback, live catalogue context, own-order lookup and support handoff exist. General AI is disabled because no approved provider credentials/safeguards are configured; browser speech depends on device voice and needs phone testing. |
| Domain / hosting | **PARTLY DONE** | Production is deployed at onrender.com. No customer-owned domain is registered/configured. Render service is Free, Ohio, with no Render health-check path currently configured. |
| SEO | **PARTLY DONE** | Homepage has a title and description; robots.txt and sitemap.xml exist; Admin Product SEO Manager exists. Current sitemap lists only seven static URLs. Canonical/product URL coverage, complete per-page descriptions, Product/Organization JSON-LD, OG/Twitter product metadata and Google crawl validation remain. |
| Analytics and paid marketing | **NOT DONE / NOT VERIFIED** | No GA4 Measurement ID is configured on the Render service; GA4 admin hookup was not found in this audit. Meta Pixel/Conversions API and consent integration are not verified. Keep paid tracking disabled until the adult owner completes privacy/consent review and supplies credentials. |
| Bangladesh checkout | **PARTLY DONE** | COD and manual bKash/Nagad transaction-verification code exists. Render direct environment names contain no bKash/Nagad Merchant destination variables. Zone-based delivery, courier/SMS adapters and fraud-review scenarios have not been demonstrated in a live test. |
| Security and reliability | **PARTLY DONE** | Helmet, rate limits, Admin role checks, upload content/type/size validation, and /api/health plus /api/health/db exist. Backup utility exists but needs a direct Neon URL and PostgreSQL tools. Successful restore, daily off-site backup, error monitoring, alerting, 2FA and backup-date Admin display are not verified/implemented. |
| Legal and trust pages | **PARTLY DONE** | About, FAQ, Privacy, Terms, Shipping and Return/Refund pages exist. Seller policy, verified business details, trade-license fields and owner/legal review remain. |
| Load and full end-to-end testing | **NOT TESTED** | No safe load test or real customer/seller/admin/payment/return/refund/last-stock concurrency/restore drill was run for this report. |

### Verification boundary

- GitHub Actions validates source/tests/build; it is not a substitute for a customer browser session, phone, actual payment-provider sandbox, or a restore rehearsal.
- Render reports the latest main deployment live. Render service logs show a successful build/start. The live URL could not be inspected by the web page fetcher in this audit, so screenshots, console errors and broken external links remain **NOT TESTED**.
- Requested widths 360, 390, 768, 1366 and 1920px have not been tested against the whole live app in this audit.
- Never run a real paid order, refund, or destructive database test as a substitute for a sandbox.

## B. Domain and hosting

### Add your own domain

No domain name was supplied, so no DNS records or absolute URLs were changed.

1. Register a domain with a registrar under the responsible adult business owner's control.
2. Open Render Dashboard → BAZAR-GHOR service → Settings → Custom Domains.
3. Add the hostname you want as canonical. Adding www first makes Render add the root hostname and redirect it to www. Adding the root first makes Render add www and redirect www to the root.
4. At the registrar's DNS panel, follow the exact records shown by Render. For a typical apex setup Render documents an A record for @ to 216.24.57.1 and a CNAME for www to bazar-ghor.onrender.com. Provider-specific ALIAS/ANAME/flattening records can differ.
5. Remove conflicting AAAA records while configuring Render because its custom-domain instructions currently specify IPv4.
6. Return to Render and click Verify. Render automatically provisions and renews managed TLS certificates and redirects HTTP to HTTPS.
7. Choose one canonical host (root or www) and use it consistently. Test HTTP→HTTPS and the alternate-host redirect before publishing.
8. Update absolute URLs only after the domain is verified: sitemap.xml, robots.txt sitemap directive, any canonical tags, Open Graph/Twitter URLs, password-reset APP_BASE_URL, email links and public social profiles. Search the full repository for the old onrender.com hostname before release.
9. Submit the verified domain property to Google Search Console, verify DNS ownership, submit /sitemap.xml and inspect important URLs.

Official Render instructions: https://render.com/docs/custom-domains  
Namecheap DNS example: https://render.com/docs/configure-namecheap-dns

### Render Free vs always-on

Current service configuration found: Free web service, Ohio region, one instance. Render's current docs say a Free web service spins down after 15 minutes without inbound traffic and may take about one minute to wake on the next request. Free files are ephemeral across restart/redeploy/spin-down.

Current published compute pricing at audit time lists:
- Free: $0/month, 512 MB RAM, idle spin-down and other restrictions.
- Smallest paid web-service instance: about $7/month for 0.5 CPU / 512 MB RAM.
- Next listed tier: about $25/month for 1 CPU / 2 GB RAM.

Prices can change and do not include any workspace/data/storage or third-party charges. Check Render pricing before upgrading: https://render.com/pricing

Recommendation: for a live shop taking customer orders, budget for an always-on paid web service rather than trying to keep Free awake with constant pings. The existing scheduled GitHub workflow checks the database every six hours; it is a monitor, not an always-on guarantee. Do not create aggressive uptime traffic to evade free-plan sleep or shared limits.

### Health check and loading experience

- Existing: /api/health (lightweight app liveness) and /api/health/db (database query).
- Added in this branch: /healthz, a lightweight 200 JSON response with no database query. After this branch is merged/deployed, set Render Dashboard → BAZAR-GHOR → Settings → Health Check Path to /healthz.
- A health check does not keep a Free service awake and does not make the Neon database always-on.
- Render itself presents its platform loading page while a sleeping service wakes; application HTML cannot replace that pre-start platform screen. The site already has an offline fallback page for browser/PWA offline states.

### Region trade-offs

Render currently supports Oregon, Ohio, Virginia, Frankfurt and Singapore. Neon recommends placing the database close to the application server to reduce app↔database latency. This service currently runs in Ohio; the Neon project's region could not be safely confirmed because the database connection value is secret. Region migration is not a setting-only change: Render and Neon document that an existing service/project cannot simply be moved in place. A new service/database and carefully verified data migration would be needed. Do not move the production database without an independent backup, rehearsal and an approved cutover plan.

Render regions: https://render.com/docs/regions  
Neon regions: https://neon.com/docs/introduction/regions

### Staging and production separation

Before making risky future changes:
- Production: keep current BAZAR-GHOR Render service and production Neon DB untouched.
- Staging: create a separate Render service on a staging branch and a separate Neon branch/project with non-production/test records. Never point staging at the production DATABASE_URL.
- Use distinct JWT secrets, cookie/session settings and provider test credentials.
- Keep payment providers, SMS, courier, Pixel/CAPI and email sends off in staging unless their sandbox mode is explicitly configured.
- Check Render service branch and environment before every deploy.

### Rollback

This release adds no database migration and does not alter orders, customers, inventory, payments or image records.
1. Do not merge the PR until CI passes and the owner has reviewed the changed files.
2. After merge, let Render auto-deploy main and confirm the deploy is Live plus /healthz returns HTTP 200.
3. If the release causes a regression, use GitHub to revert the merge commit and push the revert to main; Render auto-deploys the revert. Or use Render's rollback to a previous successful deploy (Free plan rollback availability is limited to the two most recent prior deploys).
4. Confirm homepage, /api/health, /api/health/db, customer login and Admin login after rollback.
5. No database rollback is required for this branch because it adds no schema/data migration. Do not drop assistant tables, orders, or any production records.

## C. Search engines and sharing

### Current audit findings and code completed in this branch

- Homepage has a Bengali description and distinct title.
- Added crawlable product routes at `/product/:id`. Each route reads the active product from the database and renders a unique title, description, canonical URL, Open Graph/Twitter metadata and Schema.org Product/Offer JSON-LD from current name, description, price, stock and image data. It does not invent ratings/reviews.
- The homepage reads `/product/:id` and opens that product's existing detail modal; links remain usable by customers and crawlers.
- Added dynamic `/sitemap.xml`: it lists selected public static pages and published catalogue product URLs with a valid product image.
- Added dynamic `/robots.txt`: the Sitemap directive follows `APP_BASE_URL`, so it can follow the canonical host after the owner verifies a custom domain and updates that variable.
- Added live catalogue feed endpoints: `/feeds/google-products.xml` (Google Merchant RSS/XML fields) and `/feeds/facebook-products.csv` (CSV). Both read active, non-archived products and exclude seller products whose marketplace profile is not approved/active. Final discounted price, stock availability, image and product URL are derived from live records.
- Product feeds intentionally omit brand/condition fields where the database does not provide verified values. Some Merchant Center categories may need those fields before Google accepts every item. No fake product attributes, review counts or stock were created.
- Added product detail sharing actions: WhatsApp inquiry/order-by-chat is shown only when a business WhatsApp number exists in Admin Settings; Facebook share and native share/copy-link use the canonical product route.
- Added an Admin-linked Seller Policy draft at `/pages/seller-policy.html`. It is explicitly noindex and marked as a draft with owner/legal placeholders; do not treat it as a current binding policy.
- Admin Product SEO Manager remains available.

### Remaining SEO and sharing work

1. Set `APP_BASE_URL` to the verified owner-controlled canonical domain only after DNS, HTTPS and www/root redirect are complete. Until then, canonical URLs remain on the current onrender.com origin.
2. Give every remaining public informational page its own reviewed description and canonical tag. Keep private Admin and customer-personal pages noindex.
3. Add Organization schema only after the owner supplies verified legal business name, contact, logo and address. No trade licence, address or company number is invented.
4. Verify product pages, dynamic sitemap and both feed formats using Google Rich Results Test, Search Console URL Inspection and the destination catalog validator. This external validation has not been run in this branch.
5. Add reliable `lastmod` only when the product query exposes a trustworthy updated timestamp. The current sitemap intentionally omits made-up lastmod values.
6. Use correctly sized responsive WebP renditions/CDN delivery before claiming an image-optimisation rollout complete.
7. Search Console DNS verification and sitemap submission remain owner tasks. Search engines may take days to recrawl.

Google Organization schema: https://developers.google.com/search/docs/appearance/structured-data/organization  
Google Product structured data: https://developers.google.com/search/docs/appearance/structured-data/product-snippet

### Google Search Console

1. Open https://search.google.com/search-console and add a Domain property for the chosen domain.
2. Copy Google's TXT record to the domain DNS panel.
3. Click Verify after DNS is live.
4. Submit https://YOUR-DOMAIN/sitemap.xml (replace with the real verified domain).
5. Inspect homepage, shop/category and a real product URL. Fix blocked/noindex/canonical issues before requesting indexing.

### Google Analytics 4

1. Create a GA4 property in an adult owner-controlled Google account.
2. Add a Web data stream for the verified canonical domain.
3. Copy the Measurement ID beginning with G-.
4. A GA4 Admin measurement-ID field and production event mapping have not been implemented/verified in this audit. Do not paste a Measurement ID into an unrelated field or add Google code manually twice.
5. After the integration is implemented, test page_view, view_item, add_to_cart, begin_checkout and purchase in GA4 DebugView using test events only. Do not send names, phone numbers, emails, addresses or order notes as analytics parameters.

Google's Measurement ID guide: https://support.google.com/analytics/answer/15756615

## D. Facebook, WhatsApp and marketing

- No verified Meta Pixel ID, Conversions API access token, consent implementation or server event deduplication was found in the service environment.
- Keep Pixel/CAPI off until the business owner has reviewed privacy/consent requirements and configured credentials through server-side environment settings. Never expose a CAPI access token in browser code.
- Build Facebook/Google product feeds only from active, published products and current database price, currency, stock and approved image URL. Exclude hidden, archived, out-of-stock (when required by feed policy) and unpublished products.
- Product detail now includes a WhatsApp inquiry link only when the owner-configured business WhatsApp number exists in Admin Settings, plus Facebook share and native share/copy-link controls. The product URL is `/product/:id`.
- Public product feeds are available at `/feeds/google-products.xml` and `/feeds/facebook-products.csv`. The store owner still needs to register the relevant feed URL in the external merchant/catalog account and review item diagnostics.
- Do not use a personal number as a merchant contact. The WhatsApp action stays unavailable until an approved business number is configured.
- Add UTM parameters to campaign URLs only after analytics is configured; record source/medium/campaign without placing personal customer data in URL query strings.
- Campaign/voucher pages must show genuine availability, eligibility, expiry and terms. Don't publish a discount unless the coupon/discount actually exists and works.

Meta Conversions API overview: https://www.facebook.com/business/tools/conversions-api

## E. Bangladesh checkout

### Already in source

- Customer and guest order endpoints exist.
- COD and manual bKash/Nagad verification paths exist in the application.
- Server code requires an enabled official Merchant destination before accepting the online payment methods.
- The current Render service variable-name audit did not find BKASH_MERCHANT_NUMBER or NAGAD_MERCHANT_NUMBER. This does not establish whether an Admin database setting has been completed; do not infer a live merchant account.
- Bangladesh phone normalization exists, but the current generic server validation is wider than a strict 01XXXXXXXXX-only rule. Do not claim strict Bangladesh-only validation until a dedicated regression-tested change is completed.

### Still required / not verified

- Confirm delivery policy and fees from real operational zones; configure and test division/district/upazila/area mapping only after the shop's actual courier coverage and rates are confirmed.
- Use official Merchant accounts and sandbox/test instructions from the provider. Never ask a customer for PIN, OTP or password. Never test checkout with real money during QA.
- Confirm COD order acceptance, guest order lookup verification, transaction reference review, failed payment handling and duplicate submission behavior.
- Verify last-stock concurrency using a controlled test database and parallel requests. Confirm stock cannot become negative and checkout failure does not create an unpaid/duplicate order.
- Courier and SMS adapters remain off until accounts, contracts, test credentials and owner approval exist.
- Fraud rules must be based on documented store policy and reviewed by a human; don't auto-block customers solely on unverified signals.

## F. Reliability and security

### Current protections found

- Helmet headers enabled; Content Security Policy is explicitly disabled and should receive a separate careful CSP rollout after inline-script inventory/testing.
- Express rate limits cover login, registration, order, tracking, image upload, assistant and support-related endpoints.
- Admin pages are server-session protected and role checks exist.
- Image uploads are limited by type/size and checked against file content signatures; this is not antivirus/malware scanning.
- Public liveness and DB health routes exist; a new /healthz route is added in this branch.
- The database backup PowerShell utility requires a separate direct/unpooled DATABASE_BACKUP_URL and pg_dump/pg_restore installed locally.

### Backup and restore policy

- The existing six-hour workflow hits /api/health/db; it is a health monitor, not a daily database backup.
- Do not run a restore against production as a test.
- Before any schema migration or launch cutover, create a direct Neon backup/export and store it privately outside the application repository.
- Rehearse restore into a separate temporary Neon project/branch with a separate connection string; verify table counts and selected non-sensitive business invariants there. Do not paste backup contents or connection strings into chat.
- Record backup creation time, file size, checksum, database/project identity and restore drill result in a private operations log.
- Daily off-site automated backup, restore verification and Admin last-backup panel remain not implemented/not verified.

### Other security items

- Add Admin 2FA only after a reviewed implementation with recovery codes and tested lockout recovery.
- Add production error monitoring with PII/secret redaction. Structured logs must not contain passwords, tokens, payment credentials, addresses or phone numbers.
- Add a data export/deletion request flow after legal/privacy review and a tested retention policy. Do not delete financial/order records that must be preserved.
- Keep object storage off until bucket, access policy, public URL and lifecycle/backup are verified.
- Don't claim a load capacity until a staging load test measures latency, errors, CPU/RAM, database connections and checkout contention. Start with read-only homepage/product tests in staging; never load-test production checkout or payment writes.

## G. Legal and trust pages

Existing public pages include About, FAQ, Privacy, Terms, Shipping and Return/Refund. Seller policy and verified organization details need further work.

The following values must come from the actual adult business owner and official records; do not invent them:
- Legal business name: [OWNER TO FILL]
- Trade licence issuing authority and number: [OWNER TO FILL]
- Registered/business address: [OWNER TO FILL]
- Customer support email: [OWNER TO FILL]
- Official business phone/WhatsApp: [OWNER TO FILL]
- Seller onboarding and seller responsibility policy: [OWNER / LEGAL REVIEW]
- Delivery zones, actual fees and delivery terms: [OWNER TO CONFIRM]
- Return/refund eligibility, time windows and method: [OWNER / LEGAL REVIEW]
- Privacy contact, retention periods and third-party processors: [OWNER / LEGAL REVIEW]

Review the Bangladesh Digital Commerce Operation Guidelines 2021 and current applicable laws with a qualified adult/legal professional before taking public orders: https://www.dpp.gov.bd/bgpress/index.php/document/get_extraordinary/40432

## H. Launch checklist and 30-day customer plan

### Before announcing the store

- [ ] Adult business owner confirms legal entity/contact/trade licence and policy details.
- [ ] Verified domain, HTTPS, www/root redirect and canonical URLs.
- [ ] Render paid always-on plan decision made; health path /healthz set after deployment.
- [ ] Neon backup + separate restore rehearsal completed.
- [ ] Official merchant/payment and courier coverage verified; no personal Send Money details.
- [ ] Actual products, prices, stock, photos and delivery fees checked by the store owner.
- [ ] Customer, guest, seller and each Admin role tested on a phone.
- [ ] Test payment failure, return/refund and last-stock concurrency against non-production data.
- [ ] Privacy notice, cookie/consent text and third-party integrations reviewed.
- [ ] Support team has a real contact channel and response process.

### 30-day organic first-customer plan

**Days 1–7 — prepare and explain**
- Publish a short store introduction with the verified domain, real catalogue categories and real support contact.
- Share 3–5 genuine product posts using the actual product photos, current price and stock status.
- Publish one simple “How to order” post and one clear post describing COD/manual payment verification.
- Invite a small group of known testers to try browsing and report checkout confusion; do not ask them to place paid test orders.

**Days 8–14 — build trust**
- Share genuine product demonstrations, size/specification details and delivery coverage that the store can actually fulfil.
- Explain how bKash/Nagad transaction verification works only after Merchant payment setup is confirmed.
- Reply to customer questions through the official support channel. Keep a list of repeated questions and improve the FAQ.
- Run a first-order voucher only if it is configured, valid and financially approved.

**Days 15–21 — service quality**
- Check order confirmation, packing, delivery communication and support response times for real orders.
- After a genuine order is delivered, invite the buyer to leave an honest review voluntarily. Never fabricate reviews or condition support on a positive review.
- Publish real buyer feedback only with the buyer's permission and without exposing phone/address/order details.

**Days 22–30 — repeat visits**
- Share a weekly new-arrivals or restock post based only on real inventory.
- Offer an approved repeat-customer voucher only if the coupon exists and the margin has been checked.
- Review completed orders, returns, support topics and customer feedback before increasing promotion.
- Once GA4 and consent are correctly implemented, compare real traffic source and completed orders; do not upload customer data to public URLs or ad platforms without a reviewed lawful basis.

## Environment checklist (do not copy secrets into GitHub)

A read-only Render environment-name audit for the BAZAR-GHOR service returned these direct variables:
- DATABASE_URL
- JWT_SECRET
- NODE_VERSION
- VAPID_PRIVATE_KEY
- VAPID_PUBLIC_KEY
- VAPID_SUBJECT

Render environment groups may be separate; this audit only reports direct service variables. The following are not present in the direct-name list and must not be assumed configured:
- BKASH_MERCHANT_NUMBER / NAGAD_MERCHANT_NUMBER
- OBJECT_STORAGE_ENDPOINT / OBJECT_STORAGE_BUCKET / OBJECT_STORAGE_ACCESS_KEY_ID / OBJECT_STORAGE_SECRET_ACCESS_KEY / OBJECT_STORAGE_PUBLIC_BASE_URL
- WHATSAPP_NUMBER
- RESEND_API_KEY / RESEND_FROM_EMAIL
- AZURE_SPEECH_KEY / AZURE_SPEECH_REGION
- OPENAI_API_KEY
- GA4 Measurement ID integration / Meta Pixel/CAPI credentials

Known existing setting:
- APP_BASE_URL is shown in .env.example for password-reset links, but verify the Render environment before changing it.
- DATABASE_BACKUP_URL is intended for the local backup utility and should be a direct/unpooled Neon connection; never expose its value.
- Use an admin/owner-controlled account for service credentials. Never commit secrets or expose them in HTML/JavaScript.

## Test report

| Test | Result |
|---|---|
| Repository tree, PROGRESS.md and merged PR history review | PASS |
| Render service plan/region/deploy and direct env-name audit | PASS |
| /api/health and /api/health/db source check | PASS |
| New /healthz code regression test | PASS (100/100 automated tests) |
| Admin-only launch-checklist route regression test | PASS (100/100 automated tests) |
| npm test / npm run build on final branch head | PASS (npm test 100/100; build/static validation passed) |
| Live homepage/browser console/external link crawl | NOT TESTED |
| 360/390/768/1366/1920 live responsive screenshots | NOT TESTED |
| Customer/seller/admin end-to-end role tests | NOT TESTED |
| Last-stock concurrency and payment-failure sandbox | NOT TESTED |
| Return/refund end-to-end | NOT TESTED |
| Database backup restore drill | NOT TESTED |
| Core Web Vitals before/after and staging load test | NOT TESTED |
| Real device microphone/voice test | NOT TESTED |

Final verified code checks before this documentation refresh: PASS — BAZAR GHOR CI run 48986554583, BAZAR GHOR Futuristic CI run 48986554804, and Validate BAZAR GHOR run 48986554622. npm ci found 0 vulnerabilities; 100/100 tests passed; 79 HTML pages and 111 JavaScript files/inline scripts passed static validation. These checks do not replace real-device, customer-role, payment-sandbox, backup-restore or load tests. Keep the PR unmerged until the responsible adult site owner completes the account-dependent/legal/device checks.
