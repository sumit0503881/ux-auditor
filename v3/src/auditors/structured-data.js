// Structured-data audit: JSON-LD schemas (Product, Organization, BreadcrumbList).
// Missing or invalid structured data on PDPs hurts rich-snippet appearance in search.

export const NAME = 'structured-data';

export async function run(page, ctx) {
  const isPdp = /\/products?\//i.test(ctx.url) || ctx.label?.toLowerCase().includes('pdp');
  const isHomepage = (() => { try { return new URL(ctx.url).pathname === '/'; } catch { return false; } })();
  if (!isPdp && !isHomepage) return [];

  const data = await page.evaluate(() => {
    const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
    const parsed = [];
    for (const s of scripts) {
      try {
        const j = JSON.parse(s.textContent || '');
        const items = Array.isArray(j) ? j : (j['@graph'] ? j['@graph'] : [j]);
        for (const it of items) {
          const t = it['@type'];
          parsed.push(Array.isArray(t) ? t[0] : t);
        }
      } catch { parsed.push('PARSE_ERROR'); }
    }
    return { scriptCount: scripts.length, types: parsed };
  }).catch(() => ({ scriptCount: 0, types: [] }));

  const findings = [];

  if (isPdp) {
    if (!data.types.includes('Product')) {
      findings.push({
        kind: 'missing-product-schema',
        severity: 'medium',
        title: 'Product structured data missing on PDP',
        pageUrl: ctx.url,
        whatBroken: `The product detail page does not include Product structured data (JSON-LD with @type "Product"). Without it, Google search results show a plain text snippet instead of rich product info (price, rating, availability).`,
        howToVerify: `Use Google's Rich Results Test: paste ${ctx.url}. The tool will say "No items detected" or similar.`,
        whyItMatters: 'Rich snippets in Google search increase CTR by 20-40% on product pages. Marketplaces without them lose organic traffic to competitors who have them.',
        techDetails: { found: data.types.length ? data.types : 'none', suggestedFix: 'Add a JSON-LD <script type="application/ld+json"> with @type:"Product" including name, image, sku, offers (price, currency, availability), aggregateRating.' },
      });
    }
  }

  if (data.types.includes('PARSE_ERROR')) {
    findings.push({
      kind: 'invalid-structured-data',
      severity: 'low',
      title: 'Invalid JSON-LD on the page',
      pageUrl: ctx.url,
      whatBroken: 'A JSON-LD script block on this page contains invalid JSON. Search engines will ignore it.',
      howToVerify: `Open ${ctx.url}, view source, find <script type="application/ld+json">. The content is not valid JSON.`,
      whyItMatters: 'Invalid structured data is silently ignored — same effect as missing it, but easier to fix.',
      techDetails: { suggestedFix: 'Validate the JSON-LD output with Google\'s Rich Results Test or a JSON validator.' },
    });
  }

  return findings;
}
