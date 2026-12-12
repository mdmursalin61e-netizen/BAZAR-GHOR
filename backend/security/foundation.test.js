"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const validation = require("./validation");
const permissions = require("./permissions");
const { hashResetToken } = require("../routes/password-reset");
const storage = require("../services/object-storage");

test("email normalization and validation", () => {
  assert.equal(validation.normalizeEmail(" USER@Example.COM "), "user@example.com");
  assert.equal(validation.isValidEmail("user@example.com"), true);
  assert.equal(validation.isValidEmail("not-an-email"), false);
});
test("password validation enforces length and bcrypt byte limits", () => {
  assert.equal(validation.validatePassword("short").valid, false);
  assert.equal(validation.validatePassword("correct-horse-battery").valid, true);
  assert.equal(validation.validatePassword("অ".repeat(25)).valid, false);
});
test("positive integer parser rejects unsafe and fractional numbers", () => {
  assert.equal(validation.parsePositiveInteger("12"), 12);
  assert.equal(validation.parsePositiveInteger("0"), null);
  assert.equal(validation.parsePositiveInteger("1.5"), null);
  assert.equal(validation.parsePositiveInteger(Number.MAX_SAFE_INTEGER + 1), null);
});
test("relative paths cannot be protocol-relative or javascript URLs", () => {
  assert.equal(validation.isSafeHttpUrl("/uploads/item.webp", { allowRelative: true }), true);
  assert.equal(validation.isSafeHttpUrl("//evil.example/item.webp", { allowRelative: true }), false);
  assert.equal(validation.isSafeHttpUrl("javascript:alert(1)"), false);
});
test("object keys reject path traversal", () => {
  assert.equal(validation.sanitizeStorageKey("products/2026/item.webp"), "products/2026/item.webp");
  assert.throws(() => validation.sanitizeStorageKey("../secret.txt"));
  assert.throws(() => validation.sanitizeStorageKey("products//item.webp"));
  assert.throws(() => validation.sanitizeStorageKey("products/../secret.txt"));
});
test("role matrix separates customer, seller, support, and admin", () => {
  assert.equal(permissions.hasPermission("customer", "order:create"), true);
  assert.equal(permissions.hasPermission("customer", "products:write-own"), false);
  assert.equal(permissions.hasPermission("seller", "orders:update-own"), true);
  assert.equal(permissions.hasPermission("seller", "orders:read-limited"), false);
  assert.equal(permissions.hasPermission("support", "support:reply"), true);
  assert.equal(permissions.hasPermission("support", "payouts:read-own"), false);
  assert.equal(permissions.hasPermission("admin", "anything:here"), true);
});
test("authenticated request context resolves to one least-privilege role", () => {
  assert.equal(permissions.getRequestRole({ customer: { id: 7, is_archived: false } }), "customer");
  assert.equal(permissions.getRequestRole({ supplier: { id: 4, status: "active" } }), "seller");
  assert.equal(permissions.getRequestRole({ admin: { id: 1, role: "support" } }), "support_agent");
  assert.equal(permissions.getRequestRole({ admin: { id: 1, role: "unknown" } }), null);
});
test("reset tokens are stored as one-way SHA-256 digests", () => {
  const digest = hashResetToken("sample-reset-token");
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, "sample-reset-token");
});
test("object storage stays disabled until all settings exist", () => {
  assert.equal(storage.isConfigured({}), false);
  assert.equal(storage.isConfigured({
    OBJECT_STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
    OBJECT_STORAGE_BUCKET: "bazar-ghor",
    OBJECT_STORAGE_REGION: "auto",
    OBJECT_STORAGE_ACCESS_KEY_ID: "test-key",
    OBJECT_STORAGE_SECRET_ACCESS_KEY: "test-secret",
    OBJECT_STORAGE_PUBLIC_BASE_URL: "https://cdn.example.test"
  }), true);
});


test("legacy admin role remains backward-compatible Super Admin access", () => {
  assert.equal(permissions.normalizeAdminRole("admin"), "super_admin");
  assert.equal(permissions.normalizeAdminRole("super_admin"), "super_admin");
  assert.equal(permissions.canAccessAdminApi("admin", "DELETE", "/api/admin/products/1"), true);
  assert.equal(permissions.canAccessAdminPage("admin", "admin-team.html"), true);
});

test("Manager role has operational permissions but cannot manage accounts or security", () => {
  assert.equal(permissions.normalizeAdminRole("manager"), "manager");
  assert.equal(permissions.canAccessAdminApi("manager", "GET", "/api/admin/dashboard-overview"), true);
  assert.equal(permissions.canAccessAdminApi("manager", "PATCH", "/api/admin/products/10"), true);
  assert.equal(permissions.canAccessAdminApi("manager", "GET", "/api/admin/audit-logs"), false);
  assert.equal(permissions.canAccessAdminApi("manager", "POST", "/api/admin/team"), false);
  assert.equal(permissions.canAccessAdminPage("manager", "settings.html"), true);
  assert.equal(permissions.canAccessAdminPage("manager", "admin-team.html"), false);
});

test("Order Staff can handle orders and payment checks but cannot edit the catalogue", () => {
  assert.equal(permissions.canAccessAdminApi("order_staff", "GET", "/api/admin/orders"), true);
  assert.equal(permissions.canAccessAdminApi("order_staff", "PATCH", "/api/admin/orders/42/status"), true);
  assert.equal(permissions.canAccessAdminApi("order_staff", "PATCH", "/api/admin/orders/42/payment-verification"), true);
  assert.equal(permissions.canAccessAdminApi("order_staff", "PATCH", "/api/admin/products/10"), false);
  assert.equal(permissions.canAccessAdminApi("order_staff", "PATCH", "/api/admin/settings"), false);
  assert.equal(permissions.canAccessAdminPage("order_staff", "payments.html"), true);
  assert.equal(permissions.canAccessAdminPage("order_staff", "products.html"), false);
});

