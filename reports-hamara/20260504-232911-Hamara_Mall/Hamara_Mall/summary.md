# Hamara Mall — ONDC Buyer App Audit Summary

**URL:** https://hamaramall.com
**Audited:** 2026-05-04T18:01:37.747Z
**Pages crawled:** 5

---

## Verdict: Needs Work

**Why:**
- Homepage scores below 50% on the conversion benchmark checklist (13/21 failed)
- 52 broken product/promo image(s) detected
- Homepage CLS 1.47 (severe layout shift; >0.25)
- Analytics is broken (CSP blocks GA / Amplitude / similar)
- No trust signals on homepage

---

## Conversion Benchmark Score

**17 / 76** checks passing against high-conversion consumer e-commerce patterns (Amazon, Flipkart, Swiggy, Zomato, Blinkit, Myntra benchmarks).

---

## Headline

Hamara Mall positions itself as a multi-category mall, but the homepage hero is dominated by an IPL gaming carousel that doesn't communicate any shopping value above the fold. Trust signals are absent and category identity is mixed (Skincare, Grocery, and Financial Services are surfaced as peers).

---

## 🚨 Top 3 issues to address

**1. IPL gaming hero dominates the homepage**
🛒 Customer-visible · Conversion: high · Effort: M

The "Pick Your Side / Back your team & win coupons" gaming banner takes ~60% of the viewport on desktop and mobile. The CTA is "Tap Here to Get Started" for a game, not for shopping. No products or category tiles are visible above the fold.

*Recommendation:* Move products/categories above the fold. Demote the IPL banner to slot 2 or remove it entirely after the IPL season. Add a clear primary identity for the homepage (multi-category mall, fashion-first, or grocery-first).

---

**2. No trust signals on homepage**
🛒 Customer-visible · Conversion: high · Effort: M

Above the fold, no delivery time, no free-delivery threshold, no return-policy hint, no rating/review snippet. New users have no signal that this is a trustworthy place to shop.

*Recommendation:* Add a 3-badge trust strip near the location selector: free delivery / easy returns / secure payments. Compare against DigiHaat's "Low Commissions / No Hidden Charges / No Surge Pricing" pattern.

---

**3. No browsing entry points above the fold**
🛒 Customer-visible · Conversion: high · Effort: M

No browsing entry points above the fold; carousel takes 0% of viewport. Returning shoppers expect to start browsing immediately; a hero-only homepage costs 10-20% in homepage→category click-through.

*Recommendation:* Demote the hero/promo banner to slot 2; surface 4-6 category tiles or trending products above the fold.


---

## 🧪 Top 3 hypotheses to test next sprint

**1. Test: replace IPL hero with categories-first homepage**

- *Variant A (current):* Variant A — current: IPL gaming carousel ("Pick Your Side / Tap Here to Get Started") occupies above-the-fold.
- *Variant B (proposed):* Variant B — top 4-6 categories as large tiles above the fold (Grocery, Fashion, Electronics, Skincare). IPL banner demoted to slot 2 with a shopping framing ("Up to 80% off cricket merchandise").
- *Metric:* Homepage → category CTR, time-to-first-add-to-cart, sessions-with-purchase
- *Sample / duration:* ~5,000 unique homepage sessions per variant · 7-14 days, including at least one weekend

---

**2. Test: add a 3-badge trust strip**

- *Variant A (current):* Variant A — no trust badges on homepage.
- *Variant B (proposed):* Variant B — sticky trust strip near header: ⚡ Free delivery on orders above ₹499 · ↩️ 7-day easy returns · 🔒 Secure payments.
- *Metric:* First-purchase conversion rate (new users), payment-step abandonment
- *Sample / duration:* ~10,000 new-user homepage sessions per variant · 14 days minimum

---

**3. Test: hero-only homepage vs. categories-first**

- *Variant A (current):* Variant A — current: large hero/promo banner occupies most of above-the-fold; categories or products are below the fold.
- *Variant B (proposed):* Variant B — categories-first: 4-6 category tiles or trending products above the fold; hero/promo demoted to slot 2.
- *Metric:* Homepage → category click-through rate, homepage scroll depth, time-to-first-add-to-cart
- *Sample / duration:* ~5,000 unique homepage sessions per variant (mobile + desktop combined) · 7-14 days, ideally including a weekend


---

## ⚙️ Backend / Tech notes

- 17 root-cause clusters detected from 156 raw console/network events.
- Top issue: Product / promo images failing to load

---

_Forward this summary to the Buyer-App PM. The full report is at `report.html` in the same folder; per-finding "send to PM" snippets are at `for-pm.md`._
