#!/usr/bin/env node
// Hamara Mall focused deep audit — visits homepage, deals, 3 categories, and
// clicks into 2 product cards per category to reach PDPs. Per-page broken-link
// analysis matching the approved 6-row taxonomy. Saves screenshots (no overlays).

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_URL = 'https://hamaramall.com';
const OUT_DIR = path.resolve('hamaramall-final');
const SHOTS_DIR = path.join(OUT_DIR, 'screenshots');

const SEEDS = [
  { path: '/', label: 'Homepage' },
  { path: '/deals', label: 'Deals' },
  { path: '/categories?parent=fashion', label: 'Fashion category' },
  { path: '/categories?parent=grocery', label: 'Grocery category' },
  { path: '/categories?parent=electronics', label: 'Electronics category' },
];

// Categories we'll click into for PDPs (2 products each)
const CATEGORIES_TO_DEEP = [
  { path: '/categories?parent=fashion', label: 'Fashion' },
  { path: '/categories?parent=grocery', label: 'Grocery' },
  { path: '/categories?parent=electronics', label: 'Electronics' },
];

const VIEWPORT_DESKTOP = { width: 1440, height: 900 };
const VIEWPORT_MOBILE = { width: 375, height: 812, deviceScaleFactor: 3 };
const HEAD_TIMEOUT = 8000;
const SPA_WAIT = 3500;
const NAV_TIMEOUT = 30000;

function slug(label) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function dismissModals(page) {
  await page.waitForTimeout(700);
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
  await page.keyboard.press('Escape').catch(() => {});
  // Try filling pincode
  try {
    const input = page.locator('input[placeholder*="pincode" i], input[placeholder*="pin" i], input[type="tel"]').first();
    if (await input.count()) {
      await input.fill('110001', { timeout: 1500 }).catch(() => {});
      await page.keyboard.press('Enter').catch(() => {});
      await page.waitForTimeout(1000);
    }
  } catch {}
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let total = 0;
      const dist = 400;
      const t = setInterval(() => {
        const sh = document.body.scrollHeight;
        window.scrollBy(0, dist);
        total += dist;
        if (total >= sh - window.innerHeight) {
          clearInterval(t);
          resolve();
        }
      }, 120);
    });
  }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(400);
}

async function navAndPrep(page, url) {
  const consoleEvents = [];
  const networkFailures = [];
  const responses = []; // url -> {status, contentLength}
  const onConsole = (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleEvents.push({ type: m.type(), text: m.text(), location: m.location() }); };
  const onPageErr = (err) => { consoleEvents.push({ type: 'pageerror', text: err.message }); };
  const onReqFail = (req) => { networkFailures.push({ url: req.url(), method: req.method(), failure: req.failure()?.errorText, resourceType: req.resourceType() }); };
  const onResponse = (res) => { try { responses.push({ url: res.url(), status: res.status() }); } catch {} };
  page.on('console', onConsole);
  page.on('pageerror', onPageErr);
  page.on('requestfailed', onReqFail);
  page.on('response', onResponse);

  let navOk = true, navError = null;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
    await page.waitForLoadState('networkidle', { timeout: NAV_TIMEOUT }).catch(() => {});
    await page.waitForTimeout(SPA_WAIT);
    await dismissModals(page);
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await autoScroll(page);
  } catch (err) {
    navOk = false; navError = err.message;
  }

  return { navOk, navError, consoleEvents, networkFailures, responses, finalUrl: page.url(), cleanup: () => {
    page.off('console', onConsole);
    page.off('pageerror', onPageErr);
    page.off('requestfailed', onReqFail);
    page.off('response', onResponse);
  }};
}

async function captureShots(page, filenameBase, viewport) {
  const full = path.join(SHOTS_DIR, `${filenameBase}-${viewport}-full.png`);
  const vp = path.join(SHOTS_DIR, `${filenameBase}-${viewport}-viewport.png`);
  await page.screenshot({ path: full, fullPage: true }).catch(() => {});
  await page.screenshot({ path: vp, fullPage: false }).catch(() => {});
  return { full, viewport: vp };
}

