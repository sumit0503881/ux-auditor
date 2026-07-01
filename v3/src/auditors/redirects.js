// Redirect-chain detection.
// For each internal link discovered on the page, follow redirects manually
// and flag chains of length > 2 hops, or redirect loops.

import { fetchManualRedirect, normalizeUrl, sameOrigin } from '../core/helpers.js';

export const NAME = 'redirects';

const MAX_LINKS_TO_TEST = 20;

export async function run(page, ctx) {
  // Collect internal links
  const hrefs = await page.$$eval('a[href]', (anchors) =>
    anchors.map((a) => a.getAttribute('href')).filter(Boolean)
  ).catch(() => []);

  const internal = new Set();
  for (const h of hrefs) {
    const norm = normalizeUrl(h, ctx.url);
    if (!norm) continue;
    if (!sameOrigin(norm, ctx.url)) continue;
    if (norm.startsWith('javascript:') || norm.startsWith('mailto:') || norm.startsWith('tel:')) continue;
    internal.add(norm);
  }

  const findings = [];
  const tested = [...internal].slice(0, MAX_LINKS_TO_TEST);
  for (const url of tested) {
    const chain = await fetchManualRedirect(url, ctx.timeouts?.head || 8000);
    if (chain.length === 0) continue;
    const last = chain[chain.length - 1];

    // Detect loop: same URL appears twice in chain
    const seen = new Set();
    let loop = false;
    for (const hop of chain) {
      if (seen.has(hop.url)) { loop = true; break; }
      seen.add(hop.url);
    }

    const hops = chain.length - 1;

    if (loop) {
      findings.push({
        kind: 'redirect-loop',
        severity: 'critical',
        title: `Redirect loop on internal link`,
        pageUrl: ctx.url,
        whatBroken: `An internal link on this page goes through a chain of redirects that loops back on itself. The customer's browser will eventually give up and show "too many redirects" — the page never loads.`,
        howToVerify: `Open ${ctx.url} in a browser. Find the link to ${url}. Click it. After a few seconds the browser will show a "redirect loop" or "too many redirects" error.`,
        whyItMatters: 'Redirect loops are dead ends. Customers abandon when a link never resolves.',
        techDetails: {
          startUrl: url,
          hopCount: hops,
          chain: chain.map((h) => `${h.status} → ${h.location || h.url}`),
          suggestedFix: 'Find the redirect rule (web server config, app router, or CDN) that creates the loop and point the destination to a stable URL.',
        },
      });
    } else if (hops >= 3) {
      findings.push({
        kind: 'redirect-chain-long',
        severity: 'medium',
        title: `Long redirect chain (${hops} hops) on internal link`,
        pageUrl: ctx.url,
        whatBroken: `An internal link redirects ${hops} times before reaching the final page. Each hop adds ~100-500ms to the customer's wait.`,
        howToVerify: `Open ${ctx.url}, click the link to ${url}. The page eventually loads at ${last.url}, but takes longer than necessary.`,
        whyItMatters: 'Long redirect chains slow page loads on mobile and waste battery. They also dilute SEO link equity.',
        techDetails: {
          startUrl: url,
          finalUrl: last.url,
          hopCount: hops,
          chain: chain.map((h) => `${h.status} → ${h.location || h.url}`),
          suggestedFix: 'Update the original link or the redirect rules so the link points directly to the final destination.',
        },
      });
    }
  }
  return findings;
}
