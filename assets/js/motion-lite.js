/* BAZAR GHOR — adaptive micro-motion controller. No commerce state or API calls. */
(function(root){
"use strict";
if(root.BazarGhorMotion)return;
var doc=root.document,nav=root.navigator||{},connection=nav.connection||nav.mozConnection||nav.webkitConnection||null;
var reduceQuery=root.matchMedia?root.matchMedia("(prefers-reduced-motion: reduce)"):null;
var reduce=!!(reduceQuery&&reduceQuery.matches);
var lowMemory=Number(nav.deviceMemory)>0&&Number(nav.deviceMemory)<=4,fewCores=Number(nav.hardwareConcurrency)>0&&Number(nav.hardwareConcurrency)<=4;
var saveData=!!(connection&&connection.saveData),lastScrollAt=0,slowFrame=false,frameProbeReady=false,longTaskCount=0,toastTimer=0;
var seenProducts=new Set(),observer=null;
function now(){return root.performance&&root.performance.now?root.performance.now():Date.now();}
function scrolling(){return now()-lastScrollAt<180;}
function disableMotion(){if(doc&&doc.documentElement)doc.documentElement.classList.add("bgh-motion-disabled");}
if(reduce||lowMemory||fewCores||saveData)disableMotion();
function enabled(){return !reduce&&!lowMemory&&!fewCores&&!saveData&&!slowFrame&&frameProbeReady&&!scrolling()&&doc.visibilityState!=="hidden";}
function probeFrames(){
 if(reduce||lowMemory||fewCores||saveData||doc.visibilityState==="hidden"){frameProbeReady=true;return;}
 var last=0,frames=0,maxGap=0;
 function sample(ts){if(last)maxGap=Math.max(maxGap,ts-last);last=ts;frames++;if(frames<5)root.requestAnimationFrame(sample);else{slowFrame=maxGap>45;frameProbeReady=true;if(slowFrame)disableMotion();}}
 try{root.requestAnimationFrame(sample);}catch(error){frameProbeReady=true;}
}
if(doc){root.addEventListener("scroll",function(){lastScrollAt=now();},{passive:true});if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",probeFrames,{once:true});else probeFrames();}
try{
 if(root.PerformanceObserver&&root.PerformanceObserver.supportedEntryTypes&&root.PerformanceObserver.supportedEntryTypes.indexOf("longtask")!==-1){
  var po=new root.PerformanceObserver(function(list){list.getEntries().forEach(function(entry){if(entry.duration>=80)longTaskCount++;if(longTaskCount>=3){slowFrame=true;disableMotion();}});});
  po.observe({type:"longtask",buffered:true});
 }
}catch(error){/* Optional performance signal. */}
if(reduceQuery&&reduceQuery.addEventListener)reduceQuery.addEventListener("change",function(event){if(event.matches){reduce=true;disableMotion();}});
if(connection&&connection.addEventListener)connection.addEventListener("change",function(){if(connection.saveData){saveData=true;disableMotion();}});
function animate(el,keyframes,duration){
 if(!el||!enabled()||!el.animate||duration<200||duration>700)return false;
 try{var a=el.animate(keyframes,{duration:duration,easing:"cubic-bezier(.2,.72,.2,1)",fill:"both"});a.finished.then(function(){try{a.cancel();}catch(error){}}).catch(function(){});return true;}catch(error){return false;}
}
function visible(el){if(!el||!el.getBoundingClientRect)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<root.innerHeight&&r.left<root.innerWidth;}
function cartTarget(){return doc.querySelector(".market-header .market-cart")||doc.querySelector("header .cart-link")||doc.querySelector(".cart-link");}
function sourceImage(button){
 var card=button&&button.closest?button.closest(".product,.product-card,article"):null,image=card&&card.querySelector("img");
 if(image&&image.currentSrc)return image;
 var detail=doc.getElementById("detailMainImg");return detail&&detail.currentSrc?detail:null;
}
function fly(button,target){
 if(!enabled()||doc.querySelector(".modal.open")||!visible(target))return false;
 var image=sourceImage(button);if(!image||!visible(image))return false;
 var from=image.getBoundingClientRect(),to=target.getBoundingClientRect();if(!from.width||!from.height||!to.width||!to.height)return false;
 var flyer=doc.createElement("img");flyer.alt="";flyer.setAttribute("aria-hidden","true");flyer.src=image.currentSrc||image.src;flyer.decoding="async";
 flyer.style.cssText="position:fixed;left:"+from.left+"px;top:"+from.top+"px;width:"+from.width+"px;height:"+from.height+"px;max-width:none;object-fit:contain;pointer-events:none;z-index:99998;border-radius:8px;box-shadow:none;will-change:transform,opacity";
 doc.body.appendChild(flyer);
 var dx=to.left+to.width/2-(from.left+from.width/2),dy=to.top+to.height/2-(from.top+from.height/2);
 try{var a=flyer.animate([{transform:"translate3d(0,0,0) scale(1)",opacity:1},{transform:"translate3d("+dx*.55+"px,"+(dy*.55-24)+"px,0) scale(.62)",opacity:.9},{transform:"translate3d("+dx+"px,"+dy+"px,0) scale(.09)",opacity:0}],{duration:520,easing:"cubic-bezier(.2,.72,.2,1)",fill:"forwards"});a.finished.then(function(){flyer.remove();}).catch(function(){flyer.remove();});return true;}catch(error){flyer.remove();return false;}
}
function cartAdded(options){
 options=options||{};if(!enabled())return false;
 var btn=options.button||null;if(btn){btn.classList.add("bgh-motion-add-button");animate(btn,[{transform:"scale(1)"},{transform:"scale(.96)"},{transform:"scale(1)"}],240);root.setTimeout(function(){if(btn.isConnected)btn.classList.remove("bgh-motion-add-button");},460);}
 var target=cartTarget();
 if(target&&!doc.querySelector(".modal.open")){if(!options.skipFlight)fly(btn,target);animate(target,[{transform:"translateY(0) scale(1)",opacity:1},{transform:"translateY(-4px) scale(1.06)",opacity:1},{transform:"translateY(0) scale(1)",opacity:1}],320);var count=target.querySelector("span")||doc.getElementById("desktopCartCount");animate(count,[{transform:"scale(.82)",opacity:.65},{transform:"scale(1.22)",opacity:1},{transform:"scale(1)",opacity:1}],280);}
 return true;
}
function wishlistSaved(btn){if(!btn||!enabled())return false;var heart=btn.querySelector("[aria-hidden='true']")||btn;return animate(heart,[{transform:"scale(1)",opacity:1},{transform:"scale(1.25) rotate(-7deg)",opacity:1},{transform:"scale(1)",opacity:1}],320);}
function quantityChanged(id){if(!enabled())return false;doc.querySelectorAll(".bgh-quantity-value").forEach(function(node){if(String(node.dataset.bghQuantity)===String(id))animate(node,[{transform:"translateY(5px)",opacity:.35},{transform:"translateY(0)",opacity:1}],240);});return true;}
function orderPlaced(){if(!enabled())return false;animate(doc.querySelector(".bgh-order-success-mark"),[{transform:"scale(.72)",opacity:0},{transform:"scale(1.12)",opacity:1},{transform:"scale(1)",opacity:1}],380);animate(doc.querySelector(".bgh-order-success-bag"),[{transform:"scaleY(.82)",opacity:.65},{transform:"scaleY(1.08)",opacity:1},{transform:"scaleY(1)",opacity:1}],430);return true;}
function adminNewOrderNotice(count){
 var toast=doc.getElementById("bghAdminNewOrderToast");if(!toast){toast=doc.createElement("div");toast.id="bghAdminNewOrderToast";toast.className="bgh-motion-admin-toast";toast.setAttribute("role","status");toast.setAttribute("aria-live","polite");doc.body.appendChild(toast);}
 toast.textContent=count===1?"নতুন অর্ডার এসেছে।":"নতুন "+count+"টি অর্ডার এসেছে।";toast.classList.add("is-visible");
 if(!enabled()){toast.style.transition="none";toast.style.opacity="1";toast.style.transform="none";}
 if(toastTimer)root.clearTimeout(toastTimer);toastTimer=root.setTimeout(function(){toast.classList.remove("is-visible");},2600);return true;
}
function observeCards(container){
 if(!container||!root.IntersectionObserver)return;
 if(!observer)observer=new root.IntersectionObserver(function(entries){entries.forEach(function(entry){if(!entry.isIntersecting)return;var card=entry.target;observer.unobserve(card);var id=String(card.getAttribute("data-id")||card.getAttribute("data-product-id")||"");var key=id||card;if(seenProducts.has(key))return;seenProducts.add(key);card.setAttribute("data-bgh-motion-seen","true");animate(card,[{transform:"translateY(7px)",opacity:0},{transform:"translateY(0)",opacity:1}],320);card.querySelectorAll(".price,.discount-badge,.bazar-discount-badge").forEach(function(badge){animate(badge,[{opacity:0},{opacity:1}],250);});});},{root:null,rootMargin:"0px 0px 12px 0px",threshold:.08});
 container.querySelectorAll(".product:not([data-bgh-motion-observed])").forEach(function(card){card.setAttribute("data-bgh-motion-observed","true");observer.observe(card);});
}
function init(){["productList","flashSaleList"].forEach(function(id){var node=doc.getElementById(id);if(!node)return;observeCards(node);var mo=new root.MutationObserver(function(){observeCards(node);});mo.observe(node,{childList:true,subtree:true});});}
root.BazarGhorMotion={isEnabled:enabled,cartAdded:cartAdded,wishlistSaved:wishlistSaved,quantityChanged:quantityChanged,orderPlaced:orderPlaced,adminNewOrderNotice:adminNewOrderNotice};
if(doc){if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init,{once:true});else init();}
})(window);
