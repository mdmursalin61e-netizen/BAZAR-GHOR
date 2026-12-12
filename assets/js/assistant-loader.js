"use strict";
(function(){
 if(window.__BGH_ASSISTANT_LOADER__)return;
 window.__BGH_ASSISTANT_LOADER__=true;
 function loadAssistant(){
  if(document.getElementById("bgh-assistant-widget-script"))return;
  const css=document.createElement("link");
  css.rel="stylesheet";css.href="/assets/css/assistant-widget.css?v=20261212-website-aware-assistant-knowledge-1";
  css.media="all";document.head.appendChild(css);
  const script=document.createElement("script");
  script.id="bgh-assistant-widget-script";script.src="/assets/js/assistant-widget.js?v=20261212-website-aware-assistant-knowledge-1";
  script.async=true;document.body.appendChild(script);
 }
 function schedule(){
  if("requestIdleCallback" in window)window.requestIdleCallback(loadAssistant,{timeout:3000});
  else window.setTimeout(loadAssistant,900);
 }
 if(document.readyState==="complete")schedule();
 else window.addEventListener("load",schedule,{once:true});
})();