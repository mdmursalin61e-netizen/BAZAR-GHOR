/* BAZAR GHOR — shared four-item navigation. One DOM adapts to desktop/mobile CSS. */
(function(){
  "use strict";
  if(window.__BGH_RESPONSIVE_NAV_V1)return;
  window.__BGH_RESPONSIVE_NAV_V1=true;
  var TOKEN_KEY="bazarGhorCustomerToken";
  var homePath=window.location.pathname==="/"||window.location.pathname.endsWith("/index.html");
  var nav=document.querySelector("[data-bgh-primary-nav]");
  function el(tag,attrs,text){
    var node=document.createElement(tag);
    Object.keys(attrs||{}).forEach(function(key){if(key==="className")node.className=attrs[key];else node.setAttribute(key,attrs[key]);});
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function makeNav(){
    nav=el("nav",{id:"bghPrimaryNav",className:"bgh-primary-nav","data-bgh-primary-nav":"","aria-label":"প্রধান নেভিগেশন"});
    function item(key,href,label,icon){
      var node=el("a",{className:"bgh-nav-item",href:href,"data-bgh-nav":key});
      var iconNode=el("span",{className:"bgh-nav-icon","aria-hidden":"true"},icon);
      node.appendChild(iconNode);node.appendChild(el("span",{className:"bgh-nav-label"},label));return node;
    }
    nav.appendChild(item("home",homePath?"#home":"/","হোম","⌂"));
    var notice=item("notifications","/pages/notifications.html","নোটিফিকেশন","🔔");
    notice.querySelector(".bgh-nav-icon").appendChild(el("b",{className:"bgh-nav-badge","data-bgh-unread-count":"","hidden":""},"0"));
    nav.appendChild(notice);
    var cart=item("cart",homePath?"#cart":"/pages/cart.html","কার্ট","🛒");
    cart.classList.add("cart-link","market-cart");
    cart.querySelector(".bgh-nav-icon").appendChild(el("b",{className:"bgh-nav-badge bgh-cart-badge","data-bgh-cart-count":"","hidden":""},"0"));
    nav.appendChild(cart);
    var account=homePath?el("button",{type:"button",id:"accountBtn",className:"bgh-nav-item","data-bgh-nav":"account","aria-label":"অ্যাকাউন্ট"}):el("a",{href:"/pages/my-account.html",className:"bgh-nav-item","data-bgh-nav":"account"});
    account.appendChild(el("span",{className:"bgh-nav-icon","aria-hidden":"true"},"♙"));
    account.appendChild(el("span",{className:"bgh-nav-label"},"অ্যাকাউন্ট"));
    nav.appendChild(account);
    var host=document.getElementById("bghNavMount")||document.querySelector("header")||document.body;
    if(host.tagName==="HEADER"){
      host.querySelectorAll("a[href]").forEach(function(link){
        if(link.closest("[data-bgh-primary-nav]"))return;
        var href=String(link.getAttribute("href")||"").toLowerCase();
        var label=String(link.getAttribute("aria-label")||link.textContent||"").replace(/\\s+/g," ").trim().toLowerCase();
        var isBrand=link.matches(".brand,.market-brand")||Boolean(link.querySelector(".logo-mark,img"));
        var duplicateDestination=/my-account|notifications|cart/.test(href);
        var isHomeTarget=href==="/"||href==="/index.html"||href==="index.html"||href==="../index.html"||href==="#home"||link.classList.contains("home-link");
        var duplicateHome=!isBrand&&isHomeTarget&&/home|হোম|কেনাকাটায় ফিরে যান|back to home|back home/.test(label);
        var duplicateAction=/^(account|my account|notifications?|cart|অ্যাকাউন্ট|নোটিফিকেশন|কার্ট)$/.test(label);
        if(duplicateDestination||duplicateHome||duplicateAction){
          link.hidden=true;
          link.setAttribute("aria-hidden","true");
          link.setAttribute("tabindex","-1");
        }
      });
    }
    host.appendChild(nav);
  }
  if(!nav)makeNav();
  if(!nav)return;
  function activeKey(){
    var path=window.location.pathname.replace(/\/$/,"");
    if(!path||path==="/index.html")return "home";
    if(/notifications|push-notification-settings/.test(path))return "notifications";
    if(/cart|apply-coupon/.test(path))return "cart";
    if(/my-account|register|login|track-order|my-support-messages|customer-support|order-invoice|returns|wishlist/.test(path))return "account";
    return "";
  }
  var active=activeKey();
  nav.querySelectorAll("[data-bgh-nav]").forEach(function(node){
    var selected=node.getAttribute("data-bgh-nav")===active;
    node.classList.toggle("is-active",selected);
    if(selected)node.setAttribute("aria-current","page");else node.removeAttribute("aria-current");
  });
  function updateCart(){
    var total=0;
    try{
      var cart=JSON.parse(localStorage.getItem("bazarGhorCart")||"[]");
      if(Array.isArray(cart))total=cart.reduce(function(sum,item){return sum+Math.max(0,Number(item.qty)||0);},0);
    }catch(error){}
    nav.querySelectorAll("[data-bgh-cart-count]").forEach(function(badge){badge.textContent=total>99?"99+":String(total);badge.hidden=total<=0 && !homePath;});
  }
  function updateUnread(){
    var badge=nav.querySelector("[data-bgh-unread-count]");
    if(!badge)return;
    var token="";
    try{token=localStorage.getItem(TOKEN_KEY)||"";}catch(error){}
    if(!token){badge.hidden=true;badge.textContent="0";return;}
    fetch("/api/customer/notifications/unread-count",{method:"GET",headers:{Authorization:"Bearer "+token},credentials:"same-origin",cache:"no-store"})
      .then(function(response){if(!response.ok)throw new Error("Unread count unavailable");return response.json();})
      .then(function(data){
        var count=data&&data.success!==false?Math.max(0,Number(data.unread_count)||0):0;
        badge.textContent=count>99?"99+":String(count);
        badge.hidden=count<=0;
        var target=badge.closest("[data-bgh-nav='notifications']");
        if(target)target.setAttribute("aria-label",count?"নোটিফিকেশন, অপঠিত "+count:"নোটিফিকেশন");
      }).catch(function(){badge.hidden=true;});
  }
  updateCart();updateUnread();
  window.addEventListener("pageshow",function(){updateCart();updateUnread();});
  window.addEventListener("bazar-ghor:customer-auth-changed",function(){updateUnread();});
  document.addEventListener("visibilitychange",function(){if(!document.hidden)updateUnread();});
  window.addEventListener("storage",function(event){if(event.key==="bazarGhorCart"||event.key===TOKEN_KEY){updateCart();updateUnread();}});
  window.BazarGhorRefreshNavigationBadges=function(){updateCart();updateUnread();};
})();
