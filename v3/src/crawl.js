#!/usr/bin/env node
// v3 crawler — orchestrates all auditors, captures screenshots, writes crawl.json.
//
// Usage:
//   node v3/src/crawl.js --app "Hamara Mall"
//   node v3/src/crawl.js --app "Hamara Mall" --throttle 4g
//   node v3/src/crawl.js --config v3/config/apps.json    (runs all apps)

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchBrowser, newDesktopContext, newMobileContext } from './core/browser.js';
import { navigateAndPrepare } from './core/navigate.js';
import { slugify } from './core/helpers.js';

import * as imagesAud from './auditors/images.js';
import * as ctasAud from './auditors/ctas.js';
import * as redirectsAud from './auditors/redirects.js';
import * as mixedContentAud from './auditors/mixed-content.js';
import * as structuredDataAud from './auditors/structured-data.js';
import * as searchAud from './auditors/search.js';
import * as filtersAud from './auditors/filters.js';
import * as cartAud from './auditors/cart.js';
import * as emptyStatesAud from './auditors/empty-states.js';
import * as notfoundAud from './auditors/notfound.js';
import * as sitemapAud from './auditors/sitemap.js';
import * as performanceAud from './auditors/performance.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ─── CLI args ────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = { config: path.join(ROOT, 'config/apps.json'), app: null, throttle: null, out: path.join(ROOT, 'output') };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--config') args.config = argv[++i];
    else if (a === '--app') args.app = argv[++i];
    else if (a === '--throttle') args.throttle = argv[++i];
    else if (a === '--out') args.out = argv[++i];
  }
  return args;
}

// ─── Page-level audit (auditors that run on a single loaded page) ────────────
const PAGE_AUDITORS = [imagesAud, ctasAud, redirectsAud, mixedContentAud, structuredDataAud, performanceAud];

// ─── Flow auditors (run on appropriate pages, with side effects) ─────────────
const FLOW_AUDITORS = [searchAud, filtersAud, cartAud];

// ─── Site-wide auditors (run once per app) ───────────────────────────────────
const SITE_WIDE_AUDITORS = [sitemapAud, emptyStatesAud, notfoundAud];

// ─── Helpers ─────────────────────────────────────────────────────────────────
function ts() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function runAuditor(mod, page, ctx) {
  try {
    const findings = await mod.run(page, ctx);
    return { name: mod.NAME, findings: findings || [], error: null };
  } catch (e) {
    return { name: mod.NAME, findings: [], error: e.message };
  }
}

// ─── Crawl one page ──────────────────────────────────────────────────────────
async function crawlPage({ desktopCtx, mobileCtx, app, url, label, slugBase, screenshotDir, throttled = false }) {
  const desktopPage = await desktopCtx.newPage();
  desktopPage.setDefaultTimeout(45000);

  // Inject perf-observer init script before any navigation
  await desktopPage.addInitScript(performanceAud.PERF_INIT);

  const meta = await navigateAndPrepare(desktopPage, url, { pincode: '110001' });
  if (!meta.navOk) {
    await desktopPage.close().catch(() => {});
    return { url, label, slug: slugBase, navOk: false, navError: meta.navError, throttled };
  }

  // Capture perf metrics from window.__perf
  const perf = await performanceAud.capturePerf(desktopPage);

  // Capture desktop screenshots
  const desktopFull = path.join(screenshotDir, `${slugBase}-desktop-full.png`);
  const desktopVp = path.join(screenshotDir, `${slugBase}-desktop-viewport.png`);
  await desktopPage.screenshot({ path: desktopFull, fullPage: true }).catch(() => {});
  await desktopPage.screenshot({ path: desktopVp, fullPage: false }).catch(() => {});

  const auditCtx = {
    url: meta.finalUrl,
    label,
    perf,
    throttled,
    screenshot: desktopVp,
    viewportHeight: 900,
    timeouts: { head: 8000 },
  };

  // Run page-level auditors
  const results = [];
  for (const aud of PAGE_AUDITORS) {
    const r = await runAuditor(aud, desktopPage, auditCtx);
    results.push(r);
  }

  // Run flow auditors (search, filters, cart) — these might navigate the page
  for (const aud of FLOW_AUDITORS) {
    const r = await runAuditor(aud, desktopPage, { ...auditCtx, searchQueries: app.searchQueries, pincode: app.location?.pincode || '110001' });
    results.push(r);
  }

  await desktopPage.close().catch(() => {});

  // Capture mobile screenshots in a separate context
  let mobileFull = null, mobileVp = null;
  if (mobileCtx) {
    const mobilePage = await mobileCtx.newPage();
    mobilePage.setDefaultTimeout(45000);
    try {
      const m = await navigateAndPrepare(mobilePage, url, { pincode: '110001' });
      if (m.navOk) {
        mobileFull = path.join(screenshotDir, `${slugBase}-mobile-full.png`);
        mobileVp = path.join(screenshotDir, `${slugBase}-mobile-viewport.png`);
        await mobilePage.screenshot({ path: mobileFull, fullPage: true }).catch(() => {});
        await mobilePage.screenshot({ path: mobileVp, fullPage: false }).catch(() => {});
      }
    } catch {}
    await mobilePage.close().catch(() => {});
  }

  const findings = results.flatMap((r) => r.findings);
  const auditorErrors = results.filter((r) => r.error).map((r) => ({ auditor: r.name, error: r.error }));

  return {
    url: meta.finalUrl,
    label,
    slug: slugBase,
    navOk: true,
    perf,
    throttled,
    screenshots: { desktop: { full: desktopFull, viewport: desktopVp }, mobile: { full: mobileFull, viewport: mobileVp } },
    findings,
    auditorErrors,
  };
}

