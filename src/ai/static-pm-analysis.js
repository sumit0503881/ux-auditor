// One-time, hand-curated PM observations for known buyer apps.
// Derived from manual review of homepage screenshots.
// These get mixed into the report whenever the named app is audited and the
// AI layer is disabled. With API key on, the live AI output replaces these.

const STATIC = {
  'Hamara Mall': {
    summary: 'Hamara Mall positions itself as a multi-category mall, but the homepage hero is dominated by an IPL gaming carousel that doesn\'t communicate any shopping value above the fold. Trust signals are absent and category identity is mixed (Skincare, Grocery, and Financial Services are surfaced as peers).',
    findings: [
      {
        type: 'FINDING',
        dimension: 'navigation',
        severity: 'high',
        title: 'IPL gaming hero dominates the homepage',
        description: 'The "Pick Your Side / Back your team & win coupons" gaming banner takes ~60% of the viewport on desktop and mobile. The CTA is "Tap Here to Get Started" for a game, not for shopping. No products or category tiles are visible above the fold.',
        recommendation: 'Move products/categories above the fold. Demote the IPL banner to slot 2 or remove it entirely after the IPL season. Add a clear primary identity for the homepage (multi-category mall, fashion-first, or grocery-first).',
        dataToValidate: {
          pmHas: 'Homepage scroll-depth, hero-CTR, time-to-first-category-tap',
          signifies: 'Low scroll-past-hero rates (<30%) mean the hero is a barrier, not an asset.',
          askPm: ['Scroll-past-hero rate on mobile?', 'IPL banner CTR vs. category-strip CTR?'],
        },
      },
      {
        type: 'FINDING',
        dimension: 'trust_signals',
        severity: 'high',
        title: 'No trust signals on homepage',
        description: 'Above the fold, no delivery time, no free-delivery threshold, no return-policy hint, no rating/review snippet. New users have no signal that this is a trustworthy place to shop.',
        recommendation: 'Add a 3-badge trust strip near the location selector: free delivery / easy returns / secure payments. Compare against DigiHaat\'s "Low Commissions / No Hidden Charges / No Surge Pricing" pattern.',
        dataToValidate: {
          pmHas: 'First-purchase conversion rate, payment-step abandonment',
          signifies: 'If first-purchase conversion is <2% and payment abandonment is >30%, missing trust signals are a likely contributor.',
          askPm: ['First-purchase conversion rate by acquisition source?', 'Payment-step abandonment rate?'],
        },
      },
      {
        type: 'FINDING',
        dimension: 'navigation',
        severity: 'medium',
        title: 'Category identity is mixed',
        description: 'Below the IPL banner, "Summer Skincare", "Grocery", and "Financial Services" appear as peer category tiles. Financial Services next to Grocery dilutes the marketplace narrative — is this a shopping app or a super-app?',
        recommendation: 'Pick a primary identity (multi-category mall is fine). Group secondary services (Financial Services, etc.) under a clearly-labelled secondary section, not as peers to grocery.',
        dataToValidate: {
          pmHas: 'Click-through by category tile; category-tile order experiments if any',
          signifies: 'If Financial Services CTR is very low, the tile is wasting prime real-estate.',
          askPm: ['Per-tile homepage CTR? Are Financial Services tiles tested elsewhere in the funnel?'],
        },
      },
      {
        type: 'FINDING',
        dimension: 'navigation',
        severity: 'medium',
        title: 'Search is not prominent on desktop',
        description: 'On desktop, the search field has no smart placeholder (e.g., "Search for paneer", "Search 10,000+ products") — just a plain field. Mobile is better.',
        recommendation: 'Add a rotating placeholder hint (top-searched items) on desktop and mobile.',
        dataToValidate: {
          pmHas: 'Search-bar activation rate (% of homepage sessions that use search)',
          signifies: 'If activation is <15%, search is under-leveraged and a smart placeholder may help.',
          askPm: ['Search activation rate? Top searches by frequency?'],
        },
      },
    ],
    hypotheses: [
      {
        type: 'HYPOTHESIS',
        dimension: 'navigation',
        title: 'Test: replace IPL hero with categories-first homepage',
        current_state: 'Variant A — current: IPL gaming carousel ("Pick Your Side / Tap Here to Get Started") occupies above-the-fold.',
        proposed_change: 'Variant B — top 4-6 categories as large tiles above the fold (Grocery, Fashion, Electronics, Skincare). IPL banner demoted to slot 2 with a shopping framing ("Up to 80% off cricket merchandise").',
        metric_to_measure: 'Homepage → category CTR, time-to-first-add-to-cart, sessions-with-purchase',
        ab_test_design: {
          hypothesis_statement: 'Categories-first homepage will increase homepage→category CTR by 20-30% and reduce time-to-first-add-to-cart by 15%.',
          sample_size: '~5,000 unique homepage sessions per variant',
          duration: '7-14 days, including at least one weekend',
          success_criteria: 'Variant B ships if homepage→category CTR +15% with no regression in purchase rate',
        },
        dataToValidate: {
          pmHas: 'Homepage scroll-depth distribution, hero CTR, category-tile CTR by position',
          signifies: 'If <30% of mobile users scroll past the IPL hero, B will likely win. If IPL CTR is >5%, demoting it has cost — keep a banner version, just not above the fold.',
          askPm: [
            'Mobile homepage scroll-past-hero rate?',
            'IPL banner CTR vs. category-strip CTR?',
            'Has Hamara Mall ever A/B tested homepage layout before?',
          ],
        },
      },
      {
        type: 'HYPOTHESIS',
        dimension: 'trust_signals',
        title: 'Test: add a 3-badge trust strip',
        current_state: 'Variant A — no trust badges on homepage.',
        proposed_change: 'Variant B — sticky trust strip near header: ⚡ Free delivery on orders above ₹499 · ↩️ 7-day easy returns · 🔒 Secure payments.',
        metric_to_measure: 'First-purchase conversion rate (new users), payment-step abandonment',
        ab_test_design: {
          hypothesis_statement: 'Adding trust badges will lift first-purchase conversion by 5-10% (industry norm for new-user trust signals).',
          sample_size: '~10,000 new-user homepage sessions per variant',
          duration: '14 days minimum',
          success_criteria: 'Variant B ships if first-purchase conversion +3% with significance and no regression on repeat users',
        },
        dataToValidate: {
          pmHas: 'First-purchase conversion by acquisition channel, payment-step abandonment',
          signifies: 'If payment-step abandonment is >30%, the trust gap is meaningful.',
          askPm: ['First-purchase conversion rate?', 'Payment-step abandonment %?', 'Any prior trust-badge experiments?'],
        },
      },
    ],
    quick_wins: [
      'Add `<html lang="en">` (1-line fix; SEO + a11y)',
      'Whitelist analytics domains in CSP `connect-src` so GA/Amplitude resume reporting',
      'Remove duplicate `<h1>` tags on the homepage (use `<h2>` for the second)',
      'Add a meta description to the homepage (currently 57 chars; recommend 120-160)',
      'Set explicit width/height on hero/banner images to reduce CLS (currently 0.83 — 8× the Google "good" threshold)',
    ],
  },
  'DigiHaat': {
    summary: 'DigiHaat has a strong food-first identity and excellent trust signals ("Low Commissions / No Hidden Charges / No Surge Pricing") above the fold. Homepage layout is more conversion-friendly than peers, but the cuisine grid is dense and the location string on mobile shows raw seller-address text instead of a clean user-area label.',
    findings: [
      {
        type: 'FINDING',
        dimension: 'navigation',
        severity: 'high',
        title: 'Mobile location pill shows raw seller address',
        description: 'On mobile, the location label reads "Other / AMDA Building, 7/6 Siri Fort Institutional…" (truncated). Looks like raw seller-address data leaking into the user\'s location label. Customer-facing bug.',
        recommendation: 'Display the user\'s area name + pincode (e.g., "Siri Fort, 110049"), not the seller\'s address. If the user hasn\'t set a location, show "Set delivery location" with a clear pin icon.',
        dataToValidate: {
          pmHas: 'Location-pill tap rate; how many users explicitly change location vs. accept default',
          signifies: 'If users tap the pill at high rate, they\'re likely confused or unhappy with the default. If they ignore it, it\'s a passive bug but still customer-visible.',
          askPm: ['Location-pill tap rate on mobile?', 'How many users change location at session start?'],
        },
      },
      {
        type: 'FINDING',
        dimension: 'card_design',
        severity: 'medium',
        title: 'Cuisine grid is dense (16 tiles) on desktop',
        description: 'The "What\'s on your mind today?" grid shows 16 cuisine tiles in a single horizontal scroll on desktop. Decision fatigue — users may bounce. Mobile is more digestible.',
        recommendation: 'Test 8 most-tapped cuisines + "View All" link. Order by user\'s likely preference (location, time of day, prior orders).',
        dataToValidate: {
          pmHas: 'Per-tile cuisine CTR; how often "View All" is used vs. direct tile taps',
          signifies: 'If CTR concentrates on the first 4-6 tiles, the rest are wasted screen space.',
          askPm: ['CTR by cuisine tile position?', 'Is the cuisine grid personalized or static?'],
        },
      },
      {
        type: 'FINDING',
        dimension: 'trust_signals',
        severity: 'low',
        title: 'Trust badges only at the top',
        description: '"Low Commissions / No Hidden Charges / No Surge Pricing" appears only above the fold. Once user scrolls into product browse, the trust framing disappears.',
        recommendation: 'Repeat a condensed version of the trust strip near the cart and checkout (e.g., "🔒 No surge pricing on this order").',
        dataToValidate: {
          pmHas: 'Cart-to-order conversion, cart abandonment',
          signifies: 'If cart abandonment is high despite strong homepage trust, mid-funnel trust may be missing.',
          askPm: ['Cart-to-order conversion rate?', 'Most-cited cart-abandonment reason in user research?'],
        },
      },
    ],
    hypotheses: [
      {
        type: 'HYPOTHESIS',
        dimension: 'card_design',
        title: 'Test: 8-tile cuisine grid vs. 16-tile grid',
        current_state: 'Variant A — 16-tile cuisine grid on desktop (single horizontal scroll).',
        proposed_change: 'Variant B — 8 most-tapped cuisines + "View All" CTA. Optionally personalized by user\'s location and time of day.',
        metric_to_measure: 'Tap-through rate to a cuisine, time-on-homepage, bounce rate from homepage',
        ab_test_design: {
          hypothesis_statement: 'A shorter, prioritized cuisine grid will increase tap-through rate by 10-20% and reduce homepage bounce by 5-10%.',
          sample_size: '~8,000 homepage sessions per variant',
          duration: '7-14 days, ideally covering both weekday and weekend',
          success_criteria: 'Variant B ships if tap-through +10% and bounce ≤ Variant A',
        },
        dataToValidate: {
          pmHas: 'Per-tile CTR, "View All" usage, scroll behaviour on the cuisine grid',
          signifies: 'If CTR distribution is heavily long-tail, fewer tiles will hurt. If CTR concentrates on top 4-6, the remaining 10-12 are dead weight.',
          askPm: ['Per-tile cuisine CTR distribution?', 'Is the grid currently personalized?'],
        },
      },
    ],
    quick_wins: [
      'Fix mobile location pill to show user\'s area name + pincode instead of seller address',
      'Add a primary `<h1>` to the homepage (currently missing)',
      'Reduce homepage page weight (currently 9 MB — ~8× the recommended budget)',
      'Move the IPL/seasonal banner below the trust strip to keep trust visible above the fold year-round',
    ],
  },
};

export function getStaticAnalysis(appName) {
  const key = Object.keys(STATIC).find((k) => k.toLowerCase() === (appName || '').toLowerCase());
  return key ? STATIC[key] : null;
}
