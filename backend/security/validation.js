"use strict";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function normalizeEmail(value) { return typeof value === "string" ? value.trim().toLowerCase() : ""; }
function isValidEmail(value) { const email = normalizeEmail(value); return email.length <= 255 && EMAIL_RE.test(email); }
function validatePassword(value, options = {}) {
  const minLength = Number.isInteger(options.minLength) ? options.minLength : 10;
  const maxBytes = Number.isInteger(options.maxBytes) ? options.maxBytes : 72;
  if (typeof value !== "string") return { valid: false, reason: "Password is required." };
  if (value.length < minLength) return { valid: false, reason: "Password must be at least " + minLength + " characters." };
  if (Buffer.byteLength(value, "utf8") > maxBytes) return { valid: false, reason: "Password is too long." };
  return { valid: true, reason: "" };
}
function parsePositiveInteger(value, options = {}) {
  const min = Number.isSafeInteger(options.min) ? options.min : 1;
  const max = Number.isSafeInteger(options.max) ? options.max : Number.MAX_SAFE_INTEGER;
  const number = typeof value === "number" ? value : Number(String(value || ""));
  return Number.isSafeInteger(number) && number >= min && number <= max ? number : null;
}
function boundedString(value, options = {}) {
  const min = Number.isInteger(options.minLength) ? options.minLength : 0;
  const max = Number.isInteger(options.maxLength) ? options.maxLength : 2000;
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean.length >= min && clean.length <= max ? clean : null;
}
function isSafeHttpUrl(value, options = {}) {
  if (typeof value !== "string" || value.length > 2048) return false;
  const clean = value.trim();
  if (options.allowRelative === true && clean.startsWith("/") && !clean.startsWith("//")) return true;
  try { const parsed = new URL(clean); return parsed.protocol === "https:" || (options.allowHttp === true && parsed.protocol === "http:"); }
  catch { return false; }
}
function sanitizeStorageKey(value) {
  if (typeof value !== "string") throw new TypeError("Storage key must be a string.");
  const key = value.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = key.split("/");
  if (!key || key.length > 512 || segments.some(part => !part || part === "." || part === ".." || /[\u0000-\u001f]/.test(part))) throw new Error("Invalid object storage key.");
  return key;
}
module.exports = { normalizeEmail, isValidEmail, validatePassword, parsePositiveInteger, boundedString, isSafeHttpUrl, sanitizeStorageKey };