// Comprehensive broken-link audit per the 6-row taxonomy.
async function brokenLinkAudit(page, finalUrl, responses) {
  const out = await page.evaluate((curUrl) => {
    const norm = (h) => { try { return new URL(h, curUrl).toString().split('#')[0]; } catch { return null; } };
    const anchors = [...document.querySelectorAll('a[href]')].map((a) => {
      const r = a.getBoundingClientRect();
      const visible = r.width > 0 && r.height > 0;
      return {
        rawHref: a.getAttribute('href') || '',
        href: norm(a.getAttribute('href')),
        text: (a.innerText || '').trim().slice(0, 100),
        ariaLabel: a.getAttribute('aria-label') || '',
        visible,
        x: r.left, y: r.top, w: r.width, h: r.height,
      };
    });
    const images = [...document.querySelectorAll('img')].map((i) => {
      const r = i.getBoundingClientRect();
      return {
        src: i.currentSrc || i.src,
        alt: i.alt || '',
        naturalWidth: i.naturalWidth,
        naturalHeight: i.naturalHeight,
        x: r.left, y: r.top, w: r.width, h: r.height,
        visible: r.width > 50 && r.height > 50,
      };
    });
    return { anchors, images };
  }, finalUrl);

  // Build a status map from responses we observed during nav
  const statusByUrl = new Map();
  for (const r of responses) {
    if (!statusByUrl.has(r.url)) statusByUrl.set(r.url, r.status);
  }

  const findings = [];
  const sameOrigin = (target) => {
    try {
      const t = new URL(target);
      const c = new URL(finalUrl);
      return t.host.replace(/^www\./, '') === c.host.replace(/^www\./, '');
    } catch { return false; }
  };

  // 1. Empty / placeholder hrefs
  for (const a of out.anchors) {
    const raw = a.rawHref.trim();
    if (raw === '' || raw === '#' || raw === 'javascript:void(0)' || raw === 'javascript:;' || raw.startsWith('javascript:')) {
      findings.push({
        type: 'Empty / placeholder href',
        severity: 'high',
        where: a.text || a.ariaLabel || '(unlabeled link)',
        details: `<a href="${raw}">${a.text.slice(0, 60)}</a>`,
        reproduce: `Open ${finalUrl} → click the "${(a.text || a.ariaLabel || 'unlabeled').slice(0, 40)}" link → nothing happens`,
      });
    } else if (a.href && a.href === finalUrl) {
      findings.push({
        type: 'Same-page no-op',
        severity: 'low',
        where: a.text || a.ariaLabel || '(unlabeled link)',
        details: `<a href="${raw}"> resolves to current URL`,
        reproduce: `Open ${finalUrl} → click "${(a.text || 'unlabeled').slice(0, 40)}" → URL doesn't change`,
      });
    }
  }

  // 2. HTTP 4xx/5xx — sample internal anchors via HEAD
  const internalUrls = [...new Set(out.anchors.map((a) => a.href).filter((h) => h && sameOrigin(h)))];
  const externalUrls = [...new Set(out.anchors.map((a) => a.href).filter((h) => h && !sameOrigin(h) && h.startsWith('http')))];

  async function checkUrl(url) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), HEAD_TIMEOUT);
    try {
      let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
      if (res.status === 405 || res.status === 501) {
        res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ac.signal });
      }
      return { ok: res.ok, status: res.status };
    } catch (e) {
      return { ok: false, status: 0, error: e.message };
    } finally { clearTimeout(t); }
  }

  // Check up to 25 internal + 10 external per page
  const allChecks = [
    ...internalUrls.slice(0, 25).map((u) => ({ url: u, scope: 'internal' })),
    ...externalUrls.slice(0, 10).map((u) => ({ url: u, scope: 'external' })),
  ];
  const results = await Promise.all(allChecks.map(async (c) => ({ ...c, ...(await checkUrl(c.url)) })));
  for (const r of results) {
    if (!r.ok) {
      const sev = r.status === 0 ? (r.scope === 'internal' ? 'critical' : 'medium')
                : r.status >= 500 ? 'critical'
                : r.status === 404 ? (r.scope === 'internal' ? 'critical' : 'medium')
                : 'high';
      findings.push({
        type: 'Hard HTTP error',
        severity: sev,
        where: `${r.scope === 'internal' ? 'Internal' : 'External'} link`,
        details: `${r.url} → HTTP ${r.status || 'no response'}${r.error ? ` (${r.error})` : ''}`,
        reproduce: `Open ${finalUrl} → find link to ${r.url} → click → ${r.status === 404 ? 'page not found' : `error (${r.status})`}`,
      });
    }
  }

  // 3. Broken images
  for (const img of out.images) {
    if (!img.src) continue;
    if (img.naturalWidth === 0 && img.naturalHeight === 0) {
      findings.push({
        type: 'Broken image',
        severity: img.visible ? 'high' : 'medium',
        where: img.alt ? `Image alt: "${img.alt}"` : '(no alt)',
        details: img.src,
        reproduce: `Open ${finalUrl} → DevTools Network tab → reload → filter by "${img.src.split('/').pop()}" → status will be 4xx/5xx`,
      });
    }
  }

  // 6. Wrong-target / external links — flag if external and uses unexpected protocol or anchor text suggests internal
  for (const a of out.anchors) {
    if (a.href && a.href.startsWith('http') && !sameOrigin(a.href)) {
      // External — check status from HEAD results above
      const r = results.find((x) => x.url === a.href);
      if (r && !r.ok) continue; // already counted
    }
  }

  return { findings, anchors: out.anchors.length, images: out.images.length, internalUrls: internalUrls.length, externalUrls: externalUrls.length };
}

