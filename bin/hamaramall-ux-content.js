// Hand-written UX analysis for Hamara Mall, keyed by page slug.

// Duplicate PDPs (same SKU clicked twice during the crawl). The report
// will skip these; they're listed here so the reader knows.
export const DUPLICATE_PAGE_SLUGS = new Set([
  '7-pdp-fashion-7',
  '11-pdp-electronics-11',
]);

// Customer journey diagnosis — narrative arc that ties all pages together.
// Sits at the top of Section 2 before the per-page deep-dive.
export const JOURNEY_DIAGNOSIS = {
  intro: 'A real customer\'s journey on Hamara Mall, step by step. At every step there\'s friction. None is fatal alone, but each shaves a percentage off conversion. Cumulatively, the funnel leaks more than it should.',
  steps: [
    {
      step: 'Step 1 · Land on the homepage',
      whatHappens: 'Customer opens hamaramall.com. The first thing they see is an IPL gaming carousel with the CTA "Tap Here to Get Started" — for a coupon game, not for shopping. The IPL banner takes ~60% of the viewport. No products or category tiles are visible above the fold.',
      friction: 'A returning shopper looking to reorder grocery sees a game where they expected products. Trust signals (free delivery, returns, secure payment) are absent. Conversion impact: HIGH at this step.',
    },
    {
      step: 'Step 2 · Pick a category',
      whatHappens: 'Below the IPL banner, the customer sees category tiles: "Summer Skincare", "Grocery", "Financial Services". They tap one — say, Fashion or Grocery.',
      friction: '"Financial Services" sitting next to Grocery dilutes the marketplace identity. Customer wonders "is this a shopping app or a super-app?". Tile sizing is small. Some discovery cost; conversion impact: MEDIUM.',
    },
    {
      step: 'Step 3 · Browse products in the category',
      whatHappens: 'Customer lands on the category page. They want to narrow down by size, brand, price range, or rating.',
      friction: 'No filters anywhere on the page. No sorting. "Shop By Price" tiles read "Under" with no actual amount — a visible data bug. Product cards are missing ratings, delivery time, and clear discount %. The customer scrolls through everything because they cannot filter. Conversion impact: HIGH.',
    },
    {
      step: 'Step 4 · Open a product (PDP)',
      whatHappens: 'Customer taps a product card — say, a fashion item or an electronics accessory. The PDP loads.',
      friction: 'No ratings or reviews shown. No delivery estimate ("when will I get this?"). On electronics PDPs, the page reads "Not cancellable and no returns" — directly conversion-killing. The "Add to Cart" CTA is a thin outline button without primary visual weight. Three competing coupons displayed (DEAL45 / SAVE40 / SPRING20) creating decision-load. Customer hesitates; many leave to compare on Amazon, Flipkart, or another app. Conversion impact: HIGH.',
    },
    {
      step: 'Step 5 · Add to cart and checkout',
      whatHappens: '(Not crawled in this audit; recommend the team run a manual journey through cart and checkout.)',
      friction: 'Likely additional friction here based on patterns elsewhere in the app. Worth a follow-up audit specifically on the cart → checkout funnel.',
    },
  ],
  netEffect: 'The highest-leverage fixes are at Steps 1 (homepage hero), 3 (category filtering and "Shop By Price" data fix), and 4 (PDP ratings, delivery estimate, and the no-returns policy on electronics). Fixing these three steps alone should lift end-to-end conversion measurably.',
};

