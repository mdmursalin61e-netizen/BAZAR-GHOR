"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
function lum(hex){const v=hex.replace("#","").match(/.{2}/g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test("FORM 15 selected brand color pairs pass WCAG AA normal text contrast",()=>{
 for(const [fg,bg] of [["#111827","#ffffff"],["#374151","#f8fafc"],["#ffffff","#b83b17"],["#ffffff","#0f4c4a"],["#166534","#dcfce7"],["#854d0e","#fef3c7"],["#991b1b","#fee2e2"],["#1e40af","#dbeafe"]]) assert.ok(contrast(fg,bg)>=4.5,fg+" on "+bg);
});
test("FORM 15 homepage keeps one accessible five-item SVG navigation",()=>{
 const html=read("index.html"),nav=html.match(/<nav id="bghPrimaryNav"[\s\S]*?<\/nav>/),css=read("assets/css/responsive-nav.css"),js=read("assets/js/responsive-primary-nav.js");
 assert.ok(nav);for(const key of ["home","categories","cart","notifications","account"])assert.equal((nav[0].match(new RegExp('data-bgh-nav="'+key+'"',"g"))||[]).length,1);
 assert.equal((html.match(/id="bghPrimaryNav"/g)||[]).length,1);assert.match(css,/repeat\(5,minmax\(0,1fr\)\)/);assert.match(js,/createElementNS/);assert.match(js,/unread-count/);
});
test("FORM 15 shared CSS avoids remote fonts, blur and large mobile text regressions",()=>{
 const brand=read("assets/css/brand-system.css"),css=read("assets/css/form15-performance-polish.css"),home=read("index.html");
 assert.doesNotMatch(brand,/fonts\.googleapis\.com|fonts\.gstatic\.com/);assert.doesNotMatch(home,/fonts\.googleapis\.com|fonts\.gstatic\.com/);
 assert.match(css,/backdrop-filter:none!important/);assert.match(css,/box-shadow:none!important/);assert.match(css,/perspective:none!important/);assert.match(css,/font-size:15px!important/);assert.match(css,/min-height:44px/);
});
test("FORM 15 motion guard has no scroll listeners or animation frame loops",()=>{
 const js=read("assets/js/futuristic-motion-system.js");for(const key of ["deviceMemory","hardwareConcurrency","saveData","effectiveType","prefers-reduced-motion","IntersectionObserver","PerformanceObserver"])assert.ok(js.includes(key));
 assert.doesNotMatch(js,/requestAnimationFrame|addEventListener\(["']scroll|setInterval/);
});
test("FORM 15 design guide is protected by the server Admin page guard and shown only to Super Admin",()=>{
 const server=read("backend/server.js"),dashboard=read("pages/dashboard.html"),workspace=read("assets/js/admin-dashboard-workspace.js"),permissions=require("./permissions");
 assert.match(server,/"design-system\.html"/);assert.match(server,/async function requireAdminPage/);assert.match(dashboard,/design-system\.html/);assert.match(workspace,/design-system/);
 assert.equal(permissions.canAccessAdminPage("admin","design-system.html"),true);assert.equal(permissions.canAccessAdminPage("manager","design-system.html"),false);
});
test("FORM 15 preserves the latest text plus voice assistant and synchronizes its cache",()=>{
 const html=read("index.html"),worker=read("service-worker.js"),widget=read("assets/js/assistant-widget.js");
 assert.match(html,/assistant-loader\.js\?v=20261213-text-and-voice-chat-3/);assert.match(widget,/bghAssistantTextInput/);assert.match(widget,/bghAssistantTextSend/);
 const server=read("backend/server.js");assert.match(server,/assistant-loader\.js\?v=20261213-text-and-voice-chat-3/);
 assert.match(worker,/bazar-ghor-pwa-v88-form22-compact-nav/);assert.match(worker,/assistant-widget\.js\?v=20261213-text-and-voice-chat-3/);
});


test("FORM 22 mobile navigation keeps all five destinations in one compact row",()=>{
 const html=read("index.html");
 const css=read("assets/css/responsive-nav.css");
 const worker=read("service-worker.js");
 const server=read("backend/server.js");
 const start=html.indexOf('<nav id="bghPrimaryNav"');
 const end=html.indexOf("</nav>",start);
 const nav=html.slice(start,end+6);
 assert.ok(start>=0&&end>start,"homepage includes the shared navigation");
 for(const key of ["home","categories","cart","notifications","account"]){
  assert.equal(nav.split('data-bgh-nav="'+key+'"').length-1,1);
 }
 assert.equal(html.split('id="bghPrimaryNav"').length-1,1);
 assert.ok(css.includes("grid-template-columns:repeat(5,minmax(0,1fr))!important"));
 assert.ok(css.includes("grid-template-rows:minmax(0,1fr)!important"));
 assert.ok(css.includes("height:calc(58px + env(safe-area-inset-bottom))!important"));
 assert.ok(css.includes("white-space:nowrap!important"));
 assert.ok(css.includes("font-size:clamp(8px,2.5vw,10px)!important"));
 assert.ok(css.includes("padding-bottom:calc(66px + env(safe-area-inset-bottom))!important"));
 assert.ok(worker.includes("bazar-ghor-pwa-v88-form22-compact-nav"));
 assert.ok(worker.includes("responsive-nav.css?v=20261213-form22-compact-nav-1"));
 assert.ok(server.includes("responsive-nav.css?v=20261213-form22-compact-nav-1"));
 assert.ok(server.includes("responsive-primary-nav.js?v=20261213-form22-compact-nav-1"));
});