// ─── Orchestrate audit for one app ───────────────────────────────────────────
async function auditApp(app, opts) {
  const runDir = path.join(opts.out, `${app.slug}-${ts()}${opts.throttled ? '-throttled' : ''}`);
  const screenshotDir = path.join(runDir, 'screenshots');
  await fs.mkdir(screenshotDir, { recursive: true });

  const browser = await launchBrowser();
  const desktopCtx = await newDesktopContext(browser);
  const mobileCtx = await newMobileContext(browser);

  const allPages = [];
  const siteWideFindings = [];
  let pageIdx = 1;

  console.log(`\nAuditing ${app.name} (${app.url})${opts.throttled ? ' [throttled 4G]' : ''}`);

  // Crawl seed pages (homepage + deals + categories)
  for (const seedPath of app.seedPaths) {
    const url = app.url + seedPath;
    const label = labelFor(seedPath);
    const slugBase = `${pageIdx}-${slugify(label)}`;
    console.log(`  → ${url}`);
    const result = await crawlPage({ desktopCtx, mobileCtx, app, url, label, slugBase, screenshotDir, throttled: !!opts.throttled });
    allPages.push(result);
    pageIdx++;
  }

  // From each category page: click first product → PDP → crawl that PDP
  for (const catPath of app.categoryPaths || []) {
    const catUrl = app.url + catPath;
    console.log(`  → looking for first product on ${catUrl}…`);
    const probePage = await desktopCtx.newPage();
    probePage.setDefaultTimeout(45000);
    let pdpUrl = null;
    try {
      await navigateAndPrepare(probePage, catUrl);
      const before = probePage.url();
      const cards = await probePage.locator('div.bg-gray-50, [class*="product"]').all().catch(() => []);
      for (const card of cards.slice(0, 6)) {
        try {
          const txt = (await card.innerText()).trim();
          if (!/₹|Rs\.?/i.test(txt)) continue;
          await card.scrollIntoViewIfNeeded();
          await card.click({ timeout: 3000 });
          await probePage.waitForTimeout(2500);
          if (probePage.url() !== before && /products?\//i.test(probePage.url())) {
            pdpUrl = probePage.url();
            break;
          }
        } catch {}
      }
    } catch {}
    await probePage.close().catch(() => {});

    if (pdpUrl) {
      console.log(`    → ${pdpUrl}`);
      const slugBase = `${pageIdx}-pdp-${slugify(catPath.split('=').pop() || 'unknown')}`;
      const result = await crawlPage({ desktopCtx, mobileCtx, app, url: pdpUrl, label: `PDP (${catPath})`, slugBase, screenshotDir, throttled: !!opts.throttled });
      allPages.push(result);
      pageIdx++;
    }
  }

  // Site-wide auditors (run once)
  console.log(`  → running site-wide auditors (sitemap, empty-states, 404)…`);
  const swPage = await desktopCtx.newPage();
  swPage.setDefaultTimeout(45000);
  for (const aud of SITE_WIDE_AUDITORS) {
    const r = await runAuditor(aud, swPage, {
      url: app.url,
      label: 'site-wide',
      runOnce: true,
      knownBadPath: app.knownBadPath,
      pincode: app.location?.pincode || '110001',
    });
    siteWideFindings.push(...r.findings);
    if (r.error) console.log(`    ! ${r.name} crashed: ${r.error}`);
  }
  await swPage.close().catch(() => {});

  await desktopCtx.close().catch(() => {});
  await mobileCtx.close().catch(() => {});
  await browser.close();

  // Write crawl.json
  const crawl = {
    app,
    timestamp: new Date().toISOString(),
    throttled: !!opts.throttled,
    pages: allPages,
    siteWideFindings,
  };
  await fs.writeFile(path.join(runDir, 'crawl.json'), JSON.stringify(crawl, null, 2), 'utf8');

  const totalFindings = allPages.reduce((acc, p) => acc + (p.findings?.length || 0), 0) + siteWideFindings.length;
  const sevCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const p of allPages) for (const f of (p.findings || [])) sevCounts[f.severity]++;
  for (const f of siteWideFindings) sevCounts[f.severity]++;

  console.log(`\n  ${app.name} done: ${allPages.length} pages crawled, ${totalFindings} findings (`
    + `${sevCounts.critical} critical, ${sevCounts.high} high, ${sevCounts.medium} medium, ${sevCounts.low} low`
    + `)`);
  console.log(`  Output: ${runDir}`);

  return runDir;
}

function labelFor(p) {
  if (p === '/' || p === '') return 'Homepage';
  if (p === '/deals') return 'Deals';
  if (p.includes('parent=fashion')) return 'Fashion category';
  if (p.includes('parent=grocery')) return 'Grocery category';
  if (p.includes('parent=electronics')) return 'Electronics category';
  return p;
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const args = parseArgs(process.argv);
  const cfg = JSON.parse(await fs.readFile(args.config, 'utf8'));
  const apps = args.app ? cfg.apps.filter((a) => a.name === args.app) : cfg.apps;
  if (!apps.length) {
    console.error(`No apps matched. Available: ${cfg.apps.map((a) => a.name).join(', ')}`);
    process.exit(1);
  }
  const throttled = args.throttle === '4g';
  const outRoot = args.out;
  await fs.mkdir(outRoot, { recursive: true });

  const runs = [];
  for (const app of apps) {
    const runDir = await auditApp(app, { out: outRoot, throttled });
    runs.push(runDir);
  }
  console.log(`\nAll runs complete:`);
  for (const r of runs) console.log(`  ${r}`);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });
