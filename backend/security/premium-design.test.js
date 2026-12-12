"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), "utf8");
}
function luminance(hex) {
    const values = hex.replace("#", "").match(/.{2}/g).map(value => parseInt(value, 16) / 255);
    const linear = values.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(foreground, background) {
    const a = luminance(foreground), b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("central BAZAR GHOR text and semantic token pairs pass WCAG AA normal-text contrast", () => {
    const css = read("assets/css/brand-system.css");
    const pairs = [
        ["#111827", "#f8fafc"],
        ["#374151", "#f8fafc"],
        ["#4b5563", "#ffffff"],
        ["#6b7280", "#ffffff"],
        ["#ffffff", "#b83b17"],
        ["#ffffff", "#991b1b"],
        ["#9c3414", "#ffffff"],
        ["#ffffff", "#0f4c4a"],
        ["#166534", "#dcfce7"],
        ["#854d0e", "#fef3c7"],
        ["#991b1b", "#fee2e2"],
        ["#1e40af", "#dbeafe"]
    ];
    for (const [foreground, background] of pairs) {
        assert.ok(contrast(foreground, background) >= 4.5, foreground + " on " + background);
        assert.ok(css.toLowerCase().includes(foreground), "foreground token is declared: " + foreground);
        assert.ok(css.toLowerCase().includes(background), "background token is declared: " + background);
    }
    assert.match(css, /--bgh-space-1:4px/);
    assert.match(css, /--bgh-radius-md:12px/);
    assert.match(css, /--bgh-shadow-sm/);
    assert.match(css, /color-scheme:light/);
    assert.doesNotMatch(css, /prefers-color-scheme/);
});

test("Bangla-first system font fallback avoids third-party font requests", () => {
    const css = read("assets/css/brand-system.css");
    const home = read("index.html");
    assert.doesNotMatch(css, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
    assert.doesNotMatch(home, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
    assert.match(css, /--bgh-font-body:"Hind Siliguri","Inter","Nirmala UI","Segoe UI"/);
    assert.match(css, /--bgh-font-latin:"Inter","Segoe UI",Arial/);
    assert.match(css, /:lang\(en\)/);
    assert.match(css, /font-size:15px/);
    assert.match(css, /font-size:16px!important;min-height:46px/);
});

test("legacy glass and 3D theme entry points are now flat, low-cost styles", () => {
    const surface = read("assets/css/futuristic-3d-theme.css");
    const language = read("assets/css/universal-3d-experience.css");
    const motion = read("assets/css/futuristic-motion-system.css");
    const cart = read("assets/css/cart-bag-animation-v2.css");
    for (const css of [surface, language, motion, cart]) {
        assert.doesNotMatch(css, /(?:-webkit-)?backdrop-filter:(?!none)|drop-shadow|perspective\(|rotateX\(|rotateY\(/i);
    }
    assert.doesNotMatch(motion, /animation(?:-iteration-count)?\\s*:[^;]*\\binfinite\\b/i);
    const durations = [...motion.matchAll(/(\d+)ms/g)].map(match => Number(match[1]));
    assert.ok(durations.every(duration => duration <= 600), "motion duration should stay at or below 600 ms");
});

test("motion automatically disables on reduced-motion, low-memory, low-CPU and data-saving devices", () => {
    const js = read("assets/js/futuristic-motion-system.js");
    const css = read("assets/css/futuristic-motion-system.css");
    const cart = read("assets/js/cart-bag-animation.js");
    assert.match(js, /prefers-reduced-motion/);
    assert.match(js, /deviceMemory/);
    assert.match(js, /hardwareConcurrency/);
    assert.match(js, /saveData/);
    assert.match(js, /effectiveType/);
    assert.match(js, /IntersectionObserver/);
    assert.match(js, /PerformanceObserver/);
    assert.match(js, /slow-main-thread/);
    assert.match(css, /html\.bgh-motion-off/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(cart, /window\.BazarGhorMotion\.enabled===false/);
    assert.match(cart, /if\(!node\|\|reducedMotion\(\)\)return/);
});

test("cart bag is a short flat transform/opacity animation and never controls the cart action", () => {
    const js = read("assets/js/cart-bag-animation.js");
    const css = read("assets/css/cart-bag-animation-v2.css");
    assert.match(js, /bgh-pack-stage/);
    assert.match(js, /duration:220/);
    assert.match(js, /duration:180/);
    assert.match(js, /duration:150/);
    assert.match(js, /wait\(140\)/);
    assert.match(js, /wait\(130\)/);
    assert.match(js, /window\.bazarShowPackingAnimation/);
    assert.doesNotMatch(css, /perspective|rotateX|filter:|backdrop-filter/);
    assert.match(css, /prefers-reduced-motion/);
});

test("customer and Admin page injection applies one shared theme and lightweight motion", () => {
    const server = read("backend/server.js");
    const home = read("index.html");
    assert.match(server, /function injectBazarGhorPremiumDesignSystem/);
    assert.match(server, /return injectBazarGhorPremiumDesignSystem\(html\)/);
    assert.match(server, /brand-system\.css\?v=20261213-form13-theme-1/);
    assert.match(server, /futuristic-motion-system\.css\?v=20261213-form13-motion-1/);
    assert.match(server, /futuristic-motion-system\.js\?v=20261213-form13-motion-1/);
    assert.match(home, /id="bgh-premium-design-system"/);
    assert.match(home, /futuristic-motion-system\.js\?v=20261213-form13-motion-1/);
    for (const page of ["pages/my-account.html", "pages/dashboard.html", "pages/assistant-management.html", "pages/supplier-center.html"]) {
        assert.ok(fs.existsSync(path.join(root, page)), page + " exists");
    }
});

test("legacy public and seller HTML pages receive the same premium theme after access guards", () => {
    const server = read("backend/server.js");
    const adminGuard = server.indexOf('app.use("/pages", (req, res, next) =>');
    const adminRenderer = server.indexOf("function injectBazarGhorAdminBrandSystem");
    const genericRenderer = server.indexOf("Apply the shared visual system to legacy/public HTML pages");
    const staticPages = server.indexOf('// Public HTML pages\napp.use("/pages", express.static');
    assert.ok(adminGuard >= 0 && adminRenderer > adminGuard);
    assert.ok(genericRenderer > adminRenderer && staticPages > genericRenderer);
    assert.match(server, /if \\(!fileName\\.endsWith\\('\\.html'\\)\\) return next\\(\\)/);
    assert.match(server, /return res\\.type\\("html"\\)\\.send\\(injectBazarGhorPremiumDesignSystem\\(html\\)\\)/);
    assert.match(server, /if \\(error\\.code === 'ENOENT'\\) return next\\(\\)/);
});

test("build includes explicit initial-load HTML, critical CSS and JavaScript budgets", () => {
    const pkg = JSON.parse(read("package.json"));
    const budget = read("scripts/performance-budget.js");
    assert.equal(pkg.scripts.budget, "node scripts/performance-budget.js");
    assert.equal(pkg.scripts.build, "npm run check && npm run budget");
    assert.match(budget, /htmlBytes/);
    assert.match(budget, /criticalCssBytes/);
    assert.match(budget, /criticalJsBytes/);
    assert.match(budget, /combinedGzipBytes/);
    assert.match(budget, /gzipSync/);
});
