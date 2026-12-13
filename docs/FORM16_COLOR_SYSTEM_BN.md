# FORM 16 — Advanced Color System, Grading and Readability

## Scope and audit boundary
This is the color-system change added to the existing Form 15 implementation branch / PR #77. It adds semantic shared tokens, a canonical contrast registry, a build-time checker, order-status pairs, gradient-stop checks and a Super Admin-only Color Health preview page.

The source color census in `scripts/check-color-contrast.js` walks application source files under the repository's assets, pages and backend folders and reports file count, distinct hex values and occurrences. The checker enforces every pair explicitly registered in `assets/data/color-contrast-pairs.json`, every registered gradient stop, and the three text/surface roles in each seasonal preview. It also rejects raw color literals in the Form 16 component-rule section.

**Important limit:** a static source scan cannot fully compute every inherited CSS cascade, image pixel, remote widget, dynamically created inline style, email-client rendering or chart canvas. The registered pairs can be marked PASS only; complete rendered browser contrast across every page is NOT TESTED until real browser screenshots and computed-style checks are performed. Do not read the registry PASS as a claim that all legacy rules have been exhaustively fixed.

## Representative before / after findings
| Location / state | Before text / background | Before contrast | After text / background | After contrast |
|---|---|---:|---|---:|
| Muted copy | `#718096 / #FFFFFF` | 4.02:1 FAIL | `#4B5563 / #FFFFFF` | 7.56:1 PASS |
| Old price | `#8B97A8 / #FFFFFF` | 2.96:1 FAIL | `#4B5563 / #FFFFFF` | 7.56:1 PASS |
| Placeholder | `#9CA3AF / #FFFFFF` | 2.54:1 FAIL | `#6B7280 / #FFFFFF` | 4.83:1 PASS |
| Primary CTA | `#FFFFFF / #F36F21` | 2.95:1 FAIL | `#FFFFFF / #B83B17` | 5.71:1 PASS |
| Price | `#E85F1B / #FFFFFF` | 3.45:1 FAIL | `#9C3414 / #FFFFFF` | 7.20:1 PASS |
| Warning badge | `#9A6B00 / #FFF4D9` | 4.29:1 FAIL | `#713F12 / #FEF3C7` | 7.79:1 PASS |
| Body copy | — | — | `#374151 / #F8FAFC` | 9.85:1 PASS |
| Heading | — | — | `#111827 / #FFFFFF` | 17.74:1 PASS |
| Focus ring | — | — | `#0F4C4A / #FFFFFF` | 9.75:1 PASS |
| White on teal gradient stops | — | — | `#FFFFFF / #0F4C4A → #073B39` | every stop PASS |
| White on CTA gradient stops | — | — | `#FFFFFF / #B83B17 → #982E12` | every stop PASS |

Older failing values above are representative examples recorded by the earlier Form 9 audit, not a byte-for-byte inventory of every historical declaration. The new Color Health table is generated from the canonical contrast registry.

## Semantic palette
- Brand surfaces: deep teal `#0F4C4A`, hover teal `#0B3937`, deep gradient stop `#073B39`.
- Main action: dark rust `#B83B17`, hover `#982E12`; white text on both is AA compliant. Brighter brand orange `#F36F21` is paired with dark text `#2B1708`; do not use white text on that orange.
- Neutral surfaces: `#FFFFFF`, `#F1F5F9`, page `#F8FAFC`; heading `#111827`, body `#374151`, muted `#4B5563`, placeholder `#6B7280`.
- Success, warning, error and info use solid, soft-background and dark-text tokens.
- Order states use pending amber, confirmed blue, packed indigo, shipped purple, out-for-delivery teal, delivered green, cancelled gray, returned orange and refunded rose. Each style keeps a visible text label and icon treatment.

## Safe pair rules
- `text-primary`, `text-secondary`, `text-muted` and `text-placeholder` are intended for the light surface family.
- `text-on-brand` is for the dark teal brand gradient.
- `text-on-action` is for dark rust CTA backgrounds.
- `text-on-orange` is for bright orange highlight surfaces.
- Do not mix text/background tokens from different status families.
- Keep visible keyboard focus, and ensure required/error states include a text label, not color alone.

## Admin preview and banner safety
Admin → Color Health is protected by the existing server-side Admin-page guard and exposed only to Super Admin. It displays the registered contrast table and a live foreground/background preview. Save stores a browser-local preview draft only; this change does not add a persistent theme-publish endpoint.

Banner Editor currently uploads image files and does not provide separate overlay text/color controls. Text baked into a banner image is not reliably measurable as semantic DOM text. A required Desktop/Mobile preview readability acknowledgement was added before upload. This is a human review gate, not an automatic image contrast measurement.

## QA state
- Thresholds: 4.5:1 normal text; 3:1 focus / non-text UI.
- PASS on commit `5a7c9aa2a0f2572a6781fec218aa410051bfe5ff`: 115/115 automated tests; 35/35 registered contrast pairs; 7/7 gradient stops; 15/15 seasonal preview pairs; static validation and production build passed; homepage/CSS/JS/gzip performance budgets passed.
- Full rendered page screenshots and computed contrast for home, category, search, product, cart, checkout, My Account, tracking, seller, Admin, assistant, emails and print: NOT TESTED.
- Full-app viewport sweep at 360, 390, 768, 1366 and 1920: NOT TESTED.
- Grayscale, color-blind simulation, Android/iPhone, keyboard/screen reader and Lighthouse/mobile profiling: NOT TESTED.
- No database migration, production data, product/order/customer records, uploaded images, payment settings or COD/bKash/Nagad handlers changed.

## Deploy and rollback
PR #77 was merged after all GitHub Actions workflows passed. Render confirmed the exact merge commit `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993` deployed as `dep-dcf7ehuk1f9s73ahvt30`, status `live`, on 2026-12-13 at 10:46:54 UTC. The Render service remains configured to deploy commits from `main`. A manual public-browser smoke test and Admin login check still need to be completed on a real browser/device.

Rollback: revert merge commit `f6d074f78ad015e04b4bafe4bd9b30bda7ff5993`, or redeploy the previous known-good Render deploy `dep-dcf5fq7lk1mc73aaid8g` (commit `4c2f779f41102e5c948e674386ac4900d24cbce4`). A Dashboard rollback may disable auto-deploy; inspect and deliberately re-enable it after the issue is resolved. No schema migration or persistent-store write path is part of this patch; clear the local preview using browser site data if required.
