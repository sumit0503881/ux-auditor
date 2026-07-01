// sitemap.xml + robots.txt sanity check.
// Findings:
//   - sitemap.xml missing or 4xx
//   - robots.txt missing
//   - robots.txt blocks the homepage / category pages (Disallow: / for User-agent: *)

import { fetchHead } from '../core/helpers.js';

export const NAME = 'sitemap';

export async function run(page, ctx) {
  // This auditor is site-wide; it only needs to run once per app.
  // The orchestrator should pass ctx.runOnce=true on the first page only.
  if (!ctx.runOnce) return [];

  const findings = [];
  const origin = (() => { try { return new URL(ctx.url).origin; } catch { return null; } })();
  if (!origin) return [];

  const robotsUrl = origin + '/robots.txt';
  const sitemapUrl = origin + '/sitemap.xml';

  // Robots.txt
  try {
    const res = await fetch(robotsUrl, { redirect: 'follow' });
    if (!res.ok) {
      findings.push({
        kind: 'robots-missing',
        severity: 'low',
        title: 'robots.txt is missing or returns an error',
        pageUrl: robotsUrl,
        whatBroken: `The site's robots.txt file is missing (HTTP ${res.status}). Search engines use this file to know which pages they're allowed to index.`,
        howToVerify: `Open ${robotsUrl} in a browser. The page should show plain text (a robots policy). Currently it returns an error.`,
        whyItMatters: 'Without robots.txt, search engines index everything by default — usually fine for marketplaces, but worth being intentional about.',
        techDetails: { url: robotsUrl, status: res.status, suggestedFix: 'Add a robots.txt file at the site root with explicit Allow/Disallow rules.' },
      });
    } else {
      const text = await res.text();
      const blocksAll = /User-agent:\s*\*[\s\S]*?Disallow:\s*\/\s*$/m.test(text);
      if (blocksAll) {
        findings.push({
          kind: 'robots-blocks-all',
          severity: 'high',
          title: 'robots.txt blocks search engines from the entire site',
          pageUrl: robotsUrl,
          whatBroken: `The robots.txt file contains "Disallow: /" for User-agent: * — meaning search engines (Google, Bing) are told not to index any page on the site.`,
          howToVerify: `Open ${robotsUrl} in a browser. Look for "User-agent: *" followed by "Disallow: /".`,
          whyItMatters: 'A site that blocks all crawlers will not appear in Google or any search engine. Customers cannot discover the app organically.',
          techDetails: { url: robotsUrl, suggestedFix: 'If this is intentional (staging/dev), no action. If this is production, change "Disallow: /" to specific paths only.' },
        });
      }
    }
  } catch (e) { /* ignore */ }

  // Sitemap.xml
  try {
    const head = await fetchHead(sitemapUrl);
    if (!head.ok) {
      findings.push({
        kind: 'sitemap-missing',
        severity: 'low',
        title: 'sitemap.xml is missing',
        pageUrl: sitemapUrl,
        whatBroken: `The site's sitemap.xml is missing (HTTP ${head.status}). Sitemaps help search engines discover all pages.`,
        howToVerify: `Open ${sitemapUrl} in a browser. The page should be an XML index of URLs. Currently it returns an error.`,
        whyItMatters: 'Missing sitemap means search engines may take longer to discover new pages (new product listings, new categories).',
        techDetails: { url: sitemapUrl, status: head.status, suggestedFix: 'Generate a sitemap.xml from the catalog and serve it from the site root. Reference it in robots.txt with "Sitemap: …".' },
      });
    }
  } catch (e) { /* ignore */ }

  return findings;
}
