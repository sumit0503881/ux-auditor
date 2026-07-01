// 404-page UX auditor — site-wide.
// Visit a known-bad URL and check whether the 404 page offers recovery
// (search, link to homepage/categories, popular products) or is a dead end.

import { navigateAndPrepare } from '../core/navigate.js';

export const NAME = 'notfound';

export async function run(page, ctx) {
  if (!ctx.runOnce) return [];
  if (!ctx.knownBadPath) return [];

  const findings = [];
  const origin = (() => { try { return new URL(ctx.url).origin; } catch { return null; } })();
  if (!origin) return [];

  const badUrl = origin + ctx.knownBadPath;
  try {
    await navigateAndPrepare(page, badUrl, { pincode: ctx.pincode });
    const state = await page.evaluate(() => {
      const text = (document.body?.innerText || '').toLowerCase();
      const looksLike404 = /404|page not found|not found|page doesn't exist|page does not exist/.test(text);
      const hasHomeLink = !!document.querySelector('a[href="/"], a[href*="home" i]');
      const hasSearch = !!document.querySelector('input[type="search"], input[placeholder*="search" i]');
      const hasCategoryLinks = [...document.querySelectorAll('a[href]')].filter((a) => /categor(y|ies)/i.test(a.href || '')).length > 0;
      const productCount = [...document.querySelectorAll('img')].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width > 80 && r.height > 80;
      }).length;
      return { looksLike404, hasHomeLink, hasSearch, hasCategoryLinks, productCount, bodyLen: (document.body?.innerText || '').length };
    }).catch(() => ({ looksLike404: false, hasHomeLink: false, hasSearch: false, hasCategoryLinks: false, productCount: 0, bodyLen: 0 }));

    // Two issues we can flag:
    // 1. Page doesn't even acknowledge it's a 404 (just blank or weird state)
    // 2. Page is a 404 but has no recovery options

    if (!state.looksLike404 && state.bodyLen < 200) {
      findings.push({
        kind: 'notfound-blank',
        severity: 'high',
        title: '404 page is blank or unhelpful',
        pageUrl: badUrl,
        whatBroken: `When a customer follows a broken/old link, the page they reach is mostly blank — no "404" / "not found" message, no recovery options. The customer thinks the site is broken.`,
        howToVerify: `Open ${badUrl} (intentionally broken URL). The page is blank or near-blank.`,
        whyItMatters: 'A broken-feeling 404 page erodes trust on every misdirected link (and links go bad over time — every catalog item delisted creates one).',
        techDetails: { suggestedFix: 'Implement a proper 404 page with a clear message + search box + links to top categories + popular products.' },
      });
    } else if (state.looksLike404 && !state.hasSearch && !state.hasCategoryLinks && state.productCount < 3) {
      findings.push({
        kind: 'notfound-dead-end',
        severity: 'medium',
        title: '404 page has no recovery options',
        pageUrl: badUrl,
        whatBroken: `The 404 page shows a "page not found" message, but offers no way forward — no search bar, no category links, no popular products. The customer is stranded.`,
        howToVerify: `Open ${badUrl}. Page says "404" but offers no path to recover.`,
        whyItMatters: 'A good 404 page recovers the customer; a bad one loses them. Industry standard is search + top categories + trending products on every 404.',
        techDetails: { suggestedFix: 'Update the 404 template to include: search box, links to top 6 categories, "Trending products" rail.' },
      });
    }
  } catch (e) { /* skip */ }

  return findings;
}
