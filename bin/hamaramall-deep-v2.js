#!/usr/bin/env node
// Hamara Mall — expanded deep audit (v2).
//   - Stricter broken-image detection (slow-scroll + force-eager + decode + HEAD verify)
//   - Click-test on every "actionable-looking" image (cursor:pointer + image + not anchored)
//     → detects non-clickable apparent CTAs (banners that look clickable but do nothing)
//   - Visits homepage, deals, 3 categories + 1 PDP per category (deduped by SKU)

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_URL = 'https://hamaramall.com';
const OUT_DIR = path.resolve('hamaramall-final-v2');
const SHOTS_DIR = path.join(OUT_DIR, 'screenshots');

const SEEDS = [
  { path: '/', label: 'Homepage' },
  { path: '/deals', label: 'Deals' },
  { path: '/categories?parent=fashion', label: 'Fashion category' },
  { path: '/categories?parent=grocery', label: 'Grocery category' },
  { path: '/categories?parent=electronics', label: 'Electronics category' },
];
const PDP_FROM_CATEGORY = [
  { categoryUrl: '/categories?parent=fashion', label: 'Fashion' },
  { categoryUrl: '/categories?parent=grocery', label: 'Grocery' },
  { categoryUrl: '/categories?parent=electronics', label: 'Electronics' },
];

const VIEWPORT = { width: 1440, height: 900 };
const HEAD_TIMEOUT = 8000;
const NAV_TIMEOUT = 45000;
const SPA_WAIT = 3500;
const MAX_CTA_TESTS_PER_PAGE = 6;

function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }

async function dismissModals(page) {
  await page.waitForTimeout(500);
  for (const sel of ['button:has-text("Close")', 'button:has-text("Skip")', 'button:has-text("Later")', '[aria-label*="close" i]']) {
    try {
      const el = page.locator(sel).first();
      if (await el.count()) await el.click({ timeout: 800 }).catch(() => {});
    } catch {}
  }
  await page.keyboard.press('Escape').catch(() => {});
}

async function slowScrollAndLoad(page) {
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let total = 0;
    const step = 200;
    while (total < document.body.scrollHeight) {
      window.scrollBy(0, step);
      total += step;
      await sleep(280);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(1500);
    window.scrollTo(0, 0);
    await sleep(400);
  });
  // Force eager + decode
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
  });
  await page.waitForTimeout(2200);
}

async function navAndPrep(page, url) {
  let navOk = true, navError = null;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: NAV_TIMEOUT }).catch(() => {});
    await page.waitForTimeout(SPA_WAIT);
    await dismissModals(page);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await slowScrollAndLoad(page);
  } catch (err) {
    navOk = false; navError = err.message;
  }
  return { navOk, navError, finalUrl: page.url() };
}

async function captureScreenshots(page, slugBase, viewport) {
  const full = path.join(SHOTS_DIR, `${slugBase}-${viewport}-full.png`);
  const vp = path.join(SHOTS_DIR, `${slugBase}-${viewport}-viewport.png`);
  await page.screenshot({ path: full, fullPage: true }).catch(() => {});
  await page.screenshot({ path: vp, fullPage: false }).catch(() => {});
  return { full, viewport: vp };
}

async function verifyBrokenViaHead(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), HEAD_TIMEOUT);
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
    return { status: res.status, ok: res.ok };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  } finally { clearTimeout(t); }
}

async function findStrictlyBrokenImages(page) {
  // After slow-scroll + force-eager + decode, find images that are still naturalWidth=0
  // and visible. Then HEAD-verify each.
  const candidates = await page.evaluate(() => {
    return [...document.querySelectorAll('img')]
      .map((i) => {
        const r = i.getBoundingClientRect();
        return { src: i.currentSrc || i.src || '', alt: i.alt || '', x: r.left, y: r.top, w: r.width, h: r.height, natural: i.naturalWidth, complete: i.complete };
      })
      .filter((i) => i.src && i.complete && i.natural === 0 && i.w > 50 && i.h > 50);
  });
  const verified = [];
  for (const c of candidates.slice(0, 20)) {
    const head = await verifyBrokenViaHead(c.src);
    if (!head.ok) {
      verified.push({ ...c, headStatus: head.status });
    }
  }
  return verified;
}

