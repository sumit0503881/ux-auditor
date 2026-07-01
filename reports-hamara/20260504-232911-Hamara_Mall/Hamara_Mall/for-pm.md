# Hamara Mall — Findings for the Buyer-App PM

Each section below is copy-paste-ready. Send one issue at a time, or all at once.

---

## IPL gaming hero dominates the homepage

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** The "Pick Your Side / Back your team & win coupons" gaming banner takes ~60% of the viewport on desktop and mobile. The CTA is "Tap Here to Get Started" for a game, not for shopping. No products or category tiles are visible above the fold.

**Recommendation:** Move products/categories above the fold. Demote the IPL banner to slot 2 or remove it entirely after the IPL season. Add a clear primary identity for the homepage (multi-category mall, fashion-first, or grocery-first).

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Homepage scroll-depth, hero-CTR, time-to-first-category-tap
- *What the data will signify:* Low scroll-past-hero rates (<30%) mean the hero is a barrier, not an asset.
- *Questions to ask the PM:*
    - Scroll-past-hero rate on mobile?
    - IPL banner CTR vs. category-strip CTR?

---

## No trust signals on homepage

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** Above the fold, no delivery time, no free-delivery threshold, no return-policy hint, no rating/review snippet. New users have no signal that this is a trustworthy place to shop.

**Recommendation:** Add a 3-badge trust strip near the location selector: free delivery / easy returns / secure payments. Compare against DigiHaat's "Low Commissions / No Hidden Charges / No Surge Pricing" pattern.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* First-purchase conversion rate, payment-step abandonment
- *What the data will signify:* If first-purchase conversion is <2% and payment abandonment is >30%, missing trust signals are a likely contributor.
- *Questions to ask the PM:*
    - First-purchase conversion rate by acquisition source?
    - Payment-step abandonment rate?

---

## Category identity is mixed

**Tags:** 🛒 Customer-visible · Conversion: medium · Effort: M · Severity: medium

**Issue:** Below the IPL banner, "Summer Skincare", "Grocery", and "Financial Services" appear as peer category tiles. Financial Services next to Grocery dilutes the marketplace narrative — is this a shopping app or a super-app?

**Recommendation:** Pick a primary identity (multi-category mall is fine). Group secondary services (Financial Services, etc.) under a clearly-labelled secondary section, not as peers to grocery.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Click-through by category tile; category-tile order experiments if any
- *What the data will signify:* If Financial Services CTR is very low, the tile is wasting prime real-estate.
- *Questions to ask the PM:*
    - Per-tile homepage CTR? Are Financial Services tiles tested elsewhere in the funnel?

---

## Search is not prominent on desktop

**Tags:** 🛒 Customer-visible · Conversion: medium · Effort: M · Severity: medium

**Issue:** On desktop, the search field has no smart placeholder (e.g., "Search for paneer", "Search 10,000+ products") — just a plain field. Mobile is better.

**Recommendation:** Add a rotating placeholder hint (top-searched items) on desktop and mobile.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Search-bar activation rate (% of homepage sessions that use search)
- *What the data will signify:* If activation is <15%, search is under-leveraged and a smart placeholder may help.
- *Questions to ask the PM:*
    - Search activation rate? Top searches by frequency?

---

## No browsing entry points above the fold

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** No browsing entry points above the fold; carousel takes 0% of viewport. Returning shoppers expect to start browsing immediately; a hero-only homepage costs 10-20% in homepage→category click-through.

**Recommendation:** Demote the hero/promo banner to slot 2; surface 4-6 category tiles or trending products above the fold.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Homepage scroll depth distribution (mobile, last 30 days); homepage→category CTR by tile position
- *What the data will signify:* If <30% of users scroll past the hero on mobile, the hero is occupying space that should serve repeat shoppers. If category-tile CTR concentrates in the first 1-2 positions, more above-the-fold tiles will help.
- *Questions to ask the PM:*
    - What % of homepage sessions on mobile scroll past the hero?
    - What's the click-through rate on the IPL/promo banner vs. category tiles below it?
    - What's the click-through rate of category tile #1, #2, #3, etc.?

---

