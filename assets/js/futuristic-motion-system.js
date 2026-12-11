/* BAZAR GHOR — lightweight scroll reveals and reading progress; no checkout/cart/API hooks */
(function(){
  "use strict";
  if(window.__bghMotionSystemV1)return;
  window.__bghMotionSystemV1=true;
  const reduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const mobile=!!(window.matchMedia&&window.matchMedia("(max-width:760px), (hover:none) and (pointer:coarse)").matches);
  const root=document.documentElement;
  const revealSelector=[
    "header",".market-primary-nav",".market-hero","#marketHeroCarousel",".welcome",
    ".market-section",".market-section-heading",".benefit",".service-card",".product",
    ".category-card",".home-category-card",".flash-section",".market-cart-box",
    ".market-contact-box",".cart-box",".contact-box",".notification",".order-card",
    ".review-card",".review-form",".stat",".stat-card",".dashboard-card",".form-card",
    ".settings-card",".category-grid > *",".market-products > *","#productList > *",
    "#flashSaleList > *"
  ].join(",");
  let observer=null;
  let revealIndex=0;
  function prepare(node){
    if(!node||node.nodeType!==1)return;
    if(node.matches&&node.matches(revealSelector)&&!node.classList.contains("bgh-motion-reveal")){
      node.classList.add("bgh-motion-reveal");
      const delay=Math.min(revealIndex%6,5)*45;
      node.style.setProperty("--bgh-motion-delay",delay+"ms");
      revealIndex++;
      if(observer)observer.observe(node);
      else node.classList.add("bgh-motion-visible");
    }
    if(node.querySelectorAll){
      node.querySelectorAll(revealSelector).forEach(prepare);
    }
  }
  function updateProgress(){
    const scrollable=Math.max(1,root.scrollHeight-window.innerHeight);
    const progress=Math.max(0,Math.min(1,window.scrollY/scrollable));
    root.style.setProperty("--bgh-motion-progress",progress.toFixed(4));
  }
  function init(){
    // Phones use static content; avoid observers and scroll-progress listeners for decorative reveals.
    if(reduced||mobile)return;
    if("IntersectionObserver" in window){
      observer=new IntersectionObserver(entries=>{
        entries.forEach(entry=>{
          if(entry.isIntersecting){
            entry.target.classList.add("bgh-motion-visible");
            observer.unobserve(entry.target);
          }
        });
      },{root:null,rootMargin:"0px 0px -7% 0px",threshold:.06});
    }
    document.body.classList.add("bgh-motion-ready");
    prepare(document.body);
    if("MutationObserver" in window){
      const mutations=new MutationObserver(records=>{
        records.forEach(record=>record.addedNodes.forEach(prepare));
      });
      mutations.observe(document.body,{childList:true,subtree:true});
    }
    let scheduled=false;
    function onScroll(){
      if(scheduled)return;
      scheduled=true;
      window.requestAnimationFrame(()=>{
        updateProgress();
        scheduled=false;
      });
    }
    window.addEventListener("scroll",onScroll,{passive:true});
    window.addEventListener("resize",onScroll,{passive:true});
    updateProgress();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();