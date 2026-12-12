/* FORM 13 — capability-aware, one-time reveal controller.
   No animation loop, scroll listener, RAF polling, or layout reads. */
(function(){
 "use strict";
 if(window.__bghMotionForm13)return;
 window.__bghMotionForm13=true;
 var root=document.documentElement,nav=window.navigator||{};
 var connection=nav.connection||nav.mozConnection||nav.webkitConnection||null;
 var reduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 var lowMemory=typeof nav.deviceMemory==="number"&&nav.deviceMemory<=4;
 var fewCores=typeof nav.hardwareConcurrency==="number"&&nav.hardwareConcurrency<=4;
 var saveData=!!(connection&&connection.saveData);
 var slowNetwork=!!(connection&&/^(slow-2g|2g|3g)$/.test(String(connection.effectiveType||"").toLowerCase()));
 var enabled=!reduced&&!lowMemory&&!fewCores&&!saveData&&!slowNetwork&&("IntersectionObserver"in window);
 window.BazarGhorMotion=Object.freeze({enabled:enabled,reason:reduced?"reduced-motion":lowMemory?"low-memory":fewCores?"low-cpu":saveData?"save-data":slowNetwork?"slow-network":enabled?"enabled":"unsupported"});
 if(!enabled){root.classList.add("bgh-motion-off");return}
 root.classList.add("bgh-motion-ready");
 var selector=[".product",".service-card",".category-card",".home-category-card",".benefit",".notification",".order-card",".review-card",".stat-card",".dashboard-card",".form-card",".settings-card",".market-section-heading",".bgh-motion-target"].join(",");
 var observer=new IntersectionObserver(function(entries){
  entries.forEach(function(entry){if(!entry.isIntersecting)return;entry.target.classList.add("bgh-motion-visible");observer.unobserve(entry.target)});
 },{root:null,rootMargin:"0px 0px -5% 0px",threshold:.04});
 var seen=new WeakSet();
 function prepare(node){
  if(!node||node.nodeType!==1)return;
  if(node.matches&&node.matches(selector)&&!seen.has(node)){seen.add(node);node.classList.add("bgh-motion-reveal");observer.observe(node)}
  if(node.querySelectorAll)node.querySelectorAll(selector).forEach(prepare);
 }
 function start(){
  prepare(document.body);
  if("MutationObserver"in window){
   var mutations=new MutationObserver(function(records){records.forEach(function(record){record.addedNodes.forEach(function(node){if(node.nodeType===1)prepare(node)})})});
   mutations.observe(document.body,{childList:true,subtree:true});
  }
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
