"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),read=file=>fs.readFileSync(path.join(root,file),"utf8");
test("shared motion timings are bounded and reduced motion is respected",()=>{
 const css=read("assets/css/motion-lite.css");assert.ok(css.includes("html.bgh-motion-disabled"));assert.match(css,/--bgh-motion-fast:220ms/);assert.match(css,/--bgh-motion-slow:520ms/);assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);assert.match(css,/\.product-skeleton/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.product-skeleton[\s\S]*?animation:none!important/);
 for(const m of css.matchAll(/animation:\s*[^;]+/g))assert.doesNotMatch(m[0],/infinite/i);
});
test("motion gates cover Save-Data, low memory, few cores, slow frames and scroll",()=>{
 const js=read("assets/js/motion-lite.js");["prefers-reduced-motion","saveData","deviceMemory","hardwareConcurrency","maxGap>45","longtask","function scrolling","bgh-motion-disabled","disableMotion"].forEach(term=>assert.ok(js.includes(term)));
});
test("cart animation follows cart save and cannot gate add-to-cart",()=>{
 const html=read("index.html"),start=html.indexOf("function addToCart(id, btn, skipAnimation=false)"),end=html.indexOf("function saveToWishlist",start),fn=html.slice(start,end);
 assert.ok(fn.indexOf("saveCart();")<fn.indexOf("BazarGhorMotion?.cartAdded"));assert.match(fn,/try\{window\.BazarGhorMotion\?\.cartAdded/);assert.match(html,/id="cartToastView"/);assert.match(html,/const detailAddButton=e.target.closest/);
});
test("order success UI follows successful existing order API response",()=>{
 const html=read("index.html"),start=html.indexOf("async function submitOrder(e)"),response=html.indexOf('const response = await api("/api/orders"',start),panel=html.indexOf('$("orderSuccessPanel").hidden=false;',response);
 assert.ok(response>start&&panel>response);assert.match(html,/id="orderSuccessNumber"/);assert.match(html,/href="\/pages\/track-order\.html"/);
});
test("Admin toast is based on newly returned active order IDs",()=>{
 const html=read("pages/orders.html");assert.match(html,/const currentIds = new Set\(allOrders\.map\(order => String\(order\.id\)\)\)/);assert.match(html,/adminNewOrderNotice\(addedCount\)/);
});
test("PWA v64 precaches versioned motion assets",()=>{
 const worker=read("service-worker.js");assert.match(worker,/bazar-ghor-pwa-v64-motion-lite/);assert.match(worker,/motion-lite\.css\?v=20261212-motion-lite-1/);assert.match(worker,/motion-lite\.js\?v=20261212-motion-lite-1/);
});
test("standalone cart quantity control calls optional feedback after render",()=>{
 const page=read("pages/cart.html");assert.match(page,/class="bgh-quantity-value"/);assert.match(page,/BazarGhorMotion\?\.quantityChanged\(item\.id\)/);assert.match(page,/motion-lite\.js\?v=20261212-motion-lite-1/);
});
test("frame sampler is finite and there is no setInterval polling",()=>{
 const js=read("assets/js/motion-lite.js");assert.match(js,/duration:520/);assert.match(js,/frames<5/);assert.doesNotMatch(js,/setInterval\s*\(/);
});
