import { getCurrentWindow } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";
const $=id=>document.getElementById(id), tabsEl=$("tabs"), address=$("address"), home=$("home"), webviews=$("webviews");
let tabs=[],activeId=null,serial=0;
function normalize(input){const v=input.trim();if(!v)return null;if(/^https?:\\/\\//i.test(v))return v;if(/^[\\w-]+(\\.[\\w-]+)+([/:?#].*)?$/i.test(v))return "https://"+v;return "https://www.google.com/search?q="+encodeURIComponent(v)}
function activeTab(){return tabs.find(t=>t.id===activeId)}
function renderTabs(){tabsEl.innerHTML="";for(const tab of tabs){const b=document.createElement("button");b.className="tab"+(tab.id===activeId?" active":"");const label=document.createElement("span");label.textContent=tab.title;const close=document.createElement("span");close.className="close";close.textContent="×";close.onclick=async e=>{e.stopPropagation();await closeTab(tab.id)};b.append(label,close);b.onclick=()=>selectTab(tab.id);tabsEl.append(b)}}
async function createTab(url=null){const id="elytra-tab-"+(++serial),tab={id,title:url?new URL(url).hostname:"Новая вкладка",url,view:null};tabs.push(tab);activeId=id;renderTabs();if(url)await showWebview(tab);else await showHome()}
async function showHome(){for(const t of tabs)if(t.view)await t.view.hide();webviews.style.display="none";home.style.display="flex";address.value=""}
async function bounds(){const w=getCurrentWindow(),scale=await w.scaleFactor(),size=await w.innerSize();return{x:18,y:140,width:Math.max(100,size.width/scale-36),height:Math.max(100,size.height/scale-184)}}
async function showWebview(tab){home.style.display="none";webviews.style.display="block";try{const b=await bounds();for(const t of tabs)if(t.id!==tab.id&&t.view)await t.view.hide();if(!tab.view){tab.view=new Webview(getCurrentWindow(),tab.id,{url:tab.url,...b,focus:true});tab.view.once("tauri://error",e=>console.error("ELYTRA webview error",e))}else{await tab.view.setBounds(b);await tab.view.show()}address.value=tab.url||""}catch(e){console.error(e);home.style.display="flex";webviews.style.display="none";alert("Не удалось создать вкладку WebView. Проверьте разрешения и журнал приложения.")}}
async function selectTab(id){const t=tabs.find(x=>x.id===id);if(!t)return;activeId=id;renderTabs();if(t.url)await showWebview(t);else await showHome()}
async function closeTab(id){const i=tabs.findIndex(t=>t.id===id);if(i<0)return;const [t]=tabs.splice(i,1);if(t.view)await t.view.close();if(activeId===id){if(!tabs.length)// ELYTRA app startup
await createTab();else await selectTab(tabs[Math.max(0,i-1)].id)}renderTabs()}
async function navigate(raw){const url=normalize(raw);if(!url)return;let t=activeTab();if(!t){await createTab(url);return}t.url=url;t.title=new URL(url).hostname;renderTabs();await showWebview(t)}
$("address-form").onsubmit=async e=>{e.preventDefault();await navigate(address.value)};
$("home-form").onsubmit=async e=>{e.preventDefault();await navigate($("home-search").value)};
$("new-tab").onclick=()=>createTab();
$("back").onclick=async()=>{const t=activeTab();if(t?.view)await t.view.eval("history.back()")};
$("forward").onclick=async()=>{const t=activeTab();if(t?.view)await t.view.eval("history.forward()")};
$("reload").onclick=async()=>{const t=activeTab();if(t?.view)await t.view.reload()};
document.querySelectorAll("[data-url]").forEach(b=>b.onclick=()=>navigate(b.dataset.url));
window.addEventListener("resize",async()=>{const t=activeTab();if(t?.view)await t.view.setBounds(await bounds())});
await createTab();