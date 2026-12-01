"use strict";
(function(){
 const grid=document.getElementById("homeCategoryGrid");if(!grid)return;
 const normalize=value=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase();
 function iconFor(name){const v=normalize(name);
  if(/food|grocery|খাবার|মুদি|চাল|ডাল|মসলা|মধু|তেল|আটা|flour|rice|spice/.test(v))return"🛒";
  if(/cloth|fashion|dress|shirt|পোশাক|কাপড়|কাপড়|জামা|শাড়ি|শাড়ি|জুতা/.test(v))return"👕";
  if(/light|lamp|electric|lighting|লাইট|বাতি|ইলেকট্রিক/.test(v))return"💡";
  if(/beauty|care|skin|cosmetic|সৌন্দর্য|প্রসাধন/.test(v))return"🧴";
  if(/book|stationery|বই|খাতা|কলম/.test(v))return"📚";
  if(/home|kitchen|ঘর|রান্না|কিচেন/.test(v))return"🏠";
  if(/mobile|phone|computer|gadget|electronic|মোবাইল|কম্পিউটার|ইলেকট্রনিক/.test(v))return"📱";
  return"🗂️";
 }
 function card(item){
  const a=document.createElement("a");a.className="home-category-card";a.href="/pages/category-products.html?category="+encodeURIComponent(item.name);
  const icon=document.createElement("span");icon.className="home-category-icon";icon.setAttribute("aria-hidden","true");icon.textContent=iconFor(item.name);
  const copy=document.createElement("span");copy.className="home-category-copy";
  const title=document.createElement("strong");title.textContent=item.name;
  const count=document.createElement("small");count.textContent=item.count+"টি পণ্য";
  const arrow=document.createElement("span");arrow.className="home-category-arrow";arrow.setAttribute("aria-hidden","true");arrow.textContent="›";
  copy.append(title,count);a.append(icon,copy,arrow);return a;
 }
 async function load(){try{
  const response=await fetch("/api/products",{credentials:"same-origin",cache:"no-store"});
  const data=await response.json().catch(()=>({}));if(!response.ok||data.success===false)throw new Error("Category API unavailable");
  const map=new Map();(Array.isArray(data.products)?data.products:[]).forEach(p=>{
   const name=String(p.category||"").trim()||"অন্যান্য",key=normalize(name);
   if(!map.has(key))map.set(key,{name,count:0});map.get(key).count++;
  });
  const items=[...map.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"bn")).slice(0,8);
  grid.replaceChildren();if(!items.length){const p=document.createElement("p");p.textContent="পণ্য যোগ হলে এখানে ক্যাটাগরিগুলো দেখা যাবে।";grid.appendChild(p);return;}
  items.forEach(item=>grid.appendChild(card(item)));
 }catch(e){grid.replaceChildren();const a=document.createElement("a");a.href="/pages/store-categories.html";a.className="home-category-all";a.textContent="সব ক্যাটাগরি দেখুন";grid.appendChild(a);}}
 load();
})();