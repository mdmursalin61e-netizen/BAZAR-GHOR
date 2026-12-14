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




## FORM 9 — Mobile Navigation + Readable Color System
- Branch: \`feature/mobile-nav-readable-theme-form9\`.
- PR #52: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/pull/52 (open draft; not merged or deployed).
- One four-destination navigation DOM (Home, Notifications, Cart, Account) is in the desktop header above 768px and becomes a fixed four-column bottom bar at 768px and below. Header duplicate Account/Notifications/Cart links and duplicate customer-page Home/Back links are suppressed while brand/logo links remain.
- Customer pages receive the shared nav via existing HTML middleware. Active route uses \`aria-current\`; Cart count reads existing local state and same-tab updates; unread count uses the authenticated customer API and refreshes on same-tab login/logout/token refresh events.
- Added \`assets/css/brand-system.css\`, based on the actual orange/blue logo and refined into deep teal + AA-safe dark orange, neutral heading/body/muted/placeholder tokens, and success/warning/error/info badge pairs. Shared style integrated in storefront, customer Account/Notifications, seller and Admin entry pages.
- Mobile readability baseline: 14px content text and 16px form inputs; compact bottom-nav labels are 12–13px.
- WCAG relative-luminance contrast tests and before/after token table are in \`docs/FORM9_COLOR_CONTRAST_AUDIT.md\`.
- PWA app-shell cache is v64 and precaches responsive nav/theme assets.
- VERIFIED on code head \`a28f3afd43cd31e8a98edb671d2e51aec9705683\`: all three GitHub Actions workflows passed. \`npm ci\` found 0 vulnerabilities; \`npm test\` passed 34/34 (0 failures); static/build validation passed.
  - BAZAR GHOR CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48930254877
  - BAZAR GHOR Futuristic CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48930254808
  - Validate BAZAR GHOR: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48930254830
- VERIFIED: actual branch navigation CSS/JS was rendered in an isolated Chromium component harness at 360, 390, 768, 1366 and 1920px. Four nav items remained within the viewport, mobile used fixed bottom navigation, desktop used static header navigation, the browse row was hidden on mobile, and the fixture had no horizontal overflow. Sample cart/unread badge values and same-tab login/logout refresh were also exercised.
- VERIFIED: isolated customer-header fixtures for Cart, My Account and Notifications at 390px and 1366px showed one nav, preserved brand/logo links and hid duplicate Home/Back actions; Cart's secondary header links were hidden at mobile width.
- NOT TESTED: full live-app/browser screenshots of Home, Product detail, Cart, My Account and Admin Dashboard; authenticated live unread API behavior; physical-device sweeps; complete computed contrast across every final CSS cascade, banner gradient and dynamic Admin/seller state. The isolated component fixture is not a screenshot/QA pass for the full site.
- Render's existing BAZAR-GHOR service has PR preview generation disabled, so no PR preview was available. No extra Render resource was created and the production service was not switched to the feature branch.
- No database migrations, records, product images, uploads or COD/bKash/Nagad checkout/payment handlers were changed.
- Keep PR #52 in draft/unmerged until full page screenshots, real authenticated behavior and complete rendered-contrast checks pass. After manual QA, merge to \`main\` for Render auto-deploy. Roll back by reverting the merge commit or redeploying stable main commit \`b635cb9\`.


## FORM 10 — Storefront navigation, bag motion, banner carousel and readability
- Implementation branch: `feature/mobile-nav-readable-theme-form9`; changes are included in PR #52 (still draft; not merged or deployed).
- Mobile homepage navigation is intended to have one bottom four-item bar only; top appbar keeps the BAZAR GHOR logo/name and search. Desktop keeps the same four actions in the header. Legacy bottom-nav duplicates and extra top actions are hidden.
- Added an accessible three-slide hero carousel: uses up to the first three active Admin banners; if fewer than three are configured, fallback campaign slides fill the remaining slots. It supports 5-second autoplay, manual arrows/dots and touch swipe. Existing banner records beyond the first three remain intact.
- Added a lightweight add-to-cart packing animation. It is triggered only after existing cart state has been successfully saved and rendered; direct Buy Now/checkout bypasses the decorative animation. Existing stock checks and checkout/payment flows are unchanged.
- Added targeted logo/name contrast and Admin dashboard identity/status styling. Banner editor now explains the first-three display rule and that extra records are retained.
- PWA app-shell cache bumped to v65 and includes the new CSS/JS assets.
- No database migrations, order changes, product image changes, banner record deletions, or COD/bKash/Nagad handler changes are part of this patch.
- VERIFIED on final current head `b104bf75a61ddb3566d8f1ccd6d30293f7dcd82f`: all three GitHub Actions workflows passed; `npm test` passed 41/41 (0 failures); `npm ci` reported 0 vulnerabilities; production build, static validation and patch-format checks passed. Full production browser screenshots/physical-device verification and authenticated live API behavior remain to be confirmed before merge/deploy. Render PR preview generation remains disabled.
  - BAZAR GHOR CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48932205628
  - BAZAR GHOR Futuristic CI: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48932205636
  - Validate BAZAR GHOR: https://github.com/mdmursalin61e-netizen/BAZAR-GHOR/actions/runs/48932205639


## FORM 11 — Bilingual fonts and visible interaction feedback
- Added an actual Google Fonts stylesheet load for Hind Siliguri (Bengali glyphs) and Inter (Latin), rather than only naming unloaded font families. Unified the font stack and headings/buttons across storefront, customer, seller and Admin styles; adjusted mobile product/title sizes for readability.
- Bumped shared brand stylesheet URL and PWA cache to v66 to avoid stale cached font/design CSS.
- Made cart-animation target lookup explicit and ensured the product modal image is used for detail-page Add to Cart. Card Add to Cart keeps using the selected product image. Added desktop-only product-card lift/image zoom and preserved reduced-motion support.
- The bag animation still only runs after the existing cart is saved and rendered. Direct Buy Now, order submission and COD/bKash/Nagad handlers are unchanged.

- Font cascade check: the final shared stylesheet now marks the Inter/Hind Siliguri font stack `!important` so earlier page-level font declarations do not override the downloaded font family.
- Final branch head `ffb318c8` passed 44/44 tests, all three GitHub workflows, and the production/static validation checks. No live Render deploy has been run yet.

## FORM 12 — Centre-stage premium cart packing + Bangla AI shopping assistant
- Active implementation branch: `feature/form10-ai-shopping-assistant`; based on the current `main` after PR #52 was merged and deployed on 2026-12-12. The earlier FORM 9/10/11 notes above describe that previous release and are superseded by this section where their status differs.
- **Cart animation:** replaced the old rough bag illustration with a custom, responsive teal/navy and antique-gold BAZAR GHOR bag. On a successful Add to Cart, a small bag emerges from the selected product, travels to the centre of the screen, opens, receives the product image, closes, then flies to the real Cart navigation icon. Existing cart save/render, stock validation, Buy Now and checkout/payment handlers are unchanged. PWA cache version is v67.
- **Assistant widget:** added a small floating BAZAR GHOR logo button, desktop panel/mobile bottom sheet, Bangla default and English switch, quick replies, text chat, clear history, privacy notice, feedback, optional voice input/output and support-ticket handoff. Assistant code is loaded after page load/idle; checkout pages are excluded. It hides when Add to Cart/Checkout controls are visible.
- **Voice:** free browser Web Speech API path uses bn-BD with bn-IN fallback and a best-available browser Bangla voice. The microphone is hidden when the browser cannot provide the necessary voice input/recognition; text chat remains available. Optional Azure Neural TTS is disabled unless server-only `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` are set and the Admin switch is enabled.
- **AI/API:** added rate-limited `/api/assistant` routes, bounded input, prompt-injection checks, FAQ/rule fallback, optional server-side OpenAI/Anthropic/Gemini adapters, live active product/category/stock/discount/coupon/delivery/payment context, own-order lookup with customer ownership or guest order-ID + phone verification, clear-chat/feedback, and a Support Ticket path for logged-in or verified guest customers. It never creates/cancels orders or changes payments.
- **Admin:** added the protected Assistant Management page for enable/disable, voice/provider/model, greeting/quick replies, FAQ JSON editor, banned topics, tone, support hours, retention, request/voice caps, test console, conversation analytics/logs and manually reported provider cost. Access is for Super Admin and Manager only.
- **Data safety:** new assistant-only tables are created with `CREATE TABLE IF NOT EXISTS`; two assistant settings defaults are seeded with `ON CONFLICT DO NOTHING`. This does not reset or delete existing records. No product/banner image or banner records were removed. No existing order, stock, customer, COD, bKash, Nagad or checkout handlers were intentionally changed.
- **Secrets:** `.env.example` documents optional server-only `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `AZURE_SPEECH_KEY`, and `AZURE_SPEECH_REGION`. No real keys are committed or returned to the browser. AI request and speech-character caps are enforced server-side; the cost figure is manually reported by Admin, not fetched automatically from a provider billing API.
- **Automated checks:** added `backend/security/assistant.test.js` and included it in `npm test`; the centre-stage bag CSS/JS stages are covered by the storefront regression tests. Final PASS/FAIL results will be recorded after GitHub Actions completes for this branch.
- **NOT TESTED before merge:** real Chrome Android/desktop microphone permission and voice playback, a browser with no Bangla voice, Azure provider calls (no credentials supplied), full visual screenshots at 360/390/768/1366/1920px, Lighthouse mobile before/after, and authenticated live order/support tests against a real customer account. These must not be described as passed without device/account evidence.
- **Rollback:** revert the FORM 12 merge commit, or redeploy the prior stable main deploy/commit `e691bdb41fe0a4e97b71a75a442db3f217be3ba9`. The assistant schema is additive; rolling back application code does not delete its assistant tables or settings.
### FORM 12 verification update — 2026-12-12
- VERIFIED on application head `0edce87d4933c3652bb1667478189304b4b89e56`: all three GitHub Actions workflows completed successfully — `Validate BAZAR GHOR` (run `48937496522`), `BAZAR GHOR Futuristic CI` (run `48937496534`), and `BAZAR GHOR CI` (run `48937496571`). All job steps reported success, including locked dependency installation, foundation security tests, static/build/PWA validation and patch formatting.
- The cart-packing regression tests assert the centre-stage move, bag opening, product-image entry, closing, flight to the Cart target, and reduced-motion fallback. These are automated source/regression checks, not a real browser visual test.
- NOT TESTED: full storefront visual/browser screenshots at 360/390/768/1366/1920px; physical Android/iPhone; browser microphone permissions and voice playback; Lighthouse/performance measurements; authenticated live customer order lookup and support-ticket scenarios; Azure provider calls (no credentials supplied); COD/bKash/Nagad end-to-end provider regression. Do not claim these passed based on CI.
- Render production remains on the previous live `main` commit until this PR is merged. The current service is configured to auto-deploy commits pushed to `main`; verify the resulting deploy reaches `live` before considering release complete.


