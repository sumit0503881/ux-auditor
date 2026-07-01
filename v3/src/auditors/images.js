// Strict broken-image detection.
// After slow-scroll + force-eager + decode (handled in navigate.js),
// any image still showing naturalWidth=0 is checked via HEAD.

import { fetchHead } from '../core/helpers.js';

export const NAME = 'images';

export async function run(page, ctx) {
  const candidates = await page.evaluate(() => {
    return [...document.querySelectorAll('img')]
      .map((i) => {
        const r = i.getBoundingClientRect();
        return {
          src: i.currentSrc || i.src || '',
          alt: i.alt || '',
          x: r.left, y: r.top, w: r.width, h: r.height,
          natural: i.naturalWidth, complete: i.complete,
        };
      })
      .filter((i) => i.src && i.complete && i.natural === 0 && i.w > 50 && i.h > 50);
  }).catch(() => []);

  const findings = [];
  for (const c of candidates.slice(0, 25)) {
    const head = await fetchHead(c.src, ctx.timeouts?.head || 8000);
    if (head.ok) continue; // false positive — image actually loads server-side
    const visibleHere = c.y > 0 && c.y < (ctx.viewportHeight || 900);
    findings.push({
      kind: 'broken-image',
      severity: visibleHere ? 'high' : 'medium',
      title: `Broken image on ${ctx.label}`,
      pageUrl: ctx.url,
      whatBroken: `An image (alt: "${c.alt || '(no alt text)'}") fails to load. The customer sees a broken-image placeholder where the image should appear.`,
      howToVerify: `Open ${ctx.url} in a browser. Look for an image area${c.alt ? ` near "${c.alt}"` : ''} that is empty or showing a broken-image icon.`,
      whyItMatters: visibleHere
        ? 'A broken image visible above the fold lowers trust on first impression and, on product cards, directly hurts conversion.'
        : 'A broken image lowers trust and may hide content the customer was looking for.',
      screenshot: ctx.screenshot || null,
      techDetails: {
        url: c.src,
        status: head.status,
        cause: head.error ? `Network error: ${head.error}` : `HEAD returned ${head.status}.`,
        suggestedFix: 'Check the asset on the CDN. Either restore the file, update the catalog reference, or add a fallback image.',
      },
      meta: { bbox: { x: c.x, y: c.y, w: c.w, h: c.h }, alt: c.alt },
    });
  }
  return findings;
}
