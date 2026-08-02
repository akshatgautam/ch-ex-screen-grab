// Ensure we only register the listener once if the script is injected multiple times
if (!window.__pageCaptureInjected) {
  window.__pageCaptureInjected = true;

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'START_CAPTURE') {
      startFullPageCapture();
    }
  });

  // Listen for messages from the webpage itself (for the SDK to trigger)
  window.addEventListener('message', (event) => {
    // We only accept messages from ourselves
    if (event.source !== window) return;

    if (event.data && event.data.action === 'START_SDK_CAPTURE') {
      startFullPageCapture();
    }
  });

  async function startFullPageCapture() {
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // Save original scroll position and overflow styles
    const originalScrollY = window.scrollY;
    const originalOverflow = document.documentElement.style.overflow;

    // Hide scrollbars during capture
    document.documentElement.style.overflow = 'hidden';

    const scrollHeight = document.documentElement.scrollHeight;
    const scrollWidth = document.documentElement.scrollWidth;
    const viewportHeight = window.innerHeight;

    // Device pixel ratio handles high DPI displays (Retina)
    const dpr = window.devicePixelRatio || 1;

    // Create a canvas to stitch the screenshots together
    const canvas = document.createElement('canvas');
    canvas.width = scrollWidth * dpr;
    canvas.height = scrollHeight * dpr;
    const ctx = canvas.getContext('2d');

    let currentY = 0;

    try {
      while (currentY < scrollHeight) {
        // Scroll to the current position
        window.scrollTo(0, currentY);

        // Wait for rendering and any scroll-linked animations
        await sleep(10);

        // Request a capture from the background script
        const response = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ action: 'REQUEST_CAPTURE' }, (res) => {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve(res);
          });
        });

        if (response && response.dataUrl) {
          // Load the data URL into an Image object to draw to the canvas
          const img = await loadImage(response.dataUrl);

          // The image captured is the viewport. We draw it at the current scroll Y
          ctx.drawImage(img, 0, currentY * dpr, img.width, img.height);
        }

        // Advance by the viewport height
        currentY += viewportHeight;

        // If the next step would scroll past the bottom, adjust for the final capture
        if (currentY < scrollHeight && currentY + viewportHeight > scrollHeight) {
          currentY = scrollHeight - viewportHeight;
        }
      }

      // Restore original state
      document.documentElement.style.overflow = originalOverflow;
      window.scrollTo(0, originalScrollY);

      // Get the stitched image
      const finalDataUrl = canvas.toDataURL('image/png');

      // 1. Send the image back to the webpage context
      window.postMessage({
        type: 'FULL_PAGE_SCREENSHOT_RESULT',
        dataUrl: finalDataUrl
      }, '*');

      // 2. Send the image to the background script to download
      chrome.runtime.sendMessage({
        action: 'DOWNLOAD_IMAGE',
        dataUrl: finalDataUrl
      });

    } catch (err) {
      console.error('Error during full page capture:', err);
      // Restore state on error
      document.documentElement.style.overflow = originalOverflow;
      window.scrollTo(0, originalScrollY);
    }
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
}
