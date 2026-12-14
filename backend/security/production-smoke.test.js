"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { runProductionSmoke } = require("../../scripts/production-smoke");

function startFixture() {
  const server = http.createServer((req, res) => {
    const headers = { "cache-control": "no-store" };
    if (req.url === "/healthz") {
      res.writeHead(200, { ...headers, "content-type": "application/json" });
      return res.end(JSON.stringify({ status: "ok" }));
    }
    if (req.url === "/") {
      res.writeHead(200, { ...headers, "content-type": "text/html" });
      return res.end('<html><title>BAZAR GHOR</title><h1>বাজার ঘর</h1><link rel="stylesheet" href="/assets/css/bgh-professional-grocery-refresh.css?v=20261213-form25-a11y-1"><link rel="stylesheet" href="/assets/css/storefront-interaction-polish.css?v=20261214-mobile-nav-grid-1"><link rel="stylesheet" href="/assets/css/cart-bag-animation-v2.css?v=20261213-form26-mobile-1"><script src="/assets/js/cart-bag-animation.js?v=20261213-form26-mobile-1"></script><input role="combobox"><a class="bgh-skip-link" href="#products">মূল কনটেন্টে যান</a></html>');
    }
    if (req.url.startsWith("/assets/css/storefront-interaction-polish.css")) {
      res.writeHead(200, { ...headers, "content-type": "text/css" });
      return res.end("grid-template-columns:repeat(5,minmax(0,1fr))!important;grid-template-rows:minmax(0,1fr)!important;grid-auto-flow:column!important;height:calc(58px + env(safe-area-inset-bottom))!important;");
    }
    if (req.url.startsWith("/assets/css/bgh-professional-grocery-refresh.css")) {
      res.writeHead(200, { ...headers, "content-type": "text/css" });
      return res.end("--bgh-grocery-forest:#14532D;");
    }
    if (req.url.startsWith("/assets/css/cart-bag-animation-v2.css")) {
      res.writeHead(200, { ...headers, "content-type": "text/css" });
      return res.end(".bgh-pack-stage{display:block}.bgh-pack-bag.is-opening{opacity:1}");
    }
    if (req.url.startsWith("/assets/js/cart-bag-animation.js")) {
      res.writeHead(200, { ...headers, "content-type": "application/javascript" });
      return res.end("window.bazarShowPackingAnimation=function(){};");
    }
    if (req.url === "/manifest.webmanifest") {
      res.writeHead(200, { ...headers, "content-type": "application/manifest+json" });
      return res.end(JSON.stringify({ theme_color: "#14532D", background_color: "#F5F8F5" }));
    }
    if (req.url === "/pages/store-categories.html") {
      res.writeHead(200, { ...headers, "content-type": "text/html" });
      return res.end('<html><head><meta name="theme-color" content="#14532D"><link rel="stylesheet" href="/assets/css/bgh-professional-grocery-refresh.css?v=20261213-form25-a11y-1"></head><body>Categories</body></html>');
    }
    if (req.url === "/robots.txt") {
      res.writeHead(200, { ...headers, "content-type": "text/plain" });
      return res.end("User-agent: *\nAllow: /\nSitemap: https://bazar-ghor.onrender.com/sitemap.xml\n");
    }
    if (req.url === "/sitemap.xml") {
      res.writeHead(200, { ...headers, "content-type": "application/xml" });
      return res.end('<?xml version="1.0"?><urlset><url><loc>https://bazar-ghor.onrender.com/</loc></url><url><loc>https://bazar-ghor.onrender.com/product/123</loc></url></urlset>');
    }
    if (req.url === "/feeds/google-products.xml") {
      res.writeHead(200, { ...headers, "content-type": "application/rss+xml" });
      return res.end("<rss><channel></channel></rss>");
    }
    if (req.url === "/feeds/facebook-products.csv") {
      res.writeHead(200, { ...headers, "content-type": "text/csv; charset=utf-8" });
      return res.end("id,title,availability\n123,Test,in stock\n");
    }
    if (req.url === "/pages/color-health.html" || req.url === "/pages/launch-checklist.html") {
      res.writeHead(302, { ...headers, location: "/pages/admin.html" });
      return res.end();
    }
    if (req.url === "/product/123") {
      res.writeHead(200, { ...headers, "content-type": "text/html" });
      return res.end("<html><title>BAZAR GHOR Product</title></html>");
    }
    res.writeHead(404, headers);
    res.end("Not found");
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    resolve({ server, baseUrl: "http://127.0.0.1:" + address.port });
  }));
}

test("production smoke suite verifies public pages, feeds, sitemap and Admin guards", async t => {
  const fixture = await startFixture();
  t.after(() => new Promise(resolve => fixture.server.close(resolve)));
  const result = await runProductionSmoke(fixture.baseUrl, {
    log: false,
    readinessAttempts: 1,
    attempts: 1,
    retryDelayMs: 1,
    timeoutMs: 1000
  });
  assert.equal(result.ok, true);
  assert.ok(result.checks.includes("liveness /healthz"));
  assert.ok(result.checks.includes("professional grocery theme asset"));
  assert.ok(result.checks.includes("branded bag packing assets"));
  assert.ok(result.checks.includes("five-column mobile navigation CSS"));
  assert.ok(result.checks.includes("PWA grocery brand colors"));
  assert.ok(result.checks.includes("customer category page theme injection"));
  assert.ok(result.checks.includes("Google product XML feed"));
  assert.ok(result.checks.some(name => name.includes("Admin guard")));
  assert.ok(result.checks.some(name => name.includes("sample public product page")));
});

test("production smoke suite refuses insecure non-local production URLs", async () => {
  await assert.rejects(
    () => runProductionSmoke("http://example.com", { log: false }),
    /require HTTPS/
  );
});
