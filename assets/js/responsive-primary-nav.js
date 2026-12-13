/* BAZAR GHOR — shared five-item navigation. One DOM adapts to desktop/mobile CSS. */
(function(){
  "use strict";
  if(window.__BGH_RESPONSIVE_NAV_V1)return;
  window.__BGH_RESPONSIVE_NAV_V1=true;
  var TOKEN_KEY="bazarGhorCustomerToken";
  var homePath=window.location.pathname==="/"||window.location.pathname.endsWith("/index.html");
  var nav=document.querySelector("[data-bgh-primary-nav]");
  var SVG_NS="http://www.w3.org/2000/svg";
  function el(tag,attrs,text){
    var node=document.createElement(tag);
    Object.keys(attrs||{}).forEach(function(key){if(key==="className")node.className=attrs[key];else node.setAttribute(key,attrs[key]);});
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function iconNode(type){
    var wrap=el("span",{className:"bgh-nav-icon","aria-hidden":"true"});
    var svg=document.createElementNS(SVG_NS,"svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("width","22");
    svg.setAttribute("height","22");
    svg.setAttribute("fill","none");
    svg.setAttribute("stroke","currentColor");
    svg.setAttribute("stroke-width","1.8");
    svg.setAttribute("stroke-linecap","round");
    svg.setAttribute("stroke-linejoin","round");
    function shape(name,attrs){
      var node=document.createElementNS(SVG_NS,name);
      Object.keys(attrs).forEach(function(key){node.setAttribute(key,attrs[key]);});
      svg.appendChild(node);
    }
    if(type==="home"){
      shape("path",{d:"M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5M9.5 21v-7h5v7"});
    }else if(type==="categories"){
      shape("rect",{x:"3.5",y:"3.5",width:"7",height:"7",rx:"1.3"});
      shape("rect",{x:"13.5",y:"3.5",width:"7",height:"7",rx:"1.3"});
      shape("rect",{x:"3.5",y:"13.5",width:"7",height:"7",rx:"1.3"});
      shape("rect",{x:"13.5",y:"13.5",width:"7",height:"7",rx:"1.3"});
    }else if(type==="cart"){
      shape("path",{d:"M3 4h2l2.2 10.4a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 1.9-1.5L21 8H6"});
      shape("circle",{cx:"10",cy:"20",r:"1.2"});
      shape("circle",{cx:"18",cy:"20",r:"1.2"});
    }else if(type==="notifications"){
      shape("path",{d:"M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 22h4"});
    }else{
      shape("circle",{cx:"12",cy:"8",r:"4"});
      shape("path",{d:"M4.5 21a7.5 7.5 0 0 1 15 0"});
    }
    wrap.appendChild(svg);
    return wrap;
  }
  function makeNav(){
    nav=el("nav",{id:"bghPrimaryNav",className:"bgh-primary-nav","data-bgh-primary-nav":"","aria-label":"প্রধান নেভিগেশন"});
    function item(key,href,label){
      var node=el("a",{className:"bgh-nav-item",href:href,"data-bgh-nav":key});
      node.appendChild(iconNode(key));
      node.appendChild(el("span",{className:"bgh-nav-label"},label));
      return node;
    }
    nav.appendChild(item("home",homePath?"#home":"/","হোম"));
    nav.appendChild(item("categories","/pages/store-categories.html","ক্যাটাগরি"));
    var cart=item("cart",homePath?"#cart":"/pages/cart.html","কার্ট");
    cart.classList.add("cart-link","market-cart");
    cart.querySelector(".bgh-nav-icon").appendChild(el("b",{className:"bgh-nav-badge bgh-cart-badge","data-bgh-cart-count":"","hidden":""},"0"));
    nav.appendChild(cart);
    var notice=item("notifications","/pages/notifications.html","নোটিফিকেশন");
    notice.querySelector(".bgh-nav-icon").appendChild(el("b",{className:"bgh-nav-badge","data-bgh-unread-count":"","hidden":""},"0"));
    nav.appendChild(notice);
    var account=homePath?el("button",{type:"button",id:"accountBtn",className:"bgh-nav-item","data-bgh-nav":"account","aria-label":"অ্যাকাউন্ট"}):el("a",{href:"/pages/my-account.html",className:"bgh-nav-item","data-bgh-nav":"account"});
    account.appendChild(iconNode("account"));
    account.appendChild(el("span",{className:"bgh-nav-label"},"অ্যাকাউন্ট"));
    nav.appendChild(account);
    var host=document.getElementById("bghNavMount")||document.querySelector("header")||document.body;
    if(host.tagName==="HEADER"){
      host.querySelectorAll("a[href]").forEach(function(link){
        if(link.closest("[data-bgh-primary-nav]"))return;
        var href=String(link.getAttribute("href")||"").toLowerCase();
        var label=String(link.getAttribute("aria-label")||link.textContent||"").replace(/\s+/g," ").trim().toLowerCase();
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
    if(/store-categories|category-products|categories/.test(path))return "categories";
    if(/notifications|push-notification-settings/.test(path))return "notifications";
    if(/cart|apply-coupon/.test(path))return "cart";
    if(/my-account|register|login|track-order|my-support-messages|customer-support|order-invoice|returns|wishlist/.test(path))return "account";
    return "";
  }
  function setActive(){
    var active=activeKey();
    nav.querySelectorAll("[data-bgh-nav]").forEach(function(node){
      var selected=node.getAttribute("data-bgh-nav")===active;
      node.classList.toggle("is-active",selected);
      if(selected)node.setAttribute("aria-current","page");else node.removeAttribute("aria-current");
    });
  }
  setActive();
  function updateCart(){
    var total=0;
    try{
      var cart=JSON.parse(localStorage.getItem("bazarGhorCart")||"[]");
      if(Array.isArray(cart))total=cart.reduce(function(sum,item){return sum+Math.max(0,Number(item.qty)||0);},0);
    }catch(error){}
    nav.querySelectorAll("[data-bgh-cart-count]").forEach(function(badge){badge.textContent=total>99?"99+":String(total);badge.hidden=total<=0&&!homePath;});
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
  window.addEventListener("pageshow",function(){setActive();updateCart();updateUnread();});
  window.addEventListener("hashchange",setActive);
  window.addEventListener("bazar-ghor:customer-auth-changed",function(){updateUnread();});
  document.addEventListener("visibilitychange",function(){if(!document.hidden)updateUnread();});
  window.addEventListener("storage",function(event){if(event.key==="bazarGhorCart"||event.key===TOKEN_KEY){updateCart();updateUnread();}});
  window.BazarGhorRefreshNavigationBadges=function(){updateCart();updateUnread();};
})();
