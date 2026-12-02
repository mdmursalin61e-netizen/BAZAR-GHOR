/* BAZAR GHOR | Lightweight 3D glass interaction layer. Visual-only. */
(function(){
 "use strict";
 if(window.__bazarGhorFuturisticMotionV2)return;
 window.__bazarGhorFuturisticMotionV2=true;
 const reduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 const fine=!!(window.matchMedia&&window.matchMedia("(hover: hover) and (pointer: fine)").matches);
 const selector="#marketHeroCarousel,.market-hero,.market-products .product,#productList .product,#flashSaleList .product,.product,.service-card,.card,.stat-card,.panel,.dashboard-card,.home-category-card";
 let active=null;
 function reset(el){if(!el)return;el.classList.remove("bgh-3d-active");el.style.removeProperty("--bgh-tilt-x");el.style.removeProperty("--bgh-tilt-y");if(active===el)active=null}
 if(fine&&!reduced){
  document.addEventListener("pointermove",function(e){
   if(e.pointerType==="touch")return;
   const target=e.target instanceof Element?e.target:null;
   const surface=target&&target.closest(selector);
   if(!surface){reset(active);return}
   if(surface!==active){reset(active);active=surface;surface.classList.add("bgh-3d-active")}
   const r=surface.getBoundingClientRect();if(!r.width||!r.height)return;
   const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
   const y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
   surface.style.setProperty("--bgh-tilt-x",(((x-.5)*4.2).toFixed(2))+"deg");
   surface.style.setProperty("--bgh-tilt-y",(((.5-y)*3.4).toFixed(2))+"deg");
  },{passive:true});
  document.addEventListener("pointerout",function(e){
   if(!active)return;const next=e.relatedTarget;
   if(next instanceof Node&&active.contains(next))return;
   if(e.target instanceof Element&&(e.target===active||active.contains(e.target)))reset(active);
  },{passive:true});
  document.addEventListener("pointercancel",function(){reset(active)},{passive:true});
  window.addEventListener("blur",function(){reset(active)});
 }
 if(!reduced&&"IntersectionObserver" in window){
  const reveal="#marketHeroCarousel,.market-section-heading,#productList .product,#flashSaleList .product,#serviceList .service-card,.card,.stat-card,.panel,.dashboard-card";
  const observer=new IntersectionObserver(function(entries){
   entries.forEach(function(entry){if(!entry.isIntersecting)return;entry.target.classList.add("bgh-entrance");observer.unobserve(entry.target)});
  },{threshold:.08,rootMargin:"0px 0px -18px 0px"});
  function watch(root){if(!(root instanceof Element)&&root!==document)return;if(root instanceof Element&&root.matches(reveal))observer.observe(root);if(root.querySelectorAll)root.querySelectorAll(reveal).forEach(el=>observer.observe(el))}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>watch(document),{once:true});else watch(document);
  ["productList","flashSaleList","serviceList"].forEach(id=>{const el=document.getElementById(id);if(!el||!("MutationObserver" in window))return;new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node instanceof Element)watch(node)}))).observe(el,{childList:true,subtree:true})});
 }
})();