/* BAZAR GHOR — accessible futuristic storefront forms
 * Progressive enhancement only: preserves existing submit handlers and API payloads.
 */
(function(){
  "use strict";
  if(window.__BGH_FORM_EXPERIENCE_V1)return;
  window.__BGH_FORM_EXPERIENCE_V1=true;

  const FORM_SELECTOR=[
    "#loginForm","#registerForm","#profileForm","#supportForm",
    "#checkoutForm","#productReviewForm","form[data-bgh-enhance]"
  ].join(",");
  const FIELD_SELECTOR='input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea';

  function messageFor(field){
    const validity=field.validity;
    if(!validity)return "";
    if(validity.valueMissing)return "এই ঘরটি পূরণ করুন।";
    if(validity.typeMismatch && field.type==="email")return "সঠিক ইমেইল ঠিকানা লিখুন।";
    if(validity.typeMismatch && field.type==="url")return "সঠিক ওয়েব ঠিকানা লিখুন (https:// দিয়ে শুরু করুন)।";
    if(validity.tooShort)return "আরও কিছু অক্ষর লিখুন।";
    if(validity.tooLong)return "লেখাটি নির্ধারিত সীমার চেয়ে বড় হয়েছে।";
    if(validity.patternMismatch)return "নির্দেশনা অনুযায়ী সঠিক তথ্য লিখুন।";
    if(validity.badInput)return "সঠিক তথ্য লিখুন।";
    return field.validationMessage || "তথ্যটি আবার পরীক্ষা করুন।";
  }

  function errorNode(field){
    const id=field.id ? field.id+"-bgh-error" : "";
    let node=id ? document.getElementById(id) : null;
    if(node)return node;
    node=document.createElement("span");
    node.className="bgh-field-error";
    node.setAttribute("role","alert");
    if(id)node.id=id;
    field.insertAdjacentElement("afterend",node);
    if(id){
      const described=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean);
      if(!described.includes(id))described.push(id);
      field.setAttribute("aria-describedby",described.join(" "));
    }
    return node;
  }

  function clearError(field){
    field.removeAttribute("aria-invalid");
    const node=field.id ? document.getElementById(field.id+"-bgh-error") : null;
    if(node)node.textContent="";
  }

  function showError(field){
    const message=messageFor(field);
    if(!message){clearError(field);return}
    field.setAttribute("aria-invalid","true");
    errorNode(field).textContent=message;
  }

  function updateCounter(field){
    const max=Number(field.maxLength);
    if(!Number.isFinite(max)||max<80)return;
    let counter=field.parentElement && field.parentElement.querySelector('[data-bgh-counter-for="'+(field.id||"")+'"]');
    if(!counter){
      counter=document.createElement("span");
      counter.className="bgh-char-counter";
      counter.setAttribute("aria-live","off");
      counter.dataset.bghCounterFor=field.id||"field";
      field.insertAdjacentElement("afterend",counter);
    }
    const used=String(field.value||"").length;
    counter.textContent=used+" / "+max;
    counter.classList.toggle("is-near-limit",used>=max*.9);
  }

  function enhanceForm(form){
    if(!(form instanceof HTMLFormElement)||form.matches("#searchForm")||form.dataset.bghEnhanced==="true")return;
    form.dataset.bghEnhanced="true";
    form.classList.add("bgh-form-enhanced");
    form.querySelectorAll(FIELD_SELECTOR).forEach(field=>{
      if(field.matches('input[type="tel"]')&&!field.hasAttribute("inputmode"))field.setAttribute("inputmode","tel");
      if(field.maxLength>=80)updateCounter(field);
      field.addEventListener("blur",()=>{field.dataset.bghTouched="true";if(!field.validity.valid)showError(field)});
    });
  }

  function scan(root){
    if(!root)return;
    if(root instanceof Element && root.matches(FORM_SELECTOR))enhanceForm(root);
    if(root.querySelectorAll)root.querySelectorAll(FORM_SELECTOR).forEach(enhanceForm);
  }

  document.addEventListener("invalid",event=>{
    const field=event.target;
    if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement))return;
    const form=field.form;
    if(!form||!form.matches(FORM_SELECTOR))return;
    field.dataset.bghTouched="true";
    showError(field);
  },true);

  document.addEventListener("input",event=>{
    const field=event.target;
    if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement))return;
    if(!field.form||!field.form.matches(FORM_SELECTOR))return;
    if(field.maxLength>=80)updateCounter(field);
    if(field.dataset.bghTouched==="true"){
      if(field.validity.valid)clearError(field);
      else showError(field);
    }
  },true);

  document.addEventListener("change",event=>{
    const field=event.target;
    if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement))return;
    if(field.form&&field.form.matches(FORM_SELECTOR)&&field.dataset.bghTouched==="true"){
      if(field.validity.valid)clearError(field);
      else showError(field);
    }
  },true);

  document.addEventListener("reset",event=>{
    const form=event.target;
    if(!(form instanceof HTMLFormElement)||!form.matches(FORM_SELECTOR))return;
    requestAnimationFrame(()=>{
      form.querySelectorAll(FIELD_SELECTOR).forEach(field=>{
        delete field.dataset.bghTouched;
        clearError(field);
        if(field.maxLength>=80)updateCounter(field);
      });
    });
  },true);

  function init(){scan(document);const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node)})));observer.observe(document.documentElement,{childList:true,subtree:true})}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();