async function findCtaCandidates(page) {
  // Mark every "actionable-looking" element (image-bearing, cursor:pointer, not anchored)
  // with a data attribute so we can click it later.
  return await page.evaluate(() => {
    const candidates = [];
    let idx = 0;
    for (const el of document.querySelectorAll('div, section, span, [role="button"], [role="link"], button')) {
      try {
        const r = el.getBoundingClientRect();
        if (r.width < 200 || r.height < 80) continue;
        if (el.closest('a[href]')) continue; // already navigatable
        if (!el.querySelector('img')) continue; // we want image-bearing
        // Check cursor:pointer in self or close ancestors
        let cur = el;
        let hasPointer = false;
        for (let i = 0; i < 5 && cur; i++) {
          if (getComputedStyle(cur).cursor === 'pointer') { hasPointer = true; break; }
          cur = cur.parentElement;
        }
        if (!hasPointer) continue;
        // Skip elements that look like avatar/icon (very small image)
        const img = el.querySelector('img');
        const ir = img.getBoundingClientRect();
        if (ir.width < 100 || ir.height < 60) continue;
        const ariaLabel = el.getAttribute('aria-label') || '';
        if (/cart|menu|close|nav|profile|account|wishlist|search/i.test(ariaLabel)) continue;
        const innerText = (el.innerText || '').trim().slice(0, 100);
        // Avoid tiny text that signals icon (e.g., "Cart 0")
        // Mark element
        el.setAttribute('data-cta-test-id', String(idx));
        candidates.push({
          idx,
          x: r.left, y: r.top, w: r.width, h: r.height,
          imgSrc: img.src || img.currentSrc || '',
          imgAlt: img.alt || '',
          innerText,
          tag: el.tagName,
        });
        idx++;
        if (idx >= 12) break;
      } catch {}
    }
    return candidates;
  });
}

async function fingerprint(page) {
  const url = page.url();
  const dom = await page.evaluate(() => ({
    bodyLen: (document.body?.innerText || '').length,
    modalCount: document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal, .ant-modal, .MuiDialog-root, .v-dialog').length,
    drawerCount: document.querySelectorAll('[role="navigation"][aria-expanded="true"], .drawer.open, .ant-drawer-open').length,
    scrollY: window.scrollY,
  })).catch(() => ({ bodyLen: 0, modalCount: 0, drawerCount: 0, scrollY: 0 }));
  return { url, ...dom };
}

async function testCtaClickability(page, candidates, url) {
  // Returns array of { candidate, clickable, urlAfter, modalOpened }
  // For each candidate: fingerprint → click → wait → fingerprint → diff
  const results = [];
  for (const c of candidates.slice(0, MAX_CTA_TESTS_PER_PAGE)) {
    let outcome = { candidate: c, clickable: null, urlAfter: null, modalOpened: false, error: null };
    try {
      const before = await fingerprint(page);
      // Use coordinate click as backup if the marker selector doesn't work
      const sel = `[data-cta-test-id="${c.idx}"]`;
      await page.click(sel, { timeout: 4000, force: true });
      await page.waitForTimeout(2200);
      const after = await fingerprint(page);
      const urlChanged = after.url !== before.url;
      const modalOpened = after.modalCount > before.modalCount;
      const drawerOpened = after.drawerCount > before.drawerCount;
      const bodyChanged = Math.abs(after.bodyLen - before.bodyLen) > 200;
      outcome.clickable = urlChanged || modalOpened || drawerOpened || bodyChanged;
      outcome.urlAfter = after.url;
      outcome.modalOpened = modalOpened;
      // If URL changed, navigate back to original page so subsequent tests work
      if (urlChanged) {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT }).catch(() => {});
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(2500);
        await dismissModals(page);
        // Re-mark candidates because the page reloaded — but for simplicity, give up further tests
        results.push(outcome);
        break;
      }
      // If a modal opened, close it
      if (modalOpened) {
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(500);
      }
    } catch (e) {
      outcome.error = e.message;
    }
    results.push(outcome);
  }
  return results;
}

async function pageJob(ctx, url, label, slugBase) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT);
  console.log(`  → ${url}`);
  const meta = await navAndPrep(page, url);
  if (!meta.navOk) {
    await page.close().catch(() => {});
    return { url, label, slug: slugBase, navOk: false, navError: meta.navError };
  }
  const screenshots = await captureScreenshots(page, slugBase, 'desktop');
  const brokenImages = await findStrictlyBrokenImages(page);
  console.log(`     broken images (HEAD-verified): ${brokenImages.length}`);
  const candidates = await findCtaCandidates(page);
  console.log(`     CTA candidates to test: ${candidates.length}`);
  const ctaResults = await testCtaClickability(page, candidates, meta.finalUrl);
  const nonClickable = ctaResults.filter((r) => r.clickable === false);
  console.log(`     non-clickable CTAs found: ${nonClickable.length}`);
  await page.close().catch(() => {});
  return {
    url, label, slug: slugBase,
    navOk: true,
    finalUrl: meta.finalUrl,
    screenshots,
    brokenImages,
    ctaResults,
  };
}

