"use strict";
(function(){
 if(window.__BAZAR_GHOR_ASSISTANT_WIDGET__)return;
 window.__BAZAR_GHOR_ASSISTANT_WIDGET__=true;
 const API="/api/assistant";
 const TOKEN_KEY="bazarGhorCustomerToken";
 const STORAGE_KEY="bghAssistantSessionV1";
 const DEFAULT_CHIPS=["পণ্য খুঁজে দিন","অর্ডার কীভাবে করব?","ডেলিভারি চার্জ","পেমেন্ট পদ্ধতি","আমার অর্ডার কোথায়?","সাপোর্টে যোগাযোগ"];
 const EN_CHIPS=["Find a product","How do I order?","Delivery charge","Payment methods","Where is my order?","Contact support"];
 const GENERAL_CHIPS=["সাধারণ জ্ঞানের প্রশ্ন","ইংরেজি অনুশীলন","বিজ্ঞান সহজ করে বুঝিয়ে দিন","গণিতে সাহায্য করুন"];
 const EN_GENERAL_CHIPS=["Ask a general question","Practise English","Explain a science topic","Help me with maths"];
 const $=function(id){return document.getElementById(id);};
 let config=null,sessionId="",history=[],lastConversationId=null,language="bn",speakerOn=true,recognition=null;
 let currentAudio=null,typing=false,panelOpen=false,recognitionLanguageFallback=false,textComposerFocused=false;
 let liveMode=false,recognitionActive=false,recognitionStarting=false,recognitionRetryCount=0,recognitionStartTimer=null,voiceProcessing=false,voiceBuffer="";
 let liveDraftNode=null,isSpeaking=false,speechVersion=0;
 let speechOutputPrimed=false;
 let voiceSilenceTimer=null,voiceRestartTimer=null,finishCurrentSpeech=null,promptTimer=null;
 let lastFabTouchActivation=0,microphoneMuted=false,callMinimized=false,compareSelection=[];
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
   '<button type="button" id="bghAssistantFab" aria-label="বাজার ঘর ভয়েস সহকারী খুলুন" aria-expanded="false">'+
    '<img src="/assets/assistant/assistant-avatar-128.webp" alt=""></button>'+
   '<section id="bghAssistantPanel" role="dialog" aria-modal="false" aria-label="বাজার ঘর ভয়েস সহকারী" hidden>'+
    '<header class="bgh-asst-header">'+
     '<img src="/assets/assistant/assistant-avatar-128.webp" alt="">'+
     '<div class="bgh-asst-title"><strong>বাজার ঘর</strong><small>AI ভয়েস সহকারী · বাংলা / English</small></div>'+
     '<div class="bgh-asst-head-tools">'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClear" type="button" aria-label="কথোপকথন মুছুন" title="কথোপকথন মুছুন">⌫</button>'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantMinimize" type="button" aria-label="কল ছোট করুন" title="কল ছোট করুন">−</button>'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClose" type="button" aria-label="বন্ধ করুন">×</button>'+
     '</div>'+
    '</header>'+
    '<div class="bgh-asst-call-status" id="bghAssistantCallStatus" role="status" hidden>কথোপকথন বন্ধ</div>'+
    '<div class="bgh-asst-scroll" id="bghAssistantScroll" aria-live="polite">'+
     '<div id="bghAssistantMessages"></div>'+
     '<div id="bghAssistantStatus" class="bgh-asst-status" role="status"></div>'+
    '</div>'+
    '<footer class="bgh-asst-footer">'+
     '<button class="bgh-asst-live" id="bghAssistantLive" type="button"><span class="bgh-asst-live-icon" aria-hidden="true">🎙</span><span class="bgh-asst-live-copy"><strong>কথা বলুন</strong><small>মাইক প্রস্তুত · বাংলায় বলুন</small></span><span class="bgh-asst-live-dot" aria-hidden="true"></span></button>'+
     '<div class="bgh-asst-tools">'+
      '<button class="bgh-asst-tool" id="bghAssistantMute" type="button" aria-label="মাইক বন্ধ করুন" aria-pressed="false" title="মাইক মিউট" hidden>🎙</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantStop" type="button" aria-label="কল শেষ করুন" title="কল শেষ করুন" hidden>✕</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantSpeaker" type="button" aria-pressed="true" title="স্পিকার চালু বা বন্ধ">🔊</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantLanguage" type="button" aria-pressed="false">English</button>'+
      '<span id="bghAssistantMicInfo">মাইক চালু হলে স্বয়ংক্রিয়ভাবে শুনবে ও উত্তর বলবে</span>'+
     '</div>'+
     '<form class="bgh-asst-input-row" id="bghAssistantTextForm" autocomplete="off" aria-label="লিখে প্রশ্ন পাঠান">'+
      '<input class="bgh-asst-input" id="bghAssistantTextInput" type="text" maxlength="2000" placeholder="এখানে প্রশ্ন লিখুন..." aria-label="আপনার প্রশ্ন লিখুন">'+
      '<button class="bgh-asst-send" id="bghAssistantTextSend" type="submit" aria-label="প্রশ্ন পাঠান" title="পাঠান">➤</button>'+
     '</form>'+
     '<p class="bgh-asst-privacy" id="bghAssistantPrivacy">পাসওয়ার্ড, PIN বা OTP বলবেন না। ভয়েস ইনপুট এই ব্রাউজারেই শনাক্ত হয়।</p>'+
     '<button class="bgh-asst-human" id="bghAssistantHuman" type="button">মানুষের সঙ্গে কথা বলুন · Support Ticket</button>'+
    '</footer>'+
   '</section>'+
   '<div class="bgh-asst-dock" id="bghAssistantDock" role="status" hidden>'+
    '<span class="bgh-asst-dock-copy"><i aria-hidden="true"></i><strong id="bghAssistantDockTitle">বাজার ঘর সহকারী চলছে</strong><small id="bghAssistantDockStatus">কথোপকথন চালু আছে</small></span>'+
    '<button type="button" id="bghAssistantRestore">খুলুন</button>'+
    '<button type="button" id="bghAssistantDockEnd" aria-label="কল শেষ করুন">শেষ</button>'+
   '</div>';
  document.body.appendChild(root);
  return root;
 }
 function addTextMessage(role,text){
  const messages=$("bghAssistantMessages");
  const node=document.createElement("div");
  node.className="bgh-asst-message "+(role==="user"?"user":"assistant");
  node.setAttribute("data-message-role",role==="user"?"user":"assistant");
  node.textContent=String(text||"");
  messages.appendChild(node);
  scrollBottom();
  return node;
 }
 function addSpeechControl(node,text){
  if(!node||!text||node.querySelector(".bgh-asst-speak-button"))return;
  const button=document.createElement("button");
  button.type="button";
  button.className="bgh-asst-speak-button";
  button.textContent=language==="en"?"🔊 Listen again":"🔊 আবার শুনুন";
  button.setAttribute("aria-label",language==="en"?"Play this answer":"উত্তরটি শুনুন");
  button.addEventListener("click",function(){
   if(!speakerOn){
    speakerOn=true;
    $("bghAssistantSpeaker").setAttribute("aria-pressed","true");
    $("bghAssistantSpeaker").textContent="🔊";
   }
   primeSpeechOutput();
   speakFromUserGesture(text);
  });
  node.appendChild(button);
 }
 function scrollBottom(){const box=$("bghAssistantScroll");if(box)box.scrollTop=box.scrollHeight;}
 function setStatus(text){const node=$("bghAssistantStatus");if(node)node.textContent=text||"";}
 function setBusy(value){
  typing=Boolean(value);
  const sendButton=$("bghAssistantTextSend");
  if(sendButton)sendButton.disabled=typing;
  if(typing)setStatus(language==="en"?"Writing a reply…":"উত্তর তৈরি হচ্ছে…");
  else setStatus("");
 }
 function showProducts(products){
  if(!Array.isArray(products)||!products.length)return;
  const wrap=document.createElement("div");wrap.className="bgh-asst-products";
  products.slice(0,3).forEach(function(product){
   const card=document.createElement("article");card.className="bgh-asst-product";
   const image=document.createElement("img");image.alt=String(product.name||"পণ্য");image.loading="lazy";
   image.src=safeImage(product.image)||"/assets/assistant/assistant-avatar-128.webp";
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
   link.addEventListener("click",function(event){
    const actions=window.BazarGhorAssistantActions;
    if(actions&&typeof actions.openProduct==="function"&&actions.openProduct(product.id)){
     event.preventDefault();
     if(liveMode)minimizeLiveCall();
    }
   });
   const compare=document.createElement("button");compare.type="button";compare.className="bgh-asst-compare-add";
   const selectedIndex=compareSelection.findIndex(function(item){return String(item.id)===String(product.id);});
   compare.textContent=selectedIndex>=0?"তুলনা থেকে সরান":"তুলনায় যোগ করুন";compare.setAttribute("aria-pressed",String(selectedIndex>=0));
   compare.addEventListener("click",function(){
    const index=compareSelection.findIndex(function(item){return String(item.id)===String(product.id);});
    if(index>=0)compareSelection.splice(index,1);
    else if(compareSelection.length>=4){setStatus("একসাথে সর্বোচ্চ ৪টি পণ্য তুলনা করা যাবে।");return;}
    else compareSelection.push({id:String(product.id),name:String(product.name||"পণ্য"),price:Number(product.price),stock:Number(product.stock),category:String(product.category||""),description:String(product.description||""),image:safeImage(product.image)});
    compare.textContent=index>=0?"তুলনায় যোগ করুন":"তুলনা থেকে সরান";compare.setAttribute("aria-pressed",String(index<0));renderAssistantComparison(wrap);
   });
   info.append(name,price,stock,link,compare);card.append(image,info);wrap.appendChild(card);
  });
  $("bghAssistantMessages").appendChild(wrap);scrollBottom();
 }
 function renderAssistantComparison(wrap){
  const host=wrap||$("bghAssistantMessages");if(!host)return;
  const old=host.querySelector(".bgh-asst-comparison");if(old)old.remove();
  if(compareSelection.length<2){if(compareSelection.length===1)setStatus("১টি পণ্য নির্বাচিত। আরেকটি পণ্য তুলনায় যোগ করুন।");return;}
  const section=document.createElement("section");section.className="bgh-asst-comparison";
  const heading=document.createElement("strong");heading.textContent="আপনার নির্বাচিত পণ্যের তুলনা";section.appendChild(heading);
  const table=document.createElement("table");
  const rows=[["পণ্য",function(p){return p.name;}],["বর্তমান দাম",function(p){return Number.isFinite(p.price)?"৳"+p.price.toLocaleString("bn-BD",{maximumFractionDigits:2}):"দাম দেওয়া নেই";}],["স্টক",function(p){return p.stock>0?"স্টকে আছে":"স্টক নেই";}],["ক্যাটাগরি",function(p){return p.category||"উল্লেখ নেই";}],["বিবরণ",function(p){return p.description||"সাইটে বিস্তারিত দেওয়া নেই";}]];
  rows.forEach(function(row){const tr=document.createElement("tr"),th=document.createElement("th");th.textContent=row[0];tr.appendChild(th);compareSelection.forEach(function(product){const td=document.createElement("td");td.textContent=row[1](product);tr.appendChild(td);});table.appendChild(tr);});
  section.appendChild(table);
  const note=document.createElement("small");note.textContent="এই তুলনা সাইটে প্রকাশিত দাম, স্টক, ক্যাটাগরি ও বিবরণের ভিত্তিতে। যেসব specification প্রকাশিত নেই, সেগুলো অনুমান করা হয়নি।";section.appendChild(note);
  const clear=document.createElement("button");clear.type="button";clear.textContent="তুলনা মুছুন";clear.addEventListener("click",function(){compareSelection=[];renderAssistantComparison(wrap);if(wrap)wrap.querySelectorAll(".bgh-asst-compare-add").forEach(function(button){button.textContent="তুলনায় যোগ করুন";button.setAttribute("aria-pressed","false");});});section.appendChild(clear);
  host.appendChild(section);scrollBottom();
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
  speechVersion++;
  const cancelQueuedSpeech=isSpeaking||Boolean(currentAudio)||Boolean(finishCurrentSpeech);
  try{
   if(window.speechSynthesis){
    if(cancelQueuedSpeech)window.speechSynthesis.cancel();
    else window.speechSynthesis.resume();
   }
  }catch{}
  if(currentAudio){try{currentAudio.pause();currentAudio.removeAttribute("src");}catch{}currentAudio=null;}
  if(finishCurrentSpeech){const finish=finishCurrentSpeech;finishCurrentSpeech=null;finish();}
  isSpeaking=false;
  if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");
  updateLiveButton();
 }
 const FEMALE_VOICE_NAMES=/female|feminine|woman|girl|nabanita|tanishaa|tanisha|priya|samantha|susan|aria|jenny|zira|hazel|sonia|libby|eva|sara|siri|jaya|sadia|ayesha|tania|kajal|maya|shreya|aparna|ritu|ananya|nandini|roshni|pallavi|srija|mithila|swara|aditi|neha/i;
 const MALE_VOICE_NAMES=/\bmale\b|\bman\b|\bboy\b|pradeep|bashkar|madhur|rishi/i;
 async function getBrowserVoices(){
  if(!window.speechSynthesis)return[];
  let voices=window.speechSynthesis.getVoices()||[];
  if(voices.length)return voices;
  await new Promise(function(resolve){
   let finished=false;
   const finish=function(){
    if(finished)return;finished=true;
    try{window.speechSynthesis.removeEventListener("voiceschanged",finish);}catch{}
    resolve();
   };
   try{window.speechSynthesis.addEventListener("voiceschanged",finish,{once:true});}catch{}
   window.setTimeout(finish,1800);
  });
  return window.speechSynthesis.getVoices()||[];
 }
 function chooseFemaleVoice(voices,locale,preferredName){
  const prefix=locale==="en"?/^en(-|_)/i:/^bn(-|_)/i;
  const localized=(voices||[]).filter(function(v){return prefix.test(v.lang||"");});
  const femaleOnly=localized.filter(function(v){
   const identity=String((v.name||"")+" "+(v.voiceURI||""));
   return FEMALE_VOICE_NAMES.test(identity)&&!MALE_VOICE_NAMES.test(identity);
  });
  const preferred=String(preferredName||"").toLowerCase().replace(/neural$/,"").replace(/^bn-[a-z]+-/,"");
  const exact=preferred?femaleOnly.find(function(v){
   const identity=String((v.name||"")+" "+(v.voiceURI||"")).toLowerCase();
   return identity.includes(preferred)||preferred.includes(String(v.name||"").toLowerCase());
  }):null;
  if(exact)return exact;
  return femaleOnly.find(function(v){return /nabanita|tanishaa|tanisha/i.test(v.name||"");})||
   femaleOnly.find(function(v){return FEMALE_VOICE_NAMES.test((v.name||"")+" "+(v.voiceURI||""));})||null;
 }
 async function selectBanglaVoice(){
  const voices=await getBrowserVoices();
  return chooseFemaleVoice(voices,"bn",config&&config.voiceName||"bn-BD-NabanitaNeural");
 }
 async function selectEnglishVoice(){
  const voices=await getBrowserVoices();
  return chooseFemaleVoice(voices,"en","");
 }
 function chooseSpeechVoice(voices,locale,preferredName){
  const female=chooseFemaleVoice(voices,locale,preferredName);
  if(female)return{voice:female,kind:"female"};
  const prefix=locale==="en"?/^en(-|_)/i:/^bn(-|_)/i;
  const localized=(voices||[]).filter(function(item){return prefix.test(item.lang||"");});
  const safe=localized.find(function(item){const identity=String((item.name||"")+" "+(item.voiceURI||""));return !MALE_VOICE_NAMES.test(identity);});
  if(safe)return{voice:safe,kind:"device"};
  return{voice:null,kind:"system"};
 }
 function primeSpeechOutput(){
  const synth=window.speechSynthesis;
  if(!synth||typeof SpeechSynthesisUtterance==="undefined")return false;
  try{
   synth.resume();
   if(!speechOutputPrimed){
    const silent=new SpeechSynthesisUtterance(" ");
    silent.lang=language==="en"?"en-US":"bn-BD";
    silent.volume=0;
    silent.rate=10;
    synth.speak(silent);
    speechOutputPrimed=true;
   }
   return true;
  }catch(error){
   console.warn("বাজার ঘর সহকারী audio could not be primed:",error&&error.message||error);
   return false;
  }
 }
 function splitSpeechText(value,maxLength){
  const text=String(value||"").replace(/\s+/g," ").trim();
  if(!text)return[];
  const sentences=text.match(/[^.!?।]+[.!?।]?/gu)||[text];
  const chunks=[];let current="";
  sentences.forEach(function(sentence){
   const part=sentence.trim();if(!part)return;
   if((current+" "+part).trim().length<=maxLength){current=(current+" "+part).trim();return;}
   if(current){chunks.push(current);current="";}
   if(part.length<=maxLength){current=part;return;}
   let rest=part;
   while(rest.length>maxLength){
    let cut=rest.lastIndexOf(" ",maxLength);
    if(cut<Math.floor(maxLength*.55))cut=maxLength;
    chunks.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();
   }
   current=rest;
  });
  if(current)chunks.push(current);
  return chunks;
 }
 function speakFromUserGesture(text){
  if(!text||!config||!config.voiceEnabled)return false;
  const synth=window.speechSynthesis;
  if(!synth||typeof SpeechSynthesisUtterance==="undefined"){
   const info=$("bghAssistantMicInfo");if(info)info.textContent="এই ব্রাউজারে কণ্ঠে উত্তর চালানো যায় না; লেখা উত্তর ব্যবহার করুন।";return false;
  }
  stopSpeaking();primeSpeechOutput();
  const thisSpeechVersion=speechVersion,locale=language==="en"?"en":"bn";
  const selected=chooseSpeechVoice(synth.getVoices()||[],locale,locale==="bn"&&config?config.voiceName:"");
  const chunks=splitSpeechText(text,180);if(!chunks.length)return false;
  const info=$("bghAssistantMicInfo");
  if(info)info.textContent=selected.kind==="female"?"নারী কণ্ঠে উত্তর বলছি…":(selected.kind==="device"?"ডিভাইসের "+(locale==="bn"?"বাংলা":"English")+" কণ্ঠে বলছি…":"ব্রাউজারের "+(locale==="bn"?"বাংলা":"English")+" সিস্টেম কণ্ঠে বলার চেষ্টা করছি…");
  isSpeaking=true;updateLiveButton();if($("bghAssistantRoot"))$("bghAssistantRoot").classList.add("bgh-asst-speaking");
  let finished=false,index=0,watchdog=null;
  const finish=function(){
   if(finished)return;finished=true;if(watchdog)clearTimeout(watchdog);
   if(finishCurrentSpeech===finish)finishCurrentSpeech=null;
   if(thisSpeechVersion===speechVersion){isSpeaking=false;if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");updateLiveButton();}
  };
  finishCurrentSpeech=finish;
  function next(){
   if(thisSpeechVersion!==speechVersion||index>=chunks.length){finish();return;}
   const utterance=new SpeechSynthesisUtterance(chunks[index++]);utterance.lang=locale==="en"?"en-US":"bn-BD";
   if(selected.voice)utterance.voice=selected.voice;
   utterance.rate=locale==="en"?0.96:0.88;utterance.pitch=locale==="en"?1.04:1.08;utterance.volume=1;
   let settled=false;
   const settle=function(ok){
    if(settled)return;settled=true;if(watchdog){clearTimeout(watchdog);watchdog=null;}
    if(!ok&&thisSpeechVersion===speechVersion&&info)info.textContent=locale==="en"?"Speech playback failed. The written answer is still available.":"এই ডিভাইসে কণ্ঠ চালানো যায়নি। লেখা উত্তরটি দেখা যাচ্ছে; আবার শুনুন চাপুন।";
    if(ok)next();else finish();
   };
   utterance.onstart=function(){if(thisSpeechVersion===speechVersion&&info)info.textContent="বাজার ঘর সহকারী কথা বলছে…";};
   utterance.onend=function(){settle(true);};utterance.onerror=function(){settle(false);};
   watchdog=window.setTimeout(function(){settle(false);},22000);
   try{synth.resume();synth.speak(utterance);}catch(error){settle(false);}
  }
  next();return true;
 }

 async function speakReply(text){
  if(!speakerOn||!config||!config.voiceEnabled||!text)return;
  const thisSpeechVersion=speechVersion;isSpeaking=true;updateLiveButton();
  if($("bghAssistantRoot"))$("bghAssistantRoot").classList.add("bgh-asst-speaking");
  const info=$("bghAssistantMicInfo");
  try{
   if(language==="bn"&&config.premiumVoiceAvailable){
    try{
     const response=await fetch(API+"/speak",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",body:JSON.stringify({text:text})});
     if(response.ok){
      if(thisSpeechVersion!==speechVersion)return;
      const blob=await response.blob(),url=URL.createObjectURL(blob),audio=new Audio(url);currentAudio=audio;
      await new Promise(function(resolve){
       let finished=false,watchdog=null;
       const finish=function(){if(finished)return;finished=true;if(watchdog)clearTimeout(watchdog);if(finishCurrentSpeech===finish)finishCurrentSpeech=null;URL.revokeObjectURL(url);currentAudio=null;resolve();};
       finishCurrentSpeech=finish;audio.onended=finish;audio.onerror=finish;watchdog=window.setTimeout(finish,25000);audio.play().catch(finish);
      });
      return;
     }
    }catch(error){console.warn("Premium Bangla voice fallback:",error.message);}
   }
   const synth=window.speechSynthesis,Utterance=window.SpeechSynthesisUtterance;
   if(!synth||typeof Utterance==="undefined"){
    if(info)info.textContent="এই ব্রাউজারে স্বয়ংক্রিয় কণ্ঠ চালানো যায়নি। উত্তরটি স্ক্রিনে আছে।";
    return;
   }
   // Use the voices already loaded during boot. Waiting for voices after the
   // network reply can lose the mobile browser's user-activation permission.
   const locale=language==="en"?"en":"bn";
   const selected=chooseSpeechVoice(synth.getVoices()||[],locale,locale==="bn"&&config?config.voiceName:"");
   if(thisSpeechVersion!==speechVersion)return;
   if(info)info.textContent=selected.kind==="female"?"বাংলা নারী কণ্ঠে উত্তর বলছি…":(selected.kind==="device"?"ডিভাইসের ভাষাভিত্তিক কণ্ঠে উত্তর বলছি…":"ডিভাইসের ডিফল্ট কণ্ঠে উত্তর বলার চেষ্টা করছি…");
   const chunks=splitSpeechText(text,180);if(!chunks.length)return;
   try{synth.resume();}catch{}
   await new Promise(function(resolve){
    let finished=false,index=0,watchdog=null,startWatchdog=null;
    const finish=function(){if(finished)return;finished=true;if(watchdog)clearTimeout(watchdog);if(startWatchdog)clearTimeout(startWatchdog);if(finishCurrentSpeech===finish)finishCurrentSpeech=null;resolve();};
    finishCurrentSpeech=finish;
    function next(){
     if(finished||thisSpeechVersion!==speechVersion||index>=chunks.length){finish();return;}
     const utterance=new Utterance(chunks[index++]);utterance.lang=locale==="en"?"en-US":"bn-BD";
     if(selected.voice)utterance.voice=selected.voice;
     utterance.rate=locale==="en"?0.96:0.9;utterance.pitch=locale==="en"?1.02:1.05;utterance.volume=1;
     let settled=false,started=false;
     const settle=function(ok){
      if(settled)return;settled=true;
      if(watchdog){clearTimeout(watchdog);watchdog=null;}
      if(startWatchdog){clearTimeout(startWatchdog);startWatchdog=null;}
      if(ok)next();
      else{
       if(thisSpeechVersion===speechVersion&&info)info.textContent=locale==="en"
        ?"Automatic speech did not start. Tap Listen again to hear this answer."
        :"স্বয়ংক্রিয়ভাবে কণ্ঠ চালু হয়নি। উত্তর শুনতে “আবার শুনুন” চাপুন।";
       finish();
      }
     };
     utterance.onstart=function(){
      started=true;if(startWatchdog){clearTimeout(startWatchdog);startWatchdog=null;}
      if(thisSpeechVersion===speechVersion&&info)info.textContent="বাজার ঘর সহকারী কথা বলছে…";
     };
     utterance.onend=function(){settle(true);};utterance.onerror=function(){settle(false);};
     startWatchdog=window.setTimeout(function(){
      if(started||settled)return;
      try{synth.cancel();synth.resume();}catch{}
      settle(false);
     },8500);
     watchdog=window.setTimeout(function(){settle(false);},28000);
     try{synth.resume();synth.speak(utterance);}catch(error){settle(false);}
    }
    next();
   });
  }finally{
   if(thisSpeechVersion===speechVersion){isSpeaking=false;if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");updateLiveButton();}
  }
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
  const wasLive=liveMode;
  if(recognition){try{recognition.abort();}catch{try{recognition.stop();}catch{}}recognitionStarting=false;}
  language=value==="en"?"en":"bn";
  $("bghAssistantLanguage").textContent=language==="en"?"বাংলা":"English";
  $("bghAssistantLanguage").setAttribute("aria-pressed",String(language==="en"));

  $("bghAssistantHuman").textContent=language==="en"?"Talk to a human · Support Ticket":"মানুষের সঙ্গে কথা বলুন · Support Ticket";
  $("bghAssistantMicInfo").textContent=language==="en"?"Tap the voice button and speak clearly":"কথা বলুন—মাইক একবার চাপুন";
  const textInput=$("bghAssistantTextInput");
  if(textInput)textInput.placeholder=language==="en"?"Type your question here…":"এখানে প্রশ্ন লিখুন...";
  const chips=$("bghAssistantChips");if(chips)chips.replaceChildren();
  const defaults=language==="en"?EN_CHIPS:DEFAULT_CHIPS,general=language==="en"?EN_GENERAL_CHIPS:GENERAL_CHIPS;
  defaults.concat(config&&config.generalAiAvailable?general:[]).forEach(function(label){
   if(!chips)return;
   const btn=document.createElement("button");btn.className="bgh-asst-chip";btn.type="button";btn.textContent=label;
   btn.addEventListener("click",function(){sendMessage(label);});chips.appendChild(btn);
  });
  if(wasLive&&!microphoneMuted){voiceProcessing=false;recognitionRetryCount=0;resumeLiveListening();}
 }

 async function sendMessage(raw,options){
  const message=String(raw||"").trim();if(!message||typing)return;
  const settings=options||{};stopSpeaking();primeSpeechOutput();
  if(liveMode){
   voiceProcessing=true;voiceBuffer="";
   if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
   if(recognition){try{if(typeof recognition.abort==="function")recognition.abort();else recognition.stop();}catch{try{recognition.stop();}catch{}}}
   recognitionStarting=false;
  }
  if(settings.fromVoice&&liveDraftNode){liveDraftNode.textContent=message;liveDraftNode.classList.remove("is-draft");liveDraftNode.setAttribute("aria-label","আপনি বলেছেন: "+message);liveDraftNode=null;}
  else addTextMessage("user",message);

  const pendingNode=addTextMessage("assistant",language==="en"?"Thinking…":"উত্তর তৈরি করছি…");
  pendingNode.classList.add("is-pending");setBusy(true);updateLiveButton();
  try{
   const result=await api("/",{message:message,sessionId:sessionId,history:history.slice(-8),language:language});
   if(result.sensitiveInput){pendingNode.textContent=result.reply;pendingNode.classList.remove("is-pending");setBusy(false);if(liveMode){voiceProcessing=false;resumeLiveListening();}return;}
   history.push({role:"user",content:message},{role:"assistant",content:result.reply});history=history.slice(-8);
   pendingNode.textContent=result.reply;pendingNode.classList.remove("is-pending");pendingNode.setAttribute("aria-label","সহকারীর উত্তর: "+result.reply);
   addSpeechControl(pendingNode,result.reply);showProducts(result.products);lastConversationId=result.conversationId||null;addFeedback(lastConversationId);
   if(result.action==="order_lookup")renderOrderLookupForm();
   if(result.handoffRecommended&&language==="bn")addTextMessage("assistant","আপনি চাইলে নিচের Support Ticket বাটন দিয়ে একজন মানুষের সাহায্য নিতে পারেন।");
   setBusy(false);scrollBottom();await speakReply(result.reply);
   if(liveMode){voiceProcessing=false;setStatus("উত্তরটি দেখা যাচ্ছে। আবার কথা বলতে পারেন।");updateLiveButton();resumeLiveListening();}
  }catch(error){
   pendingNode.textContent=error.message||"এই মুহূর্তে উত্তর দেওয়া যাচ্ছে না। আবার চেষ্টা করুন।";pendingNode.classList.remove("is-pending");setBusy(false);
   if(liveMode){voiceProcessing=false;updateLiveButton();resumeLiveListening();}
  }
 }

 function togglePanel(force){
  const next=typeof force==="boolean"?force:!panelOpen;
  if(liveMode){if(next)restoreLiveCall();else minimizeLiveCall();return;}
  panelOpen=next;$("bghAssistantPanel").hidden=!panelOpen;$("bghAssistantFab").setAttribute("aria-expanded",String(panelOpen));
  if(panelOpen)scrollBottom();else stopSpeaking();
 }
 function minimizeLiveCall(){
  if(!liveMode){togglePanel(false);return;}
  callMinimized=true;panelOpen=false;$("bghAssistantPanel").hidden=true;$("bghAssistantFab").setAttribute("aria-expanded","false");updateLiveButton();
 }
 function restoreLiveCall(){
  callMinimized=false;panelOpen=true;$("bghAssistantPanel").hidden=false;$("bghAssistantFab").setAttribute("aria-expanded","true");updateLiveButton();scrollBottom();
  if(liveMode&&!microphoneMuted&&!recognitionActive&&!recognitionStarting&&!voiceProcessing)resumeLiveListening();
 }
 function setMicrophoneMuted(muted){
  if(!liveMode)return;microphoneMuted=Boolean(muted);
  if(microphoneMuted){
   voiceBuffer="";if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
   if(voiceRestartTimer){clearTimeout(voiceRestartTimer);voiceRestartTimer=null;}
   if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
   recognitionStarting=false;if(recognition){try{if(typeof recognition.abort==="function")recognition.abort();else recognition.stop();}catch{try{recognition.stop();}catch{}}}
   $("bghAssistantMicInfo").textContent="মাইক মিউট। বাজার ঘর সহকারী আপনার কথা শুনছে না।";
  }else{$("bghAssistantMicInfo").textContent="মাইক চালু। বলুন, আমি শুনছি…";resumeLiveListening();}
  updateLiveButton();
 }
 function updateLiveButton(){
  const button=$("bghAssistantLive");if(!button)return;
  const root=$("bghAssistantRoot");
  if(root){root.classList.toggle("bgh-asst-live-session",liveMode&&!callMinimized);root.classList.toggle("bgh-asst-minimized",liveMode&&callMinimized);}
  button.classList.toggle("is-live",liveMode);button.classList.toggle("is-speaking",isSpeaking);
  const strong=button.querySelector("strong"),small=button.querySelector("small"),icon=button.querySelector(".bgh-asst-live-icon");
  if(icon)icon.textContent=!liveMode?"🎙":(microphoneMuted?"🔇":(isSpeaking?"🔊":"●"));
  if(strong)strong.textContent=!liveMode?"কথা বলুন":(microphoneMuted?"মাইক বন্ধ":(isSpeaking?"থামিয়ে প্রশ্ন করুন":(voiceProcessing?"উত্তর তৈরি হচ্ছে…":(recognitionActive?"শুনছি…":"কথোপকথন চালু"))));
  if(small)small.textContent=!liveMode?"একবার চাপুন, বাংলায় বলুন":(microphoneMuted?"মাইক বন্ধ আছে":(isSpeaking?"নতুন কথা বললে বাজার ঘর সহকারী থামবে":(voiceProcessing?"আপনার কথা প্রক্রিয়া হচ্ছে":(recognitionActive?"স্বাভাবিকভাবে বলুন":"মাইক সংযোগ হচ্ছে…"))));
  button.setAttribute("aria-pressed",String(liveMode));button.setAttribute("aria-label",liveMode?"ভয়েস কথোপকথন চলছে":"ভয়েস কথোপকথন শুরু করুন");
  const mute=$("bghAssistantMute");if(mute){mute.hidden=!liveMode;mute.setAttribute("aria-pressed",String(microphoneMuted));mute.setAttribute("aria-label",microphoneMuted?"মাইক চালু করুন":"মাইক বন্ধ করুন");mute.title=microphoneMuted?"মাইক চালু করুন":"মাইক মিউট";mute.textContent=microphoneMuted?"🔇":"Ⅱ";}
  const end=$("bghAssistantStop");if(end)end.hidden=!liveMode;
  const dock=$("bghAssistantDock");if(dock)dock.hidden=!(liveMode&&callMinimized);
  const status=$("bghAssistantCallStatus");if(status){status.hidden=!liveMode;status.textContent=!liveMode?"কথোপকথন বন্ধ":(microphoneMuted?"মাইক মিউট":(isSpeaking?"বাজার ঘর সহকারী উত্তর বলছে":(voiceProcessing?"আপনার কথা বুঝে উত্তর তৈরি করছে":(recognitionActive?"মাইক্রোফোন শুনছে":"ভয়েস ইনপুট প্রস্তুত হচ্ছে"))));}
  const dockStatus=$("bghAssistantDockStatus");if(dockStatus)dockStatus.textContent=microphoneMuted?"মাইক মিউট":(isSpeaking?"বাজার ঘর সহকারী কথা বলছে":(voiceProcessing?"উত্তর তৈরি হচ্ছে":(recognitionActive?"শুনছি":"কথোপকথন চলছে")));
  const dockTitle=$("bghAssistantDockTitle");if(dockTitle)dockTitle.textContent=microphoneMuted?"মাইক মিউট":(isSpeaking?"বাজার ঘর সহকারী বলছে":"বাজার ঘর সহকারী কল চালু");
 }

 function scheduleRecognitionRetry(baseDelay){
  if(!liveMode||microphoneMuted)return;
  if(recognitionRetryCount>=4){
   const info=$("bghAssistantMicInfo");
   if(info)info.textContent="মাইক্রোফোন স্বয়ংক্রিয়ভাবে চালু করা যায়নি। Permission ও ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।";
   updateLiveButton();return;
  }
  recognitionRetryCount+=1;
  const delay=Math.min(baseDelay*Math.pow(2,recognitionRetryCount-1),2200);
  if(voiceRestartTimer)clearTimeout(voiceRestartTimer);
  voiceRestartTimer=window.setTimeout(function(){voiceRestartTimer=null;startRecognition();},delay);
 }
 function startRecognition(){
  if(!liveMode||microphoneMuted||!recognition||typing||textComposerFocused||voiceProcessing||recognitionActive||recognitionStarting)return;
  if(voiceRestartTimer){clearTimeout(voiceRestartTimer);voiceRestartTimer=null;}
  recognitionStarting=true;
  try{
   recognition.lang=language==="en"?"en-US":(recognitionLanguageFallback?"bn-IN":"bn-BD");
   recognition.start();
   recognitionStartTimer=window.setTimeout(function(){
    recognitionStartTimer=null;
    if(!liveMode||recognitionActive)return;
    recognitionStarting=false;
    scheduleRecognitionRetry(450);
   },5500);
  }
  catch(error){
   recognitionStarting=false;
   if(!liveMode)return;
   scheduleRecognitionRetry(350);
  }
 }
 function resumeLiveListening(){
  if(!liveMode||microphoneMuted||typing||textComposerFocused||voiceProcessing||recognitionActive||recognitionStarting)return;
  if(voiceRestartTimer)clearTimeout(voiceRestartTimer);
  voiceRestartTimer=window.setTimeout(startRecognition,350);
 }
 function finalizeVoiceInput(){
  if(!liveMode||microphoneMuted||textComposerFocused||voiceProcessing)return false;
  if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
  const phrase=voiceBuffer.trim();voiceBuffer="";
  if(!phrase)return false;
  voiceProcessing=true;recognitionRetryCount=0;$("bghAssistantMicInfo").textContent="আপনার কথা বুঝেছি। উত্তর তৈরি করছি…";updateLiveButton();
  if(recognition){try{recognition.stop();}catch{}}
  sendMessage(phrase,{fromVoice:true});return true;
 }

 function startLiveConversation(){
  if(liveMode){restoreLiveCall();return;}
  panelOpen=true;$("bghAssistantPanel").hidden=false;$("bghAssistantFab").setAttribute("aria-expanded","true");
  if(!recognition){const info=$("bghAssistantMicInfo");if(info)info.textContent="এই ব্রাউজারে ভয়েস ইনপুট নেই। Microphone সমর্থিত Chrome ব্রাউজার ব্যবহার করুন।";scrollBottom();return;}
  stopSpeaking();primeSpeechOutput();liveMode=true;callMinimized=false;microphoneMuted=false;voiceProcessing=false;voiceBuffer="";
  recognitionRetryCount=0;recognitionLanguageFallback=false;liveDraftNode=null;
  panelOpen=true;$("bghAssistantPanel").hidden=false;$("bghAssistantFab").setAttribute("aria-expanded","true");
  $("bghAssistantMicInfo").textContent="মাইক্রোফোন অনুমতি দিন। তারপর স্বাভাবিকভাবে বাংলায় কথা বলুন।";
  updateLiveButton();startRecognition();
 }
 function interruptAssistantSpeech(){
  if(!liveMode){startLiveConversation();return;}
  if(!isSpeaking){voiceProcessing=false;recognitionRetryCount=0;startRecognition();return;}
  stopSpeaking();
  voiceProcessing=false;
  voiceBuffer="";
  if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
  if(liveDraftNode){liveDraftNode.classList.remove("is-draft");if(!liveDraftNode.textContent.trim())liveDraftNode.remove();liveDraftNode=null;}
  const info=$("bghAssistantMicInfo");
  if(info)info.textContent="বাজার ঘর সহকারী থেমেছে। এখন আপনার নতুন প্রশ্নটি বলুন…";
  updateLiveButton();
  startRecognition();
 }
 function stopLiveConversation(){
  const wasMinimized=callMinimized;liveMode=false;microphoneMuted=false;callMinimized=false;voiceProcessing=false;voiceBuffer="";recognitionStarting=false;recognitionRetryCount=0;
  if(wasMinimized){panelOpen=false;$("bghAssistantPanel").hidden=true;}
  if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
  if(liveDraftNode){liveDraftNode.classList.remove("is-draft");if(!liveDraftNode.textContent.trim())liveDraftNode.remove();liveDraftNode=null;}
  if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
  if(voiceRestartTimer){clearTimeout(voiceRestartTimer);voiceRestartTimer=null;}
  if(recognition){try{if(typeof recognition.abort==="function")recognition.abort();else recognition.stop();}catch{try{recognition.stop();}catch{}}}
  stopSpeaking();speechOutputPrimed=false;updateLiveButton();
  const info=$("bghAssistantMicInfo");if(info)info.textContent="কথোপকথন শেষ হয়েছে। আবার শুরু করতে কথা বলুন বাটন চাপুন।";
 }

 function startPromptTicker(){
  const node=$("bghAssistantPrompt");if(!node)return;
  node.textContent=config&&config.generalAiAvailable
   ?"বাংলা বা English-এ প্রশ্ন করুন। আমি শুনে উত্তর দেওয়ার চেষ্টা করব।"
   :"পণ্য, অর্ডার, ডেলিভারি ও পেমেন্ট বিষয়ে সহজ বাংলায় প্রশ্ন করুন।";
 }

 function configureVoice(){
  const Mic=window.SpeechRecognition||window.webkitSpeechRecognition;
  const liveButton=$("bghAssistantLive");
  if(!config||!config.voiceEnabled){if(liveButton)liveButton.hidden=true;$("bghAssistantMicInfo").textContent="ভয়েস বন্ধ আছে; লিখে প্রশ্ন করুন।";return;}
  if(!Mic){if(liveButton)liveButton.hidden=true;$("bghAssistantMicInfo").textContent="এই ব্রাউজারে মাইক্রোফোন ভয়েস ইনপুট নেই। লেখা দিয়ে প্রশ্ন করতে পারবেন।";return;}
  recognition=new Mic();recognition.lang="bn-BD";recognition.interimResults=true;recognition.continuous=false;recognition.maxAlternatives=3;
  recognition.onstart=function(){
   recognitionStarting=false;recognitionRetryCount=0;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
   if(!liveMode||microphoneMuted||textComposerFocused){try{recognition.abort();}catch{try{recognition.stop();}catch{}}return;}
   recognitionActive=true;$("bghAssistantMicInfo").textContent="শুনছি… স্বাভাবিকভাবে বাংলায় বলুন";updateLiveButton();
  };
  recognition.onresult=function(event){
   if(!liveMode||microphoneMuted||textComposerFocused){voiceBuffer="";return;}
   let interim="";
   for(let i=event.resultIndex;i<event.results.length;i++){
    const item=event.results[i],candidates=[];
    for(let j=0;j<item.length;j++){
     const candidate=item[j],spoken=String(candidate&&candidate.transcript||"").trim();
     if(spoken)candidates.push({text:spoken,confidence:Number(candidate.confidence)||0,index:j});
    }
    candidates.sort(function(a,b){
     if(language==="bn"){const aBangla=/[\u0980-\u09FF]/.test(a.text),bBangla=/[\u0980-\u09FF]/.test(b.text);if(aBangla!==bBangla)return aBangla?-1:1;}
     return b.confidence-a.confidence||a.index-b.index;
    });
    const spoken=candidates.length?candidates[0].text:"";if(!spoken)continue;
    if(item.isFinal)voiceBuffer+=(voiceBuffer?" ":"")+spoken;else interim+=(interim?" ":"")+spoken;
   }
   const transcript=(voiceBuffer+(interim?" "+interim:"")).trim().slice(0,600);
   // Voice transcript is shown directly in the large conversation thread.
   if(transcript&&liveMode){
    if(!liveDraftNode){liveDraftNode=addTextMessage("user",transcript);liveDraftNode.classList.add("is-draft");}
    else liveDraftNode.textContent=transcript;
    liveDraftNode.setAttribute("aria-label","আপনি বলছেন: "+transcript);
   }
   if(voiceBuffer.trim()&&liveMode){if(voiceSilenceTimer)clearTimeout(voiceSilenceTimer);voiceSilenceTimer=window.setTimeout(finalizeVoiceInput,900);}
  };
  recognition.onerror=function(event){
   recognitionStarting=false;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
   if(event.error==="language-not-supported"&&!recognitionLanguageFallback&&language==="bn"){
    recognitionLanguageFallback=true;$("bghAssistantMicInfo").textContent="এই ব্রাউজারে bn-BD নেই; অন্য বাংলা ভাষা সেটিং দিয়ে চেষ্টা করছি।";return;
   }
   if(event.error==="not-allowed"||event.error==="service-not-allowed"){
    $("bghAssistantMicInfo").textContent="মাইক্রোফোন অনুমতি বন্ধ আছে। Browser Settings থেকে Microphone Allow করুন।";stopLiveConversation();
   }else if(event.error==="network"){
    $("bghAssistantMicInfo").textContent="ভয়েস শনাক্তকরণে নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করছি…";
   }else if(event.error!=="no-speech"&&event.error!=="aborted"){
    $("bghAssistantMicInfo").textContent="কথা শনাক্ত করা যায়নি। একটু পরিষ্কার করে আবার বলুন।";
   }
  };
  recognition.onend=function(){
   recognitionActive=false;recognitionStarting=false;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
   updateLiveButton();
   if(liveMode&&!voiceProcessing&&!microphoneMuted&&!textComposerFocused){
    if(voiceBuffer.trim()){finalizeVoiceInput();return;}
    $("bghAssistantMicInfo").textContent="আবার শুনছি… বাংলায় বলুন";resumeLiveListening();
   }
  };
  $("bghAssistantMicInfo").textContent="একবার কথা বলুন বাটন চাপুন, তারপর বাংলায় বলুন।";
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
  const textForm=$("bghAssistantTextForm");
  const textInput=$("bghAssistantTextInput");
  if(textForm&&textInput){
   textInput.addEventListener("focus",function(){
    textComposerFocused=true;
    if(liveMode){
     if(voiceSilenceTimer){clearTimeout(voiceSilenceTimer);voiceSilenceTimer=null;}
     voiceBuffer="";
     if(liveDraftNode){liveDraftNode.classList.remove("is-draft");if(!liveDraftNode.textContent.trim())liveDraftNode.remove();liveDraftNode=null;}
     recognitionStarting=false;
     if(recognition){try{recognition.abort();}catch{try{recognition.stop();}catch{}}}
     const info=$("bghAssistantMicInfo");if(info)info.textContent="এখন লিখে প্রশ্ন করুন। পাঠালে আবার ভয়েস শোনা শুরু হবে।";
     updateLiveButton();
    }
   });
   textInput.addEventListener("blur",function(){
    textComposerFocused=false;
    if(liveMode&&!microphoneMuted&&!voiceProcessing)resumeLiveListening();
   });
   textInput.addEventListener("keydown",function(event){
    if(event.key==="Enter"&&!event.shiftKey){
     event.preventDefault();
     if(textForm.requestSubmit)textForm.requestSubmit();
     else textForm.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    }
   });
   textForm.addEventListener("submit",function(event){
    event.preventDefault();
    const message=textInput.value.trim();
    if(!message||typing)return;
    textComposerFocused=false;
    textInput.value="";
    sendMessage(message,{fromText:true});
    textInput.blur();
   });
  }
  const fab=$("bghAssistantFab");
  const activateAssistant=function(){startLiveConversation();};
  if(window.PointerEvent){
   fab.addEventListener("pointerup",function(event){
    if(event.pointerType!=="touch"&&event.pointerType!=="pen")return;
    event.preventDefault();lastFabTouchActivation=Date.now();activateAssistant();
   });
   fab.addEventListener("click",function(event){
    if(Date.now()-lastFabTouchActivation<900){event.preventDefault();return;}
    activateAssistant();
   });
  }else fab.addEventListener("click",activateAssistant);
  $("bghAssistantClose").addEventListener("click",function(){togglePanel(false);});
  // Voice-first interface: speech is transcribed directly into the conversation thread.
  $("bghAssistantClear").addEventListener("click",async function(){
   stopSpeaking();
   try{await api("/history/clear",{sessionId:sessionId});}catch{}
   history=[];lastConversationId=null;$("bghAssistantMessages").replaceChildren();
   addTextMessage("assistant",language==="en"?"Chat history cleared. How can I help?":(config.greeting||"কীভাবে সাহায্য করতে পারি?"));
   setStatus("");
  });
  $("bghAssistantLanguage").addEventListener("click",function(){setLanguage(language==="bn"?"en":"bn");});
  $("bghAssistantSpeaker").addEventListener("click",function(){
   speakerOn=!speakerOn;$("bghAssistantSpeaker").setAttribute("aria-pressed",String(speakerOn));
   $("bghAssistantSpeaker").textContent=speakerOn?"🔊":"🔇";
   if(!speakerOn)stopSpeaking();else primeSpeechOutput();
  });
  $("bghAssistantStop").addEventListener("click",function(){stopLiveConversation();});
  $("bghAssistantMinimize").addEventListener("click",minimizeLiveCall);
  $("bghAssistantMute").addEventListener("click",function(){setMicrophoneMuted(!microphoneMuted);});
  $("bghAssistantRestore").addEventListener("click",restoreLiveCall);
  $("bghAssistantDockEnd").addEventListener("click",function(){stopLiveConversation();});
  $("bghAssistantHuman").addEventListener("click",renderHandoffForm);
  $("bghAssistantLive").addEventListener("click",function(){
   if(!liveMode){startLiveConversation();return;}
   if(isSpeaking){interruptAssistantSpeech();return;}
   if(microphoneMuted){setMicrophoneMuted(false);return;}
   if(!recognitionActive&&!recognitionStarting&&!voiceProcessing){recognitionRetryCount=0;resumeLiveListening();}
   const info=$("bghAssistantMicInfo");
   if(info)info.textContent=recognitionActive?"আমি শুনছি—স্বাভাবিকভাবে কথা বলুন।":"মাইক্রোফোন আবার সংযুক্ত করছি…";
  });
 }
 async function boot(){
  // Keep the assistant out of the way of checkout and visible product action buttons.
  if(/checkout|place-order/i.test(window.location.pathname))return;
  if(!document.body)return;
  let result=null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    const response=await fetch(API+"/config",{credentials:"include",cache:"no-store"});
    if(!response.ok)throw new Error("Assistant config request failed: "+response.status);
    const payload=await response.json();
    if(payload&&payload.success){result=payload;break;}
   }catch(error){
    if(attempt===2)console.warn("বাজার ঘর সহকারী config unavailable after retries:",error&&error.message||error);
   }
   if(attempt<2)await new Promise(function(resolve){window.setTimeout(resolve,450*(attempt+1));});
  }
  if(!result||!result.success||!result.enabled)return;
  config=result;
   if(/বাজার ঘরের AI সহকারী|বাজার ঘরের সহকারী/.test(config.greeting||""))config.greeting="হাই! আমি বাজার ঘর সহকারী, BAZAR GHOR-এর AI সহকারী। পণ্য, অর্ডার, ডেলিভারি, পেমেন্ট অথবা ওয়েবসাইট সম্পর্কে যা জানতে চান, স্বাভাবিকভাবে বলুন।";
   sessionId=safeSession();
  // Build the widget DOM before writing to any of its child elements.
  const root=createRoot();
  $("bghAssistantPrivacy").textContent="আমি AI সহকারী। কথোপকথন সর্বোচ্চ "+(Number(config.retentionDays)||30)+" দিন সংরক্ষণ হতে পারে; Clear Chat চাপলে এই সেশনের ইতিহাস মুছে যাবে। "+(config.generalAiAvailable?"সাধারণ জ্ঞান, পড়াশোনা, ইংরেজি, প্রযুক্তি এবং দৈনন্দিন যেকোনো প্রশ্ন করতে পারেন।":"সাধারণ AI উত্তর এখনো চালু হয়নি; যাচাইকৃত দোকান-সহায়তা চালু আছে।")+" Voice input browser-এ প্রক্রিয়াকৃত হয়। পাসওয়ার্ড, PIN বা OTP লিখবেন না।";
  if(!config.voiceEnabled){$("bghAssistantMicInfo")&&($("bghAssistantMicInfo").textContent="Voice বন্ধ আছে; লিখে প্রশ্ন করুন।");}
  setLanguage("bn");
  setupEvents(root);
  configureVoice();
  startPromptTicker();
  addTextMessage("assistant",config.greeting||"আসসালামু আলাইকুম! কীভাবে সাহায্য করতে পারি?");
  const tokenPresent=Boolean(token());
  if(tokenPresent){$("bghAssistantHuman").textContent="মানুষের সঙ্গে কথা বলুন · Support Ticket";}
  keyButtonsObserver();
  function refreshVoiceStatus(){
   if(!config.voiceEnabled||!$("bghAssistantMicInfo"))return;
   getBrowserVoices().then(function(voices){
    const selected=chooseSpeechVoice(voices,"bn",config.voiceName);
    $("bghAssistantMicInfo").textContent=selected.kind==="female"?"নারী বাংলা কণ্ঠ প্রস্তুত: "+selected.voice.name:(selected.kind==="device"?"ডিভাইসের বাংলা কণ্ঠ প্রস্তুত: "+selected.voice.name:"ব্রাউজারের বাংলা কণ্ঠে উত্তর দেওয়ার চেষ্টা করবে।");
   });
  }
  if(window.speechSynthesis)window.speechSynthesis.onvoiceschanged=refreshVoiceStatus;
  refreshVoiceStatus();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});
 else boot();
})();