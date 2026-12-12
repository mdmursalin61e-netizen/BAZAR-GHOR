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
 assert.match(nav,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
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
 assert.match(animation,/bgh-flight-bag/);assert.match(animation,/bgh-flight-item/);
 assert.match(animation,/function getCartTarget/);assert.match(animation,/prefers-reduced-motion/);
 assert.match(animation,/flight\.finished/);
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
 assert.ok(brand.includes("Hind Siliguri"));
 assert.ok(brand.includes("family=Inter:wght@400;500;600;700;800;900"));
 assert.match(css,/html body #productList \.product:hover/);
 assert.match(css,/prefers-reduced-motion/);
 assert.match(bag,/getCartTarget/);
 assert.match(bag,/bgh-flight-bag/);
});


test("bag animation builds an opening bag and flies it toward the cart target",async()=>{
 const vm=require("node:vm");
 const source=read("assets/js/cart-bag-animation.js");
 const timers=[];
 class FakeElement{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.style={};this.dataset={};this.attributes={};this.className="";this.isConnected=false;this.currentSrc="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";this.src=this.currentSrc;}
  get classList(){const self=this;return{
   add(...names){const set=new Set(self.className.split(/\s+/).filter(Boolean));names.forEach(n=>set.add(n));self.className=[...set].join(" ");},
   remove(...names){const set=new Set(self.className.split(/\s+/).filter(Boolean));names.forEach(n=>set.delete(n));self.className=[...set].join(" ");},
   contains(name){return self.className.split(/\s+/).includes(name);}
  };}
  appendChild(child){child.parentNode=this;child.isConnected=true;this.children.push(child);return child;}
  append(...children){children.forEach(child=>this.appendChild(child));}
  setAttribute(key,value){this.attributes[key]=value;}
  getBoundingClientRect(){return this.rect||{left:20,top:30,width:100,height:80};}
  closest(selector){return this.closestMap&&this.closestMap[selector]||null;}
  querySelector(selector){
   if(this.queryMap&&this.queryMap[selector])return this.queryMap[selector];
   for(const child of this.children){if(selector[0]==="."&&child.classList.contains(selector.slice(1)))return child;const found=child.querySelector(selector);if(found)return found;}
   return null;
  }
  remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(x=>x!==this);}
  animate(frames,options){this.animation={frames,options};return{finished:Promise.resolve()};}
 }
 const cartIcon=new FakeElement("span");cartIcon.rect={left:300,top:560,width:26,height:26};
 const badge=new FakeElement("b");badge.attributes["data-bgh-cart-count"]="";cartIcon.appendChild(badge);
 const image=new FakeElement("img");
 const imageWrap=new FakeElement("div");imageWrap.rect={left:40,top:150,width:160,height:150};imageWrap.queryMap={".product-img-wrap img":image};
 const card=new FakeElement("article");card.queryMap={".product-img-wrap":imageWrap,".product-img-wrap img":image};
 const button={closest(selector){return selector===".product"?card:null;},getBoundingClientRect(){return{left:50,top:300,width:80,height:35};}};
 const body=new FakeElement("body");
 const document={
  body,
  querySelector(selector){if(selector==="#bghPrimaryNav [data-bgh-nav='cart'] .bgh-nav-icon")return cartIcon;return null;},
  getElementById(){return null;},
  createElement(tag){return new FakeElement(tag);}
 };
 const window={__BGH_BAG_ANIMATION_READY:false,matchMedia(){return{matches:false};}};
 const context={window,document,setTimeout(fn){timers.push(fn);return timers.length;},Promise,console};
 vm.runInNewContext(source,context);
 window.bazarShowPackingAnimation({id:7},button);
 const layer=body.children.find(x=>x.classList.contains("bgh-bag-animation-layer"));
 assert.ok(layer,"animation layer appended");
 const bag=layer.querySelector(".bgh-flight-bag");
 assert.ok(bag,"shopping bag created");
 assert.ok(bag.classList.contains("is-opening"),"bag begins opening");
  const enter=timers.shift();enter();
  assert.ok(bag.querySelector(".bgh-flight-item").classList.contains("is-inside"),"product enters the bag");
  const close=timers.shift();close();
  assert.ok(bag.classList.contains("is-closing"),"bag visibly closes after the product enters");
  const flight=timers.shift();flight();
  assert.ok(bag.animation,"closed bag flight animation starts toward cart");
 await Promise.resolve();await Promise.resolve();
 assert.equal(layer.isConnected,false,"animation layer is removed after the flight");
 assert.ok(cartIcon.classList.contains("bgh-cart-arrive"),"cart icon reacts when the bag arrives");
});