## FORM 13 — Assistant provider model compatibility
- Updated the Anthropic fallback from the retired Claude 3.5 Haiku model to the currently listed Claude Haiku 4.5 API model.
- Added server-only `OPENAI_MODEL`, `ANTHROPIC_MODEL`, and `GEMINI_MODEL` overrides with provider-prefix validation; no API credentials are stored in code or sent to the browser.
- Updated the Admin connection-key guidance and provider resolver regression tests.
- Existing store, checkout, order, payment, database and support-ticket business logic is unchanged.
- **Not verified:** real external provider requests and spoken female voice. Render currently has no OpenAI, Anthropic, Gemini or Azure Speech credentials, so real AI/TTS calls cannot be exercised until the responsible site owner provisions credentials.


## FORM 14 — Website-aware assistant knowledge fallback
- Added a cached public-page knowledge index for About, FAQ, Shop, Cart, Registration, Customer Account, Order Tracking, Customer Support, Shipping, Return/Refund, Privacy and Terms pages. Admin/private pages are excluded.
- Added recognition for alternate Bangla/English questions about site overview, catalogue, checkout, account, tracking, wishlist, business stores, support, delivery, payment, returns, privacy and terms.
- When no AI Provider key is configured, website-specific questions now use published pages and verified live catalogue/category/payment/delivery data rather than the generic AI-not-connected response.
- Open-ended questions outside the website knowledge base still require a real AI Provider credential; unknown facts are not fabricated. Existing order, purchase, payment and support flows are unchanged.
- Added tests for alternate phrasings, website fallback without provider credentials and public-page retrieval.
- Real production browser/database end-to-end tests are not claimed as passed.


