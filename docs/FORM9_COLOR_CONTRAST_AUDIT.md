# FORM 9 — Mobile Navigation & Readable Color System

## Source review and implementation
- Base: \`main\` commit \`b635cb946e36d5e62857116daa2d2f04d5dc4bb4\`.
- Inspected the actual brand SVG: orange roof + blue basket. The UI retains the logo identity while using deep teal and dark orange for readable controls.
- One \`#bghPrimaryNav\` node has four destinations: Home, Notifications, Cart, Account. It is in the desktop header above 768px and fixed as a four-column bottom bar at 768px and below.
- The customer page middleware uses the same responsive navigation JS/CSS. The unread badge uses the authenticated \`/api/customer/notifications/unread-count\` endpoint.
- Header duplicate Account/Notifications/Cart actions and the mobile Account clone handler were removed. Home was removed from the separate desktop browse-navigation row.
- One shared theme is included by storefront, customer, seller and Admin styles. Mobile baseline: 14px content and 16px form inputs; nav labels 12–13px.
- No database changes, records/images/uploads, or payment/checkout handlers were changed.

## WCAG contrast audit (relative luminance, sRGB)
After ratios are all at least 4.5:1 for normal text. These are representative token pairs, not a claim that every inherited inline style or dynamic state has been tested in a rendered browser.

| Text/component | Before ratio | Before text / surface | After ratio | After text / surface |
|---|---:|---|---:|---|
| Muted storefront copy | 4.02:1 | \`#718096 / #FFFFFF\` | 7.56:1 | \`#4B5563 / #FFFFFF\` |
| Old-price grey | 2.96:1 | \`#8B97A8 / #FFFFFF\` | 7.56:1 | \`#4B5563 / #FFFFFF\` |
| Placeholder text | 2.54:1 | \`#9CA3AF / #FFFFFF\` | 4.83:1 | \`#6B7280 / #FFFFFF\` |
| White on orange CTA | 2.95:1 | \`#FFFFFF / #F36F21\` | 5.71:1 | \`#FFFFFF / #B83B17\` |
| Orange price copy | 3.45:1 | \`#E85F1B / #FFFFFF\` | 7.20:1 | \`#9C3414 / #FFFFFF\` |
| Gold warning badge | 4.29:1 | \`#9A6B00 / #FFF4D9\` | 6.15:1 | \`#854D0E / #FEF3C7\` |
| Body copy | — | — | 9.85:1 | \`#374151 / #F8FAFC\` |
| Main heading | — | — | 17.74:1 | \`#111827 / #FFFFFF\` |
| Success badge | — | — | 6.49:1 | \`#166534 / #DCFCE7\` |
| Error badge | — | — | 6.80:1 | \`#991B1B / #FEE2E2\` |
| Info badge | — | — | 7.15:1 | \`#1E40AF / #DBEAFE\` |
| Primary teal with white | — | — | 9.75:1 | \`#FFFFFF / #0F4C4A\` |

The old brown header/link pair \`#9F4D1C\` on \`#FFF4E9\` measured 5.45:1, already compliant.

## Automated verification
- Node tests include a WCAG contrast calculator and assert representative token pairs, mobile typography baseline, responsive breakpoints, four nav destinations, API badge wiring and shared theme inclusion.
- Existing navigation regression tests are updated for the one-node responsive nav.
- PWA cache increments to v64 and precaches the new CSS/JS assets.

## Manual QA status
- NOT TESTED: browser screenshots for home, product page, Cart, My Account, Admin dashboard and mobile navigation.
- NOT TESTED: real viewport sweeps at 360, 390, 768, 1366 and 1920; clipping/horizontal scroll; active/unread badges in authenticated browser sessions.
- NOT TESTED: complete computed contrast across every CSS cascade, banner-gradient pixel and dynamic Admin/seller state. Contrast table is token-level only.
- Keep PR unmerged until manual screenshots, five viewport widths, no-clipping check and full rendered contrast audit pass.

## Deploy / rollback
1. Merge only after manual visual QA.
2. Render auto-deploys from \`main\`; verify all five target widths and PWA cache v64.
3. Roll back by reverting the merge commit or redeploying previous stable main commit \`b635cb9\`. This patch has no migrations or persistent-data mutations.


## Additional component-level Chromium verification
The branch's actual \`responsive-nav.css\`, \`brand-system.css\`, and \`responsive-primary-nav.js\` were rendered in a locally isolated fixture with Chromium. The fixture includes the actual four-item nav markup/header layout; it is not the full production application.
- PASS at 360, 390, 768, 1366 and 1920 CSS pixel viewport widths: exactly four nav items, all item bounding boxes inside the viewport, no horizontal overflow in the fixture, fixed bottom nav at <=768px, and header nav above 768px.
- PASS: mobile browse/category row hidden; desktop category row remains visible.
- PASS: sample Cart count and API-stub unread count both render; a same-tab auth-change event refreshes the unread badge on login and hides it on logout.
- PASS in customer-header fixtures at 390px and 1366px: Cart duplicate Home, Account duplicate “back to shopping”, and Notifications “My Account” back link are hidden; Cart/Notifications brand logo is preserved; Cart secondary header links are hidden at mobile.
- NOT TESTED: the entire live Home/Product/Cart/My Account/Admin page with production CSS/data, real authentication and live notification API; actual physical-device screenshots; all cascade-level contrast pairs. Do not treat fixture screenshots as screenshots of the live application.
- The linked Render service reports PR preview generation disabled, so no authenticated PR preview route was available. No preview service was created and production branch configuration was not altered.
