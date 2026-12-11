/* BAZAR GHOR — immersive 3D product storytelling.
   Visual-only demo models; no cart, order, payment, account or API interception. */
(function(){
  "use strict";
  if(window.__BGH_IMMERSIVE_SHOWROOM_V1)return;
  window.__BGH_IMMERSIVE_SHOWROOM_V1=true;

  const hero=document.getElementById("marketHeroCarousel");
  if(!hero||document.getElementById("bghImmersiveExperience"))return;
  const reduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const mobile=!!(window.matchMedia&&window.matchMedia("(max-width:760px), (hover:none) and (pointer:coarse)").matches);
  // The showcase is decorative only; do not create/download a Three.js scene on phones.
  if(mobile)return;
  const section=document.createElement("section");
  section.id="bghImmersiveExperience";
  section.className="bgh-immersive-showcase";
  section.setAttribute("aria-labelledby","bghImmersiveTitle");
  section.innerHTML=`
    <div class="bgh-immersive-shell">
      <div class="bgh-immersive-topline">
        <span>BAZAR GHOR / IMMERSIVE PRODUCT STORY</span>
        <span class="bgh-immersive-live"><i aria-hidden="true"></i> INTERACTIVE DEMO</span>
      </div>
      <div class="bgh-immersive-layout">
        <div class="bgh-immersive-copy">
          <p class="bgh-immersive-kicker">A new way to explore products</p>
          <h2 class="bgh-immersive-title" id="bghImmersiveTitle">পছন্দের পণ্য,<br><em>নতুন মাত্রায়।</em></h2>
          <p class="bgh-immersive-description">শুধু দেখুন না—পণ্যের চারপাশে ঘুরে দেখুন। একটি ইন্টার‌্যাক্টিভ 3D ডেমো, যেখানে আপনার মাউস বা আঙুলের নড়াচড়ায় পণ্যের দৃশ্য বদলে যায়।</p>
          <div class="bgh-immersive-model-list" role="group" aria-label="ডেমো পণ্য নির্বাচন">
            <button class="bgh-immersive-model-button" type="button" data-bgh-model="phone" aria-pressed="true"><span>01</span> স্মার্টফোন</button>
            <button class="bgh-immersive-model-button" type="button" data-bgh-model="headphones" aria-pressed="false"><span>02</span> হেডফোন</button>
            <button class="bgh-immersive-model-button" type="button" data-bgh-model="watch" aria-pressed="false"><span>03</span> স্মার্টওয়াচ</button>
            <button class="bgh-immersive-model-button" type="button" data-bgh-model="sneaker" aria-pressed="false"><span>04</span> স্নিকার্স</button>
          </div>
          <div class="bgh-immersive-actions">
            <a class="bgh-immersive-shop-link" href="#products">আসল পণ্য দেখুন <span aria-hidden="true">↗</span></a>
            <span class="bgh-immersive-note">ডেমো মডেল • কেনাকাটা বা অর্ডার নয়</span>
          </div>
        </div>
        <div class="bgh-immersive-stage-wrap">
          <div class="bgh-immersive-stage" data-bgh-immersive-stage aria-label="ইন্টার‌্যাক্টিভ 3D পণ্য ডেমো">
            <div class="bgh-immersive-orbit" aria-hidden="true"></div>
            <div class="bgh-immersive-orbit bgh-immersive-orbit--two" aria-hidden="true"></div>
            <div class="bgh-immersive-platform" aria-hidden="true"></div>
            <div class="bgh-immersive-fallback" aria-hidden="true"><div class="bgh-immersive-fallback-object"></div></div>
            <canvas class="bgh-immersive-canvas" aria-hidden="true"></canvas>
            <span class="bgh-immersive-corner bgh-immersive-corner--top">LIVE 3D OBJECT</span>
            <span class="bgh-immersive-data-chip" data-bgh-model-chip>01 / SMARTPHONE</span>
            <span class="bgh-immersive-corner bgh-immersive-corner--bottom">BAZAR GHOR STUDIO</span>
            <span class="bgh-immersive-stage-hint">DRAG • MOVE • EXPLORE</span>
          </div>
          <div class="bgh-immersive-model-caption">
            <div><strong data-bgh-model-title>Signature Smartphone</strong><small data-bgh-model-subtitle>SMART DEVICE / CONCEPT MODEL</small></div>
            <span class="bgh-immersive-model-index" data-bgh-model-index>01 — 04</span>
          </div>
        </div>
      </div>
      <div class="bgh-immersive-footer">
        <span><strong>MADE TO BE EXPLORED</strong> · REAL-TIME 3D PRODUCT VISUALS</span>
        <span class="bgh-immersive-scroll">CONTINUE TO SHOP <i aria-hidden="true"></i></span>
      </div>
    </div>`;
  hero.insertAdjacentElement("afterend",section);

  const models={
    phone:{index:"01",chip:"01 / SMARTPHONE",title:"Signature Smartphone",subtitle:"SMART DEVICE / CONCEPT MODEL"},
    headphones:{index:"02",chip:"02 / AUDIO",title:"Studio Wireless Headphones",subtitle:"IMMERSIVE AUDIO / CONCEPT MODEL"},
    watch:{index:"03",chip:"03 / SMARTWATCH",title:"Connected Smartwatch",subtitle:"EVERYDAY TECH / CONCEPT MODEL"},
    sneaker:{index:"04",chip:"04 / SNEAKERS",title:"Motion Street Sneakers",subtitle:"LIFESTYLE / CONCEPT MODEL"}
  };
  let selected="phone",renderer=null,scene=null,camera=null,raf=0,visible=false,disposed=false;
  let activeGroup=null,modelGroups={},platform=null,particles=null,clock=null,lastFrame=0;
  let targetX=0,targetY=0,scrollFactor=0,quality=mobile?"low":"high",resizeObserver=null;
  const stage=section.querySelector("[data-bgh-immersive-stage]");
  const canvas=section.querySelector("canvas");
  const title=section.querySelector("[data-bgh-model-title]");
  const subtitle=section.querySelector("[data-bgh-model-subtitle]");
  const chip=section.querySelector("[data-bgh-model-chip]");
  const index=section.querySelector("[data-bgh-model-index]");
  const fallback=section.querySelector(".bgh-immersive-fallback");

  function setModel(name){
    if(!models[name])return;
    selected=name;
    if(fallback)fallback.dataset.model=name;
    section.querySelectorAll("[data-bgh-model]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.bghModel===name)));
    title.textContent=models[name].title;
    subtitle.textContent=models[name].subtitle;
    chip.textContent=models[name].chip;
    index.textContent=models[name].index+" — 04";
    Object.keys(modelGroups).forEach(key=>{modelGroups[key].visible=key===name});
    activeGroup=modelGroups[name]||null;
    if(activeGroup){activeGroup.rotation.set(.02,-.3,.02);activeGroup.position.set(0,.12,0)}
  }
  section.querySelectorAll("[data-bgh-model]").forEach(button=>button.addEventListener("click",()=>setModel(button.dataset.bghModel)));

  function loadThree(){
    if(window.THREE)return Promise.resolve(window.THREE);
    if(window.__BGH_THREE_LOADER__)return window.__BGH_THREE_LOADER__;
    window.__BGH_THREE_LOADER__=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
      script.async=true;script.crossOrigin="anonymous";
      script.onload=()=>window.THREE?resolve(window.THREE):reject(new Error("Three.js did not initialize"));
      script.onerror=()=>reject(new Error("Three.js unavailable"));
      document.head.appendChild(script);
    }).catch(error=>{window.__BGH_THREE_LOADER__=null;throw error});
    return window.__BGH_THREE_LOADER__;
  }
  function mat(color,roughness=.42,metalness=.22){
    return new THREE.MeshStandardMaterial({color,roughness,metalness});
  }
  function addBox(parent,w,h,d,material,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function addCylinder(parent,radius,depth,material,x,y,z,segments=32){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,depth,segments),material);
    mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function makePhone(){
    const g=new THREE.Group();
    const frame=mat(0x9baec8,.28,.82),glass=mat(0x101d35,.16,.45),screen=mat(0x285b9d,.2,.3),accent=mat(0xff9858,.3,.42),lens=mat(0x07101e,.12,.65);
    addBox(g,1.1,1.98,.13,frame);
    addBox(g,1.035,1.91,.035,glass,0,0,.083);
    addBox(g,.96,1.66,.012,screen,0,-.015,.107);
    addBox(g,.32,.035,.014,glass,0,.83,.118);
    addBox(g,.18,.012,.014,accent,0,-.76,.119);
    addBox(g,.018,.25,.035,frame,.565,.35,0);
    addBox(g,.018,.17,.035,frame,.565,.05,0);
    addCylinder(g,.055,.025,lens,-.35,.78,.119,24);
    addCylinder(g,.055,.025,lens,-.2,.78,.119,24);
    addCylinder(g,.04,.025,accent,-.05,.78,.119,24);
    const glow=addBox(g,.53,.76,.008,mat(0x6aaeff,.3,.1),0,.04,.117);
    glow.material.transparent=true;glow.material.opacity=.36;
    g.scale.setScalar(1.02);return g;
  }
  function makeHeadphones(){
    const g=new THREE.Group();
    const band=mat(0x17243c,.24,.65),outer=mat(0x263f66,.3,.62),cushion=mat(0x101827,.8,.05),metal=mat(0xff9b5d,.24,.65),glow=mat(0x70c5ff,.2,.5);
    const arc=new THREE.Mesh(new THREE.TorusGeometry(.67,.095,14,64,Math.PI),band);
    arc.position.y=.1;g.add(arc);
    const left=new THREE.Group(),right=new THREE.Group();
    [-.68,.68].forEach((x,i)=>{
      const cup=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.23,36),outer);
      cup.rotation.z=Math.PI/2;cup.position.set(x,-.22,0);g.add(cup);
      const pad=new THREE.Mesh(new THREE.CylinderGeometry(.235,.235,.25,36),cushion);
      pad.rotation.z=Math.PI/2;pad.position.set(x+(i===0?-.13:.13),-.22,0);g.add(pad);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.245,.025,8,36),metal);
      ring.position.set(x+(i===0?-.27:.27),-.22,0);ring.rotation.y=Math.PI/2;g.add(ring);
      const detail=new THREE.Mesh(new THREE.CircleGeometry(.13,32),glow);
      detail.position.set(x+(i===0?-.265:.265),-.22,0);detail.rotation.y=i===0?-Math.PI/2:Math.PI/2;g.add(detail);
    });
    addBox(g,.1,.3,.08,band,0,-.08,0);
    return g;
  }
  function makeWatch(){
    const g=new THREE.Group();
    const strap=mat(0x243d61,.42,.25),caseMat=mat(0xc3d4ec,.2,.72),face=mat(0x101c31,.18,.38),glow=mat(0x50b8ef,.22,.35),orange=mat(0xff9a57,.3,.5);
    addBox(g,.48,.65,.16,strap,0,.69,0);
    addBox(g,.48,.65,.16,strap,0,-.69,0);
    addBox(g,.98,1.0,.25,caseMat);
    addBox(g,.83,.85,.035,face,0,0,.148);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(.45,.035,10,48),orange);
    rim.position.z=.175;g.add(rim);
    const screenGlow=addBox(g,.52,.14,.008,glow,0,.22,.17);
    screenGlow.material.transparent=true;screenGlow.material.opacity=.65;
    addBox(g,.02,.38,.012,orange,.1,-.03,.18);
    addBox(g,.24,.018,.012,glow,.1,-.03,.18).rotation.z=.55;
    const button=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.11,20),orange);
    button.rotation.z=Math.PI/2;button.position.set(.54,.2,0);g.add(button);
    return g;
  }
  function makeSneaker(){
    const g=new THREE.Group();
    const upper=mat(0xe6edf6,.56,.05),soleMat=mat(0x9ec8f3,.36,.18),trim=mat(0xff9251,.32,.4),dark=mat(0x263957,.65,.1);
    const shape=new THREE.Shape();
    shape.moveTo(-.98,-.17);shape.lineTo(-.86,.03);shape.lineTo(-.5,.12);shape.lineTo(-.1,.35);shape.lineTo(.35,.34);shape.lineTo(.72,.18);shape.lineTo(.95,-.02);shape.lineTo(.96,-.19);shape.lineTo(.72,-.28);shape.lineTo(-.82,-.28);shape.closePath();
    const body=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.48,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.055,bevelThickness:.06,curveSegments:12}),upper);
    body.position.z=-.24;g.add(body);
    const sole=addBox(g,1.95,.16,.57,soleMat,0,-.29,0);
    sole.material=soleMat;
    const stripe=addBox(g,.68,.09,.025,trim,-.13,-.055,.255);stripe.rotation.z=-.27;
    for(let i=0;i<4;i++){
      const lace=addBox(g,.36,.027,.022,dark,-.12+i*.055,.08+i*.045,.27);
      lace.rotation.z=.22;
    }
    const heel=addBox(g,.24,.24,.04,trim,-.75,-.02,.255);
    heel.rotation.z=-.18;
    g.rotation.x=-.08;g.scale.setScalar(.94);return g;
  }
  function createScene(){
    if(reduced||disposed||renderer)return;
    const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
    const low=mobile||Number(navigator.deviceMemory||4)<=2||Number(navigator.hardwareConcurrency||4)<=4;
    quality=low?"low":"high";
    renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:!low,powerPreference:"low-power"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,low?1:1.35));
    renderer.setSize(width,height,false);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.06;
    scene=new THREE.Scene();
    camera=new THREE.PerspectiveCamera(33,width/height,.1,60);
    camera.position.set(0,.12,6.2);
    scene.add(new THREE.HemisphereLight(0xc4ddff,0x17233c,1.65));
    const key=new THREE.DirectionalLight(0xffffff,2.1);key.position.set(3,4,5);scene.add(key);
    const rim=new THREE.PointLight(0x459dff,34,12);rim.position.set(-3,1.4,2.4);scene.add(rim);
    const warm=new THREE.PointLight(0xff8d51,24,10);warm.position.set(2,-1,2);scene.add(warm);
    const objectRoot=new THREE.Group();scene.add(objectRoot);
    modelGroups.phone=makePhone();modelGroups.headphones=makeHeadphones();modelGroups.watch=makeWatch();modelGroups.sneaker=makeSneaker();
    Object.keys(modelGroups).forEach(name=>{modelGroups[name].visible=name===selected;objectRoot.add(modelGroups[name])});
    activeGroup=modelGroups[selected];
    platform=new THREE.Group();
    const disc=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.38,.12,72),mat(0x192c49,.32,.55));
    disc.position.y=-1.16;platform.add(disc);
    const edge=new THREE.Mesh(new THREE.TorusGeometry(1.24,.025,8,80),mat(0x73baff,.24,.8));
    edge.rotation.x=Math.PI/2;edge.position.y=-1.08;platform.add(edge);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(1.48,.008,6,100),mat(0xff9959,.35,.55));
    ring.rotation.x=Math.PI/2;ring.position.y=-1.12;platform.add(ring);scene.add(platform);
    const count=low?16:42,positions=new Float32Array(count*3);
    for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*5;positions[i*3+1]=(Math.random()-.5)*3.4;positions[i*3+2]=(Math.random()-.5)*2}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(positions,3));
    particles=new THREE.Points(geo,new THREE.PointsMaterial({color:0x9fcfff,size:low?.025:.033,transparent:true,opacity:.55,depthWrite:false}));
    scene.add(particles);
    clock=new THREE.Clock();
    section.classList.add("bgh-immersive-ready");
    resize();
  }
  function resize(){
    if(!renderer||!camera)return;
    const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  function render(now){
    raf=0;
    if(disposed||!visible||document.hidden||!renderer)return;
    const fps=quality==="low"?26:42;
    if(now-lastFrame<1000/fps){raf=requestAnimationFrame(render);return}
    lastFrame=now;
    const t=clock.getElapsedTime();
    if(activeGroup){
      activeGroup.rotation.y+=(targetX+Math.sin(t*.26)*.12-activeGroup.rotation.y)*.035;
      activeGroup.rotation.x+=(targetY+Math.sin(t*.38)*.025-activeGroup.rotation.x)*.035;
      activeGroup.position.y=.12+Math.sin(t*.9)*.11-scrollFactor*.08;
    }
    platform.rotation.y=Math.sin(t*.18)*.08;
    if(particles)particles.rotation.y=t*.018;
    camera.position.z=6.2+scrollFactor*.32;
    camera.lookAt(0,-.06,0);
    renderer.render(scene,camera);
    raf=requestAnimationFrame(render);
  }
  function resume(){if(!raf&&visible&&!document.hidden&&renderer)raf=requestAnimationFrame(render)}
  function pause(){if(raf)cancelAnimationFrame(raf);raf=0}
  function onPointerMove(event){
    if(event.pointerType==="touch")return;
    const r=stage.getBoundingClientRect();
    targetX=Math.max(-.58,Math.min(.58,((event.clientX-r.left)/Math.max(1,r.width)-.5)*1.05));
    targetY=Math.max(-.34,Math.min(.34,(.5-(event.clientY-r.top)/Math.max(1,r.height))*.55));
  }
  let drag={x:0,y:0,on:false};
  stage.addEventListener("pointerdown",event=>{drag={x:event.clientX,y:event.clientY,on:true};stage.setPointerCapture?.(event.pointerId)},{passive:true});
  stage.addEventListener("pointermove",event=>{
    if(event.pointerType==="touch"&&drag.on){
      targetX=Math.max(-.65,Math.min(.65,targetX+(event.clientX-drag.x)*.006));
      targetY=Math.max(-.4,Math.min(.4,targetY+(event.clientY-drag.y)*.004));
      drag.x=event.clientX;drag.y=event.clientY;
    }else if(event.pointerType!=="touch")onPointerMove(event);
  },{passive:true});
  stage.addEventListener("pointerup",()=>{drag.on=false},{passive:true});
  stage.addEventListener("pointercancel",()=>{drag.on=false},{passive:true});
  stage.addEventListener("pointerleave",()=>{if(!mobile){targetX=0;targetY=0}},{passive:true});

  function updateScroll(){
    const r=section.getBoundingClientRect(),h=Math.max(1,section.offsetHeight+innerHeight);
    scrollFactor=Math.max(0,Math.min(1,(innerHeight-r.top)/h));
  }
  let scrollScheduled=false;
  window.addEventListener("scroll",()=>{if(scrollScheduled)return;scrollScheduled=true;requestAnimationFrame(()=>{updateScroll();scrollScheduled=false})},{passive:true});
  window.addEventListener("resize",()=>{resize();updateScroll()},{passive:true});
  document.addEventListener("visibilitychange",()=>document.hidden?pause():resume());
  if("IntersectionObserver"in window){
    const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting){section.classList.add("bgh-immersive-visible");reveal.disconnect()}
    }),{threshold:.08});
    reveal.observe(section);
    const sceneObserver=new IntersectionObserver(entries=>{
      visible=entries.some(entry=>entry.isIntersecting);
      if(visible){updateScroll();resume()}else pause();
    },{rootMargin:"100px",threshold:.01});
    sceneObserver.observe(stage);
  }else visible=true;

  function boot(){
    if(reduced){section.classList.add("bgh-immersive-visible");return}
    loadThree().then(()=>{
      if(disposed)return;
      createScene();
      if("ResizeObserver"in window){resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage)}
      updateScroll();resume();
    }).catch(()=>{
      section.classList.add("bgh-immersive-fallback-only");
    });
  }
  if("IntersectionObserver"in window){
    const loader=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){loader.disconnect();boot()}
    },{rootMargin:"220px"});
    loader.observe(stage);
  }else boot();

  setModel("phone");
  window.addEventListener("pagehide",()=>{
    disposed=true;pause();resizeObserver?.disconnect();
    if(renderer){renderer.dispose();renderer.forceContextLoss()}
    if(scene)scene.traverse(object=>{
      object.geometry?.dispose?.();
      if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());
      else object.material?.dispose?.();
    });
  },{once:true});
})();