## FORM 15 — Alexa mobile reliability and voice playback (implementation branch)
- Branch: `fix/alexa-mobile-reliability-voice-quality`; based on the current `main`.
- Added a lock around SpeechRecognition startup so repeated taps or delayed browser events cannot start overlapping recognition sessions.
- Added a bounded recognition-start watchdog with exponential retry and cleanup when the live session stops. Handles a browser that accepts `start()` but never emits `onstart`.
- Split long spoken replies into sentence-aware chunks (about 220 characters) to reduce mobile browser speech queue/playback failures.
- Added up to three attempts for transient failures while loading the public assistant configuration. Mobile assistant assets now load shortly after page load rather than waiting for an idle callback; desktop retains idle loading.
- Refreshed the assistant asset query version and PWA shell cache to v80 so installed browsers do not keep the previous widget code.
- Added automated regression assertions for recognition locking/retries, reply chunking, config retries, and mobile asset loading.
- No API key, external provider credential, product/order/customer data, database migration, or COD/bKash/Nagad checkout code was added or changed.
- Render production still has no AI provider or Azure Speech credentials. General-purpose model answers and premium neural female TTS cannot be verified or enabled by this code-only patch. Browser speech quality and female voice availability vary by device/browser.
- Required verification: GitHub Actions on this branch, Render deploy status after merge, and real mobile-device voice/microphone testing. CI does not prove physical-device audio playback.


## FORM 16 — Voice-call controls and voice + screen product browsing
- Based on main commit `933c07e9ba73a56d01fd6c1aca6b6984726d1618`; implementation branch: `feature/alexa-voice-screen-mobile-call`.
- Added separate microphone mute, explicit end-call, minimize and restore controls. Minimizing keeps browser speech recognition active and provides a compact restore/end dock while customers browse; restoring retains the same assistant conversation.
- Changed the active-call layout so it no longer places a full-screen dark overlay over the storefront. Mobile uses a smaller bottom call panel with a persistent minimized dock.
- Added an allowlisted homepage bridge for opening an already-loaded published catalogue product in the existing product detail modal. Assistant product-card clicks therefore do not reload the homepage when this bridge is available.
- Added an in-assistant comparison table for up to four returned catalogue items, using only the name, published price, stock, category and description returned by the store. Missing specifications are not guessed.
- Removed unverified system-voice fallback behaviour: Alexa now uses a voice matching the configured language and female-voice selection rules, or leaves the written answer available with an honest notice.
- Refreshed assistant asset versions and PWA cache version to v81.
- No database migration, database data, product image, cart, checkout, order, account, seller or COD/bKash/Nagad payment logic was changed.
- **Provider blocker remains:** Render has no AI or Azure Speech provider credentials. Browser speech recognition plus text API requests are not a WebRTC real-time voice service. No real-time provider session, premium neural female voice, or generalized AI answer is claimed as working until an eligible provider is approved/configured by the responsible adult site owner.
- **Not physically verified:** Android Chrome/iPhone Safari microphone, mute behaviour, audio playback, and the live minimized dock on an actual phone. Automated regression checks and production smoke checks are required before claiming those devices work.


