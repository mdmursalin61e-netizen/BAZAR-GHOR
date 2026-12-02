/* BAZAR GHOR | Lightweight 3D motion controller.
   Visual only: does not attach to cart, account, API, or checkout flows. */
(function(){
 "use strict";
 if(window.__bazarGhorFuturisticMotionV1)return;
 window.__bazarGhorFuturisticMotionV1=true;
 const reducedMotion=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 const finePointer=!!(window.matchMedia&&window.matchMedia("(hover: hover) and (pointer: fine)").matches);
 const tiltSelector="#marketHeroCarousel,.market-products .product,#productList .product,#flashSaleList .product,#serviceList .service-card";
 let activeSurface=null;
 function resetSurface(surface){
  if(!surface)return;
  surface.classList.remove("bgh-3d-active");
  surface.style.removeProperty("--bgh-tilt-x");
  surface.style.removeProperty("--bgh-tilt-y");
  if(activeSurface===surface)activeSurface=null;
 }
 if(finePointer&&!reducedMotion){
  document.addEventListener("pointermove",function(event){
   if(event.pointerType==="touch")return;
   const target=event.target instanceof Element?event.target:null;
   const surface=target&&target.closest(tiltSelector);
   if(!surface){resetSurface(activeSurface);return}
   if(surface!==activeSurface){
    resetSurface(activeSurface);activeSurface=surface;surface.classList.add("bgh-3d-active");
   }
   const rect=surface.getBoundingClientRect();
   if(!rect.width||!rect.height)return;
   const x=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));
   const y=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
   surface.style.setProperty("--bgh-tilt-x",(((x-.5)*5.5).toFixed(2))+"deg");
   surface.style.setProperty("--bgh-tilt-y",(((.5-y)*4.5).toFixed(2))+"deg");
  },{passive:true});
  document.addEventListener("pointerout",function(event){
   if(!activeSurface)return;
   const related=event.relatedTarget;
   if(related instanceof Node&&activeSurface.contains(related))return;
   if(event.target instanceof Element&&(event.target===activeSurface||activeSurface.contains(event.target)))resetSurface(activeSurface);
  },{passive:true});
  document.addEventListener("pointercancel",function(){resetSurface(activeSurface)},{passive:true});
  window.addEventListener("blur",function(){resetSurface(activeSurface)});
 }
 /* Reveal runs only after elements enter view. Elements are never pre-hidden. */
 if(!reducedMotion&&"IntersectionObserver" in window){
  const revealSelector="#marketHeroCarousel,.market-section-heading,#productList .product,#flashSaleList .product,#serviceList .service-card,.market-cart-box";
  const revealObserver=new IntersectionObserver(function(entries){
   entries.forEach(function(entry){
    if(!entry.isIntersecting)return;
    entry.target.classList.add("bgh-entrance");
    revealObserver.unobserve(entry.target);
   });
  },{threshold:.10,rootMargin:"0px 0px -24px 0px"});
  function registerReveal(root){
   if(!root)return;
   if(root instanceof Element&&root.matches(revealSelector))revealObserver.observe(root);
   if(root.querySelectorAll)root.querySelectorAll(revealSelector).forEach(function(element){revealObserver.observe(element)});
  }
  if(document.readyState==="loading"){
   document.addEventListener("DOMContentLoaded",function(){registerReveal(document)},{once:true});
  }else{registerReveal(document)}
  ["productList","flashSaleList","serviceList"].forEach(function(id){
   const container=document.getElementById(id);
   if(!container||!("MutationObserver" in window))return;
   const observer=new MutationObserver(function(records){
    records.forEach(function(record){
     record.addedNodes.forEach(function(node){if(node instanceof Element)registerReveal(node)});
    });
   });
   observer.observe(container,{childList:true,subtree:true});
  });
 }
})();