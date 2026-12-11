"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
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
  assert.equal(permissions.getRequestRole({ admin: { id: 1, role: "support" } }), "support");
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
