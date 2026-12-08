/* BAZAR GHOR — adaptive WebGL + 3D interaction engine. Never intercepts business actions. */
(function(){
"use strict";
if(window.__BGH_UNIVERSAL_3D_V1)return;
window.__BGH_UNIVERSAL_3D_V1=true;
const doc=document,root=doc.documentElement;
const reduced=!!(matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
const fine=!!(matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches);
let mode="ultra";
try{mode=localStorage.getItem("bgh-motion-mode")==="lite"?"lite":"ultra"}catch(e){}
if(mode==="lite")root.classList.add("bgh-ultra-lite");
function addStage(){
 if(reduced||doc.getElementById("bgh-webgl-stage"))return;
 const canvas=doc.createElement("canvas");canvas.id="bgh-webgl-stage";canvas.setAttribute("aria-hidden","true");
 (doc.body||doc.documentElement).prepend(canvas);
 const gl=canvas.getContext("webgl",{alpha:true,antialias:false,powerPreference:"low-power"})||canvas.getContext("experimental-webgl");
 if(!gl)return;
 const vertex="attribute vec2 p; varying vec2 v; void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
 const fragment="precision mediump float; varying vec2 v; uniform float t; uniform vec2 m; uniform float s; uniform float q; void main(){vec2 uv=v; float aspect=1.0; vec2 p=(uv-.5)*vec2(aspect,1.); p.x+=(m.x-.5)*.045; p.y+=(m.y-.5)*.035; p.y+=s*.08; float grid=max(1.0,q); vec2 g=abs(fract(p*vec2(24.,18.)*grid)-.5); float lines=1.0-smoothstep(.475,.5,min(g.x,g.y)); float horizon=smoothstep(.25,.9,uv.y); float pulse=.5+.5*sin(t*.55+length(p)*12.); float glow=exp(-length(p-vec2((m.x-.5)*.35,(m.y-.5)*.22)) * 5.); float a=(lines*.16+glow*.08+pulse*.018)*horizon; vec3 c=mix(vec3(.10,.55,.78),vec3(.36,.35,.86),uv.x); gl_FragColor=vec4(c,a);}";
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))return null;return sh}
 const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);if(!vs||!fs)return;
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
 gl.useProgram(program);const loc=gl.getAttribLocation(program,"p");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const timeLoc=gl.getUniformLocation(program,"t"),mouseLoc=gl.getUniformLocation(program,"m"),scrollLoc=gl.getUniformLocation(program,"s"),qualityLoc=gl.getUniformLocation(program,"q");
 let mx=.5,my=.5,scroll=0,raf=0,visible=true,last=0;
 function resize(){const dpr=mode==="lite"?.75:Math.min(window.devicePixelRatio||1,1.25);canvas.width=Math.max(1,Math.floor(innerWidth*dpr));canvas.height=Math.max(1,Math.floor(innerHeight*dpr));gl.viewport(0,0,canvas.width,canvas.height)}
 function draw(now){raf=0;if(!visible||doc.hidden)return;if(now-last<32){raf=requestAnimationFrame(draw);return}last=now;gl.uniform1f(timeLoc,now*.001);gl.uniform2f(mouseLoc,mx,my);gl.uniform1f(scrollLoc,scroll);gl.uniform1f(qualityLoc,mode==="lite"?.65:1.0);gl.drawArrays(gl.TRIANGLES,0,6);raf=requestAnimationFrame(draw)}
 function start(){if(!raf&&visible&&!doc.hidden)raf=requestAnimationFrame(draw)}
 function stop(){if(raf)cancelAnimationFrame(raf);raf=0}
 window.addEventListener("pointermove",e=>{mx=e.clientX/Math.max(1,innerWidth);my=1-e.clientY/Math.max(1,innerHeight)},{passive:true});
 window.addEventListener("scroll",()=>{scroll=Math.min(1,scrollY/Math.max(1,doc.documentElement.scrollHeight-innerHeight))},{passive:true});
 window.addEventListener("resize",resize,{passive:true});doc.addEventListener("visibilitychange",()=>doc.hidden?stop():start());
 if("IntersectionObserver"in window){const io=new IntersectionObserver(es=>{visible=es.some(x=>x.isIntersecting);visible?start():stop()});io.observe(canvas)}
 resize();start();
}
function addToggle(){
 const host=doc.querySelector(".market-header nav,.market-header .header-actions,header nav,.cart-header-inner,.admin-topbar,.topbar,.navbar")||doc.querySelector("header");
 if(!host||doc.getElementById("bghMotionToggle"))return;
 const btn=doc.createElement("button");btn.type="button";btn.id="bghMotionToggle";btn.className="bgh-motion-toggle";btn.setAttribute("aria-label","Toggle motion quality");
 btn.innerHTML='<i aria-hidden="true"></i><span>3D · '+(mode==="ultra"?"ULTRA":"LITE")+'</span>';
 btn.addEventListener("click",()=>{mode=mode==="ultra"?"lite":"ultra";root.classList.toggle("bgh-ultra-lite",mode==="lite");btn.querySelector("span").textContent="3D · "+mode.toUpperCase();try{localStorage.setItem("bgh-motion-mode",mode)}catch(e){}});
 host.appendChild(btn);
}
function tilt(){
 if(!fine||reduced||mode==="lite")return;
 const selector=".product,.service-card,.category-card,.home-category-card,.card,.form-card,.dashboard-card,.stat-card,.panel,.order-card,.review-card,.settings-card,.market-hero,#marketHeroCarousel,.hero,.welcome";
 let active=null;
 doc.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch")return;
  const el=e.target instanceof Element?e.target.closest(selector):null;
  if(el!==active){if(active){active.classList.remove("bgh-tilt-active");active.style.removeProperty("--bgh-tilt-x");active.style.removeProperty("--bgh-tilt-y")}active=el;if(active)active.classList.add("bgh-tilt-active")}
  if(!el)return;
  const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  el.classList.add("bgh-tilt-surface");el.style.setProperty("--bgh-tilt-x",((x-.5)*5).toFixed(2)+"deg");el.style.setProperty("--bgh-tilt-y",((.5-y)*4).toFixed(2)+"deg");el.style.setProperty("--bgh-glare-x",(x*100)+"%");el.style.setProperty("--bgh-glare-y",(y*100)+"%");
 },{passive:true});
 doc.addEventListener("pointerout",e=>{if(!active)return;if(e.relatedTarget instanceof Node&&active.contains(e.relatedTarget))return;active.classList.remove("bgh-tilt-active");active.style.removeProperty("--bgh-tilt-x");active.style.removeProperty("--bgh-tilt-y");active=null},{passive:true});
}
function cursor(){
 if(!fine||reduced)return;
 const ring=doc.createElement("div"),core=doc.createElement("div");ring.className="bgh-cyber-cursor";core.className="bgh-cyber-core";ring.dataset.label="";doc.body.append(ring,core);
 let x=-100,y=-100,rx=x,ry=y,raf=0;
 function move(){raf=0;rx+=(x-rx)*.22;ry+=(y-ry)*.22;ring.style.transform="translate3d("+(rx-17)+"px,"+(ry-17)+"px,0)";core.style.transform="translate3d("+(x-2.5)+"px,"+(y-2.5)+"px,0)";if(Math.abs(x-rx)>.25||Math.abs(y-ry)>.25)raf=requestAnimationFrame(move)}
 function schedule(){if(!raf)raf=requestAnimationFrame(move)}
 doc.addEventListener("pointermove",e=>{x=e.clientX;y=e.clientY;ring.classList.add("is-visible");core.classList.add("is-visible");const el=e.target instanceof Element?e.target.closest("[data-cursor],.add-btn,.detail-add-btn,.buy-now-btn,.view-btn,a,button"):null;ring.dataset.label=el?(el.dataset.cursor||(el.matches(".add-btn,.detail-add-btn,.buy-now-btn")?"ADD":el.matches(".view-btn")?"VIEW":"OPEN")):"";ring.classList.toggle("is-active",!!el);schedule()},{passive:true});
 doc.addEventListener("pointerleave",()=>{ring.classList.remove("is-visible");core.classList.remove("is-visible");if(raf)cancelAnimationFrame(raf);raf=0});
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden&&raf){cancelAnimationFrame(raf);raf=0}});
}
function effects(){
 doc.addEventListener("pointerdown",e=>{
  if(reduced||mode==="lite"||!e.isPrimary)return;
  const target=e.target instanceof Element?e.target.closest("button,a,[role=button]"):null;if(!target)return;
  const ripple=doc.createElement("span");ripple.className="bgh-ripple";ripple.style.left=e.clientX+"px";ripple.style.top=e.clientY+"px";doc.body.appendChild(ripple);setTimeout(()=>ripple.remove(),650);
  if(target.matches(".add-btn,.detail-add-btn,.buy-now-btn")){
   const from=target.getBoundingClientRect(),cart=doc.querySelector(".cart-link,.market-cart,[href*='cart'],#cartCount,.cart-icon");
   if(cart){const to=cart.getBoundingClientRect(),orb=doc.createElement("span");orb.className="bgh-fly-orb";orb.style.left=(from.left+from.width/2)+"px";orb.style.top=(from.top+from.height/2)+"px";doc.body.appendChild(orb);requestAnimationFrame(()=>{orb.style.transform="translate3d("+(to.left+to.width/2-from.left-from.width/2)+"px,"+(to.top+to.height/2-from.top-from.height/2)+"px,0) scale(.35)";orb.style.opacity="0"});setTimeout(()=>orb.remove(),750);cart.classList.remove("bgh-cart-pulse");void cart.offsetWidth;cart.classList.add("bgh-cart-pulse")}
  }
 },{passive:true});
 const revealSelector=".product,.service-card,.category-card,.home-category-card,.card,.form-card,.dashboard-card,.stat-card,.panel,.order-card,.review-card,.settings-card,.market-section,.market-section-heading";
 if(!reduced&&"IntersectionObserver"in window){
  const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("bgh-revealed");io.unobserve(e.target)}}),{threshold:.07,rootMargin:"0px 0px -24px 0px"});
  const watch=node=>{if(!(node instanceof Element))return;if(node.matches(revealSelector)){node.classList.add("bgh-reveal");io.observe(node)}node.querySelectorAll?.(revealSelector).forEach(el=>{el.classList.add("bgh-reveal");io.observe(el)})};
  watch(doc.body);
  if("MutationObserver"in window)new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(watch))).observe(doc.body,{childList:true,subtree:true});
 }
 doc.addEventListener("focusin",e=>{const el=e.target;if(el instanceof HTMLElement&&el.matches("input,textarea,select"))el.closest(".field,.form-group,.form-row,.input-group")?.classList.add("bgh-form-focus")});
 doc.addEventListener("focusout",e=>{const el=e.target;if(el instanceof HTMLElement)el.closest(".bgh-form-focus")?.classList.remove("bgh-form-focus")});
 doc.addEventListener("animationend",e=>{if(e.target.classList?.contains("bgh-cart-pulse"))e.target.classList.remove("bgh-cart-pulse")});
}
function init(){addStage();addToggle();tilt();cursor();effects()}
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();