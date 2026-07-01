import { chromium } from 'playwright';

export async function launchBrowser() {
  return chromium.launch({ headless: true });
}

export async function newDesktopContext(browser, viewport = { width: 1440, height: 900 }, opts = {}) {
  const ctx = await browser.newContext({
    viewport,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    ignoreHTTPSErrors: true,
    ...opts,
  });
  return ctx;
}

export async function newMobileContext(browser, viewport = { width: 375, height: 812, deviceScaleFactor: 3 }, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    ignoreHTTPSErrors: true,
    ...opts,
  });
  return ctx;
}

export async function applyThrottle(context, throttle) {
  // Apply Chrome DevTools network throttling per-page via CDP
  // Returns a function to apply on a page
  return async (page) => {
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: throttle.latencyMs,
      downloadThroughput: (throttle.downloadKbps * 1024) / 8,
      uploadThroughput: (throttle.uploadKbps * 1024) / 8,
    });
    return client;
  };
}