// Per-page UX content. Each entry has:
//   worksWell: array of strings — small positives the team should preserve
//   desktop / mobile: array of issues with what / why / standard / ab
export const UX_CONTENT = {
  '1-homepage': {
    worksWell: [
      'Bottom navigation on mobile (Home / Category / Deals / Cart / My Orders) follows the universal mobile-commerce pattern.',
      'Search field is present in the header (only the placeholder hint needs improvement).',
      'Location selector is visible at the top-left (only the pincode display is missing).',
    ],
    desktop: [
      {
        title: 'IPL gaming carousel dominates above-the-fold',
        what: 'Replace the "Pick Your Side" gaming hero with category tiles or a trending-products rail. Demote the IPL banner to slot 2 with a shopping framing ("Up to 80% off cricket merchandise") rather than a coupon-game.',
        why: 'On a shopping app, returning customers want to start browsing in 1-2 seconds. The current hero takes ~60% of the viewport and the only CTA is "Tap Here to Get Started" for a coupon game — not a path to any product. New customers learn the app is about IPL games, not shopping.',
        standard: 'Amazon, Flipkart, Myntra, BigBasket all show ≥4 product or category entry-points above the fold. Promotional themes (Big Billion Day, Wedding Sale) are layered on top of categories, never replacing them.',
        ab: {
          a: 'Current — IPL gaming hero with "Tap Here to Get Started" coupon CTA.',
          b: 'Categories-first — 6 category tiles (Grocery, Fashion, Electronics, Skincare, Snacks, Personal Care) above the fold; IPL banner becomes a smaller strip in slot 2.',
          metric: 'Homepage → category click-through rate; time-to-first-add-to-cart.',
          expected: '+15-25% homepage→category CTR; -20% time-to-first-add-to-cart.',
          sample: '~5,000 unique homepage sessions per variant; 7-14 days including a weekend.',
        },
      },
      {
        title: 'No trust signals visible',
        what: 'Add a 3-badge strip near the location selector: ⚡ Free delivery on orders above ₹X · ↩️ Easy returns · 🔒 Secure payments.',
        why: 'New customers landing on Hamara Mall have no signal that this is a trustworthy place to shop. Trust badges are one of the cheapest, fastest ways to lift first-purchase conversion.',
        standard: 'Amazon shows "Free delivery / Pay on delivery / 7-day return" in the header. DigiHaat (an ONDC peer) surfaces "Low Commissions / No Hidden Charges / No Surge Pricing" — all three visible without scrolling.',
        ab: {
          a: 'No trust badges anywhere above the fold.',
          b: 'Three-badge trust strip immediately below the search field.',
          metric: 'First-purchase conversion rate (new users); payment-step abandonment.',
          expected: '+5-10% first-purchase conversion (industry norm for new-user trust signals).',
          sample: '~10,000 new-user homepage sessions per variant; 14 days minimum.',
        },
      },
      {
        title: 'Identity confusion — Financial Services as a peer to Grocery',
        what: 'Move "Financial Services" out of the primary category strip. Either remove from homepage entirely, or group under a clearly-labelled secondary section ("More from Hamara Mall").',
        why: 'A shopping app that surfaces Financial Services next to Grocery dilutes its identity. New users wonder "is this a marketplace or a super-app?" — confusion costs activation.',
        standard: 'Successful super-apps (PhonePe, Paytm) treat shopping as a sub-brand. Successful shopping apps (Flipkart, Myntra) keep finance/insurance hidden from primary nav.',
        ab: null,
      },
      {
        title: 'Search has no smart placeholder',
        what: 'Add a rotating placeholder hint that doubles as a discovery suggestion: "Search for atta", "Search for kurta", "Search 10,000+ products".',
        why: 'A blank search field is a cold prompt. Top apps use the placeholder as a discovery teaser; even a single rotating hint lifts search activation.',
        standard: 'Swiggy ("Search for chips"), Blinkit ("Search Atta dal & more"), Amazon ("Search Amazon.in"). All use placeholders as cues.',
        ab: {
          a: 'Plain "Search" placeholder.',
          b: 'Rotating placeholder cycling 5-7 top searched items.',
          metric: 'Search activation rate (% of homepage sessions that use search).',
          expected: '+10-20% search activation.',
          sample: '~6,000 homepage sessions per variant; 7-10 days.',
        },
      },
    ],
    mobile: [
      {
        title: 'Mobile homepage is too vertically stacked — scroll fatigue',
        what: 'On mobile the IPL banner, then "Summer Skincare", "Grocery", "Financial Services" cards stack vertically taking 4 screen-heights to see all top categories. Switch to a 4×2 category grid above the fold.',
        why: 'Each scroll costs attention. Repeat shoppers on mobile shouldn\'t need 3 swipes to reach Grocery.',
        standard: 'Blinkit, BigBasket, Zepto all use a 3-4-column category grid above the fold on mobile.',
        ab: null,
      },
    ],
  },

  '2-deals': {
    worksWell: [
      'Brand logos on the Deals page give a sense of marketplace credibility (recognised brands like Happilo, Portronics, Crunch\'D, WOW).',
    ],
    desktop: [
      {
        title: 'No products visible on the Deals page',
        what: 'Show actual deal products (with image, MRP, discount %, ADD button) directly. The current page only shows brand logos and a generic "Shop Now" — none of which is a deal.',
        why: 'A "Deals" page that shows no deals is a wasted intent. Users clicked "Deals" because they want discounted products to buy now.',
        standard: 'Amazon "Today\'s Deals", Flipkart "Top Deals", Myntra "Sale" — all show product cards with current price, original price, and discount %. The deal IS the product card.',
        ab: {
          a: 'Current — brand-logo strip + "Shop Now" CTA.',
          b: 'Product-grid layout — 12-16 deal products above the fold with discount badges, original price, "Add to Cart".',
          metric: 'Deals page → product click-through; deals page → add-to-cart rate.',
          expected: '+50-100% product CTR (current is near-zero because there are no products to click).',
          sample: '~3,000 deals-page sessions per variant; 7-10 days.',
        },
      },
      {
        title: '"Your Rewards / See what you\'ve earned" — wrong primary CTA',
        what: 'Move the rewards/coupon redemption widget below the deals grid. Lead with deals, not rewards.',
        why: 'The rewards prompt is a meta-feature; users who click "Deals" want to shop, not check their balance. This widget delays the buying flow by one extra step.',
        standard: 'Rewards/coupons are a secondary action on Amazon (Pay/Wallet section), Flipkart (Plus), Myntra (Insider). Never the primary CTA on a deals page.',
        ab: null,
      },
      {
        title: '"Won a coupon? Redeem it here" — confusing framing',
        what: 'Reframe as a clear deal: "Use code IPL20 for ₹100 off · Min order ₹399". Drop the gamification language ("Won a coupon?") which sounds like a separate game.',
        why: 'Vague gamified CTAs don\'t communicate the actual savings. Users want to know "what discount do I get if I shop now."',
        standard: 'Best practice — show coupon code + savings + minimum order in one line. Domino\'s, McDonald\'s, KFC all do this on their deal banners.',
        ab: null,
      },
    ],
  },

  '3-fashion-category': {
    worksWell: [
      'Discount % is shown on cards ("77% off") — strong purchase trigger.',
      'Cards show MRP-strikethrough beside the current price.',
      '"GET Summer Ready" hero is on-theme and visually clean.',
    ],
    desktop: [
      {
        title: 'No filters or sort visible',
        what: 'Add a filter bar (Price · Brand · Size · Colour · Discount) and a sort dropdown (Popularity · Price low-to-high · Newest · Discount).',
        why: 'Fashion has high decision-load. Without filters, users have to scroll through every product. Filters reduce decision time and lift conversion.',
        standard: 'Myntra, Flipkart Fashion, Amazon Fashion — all show filters as a left-rail (desktop) or top sticky bar (mobile). Filters are the #1 conversion lever in fashion e-commerce.',
        ab: {
          a: 'Current — no filters; user scrolls through all products.',
          b: 'Sticky filter bar with at least Price + Size + Brand + Discount.',
          metric: 'Listing → product CTR; time-to-first-add-to-cart on fashion.',
          expected: '+20-35% listing→product CTR; -30% time-to-first-add-to-cart.',
          sample: '~4,000 fashion-listing sessions per variant; 14 days.',
        },
      },
      {
        title: '"Shop By Price" tiles say "Under" with no actual price',
        what: 'Show concrete price brackets — "Under ₹299", "Under ₹499", "Under ₹999". Right now the tiles read "Under" with the number missing — a real data bug.',
        why: 'Tiles with broken/missing price labels look unprofessional and erode trust. They also fail at their job (helping the user filter by budget).',
        standard: 'Meesho, Myntra all show "Under ₹299 / ₹499 / ₹999" as concrete chips. Some apps add a count: "Under ₹299 (2,400+ items)".',
        ab: null,
      },
      {
        title: 'Cards lack ratings and delivery estimate',
        what: 'Each fashion card should add: rating (★ 4.2 · 1.2k reviews), delivery estimate ("Delivered by Tue"). Discount % and MRP-strikethrough are already in place.',
        why: 'Cards without ratings/delivery force users to enter the PDP just to compare — adds 1-2 taps per browse session, lowers add-to-cart rate.',
        standard: 'Myntra cards show: image, title, MRP, discount %, rating with review count. Flipkart adds "Free Delivery" tag. This is the universal pattern.',
        ab: {
          a: 'Card shows price + discount % + MRP-strikethrough only.',
          b: 'Card adds ★ rating + review count + delivery estimate.',
          metric: 'Listing → add-to-cart per session; cards-viewed-before-buying.',
          expected: '+15-25% listing→add-to-cart.',
          sample: '~5,000 listing sessions per variant; 10-14 days.',
        },
      },
      {
        title: 'Inconsistent card CTAs — some say "VIEW", some say "ADD"',
        what: 'Standardise to one primary CTA per card. "ADD" is preferable (lower friction, lifts add-to-cart). "VIEW" should be removed or relegated to a secondary link.',
        why: 'Mixed CTAs confuse users. They have to decode whether ADD adds-to-cart and VIEW opens a PDP — every micro-decision costs.',
        standard: 'Quick-commerce (Blinkit, Zepto) use "ADD" everywhere with quantity stepper. Fashion (Myntra) uses "Wishlist" + tap-to-PDP. Either model is fine; mixing them is not.',
        ab: null,
      },
    ],
  },

  '4-grocery-category': {
    worksWell: [
      'Mobile shows "Free shipping on orders above ₹249" — strong basket-build motivator.',
      'ADD button directly on cards (lower friction than going to PDP first).',
      'Cards are uniformly sized in a clean grid layout.',
    ],
    desktop: [
      {
        title: 'No category sub-nav (Atta · Dal · Rice · Oil · Snacks · Beverages)',
        what: 'Add a horizontally-scrollable sub-category strip immediately below the search bar: Atta · Dal · Rice · Oil · Masala · Snacks · Beverages · Personal Care.',
        why: 'Grocery is browsing-heavy and intent-driven — users come looking for "dal" or "atta", not generic grocery. Without sub-nav, users have to search or scroll.',
        standard: 'Blinkit, BigBasket, Zepto, Amazon Fresh — all surface 8-12 sub-category tiles as the first thing inside a category. This is the discovery backbone of grocery e-commerce.',
        ab: {
          a: 'No sub-category nav; user scrolls or searches.',
          b: 'Sticky sub-category strip with 8-10 chips.',
          metric: 'Grocery → sub-category CTR; basket size.',
          expected: '+25-40% sub-category navigation; +10-15% basket size.',
          sample: '~3,500 grocery sessions per variant; 10-14 days.',
        },
      },
      {
        title: 'Promo banners (Zoff masala, Bihar Goodness) interleaved with products',
        what: 'Group banners at top + bottom of the page, not between product rows. Banners interleaved with products break the scroll-through-products flow.',
        why: 'Banners between product rows cause hesitation — users wonder "is this an ad?" or "is the page over?" — and bounce.',
        standard: 'BigBasket and Blinkit show banner strips at top + bottom of the page, not between product rows. Amazon Fresh keeps banners outside the product grid entirely.',
        ab: null,
      },
      {
        title: 'Cards missing rating, delivery time, basket-tier hints on desktop',
        what: 'Add ★ rating + delivery ETA on each grocery card. Surface the "Free delivery on cart above ₹249" hint on desktop too (currently mobile-only). Add a sticky cart-progress bar ("Add ₹50 more for free delivery") as the basket builds.',
        why: 'Grocery is a basket-build journey. Surface basket-tier hints upfront so users feel progress towards free delivery — lifts basket size measurably.',
        standard: 'Blinkit shows progress bars. BigBasket adds "Save 5% on cart above ₹999". Free-delivery thresholds are a powerful basket-build lever.',
        ab: {
          a: 'Card shows price + ADD only.',
          b: 'Card shows price + ADD + rating + ETA; sticky banner shows "Add ₹X for free delivery".',
          metric: 'Cart abandonment; average basket value.',
          expected: '+8-15% basket value.',
          sample: '~4,000 grocery sessions per variant; 14 days.',
        },
      },
    ],
  },

  '5-electronics-category': {
    worksWell: [
      'Hero illustration is on-theme ("summer electronics").',
      'Discount % shown on the visible product cards.',
    ],
    desktop: [
      {
        title: 'Hero "Explore complete range of summer electronics" + tiny product strip',
        what: 'Reduce the hero height by 50% and surface 8-12 products + electronics sub-categories (Mobile · Earbuds · Speakers · Kitchen Appliances · Personal Care · Accessories).',
        why: 'A vague "Explore Now" CTA does nothing; users need to see actual products and concrete category entry-points. The current hero is decorative, not functional.',
        standard: 'Amazon Electronics, Croma, Flipkart Electronics — all show category sub-nav (Mobiles, TVs, Laptops, Audio…) as the first thing. Hero banners are smaller and product-led.',
        ab: {
          a: 'Tall illustrated hero + 3-product strip below.',
          b: 'Compressed hero + sub-category nav (8 chips) + 12-product grid.',
          metric: 'Listing → product CTR; bounce rate from electronics category.',
          expected: '+20-30% product CTR; -10% bounce.',
          sample: '~3,000 electronics-listing sessions per variant; 10-14 days.',
        },
      },
      {
        title: 'Only 3 products visible above the fold',
        what: 'Show at least 8-12 products above the fold. Even on a category page with rich top-banner, the product grid should start within the first scroll-frame.',
        why: 'Returning customers come for products, not banners. Three products is a sample, not a category.',
        standard: 'Amazon shows 12+ products above the fold on category pages. Flipkart Electronics shows 8-10. Croma shows 6 with a clear "see more".',
        ab: null,
      },
      {
        title: 'No price filter, no brand filter, no rating filter',
        what: 'Add filters (Price · Brand · Rating · Discount) — even more critical here than fashion because electronics buyers are spec-driven.',
        why: 'Users buy electronics by spec — "wireless earbuds under ₹2000 with 4-star rating". Without filters, this is impossible.',
        standard: 'Amazon and Flipkart Electronics let users filter by 10+ attributes. Croma and Reliance Digital — same.',
        ab: null,
      },
    ],
  },

  '6-pdp-fashion-6': {
    worksWell: [
      '"77% off" discount badge is bold and immediately visible.',
      'MRP-strikethrough beside the discounted price (₹494 vs ₹2149).',
      '"Easy 7 days returns and cancellable" — clear policy stated.',
      '"VIEW SIMILAR" button — useful when the customer is unsure.',
      '"Save ₹20 with code SPRING20" coupon — concrete value.',
      'Multiple product image thumbnails on the left (5 images).',
      '"Visit store" link to the seller (Purple Panda Fashions Limited) — supports trust + transparency.',
    ],
    desktop: [
      {
        title: 'No ratings or reviews visible',
        what: 'Show product rating + review count + an excerpt of the most-helpful review. If rating data isn\'t available yet, show "Be the first to review" instead of nothing.',
        why: 'Fashion is the highest review-influenced category in e-commerce. Without reviews, users hesitate or open another tab to compare.',
        standard: 'Myntra, Amazon Fashion, Ajio — all show ★ rating + review count above-the-fold on PDPs, plus a fit/sizing rating ("Runs small / true to size").',
        ab: {
          a: 'No rating shown.',
          b: 'Rating + review count above the price (★ 4.2 · 1,240 reviews).',
          metric: 'PDP → add-to-cart rate.',
          expected: '+15-25% PDP→add-to-cart.',
          sample: '~6,000 PDP sessions per variant; 14 days.',
        },
      },
      {
        title: 'No delivery estimate / no "deliver to <pincode>"',
        what: 'Show "Deliver by Tuesday, 7 May" near the price, scoped to the user\'s pincode. If pincode not set, prompt for it.',
        why: 'Delivery time is a top-3 conversion driver on fashion PDPs. Customers abandon when they can\'t see when it will arrive.',
        standard: 'Myntra, Amazon, Ajio all show "Deliver by [date]" near the price on PDPs. It\'s table stakes.',
        ab: null,
      },
      {
        title: 'CTA hierarchy is weak — "ADD TO CART" is a thin outline button',
        what: 'Make "ADD TO CART" a solid filled button (primary brand colour). Add a secondary "BUY NOW" beside it for instant-purchase intent.',
        why: 'A thin outline button doesn\'t carry primary-action weight. Users who decided to buy hesitate or scroll past.',
        standard: 'Myntra has solid "ADD TO BAG" + "BUY NOW". Amazon has "Add to Cart" (yellow) + "Buy Now" (orange). Filled, contrasting CTAs.',
        ab: {
          a: 'Outline ADD TO CART button.',
          b: 'Solid filled ADD TO CART + BUY NOW pair.',
          metric: 'PDP → add-to-cart; PDP → checkout.',
          expected: '+10-18% add-to-cart; +5-8% direct-checkout.',
          sample: '~7,000 PDP sessions per variant; 10-14 days.',
        },
      },
      {
        title: 'No size guide; size selector shows just "S" with no other sizes',
        what: 'Show all available sizes (XS, S, M, L, XL) with stock state ("Only 2 left in M"). Add a "Size guide" link beside the selector.',
        why: 'Size confusion is the #1 reason for fashion returns. A size guide and stock-state indicator reduce returns and lift conversion simultaneously.',
        standard: 'Myntra, Ajio, Amazon Fashion — all show all sizes with stock state + a size-guide modal.',
        ab: null,
      },
      {
        title: 'No "you might also like" / similar products rail',
        what: 'Add a "Similar products" or "Customers also bought" rail below the description.',
        why: 'Fashion shoppers compare 3-7 products before buying. If "similar" doesn\'t exist on the PDP, they leave the app to compare.',
        standard: 'Every major fashion retailer has this. It\'s the highest-revenue widget on a PDP.',
        ab: null,
      },
    ],
  },

  '8-pdp-grocery-8': {
    worksWell: [
      'Discount % and MRP-strikethrough clearly shown.',
      'Two coupon codes shown ("Save ₹40 with ORGANIC40", "Save ₹20 with SPRING20").',
      'Highlights table with structured product attributes (country, manufacturer, etc.).',
      '"Read More" expandable description keeps the page tidy.',
    ],
    desktop: [
      {
        title: '"Not cancellable and no returns" on a sealed-food product',
        what: 'Show the policy clearly but reframe: for sealed packaged food, ONDC sellers commonly accept returns only for damage-on-delivery. Use that framing instead of a flat "no returns" — which sounds untrustworthy.',
        why: '"Not cancellable and no returns" reads as a red flag to a first-time buyer. Even when the policy is industry-norm, the language matters.',
        standard: 'Blinkit, Zepto, BigBasket — all say "Refund / replacement on damaged delivery". They never say "no returns" without context.',
        ab: {
          a: '"Not cancellable and no returns".',
          b: '"Sealed-packaging item · Refund or replacement on damaged delivery".',
          metric: 'PDP → add-to-cart on grocery PDPs.',
          expected: '+5-12% add-to-cart.',
          sample: '~8,000 grocery PDP sessions per variant; 10 days.',
        },
      },
      {
        title: 'Two competing coupons (₹40 off via ORGANIC40 + ₹20 off via SPRING20)',
        what: 'Auto-apply the best coupon at checkout. Show "Best offer: ₹40 off applied" rather than asking the user to choose.',
        why: 'Choosing between coupons is a decision-load that delays checkout. Most apps auto-apply the best one and show the saving.',
        standard: 'Amazon "Apply at checkout" / Swiggy "Best offer auto-applied". Choosing-the-coupon is rarely user-friendly.',
        ab: null,
      },
      {
        title: 'Net Quantity shown as "NA"',
        what: 'Populate Net Quantity from the catalog. The product title says "25 gm" — the data exists, it just isn\'t in the structured field.',
        why: 'For grocery, Net Quantity is critical for price comparison ("₹50 for 25g" vs "₹120 for 100g"). Missing data hides this calculation from the shopper.',
        standard: 'Blinkit, BigBasket show price-per-unit alongside the price ("₹50 · ₹2/g"). Amazon Fresh always shows quantity prominently.',
        ab: null,
      },
      {
        title: 'No "frequently bought together" or "similar products"',
        what: 'Add a rail below the description for cross-sells. For grocery, "Customers who bought X also bought Y" drives basket size.',
        why: 'Grocery basket-building is the conversion engine. Without cross-sell, basket size stays small.',
        standard: 'Amazon Fresh "Frequently bought together"; BigBasket "More from this brand"; Blinkit "Customers also viewed".',
        ab: null,
      },
    ],
  },

  '9-pdp-grocery-9': {
    worksWell: [
      'Manufacture date is shown in the highlights table — useful for food freshness.',
      'Manufacturer address is provided (legal compliance, Indian food regulations).',
      'Multiple product images (front + back of the package).',
    ],
    desktop: [
      {
        title: 'Net Quantity = "NA" again — systemic catalog data issue',
        what: 'The Hazbe Dal title says "(1 kg)" but the Net Quantity field reads "NA". Audit the catalog for missing structured fields and populate from title where possible.',
        why: 'Missing weight/volume data on grocery is a serious gap — it makes price-comparison impossible and looks unprofessional.',
        standard: 'BigBasket, Blinkit, Amazon Fresh — Net Quantity is always shown, often with price-per-unit. It\'s table-stakes data.',
        ab: null,
      },
      {
        title: 'Manufactured Month/Year format is ambiguous (05/04/2024)',
        what: 'The field shows "05/04/2024" — likely 5 April 2024 (DD/MM/YYYY) but could be misread as May 4 (MM/DD/YYYY). Use an unambiguous format like "Apr 2024" or "April 2024".',
        why: 'For consumable food, manufacture date affects perceived freshness. Ambiguous formats erode trust.',
        standard: 'Amazon Fresh and BigBasket use "Best Before" + month-name format ("Best before Apr 2025"). Always unambiguous.',
        ab: null,
      },
      {
        title: 'Detailed Manufacturer Address is huge and visually noisy',
        what: 'Collapse the manufacturer address behind a "Manufacturer details" expandable. It\'s legally required but doesn\'t need to occupy primary real estate.',
        why: 'Long addresses break the visual hierarchy of the highlights table. Users scanning for product specs get distracted.',
        standard: 'Most apps collapse legal/regulatory data into expandable sections, surface only key product attributes upfront.',
        ab: null,
      },
    ],
  },

  '10-pdp-electronics-10': {
    worksWell: [
      '"66% off" discount badge is bold and visible.',
      'Three coupon codes are visible (DEAL45 / SAVE40 / SPRING20) — savings opportunity is clear.',
      '"Visit store" link to seller (Portronics) — supports trust.',
      'Multiple product image thumbnails on the left (3 angles).',
      'Highlights table with brand, colour, country attributes.',
    ],
    desktop: [
      {
        title: '"Not cancellable and no returns" on a consumer electronics product',
        what: 'For unboxed/new consumer electronics, the standard is a 7-10 day return window. Either fix the policy or, if the policy is intentional, surface a clearer reason ("Sealed item — no returns, but warranty applies").',
        why: 'Indian e-commerce shoppers expect 7-day returns on electronics. "No returns" is a serious conversion barrier and may also be against marketplace policy norms.',
        standard: 'Amazon, Flipkart, Croma — all default 7-day returns on electronics with explicit exceptions clearly labelled.',
        ab: {
          a: 'Current — "Not cancellable and no returns".',
          b: '"7-day replacement on defective items · Warranty by Portronics".',
          metric: 'PDP → add-to-cart rate; PDP → checkout.',
          expected: '+10-20% add-to-cart on electronics.',
          sample: '~5,000 electronics PDP sessions per variant; 14 days.',
        },
      },
      {
        title: 'Three coupons stacked horizontally — DEAL45 / SAVE40 / SPRING20',
        what: 'Auto-apply the best coupon at checkout and show "Best offer applied: ₹45 off". Drop the coupon-grid pattern.',
        why: 'A coupon-grid is a paradox-of-choice trap. Users get distracted picking the "right" coupon instead of buying.',
        standard: 'Amazon, Flipkart auto-apply the best applicable code at cart. Coupon-codes are surfaced as a single row in cart, not as a grid on PDP.',
        ab: {
          a: 'Three coupon tiles displayed horizontally on PDP.',
          b: 'Single line: "Best offer: ₹45 off (auto-applied at checkout)".',
          metric: 'PDP→add-to-cart; cart→checkout completion.',
          expected: '+5-12% PDP→add-to-cart.',
          sample: '~6,000 PDP sessions per variant; 10-14 days.',
        },
      },
      {
        title: 'Description starts mid-sentence with "Read More" cut',
        what: 'Format the description with a clean opening sentence — feature summary in 1-2 lines + bulleted highlights below.',
        why: 'A truncated mid-sentence description signals low product-data quality. Users skim it and leave.',
        standard: 'Amazon — bullet-list of 5 key features above the fold. Flipkart — short paragraph + key-features. Both clean and scannable.',
        ab: null,
      },
      {
        title: 'No ratings, reviews, or Q&A',
        what: 'Add ratings/reviews and a Q&A section for electronics — even if seeded with FAQ-style answers.',
        why: 'Electronics buyers are research-heavy; they read reviews and ask questions. PDPs without these lose customers to other apps for the comparison phase.',
        standard: 'Amazon — ratings, reviews, Q&A all standard. Flipkart — ratings + reviews. Croma — ratings + Q&A.',
        ab: null,
      },
    ],
  },
};
