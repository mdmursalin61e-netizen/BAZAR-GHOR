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
  const art=slide.querySelector(".bgh-static-hero-art");
  if(art&&i===1){
   art.innerHTML='<div class="bgh-static-art-orbit"></div><svg viewBox="0 0 320 220" role="presentation" focusable="false" xmlns="http://www.w3.org/2000/svg"><ellipse cx="160" cy="196" rx="112" ry="12" fill="#071b35" opacity=".18"/><path d="M92 78h136l-18 112H110L92 78Z" fill="#f1bb63" stroke="#fff0ca" stroke-width="4" stroke-linejoin="round"/><path d="M121 82V59c0-25 15-41 39-41s39 16 39 41v23" fill="none" stroke="#fff2d2" stroke-width="10" stroke-linecap="round"/><g><circle cx="132" cy="120" r="19" fill="#e65e45"/><path d="M132 99c-1-10 5-14 12-13" stroke="#d9f1a8" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="184" cy="126" r="17" fill="#f2d45d"/><path d="M174 112c9-10 21-8 23 1" stroke="#72ab67" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="142" y="150" width="45" height="27" rx="7" fill="#6fc9bd"/><path d="M164 150v27" stroke="#edfffa" stroke-width="3"/></g><g transform="translate(225 76) rotate(10)"><rect width="53" height="68" rx="10" fill="#fcf4e3" stroke="#fff" stroke-width="3"/><path d="M9 12h35v38H9z" fill="#d66d3a"/><path d="M26 12v38M9 30h35" stroke="#ffe6b0" stroke-width="5"/></g><g fill="#ffe7a4"><circle cx="72" cy="55" r="6"/><path d="m61 90 5-12 5 12 12 5-12 5-5 12-5-12-12-5 12-5Z"/></g></svg><span class="bgh-static-art-label">FRESH • HOME • DAILY</span>';
  }else if(art&&i===2){
   art.innerHTML='<div class="bgh-static-art-orbit"></div><svg viewBox="0 0 320 220" role="presentation" focusable="false" xmlns="http://www.w3.org/2000/svg"><ellipse cx="160" cy="196" rx="112" ry="12" fill="#071b35" opacity=".18"/><g transform="translate(85 42)"><path d="M20 45 86 7l68 38-68 40-66-40Z" fill="#f2bd70" stroke="#fff0cf" stroke-width="4" stroke-linejoin="round"/><path d="M20 45v89l66 42V85L20 45Z" fill="#e98a45" stroke="#fff0cf" stroke-width="4" stroke-linejoin="round"/><path d="M154 45v89l-68 42V85l68-40Z" fill="#d96c32" stroke="#fff0cf" stroke-width="4" stroke-linejoin="round"/><path d="M86 8v169M20 45l66 40 68-40" stroke="#fff2cf" stroke-width="7"/><path d="M69 25c-1-30 39-29 36-1" stroke="#fff2cf" stroke-width="7" fill="none" stroke-linecap="round"/></g><g transform="translate(218 106) rotate(9)"><rect width="55" height="68" rx="11" fill="#7bd0ca" stroke="#eafff9" stroke-width="3"/><rect x="9" y="9" width="37" height="42" rx="6" fill="#f6fffa"/><path d="M27 16v28M16 30h22" stroke="#e27a43" stroke-width="5" stroke-linecap="round"/></g><path d="m61 52 5-12 5 12 12 5-12 5-5 12-5-12-12-5 12-5Z" fill="#ffe7a4"/><circle cx="270" cy="53" r="7" fill="#ffe7a4"/></svg><span class="bgh-static-art-label">PICK • PACK • ENJOY</span>';
  }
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
