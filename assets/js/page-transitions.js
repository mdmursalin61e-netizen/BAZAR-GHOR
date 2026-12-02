/* BAZAR GHOR — mobile screen navigation transitions */
(function(){
  "use strict";
  const html=document.documentElement;
  const reduceMotion=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const nativeViewTransitions=typeof document.startViewTransition==="function"&&
    !!(window.CSS&&CSS.supports&&CSS.supports("view-transition-name: root"));
  const managedPaths=new Set([
    "/","/index.html",
    "/pages/store-categories.html",
    "/pages/category-products.html",
    "/pages/notifications.html",
    "/pages/my-account.html",
    "/pages/wishlist.html",
    "/pages/advanced-product-search.html",
    "/pages/push-notification-settings.html",
    "/pages/track-order.html",
    "/pages/returns.html"
  ]);
  function pageRank(path){
    if(path==="/"||path==="/index.html")return 0;
    if(path==="/pages/store-categories.html")return 1;
    if(path==="/pages/category-products.html")return 2;
    if(path==="/pages/notifications.html")return 3;
    if(path==="/pages/my-account.html")return 4;
    return 5;
  }
  function safeUrl(value){
    try{return new URL(value,window.location.href);}catch(e){return null;}
  }
  function isManaged(url){
    return !!url&&url.origin===window.location.origin&&managedPaths.has(url.pathname);
  }
  function rememberDirection(url){
    const direction=pageRank(url.pathname)>=pageRank(window.location.pathname)?"forward":"backward";
    try{
      sessionStorage.setItem("bghScreenTransition",JSON.stringify({direction,time:Date.now()}));
    }catch(e){}
    return direction;
  }
  function navigate(url){
    const target=safeUrl(url);
    if(!target){window.location.assign(url);return;}
    if(reduceMotion||nativeViewTransitions||!isManaged(target)||!managedPaths.has(window.location.pathname)){
      window.location.assign(target.href);
      return;
    }
    const direction=rememberDirection(target);
    html.classList.remove("bgh-nav-leaving-forward","bgh-nav-leaving-backward");
    html.classList.add("bgh-nav-leaving-"+direction);
    window.setTimeout(function(){window.location.assign(target.href);},205);
  }
  window.BazarPageTransition={navigate:navigate};

  if(!reduceMotion&&!nativeViewTransitions){
    try{
      const raw=sessionStorage.getItem("bghScreenTransition");
      if(raw){
        sessionStorage.removeItem("bghScreenTransition");
        const state=JSON.parse(raw);
        if(state&&Date.now()-Number(state.time)<6000&&
          (state.direction==="forward"||state.direction==="backward")&&
          managedPaths.has(window.location.pathname)){
          html.classList.add("bgh-nav-entering-"+state.direction);
          window.addEventListener("animationend",function(event){
            if(event.target===document.body)html.classList.remove("bgh-nav-entering-"+state.direction);
          },{once:true});
          window.setTimeout(function(){html.classList.remove("bgh-nav-entering-"+state.direction);},500);
        }
      }
    }catch(e){}
    document.addEventListener("click",function(event){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const anchor=event.target&&event.target.closest?event.target.closest("a[href]"):null;
      if(!anchor||anchor.target&&anchor.target!=="_self"||anchor.hasAttribute("download")||anchor.dataset.bghTransitionSkip!==undefined)return;
      if(anchor.rel&&/external/.test(anchor.rel))return;
      const target=safeUrl(anchor.href);
      if(!target||target.origin!==window.location.origin)return;
      if(!isManaged(target)||!managedPaths.has(window.location.pathname))return;
      if(target.pathname===window.location.pathname&&target.search===window.location.search)return;
      event.preventDefault();
      navigate(target.href);
    });
  }
})();
