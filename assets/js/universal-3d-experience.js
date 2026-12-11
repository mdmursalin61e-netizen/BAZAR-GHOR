/* BAZAR GHOR — lightweight bilingual interface helper.
   Decorative WebGL, 3D tilt, cursor and ripple engines have been removed. */
(function(){
"use strict";
const doc=document,root=doc.documentElement;
function ensureProfessionalDesignStyles(){
 if(!doc.head||doc.querySelector('link[href*="homepage-professional-polish.css"]'))return;
 const link=doc.createElement("link");
 link.rel="stylesheet";
 link.href="/assets/css/homepage-professional-polish.css?v=20261211-header-layout-1";
 link.dataset.bghProfessionalDesign="true";
 doc.head.appendChild(link);
}
ensureProfessionalDesignStyles();
/* BAZAR GHOR bilingual interface helper — visual/text-only; never changes form values or business data. */
function addLanguageToggle(){
 if(doc.getElementById("bghLanguageToggle"))return;
 const pairs=[
 ["Home","হোম"],["Shop","শপ"],["Categories","ক্যাটাগরি"],["Search","খুঁজুন"],["Cart","কার্ট"],["Account","অ্যাকাউন্ট"],["My Account","আমার অ্যাকাউন্ট"],["Wishlist","ইচ্ছেতালিকা"],["Notifications","নোটিফিকেশন"],["Orders","অর্ডার"],["Track Order","অর্ডার ট্র্যাক"],["Order Tracking","অর্ডার ট্র্যাকিং"],["Customer Support","কাস্টমার সাপোর্ট"],["Contact Us","যোগাযোগ করুন"],["About Us","আমাদের সম্পর্কে"],["FAQ","সাধারণ জিজ্ঞাসা"],["Login","লগইন"],["Sign In","সাইন ইন"],["Register","রেজিস্ট্রেশন"],["Sign Up","নিবন্ধন"],["Logout","লগআউট"],["Dashboard","ড্যাশবোর্ড"],["Admin","অ্যাডমিন"],["Supplier","সাপ্লায়ার"],["Products","পণ্যসমূহ"],["Product","পণ্য"],["Categories","ক্যাটাগরি"],["Price","দাম"],["Quantity","পরিমাণ"],["Available","স্টকে আছে"],["Out of Stock","স্টক শেষ"],["Add to Cart","কার্টে যোগ করুন"],["Buy Now","এখনই কিনুন"],["View Details","বিস্তারিত দেখুন"],["Details","বিস্তারিত"],["Description","বর্ণনা"],["Reviews","রিভিউ"],["Rating","রেটিং"],["Sort By","সাজান"],["Filter","ফিল্টার"],["Clear","মুছুন"],["Apply","প্রয়োগ করুন"],["Save","সংরক্ষণ করুন"],["Cancel","বাতিল"],["Delete","মুছে ফেলুন"],["Edit","সম্পাদনা"],["Update","আপডেট"],["Submit","জমা দিন"],["Continue","চালিয়ে যান"],["Back","ফিরে যান"],["Next","পরবর্তী"],["Close","বন্ধ করুন"],["Loading...","লোড হচ্ছে..."],["Please wait...","অনুগ্রহ করে অপেক্ষা করুন..."],["No products found","কোনো পণ্য পাওয়া যায়নি"],["Order Summary","অর্ডারের সারাংশ"],["Checkout","চেকআউট"],["Complete Your Order","আপনার অর্ডার সম্পন্ন করুন"],["Delivery Address","ডেলিভারি ঠিকানা"],["Payment Method","পেমেন্ট পদ্ধতি"],["Cash on Delivery","ক্যাশ অন ডেলিভারি"],["Place Order","অর্ডার নিশ্চিত করুন"],["Order Placed","অর্ডার সম্পন্ন হয়েছে"],["Subtotal","সাবটোটাল"],["Delivery Charge","ডেলিভারি চার্জ"],["Total","সর্বমোট"],["Name","নাম"],["Email","ইমেইল"],["Phone","ফোন"],["Address","ঠিকানা"],["Password","পাসওয়ার্ড"],["Confirm Password","পাসওয়ার্ড নিশ্চিত করুন"],["Message","বার্তা"],["Send","পাঠান"],["Help","সহায়তা"],["Settings","সেটিংস"],["Reports","রিপোর্ট"],["Analytics","অ্যানালিটিক্স"],["Inventory","ইনভেন্টরি"],["Customers","কাস্টমার"],["Delivery","ডেলিভারি"],["Shipping","শিপিং"],["Returns","রিটার্ন"],["Privacy Policy","গোপনীয়তা নীতি"],["Terms & Conditions","শর্তাবলি"],["English","ইংরেজি"],["বাংলা","বাংলা"],["Flash Sale","ফ্ল্যাশ সেল"],["Featured Products","নির্বাচিত পণ্য"],["Top Products","সেরা পণ্য"],["Best Sellers","সর্বাধিক বিক্রিত"],["New Arrivals","নতুন পণ্য"],["Popular Categories","জনপ্রিয় ক্যাটাগরি"],["Shop Now","এখনই কিনুন"],["View All","সব দেখুন"],["See More","আরও দেখুন"],["Your Cart","আপনার কার্ট"],["Shopping Cart","শপিং কার্ট"],["Cart is empty","কার্ট খালি"],["Continue Shopping","কেনাকাটা চালিয়ে যান"],["Remove","সরান"],["Increase Quantity","পরিমাণ বাড়ান"],["Decrease Quantity","পরিমাণ কমান"],["Order History","অর্ডারের ইতিহাস"],["Order Status","অর্ডারের অবস্থা"],["Pending","অপেক্ষমাণ"],["Processing","প্রক্রিয়াধীন"],["Shipped","পাঠানো হয়েছে"],["Delivered","ডেলিভারি সম্পন্ন"],["Cancelled","বাতিল"],["Payment Status","পেমেন্টের অবস্থা"],["Cash on Delivery (COD)","ক্যাশ অন ডেলিভারি (COD)"],["bKash","বিকাশ"],["Nagad","নগদ"],["Mobile Banking","মোবাইল ব্যাংকিং"],["Verify Payment","পেমেন্ট যাচাই করুন"],["Transaction ID","ট্রানজ্যাকশন আইডি"],["Customer Name","গ্রাহকের নাম"],["Customer Phone","গ্রাহকের ফোন"],["Business Account","ব্যবসায়িক অ্যাকাউন্ট"],["Customer Account","গ্রাহক অ্যাকাউন্ট"],["Store","স্টোর"],["My Store","আমার স্টোর"],["Seller","বিক্রেতা"],["Manage Products","পণ্য পরিচালনা"],["Manage Orders","অর্ডার পরিচালনা"],["Order Management","অর্ডার ব্যবস্থাপনা"],["Product Management","পণ্য ব্যবস্থাপনা"],["Add Product","পণ্য যোগ করুন"],["Add New Product","নতুন পণ্য যোগ করুন"],["Upload Image","ছবি আপলোড করুন"],["Choose File","ফাইল নির্বাচন করুন"],["No data found","কোনো তথ্য পাওয়া যায়নি"],["Search products","পণ্য খুঁজুন"],["Search here...","এখানে খুঁজুন..."],["Enter your name","আপনার নাম লিখুন"],["Enter your phone","আপনার ফোন নম্বর লিখুন"],["Enter your address","আপনার ঠিকানা লিখুন"],["Order Details","অর্ডারের বিস্তারিত"],["Track Your Order","আপনার অর্ডার ট্র্যাক করুন"],["Estimated Delivery","সম্ভাব্য ডেলিভারি"],["Thank You!","ধন্যবাদ!"],["Order Successful","অর্ডার সফল হয়েছে"],["Something went wrong","কিছু একটা সমস্যা হয়েছে"],["Try Again","আবার চেষ্টা করুন"],["Network Error","নেটওয়ার্ক সমস্যা"],["Connection lost","সংযোগ বিচ্ছিন্ন"],["Welcome","স্বাগতম"],["Welcome Back","আবারও স্বাগতম"],["Create Account","অ্যাকাউন্ট তৈরি করুন"],["Forgot Password?","পাসওয়ার্ড ভুলে গেছেন?"],["What are you looking for?","কি খুঁজছেন?"],["Search products","পণ্য খুঁজুন"]
 ];
 const bnToEn=new Map(pairs.map(([en,bn])=>[bn,en]));
 const enToBn=new Map(pairs.map(([en,bn])=>[en,bn]));
 let lang="bn";
 try{lang=localStorage.getItem("bgh-language")==="en"?"en":"bn"}catch(e){}
 root.lang=lang;
 const button=doc.createElement("button");
 button.id="bghLanguageToggle";button.type="button";button.className="bgh-language-toggle";
 button.setAttribute("aria-label","Change website language");
 button.innerHTML='<span aria-hidden="true">文</span><span class="bgh-language-label"></span>';
 function translateNode(node){
  if(!node||node.nodeType!==Node.TEXT_NODE)return;
  const raw=node.nodeValue,trim=raw.trim();if(!trim||trim.length>110)return;
  const map=lang==="bn"?enToBn:bnToEn;
  const replacement=map.get(trim);
  if(replacement)node.nodeValue=raw.replace(trim,replacement);
 }
 function applyLanguage(){
  lang=lang==="bn"?"en":"bn";
  try{localStorage.setItem("bgh-language",lang)}catch(e){}
  root.lang=lang;
  button.querySelector(".bgh-language-label").textContent=lang==="bn"?"English":"বাংলা";
  button.setAttribute("aria-label",lang==="bn"?"Switch to English":"বাংলায় পরিবর্তন করুন");
  // Only translate exact, known interface phrases. Inputs, placeholders, values, scripts and editable areas are excluded.
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){
   const p=n.parentElement;if(!p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle"))return NodeFilter.FILTER_REJECT;
   return NodeFilter.FILTER_ACCEPT;
  }});
  let n;while((n=walker.nextNode()))translateNode(n);
  doc.querySelectorAll("[aria-label],[title]").forEach(el=>{
   ["aria-label","title"].forEach(attr=>{const v=el.getAttribute(attr);const map=lang==="bn"?enToBn:bnToEn;if(map.has(v))el.setAttribute(attr,map.get(v))});
  });
  doc.querySelectorAll("[placeholder]").forEach(el=>{
   const value=el.getAttribute("placeholder");
   const map=lang==="bn"?enToBn:bnToEn;
   if(map.has(value))el.setAttribute("placeholder",map.get(value));
  });
 }
 button.addEventListener("click",applyLanguage);
 button.querySelector(".bgh-language-label").textContent=lang==="bn"?"English":"বাংলা";
 // Apply the saved/default language immediately on first render.
 if(lang==="bn"){
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
  let n;while((n=walker.nextNode())){const v=n.nodeValue.trim();if(enToBn.has(v))n.nodeValue=n.nodeValue.replace(v,enToBn.get(v))}
 }
 const host=doc.querySelector(".market-header .market-actions,.admin-topbar,.topbar,header nav");
 if(host){
  const anchor=host.querySelector(".market-icon-link,#accountBtn,.market-account,.cart-link,.market-cart");
  if(anchor)host.insertBefore(button,anchor);else host.appendChild(button);
 }
 // Translate exact known phrases added later by product lists, dialogs and dashboards.
 if("MutationObserver"in window){
  const translateTree=node=>{
   if(!node)return;
   if(node.nodeType===Node.TEXT_NODE){translateNode(node);return}
   if(node.nodeType!==Node.ELEMENT_NODE)return;
   if(node.matches("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle"))return;
   const walker=doc.createTreeWalker(node,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
   let textNode;while((textNode=walker.nextNode()))translateNode(textNode);
  };
  const dynamicObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(translateTree)));
  dynamicObserver.observe(doc.body,{childList:true,subtree:true});
 }
 if(lang==="en"){
  // Restore English on reload by reversing the known Bengali phrases in the initially rendered page.
  const map=bnToEn,walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode(n){const p=n.parentElement;return !p||p.closest("script,style,noscript,textarea,input,select,option,[contenteditable=true],#bghLanguageToggle")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}});
  let n;while((n=walker.nextNode())){const v=n.nodeValue.trim();if(map.has(v))n.nodeValue=n.nodeValue.replace(v,map.get(v))}
  doc.querySelectorAll("[placeholder]").forEach(el=>{const v=el.getAttribute("placeholder");if(bnToEn.has(v))el.setAttribute("placeholder",bnToEn.get(v))});
 }
}

function init(){addLanguageToggle()}
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
