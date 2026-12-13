"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
function luminance(hex){const rgb=hex.replace("#","").match(/.{2}/g).map(v=>parseInt(v,16)/255);const lin=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*lin[0]+.7152*lin[1]+.0722*lin[2];}
function contrast(a,b){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test("FORM 24 grocery palette keeps primary and action text readable",()=>{
 assert.ok(contrast("#FFFFFF","#14532D")>=4.5,"white on grocery green meets WCAG AA");
 assert.ok(contrast("#FFFFFF","#9C3414")>=4.5,"white on rust action meets WCAG AA");
 assert.ok(contrast("#193027","#F5F8F5")>=4.5,"body heading on page background meets WCAG AA");
});
test("FORM 24 customer design stylesheet is linked on homepage and injected after legacy styles",()=>{
 const html=read("index.html"),server=read("backend/server.js"),css=read("assets/css/bgh-professional-grocery-refresh.css");
 assert.match(html,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(server,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(server,/customerStyleLinks/);
 assert.match(css,/--bgh-grocery-forest:#14532D/);
 assert.match(css,/\.market-section-heading/);
 assert.match(css,/\.product-actions \.add-btn/);
 assert.match(css,/@media\(max-width:768px\)/);
});
test("FORM 24 lightweight branded bag is included on homepage and injected customer pages",()=>{
 const html=read("index.html"),server=read("backend/server.js"),bag=read("assets/css/cart-bag-animation-v2.css"),js=read("assets/js/cart-bag-animation.js");
 assert.match(html,/cart-bag-animation-v2\.css\?v=20261213-form26-mobile-1/);
 assert.match(html,/cart-bag-animation\.js\?v=20261213-form26-mobile-1/);
 assert.match(server,/cart-bag-animation-v2\.css\?v=20261213-form26-mobile-1/);
 assert.match(server,/cart-bag-animation\.js\?v=20261213-form26-mobile-1/);
 for(const selector of [".bgh-pack-stage",".bgh-pack-bag",".bgh-pack-handle",".bgh-pack-body",".bgh-pack-inset",".bgh-pack-item",".bgh-pack-bag.is-opening",".bgh-pack-bag.has-product",".bgh-pack-bag.is-closing"])assert.ok(bag.includes(selector),selector);
 assert.match(js,/window\.bazarShowPackingAnimation/);
 assert.match(js,/stage\.appendChild\(movingItem\)/);
 assert.match(js,/getCartTarget/);
});
test("FORM 24 low-power motion mode no longer hides the cart animation stage",()=>{
 const motion=read("assets/css/futuristic-motion-system.css"),bag=read("assets/css/cart-bag-animation-v2.css"),js=read("assets/js/futuristic-motion-system.js");
 assert.doesNotMatch(motion,/html\.bgh-motion-off\s+\.bgh-pack-stage\s*\{\s*display\s*:\s*none/);
 assert.match(bag,/\.bgh-pack-stage\{[\s\S]*?display:block!important/);
 assert.match(js,/prefers-reduced-motion/);
 assert.match(js,/deviceMemory/);
});
test("FORM 24 only runs packing motion after a valid cart update and leaves Buy Now behavior explicit",()=>{
 const html=read("index.html");
 const start=html.indexOf("function addToCart(id, btn, skipAnimation=false){");
 const end=html.indexOf("\nfunction saveToWishlist",start);
 assert.ok(start>=0&&end>start);
 const cart=html.slice(start,end);
 for(const marker of ["if(!p) return;","if(st<=0)","if(nextQty>st)","saveCart();","renderCart();","updateCartCount(true);","window.bazarShowPackingAnimation(p,btn)"])assert.ok(cart.includes(marker),marker);
 assert.ok(cart.indexOf("saveCart();")<cart.indexOf("window.bazarShowPackingAnimation(p,btn)"));
 assert.ok(cart.indexOf("renderCart();")<cart.indexOf("window.bazarShowPackingAnimation(p,btn)"));
 assert.match(html,/addToCart\(buyNow,null,true\)/);
});
test("FORM 24 PWA cache includes the current grocery palette and bag assets",()=>{
 const sw=read("service-worker.js"),pkg=read("package.json");
 assert.match(sw,/bazar-ghor-pwa-v91-form26-mobile-cart/);
 assert.match(sw,/bgh-professional-grocery-refresh\.css\?v=20261213-form25-a11y-1/);
 assert.match(sw,/cart-bag-animation-v2\.css\?v=20261213-form26-mobile-1/);
 assert.match(sw,/cart-bag-animation\.js\?v=20261213-form26-mobile-1/);
 assert.match(pkg,/form24-professional-grocery-refresh\.test\.js/);
});

test("FORM 26 keeps the complete branded bag animation visible on reduced-motion and mobile devices",()=>{
 const js=read("assets/js/cart-bag-animation.js"),css=read("assets/css/cart-bag-animation-v2.css");
 assert.doesNotMatch(js,/if\(reducedMotion\(\)\)\{pulseCart\(cart\);return;\}/);
 assert.match(js,/const duration=function\(ms\)/);
 assert.match(js,/const viewport=window\.visualViewport/);
 assert.match(js,/\[data-bgh-nav='cart'\]/);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/height:100dvh/);
 assert.match(css,/z-index:2147483000/);
 assert.match(css,/Keep the bag opening\/closing perceptible/);
});
test("FORM 26 asset cache versions are aligned across homepage, injected pages, PWA and smoke checks",()=>{
 const html=read("index.html"),server=read("backend/server.js"),sw=read("service-worker.js"),smoke=read("scripts/production-smoke.js");
 for(const source of [html,server,sw,smoke]){
  assert.match(source,/20261213-form26-mobile-1/);
 }
 assert.match(sw,/bazar-ghor-pwa-v91-form26-mobile-cart/);
});
