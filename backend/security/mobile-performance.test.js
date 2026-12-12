"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), "utf8");
}

test("mobile stylesheet disables decorative GPU-heavy effects", () => {
    const css = read("assets/css/mobile-performance.css");
    assert.match(css, /max-width:\s*760px/);
    assert.match(css, /animation:\s*none\s*!important/);
    assert.match(css, /backdrop-filter:\s*none\s*!important/);
    assert.match(css, /\.bgh-immersive-showcase[\s\S]*?display:\s*none\s*!important/);
});

test("clean storefront removes the fixed bottom app navigation and lower promise strip", () => {
    const html = read("index.html");
    const css = read("assets/css/storefront-clean-home.css");
    assert.doesNotMatch(html, /<nav class="mobile-nav market-bottom-nav"/);
    assert.doesNotMatch(html, /<div class="promise-bar"/);
    assert.doesNotMatch(html, /id="bghProductMobileNav"/);
    assert.match(css, /\.market-bottom-nav[\s\S]*?display:\s*none\s*!important/);
    assert.match(css, /\.promise-bar[\s\S]*?display:\s*none\s*!important/);
});

test("mobile appbar keeps account and cart at the top and has a compact language switch", () => {
    const html = read("index.html");
    const css = read("assets/css/storefront-clean-home.css");
    assert.match(html, /id="accountBtn"/);
    assert.match(html, /class="cart-link market-cart"/);
    assert.match(css, /\.market-header #accountBtn[\s\S]*?display:\s*flex\s*!important/);
    assert.match(css, /\.market-header \.market-cart[\s\S]*?display:\s*flex\s*!important/);
    assert.match(css, /\.market-actions \.bgh-language-toggle/);
    assert.match(html, /const mobileAccountButton=\$\("mobileAccountBtn"\);\s*if\(mobileAccountButton\)/);
});

test("homepage has one static top banner and products immediately after it", () => {
    const html = read("index.html");
    const hero = html.indexOf('id="marketHeroCarousel"');
    const products = html.indexOf('id="products"');
    const heroEnd = html.indexOf("</section>", hero);
    assert.ok(hero >= 0 && products > heroEnd);
    assert.equal((html.slice(hero, heroEnd).match(/data-hero-slide/g) || []).length, 1);
    assert.match(html, /bgh-static-hero-copy/);
    assert.match(html, /bgh-static-hero-art/);
    assert.doesNotMatch(html, /data-hero-prev|data-hero-next|<div class="hero-carousel-dots"/);
    assert.match(html, /id="productList"/);
    assert.match(html, /id="productPagination"/);
});

test("admin campaign banner loader displays only the first configured image without carousel timers", () => {
    const html = read("index.html");
    const start = html.indexOf('<script id="BAZAR_GHOR_HERO_CAROUSEL_SCRIPT_V4">');
    const end = html.indexOf("</script>", start);
    const loader = html.slice(start, end);
    assert.match(loader, /createCustomSlide\(banners\[0\],0\)/);
    assert.doesNotMatch(loader, /banners\.forEach/);
    assert.doesNotMatch(loader, /setInterval|requestAnimationFrame|data-hero-prev|data-hero-next|initializeCarousel/);
});

test("decorative 3D and scroll-motion engines are not loaded by the homepage", () => {
    const html = read("index.html");
    const engine = read("assets/js/universal-3d-experience.js");
    assert.doesNotMatch(html, /threejs-hero-scene\.js|immersive-product-story\.js|3d-product-zones\.js/);
    assert.doesNotMatch(html, /hero-3d-banners\.css|hero-3d-characters\.css|threejs-hero-scene\.css|immersive-product-story\.css/);
    assert.doesNotMatch(html, /futuristic-motion-system\.js|futuristic-motion-system\.css/);
    assert.doesNotMatch(engine, /WebGLRenderer|requestAnimationFrame|createShader|addStage\(\)|function tilt\(/);
    assert.match(engine, /function addLanguageToggle\(/);
});

test("product catalogue stays paginated with skeleton and retry", () => {
    const html = read("index.html");
    assert.match(html, /pageSize=mobileLayout\?12:30/);
    assert.match(html, /pageItems\.map\(/);
    assert.match(html, /id="retryLoadProducts"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /width="320" height="320"/);
    assert.match(html, /loading=/);
});

test("home product and flash sale categories remain connected to real catalog data", () => {
    const html = read("index.html");
    const products = html.indexOf('id="products"');
    const flash = html.indexOf('id="flash-sale"');
    const categories = html.indexOf('id="home-categories"');
    assert.ok(products >= 0 && flash > products && categories > flash);
    assert.match(html, /id="homeCategoryGrid"/);
    assert.match(html, /renderHomeCategoryDirectory\(allProducts\)/);
});

test("PWA refreshes the clean-home app shell and removes stale motion assets", () => {
    const worker = read("service-worker.js");
    assert.match(worker, /bazar-ghor-pwa-v64-motion-lite/);
    assert.match(worker, /storefront-clean-home\.css\?v=20261211-clean-home-1/);
    assert.match(worker, /motion-lite\.css\?v=20261212-motion-lite-1/);
    assert.match(worker, /motion-lite\.js\?v=20261212-motion-lite-1/);
    assert.match(worker, /universal-3d-experience\.js\?v=20261211-language-only-1/);
    assert.doesNotMatch(worker, /20261208-mobile-3d-fast-1|futuristic-motion-system/);
    assert.match(worker, /\/pages\/forgot-password/);
    assert.match(worker, /\/pages\/password-reset/);
});
