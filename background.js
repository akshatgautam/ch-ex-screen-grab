chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    // Start the capture process by telling the already-injected content script
    await chrome.tabs.sendMessage(tab.id, { action: 'START_CAPTURE' });
  } catch (err) {
    console.error('Error starting capture:', err);
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'REQUEST_CAPTURE') {
    // Capture the visible tab
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then(dataUrl => {
        sendResponse({ dataUrl });
      })
      .catch(err => {
        console.error('Capture failed:', err);
        sendResponse({ error: err.message });
      });
    return true; // Keep channel open for async response
  }

  if (request.action === 'DOWNLOAD_IMAGE') {
    // Download the stitched image directly using the data URL
    chrome.downloads.download({
      url: request.dataUrl,
      filename: 'full-page-screenshot.png'
    }).catch(err => console.error('Download failed:', err));
  }
});