## No "Reorder" or "Recently viewed" widget

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** Reorder and recently-viewed widgets drive 20-40% of revenue in mature e-commerce (Blinkit, BigBasket, Amazon). Repeat shoppers should not have to re-search for items they've already bought.

**Recommendation:** For logged-in users with order history, surface a "Buy again" rail above the category strip. For logged-out users, surface "Recently viewed" from local storage.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Repeat-purchase rate; % of orders containing a previously-bought SKU
- *What the data will signify:* If repeat-purchase rate is <40% or DAU is mostly returning users yet they re-search every time, the reorder widget is a high-leverage feature.
- *Questions to ask the PM:*
    - What % of orders are from returning vs. first-time customers?
    - What % of orders contain a SKU the customer has bought before?
    - How long does an average returning customer take to re-locate a frequently-bought item?

---

## Analytics is silently broken

**Tags:** ⚙️ Backend · Conversion: high · Effort: M · Severity: critical

**Issue:** 17 analytics requests blocked or failed across 4 domains: www.google-analytics.com, mpc-prod-24-s6uit34pua-uw.a.run.app, demo-1.conversionsapigateway.com, www.google.com. Buyer-app PM is collecting incomplete or zero telemetry.. Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization work cannot be evidence-based.

**Recommendation:** Whitelist the analytics domains in the Content-Security-Policy `connect-src` (and `script-src` if those are blocked too). Then verify in DevTools → Console that no CSP violations occur on a fresh load. Confirm event volume in GA / Amplitude matches expected DAU.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* GA / Amplitude event volume per day; backend session count for comparison
- *What the data will signify:* If GA shows <50% of the backend session count, analytics is broken at scale. If GA matches backend, only some events are blocked.
- *Questions to ask the PM:*
    - What's your DAU in GA/Amplitude vs. backend session logs? (Big gap = analytics broken.)
    - Which analytics tools are wired up?
    - When did you last validate event volume against server-side data?

---

## Severe layout shift (CLS up to 1.47)

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** Worst page CLS is 1.47 — 14.7× the Google "good" threshold of 0.1. The page is jumping during load. Users mistap because content shifts under their finger.

**Recommendation:** Reserve space for hero images (set width+height attrs), preload web fonts, avoid late-injecting content above existing content. Run Chrome DevTools → Performance → Layout Shift Regions to find the worst offenders.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Rage-click rate per page; top pages by mistap; conversion-rate-by-CLS-bucket from RUM
- *What the data will signify:* Pages with high rage-click rate AND high CLS are top-priority. Pages with high CLS but low rage-click rate may not be hurting conversion.
- *Questions to ask the PM:*
    - Top 5 pages by rage-click rate?
    - Do you correlate CLS measurements with conversion rate?
    - Which pages have you fixed for CLS in the last quarter?

---

## No delivery estimate visible

**Tags:** 🛒 Customer-visible · Conversion: high · Effort: M · Severity: high

**Issue:** Delivery time is a top-3 conversion driver in Indian e-commerce (Blinkit "10 min", Swiggy "30 min", Amazon "tomorrow"). Without it, shoppers don't know when their order will arrive.

**Recommendation:** Show delivery ETA on the product card and on the cart screen, scoped to the user's pincode. If next-day, say "Tomorrow"; if quick-commerce, show minutes.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Cart-to-order conversion rate; cart abandonment rate
- *What the data will signify:* If cart abandonment is high (>60%), missing delivery info is a likely contributor.
- *Questions to ask the PM:*
    - Cart-to-order conversion rate for the past 30 days?
    - Most-cited reason for cart abandonment in surveys?

---

## Many tap targets below 44×44 px

**Tags:** 🛒 Customer-visible · Conversion: medium · Effort: M · Severity: medium

**Issue:** 127/128 tap targets below 44px (99%) — heavy mistap risk on mobile. Mistaps are an invisible conversion drain — the user thinks they tapped Add to Cart, actually got the wishlist heart, gives up.

**Recommendation:** Increase padding (not just margin) on icon-buttons. Aim for 44×44 minimum on every tappable element on mobile.

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Rage-click rate; tap-error rate per page
- *What the data will signify:* If specific buttons see >5% rage-clicks, they're too small.
- *Questions to ask the PM:*
    - Top 5 elements by rage-click rate?

---

