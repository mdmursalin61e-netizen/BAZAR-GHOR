"use strict";
(function(){
 const root=document.getElementById("marketHeroCarousel");
 if(!root||root.dataset.bghCarouselReady==="true")return;
 root.dataset.bghCarouselReady="true";
 const AUTOPLAY_MS=5000;
 const reduceMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const base=root.querySelector("[data-hero-slide]");
 if(!base)return;
 const content=[
  {k:"আপনার প্রতিদিনের অনলাইন বাজার",h:"আপনার পছন্দের সব পণ্য",b:"এক জায়গায়!",p:"ঘরের প্রয়োজন, ফ্যাশন ও টেক পণ্য—সহজে খুঁজুন, পছন্দ করুন, অর্ডার করুন।",cta:"পণ্য দেখুন",href:"#products",trust:"সহজ অর্ডার • COD সুবিধা • দেশজুড়ে কেনাকাটা"},
  {k:"পরিবারের প্রতিদিনের কেনাকাটা",h:"প্রয়োজনীয় জিনিস",b:"সহজে বেছে নিন!",p:"এক জায়গায় বিভিন্ন ক্যাটাগরির পণ্য দেখুন এবং নিজের পছন্দ অনুযায়ী বাছাই করুন।",cta:"ক্যাটাগরি দেখুন",href:"/pages/store-categories.html",trust:"সহজে খুঁজুন • পছন্দ করুন • অর্ডার করুন"},
  {k:"স্মার্ট কেনাকাটা, সবার জন্য",h:"পছন্দের পণ্য",b:"কার্টে রাখুন!",p:"পণ্যের বিস্তারিত দেখে কার্টে যোগ করুন, তারপর সুবিধামতো অর্ডার সম্পন্ন করুন।",cta:"সেরা পণ্য দেখুন",href:"#products",trust:"পণ্যের বিস্তারিত • কার্ট • সহজ অর্ডার"}
 ];
 function defaultSlide(i){
  const slide=base.cloneNode(true);slide.classList.remove("is-active");slide.classList.add("bgh-default-slide","bgh-default-slide-"+(i+1));slide.dataset.heroSlide="";
  const d=content[i],k=slide.querySelector(".bgh-static-kicker"),h=slide.querySelector(".bgh-static-hero-copy h2"),p=slide.querySelector(".bgh-static-hero-copy p"),cta=slide.querySelector(".bgh-static-hero-cta"),trust=slide.querySelector(".bgh-static-trust");
  if(k)k.textContent=d.k;
  if(h){h.replaceChildren(document.createTextNode(d.h+" "));const strong=document.createElement("strong");strong.textContent=d.b;h.appendChild(strong);}
  if(p)p.textContent=d.p;
  if(cta){cta.href=d.href;const arrow=document.createElement("span");arrow.textContent="›";arrow.setAttribute("aria-hidden","true");cta.replaceChildren(document.createTextNode(d.cta+" "),arrow);}
  if(trust)trust.textContent=d.trust;
  return slide;
 }
 function customSlide(b,i){
  const slide=document.createElement("div");slide.className="hero-slide hero-slide--custom bgh-custom-slide";slide.dataset.heroSlide="";slide.setAttribute("aria-hidden","true");
  const pos=["center center","top center","bottom center","left center","right center"];
  slide.style.setProperty("--hero-fit",b.fit_mode==="cover"?"cover":"contain");
  slide.style.setProperty("--hero-position",pos.includes(b.position_mode)?b.position_mode:"center center");
  slide.style.backgroundColor=/^#[0-9a-fA-F]{6}$/.test(b.background_color||"")?b.background_color:"#102d3d";
  const picture=document.createElement("picture");picture.className="hero-custom-picture";
  const mobile=document.createElement("source");mobile.media="(max-width:650px)";mobile.srcset="/api/public/banners/"+encodeURIComponent(b.id)+"/image?variant=mobile&v="+encodeURIComponent(b.updated_at||"");picture.appendChild(mobile);
  const img=document.createElement("img");img.className="hero-custom-image";img.src="/api/public/banners/"+encodeURIComponent(b.id)+"/image?v="+encodeURIComponent(b.updated_at||"");img.alt=b.alt_text||"BAZAR GHOR promotion";img.loading=i===0?"eager":"lazy";img.decoding="async";picture.appendChild(img);
  const url=String(b.link_url||"");
  if(url&&(url.charAt(0)==="/"&&url.indexOf("//")!==0||url.startsWith("https://"))){
   const a=document.createElement("a");a.className="bgh-custom-slide-link";a.href=url;a.setAttribute("aria-label","বাজার ঘরের ব্যানার খুলুন");
   if(url.startsWith("https://")){a.target="_blank";a.rel="noopener noreferrer";}
   a.appendChild(picture);slide.appendChild(a);
  }else slide.appendChild(picture);
  const badge=document.createElement("div");badge.className="bgh-hero-brand-badge";
  const logo=document.createElement("img");logo.src="/assets/brand/bazar-ghor-icon-192.webp?v=20261130-brand2";logo.alt="";
  const name=document.createElement("span");name.textContent="বাজার ঘর · BAZAR GHOR";badge.append(logo,name);slide.appendChild(badge);
  return slide;
 }
 let slides=[0,1,2].map(defaultSlide),current=0,timer=null,startX=null,swipeClickBlockedUntil=0;
 const controls=document.createElement("div");controls.className="bgh-hero-controls";controls.setAttribute("aria-label","ব্যানার নিয়ন্ত্রণ");
 const previous=document.createElement("button");previous.type="button";previous.className="bgh-hero-arrow";previous.setAttribute("aria-label","আগের ব্যানার");previous.textContent="‹";
 const dots=document.createElement("div");dots.className="bgh-hero-dots";dots.setAttribute("role","group");dots.setAttribute("aria-label","ব্যানার নির্বাচন");
 const next=document.createElement("button");next.type="button";next.className="bgh-hero-arrow";next.setAttribute("aria-label","পরের ব্যানার");next.textContent="›";
 controls.append(previous,dots,next);root.appendChild(controls);
 function install(list,custom){
  root.querySelectorAll("[data-hero-slide]").forEach(s=>s.remove());root.classList.toggle("has-custom-banners",custom);root.classList.add("bgh-carousel-ready");slides=list.slice(0,3);
  slides.forEach((s,i)=>{s.setAttribute("aria-hidden",i===0?"false":"true");s.setAttribute("role","group");s.setAttribute("aria-roledescription","স্লাইড");s.setAttribute("aria-label",(i+1)+" / 3");s.classList.toggle("is-active",i===0);root.insertBefore(s,controls);});
 }
 function renderDots(){dots.replaceChildren();slides.forEach((s,i)=>{const d=document.createElement("button");d.type="button";d.className="bgh-hero-dot";d.setAttribute("aria-label","ব্যানার "+(i+1)+" দেখুন");d.setAttribute("aria-current",i===current?"true":"false");d.addEventListener("click",()=>show(i,true));dots.appendChild(d);});}
 function show(i,user){current=(i+slides.length)%slides.length;slides.forEach((s,n)=>{const active=n===current;s.classList.toggle("is-active",active);s.setAttribute("aria-hidden",active?"false":"true");const img=s.querySelector("img");if(active&&img&&img.loading==="lazy")img.loading="eager";});dots.querySelectorAll("button").forEach((d,n)=>d.setAttribute("aria-current",n===current?"true":"false"));if(user)restart();}
 function stop(){if(timer!==null){clearInterval(timer);timer=null;}}
 function start(){stop();if(!reduceMotion&&!document.hidden&&slides.length>1)timer=setInterval(()=>show(current+1,false),AUTOPLAY_MS);}
 function restart(){stop();start();}
 previous.addEventListener("click",()=>show(current-1,true));next.addEventListener("click",()=>show(current+1,true));
 root.addEventListener("mouseenter",stop);root.addEventListener("mouseleave",start);root.addEventListener("focusin",stop);root.addEventListener("focusout",e=>{if(!root.contains(e.relatedTarget))start();});
 root.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"||e.button===0)startX=e.clientX;},{passive:true});
 root.addEventListener("pointerup",e=>{if(startX===null)return;const delta=e.clientX-startX;startX=null;if(Math.abs(delta)>=45){swipeClickBlockedUntil=Date.now()+700;show(current+(delta<0?1:-1),true);}},{passive:true});
 root.addEventListener("click",e=>{if(Date.now()<swipeClickBlockedUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 root.addEventListener("pointercancel",()=>{startX=null;},{passive:true});
 document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
 install(slides,false);renderDots();show(0,false);start();
 fetch("/api/public/banners",{cache:"no-store",credentials:"same-origin"}).then(r=>{if(!r.ok)throw Error("Banner API unavailable");return r.json();}).then(data=>{
  if(!data||data.custom_enabled!==true||!Array.isArray(data.banners))return;
  const active=data.banners.filter(b=>b&&b.is_active!==false&&b.id!=null).slice(0,3);
  if(!active.length)return;
  const list=active.map(customSlide);while(list.length<3)list.push(defaultSlide(list.length));
  install(list,true);current=0;renderDots();show(0,false);restart();
 }).catch(()=>{/* built-in three campaign slides remain visible */});
})();
