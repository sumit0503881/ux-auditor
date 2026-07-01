# ondc-buyer-app-auditor — v3

A world-class crawler for ONDC buyer apps. Finds broken links, dead ends, and customer-visible UX defects; surfaces UX improvements benchmarked against high-conversion consumer apps; outputs a clean HTML report a Category Manager can read in 10 minutes and forward to a Buyer-App PM.

## Install

```bash
cd ..  # back to project root
npm install
npx playwright install chromium
```

## Usage

```bash
# Audit Hamara Mall
node v3/src/crawl.js --app "Hamara Mall"

# Audit on throttled 4G network
node v3/src/crawl.js --app "Hamara Mall" --throttle 4g

# Audit all apps in config
node v3/src/crawl.js

# Generate / regenerate the HTML report from an existing crawl.json
node v3/src/report.js v3/output/<run-dir>
```

Output goes to `v3/output/<app-slug>-<timestamp>/`:
```
crawl.json            (raw findings)
report.html           (single self-contained report)
screenshots/          (all captured screenshots)
```

## What it checks

12 auditors:

**Page-level** (every page):
- `images` — broken images, HEAD-verified (no lazy-load false positives)
- `ctas` — non-clickable apparent CTAs (banner that looks clickable but does nothing)
- `redirects` — redirect chains > 2 hops, redirect loops
- `mixed-content` — http:// asset on https:// page
- `structured-data` — JSON-LD missing/invalid on PDPs
- `performance` — Core Web Vitals (LCP, CLS, FCP, TBT); supports throttled-4G

**Flow** (run on appropriate pages):
- `search` — submit canned queries; flag dead/empty/erroring search
- `filters` — click first filter chip on category; flag if filter does nothing
- `cart` — first product → Add to Cart → /cart → verify item

**Site-wide** (run once per app):
- `sitemap` — robots.txt + sitemap.xml validity
- `empty-states` — empty cart UX (recovery options?)
- `notfound` — 404 page UX (search + categories?)

## Architecture

See `PLAN.md` for full architecture, auditor interface, and design notes.

```
v3/
├── PLAN.md                 (planning doc)
├── README.md               (this)
├── config/apps.json        (Hamara Mall, etc.)
├── output/                 (generated reports)
└── src/
    ├── crawl.js            (orchestrator)
    ├── report.js           (HTML report generator)
    ├── core/               (browser, navigate, fingerprint, helpers)
    ├── auditors/           (12 auditors)
    ├── reporters/          (HTML / Markdown)
    └── ux/                 (hand-curated UX content + journey diagnosis)
```

## What's preserved from earlier versions

- Strict broken-image detection (slow scroll + force-eager + decode + HEAD verify)
- Non-clickable apparent CTA detection (the v2 differentiator)
- Customer journey diagnosis (5-step friction narrative)
- 🏆 "What top consumer apps do" callout per UX issue
- 🧪 A/B test design (Variant A / B / metric / expected lift / sample/duration)
- "What's working — preserve these" green box per page
- Plain-English findings; no DevTools instructions
- Tech-team detail collapsed under each finding

## What's new in v3

- Cart-flow auditor (Add to Cart → /cart → verify)
- Search submission auditor
- Filter interaction auditor
- Redirect-chain detection
- Mixed-content detection
- 404-page UX auditor
- Empty-cart UX auditor
- Sitemap + robots.txt validation
- Structured-data audit for PDPs
- Throttled-4G performance pass

## Limitations

- Chromium only (no Firefox / WebKit testing)
- Mobile via emulation (no real-device cloud)
- No payment-flow testing (would need test cards)
- UX content for new apps must be hand-curated — auto-generation requires API key (use `bin/index.js --skip-ai` from earlier versions for AI path)
