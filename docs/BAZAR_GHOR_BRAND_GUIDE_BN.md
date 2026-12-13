# বাজার ঘর — Brand Guide

## Brand identity
- Product name: **বাজার ঘর (BAZAR GHOR)**.
- Keep the existing official app icon and storefront logo file; do not redraw or replace it without owner approval.
- Shape language: compact shopping/bag motif, rounded 8–16px corners, clear outlines, simple SVG line icons.
- Voice: সহজ, উষ্ণ, বিশ্বাসযোগ্য বাংলা; button label হবে ছোট এবং কাজ-ভিত্তিক।

## Current design tokens
| Token | Value | Use |
|---|---|---|
| Primary teal | `#0F4C4A` | Navigation, key brand surfaces |
| Action rust | `#B83B17` | Primary action buttons |
| Brand orange | `#F36F21` | Existing marketplace highlight |
| Heading ink | `#111827` | Headings and body text |
| Body text | `#374151` | Main readable copy |
| Page surface | `#F8FAFC` | Main background |
| Border | `#D1D5DB` | Card and control boundaries |
| Success | `#166534` on `#DCFCE7` | Success state |
| Warning | `#854D0E` on `#FEF3C7` | Warning state |
| Error | `#991B1B` on `#FEE2E2` | Error state |
| Info | `#1E40AF` on `#DBEAFE` | Information state |

These are the current repository theme tokens, not a fresh pixel-sampling result from the logo artwork. Official logo and installed-app icons remain unchanged.

## Typography
- Bangla-first stack: Hind Siliguri → Nirmala UI → Segoe UI → Arial.
- Latin stack: Inter → Segoe UI → Arial.
- Remote Google Fonts loads are removed. Self-hosted/subset WOFF2 and preload remain pending; installed system fonts provide the fallback.

## Layout
- Spacing scale: 4, 8, 12, 16, 20, 24, 32px.
- Radius scale: 8, 12, 16px, and pill.
- Mobile body text target: 15px; inputs 16px; touch controls target at least 44px.
- Avoid blur, heavy shadows, 3D, particles, canvas loops and perpetual animation.
- Any decorative motion is one-time transform/opacity only and disabled for reduced-motion, Save-Data, low-memory/low-CPU and slow-network devices.

## Adding banners
Use Admin → Banner Editor. Keep existing uploaded originals. The current admin banner workflow is unchanged; image resizing, automatic WebP/AVIF srcset, blur warnings and template scheduling are future work.

## Seasonal themes
No live seasonal theme editor currently exists. Do not edit theme colors directly in production CSS for Eid/Ramadan/Pohela Boishakh; next phase should introduce contrast-checked presets, preview, explicit publish and one-click revert.

## Limits and validation
Automated contrast tests cover selected text/background pairs only, not every component on every page. Build budgets cover source payload size only; they are not Lighthouse results. Real browser, Safari, phone, screen-reader and throttled-device QA remain required.
