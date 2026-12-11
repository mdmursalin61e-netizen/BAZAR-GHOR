"use strict";
(function(){
  if(document.getElementById("bghDynamicFooterContact"))return;
  const footer=document.querySelector("footer");
  if(!footer)return;
  function normalizePhone(value){
    let digits=String(value||"").replace(/\D/g,"");
    if(digits.startsWith("00"))digits=digits.slice(2);
    if(digits.startsWith("0"))digits="88"+digits;
    else if(digits&&!digits.startsWith("880"))digits="880"+digits;
    return digits.length>=10&&digits.length<=15?digits:"";
  }
  function safeHttps(value){
    try{const url=new URL(String(value||""));return url.protocol==="https:"?url.href:"";}catch(error){return "";}
  }
  function addLink(parent,label,value,href){
    if(!value||!href)return;
    const link=document.createElement("a");
    link.className="bgh-footer-contact-link";
    link.href=href;
    link.textContent=label+": "+value;
    if(href.startsWith("https://")){link.target="_blank";link.rel="noopener noreferrer";}
    parent.append(link);
  }
  fetch("/api/settings/public",{credentials:"same-origin",cache:"no-store"})
    .then(response=>{if(!response.ok)throw new Error("Settings unavailable");return response.json();})
    .then(data=>{
      const settings=data&&data.settings||{};
      const section=document.createElement("section");
      section.id="bghDynamicFooterContact";
      section.className="bgh-dynamic-footer-contact";
      const heading=document.createElement("h3");heading.textContent="যোগাযোগ";
      const links=document.createElement("div");links.className="bgh-footer-contact-links";
      const phone=normalizePhone(settings.whatsapp_number);
      if(phone){addLink(links,"WhatsApp",String(settings.whatsapp_number).trim(),"https://wa.me/"+phone);addLink(links,"ফোন",String(settings.whatsapp_number).trim(),"tel:+"+phone);}
      const email=String(settings.contact_email||"").trim();
      if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))addLink(links,"ইমেইল",email,"mailto:"+email);
      const facebook=safeHttps(settings.facebook_url);
      if(facebook)addLink(links,"Facebook পেজ","খুলুন",facebook);
      if(!links.childElementCount){addLink(links,"সাপোর্ট","সাপোর্ট সেন্টার খুলুন","/pages/customer-support.html");}
      section.append(heading,links);
      const address=String(settings.business_address||"").trim();
      const hours=String(settings.business_hours||"").trim();
      if(address||hours){
        const details=document.createElement("p");details.className="bgh-footer-contact-details";
        details.textContent=[address,hours].filter(Boolean).join(" · ");
        section.append(details);
      }
      footer.prepend(section);
    })
    .catch(()=>{});
})();