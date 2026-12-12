"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ROOT = path.resolve(__dirname, "..");
const BUDGET = Object.freeze({
  htmlBytes: 260 * 1024,
  criticalCssBytes: 140 * 1024,
  criticalJsBytes: 110 * 1024,
  combinedGzipBytes: 180 * 1024
});

const CRITICAL_CSS = [
  "assets/css/cart-bag-animation-v2.css",
  "assets/customer-auth.css",
  "assets/css/storefront-theme.css",
  "assets/css/page-transitions.css",
  "assets/css/mobile-sticky-buybar.css",
  "assets/css/universal-form-experience.css",
  "assets/css/mobile-search-dock.css",
  "assets/css/product-wishlist-layout.css",
  "assets/css/mobile-performance.css",
  "assets/css/storefront-clean-home.css",
  "assets/css/responsive-nav.css",
  "assets/css/storefront-interaction-polish.css",
  "assets/css/futuristic-motion-system.css",
  "assets/css/brand-system.css"
];

const CRITICAL_JS = [
  "pwa-install.js",
  "assets/performance.js",
  "assets/seo.js",
  "assets/password-visibility.js",
  "assets/js/home-hero-carousel.js",
  "assets/js/futuristic-motion-system.js",
  "assets/js/cart-bag-animation.js",
  "assets/js/mobile-search-dock.js",
  "assets/js/page-transitions.js",
  "assets/js/universal-3d-experience.js",
  "assets/js/universal-form-experience.js",
  "assets/js/responsive-primary-nav.js",
  "assets/js/assistant-loader.js"
];

function loadFiles(paths) {
  return paths.map(relative => {
    const absolute = path.join(ROOT, relative);
    if (!fs.existsSync(absolute)) {
      throw new Error("Performance budget asset is missing: " + relative);
    }
    return { path: relative, content: fs.readFileSync(absolute) };
  });
}

function totalBytes(items) {
  return items.reduce((sum, item) => sum + item.content.length, 0);
}

function report(label, used, limit) {
  const pass = used <= limit;
  const percent = (used / limit * 100).toFixed(1);
  const kb = (used / 1024).toFixed(1);
  const maxKb = (limit / 1024).toFixed(1);
  process.stdout.write((pass ? "[PASS] " : "[FAIL] ") + label + ": " + kb + " KB / " + maxKb + " KB (" + percent + "%)\n");
  return pass;
}

function main() {
  try {
    const htmlPath = path.join(ROOT, "index.html");
    if (!fs.existsSync(htmlPath)) throw new Error("index.html is missing.");
    const html = fs.readFileSync(htmlPath);
    const css = loadFiles(CRITICAL_CSS);
    const js = loadFiles(CRITICAL_JS);
    const all = [{ path: "index.html", content: html }, ...css, ...js];
    const compressed = zlib.gzipSync(Buffer.concat(all.map(item => item.content)), { level: 9 });

    const checks = [
      report("Homepage HTML", html.length, BUDGET.htmlBytes),
      report("Critical CSS total", totalBytes(css), BUDGET.criticalCssBytes),
      report("Initial JavaScript total", totalBytes(js), BUDGET.criticalJsBytes),
      report("Combined initial gzip payload", compressed.length, BUDGET.combinedGzipBytes)
    ];
    if (checks.some(ok => !ok)) {
      process.stderr.write("Performance budget exceeded. Reduce or defer assets before merging.\n");
      process.exitCode = 1;
      return;
    }
    process.stdout.write("All initial-load performance budgets passed.\n");
  } catch (error) {
    process.stderr.write("Performance budget check failed: " + (error.message || String(error)) + "\n");
    process.exitCode = 1;
  }
}

main();
