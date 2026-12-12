# FORM 8 — Light Micro-Animations Audit

Date: 2026-12-12  
Base: deployed `main` at `b635cb946e36d5e62857116daa2d2f04d5dc4bb4`  
Branch: `feature/light-micro-animations-form8`

## Implemented
- Added shared `assets/css/motion-lite.css` and `assets/js/motion-lite.js`.
- New effects use finite 220–520 ms transform/opacity keyframes only. No blur, backdrop filters, particles, canvas or infinite loops.
- Guards cover reduced-motion, Save-Data, device memory at/below 4 GB, CPU cores at/below 4, a finite initial five-frame cadence sample, repeated Long Tasks, page visibility and active/recent scrolling.
- Homepage cart flight runs only after existing cart state has been saved. It requires visible source image and cart target; otherwise flight is skipped. Existing View Cart toast appears without blocking cart state.
- Wishlist and quantity feedback run after successful local state updates. Order success panel and Track Order link appear only after the existing `/api/orders` response succeeds.
- Admin new-order toast compares order IDs from successive successful active-order API refreshes.
- PWA v64 precaches both new assets. Source-contract regression tests were added.

## Not fabricated
- No confirmed voucher-apply event or live notification-arrival source was found; no voucher animation or bell shake was invented.
- Admin Orders currently uses status selects rather than a status badge; no separate badge workflow was invented.
- Existing drawer/modal/page transitions remain unchanged.

## Safety
- No database writes/migrations, schema changes, destructive data operations, product image deletion, secrets or new dependencies.
- Existing cart persistence, server order creation, COD, bKash and Nagad payment logic remain unchanged.
- Animation helper is optional and defensive.

## Verification

| Area | Status | Notes |
|---|---|---|
| Shared motion timings | PASS (source) | 220–520 ms tokens; homepage product skeletons receive a one-shot opacity-only fade. |
| Transform/opacity-only effects | PASS (source) | New keyframes and WAAPI animate only transform/opacity. |
| Reduced-motion / Save-Data | PASS (source) | Explicit opt-out and Save-Data guards. |
| Low-end / slow-frame / scroll | PASS (source) | Memory/core thresholds, finite frame sample, Long Task proxy and scroll guard. |
| Cart action independence | PASS (source) | Motion called after save/render; failures are caught. |
| Confirmed order success panel | PASS (source) | Appears only after order API success. |
| Admin new-order toast | PASS (source) | Compares returned active-order IDs. |
| GitHub Actions | PASS | Exact head `e244e73`: all three workflows completed successfully (runs 48924239209, 48924239232 and 48924239237). |
| Widths 360/390/768/1366/1920 | NOT TESTED | Requires browser preview. |
| Throttled mobile before/after | NOT TESTED | No device/browser profiler available. |
| COD/bKash/Nagad/device regression | NOT TESTED | Manual end-to-end QA required. |

## Before/after performance
No reliable FPS, scroll latency, tap latency, Long Task, LCP or INP traces were captured on a throttled mobile profile. No numeric performance improvement is claimed. CI does not measure physical phone smoothness.

## Deploy and rollback
1. Merge only after manual browser/device performance and order/payment regression.
2. Confirm Render main deployment is `live` and client activates `bazar-ghor-pwa-v64-motion-lite`.
3. Roll back by reverting the merge commit or redeploying the previous known-good `main` commit. No DB restore is needed.
