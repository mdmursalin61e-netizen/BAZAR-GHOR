/* BAZAR GHOR — lightweight 3D pod controller.
   Enhances existing live catalog cards; never handles product/cart events. */
(function(){
 "use strict";
 if(window.__BGH_3D_PRODUCT_ZONES_V1)return;
 window.__BGH_3D_PRODUCT_ZONES_V1=true;
 const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const desktop=window.matchMedia&&window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 761px)").matches;
 // This helper only decorates desktop hover cards. Do not install observers on phones.
 if(!desktop)return;
 const roots=["productList","flashSaleList"].map(id=>document.getElementById(id)).filter(Boolean);
 function decorate(root){
  if(!root)return;
  root.querySelectorAll(".product").forEach(card=>{
   if(card.dataset.bgh3dPod==="true")return;
   card.dataset.bgh3dPod="true";
   card.classList.add("bgh-3d-pod");
   if(reduced||!desktop)return;
   let rect=null;
   card.addEventListener("pointermove",event=>{
    if(event.pointerType!=="mouse")return;
    rect=rect||card.getBoundingClientRect();
    const x=(event.clientX-rect.left)/Math.max(1,rect.width);
    const y=(event.clientY-rect.top)/Math.max(1,rect.height);
    card.style.setProperty("--bgh-pod-rx",((.5-y)*5).toFixed(2)+"deg");
    card.style.setProperty("--bgh-pod-ry",((x-.5)*6).toFixed(2)+"deg");
   },{passive:true});
   card.addEventListener("pointerleave",()=>{
    rect=null;
    card.style.setProperty("--bgh-pod-rx","0deg");
    card.style.setProperty("--bgh-pod-ry","0deg");
   },{passive:true});
  });
 }
 function decorateCategories(){
  document.querySelectorAll("[data-category]").forEach(button=>{
   button.classList.add("bgh-category-zone");
   button.classList.toggle("is-active",button.classList.contains("active")||button.getAttribute("aria-pressed")==="true");
  });
 }
 function init(){
  roots.forEach(root=>{
   decorate(root);
   const observer=new MutationObserver(()=>decorate(root));
   observer.observe(root,{childList:true,subtree:true});
  });
  decorateCategories();
  const categoryObserver=new MutationObserver(decorateCategories);
  ["categoryButtons","bghSearchDockCategories"].forEach(id=>{
   const root=document.getElementById(id);
   if(root)categoryObserver.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:["class","aria-pressed"]});
  });
  document.addEventListener("click",event=>{
   const item=event.target instanceof Element?event.target.closest("[data-category]"):null;
   if(!item)return;
   document.querySelectorAll("[data-category].bgh-category-zone").forEach(button=>{
    button.classList.toggle("is-active",button===item);
   });
  },true);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();