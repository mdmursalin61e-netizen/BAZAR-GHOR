"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
function read(file) { return fs.readFileSync(path.join(root, file), "utf8"); }

function luminance(hex) {
    const values = hex.replace("#", "").match(/.{2}/g).map(value => parseInt(value, 16) / 255);
    const linear = values.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(foreground, background) {
    const a = luminance(foreground), b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("brand token pairs pass WCAG AA normal-text contrast", () => {
    const css = read("assets/css/brand-system.css");
    const pairs = [
        ["#111827", "#ffffff"], ["#374151", "#f8fafc"],
        ["#4b5563", "#ffffff"], ["#6b7280", "#ffffff"],
        ["#ffffff", "#b83b17"], ["#ffffff", "#0f4c4a"],
        ["#166534", "#dcfce7"], ["#854d0e", "#fef3c7"],
        ["#991b1b", "#fee2e2"], ["#1e40af", "#dbeafe"]
    ];
    for (const [foreground, background] of pairs) {
        assert.ok(contrast(foreground, background) >= 4.5, foreground + " on " + background);
        const has = color => color === "#ffffff" ? /#fff(?:[^a-f0-9]|$)/i.test(css) || css.includes("#ffffff") : css.includes(color);
        assert.ok(has(foreground) && has(background), "pair exists in the shared theme");
    }
});

test("shared theme is loaded by storefront, account, notifications, seller and Admin pages", () => {
    for (const file of ["index.html","pages/my-store.html","pages/dashboard.html","pages/admin.html","pages/supplier-center.html"]) {
        assert.match(read(file), /brand-system\.css/);
    }
    for (const file of ["pages/my-account.html","pages/notifications.html"]) {
        assert.match(read(file), /storefront-theme\.css/);
    }
    assert.match(read("assets/css/storefront-theme.css"), /brand-system\.css/);
    assert.match(read("assets/css/admin-theme.css"), /brand-system\.css/);
    assert.match(read("assets/supplier-portal.css"), /brand-system\.css/);
});

test("mobile typography uses 14px text and 16px form controls", () => {
    const css = read("assets/css/brand-system.css");
    assert.match(css, /@media\(max-width:768px\)/);
    assert.match(css, /body\{font-size:14px/);
    assert.match(css, /font-size:14px!important/);
    assert.match(css, /font-size:16px!important;min-height:44px/);
    assert.match(css, /color:#6b7280!important/);
});

test("customer middleware uses shared responsive nav rather than the old five-button menu", () => {
    const server = read("backend/server.js");
    assert.match(server, /BAZAR_GHOR_RESPONSIVE_NAV_V2/);
    assert.match(server, /responsive-primary-nav\.js/);
    assert.match(server, /responsive-nav\.css/);
    assert.match(server, /injectBazarGhorAdminBrandSystem/);
    assert.match(read("index.html"), /name="bgh-responsive-nav"/);
    assert.doesNotMatch(server, /data-bazar-nav.*categories/);
    const nav = read("assets/js/responsive-primary-nav.js");
    assert.match(nav, /data-bgh-nav/);
    assert.match(nav, /unread-count/);
    assert.match(nav, /aria-current/);
});

test("customer-page headers hide duplicate Home and action links but preserve the brand", () => {
    const nav = read("assets/js/responsive-primary-nav.js");
    const css = read("assets/css/responsive-nav.css");
    const cart = read("pages/cart.html");
    const account = read("pages/my-account.html");
    assert.match(nav, /host\.querySelectorAll\("a\[href\]"\)/);
    assert.match(nav, /var isBrand=link\.matches\("\.brand,\.market-brand"\)/);
    assert.match(nav, /duplicateHome=/);
    assert.match(nav, /link\.hidden=true/);
    assert.match(cart, /class="brand"/);
    assert.match(cart, /class="home-link">Home/);
    assert.match(account, /কেনাকাটায় ফিরে যান/);
    assert.match(css, /\.cart-header \.header-links\{display:none!important\}/);
});

test("same-tab login, logout and token refresh events update the unread nav badge", () => {
    const nav = read("assets/js/responsive-primary-nav.js");
    const home = read("index.html");
    const account = read("pages/my-account.html");
    const register = read("pages/register.html");
    assert.match(nav, /bazar-ghor:customer-auth-changed/);
    assert.match(home, /window\.dispatchEvent\(new Event\("bazar-ghor:customer-auth-changed"\)\)/);
    assert.match(account, /window\.dispatchEvent\(new Event\("bazar-ghor:customer-auth-changed"\)\)/);
    assert.match(register, /window\.dispatchEvent\(new Event\("bazar-ghor:customer-auth-changed"\)\)/);
});
test("existing order and payment flow handlers remain present", () => {
    const home = read("index.html");
    const nav = read("assets/js/responsive-primary-nav.js");
    assert.match(home, /function submitOrder/);
    assert.match(home, /paymentMethod/);
    assert.match(home, /bKash|Nagad|COD/);
    assert.ok(home.includes('class="bgh-nav-item cart-link market-cart"'));
    assert.match(home, /id="accountBtn"/);
    assert.match(nav, /\/api\/customer\/notifications\/unread-count/);
    assert.match(nav, /badge\.hidden=total<=0 && !homePath/);
    assert.doesNotMatch(read("assets/css/brand-system.css"), /prefers-color-scheme/);
});


test("Bangla-first system font fallbacks avoid remote font requests", () => {
    const css = read("assets/css/brand-system.css");
    const home = read("index.html");
    assert.doesNotMatch(css, /fonts\\.googleapis\\.com|fonts\\.gstatic\\.com/);
    assert.doesNotMatch(home, /fonts\\.googleapis\\.com|fonts\\.gstatic\\.com/);
    assert.match(css, /--bgh-font-body:"Hind Siliguri","Noto Sans Bengali","Nirmala UI","Segoe UI","Inter"/);
    assert.match(css, /--bgh-font-latin:"Inter","Segoe UI",Arial/);
    assert.match(css, /:lang\\(en\\)/);
    assert.match(css, /font-size:15px/);
    assert.match(css, /font-size:16px!important;min-height:46px/);
    assert.match(css, /font-size:14px!important;line-height:1.55/);
    for (const file of ["assets/css/storefront-theme.css","assets/css/admin-theme.css","assets/supplier-portal.css"]) {
        assert.match(read(file), /brand-system\\.css\\?v=20261213-form13-theme-1/);
    }
    const server = read("backend/server.js");
    assert.match(server, /brand-system\\.css\\?v=20261213-form13-theme-1/);
    assert.match(server, /injectBazarGhorPremiumDesignSystem/);
});