# Hypotheses for A/B Testing

## Test: replace IPL hero with categories-first homepage

- **Variant A (current):** Variant A — current: IPL gaming carousel ("Pick Your Side / Tap Here to Get Started") occupies above-the-fold.
- **Variant B (proposed):** Variant B — top 4-6 categories as large tiles above the fold (Grocery, Fashion, Electronics, Skincare). IPL banner demoted to slot 2 with a shopping framing ("Up to 80% off cricket merchandise").
- **Metric to measure:** Homepage → category CTR, time-to-first-add-to-cart, sessions-with-purchase
- **Hypothesis:** Categories-first homepage will increase homepage→category CTR by 20-30% and reduce time-to-first-add-to-cart by 15%.
- **Sample size:** ~5,000 unique homepage sessions per variant
- **Duration:** 7-14 days, including at least one weekend
- **Success criteria:** Variant B ships if homepage→category CTR +15% with no regression in purchase rate

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Homepage scroll-depth distribution, hero CTR, category-tile CTR by position
- *What the data will signify:* If <30% of mobile users scroll past the IPL hero, B will likely win. If IPL CTR is >5%, demoting it has cost — keep a banner version, just not above the fold.
- *Questions to ask the PM:*
    - Mobile homepage scroll-past-hero rate?
    - IPL banner CTR vs. category-strip CTR?
    - Has Hamara Mall ever A/B tested homepage layout before?

---

## Test: add a 3-badge trust strip

- **Variant A (current):** Variant A — no trust badges on homepage.
- **Variant B (proposed):** Variant B — sticky trust strip near header: ⚡ Free delivery on orders above ₹499 · ↩️ 7-day easy returns · 🔒 Secure payments.
- **Metric to measure:** First-purchase conversion rate (new users), payment-step abandonment
- **Hypothesis:** Adding trust badges will lift first-purchase conversion by 5-10% (industry norm for new-user trust signals).
- **Sample size:** ~10,000 new-user homepage sessions per variant
- **Duration:** 14 days minimum
- **Success criteria:** Variant B ships if first-purchase conversion +3% with significance and no regression on repeat users

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* First-purchase conversion by acquisition channel, payment-step abandonment
- *What the data will signify:* If payment-step abandonment is >30%, the trust gap is meaningful.
- *Questions to ask the PM:*
    - First-purchase conversion rate?
    - Payment-step abandonment %?
    - Any prior trust-badge experiments?

---

## Test: hero-only homepage vs. categories-first

- **Variant A (current):** Variant A — current: large hero/promo banner occupies most of above-the-fold; categories or products are below the fold.
- **Variant B (proposed):** Variant B — categories-first: 4-6 category tiles or trending products above the fold; hero/promo demoted to slot 2.
- **Metric to measure:** Homepage → category click-through rate, homepage scroll depth, time-to-first-add-to-cart
- **Hypothesis:** If we surface category tiles above the fold instead of the hero banner, homepage→category CTR will increase by 15-25% and time-to-first-add-to-cart will decrease.
- **Sample size:** ~5,000 unique homepage sessions per variant (mobile + desktop combined)
- **Duration:** 7-14 days, ideally including a weekend
- **Success criteria:** Variant B ships if homepage→category CTR +10% with no regression in promo-banner conversion

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* Homepage scroll-depth distribution, category-tile CTR by position, hero-banner CTR
- *What the data will signify:* If <30% of users scroll past the hero, B will likely win. If hero CTR is >5% (high), demoting it has a real cost — design carefully.
- *Questions to ask the PM:*
    - What % of homepage sessions on mobile scroll past the hero?
    - CTR on the IPL/promo banner vs. category tiles below it?
    - CTR by category-tile position (1st, 2nd, 3rd…)?

---

## Test: add a 3-badge trust strip on homepage header

- **Variant A (current):** Variant A — current: no trust badges visible above the fold.
- **Variant B (proposed):** Variant B — three-badge trust strip near the location selector: ⚡ Free delivery above ₹X · ↩️ Easy returns · 🔒 Secure payments.
- **Metric to measure:** First-purchase conversion rate (new users only), checkout abandonment at payment step
- **Hypothesis:** If we show trust badges on the homepage, first-purchase conversion will increase by 5-10% (industry norm for adding trust signals).
- **Sample size:** ~10,000 new-user homepage visits per variant
- **Duration:** 14 days minimum to capture full new-user purchase cycle
- **Success criteria:** Variant B ships if first-purchase conversion +3% with statistical significance and no regression in repeat-user metrics

