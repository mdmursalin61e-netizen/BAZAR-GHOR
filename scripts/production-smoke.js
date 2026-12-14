"use strict";

const DEFAULT_BASE_URL = "https://bazar-ghor.onrender.com";
const ADMIN_ONLY_PATHS = [
  "/pages/color-health.html",
  "/pages/launch-checklist.html"
];

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchText(baseUrl, pathname, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const attempts = options.attempts ?? 3;
  const retryDelayMs = options.retryDelayMs ?? 2000;
  const timeoutMs = options.timeoutMs ?? 20000;
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(new URL(pathname, baseUrl), {
        method: "GET",
        redirect: "manual",
        headers: { "user-agent": "BAZAR-GHOR-production-smoke/1.0" },
        signal: controller.signal
      });
      const body = await response.text();
      if (response.status >= 500 && attempt < attempts) {
        await sleep(retryDelayMs);
        continue;
      }
      return { response, body };
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await sleep(retryDelayMs);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("GET " + pathname + " failed: " + (lastError?.message || "server returned repeated 5xx responses"));
}

async function runProductionSmoke(baseUrl = DEFAULT_BASE_URL, options = {}) {
  const normalizedBase = new URL(baseUrl);
  if (normalizedBase.protocol !== "https:" && normalizedBase.hostname !== "localhost" && normalizedBase.hostname !== "127.0.0.1") {
    throw new Error("Production smoke checks require HTTPS outside localhost.");
  }
  const origin = normalizedBase.origin;
  const log = options.log === false ? () => {} : (options.log || console.log);
  const checks = [];
  const attempts = options.readinessAttempts ?? 30;
  const retryDelayMs = options.retryDelayMs ?? 10000;
  let health;
  let home;
  const groceryThemeHref = "/assets/css/bgh-professional-grocery-refresh.css?v=20261213-form25-a11y-1";
  const mobileNavCssHref = "/assets/css/storefront-interaction-polish.css?v=20261214-mobile-nav-grid-1";

  // Render free services can cold-start or redeploy. Wait for liveness and the current release shell, not just an old homepage still serving during rollout.
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      [health, home] = await Promise.all([
        fetchText(origin, "/healthz", { ...options, attempts: 1 }),
        fetchText(origin, "/", { ...options, attempts: 1 })
      ]);
      if (health.response.status === 200 && home.response.status === 200 && home.body.includes(groceryThemeHref) && home.body.includes(mobileNavCssHref)) break;
    } catch {
      // Retry below; no production state is changed by these GET requests.
    }
    if (attempt === attempts) {
      throw new Error("Production did not become ready: /healthz, homepage HTTP 200 and the current grocery theme version must all be available.");
    }
    await sleep(retryDelayMs);
  }

  function record(name) {
    checks.push(name);
    log("PASS " + name);
  }

  if (health.response.status !== 200) throw new Error("/healthz returned HTTP " + health.response.status);
  let healthJson;
  try { healthJson = JSON.parse(health.body); } catch { throw new Error("/healthz did not return valid JSON."); }
  if (healthJson.status !== "ok") throw new Error("/healthz payload status was not ok.");
  record("liveness /healthz");

  if (home.response.status !== 200 || !/BAZAR\s*GHOR|বাজার\s*ঘর/i.test(home.body)) {
    throw new Error("Homepage returned an unexpected response.");
  }
  record("storefront homepage");

  if (!home.body.includes(groceryThemeHref) || !home.body.includes(mobileNavCssHref) ||
      !home.body.includes("/assets/css/cart-bag-animation-v2.css?v=20261213-form26-mobile-1") ||
      !home.body.includes("/assets/js/cart-bag-animation.js?v=20261213-form26-mobile-1") ||
      !/role="combobox"/.test(home.body) ||
      !/class="bgh-skip-link"/.test(home.body)) {
    throw new Error("Homepage is missing the current accessible grocery theme, search combobox or bag animation assets.");
  }

  const [groceryTheme, bagCss, bagScript] = await Promise.all([
    fetchText(origin, groceryThemeHref, options),
    fetchText(origin, "/assets/css/cart-bag-animation-v2.css?v=20261213-form26-mobile-1", options),
    fetchText(origin, "/assets/js/cart-bag-animation.js?v=20261213-form26-mobile-1", options)
  ]);
  if (groceryTheme.response.status !== 200 || !groceryTheme.body.includes("--bgh-grocery-forest:#14532D")) {
    throw new Error("Professional grocery theme stylesheet is missing or stale.");
  }
  record("professional grocery theme asset");
  if (bagCss.response.status !== 200 || !bagCss.body.includes(".bgh-pack-stage") || !bagCss.body.includes(".bgh-pack-bag.is-opening")) {
    throw new Error("Branded bag animation stylesheet is missing or stale.");
  }
  if (bagScript.response.status !== 200 || !bagScript.body.includes("window.bazarShowPackingAnimation")) {
    throw new Error("Branded bag animation script is missing or stale.");
  }
  record("branded bag packing assets");

  const mobileNavCss = await fetchText(origin, mobileNavCssHref, options);
  if (mobileNavCss.response.status !== 200 ||
      !mobileNavCss.body.includes("grid-template-columns:repeat(5,minmax(0,1fr))") ||
      !mobileNavCss.body.includes("grid-template-rows:minmax(0,1fr)") ||
      !mobileNavCss.body.includes("grid-auto-flow:column") ||
      !mobileNavCss.body.includes("height:calc(58px + env(safe-area-inset-bottom))")) {
    throw new Error("The live mobile navigation CSS does not keep all five destinations in one compact row.");
  }
  record("five-column mobile navigation CSS");

  const manifest = await fetchText(origin, "/manifest.webmanifest", options);
  let manifestJson;
  try { manifestJson = JSON.parse(manifest.body); } catch { throw new Error("PWA manifest is not valid JSON."); }
  if (manifest.response.status !== 200 || manifestJson.theme_color !== "#14532D" || manifestJson.background_color !== "#F5F8F5") {
    throw new Error("PWA manifest colors do not match the grocery storefront theme.");
  }
  record("PWA grocery brand colors");

  const categoryPage = await fetchText(origin, "/pages/store-categories.html", options);
  if (categoryPage.response.status !== 200 ||
      !categoryPage.body.includes('<meta name="theme-color" content="#14532D">') ||
      !categoryPage.body.includes(groceryThemeHref)) {
    throw new Error("Customer category page is missing the injected grocery theme.");
  }
  record("customer category page theme injection");

  const robots = await fetchText(origin, "/robots.txt", options);
  if (robots.response.status !== 200 || !/User-agent:\s*\*/i.test(robots.body) || !/Sitemap:\s*https?:\/\//i.test(robots.body)) {
    throw new Error("/robots.txt is missing its crawler rules or sitemap reference.");
  }
  record("robots.txt");

  const sitemap = await fetchText(origin, "/sitemap.xml", options);
  if (sitemap.response.status !== 200 || !/<urlset\b/i.test(sitemap.body) || !/<loc>https?:\/\//i.test(sitemap.body)) {
    throw new Error("/sitemap.xml is not a valid sitemap response.");
  }
  record("sitemap.xml");

  const googleFeed = await fetchText(origin, "/feeds/google-products.xml", options);
  if (googleFeed.response.status !== 200 || !/xml|rss/i.test(googleFeed.response.headers.get("content-type") || "") || !/<(?:rss|feed)\b/i.test(googleFeed.body)) {
    throw new Error("Google product XML feed is unavailable or malformed (HTTP " + googleFeed.response.status + ").");
  }
  record("Google product XML feed");

  const facebookFeed = await fetchText(origin, "/feeds/facebook-products.csv", options);
  if (facebookFeed.response.status !== 200 || !/text\/csv/i.test(facebookFeed.response.headers.get("content-type") || "") || !facebookFeed.body.trim()) {
    throw new Error("Facebook product CSV feed is unavailable or empty (HTTP " + facebookFeed.response.status + ").");
  }
  record("Facebook product CSV feed");

  for (const pathname of ADMIN_ONLY_PATHS) {
    const result = await fetchText(origin, pathname, options);
    const location = result.response.headers.get("location") || "";
    if (![302, 401, 403].includes(result.response.status)) {
      throw new Error("Unauthenticated access to " + pathname + " returned HTTP " + result.response.status + ".");
    }
    if (result.response.status === 302 && !/admin|login/i.test(location)) {
      throw new Error(pathname + " redirected to an unexpected destination.");
    }
    record("unauthenticated Admin guard " + pathname);
  }

  const productMatch = sitemap.body.match(/<loc>https?:\/\/[^<]+\/product\/([A-Za-z0-9_-]+)<\/loc>/i);
  if (productMatch) {
    const productPath = "/product/" + encodeURIComponent(productMatch[1]);
    const product = await fetchText(origin, productPath, options);
    if (product.response.status !== 200 || !/BAZAR\s*GHOR|Product/i.test(product.body)) {
      throw new Error("A sitemap-listed public product page failed: " + productPath + " (HTTP " + product.response.status + ").");
    }
    record("sample public product page " + productPath);
  } else {
    record("product page check skipped (no public product URL in sitemap)");
  }

  log("Production smoke checks passed: " + checks.length);
  return { ok: true, baseUrl: origin, checks };
}

if (require.main === module) {
  runProductionSmoke(process.env.BASE_URL || DEFAULT_BASE_URL)
    .catch(error => {
      console.error("Production smoke checks failed:", error.message);
      process.exitCode = 1;
    });
}

module.exports = { ADMIN_ONLY_PATHS, fetchText, runProductionSmoke };
