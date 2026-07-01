// Filter-flow auditor.
// On a category page, find filter chips (price range, brand, etc.) and click the
// first one. Verify the URL updates AND the product list visibly changes.

import { fingerprint, diffFingerprints } from '../core/fingerprint.js';

export const NAME = 'filters';

export async function run(page, ctx) {
  // Only run on category pages
  const isCategoryPage = /\/categor(y|ies)/i.test(ctx.url);
  if (!isCategoryPage) return [];

  const findings = [];

  // Look for filter-like elements
  const filterCount = await page.evaluate(() => {
    const labels = ['filter', 'sort', 'price', 'brand', 'rating', 'discount'];
    const matches = [...document.querySelectorAll('button, [role="button"], label, .chip, .tag, [class*="filter" i]')]
      .filter((el) => {
        const t = (el.innerText || '').toLowerCase();
        return labels.some((l) => t.includes(l)) && t.length < 60;
      });
    return matches.length;
  }).catch(() => 0);

  if (filterCount === 0) {
    findings.push({
      kind: 'filters-missing',
      severity: 'medium',
      title: 'No filters or sort options on the category page',
      pageUrl: ctx.url,
      whatBroken: `This category page has no visible way to filter (by price / brand / rating / size) or sort (by popularity / price). Customers must scroll through every product manually.`,
      howToVerify: `Open ${ctx.url}. Look for a left sidebar, top bar, or any filter chips. There are none.`,
      whyItMatters: 'Filters are the #1 conversion lever on category pages — Amazon, Flipkart, Myntra all surface them prominently. Without filters, browsing is exhausting.',
      techDetails: { suggestedFix: 'Add filter sidebar (desktop) or top sticky bar (mobile) with at least: Price, Brand, Rating, Discount. Make filters URL-state aware.' },
    });
    return findings;
  }

  // Try to click the first filter and see if anything changes
  try {
    // Count products before
    const productCountBefore = await page.evaluate(() => {
      return [...document.querySelectorAll('[class*="card" i], [class*="product" i]')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 100 && r.height > 100 && el.querySelector('img'); }).length;
    }).catch(() => 0);

    const before = await fingerprint(page);

    // Click the first filter-looking element
    const clicked = await page.evaluate(() => {
      const labels = ['filter', 'sort', 'price', 'brand', 'rating', 'discount'];
      const candidates = [...document.querySelectorAll('button, [role="button"], label, .chip, .tag, [class*="filter" i]')]
        .filter((el) => {
          const t = (el.innerText || '').toLowerCase();
          const r = el.getBoundingClientRect();
          return labels.some((l) => t.includes(l)) && t.length < 60 && r.width > 0 && r.height > 0;
        });
      if (!candidates.length) return null;
      const target = candidates[0];
      target.scrollIntoView({ block: 'center' });
      target.click();
      return target.innerText.slice(0, 60);
    }).catch(() => null);

    if (!clicked) return findings;
    await page.waitForTimeout(2500);

    const after = await fingerprint(page);
    const diff = diffFingerprints(before, after);

    const productCountAfter = await page.evaluate(() => {
      return [...document.querySelectorAll('[class*="card" i], [class*="product" i]')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 100 && r.height > 100 && el.querySelector('img'); }).length;
    }).catch(() => 0);

    const productsChanged = Math.abs(productCountAfter - productCountBefore) > 0;

    if (!diff.urlChanged && !diff.modalOpened && !productsChanged && !diff.bodyChanged) {
      findings.push({
        kind: 'filter-does-nothing',
        severity: 'high',
        title: `Filter "${clicked}" doesn't filter anything`,
        pageUrl: ctx.url,
        whatBroken: `Clicked the filter labelled "${clicked}". The URL didn't update, no modal/sort-panel opened, and the product list count stayed the same. The filter appears decorative — it doesn't actually filter.`,
        howToVerify: `Open ${ctx.url}. Click the filter labelled "${clicked}". Watch the page — nothing changes.`,
        whyItMatters: 'A filter that doesn\'t filter is worse than no filter at all — it sets customer expectation and then breaks it. They lose trust in the entire UI.',
        techDetails: { filterText: clicked, suggestedFix: 'Wire up the filter\'s click handler to update URL params and re-fetch/re-render the product grid.' },
      });
    }
  } catch (e) { /* skip */ }

  return findings;
}