**📊 How to validate this with the Buyer-App PM**
- *Data the PM likely already has:* First-purchase conversion rate by acquisition source; payment-step abandonment
- *What the data will signify:* High payment-step abandonment (>30%) often correlates with weak trust signals.
- *Questions to ask the PM:*
    - First-purchase vs. repeat-purchase conversion rate?
    - Abandonment rate at the payment step?
    - Have you ever tested adding/removing trust badges historically?

---

# Engineering / Backend

The following root-cause clusters need engineering attention. Each has a reproduction packet (URL + steps + sample error).

## Product / promo images failing to load (58 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://cdn.nlincs.io/mall4all/1776248022361.webp — net::ERR_ABORTED`

---

## Analytics blocked by Content Security Policy (26 occurrences)

The buyer app's own Content Security Policy is blocking its analytics endpoints (Google Analytics, Amplitude, etc.). Every page view, the browser refuses to send the data.

**Why this matters:** Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization is impossible without data.

**Recommendation:** Update the Content-Security-Policy `connect-src` directive to allow the analytics domains the app uses (e.g., `*.google-analytics.com`, `*.amplitude.com`, `*.cloudflareinsights.com`). Verify in DevTools → Console that no CSP violations remain on a fresh load.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `POST https://www.google-analytics.com/g/collect?v=2&tid=G-M5QGZ5HEE9&gtm=45je64u0v9198445662za200zd9198445662&_p=1777917553344&gcd=13l3l3l3l1l1&npa=0&dma=0&are=1&cid=2036089056.1777917555&frm=0&pscdl=`

---

## Analytics blocked by Content Security Policy (12 occurrences)

The buyer app's own Content Security Policy is blocking its analytics endpoints (Google Analytics, Amplitude, etc.). Every page view, the browser refuses to send the data.

**Why this matters:** Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization is impossible without data.

**Recommendation:** Update the Content-Security-Policy `connect-src` directive to allow the analytics domains the app uses (e.g., `*.google-analytics.com`, `*.amplitude.com`, `*.cloudflareinsights.com`). Verify in DevTools → Console that no CSP violations remain on a fresh load.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `Connecting to 'https://mpc-prod-24-s6uit34pua-uw.a.run.app/events?cee=no' violates the following Content Security Policy directive: "connect-src 'self' https://*.nlincs.in https://*.razorpay.com https`

---

## Analytics blocked by Content Security Policy (12 occurrences)

The buyer app's own Content Security Policy is blocking its analytics endpoints (Google Analytics, Amplitude, etc.). Every page view, the browser refuses to send the data.

**Why this matters:** Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization is impossible without data.

**Recommendation:** Update the Content-Security-Policy `connect-src` directive to allow the analytics domains the app uses (e.g., `*.google-analytics.com`, `*.amplitude.com`, `*.cloudflareinsights.com`). Verify in DevTools → Console that no CSP violations remain on a fresh load.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `Connecting to 'https://demo-1.conversionsapigateway.com/events?cee=no' violates the following Content Security Policy directive: "connect-src 'self' https://*.nlincs.in https://*.razorpay.com https://`

---

## Product / promo images failing to load (11 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://storage.googleapis.com/bo3151920215/business/7b04f9192ce34ed6bb67b30904d16049/product/387ecc9edf524742ae984a6fffcd2655/Product1-473752.jpeg — net::ERR_ABORTED`

---

## Backend API requests failing (6 occurrences)

XHR/fetch requests to the buyer app's own APIs are failing — some core functionality may be unavailable to the user.

**Why this matters:** API failures can break product loading, search, cart, or checkout — direct conversion damage.

**Recommendation:** Triage failing endpoints by impact (cart > search > recommendations). Check error rates in backend logs; correlate with deployment timing.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `POST https://hamaramall.com/api/__api_party/apiServer — net::ERR_ABORTED`

---

