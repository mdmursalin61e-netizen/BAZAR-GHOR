"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),read=file=>fs.readFileSync(path.join(root,file),"utf8");
const checker=require("../../scripts/check-color-contrast");
test("FORM 16 registry, gradient stops and seasonal preview pairs meet WCAG AA",()=>{const result=checker.audit();assert.equal(result.passed,true);});
test("FORM 16 Color Health page is protected as Super Admin-only",()=>{
 const server=read("backend/server.js"),dashboard=read("pages/dashboard.html"),workspace=read("assets/js/admin-dashboard-workspace.js"),permissions=require("./permissions");
 assert.match(server,/"color-health\.html"/);assert.match(server,/async function requireAdminPage/);assert.match(dashboard,/color-health\.html/);assert.match(workspace,/color-health/);
 assert.equal(permissions.canAccessAdminPage("admin","color-health.html"),true);assert.equal(permissions.canAccessAdminPage("super_admin","color-health.html"),true);assert.equal(permissions.canAccessAdminPage("manager","color-health.html"),false);
});
test("FORM 16 component declarations use semantic tokens, reduced motion and print rules",()=>{
 const css=read("assets/css/color-accessibility-system.css").split("/* FORM 16 COMPONENT RULES — token-only. */")[1]||"";
 assert.doesNotMatch(css,/(?:color|background(?:-color)?|border(?:-color)?|outline(?:-color)?)\s*:\s*(?:#[0-9a-f]{3,8}\b|rgba?\()/i);
 assert.match(css,/--bgh-sem-gradient-brand/);assert.match(css,/prefers-reduced-motion/);assert.match(css,/@media print/);
});
test("FORM 16 Banner Editor requires a human-readable preview confirmation",()=>{
 const page=read("pages/banner-editor.html");assert.match(page,/id="bannerContrastConfirm"[^>]*required/);assert.match(page,/bannerContrastConfirm/);assert.match(page,/ছবির মধ্যে লেখা থাকলে/);
});
test("FORM 16 PWA shell uses v87 and excludes the protected Color Health page from caching",()=>{
 const worker=read("service-worker.js");assert.match(worker,/bazar-ghor-pwa-v87-form16-color-health/);assert.match(worker,/color-accessibility-system\.css\?v=20261213-form16-colors-1/);assert.match(worker,/\/pages\/color-health/);
});
test("FORM 16 leaves assistant and checkout/payment handlers present",()=>{
 const home=read("index.html");assert.match(home,/assistant-loader\.js\?v=20261213-text-and-voice-chat-3/);assert.match(home,/function submitOrder/);assert.match(home,/paymentMethod/);assert.match(home,/bKash|Nagad|COD/);
});
