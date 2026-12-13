"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const permissions=require("./permissions");

test("Form 12 liveness endpoint is independent of the database",()=>{
 const server=read("backend/server.js");
 const start=server.indexOf("// Lightweight liveness endpoint for Render.");
 const end=server.indexOf('app.get("/api/health"',start);
 assert.ok(start>=0&&end>start);
 const route=server.slice(start,end);
 assert.match(route,/app\.get\(["']\/healthz["']/);
 assert.match(route,/status\(200\)\.json\(\{ status: ["']ok["'] \}\)/);
 assert.doesNotMatch(route,/\bsql\s*`|testConnection|database/i);
});

test("Launch Readiness is protected by the Admin page guard and Super Admin navigation",()=>{
 const server=read("backend/server.js");
 const dashboard=read("pages/dashboard.html");
 const workspace=read("assets/js/admin-dashboard-workspace.js");
 assert.match(server,/ADMIN_ONLY_PAGES[\s\S]*?["']launch-checklist\.html["']/);
 assert.match(server,/requireAdminPage\(req, res, next\)/);
 assert.match(dashboard,/id="adminLaunchChecklistLink" hidden/);
 assert.match(workspace,/super_admin:[^\n]*"launch-checklist"/);
 assert.equal(permissions.canAccessAdminPage("admin","launch-checklist.html"),true);
 assert.equal(permissions.canAccessAdminPage("super_admin","launch-checklist.html"),true);
 assert.equal(permissions.canAccessAdminPage("manager","launch-checklist.html"),false);
 assert.equal(permissions.canAccessAdminPage("order_staff","launch-checklist.html"),false);
});

test("Public product SEO pages only expose active, non-archived approved catalogue rows",()=>{
 const server=read("backend/server.js");
 assert.match(server,/app\.get\(["']\/product\/:id["']/);
 assert.match(server,/p\.is_active = TRUE[\s\S]*?COALESCE\(p\.is_archived, FALSE\) = FALSE/);
 assert.match(server,/COALESCE\(marketplace_profile\.status, ''\) <> 'approved'/);
 assert.match(server,/COALESCE\(marketplace_supplier\.status, ''\) <> 'active'/);
 assert.match(server,/"@type": "Product"/);
 assert.match(server,/priceCurrency: "BDT"/);
 assert.match(server,/safeJsonLd/);
});

test("Dynamic sitemap contains products even when they lack a Merchant-feed image",()=>{
 const server=read("backend/server.js");
 assert.match(server,/async function getPublishedCatalogForFeeds\(options = \{\}\)/);
 assert.match(server,/requireImage = options\.requireImage !== false/);
 assert.match(server,/getPublishedCatalogForFeeds\(\{ requireImage: false \}\)/);
 assert.match(server,/app\.get\(["']\/sitemap\.xml["']/);
 assert.match(server,/app\.get\(["']\/robots\.txt["']/);
 assert.match(server,/Sitemap: " \+ baseUrl \+ "\/sitemap\.xml"/);
});

test("Merchant feeds omit missing images and use escaped live catalogue fields",()=>{
 const server=read("backend/server.js");
 assert.match(server,/app\.get\(["']\/feeds\/google-products\.xml["']/);
 assert.match(server,/app\.get\(["']\/feeds\/facebook-products\.csv["']/);
 assert.match(server,/escapeFeedXml\(product\.name\)/);
 assert.match(server,/escapeFeedXml\(product\.imageUrl\)/);
 assert.match(server,/product\.price\.toFixed\(2\)/);
 assert.match(server,/\(!requireImage \|\| product\.imageUrl\)/);
});

test("Product sharing uses a configured WhatsApp number and offers safe share/copy fallback",()=>{
 const home=read("index.html");
 assert.ok(home.includes("window.location.pathname.match"));
 assert.match(home,/productPathMatch/);
 assert.ok(home.includes("productPathMatch[1]"));
 assert.ok(home.includes("replace(/"+String.fromCharCode(92)+"D/g"));
 assert.match(home,/https:\/\/wa\.me\//);
 assert.match(home,/facebook\.com\/sharer\/sharer\.php/);
 assert.match(home,/navigator\.share/);
 assert.match(home,/navigator\.clipboard\.writeText/);
 assert.match(home,/productShareButton/);
 assert.match(home,/বিক্রেতা নীতিমালা \(খসড়া\)/);
});

test("Launch checklist and Seller Policy Draft explicitly remain non-approval pages",()=>{
 const checklist=read("pages/launch-checklist.html");
 const policy=read("pages/seller-policy.html");
 assert.match(checklist,/name="robots" content="noindex,nofollow"/);
 assert.match(checklist,/এটি পূর্ণ production launch approval নয়/);
 assert.match(policy,/name="robots" content="noindex,nofollow"/);
 assert.match(policy,/পর্যালোচনাধীন খসড়া/);
 assert.match(policy,/আইনজীবী|আইনি review/);
});
