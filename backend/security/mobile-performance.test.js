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
    assert.match(css, /#marketHeroCarousel[\s\S]*?\.hero-arrow-controls[\s\S]*?display:\s*none\s*!important/);
});

test("home catalog mounts a bounded product page and offers retry", () => {
    const html = read("index.html");
    assert.match(html, /id="productPagination"/);
    assert.match(html, /pageSize=mobileLayout\?12:30/);
    assert.match(html, /pageItems\.map\(/);
    assert.match(html, /id="retryLoadProducts"/);
    assert.match(html, /aria-busy="true"/);
});

test("decorative WebGL scenes are desktop-only", () => {
    const html = read("index.html");
    const hero = read("assets/js/threejs-hero-scene.js");
    const immersive = read("assets/js/immersive-product-story.js");
    assert.match(html, /const desktop3D=window\.matchMedia/);
    assert.doesNotMatch(html, /<script src="\/assets\/js\/threejs-hero-scene\.js/);
    assert.doesNotMatch(html, /<script src="\/assets\/js\/immersive-product-story\.js/);
    assert.match(hero, /if\(mobile\)return/);
    assert.match(immersive, /if\(mobile\)return/);
});

test("PWA refreshes mobile assets and does not cache reset pages", () => {
    const worker = read("service-worker.js");
    assert.match(worker, /bazar-ghor-pwa-v62-mobile-lite/);
    assert.match(worker, /mobile-performance\.css\?v=20261211-mobile-lite-1/);
    assert.match(worker, /\/pages\/forgot-password/);
    assert.match(worker, /\/pages\/password-reset/);
});

test("home storefront order is products, flash sale, then live categories", () => {
    const html = read("index.html");
    const products = html.indexOf('id="products"');
    const flash = html.indexOf('id="flash-sale"');
    const categories = html.indexOf('id="home-categories"');
    assert.ok(products >= 0 && flash > products && categories > flash);
    assert.match(html, /id="homeCategoryGrid"/);
    assert.match(html, /renderHomeCategoryDirectory\(allProducts\)/);
});
test("desktop-only visual styles do not download on touch devices", () => {
    const html = read("index.html");
    assert.match(html, /hero-3d-banners\.css[^>]+media="\(min-width: 761px\)[^"]*pointer: fine\)"/);
    assert.match(html, /immersive-product-story\.css[^>]+media="\(min-width: 761px\)[^"]*pointer: fine\)"/);
    assert.match(html, /if\(mobileStatic\|\|slides\.length<2/);
});
