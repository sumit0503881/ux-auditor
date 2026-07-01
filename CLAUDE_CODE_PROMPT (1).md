# ONDC Buyer App Audit Tool — Claude Code Prompt

Copy everything below and paste it into Claude Code CLI.

---

## The Prompt

Build a self-hosted Node.js tool called `ondc-buyer-app-auditor` that automatically audits ONDC Buyer web apps for technical quality AND product/UX improvements. This tool is used internally by the ONDC Category Team to evaluate buyer apps in the ecosystem. It should think like a Product Manager, not just a QA bot.

## Context — What Are ONDC Buyer Apps?

ONDC (Open Network for Digital Commerce) is India's open e-commerce protocol. Multiple "Buyer Apps" connect to this network — each is a consumer-facing shopping app (web or mobile). Examples:

1. **Hamara Mall** (https://hamaramall.com) — built by nStore, multi-category (fashion, grocery, electronics). SPA built on Nuxt.js, heavily client-side rendered. Uses query-param categories like `/categories?parent=fashion`. Content is location-gated (user must set a delivery location). Homepage shows deals, categories. Very minimal SSR — the HTML shell is almost empty without JS.

2. **DigiHaat** (https://digihaat.in/en) — built by Nirmit Bharat. Food-heavy homepage (like Swiggy/Zomato). Clean URL paths like `/en/sc/food/pizza`, `/en/sc/grocery/atta-dal-rice-oil-masala`. Has "What's on your mind" food grid, brand carousels (Chaayos, KFC, McDonald's), promotional banner widgets, Restaurants/Dishes toggle, Veg/Non-Veg filters. Better SSR than Hamara Mall. Also has legal pages (`/en/terms-condition`, `/en/privacy-policy`).

These apps are SPAs. A simple HTTP crawler won't work — you MUST use a headless browser that renders JavaScript.

## Architecture

Build these layers:

### Layer 1: SPA Crawler (Playwright)
- Accept a URL + optional seed paths, OR a JSON config file listing multiple buyer apps
- Launch headless Chromium via Playwright
- For each app:
  - Navigate to each seed URL
  - Wait for JS hydration (wait for `networkidle` + a configurable extra delay of 3 seconds for SPA rendering)
  - Handle common ONDC patterns: location-selection modals/popups (try to dismiss or set a default location like "New Delhi, 110001"), cookie consent banners, app-download interstitials
  - Discover internal links on each page (all `<a href>` pointing to same domain)
  - Crawl discovered links up to a configurable max (default 50 pages)
  - De-duplicate URLs (normalize query params, trailing slashes)
  - For each page visited: capture full-page screenshots at TWO viewports:
    - Desktop: 1440×900
    - Mobile: 375×812 (iPhone-like)
  - Store screenshots in `./reports/{app-name}/screenshots/`

### Layer 2: Technical Auditors
Run these on every crawled page:

**2a. Broken Links & Resources**
- Check every `<a href>`, `<img src>`, `<script src>`, `<link href>` on the page
- For internal links: verify they don't 404 (use Playwright navigation or fetch HEAD requests)
- For images: verify they load (check naturalWidth > 0 or fetch HEAD)
- For external links: fetch HEAD, log status codes
- Flag: 404s, 5xx errors, empty hrefs, javascript:void(0), links to `#` that don't have corresponding anchors
- Severity: broken internal links = critical, broken images = high, broken external = medium

**2b. Console Errors & Network Failures**
- Listen to `page.on('console')` for errors and warnings
- Listen to `page.on('pageerror')` for uncaught JS exceptions
- Listen to `page.on('requestfailed')` for failed network requests
- Capture: message, URL, line number if available
- Severity: uncaught exceptions = critical, failed API requests = high, console warnings = low

**2c. Accessibility (axe-core)**
- Use `@axe-core/playwright` to run axe on every page
- Capture violations grouped by WCAG level (A, AA, AAA)
- For each violation: description, affected element selector, impact level
- Severity mapping: critical/serious = high, moderate = medium, minor = low

**2d. Performance Metrics**
- Use Playwright's `page.evaluate` to collect from `performance` and `PerformanceObserver`:
  - Page load time (navigationStart to loadEventEnd)
  - DOM Content Loaded time
  - First Contentful Paint (FCP)
  - Largest Contentful Paint (LCP) — use PerformanceObserver
  - Cumulative Layout Shift (CLS) — use PerformanceObserver
  - Total page weight (sum of all transferred bytes via `performance.getEntriesByType('resource')`)
  - Number of HTTP requests
  - Number of images, scripts, stylesheets
- Flag: LCP > 2.5s = high, LCP > 4s = critical, CLS > 0.1 = medium, CLS > 0.25 = high, page weight > 5MB = medium

**2e. SEO Basics**
- Check: `<title>` exists and is reasonable length (30-60 chars)
- Check: `<meta name="description">` exists (120-160 chars)
- Check: `<meta name="viewport">` present
- Check: `<h1>` exists and is unique per page
- Check: images have alt text
- Check: canonical URL present
- Check: Open Graph tags present (og:title, og:description, og:image)
- Severity: missing title = high, missing description = medium, missing alt = medium

### Layer 3: AI Product Manager Analysis (Claude API) ← THIS IS THE KEY DIFFERENTIATOR

For each page screenshot (both desktop and mobile), send it to the Claude API (model: claude-sonnet-4-20250514) with a structured PM-analysis prompt. This is what elevates the tool from a QA checker to a Product Manager.

**Setup:** Use the Anthropic SDK (`@anthropic-ai/sdk`). The ONDC team will set their API key via `ANTHROPIC_API_KEY` env var.

**For each page, send the screenshot to Claude with this system prompt:**

```
You are a senior Product Manager auditing an ONDC Buyer App (an Indian e-commerce/food-delivery shopping application). Analyze this screenshot and provide a structured assessment.

For each observation, classify it as:
- FINDING: Something clearly wrong or suboptimal that should be fixed
- HYPOTHESIS: Something that MIGHT be an issue but needs data/testing to confirm. For each hypothesis, you MUST provide:
  - Variant A (current state) description
  - Variant B (proposed change) description
  - What metric to measure (e.g., click-through rate, conversion, time-on-page)
  - Suggested A/B test design (sample size, duration, success criteria)

Analyze these specific dimensions:

1. OFFER & DEAL VISIBILITY
   - Are offers/discounts visible at first glance?
   - Is the discount amount/percentage shown clearly?
   - Is the original price vs discounted price shown?
   - Is there a sense of urgency (limited time, stock)?
   - Are offer cards the right size — too small to notice or too large wasting space?

2. CARD DESIGN & INFORMATION HIERARCHY
   - Do product/restaurant cards show the right information?
   - Should price be on the card or only on detail page?
   - Is the card size appropriate for the content density?
   - Is the most important info (price, rating, delivery time) immediately visible?
   - Are images high quality and appropriately sized?
   - Is there enough whitespace or is it cluttered?

3. NAVIGATION & DISCOVERABILITY
   - Can users easily find what they're looking for?
   - Are categories intuitive and well-organized?
   - Is the search bar prominent enough?
   - Are filters useful and accessible?
   - Is the location selector clear (critical for ONDC apps)?

4. TRUST & CONVERSION SIGNALS
   - Are there ratings, reviews, or social proof?
   - Is the "Add to Cart" / "Order" CTA prominent?
   - Are delivery estimates visible?
   - Are return/refund policies discoverable?

5. MOBILE EXPERIENCE (if mobile screenshot)
   - Are tap targets large enough (min 44x44px)?
   - Is text readable without zooming?
   - Are important actions reachable by thumb?
   - Is the bottom navigation effective?

6. EMPTY STATES & EDGE CASES
   - What happens if no results are found?
   - What happens if the location has no sellers?
   - Are loading states graceful or jarring?
   - Are error states helpful?

Respond in this exact JSON format:
{
  "page_type": "homepage|category|product_listing|product_detail|cart|search|other",
  "overall_score": 1-10,
  "findings": [
    {
      "type": "FINDING",
      "dimension": "offer_visibility|card_design|navigation|trust_signals|mobile_ux|empty_states",
      "severity": "critical|high|medium|low",
      "title": "Short title",
      "description": "What's wrong and why it matters",
      "recommendation": "What to do about it"
    }
  ],
  "hypotheses": [
    {
      "type": "HYPOTHESIS",
      "dimension": "offer_visibility|card_design|navigation|trust_signals|mobile_ux|empty_states",
      "title": "Short title of what to test",
      "current_state": "Description of Variant A (how it is now)",
      "proposed_change": "Description of Variant B (what to try)",
      "metric_to_measure": "The KPI that would tell us which is better",
      "ab_test_design": {
        "hypothesis_statement": "If we [change], then [metric] will [improve/decrease] by [expected %]",
        "sample_size": "Estimated users needed per variant",
        "duration": "Suggested test duration",
        "success_criteria": "What result would make us ship Variant B"
      },
      "data_needed": "What existing data could we look at BEFORE running the test"
    }
  ],
  "quick_wins": ["List of easy fixes that don't need A/B testing"],
  "summary": "2-3 sentence PM summary of this page's health"
}
```

**Important implementation details for the AI PM layer:**
- Send screenshots as base64 images in the Claude API request
- Send both desktop AND mobile screenshots for each page in the same request so Claude can compare
- Add the page URL and app name as context in the user message
- Parse the JSON response and merge it into the report
- If Claude API fails (rate limit, timeout), log the error and continue — the technical audit results should still be in the report
- Add a `--skip-ai` flag to run only technical audits without calling Claude API (useful for quick runs or when API key isn't set)
- Rate limit Claude API calls: max 5 requests per minute with exponential backoff

### Layer 4: HTML Report Generator

Generate a single self-contained HTML file per audit run at `./reports/{timestamp}-{app-name}/report.html`. If auditing multiple apps, also generate a `./reports/{timestamp}-comparison/report.html` that compares them side by side.

**Single App Report Structure:**

1. **Header** — App name, URL, audit date/time, overall health score (0-100)
2. **Executive Summary** — For the ONDC Category Team: top 5 critical issues, top 5 PM recommendations, overall verdict (Ready / Needs Work / Critical Issues)
3. **Score Dashboard** — Visual scores for each dimension:
   - Technical Health (broken links, console errors)
   - Accessibility Score (from axe-core)
   - Performance Score (Core Web Vitals)
   - SEO Score
   - UX/PM Score (from Claude AI analysis)
4. **PM Insights Section** — This is the most important section for the ONDC team:
   - AI-generated findings grouped by dimension (Offer Visibility, Card Design, Navigation, etc.)
   - Each finding has: screenshot thumbnail (clickable to enlarge), severity badge, description, recommendation
   - Hypotheses section: each hypothesis shows the two variants side-by-side with the A/B test design
   - Quick wins checklist
5. **Technical Findings** — Grouped by auditor:
   - Broken links table (URL, status code, found on page, severity)
   - Console errors table
   - Accessibility violations table
   - Performance metrics table per page
   - SEO issues table
6. **Page-by-Page Gallery** — Screenshots of every crawled page (desktop + mobile side by side) with per-page scores
7. **Footer** — Tool version, audit duration, pages crawled count

**Multi-App Comparison Report:**
- Side-by-side score cards for all audited apps
- "Best in class" and "Needs most work" per dimension
- Comparative screenshot gallery (same page type across apps, e.g., all homepages side by side)

**Report design:** Make it clean, professional, and printable. Use a system font stack. Color-code severities (red=critical, orange=high, yellow=medium, blue=low). Embed screenshots as base64 so the HTML is fully self-contained. Add a print stylesheet.

### Layer 5: CLI Interface

Use `commander` for CLI:

```bash
# Audit a single app
node src/index.js --url https://hamaramall.com --name "Hamara Mall"

# Audit a single app with custom seed paths
node src/index.js --url https://digihaat.in/en --name "DigiHaat" --seeds "/,/en/sc/food/pizza,/en/sc/grocery/atta-dal-rice-oil-masala"

# Audit all apps from config
node src/index.js --config config/buyer-apps.json

# Quick technical-only audit (no AI analysis)
node src/index.js --url https://hamaramall.com --name "Hamara Mall" --skip-ai

# Set max pages to crawl
node src/index.js --url https://hamaramall.com --name "Hamara Mall" --max-pages 20

# Mobile-only audit
node src/index.js --url https://hamaramall.com --name "Hamara Mall" --mobile-only
```

Use `chalk` for colored CLI output and `ora` for spinners showing progress.

## Config File Format

Create `config/buyer-apps.json`:

```json
{
  "settings": {
    "max_pages_per_app": 50,
    "timeout_ms": 30000,
    "spa_wait_ms": 3000,
    "viewports": {
      "desktop": { "width": 1440, "height": 900 },
      "mobile": { "width": 375, "height": 812, "deviceScaleFactor": 3 }
    },
    "claude_api": {
      "model": "claude-sonnet-4-20250514",
      "max_tokens": 4096,
      "requests_per_minute": 5
    }
  },
  "apps": [
    {
      "name": "Hamara Mall",
      "url": "https://hamaramall.com",
      "built_by": "nStore",
      "seed_paths": ["/", "/deals", "/categories?parent=fashion", "/categories?parent=grocery", "/categories?parent=electronics"],
      "location": { "city": "New Delhi", "pincode": "110001" }
    },
    {
      "name": "DigiHaat",
      "url": "https://digihaat.in/en",
      "built_by": "Nirmit Bharat",
      "seed_paths": ["/", "/en/sc/food/pizza", "/en/sc/food/burger", "/en/sc/grocery/atta-dal-rice-oil-masala", "/en/sc/electronics/mobile-phone", "/en/terms-condition"],
      "location": { "city": "New Delhi", "pincode": "110001" }
    }
  ]
}
```

## Project Structure

```
ondc-buyer-app-auditor/
├── package.json
├── README.md
├── config/
│   └── buyer-apps.json
├── src/
│   ├── index.js              # CLI entry point & orchestrator
│   ├── crawler/
│   │   └── spa-crawler.js    # Playwright-based SPA crawler
│   ├── auditors/
│   │   ├── broken-links.js
│   │   ├── console-errors.js
│   │   ├── accessibility.js
│   │   ├── performance.js
│   │   ├── seo.js
│   │   └── ux-heuristics.js  # Basic programmatic UX checks
│   ├── ai/
│   │   └── pm-analyzer.js    # Claude API integration for PM analysis
│   └── reporters/
│       ├── html-reporter.js  # Single app report
│       └── comparison-reporter.js  # Multi-app comparison
└── reports/                   # Generated reports go here
```

## Key Implementation Notes

1. **SPA Handling is Critical** — These apps render almost nothing in static HTML. After `page.goto()`, you MUST wait for `networkidle` PLUS an additional 3-second delay. Some pages have lazy-loaded content — scroll to bottom before capturing the full screenshot.

2. **Location Modals** — ONDC apps often show a "Choose your location" modal on first visit. The crawler should try to detect and dismiss these. Common patterns:
   - Look for elements with text like "Choose location", "Deliver to", "Set location", "Enter pincode"
   - Try clicking a close/dismiss button first
   - If that fails, try entering a pincode (110001) in any visible input field
   - Set a cookie or localStorage value if that's how the app persists location

3. **De-duplication** — URLs like `/categories?parent=fashion` and `/categories?parent=fashion&page=1` should be treated as different pages, but `/page#section1` and `/page#section2` should be the same page.

4. **Screenshot Strategy** — For the AI PM analysis to work well:
   - Take full-page screenshots (not just viewport)
   - Also take viewport-only screenshots (what user sees first without scrolling) — this is critical for "above the fold" analysis
   - Capture screenshots AFTER closing any location modals or cookie banners

5. **Error Resilience** — If one page fails to load, log it and continue. If one auditor fails on a page, log it and continue with other auditors. The tool should never crash mid-audit.

6. **Claude API Usage** — Send viewport screenshots (not full-page) to Claude for PM analysis, since that's what users actually see. Send both desktop and mobile viewport screenshots in the same message. Parse the JSON response robustly — use try/catch and handle malformed responses.

## Testing

After building, test against these two apps:
1. `node src/index.js --url https://hamaramall.com --name "Hamara Mall" --max-pages 10`
2. `node src/index.js --url https://digihaat.in/en --name "DigiHaat" --max-pages 10`
3. `node src/index.js --config config/buyer-apps.json --max-pages 5` (comparison mode)

Open the generated HTML reports and verify they look correct.

## README

Include a README.md with:
- What this tool does (for ONDC team context)
- Prerequisites (Node.js 18+, Anthropic API key)
- Setup instructions (`npm install`, `npx playwright install chromium`, `export ANTHROPIC_API_KEY=...`)
- Usage examples
- How to add a new buyer app to the config
- How to read the report (what each score means)
- How to schedule periodic audits (cron job example)