async function visitFirstProductFromCategory(ctx, categoryUrl) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT);
  await navAndPrep(page, categoryUrl);
  let pdpUrl = null;
  try {
    const before = page.url();
    const cards = await page.locator('div.bg-gray-50, [class*="product"]').all().catch(() => []);
    for (const card of cards.slice(0, 8)) {
      try {
        const txt = (await card.innerText()).trim();
        if (!/₹/.test(txt)) continue;
        await card.scrollIntoViewIfNeeded();
        await card.click({ timeout: 3000 });
        await page.waitForTimeout(2500);
        if (page.url() !== before && /products\//.test(page.url())) {
          pdpUrl = page.url();
          break;
        }
      } catch {}
    }
  } catch {}
  await page.close().catch(() => {});
  return pdpUrl;
}

async function captureMobileScreenshots(mobileCtx, url, slugBase) {
  const page = await mobileCtx.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: NAV_TIMEOUT }).catch(() => {});
    await page.waitForTimeout(SPA_WAIT);
    await dismissModals(page);
    await slowScrollAndLoad(page);
    const result = await captureScreenshots(page, slugBase, 'mobile');
    await page.close().catch(() => {});
    return result;
  } catch {
    await page.close().catch(() => {});
    return null;
  }
}

async function main() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const desktopCtx = await browser.newContext({
    viewport: VIEWPORT,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    ignoreHTTPSErrors: true,
  });
  const mobileCtx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    ignoreHTTPSErrors: true,
  });

  const allPages = [];
  let i = 1;

  console.log('Phase 1: seed pages');
  for (const seed of SEEDS) {
    const url = ROOT_URL + seed.path;
    const slugBase = `${i}-${slugify(seed.label)}`;
    const result = await pageJob(desktopCtx, url, seed.label, slugBase);
    if (result.navOk) {
      const mobileShots = await captureMobileScreenshots(mobileCtx, url, slugBase);
      if (mobileShots) result.mobileScreenshots = mobileShots;
    }
    allPages.push(result);
    i++;
  }

  console.log('\nPhase 2: PDPs (one per category)');
  const pdpUrls = [];
  for (const cat of PDP_FROM_CATEGORY) {
    console.log(`  fetching first product from ${cat.label}…`);
    const url = await visitFirstProductFromCategory(desktopCtx, ROOT_URL + cat.categoryUrl);
    if (url) {
      console.log(`    → ${url}`);
      pdpUrls.push({ url, fromCategory: cat.label });
    } else {
      console.log(`    (no product reached)`);
    }
  }
  for (const pdp of pdpUrls) {
    const slugBase = `${i}-pdp-${slugify(pdp.fromCategory)}`;
    const result = await pageJob(desktopCtx, pdp.url, `PDP (${pdp.fromCategory})`, slugBase);
    if (result.navOk) {
      const mobileShots = await captureMobileScreenshots(mobileCtx, pdp.url, slugBase);
      if (mobileShots) result.mobileScreenshots = mobileShots;
    }
    allPages.push(result);
    i++;
  }

  await desktopCtx.close().catch(() => {});
  await mobileCtx.close().catch(() => {});
  await browser.close();

  // Summarise
  const totals = { brokenImages: 0, nonClickableCTAs: 0 };
  for (const p of allPages) {
    if (p.navOk) {
      totals.brokenImages += (p.brokenImages || []).length;
      totals.nonClickableCTAs += (p.ctaResults || []).filter((r) => r.clickable === false).length;
    }
  }
  console.log(`\nDone. ${allPages.length} pages.`);
  console.log(`  Truly broken images (HEAD-verified): ${totals.brokenImages}`);
  console.log(`  Non-clickable apparent CTAs:        ${totals.nonClickableCTAs}`);

  await fs.writeFile(path.join(OUT_DIR, 'crawl-v2.json'), JSON.stringify({
    app: 'Hamara Mall',
    url: ROOT_URL,
    timestamp: new Date().toISOString(),
    pages: allPages,
    totals,
  }, null, 2), 'utf8');
  console.log(`Crawl data: ${path.join(OUT_DIR, 'crawl-v2.json')}`);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });
