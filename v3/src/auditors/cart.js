// Cart-flow auditor — the highest-revenue path.
// On a category page: click the first product card → arrive at PDP → click
// "Add to Cart" → wait for confirmation (toast, modal, count update, or
// navigation to cart) → if needed, navigate to /cart → verify the cart
// page shows at least one item.

import { fingerprint, diffFingerprints } from '../core/fingerprint.js';
import { navigateAndPrepare } from '../core/navigate.js';

export const NAME = 'cart';

export async function run(page, ctx) {
  // Only run on category pages — they have product cards we can click
  const isCategoryPage = /\/categor(y|ies)/i.test(ctx.url);
  if (!isCategoryPage) return [];

  const findings = [];

  // Step 1: click the first product card → PDP
  let pdpUrl = null;
  try {
    const before = page.url();
    const cards = await page.locator('div.bg-gray-50, [class*="product"]').all().catch(() => []);
    for (const card of cards.slice(0, 6)) {
      try {
        const txt = (await card.innerText()).trim();
        if (!/₹|Rs\.?/i.test(txt)) continue;
        await card.scrollIntoViewIfNeeded();
        await card.click({ timeout: 3000 });
        await page.waitForTimeout(2500);
        if (page.url() !== before && /products?\//i.test(page.url())) {
          pdpUrl = page.url();
          break;
        }
      } catch {}
    }
  } catch {}

  if (!pdpUrl) {
    // Couldn't reach a PDP — stop here without flagging (might just be empty category)
    return findings;
  }

  // Step 2: find Add to Cart button on PDP and click
  const buttonCount = await page.locator('button:has-text("Add to Cart"), button:has-text("ADD TO CART"), button:has-text("Add to cart"), button:has-text("ADD"), [role="button"]:has-text("Add to Cart")').count().catch(() => 0);
  if (buttonCount === 0) {
    findings.push({
      kind: 'cart-no-add-button',
      severity: 'high',
      title: '"Add to Cart" button not visible on PDP',
      pageUrl: pdpUrl,
      whatBroken: `On the product detail page we could not find an obvious "Add to Cart" button. Without it, the customer cannot add the item to a cart at all.`,
      howToVerify: `Open ${pdpUrl}. Look for an "Add to Cart" or similar button. It is not present (or has different text we couldn't match).`,
      whyItMatters: 'No Add-to-Cart = no purchase. This is the most direct conversion-killer possible.',
      techDetails: { suggestedFix: 'Verify the PDP template renders the Add-to-Cart button. If it uses non-standard text, consider standardising.' },
    });
    return findings;
  }

  let addClicked = false;
  let addEffect = null;
  try {
    const beforeAdd = await fingerprint(page);
    const btn = page.locator('button:has-text("Add to Cart"), button:has-text("ADD TO CART"), button:has-text("Add to cart")').first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click({ timeout: 4000 });
    addClicked = true;
    await page.waitForTimeout(2500);
    const afterAdd = await fingerprint(page);
    addEffect = diffFingerprints(beforeAdd, afterAdd);
  } catch (e) {
    // Add-to-Cart click failed
    findings.push({
      kind: 'cart-add-click-failed',
      severity: 'critical',
      title: 'Clicking "Add to Cart" throws an error',
      pageUrl: pdpUrl,
      whatBroken: `On the product detail page, clicking "Add to Cart" produced an error before the action completed (${e.message}). This means at least some customers cannot add this product to the cart at all.`,
      howToVerify: `Open ${pdpUrl}. Click "Add to Cart". An error or unresponsive state occurs.`,
      whyItMatters: 'A failing Add-to-Cart is a complete conversion blocker for any product affected.',
      techDetails: { error: e.message, suggestedFix: 'Check JavaScript errors in browser console. Likely an exception in the cart handler.' },
    });
    return findings;
  }

  // If clicking did nothing visible, flag it
  if (addEffect && !addEffect.urlChanged && !addEffect.modalOpened && !addEffect.bodyChanged && !addEffect.heightChanged) {
    findings.push({
      kind: 'cart-add-silent',
      severity: 'high',
      title: '"Add to Cart" appears to do nothing',
      pageUrl: pdpUrl,
      whatBroken: `Clicked "Add to Cart" on the PDP. No confirmation toast, no modal, no cart-icon update, no navigation. From the customer's perspective, nothing happened — yet the item may or may not have been added.`,
      howToVerify: `Open ${pdpUrl}. Click "Add to Cart". Watch the page. There is no visible confirmation.`,
      whyItMatters: 'Silent Add-to-Cart leaves the customer unsure if the action worked. They may click again (duplicate item) or abandon.',
      techDetails: { suggestedFix: 'Show a toast/snackbar confirmation, or update the cart-icon count visibly, or briefly highlight the item in the corner cart preview.' },
    });
  }

  // Step 3: visit /cart and verify items
  try {
    const origin = new URL(pdpUrl).origin;
    const cartUrl = origin + '/cart';
    await navigateAndPrepare(page, cartUrl, { skipSlowScroll: false, pincode: ctx.pincode });

    const cartState = await page.evaluate(() => {
      const text = (document.body?.innerText || '').toLowerCase();
      const isEmpty = /your cart is empty|cart is empty|no items in cart|empty cart/.test(text);
      const productImages = [...document.querySelectorAll('img')].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width > 50 && r.height > 50;
      }).length;
      const hasCheckout = /proceed to checkout|checkout|place order/i.test(text);
      return { isEmpty, productImages, hasCheckout, bodyLen: (document.body?.innerText || '').length };
    }).catch(() => ({ isEmpty: false, productImages: 0, hasCheckout: false, bodyLen: 0 }));

    if (cartState.isEmpty) {
      // Cart is empty even though we just added — silent failure
      findings.push({
        kind: 'cart-add-not-persisted',
        severity: 'critical',
        title: 'Item added to cart does not appear in the cart',
        pageUrl: cartUrl,
        whatBroken: `We clicked "Add to Cart" on a product, then visited the cart page. The cart shows as empty. The Add-to-Cart action either failed silently or didn't persist. This is a complete conversion blocker.`,
        howToVerify: `Open any product page on this site, click "Add to Cart", then go to /cart. The cart will be empty.`,
        whyItMatters: 'A cart that doesn\'t store items is the worst possible conversion failure — customers cannot complete a purchase.',
        techDetails: { pdpUrl, cartUrl, suggestedFix: 'Check the Add-to-Cart API call in the browser network tab. Verify cart-state persistence (cookie / localStorage / server session).' },
      });
    } else if (!cartState.hasCheckout) {
      findings.push({
        kind: 'cart-no-checkout-cta',
        severity: 'high',
        title: 'Cart page has no visible "Proceed to checkout" CTA',
        pageUrl: cartUrl,
        whatBroken: `The cart page contains items but we could not find a "Proceed to checkout" or "Place order" button. The customer reached the cart but cannot move forward.`,
        howToVerify: `Open /cart with items in it. Look for a checkout button. None is visible.`,
        whyItMatters: 'Checkout is the next step. Missing the CTA halts the purchase flow.',
        techDetails: { suggestedFix: 'Surface a primary "Proceed to Checkout" button at the bottom of the cart and on a sticky footer.' },
      });
    }
  } catch (e) { /* couldn't reach /cart, skip */ }

  return findings;
}
