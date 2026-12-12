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

test("homepage and all page pipelines use current design and navigation cache keys", () => {
    const home = read("index.html");
    const worker = read("service-worker.js");
    const server = read("backend/server.js");
    assert.ok(home.includes("responsive-nav.css?v=20261213-form13-nav-2"));
    assert.ok(home.includes("responsive-primary-nav.js?v=20261213-form13-nav-2"));
    assert.ok(worker.includes("responsive-nav.css?v=20261213-form13-nav-2"));
    assert.ok(worker.includes("responsive-primary-nav.js?v=20261213-form13-nav-2"));
    assert.ok(server.includes("responsive-nav.css?v=20261213-form13-nav-2"));
    assert.ok(server.includes("responsive-primary-nav.js?v=20261213-form13-nav-2"));
    assert.ok(home.includes("brand-system.css?v=20261213-form13-theme-1"));
    assert.ok(home.includes("futuristic-motion-system.css?v=20261213-form13-motion-1"));
});

test("storefront uses one five-item navigation DOM with a 768px responsive switch", () => {
    const html = read("index.html");
    const css = read("assets/css/responsive-nav.css");
    const script = read("assets/js/responsive-primary-nav.js");
    const nav = html.match(/<nav id="bghPrimaryNav"[\s\S]*?<\/nav>/);
    assert.ok(nav, "homepage has one primary navigation");
    assert.equal((html.match(/id="bghPrimaryNav"/g) || []).length, 1);
    for (const key of ["home", "categories", "cart", "notifications", "account"]) {
        assert.equal((nav[0].match(new RegExp('data-bgh-nav="' + key + '"', "g")) || []).length, 1);
    }
    assert.ok(css.includes("grid-template-columns:repeat(5,minmax(0,1fr))"));
    assert.ok(css.includes(".market-primary-nav{display:none!important}"));
    assert.match(css, /max-width:768px/);
    assert.match(css, /min-height:calc\(66px \+ env\(safe-area-inset-bottom\)\)/);
    assert.ok(script.includes("/api/customer/notifications/unread-count"));
    assert.ok(script.includes("aria-current"));
    assert.ok(script.includes("bazarGhorCart"));
    assert.ok(script.includes("createElementNS"));
    assert.ok(script.includes("categories"));
    assert.match(html, /accountButton\)accountButton\.addEventListener/);
    assert.doesNotMatch(html, /id="mobileAccountBtn"/);
    assert.doesNotMatch(html, /<a class="nav-highlight" href="#home">/);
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

test("homepage campaign banner carousel rotates up to three slides with manual controls", () => {
    const html = read("index.html");
    const carousel = read("assets/js/home-hero-carousel.js");
    assert.match(html, /home-hero-carousel\.js/);
    assert.match(carousel, /AUTOPLAY_MS=5000/);
    assert.ok(carousel.includes("const active=data.banners.filter"));
    assert.ok(carousel.includes(".slice(0,3)"));
    assert.match(carousel, /setInterval/);
    assert.match(carousel, /pointerdown/);
    assert.match(carousel, /pointerup/);
    assert.doesNotMatch(html, /BAZAR_GHOR_HERO_CAROUSEL_SCRIPT_V4/);
});

test("homepage loads only the lightweight motion controller and no 3D rendering engine", () => {
    const html = read("index.html");
    const engine = read("assets/js/universal-3d-experience.js");
    const motion = read("assets/js/futuristic-motion-system.js");
    assert.doesNotMatch(html, /threejs-hero-scene\.js|immersive-product-story\.js|3d-product-zones\.js/);
    assert.doesNotMatch(html, /hero-3d-banners\.css|hero-3d-characters\.css|threejs-hero-scene\.css|immersive-product-story\.css/);
    assert.match(html, /futuristic-motion-system\.js\?v=20261213-form13-motion-1/);
    assert.match(html, /futuristic-motion-system\.css\?v=20261213-form13-motion-1/);
    assert.doesNotMatch(engine, /WebGLRenderer|requestAnimationFrame|createShader|addStage\(\)|function tilt\(/);
    assert.match(engine, /function addLanguageToggle\(/);
    assert.match(motion, /deviceMemory/);
    assert.match(motion, /hardwareConcurrency/);
    assert.match(motion, /saveData/);
    assert.match(motion, /effectiveType/);
    assert.match(motion, /prefers-reduced-motion/);
    assert.match(motion, /IntersectionObserver/);
    assert.doesNotMatch(motion, /requestAnimationFrame|addEventListener\(["']scroll|setInterval/);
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

test("PWA refreshes the clean-home app shell and new Form 13 design assets", () => {
    const worker = read("service-worker.js");
    assert.match(worker, /bazar-ghor-pwa-v84-form13-five-nav/);
    assert.match(worker, /storefront-clean-home\.css\?v=20261211-clean-home-1/);
    assert.match(worker, /universal-3d-experience\.js\?v=20261213-form13-lite-1/);
    assert.match(worker, /brand-system\.css\?v=20261213-form13-theme-1/);
    assert.match(worker, /futuristic-motion-system\.js\?v=20261213-form13-motion-1/);
    assert.match(worker, /cart-bag-animation-v2\.css\?v=20261213-form13-cart-motion-1/);
    assert.doesNotMatch(worker, /20261208-mobile-3d-fast-1|20261212-form11-fonts-1/);
    assert.match(worker, /\/pages\/forgot-password/);
    assert.match(worker, /\/pages\/password-reset/);
});
