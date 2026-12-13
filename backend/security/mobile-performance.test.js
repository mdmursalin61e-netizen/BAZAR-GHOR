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

test("storefront uses one five-item navigation DOM with a 768px responsive switch", () => {
    const html = read("index.html");
    const css = read("assets/css/responsive-nav.css");
    const script = read("assets/js/responsive-primary-nav.js");
    const nav = html.match(/<nav id="bghPrimaryNav"[\\s\\S]*?<\\/nav>/);
    assert.ok(nav, "homepage has one primary navigation");
    assert.equal((html.match(/id="bghPrimaryNav"/g) || []).length, 1);
    for (const key of ["home", "categories", "cart", "notifications", "account"]) {
        assert.equal((nav[0].match(new RegExp('data-bgh-nav="' + key + '"', "g")) || []).length, 1);
    }
    assert.ok(css.includes("grid-template-columns:repeat(5,minmax(0,1fr))"));
    assert.match(css, /max-width:768px/);
    assert.match(css, /min-height:calc\\(66px \\+ env\\(safe-area-inset-bottom\\)\\)/);
    assert.match(script, /createElementNS/);
    assert.match(script, /categories/);
    assert.match(script, /\\/api\\/customer\\/notifications\\/unread-count/);
    assert.match(script, /aria-current/);
    assert.match(script, /bazarGhorCart/);
    assert.match(html, /accountButton\\)accountButton\\.addEventListener/);
    assert.doesNotMatch(html, /id="mobileAccountBtn"/);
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

test("homepage motion is observer-based and disabled for reduced or constrained devices", () => {
    const html = read("index.html");
    const engine = read("assets/js/universal-3d-experience.js");
    const motion = read("assets/js/futuristic-motion-system.js");
    assert.doesNotMatch(html, /threejs-hero-scene\\.js|immersive-product-story\\.js|3d-product-zones\\.js/);
    assert.match(html, /futuristic-motion-system\\.js\\?v=20261213-form15-motion-1/);
    assert.match(html, /futuristic-motion-system\\.css\\?v=20261213-form15-motion-1/);
    assert.match(html, /form15-performance-polish\\.css/);
    assert.doesNotMatch(engine, /WebGLRenderer|requestAnimationFrame|createShader|addStage\\(\\)|function tilt\\(/);
    assert.match(engine, /function addLanguageToggle\\(/);
    for (const token of ["deviceMemory","hardwareConcurrency","saveData","effectiveType","prefers-reduced-motion","IntersectionObserver"]) assert.ok(motion.includes(token));
    assert.doesNotMatch(motion, /requestAnimationFrame|addEventListener\\(["']scroll|setInterval/);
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
    assert.match(worker, /bazar-ghor-pwa-v86-form15-visual-design/);
    assert.match(worker, /storefront-clean-home\.css\?v=20261211-clean-home-1/);
    assert.match(worker, /universal-3d-experience\.js\?v=20261211-language-only-1/);
    assert.match(worker, /form15-performance-polish\\.css/);\n    assert.match(worker, /futuristic-motion-system\\.js/);
    assert.match(worker, /\/pages\/forgot-password/);
    assert.match(worker, /\/pages\/password-reset/);
});


test("mobile voice assistant keeps the text question field visible and touch friendly", () => {
    const widget = read("assets/js/assistant-widget.js");
    const css = read("assets/css/assistant-widget.css");
    assert.match(widget, /id="bghAssistantTextInput"/);
    assert.match(widget, /id="bghAssistantTextSend"/);
    assert.match(css, /\.bgh-asst-input-row\s*\{\s*display:flex!important/);
    assert.match(css, /min-height:40px/);
    assert.match(css, /max-width:700px/);
});
