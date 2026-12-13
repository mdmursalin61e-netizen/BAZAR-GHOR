"use strict";
(function(){
 if(window.__BGH_PREMIUM_BAG_READY)return;
 window.__BGH_PREMIUM_BAG_READY=true;

 const reducedMotion=function(){
  return Boolean(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 };
 const wait=function(ms){return new Promise(function(resolve){window.setTimeout(resolve,ms);});};
 function getCartTarget(){
  return document.querySelector("#bghPrimaryNav [data-bgh-nav='cart'] .bgh-nav-icon")||
   document.querySelector("#bghPrimaryNav [data-bgh-nav='cart']")||
   document.querySelector("[data-bgh-nav='cart'] .bgh-nav-icon")||
   document.querySelector("[data-bgh-nav='cart']")||
   document.querySelector(".market-cart")||
   document.querySelector("a[href='#cart'],a[href$='#cart'],.cart-link");
 }
 function findOrigin(button){
  const card=button&&button.closest(".product");
  const modal=(button&&button.closest("#productModal"))||document.getElementById("productModal");
  const imageWrap=(card&&card.querySelector(".product-img-wrap,.product-image,.product-media,.product-card-image"))||
   (modal&&modal.querySelector(".product-view-image,.product-image,.product-media"))||
   (button&&button.getBoundingClientRect?button:null);
  const image=(card&&card.querySelector(".product-img-wrap img,.product-image img,.product-media img,.product-card-image img"))||
   (modal&&modal.querySelector(".product-view-image img,.product-image img,.product-media img"))||
   (!button&&document.querySelector("#productModal .product-view-image img"));
  return{element:imageWrap,image:image&&(image.currentSrc||image.src)||""};
 }
 function makeImage(src){
  if(!src)return null;
  const img=document.createElement("img");
  img.src=src;img.alt="";img.decoding="async";
  return img;
 }
 function makeBag(src){
  const bag=document.createElement("div");
  bag.className="bgh-pack-bag";
  bag.setAttribute("aria-hidden","true");
  const handle=document.createElement("span");handle.className="bgh-pack-handle";
  const body=document.createElement("span");body.className="bgh-pack-body";
  const rim=document.createElement("span");rim.className="bgh-pack-rim";
  const inside=document.createElement("span");inside.className="bgh-pack-inset";
  const insideImage=makeImage(src);if(insideImage)inside.appendChild(insideImage);
  body.appendChild(inside);
  const brand=document.createElement("span");brand.className="bgh-pack-brand";
  const mark=document.createElement("span");mark.className="bgh-pack-mark";mark.textContent="ব";
  const name=document.createElement("span");name.className="bgh-pack-name";name.textContent="BAZAR GHOR";
  const tagline=document.createElement("span");tagline.className="bgh-pack-tag";tagline.textContent="SHOPPING MADE SIMPLE";
  brand.append(mark,name,tagline);
  bag.append(handle,body,rim,brand);
  return bag;
 }
 function makeFlyingItem(src){
  const item=document.createElement("span");item.className="bgh-pack-item";
  const img=makeImage(src);if(img)item.appendChild(img);
  else item.textContent="পণ্য";
  return item;
 }
 function play(element,frames,options){
  return new Promise(function(resolve){
   try{
    if(!element||typeof element.animate!=="function"){wait(options.duration||300).then(resolve);return;}
    const animation=element.animate(frames,options);
    animation.finished.then(function(){
     try{animation.cancel();}catch{}
     resolve();
    }).catch(function(){resolve();});
   }catch(error){wait(options.duration||300).then(resolve);}
  });
 }
 function pulseCart(node){
  if(!node)return;
  node.classList.remove("bgh-pack-arrival");
  void node.offsetWidth;
  node.classList.add("bgh-pack-arrival");
  const badge=node.querySelector("[data-bgh-cart-count]")||
   document.querySelector("#bghPrimaryNav [data-bgh-cart-count]");
  if(badge){
   badge.classList.remove("cart-count-animate");void badge.offsetWidth;badge.classList.add("cart-count-animate");
  }
  window.setTimeout(function(){node.classList.remove("bgh-pack-arrival");},780);
 }
 function installAnimation(){
  window.bazarShowPackingAnimation=async function(product,button){
   const cart=getCartTarget();
   if(!cart)return;
   // Reduced-motion users still receive the complete packing story, but with
   // shorter, calmer movement instead of silently losing the bag animation.
   const reduced=reducedMotion();
   const duration=function(ms){return reduced?Math.max(110,Math.round(ms*.48)):ms;};
   const pause=function(ms){return reduced?Math.max(90,Math.round(ms*.48)):ms;};
   const source=findOrigin(button);
   if(!source.element||!source.element.getBoundingClientRect){pulseCart(cart);return;}
   const origin=source.element.getBoundingClientRect();
   const cartRect=cart.getBoundingClientRect();
   if(!origin.width||!origin.height||!cartRect.width||!cartRect.height){pulseCart(cart);return;}

   const startX=origin.left+origin.width/2;
   const startY=origin.top+origin.height/2;
   const viewport=window.visualViewport;
   const viewLeft=viewport?viewport.offsetLeft:0;
   const viewTop=viewport?viewport.offsetTop:0;
   const viewWidth=viewport?viewport.width:window.innerWidth;
   const viewHeight=viewport?viewport.height:window.innerHeight;
   const centerX=viewLeft+viewWidth/2;
   const centerY=viewTop+Math.max(130,Math.min(viewHeight-130,viewHeight*.46));
   const toCenterX=centerX-startX;
   const toCenterY=centerY-startY;
   const toCartX=cartRect.left+cartRect.width/2-centerX;
   const toCartY=cartRect.top+cartRect.height/2-centerY;

   // Prevent stacked overlays if a customer taps Add to Cart repeatedly.
   document.querySelectorAll(".bgh-pack-stage").forEach(function(oldStage){oldStage.remove();});
   const stage=document.createElement("div");
   stage.className="bgh-pack-stage";
   stage.setAttribute("aria-hidden","true");
   const bag=makeBag(source.image);
   bag.style.left=startX+"px";bag.style.top=startY+"px";
   const movingItem=makeFlyingItem(source.image);
   movingItem.style.left=startX+"px";movingItem.style.top=startY+"px";
   stage.appendChild(bag);
   document.body.appendChild(stage);

   let finished=false;
   const cleanup=function(){
    if(finished)return;
    finished=true;
    if(stage.isConnected)stage.remove();
    pulseCart(cart);
   };
   try{
    stage.animate([{opacity:0},{opacity:1}],{duration:duration(180),easing:"ease-out",fill:"forwards"});
    // 1. A small premium shopping bag emerges from the selected product and moves to screen centre.
    await play(bag,[
     {transform:"translate(-50%,-50%) translate(0px,0px) scale(.24) rotate(-8deg)",opacity:.15},
     {transform:"translate(-50%,-50%) translate("+toCenterX+"px,"+toCenterY+"px) scale(1) rotate(0deg)",opacity:1}
    ],{duration:duration(500),easing:"cubic-bezier(.16,.82,.22,1)",fill:"forwards"});
    if(!stage.isConnected)return;
    bag.style.left=centerX+"px";bag.style.top=centerY+"px";
    bag.style.transform="translate(-50%,-50%) scale(1)";

    // 2. Open the bag at the centre of the screen.
    bag.classList.add("is-opening");
    await wait(pause(250));
    if(!stage.isConnected)return;

    // 3. The actual selected product image flies into the open bag.
    stage.appendChild(movingItem);
    await play(movingItem,[
     {transform:"translate(-50%,-50%) translate(0px,0px) scale(1)",opacity:1},
     {transform:"translate(-50%,-50%) translate("+toCenterX+"px,"+(toCenterY-14)+"px) scale(.88)",opacity:1}
    ],{duration:duration(460),easing:"cubic-bezier(.2,.82,.24,1)",fill:"forwards"});
    if(!stage.isConnected)return;
    movingItem.style.left=centerX+"px";
    movingItem.style.top=(centerY-14)+"px";
    movingItem.style.transform="translate(-50%,-50%) scale(.88)";
    await play(movingItem,[
     {transform:"translate(-50%,-50%) scale(.88)",opacity:1},
     {transform:"translate(-50%,-50%) translate(0px,48px) scale(.16)",opacity:0}
    ],{duration:duration(330),easing:"cubic-bezier(.3,.0,.7,1)",fill:"forwards"});
    if(!stage.isConnected)return;
    movingItem.remove();
    bag.classList.add("has-product");
    await wait(pause(180));
    if(!stage.isConnected)return;

    // 4. Close and secure the bag before it leaves the centre.
    bag.classList.remove("is-opening");
    bag.classList.add("is-closing");
    await wait(pause(300));
    if(!stage.isConnected)return;

    // 5. The closed bag travels from the centre to the real Cart icon.
    await play(bag,[
     {transform:"translate(-50%,-50%) translate(0px,0px) scale(1) rotate(0deg)",opacity:1},
     {transform:"translate(-50%,-50%) translate("+toCartX+"px,"+toCartY+"px) scale(.16) rotate(8deg)",opacity:.88}
    ],{duration:duration(700),easing:"cubic-bezier(.18,.76,.22,1)",fill:"forwards"});
    cleanup();
   }catch(error){
    cleanup();
   }
  };
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installAnimation,{once:true});
 else installAnimation();
})();