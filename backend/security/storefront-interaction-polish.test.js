"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
test("homepage loads interaction assets and calls animation after cart save",()=>{
 const home=read("index.html");
 assert.match(home,/storefront-interaction-polish\.css/);
 assert.match(home,/home-hero-carousel\.js/);
 assert.match(home,/cart-bag-animation\.js/);
 assert.match(home,/bazarShowPackingAnimation\(p,btn\)/);
 assert.doesNotMatch(home,/bazarShowPackingAnimation=function\(\)\{\s*return/);
});
test("mobile navigation is single bottom bar and legacy duplicate controls are hidden",()=>{
 const css=read("assets/css/storefront-interaction-polish.css"),nav=read("assets/css/responsive-nav.css");
 assert.match(css,/\.market-bottom-nav\{display:none!important\}/);
 assert.match(css,/\.market-actions > :not\(#bghPrimaryNav\)\{display:none!important\}/);
 assert.match(nav,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(nav,/@media\(min-width:769px\)/);
});
test("hero supports 3 slides, five-second autoplay, controls, swipe and reduced motion",()=>{
 const js=read("assets/js/home-hero-carousel.js"),css=read("assets/css/storefront-interaction-polish.css");
 assert.match(js,/AUTOPLAY_MS=5000/);assert.match(js,/slice\(0,3\)/);
 assert.match(js,/আগের ব্যানার/);assert.match(js,/পরের ব্যানার/);
 assert.match(js,/pointerdown/);assert.match(js,/pointerup/);assert.match(js,/swipeClickBlockedUntil/);assert.match(js,/aria-hidden/);
 assert.match(js,/prefers-reduced-motion/);assert.match(css,/bgh-hero-dot/);
});
test("hero uses only three active banners and does not delete additional banner records",()=>{
 const js=read("assets/js/home-hero-carousel.js"),api=read("backend/server.js"),manager=read("pages/banner-editor.html");
 assert.match(js,/filter\(b=>b&&b\.is_active!==false&&b\.id!=null\)\.slice\(0,3\)/);
 assert.match(api,/FROM hero_banners[\s\S]*?WHERE is_active = TRUE[\s\S]*?LIMIT 12/);
 assert.match(manager,/অতিরিক্ত ব্যানার রেকর্ড তালিকায় থাকবে/);
});
test("bag motion follows successful cart save and respects reduced motion",()=>{
 const home=read("index.html"),animation=read("assets/js/cart-bag-animation.js");
 assert.match(home,/saveCart\(\);[\s\S]*renderCart\(\);[\s\S]*bazarShowPackingAnimation\(p,btn\)/);
 assert.match(animation,/bgh-pack-bag/);assert.match(animation,/bgh-pack-item/);
 assert.match(animation,/function getCartTarget/);assert.match(animation,/prefers-reduced-motion/);
  assert.match(animation,/animation\.finished/);
});
test("Admin and customer identity text uses high-contrast styles",()=>{
 const admin=read("assets/css/admin-theme.css"),brand=read("assets/css/brand-system.css");
 assert.match(admin,/#adminName/);assert.match(admin,/#102d70/);
 assert.match(brand,/#accountDisplayName/);assert.match(brand,/market-brand-copy strong/);
});
test("existing COD, bKash and Nagad checkout integration stays present",()=>{
 const home=read("index.html");
 assert.match(home,/function submitOrder/);assert.match(home,/paymentMethod/);
 assert.match(home,/bKash|Nagad|COD/);
});


test("shared typography and desktop product hover feedback are explicitly styled",()=>{
 const brand=read("assets/css/brand-system.css"),css=read("assets/css/storefront-interaction-polish.css"),bag=read("assets/js/cart-bag-animation.js");
 assert.ok(brand.includes("--bgh-font-body:\"Hind Siliguri\",\"Inter\""));
 assert.ok(brand.includes("--bgh-font-latin:\"Inter\",\"Segoe UI\",Arial"));
 assert.match(css,/html body #productList \.product:hover/);
 assert.match(css,/prefers-reduced-motion/);
 assert.match(bag,/getCartTarget/);
 assert.match(bag,/bgh-pack-bag/);
});


test("premium cart packing animation moves to centre, packs product, closes and flies to cart",()=>{
 const home=read("index.html"),animation=read("assets/js/cart-bag-animation.js"),css=read("assets/css/cart-bag-animation-v2.css");
 assert.match(home,/cart-bag-animation-v2\.css/);
 assert.match(animation,/const viewport=window\.visualViewport/);\n assert.match(animation,/const centerX=viewLeft\+viewWidth\/2/);
 assert.match(animation,/bag\.classList\.add\("is-opening"\)/);
 assert.match(animation,/movingItem/);
 assert.match(animation,/bag\.classList\.add\("has-product"\)/);
 assert.match(animation,/bag\.classList\.add\("is-closing"\)/);
 assert.match(animation,/toCartX/);
 assert.match(animation,/pulseCart\(cart\)/);
 assert.match(css,/\.bgh-pack-body/);
 assert.match(css,/\.bgh-pack-bag\.is-opening/);
 assert.match(css,/\.bgh-pack-bag\.is-closing/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
