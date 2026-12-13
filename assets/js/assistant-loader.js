"use strict";
(function(){
 if(window.__BGH_ASSISTANT_LOADER__)return;
 window.__BGH_ASSISTANT_LOADER__=true;
 function loadAssistant(){
  if(document.getElementById("bgh-assistant-widget-script"))return;
  const css=document.createElement("link");
  css.rel="stylesheet";css.href="/assets/css/assistant-widget.css?v=20261213-text-and-voice-chat-3";
  css.media="all";document.head.appendChild(css);
  const script=document.createElement("script");
  script.id="bgh-assistant-widget-script";script.src="/assets/js/assistant-widget.js?v=20261213-text-and-voice-chat-3";
  script.async=true;document.body.appendChild(script);
 }
 function schedule(){
  if(window.matchMedia&&window.matchMedia("(max-width: 700px)").matches){
   window.setTimeout(loadAssistant,180);
   return;
  }
  if("requestIdleCallback" in window)window.requestIdleCallback(loadAssistant,{timeout:2500});
  else window.setTimeout(loadAssistant,500);
 }
 if(document.readyState==="complete")schedule();
 else window.addEventListener("load",schedule,{once:true});
})();