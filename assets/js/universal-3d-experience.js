/* BAZAR GHOR — adaptive WebGL + 3D interaction engine. Never intercepts business actions. */
(function(){
"use strict";
if(window.__BGH_UNIVERSAL_3D_V1)return;
window.__BGH_UNIVERSAL_3D_V1=true;
const doc=document,root=doc.documentElement;
const reduced=!!(matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
const mobile=!!(matchMedia&&matchMedia("(max-width:760px), (hover:none) and (pointer:coarse)").matches);
const fine=!!(matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches);
let mode=mobile?"lite":"ultra";
if(!mobile){try{mode=localStorage.getItem("bgh-motion-mode")==="lite"?"lite":"ultra"}catch(e){}}
if(mode==="lite")root.classList.add("bgh-ultra-lite");
function addStage(){
 if(reduced||mobile||mode==="lite"||doc.getElementById("bgh-webgl-stage"))return;
 const canvas=doc.createElement("canvas");canvas.id="bgh-webgl-stage";canvas.setAttribute("aria-hidden","true");
 (doc.body||doc.documentElement).prepend(canvas);
 const gl=canvas.getContext("webgl",{alpha:true,antialias:false,powerPreference:"low-power"})||canvas.getContext("experimental-webgl");
 if(!gl)return;
 const vertex="attribute vec2 p; varying vec2 v; void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
 const fragment="precision mediump float; varying vec2 v; uniform float t; uniform vec2 m; uniform float s; uniform float q; void main(){vec2 uv=v; float aspect=1.0; vec2 p=(uv-.5)*vec2(aspect,1.); p.x+=(m.x-.5)*.045; p.y+=(m.y-.5)*.035; p.y+=s*.08; float grid=max(1.0,q); vec2 g=abs(fract(p*vec2(24.,18.)*grid)-.5); float lines=1.0-smoothstep(.475,.5,min(g.x,g.y)); float horizon=smoothstep(.25,.9,uv.y); float pulse=.5+.5*sin(t*.55+length(p)*12.); float glow=exp(-length(p-vec2((m.x-.5)*.35,(m.y-.5)*.22)) * 5.); float a=(lines*.16+glow*.08+pulse*.018)*horizon; vec3 c=mix(vec3(.10,.55,.78),vec3(.36,.35,.86),uv.x); gl_FragColor=vec4(c,a);}";
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))return null;return sh}
 const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);if(!vs||!fs)return;
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
 gl.useProgram(program);const loc=gl.getAttribLocation(program,"p");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const timeLoc=gl.getUniformLocation(program,"t"),mouseLoc=gl.getUniformLocation(program,"m"),scrollLoc=gl.getUniformLocation(program,"s"),qualityLoc=gl.getUniformLocation(program,"q");
 let mx=.5,my=.5,scroll=0,raf=0,visible=true,last=0;
 function resize(){const dpr=mode==="lite"?.75:Math.min(window.devicePixelRatio||1,1.25);canvas.width=Math.max(1,Math.floor(innerWidth*dpr));canvas.height=Math.max(1,Math.floor(innerHeight*dpr));gl.viewport(0,0,canvas.width,canvas.height)}
 function draw(now){raf=0;if(!visible||doc.hidden)return;if(now-last<32){raf=requestAnimationFrame(draw);return}last=now;gl.uniform1f(timeLoc,now*.001);gl.uniform2f(mouseLoc,mx,my);gl.uniform1f(scrollLoc,scroll);gl.uniform1f(qualityLoc,mode==="lite"?.65:1.0);gl.drawArrays(gl.TRIANGLES,0,6);raf=requestAnimationFrame(draw)}
 function start(){if(!raf&&visible&&!doc.hidden)raf=requestAnimationFrame(draw)}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0}
 window.addEventListener("pointermove",e=>{mx=e.clientX/Math.max(1,innerWidth);my=1-e.clientY/Math.max(1,innerHeight)},{passive:true});
 window.addEventListener("scroll",()=>{scroll=Math.min(1,scrollY/Math.max(1,doc.documentElement.scrollHeight-innerHeight))},{passive:true});
 window.addEventListener("resize",resize,{passive:true});doc.addEventListener("visibilitychange",()=>doc.hidden?stop():start());
 if("IntersectionObserver"in window){const io=new IntersectionObserver(es=>{visible=es.some(x=>x.isIntersecting);visible?start():stop()});io.observe(canvas)}
 resize();start();
}
function addToggle(){
 if(mobile)return;
 const host=doc.querySelector(".market-header nav,.market-header .header-actions,header nav,.cart-header-inner,.admin-topbar,.topbar,.navbar")||doc.querySelector("header");
 if(!host||doc.getElementById("bghMotionToggle"))return;
 const btn=doc.createElement("button");btn.type="button";btn.id="bghMotionToggle";btn.className="bgh-motion-toggle";btn.setAttribute("aria-label","Toggle motion quality");
 btn.innerHTML='<i aria-hidden="true"></i><span>3D · '+(mode==="ultra"?"ULTRA":"LITE")+'</span>';
 btn.addEventListener("click",()=>{mode=mode==="ultra"?"lite":"ultra";root.classList.toggle("bgh-ultra-lite",mode==="lite");btn.querySelector("span").textContent="3D · "+mode.toUpperCase();try{localStorage.setItem("bgh-motion-mode",mode)}catch(e){}});
 host.appendChild(btn);
}
function tilt(){
 if(!fine||reduced||mode==="lite")return;
 const selector=".product,.service-card,.category-card,.home-category-card,.card,.form-card,.dashboard-card,.stat-card,.panel,.order-card,.review-card,.settings-card,.market-hero,#marketHeroCarousel,.hero,.welcome";
 let active=null;
 doc.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch")return;
  const el=e.target instanceof Element?e.target.closest(selector):null;
  if(el!==active){if(active){active.classList.remove("bgh-tilt-active");active.style.removeProperty("--bgh-tilt-x");active.style.removeProperty("--bgh-tilt-y")}active=el;if(active)active.classList.add("bgh-tilt-active")}
  if(!el)return;
  const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  el.classList.add("bgh-tilt-surface");el.style.setProperty("--bgh-tilt-x",((x-.5)*5).toFixed(2)+"deg");el.style.setProperty("--bgh-tilt-y",((.5-y)*4).toFixed(2)+"deg");el.style.setProperty("--bgh-glare-x",(x*100)+"%");el.style.setProperty("--bgh-glare-y",(y*100)+"%");
 },{passive:true});
 doc.addEventListener("pointerout",e=>{if(!active)return;if(e.relatedTarget instanceof Node&&active.contains(e.relatedTarget))return;active.classList.remove("bgh-tilt-active");active.style.removeProperty("--bgh-tilt-x");active.style.removeProperty("--bgh-tilt-y");active=null},{passive:true});
}
function cursor(){
 if(!fine||reduced)return;
 const ring=doc.createElement("div"),core=doc.createElement("div");ring.className="bgh-cyber-cursor";core.className="bgh-cyber-core";ring.dataset.label="";doc.body.append(ring,core);
 let x=-100,y=-100,rx=x,ry=y,raf=0;
 function move(){raf=0;rx+=(x-rx)*.22;ry+=(y-ry)*.22;ring.style.transform="translate3d("+(rx-17)+"px,"+(ry-17)+"px,0)";core.style.transform="translate3d("+(x-2.5)+"px,"+(y-2.5)+"px,0)";if(Math.abs(x-rx)>.25||Math.abs(y-ry)>.25)raf=requestAnimationFrame(move)}
 function schedule(){if(!raf)raf=requestAnimationFrame(move)}
 doc.addEventListener("pointermove",e=>{x=e.clientX;y=e.clientY;ring.classList.add("is-visible");core.classList.add("is-visible");const el=e.target instanceof Element?e.target.closest("[data-cursor],.add-btn,.detail-add-btn,.buy-now-btn,.view-btn,a,button"):null;ring.dataset.label=el?(el.dataset.cursor||(el.matches(".add-btn,.detail-add-btn,.buy-now-btn")?"ADD":el.matches(".view-btn")?"VIEW":"OPEN")):"";ring.classList.toggle("is-active",!!el);schedule()},{passive:true});
 doc.addEventListener("pointerleave",()=>{ring.classList.remove("is-visible");core.classList.remove("is-visible");if(raf)cancelAnimationFrame(raf);raf=0});
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden&&raf){cancelAnimationFrame(raf);raf=0}});
}
function effects(){
 if(fine)doc.addEventListener("pointerdown",e=>{
  if(reduced||mode==="lite"||!e.isPrimary)return;
  const target=e.target instanceof Element?e.target.closest("button,a,[role=button]"):null;if(!target)return;
  const ripple=doc.createElement("span");ripple.className="bgh-ripple";ripple.style.left=e.clientX+"px";ripple.style.top=e.clientY+"px";doc.body.appendChild(ripple);setTimeout(()=>ripple.remove(),650);
  if(target.matches(".add-btn,.detail-add-btn,.buy-now-btn")){
   const from=target.getBoundingClientRect(),cart=doc.querySelector(".cart-link,.market-cart,[href*='cart'],#cartCount,.cart-icon");
   if(cart){const to=cart.getBoundingClientRect(),orb=doc.createElement("span");orb.className="bgh-fly-orb";orb.style.left=(from.left+from.width/2)+"px";orb.style.top=(from.top+from.height/2)+"px";doc.body.appendChild(orb);requestAnimationFrame(()=>{orb.style.transform="translate3d("+(to.left+to.width/2-from.left-from.width/2)+"px,"+(to.top+to.height/2-from.top-from.height/2)+"px,0) scale(.35)";orb.style.opacity="0"});setTimeout(()=>orb.remove(),750);cart.classList.remove("bgh-cart-pulse");void cart.offsetWidth;cart.classList.add("bgh-cart-pulse")}
  }
 },{passive:true});
 const revealSelector=".product,.service-card,.category-card,.home-category-card,.card,.form-card,.dashboard-card,.stat-card,.panel,.order-card,.review-card,.settings-card,.market-section,.market-section-heading";
 if(!mobile&&!reduced&&"IntersectionObserver"in window){
  const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("bgh-revealed");io.unobserve(e.target)}}),{threshold:.07,rootMargin:"0px 0px -24px 0px"});
  const watch=node=>{if(!(node instanceof Element))return;if(node.matches(revealSelector)){node.classList.add("bgh-reveal");io.observe(node)}node.querySelectorAll?.(revealSelector).forEach(el=>{el.classList.add("bgh-reveal");io.observe(el)})};
  watch(doc.body);
  if("MutationObserver"in window)new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(watch))).observe(doc.body,{childList:true,subtree:true});
 }
 doc.addEventListener("focusin",e=>{const el=e.target;if(el instanceof HTMLElement&&el.matches("input,textarea,select"))el.closest(".field,.form-group,.form-row,.input-group")?.classList.add("bgh-form-focus")});
 doc.addEventListener("focusout",e=>{const el=e.target;if(el instanceof HTMLElement)el.closest(".bgh-form-focus")?.classList.remove("bgh-form-focus")});
 doc.addEventListener("animationend",e=>{if(e.target.classList?.contains("bgh-cart-pulse"))e.target.classList.remove("bgh-cart-pulse")});
}