## Product / promo images failing to load (5 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://g.sdlcdn.com/imgs/d/h/8/BEAUTY-BLENDER-SDL999906408-1-4293f.jpg?trim=10&w=850&h=995&sharp=7 — net::ERR_ABORTED`

---

## Product / promo images failing to load (4 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://cdn.shopify.com/s/files/1/0643/7119/6054/files/redchili2.jpg?v=1753955093 — net::ERR_ABORTED`

---

## Product / promo images failing to load (4 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://images2.shopclues.com/images1/thumbnails/118409/320/320/153714612-118409763-1763572292.jpg — net::ERR_ABORTED`

---

## Product / promo images failing to load (3 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://s3-ap-southeast-1.amazonaws.com/bizompictures/612200148ac651a4b6b40dcaaa51f5.jpg — net::ERR_ABORTED`

---

## Product / promo images failing to load (3 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://prodondcdoc.easypay.co.in/ondc_seller_product/EP_SELLER_EXCOEGK2KQ/EP_SELLER_EXCOEGK2KQ_IMG_1768999350383.webp — net::ERR_ABORTED`

---

## Product / promo images failing to load (2 occurrences)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://www.mystore.in/s/62ea2c599d1398fa16dbae0a/645fb723e69fb09b72c564c4/juice-1024x1024.png — net::ERR_ABORTED`

---

## Analytics blocked by Content Security Policy (2 occurrences)

The buyer app's own Content Security Policy is blocking its analytics endpoints (Google Analytics, Amplitude, etc.). Every page view, the browser refuses to send the data.

**Why this matters:** Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization is impossible without data.

**Recommendation:** Update the Content-Security-Policy `connect-src` directive to allow the analytics domains the app uses (e.g., `*.google-analytics.com`, `*.amplitude.com`, `*.cloudflareinsights.com`). Verify in DevTools → Console that no CSP violations remain on a fresh load.

**Reproduce:**
- URL: https://hamaramall.com/deals
- Open https://hamaramall.com/deals
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://sr-client-cfg.amplitude.com/config/ccae7eb8d21de777a86ea160b11447d3?config_group=browser — net::ERR_ABORTED`

---

## Product / promo images failing to load (1 occurrence)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://nstoreassets.s3.amazonaws.com/30227_L/114.jpg — net::ERR_ABORTED`

---

## Product / promo images failing to load (1 occurrence)

Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.

**Why this matters:** Broken product images are one of the most damaging UX defects. Users skip products they can't see.

**Recommendation:** Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.

**Reproduce:**
- URL: https://hamaramall.com/categories?parent=fashion
- Open https://hamaramall.com/categories?parent=fashion
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `GET https://ondc-kas.s3.amazonaws.com/Product-Images/MpId-12/ClientId-3367/26e17fc2-7ffe-4031-bfe2-3d369dc5251a — net::ERR_BLOCKED_BY_ORB`

---

## Third-party services blocked by CSP (4 occurrences)

The app's Content Security Policy blocks third-party services (chat widgets, marketing pixels, etc.).

**Why this matters:** May silently disable features the marketing or growth team is paying for.

**Recommendation:** Audit the CSP `connect-src` and `script-src` against the list of third-party tools the app intends to use. Either whitelist them or remove the unused tools.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `Connecting to 'https://www.google.com/g/collect?v=2&tid=G-M5QGZ5HEE9&gtm=45je64u0v9198445662za200zd9198445662&_p=1777917553344&gcd=13l3l3l3l1l1&npa=0&dma=0&are=1&cid=2036089056.1777917555&frm=0&pscdl=`

---

## Console warnings & deprecation notices (2 occurrences)

Various browser console warnings — usually deprecated APIs, cookie issues, or library debug messages. Often noise but can hide real signals.

**Why this matters:** Most are harmless, but a noisy console makes it harder for the team to spot real bugs during development.

**Recommendation:** Triage and silence the harmless ones; investigate the rest case-by-case.

**Reproduce:**
- URL: https://hamaramall.com/
- Open https://hamaramall.com/
- Open DevTools (F12 / Cmd+Opt+I)
- Go to the Console tab
- Reload the page
- Look for the error pattern below
- Expected error: `POST https://hamaramall.com/cdn-cgi/rum? — net::ERR_ABORTED`

---
