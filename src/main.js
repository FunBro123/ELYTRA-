import { getCurrentWindow } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";

const $ = (id) => document.getElementById(id);
const tabsEl = $("tabs");
const address = $("address");
const home = $("home");
const webviews = $("webviews");

let tabs = [];
let activeId = null;
let serial = 0;
const readStore = (key, fallback = []) => {
  try { return JSON.parse(localStorage.getItem(key) || "null") || fallback; }
  catch { return fallback; }
};
let bookmarks = readStore("elytra.bookmarks");
let historyItems = readStore("elytra.history");

function saveStore() {
  localStorage.setItem("elytra.bookmarks", JSON.stringify(bookmarks));
  localStorage.setItem("elytra.history", JSON.stringify(historyItems.slice(0, 100)));
}
function normalize(input) {
  const value = input.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {}
  if (/^[\w-]+(?:\.[\w-]+)+(?:[/:?#].*)?$/i.test(value)) return "https://" + value;
  const engine = localStorage.getItem("elytra.searchEngine") || "https://www.google.com/search?q=";
  return engine + encodeURIComponent(value);
}
function activeTab() { return tabs.find((tab) => tab.id === activeId); }
function renderSaved() {
  const list = $("saved-sites");
  if (!list) return;
  list.innerHTML = "";
  const items = [...bookmarks.map((x) => ({...x, kind:"bookmark"})), ...historyItems.slice(0, 6).map((x) => ({...x, kind:"history"}))];
  if (!items.length) {
    const empty = document.createElement("span");
    empty.className = "saved-empty";
    empty.textContent = "Сохранённые сайты и недавние страницы появятся здесь";
    list.append(empty);
    return;
  }
  for (const item of items.slice(0, 14)) {
    const button = document.createElement("button");
    button.className = "saved-item";
    button.title = item.url;
    const icon = document.createElement("span");
    icon.textContent = item.kind === "bookmark" ? "★" : "↗";
    const label = document.createElement("span");
    label.textContent = item.title || new URL(item.url).hostname;
    button.append(icon, label);
    button.onclick = () => navigate(item.url);
    list.append(button);
  }
}
function renderTabs() {
  tabsEl.innerHTML = "";
  for (const tab of tabs) {
    const button = document.createElement("button");
    button.className = "tab" + (tab.id === activeId ? " active" : "");
    const label = document.createElement("span");
    label.textContent = tab.title;
    const close = document.createElement("span");
    close.className = "close";
    close.textContent = "×";
    close.onclick = async (event) => { event.stopPropagation(); await closeTab(tab.id); };
    button.append(label, close);
    button.onclick = () => selectTab(tab.id);
    tabsEl.append(button);
  }
}
async function createTab(url = null) {
  const id = "elytra-tab-" + (++serial);
  tabs.push({ id, title: url ? new URL(url).hostname : "Новая вкладка", url, view: null });
  activeId = id;
  renderTabs();
  if (url) await showWebview(activeTab());
  else await showHome();
}
async function showHome() {
  for (const tab of tabs) if (tab.view) await tab.view.hide();
  webviews.style.display = "none";
  home.style.display = "flex";
  address.value = "";
  renderSaved();
}
async function getBounds() {
  const window = getCurrentWindow();
  const scale = await window.scaleFactor();
  const size = await window.innerSize();
  return { x: 18, y: 140, width: Math.max(100, size.width / scale - 36), height: Math.max(100, size.height / scale - 184) };
}
async function showWebview(tab) {
  home.style.display = "none";
  webviews.style.display = "block";
  try {
    const bounds = await getBounds();
    for (const other of tabs) if (other.id !== tab.id && other.view) await other.view.hide();
    if (!tab.view) {
      tab.view = new Webview(getCurrentWindow(), tab.id, { url: tab.url, ...bounds, focus: true });
      tab.view.once("tauri://error", (event) => console.error("ELYTRA WebView error", event));
    } else {
      await tab.view.setBounds(bounds);
      await tab.view.show();
      await tab.view.eval("window.location.href = " + JSON.stringify(tab.url));
    }
    address.value = tab.url || "";
  } catch (error) {
    console.error(error);
    home.style.display = "flex";
    webviews.style.display = "none";
    alert("Не удалось открыть страницу. Проверьте подключение и журнал приложения.");
  }
}
async function selectTab(id) {
  const tab = tabs.find((item) => item.id === id);
  if (!tab) return;
  activeId = id;
  renderTabs();
  if (tab.url) await showWebview(tab);
  else await showHome();
}
async function closeTab(id) {
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return;
  const [tab] = tabs.splice(index, 1);
  if (tab.view) await tab.view.close();
  if (activeId === id) {
    if (tabs.length === 0) await createTab();
    else await selectTab(tabs[Math.max(0, index - 1)].id);
  }
  renderTabs();
}
function addHistory(url) {
  const title = new URL(url).hostname;
  historyItems = [{url, title, visitedAt:Date.now()}, ...historyItems.filter((x) => x.url !== url)].slice(0, 100);
  saveStore();
}
async function navigate(raw) {
  const url = normalize(raw);
  if (!url) return;
  let tab = activeTab();
  if (!tab) { await createTab(url); addHistory(url); return; }
  tab.url = url;
  tab.title = new URL(url).hostname;
  addHistory(url);
  renderTabs();
  await showWebview(tab);
}
function toggleBookmark() {
  const tab = activeTab();
  if (!tab?.url) return;
  const index = bookmarks.findIndex((x) => x.url === tab.url);
  if (index >= 0) bookmarks.splice(index, 1);
  else bookmarks.unshift({url:tab.url, title:tab.title});
  saveStore();
  const button = $("bookmark");
  if (button) button.textContent = bookmarks.some((x) => x.url === tab.url) ? "★" : "☆";
  renderSaved();
}
$("address-form").onsubmit = async (event) => { event.preventDefault(); await navigate(address.value); };
$("home-form").onsubmit = async (event) => { event.preventDefault(); await navigate($("home-search").value); };
$("new-tab").onclick = () => createTab();
$("bookmark").onclick = toggleBookmark;
$("show-history").onclick = () => {
  const rows = historyItems.slice(0, 30).map((x) => new Date(x.visitedAt).toLocaleString() + " — " + x.title).join("\n");
  alert(rows || "История пока пуста.");
};
$("clear-history").onclick = () => {
  if (confirm("Очистить историю посещений?")) { historyItems = []; saveStore(); renderSaved(); }
};
$("back").onclick = async () => { const tab = activeTab(); if (tab?.view) await tab.view.eval("history.back()"); };
$("forward").onclick = async () => { const tab = activeTab(); if (tab?.view) await tab.view.eval("history.forward()"); };
$("reload").onclick = async () => { const tab = activeTab(); if (tab?.view) await tab.view.reload(); };
document.querySelectorAll("[data-url]").forEach((button) => { button.onclick = () => navigate(button.dataset.url); });
window.addEventListener("resize", async () => { const tab = activeTab(); if (tab?.view) await tab.view.setBounds(await getBounds()); });
void createTab();
renderSaved();