## FORM 17 — Public mixed-age AI provider safety gate
- Removed Gemini and Anthropic from provider selection and automatic fallback for this public mixed-age shopping site. The backend now only considers OpenAI and requires both a server-side `OPENAI_API_KEY` and `PUBLIC_ASSISTANT_AI_APPROVED=true`; the gate defaults off when absent.
- Updated the Assistant Admin panel to make the disabled approval gate visible and to explain that the responsible adult site owner must first verify parental/guardian consent, appropriate under-18 safeguards, privacy and applicable law. No browser-visible key or database change was made.
- Current Render environment does not contain the OpenAI key or approval flag; therefore public general AI remains off and verified website/catalogue fallback remains available. The code does not activate AI by itself.
- Provider terms checked: Gemini's API terms prohibit API clients likely to be accessed by under-18s; OpenAI's Services Agreement prohibits allowing minors without parent/guardian consent and its developer guidance requires additional under-18 safeguards. These are reasons to leave the gate closed until compliance is genuinely implemented and reviewed.
- Hardened mute handling by aborting recognition where supported, ignoring late recognition results while muted/ended, and refreshing the visible call status when recognition ends.

## FORM 18 — Alexa mobile voice reliability and Bangla conversation fixes
- Branch: `fix/alexa-bangla-mobile-voice-reliability`; PR: #71.
- Fixed a critical frontend initialization issue: the widget markup had removed the old standalone microphone and voice-test controls, but stale event bindings still tried to attach listeners to those missing elements. This could abort assistant setup. There is now one voice-call start/interruption control, with separate mute and end-call controls.
- Voice input uses a single non-continuous recognition session and restarts it safely after a finalized phrase or assistant response. Bengali and Banglish phrases are finalized without losing the last result when the browser ends recognition; start retries reset after a successful session.
- Added direct small-talk replies for greetings, “How are you?”, “কেমন আছেন?”, “হ্যালো, কী অবস্থা?”, Banglish “hello ki obostha”, thanks, acknowledgements and goodbye. These work without a model-provider key.
- Changed unconfigured AI fallback so unanswered general questions are not presented as unrelated verified page answers. The widget clearly prioritizes the verified BAZAR GHOR catalogue, orders, delivery, payments and policies while general-purpose AI remains unavailable.
- Speech output prefers the configured female voice, then tries a locale-matched device/system voice without labelling it female. Long answers are chunked; speech errors keep the written response visible. Mobile controls, panel sizing, touch targets, and cache-busting were refreshed (PWA cache v82).
- Updated regression coverage for Bangla greetings, single-button voice calls, phrase finalization, device voice fallback and PWA cache version. No cart, checkout, order, COD, bKash, Nagad, product image or database data logic was changed.
- **Provider limitation remains:** production has no approved AI model or Azure Speech credentials. Unscripted general knowledge conversations and premium neural female TTS cannot become functional through frontend changes alone. No provider secret was added or requested.
- **Validation boundary:** GitHub Actions verifies syntax, regression/security tests and build validation; it does not verify microphone permission, actual spoken audio, voice gender, or device compatibility. Android/iPhone physical-device testing remains outstanding.


## FORM 19 — Voice-first assistant, larger mobile transcript and BAZAR GHOR identity (2026-12-13)
- Branch: `fix/assistant-voice-first-large-chat-mobile` (based on current production `main` commit `d703044177e70ac60f58f9d4e859f03d75f03ff1`).
- Replaced the public assistant panel identity with **বাজার ঘর / BAZAR GHOR**; removed the old Alexa name from public greetings, conversational replies, AI persona instructions, voice status labels, floating button labels and Admin voice heading.
- Removed the bottom text composer from the assistant panel. Voice transcripts now appear directly as message bubbles in the conversation history. Order lookup and human-support forms remain available when those specific features are invoked.
- Removed the top privacy/prompt banners from the visible conversation area. The privacy notice is retained as a compact footer note rather than removed.
- Enlarged the conversation panel and transcript, especially on phones. The live panel now uses nearly the full mobile viewport with safe-area spacing; the message area flexes to fill available height.
- The floating assistant launcher now starts the voice conversation on the user's deliberate tap, allowing the browser to request microphone permission and prime its speech output in the same user interaction. Voice does not start on page load.
- Improved mobile speech output: the speech engine is primed at call start; normal voice transcription no longer cancels the warm-up queue when there is no active spoken reply; reply voice selection uses the browser's already-loaded voice list synchronously instead of waiting after the network response; a playback-start watchdog reports when automatic speech did not start; each answer retains a clear “আবার শুনুন / Listen again” control as a user-tap fallback.
- Updated assistant loader, injected script, homepage loader and PWA app-shell cache to `20261213-voice-first-chat-1` / `bazar-ghor-pwa-v83-voice-first-chat`.
- No checkout, order, stock, payment, COD, bKash/Nagad, customer records, product images or database migration logic was changed. No API secrets or paid provider credentials were added.
- **Not yet verified:** actual Android/iPhone microphone permission and spoken playback, desktop/mobile visual screenshots, and live end-to-end customer account flows. Browser speech availability depends on the device/browser and microphone permission; the UI reports unsupported/blocked cases rather than claiming voice is available.
- Next acceptance step: require all GitHub Actions workflows to pass on the latest branch head, then perform the available live smoke checks before release. Do not claim a physical-phone audio test without an actual phone test.


