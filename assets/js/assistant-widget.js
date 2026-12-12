"use strict";
(function(){
 if(window.__BAZAR_GHOR_ASSISTANT_WIDGET__)return;
 window.__BAZAR_GHOR_ASSISTANT_WIDGET__=true;
 const API="/api/assistant";
 const TOKEN_KEY="bazarGhorCustomerToken";
 const STORAGE_KEY="bghAssistantSessionV1";
 const DEFAULT_CHIPS=["সাধারণ জ্ঞানের প্রশ্ন","ইংরেজি শিখতে সাহায্য করুন","বিজ্ঞান সহজ করে বুঝিয়ে দিন","একটি গণিতের সমস্যা বুঝিয়ে দিন","পণ্য খুঁজে দিন","অর্ডার বা পেমেন্টে সাহায্য"];
 const EN_CHIPS=["Ask a general question","Help me practise English","Explain a science topic","Help me understand maths","Find a product","Order or payment help"];
 const $=function(id){return document.getElementById(id);};
 let config=null,sessionId="",history=[],lastConversationId=null,language="bn",speakerOn=true,recognition=null;
 let currentAudio=null,typing=false,panelOpen=false,recognitionLanguageFallback=false;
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
   '<button type="button" id="bghAssistantFab" aria-label="Alexa AI সহকারী খুলুন" aria-expanded="false">'+
    '<img src="/assets/assistant/assistant-avatar-128.webp" alt=""></button>'+
   '<section id="bghAssistantPanel" role="dialog" aria-modal="false" aria-label="Alexa · BAZAR GHOR AI Assistant" hidden>'+
    '<header class="bgh-asst-header">'+
     '<img src="/assets/assistant/assistant-avatar-128.webp" alt="">'+
     '<div class="bgh-asst-title"><strong>Alexa</strong><small>BAZAR GHOR AI Assistant · বাংলা / English</small></div>'+
     '<div class="bgh-asst-head-tools">'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClear" type="button" aria-label="কথোপকথন মুছুন" title="কথোপকথন মুছুন">⌫</button>'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantMinimize" type="button" aria-label="কল ছোট করুন" title="কল ছোট করুন">−</button>'+
      '<button class="bgh-asst-icon-btn" id="bghAssistantClose" type="button" aria-label="বন্ধ করুন">×</button>'+
     '</div>'+
    '</header>'+
    '<div class="bgh-asst-notice" id="bghAssistantPrivacy">আমি AI সহকারী। পাসওয়ার্ড, PIN বা OTP লিখবেন না।</div>'+
    '<div class="bgh-asst-prompt" aria-live="polite"><span class="bgh-asst-prompt-dot"></span><span id="bghAssistantPrompt">আপনার কী লাগবে? আমি কীভাবে সাহায্য করতে পারি?</span></div>'+
    '<div class="bgh-asst-call-status" id="bghAssistantCallStatus" role="status" hidden>কথোপকথন বন্ধ</div>'+
    '<div class="bgh-asst-scroll" id="bghAssistantScroll" aria-live="polite">'+
     '<div class="bgh-asst-chips" id="bghAssistantChips"></div>'+
     '<div id="bghAssistantMessages"></div>'+
     '<div id="bghAssistantStatus" class="bgh-asst-status" role="status"></div>'+
    '</div>'+
    '<footer class="bgh-asst-footer">'+
     '<button class="bgh-asst-live" id="bghAssistantLive" type="button"><span class="bgh-asst-live-icon" aria-hidden="true">🎙</span><span class="bgh-asst-live-copy"><strong>লাইভ কথা বলুন</strong><small>মাইক চাপুন, বাংলায় বলুন</small></span><span class="bgh-asst-live-dot" aria-hidden="true"></span></button>'+
     '<div class="bgh-asst-tools">'+
      '<button class="bgh-asst-tool" id="bghAssistantMic" type="button" aria-label="বাংলায় কথা বলুন" title="মাইক্রোফোন">🎙</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantMute" type="button" aria-label="মাইক বন্ধ করুন" aria-pressed="false" title="মাইক মিউট" hidden>🎙</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantStop" type="button" aria-label="কল শেষ করুন" title="কল শেষ করুন">✕</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantSpeaker" type="button" aria-pressed="true" title="স্পিকার চালু বা বন্ধ">🔊</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantVoiceTest" type="button" title="নারী কণ্ঠ পরীক্ষা করুন">♀</button>'+
      '<button class="bgh-asst-tool" id="bghAssistantLanguage" type="button" aria-pressed="false">English</button>'+
      '<span id="bghAssistantMicInfo">মাইক চাপলে কথা শনাক্ত হবে</span>'+
     '</div>'+
     '<form class="bgh-asst-input-row" id="bghAssistantForm">'+
      '<textarea class="bgh-asst-input" id="bghAssistantInput" rows="1" maxlength="4000" placeholder="আপনার যেকোনো প্রশ্ন লিখুন..." aria-label="আপনার প্রশ্ন"></textarea>'+
      '<button class="bgh-asst-send" id="bghAssistantSend" type="submit" aria-label="পাঠান">➤</button>'+
     '</form>'+
     '<button class="bgh-asst-human" id="bghAssistantHuman" type="button">মানুষের সঙ্গে কথা বলুন · Support Ticket</button>'+
    '</footer>'+
   '</section>'+
   '<div class="bgh-asst-dock" id="bghAssistantDock" role="status" hidden>'+
    '<span class="bgh-asst-dock-copy"><i aria-hidden="true"></i><strong id="bghAssistantDockTitle">Alexa চলছে</strong><small id="bghAssistantDockStatus">কথোপকথন চালু আছে</small></span>'+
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
  button.textContent=language==="en"?"🔊 Listen":"🔊 শুনুন";
  button.setAttribute("aria-label",language==="en"?"Play this Alexa answer":"Alexa-র উত্তর শুনুন");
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
    if(actions&&typeof actions.openProduct==="function"){
     event.preventDefault();
     if(actions.openProduct(product.id)&&liveMode)minimizeLiveCall();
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
  try{if(window.speechSynthesis)window.speechSynthesis.cancel();}catch{}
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
   console.warn("Alexa audio could not be primed:",error&&error.message||error);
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
   const info=$("bghAssistantMicInfo");if(info)info.textContent="এই মোবাইল ব্রাউজারে Speech Synthesis সমর্থিত নয়।";return false;
  }
  stopSpeaking();
  const thisSpeechVersion=speechVersion,voices=synth.getVoices()||[],locale=language==="en"?"en":"bn";
  const prefix=locale==="en"?/^en(-|_)/i:/^bn(-|_)/i;
  const voice=chooseFemaleVoice(voices,locale,locale==="bn"&&config?config.voiceName:"");
  if(!voice){const info=$("bghAssistantMicInfo");if(info)info.textContent=locale==="bn"?"এই ডিভাইসে নিশ্চিত নারী বাংলা কণ্ঠ পাওয়া যায়নি। লেখা উত্তর ব্যবহার করুন।":"এই ডিভাইসে নিশ্চিত নারী English কণ্ঠ পাওয়া যায়নি। লেখা উত্তর ব্যবহার করুন।";return false;}
  const chunks=splitSpeechText(text,220);if(!chunks.length)return false;
  const info=$("bghAssistantMicInfo");if(info)info.textContent=prefix.test(voice.lang||"")?"Alexa-র নারী কণ্ঠ চালু হচ্ছে…":"নির্বাচিত নারী কণ্ঠটি এই ভাষার জন্য নয়; লেখা উত্তর ব্যবহার করুন।";
  isSpeaking=true;updateLiveButton();if($("bghAssistantRoot"))$("bghAssistantRoot").classList.add("bgh-asst-speaking");
  let finished=false,index=0;
  const finish=function(){if(finished)return;finished=true;if(finishCurrentSpeech===finish)finishCurrentSpeech=null;if(thisSpeechVersion===speechVersion){isSpeaking=false;if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");updateLiveButton();}};
  finishCurrentSpeech=finish;
  function speakNext(){
   if(thisSpeechVersion!==speechVersion||index>=chunks.length){finish();return;}
   const utterance=new SpeechSynthesisUtterance(chunks[index++]);utterance.lang=language==="en"?"en-US":"bn-BD";utterance.voice=voice;
   utterance.rate=language==="en"?0.98:0.91;utterance.pitch=language==="en"?1.08:1.18;utterance.volume=1;
   utterance.onstart=function(){if(thisSpeechVersion===speechVersion&&info)info.textContent="Alexa কথা বলছে…";};
   utterance.onend=speakNext;
   utterance.onerror=function(event){if(thisSpeechVersion===speechVersion&&info)info.textContent="মোবাইলে কণ্ঠ চালু হয়নি ("+String(event&&event.error||"playback error")+"). লেখা উত্তর ব্যবহার করুন।";finish();};
   try{synth.resume();synth.speak(utterance);}catch(error){if(info)info.textContent="এই ব্রাউজারে Alexa-র কণ্ঠ চালানো যাচ্ছে না।";finish();}
  }
  speakNext();return true;
 }
 async function speakReply(text){
  if(!speakerOn||!config||!config.voiceEnabled||!text)return;
  stopSpeaking();
  const thisSpeechVersion=speechVersion;
  isSpeaking=true;
  updateLiveButton();
  if($("bghAssistantRoot"))$("bghAssistantRoot").classList.add("bgh-asst-speaking");
  try{
   if(language==="bn"&&config.premiumVoiceAvailable){
    try{
     const response=await fetch(API+"/speak",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",body:JSON.stringify({text:text})});
     if(response.ok){
      if(thisSpeechVersion!==speechVersion)return;
      const blob=await response.blob(),url=URL.createObjectURL(blob),audio=new Audio(url);
      currentAudio=audio;
      await new Promise(function(resolve){
       let finished=false;
       const finish=function(){if(finished)return;finished=true;if(finishCurrentSpeech===finish)finishCurrentSpeech=null;URL.revokeObjectURL(url);currentAudio=null;resolve();};
       finishCurrentSpeech=finish;audio.onended=finish;audio.onerror=finish;audio.play().catch(finish);
      });
      return;
     }
    }catch(error){console.warn("Premium Bangla voice fallback:",error.message);}
   }
   if(!window.speechSynthesis||typeof SpeechSynthesisUtterance==="undefined"){
    const info=$("bghAssistantMicInfo");if(info)info.textContent="এই ব্রাউজারে কণ্ঠে উত্তর দেওয়ার সুবিধা নেই। লেখা উত্তর দেখা যাবে।";return;
   }
   const utterance=new SpeechSynthesisUtterance(text);
   utterance.lang=language==="en"?"en-US":"bn-BD";
   const voice=language==="en"?await selectEnglishVoice():await selectBanglaVoice();
   if(thisSpeechVersion!==speechVersion)return;
   const info=$("bghAssistantMicInfo");
   if(!voice){if(info)info.textContent=language==="en"?"A verified female English voice is not available on this device. The written answer is still available.":"এই ডিভাইসে নিশ্চিত নারী বাংলা কণ্ঠ পাওয়া যায়নি। লেখা উত্তর দেখা যাবে।";return;}
   utterance.voice=voice;
   utterance.rate=language==="en"?0.98:0.91;
   utterance.pitch=language==="en"?1.08:1.22;
   utterance.volume=1;
   await new Promise(function(resolve){
    let finished=false;
    const finish=function(){if(finished)return;finished=true;if(finishCurrentSpeech===finish)finishCurrentSpeech=null;resolve();};
    finishCurrentSpeech=finish;
    utterance.onstart=function(){
     if(thisSpeechVersion===speechVersion&&info)info.textContent=language==="en"?"Alexa is speaking…":"Alexa কথা বলছে…";
    };
    utterance.onend=finish;
    utterance.onerror=function(event){
     if(thisSpeechVersion===speechVersion&&info){
      info.textContent=language==="en"
       ?"Speech could not play on this device. Check media volume and browser sound permission."
       :"এই ডিভাইসে কণ্ঠ চালানো যায়নি। মিডিয়া ভলিউম ও ব্রাউজারের সাউন্ড সেটিংস পরীক্ষা করুন।";
     }
     finish();
    };
    try{window.speechSynthesis.resume();window.speechSynthesis.speak(utterance);}catch{
     if(info)info.textContent=language==="en"?"Speech playback is unavailable in this browser.":"এই ব্রাউজারে কণ্ঠে উত্তর চালানো যাচ্ছে না।";
     finish();
    }
   });
  }finally{
   if(thisSpeechVersion===speechVersion){
    isSpeaking=false;
    if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");
    updateLiveButton();
   }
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
  language=value==="en"?"en":"bn";
  $("bghAssistantLanguage").textContent=language==="en"?"বাংলা":"English";
  $("bghAssistantLanguage").setAttribute("aria-pressed",String(language==="en"));
  $("bghAssistantInput").placeholder=language==="en"?"Ask me anything...":"আপনার যেকোনো প্রশ্ন লিখুন...";
  $("bghAssistantHuman").textContent=language==="en"?"Talk to a human · Support Ticket":"মানুষের সঙ্গে কথা বলুন · Support Ticket";
  $("bghAssistantMicInfo").textContent=language==="en"?"Tap the mic to speak":"মাইক চাপলে কথা শনাক্ত হবে";
  const chips=$("bghAssistantChips");chips.replaceChildren();
  (language==="en"?EN_CHIPS:DEFAULT_CHIPS).forEach(function(label){
   const btn=document.createElement("button");btn.className="bgh-asst-chip";btn.type="button";btn.textContent=label;
   btn.addEventListener("click",function(){sendMessage(label);});
   chips.appendChild(btn);
  });
 }
 async function sendMessage(raw,options){
  const message=String(raw||"").trim();if(!message||typing)return;
  const settings=options||{};
  stopSpeaking();
  primeSpeechOutput();
  if(settings.fromVoice&&liveDraftNode){
   liveDraftNode.textContent=message;
   liveDraftNode.classList.remove("is-draft");
   liveDraftNode.setAttribute("aria-label","আপনি বলেছেন: "+message);
   liveDraftNode=null;
  }else addTextMessage("user",message);
  $("bghAssistantInput").value="";
  const pendingNode=addTextMessage("assistant",language==="en"?"Thinking…":"উত্তর তৈরি করছি…");
  pendingNode.classList.add("is-pending");
  setBusy(true);
  updateLiveButton();
  try{
   const result=await api("/",{message:message,sessionId:sessionId,history:history.slice(-8),language:language});
   if(result.sensitiveInput){
    pendingNode.textContent=result.reply;
    pendingNode.classList.remove("is-pending");
    setBusy(false);
    if(liveMode){voiceProcessing=false;resumeLiveListening();}
    return;
   }
   history.push({role:"user",content:message},{role:"assistant",content:result.reply});
   history=history.slice(-8);
   pendingNode.textContent=result.reply;
   pendingNode.classList.remove("is-pending");
   pendingNode.setAttribute("aria-label","সহকারীর উত্তর: "+result.reply);
   addSpeechControl(pendingNode,result.reply);
   showProducts(result.products);
   lastConversationId=result.conversationId||null;
   addFeedback(lastConversationId);
   if(result.action==="order_lookup")renderOrderLookupForm();
   if(result.handoffRecommended&&language==="bn")addTextMessage("assistant","আপনি চাইলে নিচের Support Ticket বাটন দিয়ে একজন মানুষের সাহায্য নিতে পারেন।");
   setBusy(false);
   scrollBottom();
   await speakReply(result.reply);
   if(liveMode){
    voiceProcessing=false;
    setStatus("উত্তর দেখা যাচ্ছে এবং শোনা শেষ হলে আবার কথা বলতে পারবেন।");
    updateLiveButton();
    resumeLiveListening();
   }
  }catch(error){
   pendingNode.textContent=error.message||"এই মুহূর্তে উত্তর দেওয়া যাচ্ছে না। আবার চেষ্টা করুন।";
   pendingNode.classList.remove("is-pending");
   setBusy(false);
   if(liveMode){voiceProcessing=false;updateLiveButton();resumeLiveListening();}
  }
 }
 function togglePanel(force){
  const next=typeof force==="boolean"?force:!panelOpen;
  if(liveMode){if(next)restoreLiveCall();else minimizeLiveCall();return;}
  panelOpen=next;$("bghAssistantPanel").hidden=!panelOpen;$("bghAssistantFab").setAttribute("aria-expanded",String(panelOpen));
  if(panelOpen){$("bghAssistantInput").focus({preventScroll:true});scrollBottom();}else stopSpeaking();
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
   $("bghAssistantMicInfo").textContent="মাইক মিউট। Alexa আপনার কথা শুনছে না।";
  }else{$("bghAssistantMicInfo").textContent="মাইক চালু। বলুন, আমি শুনছি…";resumeLiveListening();}
  updateLiveButton();
 }
 function updateLiveButton(){
  const button=$("bghAssistantLive");if(!button)return;
  const root=$("bghAssistantRoot");
  if(root){root.classList.toggle("bgh-asst-live-session",liveMode&&!callMinimized);root.classList.toggle("bgh-asst-minimized",liveMode&&callMinimized);}
  button.classList.toggle("is-live",liveMode);button.classList.toggle("is-speaking",isSpeaking);
  const strong=button.querySelector("strong"),small=button.querySelector("small");
  if(strong)strong.textContent=!liveMode?"সরাসরি কথা বলুন":(microphoneMuted?"মাইক মিউট":(isSpeaking?"থামিয়ে প্রশ্ন করুন":(voiceProcessing?"উত্তর তৈরি হচ্ছে…":(recognitionActive?"শুনছি…":"কথোপকথন চালু"))));
  if(small)small.textContent=!liveMode?"কথা বলুন, লেখা ও কণ্ঠ—দুইভাবেই উত্তর পাবেন":(microphoneMuted?"মাইক বন্ধ আছে":(isSpeaking?"এখানে চাপ দিয়ে উত্তর থামান, তারপর নতুন প্রশ্ন বলুন":(voiceProcessing?"আপনার প্রশ্নের উত্তর তৈরি হচ্ছে…":(recognitionActive?"মাইক্রোফোন শুনছে—স্বাভাবিকভাবে বলুন":"ভয়েস ইনপুট প্রস্তুত হচ্ছে…"))));
  button.setAttribute("aria-pressed",String(liveMode));button.setAttribute("aria-label",liveMode?"লাইভ কথোপকথন চালু আছে":"সরাসরি ভয়েস কথোপকথন শুরু করুন");
  const mute=$("bghAssistantMute");if(mute){mute.hidden=!liveMode;mute.setAttribute("aria-pressed",String(microphoneMuted));mute.setAttribute("aria-label",microphoneMuted?"মাইক চালু করুন":"মাইক বন্ধ করুন");mute.title=microphoneMuted?"মাইক চালু করুন":"মাইক মিউট";mute.textContent=microphoneMuted?"🔇":"🎙";}
  const dock=$("bghAssistantDock");if(dock)dock.hidden=!(liveMode&&callMinimized);
  const status=$("bghAssistantCallStatus");if(status){status.hidden=!liveMode;status.textContent=!liveMode?"কথোপকথন বন্ধ":(microphoneMuted?"মাইক মিউট":(isSpeaking?"Alexa উত্তর বলছে":(voiceProcessing?"আপনার প্রশ্নের উত্তর তৈরি হচ্ছে":(recognitionActive?"মাইক্রোফোন শুনছে":"ভয়েস ইনপুট প্রস্তুত হচ্ছে"))));}
  const dockStatus=$("bghAssistantDockStatus");if(dockStatus)dockStatus.textContent=microphoneMuted?"মাইক মিউট":(isSpeaking?"Alexa কথা বলছে":(voiceProcessing?"উত্তর তৈরি হচ্ছে":(recognitionActive?"শুনছি":"কথোপকথন চলছে")));
  const dockTitle=$("bghAssistantDockTitle");if(dockTitle)dockTitle.textContent=microphoneMuted?"মাইক মিউট":(isSpeaking?"Alexa বলছে":"Alexa কল চালু");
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
  if(!liveMode||microphoneMuted||!recognition||typing||voiceProcessing||recognitionActive||recognitionStarting)return;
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
  if(!liveMode||microphoneMuted||typing||voiceProcessing||recognitionActive||recognitionStarting)return;
  if(voiceRestartTimer)clearTimeout(voiceRestartTimer);
  voiceRestartTimer=window.setTimeout(startRecognition,450);
 }
 function startLiveConversation(){
  if(!recognition){$("bghAssistantMicInfo").textContent="এই ব্রাউজারে voice input সমর্থিত নয়। Chrome বা Android Chrome ব্যবহার করুন।";return;}
  primeSpeechOutput();liveMode=true;callMinimized=false;microphoneMuted=false;voiceProcessing=false;voiceBuffer="";recognitionRetryCount=0;liveDraftNode=null;
  panelOpen=true;$("bghAssistantPanel").hidden=false;$("bghAssistantFab").setAttribute("aria-expanded","true");updateLiveButton();
  $("bghAssistantMicInfo").textContent="মাইক্রোফোন অনুমতি দিন, তারপর স্বাভাবিকভাবে বাংলায় বলুন।";startRecognition();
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
  if(info)info.textContent="Alexa থেমেছে। এখন আপনার নতুন প্রশ্নটি বলুন…";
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
  if(recognition){try{recognition.stop();}catch{}}
  isSpeaking=false;
  if($("bghAssistantRoot"))$("bghAssistantRoot").classList.remove("bgh-asst-speaking");
  updateLiveButton();
  const info=$("bghAssistantMicInfo");if(info)info.textContent="লাইভ কথা বন্ধ। আবার শুরু করতে বাটন চাপুন।";
 }
 function startPromptTicker(){
  const node=$("bghAssistantPrompt");if(!node)return;
  const prompts=["যেকোনো প্রশ্ন স্বাভাবিকভাবে করুন—আমি বুঝে উত্তর দেওয়ার চেষ্টা করব।","পড়াশোনা, ইংরেজি, বিজ্ঞান বা সাধারণ জ্ঞান নিয়ে জিজ্ঞেস করুন।","পণ্য, অর্ডার, ডেলিভারি বা পেমেন্ট নিয়েও সাহায্য চাইতে পারেন."].concat(config&&config.generalAiAvailable?["সাধারণ AI কথোপকথন চালু আছে।"]:["সাধারণ AI উত্তর সংযোগের কাজ চলছে।"]);
  let index=0;if(promptTimer)clearInterval(promptTimer);
  promptTimer=window.setInterval(function(){
   if(!node.isConnected){clearInterval(promptTimer);promptTimer=null;return;}
   if(liveMode)return;
   index=(index+1)%prompts.length;node.classList.add("is-changing");
   window.setTimeout(function(){if(node.isConnected&&!liveMode){node.textContent=prompts[index];node.classList.remove("is-changing");}},220);
  },3800);
 }
 function configureVoice(){
  const Mic=window.SpeechRecognition||window.webkitSpeechRecognition;
  const liveButton=$("bghAssistantLive");
  if(!config||!config.voiceEnabled){
   if(liveButton)liveButton.hidden=true;$("bghAssistantMic").hidden=true;
   $("bghAssistantMicInfo").textContent="Voice বন্ধ আছে; লিখে প্রশ্ন করুন।";return;
  }
  if(!Mic){
   if(liveButton)liveButton.hidden=true;$("bghAssistantMic").hidden=true;
   $("bghAssistantMicInfo").textContent="এই ব্রাউজারে live voice input নেই। Chrome বা Android Chrome-এ চেষ্টা করুন।";return;
  }
  recognition=new Mic();recognition.lang="bn-BD";recognition.interimResults=true;recognition.continuous=true;
  recognition.onstart=function(){recognitionStarting=false;recognitionRetryCount=0;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}if(!liveMode||microphoneMuted){try{recognition.abort();}catch{try{recognition.stop();}catch{}}return;}recognitionActive=true;if(isSpeaking)stopSpeaking();$("bghAssistantMic").setAttribute("aria-pressed","true");$("bghAssistantMicInfo").textContent="শুনছি… স্বাভাবিকভাবে কথা বলুন";updateLiveButton();};
  recognition.onresult=function(event){
   if(!liveMode||microphoneMuted){voiceBuffer="";return;}
   let interim="";
   for(let i=event.resultIndex;i<event.results.length;i++){
    const item=event.results[i],spoken=String(item[0]&&item[0].transcript||"").trim();if(!spoken)continue;
    if(item.isFinal)voiceBuffer+=(voiceBuffer?" ":"")+spoken;else interim+=(interim?" ":"")+spoken;
   }
   const transcript=(voiceBuffer+(interim?" "+interim:"")).trim().slice(0,500);
   const input=$("bghAssistantInput");if(input)input.value=transcript;
   if(transcript&&liveMode){
    if(!liveDraftNode){liveDraftNode=addTextMessage("user",transcript);liveDraftNode.classList.add("is-draft");}
    else liveDraftNode.textContent=transcript;
    liveDraftNode.setAttribute("aria-label","আপনি বলছেন: "+transcript);
   }
   if(voiceBuffer.trim()&&liveMode){
    if(voiceSilenceTimer)clearTimeout(voiceSilenceTimer);
    voiceSilenceTimer=window.setTimeout(function(){
     const phrase=voiceBuffer.trim();voiceBuffer="";voiceSilenceTimer=null;if(!phrase||!liveMode)return;
     voiceProcessing=true;$("bghAssistantMicInfo").textContent="আপনার কথা বুঝেছি। উত্তর তৈরি করছি…";
     try{recognition.stop();}catch{}sendMessage(phrase,{fromVoice:true});
    },1800);
   }
  };
  recognition.onerror=function(event){
   recognitionStarting=false;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}
   if(event.error==="language-not-supported"&&!recognitionLanguageFallback&&language==="bn"){
    recognitionLanguageFallback=true;$("bghAssistantMicInfo").textContent="bn-BD পাওয়া যায়নি; bn-IN দিয়ে চেষ্টা করছি।";return;
   }
   if(event.error==="not-allowed"||event.error==="service-not-allowed"){
    $("bghAssistantMicInfo").textContent="মাইক্রোফোন অনুমতি পাওয়া যায়নি। Browser Permission চালু করুন।";stopLiveConversation();
   }else if(event.error!=="no-speech"&&event.error!=="aborted")$("bghAssistantMicInfo").textContent="Voice input সাময়িক বন্ধ হয়েছে। আবার শুনছি…";
  };
  recognition.onend=function(){
   recognitionActive=false;recognitionStarting=false;if(recognitionStartTimer){clearTimeout(recognitionStartTimer);recognitionStartTimer=null;}$("bghAssistantMic").setAttribute("aria-pressed","false");
   updateLiveButton();
   if(liveMode&&!voiceProcessing&&!microphoneMuted){$("bghAssistantMicInfo").textContent="আবার শুনছি… বাংলায় বলুন";resumeLiveListening();}
  };
  $("bghAssistantMicInfo").textContent="লাইভ কথা চালু করতে নীল বাটন চাপুন।";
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
  const fab=$("bghAssistantFab");
  if(window.PointerEvent){
   fab.addEventListener("pointerup",function(event){
    if(event.pointerType!=="touch"&&event.pointerType!=="pen")return;
    event.preventDefault();lastFabTouchActivation=Date.now();primeSpeechOutput();togglePanel();
   });
   fab.addEventListener("click",function(event){
    if(Date.now()-lastFabTouchActivation<900){event.preventDefault();return;}
    primeSpeechOutput();togglePanel();
   });
  }else fab.addEventListener("click",function(){primeSpeechOutput();togglePanel();});
  $("bghAssistantClose").addEventListener("click",function(){togglePanel(false);});
  $("bghAssistantForm").addEventListener("submit",function(event){event.preventDefault();primeSpeechOutput();sendMessage($("bghAssistantInput").value);});
  $("bghAssistantInput").addEventListener("input",function(){if(isSpeaking&&this.value.trim())stopSpeaking();});
  $("bghAssistantInput").addEventListener("keydown",function(event){
   if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();primeSpeechOutput();sendMessage($("bghAssistantInput").value);}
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
   $("bghAssistantSpeaker").textContent=speakerOn?"🔊":"🔇";if(!speakerOn)stopSpeaking();else primeSpeechOutput();
  });
  $("bghAssistantStop").addEventListener("click",function(){stopLiveConversation();stopSpeaking();});
  $("bghAssistantMinimize").addEventListener("click",minimizeLiveCall);
  $("bghAssistantMute").addEventListener("click",function(){setMicrophoneMuted(!microphoneMuted);});
  $("bghAssistantRestore").addEventListener("click",restoreLiveCall);
  $("bghAssistantDockEnd").addEventListener("click",function(){stopLiveConversation();stopSpeaking();});
  $("bghAssistantVoiceTest").addEventListener("click",function(){
   if(!speakerOn){speakerOn=true;$("bghAssistantSpeaker").setAttribute("aria-pressed","true");$("bghAssistantSpeaker").textContent="🔊";}
   const sample=language==="en"?"Hello! I am Alexa, the BAZAR GHOR assistant. How can I help you?":"হ্যালো! আমি Alexa, বাজার ঘরের AI সহকারী। আপনাকে কীভাবে সাহায্য করতে পারি?";
   primeSpeechOutput();speakFromUserGesture(sample);
  });

  $("bghAssistantHuman").addEventListener("click",renderHandoffForm);
  $("bghAssistantLive").addEventListener("click",function(){if(liveMode&&isSpeaking){interruptAssistantSpeech();return;}if(liveMode)stopLiveConversation();else startLiveConversation();});
  $("bghAssistantMic").addEventListener("click",function(){if(liveMode&&isSpeaking){interruptAssistantSpeech();return;}if(liveMode)stopLiveConversation();else startLiveConversation();});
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
    if(attempt===2)console.warn("Alexa config unavailable after retries:",error&&error.message||error);
   }
   if(attempt<2)await new Promise(function(resolve){window.setTimeout(resolve,450*(attempt+1));});
  }
  if(!result||!result.success||!result.enabled)return;
  config=result;
   if(/বাজার ঘরের AI সহকারী|বাজার ঘরের সহকারী/.test(config.greeting||""))config.greeting="হাই! আমি Alexa, BAZAR GHOR-এর AI সহকারী। পণ্য, অর্ডার, ডেলিভারি, পেমেন্ট অথবা ওয়েবসাইট সম্পর্কে যা জানতে চান, স্বাভাবিকভাবে বলুন।";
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
  if(window.speechSynthesis)window.speechSynthesis.onvoiceschanged=function(){
   if(config.voiceEnabled&&language==="bn")selectBanglaVoice().then(function(voice){
    if(voice&&$("bghAssistantMicInfo"))$("bghAssistantMicInfo").textContent="নারী বাংলা কণ্ঠ প্রস্তুত: "+voice.name;
   });
  };
  if(config.voiceEnabled)selectBanglaVoice().then(function(voice){
   if($("bghAssistantMicInfo"))$("bghAssistantMicInfo").textContent=voice?"নারী বাংলা কণ্ঠ প্রস্তুত: "+voice.name:"এই ডিভাইসে নারী বাংলা কণ্ঠ শনাক্ত হয়নি। পুরুষ কণ্ঠ ব্যবহার করা হবে না।";
  });
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});
 else boot();
})();