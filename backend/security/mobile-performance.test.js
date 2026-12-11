"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), "utf8");
}

test("storefront loads bounded server-side product pages", () => {
    const html = read("index.html");
    const server = read("backend/server.js");
    assert.match(html, /api\("\/api\/products\/feed\?/);
    assert.match(html, /productPageSize=mobileLayout\?12:30/);
    const start = server.indexOf('app.get("/api/products/feed"');
    const end = server.indexOf('app.get("/api/products/rating-summary"', start);
    assert.ok(start >= 0 && end > start);
    const feed = server.slice(start, end);
    assert.match(feed, /LIMIT \$\{pageSize\}/);
    assert.match(feed, /OFFSET \$\{offset\}/);
    assert.match(feed, /hasMore:/);
    assert.match(feed, /ORDER BY/);
});

test("storefront feed returns a small gallery and approved-review ratings only", () => {
    const server = read("backend/server.js");
    const start = server.indexOf('app.get("/api/products/feed"');
    const end = server.indexOf('app.get("/api/products/rating-summary"', start);
    const feed = server.slice(start, end);
    assert.match(feed, /\.slice\(0, 2\)/);
    assert.match(feed, /WHERE status = 'approved'/);
    assert.doesNotMatch(feed, /model_3d_url|view_360_urls|normalizeProduct3DModelUrl/);
    const detailStart = server.indexOf('app.get("/api/products/:id"');
    const detailEnd = server.indexOf('app.get("/api/products/:id/links"', detailStart);
    assert.ok(detailStart >= 0 && detailEnd > detailStart);
    assert.doesNotMatch(server.slice(detailStart, detailEnd), /model_3d_url|view_360_urls/);
});

test("product area has loading, timeout, error and retry states", () => {
    const html = read("index.html");
    assert.match(html, /function setProductLoadingState\(/);
    assert.match(html, /new AbortController\(\)/);
    assert.match(html, /controller\.abort\(\),18000/);
    assert.match(html, /id="retryLoadProducts"/);
    assert.match(html, /id="retryLoadMoreProducts"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /product-skeleton/);
    assert.match(html, /product-load-error/);
});

test("search is debounced and rendering no longer filters the full in-memory catalogue", () => {
    const html = read("index.html");
    assert.match(html, /productSearchTimer=window\.setTimeout\(\(\)=>loadProducts\(1,false\),320\)/);
    const start = html.indexOf("function renderProducts(){");
    const end = html.indexOf("async function hydrateCartProducts()", start);
    assert.ok(start >= 0 && end > start);
    assert.doesNotMatch(html.slice(start, end), /allProducts\.filter\(/);
    assert.match(html, /loadProducts\(1,false\)/);
});

test("homepage has no repeating timers or wheel/touch/scroll listeners", () => {
    const html = read("index.html");
    assert.doesNotMatch(html, /addEventListener\(\s*["']scroll["']/);
    assert.doesNotMatch(html, /addEventListener\(\s*["']wheel["']/);
    assert.doesNotMatch(html, /addEventListener\(\s*["']touchmove["']/);
    assert.doesNotMatch(html, /setInterval\s*\(/);
    assert.doesNotMatch(html, /page-transitions\.js|page-transitions\.css/);
});

test("homepage retains one static banner followed directly by the product section", () => {
    const html = read("index.html");
    const hero = html.indexOf('id="marketHeroCarousel"');
    const products = html.indexOf('id="products"');
    const heroEnd = html.indexOf("</section>", hero);
    assert.ok(hero >= 0 && products > heroEnd);
    assert.equal((html.slice(hero, heroEnd).match(/data-hero-slide/g) || []).length, 1);
    assert.match(html, /bgh-static-hero-copy/);
    assert.match(html, /id="productList"/);
    assert.match(html, /id="productPagination"/);
    assert.doesNotMatch(html, /model-viewer|bazar360|model3DUrl|view_360_urls|model_3d_url/);
});

test("mobile bottom navigation has five destinations and a safe-area layout", () => {
    const html = read("index.html");
    const css = read("assets/css/storefront-clean-home.css");
    assert.match(html, /id="marketBottomNav"/);
    for (const id of ["bottomCategoryBtn", "bottomSearchBtn", "bottomCartCount", "bottomAccountBtn"]) {
        assert.ok(html.includes('id="' + id + '"'), "Missing mobile nav control: " + id);
    }
    assert.match(css, /#marketBottomNav\.bgh-main-bottom-nav[\s\S]*?position:fixed/);
    assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test("homepage suppresses blur, shadows, 3D and decorative motion", () => {
    const html = read("index.html");
    const css = read("assets/css/storefront-clean-home.css");
    assert.doesNotMatch(html, /model-viewer|loadBazarModelViewer|bazar360|futuristic-motion-system|page-transitions/);
    assert.match(html, /backdrop-filter:none!important/);
    assert.match(html, /box-shadow:none!important/);
    assert.match(html, /animation:none!important/);
    assert.match(css, /backdrop-filter:\s*none\s*!important/);
});

test("product images have reserved dimensions, lazy loading and small gallery URLs", () => {
    const html = read("index.html");
    const server = read("backend/server.js");
    assert.match(html, /width="320" height="320"/);
    assert.match(html, /loading=/);
    assert.match(html, /decoding="async"/);
    assert.match(server, /image_urls: gallery\.slice\(0, 2\)/);
});

test("public phone, address and hours remain owner-configurable with no invented defaults", () => {
    const server = read("backend/server.js");
    const settings = read("pages/settings.html");
    const html = read("index.html");
    assert.match(server, /"business_address"/);
    assert.match(server, /"business_hours"/);
    assert.match(settings, /id="whatsapp_number"/);
    assert.match(settings, /id="business_address"/);
    assert.match(settings, /id="business_hours"/);
    assert.match(settings, /business_address:\$\("business_address"\)\.value\.trim\(\)/);
    assert.match(html, /settings\.business_address/);
    assert.match(html, /settings\.business_hours/);
});

test("trust-policy pages are linked in the storefront footer and marked for review", () => {
    const html = read("index.html");
    for (const page of ["about.html", "return-refund-policy.html", "privacy-policy.html", "terms.html", "shipping-policy.html"]) {
        assert.ok(html.includes("/pages/" + page), "Missing footer link: " + page);
    }
    for (const page of ["pages/about.html", "pages/return-refund-policy.html", "pages/shipping-policy.html"]) {
        assert.match(read(page), /প্রাথমিক খসড়া/);
    }
});

test("PWA uses the new bounded mobile feed cache and excludes transition effects", () => {
    const worker = read("service-worker.js");
    assert.match(worker, /bazar-ghor-pwa-v64-mobile-feed/);
    assert.match(worker, /storefront-clean-home\.css\?v=20261212-mobile-batch-1/);
    assert.match(worker, /mobile-search-dock\.js\?v=20261212-mobile-batch-1/);
    assert.doesNotMatch(worker, /page-transitions|futuristic-motion-system|20261208-mobile-3d-fast-1/);
    assert.match(worker, /\/pages\/forgot-password/);
    assert.match(worker, /\/pages\/password-reset/);
});

test("checkout continues to accept the current COD, bKash and Nagad methods", () => {
    const html = read("index.html");
    assert.match(html, /\["cod","bkash","nagad"\]/);
    assert.match(html, /function submitOrder\(/);
});
