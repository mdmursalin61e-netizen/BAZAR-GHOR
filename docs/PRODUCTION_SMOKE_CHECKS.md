# BAZAR GHOR — Production smoke checks

This is a read-only production check. It does not sign in, create orders, change settings, write to Neon, upload files or touch customer data.

## Checks

- Render liveness endpoint: `/healthz`
- Storefront homepage: `/`
- Crawler files: `/robots.txt` and `/sitemap.xml`
- Public catalogue exports: `/feeds/google-products.xml` and `/feeds/facebook-products.csv`
- No-session access remains blocked/redirected for Super Admin pages `/pages/color-health.html` and `/pages/launch-checklist.html`
- One public product page listed in the sitemap, when the sitemap contains one

The script retries transient startup/5xx responses because the Render Free instance can be waking or deploying. The GitHub Actions workflow runs after relevant changes on `main`, on a six-hour schedule, and when manually dispatched.

## Run locally

```bash
npm run smoke:production
```

Override the target with `BASE_URL` only when deliberately testing another HTTPS deployment.

## Operational boundary

The production smoke check is not a browser visual test, Lighthouse run, payment sandbox, legal review, backup restore test or physical Android/iPhone test. It cannot configure Render service settings. The Render Dashboard Health Check Path still needs to be set to `/healthz` manually for service-level health checking; this repository already serves that route.

No API keys or secrets are used by this workflow.