/* BAZAR GHOR bilingual interface helper — visual/text-only; never changes form values or business data. */
function addLanguageToggle(){
 if(doc.getElementById("bghLanguageToggle"))return;
 const pairs=[
 ["Home","হোম"],["Shop","শপ"],["Categories","ক্যাটাগরি"],["Search","খুঁজুন"],["Cart","কার্ট"],["Account","অ্যাকাউন্ট"],["My Account","আমার অ্যাকাউন্ট"],["Wishlist","ইচ্ছেতালিকা"],["Notifications","নোটিফিকেশন"],["Orders","অর্ডার"],["Track Order","অর্ডার ট্র্যাক"],["Order Tracking","অর্ডার ট্র্যাকিং"],["Customer Support","কাস্টমার সাপোর্ট"],["Contact Us","যোগাযোগ করুন"],["About Us","আমাদের সম্পর্কে"],["FAQ","সাধারণ জিজ্ঞাসা"],["Login","লগইন"],["Sign In","সাইন ইন"],["Register","রেজিস্ট্রেশন"],["Sign Up","নিবন্ধন"],["Logout","লগআউট"],["Dashboard","ড্যাশবোর্ড"],["Admin","অ্যাডমিন"],["Supplier","সাপ্লায়ার"],["Products","পণ্যসমূহ"],["Product","পণ্য"],["Categories","ক্যাটাগরি"],["Price","দাম"],["Quantity","পরিমাণ"],["Available","স্টকে আছে"],["Out of Stock","স্টক শেষ"],["Add to Cart","কার্টে যোগ করুন"],["Buy Now","এখনই কিনুন"],["View Details","বিস্তারিত দেখুন"],["Details","বিস্তারিত"],["Description","বর্ণনা"],["Reviews","রিভিউ"],["Rating","রেটিং"],["Sort By","সাজান"],["Filter","ফিল্টার"],["Clear","মুছুন"],["Apply","প্রয়োগ করুন"],["Save","সংরক্ষণ করুন"],["Cancel","বাতিল"],["Delete","মুছে ফেলুন"],["Edit","সম্পাদনা"],["Update","আপডেট"],["Submit","জমা দিন"],["Continue","চালিয়ে যান"],["Back","ফিরে যান"],["Next","পরবর্তী"],["Close","বন্ধ করুন"],["Loading...","লোড হচ্ছে..."],["Please wait...","অনুগ্রহ করে অপেক্ষা করুন..."],["No products found","কোনো পণ্য পাওয়া যায়নি"],["Order Summary","অর্ডারের সারাংশ"],["Checkout","চেকআউট"],["Complete Your Order","আপনার অর্ডার সম্পন্ন করুন"],["Delivery Address","ডেলিভারি ঠিকানা"],["Payment Method","পেমেন্ট পদ্ধতি"],["Cash on Delivery","ক্যাশ অন ডেলিভারি"],["Place Order","অর্ডার নিশ্চিত করুন"],["Order Placed","অর্ডার সম্পন্ন হয়েছে"],["Subtotal","সাবটোটাল"],["Delivery Charge","ডেলিভারি চার্জ"],["Total","সর্বমোট"],["Name","নাম"],["Email","ইমেইল"],["Phone","ফোন"],["Address","ঠিকানা"],["Password","পাসওয়ার্ড"],["Confirm Password","পাসওয়ার্ড নিশ্চিত করুন"],["Message","বার্তা"],["Send","পাঠান"],["Help","সহায়তা"],["Settings","সেটিংস"],["Reports","রিপোর্ট"],["Analytics","অ্যানালিটিক্স"],["Inventory","ইনভেন্টরি"],["Customers","কাস্টমার"],["Delivery","ডেলিভারি"],["Shipping","শিপিং"],["Returns","রিটার্ন"],["Privacy Policy","গোপনীয়তা নীতি"],["Terms & Conditions","শর্তাবলি"],["English","ইংরেজি"],["বাংলা","বাংলা"],["Flash Sale","ফ্ল্যাশ সেল"],["Featured Products","নির্বাচিত পণ্য"],["Top Products","সেরা পণ্য"],["Best Sellers","সর্বাধিক বিক্রিত"],["New Arrivals","নতুন পণ্য"],["Popular Categories","জনপ্রিয় ক্যাটাগরি"],["Shop Now","এখনই কিনুন"],["View All","সব দেখুন"],["See More","আরও দেখুন"],["Your Cart","আপনার কার্ট"],["Shopping Cart","শপিং কার্ট"],["Cart is empty","কার্ট খালি"],["Continue Shopping","কেনাকাটা চালিয়ে যান"],["Remove","সরান"],["Increase Quantity","পরিমাণ বাড়ান"],["Decrease Quantity","পরিমাণ কমান"],["Order History","অর্ডারের ইতিহাস"],["Order Status","অর্ডারের অবস্থা"],["Pending","অপেক্ষমাণ"],["Processing","প্রক্রিয়াধীন"],["Shipped","পাঠানো হয়েছে"],["Delivered","ডেলিভারি সম্পন্ন"],["Cancelled","বাতিল"],["Payment Status","পেমেন্টের অবস্থা"],["Cash on Delivery (COD)","ক্যাশ অন ডেলিভারি (COD)"],["bKash","বিকাশ"],["Nagad","নগদ"],["Mobile Banking","মোবাইল ব্যাংকিং"],["Verify Payment","পেমেন্ট যাচাই করুন"],["Transaction ID","ট্রানজ্যাকশন আইডি"],["Customer Name","গ্রাহকের নাম"],["Customer Phone","গ্রাহকের ফোন"],["Business Account","ব্যবসায়িক অ্যাকাউন্ট"],["Customer Account","গ্রাহক অ্যাকাউন্ট"],["Store","স্টোর"],["My Store","আমার স্টোর"],["Seller","বিক্রেতা"],["Manage Products","পণ্য পরিচালনা"],["Manage Orders","অর্ডার পরিচালনা"],["Order Management","অর্ডার ব্যবস্থাপনা"],["Product Management","পণ্য ব্যবস্থাপনা"],["Add Product","পণ্য যোগ করুন"],["Add New Product","নতুন পণ্য যোগ করুন"],["Upload Image","ছবি আপলোড করুন"],["Choose File","ফাইল নির্বাচন করুন"],["No data found","কোনো তথ্য পাওয়া যায়নি"],["Search products","পণ্য খুঁজুন"],["Search here...","এখানে খুঁজুন..."],["Enter your name","আপনার নাম লিখুন"],["Enter your phone","আপনার ফোন নম্বর লিখুন"],["Enter your address","আপনার ঠিকানা লিখুন"],["Order Details","অর্ডারের বিস্তারিত"],["Track Your Order","আপনার অর্ডার ট্র্যাক করুন"],["Estimated Delivery","সম্ভাব্য ডেলিভারি"],["Thank You!","ধন্যবাদ!"],["Order Successful","অর্ডার সফল হয়েছে"],["Something went wrong","কিছু একটা সমস্যা হয়েছে"],["Try Again","আবার চেষ্টা করুন"],["Network Error","নেটওয়ার্ক সমস্যা"],["Connection lost","সংযোগ বিচ্ছিন্ন"],["Welcome","স্বাগতম"],["Welcome Back","আবারও স্বাগতম"],["Create Account","অ্যাকাউন্ট তৈরি করুন"],["Forgot Password?","পাসওয়ার্ড ভুলে গেছেন?"]
 ];
 const bnToEn=new Map(pairs.map(([en,bn])=>[bn,en]));
 const enToBn=new Map(pairs.map(([en,bn])=>[en,bn]));
 let lang="bn";
 try{lang=localStorage.getItem("bgh-language")==="en"?"en":"bn"}catch(e){}
 const button=doc.createElement("button");
 button.id="bghLanguageToggle";button.type="button";button.className="bgh-language-toggle";
 button.setAttribute("aria-label","Change website language");
 button.innerHTML='<span aria-hidden="true">文</span><span class="bgh-language-label"></span>';
 function translateNode(node){
  if(!node||node.nodeType!==Node.TEXT_NODE)return;
  const raw=node.nodeValue,trim=raw.trim();if(!trim||trim.length>110)return;
  const map=lang==="bn"?enToBn:bnToEn;
  const replacement=map.get(trim);
  if(replacement)node.nodeValue=raw.replace(trim,replacement);
 }
 function applyLanguage(){
  lang=lang==="bn"?"en":"bn";
  try{localStorage.setItem("bgh-language",lang)}catch(e){}
  root.lang=lang;
  button.querySelector(".bgh-language-label").textContent=lang==="bn"?"English":"বাংলা";
  button.setAttribute("aria-label",lang==="bn"?"Switch to English":"বাংলায় পরিবর্তন করুন");
  // Only translate exact, known interface phrases. Inputs, placeholders, values, scripts and editable areas are excluded.
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){
   const p=n.parentElement;if(!p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle"))return NodeFilter.FILTER_REJECT;
   return NodeFilter.FILTER_ACCEPT;
  }});
  let n;while((n=walker.nextNode()))translateNode(n);
  doc.querySelectorAll("[aria-label],[title]").forEach(el=>{
   ["aria-label","title"].forEach(attr=>{const v=el.getAttribute(attr);const map=lang==="bn"?enToBn:bnToEn;if(map.has(v))el.setAttribute(attr,map.get(v))});
  });
 }
 button.addEventListener("click",applyLanguage);
 button.querySelector(".bgh-language-label").textContent=lang==="bn"?"English":"বাংলা";
 // Apply the saved/default language immediately on first render.
 if(lang==="bn"){
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
  let n;while((n=walker.nextNode())){const v=n.nodeValue.trim();if(enToBn.has(v))n.nodeValue=n.nodeValue.replace(v,enToBn.get(v))}
 }
 const host=doc.querySelector(".market-header .header-actions,.market-header nav,header nav,.header-nav,.admin-topbar,.topbar,header")||doc.body;
 host.appendChild(button);
 // Translate exact known phrases added later by product lists, dialogs and dashboards.
 if("MutationObserver"in window){
  const translateTree=node=>{
   if(!node)return;
   if(node.nodeType===Node.TEXT_NODE){translateNode(node);return}
   if(node.nodeType!==Node.ELEMENT_NODE)return;
   if(node.matches("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle"))return;
   const walker=doc.createTreeWalker(node,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
   let textNode;while((textNode=walker.nextNode()))translateNode(textNode);
  };
  const dynamicObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(translateTree)));
  dynamicObserver.observe(doc.body,{childList:true,subtree:true});
 }
 if(lang==="en"){
  // Restore English on reload by reversing the known Bengali phrases in the initially rendered page.
  const map=bnToEn,walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
  let n;while((n=walker.nextNode())){const v=n.nodeValue.trim();if(map.has(v))n.nodeValue=n.nodeValue.replace(v,map.get(v))}
 }
}

function init(){addStage();addToggle();tilt();cursor();effects();addLanguageToggle()}
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();