test("Support Agent can manage support messages but cannot view payments or customer exports", () => {
  assert.equal(permissions.normalizeAdminRole("support"), "support_agent");
  assert.equal(permissions.canAccessAdminApi("support_agent", "GET", "/api/admin/messages"), true);
  assert.equal(permissions.canAccessAdminApi("support_agent", "PATCH", "/api/admin/messages/8/status"), true);
  assert.equal(permissions.canAccessAdminApi("support_agent", "GET", "/api/admin/payments"), false);
  assert.equal(permissions.canAccessAdminApi("support_agent", "GET", "/api/admin/customers/export.csv"), false);
  assert.equal(permissions.canAccessAdminPage("support_agent", "messages.html"), true);
  assert.equal(permissions.canAccessAdminPage("support_agent", "orders.html"), false);
});

test("unknown restricted-role endpoints are denied by default and sensitive routes are mapped", () => {
  assert.equal(permissions.canAccessAdminApi("manager", "GET", "/api/admin/unmapped-secret"), false);
  assert.equal(permissions.canAccessAdminApi("manager", "PATCH", "/api/admin/orders/4/payment-history/archive"), true);
  assert.equal(permissions.canAccessAdminApi("manager", "PATCH", "/api/admin/orders/4/payment-verification"), true);
  assert.equal(permissions.canAccessAdminApi("manager", "GET", "/api/admin/security-summary"), false);
  assert.equal(permissions.canAccessAdminApi("order_staff", "PATCH", "/api/admin/team/5"), false);
  assert.equal(permissions.canAccessAdminPage("support_agent", "admin-team.html"), false);
});


test("all operational Admin roles can read their own session identity without dashboard access", () => {
  for (const role of ["manager", "order_staff", "support_agent"]) {
    assert.equal(permissions.canAccessAdminApi(role, "GET", "/api/admin/me"), true);
  }
  assert.equal(permissions.canAccessAdminApi("support_agent", "GET", "/api/admin/dashboard-stats"), false);
  assert.equal(permissions.canAccessAdminPage("support_agent", "dashboard.html"), false);
  assert.equal(permissions.canAccessAdminPage("support_agent", "messages.html"), true);
});

test("restricted Admin roles cannot perform destructive delete operations", () => {
  for (const role of ["manager", "order_staff", "support_agent"]) {
    assert.equal(permissions.canAccessAdminApi(role, "DELETE", "/api/admin/products/7"), false);
    assert.equal(permissions.canAccessAdminApi(role, "DELETE", "/api/admin/orders/7"), false);
  }
  assert.equal(permissions.canAccessAdminApi("super_admin", "DELETE", "/api/admin/products/7"), true);
});

test("marketplace router paths are classified for manager seller permissions", () => {
  assert.equal(permissions.canAccessAdminApi("manager", "GET", "/api/admin/marketplace/sellers"), true);
  assert.equal(permissions.canAccessAdminApi("order_staff", "GET", "/api/admin/marketplace/sellers"), false);
});

test("unknown Admin roles cannot reach the Admin API or pages", () => {
  assert.equal(permissions.canAccessAdminApi("unknown", "GET", "/api/admin/dashboard-stats"), false);
  assert.equal(permissions.canAccessAdminPage("unknown", "dashboard.html"), false);
});


test("launch checklist page is protected behind Admin authorization", () => {
  const serverSource = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
  assert.match(serverSource, /app\.get\(["']\/healthz["']/);
  assert.match(serverSource, /ADMIN_ONLY_PAGES[\s\S]*?["']launch-checklist\.html["']/);
  assert.match(serverSource, /app\.use\(["']\/pages["'], \(req, res, next\) => \{[\s\S]*?requireAdminPage\(req, res, next\)/);
});


test("SEO product routes and live merchant feed endpoints exist", () => {
  const serverSource = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
  const homeSource = fs.readFileSync(path.resolve(__dirname, "../../index.html"), "utf8");
  assert.match(serverSource, /app\.get\(["']\/product\/:id["']/);
  assert.match(serverSource, /app\.get\(["']\/feeds\/google-products\.xml["']/);
  assert.match(serverSource, /app\.get\(["']\/feeds\/facebook-products\.csv["']/);
  assert.match(serverSource, /marketplace_profile\.status <> 'approved'/);
  assert.ok(serverSource.includes('"@type": "Product"'));
  assert.ok(homeSource.includes("window.location.pathname.match(/^\\/product\\/(\\d+)\\/?$/)"));
  assert.ok(homeSource.includes("product-share-actions"));
  assert.ok(homeSource.includes("https://wa.me/"));
  assert.ok(homeSource.includes("facebook.com/sharer/sharer.php"));
  assert.ok(homeSource.includes("navigator.share"));
  assert.match(serverSource, /app\.get\(["']\/sitemap\.xml["']/);
  assert.match(serverSource, /app\.get\(["']\/robots\.txt["']/);
  const sellerPolicy = fs.readFileSync(path.resolve(__dirname, "../../pages/seller-policy.html"), "utf8");
  assert.match(sellerPolicy, /name="robots" content="noindex,nofollow"/);
  assert.match(sellerPolicy, /পর্যালোচনাধীন খসড়া/);
  assert.ok(homeSource.includes("/pages/seller-policy.html"));
});
