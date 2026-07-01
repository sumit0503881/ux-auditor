#!/usr/bin/env node
// Generates the focused Hamara Mall HTML report.
//   Section 1 — Broken Experience Findings (clustered, plain-English, with screenshots)
//   Section 2 — UX Improvements (customer journey arc + per-page deep-dive)

import fs from 'node:fs/promises';
import path from 'node:path';
import { UX_CONTENT, JOURNEY_DIAGNOSIS, DUPLICATE_PAGE_SLUGS } from './hamaramall-ux-content.js';

const OUT_DIR = path.resolve('hamaramall-final');
const CRAWL_JSON = path.join(OUT_DIR, 'crawl.json');
const REPORT_PATH = path.join(OUT_DIR, 'report.html');

// ─── Broken-link / broken-experience definition (kept for reference) ─────────
const APPROVED_DEFINITION = [
  { num: 1, title: 'Hard HTTP error', desc: 'Page or asset returns 4xx, 5xx, network timeout, or DNS failure.', sev: 'Critical' },
  { num: 2, title: 'Empty / placeholder href', desc: 'Link has no destination — href="", "#", or "javascript:void(0)". Click goes nowhere.', sev: 'High' },
  { num: 3, title: 'Broken image', desc: 'An image fails to load and shows the broken-image placeholder to the customer.', sev: 'High' },
  { num: 4, title: 'Dead-end page', desc: 'Page loads but is empty / shows "no results" / has no usable content.', sev: 'Medium' },
  { num: 5, title: 'Same-page no-op', desc: 'Link resolves to the current page with no anchor target — clicking does nothing visible.', sev: 'Low' },
  { num: 6, title: 'Wrong-target link', desc: 'Internal link routes to external unexpectedly, or external link points to a parked/expired domain.', sev: 'Medium' },
];

// ─── Override map for known broken-image clusters ────────────────────────────
// Each override: matches() decides which cluster it applies to; the rest is the
// hand-written plain-English content the report shows.
const BROKEN_IMAGE_OVERRIDES = [
  {
    matches: (cluster) => /profile/i.test(cluster.alt || ''),
    severity: 'high',
    title: 'Profile icon is broken site-wide',
    whatBroken: 'The "Profile" icon at the top-right of the header fails to load. Across 9 pages we visited (homepage, deals, every category, every product page) the icon position appears empty or shows a broken-image placeholder.',
    whereOnPage: 'Top-right corner of the header, immediately to the right of "My Orders".',
    whyItMatters: 'A broken icon visible on every page is the most damaging trust signal a marketplace can have. New customers see it on first load; returning customers see it constantly. It signals an unmaintained app.',
    customerCanVerify: 'Open https://hamaramall.com/ in a browser. Look at the top-right of the header. The Profile icon area is empty or shows a broken-image placeholder.',
    techCause: 'CDN asset (cdn.nlincs.io) does not return the file. Likely deleted, moved, or unauthorised. The reference URL is in the catalog ingestion pipeline; needs cleanup.',
  },
  {
    matches: (cluster) => /carousel|banner/i.test(cluster.alt || ''),
    severity: 'medium',
    title: 'Promotional carousel images failing to load',
    whatBroken: 'Several promotional banner / carousel images on the homepage and category pages fail to load. Customers see blank slots where the marketing visuals should be.',
    whereOnPage: 'Hero / promotional carousels on the homepage and category pages — check above-the-fold and mid-page banner regions.',
    whyItMatters: 'Promotional banners are usually paid placements. Broken banners mean lost campaign value plus a half-finished feel for the customer.',
    customerCanVerify: 'Open the homepage or any category page. Scroll through the promotional banners. Some slots will be blank.',
    techCause: 'Multiple CDN assets on cdn.nlincs.io are missing. Likely a stale carousel content batch — needs re-upload or cleanup of references.',
  },
  {
    matches: (cluster) => /shopclues/i.test(cluster.imageUrl || ''),
    severity: 'critical',
    title: 'Product images failing on category pages (Shopclues CDN)',
    whatBroken: 'Product images hosted on images2.shopclues.com fail to load. The customer sees product cards with blank image areas — they cannot see what they would be buying.',
    whereOnPage: 'Across category pages — most visible on the Fashion category. Affected products include "PrintCultr Solid Men Polo Neck Polyester Blue T-Shirt", "Alokk Mens Regular Fit Solid Shirt", "PrintCultr Men Kurta and Pyjama Set", and others.',
    whyItMatters: 'Product images with no preview is the most damaging customer-visible defect possible — customers will not buy what they cannot see. Conversion impact is direct and severe.',
    customerCanVerify: 'Open https://hamaramall.com/categories?parent=fashion . Scroll through products. Some product cards will show no image.',
    techCause: 'External CDN (images2.shopclues.com) appears to be returning errors or expired assets for these products. Likely a discontinued partner/vendor whose images are no longer accessible — the catalog still references them.',
  },
  {
    matches: (cluster) => /haldiram|sweet|grocery/i.test(cluster.alt || ''),
    severity: 'high',
    title: 'Grocery product images failing to load',
    whatBroken: 'Some grocery product images fail to load (e.g., Haldiram\'s products). Customers cannot see the packaging.',
    whereOnPage: 'On the Grocery category page and grocery product cards across the app.',
    whyItMatters: 'Customers buying packaged food want to see the brand and packaging before adding to cart. Missing images on branded products is particularly damaging.',
    customerCanVerify: 'Open https://hamaramall.com/categories?parent=grocery . Look for the affected product (e.g., Haldiram\'s Rasgulla, Mathri, or Petha). Product image area is blank.',
    techCause: 'CDN asset failure for these specific product images. Catalog references need refresh.',
  },
];

