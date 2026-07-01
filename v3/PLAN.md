# v3 — World-class buyer-app auditor

## Goals (in priority order)

1. **Find broken links and dead ends a customer would experience** — not just HTTP errors, but interactive failures (cart that doesn't add, search that returns nothing, filters that don't filter, banners that look clickable but aren't).
2. **Surface UX improvements** with a customer-journey narrative and benchmarked against high-conversion consumer apps (Amazon, Flipkart, Myntra, Swiggy, Blinkit, Meesho, BigBasket).

## What's preserved from v1/v2

- Strict broken-image detection (slow scroll + force-eager + image.decode + HEAD verify) — the v2 fix that eliminated the false-positive flood.
- Non-clickable apparent CTA detection — the v2 differentiator. No established crawler does this.
- Customer journey diagnosis (Step 1-5 friction narrative).
- Per-issue ⚒ "What top consumer apps do" callout.
- Per-issue 🧪 A/B test design (Variant A · B · metric · expected lift · sample/duration).
- "What's working — preserve these" green box per page.
- Plain-English findings; no DevTools instructions for the Category Manager.
- Tech-team detail collapsed under each finding for engineering forwarding.

## Architecture

```
v3/
├── PLAN.md                         (this file)
├── README.md
├── config/apps.json                (Hamara Mall + DigiHaat configs)
├── output/                         (reports go here)
└── src/
    ├── crawl.js                    (main entry: orchestrator)
    ├── report.js                   (generates HTML from crawl JSON)
    ├── core/
    │   ├── browser.js              (Playwright launch, viewports)
    │   ├── navigate.js             (load + slow-scroll + modal dismissal)
    │   ├── fingerprint.js          (page-state diff for click-test)
    │   └── helpers.js              (URL utils, HTML escape, HEAD fetch)
    ├── auditors/
    │   ├── images.js               (HEAD-verified broken images)
    │   ├── ctas.js                 (non-clickable apparent CTAs)
    │   ├── redirects.js            (redirect chains + loops)
    │   ├── mixed-content.js        (http on https)
    │   ├── sitemap.js              (sitemap.xml + robots.txt validity)
    │   ├── structured-data.js      (JSON-LD Product/Organization audit)
    │   ├── search.js               (canned-query submission)
    │   ├── filters.js              (click first filter chip; verify result change)
    │   ├── cart.js                 (Add to Cart → /cart → verify)
    │   ├── empty-states.js         (visit /cart, /search?q=xyz with no results)
    │   ├── notfound.js             (404-page UX recovery options)
    │   └── performance.js          (LCP/CLS/FCP/INP, broadband + throttled 4G)
    ├── reporters/
    │   ├── html.js                 (single self-contained report)
    │   └── markdown.js             (summary.md + for-pm.md)
    └── ux/
        ├── content.js              (Hamara Mall + DigiHaat hand-curated UX content)
        └── journey.js              (customer-journey diagnosis text)
```

## Auditor interface contract

Every auditor exports:

```js
export const NAME = 'cart-flow';
export async function run(page, ctx) {
  // page: live Playwright page (already loaded + slow-loaded)
  // ctx: { url, label, app, screenshotDir, browser }
  // returns: array of finding objects
}
```

Every finding object has the same shape:

```js
{
  kind: string,                   // e.g. 'cart-add-to-cart-fails'
  severity: 'critical'|'high'|'medium'|'low',
  title: string,                  // CM-readable headline
  pageUrl: string,                // page where finding applies
  whatBroken: string,             // plain English: what the customer sees
  howToVerify: string,            // browser-only steps to reproduce
  whyItMatters: string,           // business/UX impact
  screenshot?: string,            // optional path to screenshot
  techDetails?: object,           // optional collapsed tech detail
  meta?: object,                  // any extra data
}
```

This means the reporter can render any finding from any auditor uniformly — no per-auditor render code.

## What's new in v3 (12 auditors total)

| Auditor | What it detects | Customer-impact category |
|---|---|---|
| `images` (ported) | Broken images, HEAD-verified | Visible defect |
| `ctas` (ported) | Banners/images that look clickable but don't navigate | Visible defect |
| `redirects` ★ | 301 chains > 2 hops, redirect loops | Slow loads, dead ends |
| `mixed-content` ★ | http:// asset on https:// page | Browser warning, partial-load |
| `sitemap` ★ | sitemap.xml malformed; robots.txt blocks key pages | SEO + indexing |
| `structured-data` ★ | Missing/invalid JSON-LD on PDPs | Search-result rich snippets |
| `search` ★ | Search returns 0 results for valid queries; takes >5s | Discovery dead end |
| `filters` ★ | Filter chips don't actually filter | Discovery broken |
| `cart` ★ | "Add to Cart" silently fails; cart page missing items | Conversion broken |
| `empty-states` ★ | Empty cart/search lacks recovery; no recommendations | Dead-end UX |
| `notfound` ★ | 404 page is dumb (no search, no category links) | Dead-end UX |
| `performance` ★ | LCP/CLS/FCP/INP at desktop + emulated 4G | Slow-network UX |

(★ = new in v3)

## Testing approach

Tests run incrementally as auditors are added:

1. After core helpers: smoke test (load Hamara Mall homepage, dismiss modals, capture screenshot).
2. After auditor batch 1 (images, ctas, passive auditors): run on homepage + fashion category; verify: 0 broken images, 1 non-clickable CTA on fashion (matches user's verified example).
3. After auditor batch 2 (interactive flows): run search test ("atta"), filter test, cart test on Hamara Mall.
4. After performance: run with `--throttle 4g` and confirm Web Vitals worsen as expected.
5. End-to-end: full audit on Hamara Mall + the comparison apps, generate report, manual review.

## Out of scope for v3

- Cross-browser (WebKit, Firefox) — high cost, low signal for our use case.
- Real-device testing via BrowserStack — out of scope; we emulate.
- Touch-gesture testing — too brittle to automate reliably.
- Form-validation per-field — needs per-app curation; punt to v4.
- Spell check / content audit — outside our two stated goals.

## Target output

For each app crawled:

```
output/{app-slug}-{timestamp}/
├── crawl.json                # raw findings, machine-readable
├── report.html               # single self-contained report
├── summary.md                # CM-friendly forwardable summary
├── for-pm.md                 # per-finding "send to PM" snippets
└── screenshots/              # all captured screenshots
```

Report has two sections (unchanged from v2 framing):

- **Section 1 · Findings** — all auditors' findings, sorted by severity, uniform card format.
- **Section 2 · UX Improvements** — customer-journey arc + per-page deep-dive with works-well + 🏆 standards callout + 🧪 A/B test design.
