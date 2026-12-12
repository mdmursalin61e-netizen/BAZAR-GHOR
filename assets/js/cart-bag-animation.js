"use strict";
(function(){
 if(window.__BGH_BAG_ANIMATION_READY)return;window.__BGH_BAG_ANIMATION_READY=true;
 const reduced=()=>window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 function getCartTarget(){return document.querySelector("#bghPrimaryNav [data-bgh-nav='cart'] .bgh-nav-icon")||document.querySelector("#bghPrimaryNav [data-bgh-nav='cart']")||document.querySelector(".market-cart");}
 function productImage(btn){const card=btn&&btn.closest(".product"),modal=(btn&&btn.closest("#productModal"))||document.getElementById("productModal");const img=(card&&card.querySelector(".product-img-wrap img"))||(modal&&modal.querySelector(".product-view-image img"))||(!btn&&document.querySelector("#productModal .product-view-image img"));return img&&(img.currentSrc||img.src)||"";}
 function pulse(node){if(!node)return;node.classList.remove("bgh-cart-arrive");void node.offsetWidth;node.classList.add("bgh-cart-arrive");const badge=node.querySelector("[data-bgh-cart-count]")||document.querySelector("#bghPrimaryNav [data-bgh-cart-count]");if(badge){badge.classList.remove("cart-count-animate");void badge.offsetWidth;badge.classList.add("cart-count-animate");}setTimeout(()=>node.classList.remove("bgh-cart-arrive"),760);}
 function bagNode(src){const bag=document.createElement("div");bag.className="bgh-flight-bag";bag.setAttribute("aria-hidden","true");const handle=document.createElement("span");handle.className="bgh-flight-bag-handle";const body=document.createElement("span");body.className="bgh-flight-bag-body";const opening=document.createElement("span");opening.className="bgh-flight-bag-opening";body.appendChild(opening);const item=document.createElement("span");item.className="bgh-flight-item";if(src){const img=document.createElement("img");img.src=src;img.alt="";img.decoding="async";item.appendChild(img);}else item.textContent="📦";bag.append(handle,body,item);return bag;}
 window.bazarShowPackingAnimation=function(product,button){
  const cart=getCartTarget();if(!cart)return;if(reduced()){pulse(cart);return;}
  try{
   const card=button&&button.closest(".product"),imgWrap=card&&card.querySelector(".product-img-wrap"),modal=document.getElementById("productModal"),modalImage=modal&&modal.querySelector(".product-view-image"),origin=imgWrap||modalImage||(button&&button.getBoundingClientRect?button:null),end=cart.getBoundingClientRect();
   if(!origin||!origin.getBoundingClientRect||!end.width||!end.height){pulse(cart);return;}
   const from=origin.getBoundingClientRect(),x=from.left+from.width/2,y=from.top+from.height/2,dx=end.left+end.width/2-x,dy=end.top+end.height/2-y;
   const layer=document.createElement("div");layer.className="bgh-bag-animation-layer";layer.setAttribute("aria-hidden","true");
   const bag=bagNode(productImage(button));bag.style.left=x+"px";bag.style.top=y+"px";layer.appendChild(bag);document.body.appendChild(layer);
   let completed=false;
   const finish=()=>{if(completed)return;completed=true;if(layer.isConnected)layer.remove();pulse(cart);};
   bag.classList.add("is-opening");
   const item=bag.querySelector(".bgh-flight-item");
   // Step 1: open the shopping bag, then move the selected product inside it.
   setTimeout(()=>{if(!layer.isConnected)return;bag.classList.add("is-packing");if(item)item.classList.add("is-inside");},220);
   // Step 2: visibly close the bag before it travels to the cart.
   setTimeout(()=>{if(!layer.isConnected)return;bag.classList.remove("is-opening");bag.classList.add("is-closing");},600);
   // Step 3: fly the closed bag to the current Cart navigation target.
   setTimeout(()=>{
    if(!layer.isConnected)return;
    const flight=bag.animate([{transform:"translate(-50%,-50%) translate(0px,0px) scale(.9) rotate(-4deg)",opacity:1},{transform:"translate(-50%,-50%) translate("+dx+"px,"+dy+"px) scale(.22) rotate(10deg)",opacity:.9}],{duration:720,easing:"cubic-bezier(.2,.75,.25,1)",fill:"forwards"});
    flight.finished.then(finish).catch(finish);
   },860);
   // Fail-safe cleanup if the browser cancels the Web Animation.
   setTimeout(finish,2100);
  }catch(error){pulse(cart);}
 };
})();
