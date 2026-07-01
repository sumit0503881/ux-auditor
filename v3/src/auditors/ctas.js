// Non-clickable apparent CTA detection.
// Find elements that look clickable (image-bearing + cursor:pointer in ancestor chain,
// not inside an <a>) and click each. If clicking has no effect on URL/DOM/modal,
// the element is a "non-clickable apparent CTA" — visible to the customer but dead.

import { fingerprint, diffFingerprints, clickHadEffect } from '../core/fingerprint.js';
import { dismissModals } from '../core/navigate.js';

export const NAME = 'ctas';

const MAX_CANDIDATES = 8;

async function findCandidates(page) {
  return await page.evaluate(() => {
    const out = [];
    let idx = 0;
    for (const el of document.querySelectorAll('div, section, span, [role="button"], [role="link"], button')) {
      try {
        const r = el.getBoundingClientRect();
        if (r.width < 200 || r.height < 80) continue;
        if (el.closest('a[href]')) continue;
        if (!el.querySelector('img')) continue;
        let cur = el, hasPointer = false;
        for (let i = 0; i < 5 && cur; i++) {
          if (getComputedStyle(cur).cursor === 'pointer') { hasPointer = true; break; }
          cur = cur.parentElement;
        }
        if (!hasPointer) continue;
        const img = el.querySelector('img');
        const ir = img.getBoundingClientRect();
        if (ir.width < 100 || ir.height < 60) continue;
        const ariaLabel = el.getAttribute('aria-label') || '';
        if (/cart|menu|close|nav|profile|account|wishlist|search/i.test(ariaLabel)) continue;
        el.setAttribute('data-cta-test-id', String(idx));
        out.push({
          idx,
          x: r.left, y: r.top, w: r.width, h: r.height,
          imgSrc: img.src || img.currentSrc || '',
          imgAlt: img.alt || '',
          innerText: (el.innerText || '').trim().slice(0, 100),
        });
        idx++;
        if (idx >= 12) break;
      } catch {}
    }
    return out;
  }).catch(() => []);
}

export async function run(page, ctx) {
  const candidates = await findCandidates(page);
  const findings = [];
  let testedCount = 0;

  for (const c of candidates) {
    if (testedCount >= MAX_CANDIDATES) break;
    testedCount++;

    let outcome = { clickable: null, error: null };
    try {
      const before = await fingerprint(page);
      const sel = `[data-cta-test-id="${c.idx}"]`;
      await page.click(sel, { timeout: 4000, force: true });
      await page.waitForTimeout(2200);
      const after = await fingerprint(page);
      const diff = diffFingerprints(before, after);
      outcome.clickable = clickHadEffect(diff);

      if (diff.urlChanged) {
        // Navigate back so we can keep testing other candidates
        await page.goto(ctx.url, { waitUntil: 'domcontentloaded' }).catch(() => {});
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(2000);
        await dismissModals(page);
        // Re-mark candidates for subsequent tests would require re-querying.
        // For simplicity we stop here; subsequent candidates on this page are skipped.
        if (outcome.clickable) break;
      } else if (diff.modalOpened) {
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(400);
      }
    } catch (e) {
      outcome.error = e.message;
      continue;
    }

    if (outcome.clickable === false) {
      const desc = c.innerText
        ? `the element "${c.innerText.slice(0, 60)}"`
        : `a banner image (${c.imgAlt || 'no alt text'})`;
      findings.push({
        kind: 'non-clickable-cta',
        severity: 'high',
        title: 'A banner / image looks clickable but does nothing',
        pageUrl: ctx.url,
        whatBroken: `On this page, ${desc} looks clickable — when you hover over it your cursor turns into a pointer (the universal "I'm clickable" signal). But clicking it does nothing: the URL doesn't change, no modal opens, nothing visibly happens. The customer sees a broken-feeling experience.`,
        howToVerify: `Open ${ctx.url}. Move your cursor over the large promotional element near the top of the page (alt: "${c.imgAlt || ''}"). The cursor turns into a pointer. Click. Nothing happens.`,
        whyItMatters: 'A hero/banner that doesn\'t click through is a wasted promotional placement and breaks customer trust. Customers expect prominent banners to take them to a sale, collection, or product.',
        screenshot: ctx.screenshot || null,
        techDetails: {
          imgSrc: c.imgSrc,
          alt: c.imgAlt,
          suggestedFix: 'Wrap the banner element in <a href="…"> pointing to the destination, OR add an onclick handler that navigates programmatically. Currently the cursor:pointer style is set but no click handler is bound.',
        },
        meta: { bbox: { x: c.x, y: c.y, w: c.w, h: c.h } },
      });
    }
  }
  return findings;
}
