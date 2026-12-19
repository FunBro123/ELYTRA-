import { getCurrentWindow } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";

const $ = (id) => document.getElementById(id);
const tabsEl = $("tabs"), address = $("address"), home = $("home"), webviews = $("webviews"), stage = $("stage");
let tabs = [], activeId = null, serial = 0, page = "home";
const read = (key, fallback=[]) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));
let bookmarks = read("elytra.bookmarks"), historyItems = read("elytra.history"), downloads = read("elytra.downloads"), notes = read("elytra.notes", {});
let plugins = read("elytra.plugins", {adblock:true,translator:true,notes:true,screenshot:true});
let theme = localStorage.getItem("elytra.theme") || "dark";
let customThemeData = read("elytra.customTheme", null);
let extensions = read("elytra.extensions", []);
const pluginInfo = [
 ["adblock","Блокировщик рекламы","Фильтрует типовые рекламные блоки, рекламные iframe и всплывающие элементы на открытых страницах.","盾"],
 ["translator","Переводчик страниц","Открывает перевод текущего сайта через Google Переводчик.","文"],
 ["notes","Заметки на сайте","Сохраняет личные заметки отдельно для каждого адреса.","✎"],
 ["screenshot","Снимок страницы","Открывает печать страницы — можно сохранить страницу в PDF средствами системы.","▧"]
];
function normalize(raw) {
 const v=raw.trim(); if(!v)return null;
 try { const u=new URL(v); if(["http:","https:"].includes(u.protocol))return u.href; } catch {}
 if(/^[\w-]+(?:\.[\w-]+)+(?:[/:?#].*)?$/i.test(v))return "https://"+v;
 const engine=localStorage.getItem("elytra.searchEngine")||"https://www.google.com/search?q=";
 return engine+encodeURIComponent(v);
}
function activeTab(){return tabs.find(t=>t.id===activeId);}
function titleFor(url){try{return new URL(url).hostname}catch{return url}}
function addHistory(url,tab=activeTab()){if(tab?.privateMode)return;try{const parsed=new URL(url);if(!["http:","https:"].includes(parsed.protocol))return;}catch{return;}const now=Date.now(),last=historyItems[0];if(last?.url===url&&now-(last.visitedAt||0)<3000)return;historyItems=[{url,title:titleFor(url),visitedAt:now},...historyItems.filter(x=>x.url!==url)].slice(0,500);store("elytra.history",historyItems);renderSaved();}
function renderTabs(){
 tabsEl.innerHTML="";
 for(const tab of tabs){const b=document.createElement("button");b.className="tab"+(tab.id===activeId?" active":"");const s=document.createElement("span");s.textContent=(tab.privateMode?"◉ ":"")+tab.title;const c=document.createElement("span");c.className="close";c.textContent="×";c.onclick=e=>{e.stopPropagation();closeTab(tab.id)};b.append(s,c);b.onclick=()=>selectTab(tab.id);tabsEl.append(b);}
}
async function bounds(){const w=getCurrentWindow(),scale=await w.scaleFactor(),size=await w.innerSize();return{x:18,y:140,width:Math.max(100,size.width/scale-36),height:Math.max(100,size.height/scale-184)};}
async function injectPageTools(tab){
 if(!tab?.view)return;
 const adblock=!!plugins.adblock;
 const matching=extensions.filter(x=>x.enabled&&(!x.match||x.match==="*"||(()=>{try{const host=new URL(tab.url).hostname.toLowerCase();const domain=x.match.trim().toLowerCase().replace(/^\*\./,"").replace(/^\./,"");return !!domain&&(host===domain||host.endsWith("."+domain))}catch{return false}})()));
 const userScripts=matching.map(x=>x.code).join("; ");
 const script=`(()=>{if(!window.__elytraDownloadHook){window.__elytraDownloadHook=true;document.addEventListener("click",e=>{const link=e.target?.closest?.("a[href]");if(!link)return;const href=link.href||"";const path=href.split("?")[0].split("#")[0].toLowerCase();const ext=[".zip",".rar",".7z",".pdf",".apk",".exe",".msi",".dmg",".pkg",".deb",".rpm",".doc",".docx",".xls",".xlsx",".ppt",".pptx",".mp3",".mp4",".png",".jpg",".jpeg",".gif",".webp"];if((link.hasAttribute("download")||ext.some(x=>path.endsWith(x)))&&href.startsWith("http")){e.preventDefault();e.stopImmediatePropagation();location.href="elytra-download://start?url="+encodeURIComponent(href)}},true)}const clean=()=>{const selectors=['[id*="ad-"]','[id^="google_ads"]','[class*="ad-banner"]','[class*="adslot"]','[class*="advertisement"]','[class*="sponsor"]','[class*="promoted"]','[class*="outbrain"]','[class*="taboola"]','iframe[src*="doubleclick"]','iframe[src*="googlesyndication"]','iframe[src*="adservice"]','[aria-label*="Advertisement"]','[aria-label*="Реклама"]','[data-ad]','amp-ad','ins.adsbygoogle'];for(const s of selectors){try{document.querySelectorAll(s).forEach(e=>e.remove())}catch{}}};if(${adblock}){clean();if(!window.__elytraAdObserver)window.__elytraAdObserver=new MutationObserver(clean);if(!window.__elytraAdObserverStarted){window.__elytraAdObserver.observe(document.documentElement,{childList:true,subtree:true});window.__elytraAdObserverStarted=true;}}else if(window.__elytraAdObserver){window.__elytraAdObserver.disconnect();window.__elytraAdObserverStarted=false;}try{(new Function(${JSON.stringify(userScripts)}))()}catch(e){console.error("ELYTRA extension error",e)}})()`;
 try{await tab.view.eval(script)}catch(e){console.debug("ELYTRA page tools",e)}
}
function saveSession(){store("elytra.session",tabs.filter(t=>!t.privateMode&&t.url).map(t=>({url:t.url,title:t.title})).slice(0,12));}
function restoreSession(){const saved=read("elytra.session",[]);if(!Array.isArray(saved))return;for(const item of saved.slice(0,12)){try{const u=new URL(item.url);if(["http:","https:"].includes(u.protocol))tabs.push({id:"elytra-tab-"+(++serial),title:item.title||titleFor(u.href),url:u.href,view:null,privateMode:false});}catch{}}if(tabs.length){activeId=tabs[0].id;renderTabs();void showWebview(activeTab());}}
async function createTab(url=null,privateMode=false){
 const id="elytra-tab-"+(++serial);tabs.push({id,title:url?titleFor(url):privateMode?"Приватная вкладка":"Новая вкладка",url,view:null,privateMode});activeId=id;renderTabs();saveSession();if(url)await showWebview(activeTab());else showPage("home");
}
async function showPage(name){
 page=name;for(const t of tabs)if(t.view)await t.view.hide();
 webviews.style.display="none";home.style.display=name==="home"?"flex":"none";address.value=activeTab()?.url||"";
 if(name!=="home"){home.style.display="none";renderPage(name);}
 if(name==="home")renderSaved();
}
async function showWebview(tab){
 page="web";home.style.display="none";webviews.style.display="block";
 try{const b=await bounds();for(const t of tabs)if(t.id!==tab.id&&t.view)await t.view.hide();
 if(!tab.view){tab.view=new Webview(getCurrentWindow(),tab.id,{url:tab.url,...b,focus:true});tab.view.once("tauri://error",e=>console.error("WebView",e));tab.navigationUnlisten=await tab.view.onNavigation(event=>{const next=event.url;if(!next)return;if(next.startsWith("elytra-download://start?url=")){const target=decodeURIComponent(next.slice("elytra-download://start?url=".length));void downloadFile(target);return false;}if(!/^https?:/i.test(next))return;tab.url=next;tab.title=titleFor(next);if(activeId===tab.id)address.value=next;addHistory(next,tab);saveSession();renderTabs();});tab.pageLoadUnlisten=await tab.view.onPageLoad(event=>{if(event.url&&/^https?:/i.test(event.url)){tab.url=event.url;tab.title=titleFor(event.url);if(activeId===tab.id)address.value=event.url;addHistory(event.url,tab);saveSession();renderTabs();setTimeout(()=>injectPageTools(tab),500);}});}
 else{await tab.view.setBounds(b);await tab.view.show();await tab.view.eval("window.location.href="+JSON.stringify(tab.url));}
 address.value=tab.url||"";setTimeout(()=>injectPageTools(tab),700);
 }catch(e){console.error(e);showPage("home");alert("Не удалось открыть страницу. Проверьте подключение.");}
}
async function selectTab(id){const t=tabs.find(x=>x.id===id);if(!t)return;activeId=id;renderTabs();updateBookmark();if(t.url)await showWebview(t);else await showPage("home");}
async function closeTab(id){const i=tabs.findIndex(x=>x.id===id);if(i<0)return;const [t]=tabs.splice(i,1);try{t.navigationUnlisten?.();t.pageLoadUnlisten?.();}catch(e){console.debug("ELYTRA listener cleanup",e)}if(t.view)await t.view.close();saveSession();if(activeId===id){if(!tabs.length)await createTab();else await selectTab(tabs[Math.max(0,i-1)].id);}renderTabs();}
async function navigate(raw){const url=normalize(raw);if(!url)return;let t=activeTab();if(!t){await createTab(url);addHistory(url);return;}t.url=url;t.title=titleFor(url);addHistory(url,t);saveSession();renderTabs();await showWebview(t);}
function toggleBookmark(){const t=activeTab();if(!t?.url)return;const i=bookmarks.findIndex(x=>x.url===t.url);if(i>=0)bookmarks.splice(i,1);else bookmarks.unshift({url:t.url,title:t.title});store("elytra.bookmarks",bookmarks);updateBookmark();if(page!=="web")renderPage(page);renderSaved();}
function updateBookmark(){const t=activeTab(),b=$("bookmark");if(b)b.textContent=t?.url&&bookmarks.some(x=>x.url===t.url)?"★":"☆";}
function renderSaved(){const el=$("saved-sites");if(!el)return;el.innerHTML="";const list=[...bookmarks,...historyItems.slice(0,6)];if(!list.length){el.textContent="Сохранённые сайты и недавние страницы появятся здесь";return;}list.slice(0,12).forEach(x=>{const b=document.createElement("button");b.className="saved-item";b.textContent=x.title||titleFor(x.url);b.title=x.url;b.onclick=()=>navigate(x.url);el.append(b);});}
function shell(title,desc,content){home.style.display="none";webviews.style.display="none";let el=$("internal-page");if(!el){el=document.createElement("section");el.id="internal-page";el.className="internal-page";stage.append(el);}el.style.display="block";el.innerHTML="";const h=document.createElement("div");h.className="page-head";const t=document.createElement("h2");t.textContent=title;const p=document.createElement("p");p.textContent=desc;h.append(t,p);el.append(h,content);}
function panel(){const d=document.createElement("div");d.className="panel-list";return d;}
function row(title,sub,action,label="Открыть"){const r=document.createElement("div");r.className="data-row";const a=document.createElement("div"),b=document.createElement("strong"),c=document.createElement("small");b.textContent=title;c.textContent=sub;a.append(b,c);const btn=document.createElement("button");btn.textContent=label;btn.onclick=action;r.append(a,btn);return r;}
function renderPage(name){
 const old=$("internal-page");if(old)old.remove();
 const wrap=panel();
 if(name==="bookmarks"){const tools=document.createElement("div");tools.className="download-form";const exportBtn=document.createElement("button");exportBtn.textContent="Экспорт закладок";exportBtn.onclick=()=>{const blob=new Blob([JSON.stringify(bookmarks,null,2)],{type:"application/json"});const u=URL.createObjectURL(blob);const a=document.createElement("a");a.href=u;a.download="elytra-bookmarks.json";a.click();URL.revokeObjectURL(u)};const importInput=document.createElement("input");importInput.type="file";importInput.accept="application/json,.json";importInput.onchange=async()=>{const file=importInput.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data))throw new Error("invalid");const valid=data.filter(x=>{try{const u=new URL(x?.url);return u.protocol==="http:"||u.protocol==="https:"}catch{return false}});bookmarks=[...valid.filter(x=>!bookmarks.some(b=>b.url===x.url)),...bookmarks];store("elytra.bookmarks",bookmarks);renderPage("bookmarks");renderSaved()}catch{alert("Не удалось импортировать файл закладок.")}};tools.append(exportBtn,importInput);wrap.append(tools);bookmarks.forEach(x=>wrap.append(row(x.title||titleFor(x.url),x.url,()=>navigate(x.url),"Перейти"),row("Удалить закладку",x.url,()=>{bookmarks=bookmarks.filter(b=>b.url!==x.url);store("elytra.bookmarks",bookmarks);renderPage("bookmarks");renderSaved()},"Удалить")));}
 if(name==="history"){historyItems.forEach(x=>wrap.append(row(x.title,x.url+" · "+new Date(x.visitedAt).toLocaleString(),()=>navigate(x.url),"Открыть")));const clear=document.createElement("button");clear.className="danger";clear.textContent="Очистить историю";clear.onclick=()=>{historyItems=[];store("elytra.history",historyItems);renderPage("history")};wrap.prepend(clear);}
 if(name==="downloads"){
  const form=document.createElement("form");form.className="download-form";const input=document.createElement("input");input.placeholder="Прямая ссылка на файл (https://…)";const btn=document.createElement("button");btn.textContent="Скачать";form.append(input,btn);form.onsubmit=async e=>{e.preventDefault();await downloadFile(input.value)};wrap.append(form);
  downloads.forEach((x,i)=>wrap.append(row(x.name,x.status+(x.size?" · "+x.size:""),()=>{if(x.url)window.open(x.url,"_blank")},"Источник"),row("Удалить запись",x.url||"",()=>{downloads=downloads.filter((_,n)=>n!==i);store("elytra.downloads",downloads);renderPage("downloads")},"Удалить")));
  const note=document.createElement("p");note.className="muted-note";note.textContent="Здесь отображаются загрузки, запущенные вручную или перехваченные по прямым ссылкам. Сайты, которые создают файлы через JavaScript или Blob, могут требовать отдельного сохранения самим сайтом.";wrap.append(note);
 }
 if(name==="plugins"){
  pluginInfo.forEach(([id,title,desc,icon])=>{const r=document.createElement("div");r.className="plugin-row";const info=document.createElement("div"),h=document.createElement("strong"),p=document.createElement("small");h.textContent=icon+"  "+title;p.textContent=desc;info.append(h,p);const label=document.createElement("label");label.className="switch";const input=document.createElement("input");input.type="checkbox";input.checked=!!plugins[id];input.onchange=()=>{plugins[id]=input.checked;store("elytra.plugins",plugins);if(id==="adblock")injectPageTools(activeTab());};const span=document.createElement("span");label.append(input,span);r.append(info,label);if(id!=="adblock"){const launch=document.createElement("button");launch.textContent="Открыть";launch.onclick=()=>showPage(id==="notes"?"notes":id==="translator"?"translate":"screenshot");r.append(launch);}wrap.append(r);});
 }
 if(name==="extensions"){
  const intro=document.createElement("p");intro.className="muted-note";intro.textContent="Локальные расширения ELYTRA — пользовательские JavaScript-скрипты с ограничением по домену. Добавляйте только код, которому доверяете.";wrap.append(intro);
  const form=document.createElement("div");form.className="extension-editor";
  const nameInput=document.createElement("input");nameInput.placeholder="Название расширения";
  const matchInput=document.createElement("input");matchInput.placeholder="Домен (например: example.com) или *";
  const codeInput=document.createElement("textarea");codeInput.className="notes-area";codeInput.placeholder="// JavaScript, который будет запускаться на подходящих страницах";
  const save=document.createElement("button");save.textContent="Добавить расширение";save.onclick=()=>{const name=nameInput.value.trim(),match=matchInput.value.trim()||"*",code=codeInput.value.trim();if(!name||!code){alert("Укажите название и код расширения.");return;}extensions.unshift({id:crypto.randomUUID(),name,match,code,enabled:true});store("elytra.extensions",extensions);renderPage("extensions")};
  form.append(nameInput,matchInput,codeInput,save);wrap.append(form);
  const importInput=document.createElement("input");importInput.type="file";importInput.accept=".json,application/json";importInput.onchange=async()=>{try{const data=JSON.parse(await importInput.files[0].text());if(!Array.isArray(data))throw new Error();extensions=[...data.filter(x=>x&&typeof x.name==="string"&&typeof x.code==="string"&&typeof x.match==="string").map(x=>({...x,id:x.id||crypto.randomUUID(),enabled:!!x.enabled})),...extensions];store("elytra.extensions",extensions);renderPage("extensions")}catch{alert("Файл расширений имеет неверный формат.")}};wrap.append(importInput);
  const exportBtn=document.createElement("button");exportBtn.textContent="Экспорт расширений";exportBtn.onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(extensions,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="elytra-extensions.json";a.click();URL.revokeObjectURL(u)};wrap.append(exportBtn);
  extensions.forEach(x=>{const r=row(x.name,"Домен: "+x.match,()=>{extensions=extensions.filter(y=>y.id!==x.id);store("elytra.extensions",extensions);renderPage("extensions")},"Удалить");const toggle=document.createElement("input");toggle.type="checkbox";toggle.checked=!!x.enabled;toggle.onchange=()=>{x.enabled=toggle.checked;store("elytra.extensions",extensions);const current=activeTab();if(current?.view)injectPageTools(current)};const edit=document.createElement("button");edit.textContent="Изменить";edit.onclick=()=>{nameInput.value=x.name;matchInput.value=x.match;codeInput.value=x.code;save.textContent="Сохранить изменения";save.onclick=()=>{const name=nameInput.value.trim(),match=matchInput.value.trim()||"*",code=codeInput.value.trim();if(!name||!code){alert("Укажите название и код расширения.");return;}Object.assign(x,{name,match,code});store("elytra.extensions",extensions);const current=activeTab();if(current?.view)injectPageTools(current);renderPage("extensions")};nameInput.focus()};r.prepend(toggle);r.append(edit);wrap.append(r)});
 }
 if(name==="settings"){
  const current=document.createElement("div");current.className="plugin-row";const info=document.createElement("div");const title=document.createElement("strong");title.textContent="Установленная тема";const detail=document.createElement("small");detail.textContent="Активная тема: "+(themeCatalog.find(x=>x.id===theme)?.name||theme);info.append(title,detail);const shop=document.createElement("button");shop.textContent="Открыть магазин тем";shop.onclick=()=>showPage("store");current.append(info,shop);wrap.append(current);
  const search=document.createElement("select");search.innerHTML='<option value="https://www.google.com/search?q=">Google</option><option value="https://www.bing.com/search?q=">Bing</option><option value="https://duckduckgo.com/?q=">DuckDuckGo</option>';search.value=localStorage.getItem("elytra.searchEngine")||"https://www.google.com/search?q=";search.onchange=()=>localStorage.setItem("elytra.searchEngine",search.value);wrap.append(document.createElement("hr"),document.createTextNode("Поисковая система по умолчанию"),search);
  const clearData=document.createElement("button");clearData.className="danger";clearData.textContent="Очистить историю, заметки и список загрузок";clearData.onclick=()=>{if(!confirm("Удалить историю, заметки и записи загрузок? Закладки останутся."))return;historyItems=[];notes={};downloads=[];store("elytra.history",historyItems);store("elytra.notes",notes);store("elytra.downloads",downloads);alert("Локальные данные очищены.");renderPage("settings")};wrap.append(clearData);
 }
 if(name==="store"){
  const refresh=document.createElement("button");refresh.textContent="Обновить каталог";refresh.onclick=async()=>{status.textContent="Обновление…";await loadThemeCatalog();status.textContent=storeStatus;};wrap.append(refresh);
  const intro=document.createElement("p");intro.className="muted-note";intro.textContent="Каталог тем ELYTRA. Выбирайте оформление и устанавливайте его одним нажатием. Пользовательские темы можно установить из JSON, а предложить для публикации — через форму сообщества.";wrap.append(intro);const submitTheme=document.createElement("button");submitTheme.textContent="Предложить тему в каталог";submitTheme.onclick=()=>window.open("https://github.com/FunBro123/ELYTRA-/issues/new?template=theme_submission.yml","_blank");wrap.append(submitTheme);
  const status=document.createElement("p");status.className="store-status";status.textContent=storeStatus;wrap.append(status);
  const importTheme=document.createElement("input");importTheme.type="file";importTheme.accept=".json,application/json";importTheme.title="Установить тему из JSON";importTheme.onchange=async()=>{try{const item=JSON.parse(await importTheme.files[0].text());if(!item||typeof item.id!=="string"||!item.colors||!["background","surface","text","accent"].every(k=>/^#[0-9a-f]{6}$/i.test(item.colors[k]||"")))throw new Error();item.id="custom-"+item.id.toLowerCase().replace(/[^a-z0-9-]/g,"-").slice(0,20);item.name=String(item.name||"Моя тема").slice(0,40);item.description=String(item.description||"Пользовательская тема").slice(0,120);themeCatalog=[...themeCatalog.filter(x=>x.id!==item.id),item];customThemeData=item;store("elytra.customTheme",item);store("elytra.customThemeCatalog",themeCatalog.filter(x=>x.id.startsWith("custom-")));theme=item.id;localStorage.setItem("elytra.theme",theme);applyTheme();renderPage("store")}catch{alert("Тема должна содержать цвета background, surface, text и accent в формате #RRGGBB.")}};wrap.append(importTheme);const grid=document.createElement("div");grid.className="theme-store-grid";wrap.append(grid);
  const renderStore=()=>{grid.innerHTML="";themeCatalog.forEach(item=>{const card=document.createElement("article");card.className="theme-card";const preview=document.createElement("div");preview.className="theme-preview theme-preview-"+item.id;preview.innerHTML='<span></span><i></i><b></b>';const name=document.createElement("h3");name.textContent=item.name;const desc=document.createElement("p");desc.textContent=item.description;const meta=document.createElement("small");meta.textContent=item.priceLabel||"Бесплатно";const install=document.createElement("button");const active=theme===item.id;install.textContent=active?"Установлена":"Установить";install.disabled=active;install.onclick=()=>{theme=item.id;localStorage.setItem("elytra.theme",theme);applyTheme();renderStore()};card.append(preview,name,desc,meta,install);grid.append(card)})};
  const localThemes=read("elytra.customThemeCatalog",[]);if(Array.isArray(localThemes))themeCatalog=[...themeCatalog,...localThemes.filter(x=>x&&x.id&&x.colors)];renderStore();loadThemeCatalog().then(()=>{if(page==="store"){const saved=read("elytra.customThemeCatalog",[]);themeCatalog=[...themeCatalog,...saved.filter(x=>x&&x.id&&x.colors&&!themeCatalog.some(y=>y.id===x.id))];status.textContent=storeStatus;renderStore()}});
 }
  if(name==="notes"){
  const t=activeTab(),key=t?.url||"elytra://home";const label=document.createElement("p");label.textContent="Заметка для: "+key;const area=document.createElement("textarea");area.className="notes-area";area.placeholder="Ваши заметки для этого сайта…";area.value=notes[key]||"";area.oninput=()=>{notes[key]=area.value;store("elytra.notes",notes)};wrap.append(label,area);
 }
 if(name==="translate"){
  const t=activeTab(),p=document.createElement("p");p.textContent=t?.url?"Выберите язык перевода страницы: "+t.url:"Сначала откройте сайт.";wrap.append(p);
  const target=document.createElement("select");target.innerHTML='<option value="ru">Русский</option><option value="en">Английский</option><option value="de">Немецкий</option><option value="fr">Французский</option><option value="es">Испанский</option><option value="zh-CN">Китайский</option><option value="ja">Японский</option>';target.value=localStorage.getItem("elytra.translateTarget")||"ru";target.onchange=()=>localStorage.setItem("elytra.translateTarget",target.value);wrap.append(target);
  const b=document.createElement("button");b.textContent="Открыть перевод";b.disabled=!t?.url;b.onclick=()=>createTab("https://translate.google.com/translate?sl=auto&tl="+encodeURIComponent(target.value)+"&u="+encodeURIComponent(t.url));wrap.append(b);
 }
 if(name==="screenshot"){
  const p=document.createElement("p");p.textContent="Снимок всей прокручиваемой страницы в PNG. Изображения с ограничениями CORS могут не попасть в снимок.";wrap.append(p);
  const png=document.createElement("button");png.textContent="Сделать полноразмерный PNG";png.disabled=!activeTab()?.view;png.onclick=async()=>{try{await activeTab()?.view?.eval("(async()=>{if(!window.html2canvas){await new Promise((resolve,reject)=>{const s=document.createElement(\"script\");s.src=\"https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js\";s.onload=resolve;s.onerror=reject;document.head.append(s)})}const root=document.documentElement;const canvas=await window.html2canvas(root,{useCORS:true,allowTaint:false,scale:1,windowWidth:Math.max(root.scrollWidth,document.body.scrollWidth),windowHeight:Math.max(root.scrollHeight,document.body.scrollHeight),scrollX:0,scrollY:0});const link=document.createElement(\"a\");link.download=\"elytra-full-page.png\";link.href=canvas.toDataURL(\"image/png\");link.click()})()")}catch(e){alert("Не удалось создать PNG: "+String(e))}};wrap.append(png);
  const pdf=document.createElement("button");pdf.textContent="Печать / сохранить в PDF";pdf.disabled=!activeTab()?.view;pdf.onclick=()=>activeTab()?.view?.eval("window.print()");wrap.append(pdf);
 }
 const nav=document.createElement("div");nav.className="page-nav";[["home","Главная"],["store","Магазин тем"],["bookmarks","Закладки"],["history","История"],["downloads","Загрузки"],["plugins","Инструменты"],["extensions","Расширения"],["settings","Темы и настройки"]].forEach(([id,label])=>{const b=document.createElement("button");b.textContent=label;b.className=id===name?"selected":"";b.onclick=()=>showPage(id);nav.append(b)});wrap.prepend(nav);shell(({bookmarks:"Закладки",history:"История",downloads:"Загрузки",plugins:"Инструменты",extensions:"Расширения",settings:"Настройки",store:"Магазин тем",notes:"Заметки",translate:"Переводчик",screenshot:"Снимок страницы"})[name]||"ELYTRA","Управление браузером и инструментами",wrap);updateBookmark();
}
async function downloadFile(raw){
 const url=normalize(raw);if(!url)return;
 const entry={name:titleFor(url).split("/").pop()||"Файл",url,status:"Загрузка…",createdAt:Date.now()};
 downloads.unshift(entry);store("elytra.downloads",downloads);renderPage("downloads");
 try{const result=await invoke("download_file",{url});entry.name=result.filename;entry.status="Загрузка завершена";entry.size=(result.bytes/1024/1024).toFixed(2)+" МБ";entry.path=result.path;}
 catch(e){entry.status="Ошибка загрузки: "+String(e);entry.error=String(e);}
 store("elytra.downloads",downloads);renderPage("downloads");
}
let themeCatalog=[
 {id:"dark",name:"ELYTRA Dark",description:"Фирменная тёмная тема с фиолетово-голубыми акцентами.",priceLabel:"Бесплатно"},
 {id:"midnight",name:"Midnight Blue",description:"Глубокие синие оттенки для ночной работы.",priceLabel:"Бесплатно"},
 {id:"light",name:"Cloud Light",description:"Светлое минималистичное оформление.",priceLabel:"Бесплатно"},
 {id:"forest",name:"Forest",description:"Спокойные зелёные оттенки.",priceLabel:"Бесплатно"},
 {id:"sunset",name:"Sunset",description:"Тёплая палитра закатных цветов.",priceLabel:"Бесплатно"},
 {id:"amoled",name:"AMOLED",description:"Чёрный интерфейс для OLED-экранов.",priceLabel:"Бесплатно"}
];
let storeStatus="Каталог тем загружен.";
async function loadThemeCatalog(){try{const response=await fetch("https://raw.githubusercontent.com/FunBro123/ELYTRA-/main/themes/store.json",{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);const data=await response.json();if(!Array.isArray(data)||!data.length)throw new Error("Некорректный каталог");const valid=data.filter(x=>x&&typeof x.id==="string"&&/^[a-z0-9-]{2,32}$/i.test(x.id)&&typeof x.name==="string"&&typeof x.description==="string"&&(!x.colors||["background","surface","text","accent"].every(k=>!x.colors[k]||/^#[0-9a-f]{6}$/i.test(x.colors[k]))));if(valid.length)themeCatalog=valid;storeStatus="Каталог обновлён из интернета."; }catch(e){storeStatus="Нет подключения к каталогу. Показаны встроенные темы.";}}
function applyTheme(){document.documentElement.dataset.theme=theme;const item=themeCatalog.find(x=>x.id===theme)||customThemeData;let style=document.getElementById("elytra-custom-theme");if(!style){style=document.createElement("style");style.id="elytra-custom-theme";document.head.append(style)}const colors=item?.colors;if(colors){style.textContent=":root{--elytra-bg:"+colors.background+";--elytra-surface:"+colors.surface+";--elytra-text:"+colors.text+";--elytra-accent:"+colors.accent+"}body{background:var(--elytra-bg)!important;color:var(--elytra-text)!important}#stage,.internal-page{background:var(--elytra-bg)!important;color:var(--elytra-text)!important}.data-row,.plugin-row,.theme-card,.tab,#address-form,.search{background:var(--elytra-surface)!important;color:var(--elytra-text)!important}.go,.search button,.theme-card button{background:var(--elytra-accent)!important;color:white!important}"}else style.textContent="";}
$("address-form").onsubmit=e=>{e.preventDefault();navigate(address.value)};$("home-form").onsubmit=e=>{e.preventDefault();navigate($("home-search").value)};
$("new-tab").onclick=()=>createTab();$("bookmark").onclick=toggleBookmark;
$("back").onclick=()=>activeTab()?.view?.eval("history.back()");$("forward").onclick=()=>activeTab()?.view?.eval("history.forward()");$("reload").onclick=()=>activeTab()?.view?.reload();
$("show-history").onclick=()=>showPage("history");$("clear-history").onclick=()=>{historyItems=[];store("elytra.history",historyItems);renderSaved()};
document.querySelectorAll("[data-url]").forEach(b=>b.onclick=()=>navigate(b.dataset.url));
$("menu-toggle").onclick=()=> $("side-menu").classList.toggle("open");
document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{showPage(b.dataset.page);$("side-menu").classList.remove("open")});
window.addEventListener("resize",async()=>{const t=activeTab();if(t?.view)await t.view.setBounds(await bounds())});
applyTheme();restoreSession();if(!tabs.length)void createTab();renderSaved();
window.addEventListener("keydown",e=>{if(!(e.ctrlKey||e.metaKey))return;const key=e.key.toLowerCase();if(key==="l"){e.preventDefault();address.focus();address.select()}else if(key==="t"&&!e.shiftKey){e.preventDefault();createTab()}else if(key==="p"&&e.shiftKey){e.preventDefault();createTab(null,true)}else if(key==="t"&&e.shiftKey){e.preventDefault();createTab(null,true)}else if(key==="w"){e.preventDefault();if(activeId)closeTab(activeId)}else if(key==="r"){e.preventDefault();activeTab()?.view?.reload()}else if(key==="delete"&&e.shiftKey){e.preventDefault();historyItems=[];store("elytra.history",historyItems);renderSaved()}});