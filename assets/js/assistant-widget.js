"use strict";
(function(){
 if(window.__BAZAR_GHOR_ASSISTANT_WIDGET__)return;
 window.__BAZAR_GHOR_ASSISTANT_WIDGET__=true;
 const API="/api/assistant";
 const TOKEN_KEY="bazarGhorCustomerToken";
 const STORAGE_KEY="bghAssistantSessionV1";
 const DEFAULT_CHIPS=["অর্ডার কীভাবে করব?","আমার অর্ডার কোথায়?","রিটার্ন ও রিফান্ড","পেমেন্ট সমস্যা","ডেলিভারি চার্জ","পণ্য খুঁজে দিন"];
 const EN_CHIPS=["How do I order?","Where is my order?","Return and refund","Payment help","Delivery charge","Find products"];
 const $=function(id){return document.getElementById(id);};
 let config=null,sessionId="",history=[],lastConversationId=null,language="bn",speakerOn=true,recognition=null;
 let currentAudio=null,typing=false,panelOpen=false,recognitionLanguageFallback=false;
 function token(){try{return localStorage.getItem(TOKEN_KEY)||"";}catch{return "";}}
 function uuid(){
  if(window.crypto&&typeof window.crypto.randomUUID==="function")return window.crypto.randomUUID();
  return"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){const r=Math.random()*16|0;return(c==="x"?r:(r&3|8)).toString(16);});
 }
 function safeSession(){
  try{const old=sessionStorage.getItem(STORAGE_KEY);if(old&&/^[0-9a-f-]{36}$/i.test(old))return old;const id=uuid();sessionStorage.setItem(STORAGE_KEY,id);return id;}
  catch{return uuid();}
 }
 function api(path,body){
  const headers={"Content-Type":"application/json"};
  const bearer=token();if(bearer)headers.Authorization="Bearer "+bearer;
  return fetch(API+path,{method:body?"POST":"GET",headers:headers,credentials:"include",cache:"no-store",body:body?JSON.stringify(body):undefined})
   .then(async function(response){const data=await response.json().catch(function(){return{};});if(!response.ok){const error=new Error(data.message||"অনুরোধ সম্পন্ন হয়নি।");error.status=response.status;throw error;}return data;});
 }
 function safeImage(url){
  try{const parsed=new URL(String(url||""),window.location.origin);return(parsed.protocol==="https:"||parsed.protocol==="http:")?parsed.href:"";}
  catch{return"";}
 }
 function createRoot(){
  const root=document.createElement("div");root.id="bghAssistantRoot";
  root.innerHTML=
   '<button type="button" id="bghAssistantFab" aria-label="BAZAR GHOR AI সহকারী খুলুন" aria-expanded="false">'+
    '<img src="/assets/brand/bazar-ghor-icon-192.webp" alt=""></button>'+
   '<section id="bghAssistantPanel" role="dialog" aria-modal="false" aria-label="BAZAR GHOR AI Shopping Assistant" hidden>'+
    '<header class="bgh-asst-header">'+
     '<img src="/assets/brand/bazar-ghor-icon-192.webp" alt="">'+
     '<div class="bgh-asst-title"><strong>বাজার ঘর সহকারী</strong><small>AI সহকারী · বাংলা / English</small></div>'+
     '<div class="bgh-asst-head-tools">'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClear" type="button" aria-label="কথোপকথন মুছুন" title="কথোপকথন মুছুন">⌫</button>'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClose" type="button" aria-label="বন্ধ করুন">×</button>'+
     '</div>'+
    '</header>'+
    '<div class="bgh-asst-notice" id="bghAssistantPrivacy">আমি একটি AI সহকারী। এই কথোপকথন সাপোর্ট উন্নত করার জন্য সীমিত সময় সংরক্ষিত হতে পারে। কখনো পাসওয়ার্ড, PIN বা OTP লিখবেন না। মাইক্রোফোন শুধু আপনি চাপলে চালু হবে।</div>'+
    '<div class="bgh-asst-scroll" id="bghAssistantScroll" aria-live="polite">'+
     '<div class="bgh-asst-chips" id="bghAssistantChips"></div>'+
     '<div id="bghAssistantMessages"></div>'+
     '<div id="bghAssistantStatus" class="bgh-asst-status" role="status"></div>'+
    '</div>'+
    '<footer class="bgh-asst-footer">'+
     '<div class="bgh-asst-tools">'+
      '<button class="bgh-asst-tool" id="bghAssistantMic" type="button" aria-label="বাংলায় কথা বলুন" title="মাইক্রোফোন">🎙</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantStop" type="button" aria-label="কথা বলা থামান" title="থামান">■</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantSpeaker" type="button" aria-pressed="true" title="স্পিকার চালু বা বন্ধ">🔊</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantLanguage" type="button" aria-pressed="false">English</button>'+
      '<span id="bghAssistantMicInfo">মাইক চাপলে কথা শনাক্ত হবে</span>'+
     '</div>'+
     '<form class="bgh-asst-input-row" id="bghAssistantForm">'+
      '<textarea class="bgh-asst-input" id="bghAssistantInput" rows="1" maxlength="500" placeholder="আপনার প্রশ্ন লিখুন..." aria-label="আপনার প্রশ্ন"></textarea>'+
      '<button class="bgh-asst-send" id="bghAssistantSend" type="submit" aria-label="পাঠান">➤</button>'+
     '</form>'+
     '<button class="bgh-asst-human" id="bghAssistantHuman" type="button">মানুষের সঙ্গে কথা বলুন · Support Ticket</button>'+
    '</footer>'+
   '</section>';
  document.body.appendChild(root);
  return root;
 }
 function addTextMessage(role,text){
  const messages=$("bghAssistantMessages");
  const node=document.createElement("div");
  node.className="bgh-asst-message "+(role==="user"?"user":"assistant");
  node.textContent=String(text||"");
  messages.appendChild(node);
  scrollBottom();
  return node;
 }
 function scrollBottom(){const box=$("bghAssistantScroll");if(box)box.scrollTop=box.scrollHeight;}
 function setStatus(text){const node=$("bghAssistantStatus");if(node)node.textContent=text||"";}
 function setBusy(value){
  typing=Boolean(value);
  $("bghAssistantSend").disabled=typing;
  $("bghAssistantInput").disabled=typing;
  if(typing)setStatus(language==="en"?"Writing a reply…":"উত্তর তৈরি হচ্ছে…");
  else setStatus("");
 }
 function showProducts(products){
  if(!Array.isArray(products)||!products.length)return;
  const wrap=document.createElement("div");wrap.className="bgh-asst-products";
  products.slice(0,3).forEach(function(product){
   const card=document.createElement("article");card.className="bgh-asst-product";
   const image=document.createElement("img");image.alt=String(product.name||"পণ্য");image.loading="lazy";
   image.src=safeImage(product.image)||"/assets/brand/bazar-ghor-icon-192.webp";
   const info=document.createElement("div");
   const name=document.createElement("strong");name.textContent=String(product.name||"পণ্য");
   const price=document.createElement("small");
   const amount=Number(product.price);
   price.textContent=Number.isFinite(amount)?"৳"+amount.toLocaleString("bn-BD",{maximumFractionDigits:2}):"দাম সাইটে দেখুন";
   const stock=document.createElement("small");
   stock.textContent=Number(product.stock)>0?"স্টকে আছে":"বর্তমানে স্টকে নেই";
   const link=document.createElement("a");
   link.href="/?product="+encodeURIComponent(String(product.id||""))+"#productList";
   link.textContent="পণ্যটি দেখুন";
   info.append(name,price,stock,link);card.append(image,info);wrap.appendChild(card);
  });
  $("bghAssistantMessages").appendChild(wrap);scrollBottom();
 }
 function addFeedback(conversationId){
  if(!conversationId)return;
  const box=document.createElement("div");box.className="bgh-asst-feedback";
  ["👍","👎"].forEach(function(label,index){
   const btn=document.createElement("button");btn.type="button";btn.textContent=label;btn.setAttribute("aria-label",index?"উত্তরটি সহায়ক নয়":"উত্তরটি সহায়ক");
   btn.addEventListener("click",function(){
    api("/feedback",{conversationId:conversationId,sessionId:sessionId,helpful:index===0}).catch(function(){});
    box.textContent=index===0?"ধন্যবাদ!":"ধন্যবাদ, বিষয়টি নোট করা হয়েছে।";
   },{once:true});
   box.appendChild(btn);
  });
  $("bghAssistantMessages").appendChild(box);
 }
 function stopSpeaking(){
  try{if(window.speechSynthesis)window.speechSynthesis.cancel();}catch{}
  if(currentAudio){currentAudio.pause();currentAudio.removeAttribute("src");currentAudio=null;}
 }
 function selectBanglaVoice(){
  if(!window.speechSynthesis)return null;
  const voices=window.speechSynthesis.getVoices()||[];
  const bangla=voices.filter(function(v){return /^bn(-|_)/i.test(v.lang||"");});
  if(!bangla.length)return null;
  return bangla.find(function(v){return/nabanita|tanishaa|female|woman/i.test(v.name||"");})||bangla[0];
 }
 async function speakReply(text){
  if(!speakerOn||!config||!config.voiceEnabled||!text)return;
  stopSpeaking();
  if(language==="bn"&&config.premiumVoiceAvailable){
   try{
    const response=await fetch(API+"/speak",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",body:JSON.stringify({text:text})});
    if(response.ok){
     const blob=await response.blob();const url=URL.createObjectURL(blob);
     currentAudio=new Audio(url);currentAudio.onended=function(){URL.revokeObjectURL(url);currentAudio=null;};
     currentAudio.onerror=function(){URL.revokeObjectURL(url);currentAudio=null;};
     await currentAudio.play();return;
    }
   }catch(error){console.warn("Premium Bangla voice fallback:",error.message);}
  }
  if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==="undefined")return;
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang=language==="en"?"en-US":"bn-BD";
  const voice=language==="en"
   ?(window.speechSynthesis.getVoices()||[]).find(function(v){return/^en(-|_)/i.test(v.lang||"");})
   :selectBanglaVoice();
  if(voice)utterance.voice=voice;
  utterance.rate=language==="en"?0.98:0.9;utterance.pitch=1.05;
  window.speechSynthesis.speak(utterance);
 }
 function renderOrderLookupForm(){
  const card=document.createElement("form");card.className="bgh-asst-form-card";
  const title=document.createElement("strong");title.textContent="অর্ডার যাচাই করুন";card.appendChild(title);
  const idLabel=document.createElement("label");idLabel.textContent="Order ID / Order Number";
  const idInput=document.createElement("input");idInput.required=true;idInput.maxLength=40;idInput.placeholder="যেমন: 1024";
  const phoneLabel=document.createElement("label");phoneLabel.textContent="ফোন নম্বর (Guest হলে আবশ্যক)";
  const phoneInput=document.createElement("input");phoneInput.inputMode="tel";phoneInput.maxLength=24;phoneInput.placeholder="অর্ডারে দেওয়া ফোন নম্বর";
  const submit=document.createElement("button");submit.className="bgh-asst-action";submit.type="submit";submit.textContent="অর্ডার দেখুন";
  card.append(idLabel,idInput,phoneLabel,phoneInput,submit);
  card.addEventListener("submit",async function(event){
   event.preventDefault();submit.disabled=true;submit.textContent="যাচাই হচ্ছে…";
   try{
    const result=await api("/order-lookup",{orderId:idInput.value.trim(),phone:phoneInput.value.trim()});
    const order=result.order;
    const statusText="অর্ডার #"+order.orderNumber+"\nঅবস্থা: "+(order.status||"আপডেট নেই")+"\nডেলিভারি: "+(order.deliveryStatus||"আপডেট নেই")+"\nপেমেন্ট: "+(order.paymentStatus||"আপডেট নেই")+"\nমোট: ৳"+Number(order.total||0).toLocaleString("bn-BD")+
      (order.trackingNumber?"\nTracking: "+order.trackingNumber:"");
    addTextMessage("assistant",statusText);
    if(Array.isArray(order.timeline)&&order.timeline.length){
     addTextMessage("assistant","অর্ডারের আপডেট:\n"+order.timeline.slice(-8).map(function(e){return(e.status||e.type)+" — "+(e.note||"");}).join("\n"));
    }
   }catch(error){addTextMessage("assistant",error.message);}
   finally{submit.disabled=false;submit.textContent="অর্ডার দেখুন";scrollBottom();}
  });
  $("bghAssistantMessages").appendChild(card);scrollBottom();
 }
 function renderHandoffForm(){
  const card=document.createElement("form");card.className="bgh-asst-form-card";
  const title=document.createElement("strong");title.textContent="মানুষের Support সদস্যকে বার্তা";
  const textLabel=document.createElement("label");textLabel.textContent="আপনার সমস্যাটি লিখুন";
  const message=document.createElement("textarea");message.required=true;message.minLength=5;message.maxLength=4000;message.placeholder="কী সমস্যা হচ্ছে সংক্ষেপে লিখুন...";
  const idLabel=document.createElement("label");idLabel.textContent="Order ID (ঐচ্ছিক)";
  const order=document.createElement("input");order.maxLength=40;order.placeholder="অর্ডার নম্বর থাকলে লিখুন";
  let guestName=null,guestPhone=null,guestEmail=null;
  if(!token()){
   const nameLabel=document.createElement("label");nameLabel.textContent="আপনার নাম";
   guestName=document.createElement("input");guestName.required=true;guestName.maxLength=150;guestName.placeholder="নাম লিখুন";
   const phoneLabel=document.createElement("label");phoneLabel.textContent="ফোন নম্বর";
   guestPhone=document.createElement("input");guestPhone.required=true;guestPhone.inputMode="tel";guestPhone.maxLength=24;guestPhone.placeholder="অর্ডারে দেওয়া ফোন নম্বর";
   const emailLabel=document.createElement("label");emailLabel.textContent="Email (ঐচ্ছিক)";
   guestEmail=document.createElement("input");guestEmail.type="email";guestEmail.maxLength=255;guestEmail.placeholder="Email থাকলে লিখুন";
   card.append(nameLabel,guestName,phoneLabel,guestPhone,emailLabel,guestEmail);
  }
  const submit=document.createElement("button");submit.className="bgh-asst-action";submit.type="submit";submit.textContent="Support Ticket তৈরি করুন";
  card.append(title,textLabel,message,idLabel,order,submit);
  card.addEventListener("submit",async function(event){
   event.preventDefault();submit.disabled=true;
   try{
    const result=await api("/handoff",{
     subject:"BAZAR GHOR AI Assistant Support",message:message.value.trim(),
     orderId:order.value.trim(),sessionId:sessionId,category:"general",
     guestName:guestName?guestName.value.trim():"",guestPhone:guestPhone?guestPhone.value.trim():"",
     guestEmail:guestEmail?guestEmail.value.trim():""
    });
    addTextMessage("assistant","আপনার Support Ticket তৈরি হয়েছে। Ticket Number: "+result.ticket.ticket_number+"। একজন Support সদস্য উত্তর দেবেন।");
    card.remove();
   }catch(error){
    if(error.status===401){
     addTextMessage("assistant","আপনার সেশন যাচাই হয়নি। লগইন করুন অথবা Guest হিসেবে নাম ও ফোন নম্বর দিন।");
    }else addTextMessage("assistant",error.message);
   }finally{submit.disabled=false;scrollBottom();}
  });
  $("bghAssistantMessages").appendChild(card);scrollBottom();
 }
 function setLanguage(value){
  language=value==="en"?"en":"bn";
  $("bghAssistantLanguage").textContent=language==="en"?"বাংলা":"English";
  $("bghAssistantLanguage").setAttribute("aria-pressed",String(language==="en"));
  $("bghAssistantInput").placeholder=language==="en"?"Write your question...":"আপনার প্রশ্ন লিখুন...";
  $("bghAssistantHuman").textContent=language==="en"?"Talk to a human · Support Ticket":"মানুষের সঙ্গে কথা বলুন · Support Ticket";
  $("bghAssistantMicInfo").textContent=language==="en"?"Tap the mic to speak":"মাইক চাপলে কথা শনাক্ত হবে";
  const chips=$("bghAssistantChips");chips.replaceChildren();
  (language==="en"?EN_CHIPS:(config&&config.quickReplies)||DEFAULT_CHIPS).forEach(function(label){
   const btn=document.createElement("button");btn.className="bgh-asst-chip";btn.type="button";btn.textContent=label;
   btn.addEventListener("click",function(){sendMessage(label);});
   chips.appendChild(btn);
  });
 }
 async function sendMessage(raw){
  const message=String(raw||"").trim();if(!message||typing)return;
  stopSpeaking();
  addTextMessage("user",message);
  $("bghAssistantInput").value="";
  setBusy(true);
  try{
   const result=await api("/",{message:message,sessionId:sessionId,history:history.slice(-6),language:language});
   if(result.sensitiveInput){addTextMessage("assistant",result.reply);setBusy(false);return;}
   history.push({role:"user",content:message},{role:"assistant",content:result.reply});
   history=history.slice(-8);
   addTextMessage("assistant",result.reply);
   showProducts(result.products);
   lastConversationId=result.conversationId||null;
   addFeedback(lastConversationId);
   if(result.action==="order_lookup")renderOrderLookupForm();
   if(result.handoffRecommended&&language==="bn")addTextMessage("assistant","আপনি চাইলে নিচের Support Ticket বাটন দিয়ে একজন মানুষের সাহায্য নিতে পারেন।");
   setBusy(false);speakReply(result.reply);
  }catch(error){
   setBusy(false);
   addTextMessage("assistant",error.message||"এই মুহূর্তে উত্তর দেওয়া যাচ্ছে না। আবার চেষ্টা করুন।");
  }
 }
 function togglePanel(force){
  panelOpen=typeof force==="boolean"?force:!panelOpen;
  $("bghAssistantPanel").hidden=!panelOpen;
  $("bghAssistantFab").setAttribute("aria-expanded",String(panelOpen));
  if(panelOpen){$("bghAssistantInput").focus({preventScroll:true});scrollBottom();}
  else stopSpeaking();
 }
 function configureVoice(){
  const Mic=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!config||!config.voiceEnabled){$("bghAssistantMic").hidden=true;$("bghAssistantMicInfo").textContent="Voice বন্ধ আছে; লিখে প্রশ্ন করুন।";return;}
  const premium=Boolean(config&&config.premiumVoiceAvailable);
  if(!Mic){$("bghAssistantMic").hidden=true;$("bghAssistantMicInfo").textContent="এই ব্রাউজারে voice input নেই; লিখে প্রশ্ন করুন।";return;}
  const hasBanglaVoice=premium||Boolean(selectBanglaVoice());
  if(!hasBanglaVoice){
   $("bghAssistantMic").hidden=true;
   $("bghAssistantMicInfo").textContent="এই ব্রাউজারে বাংলা voice নেই; লিখে প্রশ্ন করুন।";
   return;
  }
  recognition=new Mic();
  recognition.lang=language==="en"?"en-US":"bn-BD";
  recognition.interimResults=true;recognition.continuous=false;
  recognition.onstart=function(){stopSpeaking();$("bghAssistantMic").setAttribute("aria-pressed","true");$("bghAssistantMicInfo").textContent="শুনছি… কথা বলুন";};
  recognition.onresult=function(event){
   let transcript="";
   for(let i=event.resultIndex;i<event.results.length;i++)transcript+=event.results[i][0].transcript;
   $("bghAssistantInput").value=transcript;
   if(event.results[event.results.length-1].isFinal){$("bghAssistantMicInfo").textContent="আপনার কথা শনাক্ত হয়েছে";sendMessage(transcript);}
  };
  recognition.onerror=function(event){
   if(event.error==="language-not-supported"&&!recognitionLanguageFallback&&language==="bn"){
    recognitionLanguageFallback=true;recognition.lang="bn-IN";
    $("bghAssistantMicInfo").textContent="bn-BD পাওয়া যায়নি; bn-IN দিয়ে চেষ্টা হচ্ছে।";
    try{recognition.start();return;}catch{}
   }
   if(event.error==="not-allowed")$("bghAssistantMicInfo").textContent="মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজারের Permission সেটিং দেখুন।";
   else if(event.error!=="no-speech")$("bghAssistantMicInfo").textContent="Voice input পাওয়া যায়নি; লিখে প্রশ্ন করুন।";
  };
  recognition.onend=function(){$("bghAssistantMic").setAttribute("aria-pressed","false");if($("bghAssistantMicInfo").textContent==="শুনছি… কথা বলুন")$("bghAssistantMicInfo").textContent="আবার মাইক চাপুন।";};
 }
 function keyButtonsObserver(){
  const fab=$("bghAssistantFab");
  const selector=".add-btn,.product-actions .add-btn,#placeOrderBtn,#checkoutForm button[type='submit'],#checkoutForm input[type='submit'],.mobile-sticky-buybar";
  const important=document.querySelectorAll(selector);
  if(!("IntersectionObserver" in window))return;
  const visibleNodes=new Set();
  function refreshVisibility(){
   const fabRect=fab.getBoundingClientRect();
   let overlaps=false;
   visibleNodes.forEach(function(node){
    if(!node.isConnected){visibleNodes.delete(node);return;}
    const targetRect=node.getBoundingClientRect(),padding=8;
    const collides=targetRect.right>fabRect.left-padding&&targetRect.left<fabRect.right+padding&&
     targetRect.bottom>fabRect.top-padding&&targetRect.top<fabRect.bottom+padding;
    if(collides)overlaps=true;
   });
   // Keep the floating assistant visible unless a purchase control occupies the same screen area.
   fab.style.visibility=overlaps?"hidden":"visible";
   fab.style.pointerEvents=overlaps?"none":"auto";
   if(overlaps&&panelOpen)togglePanel(false);
  }
  const observer=new IntersectionObserver(function(entries){
   entries.forEach(function(entry){if(entry.isIntersecting)visibleNodes.add(entry.target);else visibleNodes.delete(entry.target);});
   refreshVisibility();
  },{threshold:.01});
  const observed=new WeakSet();
  function observeNode(node){
   if(!(node instanceof Element)||observed.has(node))return;
   if(node.matches(selector)){observed.add(node);observer.observe(node);}
   node.querySelectorAll&&node.querySelectorAll(selector).forEach(function(child){
    if(!observed.has(child)){observed.add(child);observer.observe(child);}
   });
  }
  important.forEach(observeNode);
  window.addEventListener("resize",refreshVisibility,{passive:true});
  if("MutationObserver" in window){
   const mutations=new MutationObserver(function(records){
    records.forEach(function(record){record.addedNodes.forEach(observeNode);});
   });
   mutations.observe(document.body,{childList:true,subtree:true});
  }
 }
 function setupEvents(root){
  $("bghAssistantFab").addEventListener("click",function(){togglePanel();});
  $("bghAssistantClose").addEventListener("click",function(){togglePanel(false);});
  $("bghAssistantForm").addEventListener("submit",function(event){event.preventDefault();sendMessage($("bghAssistantInput").value);});
  $("bghAssistantInput").addEventListener("keydown",function(event){
   if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();sendMessage($("bghAssistantInput").value);}
  });
  $("bghAssistantClear").addEventListener("click",async function(){
   stopSpeaking();
   try{await api("/history/clear",{sessionId:sessionId});}catch{}
   history=[];lastConversationId=null;
   $("bghAssistantMessages").replaceChildren();
   addTextMessage("assistant",language==="en"?"Chat history cleared. How can I help?":(config.greeting||"কীভাবে সাহায্য করতে পারি?"));
   setStatus("");
  });
  $("bghAssistantLanguage").addEventListener("click",function(){
   setLanguage(language==="bn"?"en":"bn");
   if(recognition)recognition.lang=language==="en"?"en-US":"bn-BD";
  });
  $("bghAssistantSpeaker").addEventListener("click",function(){
   speakerOn=!speakerOn;$("bghAssistantSpeaker").setAttribute("aria-pressed",String(speakerOn));
   $("bghAssistantSpeaker").textContent=speakerOn?"🔊":"🔇";if(!speakerOn)stopSpeaking();
  });
  $("bghAssistantStop").addEventListener("click",stopSpeaking);
  $("bghAssistantHuman").addEventListener("click",renderHandoffForm);
  $("bghAssistantMic").addEventListener("click",function(){
   if(!recognition)return;
   stopSpeaking();recognitionLanguageFallback=false;
   try{
    $("bghAssistantMicInfo").textContent="মাইক্রোফোন চালু করার অনুমতি চাইতে পারে। শুধু আপনার কথা লেখার জন্য ব্যবহার হবে।";
    recognition.lang=language==="en"?"en-US":"bn-BD";
    recognition.start();
   }catch(error){$("bghAssistantMicInfo").textContent="মাইক চালু হয়নি। আবার চেষ্টা করুন।";}
  });
 }
 async function boot(){
  // Keep the assistant out of the way of checkout and visible product action buttons.
  if(/checkout|place-order/i.test(window.location.pathname))return;
  if(!document.body)return;
  let result;
  try{
   result=await fetch(API+"/config",{credentials:"include",cache:"no-store"}).then(function(r){return r.json();});
  }catch{return;}
  if(!result||!result.success||!result.enabled)return;
  config=result;sessionId=safeSession();
  // Build the widget DOM before writing to any of its child elements.
  const root=createRoot();
  $("bghAssistantPrivacy").textContent="আমি AI সহকারী। কথোপকথন সর্বোচ্চ "+(Number(config.retentionDays)||30)+" দিন সংরক্ষণ হতে পারে; Clear Chat চাপলে এই সেশনের ইতিহাস মুছে যাবে। Voice input browser-এ প্রক্রিয়াকৃত হয়; Premium voice চালু থাকলে speech text Azure-এ পাঠানো হতে পারে। Support সময়: "+(config.workingHours||"সাইটে দেখানো সময়সূচি")+". পাসওয়ার্ড, PIN বা OTP লিখবেন না।";
  if(!config.voiceEnabled){$("bghAssistantMicInfo")&&($("bghAssistantMicInfo").textContent="Voice বন্ধ আছে; লিখে প্রশ্ন করুন।");}
  setLanguage("bn");
  setupEvents(root);
  configureVoice();
  addTextMessage("assistant",config.greeting||"আসসালামু আলাইকুম! কীভাবে সাহায্য করতে পারি?");
  const tokenPresent=Boolean(token());
  if(tokenPresent){$("bghAssistantHuman").textContent="মানুষের সঙ্গে কথা বলুন · Support Ticket";}
  keyButtonsObserver();
  if(window.speechSynthesis)window.speechSynthesis.onvoiceschanged=function(){
   if(!config.voiceEnabled||(!config.premiumVoiceAvailable&&!selectBanglaVoice()))$("bghAssistantMic").hidden=true;
   else if(window.SpeechRecognition||window.webkitSpeechRecognition)$("bghAssistantMic").hidden=false;
  };
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});
 else boot();
})();