/**
 * MV3 service worker: owns the context-menu entry. The heavy lifting happens
 * in content.js, injected on demand — no persistent content script on every
 * page, no <all_urls> host permission (activeTab grants access on click).
 */

const MENU_ID = "rtl-math-copy-for-word";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Copy for MS Word (RTL + Math)",
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || tab?.id == null) return;
  chrome.scripting
    .executeScript({ target: { tabId: tab.id }, files: ["content.js"] })
    .catch((err) => console.error("[rtl-math-sanitizer] injection failed:", err));
});
