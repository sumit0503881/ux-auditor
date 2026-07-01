// Search-submission auditor.
// Finds the page's search input, types canned queries, submits, and verifies
// that results appear (URL changes, results render, no error state).

import { fingerprint, diffFingerprints } from '../core/fingerprint.js';

export const NAME = 'search';

export async function run(page, ctx) {
  if (!ctx.searchQueries || !ctx.searchQueries.length) return [];

  const findings = [];
  // Only run on the homepage for search test (most prominent input there)
  const isHomepage = (() => { try { return new URL(ctx.url).pathname === '/'; } catch { return false; } })();
  if (!isHomepage) return [];

  // Find a search input
  const inputSelector = 'input[type="search"], input[type="text"][placeholder*="search" i], input[placeholder*="Search" i], [role="searchbox"]';
  const inputCount = await page.locator(inputSelector).count().catch(() => 0);
  if (!inputCount) {
    findings.push({
      kind: 'search-input-missing',
      severity: 'high',
      title: 'No search input visible on the homepage',
      pageUrl: ctx.url,
      whatBroken: 'We could not find any search input field on the homepage. Search is one of the highest-converting features in e-commerce — its absence forces customers to browse by category only.',
      howToVerify: `Open ${ctx.url}. Look for a search box. There is none.`,
      whyItMatters: 'Customers who know what they want use search; without search they leave for a competitor where they can.',
      techDetails: { suggestedFix: 'Add a prominent search input in the header.' },
    });
    return findings;
  }

  // Test each query
  for (const query of ctx.searchQueries.slice(0, 3)) {
    try {
      const before = await fingerprint(page);
      const input = page.locator(inputSelector).first();
      await input.click({ timeout: 3000 }).catch(() => {});
      await input.fill('').catch(() => {});
      await input.fill(query, { timeout: 3000 });
      await page.waitForTimeout(400);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(3000);
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      const after = await fingerprint(page);
      const diff = diffFingerprints(before, after);

      // Did anything happen?
      if (!diff.urlChanged && !diff.bodyChanged && !diff.modalOpened) {
        findings.push({
          kind: 'search-no-response',
          severity: 'high',
          title: `Search appears not to work (query: "${query}")`,
          pageUrl: ctx.url,
          whatBroken: `Typed "${query}" into the search box and pressed Enter. The page didn't change at all — no URL change, no results loaded, no error shown.`,
          howToVerify: `Open ${ctx.url}. Click the search box. Type "${query}". Press Enter. Nothing happens.`,
          whyItMatters: 'Search that doesn\'t respond is a complete dead end — customers cannot find what they came for.',
          techDetails: { query, suggestedFix: 'Verify the search form\'s submit handler is wired up. Check for JavaScript errors in the browser console after Enter.' },
        });
        continue;
      }

      // Look at results page: are there products?
      const resultStats = await page.evaluate(() => {
        const text = (document.body?.innerText || '').toLowerCase();
        const noResultsHints = /no results|no products|nothing found|0 results|couldn't find|sorry/.test(text);
        const productCards = [...document.querySelectorAll('[class*="card" i], [class*="product" i], [class*="item" i]')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 100 && r.height > 100 && el.querySelector('img');
        }).length;
        return { noResultsHints, productCards };
      }).catch(() => ({ noResultsHints: false, productCards: 0 }));

      if (resultStats.productCards === 0) {
        findings.push({
          kind: 'search-no-results',
          severity: resultStats.noResultsHints ? 'medium' : 'high',
          title: `Search for "${query}" returns no results`,
          pageUrl: page.url(),
          whatBroken: `Searching for "${query}" returned ${resultStats.noResultsHints ? 'a "no results" page (handled state)' : 'an empty page (no results, no error message either)'}. For a common query like "${query}", a marketplace should always have something to show.`,
          howToVerify: `Open ${ctx.url}. Search for "${query}". ${resultStats.noResultsHints ? 'Page shows "no results" with no recovery options.' : 'Page shows nothing.'}`,
          whyItMatters: 'Customers who search are high-intent. Empty search = lost sale. Marketplaces should show: closest matches, popular alternatives, or category suggestions.',
          techDetails: { query, productsShown: resultStats.productCards, suggestedFix: 'Add fuzzy/synonym matching. Show recommendations on empty-result pages.' },
        });
      }

      // Go back home for the next query
      await page.goto(ctx.url, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(2000);
    } catch (e) {
      // skip this query
    }
  }
  return findings;
}
