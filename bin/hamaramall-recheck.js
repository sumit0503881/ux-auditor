#!/usr/bin/env node
// Targeted re-check of the Fashion category page on Hamara Mall to validate
// (a) which broken-image findings are real vs. lazy-load false positives
// (b) the "GET Summer Ready" banner clickability

import { chromium } from 'playwright';

const TARGET = 'https://hamaramall.com/categories?parent=fashion';
const VIEWPORT = { width: 1440, height: 900 };
const HEAD_TIMEOUT = 8000;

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
  // Scroll slowly so IntersectionObserver fires for every image
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let total = 0;
    const step = 200;
    while (total < document.body.scrollHeight) {
      window.scrollBy(0, step);
      total += step;
      await sleep(300);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await sleep(1500);
    window.scrollTo(0, 0);
    await sleep(500);
  });

  // Force all images to load eagerly + wait for decode
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')];
    for (const i of imgs) {
      try {
        i.loading = 'eager';
        const ds = i.getAttribute('data-src') || i.getAttribute('data-lazy-src') || i.getAttribute('data-original');
        if (ds && !i.src.endsWith(ds)) i.src = ds;
      } catch {}
    }
    await Promise.allSettled(
      imgs.map((i) => {
        if (typeof i.decode === 'function') {
          return Promise.race([
            i.decode().catch(() => null),
            new Promise((r) => setTimeout(r, 5000)),
          ]);
        }
        return Promise.resolve();
      })
    );
  });

  await page.waitForTimeout(2500);
}

async function getStillBrokenImages(page) {
  return await page.evaluate(() => {
    return [...document.querySelectorAll('img')]
      .map((i) => {
        const r = i.getBoundingClientRect();
        return {
          src: i.currentSrc || i.src || '',
          alt: i.alt || '',
          width: r.width,
          height: r.height,
          natural: i.naturalWidth,
          complete: i.complete,
          visible: r.width > 50 && r.height > 50,
        };
      })
      .filter((i) => i.src && i.complete && i.natural === 0 && i.visible);
  });
}

async function verifyBrokenViaHead(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), HEAD_TIMEOUT);
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
    return { status: res.status, ok: res.ok };
  } catch (e) {
    return { status: 0, ok: false, error: e.message };
  } finally {
    clearTimeout(t);
  }
}

async function bannerClickabilityTest(page) {
  // Find the largest image in the top of the page — that's almost certainly the hero banner.
  // (We can't rely on text matching because banner copy is often baked into the JPG.)
  const summary = { found: false, clickable: null, urlBefore: page.url(), urlAfter: null, cursor: null, hasAnchor: null, hasOnclick: null, computedStyle: null, message: null, imgSrc: null, imgAlt: null };

  const bannerHandle = await page.evaluateHandle(() => {
    const imgs = [...document.querySelectorAll('img')].filter((i) => {
      const r = i.getBoundingClientRect();
      return r.top < 700 && r.top >= 0 && r.width > 400 && r.height > 100;
    });
    if (!imgs.length) return null;
    imgs.sort((a, b) => (b.getBoundingClientRect().width * b.getBoundingClientRect().height) - (a.getBoundingClientRect().width * a.getBoundingClientRect().height));
    return imgs[0];
  });
  if (!bannerHandle || !(await bannerHandle.evaluate((el) => !!el))) {
    summary.message = 'Banner element not found';
    return summary;
  }
  summary.found = true;

  // Inspect: is it inside an <a>, has onclick, has cursor:pointer, has role=button?
  const inspect = await bannerHandle.evaluate((el) => {
    const anchor = el.closest('a');
    const button = el.closest('button, [role="button"]');
    // Check up to 4 ancestors for click-ish hints
    let hasOnclick = false;
    let cursorPointer = false;
    let cur = el;
    for (let i = 0; i < 5 && cur; i++) {
      if (cur.onclick) hasOnclick = true;
      if (cur.getAttribute && cur.getAttribute('onclick')) hasOnclick = true;
      const cur_cursor = getComputedStyle(cur).cursor;
      if (cur_cursor === 'pointer') cursorPointer = true;
      cur = cur.parentElement;
    }
    return {
      hasAnchor: anchor ? anchor.href : null,
      hasButton: !!button,
      hasOnclick,
      cursorPointer,
      cursor: getComputedStyle(el).cursor,
      tag: el.tagName,
      className: el.className?.toString?.() || '',
      src: el.currentSrc || el.src || '',
      alt: el.alt || '',
    };
  });
  summary.hasAnchor = inspect.hasAnchor;
  summary.hasOnclick = inspect.hasOnclick;
  summary.cursor = inspect.cursor + (inspect.cursorPointer ? ' (pointer somewhere up the tree)' : '');
  summary.computedStyle = inspect.tag + (inspect.className ? '.' + inspect.className.split(' ').slice(0,2).join('.') : '');
  summary.imgSrc = inspect.src;
  summary.imgAlt = inspect.alt;

  // Try to click and watch for URL change
  try {
    await bannerHandle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    const before = page.url();
    summary.urlBefore = before;
    await bannerHandle.click({ timeout: 3000, force: true }).catch((e) => { summary.message = 'Click error: ' + e.message; });
    await page.waitForTimeout(2500);
    const after = page.url();
    summary.urlAfter = after;
    summary.clickable = before !== after;
  } catch (e) {
    summary.message = 'Click test crashed: ' + e.message;
  }
  return summary;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT, ignoreHTTPSErrors: true,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);

  console.log('Phase 1: Loading and slow-scroll the page…');
  await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3500);
  await dismissModals(page);
  await slowScrollAndLoad(page);

  console.log('Phase 2: Re-checking which images are still broken…');
  const stillBroken = await getStillBrokenImages(page);
  console.log(`  Initial broken-looking images: ${stillBroken.length}`);
  if (stillBroken.length > 0) {
    console.log('\n  Verifying each via HEAD request to be sure…');
    const verified = [];
    for (const img of stillBroken.slice(0, 30)) {
      const head = await verifyBrokenViaHead(img.src);
      const trulyBroken = !head.ok;
      verified.push({ ...img, headStatus: head.status, trulyBroken });
      console.log(`    ${trulyBroken ? '✗ TRULY BROKEN' : '✓ false positive'}  HEAD=${head.status}  alt="${img.alt.slice(0,40)}"  ${img.src.slice(0, 80)}`);
    }
    const trulyBroken = verified.filter((v) => v.trulyBroken);
    console.log(`\n  Result: ${trulyBroken.length} truly broken, ${verified.length - trulyBroken.length} false positives`);
  } else {
    console.log('  ✓ No broken images detected after stricter check.');
  }

  console.log('\nPhase 3: Hero-banner clickability test (largest image at the top)…');
  const banner = await bannerClickabilityTest(page);
  console.log('  Hero image found:       ', banner.found);
  if (banner.found) {
    console.log('  Image element:          ', banner.computedStyle);
    console.log('  Image src:              ', (banner.imgSrc || '').slice(0, 120));
    console.log('  Image alt:              ', banner.imgAlt || '(empty)');
    console.log('  Inside <a> with href?   ', banner.hasAnchor || 'no');
    console.log('  Any onclick handler?    ', banner.hasOnclick);
    console.log('  CSS cursor:             ', banner.cursor);
    console.log('  URL before click:       ', banner.urlBefore);
    console.log('  URL after click:        ', banner.urlAfter);
    console.log('  Clickable (URL changed):', banner.clickable);
  }
  if (banner.message) console.log('  Note:                  ', banner.message);

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