## FORM 20 — Full-screen voice conversation and transcript-first layout
- Implementation branch: `fix/assistant-fullscreen-conversation-space`, based on production main commit `c527b79536d4d9dd8e87a9fad1d3c30cdd4bebf0`.
- Expanded the active voice-conversation panel from a fixed 820px desktop maximum to a centered 1500px maximum / near-full viewport layout, with edge-to-edge safe-area sizing on phones.
- Increased transcript size and spacing so recognized user speech and assistant replies are the primary content.
- Removed redundant call-status, privacy copy and human-support button from the active voice-call footer/header to reclaim vertical space; compact BAZAR GHOR identity and essential voice controls remain.
- Text composer remains absent; opening the assistant launcher still requires a user tap, after which microphone recognition and spoken replies operate automatically when the browser supports them and permission is granted.
- Updated assistant asset URLs and PWA cache version to invalidate stale cached layout.
- Added regression checks for full-screen sizing, transcript typography, no text composer, and hidden redundant voice-call decoration.
- No backend, API, database, product, order, stock, checkout, COD, bKash or Nagad logic was changed. No production records, product images or banner assets were deleted.
- Physical Android/iPhone and desktop browser visual verification remain untested; automated tests and deployment state must be recorded after CI and Render deployment.


## FORM 21 — Restore typed messaging alongside voice mode
- Implementation branch: `fix/assistant-text-and-voice-composer`, based on production main commit `8094538fbfb139e11c4c473c8d223bf680525887`.
- Restored a compact visible text input and Send control beneath the voice controls while retaining the full-screen transcript area.
- Typed questions use the same existing assistant API, message history, response rendering and optional spoken-answer behavior as voice questions.
- Focusing the text field temporarily pauses speech recognition so typed text is not confused with microphone input; submitting or leaving the field allows an active voice session to resume listening.
- The voice launcher and microphone flow remain available; no backend/API/provider, database, orders, stock, payment, COD, bKash or Nagad logic was changed.
- Bumped assistant asset and PWA cache versions to prevent the old voice-only UI from being reused.
- Added tests for text submission, voice coexistence, microphone pause while typing and mobile input visibility.
- Production data and images remain untouched. Physical-device testing remains outstanding until a real Android/iPhone is available.


## FORM 15 — Advanced Visual Design (2026-12-13)
- Working branch: `feat/form15-advanced-visual-design`, based on the current production `main` at FORM 21. Merged with PR #77 into `main` on 2026-12-13; Render production deployment is recorded in the Form 16 addendum below.
- Added the FORM 13 accessible brand token layer and removed remote Google Fonts references from the homepage and shared design system. Font fallbacks are used; self-hosted WOFF2 binaries, subsetting and preload remain NOT DONE.
- Added a five-item responsive mobile navigation (Home, Categories, Cart, Notifications, Account) with inline SVG icons. Preserved the existing cart/account IDs and data-backed cart/unread badges; the existing assistant markup and latest text+voice asset version remain unchanged.
- Added an admin-only design reference page backed by the existing server-side Admin page guard; only the existing Super Admin role receives the sidebar link. No customer, seller, staff, checkout, order, stock, image or payment data changed.
- Added a capability-aware motion controller, shared style tokens and lightweight presentation override. Existing API, database, cart, order, COD/bKash/Nagad, product image upload and assistant provider logic are not changed by the visual layer.
- Automated checks passed for design tokens, five-item navigation, latest assistant/PWA cache alignment and Admin-only design guide registration.
- NOT TESTED: live browser screenshots, Chrome/Safari, 360/390/412/768/1024/1366/1920 viewport sweep, real Android/iPhone, Lighthouse mobile 90+, LCP/INP/CLS, throttled-device speed, keyboard/screen-reader visual pass, all page-by-page styling, WCAG audit for every legacy component.
- NOT DONE: Persistent admin theme publishing/revert and scheduled/seasonal theme switching (Color Health preview is browser-local only); complete page-by-page redesign; image crop/compression/AVIF/WebP/srcset processing (original uploads preserved); self-hosted WOFF2 assets; full category/product/cart/checkout/tracking/seller/Admin before/after screenshots; automatic invoice/email/404/offline logo coverage.
- No DB migration, secrets, environment variables or external paid services were added; PR #77 was merged and deployed to Render (see addendum).

### FORM 15 final branch verification addendum — 2026-12-13
- Final verified source head before this documentation-only addendum: `6702091493f667448246ba5601f2c404c1addaaa`.
- BAZAR GHOR CI run `49097552329`: PASS.
- BAZAR GHOR Futuristic CI run `49097552361`: PASS.
- Validate BAZAR GHOR run `49097552362`: PASS.
- Automated Node test suite: 109 passed, 0 failed. `npm ci` reported 0 vulnerabilities.
- Static project validation passed. Build-time source budgets passed: homepage HTML 244.2 KB / 260 KB; critical CSS 128.0 KB / 140 KB; initial JavaScript 92.7 KB / 110 KB; combined gzip payload 106.5 KB / 180 KB.
- These are CI source-size/build measurements, **not** Lighthouse or Core Web Vitals measurements.
- PR #77 was subsequently merged (merge commit `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993`) and deployed to Render as deploy `dep-dcf7ehuk1f9s73ahvt30` (`live`, 2026-12-13 10:46:54 UTC).
- Chrome/Safari screenshots, 360/390/412/768/1024/1366/1920 viewport sweep, real-device tests, screen-reader checks, full WCAG audit, throttled-device performance and Lighthouse remain NOT TESTED.
- The final assistant fallback version for customer pages was aligned with the existing FORM 21 text+voice asset version. No production data, uploaded images, payment/order behavior, environment variables or database migrations changed.


## FORM 16 — Advanced Color System, Grading and Readability (2026-12-13)
- Merged PR #77: `feat/form15-advanced-visual-design` → `main`; merge commit `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993`.
- Added a semantic color stylesheet and JSON foreground/background registry with normal-text AA pairs, focus/UI checks, brand/action gradient stops, status badges and nine order status pairs.
- Added `scripts/check-color-contrast.js`; `npm run contrast` invokes it and `npm run build` runs it before the existing static validator and source budget. The checker compares every registered pair with its CSS token value, checks all registered gradient stops and seasonal preview pairs, blocks raw hex colors in Form 16 component rules, and reports a repository source color census.
- Added Super Admin-only `/pages/color-health.html` through the existing server-side Admin page guard. It shows registered ratios and an interactive local preview with nearest passing text-token suggestions. Its Save action stores a browser-local draft only; no global theme publish API exists in this change.
- Banner Editor requires a human Desktop/Mobile preview readability acknowledgement before upload. Text baked into an image is not represented as DOM text and is not automatically measured.
- Updated shared color references, PWA cache version to v87 and the Bangla brand guide. No database migration, product/order/customer data, uploaded image, payment settings or COD/bKash/Nagad handler changed.
- Source census and registered-pair checks do not fully resolve every inherited legacy CSS cascade. Full browser-computed contrast across all pages, banner pixels, email/print and dynamic widgets remains NOT TESTED.
- Full screenshots at 360/390/768/1366/1920, grayscale/color-blind simulations, physical Android/iPhone, screen-reader and Lighthouse/mobile performance checks remain NOT TESTED pending real browser/device results.
- CI PASS on commit `5a7c9aa2a0f2572a6781fec218aa410051bfe5ff`: BAZAR GHOR CI, BAZAR GHOR Futuristic CI and Validate BAZAR GHOR all passed; 115/115 automated tests passed; contrast registry 35/35, gradient stops 7/7 and seasonal preview pairs 15/15 passed; build validation and source performance budgets passed. Render deployment `dep-dcf7ehuk1f9s73ahvt30` is LIVE on merge commit `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993` (2026-12-13 10:46:54 UTC). Full real-browser and device visual QA remain NOT TESTED.


### FORM 15 + 16 production deployment — 2026-12-13
- PR #77 merged successfully to `main` at `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993`.
- Render service `BAZAR-GHOR` auto-deployed that exact commit: deploy `dep-dcf7ehuk1f9s73ahvt30`, status `live`, finished `2026-12-13T10:46:54Z`.
- Previous live deploy on `4c2f779f41102e5c948e674386ac4900d24cbce4` was deactivated by the successful rollout. No Render environment or health-check settings were changed.
- The deployment platform reports `live`; public-page manual browser verification and requested screenshots/device checks are still NOT TESTED in this environment.
- PR #78 merged the current-main Form 12 launch-readiness port at `c3399a550813e0e8541632c9604f863bd549cfcf` and Render deployed it live as `dep-dcf7mkek1f9s73ai7teg`. Original PR #72 (diverged Form 12) and PR #73 (overlapping Form 13) were closed as superseded; their branches were not deleted. Owner credentials, domain/legal decisions, provider onboarding and device verification remain separate.


## FORM 12 — Current-main launch readiness port (2026-12-13)
- New branch `feat/form12-launch-readiness-current-main` was based on current main after Form 15/16 and merged through PR #78. The old PR #72 branch diverged (25 commits ahead / 5 behind at audit time) and was not merged directly, to avoid overwriting newer main changes.
- Ported additive, read-only public SEO product pages at `/product/:id`, escaped product metadata / Product-Offer JSON-LD, dynamic sitemap and robots routes, Google XML and Facebook CSV catalogue feeds, product share controls, Admin-only Launch Readiness checklist, noindex Seller Policy draft, and lightweight `/healthz` liveness route.
- Merchant feeds include only public active non-archived products with a usable image. The sitemap includes eligible active product URLs even when a feed image is absent. Marketplace seller checks use null-safe status conditions.
- Added regression tests for public catalogue filtering, launch-page role guard, liveness independence from Neon, merchant feeds, sitemap and sharing. No DB migration or data mutation was added. Existing checkout, order, COD/bKash/Nagad, stock and uploaded images are not modified.
- CI PASS on implementation/test commit `60b354fd3c2b6cab991f905ddc1c414bcfb99ded`: BAZAR GHOR CI and BAZAR GHOR Futuristic CI passed; `npm test` 122/122; Form 16 registry 35/35 pairs, 7/7 gradient stops, 15/15 seasonal preview pairs; project validation and build passed.
- Build source budgets PASS: homepage HTML 248.2/260 KB; critical CSS 128.1/140 KB; initial JS 92.7/110 KB; combined gzip 107.5/180 KB. These are build budgets, not Lighthouse or live mobile speed results.
- Static source census: 168 relevant files; 1,663 unique hex colors and 4,137 occurrences. This does not prove a complete computed-CSS contrast audit.
- Remaining owner-dependent NOT DONE: custom domain/DNS and verified `APP_BASE_URL`; Render Health Check Path must be set manually to `/healthz`; approved Merchant/courier/SMS/storage/backup credentials; Search Console/Merchant Center account acceptance; verified business identity and legal approval of Seller Policy. No value or credential was invented.
- Remaining real-world NOT TESTED: live customer/seller/Admin browser flows, payment sandbox/failure/refund, stock concurrency, backup restore, external feed acceptance, 360/390/768/1366/1920 screenshots, grayscale/color-blind simulation, Android/iPhone, screen reader, Lighthouse and Core Web Vitals.
- PR #78 was merged at `c3399a550813e0e8541632c9604f863bd549cfcf`; Render deploy `dep-dcf7mkek1f9s73ai7teg` reports `live` (finished `2026-12-13T11:03:56Z`). Render logs say `Your service is live` and identify `https://bazar-ghor.onrender.com` as the primary URL.
- Render service setting `healthCheckPath` remains empty; the app route `/healthz` is implemented, but configure the Render Dashboard Health Check Path to `/healthz` as a remaining manual operational step. No Render settings or environment variables were changed.
- A public-browser HTTP request, live product-detail/feed browser smoke test, and Admin login/Color Health checklist flow were not directly exercised by this environment; platform deploy state and startup logs are verified, but those browser tests remain NOT TESTED.


## FORM 22 — Production smoke monitoring (2026-12-13)
- Added a no-secret, read-only production smoke runner and tests. It checks `/healthz`, storefront homepage, `robots.txt`, `sitemap.xml`, Google XML product feed, Facebook CSV product feed, Admin-only Color Health and Launch Readiness route guards, and one sitemap-listed public product route when available.
- Added `npm run smoke:production`; added local fixture tests into `npm test`. Uses Node built-in fetch only; no dependency or database change.
- Added GitHub Actions production smoke workflow on relevant `main` updates, manual dispatch and every six hours. The workflow waits/retries for Render cold starts/redeploy completion and performs GET-only checks; no customer/order/payment data is changed.
- NOT TESTED yet on the live site from this environment because the public Render hostname could not be resolved/opened here. The post-merge GitHub Actions run is the first real external smoke result; do not infer PASS until that run finishes.
- Render service Health Check Path still requires a Dashboard setting change to `/healthz`; the connected Render actions currently expose service reads/deploys but not the live web-service configuration update. No service settings were modified.
- Browser screenshots, physical Android/iPhone, accessibility/reader testing, Lighthouse, payment sandbox, external merchant/courier/SMS credentials, backup/restore rehearsal and legal approval remain dependent on real devices, account-owner credentials or qualified human review.


## FORM 23 — Compact one-row mobile navigation (2026-12-13)
- Kept one shared five-item navigation (Home, Categories, Cart, Notifications and Account), its existing destinations, active states, count badges and homepage Account-button behavior.
- Fixed the visual cause: mobile labels could wrap, creating an uneven second line (most visible on Account/Notifications). All labels are now single-line, centered and scaled down for narrow phone widths.
- Set five equal columns and one explicit grid row. All icons and labels use matching size/spacing; touch targets remain at least 48px. Reduced the fixed bottom bar to 58px plus the device safe-area inset and reduced page bottom clearance. Desktop navigation remains unchanged.
- Added a visible keyboard focus state, kept the bar free of backdrop blur, and bumped the PWA shell to v88 so phones refresh the new CSS.
- Added source regression checks for the five unique destinations, one-row layout, non-wrapping labels, compact height and cache version alignment.
- Automated CI and live deploy results will be recorded after merge. Physical Android/iPhone visual screenshots still require a real device.


## FORM 24 — Professional grocery storefront and branded add-to-cart animation (2026-12-13)
- Added a fresh, light grocery storefront palette: forest green primary, soft sage surfaces, warm market accents, restrained borders/shadows and clearer product/section hierarchy. The refresh is delivered as a lightweight CSS layer on the homepage and public customer-facing pages; no external font, heavy image, blur or animation dependency was added.
- Refined the mobile storefront spacing, product cards, search/header, category/service panels, cart, checkout summary, focus states and footer while preserving existing page content and interaction targets.
- Reworked the existing BAZAR GHOR shopping tote into a branded green-and-gold grocery bag. On a valid Add to Cart action, the selected product travels to the centre-stage bag, the bag opens, the product enters it, the bag closes and travels to the actual cart icon; the cart count update remains the existing data flow.
- Fixed the low-power mobile animation bug: the shared motion controller previously hid the whole bag stage when it disabled optional page reveals on low-memory/CPU or data-saving devices. Reduced-motion preference still skips the animated sequence, but low-power mode no longer suppresses it.
- Corrected stale bag asset versions in the PWA shell and bumped its cache to v89. The public customer-page injection also provides the matching bag assets and professional theme stylesheet where a page does not already load them.
- Added regression coverage for palette contrast, customer-page injection, bag sequence/visibility, cart update order and current PWA assets. Updated existing cache-version assertions.
- No database migration, customer/order/stock/product-image mutation, payment configuration, COD/bKash/Nagad flow, API contract, environment variable or external paid service was changed.
- Automated CI, Render deployment and post-deploy smoke results will be recorded after merge. Real Android/iPhone screenshots and live browser visual inspection remain NOT TESTED in this environment.


## FORM 25 — Search accessibility, storefront polish and stronger production verification (2026-12-13)
- Added a keyboard-accessible product-search combobox with correct expanded/controls/active-descendant semantics, Arrow Up/Down selection, Enter to choose a suggestion, Escape to close, and visible selected-result styling. Suggestions remain sourced from the same public product catalogue; search and product data APIs are unchanged.
- Added a visible-on-focus “মূল কনটেন্টে যান” skip link, product-specific accessible names for detail/Add to Cart buttons, and polite cart item/total announcements.
- Removed a duplicate struck-through/saving-price row from product cards; the primary price, discount percentage and saving message remain visible once. Localized product stock labels in Bangla.
- Aligned browser theme color, PWA install background and PWA theme color with the current forest-green/sage storefront palette. Customer-facing category and account pages receive the same theme-color metadata through the existing HTML injection route.
- Versioned the updated professional grocery stylesheet and bumped PWA cache to v90 so returning PWA users refresh the corrected assets.
- Expanded the read-only production smoke checks to verify the current homepage release shell, grocery CSS, bag animation CSS/JS, PWA manifest colors and a customer category page's injected theme. The readiness loop waits for the current versioned homepage before checking release assets.
- Added Form 25 regression tests for accessible search keyboard handling, skip/cart announcements, product-card duplicate pricing, PWA brand colors and release cache alignment. Existing cache assertions were updated.
- No database migration, API contract, customer/order/stock/product image mutation, payment configuration, COD/bKash/Nagad checkout logic, secret, environment variable or external paid service was changed.
- CI, production smoke, Render deploy and post-deploy route/asset results will be recorded after merge. Real Android/iPhone and browser-rendered screenshots remain NOT TESTED in this environment.


## FORM 26 — Mobile-first branded cart packing animation repair (2026-12-13)
- Working branch: `fix/mobile-cart-bag-animation`, based on current production main commit `1cbafe7502e8475af02cdc3fd0f45b16ed328ece`.
- Repaired the mobile animation path so `prefers-reduced-motion` no longer silently skips the branded shopping bag. The same bag-open → product-enters → bag-closes → bag-flies-to-cart sequence remains visible with shorter, calmer timings for reduced-motion users.
- Made the cart destination lookup resilient across the shared mobile navigation, desktop navigation and legacy cart links. Expanded product-origin lookup for product cards and product-detail modals.
- Centered the animation against the visual viewport (including mobile browser viewport offsets), prevented stacked animation overlays on rapid taps, and strengthened the full-screen stage stacking/sizing for narrow screens and dynamic mobile viewport heights.
- Versioned the bag CSS/JS assets across the homepage, customer-page HTML injection, service-worker app shell and production smoke checks; bumped PWA cache to v91.
- Added regression tests for reduced-motion visibility, mobile viewport sizing, cart target fallbacks and release asset/cache alignment.
- Cart state, stock checks, cart totals, API/database behavior, orders, checkout, COD, bKash, Nagad, product images and production records are unchanged.
- Automated test/build/CI, live Render deployment, production smoke and real Android/iPhone visual verification are pending; no claim of device-level verification is made.


## FORM 27 — Correct five-item mobile navigation cascade (2026-12-14)
- Found a stylesheet cascade conflict: the homepage loaded the five-item responsive navigation CSS, then a higher-specificity legacy rule changed the mobile navigation to four columns. On narrow screens, the fifth destination (Account) could wrap or overflow.
- Corrected the later rule to five explicit columns and one grid row, column flow, a compact 58px bar plus device safe-area inset, and matching 66px page clearance. All five destinations and their existing links/actions remain unchanged.
- Versioned the updated stylesheet in the homepage and PWA app shell; bumped the app-shell cache to v92.
- Added a regression test for the actual final CSS cascade and a read-only production smoke check for the deployed mobile navigation stylesheet.
- No database, customer, product, stock, cart, order, API, payment configuration, COD/bKash/Nagad checkout logic or production records were changed.
- CI, Render deployment and post-deploy smoke results will be recorded after the PR checks finish. Real Android/iPhone screenshots remain NOT TESTED in this environment.
