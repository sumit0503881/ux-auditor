import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { normalizeUrl, sameOrigin, urlToSlug } from '../utils/url-utils.js';
import { log } from '../utils/logger.js';

const PERF_INIT_SCRIPT = `
(() => {
  if (window.__perfInstalled) return;
  window.__perfInstalled = true;
  window.__perf = { lcp: 0, cls: 0, fcp: 0 };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime;
      }
    }).observe({ type: 'paint', buffered: true });
    new PerformanceObserver((list) => {
      const last = list.getEntries().at(-1);
      if (last) window.__perf.lcp = last.renderTime || last.loadTime || last.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    let cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) cls += e.value;
      }
      window.__perf.cls = cls;
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (err) {}
})();
`;

const LOCATION_HINTS = [
  'choose location', 'select location', 'set location', 'deliver to',
  'enter pincode', 'enter pin code', 'select your location', 'choose your location',
  'choose city', 'select city', 'set delivery location'
];
const DISMISS_HINTS = ['close', 'dismiss', 'skip', 'later', 'not now', '✕', '×'];

async function dismissModals(page, pincode = '110001') {
  await page.waitForTimeout(500);
  try {
    for (const hint of DISMISS_HINTS) {
      const btn = page.locator(`button:has-text("${hint}"), [role="button"]:has-text("${hint}"), [aria-label*="${hint}" i]`).first();
      if (await btn.count()) {
        await btn.click({ timeout: 1000 }).catch(() => {});
      }
    }
  } catch {}

  try {
    const inputs = page.locator('input[placeholder*="pincode" i], input[placeholder*="pin code" i], input[placeholder*="postal" i], input[name*="pincode" i], input[type="tel"]');
    const count = await inputs.count();
    if (count > 0) {
      const first = inputs.first();
      await first.fill(pincode, { timeout: 1500 }).catch(() => {});
      await page.keyboard.press('Enter').catch(() => {});
      await page.waitForTimeout(800);
    }
  } catch {}

  try {
    for (const hint of LOCATION_HINTS) {
      const btn = page.locator(`button:has-text("${hint}"), [role="button"]:has-text("${hint}")`).first();
      if (await btn.count()) {
        await btn.click({ timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    }
  } catch {}

  try {
    await page.keyboard.press('Escape').catch(() => {});
  } catch {}
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let total = 0;
      const distance = 400;
      const timer = setInterval(() => {
        const sh = document.body.scrollHeight;
        window.scrollBy(0, distance);
        total += distance;
        if (total >= sh - window.innerHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 120);
    });
  }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(400);
}

async function discoverLinks(page, baseUrl) {
  const hrefs = await page.$$eval('a[href]', (anchors) =>
    anchors.map((a) => a.getAttribute('href')).filter(Boolean)
  ).catch(() => []);
  const result = new Set();
  for (const h of hrefs) {
    const norm = normalizeUrl(h, baseUrl);
    if (!norm) continue;
    if (!sameOrigin(norm, baseUrl)) continue;
    if (norm.startsWith('javascript:') || norm.startsWith('mailto:') || norm.startsWith('tel:')) continue;
    result.add(norm);
  }
  return [...result];
}

export async function crawlApp(app, settings, opts = {}) {
  const {
    maxPages = settings.max_pages_per_app || 50,
    timeoutMs = settings.timeout_ms || 30000,
    spaWaitMs = settings.spa_wait_ms || 3000,
    mobileOnly = false,
    desktopOnly = false,
    onPage = () => {},
  } = opts;

  const desktopVp = settings.viewports?.desktop || { width: 1440, height: 900 };
  const mobileVp = settings.viewports?.mobile || { width: 375, height: 812, deviceScaleFactor: 3 };
  const pincode = app.location?.pincode || '110001';
  const screenshotDir = opts.screenshotDir;
  await fs.mkdir(screenshotDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });

  const seeds = (app.seed_paths || ['/']).map((p) => normalizeUrl(p, app.url)).filter(Boolean);
  const queue = [...seeds];
  const visited = new Set();
  const pageReports = [];

  try {
    const desktopCtx = await browser.newContext({
      viewport: { width: desktopVp.width, height: desktopVp.height },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      ignoreHTTPSErrors: true,
    });
    await desktopCtx.addInitScript(PERF_INIT_SCRIPT);

    const mobileCtx = await browser.newContext({
      viewport: { width: mobileVp.width, height: mobileVp.height },
      deviceScaleFactor: mobileVp.deviceScaleFactor || 2,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
      ignoreHTTPSErrors: true,
    });
    await mobileCtx.addInitScript(PERF_INIT_SCRIPT);

    while (queue.length && pageReports.length < maxPages) {
      const url = queue.shift();
      if (visited.has(url)) continue;
      visited.add(url);

      const slug = `${pageReports.length + 1}-${urlToSlug(url)}`;
      log.step(`Crawl ${pageReports.length + 1}/${maxPages}: ${url}`);

      const consoleEvents = [];
      const networkFailures = [];
      const pageErrors = [];

      const desktopPage = await desktopCtx.newPage();
      desktopPage.setDefaultTimeout(timeoutMs);
      desktopPage.on('console', (m) => {
        const t = m.type();
        if (t === 'error' || t === 'warning') {
          consoleEvents.push({ type: t, text: m.text(), location: m.location() });
        }
      });
      desktopPage.on('pageerror', (err) => pageErrors.push({ message: err.message, stack: err.stack }));
      desktopPage.on('requestfailed', (req) => {
        networkFailures.push({
          url: req.url(),
          method: req.method(),
          failure: req.failure()?.errorText || 'unknown',
          resourceType: req.resourceType(),
        });
      });

      let navOk = true;
      let navError = null;
      const navStart = Date.now();
      try {
        await desktopPage.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await desktopPage.waitForLoadState('networkidle', { timeout: timeoutMs }).catch(() => {});
        await desktopPage.waitForTimeout(spaWaitMs);
        await dismissModals(desktopPage, pincode);
        await desktopPage.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        await autoScroll(desktopPage);
      } catch (err) {
        navOk = false;
        navError = err.message;
        log.warn(`Failed to load ${url}: ${err.message}`);
      }
      const navDuration = Date.now() - navStart;

      const screenshots = { desktop: {}, mobile: {} };

      if (navOk && !mobileOnly) {
        const fullPath = path.join(screenshotDir, `${slug}-desktop-full.png`);
        const vpPath = path.join(screenshotDir, `${slug}-desktop-viewport.png`);
        await desktopPage.screenshot({ path: fullPath, fullPage: true }).catch(() => {});
        await desktopPage.screenshot({ path: vpPath, fullPage: false }).catch(() => {});
        screenshots.desktop = { full: fullPath, viewport: vpPath };
      }

      const newLinks = navOk ? await discoverLinks(desktopPage, url) : [];
      for (const link of newLinks) {
        if (!visited.has(link) && !queue.includes(link) && pageReports.length + queue.length < maxPages * 2) {
          queue.push(link);
        }
      }

      const html = navOk ? await desktopPage.content().catch(() => '') : '';
      const finalUrl = navOk ? desktopPage.url() : url;

      let perf = null;
      if (navOk) {
        perf = await desktopPage.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          const resources = performance.getEntriesByType('resource');
          const totalBytes = resources.reduce((acc, r) => acc + (r.transferSize || 0), 0);
          const counts = { script: 0, css: 0, img: 0, xhr: 0, font: 0, other: 0 };
          for (const r of resources) {
            const k = r.initiatorType;
            if (k === 'script') counts.script++;
            else if (k === 'link' || k === 'css') counts.css++;
            else if (k === 'img') counts.img++;
            else if (k === 'xmlhttprequest' || k === 'fetch') counts.xhr++;
            else if (k === 'font') counts.font++;
            else counts.other++;
          }
          return {
            loadTime: nav ? nav.loadEventEnd - nav.startTime : null,
            domContentLoaded: nav ? nav.domContentLoadedEventEnd - nav.startTime : null,
            fcp: window.__perf?.fcp || 0,
            lcp: window.__perf?.lcp || 0,
            cls: window.__perf?.cls || 0,
            transferKB: Math.round(totalBytes / 1024),
            resourceCount: resources.length,
            counts,
          };
        }).catch(() => null);
      }

      let mobileScreenshots = {};
      if (navOk && !desktopOnly) {
        try {
          const mobilePage = await mobileCtx.newPage();
          mobilePage.setDefaultTimeout(timeoutMs);
          await mobilePage.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
          await mobilePage.waitForLoadState('networkidle', { timeout: timeoutMs }).catch(() => {});
          await mobilePage.waitForTimeout(spaWaitMs);
          await dismissModals(mobilePage, pincode);
          await autoScroll(mobilePage);
          const mFull = path.join(screenshotDir, `${slug}-mobile-full.png`);
          const mVp = path.join(screenshotDir, `${slug}-mobile-viewport.png`);
          await mobilePage.screenshot({ path: mFull, fullPage: true }).catch(() => {});
          await mobilePage.screenshot({ path: mVp, fullPage: false }).catch(() => {});
          mobileScreenshots = { full: mFull, viewport: mVp };
          await mobilePage.close();
        } catch (err) {
          log.warn(`Mobile capture failed for ${url}: ${err.message}`);
        }
      }
      screenshots.mobile = mobileScreenshots;

      const pageReport = {
        url,
        finalUrl,
        slug,
        navOk,
        navError,
        navDuration,
        html,
        screenshots,
        perf,
        consoleEvents,
        networkFailures,
        pageErrors,
        page: desktopPage,
      };

      onPage(pageReport);
      pageReports.push(pageReport);

      try {
        if (typeof opts.runAuditors === 'function') {
          await opts.runAuditors(pageReport);
        }
      } catch (err) {
        log.warn(`Auditors failed on ${url}: ${err.message}`);
      }

      await desktopPage.close().catch(() => {});
    }

    await desktopCtx.close().catch(() => {});
    await mobileCtx.close().catch(() => {});
  } finally {
    await browser.close().catch(() => {});
  }

  return pageReports;
}
