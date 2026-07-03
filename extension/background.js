// Initialize right-click option on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "scrub-image-privacy",
    title: "Scrub image privacy info",
    contexts: ["image"]
  });
});

// Watch for the right-click action
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "scrub-image-privacy" && info.srcUrl) {
    // Store the selected image URL globally so popup.js can fetch it on launch
    chrome.storage.local.set({ pendingImageUrl: info.srcUrl }, () => {
      // Force open the extension popup window automatically
      chrome.action.openPopup();
    });
  }
});