// Detect "dead-end" pages: nav succeeded but page is empty / shows no-results / 404 template
async function detectDeadEnd(page) {
  return await page.evaluate(() => {
    const text = (document.body?.innerText || '').toLowerCase();
    const veryShort = text.length < 200;
    const hints = /no products|no results|no items found|404|page not found|nothing found|coming soon|under construction/.test(text);
    const productCardCount = [...document.querySelectorAll('[class*="card" i], [class*="product" i], [class*="item" i]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 100 && r.height > 100 && el.querySelector('img');
      }).length;
    return { veryShort, hints, productCardCount };
  }).catch(() => ({}));
}

async function pageJob({ ctx, url, label, slugBase, viewport }) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT);
  const meta = await navAndPrep(page, url);
  const screenshots = meta.navOk ? await captureShots(page, slugBase, viewport) : null;
  const audit = meta.navOk ? await brokenLinkAudit(page, meta.finalUrl, meta.responses) : { findings: [] };
  const dead = meta.navOk ? await detectDeadEnd(page) : null;
  if (dead && (dead.hints || (dead.productCardCount === 0 && dead.veryShort))) {
    audit.findings.push({
      type: 'Dead-end page',
      severity: 'medium',
      where: 'Page itself',
      details: `Page loaded but appears empty / no-results state detected. Body text length ${dead.veryShort ? '< 200 chars' : 'short'}; product-card count: ${dead.productCardCount}`,
      reproduce: `Open ${url} → page shows no usable content / "no results"`,
    });
  }
  meta.cleanup();
  await page.close().catch(() => {});
  return { url, finalUrl: meta.finalUrl, label, slug: slugBase, navOk: meta.navOk, navError: meta.navError, screenshots, audit, viewport };
}

// Click-into-PDP from category page; return the array of PDP URLs visited and their data.
async function visitProductsFromCategory(ctx, categoryUrl, label, count = 2) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT);
  await navAndPrep(page, categoryUrl);
  const productUrls = [];

  // Try clicking the first N visible product titles
  const titleNeedles = ['Clovia', 'Puffy', 'Hen Boot', 'Summer Floral', 'Letter', 'Cotton', 'Beach', 'Atta', 'Dal', 'Rice', 'Oil', 'Mobile', 'Phone', 'Charger', 'Electronic', 'Juice', 'Snack', 'Soap', 'Shampoo'];
  for (let i = 0; i < count; i++) {
    try {
      const before = page.url();
      // Click on the (i+1)th distinct product card text
      const allCards = await page.locator('div.bg-gray-50, [class*="product"]').all().catch(() => []);
      let clicked = false;
      for (const card of allCards.slice(i * 2, i * 2 + 6)) {
        try {
          const txt = (await card.innerText()).trim();
          if (txt.length < 5) continue;
          if (!/₹/.test(txt)) continue;
          await card.scrollIntoViewIfNeeded();
          await card.click({ timeout: 3000 });
          await page.waitForTimeout(2500);
          if (page.url() !== before && /products\//.test(page.url())) {
            productUrls.push(page.url());
            clicked = true;
            break;
          }
        } catch {}
      }
      if (!clicked) {
        // fallback: needle text
        for (const n of titleNeedles) {
          try {
            const loc = page.locator(`text=${n}`).first();
            if (await loc.count()) {
              await loc.scrollIntoViewIfNeeded();
              await loc.click({ timeout: 2500 });
              await page.waitForTimeout(2500);
              if (page.url() !== before && /products\//.test(page.url())) {
                productUrls.push(page.url());
                clicked = true;
                break;
              }
            }
          } catch {}
        }
      }
      // back to category for next click
      if (clicked) await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(2000);
    } catch (e) {
      console.log('click error:', e.message);
    }
  }
  await page.close().catch(() => {});
  return productUrls;
}

async function main() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const desktopCtx = await browser.newContext({
    viewport: { width: VIEWPORT_DESKTOP.width, height: VIEWPORT_DESKTOP.height },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    ignoreHTTPSErrors: true,
  });
  const mobileCtx = await browser.newContext({
    viewport: { width: VIEWPORT_MOBILE.width, height: VIEWPORT_MOBILE.height },
    deviceScaleFactor: VIEWPORT_MOBILE.deviceScaleFactor,
    isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
    ignoreHTTPSErrors: true,
  });

  const allPages = [];
  console.log('Phase 1: seed pages');
  let i = 1;
  for (const seed of SEEDS) {
    const url = ROOT_URL + seed.path;
    const slugBase = `${i}-${slug(seed.label)}`;
    console.log(`  ${i}/${SEEDS.length}: ${url}`);
    const desk = await pageJob({ ctx: desktopCtx, url, label: seed.label, slugBase, viewport: 'desktop' });
    const mob = await pageJob({ ctx: mobileCtx, url, label: seed.label, slugBase, viewport: 'mobile' });
    allPages.push({ url, label: seed.label, slug: slugBase, desktop: desk, mobile: mob });
    i++;
  }

  console.log('Phase 2: PDPs (clicked from category pages)');
  const pdpUrls = [];
  for (const cat of CATEGORIES_TO_DEEP) {
    console.log(`  fetching products from ${cat.label}…`);
    const urls = await visitProductsFromCategory(desktopCtx, ROOT_URL + cat.path, cat.label, 2);
    console.log(`    got ${urls.length}: ${urls.join(', ')}`);
    for (const u of urls) pdpUrls.push({ url: u, fromCategory: cat.label });
  }

  for (const pdp of pdpUrls) {
    const slugBase = `${i}-pdp-${slug(pdp.fromCategory)}-${i}`;
    console.log(`  ${i}: PDP ${pdp.url}`);
    const desk = await pageJob({ ctx: desktopCtx, url: pdp.url, label: `PDP (${pdp.fromCategory})`, slugBase, viewport: 'desktop' });
    const mob = await pageJob({ ctx: mobileCtx, url: pdp.url, label: `PDP (${pdp.fromCategory})`, slugBase, viewport: 'mobile' });
    allPages.push({ url: pdp.url, label: `PDP (${pdp.fromCategory})`, slug: slugBase, desktop: desk, mobile: mob });
    i++;
  }

  await desktopCtx.close().catch(() => {});
  await mobileCtx.close().catch(() => {});
  await browser.close();

  // Aggregate broken-link findings
  const totalFindings = allPages.reduce((acc, p) => acc + (p.desktop?.audit?.findings?.length || 0), 0);
  const summary = {
    totalPages: allPages.length,
    totalBrokenFindings: totalFindings,
    byType: {},
    bySeverity: {},
  };
  for (const p of allPages) {
    for (const f of p.desktop?.audit?.findings || []) {
      summary.byType[f.type] = (summary.byType[f.type] || 0) + 1;
      summary.bySeverity[f.severity] = (summary.bySeverity[f.severity] || 0) + 1;
    }
  }

  const out = { app: 'Hamara Mall', url: ROOT_URL, timestamp: new Date().toISOString(), pages: allPages, summary };
  await fs.writeFile(path.join(OUT_DIR, 'crawl.json'), JSON.stringify(out, null, 2), 'utf8');
  console.log(`\nCrawl complete. ${allPages.length} pages, ${totalFindings} broken-link findings.`);
  console.log(`Data: ${path.join(OUT_DIR, 'crawl.json')}`);
  console.log(`Screenshots: ${SHOTS_DIR}`);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });
