// Rule-based PM playbook. Maps detected patterns → PM-grade observations and
// hypotheses. Always runs (no API key required). When the AI layer is enabled,
// its output enriches (does not replace) this baseline.

function findChecks(checks, ids) {
  const wanted = new Set(Array.isArray(ids) ? ids : [ids]);
  return checks.filter((c) => wanted.has(c.id));
}
function failed(check) { return check && (check.status === 'fail' || check.status === 'partial'); }

const RULES = [
  // ============ FINDINGS ============
  {
    id: 'no-trust-signals',
    when: (ctx) => {
      const c = findChecks(ctx.checks, 'home-trust-strip')[0];
      return failed(c);
    },
    emit: () => ({
      type: 'FINDING',
      dimension: 'trust_signals',
      severity: 'high',
      title: 'No trust signals on the homepage',
      description: 'No free-delivery, returns-policy, or secure-payment badges visible above the fold. Top consumer apps (Amazon, Flipkart, Myntra, Swiggy) all surface 2-3 trust badges in the header strip.',
      recommendation: 'Add a 3-badge trust strip near the location selector: free delivery threshold, easy returns, secure payments. Roll out homepage-only first and measure first-purchase conversion.',
      dataToValidate: {
        pmHas: 'First-purchase conversion rate by user-acquisition source; cart-abandonment rate at the payment step',
        signifies: 'If first-purchase conversion is below 2-3% or cart abandonment at payment is above 30%, missing trust signals are likely contributing.',
        askPm: [
          'What\'s your first-purchase conversion rate vs. repeat-purchase conversion?',
          'What\'s the abandonment rate at the payment step?',
          'Do you currently use any trust badges anywhere in the funnel?',
        ],
      },
    }),
  },
  {
    id: 'no-products-above-fold',
    when: (ctx) => failed(findChecks(ctx.checks, 'home-products-above-fold')[0]),
    emit: (ctx) => {
      const c = findChecks(ctx.checks, 'home-products-above-fold')[0];
      return {
        type: 'FINDING',
        dimension: 'navigation',
        severity: 'high',
        title: 'No browsing entry points above the fold',
        description: `${c.evidence}. Returning shoppers expect to start browsing immediately; a hero-only homepage costs 10-20% in homepage→category click-through.`,
        recommendation: 'Demote the hero/promo banner to slot 2; surface 4-6 category tiles or trending products above the fold.',
        dataToValidate: {
          pmHas: 'Homepage scroll depth distribution (mobile, last 30 days); homepage→category CTR by tile position',
          signifies: 'If <30% of users scroll past the hero on mobile, the hero is occupying space that should serve repeat shoppers. If category-tile CTR concentrates in the first 1-2 positions, more above-the-fold tiles will help.',
          askPm: [
            'What % of homepage sessions on mobile scroll past the hero?',
            'What\'s the click-through rate on the IPL/promo banner vs. category tiles below it?',
            'What\'s the click-through rate of category tile #1, #2, #3, etc.?',
          ],
        },
      };
    },
  },
  {
    id: 'no-reorder-widget',
    when: (ctx) => failed(findChecks(ctx.checks, 'home-reorder-or-recent')[0]),
    emit: () => ({
      type: 'FINDING',
      dimension: 'trust_signals',
      severity: 'high',
      title: 'No "Reorder" or "Recently viewed" widget',
      description: 'Reorder and recently-viewed widgets drive 20-40% of revenue in mature e-commerce (Blinkit, BigBasket, Amazon). Repeat shoppers should not have to re-search for items they\'ve already bought.',
      recommendation: 'For logged-in users with order history, surface a "Buy again" rail above the category strip. For logged-out users, surface "Recently viewed" from local storage.',
      dataToValidate: {
        pmHas: 'Repeat-purchase rate; % of orders containing a previously-bought SKU',
        signifies: 'If repeat-purchase rate is <40% or DAU is mostly returning users yet they re-search every time, the reorder widget is a high-leverage feature.',
        askPm: [
          'What % of orders are from returning vs. first-time customers?',
          'What % of orders contain a SKU the customer has bought before?',
          'How long does an average returning customer take to re-locate a frequently-bought item?',
        ],
      },
    }),
  },
  {
    id: 'analytics-broken',
    when: (ctx) => failed(findChecks(ctx.checks, 'analytics-loads-cleanly')[0]),
    emit: (ctx) => {
      const c = findChecks(ctx.checks, 'analytics-loads-cleanly')[0];
      return {
        type: 'FINDING',
        dimension: 'observability',
        severity: 'critical',
        title: 'Analytics is silently broken',
        description: `${c.evidence}. Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization work cannot be evidence-based.`,
        recommendation: 'Whitelist the analytics domains in the Content-Security-Policy `connect-src` (and `script-src` if those are blocked too). Then verify in DevTools → Console that no CSP violations occur on a fresh load. Confirm event volume in GA / Amplitude matches expected DAU.',
        dataToValidate: {
          pmHas: 'GA / Amplitude event volume per day; backend session count for comparison',
          signifies: 'If GA shows <50% of the backend session count, analytics is broken at scale. If GA matches backend, only some events are blocked.',
          askPm: [
            'What\'s your DAU in GA/Amplitude vs. backend session logs? (Big gap = analytics broken.)',
            'Which analytics tools are wired up?',
            'When did you last validate event volume against server-side data?',
          ],
        },
      };
    },
  },
  {
    id: 'broken-product-images',
    when: (ctx) => failed(findChecks(ctx.checks, 'images-load')[0]),
    emit: (ctx) => {
      const c = findChecks(ctx.checks, 'images-load')[0];
      return {
        type: 'FINDING',
        dimension: 'card_design',
        severity: 'high',
        title: 'Product / promo images failing to load',
        description: `${c.evidence}. Broken images are the most damaging customer-visible defect — users skip products they can\'t see.`,
        recommendation: 'Identify which CDN(s) are returning errors (see appendix URLs). Fix at the catalog/CDN level. Add a frontend image-load failure telemetry hook so this regression never goes unnoticed again.',
        dataToValidate: {
          pmHas: 'Image-load failure rate (Sentry or custom logging)',
          signifies: 'If failure rate >0.5% across all sessions, real customers are seeing this at scale.',
          askPm: [
            'Do you track frontend image-load failures? Daily failure rate by CDN?',
            'Has a SKU been recently delisted whose image URL is now 404?',
            'Are there any product-impression CTR anomalies for the affected SKUs?',
          ],
        },
      };
    },
  },
  {
    id: 'high-cls',
    when: (ctx) => {
      const cls = ctx.maxCls || 0;
      return cls > 0.25;
    },
    emit: (ctx) => ({
      type: 'FINDING',
      dimension: 'mobile_ux',
      severity: 'high',
      title: `Severe layout shift (CLS up to ${ctx.maxCls.toFixed(2)})`,
      description: `Worst page CLS is ${ctx.maxCls.toFixed(2)} — ${(ctx.maxCls / 0.1).toFixed(1)}× the Google "good" threshold of 0.1. The page is jumping during load. Users mistap because content shifts under their finger.`,
      recommendation: 'Reserve space for hero images (set width+height attrs), preload web fonts, avoid late-injecting content above existing content. Run Chrome DevTools → Performance → Layout Shift Regions to find the worst offenders.',
      dataToValidate: {
        pmHas: 'Rage-click rate per page; top pages by mistap; conversion-rate-by-CLS-bucket from RUM',
        signifies: 'Pages with high rage-click rate AND high CLS are top-priority. Pages with high CLS but low rage-click rate may not be hurting conversion.',
        askPm: [
          'Top 5 pages by rage-click rate?',
          'Do you correlate CLS measurements with conversion rate?',
          'Which pages have you fixed for CLS in the last quarter?',
        ],
      },
    }),
  },
  {
    id: 'no-cart-on-cards',
    when: (ctx) => failed(findChecks(ctx.checks, 'cards-show-cta')[0]),
    emit: () => ({
      type: 'FINDING',
      dimension: 'card_design',
      severity: 'medium',
      title: 'No Add-to-Cart on listing cards',
      description: 'Users have to tap a card → land on the PDP → tap Add. Direct-on-card CTA removes 1-2 taps and lifts add-to-cart rate by 15-25% (industry benchmark, Flipkart/Myntra).',
      recommendation: 'Add an Add-to-Cart button on listing-page cards. For variants (size/colour), keep the PDP for now and add a quick-view modal as v2.',
      dataToValidate: {
        pmHas: 'Card-tap → PDP → Add-to-Cart funnel',
        signifies: 'If card-tap-to-add rate is below 5%, direct CTA on cards will likely lift it.',
        askPm: [
          'What % of card taps lead to an Add-to-Cart event?',
          'How many users return to the listing after viewing a PDP without adding?',
        ],
      },
    }),
  },
  {
    id: 'no-delivery-estimate',
    when: (ctx) => failed(findChecks(ctx.checks, 'cards-show-delivery-estimate')[0]),
    emit: () => ({
      type: 'FINDING',
      dimension: 'trust_signals',
      severity: 'high',
      title: 'No delivery estimate visible',
      description: 'Delivery time is a top-3 conversion driver in Indian e-commerce (Blinkit "10 min", Swiggy "30 min", Amazon "tomorrow"). Without it, shoppers don\'t know when their order will arrive.',
      recommendation: 'Show delivery ETA on the product card and on the cart screen, scoped to the user\'s pincode. If next-day, say "Tomorrow"; if quick-commerce, show minutes.',
      dataToValidate: {
        pmHas: 'Cart-to-order conversion rate; cart abandonment rate',
        signifies: 'If cart abandonment is high (>60%), missing delivery info is a likely contributor.',
        askPm: [
          'Cart-to-order conversion rate for the past 30 days?',
          'Most-cited reason for cart abandonment in surveys?',
        ],
      },
    }),
  },
  {
    id: 'small-tap-targets',
    when: (ctx) => {
      const c = findChecks(ctx.checks, 'mobile-tap-targets')[0];
      return c && c.status === 'fail';
    },
    emit: (ctx) => {
      const c = findChecks(ctx.checks, 'mobile-tap-targets')[0];
      return {
        type: 'FINDING',
        dimension: 'mobile_ux',
        severity: 'medium',
        title: 'Many tap targets below 44×44 px',
        description: `${c.evidence}. Mistaps are an invisible conversion drain — the user thinks they tapped Add to Cart, actually got the wishlist heart, gives up.`,
        recommendation: 'Increase padding (not just margin) on icon-buttons. Aim for 44×44 minimum on every tappable element on mobile.',
        dataToValidate: {
          pmHas: 'Rage-click rate; tap-error rate per page',
          signifies: 'If specific buttons see >5% rage-clicks, they\'re too small.',
          askPm: ['Top 5 elements by rage-click rate?'],
        },
      };
    },
  },

  // ============ HYPOTHESES ============
  {
    id: 'hypothesis-hero-vs-categories',
    when: (ctx) => {
      const c1 = findChecks(ctx.checks, 'home-products-above-fold')[0];
      return failed(c1);
    },
    emit: () => ({
      type: 'HYPOTHESIS',
      dimension: 'navigation',
      title: 'Test: hero-only homepage vs. categories-first',
      current_state: 'Variant A — current: large hero/promo banner occupies most of above-the-fold; categories or products are below the fold.',
      proposed_change: 'Variant B — categories-first: 4-6 category tiles or trending products above the fold; hero/promo demoted to slot 2.',
      metric_to_measure: 'Homepage → category click-through rate, homepage scroll depth, time-to-first-add-to-cart',
      ab_test_design: {
        hypothesis_statement: 'If we surface category tiles above the fold instead of the hero banner, homepage→category CTR will increase by 15-25% and time-to-first-add-to-cart will decrease.',
        sample_size: '~5,000 unique homepage sessions per variant (mobile + desktop combined)',
        duration: '7-14 days, ideally including a weekend',
        success_criteria: 'Variant B ships if homepage→category CTR +10% with no regression in promo-banner conversion',
      },
      dataToValidate: {
        pmHas: 'Homepage scroll-depth distribution, category-tile CTR by position, hero-banner CTR',
        signifies: 'If <30% of users scroll past the hero, B will likely win. If hero CTR is >5% (high), demoting it has a real cost — design carefully.',
        askPm: [
          'What % of homepage sessions on mobile scroll past the hero?',
          'CTR on the IPL/promo banner vs. category tiles below it?',
          'CTR by category-tile position (1st, 2nd, 3rd…)?',
        ],
      },
    }),
  },
  {
    id: 'hypothesis-trust-strip',
    when: (ctx) => failed(findChecks(ctx.checks, 'home-trust-strip')[0]),
    emit: () => ({
      type: 'HYPOTHESIS',
      dimension: 'trust_signals',
      title: 'Test: add a 3-badge trust strip on homepage header',
      current_state: 'Variant A — current: no trust badges visible above the fold.',
      proposed_change: 'Variant B — three-badge trust strip near the location selector: ⚡ Free delivery above ₹X · ↩️ Easy returns · 🔒 Secure payments.',
      metric_to_measure: 'First-purchase conversion rate (new users only), checkout abandonment at payment step',
      ab_test_design: {
        hypothesis_statement: 'If we show trust badges on the homepage, first-purchase conversion will increase by 5-10% (industry norm for adding trust signals).',
        sample_size: '~10,000 new-user homepage visits per variant',
        duration: '14 days minimum to capture full new-user purchase cycle',
        success_criteria: 'Variant B ships if first-purchase conversion +3% with statistical significance and no regression in repeat-user metrics',
      },
      dataToValidate: {
        pmHas: 'First-purchase conversion rate by acquisition source; payment-step abandonment',
        signifies: 'High payment-step abandonment (>30%) often correlates with weak trust signals.',
        askPm: [
          'First-purchase vs. repeat-purchase conversion rate?',
          'Abandonment rate at the payment step?',
          'Have you ever tested adding/removing trust badges historically?',
        ],
      },
    }),
  },
  {
    id: 'hypothesis-cart-cta-on-cards',
    when: (ctx) => failed(findChecks(ctx.checks, 'cards-show-cta')[0]),
    emit: () => ({
      type: 'HYPOTHESIS',
      dimension: 'card_design',
      title: 'Test: Add-to-Cart button on listing cards',
      current_state: 'Variant A — current: card → PDP → Add to Cart (3 taps).',
      proposed_change: 'Variant B — Add-to-Cart button directly on listing card (1 tap). PDP still available.',
      metric_to_measure: 'Add-to-cart rate per session, cart-to-checkout conversion, time-to-cart',
      ab_test_design: {
        hypothesis_statement: 'If we add a direct CTA on listing cards, add-to-cart rate per session will increase 15-25% with no regression in PDP-time-on-page.',
        sample_size: '~8,000 listing-page sessions per variant',
        duration: '7-14 days',
        success_criteria: 'Variant B ships if add-to-cart rate +10% AND cart-to-checkout conversion does not decline (no false-add behaviour)',
      },
      dataToValidate: {
        pmHas: 'Funnel: card-tap → PDP-view → add-to-cart, time-on-PDP distribution',
        signifies: 'If users frequently bounce from PDP without adding, the friction of the extra tap is real. If PDP time is high (research-mode), direct-add may not help.',
        askPm: [
          'Funnel: card-tap → PDP → add-to-cart rate?',
          'Median time on PDP before add-to-cart?',
          'PDP bounce rate?',
        ],
      },
    }),
  },
];

export function runPlaybook(checks, perfMax) {
  const ctx = {
    checks: checks || [],
    maxCls: perfMax?.cls || 0,
    maxLcp: perfMax?.lcp || 0,
  };
  const out = [];
  for (const r of RULES) {
    try {
      if (r.when(ctx)) out.push(r.emit(ctx));
    } catch {}
  }
  return out;
}
