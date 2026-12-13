"use strict";
const fs=require("node:fs");
const path=require("node:path");
const zlib=require("node:zlib");
const ROOT=path.resolve(__dirname,"..");
const LIMITS={html:260*1024,css:140*1024,js:110*1024,gzip:180*1024};
const CSS=[
 "assets/css/cart-bag-animation-v2.css","assets/customer-auth.css","assets/css/storefront-theme.css",
 "assets/css/page-transitions.css","assets/css/mobile-sticky-buybar.css","assets/css/universal-form-experience.css",
 "assets/css/mobile-search-dock.css","assets/css/product-wishlist-layout.css","assets/css/mobile-performance.css",
 "assets/css/storefront-clean-home.css","assets/css/responsive-nav.css","assets/css/storefront-interaction-polish.css",
 "assets/css/futuristic-motion-system.css","assets/css/form15-performance-polish.css","assets/css/brand-system.css"
];
const JS=[
 "pwa-install.js","assets/performance.js","assets/seo.js","assets/password-visibility.js",
 "assets/js/home-hero-carousel.js","assets/js/futuristic-motion-system.js","assets/js/cart-bag-animation.js",
 "assets/js/mobile-search-dock.js","assets/js/page-transitions.js","assets/js/universal-3d-experience.js",
 "assets/js/universal-form-experience.js","assets/js/responsive-primary-nav.js","assets/js/assistant-loader.js"
];
function readMany(items){return items.map(file=>{const p=path.join(ROOT,file);if(!fs.existsSync(p))throw new Error("Missing performance asset: "+file);return fs.readFileSync(p);});}
function sum(buffers){return buffers.reduce((n,b)=>n+b.length,0);}
function report(label,actual,limit){const pass=actual<=limit;process.stdout.write((pass?"[PASS] ":"[FAIL] ")+label+": "+(actual/1024).toFixed(1)+" KB / "+(limit/1024).toFixed(1)+" KB\n");return pass;}
try{
 const html=fs.readFileSync(path.join(ROOT,"index.html"));
 const css=readMany(CSS),js=readMany(JS);
 const gzip=zlib.gzipSync(Buffer.concat([html,...css,...js]),{level:9});
 const passed=[
  report("Homepage HTML",html.length,LIMITS.html),
  report("Critical CSS",sum(css),LIMITS.css),
  report("Initial JavaScript",sum(js),LIMITS.js),
  report("Combined gzip payload",gzip.length,LIMITS.gzip)
 ];
 if(passed.some(x=>!x)){process.stderr.write("Reduce or defer assets before merge.\n");process.exitCode=1;}
 else process.stdout.write("All initial-load source budgets passed. These are not Lighthouse scores.\n");
}catch(error){process.stderr.write("Performance budget failed: "+error.message+"\n");process.exitCode=1;}
