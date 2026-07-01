// Mixed-content detection: http:// asset references on an https:// page.
// Browsers block these (or warn loudly), so the customer's experience can break silently.

export const NAME = 'mixed-content';

export async function run(page, ctx) {
  if (!ctx.url.startsWith('https://')) return [];
  const insecureRefs = await page.evaluate(() => {
    const refs = [];
    const collect = (sel, attr, kind) => {
      for (const el of document.querySelectorAll(sel)) {
        const v = el.getAttribute(attr) || '';
        if (v.startsWith('http://')) refs.push({ kind, attr, value: v.slice(0, 200) });
      }
    };
    collect('img[src]', 'src', 'image');
    collect('script[src]', 'src', 'script');
    collect('link[href]', 'href', 'stylesheet');
    collect('iframe[src]', 'src', 'iframe');
    collect('source[src]', 'src', 'media');
    collect('a[href]', 'href', 'link');
    return refs;
  }).catch(() => []);

  if (!insecureRefs.length) return [];

  // Group by kind
  const grouped = {};
  for (const r of insecureRefs) {
    grouped[r.kind] = (grouped[r.kind] || 0) + 1;
  }

  const sample = insecureRefs.slice(0, 6).map((r) => `${r.kind}: ${r.value}`).join('; ');
  const isAsset = insecureRefs.some((r) => ['script', 'stylesheet', 'image', 'media'].includes(r.kind));

  return [{
    kind: 'mixed-content',
    severity: isAsset ? 'high' : 'medium',
    title: `Insecure (http://) ${isAsset ? 'assets' : 'links'} on a secure page`,
    pageUrl: ctx.url,
    whatBroken: `${insecureRefs.length} reference(s) on this page point to http:// URLs even though the page itself is https://. Modern browsers block insecure ${isAsset ? 'assets (images/scripts/styles will fail to load)' : 'links (will warn the customer)'}. This can silently break parts of the page.`,
    howToVerify: `Open ${ctx.url} in Chrome or Safari. The browser will show a "Not fully secure" warning in the URL bar. Some images or scripts may not load.`,
    whyItMatters: `Mixed-content warnings damage customer trust ("is this site safe?"). Blocked assets break visual or functional parts of the page silently.`,
    techDetails: {
      counts: grouped,
      examples: sample,
      suggestedFix: 'Update all internal references to use https:// (or protocol-relative //). Audit the catalog/CMS for hard-coded http:// URLs.',
    },
  }];
}
