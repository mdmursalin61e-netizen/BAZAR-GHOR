"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
test("FORM 25 homepage search uses an accessible keyboard-operable combobox",()=>{
 const html=read("index.html");
 assert.match(html,/id="searchInput" role="combobox"/);
 assert.match(html,/aria-autocomplete="list"/);
 assert.match(html,/aria-controls="searchSuggestions"/);
 assert.match(html,/aria-expanded="false"/);
 assert.match(html,/id="searchSuggestions"[^>]*role="listbox"/);
 assert.match(html,/function setActiveSearchSuggestion\(index\)/);
 assert.match(html,/ArrowDown/);
 assert.match(html,/ArrowUp/);
 assert.match(html,/event\.key==="Enter"/);
 assert.match(html,/event\.key==="Escape"/);
 assert.match(html,/aria-activedescendant/);
 assert.match(html,/aria-selected/);
 assert.match(html,/function selectSearchSuggestion/);
});
test("FORM 25 keyboard skip link and cart changes are announced",()=>{
 const html=read("index.html"),css=read("assets/css/bgh-professional-grocery-refresh.css");
 assert.match(html,/class="bgh-skip-link" href="#products"/);
 assert.match(html,/id="cartItems" aria-live="polite"/);
 assert.match(html,/id="cartTotal" aria-live="polite"/);
 assert.match(css,/\.bgh-skip-link:focus/);
 assert.match(css,/\.search-suggestion\[aria-selected="true"\]/);
});
test("FORM 25 product cards do not repeat discount information and expose named actions",()=>{
 const html=read("index.html");
 const start=html.indexOf("function productCardHTML");
 const end=html.indexOf("function renderFlashSaleProducts",start);
 const card=html.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(card,/aria-label="পণ্যের বিস্তারিত: \$\{esc\(p\.name\)\}"/);
 assert.match(card,/aria-label="\$\{out\?"স্টকে নেই: ":"কার্টে যোগ করুন: "\}\$\{esc\(p\.name\)\}"/);
 assert.ok(card.includes("স্টকে আছে"));
 assert.ok(!card.includes('class="old-price-row"'),"discount details are only shown once");
});
test("FORM 25 PWA and customer pages use the same grocery brand color",()=>{
 const html=read("index.html"),manifest=JSON.parse(read("manifest.webmanifest")),server=read("backend/server.js");
 assert.match(html,/<meta name="theme-color" content="#14532D">/);
 assert.equal(manifest.theme_color,"#14532D");
 assert.equal(manifest.background_color,"#F5F8F5");
 assert.match(server,/groceryThemeMeta/);
 assert.match(server,/#14532D/);
});
test("FORM 25 smoke suite checks the theme, bag and customer page after deploy",()=>{
 const smoke=read("scripts/production-smoke.js"),tests=read("backend/security/production-smoke.test.js");
 for(const name of ["professional grocery theme asset","branded bag packing assets","PWA grocery brand colors","customer category page theme injection"]){
  assert.ok(smoke.includes(name),name);
  assert.ok(tests.includes("/manifest.webmanifest")&&tests.includes("/pages/store-categories.html"),"production smoke fixture serves the PWA manifest and customer category page");
 }
 assert.match(smoke,/home\.body\.includes\(groceryThemeHref\)/);
});
test("FORM 25 versioned design asset and PWA shell cache are aligned",()=>{
 const html=read("index.html"),server=read("backend/server.js"),sw=read("service-worker.js");
 assert.match(html,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(server,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(sw,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(sw,/bazar-ghor-pwa-v90-form25-a11y-search/);
});
