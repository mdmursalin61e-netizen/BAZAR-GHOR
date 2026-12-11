/* BAZAR GHOR — Three.js hero. Lazy, adaptive, decorative; never touches commerce flows. */
(function(){
 "use strict";
 if(window.__BGH_THREE_HERO_V1)return;
 window.__BGH_THREE_HERO_V1=true;
 const hero=document.getElementById("marketHeroCarousel");
 if(!hero||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const mobile=matchMedia("(max-width:760px), (hover:none) and (pointer:coarse)").matches;
 // Decorative WebGL hero is desktop-only. Phones keep the static 2D banner.
 if(mobile)return;
 const memory=Number(navigator.deviceMemory||4),cores=Number(navigator.hardwareConcurrency||4);
 const tier=mobile?"low":(memory<=2||cores<=4)?"low":(memory<=4||cores<=6)?"medium":"high";
 const cfg={low:{dpr:mobile?.85:1,particles:mobile?8:14,segments:mobile?10:12,fps:mobile?20:24},medium:{dpr:1.1,particles:22,segments:16,fps:26},high:{dpr:1.5,particles:54,segments:28,fps:45}}[tier];
 let started=false,renderer=null,raf=0,visible=true,disposed=false,scene,camera,group,clock,last=0,scrollY=0,dragX=0,dragY=0,targetX=0,targetY=0,orientation=false;
 const layer=document.createElement("div");layer.className="bgh-three-hero-layer";layer.setAttribute("aria-hidden","true");
 hero.prepend(layer);
 function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.async=true;s.crossOrigin="anonymous";s.onload=resolve;s.onerror=()=>reject(new Error("3D library unavailable"));document.head.appendChild(s)})}
 function loadThree(){if(window.THREE)return Promise.resolve(window.THREE);if(window.__BGH_THREE_LOADER__)return window.__BGH_THREE_LOADER__;window.__BGH_THREE_LOADER__=loadScript("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js").catch(error=>{window.__BGH_THREE_LOADER__=null;throw error});return window.__BGH_THREE_LOADER__}
 function material(color,roughness=.55,metalness=.04){return new THREE.MeshStandardMaterial({color,roughness,metalness})}
 function makeProduce(){
  const fruitMat=material(0xff8a28,.35),leafMat=material(0x5bbf70,.6),berryMat=material(0xe84d62,.38),goldMat=material(0xf5c65c,.32,.18),boxMat=material(0x3e75ad,.65);
  const orange=new THREE.Mesh(new THREE.SphereGeometry(.48,cfg.segments,cfg.segments),fruitMat);orange.scale.set(1,1,.92);orange.position.set(.85,.2,0);group.add(orange);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.18,7),material(0x477b3b));stem.position.set(.85,.69,0);stem.rotation.z=-.2;group.add(stem);
  const leaf=new THREE.Mesh(new THREE.SphereGeometry(.14,10,8),leafMat);leaf.scale.set(1,.35,2);leaf.position.set(.69,.72,0);leaf.rotation.z=.45;group.add(leaf);
  const apple=new THREE.Mesh(new THREE.SphereGeometry(.42,cfg.segments,cfg.segments),berryMat);apple.position.set(-.25,-.05,.35);apple.scale.set(1,.92,1);group.add(apple);
  const banana=new THREE.Mesh(new THREE.TorusGeometry(.38,.12,9,24,Math.PI*1.35),goldMat);banana.position.set(-.65,.48,-.2);banana.rotation.set(.5,.2,-.7);group.add(banana);
  const crate=new THREE.Mesh(new THREE.BoxGeometry(.82,.52,.62),boxMat);crate.position.set(.15,-.72,-.25);crate.rotation.set(.12,.4,.08);group.add(crate);
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(crate.geometry),new THREE.LineBasicMaterial({color:0x9bdcff,transparent:true,opacity:.8}));edges.position.copy(crate.position);edges.rotation.copy(crate.rotation);group.add(edges);
 }
 function start(){
  if(started||disposed)return;started=true;
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:tier==="high",powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,cfg.dpr));renderer.setSize(layer.clientWidth||hero.clientWidth,layer.clientHeight||hero.clientHeight,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000,0);layer.appendChild(renderer.domElement);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,.1,100);camera.position.set(0,0,6.8);
  group=new THREE.Group();scene.add(group);makeProduce();
  scene.add(new THREE.AmbientLight(0xffffff,.85));
  const key=new THREE.PointLight(0x7dd3fc,2.1,14);key.position.set(2.8,3.2,4);scene.add(key);
  const rim=new THREE.PointLight(0xa78bfa,1.5,12);rim.position.set(-3,-1,2);scene.add(rim);
  const particleGeo=new THREE.BufferGeometry(),positions=new Float32Array(cfg.particles*3);
  for(let i=0;i<cfg.particles;i++){positions[i*3]=(Math.random()-.5)*5;positions[i*3+1]=(Math.random()-.5)*3;positions[i*3+2]=(Math.random()-.5)*2-1}
  particleGeo.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const particles=new THREE.Points(particleGeo,new THREE.PointsMaterial({color:0x9ee8ff,size:tier==="low"?.025:.035,transparent:true,opacity:.65,depthWrite:false}));scene.add(particles);
  clock=new THREE.Clock();
  if(!mobile)loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js").then(()=>loadScript("https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js")).then(()=>{if(window.gsap&&window.ScrollTrigger){gsap.registerPlugin(ScrollTrigger);gsap.to(camera.position,{z:5.8,ease:"none",scrollTrigger:{trigger:hero,start:"top bottom",end:"bottom top",scrub:1}})}}).catch(()=>{});
  const resize=()=>{if(!renderer||disposed)return;const w=Math.max(1,layer.clientWidth),h=Math.max(1,layer.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
  window.addEventListener("resize",resize,{passive:true});resize();
  function draw(now){raf=0;if(disposed||!visible||document.hidden)return;if(now-last<1000/cfg.fps){raf=requestAnimationFrame(draw);return}last=now;const t=clock.getElapsedTime();group.rotation.y+=(targetX-group.rotation.y)*.035;group.rotation.x+=(targetY-group.rotation.x)*.035;group.position.y=Math.sin(t*.65)*.09;group.rotation.z=Math.sin(t*.38)*.035;particles.rotation.y=t*.025;particles.rotation.x=Math.sin(t*.16)*.035;renderer.render(scene,camera);raf=requestAnimationFrame(draw)}
  function resume(){if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(draw)}
  function pause(){if(raf)cancelAnimationFrame(raf);raf=0}
  if(!mobile)window.addEventListener("pointermove",e=>{if(e.pointerType==="touch")return;const r=hero.getBoundingClientRect();targetX=((e.clientX-r.left)/Math.max(1,r.width)-.5)*.55;targetY=((e.clientY-r.top)/Math.max(1,r.height)-.5)*-.28},{passive:true});
  layer.addEventListener("pointerdown",e=>{dragX=e.clientX;dragY=e.clientY;layer.setPointerCapture?.(e.pointerId)},{passive:true});
  layer.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"||!e.buttons)return;targetX=Math.max(-.55,Math.min(.55,targetX+(e.clientX-dragX)*.004));targetY=Math.max(-.3,Math.min(.3,targetY+(e.clientY-dragY)*.003));dragX=e.clientX;dragY=e.clientY},{passive:true});
  document.addEventListener("visibilitychange",()=>document.hidden?pause():resume());
  if("IntersectionObserver"in window){const io=new IntersectionObserver(es=>{visible=es.some(x=>x.isIntersecting);visible?resume():pause()},{threshold:.01});io.observe(hero)}
  const motionButton=document.createElement("button");motionButton.type="button";motionButton.className="bgh-three-motion-button";motionButton.textContent="Enable motion";motionButton.setAttribute("aria-label","Enable device motion for the 3D scene");
  if(mobile&&typeof DeviceOrientationEvent!=="undefined"){
   motionButton.addEventListener("click",async()=>{try{if(typeof DeviceOrientationEvent.requestPermission==="function"){const p=await DeviceOrientationEvent.requestPermission();if(p!=="granted")return}window.addEventListener("deviceorientation",e=>{if(e.gamma==null||e.beta==null)return;targetX=Math.max(-.55,Math.min(.55,(e.gamma/45)*.55));targetY=Math.max(-.3,Math.min(.3,((e.beta-35)/70)*.3))},{passive:true});orientation=true;motionButton.textContent="Motion enabled";motionButton.disabled=true}catch(e){motionButton.textContent="Motion unavailable"}});
   layer.appendChild(motionButton);
  }
  resume();
  window.addEventListener("pagehide",()=>{disposed=true;pause();if(renderer){renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()}scene?.traverse(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose?.()})},{once:true});
 }
 function observe(){if(started||disposed)return;const io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting)){io.disconnect();loadThree().then(start).catch(()=>{layer.remove();})}},{rootMargin:"180px"});io.observe(hero)}
 if("IntersectionObserver"in window)observe();else loadThree().then(start).catch(()=>layer.remove());
})();