// ─── Default copy for broken images that don\'t hit a specific override ───────
function defaultBrokenImageContent(cluster) {
  const altDisplay = cluster.alt && cluster.alt !== 'Image' ? `"${cluster.alt}"` : '(unnamed image)';
  return {
    severity: cluster.pages.length >= 3 ? 'high' : 'medium',
    title: `Broken image: ${altDisplay}`,
    whatBroken: `An image (${altDisplay}) fails to load. The customer sees a broken-image placeholder where the image should appear.`,
    whereOnPage: 'See the screenshot below — look for the empty/broken-image area on the page.',
    whyItMatters: 'Broken images lower trust and, on product cards, directly hurt conversion (customers do not buy what they cannot see).',
    customerCanVerify: `Open ${cluster.pages[0].pageUrl} and look for an empty or broken-image area on the page.`,
    techCause: 'Image asset does not load — likely missing, expired, or unauthorised on the CDN.',
  };
}

// ─── Process crawl.json into structured findings ─────────────────────────────
function processCrawlData(crawl) {
  const brokenImageClusters = new Map();
  const otherFindings = []; // empty-href, dead-end, http-error, same-page, etc.

  // Visit each page and collect findings
  for (const page of crawl.pages) {
    const f = page.desktop?.audit?.findings || [];
    for (const item of f) {
      if (item.type === 'Broken image') {
        const url = (item.details || '').trim();
        if (!url) continue;
        if (!brokenImageClusters.has(url)) {
          const altMatch = (item.where || '').match(/Image alt: "([^"]*)"/);
          brokenImageClusters.set(url, {
            imageUrl: url,
            alt: altMatch ? altMatch[1] : '',
            pages: [],
          });
        }
        brokenImageClusters.get(url).pages.push({
          pageUrl: page.url,
          pageLabel: page.label,
          screenshot: page.desktop?.screenshots?.viewport,
          mobileScreenshot: page.mobile?.screenshots?.viewport,
        });
      } else if (item.type === 'Same-page no-op') {
        otherFindings.push({
          kind: 'same-page-no-op',
          severity: 'low',
          title: 'A link goes nowhere (clicks back to the same page)',
          where: item.where,
          pageUrl: page.url,
          pageLabel: page.label,
          screenshot: page.desktop?.screenshots?.viewport,
          whyItMatters: 'A link that re-loads the current page wastes the customer\'s click and can feel like the app is broken.',
          customerCanVerify: `Open ${page.url} and click the "${item.where}" link. The URL stays the same; nothing changes.`,
        });
      }
      // (We deliberately ignore console / CSP / network failures — those are
      // tech-team noise, not category-manager-actionable findings.)
    }
  }

  // Convert broken-image map into clustered findings
  const imageClusters = [...brokenImageClusters.values()];

  // Group similar clusters together (by alt + URL pattern) so multiple "Image"
  // clusters with different URLs appear as one finding.
  const groupedClusters = [];
  const grouped = new Set();
  for (const cluster of imageClusters) {
    if (grouped.has(cluster.imageUrl)) continue;
    const override = BROKEN_IMAGE_OVERRIDES.find((o) => o.matches(cluster));
    const peers = imageClusters.filter((c) => !grouped.has(c.imageUrl) && BROKEN_IMAGE_OVERRIDES.find((o) => o.matches(c)) === override);
    for (const p of peers) grouped.add(p.imageUrl);
    const allPages = [...new Set(peers.flatMap((p) => p.pages.map((x) => x.pageUrl)))];
    const allScreenshots = peers.flatMap((p) => p.pages);
    const totalImages = peers.length;
    const totalOccurrences = peers.reduce((acc, p) => acc + p.pages.length, 0);
    groupedClusters.push({
      override,
      anyAlt: peers.find((p) => p.alt)?.alt || '',
      anyUrl: peers[0].imageUrl,
      uniqueImages: totalImages,
      totalOccurrences,
      pageUrls: allPages,
      screenshots: allScreenshots,
    });
  }

  // Build broken-image findings with override or default content
  const brokenImageFindings = groupedClusters.map((g) => {
    const override = g.override;
    const content = override ? {
      severity: override.severity,
      title: override.title,
      whatBroken: override.whatBroken,
      whereOnPage: override.whereOnPage,
      whyItMatters: override.whyItMatters,
      customerCanVerify: override.customerCanVerify,
      techCause: override.techCause,
    } : defaultBrokenImageContent({
      alt: g.anyAlt,
      pages: g.screenshots,
      imageUrl: g.anyUrl,
    });
    return {
      kind: 'broken-image',
      ...content,
      pageUrls: g.pageUrls,
      uniqueImages: g.uniqueImages,
      totalOccurrences: g.totalOccurrences,
      screenshots: g.screenshots,
      anyImageUrl: g.anyUrl,
    };
  });

  // Sort: critical → high → medium → low
  const sevOrder = { critical: 4, high: 3, medium: 2, low: 1 };
  brokenImageFindings.sort((a, b) => (sevOrder[b.severity] || 0) - (sevOrder[a.severity] || 0));
  otherFindings.sort((a, b) => (sevOrder[b.severity] || 0) - (sevOrder[a.severity] || 0));

  return { brokenImageFindings, otherFindings };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function imgToDataUri(p) {
  if (!p) return '';
  try {
    const buf = await fs.readFile(p);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

function severityBadge(sev) {
  const map = { critical: ['#7c1c14', 'CRITICAL'], high: ['#c0392b', 'HIGH'], medium: ['#e67e22', 'MEDIUM'], low: ['#3498db', 'LOW'] };
  const [bg, label] = map[sev] || ['#7f8c8d', 'INFO'];
  return `<span class="badge" style="background:${bg}">${label}</span>`;
}

function definitionTable() {
  return `<table class="def">
    <thead><tr><th>#</th><th>Type</th><th>Definition</th><th>Severity</th></tr></thead>
    <tbody>
      ${APPROVED_DEFINITION.map((d) => `<tr>
        <td>${d.num}</td>
        <td><strong>${escapeHtml(d.title)}</strong></td>
        <td>${escapeHtml(d.desc)}</td>
        <td>${severityBadge(d.sev.toLowerCase())}</td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

// ─── Render a single broken-image finding ────────────────────────────────────
async function renderBrokenImageFinding(f, idx) {
  const screenshot = f.screenshots[0]?.screenshot;
  const screenshotUri = await imgToDataUri(screenshot);
  const examplePageUrl = f.pageUrls[0];
  const totalPages = f.pageUrls.length;

  return `<div class="finding-card">
    <div class="finding-head">
      <div class="finding-num">#${idx + 1}</div>
      <div class="finding-title-area">
        <div class="finding-title">${escapeHtml(f.title)}</div>
        <div class="finding-tags">
          ${severityBadge(f.severity)}
          <span class="meta-pill">📍 Affects ${totalPages} page${totalPages !== 1 ? 's' : ''}</span>
          ${f.uniqueImages > 1 ? `<span class="meta-pill">🖼 ${f.uniqueImages} unique images</span>` : ''}
        </div>
      </div>
    </div>

    <div class="finding-body">
      <div class="row">
        <div class="row-label">What\'s broken (what the customer sees)</div>
        <div class="row-content">${escapeHtml(f.whatBroken)}</div>
      </div>

      <div class="row">
        <div class="row-label">Where on the page</div>
        <div class="row-content">${escapeHtml(f.whereOnPage)}</div>
      </div>

      <div class="row">
        <div class="row-label">How to verify (no DevTools needed)</div>
        <div class="row-content verify">${escapeHtml(f.customerCanVerify)}</div>
      </div>

      <div class="row">
        <div class="row-label">Why this matters</div>
        <div class="row-content">${escapeHtml(f.whyItMatters)}</div>
      </div>

      <div class="row">
        <div class="row-label">Pages where this appears</div>
        <div class="row-content"><details><summary>${totalPages} URL${totalPages !== 1 ? 's' : ''} (click to expand)</summary>
          <ul class="page-list">
            ${f.pageUrls.slice(0, 30).map((u) => `<li><a href="${escapeHtml(u)}" target="_blank">${escapeHtml(u)}</a></li>`).join('')}
            ${f.pageUrls.length > 30 ? `<li class="muted">…and ${f.pageUrls.length - 30} more</li>` : ''}
          </ul>
        </details></div>
      </div>

      ${screenshotUri ? `<div class="row screenshot-row">
        <div class="row-label">Screenshot of an affected page</div>
        <div class="row-content">
          <div class="muted shot-caption">Page: <a href="${escapeHtml(examplePageUrl)}" target="_blank">${escapeHtml(examplePageUrl)}</a></div>
          <img class="shot" src="${screenshotUri}" loading="lazy" alt="Screenshot of ${escapeHtml(f.title)}"/>
        </div>
      </div>` : ''}

      <details class="tech-detail">
        <summary>For the buyer-app\'s tech team — likely cause</summary>
        <div class="tech-body">
          <div><strong>Likely cause:</strong> ${escapeHtml(f.techCause)}</div>
          ${f.anyImageUrl ? `<div><strong>Example failing asset URL:</strong> <code class="break-all">${escapeHtml(f.anyImageUrl)}</code></div>` : ''}
          <div class="muted" style="margin-top:6px">The Category Manager should not need to look at this. Forward to the buyer-app\'s engineering team for fix.</div>
        </div>
      </details>
    </div>
  </div>`;
}

// ─── Render a non-image finding (same-page-no-op, etc.) ──────────────────────
async function renderOtherFinding(f, idx) {
  const screenshotUri = await imgToDataUri(f.screenshot);
  return `<div class="finding-card">
    <div class="finding-head">
      <div class="finding-num">#${idx + 1}</div>
      <div class="finding-title-area">
        <div class="finding-title">${escapeHtml(f.title)}</div>
        <div class="finding-tags">${severityBadge(f.severity)}</div>
      </div>
    </div>
    <div class="finding-body">
      <div class="row"><div class="row-label">Page</div><div class="row-content"><a href="${escapeHtml(f.pageUrl)}" target="_blank">${escapeHtml(f.pageUrl)}</a></div></div>
      ${f.where ? `<div class="row"><div class="row-label">The link in question</div><div class="row-content">${escapeHtml(f.where)}</div></div>` : ''}
      <div class="row"><div class="row-label">How to verify</div><div class="row-content verify">${escapeHtml(f.customerCanVerify)}</div></div>
      <div class="row"><div class="row-label">Why this matters</div><div class="row-content">${escapeHtml(f.whyItMatters)}</div></div>
      ${screenshotUri ? `<div class="row screenshot-row"><div class="row-label">Screenshot</div><div class="row-content"><img class="shot" src="${screenshotUri}" loading="lazy"/></div></div>` : ''}
    </div>
  </div>`;
}

// ─── Render Section 1: Broken Experience ─────────────────────────────────────
async function renderSection1(processed) {
  const { brokenImageFindings, otherFindings } = processed;
  const findingHtml = await Promise.all(brokenImageFindings.map((f, i) => renderBrokenImageFinding(f, i)));
  const otherHtml = await Promise.all(otherFindings.map((f, i) => renderOtherFinding(f, brokenImageFindings.length + i)));

  const total = brokenImageFindings.length + otherFindings.length;
  const summarySev = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of brokenImageFindings) summarySev[f.severity] = (summarySev[f.severity] || 0) + 1;
  for (const f of otherFindings) summarySev[f.severity] = (summarySev[f.severity] || 0) + 1;

  return `<section id="broken" class="report-section">
    <h2>Section 1 · Broken Experience Findings</h2>
    <div class="intro">
      <p><strong>How to read this section:</strong> Each finding describes a piece of the customer experience that is broken. Every finding includes a page URL you can open in your browser and see for yourself — no developer tools needed. The technical cause is moved into a small expandable for the buyer-app\'s engineering team.</p>
      <p>We deliberately do <em>not</em> include browser-console errors or Content-Security-Policy violations here — those are tech-team plumbing issues, not customer-visible defects.</p>
    </div>

    <h3>What we counted as "broken"</h3>
    ${definitionTable()}

    <h3>At a glance</h3>
    <div class="summary-card">
      <div class="summary-headline"><strong>${total}</strong> broken-experience finding${total !== 1 ? 's' : ''} (root-cause clusters, not raw counts)</div>
      <div class="summary-row">
        ${summarySev.critical ? `<span class="summary-pill" style="background:#7c1c14;color:white">${summarySev.critical} Critical</span>` : ''}
        ${summarySev.high ? `<span class="summary-pill" style="background:#c0392b;color:white">${summarySev.high} High</span>` : ''}
        ${summarySev.medium ? `<span class="summary-pill" style="background:#e67e22;color:white">${summarySev.medium} Medium</span>` : ''}
        ${summarySev.low ? `<span class="summary-pill" style="background:#3498db;color:white">${summarySev.low} Low</span>` : ''}
      </div>
    </div>

    <h3>Findings (highest-severity first)</h3>
    ${findingHtml.join('')}
    ${otherHtml.join('')}
  </section>`;
}

// ─── Render Section 2: UX Improvements ───────────────────────────────────────
const ISSUE_NUMS = ['❶','❷','❸','❹','❺','❻','❼','❽','❾','❿','⓫','⓬','⓭','⓮','⓯','⓰','⓱','⓲','⓳','⓴'];

function renderJourneyDiagnosis() {
  return `<div class="journey">
    <h3>Customer Journey Diagnosis</h3>
    <p class="journey-intro">${escapeHtml(JOURNEY_DIAGNOSIS.intro)}</p>
    ${JOURNEY_DIAGNOSIS.steps.map((s) => `
      <div class="journey-step">
        <div class="step-head">${escapeHtml(s.step)}</div>
        <div class="step-row"><strong>What happens:</strong> ${escapeHtml(s.whatHappens)}</div>
        <div class="step-row friction"><strong>Friction:</strong> ${escapeHtml(s.friction)}</div>
      </div>
    `).join('')}
    <div class="journey-net"><strong>Net effect:</strong> ${escapeHtml(JOURNEY_DIAGNOSIS.netEffect)}</div>
  </div>`;
}

function renderUxIssue(issue, idx) {
  return `<div class="ux-issue">
    <div class="ux-issue-num">${ISSUE_NUMS[idx] || '◇'}</div>
    <div class="ux-issue-body">
      <div class="ux-issue-title">${escapeHtml(issue.title)}</div>
      <div class="ux-row"><strong>What to improve:</strong> ${escapeHtml(issue.what)}</div>
      <div class="ux-row"><strong>Why it matters:</strong> ${escapeHtml(issue.why)}</div>
      <div class="ux-row"><strong>E-commerce standard:</strong> ${escapeHtml(issue.standard)}</div>
      ${issue.ab ? `<div class="ux-row ab"><strong>A/B test:</strong>
        <div class="ab-grid">
          <div><span class="ab-lbl">Variant A (current):</span> ${escapeHtml(issue.ab.a)}</div>
          <div><span class="ab-lbl">Variant B (proposed):</span> ${escapeHtml(issue.ab.b)}</div>
          <div><span class="ab-lbl">Metric:</span> ${escapeHtml(issue.ab.metric)}</div>
          <div><span class="ab-lbl">Expected lift:</span> ${escapeHtml(issue.ab.expected)}</div>
          <div><span class="ab-lbl">Sample / duration:</span> ${escapeHtml(issue.ab.sample)}</div>
        </div>
      </div>` : ''}
    </div>
  </div>`;
}

async function renderUxPageBlock(page) {
  const ux = UX_CONTENT[page.slug];
  if (!ux) return '';
  const desktopUri = await imgToDataUri(page.desktop?.screenshots?.viewport);
  const mobileUri = await imgToDataUri(page.mobile?.screenshots?.viewport);

  return `<div class="ux-block">
    <div class="ux-page-head">
      <h3>${escapeHtml(page.label)}</h3>
      <span class="muted">${escapeHtml(page.url)}</span>
    </div>

    ${ux.worksWell && ux.worksWell.length ? `<div class="works-well">
      <div class="works-head">✓ What\'s working — preserve these</div>
      <ul>${ux.worksWell.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
    </div>` : ''}

    ${desktopUri ? `<div class="ux-shot">
      <div class="shot-label">Desktop view</div>
      <img src="${desktopUri}" loading="lazy"/>
    </div>` : ''}
    ${ux.desktop ? `<div class="ux-issues">
      ${ux.desktop.map((i, idx) => renderUxIssue(i, idx)).join('')}
    </div>` : ''}

    ${mobileUri ? `<div class="ux-shot">
      <div class="shot-label">Mobile view</div>
      <img src="${mobileUri}" loading="lazy" style="max-width:380px"/>
    </div>` : ''}
    ${ux.mobile ? `<div class="ux-issues">
      ${ux.mobile.map((i, idx) => renderUxIssue(i, idx)).join('')}
    </div>` : ''}
  </div>`;
}

// Dedup pages: skip pages that are duplicates of earlier ones (same URL or in DUPLICATE_PAGE_SLUGS)
function dedupPages(pages) {
  const seen = new Set();
  const out = [];
  for (const p of pages) {
    if (DUPLICATE_PAGE_SLUGS.has(p.slug)) continue;
    if (seen.has(p.url)) continue;
    seen.add(p.url);
    out.push(p);
  }
  return out;
}

async function renderSection2(crawl) {
  const pages = dedupPages(crawl.pages);
  const blocks = await Promise.all(pages.map(renderUxPageBlock));

  return `<section id="ux" class="report-section">
    <h2>Section 2 · UX Improvements</h2>
    <div class="intro">
      <p>This section combines a <strong>customer journey diagnosis</strong> (a narrative walk-through of what a real shopper experiences) with a <strong>per-page deep-dive</strong>. Each per-page block leads with what\'s working (so the team preserves it) before listing what to improve. Every issue includes: <em>what to improve</em>, <em>why it matters</em>, the <em>e-commerce standard</em> from comparable consumer apps (Amazon / Flipkart / Myntra / Swiggy / Blinkit / Meesho), and — where applicable — an <em>A/B test design</em>.</p>
    </div>

    ${renderJourneyDiagnosis()}

    <h3 style="margin-top:32px">Per-page deep-dive</h3>
    ${blocks.join('')}
  </section>`;
}

// ─── Stylesheet ──────────────────────────────────────────────────────────────
const CSS = `
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; color: #1a1a1a; background: #f5f6f8; line-height: 1.55; }
header.report-head { background: linear-gradient(135deg, #2c3e50, #34495e); color: white; padding: 28px 32px; }
header.report-head h1 { margin: 0; font-size: 28px; }
header.report-head .meta { opacity: 0.85; font-size: 14px; }
nav.section-tabs { background: white; padding: 12px 32px; border-bottom: 1px solid #ecf0f1; position: sticky; top: 0; z-index: 10; }
nav.section-tabs a { display: inline-block; padding: 6px 16px; margin-right: 8px; border-radius: 16px; text-decoration: none; color: #34495e; font-weight: 500; font-size: 14px; }
nav.section-tabs a:hover { background: #ecf0f1; }
.container { max-width: 1100px; margin: 0 auto; padding: 24px 32px; }
section.report-section { background: white; border-radius: 12px; padding: 24px 28px; margin: 18px 0; box-shadow: 0 2px 6px rgba(0,0,0,0.06); scroll-margin-top: 60px; }
section.report-section h2 { margin-top: 0; border-bottom: 1px solid #ecf0f1; padding-bottom: 10px; font-size: 22px; }
.muted { color: #7f8c8d; font-size: 12px; }
.intro { background: #f1f8ff; border-left: 4px solid #3498db; padding: 14px 16px; border-radius: 4px; font-size: 14px; }
.intro p { margin: 6px 0; }

table.def { width: 100%; border-collapse: collapse; font-size: 13px; margin: 12px 0; }
table.def th, table.def td { padding: 8px 10px; border-bottom: 1px solid #ecf0f1; text-align: left; vertical-align: top; }
table.def th { background: #fafbfc; font-size: 11px; text-transform: uppercase; color: #555; }

.summary-card { background: #fff8e1; border-left: 4px solid #f39c12; padding: 14px 18px; border-radius: 4px; margin: 14px 0; }
.summary-headline { font-size: 16px; }
.summary-row { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px; }
.summary-pill { padding: 3px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; }

.badge { display: inline-block; color: white; padding: 3px 10px; border-radius: 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }

/* Finding cards */
.finding-card { border: 1px solid #ecf0f1; border-radius: 10px; padding: 18px 22px; margin: 16px 0; background: white; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
.finding-head { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid #ecf0f1; }
.finding-num { font-size: 20px; font-weight: 700; color: #34495e; min-width: 40px; flex-shrink: 0; }
.finding-title-area { flex: 1; }
.finding-title { font-size: 17px; font-weight: 600; color: #2c3e50; margin-bottom: 6px; }
.finding-tags { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.meta-pill { background: rgba(0,0,0,0.06); color: #34495e; padding: 3px 9px; border-radius: 10px; font-size: 11px; font-weight: 500; }
.finding-body .row { margin: 12px 0; display: grid; grid-template-columns: 200px 1fr; gap: 14px; align-items: flex-start; }
.finding-body .row-label { color: #7f8c8d; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; padding-top: 2px; }
.finding-body .row-content { font-size: 14px; }
.finding-body .row-content.verify { background: #f0f7ff; border-left: 3px solid #3498db; padding: 8px 12px; border-radius: 4px; }
.finding-body img.shot { max-width: 100%; border: 1px solid #ecf0f1; border-radius: 6px; display: block; margin-top: 6px; }
.shot-caption { font-size: 12px; }
.shot-caption a { color: #2980b9; }
.page-list { margin: 6px 0 0 18px; padding: 0; font-size: 13px; }
.page-list li { margin: 2px 0; word-break: break-all; }
details.tech-detail { margin-top: 14px; background: #fafbfc; padding: 8px 14px; border-radius: 6px; border: 1px dashed #d6dbdf; }
details.tech-detail > summary { cursor: pointer; font-weight: 600; color: #555; font-size: 13px; }
details.tech-detail .tech-body { margin-top: 8px; font-size: 13px; }
details.tech-detail code { background: rgba(0,0,0,0.06); padding: 2px 6px; border-radius: 3px; font-size: 12px; }
.break-all { word-break: break-all; }

/* Customer journey */
.journey { background: #fff8f0; border: 1px solid #fbe5cc; border-left: 4px solid #e67e22; border-radius: 8px; padding: 18px 22px; margin: 18px 0; }
.journey h3 { margin: 0 0 10px; color: #c45414; }
.journey-intro { font-size: 14px; }
.journey-step { background: white; border-radius: 6px; padding: 12px 14px; margin: 10px 0; border-left: 3px solid #e67e22; }
.step-head { font-weight: 700; color: #2c3e50; font-size: 15px; margin-bottom: 6px; }
.step-row { font-size: 13px; margin: 5px 0; }
.step-row.friction { background: #fff3e6; padding: 6px 10px; border-radius: 4px; }
.journey-net { background: #ecf0f1; border-radius: 6px; padding: 12px 14px; margin-top: 12px; font-size: 14px; }

/* Per-page UX block */
.ux-block { border: 1px solid #ecf0f1; border-radius: 10px; padding: 20px 22px; margin: 20px 0; background: white; }
.ux-page-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #ecf0f1; }
.ux-page-head h3 { margin: 0; font-size: 18px; color: #2c3e50; }
.works-well { background: #e8f8f5; border-left: 4px solid #27ae60; padding: 12px 16px; border-radius: 6px; margin: 0 0 14px; }
.works-head { font-weight: 700; color: #1e8449; margin-bottom: 6px; }
.works-well ul { margin: 4px 0 0 18px; padding: 0; font-size: 13px; }
.works-well li { margin: 3px 0; }
.ux-shot { margin: 14px 0; }
.shot-label { font-size: 11px; color: #7f8c8d; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; }
.ux-shot img { max-width: 100%; border: 1px solid #ecf0f1; border-radius: 6px; display: block; }
.ux-issues { margin: 12px 0; }
.ux-issue { display: flex; gap: 14px; padding: 14px 16px; margin: 10px 0; background: #fafbfc; border-radius: 6px; border-left: 3px solid #34495e; }
.ux-issue-num { font-size: 22px; font-weight: 700; color: #c0392b; min-width: 28px; line-height: 1; padding-top: 2px; }
.ux-issue-body { flex: 1; }
.ux-issue-title { font-weight: 700; font-size: 15px; color: #2c3e50; margin-bottom: 8px; }
.ux-row { margin: 6px 0; font-size: 14px; }
.ux-row.ab { background: #faf6fc; border-left: 3px solid #8e44ad; padding: 8px 12px; border-radius: 4px; margin-top: 10px; }
.ab-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; margin-top: 6px; font-size: 13px; }
.ab-lbl { color: #6c3483; font-weight: 600; display: inline-block; min-width: 130px; }

@media (max-width: 800px) {
  .finding-body .row { grid-template-columns: 1fr; gap: 4px; }
  .finding-body .row-label { font-size: 11px; }
  .ab-grid { grid-template-columns: 1fr; }
}
@media print {
  body { background: white; }
  nav.section-tabs { display: none; }
  section.report-section { box-shadow: none; border: 1px solid #ecf0f1; }
  .finding-card, .ux-block, .journey-step { page-break-inside: avoid; }
}
`;

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const crawl = JSON.parse(await fs.readFile(CRAWL_JSON, 'utf8'));
  const processed = processCrawlData(crawl);

  const section1 = await renderSection1(processed);
  const section2 = await renderSection2(crawl);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Hamara Mall — Audit Report</title>
<style>${CSS}</style>
</head>
<body>
<header class="report-head">
  <div style="max-width:1100px; margin:0 auto;">
    <h1>Hamara Mall — Audit Report</h1>
    <div class="meta"><a href="${escapeHtml(crawl.url)}" style="color:#ecf0f1">${escapeHtml(crawl.url)}</a> · Audited ${escapeHtml(crawl.timestamp.slice(0, 10))} · ${crawl.pages.length} pages crawled</div>
  </div>
</header>
<nav class="section-tabs">
  <a href="#broken">Section 1 · Broken Experience</a>
  <a href="#ux">Section 2 · UX Improvements</a>
</nav>
<div class="container">
  ${section1}
  ${section2}
  <footer style="text-align:center; color:#7f8c8d; padding:24px 0; font-size:12px;">
    Hamara Mall focused audit · Generated ${new Date().toISOString()}
  </footer>
</div>
</body>
</html>`;

  await fs.writeFile(REPORT_PATH, html, 'utf8');
  console.log(`Report written: ${REPORT_PATH}`);
  console.log(`  Broken-experience findings: ${processed.brokenImageFindings.length + processed.otherFindings.length}`);
  console.log(`  UX page blocks: ${dedupPages(crawl.pages).filter((p) => UX_CONTENT[p.slug]).length}`);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });
