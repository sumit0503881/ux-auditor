// Page-loading and modal-dismissal logic, shared across all auditors.

const NAV_TIMEOUT = 45000;
const SPA_WAIT_MS = 3500;
const NETWORK_IDLE_TIMEOUT = 30000;

export async function dismissModals(page, pincode = '110001') {
  await page.waitForTimeout(500);
  for (const sel of [
    'button:has-text("Close")',
    'button:has-text("Skip")',
    'button:has-text("Later")',
    'button:has-text("Not now")',
    '[aria-label*="close" i]',
  ]) {
    try {
      const el = page.locator(sel).first();
      if (await el.count()) await el.click({ timeout: 800 }).catch(() => {});
    } catch {}
  }
  // Try filling pincode in any obvious pincode field
  try {
    const input = page.locator('input[placeholder*="pincode" i], input[placeholder*="pin" i], input[type="tel"]').first();
    if (await input.count()) {
      await input.fill(pincode, { timeout: 1500 }).catch(() => {});
      await page.keyboard.press('Enter').catch(() => {});
      await page.waitForTimeout(800);
    }
  } catch {}
  await page.keyboard.press('Escape').catch(() => {});
}

export async function slowScrollAndLoad(page) {
  // Slow scroll so IntersectionObserver fires for every image
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let total = 0;
    const step = 200;
    const maxIters = 200;
    let iter = 0;
    while (total < document.body.scrollHeight && iter++ < maxIters) {
      window.scrollBy(0, step);
      total += step;
      await sleep(280);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(1500);
    window.scrollTo(0, 0);
    await sleep(400);
  }).catch(() => {});

  // Force-eager + decode all images
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')];
    for (const i of imgs) {
      try {
        i.loading = 'eager';
        const ds = i.getAttribute('data-src') || i.getAttribute('data-lazy-src') || i.getAttribute('data-original');
        if (ds && !i.src.endsWith(ds)) i.src = ds;
      } catch {}
    }
    await Promise.allSettled(imgs.map((i) => {
      if (typeof i.decode === 'function') {
        return Promise.race([i.decode().catch(() => null), new Promise((r) => setTimeout(r, 4000))]);
      }
      return Promise.resolve();
    }));
  }).catch(() => {});

  await page.waitForTimeout(2200);
}

export async function navigateAndPrepare(page, url, opts = {}) {
  const { skipSlowScroll = false, pincode = '110001' } = opts;
  let navOk = true, navError = null;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: NETWORK_IDLE_TIMEOUT }).catch(() => {});
    await page.waitForTimeout(SPA_WAIT_MS);
    await dismissModals(page, pincode);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    if (!skipSlowScroll) await slowScrollAndLoad(page);
  } catch (err) {
    navOk = false;
    navError = err.message;
  }
  return { navOk, navError, finalUrl: page.url() };
}
