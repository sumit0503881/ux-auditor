// Empty-state auditor — site-wide.
// Visit /cart (with empty cart) and check whether the empty state has recovery
// options (browse popular, recent items, recommendations) or is a dead end.

import { navigateAndPrepare } from '../core/navigate.js';

export const NAME = 'empty-states';

export async function run(page, ctx) {
  if (!ctx.runOnce) return [];

  const findings = [];
  const origin = (() => { try { return new URL(ctx.url).origin; } catch { return null; } })();
  if (!origin) return [];

  const cartUrl = origin + '/cart';
  try {
    await navigateAndPrepare(page, cartUrl, { pincode: ctx.pincode });
    const state = await page.evaluate(() => {
      const text = (document.body?.innerText || '').toLowerCase();
      const isEmpty = /cart is empty|no items|empty cart|your bag is empty/.test(text);
      const hasShopNow = /shop now|continue shopping|browse|explore products|start shopping/.test(text);
      const hasProducts = [...document.querySelectorAll('img')].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width > 80 && r.height > 80;
      }).length > 3;
      return { isEmpty, hasShopNow, hasProducts };
    }).catch(() => ({ isEmpty: false, hasShopNow: false, hasProducts: false }));

    if (state.isEmpty && !state.hasShopNow && !state.hasProducts) {
      findings.push({
        kind: 'cart-empty-dead-end',
        severity: 'medium',
        title: 'Empty-cart page is a dead end',
        pageUrl: cartUrl,
        whatBroken: `When the cart is empty, this page shows "your cart is empty" but offers no way forward — no "Shop now" button, no popular products, no recommendations. The customer is stranded.`,
        howToVerify: `Open ${cartUrl} with no items in your cart. The page tells you the cart is empty but offers no path to start shopping.`,
        whyItMatters: 'Empty-state pages are conversion opportunities, not dead ends. Show "Shop popular products", "Recently viewed", or "Best of <category>" to keep the customer engaged.',
        techDetails: { suggestedFix: 'Update the empty-cart template to include a primary "Shop now" CTA + a 6-product popular/trending rail.' },
      });
    }
  } catch (e) { /* skip */ }

  return findings;
}
